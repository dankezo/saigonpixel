// @ts-check
// T10 — Bench kiểm chứng hệ thống life (ui): 3 scene, chọn bằng
// ?scene=life-s1|life-river|life-night (mặc định life-s1):
//   life-s1    S1 ngày: mây + chim trên dây + 3 đèn POI (plan.json L7) +
//              cỏ Dinh đung đưa + 3 người qua đường (đi/đứng-vẫy/ngồi) +
//              props T10 (bảng hiệu, xe đậu, gánh hàng).
//   life-river S3/S5: mặt nước sông (swell + mirror) + mây + chim + đèn bờ.
//   life-night S6 Bùi Viện đêm: đám đông drawTiny + biển neon flicker +
//              đèn đêm proximity + người qua đường.
// Hero đi bằng mover top-down hiện tại của game (như S1) + demo timeline
// giữ phải (?demo=1) để record.mjs quay clip 10s; lamp proximity đo theo
// trục X của mover. window.__px.life để round.mjs đọc life row.
// Render thật bằng shot.mjs / record.mjs ở 480x270; không chấm code tĩnh.
import {
  createApp, setFrame, bakeScene, parseGrid, layerStack, Z, keyLight,
  mergeEnv, withUrlEnv, hexToLinear, skyGradient,
} from './engine/pixelcore.js';
import { registerPalettes } from './src/palette.js';
import { WATER } from './src/palette-spec.js';
import { createTopDownMover, createTopDownCamera, worldFromGrid } from './src/mover.js';
import { HeroActor, loadHeroLook, heroStore } from './src/hero.js';
import {
  S1, paintStreet, paintDinhLawn, paintDinh, paintCathedral,
  paintPostOffice, paintTrees, paintLamps, paintStreetProps, paintPedestrians,
  paintFarSkyline, paintMidRoofline,
} from './recipes/landmarks.js';
import { paintSignBoard, paintParkedBike, paintVendorStall } from './recipes/props.js';
import { createGameLife, S1_POI_LAMPS } from './src/life.js';

const FRAME = { width: 480, height: 270 };
const S = setFrame(FRAME.width, FRAME.height);
void S;
const VIEW_W = 480, VIEW_H = 270;
const SCENE_W = S1.W, SCENE_H = S1.H;

registerPalettes();

const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],
  near: 1,
  haze: { preset: 'day', color: hexToLinear(0x94b0c2) },
  light: false,
});
const KEY = keyLight({ azimuth: 120, elevation: 45 });
const ENV_DAY = withUrlEnv(STACK.apply(mergeEnv({
  palette: 'saigon',
  sky: { top: hexToLinear(0x29366f), bottom: hexToLinear(0x94b0c2) },
  ambient: { near: [0.2, 0.2, 0.2], far: [0.3, 0.3, 0.3] },
  sun: { color: hexToLinear(0xfff2d8), intensity: 1.0 },
  bloom: { threshold: 0.9, intensity: 1.2, radius: 6 },
  grade: { dither: 0.04, ditherFar: 0 },
}, KEY)));
// Đêm (bench T10 — env đêm đầy đủ thuộc T8, đây chỉ đủ tối để neon +
// crowd đọc được): trời Jeepers12 tối, ambient 0.5/0.25, nắng 0.15.
const ENV_NIGHT = withUrlEnv(STACK.apply(mergeEnv({
  palette: 'saigon',
  sky: { top: hexToLinear(0x081431), bottom: hexToLinear(0x312441) },
  ambient: { near: [0.5, 0.5, 0.5], far: [0.25, 0.25, 0.25] },
  sun: { color: hexToLinear(0xfff2d8), intensity: 0.15 },
  bloom: { threshold: 0.9, intensity: 1.2, radius: 6 },
  grade: { dither: 0.04, ditherFar: 0 },
}, KEY)));

function buildRows() {
  const rows = [];
  for (let y = 0; y < 34; y++) {
    let row = '';
    for (let x = 0; x < 150; x++) {
      let ch = '.';
      if (y <= 23 || y === 33 || x === 0 || x === 149) ch = '#';
      row += ch;
    }
    rows.push(row);
  }
  return rows;
}

