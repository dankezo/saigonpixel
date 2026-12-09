// @ts-check
// T4sv — Bench kiểm chứng hero SIDE-VIEW (hero-sheet.html + hero-sheet.js).
// Hai scene, chọn bằng ?scene=sheet|select (mặc định sheet):
//   sheet  — model sheet side-view: Dũng + Trang đi 2 hướng E/W (flip
//            nhau, mỗi hướng 2 khung walk phase 0 / 0.5), frame nhảy/rơi
//            rise / apex / fall / land (lái bằng anim record platformer
//            thật qua updateFromPlatformer — đúng đường game chạy),
//            idle, dance 4 frame. Cùng foot row mỗi hàng để kiểm "không
//            bồng khi đổi hướng". Nền là ĐƯỜNG NHỰA ASPHALT body 2 (đúng
//            mặt đường S1) để đo C4 hero-vs-đường trong điều kiện thật.
//   select — đúng màn select của game (src/scenes/select.js).
// Render thật bằng shot.mjs ở 480x270; không chấm bằng code tĩnh.
import {
  createApp, STEP, withUrlEnv, mergeEnv, setFrame,
  bakeScene, parseGrid, layerStack, Z,
  rampFrom, hexToLinear,
  shapeRect, formFlat, paintSurface, bakeOcclusion,
  keyLight, skyGradient,
  createWind, createLife,
} from './engine/pixelcore.js';
import { registerPalettes } from './src/palette.js';
import { STONE, ASPHALT } from './src/palette-spec.js';
import { HeroActor, checkHeroFigure } from './src/hero.js';
import { defaultLook } from './recipes/hero.js';
import { createSelectScene } from './src/scenes/select.js';

const FRAME = { width: 480, height: 270 };
const S = setFrame(FRAME.width, FRAME.height);
void S;
const W = FRAME.width, H = FRAME.height;

registerPalettes();

const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],
  near: 1,
  haze: { preset: 'day', color: hexToLinear(0x808890) },
  light: false,
});
const KEY = keyLight({ azimuth: 120, elevation: 45 });
const ENV = withUrlEnv(STACK.apply(mergeEnv({
  palette: 'saigon',
  sky: { top: hexToLinear(0x29366f), bottom: hexToLinear(0x94b0c2) },
  ambient: { near: [0.2, 0.2, 0.2], far: [0.3, 0.3, 0.3] },
  sun: { color: hexToLinear(0xfff2d8), intensity: 1.0 },
}, KEY)));

// ---- Sheet layout side-view: 4 hàng, cùng foot row mỗi hàng ----
// Chỉ 2 hướng E/W (flip nhau) — walk cycle 4 hướng S/N/E/W của bản
// top-down đã XÓA (SPEC §8). Hàng nhảy/rơi: rise/apex/fall/land.
const DIRS = ['E', 'W'];
const ROW_WALK_DUNG_Y = 100;
const ROW_WALK_TRANG_Y = 150;
const ROW_AIR_DUNG_Y = 200;
const ROW_AIR_TRANG_Y = 250;
const COL_X = (i) => 36 + i * 54;

function makeWalkActor(look, dir, phase) {
  const a = new HeroActor(look, { H: 30 });
  a.dir = dir;
  a.mode = 'walk';
  a.speed = 75;
  a.phase = phase;
  a.pose();
  return a;
}

function makeStillActor(look, mode, dir, danceFrame = 0) {
  const a = new HeroActor(look, { H: 30 });
  a.dir = dir;
  a.mode = mode;
  a.danceFrame = danceFrame;
  a.pose();
  return a;
}

/**
 * Một frame nhảy/rơi lái bằng anim record platformer THẬT (đúng đường
 * game chạy: updateFromPlatformer → rig.states.update). Step 8 tick
 * để blend 4 tick của máy xong hẳn; land: rơi vy 300 10 tick (peak
 * 300 → landK 0.71) rồi 1 tick chạm đất.
 * @param {any} look @param {'rise' | 'apex' | 'fall' | 'land'} state
 * @param {number} x @param {number} y
 */
