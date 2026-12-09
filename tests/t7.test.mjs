// @ts-check
// T7 — 10 quầy ăn trên thềm nhiều tầng (ui, headless + kiểm cung nhảy).
// Chạy: node --test tests/t7.test.mjs
// Số trong test này là SỐ ĐÃ CHỐT / đo được, không bịa:
//   - 10 món (SPEC §4), 11 quầy (ARCH §2.3) — cà phê là 1 món, 2 quầy
//     (S1 cà phê bệt + S7 cà phê sữa đá), xem DECISIONS.md mục T7.
//   - Ăn 2.5s = 150 tick @60fps (SPEC: 2-3s); hơi nóng 7 hạt/s khi đứng
//     gần, 10 hạt/s lúc ăn (SPEC: 5-10 hạt/s).
//   - Cung nhảy T3p: apex 43.25px, land 80px (đo thật, DECISIONS.md T3p).
//   - Quầy S2-S5 là draft (scene chưa tồn tại, chờ T12a-d) — test chỉ
//     kiểm dữ liệu draft đầy đủ, KHÔNG claim zone đã đặt trong scene.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PixelBuf, setFrame, jumpArc } from '../engine/pixelcore.js';
import { createGameStore } from '../src/save.js';
import {
  createGameTriggers, addFoodZone, createFoodSession, eatFood, foodCount,
} from '../src/triggers.js';
import { FEEL, BODY_W, BODY_H } from '../src/platformer.js';
import { s6Rows } from '../src/scenes/s6-buivien.js';
import { s7Rows } from '../src/scenes/s7-demsaigon.js';
import {
  DISHES, DISH_BY_ID, STALLS, STALL_BY_ID, stallsForScene, liveStallsForScene,
  paintStall, potPos, FOOD_EAT_TICKS, STEAM_NEAR_PER_SEC, STEAM_EAT_PER_SEC,
} from '../recipes/food.js';
import { HeroActor } from '../src/hero.js';
import { defaultLook } from '../recipes/hero.js';

setFrame(480, 270);

/** Storage dùng chung cho 2 store (giả lập localStorage qua reload). */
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
/** Zone trigger giả (kind 'zone' của engine: enter/exit qua onTrigger). */
function zoneEvent(session, stall, type) {
  session.onTrigger(type, {
    id: stall.id, x: stall.zone.x, y: stall.zone.y, w: stall.zone.w, h: stall.zone.h,
    data: { dish: stall.dish },
  });
}

test('T7 dishes: đủ 10 món SPEC §4, id duy nhất, tên không rỗng', () => {
  assert.equal(DISHES.length, 10);
  assert.equal(new Set(DISHES.map((d) => d.id)).size, 10);
  for (const d of DISHES) {
    assert.ok(d.name.length >= 3, d.id);
    assert.equal(DISH_BY_ID[d.id], d);
  }
});

test('T7 stalls: 11 quầy đúng phân bổ ARCH §2.3 (S1:2 S2:2 S3:1 S4:2 S5:1 S6:2 S7:1)', () => {
  assert.equal(STALLS.length, 11);
  const perScene = {};
  for (const s of STALLS) {
    perScene[s.scene] = (perScene[s.scene] ?? 0) + 1;
    assert.ok(DISH_BY_ID[s.dish], `${s.id} dish ${s.dish} phải có trong 10 món`);
  }
  assert.deepEqual(perScene, { s1: 2, s2: 2, s3: 1, s4: 2, s5: 1, s6: 2, s7: 1 });
  // Cà phê là 1 món, 2 quầy (S1 bệt + S7 sữa đá); 9 món còn lại mỗi món 1 quầy.
  const byDish = {};
  for (const s of STALLS) byDish[s.dish] = (byDish[s.dish] ?? 0) + 1;
  assert.equal(byDish['ca-phe'], 2);
  for (const d of DISHES) {
    if (d.id !== 'ca-phe') assert.equal(byDish[d.id], 1, d.id);
  }
  assert.equal(Object.keys(byDish).length, 10);
  // Quầy live chỉ ở scene đã tồn tại (S1/S6/S7); quầy S2-S5 là draft chờ T12.
  assert.deepEqual(liveStallsForScene('s1').map((s) => s.id), ['quay-banh-mi', 'quay-ca-phe-bet']);
  assert.deepEqual(liveStallsForScene('s6').map((s) => s.id), ['quay-oc-vinh-khanh', 'quay-banh-trang-nuong']);
  assert.deepEqual(liveStallsForScene('s7').map((s) => s.id), ['quay-ca-phe-sua-da']);
  assert.equal(stallsForScene('s2').every((s) => s.status === 'draft'), true);
  assert.equal(stallsForScene('s3').every((s) => s.status === 'draft'), true);
  assert.equal(stallsForScene('s4').every((s) => s.status === 'draft'), true);
  assert.equal(stallsForScene('s5').every((s) => s.status === 'draft'), true);
  assert.equal(STALL_BY_ID['quay-banh-mi'].dish, 'banh-mi');
});

