// @ts-check
// T12b — Scene S3 Bến sông: Bitexco, Landmark 81, cầu Thủ Thiêm 1, Ba Son.
//
// Side-view platformer (như level mẫu S2): 1440x560, mặt đất feet 528,
// 3 tầng thềm one-way (y 496/464/432, cách nhau 32px = 4 tile <=
// clearance 39.25px) + tầng 4 bí mật (y400), 1 hố công trường
// (x304..352, rộng 48px) + sông Sài Gòn (x1000..1300, rộng 300px,
// KHÔNG nhảy qua được ở mặt đất — bắt buộc đi cầu), cổng phải sang S4
// (x1410..1440). Camera cuộn ngang + dọc theo hero.
//
// Env DUSK (không có SUNSET trong engine — xem ghi chú ở
// recipes/landmarks.js S3): buildSceneEnv(stack, 'dusk') — env DUSK CÓ
// SẴN từ T8 (src/palette.js: dark 0.32, cùng palette name 'saigon'),
// blend DAY->DUSK đúng 4s (240 tick) khi vào scene. Trời hoàng hôn
// (#ef7d57 -> #ffcd75) vẽ bằng skyGradient trên far layer + mặt trời
// render-time; không sửa palette.js (đổi env chung sẽ ảnh hưởng S7).
//
// Cầu là THỀM CAO bắc qua (SPEC §14 câu 8 đã chốt): deck y432 là ledge
// tầng 3 (x960..1344), tới được qua chuỗi C1 (y496) -> C2 (y464) ->
// deck (mỗi bậc 32px); rơi khỏi 2 mép deck = rơi xuống sông = ngất về
// checkpoint (câu 6). Xuống bờ phải bằng cách rơi xuống mặt đất
// x1300..1440.
//
// Bệ đóng dấu RANDOM: mỗi địa danh 2 ứng viên (1 mặt đất + 1 thềm cao);
// mỗi lần load level chọn 1 ứng viên / địa danh (pickPedestals); chỉ
// bệ được chọn mới có trigger stamp (theo box bệ, ground 48x24 / cao
// theo box bệ), bệ còn lại là bục trang trí (sao vàng động chỉ ở bệ
// được chọn). Stamp/selfie như T5/T6: burst 12 sparkles, selfie modal,
// lưu album. "Cầu" (SPEC §3 mục 9) là MỘT địa danh: 2 bệ Ba Son
// đóng 'cau-thu-thiem-1' như 2 bệ Thủ Thiêm 1 (WO-T12b-3) — tính /12.
//
// Quầy ăn (tọa độ PLAN, S3.STALLS): cơm tấm trên ledge-b2 x660 (nhảy
// từ B1 lên 32px). Ăn xong log food[dishId]. recipes/food.js đã đồng
// bộ cùng tọa độ ở T12b (quay-com-tam x660/baseY464/tier2, status giữ
// 'draft' vì test T7 bắt S2-S5 draft chờ T12).
//
// Hazards (G9 = 5 loại): xe máy/ô tô movers trên lòng đường bờ trái
// (x0..1000, spawn ngoài mép camera, 120-180 px/s, chạm là ngất ->
// createFaint -> về checkpoint); trộm đi lại chân Landmark 81
// (overlap -> giằng co inline: mash trái/phải xen kẽ, thanh tự lùi,
// thắng/thua theo SPEC §6.3 — KHÔNG dùng modal struggle vì main.js
// chưa đăng ký scene 'struggle', coordinator nối dây ở bước tích hợp);
// hố công trường + sông (rơi xuống = ngất về checkpoint, SPEC §14 câu
// 6 đã chốt); gió sông trên cầu chỉ khai zone + vẽ cờ (cường độ đẩy
// chưa có số — T9a chốt bằng playtest, không bịa số ở đây).
//
// Cổng S4: exit tiles mở ở mép phải (rows 54..65); đi vào thì ghi
// exited + toast + switchTo('s4') (T13: S4 đã đăng ký ở main.js).
import {
  bakeScene, parseGrid, layerStack, Z, hexToLinear, skyGradient,
  createWind, createLife, createCloudDrift, createCritters,
  createWaterSurface,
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
  S3, paintBitexco, paintLandmark81, paintS3Bridge,
  paintS3Street, paintS3Ledges, paintS3Pedestals, paintS3Gate,
  paintS3Lamps, paintS3FarSkyline, paintS3MidRoofline, paintS3Buildings,
} from '../../recipes/landmarks.js';
import { emitterLevel } from '../../recipes/neon.js';

const VIEW_W = 480;
const VIEW_H = 270;
const S = setFrame(VIEW_W, VIEW_H);

