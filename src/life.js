// @ts-check
// T10 — Vivid: một wind duy nhất, chim, mây, nước sông, đèn proximity
// theo chiều NGANG, người qua đường, đám đông Bùi Viện, biển hiệu flicker,
// bóng đổ hero theo key. Chế độ kiểm chứng: ui (life-bench + clip 10s D7).
//
// Ranh giới file (đợt 3 song song): file này + recipes/props.js. KHÔNG chạm
// src/scenes/*, src/palette.js, recipes/neon.js (T8), src/hazards.js,
// src/dog.js, src/struggle.js, src/cub.js, src/ambulance.js (T9a),
// recipes/food.js, src/triggers.js (T7), src/hud.js (T9b/T11).
//
// SỬA THEO SIDE-VIEW (TASKS T10): đèn/lamp bật khi hero CHẠY NGANG QUA
// chân công trình — proximity chỉ tính theo TRỤC X (|heroCx - lampX|),
// không phải khoảng cách Euclid mọi hướng như top-down. Engine
// createLamp.proximity đo từ tâm body box tới lamp theo mọi hướng nên
// KHÔNG dùng — manager tự ignite/douse lamp theo |dx| (xem lampShouldLight).
// Bóng đổ hero rơi xuống mặt đất/thềm dưới chân, lệch NGANG theo key
// (az 120 / el 45, xem keyShadowDx).
import {
  createWind, createLife, createCritters, createCloudDrift, createLamp,
  createBiped, createBlades, createWaterSurface, drawTiny, crowdMember,
  contactShadow, makeStyle, stridePhase, Z,
} from '../engine/pixelcore.js';
import {
  SKIN, HAIR, CLOTH, CLOTH2, STUCCO, ASPHALT, LEAF, INK,
} from './palette-spec.js';

// ---- Hằng số đã chốt cho T10 (đo được, không bịa) ----
// Wind duy nhất của cả game (DECISIONS.md: một wind; cùng tham số với wind
// cục bộ của S1 ở src/scenes/s1-leduan.js để scene nào migrate sang đây
// cũng giữ nguyên chuyển động).
export const GAME_WIND = createWind({ x: 10, gust: 16, seed: 1 });
// Chim: scare 56 px theo TASKS T10 (mặc định engine cũng 56).
export const BIRD_SCARE = 56;
// Đèn proximity ngang: bật khi |heroCx - lampX| <= 60, tắt khi > 72
// (hysteresis 12 px chống nhấp nháy ở biên).
export const LAMP_RADIUS_X = 60;
export const LAMP_HYSTERESIS = 12;
// Tối đa 10 lamp/frame (giới hạn engine createLife maxLights = 10).
export const MAX_LAMPS_PER_FRAME = 10;
// Mây: 20-40 s/vòng (TASKS T10). Tốc độ suy ra từ bề rộng band.
export const CLOUD_LAP_MIN = 20;
export const CLOUD_LAP_MAX = 40;
// Key mặt trời (DECISIONS.md): azimuth 120, elevation 45.
export const KEY_AZIMUTH = 120;
export const KEY_ELEVATION = 45;

// ---- Hàm thuần (test headless được, không cần browser) ----

/** Một vòng mây mất bao lâu (s): band rộng w px, mây trôi speed px/s.
 *  span = w + bề rộng mây lớn nhất (~120 px cho wisp) rồi wrap. */
export function cloudLapSeconds(bandW, speed) {
  return (bandW + 120) / Math.max(1, speed);
}

/** Tốc độ mây (px/s) để một vòng hết `seconds` s trên band rộng bandW. */
export function cloudSpeedForLap(bandW, seconds) {
  return (bandW + 120) / Math.max(1, seconds);
}

/** Lamp có nên sáng không, chỉ theo trục X (side-view).
 *  @param {number} heroCx tâm X của hero (body box centre)
 *  @param {number} lampX X của lamp
 *  @param {boolean} lit lamp đang sáng hay không
 *  @param {number} [radius] 60 mặc định
 *  @param {number} [hysteresis] 12 mặc định
 *  @returns {boolean} */
