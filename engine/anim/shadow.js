// @ts-check
// Soft shadows for figures, cheap: a contact shadow on the ground under the feet, and a figure's shadow thrown on
// the wall behind it by a near point light. Both are translucent dark r.fx shapes depth-tested against the scene, so
// they fall only on what lies behind the figure (the floor, the wall) and never over the figure or a nearer prop.
// Use them with figures drawn at occ 0 (the default): an occ 255 figure next to a point light throws a hard, fully
// black cone over half the room.
//
//   contactShadow(r.fx, x, floorY, w, Z.HERO + 0.004);          // under the feet; lift > 0 while it jumps or flies
//   wallShadow(r.fx, fig, x, y, lamp.x, lamp.y, Z.WALL - 0.004); // the figure's silhouette projected from the lamp
//   floorShadow(r.fx, x, floorY, w, H, fire.x, fire.y, Z.HERO + 0.004); // cast along the floor, away from a low light
//
// contactShadow: `steps` nested ellipses (default 3), each a third of `alpha`, so the core is darkest and the rim is
// a stepped falloff that reads as soft at pixel scale. It shrinks and fades with the lift (height above the ground).
// wallShadow: every silhouette rect of the figure's display list is projected from the light: a point P lands at
// L + (P − L)·(1 + depth), where depth = (wall distance behind the figure) / (light distance in front of it). Far from
// the light (beyond `reach`) it fades out; a second, larger layer at half strength is the penumbra.
//
// floorShadow: the shadow a figure of height H throws along a side-view floor from a point light: its head's shadow
// lands at x + (x − lx)·H / (hL − H) (hL = the light's height above the floor), so a light overhead gives a short
// shadow under the feet and a low one (a fire, a lamp on the ground) a long one pointing away; capped at `maxLen` × H
// and faded out by `reach`. A tapered band (darker near the feet) over a contact core.
//
// Deterministic, allocation-free per frame (the fx style objects are hoisted and mutated).

import { unitOf } from '../core/scale.js';

const FX_SHADOW = { blend: /** @type {const} */ ('alpha'), lit: false, gain: 1, z: 0 };

/**
 * A soft contact shadow under a figure.
 * @param {{ style: (s: any) => any, ellipse: (x: number, y: number, rx: number, ry: number, c: number, a?: number) => any }} fx  r.fx
 * @param {number} x       centre between the feet (world px)
 * @param {number} y       the ground row it stands on (world px)
 * @param {number} w       shadow width px (≈ 0.8–1.1 × the figure's footprint; a biped ≈ 0.5 H, a quadruped ≈ its body length)
 * @param {number} z       depth: just BEHIND the figure (its z + 0.004), so it hides under the figure's own pixels
 * @param {number} [lift]  height of the feet above the ground, px (jumping, flying): smaller and fainter (default 0)
 * @param {number} [alpha] darkness of the core 0..1 (default 0.9: the core must read a full
 *   palette step darker than the ground under it, not one ramp step)
 * @param {number} [steps] nested ellipses (default 3)
 * @param {number} [color] default 0x000000 (a dark cool tone reads warmer light around it)
 * @returns {number} ellipses drawn
 */
export function contactShadow(fx, x, y, w, z, lift = 0, alpha = 0.9, steps = 3, color = 0x000000) {
  const k = Math.max(0, 1 - lift / Math.max(8, w * 1.5));        // fades out by a lift of 1.5 × its width
  if (k <= 0.02 || w < 1) return 0;
  FX_SHADOW.z = z;
  fx.style(FX_SHADOW);
  // The ellipse is anchored by its BOTTOM edge 1.5px below the ground row (cy = y + 1.5 - ry),
  // so its WIDE rows sit on the ground surface the figure stands on instead of below it.
  // WO-E1 r2 (2026-12-06): r1 centred the ellipse on the feet line (cy = y - 0.5) — on
  // S6/S7 the hero stands at the bottom edge of a 12px sidewalk band (world y 436..447,
  // feet bottom 447, road from 448), so the ellipse's wide rows (near cy) fell exactly
  // where the feet are widest and the dark core hid behind them; only the 1px rim slivers
  // showed beside the feet, and the lower half spilled onto the night road. Anchoring the
  // bottom edge at the feet line lifts the wide rows up onto the sidewalk rows beside the
  // legs/shoes (thin there), where the shadow reads. The core is also wider (nested
  // factors 1.0/0.93/0.86, was 1.0/0.85/0.7): with the biped width fix in body.js
  // (w = 0.75 H) the core rx is 9.7px, sticking ~2.7px past the widest stride stance
  // (feet span 15px, half-width 7) on each side. The bottom edge 1.5px below the ground
  // row keeps 1 row of spill onto the surface below (the road in S6/S7) — measured to
  // DARKEN it (probe: #523c52 -> #1a1c2c, #0e0f17 -> #01020a), never lighten it, so the
  // spill is a thin dark hem, not the light smudge r1 was charged with. ry stays capped
  // at 5px so wide shadows (S2's explicit w=34) do not become blobs.
  const rx = w * 0.5 * (0.6 + 0.4 * k), ry = Math.max(1, Math.min(rx * 0.60, 5)), cy = Math.floor(y) + 1.5 - ry;
  const n = Math.max(1, steps | 0), a = (alpha * k) / n;
  for (let i = 0; i < n; i++) {
    const f = 1 - (0.21 * i) / n;
    fx.ellipse(Math.floor(x) + 0.5, cy, Math.max(0.6, rx * f), Math.max(0.6, ry * (1 - (0.5 * i) / n)), color, a);
  }
  return n;
}

