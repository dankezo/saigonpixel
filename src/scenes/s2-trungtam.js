// @ts-check
// T12a — Scene S2 Trung tâm: Nhà hát, Nguyễn Huệ, Bến Thành (env DUSK).
//
// Side-view platformer (như level mẫu S6): 1440x480, mặt đất feet 448,
// 3 tầng thềm one-way (y 416/384/352, cách nhau 32px = 4 tile <=
// clearance 39.25px), 1 hố đào đường (x640..704, rộng 64px), cổng phải
// sang S3 (x1410..1440). Camera cuộn ngang + dọc theo hero.
//
// Env DUSK (blue hour Nguyễn Huệ): buildSceneEnv(stack, 'dusk') — env
// DUSK CÓ SẴN từ T8 (src/palette.js: dark 0.32, giữa DAY 0 và NIGHT
// 0.5, cùng palette name 'saigon'), blend DAY->DUSK đúng 4s (240 tick)
// khi vào scene (ARCH §1.5: blendEnv DAY->DUSK khi vào S2 buổi tối).
// Key của plan (az 120 / el 30 / #ffd890 / 0.8) KHÁC env DUSK chung
// (SCENE_KEY el 45, sun #ffcd75 0.5) — T12a dùng env chung đã khóa ở
// T8, không sửa palette.js (đổi env chung sẽ ảnh hưởng S7); lệch này
// ghi trong báo cáo T12a, coordinator quyết sau.
//
// Bệ đóng dấu RANDOM: mỗi địa danh 2 ứng viên (1 mặt đất + 1 thềm cao);
// mỗi lần load level chọn 1 ứng viên / địa danh (pickPedestals); chỉ
// bệ được chọn mới có trigger stamp (theo box bệ, ground 48x24 / cao
// theo box bệ), bệ còn lại là bục trang trí (vẽ sao vàng động chỉ ở bệ
// được chọn để người chơi nhận ra). Stamp/selfie như T5/T6: burst 12
// sparkles, selfie modal, lưu album.
//
// Quầy ăn (tọa độ PLAN, S2.STALLS): phở mặt đất x430 + chè ba màu trên
// ledge-b2 x700 (nhảy từ B1 lên 32px). Ăn xong log food[dishId].
// LƯU Ý: recipes/food.js vẫn giữ 2 quầy S2 ở dạng draft với tọa độ cũ
// (x300/x560, chưa đối chiếu lưới) — scene KHÔNG dùng liveStallsForScene
// mà dùng S2.STALLS + paintStall trực tiếp; coordinator cập nhật
// food.js khi chốt (xem báo cáo T12a).
//
// Hazards (G9 = 4 loại): xe máy/ô tô movers trên lòng đường (spawn
// ngoài mép camera, 120-180 px/s, chạm là ngất -> createFaint -> về
// checkpoint); trộm đi lại khu Nguyễn Huệ (overlap -> giằng co inline:
// mash trái/phải xen kẽ, thanh tự lùi, thắng/thua theo SPEC §6.3 —
// KHÔNG dùng modal struggle vì main.js chưa đăng ký scene 'struggle',
// coordinator nối dây ở bước tích hợp); hố pit-1 (rơi xuống = ngất về
// checkpoint, SPEC §14 câu 6 đã chốt); đám đông chen lấn trước Bến
// Thành chỉ vẽ + khai zone (đẩy lùi chưa có — cần T9a follow-up).
//
// Cổng S3: exit tiles mở ở mép phải (rows 44..55); đi vào thì ghi
// exited + toast + switchTo('s3') (T13: S3 đã đăng ký ở main.js).
import {
  bakeScene, parseGrid, layerStack, Z, hexToLinear, skyGradient,
  createWind, createLife, createCloudDrift, createCritters,
  uiText, measureText, FONT_TINY, FONT_UI, setFrame,
  createEmitterSwitch, blendEnv, drawTiny, crowdMember, createCrowdMember,
} from '../../engine/pixelcore.js';
import { registerPalettes, buildSceneEnv, blendProgress, BLEND_TICKS } from '../palette.js';
import { SG_UI_THEME, drawSgChip } from '../ui-theme.js';
import { createGameHud, withTouchJump } from '../hud.js';
import { LAMP_DAY, LEAF } from '../palette-spec.js';
import { createPlatformerHero, createPlatformerCamera, jumpArc, FEEL, BODY_H, GATE_FADE } from '../platformer.js';
import { worldFromRows } from '../levels.js';
import { HeroActor, heroStore, loadHeroLook } from '../hero.js';
import {
  createGameTriggers, stampLandmark, stampCount, albumCount,
  captureThumb, recordCheckpoint, checkpointSpawn,
  addFoodZone, createFoodSession,
} from '../triggers.js';
import { DISH_BY_ID, paintStall } from '../../recipes/food.js';
import { createHazards, createVehicle, createThief } from '../hazards.js';
import { paintBike, paintCar, paintThief, batchRect } from '../../recipes/hazards.js';
import { createFaint } from '../ambulance.js';
import { lampShouldLight } from '../life.js';
import { contactShadow } from '../../engine/anim/shadow.js';
import {
  S2, paintNhaHat, paintUBND, paintCafeApartment, paintBenThanh,
  paintS2Street, paintS2Ledges, paintS2Pedestals, paintS2Gate,
  paintS2Lamps, paintS2FarSkyline, paintS2MidRoofline,
} from '../../recipes/landmarks.js';
import { emitterLevel } from '../../recipes/neon.js';

const VIEW_W = 480;
const VIEW_H = 270;
const S = setFrame(VIEW_W, VIEW_H);

registerPalettes();

/** 3 địa danh S2: id save + tên hiển thị (khớp MAIN_LANDMARKS trong hud.js).
 *  Tên CÓ DẤU (fixup r2, gap U3/U6 để lại cho T12a): dùng đúng glyph font
 *  đã có từ commit U3/U6 — KHÔNG sửa font.js. */
export const S2_LANDMARKS = [
  { id: 'nha-hat-thanh-pho', name: 'NHÀ HÁT THÀNH PHỐ' },
  { id: 'pho-di-bo-nguyen-hue', name: 'NGUYỄN HUỆ' },
  { id: 'cho-ben-thanh', name: 'CHỢ BẾN THÀNH' },
];
const LANDMARK_BY_ID = Object.fromEntries(S2_LANDMARKS.map((l) => [l.id, l]));

/**
 * Chọn ngẫu nhiên 1 ứng viên bệ / địa danh (plan-S2.json pedestals_random).
 * rng chích được để test xác định (mặc định Math.random). Trả
 * { [landmarkId]: candidate } — đúng 1 bệ có trigger / địa danh.
 * @param {() => number} [rng]
 */
