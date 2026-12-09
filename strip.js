// @ts-check
// T2 test strip (P1) — ONE shape through the whole pipeline at the final
// frame size 480x270: form -> material -> key -> fill -> lamps ->
// cast/contact -> air -> reflections -> bloom -> snap -> 1 motion operator.
//
// Shape: MAI NGOI (pitched tile roof, recipes/test-strip.js) — see the
// recipe for why the roof, not the brick wall. The strip is a bench, not a
// landmark: no landmark is drawn here (BANNED until the strip passes).
// Layout (locked camera, layer px = screen px):
//   far plane : sky gradient + distant skyline silhouette (calm, hazed)
//   mid plane : one calm roofline silhouette (depth band, haze)
//   play plane: stucco wall (occ 0) + gable roof (OCC_CAST) + asphalt
//               ground (occ 255) + wet reflective band + street lamp
//               (emissive + real light) + cloth banner warped by the one
//               shared wind (the single motion operator).
import {
  createApp, STEP, withUrlEnv, mergeEnv, setFrame,
  bakeScene, parseGrid, layerStack, Z, OCC_CAST,
  rampFrom, hexToLinear,
  valueNoise, shapeRect, shapePoly, shapeEdge, shapeOp, formFlat, formPlane, formRidged, formRelief,
  patternOf, paintSurface, bakeOcclusion, bakeCast, bakeReflection,
  keyLight, skyGradient, mixHex,
  createWind, createLife, createField, createWarp, createSprite, materialCount,
} from './engine/pixelcore.js';
import { registerPalettes } from './src/palette.js';
import { ROOF, STUCCO, STONE, ASPHALT, LAMP_DAY, INK } from './src/palette-spec.js';
import { paintRoof } from './recipes/test-strip.js';

const FRAME = { width: 480, height: 270 }; // px:size — frame nội bộ cuối
const S = setFrame(FRAME.width, FRAME.height), px = S.px;
const W = FRAME.width, H = FRAME.height;

// ---- Layout (shares of the frame; sizes through S) ----
const GROUND_Y = Math.round(H * 0.81);          // 218: top of the street
const WALL = { x: 60, y: 120, w: 240, h: GROUND_Y - 120 }; // stucco wall
const APEX = [WALL.x + WALL.w / 2, 52];          // roof ridge peak
const LAMP = { x: 348, y: GROUND_Y };            // street lamp post foot
const LAMP_HEAD = { x: LAMP.x, y: 150 };         // emissive lamp head
const BANNER = { x: 252, y: 120, w: 38, h: 30 };// cloth banner under the eave

registerPalettes();

// ---- Layer stack + light env (DECISIONS.md: key az 120 / el 45, warm
// white #fff2d8; fill near 0.2 / far 0.3; haze #808890 0.2 -> 0.6) ----
// Haze: preset 'day' with the locked colour #808890 (DECISIONS.md). The raw
// shares (to 0.6) lifted black to mid 0.18 and washed the far planes out
// (round r02: dark share 0.4% vs 8.5%, L p5 23 vs 13); the day preset fits
// the shares to a floor instead (black stays under 0.10 near / 0.42 far).
const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],
  near: 1,
  // haze preset 'day' fits the shares to a floor (same colour #808890);
  // light: false — the preset would also bring a drifting cloud cookie,
  // but the strip's key is fixed per DECISIONS (az 120 / el 45, no cookie).
  haze: { preset: 'day', color: hexToLinear(0x808890) },
  light: false,
});
const KEY = keyLight({ azimuth: 120, elevation: 45 });
const ENV = withUrlEnv(STACK.apply(mergeEnv({
  palette: 'saigon',
  sky: { top: hexToLinear(0x29366f), bottom: hexToLinear(0x94b0c2) },
  ambient: { near: [0.2, 0.2, 0.2], far: [0.3, 0.3, 0.3] },
  sun: { color: hexToLinear(0xfff2d8), intensity: 1.0 },
  bloom: { threshold: 0.9, intensity: 1.2, radius: S.len(6) },
  grade: { dither: 0.04, ditherFar: 0 },
}, KEY)));
const DIR = KEY.sun.dir; // the way the key light travels (for bakeCast)

// ---- Bake: one stage per plane, far -> near ----
const GRID_ROWS = [];
for (let y = 0; y < Math.ceil(H / 8); y++) {
  GRID_ROWS.push(y >= Math.floor(GROUND_Y / 8) ? '#'.repeat(Math.ceil(W / 8)) : '.'.repeat(Math.ceil(W / 8)));
}
const GRID = parseGrid(GRID_ROWS);