export function lampShouldLight(heroCx, lampX, lit, radius = LAMP_RADIUS_X, hysteresis = LAMP_HYSTERESIS) {
  const dx = Math.abs(heroCx - lampX);
  if (lit) return dx <= radius + hysteresis;
  return dx <= radius;
}

/** Chọn lamp nào được bật trong frame này: gần hero nhất trước, tối đa
 *  MAX_LAMPS_PER_FRAME cái. Trả về tập id được bật.
 *  @param {number} heroCx
 *  @param {Array<{ id: string, x: number }>} lamps
 *  @param {number} [radius]
 *  @returns {Set<string>} */
export function pickLampsToLight(heroCx, lamps, radius = LAMP_RADIUS_X) {
  const near = lamps
    .map((l) => ({ id: l.id, dx: Math.abs(heroCx - l.x) }))
    .filter((l) => l.dx <= radius + LAMP_HYSTERESIS)
    .sort((a, b) => a.dx - b.dx)
    .slice(0, MAX_LAMPS_PER_FRAME);
  return new Set(near.map((l) => l.id));
}

/** Độ lệch NGANG của bóng đổ hero (px, âm = sang trái).
 *  Key az 120 / el 45: bóng dài h / tan(45°) = h; hướng bóng là az 120+180
 *  = 300°, thành phần X = sin(300°) = -√3/2 ≈ -0.866 (mặt trời ở phía
 *  phải-trước scene nên bóng đổ sang trái). L3 (ART-BENCHMARK): |dx| =
 *  0.866h ≥ h/2 — bóng dài hơn nửa chiều cao vật. */
export function keyShadowDx(heroH, elevation = KEY_ELEVATION, azimuth = KEY_AZIMUTH) {
  const len = heroH / Math.tan((elevation * Math.PI) / 180);
  const rad = (((azimuth + 180) % 360) * Math.PI) / 180;
  const dx = Math.round(len * Math.sin(rad));
  return dx === 0 ? 0 : dx; // tránh -0 khi h = 0
}

/** Vẽ bóng đổ hero trên mặt đất/thềm dưới chân: vệt dài theo keyShadowDx,
 *  3 bước mờ dần (dùng contactShadow của engine, không tự vẽ ellipse).
 *  @param {any} fx r.fx
 *  @param {number} x tâm X chân hero (world px)
 *  @param {number} feetY hàng mặt đất/thềm dưới chân
 *  @param {number} h chiều cao hero px
 *  @param {number} [z] depth */
export function drawHeroCastShadow(fx, x, feetY, h, z = Z.HERO + 0.004) {
  const dx = keyShadowDx(h);
  const len = Math.abs(dx);
  if (len < 2) return 0;
  const dir = Math.sign(dx);
  // 3 vệt ellipse lùi dần theo hướng bóng, mờ dần (alpha 0.5 -> 0.25 -> 0.12).
  const step = len / 3;
  let n = 0;
  for (let i = 0; i < 3; i++) {
    const cx = x + dir * step * (i + 0.5);
    const w = Math.max(2, step * (1 - i * 0.25));
    n += contactShadow(fx, cx, feetY, w, z, 0, 0.5 - i * 0.18, 1);
  }
  return n;
}

// ---- Cấu hình scene mặc định ----
// Đèn S1 theo plan.json light.lamps (x 0.33/0.58/0.90 của scene 1200 px,
// y 0.55) + recipes/landmarks.js S1.LAMPS [400, 700, 1080]: mỗi đèn đứng
// ở chân một địa danh — L7: đèn đánh dấu POI stamp, không đặt ngẫu nhiên:
//   lamp-s1-dinh (x 400): ngay phải Dinh (40..392), đánh dấu lối tới bệ Dinh
//   lamp-s1-nhatho (x 700): giữa Nhà thờ (548..772), đánh dấu POI Nhà thờ
//   lamp-s1-buudien (x 1080): trong Bưu điện (900..1140), đánh dấu POI Bưu điện
/** @type {Array<{ id: string, x: number, y: number, role: string, poiId: string }>} */
export const S1_POI_LAMPS = [
  { id: 'lamp-s1-dinh', x: 400, y: 148, role: 'poi', poiId: 'dinh-doc-lap' },
  { id: 'lamp-s1-nhatho', x: 700, y: 148, role: 'poi', poiId: 'nha-tho-duc-ba' },
  { id: 'lamp-s1-buudien', x: 1080, y: 148, role: 'poi', poiId: 'buu-dien' },
];

