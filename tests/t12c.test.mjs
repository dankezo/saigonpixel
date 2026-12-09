// @ts-check
// T12c — Level side-view S4 (Chợ Bình Tây, hẻm Chợ Lớn, Chùa Thiên Hậu),
// headless. Chạy: node --test tests/t12c.test.mjs
// Số trong test này là SỐ ĐÃ CHỐT / đo được, không bịa:
//   - Lưới 180x60 (tile 8px), mặt đất y448 (row 56), 3 tầng thềm
//     y416/384/352 cách nhau 32px <= clearance 39.25px (plan-S4.json,
//     số nhảy đo thật DECISIONS.md T3p: apex 43.25px, lên tầng 51px,
//     tầm xa chạy 80px).
//   - Hố hẻm x624..672 (48px, nhảy qua được); 2 bí mật: ngách sau Bình
//     Tây y384 x16..96 (nhảy từ A1 lên 32px, ngược chiều) + cuối hẻm
//     y384 x816..896 (nhảy ngang 40px từ B2 cùng cao độ, hoặc rơi từ B3).
//   - Bệ random: mỗi địa danh chính 1 ứng viên được chọn / lần load;
//     chỉ bệ được chọn mới có trigger stamp. Cả 2 id (cho-binh-tay,
//     chua-thien-hau) đều nằm trong 12 MAIN_LANDMARKS — không lặp bug
//     Ba Son của T12b (bệ đóng id ngoài 12).
//   - Quầy S4 (tọa độ PLAN): hủ tiếu mặt đất x500, bánh xèo trên
//     ledge-b2 x680 (nhảy từ B1 lên 32px).
//   - Checkpoint kèm layer (L0/L2/L0), lưu qua zones.save();
//     cp-s4-2 nằm TRÊN B2 (layer 2) — respawn trên thềm.
//   - Env DAY (không blend — S4 là cảnh ngày, L6 không có exception
//     hoàng hôn như S3).
//   - Chó: createDog zone x540..900, mặt đất, KHÔNG nhảy (SPEC §14
//     câu 4 đã chốt) — thềm B1/B2/B3 là chỗ trốn tuyệt đối.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setFrame, jumpArc, createVirtualInput } from '../engine/pixelcore.js';
import { createGameStore } from '../src/save.js';
import {
  createGameTriggers, addFoodZone, createFoodSession, recordCheckpoint,
  checkpointSpawn,
} from '../src/triggers.js';
import { FEEL, BODY_W, BODY_H } from '../src/platformer.js';
import { countTiers, tierHeights, groundTopRow } from '../src/levels.js';
import { buildSceneEnv, registerPalettes } from '../src/palette.js';
import { layerStack, hexToLinear } from '../engine/pixelcore.js';
import {
  s4Rows, S4_LANDMARKS, pickPedestals, s4PedestalPickups,
  bakeS4Measured, S4_EMITTERS, createS4Scene,
} from '../src/scenes/s4-cholon.js';
import { S4 } from '../recipes/landmarks.js';
import { DISH_BY_ID, STALLS } from '../recipes/food.js';
import { mainStampCount } from '../src/hud.js';
import { DOG } from '../src/dog.js';

setFrame(480, 270);
registerPalettes();

const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],
  near: 1,
  haze: { preset: 'day', color: hexToLinear(0x94b0c2) },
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

test('T12c grid: 180x60, mặt đất row 56 (y448), trần + 2 tường biên đặc', () => {
  const rows = s4Rows();
  assert.equal(rows.length, 60);
  assert.ok(rows.every((r) => r.length === 180));
  assert.equal(groundTopRow(rows), 56);
  assert.ok(rows[0].split('').every((c) => c === '#'), 'trần đặc');
  assert.ok(rows.every((r) => r[0] === '#'), 'tường trái đặc');
  // Tường phải đặc trừ cổng rows 44..55 (y 352..448).
  for (let y = 0; y < 60; y++) {
    if (y >= S4.GATE.from && y <= S4.GATE.to) assert.notEqual(rows[y][179], '#', `cổng mở row ${y}`);
    else assert.equal(rows[y][179], '#', `tường phải đặc row ${y}`);
  }
});