/**
 * The shadow a figure throws along the ground from the KEY (directional) light (L3): a
 * streak from the feet in the key's travel direction (sun.dir: +x = to the right, +y = down),
 * length H * |dx| / dy — at least half the figure's height, capped at 3 heights — in two
 * stepped bands (long faint penumbra at 1.5 x the length + short dark core at 0.55 x, no
 * gaussian halo), so it reads as a shadow cast on the road, not a blur. Translucent, depth-tested like contactShadow; call after the figure
 * is drawn. Reads the direction from r.ctx.env.sun.dir (the previous frame's resolved env
 * on the first frame: the direction is stable across frames, so one frame of lag is fine).
 * @param {{ style: (s: any) => any, band: (x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, c: number, a?: number) => any }} fx  r.fx
 * @param {number} x       centre between the feet (world px)
 * @param {number} feetY   the ground row it stands on (world px)
 * @param {number} w       footprint width px
 * @param {number} H       figure height px (shoulder height for a quadruped)
 * @param {[number, number]} dir the key light's travel direction ([dx, dy])
 * @param {number} z       depth: just BEHIND the figure (its z + 0.004)
 * @param {number} [lift]  height of the feet above the ground, px (default 0)
 * @param {number} [alpha] core darkness 0..1 (default 0.7: on a dark road the streak must
 *   still drop two palette steps, not one — the long band alone reads 0.33 over 0.24)
 * @returns {number} the streak length in px (0 when there is no usable key direction)
 */
export function keyCastShadow(fx, x, feetY, w, H, dir, z, lift = 0, alpha = 0.7) {
  if (!dir || !(H > 0) || !(w > 0)) return 0;
  const dx = dir[0], dy = dir[1];
  if (!(dy > 0.05) || Math.abs(dx) < 0.05) return 0;   // sun straight above: no long ground shadow
  const k = Math.max(0, 1 - lift / Math.max(8, w * 1.5));
  if (k <= 0.02) return 0;
  const s = dx > 0 ? 1 : -1;
  const len = Math.max(H * 0.5, Math.min(H * Math.abs(dx) / dy, H * 3));
  const gx = Math.floor(x) + 0.5, gy = Math.floor(feetY) + 2.5;   // centreline on the ground strip below the feet
  FX_SHADOW.z = z;
  fx.style(FX_SHADOW);
  // WO-E2 (2026-12-06): the faint band runs 1.5 x the geometric length — the dark core
  // (0.55 x len) alone drowned in the contact shadow (S1: 17px total, ~9px detached),
  // so the cast shadow did not read as LONG. The faint tail is the penumbra: it starts
  // at the feet with the core and fades out past it, so the streak reads long and
  // detached while the returned len stays the geometric shadow length (H * dx / dy).
  fx.band(gx, gy, gx + s * len * 1.5, gy, 5, 2, 0x000000, alpha * k * 0.6);
  fx.band(gx, gy, gx + s * len * 0.55, gy, 5, 3, 0x000000, alpha * k);
  return Math.round(len);
}

/**
 * The key light's travel direction for the current scene, from the render context
 * (r.ctx.env.sun.dir, set by resolveEnv each frame) — null when the renderer has not
 * resolved an env yet (first frame) or the scene has no key light.
 * @param {any} r renderer (inside scene.render)
 * @returns {[number, number] | null}
 */
export function keyLightDir(r) {
  const sun = r && r.ctx && r.ctx.env && r.ctx.env.sun;
  const d = sun && sun.dir;
  return d && typeof d[0] === 'number' && typeof d[1] === 'number' ? d : null;
}