registerPalettes();

/** 3 địa danh chính S3: id save + tên hiển thị (khớp MAIN_LANDMARKS
 *  trong hud.js). "Cầu" là MỘT địa danh (SPEC §3 mục 9): cả Thủ Thiêm
 *  1 và Ba Son đều đóng 'cau-thu-thiem-1' — S3.PEDESTALS có 4 ứng viên
 *  cho cầu (2 Thủ Thiêm 1 + 2 Ba Son), pick 1 ứng viên / địa danh.
 *  Tên CÓ DẤU (glyph font đã có từ commit U3/U6) — KHÔNG sửa font.js. */
export const S3_LANDMARKS = [
  { id: 'bitexco', name: 'BITEXCO' },
  { id: 'landmark-81', name: 'LANDMARK 81' },
  { id: 'cau-thu-thiem-1', name: 'CẦU THỦ THIÊM 1' },
];
const LANDMARK_BY_ID = Object.fromEntries(S3_LANDMARKS.map((l) => [l.id, l]));

/**
 * Chọn ngẫu nhiên 1 ứng viên bệ / địa danh (plan-S3.json pedestals_random).
 * rng chích được để test xác định (mặc định Math.random). Trả
 * { [landmarkId]: candidate } — đúng 1 bệ có trigger / địa danh.
 * @param {() => number} [rng]
 */
export function pickPedestals(rng = Math.random) {
  const out = {};
  for (const lm of S3_LANDMARKS) {
    const cands = S3.PEDESTALS.filter((p) => p.landmark === lm.id);
    out[lm.id] = cands[Math.min(cands.length - 1, Math.floor(rng() * cands.length))];
  }
  return out;
}

/**
 * Zone trigger stamp cho các bệ ĐƯỢC CHỌN (chỉ bệ này mới có pickup).
 * Ground: zone 48x24 quanh bệ (feet 528 -> y504..528); cao: theo box
 * bệ (hero đứng trên thềm, body trùng box bệ theo chiều dọc).
 * @param {{ [k: string]: any }} pick kết quả pickPedestals()
 */
export function s3PedestalPickups(pick) {
  return Object.values(pick).map((p) => {
    const [px, py] = p.box_px;
    const ground = p.layer === 0;
    return {
      id: p.landmark,
      x: px - 12,
      y: ground ? 504 : py - 8,
      w: 48,
      h: 24,
      pad: 4,
      pedestal: p.id,
    };
  });
}

/** Lưới va chạm 180x70 (tile 8px): trần + 2 tường biên + mặt đất + hố
 *  công trường + sông + 9 thềm (gồm deck) + 2 bí mật + cổng. */
export function s3Rows() {
  const rows = [];
  for (let y = 0; y < 70; y++) {
    let row = '';
    for (let x = 0; x < 180; x++) {
      let ch = '.';
      if (y === 0 || x === 0) ch = '#';
      if (x === 179 && !(y >= S3.GATE.from && y <= S3.GATE.to)) ch = '#';
      if (y >= 66 && !((x >= S3.PIT.x0 && x <= S3.PIT.x1) || (x >= S3.RIVER.x0 && x <= S3.RIVER.x1))) ch = '#';
      row += ch;
    }
    rows.push(row);
  }
  const set = (r, x0, x1) => { rows[r] = rows[r].slice(0, x0) + '-'.repeat(x1 - x0 + 1) + rows[r].slice(x1 + 1); };
  for (const l of S3.LEDGES) set(l.row, l.x0, l.x1);
  for (const s of S3.SECRETS) set(s.row, s.x0, s.x1);
  return rows;
}

const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],
  near: 1,
  // Haze hoàng hôn #ef7d57 (plan light.haze) — trong palette, không xám bùn.
  // floor far 0.20 (bài học S2 fixup r1 WO-4/WO-5): trời render đúng tone,
  // mây/sao/skyline không chìm.
  haze: { preset: 'day', color: hexToLinear(0xef7d57), floor: { near: 0.10, far: 0.20 } },
  light: false,
});
const ENV_DAY = buildSceneEnv(STACK, 'day');
const ENV_DUSK = buildSceneEnv(STACK, 'dusk');

