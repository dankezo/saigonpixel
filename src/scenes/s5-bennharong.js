// @ts-check
// T12d — Scene S5 Bến Nhà Rồng / cầu Móng / Nhà thờ Tân Định (bonus).
//
// Side-view platformer (như level mẫu S2/S3/S4): 1440x560, mặt đất feet
// 528, 3 tầng thềm one-way (y 496/464/432, cách nhau 32px = 4 tile <=
// clearance 39.25px), kênh Bến Nghé x560..860 (rộng 300px, KHÔNG nhảy
// qua được ở mặt đất — bắt buộc đi cầu Móng, SPEC §14 câu 8), cổng
// phải sang S6 (x1410..1440). Camera cuộn ngang + dọc theo hero.
//
// Env DAY (không blend — S5 là cảnh ngày, danh sách chuyển đêm của
// SPEC §5 không gồm S5; L6 KHÔNG có exception hoàng hôn như S3):
// buildSceneEnv (stack, 'day') — dark 0. Trời ngày (#41a6f6 -> #94b0c2)
// vẽ bằng skyGradient trên far layer + mặt trời bake trong
// paintS4FarSkyline (tái dùng skyline xa/mid của S4 — cùng thành phố).
//
// Bệ đóng dấu RANDOM: mỗi địa danh 2 ứng viên (1 mặt đất + 1 thềm
// cao/deck); mỗi lần load level chọn 1 ứng viên / địa danh
// (pickPedestals); chỉ bệ được chọn mới có trigger stamp. Chỉ 1 id
// chính trong 12 MAIN_LANDMARKS (ben-nha-rong); 2 id bonus (cau-mong,
// nha-tho-tan-dinh) cho stamp bonus, KHÔNG tính vào chứng nhận /12
// (mainStampCount chỉ đếm MAIN_LANDMARKS).
//
// Nhà Rồng CHỈ mặt ngoài + dòng "đang trùng tu" trong modal selfie
// (lm.note, xem src/triggers.js).
//
// Quầy ăn (tọa độ PLAN, S5.STALLS): bún bò Huế mặt đất bờ phải x900,
// ngay sau cầu — phần thưởng sau khi qua cầu. Ăn xong log
// food[bun-bo-hue]. recipes/food.js đã đồng bộ cùng tọa độ ở T12d.
//
// Hazards (G9 = 4 loại + kênh): CHÓ xuất hiện ở S5 (hẻm bờ phải
// x1000..1250, mặt đất, KHÔNG nhảy — SPEC §14 câu 4 đã chốt) nên thềm
// C1/C2/C3 là chỗ trốn tuyệt đối; xe máy/ô tô movers trên lòng đường
// BỜ TRÁI (120-180 px/s, chạm là ngất -> createFaint, despawn ở mép
// kênh x548, không qua kênh); trộm đi lại trong vườn Nhà Rồng
// (overlap -> giằng co inline: mash trái/phải xen kẽ, thanh tự lùi,
// thắng/thua theo SPEC §6.3 — KHÔNG dùng modal struggle vì main.js
// chưa đăng ký scene 'struggle', coordinator nối dây ở bước tích
// hợp); kênh Bến Nghé (rơi xuống = ngất về checkpoint, SPEC §14
// câu 6 đã chốt, không bơi).
//
// Cổng S6: exit tiles mở ở mép phải (rows 54..69); đi vào thì ghi
// exited + toast + switchTo('s6') (T13: S6 đã đăng ký ở main.js).
import {
  bakeScene, parseGrid, layerStack, Z, hexToLinear, skyGradient,
  createWind, createLife, createCloudDrift, createCritters,
  uiText, measureText, FONT_TINY, FONT_UI, setFrame,
  drawTiny, crowdMember, createCrowdMember,
} from '../../engine/pixelcore.js';
import { registerPalettes, buildSceneEnv } from '../palette.js';
import { SG_UI_THEME, drawSgChip } from '../ui-theme.js';
import { createGameHud, withTouchJump } from '../hud.js';
import { mainStampCount } from '../hud.js';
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
  S5, paintNhaRong, paintCauMong, paintTanDinh,
  paintS5Street, paintS5Ledges, paintS5Pedestals, paintS5Gate,
  paintS5Lamps, paintS5PedestalBackdrops,
  paintS4FarSkyline, paintS4MidRoofline,
} from '../../recipes/landmarks.js';

