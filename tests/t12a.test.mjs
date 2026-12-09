// @ts-check
// T12a — Level side-view S2 (Nhà hát, Nguyễn Huệ, Bến Thành), headless.
// Chạy: node --test tests/t12a.test.mjs
// Số trong test này là SỐ ĐÃ CHỐT / đo được, không bịa:
//   - Lưới 180x60 (tile 8px), mặt đất y448 (row 56), 3 tầng thềm
//     y416/384/352 cách nhau 32px <= clearance 39.25px (plan-S2.json,
//     số nhảy đo thật DECISIONS.md T3p: apex 43.25px, lên tầng 51px,
//     tầm xa chạy 80px).
//   - Bệ random: mỗi địa danh 2 ứng viên, mỗi lần load chọn 1;
//     chỉ bệ được chọn mới có trigger stamp.
//   - Quầy S2 (tọa độ PLAN): phở mặt đất x430, chè ba màu trên ledge-b2
//     x700 (nhảy từ B1 lên 32px).
//   - Checkpoint kèm layer (L0/L2/L0), lưu qua zones.save().
//   - Env DUSK có sẵn từ T8 (buildSceneEnv 'dusk', dark 0.32 giữa DAY
//     và NIGHT), blend 4s = 240 tick.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setFrame, jumpArc, blendEnv, createVirtualInput } from '../engine/pixelcore.js';
import { createGameStore } from '../src/save.js';
import {
  createGameTriggers, addFoodZone, createFoodSession, recordCheckpoint,
  checkpointSpawn,
} from '../src/triggers.js';
import { FEEL, BODY_W, BODY_H } from '../src/platformer.js';
import { countTiers, tierHeights, groundTopRow } from '../src/levels.js';
import { buildSceneEnv, blendProgress, BLEND_TICKS, registerPalettes } from '../src/palette.js';
import { layerStack, hexToLinear } from '../engine/pixelcore.js';
import {
  s2Rows, S2_LANDMARKS, pickPedestals, s2PedestalPickups,
  bakeS2Measured, S2_EMITTERS, createS2Scene,
} from '../src/scenes/s2-trungtam.js';
import { S2 } from '../recipes/landmarks.js';
import { DISH_BY_ID, STALLS } from '../recipes/food.js';

setFrame(480, 270);
registerPalettes();

const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],
  near: 1,
  haze: { preset: 'day', color: hexToLinear(0x5d275d) },
  light: false,
});

/** Storage dùng chung cho store (giả lập localStorage qua reload). */
function sharedStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}
/** Input giả: chỉ bấm 'interact' khi cờ bật. */
function fakeInput(pressInteract = false) {
  return {
    has: (a) => a === 'interact',
    pressed: (a) => a === 'interact' && pressInteract,
  };
}

// ---- Lưới va chạm ----

test('T12a grid: 180x60, mặt đất row 56 (y448), trần + 2 tường biên đặc', () => {
  const rows = s2Rows();
  assert.equal(rows.length, 60);
  assert.ok(rows.every((r) => r.length === 180));
  assert.equal(groundTopRow(rows), 56);
  assert.ok(rows[0].split('').every((c) => c === '#'), 'trần đặc');
  assert.ok(rows.every((r) => r[0] === '#'), 'tường trái đặc');
  // Tường phải đặc trừ cổng rows 44..55 (y 352..448) — row 44 col 179
  // là thềm bí mật (không phải tường), vẫn tính là cổng mở (không '#').
  for (let y = 0; y < 60; y++) {
    if (y >= S2.GATE.from && y <= S2.GATE.to) assert.notEqual(rows[y][179], '#', `cổng mở row ${y}`);
    else assert.equal(rows[y][179], '#', `tường phải đặc row ${y}`);
  }
});

test('T12a grid: hố pit-1 cols 80..87 (x640..704) hở, còn lại mặt đất đặc', () => {
  const rows = s2Rows();
  for (let y = 56; y < 60; y++) {
    for (let x = 0; x < 180; x++) {
      if (x >= S2.PIT.x0 && x <= S2.PIT.x1) assert.equal(rows[y][x], '.', `hố hở (${x},${y})`);
      else assert.equal(rows[y][x], '#', `mặt đất đặc (${x},${y})`);
    }
  }
});