// Màu chim trên dây điện S1 (silhouette tối, đọc được trên trời sáng).
export const BIRD_COLORS = [0x1a1c2c, 0x333c57, 0x94b0c2];
// Mây S1: shade/body/light trong SG-DAY (như scene S1 hiện tại).
export const CLOUD_COLORS = [0x94b0c2, 0xf4f4f4, 0xf4f4f4];
// Nước sông S3/S5: [crest, body, reflection tint] sáng -> tối (WATER ramp).
export const RIVER_COLORS = [0x73eff7, 0x3b5dc9, 0x29366f];
// Áo người qua đường: 3 ramp xoay vòng (xanh CLOTH / đỏ CLOTH2 / vàng STUCCO).
export const PED_TOPS = [CLOTH, CLOTH2, STUCCO];
// Đám đông Bùi Viện (drawTiny): 3 variant top + da + tóc + quần tối.
export const CROWD_VARIANTS = [
  { skin: 0xffcd75, hair: 0x1a1c2c, top: 0x3b5dc9, topLit: 0x41a6f6, legs: 0x333c57 },
  { skin: 0xffcd75, hair: 0x1a1c2c, top: 0xb13e53, topLit: 0xef7d57, legs: 0x333c57 },
  { skin: 0xffcd75, hair: 0x1a1c2c, top: 0xffcd75, topLit: 0xf4f4f4, legs: 0x333c57 },
];

/**
 * @typedef {Object} PedDef
 * @property {number} x vị trí spawn (world px)
 * @property {number} groundY hàng mặt đất chân đứng
 * @property {'walk'|'stand'|'sit'|'wave'} [act] mặc định 'walk'
 * @property {number} [x0] biên trái đường đi (walk)
 * @property {number} [x1] biên phải đường đi (walk)
 * @property {number} [speed] px/s (walk, mặc định 30)
 * @property {number} [H] chiều cao px (mặc định 26)
 * @property {number} [variant] 0..2 — ramp áo
 * @property {number} [seed]
 *
 * @typedef {Object} LampDef
 * @property {string} id
 * @property {number} x @property {number} y
 * @property {string} [role] 'poi' | 'path' | 'danger'
 * @property {string} [poiId] id địa danh (L7)
 * @property {number} [color] 0xRRGGBB (mặc định 0xffcd75)
 * @property {number} [radius] px (mặc định 90)
 *
 * @typedef {Object} GameLifeOptions
 * @property {[number, number]} [view] [480, 270]
 * @property {number} [seed] 1
 * @property {string} [scene] id scene ('s1'...)
 * @property {boolean} [day] true = ngày (chim chỉ bay ngày)
 * @property {number} [worldW] bề rộng world px (mây band)
 * @property {any} [farPlane] plane far của layerStack (mây)
 * @property {Array<[number, number]>} [birdSpots] vị trí đậu chim (ngày)
 * @property {number} [cloudSpeed] px/s (mặc định theo lap 30 s)
 * @property {number} [cloudCount]
 * @property {{ x: number, y: number, w: number }} [water] mặt nước S3/S5
 * @property {Array<{ x: number, y: number, w: number }>} [grass]
 *   cỏ đung đưa theo wind (bãi cỏ Dinh / bờ sông — DECISIONS Motion: wave 2-4 s)
 * @property {LampDef[]} [lamps]
 * @property {PedDef[]} [pedestrians]
 * @property {{ x0: number, x1: number, groundY: number, count: number, seed?: number }} [crowd]
 *   đám đông Bùi Viện (drawTiny + crowdMember)
 * @property {Array<{ id: string, x: number, y: number, color: number }>} [signs]
 *   biển hiệu neon flicker (chỉ đêm)
 */

/**
 * Hệ thống life của game: MỘT wind (GAME_WIND) + createLife + kits theo
 * scene. Scene chỉ cần: tạo 1 lần, gọi update(dt, camera, heroBox) mỗi
 * tick, drawBehind/drawFront trong render, areas(env) sau lights.
 * @param {GameLifeOptions} [o]
 */