const VIEW_W = 480;
const VIEW_H = 270;
const S = setFrame(VIEW_W, VIEW_H);

registerPalettes();

/** 1 địa danh chính S5 + 2 bonus (khớp MAIN_LANDMARKS /
 *  BONUS_LANDMARKS trong hud.js). */
export const S5_LANDMARKS = [
  { id: 'ben-nha-rong', name: 'BẾN NHÀ RỒNG', main: true },
];
export const S5_BONUS = [
  { id: 'cau-mong', name: 'CẦU MỐNG', main: false },
  { id: 'nha-tho-tan-dinh', name: 'TÂN ĐỊNH', main: false },
];
export const S5_ALL_LANDMARKS = [...S5_LANDMARKS, ...S5_BONUS];
const LANDMARK_BY_ID = Object.fromEntries(S5_ALL_LANDMARKS.map((l) => [l.id, l]));

/**
 * Chọn ngẫu nhiên 1 ứng viên bệ / địa danh (plan-S5.json pedestals_random).
 * rng chích được để test xác định (mặc định Math.random). Trả
 * { [landmarkId]: candidate } — đúng 1 bệ có trigger / địa danh.
 * @param {() => number} [rng]
 */
export function pickPedestals(rng = Math.random) {
  const out = {};
  for (const lm of S5_ALL_LANDMARKS) {
    const cands = S5.PEDESTALS.filter((p) => p.landmark === lm.id);
    out[lm.id] = cands[Math.min(cands.length - 1, Math.floor(rng() * cands.length))];
  }
  return out;
}

/**
 * Zone trigger stamp cho các bệ ĐƯỢC CHỌN (chỉ bệ này mới có pickup).
 * Ground: zone 48x24 quanh bệ (feet 528 -> y504..528); cao/deck: theo
 * box bệ (hero đứng trên thềm, body trùng box bệ theo chiều dọc).
 * @param {{ [k: string]: any }} pick kết quả pickPedestals()
 */