function makeAirActor(look, state, x, y) {
  const a = new HeroActor(look, { H: 30 });
  a.x = x; a.y = y;
  const air = { x, y, vx: 0, facing: 1, grounded: false };
  if (state === 'land') {
    for (let i = 0; i < 10; i++) a.updateFromPlatformer(1 / 60, { ...air, vy: 300 });
    a.updateFromPlatformer(1 / 60, { x, y, vx: 0, vy: 0, facing: 1, grounded: true });
  } else {
    const vy = state === 'rise' ? -300 : state === 'fall' ? 260 : -20;
    for (let i = 0; i < 8; i++) a.updateFromPlatformer(1 / 60, { ...air, vy });
  }
  return a;
}

let sheetBaked = null;
function bakeSheet() {
  if (sheetBaked) return sheetBaked;
  const rows = [];
  for (let y = 0; y < Math.ceil(H / 8); y++) {
    rows.push(y >= 8 ? '#'.repeat(Math.ceil(W / 8)) : '.'.repeat(Math.ceil(W / 8)));
  }
  sheetBaked = bakeScene({
    seed: 1, view: [W, H], size: [W, H],
    grid: parseGrid(rows),
    layers: STACK.layers,
    stages: [
      {
        name: 'far', paint(ctx) {
          const F = ctx.layers.far;
          skyGradient(F, 0, 0, F.w, F.h, [0x41a6f6, 0x94b0c2, 0xf4f4f4], { seam: 5, warp: 6, seed: ctx.seed });
        },
      },
      {
        name: 'surface', paint(ctx) {
          const P = ctx.layers.surface;
          // ĐƯỜNG NHỰA đúng mặt đường S1 (ASPHALT body 2) — đo C4 trong
          // điều kiện thật, không đo trên vỉa hè sáng như sheet T4 cũ.
          paintSurface(P, shapeRect(0, 64, W, H - 64), formFlat(),
            { ramp: ASPHALT, body: 2, occ: 255, seed: 3 }, { z: Z.SURFACE });
          for (const y of [ROW_WALK_DUNG_Y, ROW_WALK_TRANG_Y, ROW_AIR_DUNG_Y, ROW_AIR_TRANG_Y]) {
            paintSurface(P, shapeRect(0, y, W, 1), formFlat(),
              { ramp: STONE, body: 2, occ: 0 }, { z: Z.SURFACE });
          }
          bakeOcclusion(P, { reach: 4 });
        },
      },
    ],
  });
  return sheetBaked;
}

const wind = createWind({ x: S.len(10), gust: S.len(16), seed: 1 });
const life = createLife({ wind, view: [W, H], seed: 1 });
const CAM = { x: 0, y: 0 };

/** @type {Array<{ a: HeroActor, x: number, y: number, tag: string }>} */
let figures = [];
let dungWalkE = null;
let trangWalkE = null;
let dungRise = null;
let dungLand = null;

function buildFigures() {
  figures = [];
  const dung = defaultLook('dung');
  const trang = defaultLook('trang');
  DIRS.forEach((dir, d) => {
    [0, 0.5].forEach((phase, p) => {
      const a = makeWalkActor(dung, dir, phase);
      const x = COL_X(d * 2 + p);
      a.x = x; a.y = ROW_WALK_DUNG_Y;
      figures.push({ a, x, y: ROW_WALK_DUNG_Y, tag: `dung-walk-${dir}-${phase}` });
      if (dir === 'E' && phase === 0) dungWalkE = a;
    });
  });
  DIRS.forEach((dir, d) => {
    [0, 0.5].forEach((phase, p) => {
      const a = makeWalkActor(trang, dir, phase);
      const x = COL_X(d * 2 + p);
      a.x = x; a.y = ROW_WALK_TRANG_Y;
      figures.push({ a, x, y: ROW_WALK_TRANG_Y, tag: `trang-walk-${dir}-${phase}` });
      if (dir === 'E' && phase === 0) trangWalkE = a;
    });
  });
  // Hàng 3: Dũng air E — rise / apex / fall / land + idle.
  for (const [i, st] of ['rise', 'apex', 'fall', 'land'].entries()) {
    const x = COL_X(i);
    const a = makeAirActor(dung, st, x, ROW_AIR_DUNG_Y);
    figures.push({ a, x, y: ROW_AIR_DUNG_Y, tag: `dung-air-${st}` });
    if (st === 'rise') dungRise = a;
    if (st === 'land') dungLand = a;
  }
  const idleDung = makeStillActor(dung, 'idle', 'E');
  idleDung.x = COL_X(4); idleDung.y = ROW_AIR_DUNG_Y;
  figures.push({ a: idleDung, x: COL_X(4), y: ROW_AIR_DUNG_Y, tag: 'dung-idle-E' });
  // Hàng 4: Trang air E — rise / apex / fall / land + dance frame 1.
  for (const [i, st] of ['rise', 'apex', 'fall', 'land'].entries()) {
    const x = COL_X(i);
    const a = makeAirActor(trang, st, x, ROW_AIR_TRANG_Y);
    figures.push({ a, x, y: ROW_AIR_TRANG_Y, tag: `trang-air-${st}` });
  }
  const danceTrang = makeStillActor(trang, 'dance', 'E', 1);
  danceTrang.x = COL_X(4); danceTrang.y = ROW_AIR_TRANG_Y;
  figures.push({ a: danceTrang, x: COL_X(4), y: ROW_AIR_TRANG_Y, tag: 'trang-dance-1' });
}