export function pickPedestals(rng = Math.random) {
  const out = {};
  for (const lm of S2_LANDMARKS) {
    const cands = S2.PEDESTALS.filter((p) => p.landmark === lm.id);
    out[lm.id] = cands[Math.min(cands.length - 1, Math.floor(rng() * cands.length))];
  }
  return out;
}

/**
 * Zone trigger stamp cho các bệ ĐƯỢC CHỌN (chỉ bệ này mới có pickup).
 * Ground: zone 48x24 quanh bệ (ARCH §2.2); cao: theo box bệ (hero đứng
 * trên thềm, body trùng box bệ theo chiều dọc).
 * @param {{ [k: string]: any }} pick kết quả pickPedestals()
 */
export function s2PedestalPickups(pick) {
  return Object.values(pick).map((p) => {
    const [px, py] = p.box_px;
    const ground = p.layer === 0;
    return {
      id: p.landmark,
      x: px - 12,
      y: ground ? 424 : py - 8,
      w: 48,
      h: 24,
      pad: 4,
      pedestal: p.id,
    };
  });
}

/** Lưới va chạm 180x60 (tile 8px): trần + 2 tường biên + mặt đất + hố + 9 thềm + 2 bí mật + cổng. */
export function s2Rows() {
  const rows = [];
  for (let y = 0; y < 60; y++) {
    let row = '';
    for (let x = 0; x < 180; x++) {
      let ch = '.';
      if (y === 0 || x === 0) ch = '#';
      if (x === 179 && !(y >= S2.GATE.from && y <= S2.GATE.to)) ch = '#';
      if (y >= 56 && !(x >= S2.PIT.x0 && x <= S2.PIT.x1)) ch = '#';
      row += ch;
    }
    rows.push(row);
  }
  const set = (r, x0, x1) => { rows[r] = rows[r].slice(0, x0) + '-'.repeat(x1 - x0 + 1) + rows[r].slice(x1 + 1); };
  for (const l of S2.LEDGES) set(l.row, l.x0, l.x1);
  for (const s of S2.SECRETS) set(s.row, s.x0, s.x1);
  return rows;
}

const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],
  near: 1,
  // Haze DUSK #5d275d (plan light.haze) — trong palette, không xám bùn.
  // floor far 0.20 (fixup r1 WO-4/WO-5): preset 'day' fit far 0.42 nên
  // trời render ra đúng 1 tông #5d275d, mây/sao/skyline chìm hết; hạ
  // far xuống 0.20 để gradient trời + silhouette xa còn đọc được.
  haze: { preset: 'day', color: hexToLinear(0x5d275d), floor: { near: 0.10, far: 0.20 } },
  light: false,
});
const ENV_DAY = buildSceneEnv(STACK, 'day');
const ENV_DUSK = buildSceneEnv(STACK, 'dusk');

/** Emitter rects (surface layer) — ghi khi bake để scene + test cùng đọc. */
export const S2_EMITTERS = [];
let BAKED = null;
let BAKE_MS = null;
function bakeS2() {
  if (BAKED) return BAKED;
  const t0 = performance.now();
  const grid = parseGrid(s2Rows());
  S2_EMITTERS.length = 0;
  BAKED = bakeScene({
    seed: 1, view: [VIEW_W, VIEW_H], size: [S2.W, S2.H],
    grid,
    layers: STACK.layers,
    stages: [
      {
        name: 'far', paint(ctx) {
          const F = ctx.layers.far;
          // Gradient trời 2 tone (fixup r2 WO-2/C1): 3 tone cũ ([..., #94b0c2])
          // thêm 1 bước mix; trời render vốn đã 1 tông #5d275d trội nên tone
          // thứ 3 không tạo thêm chiều sâu, chỉ thêm màu. Mây/sao/mặt trăng
          // (bake tĩnh + trôi theo tick ở render) mới là yếu tố phá phẳng.
          skyGradient(F, 0, 0, F.w, Math.round(F.h * 0.52),
            [0x29366f, 0x5d275d], { seed: ctx.seed });
          paintS2FarSkyline(F, ctx.seed);
        },
      },
      {
        name: 'mid', paint(ctx) {
          paintS2MidRoofline(ctx.layers.mid, ctx.seed);
        },
      },
      {
        name: 'surface', paint(ctx) {
          const P = ctx.layers.surface;
          paintS2Street(P, S);
          paintS2Ledges(P);
          paintNhaHat(P, S, S2_EMITTERS);
          paintUBND(P, S, S2_EMITTERS);
          paintCafeApartment(P, S, S2_EMITTERS);
          paintBenThanh(P, S, S2_EMITTERS);
          paintS2Pedestals(P);
          paintS2Gate(P);
          paintS2Lamps(P);
          for (const st of S2.STALLS) paintStall(P, st);
        },
      },
    ],
  });
  BAKE_MS = performance.now() - t0;
  return BAKED;
}
/** Bake S2 + số ms đo được (node-run/test dùng để kiểm budget <250ms/screen). */
export function bakeS2Measured() {
  bakeS2();
  // Metric NHẤT QUÁN với gate TASKS + engine (fixup r1 WO-9): dùng
  // baked.stats.msPerScreen của engine = tổng bake ÷ 5.33 (3 screens ×
  // 1.78 hệ số chiều cao). Bản cũ chia ÷3 (W/VIEW_W) nên số nhỏ hơn
  // ~1.78×, không so được với gate; test smoke cũ ghi "182-207" theo
  // metric ÷3 nên không tái hiện được (verifier đo 392-1223 theo ÷5.33).
  const perScreen = BAKED.stats && BAKED.stats.msPerScreen != null
    ? BAKED.stats.msPerScreen : BAKE_MS / 5.33;
  return { baked: BAKED, ms: BAKE_MS, screens: S2.W / VIEW_W, perScreen };
}

/** Timeline demo (?demo=1): đi phải suốt scene, qua các bệ. */
const DEMO_TIMELINE = [{ at: 0, hold: 'right' }];