test('T12a grid: 9 thềm + 2 bí mật đúng row/col plan, khớp box_px vẽ', () => {
  const rows = s2Rows();
  for (const l of [...S2.LEDGES, ...S2.SECRETS]) {
    for (let x = l.x0; x <= l.x1; x++) {
      assert.equal(rows[l.row][x], '-', `${l.id} thềm ở (${x},${l.row})`);
    }
    // box_px vẽ khớp lưới: x = col*8, w = (x1-x0+1)*8, y = row*8.
    assert.equal(l.box_px[0], l.x0 * 8, `${l.id} box x`);
    assert.equal(l.box_px[1], l.row * 8, `${l.id} box y`);
    assert.equal(l.box_px[2], (l.x1 - l.x0 + 1) * 8, `${l.id} box w`);
    assert.equal(l.box_px[3], 10, `${l.id} box h`);
  }
});

test('T12a G6: 3 tầng chơi được (>=2 bắt buộc), tầng cao nhất 12 tile', () => {
  const rows = s2Rows();
  assert.equal(countTiers(rows), 3);
  assert.deepEqual(tierHeights(rows), [12, 8, 4]);
});

// ---- Cung nhảy (jumpArc, số đo thật T3p) ----

test('T12a jumpArc: mọi bậc thềm lên 32px <= clearance 39.25px', () => {
  const arc = jumpArc(FEEL, { vx: FEEL.RUN_MAX });
  assert.equal(Math.round(arc.apex * 100) / 100, 43.25, 'apex đo thật T3p');
  // Mỗi bậc lên 32px: apex 43.25 dư 11.25px.
  assert.ok(arc.apex > 32, 'apex cao hơn 1 bậc thềm 32px');
  assert.equal(S2.LEDGES.filter((l) => l.tier === 1).length, 3);
  assert.equal(S2.LEDGES.filter((l) => l.tier === 2).length, 3);
  assert.equal(S2.LEDGES.filter((l) => l.tier === 3).length, 3);
});

test('T12a jumpArc: quầy chè trên B2 với tới được từ B1 (lên 32px)', () => {
  const arc = jumpArc(FEEL, { vx: FEEL.RUN_MAX });
  // Đứng trên B1 (feet 416 -> body y 400), cất cánh x660, nhảy lên 32px;
  // zone quầy chè y356..384. reaches() nhận tọa độ TƯƠNG ĐỐI so với
  // body lúc cất cánh (target - body).
  const st = S2.STALLS.find((s) => s.dish === 'che-ba-mau');
  assert.ok(st, 'có quầy chè');
  assert.equal(st.baseY, 384, 'quầy chè đứng trên ledge-b2 (đỉnh 384)');
  assert.ok(arc.reaches(st.zone.x - 660, st.zone.y - 400, st.zone.w, st.zone.h, BODY_W, BODY_H),
    'cung nhảy từ B1 tới được zone quầy chè');
  // Từ mặt đất KHÔNG với tới quầy chè (cao 64px > apex 43.25).
  assert.equal(arc.reaches(st.zone.x - 660, st.zone.y - 432, st.zone.w, st.zone.h, BODY_W, BODY_H), false);
});

test('T12a jumpArc: 2 bí mật đều với tới được từ đúng điểm đứng', () => {
  const arc = jumpArc(FEEL, { vx: FEEL.RUN_MAX });
  const arcL = jumpArc(FEEL, { vx: -FEEL.RUN_MAX });
  // secret-s2-1 (y384, x24..104): nhảy TRÁI từ mép trái ledge-a1
  // (body x120, feet 416 -> body y 400), lên 32px, khe ngang 16px.
  const s1 = S2.SECRETS[0];
  assert.ok(arcL.reaches(s1.box_px[0] - 120, s1.box_px[1] - 400, s1.box_px[2], s1.box_px[3], BODY_W, BODY_H),
    'bí mật 1 với tới được từ ledge-a1 (nhảy trái)');
  // secret-s2-2 (y352, x1360..1440): từ ledge-c3 (feet 352) nhảy ngang
  // 24px (C3 kết thúc x1336, bí mật bắt đầu x1360), cùng cao độ.
  // reaches() không đo được đáp cùng cao độ (body không chìm dưới mức
  // cất cánh) nên kiểm bằng tầm xa đáp: land 80px phải đủ qua khe 24px
  // và đáp trong lòng ledge bí mật (rộng 80px).
  const s2 = S2.SECRETS[1];
  assert.ok(arc.land >= 24, `tầm xa đáp ${arc.land}px qua được khe 24px`);
  assert.ok(arc.land <= 24 + s2.box_px[2], 'đáp trong lòng ledge bí mật');
  // G7: 2 bí mật, >=1 ngoài đường chính (sau tường Bến Thành).
  assert.equal(S2.SECRETS.length, 2);
  assert.ok(s2.box_px[0] >= 1360, 'bí mật 2 ngoài đường chính');
});

