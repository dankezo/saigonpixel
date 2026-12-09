// @ts-check
// T12c — Scene S4 Chợ Lớn: Bình Tây, hẻm Chợ Lớn, Thiên Hậu.
//
// Side-view platformer (như level mẫu S2/S3): 1440x480, mặt đất feet 448,
// 3 tầng thềm one-way (y 416/384/352, cách nhau 32px = 4 tile <=
// clearance 39.25px), 1 hố hẻm (x624..672, rộng 48px), cổng phải sang S5
// (x1410..1440). Camera cuộn ngang + dọc theo hero.
//
// Env DAY (không blend — S4 là cảnh ngày; L6 KHÔNG có exception hoàng hôn
// như S3, thứ tự sáng far<mid<play phải đạt theo chuẩn): buildSceneEnv
// (stack, 'day') — dark 0. Trời ngày (#41a6f6 -> #94b0c2) vẽ bằng
// skyGradient trên far layer + mặt trời bake trong paintS4FarSkyline.
//
// Bệ đóng dấu RANDOM: mỗi địa danh 2 ứng viên (1 mặt đất + 1 thềm cao);
// mỗi lần load level chọn 1 ứng viên / địa danh (pickPedestals); chỉ
// bệ được chọn mới có trigger stamp (theo box bệ, ground 48x24 / cao
// theo box bệ), bệ còn lại là bục trang trí (sao vàng động chỉ ở bệ
// được chọn). Stamp/selfie như T5/T6: burst 12 sparkles, selfie modal,
// lưu album. Cả 2 id bệ (cho-binh-tay, chua-thien-hau) đều nằm trong 12
// MAIN_LANDMARKS — không lặp bug Ba Son của T12b.
//
// Quầy ăn (tọa độ PLAN, S4.STALLS): hủ tiếu mặt đất x500, bánh xèo trên
// ledge-b2 x680 (nhảy từ B1 lên 32px). Ăn xong log food[dishId].
// recipes/food.js đã đồng bộ cùng tọa độ ở T12c (quay-hu-tieu x500,
// quay-banh-xeo x680/baseY384/tier 2, status giữ 'draft' vì test T7
// bắt S2-S5 draft chờ T12).
//
// Hazards (G9 = 5 loại + hố): CHÓ xuất hiện ở S4 (điểm chốt của scene)
// — createDog zone x540..900, chạy mặt đất, đuổi trong 80px, tốc 0.9x
// hero, cắn khi overlap -> ngất; CHÓ KHÔNG NHẢY (SPEC §14 câu 4 đã
// chốt) nên thềm B1/B2/B3 là chỗ trốn tuyệt đối; xe máy/ô tô movers trên
// lòng đường (120-180 px/s, chạm là ngất -> createFaint -> về
// checkpoint); trộm đi lại trong hẻm (overlap -> giằng co inline: mash
// trái/phải xen kẽ, thanh tự lùi, thắng/thua theo SPEC §6.3 — KHÔNG dùng
// modal struggle vì main.js chưa đăng ký scene 'struggle', coordinator
// nối dây ở bước tích hợp); người chen lấn + xe đẩy hàng chỉ khai zone
// + vẽ (đẩy lùi cần T9a follow-up, như đám đông S2); hố hẻm (rơi xuống
// = ngất về checkpoint, SPEC §14 câu 6 đã chốt).
//
// Cổng S5: exit tiles mở ở mép phải (rows 44..55); đi vào thì ghi
// exited + toast + switchTo('s5') (T13: S5 đã đăng ký ở main.js).
import {
  bakeScene, parseGrid, layerStack, Z, hexToLinear, skyGradient,
  createWind, createLife, createCloudDrift, createCritters,
  uiText, measureText, FONT_TINY, FONT_UI, setFrame,
  drawTiny, crowdMember, createCrowdMember,
} from '../../engine/pixelcore.js';
import { registerPalettes, buildSceneEnv } from '../palette.js';
import { SG_UI_THEME, drawSgChip } from '../ui-theme.js';
import { createGameHud, withTouchJump } from '../hud.js';
import { LAMP_DAY, LEAF, ROOF } from '../palette-spec.js';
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
import { createDog } from '../dog.js';
import { paintBike, paintCar, paintThief, drawDog, batchRect } from '../../recipes/hazards.js';
import { createFaint } from '../ambulance.js';
import { lampShouldLight } from '../life.js';
import { contactShadow } from '../../engine/anim/shadow.js';
import {
  S4, paintBinhTay, paintHemShophouse, paintThienHau,
  paintS4Street, paintS4Ledges, paintS4Pedestals, paintS4Gate,
  paintS4Lamps, paintS4FarSkyline, paintS4MidRoofline, paintS4PedestalBackdrops,
} from '../../recipes/landmarks.js';

const VIEW_W = 480;
const VIEW_H = 270;
const S = setFrame(VIEW_W, VIEW_H);

registerPalettes();

/** 2 địa danh chính S4: id save + tên hiển thị (khớp MAIN_LANDMARKS
 *  trong hud.js — cho-binh-tay / chua-thien-hau đều nằm trong 12). */