const BAKED = bakeScene({
  seed: 1, view: [W, H], size: [W, H], grid: GRID,
  layers: STACK.layers,
  stages: [
    {
      name: 'far', paint(ctx) {
        const F = ctx.layers.far;
        skyGradient(F, 0, 0, F.w, F.h, [0x41a6f6, 0x94b0c2, 0xf4f4f4], { seam: 5, warp: 6, seed: ctx.seed });
        // Distant skyline: one calm silhouette, 2 tones, in the layer's own px.
        const top = new Int16Array(F.w);
        for (let x = 0; x < F.w; x++) {
          top[x] = Math.round(F.h * (0.62 + 0.08 * valueNoise(x * 0.02, 0, ctx.seed)));
        }
        const ridge = shapePoly([0, F.h, 0, top[0], ...Array.from({ length: F.w }, (_, x) => [x, top[x]]).flat(), F.w, F.h]);
        // A far mass is still a SURFACE: a relief form gives the key normals
        // to model (a flat fill takes one light value: round r02, far 0% normals).
        paintSurface(F, ridge, formRelief({ shape: ridge, round: px(36), bumps: [[0.012 / S.k, S.len(14)], [0.04 / S.k, S.len(6)]], seed: ctx.seed }),
          { ramp: STONE, body: 1, pattern: patternOf('grain', { cell: [px(56), px(5)], small: 0, seed: ctx.seed + 5 }), detail: STACK.planes[1].detail, seed: ctx.seed });
      },
    },
    {
      name: 'mid', paint(ctx) {
        const M = ctx.layers.mid;
        // One calm roofline silhouette behind the play building: depth band.
        const roofline = shapePoly([0, M.h, 0, M.h - 46, 90, M.h - 46, 130, M.h - 70, 170, M.h - 46, M.w, M.h - 46, M.w, M.h]);
        paintSurface(M, roofline, formRelief({ shape: roofline, round: px(24), bumps: [[0.02 / S.k, S.len(10)], [0.06 / S.k, S.len(5)]], seed: ctx.seed }),
          { ramp: STONE, body: 1, detail: STACK.planes[0].detail, seed: ctx.seed });
        bakeOcclusion(M, { reach: px(4) });
      },
    },
    {
      name: 'surface', paint(ctx) {
        const P = ctx.layers.surface;
        // --- Ground: asphalt slab (occ 255), body 0 — the darkest step: a
        // street under a bright day is dark asphalt, and the strip needs real
        // darks (round r03: dark share 0.36% vs 8.5%). Top 2px stay a lit
        // plane facing up (body 2).
        paintSurface(P, shapeRect(0, GROUND_Y, W, H - GROUND_Y), formFlat(),
          { ramp: ASPHALT, body: 0, pattern: patternOf('grain', { cell: [px(24), px(6)], small: 0, seed: 3 }), occ: 255, seed: 3 },
          { z: Z.SURFACE });
        paintSurface(P, shapeRect(0, GROUND_Y, W, 2), formPlane({ pitch: 60 }),
          { ramp: ASPHALT, body: 2, occ: 255 }, { z: Z.SURFACE, ztest: false });
        // --- Wet band (reflective): the street in front of the building.
        // reflect + low receive + gloss, so the lamp shows as light, not mud.
        paintSurface(P, shapeRect(0, GROUND_Y + 2, W, 40), formFlat(),
          { ramp: ASPHALT, body: 1, occ: 255, light: { reflect: 0.6, receive: 0.4, gloss: 0.4 } },
          { z: Z.SURFACE, ztest: false });
        // --- Wall: stucco, face-on, panels, occ 0 (a front the light lands on).
        // The door is a real opening: subtracted from the wall shape, the dark
        // rect behind it shows through the hole (a rect painted over a solid
        // wall at a farther z fails the z-test and stays invisible).
        const doorRect = shapeRect(WALL.x + 92, WALL.y + 50, 30, WALL.h - 50);
        const wallShape = shapeOp(shapeRect(WALL.x, WALL.y, WALL.w, WALL.h), doorRect, 'sub');
        paintSurface(P, wallShape, formFlat({ origin: [WALL.x, WALL.y] }),
          { ramp: STUCCO, body: 2, pattern: patternOf('panels', { cell: [px(18), px(12)], seed: 5 }), wear: 0.15, occ: 0, seed: 5 },
          { z: Z.WALL });
        // --- Door recess: dark opening cut into the wall (contact shade at its foot).
        // INK, not a stucco step: a doorway interior is dark, and the strip
        // needs a real dark (round r03). The orange step read as a flat panel.
        P.brush({ z: Z.WALL + 0.02, occ: 0 });
        P.rect(WALL.x + 92, WALL.y + 50, 30, WALL.h - 50, INK);
        // --- The shape: the roof (recipe). Two slopes, one fold.
        paintRoof(P, S, { apex: APEX, eaveL: [WALL.x, WALL.y], eaveR: [WALL.x + WALL.w, WALL.y] }, { ramp: ROOF, seed: 7 });
        // --- Street lamp: post (2px line weight) + emissive head.
        P.brush({ z: Z.PROP, occ: 0 });
        P.rect(LAMP.x - 1, LAMP_HEAD.y, 2, LAMP.y - LAMP_HEAD.y, ASPHALT[1]);
        P.rect(LAMP.x - 4, LAMP_HEAD.y - 4, 8, 2, ASPHALT[1]);
        P.brush({ z: Z.PROP, occ: 0, emis: 230 }); // glowing px: emissive, no occluder
        P.rect(LAMP_HEAD.x - 3, LAMP_HEAD.y - 2, 6, 4, 0xffcd75);
        P.brush({ z: Z.SURFACE, occ: 255, emis: 0 });
        // --- Light operators, baked, in order (light.md): cast, then contact.
        bakeCast(P, { dir: DIR });            // the roof's ridges + eave onto the wall
        bakeOcclusion(P, { reach: px(4) });   // foot of wall/roof/door, joints
        // --- Reflection: the wall + roof mirrored in the wet band, AFTER
        // everything it shows is painted (onMat: only the wet material).
        bakeReflection(P, P, {
          axis: 'y', line: GROUND_Y, x: 0, y: GROUND_Y, w: W, h: 42,
          onMat: true, gap: 0.3, jitter: 1, stretch: 0.6, strength: 0.6,
          tone: (c, under, reflect) => mixHex(under, c, reflect),
        });
      },
    },
  ],
});