let BAKED_DAY = null;
let BAKED_RIVER = null;

/** Bake chung S1 (ngày + đêm dùng chung art, khác env). */
function bakeS1Base() {
  if (BAKED_DAY) return BAKED_DAY;
  const grid = parseGrid(buildRows());
  BAKED_DAY = bakeScene({
    seed: 1, view: [VIEW_W, VIEW_H], size: [SCENE_W, SCENE_H],
    grid, layers: STACK.layers,
    stages: [
      {
        name: 'far', paint(ctx) {
          const F = ctx.layers.far;
          const skyH = Math.round(F.h * 0.52);
          skyGradient(F, 0, 0, F.w, skyH, [0x41a6f6, 0x94b0c2, 0xf4f4f4], { seed: ctx.seed });
          paintFarSkyline(F, ctx.seed);
        },
      },
      { name: 'mid', paint(ctx) { paintMidRoofline(ctx.layers.mid, ctx.seed); } },
      {
        name: 'surface', paint(ctx) {
          const P = ctx.layers.surface;
          paintStreet(P, S);
          paintDinhLawn(P);
          paintDinh(P, S);
          paintCathedral(P, S);
          paintPostOffice(P, S);
          paintTrees(P);
          paintLamps(P);
          paintStreetProps(P);
          paintPedestrians(P);
          // Props T10 (baked): bảng hiệu dọc 3 cái (đèn neon flicker
          // ngồi lên dải sáng chân bảng ở scene đêm), xe đậu thêm, gánh hàng.
          paintSignBoard(P, 430, 118, 12, 34);
          paintSignBoard(P, 694, 104, 12, 40);
          paintSignBoard(P, 860, 128, 12, 34);
          paintParkedBike(P, 250, 210, 0x41a6f6);
          paintParkedBike(P, 1150, 210, 0xb13e53);
          paintVendorStall(P, 950, 210);
        },
      },
    ],
  });
  return BAKED_DAY;
}

/** Bake sông: trời + skyline xa + đường bờ + dải sông (kit nước vẽ mặt). */
function bakeRiver() {
  if (BAKED_RIVER) return BAKED_RIVER;
  const grid = parseGrid(buildRows());
  BAKED_RIVER = bakeScene({
    seed: 2, view: [VIEW_W, VIEW_H], size: [SCENE_W, SCENE_H],
    grid, layers: STACK.layers,
    stages: [
      {
        name: 'far', paint(ctx) {
          const F = ctx.layers.far;
          const skyH = Math.round(F.h * 0.52);
          skyGradient(F, 0, 0, F.w, skyH, [0xef7d57, 0xffcd75, 0xf4f4f4], { seed: ctx.seed });
          paintFarSkyline(F, ctx.seed);
        },
      },
      { name: 'mid', paint(ctx) { paintMidRoofline(ctx.layers.mid, ctx.seed); } },
      {
        name: 'surface', paint(ctx) {
          const P = ctx.layers.surface;
          paintStreet(P, S);
          // Dải sông y 240..272: kit nước vẽ mặt + gợn, đây là đáy sông.
          P.brush({ z: Z.SURFACE, occ: 0 }).rect(0, 240, SCENE_W, 32, WATER[0]);
          P.brush({ z: Z.SURFACE, occ: 0 });
          paintLamps(P);
          paintParkedBike(P, 250, 210, 0x41a6f6);
          paintVendorStall(P, 950, 210);
        },
      },
    ],
  });
  return BAKED_RIVER;
}

const DEMO_TIMELINE = [{ at: 0, hold: 'right' }];