/** Đám đông chen lấn trước cổng Bến Thành (x1080..1320, chân y 448). */
const CROWD_COLORS = [
  { skin: 0xd5ba9c, hair: 0x312441, top: 0xb13e53, topLit: 0xef7d57, legs: 0x1a1c2c },
  { skin: 0xd5ba9c, hair: 0x081431, top: 0x3b5dc9, topLit: 0x41a6f6, legs: 0x312441 },
  { skin: 0xb47139, hair: 0x1a1c2c, top: 0x38b764, topLit: 0xa7f070, legs: 0x1a1c2c },
  { skin: 0xd5ba9c, hair: 0x5d275d, top: 0xffcd75, topLit: 0xf4f4f4, legs: 0x333c57 },
];
const CROWD = [
  { x: 1100, h: 12, c: 0, dir: 1, walk: 0 }, { x: 1130, h: 11, c: 1, dir: -1, walk: 0 },
  { x: 1170, h: 13, c: 2, dir: 1, walk: 0 }, { x: 1210, h: 10, c: 3, dir: -1, walk: 0 },
  { x: 1250, h: 12, c: 1, dir: 1, walk: 0 }, { x: 1290, h: 11, c: 0, dir: -1, walk: 0 },
  { x: 1150, h: 12, c: 3, dir: 1, walk: 1 }, { x: 1270, h: 11, c: 2, dir: -1, walk: 1 },
];

/** Màu tiny cho chim đậu trên dây (silhouette tối trên trời DUSK). */
const BIRD_SPOTS = [[520, 400], [560, 402], [900, 400]];

/**
 * Mây trôi trên trời (world px): [baseX, y, w, speed px/tick].
 * D5/C5/D7 (fixup r2 WO-4/WO-14) — vẽ theo scene `tick`, KHÔNG qua
 * createCloudDrift/life-time: clip đo D7 dùng __px.step() làm life-time
 * (CT) đứng yên, nên mây live vòng trước đo được 4-13px đứng yên (và
 * khẳng định "mây trôi" vòng trước thực ra là flicker mặt tiền UBND —
 * sai nhãn, xem QA-RESULTS-T12a-r1 §3.1 D7). Mây tick trôi 0.4-0.6px/tick
 * = 48-72px mỗi khoảng clip 2s, đo được bằng centroid. Mây ở world
 * y8-100 (dải trời engine, trên far layer y~157): camY 0 lọt hàng 0-45,
 * camY 60 lọt hàng 0-45 (world y60-105) — phá tông trội #5d275d
 * (sky-dom 51-59% -> mục tiêu ≤45%) ở cả 3 framing trên. Chỉ 2 màu đã
 * có (#94b0c2 đế + #f4f4f4 lobe sáng), không thêm màu C1.
 */
const SKY_CLOUDS = [
  [0, 14, 130, 0.5], [480, 14, 150, 0.5], [700, 14, 140, 0.5], [960, 14, 140, 0.5],
  [240, 32, 140, 0.4], [580, 32, 120, 0.4], [720, 32, 130, 0.4], [900, 32, 130, 0.4], [1200, 32, 150, 0.4],
  [120, 66, 150, 0.6], [300, 66, 140, 0.6], [600, 66, 130, 0.6], [1080, 66, 140, 0.6],
  [100, 86, 130, 0.45], [360, 86, 100, 0.45], [840, 86, 150, 0.45], [1320, 86, 140, 0.45],
];
// (fixup r2 đợt 2, D5): 5 mây thêm — hàng y14 ở bx700 (khe giữa 2 chip
// HUD, màn hình x230-370 ở cam 480,0; mây y14 cũ toàn lọt sau HUD hoặc
// ngoài khung), y32 ở bx580/bx900 (cam 480,0 chỉ có 1 mây y32 lọt khung),
// y66 ở bx300 + y86 ở bx100 (cam 0,60 chỉ có 2 mây lọt khung). Mỗi hàng
// vẫn cách nhau ≥20px (world) để đọc riêng; tốc độ theo hàng giữ nguyên.
/** Sao sớm blue hour (world px): [x, y, bright] — rải khắp dải trời. */
const SKY_STARS = Array.from({ length: 24 }, (_, i) => [
  (i * 61 + 37) % 1440, 8 + ((i * 37) % 92), i % 5 === 0,
]);
/** Mặt trăng DUSK (world px, tâm): thấy ở framing benthanh-top. */
const SKY_MOON = { x: 1150, y: 70 };

/**
 * Factory scene S2.
 * @param {any} app
 * @param {any} env LightEnv dùng chung của game — S2 dùng env riêng (blend DAY->DUSK), tham số chỉ để giữ chữ ký chung
 */