test('T7 stalls: mỗi quầy nhìn khác nhau ở 1x (ghế + bếp + màu món + bạt)', () => {
  const sigs = new Set();
  for (const s of STALLS) {
    const sig = [s.art.chair, s.art.stove, s.art.dishColor, ...s.art.canopy].join('|');
    assert.ok(!sigs.has(sig), `${s.id} trùng chữ ký visual với quầy khác`);
    sigs.add(sig);
  }
  assert.equal(sigs.size, 11);
});

test('T7 paintStall: mỗi quầy vẽ được ≥40px, ≥4 màu riêng trên PixelBuf', () => {
  for (const s of STALLS) {
    const pb = new PixelBuf(120, 80);
    // Vẽ quầy vào góc (0,0): baseY 70 để toàn bộ quầy nằm trong buf.
    paintStall(pb, { ...s, x: 10, baseY: 70 });
    const colors = new Set();
    let painted = 0;
    for (let y = 0; y < 80; y++) {
      for (let x = 0; x < 120; x++) {
        const c = pb.colorAt(x, y);
        if (c !== 0) { painted++; colors.add(c); }
      }
    }
    assert.ok(painted >= 40, `${s.id} chỉ vẽ ${painted}px`);
    assert.ok(colors.size >= 4, `${s.id} chỉ ${colors.size} màu`);
    assert.ok(colors.has(s.art.dishColor), `${s.id} thiếu màu món riêng`);
  }
});

test('T7 zones live: trong bounds scene, S1 zone chạm dải hero đi (y 200..216)', () => {
  for (const s of liveStallsForScene('s1')) {
    assert.ok(s.zone.x >= 0 && s.zone.x + s.zone.w <= 1200, s.id);
    assert.ok(s.zone.y < 216 && s.zone.y + s.zone.h > 200,
      `${s.id} zone y ${s.zone.y}..${s.zone.y + s.zone.h} không chạm dải đi S1`);
  }
  for (const s of [...liveStallsForScene('s6'), ...liveStallsForScene('s7')]) {
    assert.ok(s.zone.x >= 0 && s.zone.x + s.zone.w <= 960, s.id);
    assert.ok(s.zone.y >= 0 && s.zone.y + s.zone.h <= 480, s.id);
  }
});

test('T7 quầy tầng cao đứng trên thềm one-way thật (đối chiếu lưới S6/S7)', () => {
  const onTier = (rows, stall) => {
    const row = Math.floor(stall.baseY / 8);
    const c0 = Math.floor(stall.x / 8), c1 = Math.floor((stall.x + 47) / 8);
    for (let c = c0; c <= c1; c++) assert.equal(rows[row][c], '-', `${stall.id} col ${c} row ${row} không phải thềm`);
  };
  onTier(s6Rows(), STALL_BY_ID['quay-banh-trang-nuong']); // thềm 2 S6, row 48 (T13)
  onTier(s7Rows(), STALL_BY_ID['quay-ca-phe-sua-da']); // thềm 1 S7, row 52 (T13)
});