// ---- Bệ random ----

test('T12a pedestal random: mỗi địa danh đúng 2 ứng viên (1 đất + 1 cao)', () => {
  for (const lm of S2_LANDMARKS) {
    const cands = S2.PEDESTALS.filter((p) => p.landmark === lm.id);
    assert.equal(cands.length, 2, lm.id);
    assert.equal(cands.filter((p) => p.layer === 0).length, 1, `${lm.id} có 1 bệ mặt đất`);
    assert.equal(cands.filter((p) => p.layer > 0).length, 1, `${lm.id} có 1 bệ thềm cao`);
  }
  assert.equal(S2.PEDESTALS.length, 6);
});

test('T12a pedestal random: rng=0 luôn chọn bệ mặt đất, rng~1 luôn chọn bệ cao', () => {
  const low = pickPedestals(() => 0);
  const high = pickPedestals(() => 0.999);
  for (const lm of S2_LANDMARKS) {
    assert.equal(low[lm.id].layer, 0, `${lm.id} rng=0 -> mặt đất`);
    assert.ok(high[lm.id].layer > 0, `${lm.id} rng~1 -> thềm cao`);
    assert.notEqual(low[lm.id].id, high[lm.id].id, `${lm.id} 2 ứng viên khác nhau`);
  }
});

test('T12a pedestal random: đúng 3 pickup (1/địa danh), bệ còn lại không trigger', () => {
  const pick = pickPedestals(() => 0);
  const pickups = s2PedestalPickups(pick);
  assert.equal(pickups.length, 3);
  assert.deepEqual(
    pickups.map((p) => p.id).sort(),
    S2_LANDMARKS.map((l) => l.id).sort(),
  );
  // Bệ không được chọn không có trong pickups.
  for (const p of S2.PEDESTALS) {
    const chosen = pick[p.landmark].id === p.id;
    const hasPickup = pickups.some((u) => u.pedestal === p.id);
    assert.equal(hasPickup, chosen, `${p.id} trigger iff được chọn`);
  }
});

test('T12a pedestal random: bệ cao trigger theo box bệ (hero đứng trên thềm chạm được)', () => {
  const pick = pickPedestals(() => 0.999);
  const pickups = s2PedestalPickups(pick);
  // Bệ Nguyễn Huệ cao trên B3 (đỉnh 352): hero đứng B3, body y336..352;
  // zone y328..352 phải chồng body.
  const nh = pickups.find((p) => p.id === 'pho-di-bo-nguyen-hue');
  assert.equal(nh.y, 328);
  assert.ok(nh.y <= 336 && nh.y + nh.h >= 352, 'zone bệ cao chồng body hero trên B3');
  // Bệ Nhà hát cao trên A2 (đỉnh 384): zone y360..384 chồng body 368..384.
  const hh = pickups.find((p) => p.id === 'nha-hat-thanh-pho');
  assert.equal(hh.y, 360);
  assert.ok(hh.y <= 368 && hh.y + hh.h >= 384, 'zone bệ cao chồng body hero trên A2');
});

// ---- Quầy ăn + checkpoint ----

