// @ts-check
// T12d — Level side-view S5 (Bến Nhà Rồng, cầu Móng, Nhà thờ Tân Định bonus),
// headless. Chạy: node --test tests/t12d.test.mjs
// Số trong test này là SỐ ĐÃ CHỐT / đo được, không bịa:
//   - Lưới 180x70 (tile 8px), mặt đất y528 (row 66), 3 tầng thềm
//     y496/464/432 cách nhau 32px <= clearance 39.25px (plan-S5.json,
//     số nhảy đo thật DECISIONS.md T3p: apex 43.25px, lên tầng 51px,
//     tầm xa chạy 80px).
//   - Kênh Bến Nghé x560..860 (300px, nhảy qua KHÔNG được ở mặt đất —
//     bắt buộc đi cầu Móng, SPEC §14 câu 8); rơi xuống kênh = ngất về
//     checkpoint (SPEC §14 câu 6).
//   - Bệ random: mỗi địa danh 1 ứng viên được chọn / lần load; chỉ bệ
//     được chọn mới có trigger stamp. Chỉ 1 id chính trong 12
//     MAIN_LANDMARKS (ben-nha-rong); 2 id bonus (cau-mong,
//     nha-tho-tan-dinh) KHÔNG tính vào chứng nhận /12.
//   - Quầy S5 (tọa độ PLAN): bún bò Huế mặt đất bờ phải x900.
//   - Checkpoint kèm layer (L0/L3/L0), lưu qua zones.save();
//     cp-s5-2 nằm TRÊN CẦU MÓNG (deck, layer 3) — respawn trên cầu.
//   - Env DAY (không blend — S5 là cảnh ngày, danh sách chuyển đêm
//     của SPEC §5 không gồm S5).
//   - Chó: createDog zone x1000..1250, mặt đất, KHÔNG nhảy (SPEC §14
//     câu 4 đã chốt) — thềm C1/C2/C3 là chỗ trốn tuyệt đối.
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
  s5Rows, S5_LANDMARKS, S5_BONUS, S5_ALL_LANDMARKS, pickPedestals, s5PedestalPickups,
  bakeS5Measured, S5_EMITTERS, createS5Scene,
} from '../src/scenes/s5-bennharong.js';
import { S5 } from '../recipes/landmarks.js';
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

test('T12d grid: 180x70, mặt đất row 66 (y528), trần + 2 tường biên đặc', () => {
  const rows = s5Rows();
  assert.equal(rows.length, 70);
  assert.ok(rows.every((r) => r.length === 180));
  assert.equal(groundTopRow(rows), 66);
  assert.ok(rows[0].split('').every((c) => c === '#'), 'trần đặc');
  assert.ok(rows.every((r) => r[0] === '#'), 'tường trái đặc');
  // Tường phải đặc trừ cổng rows 54..69 (y 432..560).
  for (let y = 0; y < 70; y++) {
    if (y >= S5.GATE.from && y <= S5.GATE.to) assert.notEqual(rows[y][179], '#', `cổng mở row ${y}`);
    else assert.equal(rows[y][179], '#', `tường phải đặc row ${y}`);
  }
});

test('T12d grid: kênh cols 70..107 hở, còn lại mặt đất đặc (trừ cột cổng x179)', () => {
  const rows = s5Rows();
  for (let y = 66; y < 70; y++) {
    for (let x = 0; x < 180; x++) {
      const inCanal = x >= S5.CANAL.x0 && x <= S5.CANAL.x1;
      const inGateCol = x === 179 && y >= S5.GATE.from && y <= S5.GATE.to;
      if (inCanal || inGateCol) assert.equal(rows[y][x], '.', `hở (${x},${y})`);
      else assert.equal(rows[y][x], '#', `mặt đất đặc (${x},${y})`);
    }
  }
});