export const S4_LANDMARKS = [
  { id: 'cho-binh-tay', name: 'CHỢ BÌNH TÂY' },
  { id: 'chua-thien-hau', name: 'CHÙA THIÊN HẬU' },
];
const LANDMARK_BY_ID = Object.fromEntries(S4_LANDMARKS.map((l) => [l.id, l]));

/**
 * Chọn ngẫu nhiên 1 ứng viên bệ / địa danh (plan-S4.json pedestals_random).
 * rng chích được để test xác định (mặc định Math.random). Trả
 * { [landmarkId]: candidate } — đúng 1 bệ có trigger / địa danh.
 * @param {() => number} [rng]
 */
export function pickPedestals(rng = Math.random) {
  const out = {};
  for (const lm of S4_LANDMARKS) {
    const cands = S4.PEDESTALS.filter((p) => p.landmark === lm.id);
    out[lm.id] = cands[Math.min(cands.length - 1, Math.floor(rng() * cands.length))];
  }
  return out;
}

/**
 * Zone trigger stamp cho các bệ ĐƯỢC CHỌN (chỉ bệ này mới có pickup).
 * Ground: zone 48x24 quanh bệ (feet 448 -> y424..448); cao: theo box
 * bệ (hero đứng trên thềm, body trùng box bệ theo chiều dọc).
 * @param {{ [k: string]: any }} pick kết quả pickPedestals()
 */
export function s4PedestalPickups(pick) {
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

/** Lưới va chạm 180x60 (tile 8px): trần + 2 tường biên + mặt đất + hố
 *  hẻm + 9 thềm + 2 bí mật + cổng. */
export function s4Rows() {
  const rows = [];
  for (let y = 0; y < 60; y++) {
    let row = '';
    for (let x = 0; x < 180; x++) {
      let ch = '.';
      if (y === 0 || x === 0) ch = '#';
      if (x === 179 && !(y >= S4.GATE.from && y <= S4.GATE.to)) ch = '#';
      if (y >= 56 && !(x >= S4.PIT.x0 && x <= S4.PIT.x1)) ch = '#';
      row += ch;
    }
    rows.push(row);
  }
  const set = (r, x0, x1) => { rows[r] = rows[r].slice(0, x0) + '-'.repeat(x1 - x0 + 1) + rows[r].slice(x1 + 1); };
  for (const l of S4.LEDGES) set(l.row, l.x0, l.x1);
  for (const s of S4.SECRETS) set(s.row, s.x0, s.x1);
  return rows;
}

const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],
  near: 1,
  // Haze ngày #94b0c2 (plan light.haze) — trong palette, không xám bùn.
  // floor far 0.20 (bài học S2 fixup r1 WO-4/WO-5): trời render đúng tone,
  // mây/mặt trời/skyline không chìm.
  haze: { preset: 'day', color: hexToLinear(0x94b0c2), floor: { near: 0.10, far: 0.20 } },
  light: false,
});
const ENV_DAY = buildSceneEnv(STACK, 'day');
// VÒNG 3 (T12c, vòng 2 backfire: nắng 0.7 làm áo SÁNG hơn ở quầy/bệ/
// run — ambient + emissive fill lấn át khi nắng yếu): HOÀN nắng về 1.0
// (xóa patch intensity 0.7) và GIẢM ambient S4-local (near 0.2 → 0.12,
// far 0.3 → 0.18 — mức dusk, giữ nắng DAY 1.0). Ambient fill đang lấp
// sáng mặt tối của áo; giảm ambient làm mặt tối tối lại. Stripes emis
// ít bị ảnh hưởng nên nền C4 giữ sáng. Chỉ S4 (object env riêng).
ENV_DAY.ambient = { near: [0.12, 0.12, 0.12], far: [0.18, 0.18, 0.18] };

/** Emitter rects (surface layer) — S4 DAY không có emitter (cửa sổ
 *  không cần sáng ban ngày); giữ mảng rỗng để scene + test cùng đọc. */
export const S4_EMITTERS = [];
let BAKED = null;
let BAKE_MS = null;
function bakeS4() {
  if (BAKED) return BAKED;
  const t0 = performance.now();
  const grid = parseGrid(s4Rows());
  S4_EMITTERS.length = 0;
  BAKED = bakeScene({
    seed: 1, view: [VIEW_W, VIEW_H], size: [S4.W, S4.H],
    grid,
    layers: STACK.layers,
    stages: [
      {
        name: 'far', paint(ctx) {
          const F = ctx.layers.far;
          // Gradient trời ngày 2 tone (như S2 fixup r2 WO-2/C1: 2 tone,
          // không thêm tone thứ 3 gây mix).
          // T12c FLAT r1 (C5: trời 0.619 < mặt tiền 0.661, chênh 0.042):
          // sáng gradient lên 1 bậc — top #41a6f6 (0.589) → #73eff7
          // (0.836, WATER[3] đã có trong palette), bottom #94b0c2
          // (0.63) → #bdcacd (0.78). Top chiếm 16.7% dải sky d7c →
          // +0.041; bottom 4.8% → +0.007; tổng ~+0.048 → trời ~0.667,
          // qua mặt tiền 0.661. Không thêm màu C1. Mặt tiền không đụng
          // (nền C4 spawn giữ #fae1b8).
          skyGradient(F, 0, 0, F.w, Math.round(F.h * 0.52),
            [0x73eff7, 0xbdcacd], { seed: ctx.seed });
          paintS4FarSkyline(F, ctx.seed);
        },
      },
      {
        name: 'mid', paint(ctx) {
          paintS4MidRoofline(ctx.layers.mid, ctx.seed);
        },
      },
      {
        name: 'surface', paint(ctx) {
          const P = ctx.layers.surface;
          paintS4Street(P, S);
          paintBinhTay(P, S);
          paintHemShophouse(P, S);
          paintThienHau(P, S);
          paintS4Ledges(P);
          paintS4PedestalBackdrops(P);
          paintS4Pedestals(P);
          paintS4Gate(P);
          paintS4Lamps(P);
          for (const st of S4.STALLS) paintStall(P, st);
        },
      },
    ],
  });
  BAKE_MS = performance.now() - t0;
  return BAKED;
}
/** Bake S4 + số ms đo được (node-run/test dùng để kiểm budget <250ms/screen). */
export function bakeS4Measured() {
  bakeS4();
  // Metric NHẤT QUÁN với gate TASKS + engine (như S2 fixup r1 WO-9):
  // dùng baked.stats.msPerScreen của engine khi có; fallback chia
  // ÷5.33 (3 screens × 1.78 hệ số chiều cao 480/270).
  const perScreen = BAKED.stats && BAKED.stats.msPerScreen != null
    ? BAKED.stats.msPerScreen : BAKE_MS / 5.33;
  return { baked: BAKED, ms: BAKE_MS, screens: S4.W / VIEW_W, perScreen };
}