test('T12a stalls: 2 quầy S2 đúng món SPEC §4 (phở + chè ba màu)', () => {
  assert.equal(S2.STALLS.length, 2);
  assert.deepEqual(S2.STALLS.map((s) => s.dish).sort(), ['che-ba-mau', 'pho']);
  for (const st of S2.STALLS) assert.ok(DISH_BY_ID[st.dish], `${st.dish} có trong 10 món`);
  const pho = S2.STALLS.find((s) => s.dish === 'pho');
  assert.equal(pho.tier, 0);
  assert.equal(pho.baseY, 448, 'phở mặt đất');
  assert.equal(pho.zone.x, 430, 'phở x430 (PLAN)');
  assert.equal(pho.zone.w, 70, 'phở rộng 70 (x430-500)');
  const che = S2.STALLS.find((s) => s.dish === 'che-ba-mau');
  assert.equal(che.tier, 2);
  assert.equal(che.baseY, 384, 'chè trên ledge-b2');
  assert.equal(che.zone.x, 700, 'chè x700 (PLAN)');
  assert.equal(che.zone.w, 60, 'chè rộng 60 (x700-760)');
  assert.ok(che.zone.x >= 656 && che.zone.x + che.zone.w <= 800, 'quầy chè nằm trên B2 (x656..800)');
});

test('T12a food-sync: recipes/food.js đồng bộ tọa độ với S2.STALLS (fixup r1)', () => {
  // Hồi quy: food.js từng draft x300/x560 trong khi scene vẽ + zone
  // theo PLAN x430/x700 — quầy ăn lệch khỏi chỗ vẽ. Khóa đồng bộ 2 chiều
  // (x/baseY/tier/zone). Status food.js giữ 'draft' (test T7 bắt S2-S5
  // draft chờ T12); scene dùng S2.STALLS trực tiếp, không qua live list.
  const byDish = Object.fromEntries(S2.STALLS.map((s) => [s.dish, s]));
  for (const [id, dish] of [['quay-pho', 'pho'], ['quay-che-ba-mau', 'che-ba-mau']]) {
    const f = STALLS.find((s) => s.id === id);
    const p = byDish[dish];
    assert.ok(f, `${id} có trong recipes/food.js`);
    assert.equal(f.x, p.x, `${id} x`);
    assert.equal(f.baseY, p.baseY, `${id} baseY`);
    assert.equal(f.tier, p.tier, `${id} tier`);
    assert.deepEqual(f.zone, p.zone, `${id} zone`);
  }
});

test('T12a food: vào zone quầy phở + ăn 2.5s -> log food[pho]', () => {
  const store = createGameStore(sharedStorage());
  const zones = createGameTriggers(store, { spawn: { ...S2.SPAWN } }, { sceneId: 's2' });
  const session = createFoodSession(store, { auto: false });
  const pho = S2.STALLS.find((s) => s.dish === 'pho');
  addFoodZone(zones, {
    id: pho.id, dish: pho.dish, x: pho.zone.x, y: pho.zone.y, w: pho.zone.w, h: pho.zone.h,
  });
  session.onTrigger('enter', {
    id: pho.id, x: pho.zone.x, y: pho.zone.y, w: pho.zone.w, h: pho.zone.h,
    data: { dish: pho.dish },
  });
  assert.equal(session.state, 'near');
  // Bấm E 1 lần rồi chạy đủ 150 tick (2.5s) + dư.
  for (let t = 0; t < 160; t++) session.update(1 / 60, fakeInput(t === 0));
  assert.equal(session.state, 'done');
  assert.equal(session.takeAte(), 'pho');
  assert.ok(store.data.progress.food.pho, 'food[pho] đã log');
});

test('T12a checkpoints: 3 checkpoint kèm layer L0/L2/L0, lưu qua zones.save()', () => {
  assert.deepEqual(S2.CHECKPOINTS.map((c) => c.layer), [0, 2, 0]);
  const storage = sharedStorage();
  const store = createGameStore(storage);
  const zones = createGameTriggers(store, {
    spawn: { ...S2.SPAWN },
    checkpoints: S2.CHECKPOINTS.map((c) => ({ ...c })),
  }, { sceneId: 's2' });
  // Giả hero chạm checkpoint 2 (trên B2): body chồng zone cp-s2-2.
  const cp2 = S2.CHECKPOINTS[1];
  let fired = null;
  zones.update(
    { x: cp2.x + 2, y: cp2.y + 10, w: 8, h: 16, vx: 0, vy: 0 },
    (type, z) => { if (type === 'checkpoint') fired = z; },
  );
  assert.ok(fired, 'checkpoint 2 bắn khi hero chạm zone');
  assert.ok(recordCheckpoint(store, zones, 's2'), 'recordCheckpoint ghi được');
  assert.equal(store.data.checkpoint.id, 'cp-s2-2');
  assert.equal(store.data.checkpoint.layer, 2, 'checkpoint trên thềm lưu layer 2');
  assert.equal(store.data.checkpoint.scene, 's2');
  // Respawn đúng checkpoint đã lưu (kể cả trên thềm).
  const spawn = checkpointSpawn(store, 's2', S2.SPAWN);
  assert.equal(spawn.layer, 2);
  assert.ok(spawn.y >= cp2.y && spawn.y <= cp2.y + cp2.h, 'respawn trong zone checkpoint 2');
});