test('T7 jumpArc: quầy tầng cao với tới được (apex 43.25px, T3p)', () => {
  const arc = jumpArc(FEEL, { vx: FEEL.RUN_MAX });
  assert.equal(Math.round(arc.apex * 100) / 100, 43.25);
  // S6 bánh tráng nướng (thềm 2, zone y 360..384, T13): nhảy từ thềm 1
  // (feet 416 -> body y 400), cất cánh sát mép phải thềm 1 (body x 252..256).
  const s6 = STALL_BY_ID['quay-banh-trang-nuong'];
  assert.ok(arc.reaches(s6.zone.x - 256, s6.zone.y - 400, s6.zone.w, s6.zone.h, BODY_W, BODY_H),
    'thềm 2 S6 phải với tới từ thềm 1 (cất cánh x 256)');
  assert.equal(arc.tickAt(s6.zone.x - 256, s6.zone.y - 400, s6.zone.w, s6.zone.h, BODY_W, BODY_H), 25);
  // Từ mặt đất KHÔNG với tới thềm 2 (cao 64px > apex) — phải leo qua thềm 1.
  assert.equal(arc.reaches(s6.zone.x - 200, s6.zone.y - 432, s6.zone.w, s6.zone.h, BODY_W, BODY_H), false);
  // S7 cà phê sữa đá (thềm 1, zone y 392..416, T13): nhảy từ mặt đất (feet
  // 448 -> body y 432), cất cánh x 160..212 đều tới.
  const s7 = STALL_BY_ID['quay-ca-phe-sua-da'];
  for (const tx of [160, 180, 200, 212]) {
    assert.ok(arc.reaches(s7.zone.x - tx, s7.zone.y - 432, s7.zone.w, s7.zone.h, BODY_W, BODY_H),
      `thềm 1 S7 phải với tới từ mặt đất (cất cánh x ${tx})`);
  }
});

test('T7 session: vào zone -> E -> ăn 150 tick -> log món, reload vẫn còn', () => {
  const storage = sharedStorage();
  const store = createGameStore(storage);
  const session = createFoodSession(store);
  const stall = STALL_BY_ID['quay-banh-mi'];
  assert.equal(session.state, 'idle');
  zoneEvent(session, stall, 'enter');
  assert.equal(session.state, 'near');
  assert.equal(session.dish, 'banh-mi');
  assert.equal(session.dishName, 'BÁNH MÌ');
  // Chưa bấm E: 60 tick vẫn chưa ăn.
  for (let i = 0; i < 60; i++) session.update(1 / 60, fakeInput(false));
  assert.equal(session.state, 'near');
  assert.equal(foodCount(store), 0);
  // Bấm E: bắt đầu ăn; 149 tick chưa xong, tick 150 xong.
  session.update(1 / 60, fakeInput(true));
  assert.equal(session.state, 'eating');
  for (let i = 0; i < 149; i++) session.update(1 / 60, fakeInput(false));
  assert.equal(session.state, 'eating');
  assert.equal(session.progress01, 149 / FOOD_EAT_TICKS);
  session.update(1 / 60, fakeInput(false));
  assert.equal(session.state, 'done');
  assert.equal(session.takeAte(), 'banh-mi');
  assert.equal(foodCount(store), 1);
  assert.ok(store.data.progress.food['banh-mi']);
  // Reload: store mới cùng storage + load() tường minh vẫn thấy món đã ăn.
  const store2 = createGameStore(storage);
  store2.load();
  assert.ok(store2.data.progress.food['banh-mi']);
  assert.equal(foodCount(store2), 1);
  // Vào lại zone món đã ăn: chỉ hiện [XONG], không ăn lại.
  const session2 = createFoodSession(store2);
  zoneEvent(session2, stall, 'enter');
  assert.equal(session2.state, 'done');
  session2.update(1 / 60, fakeInput(true));
  assert.equal(session2.state, 'done');
  assert.equal(eatFood(store2, 'banh-mi'), false);
});

test('T7 session: rời zone giữa chừng hủy lượt ăn (progress về 0)', () => {
  const store = createGameStore(null);
  const session = createFoodSession(store);
  const stall = STALL_BY_ID['quay-oc-vinh-khanh'];
  zoneEvent(session, stall, 'enter');
  session.update(1 / 60, fakeInput(true));
  assert.equal(session.state, 'eating');
  for (let i = 0; i < 60; i++) session.update(1 / 60, fakeInput(false));
  assert.ok(session.progress01 > 0);
  zoneEvent(session, stall, 'exit');
  assert.equal(session.state, 'idle');
  assert.equal(session.progress01, 0);
  assert.equal(foodCount(store), 0);
  // Vào lại: ăn lại từ đầu được.
  zoneEvent(session, stall, 'enter');
  assert.equal(session.state, 'near');
});