/** Emitter rects (surface layer) — ghi khi bake để scene + test cùng đọc. */
export const S3_EMITTERS = [];
let BAKED = null;
let BAKE_MS = null;
function bakeS3() {
  if (BAKED) return BAKED;
  const t0 = performance.now();
  const grid = parseGrid(s3Rows());
  S3_EMITTERS.length = 0;
  BAKED = bakeScene({
    seed: 1, view: [VIEW_W, VIEW_H], size: [S3.W, S3.H],
    grid,
    layers: STACK.layers,
    stages: [
      {
        name: 'far', paint(ctx) {
          const F = ctx.layers.far;
          // Gradient trời hoàng hôn TOÀN far layer (khác S2 chỉ 52%):
          // torso trên thềm cao (world y400-460) cũng cần nền trời sáng
          // #ffcd75 phía sau ở chỗ không có nhà; mây/sao/tháp xa vẽ đè lên.
          skyGradient(F, 0, 0, F.w, F.h,
            [0xef7d57, 0xffcd75], { seed: ctx.seed });
          paintS3FarSkyline(F, ctx.seed);
        },
      },
      {
        name: 'mid', paint(ctx) {
          paintS3MidRoofline(ctx.layers.mid, ctx.seed);
        },
      },
      {
        name: 'surface', paint(ctx) {
          const P = ctx.layers.surface;
          paintS3Street(P, S);
          paintS3Buildings(P);
          paintBitexco(P, S, S3_EMITTERS);
          paintLandmark81(P, S, S3_EMITTERS);
          paintS3Bridge(P, S, S3_EMITTERS);
          paintS3Ledges(P);
          paintS3Pedestals(P);
          paintS3Gate(P);
          paintS3Lamps(P);
          for (const st of S3.STALLS) paintStall(P, st);
        },
      },
    ],
  });
  BAKE_MS = performance.now() - t0;
  return BAKED;
}
/** Bake S3 + số ms đo được (node-run/test dùng để kiểm budget <250ms/screen). */
export function bakeS3Measured() {
  bakeS3();
  // Metric NHẤT QUÁN với gate TASKS + engine (như S2 fixup r1 WO-9):
  // dùng baked.stats.msPerScreen của engine khi có; fallback chia
  // ÷6.22 (3 screens × 2.07 hệ số chiều cao 560/270).
  const perScreen = BAKED.stats && BAKED.stats.msPerScreen != null
    ? BAKED.stats.msPerScreen : BAKE_MS / 6.22;
  return { baked: BAKED, ms: BAKE_MS, screens: S3.W / VIEW_W, perScreen };
}

/** Timeline demo (?demo=1): đi phải suốt scene, qua các bệ. */
const DEMO_TIMELINE = [{ at: 0, hold: 'right' }];

/** Màu tiny cho chim đậu trên dây (silhouette tối trên trời hoàng hôn). */
const BIRD_SPOTS = [[320, 477], [700, 480], [820, 478]];

/**
 * Mây trôi trên trời (world px): [baseX, y, w, speed px/tick].
 * Như S2 (fixup r2/r3 WO-4/WO-14): vẽ theo scene `tick`, KHÔNG qua
 * createCloudDrift/life-time — clip đo D7 dùng __px.step() làm life-time
 * đứng yên. Mây tick trôi 0.4-0.6px/tick = 48-72px mỗi khoảng clip 2s,
 * đo được bằng centroid. Chỉ 2 màu đã có (#94b0c2 đế + #f4f4f4 lobe
 * sáng), không thêm màu C1.
 */
const SKY_CLOUDS = [
  [0, 14, 130, 0.5], [480, 14, 150, 0.5], [700, 14, 140, 0.5], [960, 14, 140, 0.5],
  [240, 32, 140, 0.4], [580, 32, 120, 0.4], [720, 32, 130, 0.4], [900, 32, 130, 0.4], [1200, 32, 150, 0.4],
  [120, 66, 150, 0.6], [300, 66, 140, 0.6], [600, 66, 130, 0.6], [1080, 66, 140, 0.6],
  [100, 86, 130, 0.45], [360, 86, 100, 0.45], [840, 86, 150, 0.45], [1320, 86, 140, 0.45],
];
/** Sao sớm hoàng hôn (world px): [x, y, bright] — rải khắp dải trời. */
const SKY_STARS = Array.from({ length: 24 }, (_, i) => [
  (i * 61 + 37) % 1440, 8 + ((i * 37) % 92), i % 5 === 0,
]);
/** Mặt trời hoàng hôn (world px, tâm): plan box x1100 y60 w40 h40. */
const SKY_SUN = { x: 1100, y: 60 };

/**
 * Factory scene S3.
 * @param {any} app
 * @param {any} env LightEnv dùng chung của game — S3 dùng env riêng (blend DAY->DUSK), tham số chỉ để giữ chữ ký chung
 */