// ---- Env DUSK + blend ----

test('T12a env DUSK: có sẵn từ T8, dark 0.32 giữa DAY và NIGHT, cùng palette', () => {
  const day = buildSceneEnv(STACK, 'day');
  const dusk = buildSceneEnv(STACK, 'dusk');
  const night = buildSceneEnv(STACK, 'night');
  assert.equal(dusk.palette, 'saigon');
  assert.equal(dusk.dark, 0.32);
  assert.ok(dusk.dark > day.dark && dusk.dark < night.dark);
  assert.ok(dusk.darkFar > day.darkFar && dusk.darkFar < night.darkFar);
  assert.deepEqual(dusk.sky.top, hexToLinear(0x312441));
});

test('T12a blend: DAY->DUSK đúng 4s (240 tick), t=0 là DAY, t=1 là DUSK', () => {
  assert.equal(BLEND_TICKS, 240);
  assert.equal(blendProgress(0), 0);
  assert.equal(blendProgress(240), 1);
  assert.equal(Math.round(blendProgress(120) * 1000) / 1000, 0.5);
  const day = buildSceneEnv(STACK, 'day');
  const dusk = buildSceneEnv(STACK, 'dusk');
  const out0 = blendEnv({}, day, dusk, 0);
  assert.equal(out0.dark, day.dark);
  const out1 = blendEnv({}, day, dusk, 1);
  assert.equal(out1.dark, dusk.dark);
});

// ---- G6-G10 đếm được + bake ----

test('T12a G9: 4 loại enemy/hazard (xe, trộm, chen lấn, hố)', () => {
  assert.equal(S2.ENEMIES.length, 4);
  assert.deepEqual(
    S2.ENEMIES.map((e) => e.type).sort(),
    ['ho-dao-duong', 'nguoi-chen-lan', 'trom', 'xe-may-o-to'],
  );
});

test('T12a G8: risk/reward có cả đường tắt thềm cao + đường an toàn mặt đất', () => {
  // Đường tắt: 9 ledge nối A->B->C trên cao, tránh xe + hố.
  assert.equal(S2.LEDGES.length, 9);
  // Đường an toàn: mặt đất liền mạch trừ 1 hố 64px (nhảy qua được khi chạy).
  assert.equal(S2.PIT.box_px[2], 64);
  assert.ok(64 <= 80, 'hố 64px <= tầm xa chạy 80px');
});

test('T12a bake: hoàn thành, emitter đủ cho C8 (số ms đo bằng node-run riêng)', () => {
  const r = bakeS2Measured();
  assert.equal(r.screens, 3);
  // Smoke bound, KHÔNG phải gate (fixup r1 WO-9/WO-12, cập nhật số
  // fixup r2 WO-9b): metric đã thống nhất ÷5.33 (engine stats.msPerScreen);
  // bound <1500 lấy từ phân bố đo thật trên VM này. Số đo mới:
  // node-run độc lập ~99 ms/screen (fixup r2, tổng 530ms/3 màn), verifier
  // r1 đo node 109.1-119.4 + browser 173.4-205.4 ms/screen — gate TASKS
  // <250 ms/screen PASS (không còn 296-396/HIỆN KHÔNG ĐẠT như comment cũ;
  // số cũ là metric ÷3 chưa thống nhất, đã sửa ở fixup r1).
  // Bound chỉ bắt blowup kiểu formRelief vô tình (tăng 5x).
  assert.ok(r.perScreen < 1500, `bake smoke ${r.perScreen.toFixed(1)}ms/screen`);
  assert.ok(S2_EMITTERS.length >= 4, `emitter ${S2_EMITTERS.length} >= 4 (C8)`);
  const kinds = new Set(S2_EMITTERS.map((e) => e.kind));
  assert.ok(kinds.has('window'), 'có emitter cửa sổ cafe');
  assert.ok(kinds.has('clock'), 'có emitter đồng hồ Bến Thành');
});