test('T12d grid: 9 thềm + 2 bí mật đúng row/col plan, khớp box_px vẽ', () => {
  const rows = s5Rows();
  for (const l of [...S5.LEDGES, ...S5.SECRETS]) {
    for (let x = l.x0; x <= l.x1; x++) {
      assert.equal(rows[l.row][x], '-', `${l.id} thềm ở (${x},${l.row})`);
    }
    // box_px vẽ khớp lưới: x = col*8, w = (x1-x0+1)*8, y = row*8.
    assert.equal(l.box_px[0], l.x0 * 8, `${l.id} box x`);
    assert.equal(l.box_px[1], l.row * 8, `${l.id} box y`);
    assert.equal(l.box_px[2], (l.x1 - l.x0 + 1) * 8, `${l.id} box w`);
    // Deck dày 12px (cầu), thềm/bí mật dày 10px.
    assert.equal(l.box_px[3], l.id === 'bridge-mong' ? 12 : 10, `${l.id} box h`);
  }
});

test('T12d G6: 3 tầng chơi được (>=2 bắt buộc), tầng cao nhất 12 tile', () => {
  const rows = s5Rows();
  assert.equal(countTiers(rows), 3);
  assert.deepEqual(tierHeights(rows), [12, 8, 4]);
});

// ---- Cung nhảy (jumpArc, số đo thật T3p) ----

test('T12d jumpArc: mọi bậc thềm lên 32px <= clearance 39.25px', () => {
  const arc = jumpArc(FEEL, { vx: FEEL.RUN_MAX });
  assert.equal(Math.round(arc.apex * 100) / 100, 43.25, 'apex đo thật T3p');
  // Mỗi bậc lên 32px: apex 43.25 dư 11.25px.
  assert.ok(arc.apex > 32, 'apex cao hơn 1 bậc thềm 32px');
  assert.equal(S5.LEDGES.filter((l) => l.tier === 1).length, 3);
  assert.equal(S5.LEDGES.filter((l) => l.tier === 2).length, 3);
  assert.equal(S5.LEDGES.filter((l) => l.tier === 3).length, 3);
});

test('T12d jumpArc: chuỗi B1->B2->deck cầu Móng (mỗi bậc 32px)', () => {
  const arc = jumpArc(FEEL, { vx: FEEL.RUN_MAX });
  // B1 (đỉnh 496, body y480) -> B2 (đỉnh 464): lên 32px.
  const b2 = S5.LEDGES.find((l) => l.id === 'ledge-b2');
  assert.ok(arc.reaches(b2.box_px[0] - 500, b2.box_px[1] - 480, b2.box_px[2], b2.box_px[3], BODY_W, BODY_H),
    'B1 -> B2 (lên 32px)');
  // B2 (đỉnh 464, body y448) -> deck (đỉnh 432): lên 32px; deck bắt
  // đầu x520 (chồng lấn B2 x480..624) nên nhảy gần như thẳng lên.
  const deck = S5.LEDGES.find((l) => l.id === 'bridge-mong');
  assert.ok(arc.reaches(deck.box_px[0] - 528, deck.box_px[1] - 448, deck.box_px[2], deck.box_px[3], BODY_W, BODY_H),
    'B2 -> deck cầu Móng (lên 32px)');
  // Từ mặt đất KHÔNG với tới deck (cao 96px > apex 43.25).
  assert.equal(arc.reaches(deck.box_px[0] - 528, deck.box_px[1] - 512, deck.box_px[2], deck.box_px[3], BODY_W, BODY_H), false);
});