export function createGameLife(o = {}) {
  const view = o.view ?? [480, 270];
  const seed = o.seed ?? 1;
  const day = o.day !== false;
  const worldW = o.worldW ?? view[0];
  const life = createLife({ wind: GAME_WIND, view, seed });
  const tick = { n: 0 };
  const time = { s: 0 };

  // Mây: band rộng bằng world, lap 30 s mặc định (trong 20-40 s).
  const cloudSpeed = o.cloudSpeed ?? cloudSpeedForLap(worldW, 30);
  let clouds = null;
  if (o.cloudCount !== 0) {
    clouds = life.add(createCloudDrift({
      x: 0, y: 8, w: worldW, h: 50,
      count: o.cloudCount ?? Math.max(4, Math.round(worldW / 120)),
      speed: cloudSpeed, colors: CLOUD_COLORS,
      plane: o.farPlane ?? undefined,
    }));
  }

  // Chim: chỉ scene ngày, đậu trên mép vỉa hè, bay khi hero tới gần
  // (scare 56 — life.actor(heroBox) trước life.update mỗi tick).
  // Y PHẢI ~188, không phải 138: scare đo Euclid từ tâm body hero
  // (y ~224) nên chim đậu trên dây cao y 138 cách 86 px — KHÔNG BAO GIỜ
  // bay (đã bắt bằng clip f0-f6: reacted chỉ là đèn + cỏ, chim chỉ
  // milling tại chỗ). Ở y 188, dy = 36, hero đi ngang dx -> 0 thì
  // dist ~36 < 56 -> bay thật.
  let birds = null;
  if (day && o.birdSpots !== null) {
    const spots = o.birdSpots ?? [[520, 188], [560, 190], [900, 188]];
    if (spots.length) {
      birds = life.add(createCritters({
        spots, preset: 'birds', scare: BIRD_SCARE, colors: BIRD_COLORS,
      }));
    }
  }

  // Nước sông S3/S5: mặt nước lò xo + gợn (swell) + phản chiếu (mirror).
  let water = null;
  if (o.water) {
    water = life.add(createWaterSurface({
      x: o.water.x, y: o.water.y, w: o.water.w,
      colors: RIVER_COLORS, mirror: true,
    }));
  }

  // Cỏ đung đưa theo wind (một patch ≤ 48 blade — life.md §5).
  for (const g of o.grass ?? []) {
    life.add(createBlades({
      x: g.x, y: g.y, w: g.w, preset: 'grass', colors: LEAF,
    }));
  }

  // Đèn POI/path/danger: lit:false ban đầu, manager ignite/douse theo |dx|.
  // Ban ngày dùng preset 'day' (cap 0.3, không thành blob cam — life.md);
  // ban đêm đèn đủ sáng. Mỗi đèn có spill pool lên backdrop sau lưng.
  /** @type {Array<{ def: LampDef, kit: any }>} */
  const lamps = [];
  for (const def of o.lamps ?? []) {
    const kit = life.add(createLamp({
      x: def.x, y: def.y,
      color: def.color ?? 0xffcd75,
      radius: def.radius ?? 90,
      intensity: 1,
      lit: false,
      ...(day ? { preset: 'day' } : {}),
      fixture: 'post',
      spill: { w: 120, h: 60, shape: 'pool' },
      palette: [0x1a1c2c, 0x5d275d, 0xb13e53, 0xef7d57, 0xffcd75, 0xa7f070, 0x38b764, 0x257179, 0x29366f, 0x3b5dc9, 0x41a6f6, 0x73eff7, 0xf4f4f4, 0x94b0c2, 0x566c86, 0x333c57],
    }));
    lamps.push({ def, kit });
  }

  // Biển hiệu neon flicker (chỉ đêm): model 'neon' — flicker ở light gi:0,
  // light chính giữ ổn định (life.md §2, chống boil).
  /** @type {Array<{ def: any, kit: any }>} */
  const signs = [];
  if (!day) {
    for (const def of o.signs ?? []) {
      const kit = life.add(createLamp({
        x: def.x, y: def.y, color: def.color, radius: 44, intensity: 1,
        model: 'neon', lit: true, flame: false,
      }));
      signs.push({ def, kit });
    }
  }

  // Người qua đường: createBiped, acts đi/đứng/ngồi/vẫy (characters.md §6.4:
  // mỗi figure MỘT action, cycle khác nhau — tốc độ/biên khác nhau từng người).
  /** @type {Array<any>} */
  const pedestrians = [];
  for (const def of o.pedestrians ?? []) {
    const H = def.H ?? 26;
    const top = PED_TOPS[(def.variant ?? 0) % PED_TOPS.length];
    const rig = createBiped({
      H, skin: SKIN, top, legs: ASPHALT, hair: HAIR, outline: INK,
      face: true,
    });
    const act = def.act ?? 'walk';
    const p = {
      def, rig, act, H,
      x: def.x, dir: 1, stride: 0, t: (def.seed ?? 0) * 0.7,
      x0: def.x0 ?? def.x - 60, x1: def.x1 ?? def.x + 60,
      speed: def.speed ?? 30,
      groundY: def.groundY,
      waving: false,
    };
    rig.pose.legs = act === 'sit' ? 'sit' : 'stand';
    rig.pose.turn = 1;
    rig.build();
    pedestrians.push(p);
  }

  // Đám đông Bùi Viện: drawTiny + crowdMember (định hướng từ seed, không
  // random mỗi tick; 2 lane: gần H 11, xa H 9).
  /** @type {Array<any>} */
  const crowd = [];
  const crowdCfg = o.crowd ?? null;
  if (crowdCfg) {
    const cseed = crowdCfg.seed ?? 7;
    for (let i = 0; i < crowdCfg.count; i++) {
      const m = crowdMember({ laps: 1, phase: 0, scale: 1, variant: 0, lane: 0, dir: 1, r: 0 }, i, cseed, { laps: [1, 2], variants: 3, lanes: 2, twoWay: true });
      const span = crowdCfg.x1 - crowdCfg.x0;
      crowd.push({
        ...m,
        x: crowdCfg.x0 + m.phase * span,
        speed: 14 + m.laps * 8,
        groundY: crowdCfg.groundY - m.lane * 3,
        H: m.lane === 0 ? 11 : 9,
      });
    }
  }
  const crowdStyle = makeStyle({ z: Z.PROP, occ: 0, emis: 0, outline: null, shade: 'flat' });

  /** @param {number} dt @param {{ x: number, y: number }} camera @param {{ x: number, y: number, w: number, h: number } | null} [heroBox] */
  function update(dt, camera, heroBox = null) {
    tick.n += 1;
    time.s += dt;
    const heroCx = heroBox ? heroBox.x + heroBox.w / 2 : null;

    // Đèn: proximity NGANG + cap 10 — gần hero nhất bật trước.
    if (heroCx !== null) {
      const want = pickLampsToLight(heroCx, lamps.map((l) => ({ id: l.def.id, x: l.def.x })));
      for (const { def, kit } of lamps) {
        if (want.has(def.id)) { if (!kit.lit) kit.ignite(); }
        else if (kit.lit) kit.douse();
      }
    }

    // Người qua đường: đi pingpong trong [x0, x1]; đứng thở + chớp mắt;
    // ngồi; vẫy khi hero trong 60 px (characters.md §6.4: guard raises hand).
    for (const p of pedestrians) {
      p.t += dt;
      const R = p.rig;
      if (p.act === 'walk') {
        p.x += p.dir * p.speed * dt;
        if (p.x >= p.x1) { p.x = p.x1; p.dir = -1; }
        if (p.x <= p.x0) { p.x = p.x0; p.dir = 1; }
        const sk = Math.min(1, Math.max(0.45, p.speed / 75));
        const strideLen = (2 * 0.26 * p.H * sk) / 0.4;
        p.stride = stridePhase(p.stride, p.speed * dt, strideLen);
        R.pose.legs = 'walk';
        R.pose.stride = p.stride;
        R.pose.turn = p.dir;
        R.pose.breath = 0;
      } else if (p.act === 'sit') {
        R.pose.legs = 'sit';
        R.pose.breath = Math.sin((p.t * Math.PI * 2) / 3.2) * 0.5;
      } else {
        // stand / wave
        R.pose.legs = 'stand';
        R.pose.breath = Math.sin((p.t * Math.PI * 2) / 3.2) * 0.5;
        R.pose.blink = (p.t * 60) % 211 < 6 ? 1 : 0;
        if (p.act === 'wave' && heroCx !== null && Math.abs(heroCx - p.x) < 60) {
          p.waving = true;
          // Tay gần giơ lên 0.85H, hơi chếch ra (vẫy: 2 nhịp nhanh).
          const sway = Math.sin(p.t * Math.PI * 2 * 2) * 0.06 * p.H;
          R.pose.hands[0] = 0.15 * p.H + sway;
          R.pose.hands[1] = 0.85 * p.H;
        } else {
          p.waving = false;
          R.pose.hands[0] = NaN;
          R.pose.hands[1] = NaN;
        }
      }
      R.build();
    }

    // Đám đông: đi 2 chiều, wrap trong [x0, x1].
    if (crowdCfg) {
      for (const m of crowd) {
        m.x += m.dir * m.speed * dt;
        if (m.x > crowdCfg.x1 + 8) m.x = crowdCfg.x0 - 8;
        if (m.x < crowdCfg.x0 - 8) m.x = crowdCfg.x1 + 8;
      }
    }

    if (heroBox) life.actor(heroBox, 0, 0);
    life.update(dt, camera);
  }

  /** Vẽ pass 0 (sau backdrop, trước hero): kits + người + đám đông + bóng
   *  đổ hero. @param {any} r renderer @param {{ x: number, feetY: number, h: number } | null} [hero] */
  function drawBehind(r, hero = null) {
    life.draw(r.batch, 0, r.camera);
    for (const p of pedestrians) p.rig.draw(r, Math.round(p.x), p.groundY);
    if (crowd.length) {
      r.batch.style(crowdStyle);
      for (const m of crowd) {
        drawTiny(r.batch, Math.round(m.x), m.groundY, m.H, CROWD_VARIANTS[m.variant], {
          phase: ((m.x / 12) % 1 + 1) % 1, facing: m.dir, light: -1,
        });
      }
    }
    if (hero && r.fx) drawHeroCastShadow(r.fx, hero.x, hero.feetY, hero.h);
  }

  /** Vẽ pass 1 + fx + lights (+ spill areas khi có env).
   *  @param {any} r renderer @param {any} [env] */
  function drawFront(r, env = null) {
    life.draw(r.batch, 1);
    life.drawFx(r.fx);
    life.lights(r);
    if (env) life.areas(env);
  }

  function stats() {
    const s = life.stats;
    return {
      kits: s.kits, active: s.active, reactive: s.reactive,
      reacted: s.reacted, lights: s.lights, moved: s.moved,
      lampsLit: lamps.filter((l) => l.kit.lit).length,
      lampsTotal: lamps.length,
      lamps: lamps.map((l) => ({ id: l.def.id, lit: l.kit.lit, level: Math.round(l.kit.level * 100) / 100 })),
      birds: birds ? 'on' : 'off',
      water: water ? 'on' : 'off',
      pedestrians: pedestrians.length,
      crowd: crowd.length,
      cloudSpeed,
      cloudLap: Math.round(cloudLapSeconds(worldW, cloudSpeed) * 10) / 10,
      tick: tick.n,
    };
  }

  function boxes() {
    const out = [];
    for (const p of pedestrians) {
      out.push({
        name: `ped-${p.act}-${Math.round(p.x)}`, x: Math.round(p.x - 6), y: p.groundY - p.H,
        w: 12, h: p.H, role: 'pedestrian',
        state: p.waving ? 'wave' : p.act,
      });
    }
    if (crowdCfg) {
      out.push({
        name: 'crowd-buivien', x: crowdCfg.x0, y: crowdCfg.groundY - 12,
        w: crowdCfg.x1 - crowdCfg.x0, h: 12, role: 'crowd', state: 'walk',
      });
    }
    return out;
  }

  function reset() {
    life.reset();
    tick.n = 0;
    time.s = 0;
    for (const { kit } of lamps) if (kit.lit) kit.douse();
  }

  return {
    life, update, drawBehind, drawFront, stats, boxes, reset,
    wind: GAME_WIND, clouds, birds, water,
    lamps: lamps.map((l) => l.kit),
    lampDefs: lamps.map((l) => l.def),
    pedestrians, crowd,
  };
}
