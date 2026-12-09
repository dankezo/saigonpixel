// @ts-check
// T9b — Bench kiểm chứng hazards presentation (t9b-sheet.html +
// t9b-sheet.js). Bốn scene, chọn bằng ?scene=sheet|struggle|ambulance|hud:
//   sheet     — sprite profile side-view: xe máy 2 hướng, ô tô, chó
//               (figure createQuadruped T9a, pose đuổi), trộm 2 khung
//               chân, hero Dũng làm thước so. Tất cả chân chạm đất y=200.
//   struggle  — modal giằng co thật (createStruggleModal): thanh 66/100,
//               hướng bấm tiếp THEO là TRAI, 2 nút cảm ứng TRAI/PHAI.
//   ambulance — màn cấp cứu thật (createAmbulanceScene): phase siren,
//               fade đen + xe cấp cứu 2x + đèn nhấp nháy.
//   hud       — 3 chip đồng hồ cúp: READY / RIDE 0:17 / HOI 0:42.
// Render thật bằng shot.mjs / __px.capture ở 480x270; không chấm bằng
// code tĩnh. ?paused=1 giữ nguyên khung hình để chụp.
import {
  createApp, setFrame, withUrlEnv, mergeEnv,
  bakeScene, parseGrid, layerStack, Z,
  rampFrom, hexToLinear,
  shapeRect, formFlat, paintSurface, bakeOcclusion,
  keyLight, skyGradient,
  createWind, createLife,
} from './engine/pixelcore.js';
import { registerPalettes } from './src/palette.js';
import { STONE, ASPHALT } from './src/palette-spec.js';
import { HeroActor } from './src/hero.js';
import { defaultLook } from './recipes/hero.js';
import { createDog } from './src/dog.js';
import { createHazards, createThief } from './src/hazards.js';
import { createStruggleModal } from './src/struggle.js';
import { createFaint, createAmbulanceScene } from './src/ambulance.js';
import { createCub } from './src/cub.js';
import { drawCubClock, cubClockText } from './src/hud.js';
import {
  paintBike, paintCar, paintThief, paintShadow, drawDog, batchRect,
} from './recipes/hazards.js';

const FRAME = { width: 480, height: 270 };
const S = setFrame(FRAME.width, FRAME.height);
void S;
const W = FRAME.width, H = FRAME.height;
const GROUND_Y = 200;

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

let roadBaked = null;
function bakeRoad() {
  if (roadBaked) return roadBaked;
  const rows = [];
  for (let y = 0; y < Math.ceil(H / 8); y++) {
    rows.push(y >= 8 ? '#'.repeat(Math.ceil(W / 8)) : '.'.repeat(Math.ceil(W / 8)));
  }
  roadBaked = bakeScene({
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
          paintSurface(P, shapeRect(0, 64, W, H - 64), formFlat(),
            { ramp: ASPHALT, body: 2, occ: 255, seed: 3 }, { z: Z.SURFACE });
          paintSurface(P, shapeRect(0, GROUND_Y, W, 1), formFlat(),
            { ramp: STONE, body: 2, occ: 0 }, { z: Z.SURFACE });
          bakeOcclusion(P, { reach: 4 });
        },
      },
    ],
  });
  return roadBaked;
}

const wind = createWind({ x: S.len(10), gust: S.len(16), seed: 1 });
const life = createLife({ wind, view: [W, H], seed: 1 });
const CAM = { x: 0, y: 0 };

function setupScene(app) {
  bakeRoad();
  app.renderer?.setEnvironment(ENV);
  app.renderer?.preloadPalette('saigon');
  app.setLayers(roadBaked);
}

function baseRender(r) {
  life.draw(r.batch, 0, r.camera);
  life.lights(r);
}

// ---- sheet: sprite hazards profile side-view trên mặt đất ----
let sheetDog = null;
let sheetHero = null;

function sheetScene(app) {
  return {
    camera: CAM,
    enter() {
      setupScene(app);
      sheetDog = createDog({ x: 205, groundY: GROUND_Y, heroSpeed: 120 });
      // Hero đứng gần (trong 80px) để chó vào pose đuổi (walk, quay phải).
      for (let i = 0; i < 10; i++) sheetDog.update(1 / 60, { x: 250, y: 184, w: 12, h: 16 });
      sheetHero = new HeroActor(defaultLook('dung'), { H: 30 });
      sheetHero.setMode('walk', 'E');
      sheetHero.phase = 0;
      sheetHero.speed = 75;
      sheetHero.pose();
    },
    update(dt) { life.update(dt, CAM); },
    render(r) {
      baseRender(r);
      const B = batchRect(r.batch);
      paintShadow(B, 42, GROUND_Y, 24);
      paintBike(B, 30, GROUND_Y, 1, 0);
      paintShadow(B, 92, GROUND_Y, 24);
      paintBike(B, 80, GROUND_Y, -1, 4);
      paintShadow(B, 152, GROUND_Y, 44);
      paintCar(B, 130, GROUND_Y, 1, 0);
      if (sheetDog) drawDog(r, sheetDog);
      paintShadow(B, 292, GROUND_Y, 8);
      paintThief(B, 288, GROUND_Y, 1, 0);
      paintShadow(B, 316, GROUND_Y, 8);
      paintThief(B, 312, GROUND_Y, 1, 1);
      if (sheetHero) sheetHero.draw(r, 380, GROUND_Y);
    },
    drawUi(ui) {
      // (Nhãn debug 'T9b - HAZARDS PROFILE...' + tên từng sprite cũ đã bỏ
      // ở UI fixup bench t9b: chúng tự tạo theme riêng, vi phạm U1 ngoài
      // game — bench không được vẽ nhãn riêng, như đã làm ở t11-sheet.js
      // vòng title r1, xem QA-RESULTS-UI-title-r1 §8 work order 1.)
    },
    boxes() {
      return [
        { name: 'bike-right', x: 30, y: GROUND_Y - 12, w: 24, h: 12, role: 'hazard', state: 'bike' },
        { name: 'bike-left', x: 80, y: GROUND_Y - 12, w: 24, h: 12, role: 'hazard', state: 'bike' },
        { name: 'car', x: 130, y: GROUND_Y - 20, w: 44, h: 20, role: 'hazard', state: 'car' },
        { name: 'dog', x: 205, y: GROUND_Y - 12, w: 20, h: 12, role: 'hazard', state: 'dog' },
        { name: 'thief-0', x: 288, y: GROUND_Y - 16, w: 8, h: 16, role: 'hazard', state: 'thief' },
        { name: 'thief-1', x: 312, y: GROUND_Y - 16, w: 8, h: 16, role: 'hazard', state: 'thief' },
        { name: 'hero-dung', x: 372, y: GROUND_Y - 30, w: 16, h: 30, role: 'hero', state: 'run' },
      ];
    },
    inspect() {
      return {
        sheet: 't9b-hazards', groundY: GROUND_Y,
        dogState: sheetDog ? sheetDog.state : null,
        dogDir: sheetDog ? sheetDog.dir : null,
        sprites: ['bike-right', 'bike-left', 'car', 'dog', 'thief-0', 'thief-1', 'hero-dung'],
      };
    },
  };
}