test('T12d jumpArc: 2 bí mật đều với tới được từ đúng điểm đứng + đi về được', () => {
  const arc = jumpArc(FEEL, { vx: FEEL.RUN_MAX });
  const arcLeft = jumpArc(FEEL, { vx: -FEEL.RUN_MAX });
  // secret-s5-1 (y496, x640..720, gầm cầu): RƠI từ deck (y432) xuống
  // là tới (không cần nhảy); ĐI VỀ: nhảy từ bí mật (body y480) lên
  // B2 (đỉnh 464, x480..624): lên 32px, khe ngang 16px (bí mật bắt
  // đầu x640, B2 kết thúc x624) — nhảy NGƯỢC CHIỀU từ mép trái bí mật.
  const s1 = S5.SECRETS[0];
  assert.ok(arcLeft.reaches(480 - 640, 464 - 480, 144, 10, BODY_W, BODY_H),
    'bí mật gầm cầu đi về được: nhảy lên B2 (32px, khe 16px)');
  // secret-s5-2 (y464, x1296..1400, sau Tân Định): nhảy ngang 60px từ
  // C2 (đỉnh 464, body y448) cùng cao độ, cất cánh x1232 (cuối C2).
  const s2 = S5.SECRETS[1];
  assert.ok(arc.reaches(s2.box_px[0] - 1232, s2.box_px[1] - 448, s2.box_px[2], s2.box_px[3], BODY_W, BODY_H),
    'bí mật 2 với tới được từ C2 (nhảy ngang 60px cùng cao độ)');
  // G7: 2 bí mật, >=1 ngoài đường chính (gầm cầu, sau Tân Định).
  assert.equal(S5.SECRETS.length, 2);
  assert.ok(s1.box_px[0] >= 600, 'bí mật 1 ngoài đường chính (gầm cầu)');
});

// ---- Bệ random + bonus ----

test('T12d pedestal random: mỗi địa danh đúng 2 ứng viên (1 mặt đất + 1 thềm cao/deck)', () => {
  for (const lm of S5_ALL_LANDMARKS) {
    const cands = S5.PEDESTALS.filter((p) => p.landmark === lm.id);
    assert.equal(cands.length, 2, lm.id);
    assert.equal(cands.filter((p) => p.layer === 0).length, 1, `${lm.id} có 1 bệ mặt đất`);
    assert.equal(cands.filter((p) => p.layer > 0).length, 1, `${lm.id} có 1 bệ thềm cao/deck`);
  }
  assert.equal(S5.PEDESTALS.length, 6);
  // Chỉ 1 id chính trong 12; 2 id bonus ngoài 12.
  assert.deepEqual(S5_LANDMARKS.map((l) => l.id), ['ben-nha-rong']);
  assert.deepEqual(S5_BONUS.map((l) => l.id).sort(), ['cau-mong', 'nha-tho-tan-dinh']);
});

test('T12d pedestal random: rng=0 chọn ứng viên đầu, rng~1 chọn ứng viên cuối', () => {
  const low = pickPedestals(() => 0);
  const high = pickPedestals(() => 0.999);
  for (const lm of S5_ALL_LANDMARKS) {
    const cands = S5.PEDESTALS.filter((p) => p.landmark === lm.id);
    assert.equal(low[lm.id].id, cands[0].id, `${lm.id} rng=0 -> ứng viên đầu`);
    assert.equal(high[lm.id].id, cands[cands.length - 1].id, `${lm.id} rng~1 -> ứng viên cuối`);
    assert.notEqual(low[lm.id].id, high[lm.id].id, `${lm.id} 2 ứng viên khác nhau`);
  }
});

test('T12d pedestal random: đúng 3 pickup (1/địa danh), bệ còn lại không trigger', () => {
  const pick = pickPedestals(() => 0);
  const pickups = s5PedestalPickups(pick);
  assert.equal(pickups.length, 3);
  assert.deepEqual(
    pickups.map((p) => p.id).sort(),
    S5_ALL_LANDMARKS.map((l) => l.id).sort(),
  );
  // Bệ không được chọn không có trong pickups.
  for (const p of S5.PEDESTALS) {
    const chosen = pick[p.landmark].id === p.id;
    const hasPickup = pickups.some((u) => u.pedestal === p.id);
    assert.equal(hasPickup, chosen, `${p.id} trigger iff được chọn`);
  }
});