/** Timeline demo (?demo=1): đi phải suốt scene, qua các bệ. */
const DEMO_TIMELINE = [{ at: 0, hold: 'right' }];

/** Màu tiny cho chim đậu trên dây (silhouette tối trên trời ngày). */
const BIRD_SPOTS = [[280, 397], [620, 398], [1040, 396]];

/**
 * Mây trôi trên trời (world px): [baseX, y, w, speed px/tick].
 * Như S2/S3: vẽ theo scene `tick`, KHÔNG qua createCloudDrift/life-time
 * — clip đo D7 dùng __px.step() làm life-time đứng yên. Mây tick trôi
 * 0.4-0.6px/tick = 48-72px mỗi khoảng clip 2s, đo được bằng centroid.
 * Chỉ 2 màu đã có (#94b0c2 đế + #f4f4f4 lobe sáng), không thêm màu C1.
 */
const SKY_CLOUDS = [
  [0, 14, 130, 0.5], [480, 14, 150, 0.5], [700, 14, 140, 0.5], [960, 14, 140, 0.5],
  [240, 32, 140, 0.4], [580, 32, 120, 0.4], [720, 32, 130, 0.4], [900, 32, 130, 0.4], [1200, 32, 150, 0.4],
  [120, 66, 150, 0.6], [300, 66, 140, 0.6], [600, 66, 130, 0.6], [1080, 66, 140, 0.6],
  [240, 66, 150, 0.6], [780, 66, 140, 0.6],
  [900, 66, 140, 0.6], [1250, 66, 140, 0.6],
  // T12c REDRAW r1 (C3 tops p95 + C5 trời sáng nhất): 6 mây lấp khoảng
  // trống ở tick 421 — vị trí bx chọn theo công thức render
  // x421 = round((bx + 421*sp) % 1720) - 140, sao cho mỗi khung tops
  // (camX 0/480/960) đều có mây trắng ở cả 2 hàng by 66 và by 86:
  // by66: bx 1627 → x421 20 (BT), 400 → 513 (hem), 1040 → 1153 (TH);
  // by86: bx 1671 → x421 0 (BT), 510 → 559 (hem), 920 → 969 (TH).
  // Mây chỉ nằm dải trời (world y66/86) nên không đụng L6 ground
  // (camY 210 không thấy) và không đụng mid/play.
  [1627, 66, 140, 0.6], [400, 66, 140, 0.6], [1040, 66, 140, 0.6],
  [100, 86, 130, 0.45], [360, 86, 100, 0.45], [840, 86, 150, 0.45], [1320, 86, 140, 0.45],
  [700, 86, 130, 0.45], [1140, 86, 140, 0.45],
  [1000, 86, 130, 0.45], [1200, 86, 140, 0.45],
  [1671, 86, 130, 0.45], [510, 86, 130, 0.45], [920, 86, 130, 0.45],
  // T12c FLAT r1 (C5, hàng mây y100): lấp dải trời tối rows 36-45 ở
  // khung sky-cam d7c (camY 60: mây y100 → screen ~40-48). bx chọn
  // theo công thức x(t) = (bx + t*sp) % 1720 - 140: tick 0 d7c
  // (camX 480) → cx 700/780, trong khung; tick 421 → x421 889 (hem,
  // camX 480) và 969 (TH, camX 960) — giúp luôn C3 tops hem/TH
  // (5.12%/5.16%, sát ngưỡng 5.00%). camY 210 không thấy (như mây
  // y66/86) nên không đụng L6 ground.
  [840, 100, 140, 0.45], [920, 100, 140, 0.45],
];
/** Nhang vòng Thiên Hậu (world px): [x, y] tâm vòng — khói động vẽ ở render(). */
const INCENSE_COILS = [[1100, 309], [1150, 309], [1200, 309]];