function sheetScene(app) {
  return {
    camera: CAM,
    enter() {
      bakeSheet();
      app.renderer?.setEnvironment(ENV);
      app.renderer?.preloadPalette('saigon');
      app.setLayers(sheetBaked);
      buildFigures();
    },
    update(dt) {
      life.update(dt, CAM);
    },
    render(r) {
      life.draw(r.batch, 0, r.camera);
      // Bài học T2: render() PHẢI gọi life.lights(r) dù không có lamp kit.
      life.lights(r);
      for (const f of figures) f.a.draw(r, f.x, f.y);
    },
    drawUi(ui) {
      // (4 nhãn debug 'DUNG/TRANG - DI BO/NHAY...' cũ đã bỏ ở UI fixup
      // bench hero/life: chúng tự tạo theme riêng, vi phạm U1 ngoài
      // game — bench không được vẽ nhãn riêng, như đã làm ở t11-sheet.js
      // vòng title r1 và t9b-sheet.js.)
    },
    boxes() {
      if (!dungWalkE || !trangWalkE || !dungRise || !dungLand) return [];
      const b1 = dungWalkE.bounds();
      const b2 = trangWalkE.bounds();
      const b3 = dungRise.bounds();
      const b4 = dungLand.bounds();
      return [
        { name: 'hero-dung', x: b1.x, y: b1.y, w: b1.w, h: b1.h, role: 'hero', state: 'run' },
        { name: 'hero-trang', x: b2.x, y: b2.y, w: b2.w, h: b2.h, role: 'hero', state: 'run' },
        { name: 'hero-rise', x: b3.x, y: b3.y, w: b3.w, h: b3.h, role: 'hero', state: 'rise' },
        { name: 'hero-land', x: b4.x, y: b4.y, w: b4.w, h: b4.h, role: 'hero', state: 'land' },
      ];
    },
    inspect() {
      const bg = ASPHALT[2];
      const check = (a) => {
        const rep = checkHeroFigure(a, bg);
        return { ok: rep.ok, problems: rep.problems ?? [] };
      };
      const footRows = [...new Set(figures.map((f) => f.y))].sort((x, y) => x - y);
      const heights = [...new Set(figures.map((f) => Math.round(f.a.bounds().h)))];
      return {
        sheet: 'hero-t4sv', verify: 't4sv-sheet',
        figures: figures.length,
        footRows, heights,
        dirs: DIRS,
        airStates: figures.filter((f) => f.tag.includes('-air-')).map((f) => `${f.tag}:${f.a.airState}`),
        dungWalkE: dungWalkE ? check(dungWalkE) : null,
        trangWalkE: trangWalkE ? check(trangWalkE) : null,
        danceFrames: [0, 1, 2, 3],
        walkPhases: [0, 0.5],
      };
    },
  };
}

const initial = new URLSearchParams(location.search).get('scene') || 'sheet';
const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('view'));
const app = await createApp({
  canvas, ...FRAME, seed: 1,
  scenes: {
    sheet: sheetScene,
    select: (a) => createSelectScene(a, ENV, () => a.switchTo('sheet')),
  },
  initial,
  rendererOptions: { depth: STACK.depth },
  audio: { manifest: {}, storageKey: 'saigon-pixel-core.audio' },
});
app.start();
canvas.focus();