test('T12d pedestal random: bệ cao/deck trigger theo box bệ (hero đứng trên thềm chạm được)', () => {
  const pick = pickPedestals(() => 0.999);
  const pickups = s5PedestalPickups(pick);
  // Bệ Nhà Rồng cao trên A2 (đỉnh 464): hero đứng A2, body y448..464;
  // zone y440..464 phải chồng body.
  const nr = pickups.find((p) => p.id === 'ben-nha-rong');
  assert.equal(nr.y, 440);
  assert.ok(nr.y <= 448 && nr.y + nr.h >= 464, 'zone bệ cao chồng body hero trên A2');
  // Bệ cầu Móng trên deck (đỉnh 432): hero đứng deck, body y416..432;
  // zone y408..432 chồng body.
  const cm = pickups.find((p) => p.id === 'cau-mong');
  assert.equal(cm.y, 408);
  assert.ok(cm.y <= 416 && cm.y + cm.h >= 432, 'zone bệ deck chồng body hero trên cầu');
  // Bệ Tân Định cao trên C2 (đỉnh 464): zone y440..464 chồng body 448..464.
  const td = pickups.find((p) => p.id === 'nha-tho-tan-dinh');
  assert.equal(td.y, 440);
  assert.ok(td.y <= 448 && td.y + td.h >= 464, 'zone bệ cao chồng body hero trên C2');
});

test('T12d bonus: stamp bonus KHÔNG tính vào chứng nhận /12', () => {
  // SPEC §3 + ARCH §1.3: cầu Móng + Tân Định là bonus, không tính
  // vào 12 stamp bắt buộc. mainStampCount chỉ đếm MAIN_LANDMARKS.
  const fakeStore = { data: { progress: { stamps: {} } } };
  fakeStore.data.progress.stamps['ben-nha-rong'] = 1;
  fakeStore.data.progress.stamps['cau-mong'] = 1;
  fakeStore.data.progress.stamps['nha-tho-tan-dinh'] = 1;
  assert.equal(mainStampCount(fakeStore), 1, 'đủ 3 dấu S5 nhưng chứng nhận /12 chỉ tăng 1');
  assert.equal(Object.keys(fakeStore.data.progress.stamps).length, 3, 'tổng dấu (kể bonus) vẫn là 3');
});

// ---- Quầy ăn + checkpoint ----

test('T12d stalls: 1 quầy S5 đúng món SPEC §4 (bún bò Huế, mặt đất bờ phải)', () => {
  assert.equal(S5.STALLS.length, 1);
  assert.deepEqual(S5.STALLS.map((s) => s.dish), ['bun-bo-hue']);
  for (const st of S5.STALLS) assert.ok(DISH_BY_ID[st.dish], `${st.dish} có trong 10 món`);
  const bb = S5.STALLS[0];
  assert.equal(bb.tier, 0);
  assert.equal(bb.baseY, 528, 'bún bò mặt đất bờ phải');
  assert.equal(bb.zone.x, 900, 'bún bò x900 (PLAN)');
  assert.equal(bb.zone.w, 70, 'bún bò rộng 70 (x900-970)');
  assert.ok(bb.zone.x >= 860, 'quầy bún bò ở bờ phải (sau cầu)');
});

test('T12d food-sync: recipes/food.js đồng bộ tọa độ với S5.STALLS', () => {
  // Như bài học S2 fixup r1 / T12b / T12c: food.js draft cũ SAI so với
  // PLAN — quầy ăn lệch khỏi chỗ vẽ. Khóa đồng bộ 2 chiều (x/baseY/tier/zone).
  // Status food.js giữ 'draft' (test T7 bắt S2-S5 draft chờ T12);
  // scene dùng S5.STALLS trực tiếp, không qua live list.
  for (const p of S5.STALLS) {
    const f = STALLS.find((s) => s.dish === p.dish && s.scene === 's5');
    assert.ok(f, `quay ${p.dish} có trong recipes/food.js`);
    assert.equal(f.x, p.x, `${p.dish} x`);
    assert.equal(f.baseY, p.baseY, `${p.dish} baseY`);
    assert.equal(f.tier, p.tier, `${p.dish} tier`);
    assert.deepEqual(f.zone, p.zone, `${p.dish} zone`);
    assert.equal(f.status, 'draft', 'status giữ draft chờ T12');
  }
});