// ---- struggle: modal giằng co thật, đóng băng ở 66/100 ----
// update() ủy quyền cho modal.update (chạy logic giằng co + đọc phím/
// cảm ứng); với ?paused=1 update không chạy nên ảnh tĩnh vẫn đóng băng.
function struggleScene(app) {
  const hz = createHazards({ groundY: GROUND_Y, minX: 0, maxX: 480 });
  const thief = createThief({ x: 220, groundY: GROUND_Y });
  hz.addThief(thief);
  hz.startStruggle(thief);
  const s = hz.struggle;
  for (const d of ['left', 'right', 'left', 'right', 'left', 'right']) s.press(d);
  const modal = createStruggleModal(app, { hazards: hz, onDone: () => {} });
  let hero = null;
  return {
    camera: CAM,
    enter() {
      setupScene(app);
      hero = new HeroActor(defaultLook('dung'), { H: 30 });
      hero.setMode('idle', 'W');
      hero.pose();
      modal.enter();
    },
    update(dt) { modal.update(dt); },
    render(r) {
      baseRender(r);
      const B = batchRect(r.batch);
      paintThief(B, 220, GROUND_Y, 1, 0);
      if (hero) hero.draw(r, 300, GROUND_Y);
    },
    drawUi(ui) { modal.drawUi(ui); },
    boxes() { return []; },
    inspect() { return modal.inspect(); },
  };
}

// ---- ambulance: màn cấp cứu thật, đóng băng ở phase siren ----
function ambulanceScene(app) {
  const fakeStore = { data: { checkpoint: null }, save() {}, load() {} };
  const faint = createFaint({
    store: fakeStore, sceneId: 's1',
    fallback: { x: 24, y: 200, layer: 0 },
    onEvent: () => {},
  });
  faint.start('car');
  faint.update(0.5); // fade 0.5s xong -> phase 'siren'
  let respawnPoint = null;
  const modal = createAmbulanceScene(app, faint, {
    onRespawn: (p) => { respawnPoint = p; },
    onDone: () => {},
  });
  return {
    camera: CAM,
    enter() {
      setupScene(app);
      modal.enter();
    },
    update(dt) { modal.update(dt); },
    render(r) { baseRender(r); },
    drawUi(ui) { modal.drawUi(ui); },
    boxes() { return []; },
    inspect() {
      return {
        ...modal.inspect(),
        respawnPoint: faint.respawnPoint(),
        respawnedViaCallback: respawnPoint,
      };
    },
  };
}

// ---- hud: 3 chip đồng hồ cúp ----
function hudScene(app) {
  const cubReady = createCub();
  const cubRide = createCub();
  cubRide.startRide();
  cubRide.update(3); // còn 17s
  const cubCool = createCub();
  cubCool.startRide();
  cubCool.update(20); // hết RIDE -> COOLDOWN 60s
  cubCool.update(18); // còn 42s
  return {
    camera: CAM,
    enter() { setupScene(app); },
    update(dt) { life.update(dt, CAM); },
    render(r) { baseRender(r); },
    drawUi(ui) {
      // (Nhãn debug 'READY' / 'RIDE...' / 'COOLDOWN...' + header 'T9b -
      // DONG HO CUP...' cũ đã bỏ ở UI fixup bench t9b — tự tạo theme
      // riêng, vi phạm U1 ngoài game; chỉ giữ 3 drawCubClock thật.)
      drawCubClock(ui, cubReady, 40, 60);
      drawCubClock(ui, cubRide, 40, 100);
      drawCubClock(ui, cubCool, 40, 140);
    },
    boxes() { return []; },
    inspect() {
      return {
        hud: 'cub-clock',
        ready: cubClockText(cubReady),
        ride: cubClockText(cubRide),
        cooldown: cubClockText(cubCool),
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
    struggle: struggleScene,
    ambulance: ambulanceScene,
    hud: hudScene,
  },
  initial,
  rendererOptions: { depth: STACK.depth },
  audio: { manifest: {}, storageKey: 'saigon-pixel-core.audio' },
});
app.start();
canvas.focus();