export function createS3Scene(app, env) {
  void env;
  const world = worldFromRows(s3Rows(), [{ side: 'right', from: S3.GATE.from, to: S3.GATE.to, id: S3.GATE.id }]);
  const theme = SG_UI_THEME;
  const store = heroStore();
  const hud = createGameHud({ store });
  const wind = createWind({ x: 10, gust: 16, seed: 1 });
  const life = createLife({ wind, view: [VIEW_W, VIEW_H], seed: 1 });
  // Mây DUSK (mẫu S2): kind 'puff' — wisp 1-3px tàng hình dưới haze.
  life.add(createCloudDrift({
    x: 0, y: 6, w: S3.W, h: 44, count: 8, speed: 6, kind: 'puff',
    size: [40, 90],
    colors: [0x94b0c2, 0xf4f4f4, 0xf4f4f4], plane: STACK.planes[1],
  }));
  life.add(createCritters({
    spots: BIRD_SPOTS, preset: 'birds', scare: 56,
    colors: [0x1a1c2c, 0x333c57, 0x94b0c2],
  }));
  // Sông Sài Gòn: mặt nước lò xo + gợn + PHẢN CHIẾU skyline (mirror).
  // Màu hoàng hôn: crest vàng #ffcd75, thân teal #257179 (plan),
  // tint phản chiếu cam #ef7d57. Vẽ qua life.draw(pass 1) + drawFx.
  life.add(createWaterSurface({
    x: S3.RIVER.x, y: S3.RIVER.y, w: S3.RIVER.w,
    colors: [0xffcd75, 0x257179, 0xef7d57], mirror: true,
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
  const lampLit = S3.LAMPS.map(() => false);
  // Env blend: object riêng, renderer đọc mỗi frame; blendEnv ghi đè vào nó.
  const blendEnvObj = blendEnv({}, ENV_DAY, ENV_DUSK, 0);
  /** @type {any} */ let emitterSwitch = null;
  /** Hazards: xe + trộm (scene tự quản, xem đầu file). */
  let hz = null;
  /** @type {any} */ let faint = null;
  /** Xe spawn: mỗi 5s tối đa 2 xe, chỉ khi hero qua khỏi vùng spawn an toàn. */
  let vehicleTimer = 0;
  let vehicleKind = 0;
  /** Đã qua cổng S4 chưa (ghi nhận; onExit switchTo('s4')). */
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
      recordCheckpoint(store, zones, 's3');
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

  /** Ngất vì xe / hố / sông (không ngất chồng, không ngất lúc đang giằng co). */
  function startFaint(cause) {
    if (!faint || faint.phase !== 'idle' || (hz && hz.struggle)) return false;
    return faint.start(cause);
  }

  const scene = {
    camera: CAM,
    enter(_app, data) {
      bakeS3();
      app.renderer?.setEnvironment(blendEnvObj);
      app.renderer?.preloadPalette('saigon');
      app.setLayers(BAKED);
      emitterSwitch = null;
      const surf = BAKED.layers.find((l) => l.name === 'surface');
      if (surf && app.renderer && typeof app.renderer.updateLayerRect === 'function') {
        emitterSwitch = createEmitterSwitch(app.renderer, surf, S3_EMITTERS,
          { off: 0x1c1820, start: 0 });
      }
      // Bệ random: ?pedestal=<candidate-id> ép 1 ứng viên (chụp/test);
      // không có thì chọn ngẫu nhiên 1 ứng viên / địa danh.
      pick = pickPedestals();
      const forced = app.param ? String(app.param('pedestal', '')) : '';
      if (forced) {
        const cand = S3.PEDESTALS.find((p) => p.id === forced);
        if (cand) pick[cand.landmark] = cand;
      }
      let spawn = { ...S3.SPAWN };
      const poi = app.param ? String(app.param('poi', '')) : '';
      if (poi && pick[poi]) {
        const p = pick[poi];
        const feet = p.box_px[1] + p.box_px[3];
        spawn = { x: p.box_px[0] + 6, y: feet - 16 };
      } else if (data && data.spawn) {
        spawn = data.spawn;
      } else {
        spawn = checkpointSpawn(store, 's3', S3.SPAWN);
      }
      const foodId = app.param ? String(app.param('food', '')) : '';
      if (foodId) {
        const st = S3.STALLS.find((s) => s.dish === foodId || s.id === foodId);
        if (st) spawn = { x: st.zone.x + 2, y: st.zone.y + st.zone.h - 16 };
      }
      hero = createPlatformerHero(world, {
        x: spawn.x, y: spawn.y,
        onExit: (ex) => {
          exited = ex;
          toast = { text: 'QUA CỔNG S4', until: tick + 180 };
          // T13: cổng nối thật sang S4 (đã đăng ký ở main.js).
          app.switchTo('s4', undefined, GATE_FADE);
        },
      });
      cam = createPlatformerCamera(VIEW_W, VIEW_H, S3.W, S3.H);
      cam.snap(hero);
      scene.camera = cam.cam;
      Object.assign(CAM, cam.cam);
      heroActor = new HeroActor(loadHeroLook(store), { H: 30 });
      heroActor.setMode('idle', 'E');
      zones = createGameTriggers(store, {
        spawn: { ...S3.SPAWN },
        pickups: s3PedestalPickups(pick),
        checkpoints: S3.CHECKPOINTS.map((c) => ({ ...c })),
      }, { sceneId: 's3' });
      food = createFoodSession(store, {
        auto: !!(app.param && app.param('autoeat', false)),
      });
      for (const st of S3.STALLS) {
        addFoodZone(zones, {
          id: st.id, dish: st.dish, x: st.zone.x, y: st.zone.y, w: st.zone.w, h: st.zone.h,
        });
      }
      // Hazards: xe movers bờ trái + 1 trộm chân Landmark 81; ngất -> createFaint.
      hz = createHazards({
        groundY: S3.GROUND_Y, minX: 0, maxX: 1000, store, sceneId: 's3',
        fallback: { ...S3.SPAWN },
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
      hz.addThief(createThief({ x: 660, groundY: S3.GROUND_Y })); // giữa zone 560..760: người chơi thấy trước khi trộm tới gần
      faint = createFaint({
        store, sceneId: 's3', fallback: { ...S3.SPAWN },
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
      // cửa sổ landmark flicker nhẹ sau khi bật, đèn Ba Son nhấp nháy
      // theo nhịp 4s (plan motion ba-son-lights, period 4).
      const p = blendProgress(tick);
      blendEnv(blendEnvObj, ENV_DAY, ENV_DUSK, p);
      if (emitterSwitch) {
        emitterSwitch.setAll((i) => {
          const e = S3_EMITTERS[i];
          const base = emitterLevel(i, tick / 60, { start: 0.3, stagger: 0.13, ramp: 0.5 });
          if (e && e.kind === 'window') {
            // Flicker nhẹ sau khi bật: 0.85 + 0.15*sin (không boil).
            return base * (0.85 + 0.15 * Math.sin(tick / 30 + i * 1.7));
          }
          if (e && e.kind === 'bason') {
            // Đèn trụ Ba Son nhấp nháy nhịp 4s (240 tick): sáng 3/4 chu kỳ.
            return base * (0.7 + 0.3 * Math.sin(tick / 38 + i * 1.3));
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
            store, sceneId: 's3', fallback: { ...S3.SPAWN },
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
      // Xe: spawn ngoài mép camera theo hướng hero, tối đa 2 xe, CHỈ
      // trên bờ trái (x0..1000 — xe không chạy trên sông).
      // WO-15 (bài học S2 fixup r3): đồng hồ xe CHỈ chạy khi hero đã
      // qua x200 — trước đây nó chạy từ lúc vào scene (cả 300 tick
      // blend hero đứng yên), nên xe đầu tiên spawn đúng lúc người chơi
      // bắt đầu đi và đuổi kịp hero từ sau lưng ngay màn đầu; giờ xe
      // đầu tiên chỉ tới 5s SAU KHI hero qua x200.
      if (hero.x > 200 && hero.x < 950) vehicleTimer += dt;
      if (vehicleTimer >= 5 && hz.vehicles.length < 2 && hero.x > 200 && hero.x < 950) {
        vehicleTimer = 0;
        const dir = hero.vx >= 0 ? 1 : -1;
        const kind = vehicleKind % 2 === 0 ? 'bike' : 'car';
        vehicleKind += 1;
        const sx = dir > 0 ? CAM.x - 40 : CAM.x + VIEW_W + 40;
        if (sx >= 0 && sx <= 1000) {
          const speed = 120 + Math.random() * 60;
          hz.addVehicle(createVehicle(kind, { x: sx, groundY: S3.GROUND_Y, speed, dir }));
        }
      }
      hz.update(dt, hero.body);
      // Trộm kẹp trong zone plan 560..760 (SPEC §6.1/plan-S3.json
      // ENEMIES) sau mỗi tick hazards — trộm chỉ gặp hero khi hero
      // bước vào chân Landmark 81, không bao giờ mò về màn đầu
      // (nguyên nhân kẹt x=221 ở S2, WO-15).
      for (const t of hz.thieves) t.x = Math.max(560, Math.min(760, t.x));
      // Rơi xuống hố công trường / sông: chân qua khỏi đáy level + 24px
      // -> ngất về checkpoint (SPEC §14 câu 6 đã chốt).
      if (hero.body.y + BODY_H > 552) {
        startFaint('pit');
      }
      zones.update(hero.body, onTrigger);
    },
    render(r) {
      life.draw(r.batch, 0, r.camera);
      life.draw(r.batch, 1, r.camera);
      life.drawFx(r.fx);
      life.lights(r);
      // Mặt trời hoàng hôn (render-time fx, unlit — như mặt trăng S2):
      // đĩa bậc thang #ffcd75/#f4f4f4 40px + 4 chấm glow vàng.
      r.fx.style({ blend: 'alpha', lit: false, gain: 1, z: Z.HERO });
      r.fx.rect(SKY_SUN.x + 8, SKY_SUN.y, 24, 4, 0xffcd75, 1);
      r.fx.rect(SKY_SUN.x, SKY_SUN.y + 4, 40, 32, 0xffcd75, 1);
      r.fx.rect(SKY_SUN.x + 8, SKY_SUN.y + 36, 24, 4, 0xffcd75, 1);
      r.fx.rect(SKY_SUN.x + 12, SKY_SUN.y + 10, 16, 12, 0xf4f4f4, 1);
      for (const [gx, gy] of [[-3, -3], [43, -3], [-3, 43], [43, 43]]) {
        r.fx.rect(SKY_SUN.x + gx, SKY_SUN.y + gy, 1, 1, 0xffcd75, 1);
      }
      // Mây trôi trên dải trời (D5/C5/D7 — mẫu S2): 3 rect bậc thang
      // (đế #94b0c2 + 2 lobe sáng #f4f4f4), emis 120 + emisGI 0, z WALL.
      // Trôi 0.4-0.6px/tick = 48-72px mỗi khoảng clip 2s.
      r.batch.style({ z: Z.WALL, emis: 120, emisGI: 0 });
      for (const [bx, by, bw, sp] of SKY_CLOUDS) {
        const cx = Math.round(((bx + tick * sp) % (S3.W + 280)) - 140);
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
      // Tán cọ đung đưa (D7, mẫu S2): ellipse tán 3 lớp, lệch ngang
      // ±6px theo tick. Thân bake tĩnh; tán vẽ bằng r.fx (unlit).
      r.fx.style({ blend: 'alpha', lit: false, gain: 1, z: Z.HERO });
      for (const tx of S3.TREES) {
        const sway = Math.round(6 * Math.sin(tick / 40 + tx * 0.013));
        r.fx.ellipse(tx + sway, 380, 14, 4, LEAF[1], 1);
        r.fx.ellipse(tx - 3 + sway, 376, 10, 4, LEAF[2], 1);
        r.fx.ellipse(tx + 4 + sway, 373, 7, 3, LEAF[3], 1);
      }
      // Chim bay ngang (D7, mẫu S2): 3 con, y 300-340 (lọt khung
      // gameplay camY 290), tốc độ 0.65-0.95px/tick, cánh đập 2 frame
      // đổi mỗi 6 tick, thân 10x4 TỐI #1a1c2c. Vẽ bằng r.batch z FORE
      // (0.14, trước mọi chi tiết mặt tiền) — bài học S2 fixup r3 đợt 5:
      // z ACTOR mặc định bị mặt tiền Z.FRONT nuốt.
      r.batch.style({ z: Z.FORE });
      for (let i = 0; i < 3; i++) {
        const sp = [0.8, 0.65, 0.95][i];
        const off = [0, 700, 1150][i];
        const bx = Math.round(((tick * sp + off) % (S3.W + 160)) - 80);
        const by = 300 + i * 16 + Math.round(3 * Math.sin(tick / 30 + i * 2));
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
      r.batch.resetStyle();
      // Cờ trên lan can cầu (D7): 3 cờ đỏ phấp phới theo tick.
      r.batch.style({ z: Z.FORE });
      for (const [fx, fy] of [[1000, 392], [1150, 392], [1300, 392]]) {
        const wave = Math.round(2 * Math.sin(tick / 12 + fx * 0.05));
        r.batch.rect(fx, fy, 1, 8, 0x333c57);
        r.batch.rect(fx + 1, fy, 8, 4, 0xb13e53);
        r.batch.rect(fx + 1 + wave, fy + 4, 6, 1, 0xef7d57);
      }
      r.batch.resetStyle();
      // Mảng nắng trên lan can cầu (c) T12b WO-T12b-4c r3 — nắng hoàng
      // hôn lọt qua khe nhà, rọi lên parapet đúng băng torso y412-422
      // (x1136-1224, phủ strips đo C4 x1143-1218). Vẽ bằng r.fx unlit
      // nên không bị bóng mặt trời (sunVis) dìm như field bake: r1
      // chứng minh emis 255 cũng chỉ lên 0.62-0.67 ở bóng sâu mà còn
      // rửa áo hero qua GI. r2: mảng vẽ ở z WALL-0.02 nhưng vùng tối
      // (khối nhà giữa z 0.8 lộ qua parapet) vẫn xám — depth-test của
      // fx giấu mảng sau G-buffer. r3: z 0 (luôn trên cùng) + on
      // [WALL-0.01, 0.81] (chỉ vẽ trên px có depth parapet 0.56 hoặc
      // nhà giữa 0.8 — hero 0.36 / bệ 0.30 / cột 0.42 ngoài band nên
      // không bị mảng đè). Sọc 8px cùng phase với sọc bake (bắt đầu
      // x1136 = biên sọc) nên mảng đọc như nắng trên lan can.
      // (c) T12b vòng 2 r1 — CƠ CHẾ MỚI (đo trên ảnh verifier c1 + đọc
      // fx.glsl.js): vùng tối KHÔNG phải parapet — là khối thấp far
      // skyline [450,195,45,75] STONE[1], vẽ ở z 0.40 trong buffer far,
      // đè lên parapet (screen P2 220-264 / P4 214-258, khớp từng px,
      // parallax far 0.25). `on` [0.55,0.81] (byte 140-207) loại nó
      // (depth 102 theo z vẽ, hoặc 235 theo plane z 0.92 — cả hai đều
      // ngoài band), nên mảng r3 chỉ sáng được pixel parapet thật.
      // Đổi sang z 0.40 + on null: chỉ còn z-test (discard khi zb <
      // 101.5) — vẽ được trên parapet (143), khối far (102/235), mid
      // (204), pixel trống; vẫn KHÔNG vẽ lên hero (92), bệ (77),
      // actor (97). Không đổi rect/màu/vị trí; unlit nên không rửa áo.
      // (c) T12b vòng 2 r2 — P2' (phase 0.41 dời, x1208) vẫn FAIL 2.83 vì
      // shade theo phase render thành #4c5a62/#32499b (hero-side, cấm sửa);
      // median hẹp #ffcd75 0.821 chưa đủ cho #32499b 0.29 đạt 3:1 (cần
      // ≥0.87). Đổi sọc 8px xen kẽ trắng/vàng → 6px trắng #f4f4f4 + 2px
      // nhạt #fae1b8 (đã có sẵn trong frame): tỉ lệ trắng 50%→75%, median
      // hẹp dự tính lên #f4f4f4 0.957 → #32499b 3.30. Không trắng đặc (giữ
      // lốm đốm, chống flat); cùng x/y/z/on.
      r.fx.style({ blend: 'alpha', lit: false, gain: 1, z: 0.40, on: null });
      for (let i = 0; i < 11; i++) {
        r.fx.rect(1136 + i * 8, 412, 6, 11, 0xf4f4f4, 1);
        r.fx.rect(1136 + i * 8 + 6, 412, 2, 11, 0xfae1b8, 1);
      }
      // Bệ cầu sáng (c) r3 — thân bệ bake về tối (xem paintS3Pedestals:
      // efield emis 255 rửa áo hero #333c57->#4c5a62 qua GI) nên vẽ lại
      // thân sáng bằng r.fx unlit: sáng mà không phát GI, áo không bị
      // rửa. on [0.29, 0.31] = chỉ trên px bệ (Z.FRONT 0.30); hero
      // 0.36 ngoài band nên không bị đè. Giữ inset + chân tối STONE[0]
      // để bệ vẫn đọc là khối.
      r.fx.style({ blend: 'alpha', lit: false, gain: 1, z: 0, on: [0.29, 0.31] });
      for (const px of [1150, 1250]) {
        r.fx.rect(px, 416, 24, 16, 0xf4f4f4, 1);
        r.fx.rect(px + 4, 421, 16, 8, 0x333c57, 1);
        r.fx.rect(px, 430, 24, 2, 0x333c57, 1);
      }
      // Đèn đường proximity (ARCH §2.9 / T10): chỉ đèn trong ~60px theo
      // trục X mới bật (hysteresis 12px chống nhấp nháy ở biên).
      if (hero) {
        const heroCx = hero.body.x + hero.body.w / 2;
        for (let i = 0; i < S3.LAMPS.length; i++) {
          const lamp = S3.LAMPS[i];
          lampLit[i] = lampShouldLight(heroCx, lamp.x, lampLit[i]);
          if (lampLit[i]) {
            r.addLight({
              x: lamp.x, y: lamp.headY + 16, color: LAMP_DAY, intensity: 1.6, radius: 60, kind: 'point',
            });
            // Glow sprite stepped quanh đầu đèn (L4, mẫu S2 fixup r1
            // WO-13): 3 vòng mật độ giảm dần, KHÔNG halo gaussian.
            const lx = lamp.x, ly = lamp.headY;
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
      // Xe + trộm (hazards) — vẽ trước hero để hero đè lên khi chồng nhau.
      if (hz) {
        const B = batchRect(r.batch);
        for (const v of hz.vehicles) {
          if (v.kind === 'bike') paintBike(B, v.x, S3.GROUND_Y, v.dir, Math.floor(tick / 8) % 2);
          else paintCar(B, v.x, S3.GROUND_Y, v.dir, Math.floor(tick / 8) % 2);
        }
        for (const t of hz.thieves) {
          const dir = hero && hero.x + 4 > t.x + t.w / 2 ? 1 : -1;
          paintThief(B, t.x, S3.GROUND_Y, dir, Math.floor(tick / 12) % 2);
        }
      }
      if (hero && heroActor) {
        // L2: bóng tiếp xúc động dưới chân — rộng 34px, đo được ở hàng
        // y chân hero. Khi nhảy, lift làm bóng nhỏ + mờ dần (engine).
        const feetY = hero.y + BODY_H;
        const lift = hero.grounded ? 0 : 12;
        contactShadow(r.fx, hero.x + 4, feetY, 34, Z.HERO + 0.004, lift, 0.9);
        // L3: bóng đổ dài theo hướng nắng (mặt trời lặn phía trái, bóng
        // đổ sang PHẢI), dải band thon dần dài 72px (≥ H/2 = 15px),
        // alpha 0.7/0.45. Chỉ vẽ khi đứng đất. Trên deck, cắt band ở
        // mép phải deck (x1344) để bóng không lơ lửng trên sông.
        if (hero.grounded) {
          const hx = hero.x + 4;
          const onDeck = feetY === 432 && hx >= 960 && hx <= 1344;
          const endX = onDeck ? Math.min(hx + 72, 1344) : hx + 72;
          const endX2 = onDeck ? Math.min(hx + 36, 1344) : hx + 36;
          r.fx.style({ blend: 'alpha', lit: false, gain: 1, z: Z.HERO + 0.004 });
          r.fx.band(hx + 0.5, feetY + 0.5, endX + 0.5, feetY + 0.5, 8, 4, 0x000000, 0.7);
          r.fx.band(hx + 0.5, feetY + 0.5, endX2 + 0.5, feetY + 0.5, 8, 6, 0x000000, 0.45);
        }
        heroActor.draw(r, hero.x + 4, hero.y + 16);
      }
      if (food) food.drawSteam(r);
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
      // Biển tên 4 bệ ĐƯỢC CHỌN (chip vàng SG) — ngay trên đỉnh bệ.
      if (hero && cam && pick) {
        for (const lm of S3_LANDMARKS) {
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
        // bục Z.FRONT che — bài học S2 WO-15/r3: sao ở render() bị bục
        // che mất, kiểm bằng pixel trên render thật).
        for (const lm of S3_LANDMARKS) {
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
        for (const lm of S3_LANDMARKS) {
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
        scene: 's3',
        x: b.x, y: b.y,
        grounded: hero ? hero.grounded : false,
        camX: cam ? Math.round(cam.cam.x * 100) / 100 : 0,
        camY: cam ? Math.round(cam.cam.y * 100) / 100 : 0,
        blendTick: tick,
        blendT: Math.round(blendProgress(tick) * 1000) / 1000,
        blendMs: Math.min(tick, BLEND_TICKS) * (1000 / 60),
        blendDone: tick >= BLEND_TICKS,
        emitters: S3_EMITTERS.length,
        emittersLit: emitterSwitch
          ? S3_EMITTERS.filter((_, i) => emitterSwitch.level(i) >= 1).length
          : S3_EMITTERS.length,
        switchActive: !!emitterSwitch,
        lampsLit: lampLit.filter(Boolean).length,
        lampsTotal: S3.LAMPS.length,
        lamps: S3.LAMPS.map((l, i) => ({ x: l.x, headY: l.headY, lit: lampLit[i] })),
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
        river: true,
        windZone: [960, 1340],
        tick,
      };
    },
  };
  return scene;
}