test('T12d food: vào zone quầy bún bò + ăn 2.5s -> log food[bun-bo-hue]', () => {
  const store = createGameStore(sharedStorage());
  const zones = createGameTriggers(store, { spawn: { ...S5.SPAWN } }, { sceneId: 's5' });
  const session = createFoodSession(store, { auto: false });
  const bb = S5.STALLS[0];
  addFoodZone(zones, {
    id: bb.id, dish: bb.dish, x: bb.zone.x, y: bb.zone.y, w: bb.zone.w, h: bb.zone.h,
  });
  session.onTrigger('enter', {
    id: bb.id, x: bb.zone.x, y: bb.zone.y, w: bb.zone.w, h: bb.zone.h,
    data: { dish: bb.dish },
  });
  assert.equal(session.state, 'near');
  // Bấm E 1 lần rồi chạy đủ 150 tick (2.5s) + dư.
  for (let t = 0; t < 160; t++) session.update(1 / 60, fakeInput(t === 0));
  assert.equal(session.state, 'done');
  assert.equal(session.takeAte(), 'bun-bo-hue');
  assert.ok(store.data.progress.food['bun-bo-hue'], 'food[bun-bo-hue] đã log');
});

test('T12d checkpoints: 3 checkpoint kèm layer L0/L3/L0, lưu qua zones.save()', () => {
  assert.deepEqual(S5.CHECKPOINTS.map((c) => c.layer), [0, 3, 0]);
  const storage = sharedStorage();
  const store = createGameStore(storage);
  const zones = createGameTriggers(store, {
    spawn: { ...S5.SPAWN },
    checkpoints: S5.CHECKPOINTS.map((c) => ({ ...c })),
  }, { sceneId: 's5' });
  // Giả hero chạm checkpoint 2 (TRÊN CẦU MÓNG, deck y432): body chồng zone cp-s5-2.
  const cp2 = S5.CHECKPOINTS[1];
  let fired = null;
  zones.update(
    { x: cp2.x + 2, y: cp2.y + 10, w: 8, h: 16, vx: 0, vy: 0 },
    (type, z) => { if (type === 'checkpoint') fired = z; },
  );
  assert.ok(fired, 'checkpoint 2 bắn khi hero chạm zone');
  assert.ok(recordCheckpoint(store, zones, 's5'), 'recordCheckpoint ghi được');
  assert.equal(store.data.checkpoint.id, 'cp-s5-2');
  assert.equal(store.data.checkpoint.layer, 3, 'checkpoint trên cầu lưu layer 3');
  assert.equal(store.data.checkpoint.scene, 's5');
  // Respawn đúng checkpoint đã lưu (kể cả trên cầu).
  const spawn = checkpointSpawn(store, 's5', S5.SPAWN);
  assert.equal(spawn.layer, 3);
  assert.ok(spawn.y >= cp2.y && spawn.y <= cp2.y + cp2.h, 'respawn trong zone checkpoint 2');
});

// ---- Env DAY + chó ----

test('T12d env DAY: dark 0, cùng palette saigon, scene inspect env=day', () => {
  const day = buildSceneEnv(STACK, 'day');
  const night = buildSceneEnv(STACK, 'night');
  assert.equal(day.palette, 'saigon');
  assert.equal(day.dark, 0, 'DAY dark 0 — S5 là cảnh ngày, không blend hoàng hôn');
  assert.ok(day.dark < night.dark);
  const app = {
    param: () => '', setLayers: () => {}, push: () => {}, input: createVirtualInput([]), audio: null,
  };
  const scene = createS5Scene(app);
  scene.enter(app, {});
  assert.equal(scene.inspect().env, 'day');
});

