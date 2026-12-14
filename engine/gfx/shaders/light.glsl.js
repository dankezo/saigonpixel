// @ts-check
// Light pass (pass 1 of the split composite): G-buffer + sun + GI + shafts-amount + analytic point
// lights + materials → lit (linear HDR) + per-pixel key modelling / baked shade.
//
// Split from shaders/composite.glsl.js (2026-12-10, Intel HD 4600 black screen): the old single
// composite program failed to LINK on that GPU's D3D11 compiler (empty info log) — the point-light
// shadow march (pointVis, PT_TAPS steps, called up to 3× per light × 16 lights) shared one program
// with the rim-plane loops, the area-glow loop, the shaft beam code and the sky levels. This pass
// holds ONLY the lighting half: the march loop nest is alone here, with no dynamic break and no early
// return inside it (see pointVis), so the D3D compiler sees bounded loops with static trip counts.
// The air half (sky / fog / shafts / area glow / rim) lives in shaders/air.glsl.js and reads this
// pass's two targets. The two passes together compute exactly what the old composite computed:
// pass 1 writes lit + a flag alpha (0 plain, 1 point-lit, 2 unlit material) and pass 2 writes the
// key modelling (sunMod) + baked shade into the second target.
//
//   L      = ambient(z) + sunColor·sunVis·sunN·fgW + gi·giIntensity·giDepth(z)·giN·fgW
//   points = Σ analytic point lights  colour·value(e^(−d/falloff)·vis·N)        (play plane and foreground only)
//   lit    = cap(albedo·(L + points)) + albedo·emissive·4·emissiveGain
//            (+ translucency + gloss; unlit materials output their own tone instead)
//
// ambient(z)   env.ambient.near at z = FRONT → env.ambient.far at Z_FAR; a background band may have its
//              own constant (env.ambient.bg1 / bg2 / bg3); × (1 − ambient.form · n.y)
// sunVis       play plane: the sun pass (shadow × cookie). Behind it (z > Z_BEHIND) the sun follows the light well
//              when env.sun.farWell > 0 AND env.shafts is on: mix(1, smoothstep(lo, hi, shaft amount), farWell); and
//              with env.sun.farShadow set, × mix(1, farShadow, occ byte)
// sunN         face + sunWrap · dot(n, toLight)
// giDepth(z)   1 on the play plane (z ≤ WALL), exp(-(z-WALL)·depthFalloff·3) behind it
// giN          1 + giNormal · conf · dot(n, lightDir)
// fgW          foreground weight: env.fgLight (≈0.1) for z < Z_FRAME rising to 1 at Z_FULL_FG
// cap          no non-emissive light above env.litClamp (0.70 linear); optional env.warmCap
// TOE: env.toe is the darkest tone a lit pixel can have (see the old composite header for the shapes).
// ACTOR LIGHT: pixels in the actor band (HERO … ACTOR) never receive less light than env.actorLight.
//
// ANALYTIC POINT LIGHTS (renderer.addLight kinds 'point', 'spark', 'glow', and 'plain' lights as pools
// in the dark; composite.js gathers ≤ MAX_POINTS per view, POINT_BUDGET of them in full, the rest
// fading by rank): u = e^(−d / (falloff·radius)) · vis · N, cut at cutoff·radius. SOFT lights:
// u = T.y · (1 + s²/h²)^−1.5. Penumbra (env.lights.penumbra > 0): vis = mean of three marches.
// vis = e^(−own/soakOwn) · e^(−max(other − free, 0)/soakOther): a march through the play-plane solids
// (scene.a) from the pixel to the light in `stride` px steps. value(u) runs piecewise-linearly through
// env.lights.steps, then optionally resolves to `levels` flat levels. Kind 'point': smooth falloff with
// a world-anchored dither seam and world-fixed WOBBLE noise. Kind 'spark': flat levels, weak on its
// carrier. 'plain' lights as POOLS: k × darkness of the receiving pixel; own levels, dither, wobble.
// hdr.a flags point-lit pixels: the grade pass does not dither them.
//
// DARKNESS MAP (renderer.setDarkMap): a play-plane or foreground pixel is dimmed by dk = env.dark ×
// map(world position); the fill dims by darkAmbient × dk, the key by dk, and the skylight share of the
// GI is re-scaled from the scene's one sky scale to 1 − dk. Pools grow with the receiving pixel's
// darkness. Pixels behind the play plane never read the map (constant env.darkFar).
//
// MATERIALS (gMat: r = material id, g = ao; gfx/material.js): ao dims the fill and the key;
// receive scales the key + GI + lamps on top of the fill; gloss adds the light's own colour in two
// flat levels; transl adds the share of the key the pixel's front does not get + the area glow at its
// own layer position; unlit outputs the albedo as the final tone (the grade undone), no light, toe,
// cap or rim. A px whose id is 0 and whose ao is 0 takes none of the branches below.
//
// AREA GLOW (kept here only for translucency: the air pass owns the glow itself): env.areas[] —
// behind the play plane every pixel adds three flat levels of env.areaGlow.color shaped as three
// nested tapering columns rising from the point (or three nested flat ellipses for a 'pool'), evaluated
// at the pixel's OWN LAYER position. Overlaps: the brightest wins per channel, order-independent.
//
// u_mode: 0 normal · 1 fog only · 2 light only (L + ptL, written to the info target for the air pass)
//         · 3 air light as composited. (Modes 1 and 3 are rendered by the air pass; mode 2 needs L +
//         ptL, which only this pass knows.)