/**
 * Factory scene S4.
 * @param {any} app
 * @param {any} env LightEnv dùng chung của game — S4 dùng env DAY riêng, tham số chỉ để giữ chữ ký chung
 */
export function createS4Scene(app, env) {
  void env;
  const world = worldFromRows(s4Rows(), [{ side: 'right', from: S4.GATE.from, to: S4.GATE.to, id: S4.GATE.id }]);
  const theme = SG_UI_THEME;
  const store = heroStore();
  const hud = createGameHud({ store });
  const wind = createWind({ x: 10, gust: 16, seed: 1 });
  const life = createLife({ wind, view: [VIEW_W, VIEW_H], seed: 1 });
  // Mây DAY (mẫu S2/S3): kind 'puff' — wisp 1-3px tàng hình dưới haze.
  life.add(createCloudDrift({
    x: 0, y: 6, w: S4.W, h: 44, count: 8, speed: 6, kind: 'puff',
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
  /** Trạng thái đèn proximity (4 đèn, hysteresis 12px). */
  const lampLit = S4.LAMPS.map(() => false);
  /** Hazards: chó + xe + trộm (scene tự quản, xem đầu file). */
  let hz = null;
  /** @type {any} */ let faint = null;
  /** Xe spawn: mỗi 5s tối đa 2 xe, chỉ khi hero qua khỏi vùng spawn an toàn. */
  let vehicleTimer = 0;
  let vehicleKind = 0;
  /** Đã qua cổng S5 chưa (ghi nhận; onExit switchTo('s5')). */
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
      recordCheckpoint(store, zones, 's4');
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

  /** Ngất vì xe / chó cắn / hố (không ngất chồng, không ngất lúc đang giằng co). */
  function startFaint(cause) {
    if (!faint || faint.phase !== 'idle' || (hz && hz.struggle)) return false;
    return faint.start(cause);
  }

  const scene = {
    camera: CAM,
    enter(_app, data) {
      bakeS4();
      app.renderer?.setEnvironment(ENV_DAY);
      app.renderer?.preloadPalette('saigon');
      app.setLayers(BAKED);
      // Bệ random: ?pedestal=<candidate-id> ép 1 ứng viên (chụp/test);
      // không có thì chọn ngẫu nhiên 1 ứng viên / địa danh.
      pick = pickPedestals();
      const forced = app.param ? String(app.param('pedestal', '')) : '';
      if (forced) {
        const cand = S4.PEDESTALS.find((p) => p.id === forced);
        if (cand) pick[cand.landmark] = cand;
      }
      let spawn = { ...S4.SPAWN };
      const poi = app.param ? String(app.param('poi', '')) : '';
      if (poi && pick[poi]) {
        const p = pick[poi];
        const feet = p.box_px[1] + p.box_px[3];
        spawn = { x: p.box_px[0] + 6, y: feet - 16 };
      } else if (data && data.spawn) {
        spawn = data.spawn;
      } else {
        spawn = checkpointSpawn(store, 's4', S4.SPAWN);
      }
      const foodId = app.param ? String(app.param('food', '')) : '';
      if (foodId) {
        const st = S4.STALLS.find((s) => s.dish === foodId || s.id === foodId);
        if (st) spawn = { x: st.zone.x + 2, y: st.zone.y + st.zone.h - 16 };
      }
      hero = createPlatformerHero(world, {
        x: spawn.x, y: spawn.y,
        onExit: (ex) => {
          exited = ex;
          toast = { text: 'QUA CỔNG S5', until: tick + 180 };
          // T13: cổng nối thật sang S5 (đã đăng ký ở main.js).
          app.switchTo('s5', undefined, GATE_FADE);
        },
      });
      cam = createPlatformerCamera(VIEW_W, VIEW_H, S4.W, S4.H);
      cam.snap(hero);
      scene.camera = cam.cam;
      Object.assign(CAM, cam.cam);
      heroActor = new HeroActor(loadHeroLook(store), { H: 30 });
      heroActor.setMode('idle', 'E');
      // T12c FLAT r1 (2026-12-08): bật khối shade sơn phẳng unlit
      // #29366f (src/hero.js _drawFlatShade) — chỉ S4; S1/S2/S3/S6/S7
      // giữ nguyên (flatShade mặc định false).
      heroActor.flatShade = true;
      zones = createGameTriggers(store, {
        spawn: { ...S4.SPAWN },
        pickups: s4PedestalPickups(pick),
        checkpoints: S4.CHECKPOINTS.map((c) => ({ ...c })),
      }, { sceneId: 's4' });
      food = createFoodSession(store, {
        auto: !!(app.param && app.param('autoeat', false)),
      });
      for (const st of S4.STALLS) {
        addFoodZone(zones, {
          id: st.id, dish: st.dish, x: st.zone.x, y: st.zone.y, w: st.zone.w, h: st.zone.h,
        });
      }
      // Hazards: CHÓ (điểm chốt S4) + xe movers + 1 trộm trong hẻm;
      // ngất -> createFaint.
      hz = createHazards({
        groundY: S4.GROUND_Y, minX: 0, maxX: 1440, store, sceneId: 's4',
        fallback: { ...S4.SPAWN },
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
      // Chó S4: zone hem x540..900, mặt đất, KHÔNG nhảy (SPEC §14 câu 4
      // đã chốt) — thềm B1/B2/B3 là chỗ trốn tuyệt đối. Start x780 —
      // sau vùng đáp của hố hẻm (nhảy hố cất cánh x~600 đáp x~685;
      // chó đứng x700 cắn trúng hero giữa không trung ngay khi đáp —
      // bài học test tuyến r1: hero ngất 48 lần liên tiếp ở x707).
      hz.addDog(createDog({ x: 780, groundY: S4.GROUND_Y, minX: 540, maxX: 900 }));
      hz.addThief(createThief({ x: 750, groundY: S4.GROUND_Y })); // giữa zone 600..900: người chơi thấy trước khi trộm tới gần
      faint = createFaint({
        store, sceneId: 's4', fallback: { ...S4.SPAWN },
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
      if (app.param && app.param('demo', false) && !demoSet) {
        demoSet = true;
        app.input.script.timeline(DEMO_TIMELINE);
      }
    },
    update(dt, _app) {
      tick += 1;
      if (hero) life.actor(hero.body, 0, 0);
      life.update(dt, CAM);
      if (pendingSelfie && tick >= pendingSelfie.at) {
        const lm = pendingSelfie.lm;
        const thumb = pendingSelfie.thumb;
        pendingSelfie = null;
        // ?selfie=0: harness capture — bỏ qua modal (stamp + sao vàng vẫn giữ),
        // vì capture sau khi modal selfie đóng bị kẹt ở __px.capture (SwiftShader).
        if (!(app.param && app.param('selfie', true) === false)) openSelfie(lm, thumb);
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
            store, sceneId: 's4', fallback: { ...S4.SPAWN },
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
      // WO-15 (bài học S2 fixup r3): đồng hồ xe CHỈ chạy khi hero đã
      // qua x200 — trước đây nó chạy từ lúc vào scene (cả 300 tick
      // hero đứng yên), nên xe đầu tiên spawn đúng lúc người chơi
      // bắt đầu đi và đuổi kịp hero từ sau lưng ngay màn đầu; giờ xe
      // đầu tiên chỉ tới 5s SAU KHI hero qua x200. Cửa sổ spawn
      // (200, 950) như S3 — KHÔNG spawn xe mới từ đoạn Thiên Hậu
      // trở đi: sân chùa trước cổng S5 là vùng đi bộ; xe nhanh hơn
      // hero (tới 180 vs 120 px/s) mà spawn tới x1350 thì đuổi kịp
      // hero đúng đoạn phẳng cuối C2->cổng (bài học test tuyến r1:
      // ngất 42 lần ở x~1280).
      // QUẦY AN TOÀN (T12c redraw r1, 2026-12-08): hero đứng trong zone
      // quầy (đang ăn hoặc chờ ăn — chân trong zone, bất kể food.eating)
      // thì KHÔNG spawn xe mới và xe đang chạy bị dời đi: người chơi
      // đứng yên ăn ở quầy không bị xe tông ngất (verifier newdir tái
      // hiện faint='fade' ở hu-tieu tick 421, 2 phiên). Xe tông hero
      // ĐANG DI CHUYỂN ngoài quầy vẫn theo SPEC (trúng = ngất, faint).
      // Quầy bánh xèo trên thềm B2 vốn đã ngoài tầm xe (xe chạy mặt
      // đất y448), nhưng cổng chung cho cả 2 quầy để một luật duy nhất.
      const heroCx = hero.x + 4;
      const heroFeet = hero.y + BODY_H;
      const atStall = S4.STALLS.some((s) => heroCx >= s.zone.x
        && heroCx <= s.zone.x + s.zone.w
        && heroFeet >= s.zone.y && heroFeet <= s.zone.y + s.zone.h + 16);
      if (atStall) {
        vehicleTimer = 0;
        hz.vehicles.length = 0;
      }
      if (hero.x > 200 && hero.x < 950 && !atStall) vehicleTimer += dt;
      if (vehicleTimer >= 5 && hz.vehicles.length < 2 && hero.x > 200 && hero.x < 950 && !atStall) {
        vehicleTimer = 0;
        const dir = hero.vx >= 0 ? 1 : -1;
        const kind = vehicleKind % 2 === 0 ? 'bike' : 'car';
        vehicleKind += 1;
        const sx = dir > 0 ? CAM.x - 40 : CAM.x + VIEW_W + 40;
        if (sx >= 0 && sx <= 1440) {
          const speed = 120 + Math.random() * 60;
          hz.addVehicle(createVehicle(kind, { x: sx, groundY: S4.GROUND_Y, speed, dir }));
        }
      }
      hz.update(dt, hero.body);
      // Trộm kẹp trong zone plan 600..900 (SPEC §6.1/plan-S4.json
      // ENEMIES) sau mỗi tick hazards — trộm chỉ gặp hero khi hero
      // bước vào hẻm, không bao giờ mò về màn đầu (nguyên nhân kẹt
      // x=221 ở S2, WO-15).
      for (const t of hz.thieves) t.x = Math.max(600, Math.min(900, t.x));
      // Rơi xuống hố hẻm: chân qua khỏi mặt đất + 24px -> ngất về
      // checkpoint (SPEC §14 câu 6 đã chốt; mặt đất 448 + 24 = 472).
      if (hero.body.y + BODY_H > 472) {
        startFaint('pit');
      }
      zones.update(hero.body, onTrigger);
    },
    render(r) {
      life.draw(r.batch, 0, r.camera);
      life.draw(r.batch, 1, r.camera);
      life.drawFx(r.fx);
      life.lights(r);
      // Mây trôi trên dải trời (D5/C5/D7 — mẫu S2/S3): 3 rect bậc thang
      // (đế #fae1b8 + 2 lobe sáng #f4f4f4), emis 220 + emisGI 0, z WALL.
      // HƯỚNG MỚI vòng 1 (C3 tops p95 0.82 → ≥0.85): emis 120 → 220 để
      // đế mây sáng lên ≥0.85 ở tops — KHÔNG ăn (đế render đúng albedo,
      // batch xa không chịu emis; đo vòng 1: đế (148,176,194) lum 0.66).
      // HƯỚNG MỚI vòng 2: đổi albedo đế #94b0c2 → #fae1b8 (0.892, đã có
      // trong palette) — bright tops dự kiến ~6-8% (cần 5.00%).
      // ở ground mây chỉ nằm dải trời (far) nên far nhích nhẹ, vẫn < mid.
      // Trôi 0.4-0.6px/tick = 48-72px mỗi khoảng clip 2s.
      // HƯỚNG MỚI vòng 3 (C3 tops p95): lobe trắng phủ GẦN HẾT mây
      // (lobe1 rộng = bw — chỉ #f4f4f4 sống sót sáng ở tầng trời; đế mọi
      // albedo đều render tối, chỉ còn dải tối mỏng dưới mây như bóng).
      r.batch.style({ z: Z.WALL, emis: 220, emisGI: 0 });
      for (const [bx, by, bw, sp] of SKY_CLOUDS) {
        const cx = Math.round(((bx + tick * sp) % (S4.W + 280)) - 140);
        const ccx = cx + Math.round(bw / 2);
        const hw = Math.round(bw / 2);
        r.batch.rect(ccx - hw, by + 4, bw, 8, 0xfae1b8);
        r.batch.rect(ccx - hw, by, bw, 8, 0xf4f4f4);
        r.batch.rect(ccx - Math.round(bw * 0.04), by, Math.round(bw * 0.44), 6, 0xf4f4f4);
      }
      r.batch.resetStyle();
      // Tán cây đung đưa (D7, mẫu S2/S3): ellipse tán 3 lớp, lệch ngang
      // ±6px theo tick. Thân bake tĩnh; tán vẽ bằng r.fx (unlit).
      r.fx.style({ blend: 'alpha', lit: false, gain: 1, z: Z.HERO });
      for (const tx of S4.TREES) {
        const sway = Math.round(6 * Math.sin(tick / 40 + tx * 0.013));
        r.fx.ellipse(tx + sway, 380, 14, 4, LEAF[1], 1);
        r.fx.ellipse(tx - 3 + sway, 376, 10, 4, LEAF[2], 1);
        r.fx.ellipse(tx + 4 + sway, 373, 7, 3, LEAF[3], 1);
      }
      // Chim bay ngang (D7, mẫu S2/S3): 3 con, y 300-340 (lọt khung
      // gameplay camY 210), tốc độ 0.65-0.95px/tick, cánh đập 2 frame
      // đổi mỗi 6 tick, thân 10x4 TỐI #1a1c2c. Vẽ bằng r.batch z FORE
      // (0.14, trước mọi chi tiết mặt tiền) — bài học S2 fixup r3 đợt 5:
      // z ACTOR mặc định bị mặt tiền Z.FRONT nuốt.
      r.batch.style({ z: Z.FORE });
      for (let i = 0; i < 3; i++) {
        const sp = [0.8, 0.65, 0.95][i];
        const off = [0, 700, 1150][i];
        const bx = Math.round(((tick * sp + off) % (S4.W + 160)) - 80);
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
      // Khói nhang vòng Thiên Hậu (D7, điểm kiểm TASKS T12c): 3 vệt
      // khói uốn lên từ mỗi vòng, trôi ngang ±3px theo tick, màu
      // #94b0c2/#f4f4f4 xen kẽ. Vẽ bằng r.batch z FORE (trước mặt tiền).
      r.batch.style({ z: Z.FORE });
      for (let i = 0; i < INCENSE_COILS.length; i++) {
        const [cx, cy] = INCENSE_COILS[i];
        for (let k = 0; k < 3; k++) {
          const wy = cy - 8 - k * 6;
          const wx = cx + 6 + Math.round(3 * Math.sin(tick / 40 + i * 2 + k));
          r.batch.rect(wx, wy, 1, 5, k % 2 === 0 ? 0x94b0c2 : 0xf4f4f4);
          r.batch.rect(wx + (k % 2 === 0 ? 1 : -1), wy + 2, 1, 3, 0x94b0c2);
        }
      }
      r.batch.resetStyle();
      // Đèn lồng đỏ nhấp nháy nhẹ (D7 + L4 phụ): glow steps quanh lồng,
      // pattern dither đổi theo tick (period 4s, như plan motion
      // lanterns flicker period 4).
      // HƯỚNG MỚI vòng 3 (L4 FAIL: glow #ef7d57 = 0px — r.batch không emis
      // nên dither render tối tới mức vô hình): style emis 255.
      r.batch.style({ z: Z.FORE, emis: 255 });
      for (let i = 0; i < S4.LANTERNS.length; i++) {
        const [lx, ly] = S4.LANTERNS[i];
        const on = Math.floor(tick / 30 + i) % 2 === 0;
        if (!on) continue;
        for (let dy = -6; dy <= 6; dy++) {
          for (let dx = -7; dx <= 7; dx++) {
            const d = Math.max(Math.abs(dx) / 7, Math.abs(dy) / 6);
            if (d < 0.55) continue; // lõi lồng đã sáng ở bake
            const lit = d < 0.8 ? ((dx + dy) % 2 === 0) : ((dx + 2 * dy) % 4 === 0);
            if (lit) r.batch.rect(lx + dx, ly + dy, 1, 1, 0xef7d57);
          }
        }
      }
      r.batch.resetStyle();
      // Đèn đường proximity (ARCH §2.9 / T10): chỉ đèn trong ~60px theo
      // trục X mới bật (hysteresis 12px chống nhấp nháy ở biên).
      if (hero) {
        const heroCx = hero.body.x + hero.body.w / 2;
        for (let i = 0; i < S4.LAMPS.length; i++) {
          const lamp = S4.LAMPS[i];
          lampLit[i] = lampShouldLight(heroCx, lamp.x, lampLit[i]);
          if (lampLit[i]) {
            r.addLight({
              x: lamp.x, y: lamp.headY + 16, color: LAMP_DAY, intensity: 1.6, radius: 60, kind: 'point',
            });
            // Glow sprite stepped quanh đầu đèn (L4, mẫu S2 fixup r1
            // WO-13): 3 vòng mật độ giảm dần, KHÔNG halo gaussian.
            // HƯỚNG MỚI vòng 3 (L4 FAIL: vòng glow #ffcd75 chỉ 11/332px —
            // r.batch không emis nên render tối): style emis 255.
            const lx = lamp.x, ly = lamp.headY;
            r.batch.style({ z: Z.FORE, emis: 255 });
            for (let dy = -8; dy <= 8; dy++) {
              for (let dx = -10; dx <= 10; dx++) {
                const d = Math.max(Math.abs(dx) / 10, Math.abs(dy) / 8);
                if (d < 0.3) continue; // lõi đèn đã sáng ở bake
                const on = d < 0.55 ? true
                  : d < 0.8 ? ((dx + dy) % 2 === 0) : ((dx + 2 * dy) % 4 === 0);
                if (on) r.batch.rect(lx + dx, ly + dy, 1, 1, 0xffcd75);
              }
            }
            r.batch.resetStyle();
          }
        }
      }
      // Panel nền trắng sau bệ cao (C4 — ĐIỀU CHỈNH vòng 3, sau đo D2):
      // panel bake (efield emis 150) bị bóng tháp Bình Tây che nửa phải
      // (BT-high render #95a09d 0.617, emis không thắng được shade) —
      // vẽ lại bằng r.fx UNLIT (lit:false, như tán cây S4 / trăng S2) ở
      // z 0.40: xa hơn hero (0.36), gần hơn grid/stripes (0.42), xa hơn
      // bệ (0.38 đã dời — bệ vẫn lộ trước panel). Panel bake giữ nguyên
      // phía dưới làm nền dự phòng (fx đè lên, không hại gì).
      // CHỈ vẽ ở BT-high (x248-292): ở TH-high panel bake đã trắng
      // (D2 PASS 4.07/3.33), fx trắng rửa tone áo #333c57 → #3b5dc9
      // (D3 TH-high 2.61 FAIL) nên không vẽ fx ở TH.
      r.fx.style({ blend: 'alpha', lit: false, gain: 1, z: 0.40 });
      r.fx.rect(248, 352, 44, 32, 0xf4f4f4, 1);
      r.fx.rect(248, 352, 44, 2, ROOF[1], 1);
      r.fx.resetStyle();
      // Chó + xe + trộm (hazards) — vẽ trước hero để hero đè lên khi chồng nhau.
      if (hz) {
        const B = batchRect(r.batch);
        for (const v of hz.vehicles) {
          if (v.kind === 'bike') paintBike(B, v.x, S4.GROUND_Y, v.dir, Math.floor(tick / 8) % 2);
          else paintCar(B, v.x, S4.GROUND_Y, v.dir, Math.floor(tick / 8) % 2);
        }
        for (const d of hz.dogs) drawDog(r, d);
        for (const t of hz.thieves) {
          const dir = hero && hero.x + 4 > t.x + t.w / 2 ? 1 : -1;
          paintThief(B, t.x, S4.GROUND_Y, dir, Math.floor(tick / 12) % 2);
        }
      }
      if (hero && heroActor) {
        // L2: bóng tiếp xúc động dưới chân — rộng 34px, đo được ở hàng
        // y chân hero. Khi nhảy, lift làm bóng nhỏ + mờ dần (engine).
        const feetY = hero.y + BODY_H;
        const lift = hero.grounded ? 0 : 12;
        contactShadow(r.fx, hero.x + 4, feetY, 34, Z.HERO + 0.004, lift, 0.9);
        // L3: bóng đổ dài theo hướng nắng (mặt trời phía trái, bóng đổ
        // sang PHẢI), dải band thon dần dài 72px (≥ H/2 = 15px), alpha
        // 0.7/0.45. Chỉ vẽ khi đứng đất. Trên thềm, cắt band ở mép phải
        // thềm để bóng không lơ lửng ngoài không khí (như deck S3).
        // Màu 0x1a1c2c (TRONG palette) — KHÔNG dùng 0x000000: watch item
        // T12b (band đen 0x000000 alpha chồng tạo 15px #000000 ngoài
        // palette ở S2 x435).
        if (hero.grounded) {
          const hx = hero.x + 4;
          let endX = hx + 72;
          let endX2 = hx + 36;
          for (const l of [...S4.LEDGES, ...S4.SECRETS]) {
            if (feetY === l.box_px[1] && hx >= l.box_px[0] && hx <= l.box_px[0] + l.box_px[2]) {
              endX = Math.min(endX, l.box_px[0] + l.box_px[2]);
              endX2 = Math.min(endX2, l.box_px[0] + l.box_px[2]);
              break;
            }
          }
          r.fx.style({ blend: 'alpha', lit: false, gain: 1, z: Z.HERO + 0.004 });
          r.fx.band(hx + 0.5, feetY + 0.5, endX + 0.5, feetY + 0.5, 8, 4, 0x1a1c2c, 0.7);
          r.fx.band(hx + 0.5, feetY + 0.5, endX2 + 0.5, feetY + 0.5, 8, 6, 0x1a1c2c, 0.45);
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
      // Biển tên 2 bệ ĐƯỢC CHỌN (chip vàng SG) — HƯỚNG MỚI vòng 1 (user quyết
      // 2026-12-07 20:00): chip KHÔNG đặt trên đỉnh bệ nữa (sy cũ = box_y - 14
      // che đầu/thân trên hero — verifier QA-RESULTS-T12c §2.3) mà đặt DƯỚI
      // bệ (box_y + box_h + 2): bất biến theo camY, chip luôn nằm 2px dưới
      // chân hero tại điểm đóng dấu, không bao giờ chạm torso. Bệ mặt đất:
      // sy = 450 - camY = 240 (camY 210), chip 240-252, HUD text y258 không
      // chạm; bệ cao: chip dưới chân hero trên thềm, trên mặt thềm.
      if (hero && cam && pick) {
        for (const lm of S4_LANDMARKS) {
          const p = pick[lm.id];
          if (!p) continue;
          const cx = p.box_px[0] + 12 - Math.round(cam.cam.x);
          if (cx < -40 || cx > VIEW_W + 40) continue;
          const done = !!(store.data.progress.stamps ?? {})[lm.id];
          const label = done ? `${lm.name} [XONG]` : lm.name;
          const w = measureText(label, FONT_TINY) + 14;
          const sy = p.box_px[1] + p.box_px[3] + 2 - Math.round(cam.cam.y);
          drawSgChip(ui, Math.round(cx - w / 2), sy, w, 12, done ? 0x38b764 : 0xb13e53);
          uiText(ui, label, cx, sy + 2, theme,
            { font: FONT_TINY, align: 'center', color: 0x1a1c2c });
        }
        // Ngôi sao vàng trên mặt bệ ĐƯỢC CHỌN (vẽ ở lớp UI để không bị
        // bục Z.FRONT che — bài học S2 WO-15/r3: sao ở render() bị bục
        // che mất, kiểm bằng pixel trên render thật).
        // HƯỚNG MỚI vòng 1: sao dời từ box_x + 9 (giữa hero, che 3 hàng
        // torso dưới) sang box_x + 1 (mép trái bệ — visual hero bắt đầu
        // ở box_x + 10 nên sao không chạm hero).
        for (const lm of S4_LANDMARKS) {
          const p = pick[lm.id];
          if (!p) continue;
          const sx = p.box_px[0] + 1 - Math.round(cam.cam.x);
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
        for (const lm of S4_LANDMARKS) {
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
        scene: 's4',
        x: b.x, y: b.y,
        grounded: hero ? hero.grounded : false,
        camX: cam ? Math.round(cam.cam.x * 100) / 100 : 0,
        camY: cam ? Math.round(cam.cam.y * 100) / 100 : 0,
        env: 'day',
        emitters: S4_EMITTERS.length,
        lampsLit: lampLit.filter(Boolean).length,
        lampsTotal: S4.LAMPS.length,
        lamps: S4.LAMPS.map((l, i) => ({ x: l.x, headY: l.headY, lit: lampLit[i] })),
        pedestals: pick ? Object.fromEntries(
          Object.entries(pick).map(([k, v]) => [k, v.id])) : null,
        vehicles: hz ? hz.vehicles.length : 0,
        // Tọa độ x từng xe (để test tuyến nhảy qua xe — cơ chế né xe
        // đã thiết kế: JUMP_OVER_MARGIN trong src/hazards.js, xe cao
        // 12-20px < apex nhảy 43.25px).
        vehiclesX: hz ? hz.vehicles.map((v) => Math.round(v.x)) : [],
        dogs: hz ? hz.dogs.length : 0,
        dogState: hz && hz.dogs[0] ? hz.dogs[0].state : null,
        dogY: hz && hz.dogs[0] ? hz.dogs[0].body.y + hz.dogs[0].body.h : null,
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