// ---- Motion: ONE wind, ONE field, ONE warp (the cloth banner) ----
// Red-orange cloth (ROOF ramp), NOT blue: on the yellow wall a blue banner
// reads as a window; a terracotta banner reads as hanging cloth.
const bannerArt = createSprite(BANNER.w, BANNER.h, { z: Z.PROP });
paintSurface(bannerArt, shapeEdge(shapeRect(0, 0, BANNER.w, BANNER.h), { kind: 'scallop', sides: 'bottom', amp: px(4), cell: px(10), seed: 9 }),
  formRidged(formFlat(), { along: 'v', period: px(6), profile: 'round' }),
  { ramp: ROOF, body: 2, pattern: patternOf('streaks', { along: 'v', cell: [px(3), px(20)], seed: 9 }), seed: 9 });

/** Build the living world fresh (same seed = same motion again). */
function createWorld() {
  const wind = createWind({ x: S.len(10), gust: S.len(16), seed: 1 });
  const life = createLife({ wind, view: [W, H], seed: 1 });
  const air = life.add(createField('wind', { amp: px(3) })); // the ONE wind, as px
  const banner = life.add(createWarp({
    layer: BAKED.buffers.surface, name: 'surface', art: bannerArt,
    x: BANNER.x, y: BANNER.y, field: air, axis: 'rows', pin: 'top',
    amp: px(3), gain: 1.4,
  }));
  const dispose = () => { banner.remove(); };
  return { wind, life, air, banner, dispose };
}

let world = createWorld();
const lifeStats = () => world.life.stats;
const CAM = { x: 0, y: 0 }; // locked camera, shared by scene + life updates

/** @param {any} app */
function stripScene(app) {
  return {
    camera: CAM, // locked: layer px = screen px
    enter() {
      app.renderer?.setEnvironment(ENV);
      app.renderer?.preloadPalette('saigon');
      app.setLayers(BAKED);
    },
    update(/** @type {number} */ dt) {
      world.life.update(dt, CAM);
    },
    time(/** @type {number} */ t) {
      world.dispose();
      world = createWorld();
      for (let n = Math.round(t / STEP); n > 0; n--) world.life.update(STEP, CAM);
    },
    render(/** @type {any} */ r) {
      world.life.draw(r.batch, 0, r.camera);
      // life.lights(r) is what SYNCs painted kits (the warp) to the GPU:
      // without it the warp's new shifts never upload and the banner stays
      // at its first-flushed pose. (Starter calls it in sim.draw too.)
      world.life.lights(r);
      // The one lamp: a real point light, its pool lands on wall + roof + ground.
      r.addLight({ x: LAMP_HEAD.x, y: LAMP_HEAD.y, color: LAMP_DAY, intensity: 1.6, radius: px(130), kind: 'point' });
    },
    inspect() { return { strip: 'roof', shape: 'mai-ngoi', verify: 't2-strip', materials: materialCount(), palette: 132, warpShifts: Array.from(world.banner.shifts) }; },
    boxes() { return [{ name: 'roof', x: WALL.x, y: APEX[1], w: WALL.w, h: WALL.h + (WALL.y - APEX[1]) }]; },
  };
}

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('view'));
const app = await createApp({
  canvas, ...FRAME, seed: 1,
  scenes: { strip: stripScene },
  initial: 'strip',
  rendererOptions: { depth: STACK.depth },
  audio: { manifest: {}, storageKey: 'saigon-pixel-core.audio' },
});
if (/** @type {any} */ (globalThis).__px) /** @type {any} */ (globalThis).__px.life = () => lifeStats();
app.start();
canvas.focus();