import { HEADER, SRGB, DEPTH, BAYER, NOISE, SCROLL_CLASS } from './common.glsl.js';
import { MAT_RECEIVE_SCALE } from '../material.js';

/** uniform slots of the analytic point lights. composite.js shows POINT_BUDGET (12) of them in full and fades the rest
 *  in the remaining slots; the loop stops at u_ptCount, so unused slots cost nothing. */
export const MAX_POINTS = 16;
export const MAX_AREAS = 8;

export const LIGHT_FS = /* glsl */`${HEADER}
#define MAX_POINTS ${MAX_POINTS}
#define MAX_AREAS ${MAX_AREAS}
#define PT_TAPS 72
${SRGB}
${DEPTH}
${BAYER}
${NOISE}
${SCROLL_CLASS}
uniform ivec2 u_clsScroll[MAX_CLS];   // per scroll class: layer px = buffer px + scroll (world px on the play plane)
uniform vec2 u_clsPar[MAX_CLS];       // per scroll class: parallax
uniform vec2 u_camRange;              // camera travel of the scene (px)
uniform vec4 u_frz;                   // frozen light: xy = 1 / atlas size (half-res texels), z = on
uniform vec4 u_frzBand[MAX_CLS];      // per scroll class: band y (texels), width, height, 1 = the class has a band
uniform int u_frzCls;                 // >= 0: every pixel reads THIS class's band at its position there (overlay mode)
uniform vec4 u_giFar;                 // rgb = constant GI behind the play plane, a = rigid background on
uniform sampler2D u_albedo;
uniform sampler2D u_aux;
uniform sampler2D u_sunTex;
uniform sampler2D u_giTex;
uniform sampler2D u_giDir;
uniform sampler2D u_shaftsTex;
uniform sampler2D u_scene;  // a = play-plane occluder (point-light visibility)
uniform vec2 u_invBuf;
uniform vec2 u_camera;      // integer world px of buffer pixel (1,1)
uniform vec3 u_ambNear;
uniform vec3 u_ambFar;
uniform vec3 u_sunColor;    // colour × intensity
uniform vec3 u_ambNearF;    // ambient / sun colour for pixels BEHIND the play plane: dimmed by the scene's constant
uniform vec3 u_ambFarF;     //   darkness only (env.darkFar), never by env.dark, so the background does not re-tone
uniform vec3 u_sunColorF;   //   when the darkness of the place an actor stands in changes
uniform vec4 u_sun;         // toLight.x, toLight.y, wrap, face (share of the key a camera-facing px gets)
uniform vec4 u_gi;          // intensity, depthFalloff, normal strength, direction source (0 gradient, ±1 texture)
uniform vec4 u_light;       // fgLight, emissiveGain, bands, skyGain
uniform vec4 u_far;         // x farWell (0..1), y lit-clamp, z mist fps, w fog.form (share of the key's modelling kept through fog)
uniform vec4 u_warm;        // warm cap: x clamp, y shoulder knee (fraction of the clamp), zw r/g ratio range (z >= w: off)
uniform vec4 u_shaftQ;      // x levels, y amount of the top level, z far-sun well lo, w far-sun well hi
uniform vec4 u_far2;        // x = 1: behind the play plane the occ byte is KEY SHADE (env.sun.farShadow), y = key share in
                            // full shade, z = ambient.form (the fill models normals: up-facing lighter), w = fog.hue
uniform vec4 u_misc;        // x = share of the shaft haze added over SKY px, y = lights.penumbra, z = share of the shafts
                            // and area glow that lands on a px in full baked key shade, w = share of the haze taken off such a px
uniform int u_ptCount;
uniform vec4 u_ptPos[MAX_POINTS];    // xy = buffer px, z = falloff length (px; < 0: a soft light, no core), w = cutoff (px)
uniform vec4 u_ptCol[MAX_POINTS];    // rgb = colour × intensity (× lights.tint), a = kind: > 0 point / glow, < 0 spark, 0 pool
uniform vec4 u_ptExt[MAX_POINTS];    // x = aspect (pool height / width), y = 1 soft (flat-topped bell, no core), zw unused
uniform vec3 u_ptT;         // falloff thresholds on u, descending
uniform vec3 u_ptV;         // value of each step × lights.k
uniform vec4 u_ptOpt;       // x shadowMin (least share passing other solids), y soakOwn px, z soakOther px, w free px
uniform vec2 u_ptN;         // x normal strength, y march stride px
uniform vec3 u_ptNear;      // extra tint of the surface term inside the first step (gone halfway to the second)
uniform vec4 u_ptQ;         // x levels (0 smooth, < 0 three hard steps), y fade end (fraction of the last threshold),
                            // z spark light on its carrier's pixels (0..1), w unused
uniform vec4 u_actor;       // rgb = least light an actor pixel receives (linear), a = on
uniform vec4 u_toe;         // rgb = the darkest a lit pixel gets (linear), a = on
uniform int u_areaCount;
uniform vec4 u_area[MAX_AREAS];      // xy = world px of the glow's base (centre), z = half width px, w = height px
uniform vec4 u_areaCol[MAX_AREAS];   // rgb = linear light added at the core level (colour × gain × level), a = onMaterial share
uniform vec4 u_areaK[MAX_AREAS];     // x = shape (0 column, 1 pool), y = share kept per background band further back,
                                     // z = wobble of a pool's edge, w unused
uniform vec3 u_areaLv;      // share of u_areaCol at the core / middle / outer level
uniform sampler2D u_darkMap; // R8 darkness map of the scene: one texel per tile, world space; 1 = env.dark in full
uniform vec4 u_darkRect;    // xy = world px of the map's top-left corner, zw = 1 / the map's size in px
uniform vec4 u_dark;        // x = env.dark (what a map value of 1 stands for), y = darkAmbient, z = the sky scale the GI pass
                            // traced with (one per scene), w = 1 while a map is set (0: the uniforms are already dimmed)
uniform vec3 u_giSky;       // env.gi.sky × that sky scale: the most skylight a GI texel can hold
uniform vec4 u_ptDith;      // x = width of the world-anchored dither on a point light's smooth falloff (share of the value; 0 = off),
                            // y = flat levels of the spark's falloff (0 = smooth), z = dither between those levels
                            // (share of a level), w unused
uniform vec4 u_ptW;         // x = wobble of a point light's falloff (share of the value), y = wobble of the spark's,
                            // z = normal strength of pools (< 0: the point lights'), w = 1 / cell size of the wobble noise (px)
uniform vec4 u_poolQ;       // pools of plain lights: x = flat levels (0 = smooth), y = dither between levels, z = wobble, w unused
uniform vec4 u_toe2;        // x = how far the toe follows the albedo (0 = off), y = 1 / reference albedo luma, z = fog cut per unit
                            // of a background pixel's emissive (0 = off), w = lower limit of the albedo term (−1 … 0)
uniform vec4 u_ambL[3];     // rgb = ambient of bg1 / bg2 / bg3 pixels (already dimmed by the scene's darkness), a = 1 when set
uniform sampler2D u_mat;    // gMat: r = material id, g = ao
uniform sampler2D u_matTab; // MAT_MAX × 2: row 0 = receive × 112 / 255, gloss, transl, reflect; row 1 = unlit
uniform vec4 u_matK;        // x = 1 while materials or ao are in use, y = occlusion.fill, z = occlusion.key, w = luminance the gloss stops under (0 = none)
uniform vec4 u_unlit;       // undo of the grade for an unlit px: x = 1 / contrast, yzw = 1 / (exposure × tint)
uniform int u_mode;
uniform float u_giRange;    // 0 = u_giTex holds linear fluence; > 0 = RGBA8 sqrt-encoded (rgb·rgb·range)
layout(location = 0) out vec4 o_lit;   // lit rgb, a = 0 plain / 1 point-lit (grade: no dither) / 2 unlit material
layout(location = 1) out vec4 o_info;  // rgb = the key's modelling (sunMod; mode 2: L + ptL), a = baked key shade 0..1
float g_gloss = 0.0;        // gloss of this px's material (the lamps add their highlight to g_spec)
vec3 g_spec = vec3(0.0);
// two flat levels of a highlight: the cosine between the px's normal and the half vector of view and light
float glossLevel(vec2 n, vec3 toL) {
  float sp = dot(vec3(n, sqrt(max(1.0 - dot(n, n), 0.0))), normalize(normalize(toL) + vec3(0.0, 0.0, 1.0)));
  return sp >= 0.985 ? 1.0 : sp >= 0.94 ? 0.5 : 0.0;
}
float g_poolK = 1.0;        // pools (lights with u_ptCol.a == 0) × the darkness of the receiving pixel (darkness map)
float g_dith = 0.5;         // world-anchored Bayer threshold of this pixel (falloff dither)
float g_wob = 0.0;          // world-anchored low-frequency noise of this pixel, −0.5 … 0.5 (irregular falloff contours)

vec3 giFetch(vec2 uv) {
  vec3 g = textureLod(u_giTex, uv, 0.0).rgb;
  return u_giRange > 0.0 ? g * g * u_giRange : g;
}

vec3 bandLight(vec3 L, float n, float thr) {
  float l = max(max(L.r, L.g), L.b);
  if (l <= 1e-5) return L;
  float s = sqrt(l);                                        // band on a perceptual axis
  float q = max(floor(s * n + 0.5 + (thr - 0.5) * 0.6), 0.0) / n;
  return L * (q * q / l);
}

// Raw shaft amount (0 … ~1) at this pixel — the far-sun term's only use of the shafts. Only the texture
// fetch: the quantised levels and the binary beam pattern are the air pass's job (shaftLight there).
// Frozen (u_frz.z): the band of a scroll layer read at the layer position llp (px); else the per-frame pass.
float shaftAmt(vec2 uv, vec2 llp, vec4 band) {
  if (u_frz.z > 0.5) {
    if (band.w < 0.5) return 0.0;
    vec2 t = clamp((llp + 1.5) * 0.5, vec2(0.5), band.yz - 0.5);
    return textureLod(u_shaftsTex, (t + vec2(0.0, band.x)) * u_frz.xy, 0.0).a;
  }
  return textureLod(u_shaftsTex, uv, 0.0).a;
}

// Transmittance of the play-plane solids between this pixel and a light (see the header).
// NOTE (split 2026-12-10): no dynamic break and no early return inside the loop — the old shape
// (break on the step count, return when another solid blocks the ray) is what the Intel D3D11
// compiler choked on at link time. The loop now runs its static PT_TAPS trip count with a guard and
// a blocked flag; the value is identical: once blocked, own/other stop accumulating, and the final
// factor is exp(-own/soakOwn) × shadowMin, exactly the old early return's value.
float pointVis(vec2 p, vec2 lp, float dist, bool solid) {
  float n = clamp(ceil(dist / u_ptN.y), 1.0, float(PT_TAPS));
  vec2 dv = (lp - p) / n;
  float s = dist / n, own = 0.0, other = 0.0;
  bool inOwn = solid, blocked = false;
  ivec2 hi = textureSize(u_scene, 0) - 1;
  for (int i = 0; i < PT_TAPS; i++) {
    if (float(i) < n - 0.5 && !blocked) {
      float c = texelFetch(u_scene, clamp(ivec2(p + dv * (float(i) + 0.75)), ivec2(0), hi), 0).a;
      if (inOwn) { if (c >= 0.5) own += s; else inOwn = false; }
      else if (c >= 0.5) { other += s; if (other > u_ptOpt.w + 4.0 * u_ptOpt.z) blocked = true; }
    }
  }
  return exp(-own / u_ptOpt.y) * (blocked ? u_ptOpt.x : max(exp(-max(other - u_ptOpt.w, 0.0) / u_ptOpt.z), u_ptOpt.x));
}

// Falloff: u = e^(−d/falloff)·vis·N → value (see the header).
float pointValue(float u) {
  if (u_ptQ.x < -0.5) return u >= u_ptT.x ? u_ptV.x : u >= u_ptT.y ? u_ptV.y : u >= u_ptT.z ? u_ptV.z : 0.0;
  float end = u_ptT.z * u_ptQ.y;
  float v = u >= u_ptT.x ? u_ptV.x
          : u >= u_ptT.y ? mix(u_ptV.y, u_ptV.x, (u - u_ptT.y) / (u_ptT.x - u_ptT.y))
          : u >= u_ptT.z ? mix(u_ptV.z, u_ptV.y, (u - u_ptT.z) / (u_ptT.y - u_ptT.z))
          : u_ptV.z * clamp((u - end) / max(u_ptT.z - end, 1.0e-4), 0.0, 1.0);
  if (u_ptQ.x > 0.5) v = floor(v / u_ptV.x * u_ptQ.x + 0.5) * (u_ptV.x / u_ptQ.x);
  return v;
}

// Surface light of all analytic lights (rgb). carrier: the pixel belongs to the HERO band (a spark barely lights the one
// who carries it).
vec3 pointLight(vec2 p, vec2 n, bool solid, bool carrier) {
  vec3 sum = vec3(0.0);
  float uMin = u_ptQ.x < -0.5 ? u_ptT.z : u_ptT.z * u_ptQ.y;
  for (int i = 0; i < MAX_POINTS; i++) {
    if (i >= u_ptCount) break;
    vec4 lp = u_ptPos[i], ex = u_ptExt[i];
    vec2 d = lp.xy - p;
    float dist = length(d);
    float de = length(vec2(d.x, d.y / ex.x));              // distance in the pool's own shape (aspect = height / width)
    if (de >= lp.w) continue;
    vec4 col = u_ptCol[i];
    float u;
    if (ex.y > 0.5) {
      // soft: NO CORE — the light of a lamp that stands a little IN FRONT of the surface (height h): flat on top,
      // peaks at the SECOND step, a long gentle tail, u' = T.y · (1 + (s / h)²)^−1.5 with s = d / D, D = −ln(T.z) ·
      // falloff (where the plain falloff reaches the third step) and h chosen so u' = T.z at s = 1. The light's own
      // position is no brighter than the plateau round it: a light can stand ON a wall or land on a floor
      float s = de / (-log(u_ptT.z) * lp.z);
      float h2 = 1.0 / (pow(u_ptT.z / u_ptT.y, -2.0 / 3.0) - 1.0);
      u = u_ptT.y * pow(1.0 + s * s / h2, -1.5);
    } else u = exp(-de / lp.z);
    if (u < uMin) continue;
    // form: point lights and sparks with lights.normal; pools with their own strength (rims that face the light are lit)
    float nk = col.a == 0.0 && u_ptW.z >= 0.0 ? u_ptW.z : u_ptN.x;
    float nr = max(0.5, min(nk, 0.75));
    float nn = dot(n, n) > 0.001 && dist > 1.0 ? clamp(1.0 + nk * dot(n, d / dist), 1.0 - nr, 1.0 + nr) : 1.0;
    u *= nn;
    if (u < uMin) continue;
    float vis = pointVis(p, lp.xy, dist, solid);
    if (u_misc.y > 0.0 && col.a > 0.0) {
      // penumbra: two more rays to the light's edges (± penumbra × distance, across the ray): the shadow of a solid
      // gets a half-tone band that widens with its distance from the receiver instead of a stepped hard wedge
      vec2 pr = vec2(-d.y, d.x) * u_misc.y;
      vis = (vis + pointVis(p, lp.xy + pr, length(d + pr), solid) + pointVis(p, lp.xy - pr, length(d - pr), solid)) * (1.0 / 3.0);
    }
    u *= vis;
    // gloss: the lamp's own colour where the surface mirrors it toward the viewer (never a spark on its carrier)
    if (g_gloss > 0.0 && !(col.a < 0.0 && carrier)) g_spec += col.rgb * (vis * glossLevel(n, vec3(d, max(abs(lp.z), 1.0))) * (col.a == 0.0 ? g_poolK : 1.0));
    float v = pointValue(u);
    if (col.a < 0.0 && carrier) v *= u_ptQ.z;
    if (col.a > 0.0) {
      // a point light: the smooth falloff is dithered in WORLD space — where the palette would draw a closed contour
      // arc on a bare surface it draws an ordered-dither seam that stays on the surface — and bent by the wobble
      v *= 1.0 + (g_dith - 0.5) * u_ptDith.x + g_wob * u_ptW.x;
    } else {
      // a spark MOVES: flat levels, so the moving pool changes pixels at two or three ring edges instead of along every
      // palette contour; the edges are bent by the world-fixed wobble and carry a narrow ordered seam. Pools of plain
      // lights STAND: their own levels / dither / wobble (lights.pool.*; levels 0 = smooth, the palette resolves the
      // falloff per material).
      bool pl = col.a == 0.0;
      float lvN = pl ? u_poolQ.x : u_ptDith.y;
      v *= 1.0 + g_wob * (pl ? u_poolQ.z : u_ptW.y);
      if (lvN > 0.5) v = floor(v / u_ptV.x * lvN + 0.5 + (g_dith - 0.5) * (pl ? u_poolQ.y : u_ptDith.z)) * (u_ptV.x / lvN);
      if (pl) v *= g_poolK;
    }
    // optional extra tint next to the light (lights.tintNear), plain light colour further out
    sum += col.rgb * mix(vec3(1.0), u_ptNear, smoothstep(0.5 * (u_ptT.y + u_ptT.x), u_ptT.x, u)) * v;
  }
  return sum;
}

// Area glow at the layer position lp of a pixel of scroll class cls (see the header): three flat levels per area, the
// brightest area per channel. mat = what the landed share (onMaterial) is multiplied by (the layer's albedo × 4; 1 on
// sky px), band = background bands behind the back wall (0 wall, 1 … 3 bg1 … bg3, 4 sky).
vec3 areaGlow(vec2 lp, int cls, vec3 mat, float band) {
  vec3 g = vec3(0.0);
  vec2 par = u_clsPar[cls];
  for (int i = 0; i < MAX_AREAS; i++) {
    if (i >= u_areaCount) break;
    vec4 pt = u_area[i], k = u_areaK[i];
    // the point's place on this layer: where it lines up with the play plane at the point's home camera
    vec2 hc = clamp(pt.xy - VIEW_HALF, vec2(0.0), u_camRange);
    vec2 d = lp + 0.5 - (pt.xy - hc * (vec2(1.0) - par));
    float lv;
    if (k.x > 0.5) {
      // a pool: three nested flat ellipses round the point (pt.zw = half width, half height); the edge is bent by a
      // noise of the pixel's own layer position, so the levels are patches of light and not clean discs
      float e = length(d / pt.zw);
      if (e >= 1.5) continue;
      // (the noise is offset by the point's own place, never by its index in the list: an area keeps its edge when
      // others are added, dropped or reordered, and two identical areas are one)
      // (k.w: the noise cell of a frame that is not 640 × 360-class, 1 / px; 0 = the 9 px cell)
      if (k.z > 0.0) e *= 1.0 + k.z * ((k.w > 0.0 ? vnoise(lp * k.w + pt.xy * vec2(0.37, 0.61)) : vnoise(lp * (1.0 / 9.0) + pt.xy * vec2(0.37, 0.61))) - 0.5);
      lv = e < 0.40 ? u_areaLv.x : e < 0.72 ? u_areaLv.y : e < 1.0 ? u_areaLv.z : 0.0;
    } else {
      float ax = abs(d.x) / pt.z, up = -d.y / pt.w;        // up: 0 at the base, 1 at the top of the glow
      if (up < -0.1 || up >= 1.0 || ax >= 1.0) continue;
      up = max(up, 0.0);
      // three nested tapering columns, each one flat
      lv = ax < 0.40 * pow(max(1.0 - up / 0.42, 0.0), 0.6) ? u_areaLv.x
         : ax < 0.72 * pow(max(1.0 - up / 0.72, 0.0), 0.6) ? u_areaLv.y
         : ax < pow(1.0 - up, 0.6) ? u_areaLv.z : 0.0;
    }
    vec4 col = u_areaCol[i];
    vec3 c = col.rgb * lv;
    if (k.y != 1.0 && band > 0.5) c *= pow(k.y, band);     // weaker on every band further back
    if (col.a > 0.0) c *= mix(vec3(1.0), mat, col.a);      // the share that lands on the layer's material
    g = max(g, c);
  }
  return g;
}

// Background bands behind the back wall, for the per-area falloff: 0 wall, 1 … 3 bg1 … bg3, 4 sky.
float areaBand(float z, float zb) {
  return zb > 254.5 ? 4.0 : z <= Z_BG_START ? 0.0 : z < Z_BG_SPLIT1 ? 1.0 : z < Z_BG_SPLIT2 ? 2.0 : 3.0;
}

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec2 uv = gl_FragCoord.xy * u_invBuf;
  vec4 alb = texelFetch(u_albedo, px, 0);
  vec4 aux = texelFetch(u_aux, px, 0);
  float zb = floor(aux.r * 255.0 + 0.5);
  vec3 albedo = srgbToLinear(alb.rgb);
  int cls = scrollClass(zb);
  vec2 lp = vec2(px + u_clsScroll[cls]);
  bool rigid = u_giFar.a > 0.5;

  if (zb > 254.5 || zb < 0.5) { o_lit = vec4(0.0); o_info = vec4(0.0); return; }  // sky / empty: the air pass owns them

  float z = zb / 255.0;
  // the px's material row and baked occlusion (id 0, ao 0 = plain shading)
  vec4 mrow = vec4(1.0, 0.0, 0.0, 0.0);
  float mao = 0.0;
  bool munlit = false;
  if (u_matK.x > 0.5) {
    vec2 mb = texelFetch(u_mat, px, 0).rg;
    int mid = int(mb.r * 255.0 + 0.5);
    mao = mb.g;
    if (mid > 0) {
      mrow = texelFetch(u_matTab, ivec2(mid, 0), 0);
      mrow.x *= ${MAT_RECEIVE_SCALE.toFixed(7)};
      munlit = texelFetch(u_matTab, ivec2(mid, 1), 0).r > 0.5;
    }
  }
  vec2 n = (aux.ba * 255.0 - 128.0) / 127.0;
  float nl = dot(n, n);
  vec2 world = u_camera + gl_FragCoord.xy - 1.5;            // integer world px
  bool behind = z > Z_BEHIND;                               // background layers
  // darkness of the PLACE: play plane and foreground only, read at the pixel's world position
  float dk = 0.0;
  if (u_dark.w > 0.5 && !behind) {
    dk = u_dark.x * textureLod(u_darkMap, (world + 0.5 - u_darkRect.xy) * u_darkRect.zw, 0.0).r;
    g_poolK = smoothstep(0.05, 0.30, dk);
  }
  g_dith = bayer4(ivec2(world));

  // ---- light
  float fgW = mix(u_light.x, 1.0, smoothstep(Z_FRAME, Z_FULL_FG, z));
  vec3 L = mix(behind ? u_ambNearF : u_ambNear, behind ? u_ambFarF : u_ambFar, clamp((z - Z_FRONT) / (Z_FAR - Z_FRONT), 0.0, 1.0));
  int li = z < Z_BG_SPLIT1 ? 0 : z < Z_BG_SPLIT2 ? 1 : 2;   // background band of a px beyond Z_BG_START (bg1 … bg3)
  if (behind) {                                             // a far layer's own ambient (env.ambient.bg1 … bg3)
    if (z > Z_BG_START && u_ambL[li].a > 0.5) L = u_ambL[li].rgb;
  }
  L *= 1.0 - u_dark.y * dk;                                 // the fill keeps a floor in the dark (darkAmbient)
  // ambient.form: the fill comes from the sky, so a facet that faces up gets more of it and one that faces down less —
  // the form a mass keeps where no key reaches it (in shade, behind the play plane where the GI is one constant)
  if (u_far2.z > 0.0 && nl > 0.001) L *= max(1.0 - u_far2.z * n.y, 0.0);
  // baked contact / crevice occlusion dims the fill, and the key less (env.occlusion)
  float aoKey = 1.0;
  if (mao > 0.0) { L *= 1.0 - mao * u_matK.y; aoKey = 1.0 - mao * u_matK.z; }
  vec3 Lfill = L;

  float sunVis = textureLod(u_sunTex, uv, 0.0).r;
  if (behind && u_far.x > 0.0) {
    int lc = u_frzCls >= 0 ? u_frzCls : cls;
    sunVis *= mix(1.0, smoothstep(u_shaftQ.z, u_shaftQ.w, shaftAmt(uv, vec2(px + u_clsScroll[lc]), u_frzBand[lc])), u_far.x);
  }
  // key shade baked into a background layer (paint/surface.js castKeyShade / paintKeyShade write the occ byte there):
  // a function of the layer's own px, so rigid
  if (behind && u_far2.x > 0.5) sunVis *= mix(1.0, u_far2.y, alb.a);
  // how deep this px sits in that baked shade, for what is added after the key (haze, shafts, pools); an emitter's
  // occ byte is its GI level, never shade
  float shade = behind && u_far2.x > 0.5 && aux.g <= 0.0 ? alb.a : 0.0;
  // sun.face < 1: a camera-facing px gets that share of the key, a facet tilted toward the light more, one rolling away
  // less (its face share × nz) — high suns light tops and ledges, faces stay in half light (face 1 = 1 + wrap·N·L)
  float face = u_sun.w < 0.999 ? mix(1.0, sqrt(max(1.0 - nl, 0.0)), 1.0 - u_sun.w) * u_sun.w : 1.0;
  float sunN = clamp(face + u_sun.z * dot(n, u_sun.xy), 0.0, 2.0);
  vec3 sunK = (behind ? u_sunColorF : u_sunColor) * (sunVis * fgW * (1.0 - dk) * aoKey);
  L += sunK * sunN;
  vec3 sunMod = sunK * (sunN - u_sun.w);                   // the key's MODELLING: lit facets +, shaded facets − (fog.form)

  bool giConst = rigid && behind;                           // constant skylight behind the play plane
  vec3 gi = giConst ? u_giFar.rgb / max(u_gi.x, 1.0e-4) : giFetch(uv);
  // darkness map: the GI was traced with ONE sky scale for the scene; give this pixel the skylight of its own place
  if (u_dark.w > 0.5 && !giConst) gi += min(gi, u_giSky) * ((1.0 - dk) / max(u_dark.z, 1.0e-3) - 1.0);
  float giD = z <= Z_WALL ? 1.0 : exp(-(z - Z_WALL) * u_gi.y * 3.0);
  float giN = 1.0;
  if (!giConst && nl > 0.001 && u_gi.z > 0.0) {
    vec2 dir; float conf;
    if (u_gi.w != 0.0) {
      dir = textureLod(u_giDir, uv, 0.0).rg * u_gi.w;       // toward the dominant light
      float dl = length(dir);
      conf = clamp(dl * 4.0, 0.0, 1.0);
      dir = dl > 1e-5 ? dir / dl : vec2(0.0);
    } else {
      vec2 e = 2.0 * u_invBuf;
      float gx = luma(giFetch(uv + vec2(e.x, 0.0))) - luma(giFetch(uv - vec2(e.x, 0.0)));
      float gy = luma(giFetch(uv + vec2(0.0, e.y))) - luma(giFetch(uv - vec2(0.0, e.y)));
      dir = vec2(gx, gy);
      float gl = length(dir);
      conf = clamp(gl / (luma(gi) * 0.2 + 1e-4), 0.0, 1.0);   // relative change over 4 px
      dir = gl > 1e-7 ? dir / gl : vec2(0.0);
    }
    giN = clamp(1.0 + u_gi.z * conf * dot(n, dir), 0.0, 2.0);
  }
  L += gi * (u_gi.x * giD * giN * fgW);

  if (u_light.z > 0.5) L = bandLight(L, u_light.z, bayer4(ivec2(lp)));
  // actors keep a least light: the tones of a character survive in a dark scene
  bool actor = zb >= ZB_ACTOR_MIN && zb <= ZB_ACTOR_MAX;
  if (u_actor.a > 0.5 && actor) L = max(L, u_actor.rgb);

  // ---- analytic point lights: surface term on the play plane and the foreground (never behind it: it would slide)
  vec3 ptL = vec3(0.0);
  if (u_ptCount > 0 && !behind) {
    if (u_ptW.x > 0.0 || u_ptW.y > 0.0) {
      vec2 wq = world * u_ptW.w;
      g_wob = 0.62 * vnoise(wq) + 0.38 * vnoise(wq * 2.3 + 31.7) - 0.5;
    }
    bool solid = z >= PLAY_Z_MIN - 0.004 && alb.a >= 0.5;
    g_gloss = mrow.y;
    ptL = pointLight(gl_FragCoord.xy, n, solid, actor && zb < ZB_HERO_MAX) * (fgW * aoKey);
    g_spec *= fgW * aoKey;
  }
  // receive: the share of the key, the bounce and the lamps a material takes on top of its fill
  if (mrow.x != 1.0) { L = Lfill + (L - Lfill) * mrow.x; ptL *= mrow.x; }

  // Non-emissive light stays under litClamp; with env.warmCap, warm light (r/g in the ratio range) stops at the warm
  // clamp through a shoulder (identity below the knee), so what it lights keeps its material and form
  vec3 lit = albedo * (L + ptL);
  float m = max(max(lit.r, lit.g), lit.b);
  float warm = u_warm.z < u_warm.w ? smoothstep(u_warm.z, u_warm.w, lit.r / max(lit.g, 1e-4)) : 0.0;
  float cap = mix(u_far.y, min(u_far.y, u_warm.x), warm);
  float knee = cap * mix(1.0, u_warm.y, warm);
  if (m > knee) lit *= (cap - knee > 1.0e-4 ? knee + (cap - knee) * (1.0 - exp(-(m - knee) / (cap - knee))) : cap) / m;
  // toe: nothing lit sinks under env.toe (see the header)
  if (u_toe.a > 0.5) {
    float tl = max(max(u_toe.r, u_toe.g), u_toe.b), ml = max(max(lit.r, lit.g), lit.b);
    // u_toe.a = 1: soft maximum (the darks all land ON the toe). u_toe.a = 1 + K (K ≥ 1.5): the lift fades as
    // e^(−l / (K·toe)) — slope 1 − 1/K at black, so tones darker than the toe keep most of their separation.
    // toeAlbedo: the lift is scaled by the albedo, its shape is not
    float tk = u_toe2.x > 0.0 ? 1.0 + u_toe2.x * clamp(luma(albedo) * u_toe2.y - 1.0, u_toe2.w, 1.0) : 1.0;
    lit += u_toe.rgb * (tk * (u_toe.a > 1.5 ? exp(-ml / ((u_toe.a - 1.0) * max(tl, 1.0e-5))) : (sqrt(ml * ml + tl * tl) - ml) / max(tl, 1.0e-5)));
  }
  lit += albedo * (aux.g * 4.0 * u_light.y);
  // transl: light through the px (the key its front does not get; the area glow of its own layer position)
  if (mrow.z > 0.0) {
    vec3 thr = sunK * clamp(1.0 - sunN, 0.0, 1.0);
    if (u_areaCount > 0) thr += areaGlow(lp, cls, vec3(1.0), areaBand(z, zb));
    lit += albedo * thr * mrow.z;
  }
  // gloss: the light's own colour in flat levels, under the bloom threshold
  if (mrow.y > 0.0) {
    vec3 sp = g_spec + sunK * glossLevel(n, vec3(u_sun.xy, 1.0));
    if (max(max(sp.r, sp.g), sp.b) > 0.0) {
      vec3 v = lit + sp * mrow.y;
      if (u_matK.w > 0.0) { float cp = max(u_matK.w, luma(lit)), mv = luma(v); if (mv > cp) v *= cp / mv; }
      lit = v;
    }
  }
  // unlit: the albedo is the final tone (the grade undone); nothing above reaches it
  if (munlit) lit = srgbToLinear(clamp((alb.rgb - 0.5) * u_unlit.x + 0.5, 0.0, 1.0)) * u_unlit.yzw;

  o_lit = vec4(lit, munlit ? 2.0 : (max(max(ptL.r, ptL.g), ptL.b) > 0.02 ? 1.0 : 0.0));
  o_info = vec4(u_mode == 2 ? L + ptL : sunMod, shade);
}
`;