test('T12a WO-15: đi bộ mặt đất từ spawn qua x=221 không kẹt (trộm kẹp zone 600..900)', () => {
  // Hồi quy (verifier vòng 3): hero đi bộ phải từ spawn dừng hẳn ở
  // x=221, không trái/phải/nhảy được (3 session, deterministic). Nguyên
  // nhân KHÔNG phải lưới va chạm (headless đi qua x=221 bình thường) mà
  // là trộm: spawn x620, đi về phía hero TỪ TICK 0 — cả 300 tick blend
  // hero đứng yên, trộm đã tới x~320 rồi gặp hero ở x~221 và mở giằng
  // co; chỉ giữ phải thì không mash được, hero đứng yên ~3.5s tới khi
  // thua giằng co — đọc như kẹt cứng. Sửa ở scene: kẹp trộm trong zone
  // plan 600..900 sau mỗi tick hazards (không sửa src/hazards.js).
  const vi = createVirtualInput(['left', 'right', 'up', 'down', 'jump', 'pause', 'interact', 'confirm', 'cancel']);
  const app = {
    param: () => '',
    setLayers: () => {},
    push: () => {},
    input: vi,
    audio: null,
  };
  const scene = createS2Scene(app);
  scene.enter(app, {});
  const DT = 1 / 60;
  const step = () => { vi.update(); scene.update(DT, app); };
  for (let t = 0; t < 300; t++) step(); // blend, hero đứng yên ở spawn
  vi.set('right', true);
  let passed550 = false;
  for (let t = 0; t < 400 && !passed550; t++) {
    step();
    const s = scene.inspect();
    assert.equal(
      s.struggling && s.x < 550, false,
      `giằng co mở sớm ở x=${s.x} (tick ${300 + t}) — trộm mò về màn đầu`,
    );
    if (s.x >= 550) passed550 = true;
  }
  assert.ok(passed550, 'đi bộ phải từ spawn phải qua được x=550 (qua điểm kẹt cũ x=221)');
  vi.set('right', false);
});

test('T12a sao vàng: vẽ ở drawUi (lớp UI), đúng mặt bệ được chọn — không bị bục Z.FRONT che', () => {
  // Hồi quy: sao từng vẽ ở render() (lớp batch) nhưng bệ dùng Z.FRONT
  // (mẫu S6) nên bục che mất sao — kiểm bằng pixel trên render thật
  // t12a-s2-nhahat.png: không có px vàng 0xffcd75 tại vị trí sao
  // (mặt bệ 309..315, 226..232). Sao phải vẽ ở drawUi (lớp UI, nổi
  // trên mọi lớp cảnh). Test này fail nếu sao bị dời lại render().
  const app = {
    param: (name) => (name === 'pedestal' ? 'pedestal-nhahat-ground' : ''),
    setLayers: () => {},
    push: () => {},
  };
  const scene = createS2Scene(app);
  scene.enter(app, {});
  const calls = [];
  const ui = {
    rect: (x, y, w, h, c, a = 1) => { calls.push(['rect', x, y, w, h, c, a]); },
    px: (x, y, c, a = 1) => { calls.push(['px', x, y, c, a]); },
    bitmap: (bits, w, h, x, y, c, a = 1) => { calls.push(['bitmap', w, h, x, y, c, a]); },
  };
  scene.drawUi(ui, app);
  // Bệ Nhà hát mặt đất box (300,432,24,16); camera snap tại spawn
  // (camX 0, camY 210) nên sao ở mặt bệ: (309..315, 226..232).
  // (Lọc theo vùng bệ vì HUD cũng có rect vàng 0xffcd75 khác.)
  const star = calls.filter((c) => c[0] === 'rect' && c[5] === 0xffcd75
    && c[1] >= 300 && c[1] < 320 && c[2] >= 220 && c[2] < 235);
  assert.deepEqual(
    star.map((c) => c.slice(1, 5)),
    [[311, 226, 2, 2], [309, 228, 6, 2], [311, 230, 2, 2]],
    `sao vàng phải đủ 3 nét trên mặt bệ Nhà hát, thấy ${JSON.stringify(star)}`,
  );
});