test('T12d dog: 1 chó zone hẻm bờ phải, chân luôn ở mặt đất (KHÔNG nhảy)', () => {
  // SPEC §14 câu 4 đã chốt: chó KHÔNG nhảy, chỉ chạy mặt đất.
  assert.equal(DOG.CHASE_RADIUS, 80);
  assert.equal(DOG.SPEED_MULT, 0.9);
  const vi = createVirtualInput(['left', 'right', 'up', 'down', 'jump', 'pause', 'interact', 'confirm', 'cancel']);
  const app = {
    param: () => '', setLayers: () => {}, push: () => {}, input: vi, audio: null,
  };
  const scene = createS5Scene(app);
  scene.enter(app, {});
  const s0 = scene.inspect();
  assert.equal(s0.dogs, 1, 'S5 có đúng 1 chó');
  assert.equal(s0.dogY, 528, 'chân chó ở mặt đất 528 lúc vào scene');
  // Đi phải 600 tick qua vùng chó: chó có thể đuổi/cắn (ngất -> về
  // checkpoint) nhưng chân chó KHÔNG BAO GIỜ rời mặt đất.
  const DT = 1 / 60;
  for (let t = 0; t < 600; t++) {
    vi.set('right', true);
    vi.set('jump', false);
    vi.update();
    scene.update(DT, app);
    const s = scene.inspect();
    assert.equal(s.dogY, 528, `chân chó vẫn ở mặt đất sau ${t} tick (dogY=${s.dogY})`);
  }
});

// ---- G6-G10 đếm được + bake ----

test('T12d G9: 4 loại enemy/hazard (xe, trộm, chó, kênh)', () => {
  assert.equal(S5.ENEMIES.length, 4);
  assert.deepEqual(
    S5.ENEMIES.map((e) => e.type).sort(),
    ['cho', 'kenh-ben-nghe', 'trom', 'xe-may-o-to'],
  );
});

test('T12d G8: risk/reward có cả đường tắt cầu Móng + đường an toàn mặt đất bờ trái', () => {
  // Đường tắt: 9 ledge nối A->B->deck->C trên cao, tránh chó + kênh.
  assert.equal(S5.LEDGES.length, 9);
  // Kênh rộng 300px >> tầm xa chạy 80px: KHÔNG nhảy qua được ở mặt đất,
  // bắt buộc đi cầu Móng.
  assert.equal(S5.CANAL.box_px[2], 300);
  assert.ok(300 > 80, 'kênh 300px > tầm xa chạy 80px');
  // Bệ Tân Định cao + bí mật gầm cầu chỉ lấy được bằng nhảy (risk).
  assert.equal(S5.PEDESTALS.filter((p) => p.layer > 0).length, 3, '3 bệ trên cao/deck');
});

test('T12d bake: hoàn thành (số ms đo bằng node-run riêng)', () => {
  const r = bakeS5Measured();
  assert.equal(r.screens, 3);
  // Smoke bound, KHÔNG phải gate (như S2 fixup r1 WO-9/WO-12):
  // metric đã thống nhất (engine stats.msPerScreen); bound <1500 chỉ
  // bắt blowup kiểu formRelief vô tình (tăng 5x). Gate TASKS
  // <250 ms/screen đo bằng node-run độc lập.
  assert.ok(r.perScreen < 1500, `bake smoke ${r.perScreen.toFixed(1)}ms/screen`);
  // S5 DAY không có emitter (cửa sổ không cần sáng ban ngày).
  assert.equal(S5_EMITTERS.length, 0, 'S5 DAY không có emitter');
});