test('T7 steam: 7 hạt/s khi đứng gần, 10 hạt/s lúc ăn (SPEC 5-10 hạt/s)', () => {
  const store = createGameStore(null);
  const stall = STALL_BY_ID['quay-banh-mi'];
  const near = createFoodSession(store);
  zoneEvent(near, stall, 'enter');
  for (let i = 0; i < 60; i++) near.update(1 / 60, fakeInput(false));
  assert.ok(near.spawnedTotal >= 6 && near.spawnedTotal <= 8,
    `đứng gần 60 tick sinh ${near.spawnedTotal} hạt, kỳ vọng ~7`);
  assert.ok(near.steamCount > 0, 'phải có hạt hơi nóng đang bay');
  // Hơi nóng bay lên từ nồi của quầy.
  const p = potPos(stall);
  assert.deepEqual(p, { x: stall.x + stall.pot.dx, y: stall.baseY + stall.pot.dy });
  const eating = createFoodSession(store);
  zoneEvent(eating, stall, 'enter');
  eating.update(1 / 60, fakeInput(true));
  for (let i = 0; i < 60; i++) eating.update(1 / 60, fakeInput(false));
  assert.ok(eating.spawnedTotal >= 9 && eating.spawnedTotal <= 11,
    `đang ăn 60 tick sinh ${eating.spawnedTotal} hạt, kỳ vọng ~10`);
});

test('T7 session: 2 quầy cà phê cùng log 1 món ca-phe (không đếm 2 món)', () => {
  const store = createGameStore(null);
  const s1 = createFoodSession(store);
  zoneEvent(s1, STALL_BY_ID['quay-ca-phe-bet'], 'enter');
  assert.equal(s1.dish, 'ca-phe');
  assert.equal(eatFood(store, 'ca-phe'), true);
  assert.equal(foodCount(store), 1);
  // Quầy cà phê S7 sau đó: món đã ăn, vào zone chỉ [XONG].
  const s2 = createFoodSession(store);
  zoneEvent(s2, STALL_BY_ID['quay-ca-phe-sua-da'], 'enter');
  assert.equal(s2.state, 'done');
  assert.equal(s2.dish, 'ca-phe');
});

test('T7 zones: addFoodZone gắn đúng dish vào trigger, enter/exit qua engine', () => {
  const store = createGameStore(null);
  const zones = createGameTriggers(store, { spawn: { x: 0, y: 0 } }, { sceneId: 's6' });
  const stall = STALL_BY_ID['quay-banh-trang-nuong'];
  addFoodZone(zones, {
    id: stall.id, dish: stall.dish, x: stall.zone.x, y: stall.zone.y, w: stall.zone.w, h: stall.zone.h,
  });
  const z = zones.get(stall.id);
  assert.equal(z.kind, 'zone');
  assert.equal(z.data.dish, 'banh-trang-nuong');
  const seen = [];
  const body = { x: stall.zone.x + 10, y: stall.zone.y + 5, w: 8, h: 16 };
  zones.update(body, (type, zz) => seen.push(`${type}:${zz.id}`));
  assert.deepEqual(seen, [`enter:${stall.id}`]);
  zones.update({ x: 0, y: 0, w: 8, h: 16 }, (type, zz) => seen.push(`${type}:${zz.id}`));
  assert.deepEqual(seen, [`enter:${stall.id}`, `exit:${stall.id}`]);
});

test('T7 sit pose: HeroActor ngồi ăn — chân sit, 2 tay đưa lên trước miệng', () => {
  const a = new HeroActor(defaultLook('dung'));
  a.setMode('sit', 'E');
  assert.equal(a.mode, 'sit');
  const pose = a.rig.R.pose;
  assert.equal(pose.legs, 'sit');
  const shV = a.rig.R.dims.shV;
  assert.ok(pose.hands[1] > shV, `tay gần phải đưa lên trên vai (hands[1] ${pose.hands[1]} > shV ${shV})`);
  assert.ok(pose.hands[3] > shV, `tay xa phải đưa lên trên vai (hands[3] ${pose.hands[3]} > shV ${shV})`);
  // Ngồi thấp hơn đứng: bounds khi ngồi ngắn hơn khi đứng.
  const sitH = a.bounds().h;
  a.setMode('idle', 'E');
  const idleH = a.bounds().h;
  assert.ok(sitH < idleH, `ngồi h ${sitH} phải thấp hơn đứng h ${idleH}`);
  // updateSit giữ pose ngồi + thở; lái platformer trở lại thì hết ngồi.
  a.setMode('sit', 'E');
  a.updateSit(1 / 60);
  assert.equal(a.mode, 'sit');
  assert.equal(a.rig.R.pose.legs, 'sit');
  a.updateFromPlatformer(1 / 60, { x: 100, y: 200, vx: 0, vy: 0, facing: 1, grounded: true });
  assert.notEqual(a.mode, 'sit');
});