/** Cấu hình life từng bench scene. */
const LIFE_CFG = {
  'life-s1': {
    bake: () => bakeS1Base(), env: ENV_DAY, day: true,
    life: {
      worldW: SCENE_W, day: true, farPlane: STACK.planes[1],
      birdSpots: [[520, 138], [560, 140], [900, 138]],
      lamps: S1_POI_LAMPS,
      grass: [{ x: 60, y: 190, w: 200 }],
      pedestrians: [
        { x: 300, groundY: 210, act: 'walk', x0: 200, x1: 400, speed: 30, variant: 0 },
        { x: 620, groundY: 210, act: 'wave', variant: 1 },
        { x: 1000, groundY: 210, act: 'sit', variant: 2 },
      ],
    },
  },
  'life-river': {
    bake: () => bakeRiver(), env: ENV_DAY, day: true,
    life: {
      worldW: SCENE_W, day: true, farPlane: STACK.planes[1],
      birdSpots: [[300, 120], [340, 122]],
      water: { x: 0, y: 240, w: SCENE_W },
      lamps: [
        { id: 'lamp-river-1', x: 400, y: 148, role: 'path' },
        { id: 'lamp-river-2', x: 800, y: 148, role: 'path' },
      ],
      grass: [{ x: 80, y: 200, w: 160 }],
      pedestrians: [
        { x: 300, groundY: 210, act: 'walk', x0: 150, x1: 600, speed: 26, variant: 1 },
      ],
    },
  },
  'life-night': {
    bake: () => bakeS1Base(), env: ENV_NIGHT, day: false,
    life: {
      worldW: SCENE_W, day: false, farPlane: STACK.planes[1],
      lamps: [
        { id: 'lamp-night-1', x: 400, y: 148, role: 'poi', poiId: 'dinh-doc-lap' },
        { id: 'lamp-night-2', x: 1080, y: 148, role: 'poi', poiId: 'buu-dien' },
      ],
      signs: [
        { id: 'sign-1', x: 436, y: 148, color: 0x41a6f6 },
        { id: 'sign-2', x: 700, y: 140, color: 0xef7d57 },
        { id: 'sign-3', x: 866, y: 158, color: 0xa7f070 },
      ],
      pedestrians: [
        { x: 300, groundY: 210, act: 'walk', x0: 200, x1: 500, speed: 34, variant: 2 },
        { x: 800, groundY: 210, act: 'wave', variant: 0 },
      ],
      crowd: { x0: 100, x1: 1100, groundY: 212, count: 12, seed: 7 },
    },
  },
};

/**
 * @param {any} app
 * @param {string} kind
 */