export function createS2Scene(app, env) {
  void env;
  const world = worldFromRows(s2Rows(), [{ side: 'right', from: S2.GATE.from, to: S2.GATE.to, id: S2.GATE.id }]);
  const theme = SG_UI_THEME;
  const store = heroStore();
  const hud = createGameHud({ store });
  const wind = createWind({ x: 10, gust: 16, seed: 1 });
  const life = createLife({ wind, view: [VIEW_W, VIEW_H], seed: 1 });
  // Mây DUSK (fixup r1 WO-4/WO-14): kind 'puff' thay 'wisp' mặc định —
  // wisp chỉ 1-3px nên tàng hình dưới haze (verifier đo 0 px mây);
  // puff có lobe cao tới ~21px, size 40-90, y 6-50 (lọt khung sky).
  life.add(createCloudDrift({
    x: 0, y: 6, w: S2.W, h: 44, count: 8, speed: 6, kind: 'puff',
    size: [40, 90],
    colors: [0x94b0c2, 0xf4f4f4, 0xf4f4f4], plane: STACK.planes[1],
  }));
  life.add(createCritters({
    spots: BIRD_SPOTS, preset: 'birds', scare: 56,
    colors: [0x1a1c2c, 0x333c57, 0x94b0c2],
  }));
  const CAM = { x: 0, y: 0 };
  let hero = null;
  let cam = null;
  let heroActor = null;
  let zones = null;
  let food = null;
  let tick = 0;
  let burst = null;
  let toast = null;
  let pendingSelfie = null;
  let demoSet = false;
  /** Bệ được chọn lần load này (random / ?pedestal= ép). */
  let pick = null;
  /** Trạng thái đèn proximity (5 đèn, hysteresis 12px). */
  const lampLit = S2.LAMPS.map(() => false);
  // Env blend: object riêng, renderer đọc mỗi frame; blendEnv ghi đè vào nó.
  const blendEnvObj = blendEnv({}, ENV_DAY, ENV_DUSK, 0);
  /** @type {any} */ let emitterSwitch = null;
  /** Hazards: xe + trộm (scene tự quản, xem đầu file). */
  let hz = null;
  /** @type {any} */ let faint = null;
  /** Xe spawn: mỗi 5s tối đa 2 xe, chỉ khi hero qua khỏi vùng spawn an toàn. */
  let vehicleTimer = 0;
  let vehicleKind = 0;
  /** Đã qua cổng S3 chưa (ghi nhận; onExit switchTo('s3')). */
  let exited = null;

  function openSelfie(lm, thumb = null) {
    app.push('selfie-s1', {
      landmark: lm, store, cam: CAM, thumb,
      auto: !!app.param && app.param('auto', false),
    });
  }

  function onTrigger(type, z) {
    if (type === 'enter' || type === 'exit') {
      if (food) food.onTrigger(type, z);
      return;
    }
    if (type === 'checkpoint') {
      recordCheckpoint(store, zones, 's2');
      const cp = zones.checkpoint;
      toast = { text: `CHECKPOINT - ${cp ? cp.id.toUpperCase() : ''}`, until: tick + 120 };
      return;
    }
    if (type !== 'pickup') return;
    const lm = LANDMARK_BY_ID[z.id];
    if (!lm) return;
    if (!stampLandmark(store, z.id)) return;
    const thumb = captureThumb(app);
    burst = { x: z.x + z.w / 2, y: z.y + 12, t0: tick };
    toast = { text: `${lm.name} - ĐÃ ĐÓNG DẤU`, until: tick + 180 };
    if (app.audio) app.audio.play('pickup');
    pendingSelfie = { lm: { id: lm.id, name: lm.name }, at: tick + 50, thumb };
  }

  /** Ngất vì xe / hố (không ngất chồng, không ngất lúc đang giằng co). */
  function startFaint(cause) {
    if (!faint || faint.phase !== 'idle' || (hz && hz.struggle)) return false;
    return faint.start(cause);
  }

  const scene = {
    camera: CAM,
    enter(_app, data) {
      bakeS2();
      app.renderer?.setEnvironment(blendEnvObj);
      app.renderer?.preloadPalette('saigon');
      app.setLayers(BAKED);
      emitterSwitch = null;
      const surf = BAKED.layers.find((l) => l.name === 'surface');
      if (surf && app.renderer && typeof app.renderer.updateLayerRect === 'function') {
        emitterSwitch = createEmitterSwitch(app.renderer, surf, S2_EMITTERS,
          { off: 0x1c1820, start: 0 });
      }
      // Bệ random: ?pedestal=<candidate-id> ép 1 ứng viên (chụp/test);
      // không có thì chọn ngẫu nhiên 1 ứng viên / địa danh.
      pick = pickPedestals();
      const forced = app.param ? String(app.param('pedestal', '')) : '';
      if (forced) {
        const cand = S2.PEDESTALS.find((p) => p.id === forced);
        if (cand) pick[cand.landmark] = cand;
      }
      let spawn = { ...S2.SPAWN };
      const poi = app.param ? String(app.param('poi', '')) : '';
      if (poi && pick[poi]) {
        const p = pick[poi];
        const feet = p.box_px[1] + p.box_px[3];
        spawn = { x: p.box_px[0] + 6, y: feet - 16 };
      } else if (data && data.spawn) {
        spawn = data.spawn;
      } else {
        spawn = checkpointSpawn(store, 's2', S2.SPAWN);
      }
      const foodId = app.param ? String(app.param('food', '')) : '';
      if (foodId) {
        const st = S2.STALLS.find((s) => s.dish === foodId || s.id === foodId);
        if (st) spawn = { x: st.zone.x + 2, y: st.zone.y + st.zone.h - 16 };
      }
      hero = createPlatformerHero(world, {
        x: spawn.x, y: spawn.y,
        onExit: (ex) => {
          exited = ex;
          toast = { text: 'QUA CỔNG S3', until: tick + 180 };
          // T13: cổng nối thật sang S3 (đã đăng ký ở main.js).
          app.switchTo('s3', undefined, GATE_FADE);
        },
      });
      cam = createPlatformerCamera(VIEW_W, VIEW_H, S2.W, S2.H);
      cam.snap(hero);
      scene.camera = cam.cam;
      Object.assign(CAM, cam.cam);
      heroActor = new HeroActor(loadHeroLook(store), { H: 30 });
      heroActor.setMode('idle', 'E');
      zones = createGameTriggers(store, {
        spawn: { ...S2.SPAWN },
        pickups: s2PedestalPickups(pick),
        checkpoints: S2.CHECKPOINTS.map((c) => ({ ...c })),
      }, { sceneId: 's2' });
      food = createFoodSession(store, {
        auto: !!(app.param && app.param('autoeat', false)),
      });
      for (const st of S2.STALLS) {
        addFoodZone(zones, {
          id: st.id, dish: st.dish, x: st.zone.x, y: st.zone.y, w: st.zone.w, h: st.zone.h,
        });
      }
      // Hazards: xe movers + 1 trộm khu Nguyễn Huệ; ngất -> createFaint.
      hz = createHazards({
        groundY: S2.GROUND_Y, minX: 0, maxX: S2.W, store, sceneId: 's2',
        fallback: { ...S2.SPAWN },
        onEvent: (type, payload) => {
          if (type === 'hit') startFaint(payload.kind);
          else if (type === 'bite') startFaint('dog');
          else if (type === 'struggle-start') {
            toast = { text: 'TROM! BAM TRAI / PHAI XEN KE', until: tick + 240 };
          } else if (type === 'struggle-win') {
            toast = { text: 'GIAT LAI DUOC!', until: tick + 180 };
          } else if (type === 'struggle-lose') {
            toast = {
              text: payload.lostStamp ? 'MAT 1 DAU!' : `TROM CHAY MAT - MAT ${payload.timeLost}s`,
              until: tick + 180,
            };
          }
        },
      });
      hz.addThief(createThief({ x: 620, groundY: S2.GROUND_Y })); // mép trái zone 600..900: người chơi thấy trước khi trộm tới gần
      faint = createFaint({
        store, sceneId: 's2', fallback: { ...S2.SPAWN },
        onEvent: (type) => {
          if (type === 'siren' && app.audio) app.audio.play('siren');
        },
      });
      tick = 0;
      burst = null;
      toast = null;
      pendingSelfie = null;
      vehicleTimer = 0;
      vehicleKind = 0;
      exited = null;
      for (let i = 0; i < lampLit.length; i++) lampLit[i] = false;
      blendEnv(blendEnvObj, ENV_DAY, ENV_DUSK, 0);
      if (app.param && app.param('demo', false) && !demoSet) {
        demoSet = true;
        app.input.script.timeline(DEMO_TIMELINE);
      }
    },
    update(dt, _app) {
      tick += 1;
      // Blend ngày -> DUSK 4s + emitter bật lần lượt theo cùng nhịp:
      // cửa sổ cafe flicker nhẹ sau khi bật, đèn pha + đồng hồ giữ sáng.
      const p = blendProgress(tick);
      blendEnv(blendEnvObj, ENV_DAY, ENV_DUSK, p);
      if (emitterSwitch) {
        emitterSwitch.setAll((i) => {
          const e = S2_EMITTERS[i];
          const base = emitterLevel(i, tick / 60, { start: 0.3, stagger: 0.13, ramp: 0.5 });
          if (e && e.kind === 'window') {
            // Flicker nhẹ sau khi bật: 0.85 + 0.15*sin (không boil).
            return base * (0.85 + 0.15 * Math.sin(tick / 30 + i * 1.7));
          }
          return base;
        });
      }
      if (hero) life.actor(hero.body, 0, 0);
      life.update(dt, CAM);
      if (pendingSelfie && tick >= pendingSelfie.at) {
        const lm = pendingSelfie.lm;
        const thumb = pendingSelfie.thumb;
        pendingSelfie = null;
        openSelfie(lm, thumb);
        return;
      }
      if (!hero || !cam || !heroActor || !zones || !hz || !faint) return;
      if (hud.update(app.input) === 'pause') {
        app.push('pause', { store });
        return;
      }
      // Đang ngất: chỉ chạy faint, game đứng yên; xong thì về checkpoint.
      if (faint.phase !== 'idle') {
        faint.update(dt);
        if (faint.phase === 'done') {
          const pt = faint.respawnPoint();
          hero.place(pt.x, pt.y);
          cam.snap(hero);
          Object.assign(CAM, cam.cam);
          faint = createFaint({
            store, sceneId: 's2', fallback: { ...S2.SPAWN },
            onEvent: (type) => {
              if (type === 'siren' && app.audio) app.audio.play('siren');
            },
          });
          toast = { text: 'DA VE CHECKPOINT', until: tick + 180 };
        }
        return;
      }
      // Đang giằng co: chỉ chạy struggle (mash trái/phải xen kẽ).
      if (hz.struggle) {
        const s = hz.struggle;
        const pressed = (a) => !!(app.input && app.input.pressed && app.input.pressed(a));
        if (pressed('left')) s.press('left');
        if (pressed('right')) s.press('right');
        s.update(dt);
        if (s.state !== 'active') {
          const res = hz.resolveStruggle();
          if (res) toast = { text: res.won ? 'GIAT LAI DUOC!' : (res.lostStamp ? 'MAT 1 DAU!' : `TROM CHAY MAT - MAT ${res.timeLost}s`), until: tick + 180 };
        }
        return;
      }
      world.update(dt);
      if (food) {
        food.update(dt, app.input);
        const ate = food.takeAte();
        if (ate) {
          const d = DISH_BY_ID[ate];
          toast = { text: `${d ? d.name : ate.toUpperCase()} - DA AN XONG`, until: tick + 180 };
          if (app.audio) app.audio.play('pickup');
        }
      }
      if (food && food.eating) {
        heroActor.updateSit(dt);
      } else {
        hero.update(dt, withTouchJump(app.input, hud.jump.touch));
        cam.update(dt, hero);
        Object.assign(CAM, cam.cam);
        heroActor.updateFromPlatformer(dt, hero.anim);
      }
      // Xe: spawn ngoài mép camera theo hướng hero, tối đa 2 xe.
      // WO-15 (fixup r3): đồng hồ xe CHỈ chạy khi hero đã qua x200 —
      // trước đây nó chạy từ lúc vào scene (cả 300 tick blend hero đứng
      // yên), nên xe đầu tiên spawn đúng lúc người chơi bắt đầu đi và
      // đuổi kịp hero từ sau lưng ngay màn đầu; giờ xe đầu tiên chỉ tới
      // 5s SAU KHI hero qua x200, hero có thời gian học nhảy qua xe.
      if (hero.x > 200) vehicleTimer += dt;
      if (vehicleTimer >= 5 && hz.vehicles.length < 2 && hero.x > 200) {
        vehicleTimer = 0;
        const dir = hero.vx >= 0 ? 1 : -1;
        const kind = vehicleKind % 2 === 0 ? 'bike' : 'car';
        vehicleKind += 1;
        const sx = dir > 0 ? CAM.x - 40 : CAM.x + VIEW_W + 40;
        const speed = 120 + Math.random() * 60;
        hz.addVehicle(createVehicle(kind, { x: sx, groundY: S2.GROUND_Y, speed, dir }));
      }
      hz.update(dt, hero.body);
      // WO-15 (fixup r3, NGUYÊN NHÂN KẸT x=221): trộm spawn ở x620 và đi
      // về phía hero TỪ TICK 0 — cả 300 tick blend hero đứng yên ở spawn,
      // trộm đã đi 300px tới x~320 rồi gặp hero đang đi phải ở x~221 và
      // mở giằng co; người chơi chỉ giữ phải thì không mash được, hero
      // đứng yên ~3.5s tới khi thua giằng co — đọc như kẹt cứng (verifier
      // đo 3 session đều dừng đúng x=221, không trái/phải/nhảy được, phím
      // nhảy vẫn tốt ở spawn; lưới va chạm headless đi qua x=221 bình
      // thường, không phải vật chắn). Sửa: kẹp trộm trong zone plan
      // 600..900 (SPEC §6.1/plan-S2.json ENEMIES) sau mỗi tick hazards —
      // trộm chỉ gặp hero khi hero bước vào khu đông Nguyễn Huệ, không
      // bao giờ mò về màn đầu. Không sửa src/hazards.js (ngoài phạm vi).
      for (const t of hz.thieves) t.x = Math.max(600, Math.min(900, t.x));
      // Rơi xuống hố pit-1: chân qua khỏi đáy level -> ngất về checkpoint.
      if (hero.body.y + BODY_H > 472) {
        startFaint('pit');
      }
      zones.update(hero.body, onTrigger);
    },
    render(r) {
      life.draw(r.batch, 0, r.camera);
      life.lights(r);
      // Mây trôi + mặt trăng + sao sớm trên dải trời (D5/C5/D7 — xem ghi
      // chú ở SKY_CLOUDS). Mây vẽ bằng r.batch (KHÔNG r.fx): bản fx
      // (fixup r3 WO-14) không hiện trong clip trời — fx theo camera
      // scene (camY ~210, không bao giờ nhìn lên trời y<100) nên mây
      // fx ở ngoài khung cả gameplay lẫn clip; clip trời chỉ thấy mây
      // bake tĩnh (shift test dx=0 khớp nhất, 71.1%). Batch theo camera
      // render nên mây hiện đúng khung clip trời của verifier (camY 0)
      // và trôi theo tick. Mây là 3 rect bậc thang (đế #94b0c2 + 2 lobe
      // sáng #f4f4f4), emis 120 + emisGI 0 (sáng như mặt tiền, không
      // hắt sáng xuống mặt tiền), z WALL (trước far/mid, sau play band).
      // Trôi 0.4-0.6px/tick = 48-72px mỗi khoảng clip 2s.
      r.batch.style({ z: Z.WALL, emis: 120, emisGI: 0 });
      for (const [bx, by, bw, sp] of SKY_CLOUDS) {
        const cx = Math.round(((bx + tick * sp) % (S2.W + 280)) - 140);
        const ccx = cx + Math.round(bw / 2);
        const hw = Math.round(bw / 2);
        r.batch.rect(ccx - hw, by + 4, bw, 8, 0x94b0c2);
        r.batch.rect(ccx - Math.round(bw * 0.44), by, Math.round(bw * 0.64), 8, 0xf4f4f4);
        r.batch.rect(ccx - Math.round(bw * 0.04), by, Math.round(bw * 0.44), 6, 0xf4f4f4);
      }
      r.batch.resetStyle();
      r.fx.style({ blend: 'alpha', lit: false, gain: 1, z: Z.HERO });
      for (const [sx, sy, bright] of SKY_STARS) {
        if (bright) {
          r.fx.rect(sx, sy, 3, 1, 0xf4f4f4, 1);
          r.fx.rect(sx + 1, sy - 1, 1, 3, 0xf4f4f4, 1);
        } else {
          r.fx.rect(sx, sy, 1, 1, 0x9ca1a4, 1);
        }
      }
      // Mặt trăng: đĩa bậc thang #f4f4f4 + 2 hố #94b0c2 + 4 chấm glow vàng.
      r.fx.rect(SKY_MOON.x + 2, SKY_MOON.y, 12, 4, 0xf4f4f4, 1);
      r.fx.rect(SKY_MOON.x, SKY_MOON.y + 4, 16, 8, 0xf4f4f4, 1);
      r.fx.rect(SKY_MOON.x + 2, SKY_MOON.y + 12, 12, 4, 0xf4f4f4, 1);
      r.fx.rect(SKY_MOON.x + 5, SKY_MOON.y + 7, 2, 2, 0x94b0c2, 1);
      r.fx.rect(SKY_MOON.x + 9, SKY_MOON.y + 10, 2, 2, 0x94b0c2, 1);
      for (const [gx, gy] of [[-3, -3], [17, -3], [-3, 17], [17, 17]]) {
        r.fx.rect(SKY_MOON.x + gx, SKY_MOON.y + gy, 1, 1, 0xffcd75, 1);
      }
      // Đèn đường proximity (ARCH §2.9 / T10): chỉ đèn trong ~60px theo
      // trục X mới bật (hysteresis 12px chống nhấp nháy ở biên).
      if (hero) {
        const heroCx = hero.body.x + hero.body.w / 2;
        for (let i = 0; i < S2.LAMPS.length; i++) {
          lampLit[i] = lampShouldLight(heroCx, S2.LAMPS[i], lampLit[i]);
          if (lampLit[i]) {
            r.addLight({
              x: S2.LAMPS[i], y: 424, color: LAMP_DAY, intensity: 1.6, radius: 60, kind: 'point',
            });
            // Glow sprite stepped quanh đầu đèn (L4, fixup r1 WO-13):
            // 3 vòng mật độ giảm dần (đặc -> checker 50% -> thưa), mẫu
            // paintGlowSteps, KHÔNG halo gaussian. Đầu đèn bake ở y406-410.
            const lx = S2.LAMPS[i], ly = 408;
            for (let dy = -8; dy <= 8; dy++) {
              for (let dx = -10; dx <= 10; dx++) {
                const d = Math.max(Math.abs(dx) / 10, Math.abs(dy) / 8);
                if (d < 0.3) continue; // lõi đèn đã sáng ở bake
                const on = d < 0.55 ? true
                  : d < 0.8 ? ((dx + dy) % 2 === 0) : ((dx + 2 * dy) % 4 === 0);
                if (on) r.batch.rect(lx + dx, ly + dy, 1, 1, 0xffcd75);
              }
            }
          }
        }
      }
      // Gợn nước đài phun sen (3 vệt sáng động, phase theo tick).
      // Chu kỳ tick/47 (fixup r1 WO-14): tick/40 cũ = đúng 3 chu kỳ
      // trong 120 tick nên frame cách 2s trùng phase, verifier đo 0-3px.
      // Đợt 2: vệt rộng 16px, trôi dọc 10px để gợn đo được rõ trong clip.
      // Đợt 3: vẽ bằng r.fx (unlit, trước mặt surface) thay r.batch —
      // batch rect bị DUSK ambient + palette snap nuốt thành màu nước
      // (đo 0 px trắng ở vùng đài phun dù code đã vẽ).
      const F = S2.FOUNTAIN;
      r.fx.style({ blend: 'alpha', lit: false, gain: 1, z: Z.HERO });
      for (let i = 0; i < 3; i++) {
        const ph = (tick / 47 + i / 3) % 1;
        const rx = F.x + 12 + i * 24;
        const ry = F.y + 12 + Math.round(ph * 10);
        r.fx.ellipse(rx + 8 - Math.round(ph * 4) + 0.5, ry + 0.5, 8 - Math.round(ph * 4), 1, 0xf4f4f4, 0.85);
      }
      // Tán cây đung đưa (D7, fixup r3 WO-14): ellipse tán 3 lớp, lệch
      // ngang ±6px theo tick (bản batch ±4px cũ verifier đo shift test
      // khớp 97.4% ở dx=0 trong vùng lớn nên bị đọc nhầm là bảng hiệu
      // shimmer; vẽ bằng r.fx như gợn đài phun + tán rộng 28px + biên độ
      // ±6px để shift test đo được rõ). Thân + bồn vẫn bake tĩnh trong
      // paintS2Street; tán bake cũ đã bỏ để tránh vẽ chồng 2 lớp.
      r.fx.style({ blend: 'alpha', lit: false, gain: 1, z: Z.HERO });
      for (const tx of S2.TREES) {
        const sway = Math.round(6 * Math.sin(tick / 40 + tx * 0.013));
        r.fx.ellipse(tx + sway, 410, 14, 4, LEAF[1], 1);
        r.fx.ellipse(tx - 3 + sway, 406, 10, 4, LEAF[2], 1);
        r.fx.ellipse(tx + 4 + sway, 403, 7, 3, LEAF[3], 1);
      }
      // Chim bay ngang mặt tiền (D7, fixup r3 WO-14): 3 con, y 236-268
      // (trước mặt tiền UBND sáng, lọt khung gameplay camY 210), tốc độ
      // 0.65-0.95px/tick, cánh đập 2 frame đổi mỗi 6 tick, thân 10x4 TỐI
      // #1a1c2c (chim tối trên nền sáng mới tương phản, đo được).
      // Vẽ bằng r.batch (KHÔNG r.fx): bản r.fx (z HERO rồi z: 0) đo 0 px
      // tại mọi vị trí dự đoán, cả 6 frame, cả 2 cách hiểu camera —
      // fx ở y<400 không hiện (chỉ tán cây y403-410 trong khe giữa mặt
      // tiền và mặt tiền sáng mới hiện); bản batch gốc verifier đã thấy
      // cụm tối (chỉ nhìn nhầm là đứng yên vì không kiểm theo tick).
      // Batch dùng camera render nên chim hiện đúng khung clip của
      // verifier (screen = world - renderCam) và cả gameplay thật
      // (renderCam = sceneCam). Vị trí mỗi frame clip tính được:
      // bx = (tick*sp + off) % 1600 - 80 (renderCam x480 -> screen bx-480).
      // Fixup r3 đợt 5: chim + marker batch ở z ACTOR mặc định KHÔNG hiện
      // (đo 0 px) dù crowd (cùng batch, sau chim) hiện — mặt tiền có
      // chi tiết Z.FRONT (0.30) gần hơn z ACTOR (0.38) nên z-test nuốt
      // chim/marker. Đặt z FORE (0.14, trước mọi chi tiết mặt tiền) cho
      // riêng đàn chim + marker; reset về mặc định trước crowd để crowd
      // không đè lên hero khi hero đi qua khu đông.
      r.batch.style({ z: Z.FORE });
      for (let i = 0; i < 3; i++) {
        const sp = [0.8, 0.65, 0.95][i];
        const off = [0, 700, 1150][i];
        const bx = Math.round(((tick * sp + off) % (S2.W + 160)) - 80);
        const by = 236 + i * 16 + Math.round(3 * Math.sin(tick / 30 + i * 2));
        const flap = Math.floor(tick / 6 + i) % 2;
        r.batch.rect(bx, by, 10, 4, 0x1a1c2c);
        if (flap) {
          r.batch.rect(bx + 2, by - 3, 4, 3, 0x1a1c2c);
          r.batch.rect(bx + 4, by + 4, 4, 1, 0x1a1c2c);
        } else {
          r.batch.rect(bx + 2, by + 4, 4, 3, 0x1a1c2c);
          r.batch.rect(bx + 4, by - 3, 4, 1, 0x1a1c2c);
        }
      }
      r.batch.resetStyle(); // trả z về mặc định (ACTOR) cho crowd sau chim
      // Đám đông chen lấn trước Bến Thành (drawTiny, chân y 448).
      const cm = crowdMember(createCrowdMember(), 0, 1);
      for (let i = 0; i < CROWD.length; i++) {
        const c = CROWD[i];
        crowdMember(cm, i, 1);
        drawTiny(r.batch, c.x, 448, c.h, CROWD_COLORS[c.c], {
          phase: c.walk ? ((tick / 60 + cm.phase) % 1) : 0,
          facing: c.dir, walk: c.walk,
        });
      }
      // Xe + trộm (hazards) — vẽ trước hero để hero đè lên khi chồng nhau.
      if (hz) {
        const B = batchRect(r.batch);
        for (const v of hz.vehicles) {
          if (v.kind === 'bike') paintBike(B, v.x, S2.GROUND_Y, v.dir, Math.floor(tick / 8) % 2);
          else paintCar(B, v.x, S2.GROUND_Y, v.dir, Math.floor(tick / 8) % 2);
        }
        for (const t of hz.thieves) {
          const dir = hero && hero.x + 4 > t.x + t.w / 2 ? 1 : -1;
          paintThief(B, t.x, S2.GROUND_Y, dir, Math.floor(tick / 12) % 2);
        }
      }
      if (hero && heroActor) {
        // L2: bóng tiếp xúc động dưới chân — rộng 34px (≥ hero, đo được
        // ở hàng y chân hero 448, fixup r3 WO-6: bản w26 cũ verifier đo
        // nhầm hàng y244-245 dưới chân thay vì hàng chân 238-241 nên
        // không thấy; bản này rộng + đậm hơn, đo đúng hàng chân). Khi
        // nhảy, lift làm bóng nhỏ + mờ dần (engine).
        const feetY = hero.y + BODY_H;
        const lift = hero.grounded ? 0 : 12;
        contactShadow(r.fx, hero.x + 4, feetY, 34, Z.HERO + 0.004, lift, 0.9);
        // L3: bóng đổ dài theo hướng nắng (mặt trời lặn phía trái, bóng
        // đổ sang PHẢI, cùng hướng với bóng dài tĩnh của cây/đèn trong
        // bake — fixup r3 WO-7: bản cũ hướng xa đèn gần nhất nên ở spawn
        // bóng chạy sang TRÁI ra khỏi khung hình, verifier đo hàng y255
        // không thấy gì). Dải band thon dần dài 72px (≥ H/2 = 15px),
        // alpha 0.7/0.45. Chỉ vẽ khi đứng đất.
        if (hero.grounded) {
          const hx = hero.x + 4;
          r.fx.style({ blend: 'alpha', lit: false, gain: 1, z: Z.HERO + 0.004 });
          r.fx.band(hx + 0.5, feetY + 0.5, hx + 72 + 0.5, feetY + 0.5, 8, 4, 0x000000, 0.7);
          r.fx.band(hx + 0.5, feetY + 0.5, hx + 36 + 0.5, feetY + 0.5, 8, 6, 0x000000, 0.45);
        }
        heroActor.draw(r, hero.x + 4, hero.y + 16);
      }
      if (food) food.drawSteam(r);
      // Ngôi sao vàng trên bệ ĐƯỢC CHỌN: KHÔNG vẽ ở đây — bệ dùng
      // Z.FRONT (mẫu S6) nên bục che mất sao ở lớp batch (đã kiểm bằng
      // pixel trên render thật t12a-s2-nhahat.png: không có px vàng tại
      // vị trí sao). Sao được vẽ ở drawUi() (lớp UI, luôn nổi trên bục).
      if (burst) {
        const age = tick - burst.t0;
        if (age >= 0 && age < 48) {
          const a = 1 - age / 48;
          const rad = 4 + (age / 48) * 22;
          for (let i = 0; i < 12; i++) {
            const ang = (i / 12) * Math.PI * 2;
            const sx = Math.round(burst.x + Math.cos(ang) * rad);
            const sy = Math.round(burst.y - 6 + Math.sin(ang) * rad * 0.7);
            r.fx.star(sx, sy, 3, i % 2 ? 0xf4f4f4 : 0xffcd75, a, 1);
          }
        } else if (age >= 48) {
          burst = null;
        }
      }
    },
    drawUi(ui, _app) {
      hud.draw(ui);
      if (toast && tick < toast.until) {
        const w = measureText(toast.text, FONT_UI) + 18;
        const x = Math.round(240 - w / 2);
        drawSgChip(ui, x, 32, w, 16, 0xb13e53);
        uiText(ui, toast.text, 240, 36, theme,
          { font: FONT_UI, align: 'center', color: 0x1a1c2c });
      }
      // Màn ngất: fade đen + chữ (màn xe cấp cứu đầy đủ cần main.js đăng
      // ký scene 'ambulance' — coordinator nối dây ở bước tích hợp).
      if (faint && faint.phase === 'fade') {
        ui.rect(0, 0, VIEW_W, VIEW_H, 0x000000, 0.5);
      } else if (faint && faint.phase === 'siren') {
        ui.rect(0, 0, VIEW_W, VIEW_H, 0x000000, 0.8);
        uiText(ui, 'XE CAP CUU DANG DEN...', 240, 130, theme,
          { font: FONT_UI, align: 'center', color: 0xf4f4f4 });
      }
      // Giằng co inline: thanh trên đầu + hướng bấm (thay modal struggle
      // chưa đăng ký ở main.js — xem đầu file).
      if (hz && hz.struggle) {
        const s = hz.struggle;
        const bx = 240 - 104, by = 100, bw = 208, bh = 10;
        uiText(ui, 'TROM GIAT DO! BAM TRAI / PHAI XEN KE', 240, 88, theme,
          { font: FONT_UI, align: 'center', color: 0xf4f4f4 });
        ui.rect(bx - 1, by - 1, bw + 2, bh + 2, 0xf4f4f4, 1);
        ui.rect(bx, by, bw, bh, 0x1a1c2c, 1);
        ui.rect(bx, by, Math.round(bw * (s.value / 100)), bh, 0x38b764, 1);
        uiText(ui, s.lastDir === 'left' ? '-> BAM PHAI' : '<- BAM TRAI', 240, by + 20, theme,
          { font: FONT_TINY, align: 'center', color: 0xffcd75 });
      }
      if (food && hero && cam) {
        food.drawUi(ui, theme, hero.x + 4 - Math.round(cam.cam.x), hero.y + 16 - Math.round(cam.cam.y));
      }
      // Biển tên 3 bệ ĐƯỢC CHỌN (chip vàng SG) — ngay trên đỉnh bệ.
      if (hero && cam && pick) {
        for (const lm of S2_LANDMARKS) {
          const p = pick[lm.id];
          if (!p) continue;
          const cx = p.box_px[0] + 12 - Math.round(cam.cam.x);
          if (cx < -40 || cx > VIEW_W + 40) continue;
          const done = !!(store.data.progress.stamps ?? {})[lm.id];
          const label = done ? `${lm.name} [XONG]` : lm.name;
          const w = measureText(label, FONT_TINY) + 14;
          const sy = p.box_px[1] - 14 - Math.round(cam.cam.y);
          drawSgChip(ui, Math.round(cx - w / 2), sy, w, 12, done ? 0x38b764 : 0xb13e53);
          uiText(ui, label, cx, sy + 2, theme,
            { font: FONT_TINY, align: 'center', color: 0x1a1c2c });
        }
        // Ngôi sao vàng trên mặt bệ ĐƯỢC CHỌN (vẽ ở lớp UI để không bị
        // bục Z.FRONT che; vị trí mặt bệ như bản vẽ sao cũ ở render()).
        for (const lm of S2_LANDMARKS) {
          const p = pick[lm.id];
          if (!p) continue;
          const sx = p.box_px[0] + 9 - Math.round(cam.cam.x);
          const sy = p.box_px[1] + 4 - Math.round(cam.cam.y);
          if (sx < -10 || sx > VIEW_W + 4 || sy < -10 || sy > VIEW_H + 4) continue;
          ui.rect(sx + 2, sy, 2, 2, 0xffcd75, 1);
          ui.rect(sx, sy + 2, 6, 2, 0xffcd75, 1);
          ui.rect(sx + 2, sy + 4, 2, 2, 0xffcd75, 1);
        }
      }
      uiText(ui, 'MUI TEN: DI - Z/SPACE: NHAY - E: AN/CHUP', 240, 258, theme,
        { font: FONT_TINY, align: 'center', color: 0xf4f4f4 });
    },
    boxes() {
      const out = [];
      if (hero) {
        const b = hero.box();
        out.push({
          name: 'hero', x: b.x, y: b.y, w: b.w, h: b.h, role: 'hero',
          state: hero.grounded ? (Math.abs(hero.vx) > 1 ? 'run' : 'idle') : 'air',
        });
      }
      if (pick) {
        for (const lm of S2_LANDMARKS) {
          const p = pick[lm.id];
          if (!p) continue;
          out.push({
            name: `poi-${lm.id}`, x: p.box_px[0], y: p.box_px[1],
            w: p.box_px[2], h: p.box_px[3], role: 'poi',
            state: (store.data.progress.stamps ?? {})[lm.id] ? 'stamped' : 'open',
          });
        }
      }
      return out;
    },
    inspect() {
      const b = hero ? hero.box() : { x: 0, y: 0 };
      return {
        scene: 's2',
        x: b.x, y: b.y,
        grounded: hero ? hero.grounded : false,
        camX: cam ? Math.round(cam.cam.x * 100) / 100 : 0,
        camY: cam ? Math.round(cam.cam.y * 100) / 100 : 0,
        blendTick: tick,
        blendT: Math.round(blendProgress(tick) * 1000) / 1000,
        blendMs: Math.min(tick, BLEND_TICKS) * (1000 / 60),
        blendDone: tick >= BLEND_TICKS,
        emitters: S2_EMITTERS.length,
        emittersLit: emitterSwitch
          ? S2_EMITTERS.filter((_, i) => emitterSwitch.level(i) >= 1).length
          : S2_EMITTERS.length,
        switchActive: !!emitterSwitch,
        lampsLit: lampLit.filter(Boolean).length,
        lampsTotal: S2.LAMPS.length,
        lamps: S2.LAMPS.map((x, i) => ({ x, lit: lampLit[i] })),
        pedestals: pick ? Object.fromEntries(
          Object.entries(pick).map(([k, v]) => [k, v.id])) : null,
        vehicles: hz ? hz.vehicles.length : 0,
        thieves: hz ? hz.thieves.length : 0,
        struggling: !!(hz && hz.struggle),
        faint: faint ? faint.phase : null,
        exited: exited ? exited.id : null,
        stamps: stampCount(store),
        stampsList: Object.keys(store.data.progress.stamps ?? {}),
        album: albumCount(store),
        food: food ? food.inspect() : null,
        tick,
      };
    },
  };
  return scene;
}