test('T12c grid: hố hẻm cols 78..83 hở, còn lại mặt đất đặc', () => {
  const rows = s4Rows();
  for (let y = 56; y < 60; y++) {
    for (let x = 0; x < 180; x++) {
      const inPit = x >= S4.PIT.x0 && x <= S4.PIT.x1;
      if (inPit) assert.equal(rows[y][x], '.', `hố hở (${x},${y})`);
      else assert.equal(rows[y][x], '#', `mặt đất đặc (${x},${y})`);
    }
  }
});

test('T12c grid: 9 thềm + 2 bí mật đúng row/col plan, khớp box_px vẽ', () => {
  const rows = s4Rows();
  for (const l of [...S4.LEDGES, ...S4.SECRETS]) {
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

test('T12c G6: 3 tầng chơi được (>=2 bắt buộc), tầng cao nhất 12 tile', () => {
  const rows = s4Rows();
  assert.equal(countTiers(rows), 3);
  assert.deepEqual(tierHeights(rows), [12, 8, 4]);
});

// ---- Cung nhảy (jumpArc, số đo thật T3p) ----

test('T12c jumpArc: mọi bậc thềm lên 32px <= clearance 39.25px', () => {
  const arc = jumpArc(FEEL, { vx: FEEL.RUN_MAX });
  assert.equal(Math.round(arc.apex * 100) / 100, 43.25, 'apex đo thật T3p');
  // Mỗi bậc lên 32px: apex 43.25 dư 11.25px.
  assert.ok(arc.apex > 32, 'apex cao hơn 1 bậc thềm 32px');
  assert.equal(S4.LEDGES.filter((l) => l.tier === 1).length, 3);
  assert.equal(S4.LEDGES.filter((l) => l.tier === 2).length, 3);
  assert.equal(S4.LEDGES.filter((l) => l.tier === 3).length, 3);
});

test('T12c jumpArc: quầy bánh xèo trên B2 với tới được từ B1 (lên 32px)', () => {
  const arc = jumpArc(FEEL, { vx: FEEL.RUN_MAX });
  // Đứng trên B1 (feet 416 -> body y 400), cất cánh x680, nhảy lên 32px;
  // zone quầy bánh xèo y356..384. reaches() nhận tọa độ TƯƠNG ĐỐI so với
  // body lúc cất cánh (target - body).
  const st = S4.STALLS.find((s) => s.dish === 'banh-xeo');
  assert.ok(st, 'có quầy bánh xèo');
  assert.equal(st.baseY, 384, 'bánh xèo đứng trên ledge-b2 (đỉnh 384)');
  assert.ok(arc.reaches(st.zone.x - 680, st.zone.y - 400, st.zone.w, st.zone.h, BODY_W, BODY_H),
    'cung nhảy từ B1 tới được zone quầy bánh xèo');
  // Từ mặt đất KHÔNG với tới quầy bánh xèo (cao 64px > apex 43.25).
  assert.equal(arc.reaches(st.zone.x - 680, st.zone.y - 432, st.zone.w, st.zone.h, BODY_W, BODY_H), false);
});

test('T12c jumpArc: 2 bí mật đều với tới được từ đúng điểm đứng', () => {
  const arc = jumpArc(FEEL, { vx: FEEL.RUN_MAX });
  // secret-s4-1 (y384, x16..96, ngách sau Bình Tây): nhảy NGƯỢC CHIỀU
  // từ A1 (đỉnh 416, body y400), cất cánh x100 — lên 32px, sang trái.
  const s1 = S4.SECRETS[0];
  const arcLeft = jumpArc(FEEL, { vx: -FEEL.RUN_MAX });
  assert.ok(arcLeft.reaches(s1.box_px[0] - 100, s1.box_px[1] - 400, s1.box_px[2], s1.box_px[3], BODY_W, BODY_H),
    'bí mật 1 với tới được từ A1 (nhảy lên 32px, sang trái)');
  // secret-s4-2 (y384, x816..896, cuối hẻm): nhảy ngang 40px từ B2
  // (đỉnh 384, body y368) cùng cao độ, cất cánh x770.
  const s2 = S4.SECRETS[1];
  assert.ok(arc.reaches(s2.box_px[0] - 770, s2.box_px[1] - 368, s2.box_px[2], s2.box_px[3], BODY_W, BODY_H),
    'bí mật 2 với tới được từ B2 (nhảy ngang 40px cùng cao độ)');
  // G7: 2 bí mật, >=1 ngoài đường chính (cuối hẻm, sau B2).
  assert.equal(S4.SECRETS.length, 2);
  assert.ok(s2.box_px[0] >= 800, 'bí mật 2 ngoài đường chính (cuối hẻm)');
});

// ---- Bệ random ----

test('T12c pedestal random: mỗi địa danh đúng 2 ứng viên (1 mặt đất + 1 thềm cao)', () => {
  for (const lm of S4_LANDMARKS) {
    const cands = S4.PEDESTALS.filter((p) => p.landmark === lm.id);
    assert.equal(cands.length, 2, lm.id);
    assert.equal(cands.filter((p) => p.layer === 0).length, 1, `${lm.id} có 1 bệ mặt đất`);
    assert.equal(cands.filter((p) => p.layer > 0).length, 1, `${lm.id} có 1 bệ thềm cao`);
  }
  assert.equal(S4.PEDESTALS.length, 4);
  // Cả 2 id đều nằm trong 12 MAIN_LANDMARKS (không lặp bug Ba Son).
  for (const p of S4.PEDESTALS) {
    assert.ok(['cho-binh-tay', 'chua-thien-hau'].includes(p.landmark), `${p.id} landmark trong 12`);
  }
});

test('T12c pedestal random: rng=0 chọn ứng viên đầu, rng~1 chọn ứng viên cuối', () => {
  const low = pickPedestals(() => 0);
  const high = pickPedestals(() => 0.999);
  for (const lm of S4_LANDMARKS) {
    const cands = S4.PEDESTALS.filter((p) => p.landmark === lm.id);
    assert.equal(low[lm.id].id, cands[0].id, `${lm.id} rng=0 -> ứng viên đầu`);
    assert.equal(high[lm.id].id, cands[cands.length - 1].id, `${lm.id} rng~1 -> ứng viên cuối`);
    assert.notEqual(low[lm.id].id, high[lm.id].id, `${lm.id} 2 ứng viên khác nhau`);
  }
});

test('T12c pedestal random: đúng 2 pickup (1/địa danh chính), bệ còn lại không trigger', () => {
  const pick = pickPedestals(() => 0);
  const pickups = s4PedestalPickups(pick);
  assert.equal(pickups.length, 2);
  assert.deepEqual(
    pickups.map((p) => p.id).sort(),
    S4_LANDMARKS.map((l) => l.id).sort(),
  );
  // Bệ không được chọn không có trong pickups.
  for (const p of S4.PEDESTALS) {
    const chosen = pick[p.landmark].id === p.id;
    const hasPickup = pickups.some((u) => u.pedestal === p.id);
    assert.equal(hasPickup, chosen, `${p.id} trigger iff được chọn`);
  }
});

test('T12c pedestal random: bệ cao trigger theo box bệ (hero đứng trên thềm chạm được)', () => {
  const pick = pickPedestals(() => 0.999);
  const pickups = s4PedestalPickups(pick);
  // Bệ Bình Tây cao trên A2 (đỉnh 384): hero đứng A2, body y368..384;
  // zone y360..384 phải chồng body.
  const bt = pickups.find((p) => p.id === 'cho-binh-tay');
  assert.equal(bt.y, 360);
  assert.ok(bt.y <= 368 && bt.y + bt.h >= 384, 'zone bệ cao chồng body hero trên A2');
  // Bệ Thiên Hậu cao trên C2 (đỉnh 384): zone y360..384 chồng body 368..384.
  const th = pickups.find((p) => p.id === 'chua-thien-hau');
  assert.equal(th.y, 360);
  assert.ok(th.y <= 368 && th.y + th.h >= 384, 'zone bệ cao chồng body hero trên C2');
});

test('T12c stamp regression: cả 2 bệ S4 đóng dấu tính vào chứng nhận /12', () => {
  // Hồi quy bug Ba Son (QA-RESULTS-T12b §6): bệ đóng id ngoài 12
  // MAIN_LANDMARKS thì mainStampCount = 0 dù stampsList có dấu.
  // S4: cả 2 id đều trong 12 — runtime stampsList và mainStampCount
  // phải khớp nhau (kiểm bằng scene thật ở test tuyến dưới).
  const fakeStore = { data: { progress: { stamps: {} } } };
  for (const lm of S4_LANDMARKS) fakeStore.data.progress.stamps[lm.id] = 1;
  assert.equal(mainStampCount(fakeStore), 2, '2 dấu S4 tính /12');
  assert.equal(mainStampCount(fakeStore), S4_LANDMARKS.length);
});

// ---- Quầy ăn + checkpoint ----

test('T12c stalls: 2 quầy S4 đúng món SPEC §4 (hủ tiếu + bánh xèo)', () => {
  assert.equal(S4.STALLS.length, 2);
  assert.deepEqual(S4.STALLS.map((s) => s.dish), ['hu-tieu', 'banh-xeo']);
  for (const st of S4.STALLS) assert.ok(DISH_BY_ID[st.dish], `${st.dish} có trong 10 món`);
  const ht = S4.STALLS[0];
  assert.equal(ht.tier, 0);
  assert.equal(ht.baseY, 448, 'hủ tiếu mặt đất');
  assert.equal(ht.zone.x, 500, 'hủ tiếu x500 (PLAN)');
  const bx = S4.STALLS[1];
  assert.equal(bx.tier, 2);
  assert.equal(bx.baseY, 384, 'bánh xèo trên ledge-b2');
  assert.equal(bx.zone.x, 680, 'bánh xèo x680 (PLAN)');
  assert.equal(bx.zone.w, 70, 'bánh xèo rộng 70 (x680-750)');
  assert.ok(bx.zone.x >= 632 && bx.zone.x + bx.zone.w <= 776, 'quầy bánh xèo nằm trên B2 (x632..776)');
});

test('T12c food-sync: recipes/food.js đồng bộ tọa độ với S4.STALLS', () => {
  // Như bài học S2 fixup r1 / T12b: food.js draft cũ SAI so với PLAN —
  // quầy ăn lệch khỏi chỗ vẽ. Khóa đồng bộ 2 chiều (x/baseY/tier/zone).
  // Status food.js giữ 'draft' (test T7 bắt S2-S5 draft chờ T12);
  // scene dùng S4.STALLS trực tiếp, không qua live list.
  for (const p of S4.STALLS) {
    const f = STALLS.find((s) => s.dish === p.dish && s.scene === 's4');
    assert.ok(f, `quay ${p.dish} có trong recipes/food.js`);
    assert.equal(f.x, p.x, `${p.dish} x`);
    assert.equal(f.baseY, p.baseY, `${p.dish} baseY`);
    assert.equal(f.tier, p.tier, `${p.dish} tier`);
    assert.deepEqual(f.zone, p.zone, `${p.dish} zone`);
    assert.equal(f.status, 'draft', 'status giữ draft chờ T12');
  }
});

test('T12c food: vào zone quầy bánh xèo + ăn 2.5s -> log food[banh-xeo]', () => {
  const store = createGameStore(sharedStorage());
  const zones = createGameTriggers(store, { spawn: { ...S4.SPAWN } }, { sceneId: 's4' });
  const session = createFoodSession(store, { auto: false });
  const bx = S4.STALLS[1];
  addFoodZone(zones, {
    id: bx.id, dish: bx.dish, x: bx.zone.x, y: bx.zone.y, w: bx.zone.w, h: bx.zone.h,
  });
  session.onTrigger('enter', {
    id: bx.id, x: bx.zone.x, y: bx.zone.y, w: bx.zone.w, h: bx.zone.h,
    data: { dish: bx.dish },
  });
  assert.equal(session.state, 'near');
  // Bấm E 1 lần rồi chạy đủ 150 tick (2.5s) + dư.
  for (let t = 0; t < 160; t++) session.update(1 / 60, fakeInput(t === 0));
  assert.equal(session.state, 'done');
  assert.equal(session.takeAte(), 'banh-xeo');
  assert.ok(store.data.progress.food['banh-xeo'], 'food[banh-xeo] đã log');
});

test('T12c checkpoints: 3 checkpoint kèm layer L0/L2/L0, lưu qua zones.save()', () => {
  assert.deepEqual(S4.CHECKPOINTS.map((c) => c.layer), [0, 2, 0]);
  const storage = sharedStorage();
  const store = createGameStore(storage);
  const zones = createGameTriggers(store, {
    spawn: { ...S4.SPAWN },
    checkpoints: S4.CHECKPOINTS.map((c) => ({ ...c })),
  }, { sceneId: 's4' });
  // Giả hero chạm checkpoint 2 (TRÊN B2): body chồng zone cp-s4-2.
  const cp2 = S4.CHECKPOINTS[1];
  let fired = null;
  zones.update(
    { x: cp2.x + 2, y: cp2.y + 10, w: 8, h: 16, vx: 0, vy: 0 },
    (type, z) => { if (type === 'checkpoint') fired = z; },
  );
  assert.ok(fired, 'checkpoint 2 bắn khi hero chạm zone');
  assert.ok(recordCheckpoint(store, zones, 's4'), 'recordCheckpoint ghi được');
  assert.equal(store.data.checkpoint.id, 'cp-s4-2');
  assert.equal(store.data.checkpoint.layer, 2, 'checkpoint trên B2 lưu layer 2');
  assert.equal(store.data.checkpoint.scene, 's4');
  // Respawn đúng checkpoint đã lưu (kể cả trên thềm).
  const spawn = checkpointSpawn(store, 's4', S4.SPAWN);
  assert.equal(spawn.layer, 2);
  assert.ok(spawn.y >= cp2.y && spawn.y <= cp2.y + cp2.h, 'respawn trong zone checkpoint 2');
});

// ---- Env DAY + chó ----

test('T12c env DAY: dark 0, cùng palette saigon, scene inspect env=day', () => {
  const day = buildSceneEnv(STACK, 'day');
  const night = buildSceneEnv(STACK, 'night');
  assert.equal(day.palette, 'saigon');
  assert.equal(day.dark, 0, 'DAY dark 0 — S4 là cảnh ngày, không blend hoàng hôn');
  assert.ok(day.dark < night.dark);
  const app = {
    param: () => '', setLayers: () => {}, push: () => {}, input: createVirtualInput([]), audio: null,
  };
  const scene = createS4Scene(app);
  scene.enter(app, {});
  assert.equal(scene.inspect().env, 'day');
});

test('T12c dog: 1 chó zone hem, chân luôn ở mặt đất (KHÔNG nhảy)', () => {
  // SPEC §14 câu 4 đã chốt: chó KHÔNG nhảy, chỉ chạy mặt đất.
  assert.equal(DOG.CHASE_RADIUS, 80);
  assert.equal(DOG.SPEED_MULT, 0.9);
  const vi = createVirtualInput(['left', 'right', 'up', 'down', 'jump', 'pause', 'interact', 'confirm', 'cancel']);
  const app = {
    param: () => '', setLayers: () => {}, push: () => {}, input: vi, audio: null,
  };
  const scene = createS4Scene(app);
  scene.enter(app, {});
  const s0 = scene.inspect();
  assert.equal(s0.dogs, 1, 'S4 có đúng 1 chó');
  assert.equal(s0.dogY, 448, 'chân chó ở mặt đất 448 lúc vào scene');
  // Đi phải 600 tick qua vùng chó: chó có thể đuổi/cắn (ngất -> về
  // checkpoint) nhưng chân chó KHÔNG BAO GIỜ rời mặt đất.
  const DT = 1 / 60;
  for (let t = 0; t < 600; t++) {
    vi.set('right', true);
    vi.set('jump', false);
    vi.update();
    scene.update(DT, app);
    const s = scene.inspect();
    assert.equal(s.dogY, 448, `chân chó vẫn ở mặt đất sau ${t} tick (dogY=${s.dogY})`);
  }
});

// ---- G6-G10 đếm được + bake ----

test('T12c G9: 6 loại enemy/hazard (chó, xe, trộm, chen lấn, xe đẩy, hố)', () => {
  assert.equal(S4.ENEMIES.length, 6);
  assert.deepEqual(
    S4.ENEMIES.map((e) => e.type).sort(),
    ['cho', 'ho-hem', 'nguoi-chen-lan', 'trom', 'xe-day-hang', 'xe-may-o-to'],
  );
});

test('T12c G8: risk/reward có cả đường tắt thềm hẻm + đường an toàn mặt đất', () => {
  // Đường tắt: 9 ledge nối A->B->C trên cao, tránh chó + hố hẻm.
  assert.equal(S4.LEDGES.length, 9);
  // Đường an toàn: mặt đất liền mạch trừ 1 hố 48px (nhảy qua được khi chạy).
  assert.equal(S4.PIT.box_px[2], 48);
  assert.ok(48 <= 80, 'hố 48px <= tầm xa chạy 80px');
  // Quầy bánh xèo + bệ Thiên Hậu cao chỉ lấy được bằng nhảy (risk).
  assert.equal(S4.STALLS[1].tier, 2, 'bánh xèo trên cao');
  assert.equal(S4.PEDESTALS.filter((p) => p.layer > 0).length, 2, '2 bệ trên cao');
});

test('T12c bake: hoàn thành (số ms đo bằng node-run riêng)', () => {
  const r = bakeS4Measured();
  assert.equal(r.screens, 3);
  // Smoke bound, KHÔNG phải gate (như S2 fixup r1 WO-9/WO-12):
  // metric đã thống nhất (engine stats.msPerScreen); bound <1500 chỉ
  // bắt blowup kiểu formRelief vô tình (tăng 5x). Gate TASKS
  // <250 ms/screen đo bằng node-run độc lập.
  assert.ok(r.perScreen < 1500, `bake smoke ${r.perScreen.toFixed(1)}ms/screen`);
  // S4 DAY không có emitter (cửa sổ không cần sáng ban ngày).
  assert.equal(S4_EMITTERS.length, 0, 'S4 DAY không có emitter');
});

test('T12c tuyến: leo A1->A2 (đóng Bình Tây cao) -> B1->B2->B3 (tránh chó + hố, chạm cp2) -> C1->C2 (đóng Thiên Hậu cao) -> cổng S5', () => {
  // Hồi quy bài học S2 WO-15 (verifier vòng 3): trộm spawn x750 đi về
  // phía hero TỪ TICK 0 — hero đứng yên, trộm đã tới gần rồi mở giằng
  // co ngay màn đầu; chỉ giữ phải thì không mash được, hero đứng yên
  // tới khi thua giằng co — đọc như kẹt cứng. Sửa ở scene: kẹp trộm
  // trong zone plan 600..900 sau mỗi tick hazards (không sửa
  // src/hazards.js). Test này đi tuyến ĐƯỜNG CAO qua hẻm (đúng thiết
  // kế risk/reward plan-S4: B1->B2->B3 tránh chó + hố hoàn toàn, qua
  // quầy bánh xèo + checkpoint-2 trên B2):
  //   mặt đất -> nhảy lên A1 (x64..78) -> A2 (x200..214, đóng Bình Tây
  //   cao) -> A3 (x300..314) -> rơi xuống mặt đất -> nhảy lên B1
  //   (x500..514) -> B2 (x640..654, qua bánh xèo + cp2) -> B3
  //   (x740..754) -> rơi xuống mặt đất -> nhảy lên C1 (x976..990)
  //   -> C2 (x1080..1094, đóng Thiên Hậu cao) -> C3 (x1200..1214)
  //   -> rơi xuống mặt đất ở x1336 -> cổng S5 (x>=1410). Đi C3 thay
  //   vì rơi thẳng từ C2: đoạn đất phẳng cuối chỉ còn 74px (1336->
  //   1410) thay vì 170px — xe không còn kịp đuổi (cửa sổ spawn đã
  //   khóa (200,950) như S3).
  //   Né xe: xe cùng hướng, nhanh hơn hero (tới 180 vs 120 px/s) —
  //   khi xe trong 48px mà hero đang đứng mặt đất thì nhảy qua xe
  //   (cơ chế đã thiết kế: JUMP_OVER_MARGIN, xe cao 12-20px < apex
  //   43.25px; inspect() lộ vehiclesX cho test).
  //   Tuyến mặt đất xuyên hẻm KHÔNG đi ở đây: chó chạy ĐÓN ĐẦU hero
  //   (chó đứng x780, đuổi ngược chiều khi hero tới x700) — đi mặt đất
  //   qua chó phải nhảy QUA chó, autopilot test không làm được; người
  //   chơi thật nhảy qua chó được (chó cao 12px, apex nhảy 43.25px).
  //   Giằng co với trộm được mash xen kẽ trái/phải; ngất (xe tông /
  //   rơi hố) được chịu đựng — hero về checkpoint rồi đi lại tuyến.
  // Ép pick rng 0.99: cả 2 bệ cao được chọn (ứng viên cuối mỗi địa danh).
  const realRandom = Math.random;
  Math.random = () => 0.99;
  try {
    const vi = createVirtualInput(['left', 'right', 'up', 'down', 'jump', 'pause', 'interact', 'confirm', 'cancel']);
    const app = {
      param: () => '', setLayers: () => {}, push: () => {}, input: vi, audio: null,
    };
    const scene = createS4Scene(app);
    scene.enter(app, {});
    const s0 = scene.inspect();
    assert.deepEqual(s0.pedestals, {
      'cho-binh-tay': 'pedestal-binhtay-high',
      'chua-thien-hau': 'pedestal-thienhau-high',
    }, 'rng 0.99 chọn cả 2 bệ cao');
    const DT = 1 / 60;
    let jumpHold = 0;
    let mashSide = false;
    let maxX = 0;
    let faints = 0;
    let lastFaint = null;
    const step = () => {
      const s = scene.inspect();
      maxX = Math.max(maxX, s.x);
      if (s.faint && s.faint !== 'idle') {
        if (lastFaint !== s.faint) { faints += 1; lastFaint = s.faint; }
        vi.set('left', false);
        vi.set('right', false);
        vi.set('jump', false);
        jumpHold = 0;
      } else if (s.struggling) {
        // Mash xen kẽ trái/phải mỗi tick. Giằng co KHÔNG được mở
        // trước x550 (trộm kẹp zone 600..900).
        assert.ok(s.x >= 550, `giằng co mở sớm ở x=${s.x} — trộm mò về màn đầu`);
        mashSide = !mashSide;
        vi.set('left', mashSide);
        vi.set('right', !mashSide);
        vi.set('jump', false);
        jumpHold = 0;
      } else {
        lastFaint = null;
        vi.set('left', false);
        vi.set('right', true);
        // Cửa sổ nhảy theo vị trí (body x, grounded):
        //   A1: mặt đất (y432) x64..78; A2: trên A1 (y400) x200..214;
        //   A3: trên A2 (y368) x300..314; B1: mặt đất x500..514;
        //   B2: trên B1 (y400) x640..654; B3: trên B2 (y368) x740..754;
        //   C1: mặt đất x976..990; C2: trên C1 (y400) x1080..1094;
        //   C3: trên C2 (y368) x1200..1214.
        //   Né xe: xe trong 48px mà hero đứng mặt đất -> nhảy qua xe.
        // Giữ nhảy 25 tick để đủ cao (hold/tap 2.39x).
        if (jumpHold <= 0 && s.grounded) {
          const onGround = s.y >= 432;
          const onA1 = s.y >= 400 && s.y < 432;
          const onA2 = s.y >= 368 && s.y < 400;
          const onB1 = s.y >= 400 && s.y < 432;
          const onB2 = s.y >= 368 && s.y < 400;
          const vehicleNear = onGround && (s.vehiclesX ?? [])
            .some((vx) => Math.abs(vx - s.x) < 48);
          if ((onGround && s.x >= 64 && s.x <= 78)
            || (onA1 && s.x >= 200 && s.x <= 214)
            || (onA2 && s.x >= 300 && s.x <= 314)
            || (onGround && s.x >= 500 && s.x <= 514)
            || (onB1 && s.x >= 640 && s.x <= 654)
            || (onB2 && s.x >= 740 && s.x <= 754)
            || (onGround && s.x >= 976 && s.x <= 990)
            || (onA1 && s.x >= 1080 && s.x <= 1094)
            || (onB2 && s.x >= 1200 && s.x <= 1214)
            || vehicleNear) {
            jumpHold = 25;
          }
        }
        if (jumpHold > 0) {
          vi.set('jump', true);
          jumpHold -= 1;
        } else {
          vi.set('jump', false);
        }
      }
      vi.update();
      scene.update(DT, app);
    };
    for (let t = 0; t < 300; t++) step();
    let reached = false;
    for (let t = 0; t < 9000 && !reached; t++) {
      step();
      const s = scene.inspect();
      if (s.exited === 'gate-s5' || s.x >= 1410) reached = true;
    }
    const s = scene.inspect();
    assert.ok(reached, `phải tới được cổng S5 (maxX=${maxX}, faints=${faints})`);
    assert.ok(s.stampsList.includes('cho-binh-tay'),
      `đóng dấu ở bệ Bình Tây cao phải cho cho-binh-tay, thấy ${JSON.stringify(s.stampsList)}`);
    assert.ok(s.stampsList.includes('chua-thien-hau'),
      `đóng dấu ở bệ Thiên Hậu cao phải cho chua-thien-hau, thấy ${JSON.stringify(s.stampsList)}`);
    const fakeStore = { data: { progress: { stamps: {} } } };
    for (const id of s.stampsList) fakeStore.data.progress.stamps[id] = 1;
    assert.equal(mainStampCount(fakeStore), s.stamps,
      `chứng nhận /12 phải khớp số dấu scene (${s.stamps})`);
    assert.ok(mainStampCount(fakeStore) >= 2, '2 dấu S4 làm mainStampCount tăng 2');
  } finally {
    Math.random = realRandom;
  }
});

test('T12c sao vàng: vẽ ở drawUi (lớp UI), đúng mặt bệ được chọn — không bị bục Z.FRONT che', () => {
  // Như bài học S2 (WO-15/r3): sao vẽ ở render() (lớp batch) bị bục
  // Z.FRONT che mất — kiểm bằng pixel trên render thật. Sao phải vẽ ở
  // drawUi (lớp UI, nổi trên mọi lớp cảnh). Test này fail nếu sao bị
  // dời lại render().
  const app = {
    param: (name) => (name === 'pedestal' ? 'pedestal-binhtay-ground' : ''),
    setLayers: () => {}, push: () => {}, input: createVirtualInput([]), audio: null,
  };
  const scene = createS4Scene(app);
  scene.enter(app, {});
  const calls = [];
  const ui = {
    rect: (x, y, w, h, c, a = 1) => { calls.push(['rect', x, y, w, h, c, a]); },
    px: (x, y, c, a = 1) => { calls.push(['px', x, y, c, a]); },
    bitmap: (bits, w, h, x, y, c, a = 1) => { calls.push(['bitmap', w, h, x, y, c, a]); },
  };
  scene.drawUi(ui, app);
  // Bệ Bình Tây mặt đất box (220,432,24,16); camera snap tại spawn
  // (camX 0, camY 210) nên sao ở mặt bệ: (221..227, 226..232).
  // HƯỚNG MỚI vòng 1: sao dời từ box_x + 9 (giữa hero, che 3 hàng torso
  // dưới) sang box_x + 1 (mép trái bệ, ngoài visual hero bắt đầu ở
  // box_x + 10) — sao vẫn đủ 3 nét trên mặt bệ, vẫn ở lớp UI.
  // (Lọc theo vùng bệ vì HUD cũng có rect vàng 0xffcd75 khác.)
  const star = calls.filter((c) => c[0] === 'rect' && c[5] === 0xffcd75
    && c[1] >= 220 && c[1] < 240 && c[2] >= 220 && c[2] < 235);
  assert.deepEqual(
    star.map((c) => c.slice(1, 5)),
    [[223, 226, 2, 2], [221, 228, 6, 2], [223, 230, 2, 2]],
    `sao vàng phải đủ 3 nét trên mặt bệ Bình Tây, thấy ${JSON.stringify(star)}`,
  );
});