/**
 * The figure's shadow thrown on the wall behind it by a point light in front of it: its silhouette projected from the
 * light, translucent, with a penumbra. Call after fig.finish(), with the root the figure is drawn at.
 * @param {{ style: (s: any) => any, rect: (x: number, y: number, w: number, h: number, c: number, a?: number) => any }} fx  r.fx
 * @param {import('./figure.js').Figure} fig
 * @param {number} x @param {number} y     the figure's drawn root
 * @param {number} lx @param {number} ly   the light (world px)
 * @param {number} z                       depth just IN FRONT of the receiving wall (Z.WALL − 0.004): hidden behind
 *                                         everything nearer (the figure, props, the floor)
 * @param {number} [depth]  wall distance behind the figure / light distance in front of it (default 0.6: the shadow is
 *                          1.6× the figure, pushed away from the light)
 * @param {number} [alpha]  core darkness (default 0.55; below ~0.35 the palette snap can swallow it)
 * @param {number} [reach]  px from the light where the shadow has faded out (default 160 as at a 360 px short side:
 *                          it scales with the frame, core/scale.js; a number you pass is px of your frame)
 * @param {number} [color]  default 0x000000
 * @returns {number} rects drawn
 */
export function wallShadow(fx, fig, x, y, lx, ly, z, depth = 0.6, alpha = 0.55, reach = 160 * unitOf(), color = 0x000000) {
  const L = fig.G.list, n = L.nSil || L.n;
  if (!n) return 0;
  const cx = x + fig.G.bb[0] - fig.G.ox + (fig.G.bb[2] - fig.G.bb[0]) / 2, cy = y + fig.G.bb[1] - fig.G.oy + (fig.G.bb[3] - fig.G.bb[1]) / 2;
  const d = Math.hypot(cx - lx, cy - ly), k = 1 - d / reach;
  if (k <= 0.02) return 0;
  FX_SHADOW.z = z;
  fx.style(FX_SHADOW);
  let drawn = 0;
  for (let layer = 0; layer < 2; layer++) {
    const s = 1 + depth * (layer ? 1.25 : 1), a = alpha * (k < 1 ? k : 1) * (layer ? 0.5 : 1);
    for (let i = 0; i < n; i++) {
      const X0 = x + L.rx[i], Y0 = y + L.ry[i], X1 = X0 + L.rw[i], Y1 = Y0 + L.rh[i];
      const a0 = Math.floor(lx + (X0 - lx) * s), a1 = Math.floor(lx + (X1 - lx) * s);
      const b0 = Math.floor(ly + (Y0 - ly) * s), b1 = Math.floor(ly + (Y1 - ly) * s);
      if (a1 > a0 && b1 > b0) { fx.rect(a0, b0, a1 - a0, b1 - b0, color, a); drawn++; }
    }
  }
  return drawn;
}

/**
 * A figure's shadow cast ALONG a side-view floor by a point light (a fire or a low lamp: long, pointing away; a light
 * overhead: short, under the feet). Translucent, depth-tested like contactShadow; call after the figure is drawn.
 * @param {{ style: (s: any) => any, ellipse: (x: number, y: number, rx: number, ry: number, c: number, a?: number) => any,
 *   band: (x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, c: number, a?: number) => any }} fx  r.fx
 * @param {number} x       centre between the feet (world px)
 * @param {number} y       the ground row it stands on
 * @param {number} w       footprint width px (≈ 0.5 H for a biped)
 * @param {number} H       the figure's height px
 * @param {number} lx @param {number} ly   the light (world px)
 * @param {number} z       just behind the figure (its z + 0.004); on a thin floor strip set fx.style({ on }) first (scenes.md §8.25)
 * @param {number} [alpha]  core darkness (default 0.45)
 * @param {number} [reach]  px from the light where it has faded out (default 200 as at a 360 px short side, scaled)
 * @param {number} [maxLen] the longest shadow, × H (default 3)
 * @param {number} [color]  default 0x000000
 * @returns {number} length px of the cast part (0: only the contact core, or out of reach)
 */
export function floorShadow(fx, x, y, w, H, lx, ly, z, alpha = 0.45, reach = 200 * unitOf(), maxLen = 3, color = 0x000000) {
  const d = Math.hypot(x - lx, y - H * 0.5 - ly), k = 1 - d / reach;
  if (k <= 0.02 || w < 1) return 0;
  const kk = k < 1 ? k : 1, hL = y - ly, dx = x - lx, cap = maxLen * H;
  let len = hL > H * 1.02 ? Math.abs(dx) * H / (hL - H) : cap;
  if (len > cap) len = cap;
  if (Math.abs(dx) < 0.5) len = 0;
  FX_SHADOW.z = z;
  fx.style(FX_SHADOW);
  const ry = Math.max(1, w * 0.11), gx = Math.floor(x) + 0.5, gy = Math.floor(y) + 0.5;
  fx.ellipse(gx, gy, Math.max(0.6, w * 0.45), ry, color, alpha * kk * 0.5);       // contact core under the feet
  if (len < 1) return 0;
  const s = dx > 0 ? 1 : -1, tip = gx + s * len;
  fx.band(gx, gy, tip, gy, ry * 2.4, ry * 1.4, color, alpha * kk * 0.55);          // the whole cast, fading by layers
  fx.band(gx, gy, gx + s * len * 0.55, gy, ry * 2.2, ry * 1.8, color, alpha * kk * 0.45);
  return Math.round(len);
}