function createLifeBenchScene(app, kind) {
  const cfg = LIFE_CFG[kind];
  const world = worldFromGrid(buildRows(), []);
  const store = heroStore();
  const CAM = { x: 0, y: 0 };
  let gameLife = null;
  let mover = null;
  let cam = null;
  let hero = null;
  let tick = 0;
  let demoSet = false;
  let fixedCamX = null; // ?camx=<n>: camera đứng yên (quay clip D7: diff frame đo chuyển động ambient thật, không lẫn cuộn camera)

  const scene = {
    camera: CAM,
    enter(_app, _data) {
      const baked = cfg.bake();
      app.renderer?.setEnvironment(cfg.env);
      app.renderer?.preloadPalette('saigon');
      app.setLayers(baked);
      gameLife = createGameLife(cfg.life);
      // round.mjs đọc life row qua đây.
      if (typeof window !== 'undefined') {
        const px = window.__px ?? (window.__px = {});
        px.life = () => gameLife.life.stats;
      }
      const spawn = { ...S1.SPAWN };
      mover = createTopDownMover(world, { x: spawn.x, y: spawn.y });
      cam = createTopDownCamera(VIEW_W, VIEW_H, SCENE_W, SCENE_H);
      cam.snap(mover);
      scene.camera = cam.cam;
      Object.assign(CAM, cam.cam);
      hero = new HeroActor(loadHeroLook(store), { H: 30 });
      hero.setMode('idle', 'S');
      tick = 0;
      const cx = app.param ? String(app.param('camx', '')) : '';
      fixedCamX = cx !== '' ? Number(cx) : null;
      if (fixedCamX !== null) {
        // place(): gán x + prevX + baseX cùng lúc — gán cam.cam.x trực tiếp
        // KHÔNG có tác dụng (camera.js: next update eases từ state riêng,
        // frame interp từ prevX). Đã bắt được bằng frame f000: state báo
        // camX 240 nhưng render vẫn ở 0.
        cam.cam.place(fixedCamX, cam.cam.y);
        Object.assign(CAM, cam.cam);
      }
      if (app.param && app.param('demo', false) && !demoSet) {
        demoSet = true;
        app.input.script.timeline(DEMO_TIMELINE);
      }
    },
    update(dt, _app) {
      tick += 1;
      if (!mover || !cam || !hero || !gameLife) return;
      mover.update(dt, app.input);
      if (fixedCamX !== null) {
        // Camera đã place() ở enter; không gọi cam.update (follow sẽ kéo
        // khỏi chỗ cố định) và không gán cam.cam.x trực tiếp (vô tác dụng
        // — xem chú thích ở enter). Chỉ đồng bộ CAM để state() báo đúng.
        Object.assign(CAM, cam.cam);
      } else {
        cam.update(dt, mover);
        Object.assign(CAM, cam.cam);
      }
      const feetX = mover.x + 6;
      const feetY = mover.y + 16;
      hero.updateFromMover(dt, {
        x: feetX, y: feetY, vx: mover.vx, vy: mover.vy, moving: mover.moving,
      });
      gameLife.update(dt, cam.cam, mover.box());
    },
    render(r) {
      if (!gameLife) return;
      gameLife.drawBehind(r, hero && mover
        ? { x: mover.x + 6, feetY: mover.y + 16, h: 30 } : null);
      if (hero && mover) hero.draw(r, mover.x + 6, mover.y + 16);
      gameLife.drawFront(r, cfg.env);
    },
    drawUi(ui, _app) {
      // (3 nhãn debug cũ đã bỏ ở UI fixup bench hero/life: header
      // '<kind> TICK n', dòng stats LAMPS/KITS/CLOUD LAP và hint dưới
      // 'GIU PHIM PHAI...' — chúng tự tạo theme riêng, vi phạm U1 ngoài
      // game; stats thật vẫn đọc qua inspect()/window.__px.life.)
    },
    boxes() {
      const out = [];
      if (mover) {
        const b = mover.box();
        out.push({
          name: 'hero', x: b.x, y: b.y, w: b.w, h: b.h, role: 'hero',
          state: mover.moving ? 'run' : 'idle',
        });
      }
      if (gameLife) out.push(...gameLife.boxes());
      return out;
    },
    inspect() {
      const b = mover ? mover.box() : { x: 0, y: 0 };
      const st = gameLife ? gameLife.stats() : null;
      return {
        scene: kind, tick,
        x: b.x, y: b.y, moving: mover ? mover.moving : false,
        camX: cam ? Math.round(cam.cam.x * 100) / 100 : 0,
        lampsLit: st ? st.lampsLit : 0,
        lamps: st ? st.lamps : [],
        kits: st ? st.kits : 0,
        active: st ? st.active : 0,
        reacted: st ? st.reacted : 0,
        cloudLap: st ? st.cloudLap : 0,
        pedestrians: st ? st.pedestrians : 0,
        crowd: st ? st.crowd : 0,
      };
    },
  };
  return scene;
}

const SCENE_PARAM = new URLSearchParams(location.search).get('scene') ?? '';
const INITIAL = ['life-s1', 'life-river', 'life-night'].includes(SCENE_PARAM) ? SCENE_PARAM : 'life-s1';
const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('view'));
const app = await createApp({
  canvas, ...FRAME, seed: 1,
  scenes: {
    'life-s1': (a) => createLifeBenchScene(a, 'life-s1'),
    'life-river': (a) => createLifeBenchScene(a, 'life-river'),
    'life-night': (a) => createLifeBenchScene(a, 'life-night'),
  },
  initial: INITIAL,
  input: {
    preset: 'platformer',
    extraActions: ['run', 'restart'],
    extraKeys: { ShiftLeft: ['dash', 'run'], ShiftRight: ['run'], KeyR: ['restart'] },
  },
  rendererOptions: { depth: STACK.depth },
  audio: { manifest: {}, storageKey: 'saigon-pixel-core.audio' },
});
app.start();
canvas.focus();