export function s5PedestalPickups(pick) {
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

/** Lưới va chạm 180x70 (tile 8px): trần + 2 tường biên + mặt đất + kênh
 *  + 9 thềm (gồm deck cầu Móng) + 2 bí mật + cổng. */
export function s5Rows() {
  const rows = [];
  for (let y = 0; y < 70; y++) {
    let row = '';
    for (let x = 0; x < 180; x++) {
      let ch = '.';
      if (y === 0 || x === 0) ch = '#';
      if (x === 179 && !(y >= S5.GATE.from && y <= S5.GATE.to)) ch = '#';
      // Mặt đất rows 66..69, trừ kênh — VÀ trừ cột cổng x179 (cổng
      // rows 54..69 chồng hàng đất 66..69; hero đi qua cổng ở mặt đất).
      if (y >= 66 && !(x >= S5.CANAL.x0 && x <= S5.CANAL.x1)
        && !(x === 179 && y >= S5.GATE.from && y <= S5.GATE.to)) ch = '#';
      row += ch;
    }
    rows.push(row);
  }
  const set = (r, x0, x1) => { rows[r] = rows[r].slice(0, x0) + '-'.repeat(x1 - x0 + 1) + rows[r].slice(x1 + 1); };
  for (const l of S5.LEDGES) set(l.row, l.x0, l.x1);
  for (const s of S5.SECRETS) set(s.row, s.x0, s.x1);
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
// Như S4 (T12c vòng 2 backfire: nắng 0.7 làm áo SÁNG hơn ở quầy/bệ/
// run — ambient + emissive fill lấn át khi nắng yếu): GIỮ nắng 1.0 và
// GIẢM ambient S5-local (near 0.2 → 0.12, far 0.3 → 0.18 — mức dusk,
// giữ nắng DAY 1.0). Ambient fill đang lấp sáng mặt tối của áo; giảm
// ambient làm mặt tối tối lại. Chỉ S5 (object env riêng).
ENV_DAY.ambient = { near: [0.12, 0.12, 0.12], far: [0.18, 0.18, 0.18] };

/** Emitter rects (surface layer) — S5 DAY không có emitter (cửa sổ
 *  không cần sáng ban ngày); giữ mảng rỗng để scene + test cùng đọc. */
export const S5_EMITTERS = [];
let BAKED = null;
let BAKE_MS = null;
function bakeS5() {
  if (BAKED) return BAKED;
  const t0 = performance.now();
  const grid = parseGrid(s5Rows());
  S5_EMITTERS.length = 0;
  BAKED = bakeScene({
    seed: 1, view: [VIEW_W, VIEW_H], size: [S5.W, S5.H],
    grid,
    layers: STACK.layers,
    stages: [
      {
        name: 'far', paint(ctx) {
          const F = ctx.layers.far;
          // Gradient trời ngày 2 tone (như S4 fixup: 2 tone, không thêm
          // tone thứ 3 gây mix) — [0x73eff7, 0xbdcacd] đã chứng minh
          // C5 PASS ở S4 (trời 0.667 > mặt tiền 0.661).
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
          paintS5Street(P, S);
          paintNhaRong(P, S);
          paintCauMong(P, S);
          paintTanDinh(P, S);
          paintS5Ledges(P);
          paintS5PedestalBackdrops(P);
          paintS5Pedestals(P);
          paintS5Gate(P);
          paintS5Lamps(P);
          for (const st of S5.STALLS) paintStall(P, st);
        },
      },
    ],
  });
  BAKE_MS = performance.now() - t0;
  return BAKED;
}
/** Bake S5 + số ms đo được (node-run/test dùng để kiểm budget <250ms/screen). */
export function bakeS5Measured() {
  bakeS5();
  // Metric NHẤT QUÁN với gate TASKS + engine (như S2 fixup r1 WO-9):
  // dùng baked.stats.msPerScreen của engine khi có; fallback chia
  // ÷5.33 (3 screens × 1.78 hệ số chiều cao 560/270 — S5 cao hơn S4).
  const perScreen = BAKED.stats && BAKED.stats.msPerScreen != null
    ? BAKED.stats.msPerScreen : BAKE_MS / 5.33;
  return { baked: BAKED, ms: BAKE_MS, screens: S5.W / VIEW_W, perScreen };
}

/** Timeline demo (?demo=1): đi phải suốt scene, qua các bệ. */
const DEMO_TIMELINE = [{ at: 0, hold: 'right' }];

/** Màu tiny cho chim đậu trên dây (silhouette tối trên trời ngày). */
const BIRD_SPOTS = [[300, 477], [1200, 478]];

/**
 * Mây trôi trên trời (world px): [baseX, y, w, speed px/tick].
 * Tái dùng danh sách S4 (đã chỉnh cho camX 0/480/960 ở tick 421):
 * vẽ theo scene `tick`, KHÔNG qua createCloudDrift/life-time — clip đo
 * D7 dùng __px.step() làm life-time đứng yên. Mây tick trôi 0.4-0.6
 * px/tick = 48-72px mỗi khoảng clip 2s, đo được bằng centroid.
 * Chỉ 2 màu đã có (#fae1b8 đế + #f4f4f4 lobe sáng), không thêm màu C1.
 */
const SKY_CLOUDS = [
  [0, 14, 130, 0.5], [480, 14, 150, 0.5], [700, 14, 140, 0.5], [960, 14, 140, 0.5],
  [240, 32, 140, 0.4], [580, 32, 120, 0.4], [720, 32, 130, 0.4], [900, 32, 130, 0.4], [1200, 32, 150, 0.4],
  [120, 66, 150, 0.6], [300, 66, 140, 0.6], [600, 66, 130, 0.6], [1080, 66, 140, 0.6],
  [240, 66, 150, 0.6], [780, 66, 140, 0.6],
  [900, 66, 140, 0.6], [1250, 66, 140, 0.6],
  [1627, 66, 140, 0.6], [400, 66, 140, 0.6], [1040, 66, 140, 0.6],
  [100, 86, 130, 0.45], [360, 86, 100, 0.45], [840, 86, 150, 0.45], [1320, 86, 140, 0.45],
  [700, 86, 130, 0.45], [1140, 86, 140, 0.45],
  [1000, 86, 130, 0.45], [1200, 86, 140, 0.45],
  [1671, 86, 130, 0.45], [510, 86, 130, 0.45], [920, 86, 130, 0.45],
  [840, 100, 140, 0.45], [920, 100, 140, 0.45],
];

/**
 * Factory scene S5.
 * @param {any} app
 * @param {any} env LightEnv dùng chung của game — S5 dùng env DAY riêng, tham số chỉ để giữ chữ ký chung
 */
export function createS5Scene(app, env) {
  void env;
  const world = worldFromRows(s5Rows(), [{ side: 'right', from: S5.GATE.from, to: S5.GATE.to, id: S5.GATE.id }]);
  const theme = SG_UI_THEME;
  const store = heroStore();
  const hud = createGameHud({ store });
  const wind = createWind({ x: 10, gust: 16, seed: 1 });
  const life = createLife({ wind, view: [VIEW_W, VIEW_H], seed: 1 });
  // Mây DAY (mẫu S2/S3/S4): kind 'puff' — wisp 1-3px tàng hình dưới haze.
  life.add(createCloudDrift({
    x: 0, y: 6, w: S5.W, h: 44, count: 8, speed: 6, kind: 'puff',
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
  const lampLit = S5.LAMPS.map(() => false);
  /** Hazards: chó + xe + trộm (scene tự quản, xem đầu file). */
  let hz = null;
  /** @type {any} */ let faint = null;
  /** Xe spawn: mỗi 5s tối đa 2 xe, chỉ khi hero qua khỏi vùng spawn an toàn. */
  let vehicleTimer = 0;
  let vehicleKind = 0;
  /** Đã qua cổng S6 chưa (ghi nhận; onExit switchTo('s6')). */
  let exited = null;

  function openSelfie(lm, thumb = null) {
    // Bến Nhà Rồng: modal PHẢI có dòng "đang trùng tu" (SPEC §3 +
    // plan-S5.json modal_notes) — truyền qua lm.note, modal selfie vẽ
    // ở src/triggers.js (chỉ hiện khi có note).
    const data = { id: lm.id, name: lm.name };
    if (lm.id === 'ben-nha-rong') {
      data.note = ['BẢO TÀNG ĐANG TRÙNG TU', 'CHỈ XEM MẶT NGOÀI'];
    }
    app.push('selfie-s1', {
      landmark: data, store, cam: CAM, thumb,
      auto: !!app.param && app.param('auto', false),
    });
  }

  function onTrigger(type, z) {
    if (type === 'enter' || type === 'exit') {
      if (food) food.onTrigger(type, z);
      return;
    }
    if (type === 'checkpoint') {
      recordCheckpoint(store, zones, 's5');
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
    // Bonus: toast ghi rõ DẤU BONUS (không tính vào chứng nhận /12).
    toast = { text: lm.main ? `${lm.name} - ĐÃ ĐÓNG DẤU` : `${lm.name} - DẤU BONUS`, until: tick + 180 };
    if (app.audio) app.audio.play('pickup');
    pendingSelfie = { lm: { id: lm.id, name: lm.name }, at: tick + 50, thumb };
  }

  /** Ngất vì xe / chó cắn / kênh (không ngất chồng, không ngất lúc đang giằng co). */
  function startFaint(cause) {
    if (!faint || faint.phase !== 'idle' || (hz && hz.struggle)) return false;
    return faint.start(cause);
  }

  const scene = {
    camera: CAM,
    enter(_app, data) {
      bakeS5();
      app.renderer?.setEnvironment(ENV_DAY);
      app.renderer?.preloadPalette('saigon');
      app.setLayers(BAKED);
      // Bệ random: ?pedestal=<candidate-id> ép 1 ứng viên (chụp/test);
      // không có thì chọn ngẫu nhiên 1 ứng viên / địa danh.
      pick = pickPedestals();
      const forced = app.param ? String(app.param('pedestal', '')) : '';
      if (forced) {
        const cand = S5.PEDESTALS.find((p) => p.id === forced);
        if (cand) pick[cand.landmark] = cand;
      }
      let spawn = { ...S5.SPAWN };
      const poi = app.param ? String(app.param('poi', '')) : '';
      if (poi && pick[poi]) {
        const p = pick[poi];
        const feet = p.box_px[1] + p.box_px[3];
        spawn = { x: p.box_px[0] + 6, y: feet - 16 };
      } else if (data && data.spawn) {
        spawn = data.spawn;
      } else {
        spawn = checkpointSpawn(store, 's5', S5.SPAWN);
      }
      const foodId = app.param ? String(app.param('food', '')) : '';
      if (foodId) {
        const st = S5.STALLS.find((s) => s.dish === foodId || s.id === foodId);
        if (st) spawn = { x: st.zone.x + 2, y: st.zone.y + st.zone.h - 16 };
      }
      hero = createPlatformerHero(world, {
        x: spawn.x, y: spawn.y,
        onExit: (ex) => {
          exited = ex;
          toast = { text: 'QUA CỔNG S6 - BÙI VIỆN ĐÊM', until: tick + 180 };
          // T13: cổng nối thật sang S6 (đã đăng ký ở main.js).
          app.switchTo('s6', undefined, GATE_FADE);
        },
      });
      cam = createPlatformerCamera(VIEW_W, VIEW_H, S5.W, S5.H);
      cam.snap(hero);
      scene.camera = cam.cam;
      Object.assign(CAM, cam.cam);
      heroActor = new HeroActor(loadHeroLook(store), { H: 30 });
      heroActor.setMode('idle', 'E');
      // Cùng hệ áo hero như S4 (T12c): khối shade sơn phẳng unlit
      // #29366f (src/hero.js _drawFlatShade) — cờ flatShade bật ở
      // scene, không đổi hero.js.
      heroActor.flatShade = true;
      zones = createGameTriggers(store, {
        spawn: { ...S5.SPAWN },
        pickups: s5PedestalPickups(pick),
        checkpoints: S5.CHECKPOINTS.map((c) => ({ ...c })),
      }, { sceneId: 's5' });
      food = createFoodSession(store, {
        auto: !!(app.param && app.param('autoeat', false)),
      });
      for (const st of S5.STALLS) {
        addFoodZone(zones, {
          id: st.id, dish: st.dish, x: st.zone.x, y: st.zone.y, w: st.zone.w, h: st.zone.h,
        });
      }
      // Hazards: CHÓ (hẻm bờ phải) + xe movers bờ trái + 1 trộm trong
      // vườn Nhà Rồng; ngất -> createFaint.
      hz = createHazards({
        groundY: S5.GROUND_Y, minX: 0, maxX: 1440, store, sceneId: 's5',
        fallback: { ...S5.SPAWN },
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
      // Chó S5: zone hẻm bờ phải x1000..1250, mặt đất, KHÔNG nhảy
      // (SPEC §14 câu 4 đã chốt) — thềm C1/C2/C3 là chỗ trốn tuyệt đối.
      // Start x1150 — giữa zone, sau quầy bún bò (x900-970) để hero ăn
      // xong mới gặp chó.
      hz.addDog(createDog({ x: 1150, groundY: S5.GROUND_Y, minX: 1000, maxX: 1250 }));
      hz.addThief(createThief({ x: 250, groundY: S5.GROUND_Y })); // giữa vườn Nhà Rồng 150..350
      faint = createFaint({
        store, sceneId: 's5', fallback: { ...S5.SPAWN },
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
            store, sceneId: 's5', fallback: { ...S5.SPAWN },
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
      // bờ trái (hero.x trong (200,520)) — xe không qua được kênh
      // (despawn ở mép kênh x548, xem dưới). Quầy bún bò ở bờ phải
      // (x900+) vốn đã ngoài cửa sổ spawn, nhưng giữ cổng an toàn
      // chung như S4: hero đứng trong zone quầy thì KHÔNG spawn xe
      // mới và xe đang chạy bị dời đi.
      const heroCx = hero.x + 4;
      const heroFeet = hero.y + BODY_H;
      const atStall = S5.STALLS.some((s) => heroCx >= s.zone.x
        && heroCx <= s.zone.x + s.zone.w
        && heroFeet >= s.zone.y && heroFeet <= s.zone.y + s.zone.h + 16);
      if (atStall) {
        vehicleTimer = 0;
        hz.vehicles.length = 0;
      }
      if (hero.x > 200 && hero.x < 520 && !atStall) vehicleTimer += dt;
      if (vehicleTimer >= 5 && hz.vehicles.length < 2 && hero.x > 200 && hero.x < 520 && !atStall) {
        vehicleTimer = 0;
        const dir = hero.vx >= 0 ? 1 : -1;
        const kind = vehicleKind % 2 === 0 ? 'bike' : 'car';
        vehicleKind += 1;
        const sx = dir > 0 ? CAM.x - 40 : CAM.x + VIEW_W + 40;
        if (sx >= 0 && sx <= 548) {
          const speed = 120 + Math.random() * 60;
          hz.addVehicle(createVehicle(kind, { x: sx, groundY: S5.GROUND_Y, speed, dir }));
        }
      }
      hz.update(dt, hero.body);
      // Xe KHÔNG qua kênh: dời xe nào chạy tới mép kênh x548 (kẻo xe
      // nổi trên mặt nước). Xe chạy ngược (dir -1) despawn ở mép trái
      // theo offEdge của hazards.
      hz.vehicles = hz.vehicles.filter((v) => v.x < 548 && v.x + v.w > -40);
      // Trộm kẹp trong zone plan 150..350 (SPEC §6.1/plan-S5.json
      // ENEMIES) sau mỗi tick hazards — trộm chỉ gặp hero khi hero
      // bước vào vườn Nhà Rồng, không bao giờ mò về màn đầu (nguyên
      // nhân kẹt x=221 ở S2, WO-15).
      for (const t of hz.thieves) t.x = Math.max(150, Math.min(350, t.x));
      // Rơi xuống kênh / dưới đáy level: chân qua khỏi mặt đất + 24px
      // -> ngất về checkpoint (SPEC §14 câu 6 đã chốt; mặt đất
      // 528 + 24 = 552, như S3 sông).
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
      // Mây trôi trên dải trời (D5/C5/D7 — mẫu S2/S3/S4): 3 rect bậc
      // thang (đế #fae1b8 + 2 lobe sáng #f4f4f4), emis 220 + emisGI 0,
      // z WALL. Trôi 0.4-0.6px/tick = 48-72px mỗi khoảng clip 2s.
      r.batch.style({ z: Z.WALL, emis: 220, emisGI: 0 });
      for (const [bx, by, bw, sp] of SKY_CLOUDS) {
        const cx = Math.round(((bx + tick * sp) % (S5.W + 280)) - 140);
        const ccx = cx + Math.round(bw / 2);
        const hw = Math.round(bw / 2);
        // Vòng 2 T12d (C3 tops p95 0.84): lobe trắng #f4f4f4 (lum
        // 0.957, nguồn ≥0.85 duy nhất) phóng to ~+30%: lobe chính
        // 8px -> 10px cao, lobe nhỏ 0.44w x 6px -> 0.57w x 8px.
        // Vòng 1 T12d-c3fix (C3 nha-rong-top vẫn 0.84, cần +1429px):
        // mây là nguồn ≥0.85 duy nhất còn chỗ nở ở dải trời (mây
        // emis 220 render trắng thật; frieze thường render #bdcacd
        // 0.782 nên không cộng p95). Nới tiếp: đế 8 -> 14px, lobe
        // chính 10 -> 18px, lobe nhỏ 0.57w x 8px -> 0.70w x 14px
        // (hợp mây [by-2, by+17] = 20 hàng, +43% so với 14 hàng).
        // Vòng 2: CHỈ nới mây by=66/86 (mây quyết định C3 ở
        // nha-rong-top camX 0/tick 421). Mây by=100 giữ cỡ vòng 2:
        // đáy mây by=100 nới thêm loang sáng xuống dải far ở
        // tan-dinh-top (far +0.002, L6 -0.035 -> -0.037, tệ hơn
        // phạm vi ngoại lệ); mây by=14/32 không lọt khung camY 60.
        const big = by === 66 || by === 86;
        r.batch.rect(ccx - hw, by + 4, bw, big ? 14 : 8, 0xfae1b8);
        r.batch.rect(ccx - hw, by - 1, bw, big ? 18 : 10, 0xf4f4f4);
        r.batch.rect(ccx - Math.round(bw * 0.04), by - 2, Math.round(bw * (big ? 0.70 : 0.57)), big ? 14 : 8, 0xf4f4f4);
      }
      r.batch.resetStyle();
      // Tán cây đung đưa (D7, mẫu S2/S3/S4): ellipse tán 3 lớp, lệch
      // ngang ±6px theo tick. Thân bake tĩnh (đỉnh y452); tán vẽ bằng
      // r.fx (unlit).
      r.fx.style({ blend: 'alpha', lit: false, gain: 1, z: Z.HERO });
      for (const tx of S5.TREES) {
        const sway = Math.round(6 * Math.sin(tick / 40 + tx * 0.013));
        r.fx.ellipse(tx + sway, 452, 14, 4, LEAF[1], 1);
        r.fx.ellipse(tx - 3 + sway, 448, 10, 4, LEAF[2], 1);
        r.fx.ellipse(tx + 4 + sway, 445, 7, 3, LEAF[3], 1);
      }
      // Cờ Nhà Rồng phấp phới (D7): lá cờ 2 frame đổi mỗi 8 tick trên
      // cột nóc (cx 230, y226-252 bake). Vẽ bằng r.fx unlit.
      {
        const flap = Math.floor(tick / 8) % 2;
        r.fx.rect(231, 228, 12, 5, ROOF[1], 1);
        r.fx.rect(231, 228, 12, 1, 0xffcd75, 1);
        if (flap) r.fx.rect(243, 229, 3, 3, ROOF[1], 1);
        else r.fx.rect(231, 233, 3, 2, ROOF[1], 1);
      }
      // Gợn sóng kênh Bến Nghé (D7): 3 hàng vệt sáng trôi ngang
      // ±4px theo tick trên mặt nước y522-548. Vẽ bằng r.batch z FORE.
      r.batch.style({ z: Z.FORE });
      for (let k = 0; k < 3; k++) {
        const wy = 524 + k * 10;
        const off = Math.round(4 * Math.sin(tick / 30 + k * 2));
        for (let wx = 566 + off; wx < 856; wx += 34) {
          r.batch.rect(wx, wy, 12, 1, k % 2 === 0 ? 0x94b0c2 : 0xf4f4f4);
        }
      }
      r.batch.resetStyle();
      // Chim bay ngang (D7, mẫu S2/S3/S4): 3 con, y 300-340, tốc độ
      // 0.65-0.95px/tick, cánh đập 2 frame đổi mỗi 6 tick, thân 10x4
      // TỐI #1a1c2c. Vẽ bằng r.batch z FORE.
      r.batch.style({ z: Z.FORE });
      for (let i = 0; i < 3; i++) {
        const sp = [0.8, 0.65, 0.95][i];
        const off = [0, 700, 1150][i];
        const bx = Math.round(((tick * sp + off) % (S5.W + 160)) - 80);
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
      // Đèn đường proximity (ARCH §2.9 / T10): chỉ đèn trong ~60px theo
      // trục X mới bật (hysteresis 12px chống nhấp nháy ở biên).
      if (hero) {
        const heroCx = hero.body.x + hero.body.w / 2;
        for (let i = 0; i < S5.LAMPS.length; i++) {
          const lamp = S5.LAMPS[i];
          lampLit[i] = lampShouldLight(heroCx, lamp.x, lampLit[i]);
          if (lampLit[i]) {
            r.addLight({
              x: lamp.x, y: lamp.headY + 16, color: LAMP_DAY, intensity: 1.6, radius: 60, kind: 'point',
            });
            // Glow sprite stepped quanh đầu đèn (L4, mẫu S2 fixup r1
            // WO-13): 3 vòng mật độ giảm dần, KHÔNG halo gaussian.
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
      // Chó + xe + trộm (hazards) — vẽ trước hero để hero đè lên khi chồng nhau.
      if (hz) {
        const B = batchRect(r.batch);
        for (const v of hz.vehicles) {
          if (v.kind === 'bike') paintBike(B, v.x, S5.GROUND_Y, v.dir, Math.floor(tick / 8) % 2);
          else paintCar(B, v.x, S5.GROUND_Y, v.dir, Math.floor(tick / 8) % 2);
        }
        for (const d of hz.dogs) drawDog(r, d);
        for (const t of hz.thieves) {
          const dir = hero && hero.x + 4 > t.x + t.w / 2 ? 1 : -1;
          paintThief(B, t.x, S5.GROUND_Y, dir, Math.floor(tick / 12) % 2);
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
        // Màu 0x1a1c2c (TRONG palette) — KHÔNG dùng 0x000000.
        if (hero.grounded) {
          const hx = hero.x + 4;
          let endX = hx + 72;
          let endX2 = hx + 36;
          for (const l of [...S5.LEDGES, ...S5.SECRETS]) {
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
      // Biển tên các bệ ĐƯỢC CHỌN (chip vàng SG) — đặt DƯỚI bệ
      // (box_y + box_h + 2): bất biến theo camY, chip luôn nằm 2px dưới
      // chân hero tại điểm đóng dấu, không bao giờ chạm torso (bài học
      // S4 QA-RESULTS-T12c §2.3). Bonus ghi rõ (BONUS).
      if (hero && cam && pick) {
        for (const lm of S5_ALL_LANDMARKS) {
          const p = pick[lm.id];
          if (!p) continue;
          const cx = p.box_px[0] + 12 - Math.round(cam.cam.x);
          if (cx < -40 || cx > VIEW_W + 40) continue;
          const done = !!(store.data.progress.stamps ?? {})[lm.id];
          const label = done ? `${lm.name} [XONG]`
            : (lm.main ? lm.name : `${lm.name} (BONUS)`);
          const w = measureText(label, FONT_TINY) + 14;
          const sy = p.box_px[1] + p.box_px[3] + 2 - Math.round(cam.cam.y);
          drawSgChip(ui, Math.round(cx - w / 2), sy, w, 12, done ? 0x38b764 : 0xb13e53);
          uiText(ui, label, cx, sy + 2, theme,
            { font: FONT_TINY, align: 'center', color: 0x1a1c2c });
        }
        // Ngôi sao vàng trên mặt bệ ĐƯỢC CHỌN (vẽ ở lớp UI để không bị
        // bục Z.FRONT che — bài học S2 WO-15/r3). Sao ở mép trái bệ
        // (box_x + 1) — ngoài visual hero (bắt đầu ở box_x + 10).
        for (const lm of S5_ALL_LANDMARKS) {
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
        for (const lm of S5_ALL_LANDMARKS) {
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
      const stampsList = Object.keys(store.data.progress.stamps ?? {});
      return {
        scene: 's5',
        x: b.x, y: b.y,
        grounded: hero ? hero.grounded : false,
        camX: cam ? Math.round(cam.cam.x * 100) / 100 : 0,
        camY: cam ? Math.round(cam.cam.y * 100) / 100 : 0,
        env: 'day',
        emitters: S5_EMITTERS.length,
        lampsLit: lampLit.filter(Boolean).length,
        lampsTotal: S5.LAMPS.length,
        lamps: S5.LAMPS.map((l, i) => ({ x: l.x, headY: l.headY, lit: lampLit[i] })),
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
        mainStamps: mainStampCount(store),
        stampsList,
        bonusList: stampsList.filter((id) => S5_BONUS.some((lm) => lm.id === id)),
        album: albumCount(store),
        food: food ? food.inspect() : null,
        tick,
      };
    },
  };
  return scene;
}