test('T12d tuyến: leo A1->A2 (đóng Nhà Rồng cao) -> A3 -> B1->B2->deck (đóng cầu Móng) -> C1->C2 (đóng Tân Định cao) -> C3 -> cổng S6', () => {
  // Tuyến ĐƯỜNG CAO qua kênh (đúng thiết kế risk/reward plan-S5: chuỗi
  // B1->B2->deck tránh kênh hoàn toàn, qua checkpoint-2 trên cầu):
  //   mặt đất -> nhảy lên A1 (x96..240) -> A2 (x192..336, đóng Nhà
  //   Rồng cao) -> A3 (x288..432) -> nhảy phải-xuống B2 (x480..624;
  //   nếu hụt thì đáp B1 rồi nhảy tiếp) -> deck (x520..904, đóng cầu
  //   Móng, chạm cp2) -> rơi xuống mặt đất bờ phải -> nhảy lên C1
  //   (x1000..1144) -> C2 (x1096..1240, đóng Tân Định cao) -> C3
  //   (x1192..1336) -> rơi xuống mặt đất ở x1336 -> cổng S6 (x>=1410).
  //   Né xe: xe cùng hướng, nhanh hơn hero (tới 180 vs 120 px/s) —
  //   khi xe trong 48px mà hero đang đứng mặt đất thì nhảy qua xe
  //   (cơ chế đã thiết kế: JUMP_OVER_MARGIN, xe cao 12-20px < apex
  //   43.25px; inspect() lộ vehiclesX cho test).
  //   Tuyến mặt đất xuyên kênh KHÔNG đi ở đây: kênh rộng 300px,
  //   không nhảy qua được — bắt buộc đi cầu.
  //   Giằng co với trộm được mash xen kẽ trái/phải; ngất (xe tông /
  //   rơi kênh) được chịu đựng — hero về checkpoint rồi đi lại tuyến.
  // Ép pick rng 0.99: cả 3 bệ cao/deck được chọn (ứng viên cuối mỗi địa danh).
  const realRandom = Math.random;
  Math.random = () => 0.99;
  try {
    const vi = createVirtualInput(['left', 'right', 'up', 'down', 'jump', 'pause', 'interact', 'confirm', 'cancel']);
    const app = {
      param: () => '', setLayers: () => {}, push: () => {}, input: vi, audio: null,
    };
    const scene = createS5Scene(app);
    scene.enter(app, {});
    const s0 = scene.inspect();
    assert.deepEqual(s0.pedestals, {
      'ben-nha-rong': 'pedestal-nharong-high',
      'cau-mong': 'pedestal-caumong-deck',
      'nha-tho-tan-dinh': 'pedestal-tandinh-high',
    }, 'rng 0.99 chọn cả 3 bệ cao/deck');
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
        // trước x150 (trộm kẹp zone 150..350).
        assert.ok(s.x >= 140, `giằng co mở sớm ở x=${s.x} — trộm mò về màn đầu`);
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
        //   A1: mặt đất (y512) x64..78; A2: trên A1 (y480) x200..214;
        //   A3: trên A2 (y448) x300..314; B2: trên A3 (y416) x404..420
        //   (nhảy phải-xuống 32px qua khe 48px, đáp B2; nếu hụt thì
        //   đáp B1 rồi nhảy tiếp); B1: mặt đất x470..510 (sau khi rơi
        //   từ A3 xuống đất ở ~x487); B2: trên B1 (y480) x488..502;
        //   deck: trên B2 (y448) x528..542; C1: mặt đất x968..982;
        //   C2: trên C1 (y480) x1104..1118; C3: trên C2 (y448)
        //   x1200..1214.
        //   Né xe: xe trong 48px mà hero đứng mặt đất -> nhảy qua xe.
        // Giữ nhảy 25 tick để đủ cao (hold/tap 2.39x).
        if (jumpHold <= 0 && s.grounded) {
          const onGround = s.y >= 512;
          const onT1 = s.y >= 480 && s.y < 512;
          const onT2 = s.y >= 448 && s.y < 480;
          const onT3 = s.y >= 416 && s.y < 448;
          const vehicleNear = onGround && (s.vehiclesX ?? [])
            .some((vx) => Math.abs(vx - s.x) < 48);
          if ((onGround && s.x >= 64 && s.x <= 78)
            || (onT1 && s.x >= 200 && s.x <= 214)
            || (onT2 && s.x >= 300 && s.x <= 314)
            || (onT3 && s.x >= 404 && s.x <= 420)
            || (onGround && s.x >= 470 && s.x <= 510)
            || (onT1 && s.x >= 488 && s.x <= 502)
            || (onT2 && s.x >= 528 && s.x <= 542)
            || (onGround && s.x >= 968 && s.x <= 982)
            || (onT1 && s.x >= 1104 && s.x <= 1118)
            || (onT2 && s.x >= 1200 && s.x <= 1214)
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
      if (s.exited === 'gate-s6' || s.x >= 1410) reached = true;
    }
    const s = scene.inspect();
    assert.ok(reached, `phải tới được cổng S6 (maxX=${maxX}, faints=${faints})`);
    assert.ok(s.stampsList.includes('ben-nha-rong'),
      `đóng dấu ở bệ Nhà Rồng cao phải cho ben-nha-rong, thấy ${JSON.stringify(s.stampsList)}`);
    assert.ok(s.stampsList.includes('cau-mong'),
      `đóng dấu ở bệ cầu Móng phải cho cau-mong, thấy ${JSON.stringify(s.stampsList)}`);
    assert.ok(s.stampsList.includes('nha-tho-tan-dinh'),
      `đóng dấu ở bệ Tân Định cao phải cho nha-tho-tan-dinh, thấy ${JSON.stringify(s.stampsList)}`);
    // Chứng nhận /12 chỉ tăng 1 (Nhà Rồng); 2 bonus không tính.
    assert.equal(s.mainStamps, 1, `chứng nhận /12 chỉ tăng 1 (Nhà Rồng), thấy ${s.mainStamps}`);
    assert.equal(s.stamps, 3, 'tổng dấu (kể bonus) là 3');
    assert.deepEqual(s.bonusList.sort(), ['cau-mong', 'nha-tho-tan-dinh']);
  } finally {
    Math.random = realRandom;
  }
});

test('T12d sao vàng: vẽ ở drawUi (lớp UI), đúng mặt bệ được chọn — không bị bục Z.FRONT che', () => {
  // Như bài học S2 (WO-15/r3): sao vẽ ở render() (lớp batch) bị bục
  // Z.FRONT che mất — kiểm bằng pixel trên render thật. Sao phải vẽ ở
  // drawUi (lớp UI, nổi trên mọi lớp cảnh). Test này fail nếu sao bị
  // dời lại render().
  const app = {
    param: (name) => (name === 'pedestal' ? 'pedestal-nharong-ground' : ''),
    setLayers: () => {}, push: () => {}, input: createVirtualInput([]), audio: null,
  };
  const scene = createS5Scene(app);
  scene.enter(app, {});
  const calls = [];
  const ui = {
    rect: (x, y, w, h, c, a = 1) => { calls.push(['rect', x, y, w, h, c, a]); },
    px: (x, y, c, a = 1) => { calls.push(['px', x, y, c, a]); },
    bitmap: (bits, w, h, x, y, c, a = 1) => { calls.push(['bitmap', w, h, x, y, c, a]); },
  };
  scene.drawUi(ui, app);
  // Bệ Nhà Rồng mặt đất box (220,512,24,16); camera snap tại spawn
  // (camX 0, camY 290) nên sao ở mặt bệ: (221..227, 226..232).
  // Sao ở mép trái bệ (box_x + 1) — ngoài visual hero (bắt đầu ở
  // box_x + 10) — vẫn đủ 3 nét trên mặt bệ, vẫn ở lớp UI.
  // (Lọc theo vùng bệ vì HUD cũng có rect vàng 0xffcd75 khác.)
  const star = calls.filter((c) => c[0] === 'rect' && c[5] === 0xffcd75
    && c[1] >= 220 && c[1] < 240 && c[2] >= 220 && c[2] < 235);
  assert.deepEqual(
    star.map((c) => c.slice(1, 5)),
    [[223, 226, 2, 2], [221, 228, 6, 2], [223, 230, 2, 2]],
    `sao vàng phải đủ 3 nét trên mặt bệ Nhà Rồng, thấy ${JSON.stringify(star)}`,
  );
});
