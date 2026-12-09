// @ts-check
// T11 — Bench kiểm chứng HUD + menu + title + certificate (t11-sheet.html +
// t11-sheet.js). Sáu scene, chọn bằng ?scene=title|select|hud|pauseshot|
// certificate|certlocked (+ 'pause' là modal overlay, chỉ mở bằng push từ HUD):
//   title       — màn title với save đủ 12 dấu + certificate: CHOI / TIEP
//                 TUC / CHUNG NHAN đều bật, số liệu DAU 12/12 MON 1/10.
//   select      — màn select có sẵn (T4): BAT DAU → hud (bench).
//   hud         — gameplay thật (platformer hero chạy trên mặt đất +
//                 HUD: DAU 3/12, MON 1/10, đồng hồ cúp RIDE 0:17, nút
//                 pause, nút nhảy NHAY góc phải-dưới). ?demo=1 chạy sẵn
//                 120 tick giữ phải để hero đứng giữa màn hình.
//   pauseshot  — menu pause thật (modal): preview hero + 4 hàng look +
//                 ALBUM + 4 hàng setting + TIEP TUC / VE TITLE.
//   certificate — chứng nhận đủ 12 dấu: 12 dấu đỏ + fanfare + confetti.
//   certlocked  — chứng nhận khóa (chỉ 3 dấu): CHUA DU 12 DAU.
// Render thật bằng __px.capture ở 480x270; tương tác (pause, nhảy, đổi
// look, title→select→hud) bằng __px.input + __px.step (xem
// ~/workspace/.scratch/t11/interact.mjs). ?paused=1 giữ khung hình để chụp.
import {
  createApp, setFrame, withUrlEnv, mergeEnv,
  bakeScene, parseGrid, layerStack, Z, createTilemap, createMoverWorld,
  createVirtualInput,
  rampFrom, hexToLinear,
  shapeRect, formFlat, paintSurface, bakeOcclusion,
  keyLight, skyGradient,
  createWind, createLife,
} from './engine/pixelcore.js';
import { registerPalettes } from './src/palette.js';
import { STONE, ASPHALT, PAVE } from './src/palette-spec.js';
import { HeroActor, loadHeroLook } from './src/hero.js';
import { createGameStore } from './src/save.js';
import { createCub } from './src/cub.js';
import { createPlatformerHero } from './src/platformer.js';
import { createGameHud, createPauseMenu, withTouchJump, cubClockText } from './src/hud.js';
import { createTitleScene } from './src/scenes/title.js';
import { createCertificateScene } from './src/scenes/certificate.js';
import { createSelectScene } from './src/scenes/select.js';
import { createAlbumModal } from './src/triggers.js';
import { MAIN_LANDMARKS } from './src/hud.js';

const FRAME = { width: 480, height: 270 };
const S = setFrame(FRAME.width, FRAME.height);
void S;
const W = FRAME.width, H = FRAME.height;
const GROUND_Y = 232; // mặt đất: hàng 29*8 (khớp lưới va chạm bên dưới)

registerPalettes();

const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],
  near: 1,
  haze: { preset: 'day', color: hexToLinear(0x94b0c2) },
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
    rows.push(y >= 27 ? '#'.repeat(Math.ceil(W / 8)) : '.'.repeat(Math.ceil(W / 8)));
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
          paintSurface(F, shapeRect(52, 118, 26, 60), formFlat(), { ramp: STONE, body: 1, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(196, 96, 20, 82), formFlat(), { ramp: STONE, body: 2, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(330, 128, 30, 50), formFlat(), { ramp: STONE, body: 1, occ: 255 }, { z: Z.PROP });
        },
      },
      {
        name: 'surface', paint(ctx) {
          const P = ctx.layers.surface;
          paintSurface(P, shapeRect(0, GROUND_Y, W, H - GROUND_Y), formFlat(),
            { ramp: ASPHALT, body: 2, occ: 255, seed: 3 }, { z: Z.SURFACE });
          paintSurface(P, shapeRect(0, GROUND_Y - 6, W, 6), formFlat(),
            { ramp: PAVE, body: 2, occ: 255 }, { z: Z.SURFACE });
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

/** Store trong bộ nhớ, seed sẵn (không chạm localStorage thật của profile). */
function seededStore(nMain, nFood = 0, certificate = false) {
  const store = createGameStore(null);
  const T = 1730000000000;
  for (let i = 0; i < nMain; i++) store.data.progress.stamps[MAIN_LANDMARKS[i].id] = T + i * 1000;
  const dishes = ['com-tam'];
  for (let i = 0; i < nFood; i++) store.data.progress.food[dishes[i]] = T + i;
  if (certificate) store.data.progress.certificate = true;
  if (nMain > 0 || certificate) store.data.checkpoint = { scene: 's1', x: 40, y: 200, layer: 0 };
  store.save();
  return store;
}

// ---- Lưới va chạm mặt đất phẳng cho scene hud (60x34, mặt đất hàng 29+) ----
function buildHudWorld() {
  const rows = [];
  for (let y = 0; y < 34; y++) {
    let row = '';
    for (let x = 0; x < 60; x++) row += (y >= 29 || x === 0 || x === 59) ? '#' : '.';
    rows.push(row);
  }
  return createMoverWorld(createTilemap(parseGrid(rows)));
}

// ---- title: save đủ 12 dấu + certificate (TIEP TUC + CHUNG NHAN đều bật) ----
function titleScene(app) {
  const store = seededStore(12, 1, true);
  const scene = createTitleScene(app, ENV, {
    select: () => app.switchTo('select'),
    play: () => app.switchTo('hud'),
    certificate: () => app.push('certificate', { store }),
    album: () => app.push('album', { store }),
  }, store);
  return scene;
}

// ---- hud: platformer thật + HUD thật (DAU 3/12, MON 1/10, cúp RIDE 0:17) ----
function hudScene(app) {
  const store = seededStore(3, 1, false);
  const cub = createCub();
  cub.startRide();
  cub.update(3); // còn 17s
  const hud = createGameHud({ store, cub });
  const world = buildHudWorld();
  const hero = createPlatformerHero(world, { x: 24, y: GROUND_Y - 16 });
  const actor = new HeroActor(loadHeroLook(createGameStore(null)), { H: 30 });
  actor.setMode('idle', 'E');
  let jumped = false;
  let pausePushed = false;

  /** Một tick sim: world -> hero (input đã bọc nút nhảy). */
  function simTick(dt, input) {
    world.update(dt);
    hero.update(dt, withTouchJump(input, hud.jump.touch));
    if (!hero.grounded || hero.vy < 0) jumped = true;
    actor.updateFromPlatformer(dt, {
      x: hero.body.x + 4, y: hero.body.y + 16,
      vx: hero.vx, vy: hero.vy, facing: hero.facing, grounded: hero.grounded,
    });
  }

  return {
    camera: CAM,
    enter() {
      setupScene(app);
      jumped = false;
      pausePushed = false;
      // ?demo=1: chạy sẵn 120 tick giữ phải (không cần rAF) để hero đứng
      // giữa màn hình cho ảnh chụp (?paused=1 đóng băng sau enter).
      if (app.param && app.param('demo', false)) {
        const vi = createVirtualInput(['left', 'right', 'up', 'down', 'jump', 'pause']);
        vi.set('right', true);
        for (let i = 0; i < 120; i++) {
          vi.update();
          simTick(1 / 60, vi);
        }
      }
    },
    update(dt) {
      life.update(dt, CAM);
      cub.update(dt);
      const req = hud.update(app.input);
      if (req === 'pause' && !pausePushed) {
        pausePushed = true;
        app.push('pause', {
          store,
          onResume: () => { pausePushed = false; app.pop(); },
          onTitle: () => { pausePushed = false; app.pop(); app.switchTo('title'); },
          onAlbum: () => app.push('album', { store }),
        });
        return;
      }
      simTick(dt, app.input);
    },
    render(r) {
      baseRender(r);
      actor.draw(r, hero.body.x + 4, hero.body.y + 16);
    },
    drawUi(ui) {
      hud.draw(ui);
      // (Nhãn debug 'T11 - HUD THAT...' cũ đã bỏ ở vòng title r1:
      // nó tự tạo theme riêng, vi phạm U1 ngoài game — bench không
      // được vẽ nhãn riêng, xem QA-RESULTS-UI-title §8 work order 3.)
    },
    boxes() {
      return [{ name: 'hero', x: hero.body.x, y: hero.body.y, w: hero.body.w, h: hero.body.h, role: 'hero', state: hero.grounded ? 'run' : 'air' }];
    },
    inspect() {
      return {
        scene: 'hud',
        stamps: 3, food: 1,
        cub: cubClockText(cub),
        heroX: Math.round(hero.body.x), heroY: Math.round(hero.body.y),
        heroVy: Math.round(hero.vy), grounded: hero.grounded,
        jumped, pausePushed,
      };
    },
  };
}

// ---- pauseshot: menu pause thật vẽ trên nền hud (không push, để chụp tĩnh) ----
// Scene 'pause' thật (modal overlay, dùng khi push từ HUD) đăng ký riêng
// dưới đây: (a, data) => createPauseMenu(a, data).
function pauseShotScene(app) {
  const store = seededStore(3, 1, false);
  const modal = createPauseMenu(app, { store });
  let hero = null;
  return {
    camera: CAM,
    enter() {
      setupScene(app);
      hero = new HeroActor(loadHeroLook(createGameStore(null)), { H: 30 });
      hero.setMode('idle', 'E');
      hero.pose();
      modal.enter();
    },
    update(dt) { modal.update(dt); },
    render(r) {
      baseRender(r);
      if (hero) hero.draw(r, 60, GROUND_Y);
      modal.render(r);
    },
    drawUi(ui) { modal.drawUi(ui); },
    boxes() { return []; },
    inspect() { return modal.inspect(); },
  };
}

// ---- certificate: đủ 12 dấu (ghi certificate + fanfare + confetti) ----
function certificateScene(app) {
  const store = seededStore(12, 0, false);
  const scene = createCertificateScene(app, {
    store,
    onContinue: () => app.switchTo('hud'),
    onAlbum: () => app.push('album', { store }),
  });
  return scene;
}

// ---- certlocked: chỉ 3 dấu (khóa, không ghi certificate) ----
function certLockedScene(app) {
  const store = seededStore(3, 0, false);
  const scene = createCertificateScene(app, {
    store,
    onContinue: () => app.switchTo('hud'),
    onAlbum: () => app.push('album', { store }),
  });
  return scene;
}

const initial = new URLSearchParams(location.search).get('scene') || 'title';
const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('view'));
const app = await createApp({
  canvas, ...FRAME, seed: 1,
  scenes: {
    title: titleScene,
    select: (a) => createSelectScene(a, ENV, () => a.switchTo('hud')),
    hud: hudScene,
    pause: (a, data) => createPauseMenu(a, data ?? {}),
    pauseshot: pauseShotScene,
    certificate: certificateScene,
    certlocked: certLockedScene,
    album: (a, data) => createAlbumModal(a, data),
  },
  initial,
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
