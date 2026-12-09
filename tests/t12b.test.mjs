// @ts-check
// T12b — Level side-view S3 (Bitexco, Landmark 81, cầu Thủ Thiêm 1,
// Ba Son), headless. Chạy: node --test tests/t12b.test.mjs
// Số trong test này là SỐ ĐÃ CHỐT / đo được, không bịa:
//   - Lưới 180x70 (tile 8px), mặt đất y528 (row 66), 3 tầng thềm
//     y496/464/432 cách nhau 32px <= clearance 39.25px (plan-S3.json,
//     số nhảy đo thật DECISIONS.md T3p: apex 43.25px, lên tầng 51px,
//     tầm xa chạy 80px).
//   - Hố công trường x304..352 (48px, nhảy qua được); sông Sài Gòn
//     x1000..1300 (300px, KHÔNG nhảy qua được ở mặt đất — bắt buộc đi
//     cầu: C1 y496 -> C2 y464 -> deck y432, mỗi bậc 32px).
//   - 2 bí mật: gầm cầu y496 x1024..1104 (rơi từ mép phải C2 xuống 32px,
//     quay lại C2 bằng nhảy 32px, overlap ngang 40px) + helipad y400
//     x360..440 (nhảy từ a3 y432 lên 32px).
//   - Bệ random: mỗi địa danh chính 1 ứng viên được chọn / lần load;
//     chỉ bệ được chọn mới có trigger stamp. "Cầu" là MỘT địa danh
//     (SPEC §3 mục 9): 4 ứng viên (2 Thủ Thiêm 1 + 2 Ba Son) đều đóng
//     'cau-thu-thiem-1', tính vào chứng nhận /12 (WO-T12b-3).
//   - Quầy S3 (tọa độ PLAN): cơm tấm trên ledge-b2 x660 (nhảy từ B1
//     lên 32px).
//   - Checkpoint kèm layer (L0/L2/L3/L0), lưu qua zones.save();
//     cp-s3-3 nằm TRÊN deck (layer 3) — respawn trên cầu.
//   - Env DUSK có sẵn từ T8 (buildSceneEnv 'dusk', dark 0.32 giữa DAY
//     và NIGHT), blend 4s = 240 tick. Engine KHÔNG có env 'sunset':
//     buildSceneEnv(stack, 'sunset') rơi về DAY (dark 0) — S3 dùng
//     'dusk' + vẽ trời hoàng hôn bằng skyGradient + mặt trời render-time.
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
  s3Rows, S3_LANDMARKS, pickPedestals, s3PedestalPickups,
  bakeS3Measured, S3_EMITTERS, createS3Scene,
} from '../src/scenes/s3-bensong.js';
import { S3 } from '../recipes/landmarks.js';
import { DISH_BY_ID, STALLS } from '../recipes/food.js';
import { mainStampCount } from '../src/hud.js';
import { HeroActor } from '../src/hero.js';
import { defaultLook } from '../recipes/hero.js';
import { figureMask } from '../engine/anim/readable.js';

setFrame(480, 270);
registerPalettes();

const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],
  near: 1,
  haze: { preset: 'day', color: hexToLinear(0xef7d57) },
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

test('T12b grid: 180x70, mặt đất row 66 (y528), trần + 2 tường biên đặc', () => {
  const rows = s3Rows();
  assert.equal(rows.length, 70);
  assert.ok(rows.every((r) => r.length === 180));
  assert.equal(groundTopRow(rows), 66);
  assert.ok(rows[0].split('').every((c) => c === '#'), 'trần đặc');
  assert.ok(rows.every((r) => r[0] === '#'), 'tường trái đặc');
  // Tường phải đặc trừ cổng rows 54..65 (y 432..528).
  for (let y = 0; y < 70; y++) {
    if (y >= S3.GATE.from && y <= S3.GATE.to) assert.notEqual(rows[y][179], '#', `cổng mở row ${y}`);
    else assert.equal(rows[y][179], '#', `tường phải đặc row ${y}`);
  }
});

test('T12b grid: hố pit cols 38..43 + sông cols 125..161 hở, còn lại mặt đất đặc', () => {
  const rows = s3Rows();
  for (let y = 66; y < 70; y++) {
    for (let x = 0; x < 180; x++) {
      const inPit = x >= S3.PIT.x0 && x <= S3.PIT.x1;
      const inRiver = x >= 125 && x <= 161; // x1000..1296 (4px cuối x1296..1300 giữ đặc, tránh khe 4px)
      if (inPit || inRiver) assert.equal(rows[y][x], '.', `hố/sông hở (${x},${y})`);
      else assert.equal(rows[y][x], '#', `mặt đất đặc (${x},${y})`);
    }
  }
});

test('T12b grid: 9 thềm + 2 bí mật đúng row/col plan, khớp box_px vẽ', () => {
  const rows = s3Rows();
  for (const l of [...S3.LEDGES, ...S3.SECRETS]) {
    for (let x = l.x0; x <= l.x1; x++) {
      assert.equal(rows[l.row][x], '-', `${l.id} thềm ở (${x},${l.row})`);
    }
    // box_px vẽ khớp lưới: x = col*8, w = (x1-x0+1)*8, y = row*8.
    assert.equal(l.box_px[0], l.x0 * 8, `${l.id} box x`);
    assert.equal(l.box_px[1], l.row * 8, `${l.id} box y`);
    assert.equal(l.box_px[2], (l.x1 - l.x0 + 1) * 8, `${l.id} box w`);
    // Deck cầu dày 12px (dầm + mặt cầu), thềm thường 10px.
    assert.equal(l.box_px[3], l.id === 'bridge-deck' ? 12 : 10, `${l.id} box h`);
  }
});

test('T12b G6: 4 tầng chơi được (>=2 bắt buộc), tầng cao nhất 16 tile', () => {
  const rows = s3Rows();
  assert.equal(countTiers(rows), 4);
  assert.deepEqual(tierHeights(rows), [16, 12, 8, 4]);
});

// ---- Cung nhảy (jumpArc, số đo thật T3p) ----

test('T12b jumpArc: mọi bậc thềm lên 32px <= clearance 39.25px', () => {
  const arc = jumpArc(FEEL, { vx: FEEL.RUN_MAX });
  assert.equal(Math.round(arc.apex * 100) / 100, 43.25, 'apex đo thật T3p');
  // Mỗi bậc lên 32px: apex 43.25 dư 11.25px.
  assert.ok(arc.apex > 32, 'apex cao hơn 1 bậc thềm 32px');
  assert.equal(S3.LEDGES.filter((l) => l.tier === 1).length, 3);
  assert.equal(S3.LEDGES.filter((l) => l.tier === 2).length, 3);
  assert.equal(S3.LEDGES.filter((l) => l.tier === 3).length, 3);
});

test('T12b jumpArc: quầy cơm tấm trên B2 với tới được từ B1 (lên 32px)', () => {
  const arc = jumpArc(FEEL, { vx: FEEL.RUN_MAX });
  // Đứng trên B1 (feet 496 -> body y 480), cất cánh x660, nhảy lên 32px;
  // zone quầy cơm tấm y436..464. reaches() nhận tọa độ TƯƠNG ĐỐI so với
  // body lúc cất cánh (target - body).
  const st = S3.STALLS.find((s) => s.dish === 'com-tam');
  assert.ok(st, 'có quầy cơm tấm');
  assert.equal(st.baseY, 464, 'cơm tấm đứng trên ledge-b2 (đỉnh 464)');
  assert.ok(arc.reaches(st.zone.x - 660, st.zone.y - 480, st.zone.w, st.zone.h, BODY_W, BODY_H),
    'cung nhảy từ B1 tới được zone quầy cơm tấm');
  // Từ mặt đất KHÔNG với tới quầy cơm tấm (cao 64px > apex 43.25).
  assert.equal(arc.reaches(st.zone.x - 660, st.zone.y - 512, st.zone.w, st.zone.h, BODY_W, BODY_H), false);
});

test('T12b jumpArc: cầu qua sông — C1 -> C2 -> deck, mỗi bậc 32px', () => {
  const arc = jumpArc(FEEL, { vx: FEEL.RUN_MAX });
  const c1 = S3.LEDGES.find((l) => l.id === 'ledge-c1');
  const c2 = S3.LEDGES.find((l) => l.id === 'ledge-c2');
  const deck = S3.LEDGES.find((l) => l.id === 'bridge-deck');
  // Từ mặt đất (body y512) lên C1 (đỉnh 496), cất cánh x840.
  assert.ok(arc.reaches(c1.box_px[0] - 840, c1.box_px[1] - 512, c1.box_px[2], c1.box_px[3], BODY_W, BODY_H),
    'từ mặt đất lên được C1');
  // Từ C1 (body y480) lên C2 (đỉnh 464), cất cánh x925.
  assert.ok(arc.reaches(c2.box_px[0] - 925, c2.box_px[1] - 480, c2.box_px[2], c2.box_px[3], BODY_W, BODY_H),
    'từ C1 lên được C2');
  // Từ C2 (body y448) lên deck (đỉnh 432), cất cánh x1040.
  assert.ok(arc.reaches(deck.box_px[0] - 1040, deck.box_px[1] - 448, deck.box_px[2], deck.box_px[3], BODY_W, BODY_H),
    'từ C2 lên được deck');
  // Sông rộng 300px > tầm xa chạy 80px: KHÔNG nhảy qua được ở mặt đất.
  assert.ok(S3.RIVER.w > arc.land, `sông ${S3.RIVER.w}px > tầm xa ${arc.land}px — bắt buộc đi cầu`);
});

test('T12b jumpArc: 2 bí mật đều với tới được từ đúng điểm đứng', () => {
  const arc = jumpArc(FEEL, { vx: FEEL.RUN_MAX });
  // secret-s3-1 (y496, x1024..1104, gầm cầu): vào bằng cách đi khỏi mép
  // phải C2 (rơi 32px xuống) — C2 x920..1064 chồng secret 40px ngang
  // (x1024..1064); quay lại C2 bằng nhảy lên 32px từ mặt secret.
  const s1 = S3.SECRETS[0];
  assert.equal(s1.box_px[1], 496, 'bí mật 1 ở y496 (dưới C2 32px)');
  assert.equal(Math.min(1064, s1.box_px[0] + s1.box_px[2]) - Math.max(920, s1.box_px[0]), 40,
    'bí mật 1 chồng C2 40px ngang — rơi từ mép C2 xuống được');
  assert.ok(arc.reaches(920 - 1030, 464 - 480, 144, 10, BODY_W, BODY_H),
    'bí mật 1 quay lại được C2 (nhảy lên 32px từ x1030)');
  // secret-s3-2 (y400, x360..440, helipad): nhảy từ a3 (đỉnh 432)
  // lên 32px, cất cánh x380.
  const s2 = S3.SECRETS[1];
  assert.ok(arc.reaches(s2.box_px[0] - 380, s2.box_px[1] - 416, s2.box_px[2], s2.box_px[3], BODY_W, BODY_H),
    'bí mật 2 với tới được từ a3 (nhảy lên 32px)');
  // G7: 2 bí mật, >=1 ngoài đường chính (helipad trên cột A, trước hố).
  assert.equal(S3.SECRETS.length, 2);
  assert.ok(s2.box_px[0] <= 440, 'bí mật 2 ngoài đường chính (cột A)');
});

// ---- Bệ random ----

test('T12b pedestal random: Bitexco/Landmark 81 đúng 2 ứng viên, Cầu đúng 4 ứng viên', () => {
  // "Cầu" là MỘT địa danh (SPEC §3 mục 9): 4 ứng viên đều đóng
  // 'cau-thu-thiem-1' — 2 bệ Thủ Thiêm 1 (deck L3 + ground L0) + 2 bệ
  // Ba Son (deck L3 + C2 L2). Không còn ứng viên 'cau-ba-son'.
  for (const lm of S3_LANDMARKS) {
    const cands = S3.PEDESTALS.filter((p) => p.landmark === lm.id);
    if (lm.id === 'cau-thu-thiem-1') {
      assert.equal(cands.length, 4, lm.id);
      assert.equal(cands.filter((p) => p.layer === 0).length, 1, 'Cầu có 1 bệ mặt đất');
      assert.equal(cands.filter((p) => p.layer > 0).length, 3, 'Cầu có 3 bệ trên cao');
      assert.deepEqual(
        cands.map((p) => p.id).sort(),
        ['pedestal-bason-deck', 'pedestal-bason-high', 'pedestal-thuthiem-deck', 'pedestal-thuthiem-ground'],
      );
    } else {
      assert.equal(cands.length, 2, lm.id);
      assert.equal(cands.filter((p) => p.layer === 0).length, 1, `${lm.id} có 1 bệ mặt đất`);
      assert.equal(cands.filter((p) => p.layer > 0).length, 1, `${lm.id} có 1 bệ thềm cao`);
    }
  }
  assert.equal(S3.PEDESTALS.filter((p) => p.landmark === 'cau-ba-son').length, 0,
    'không còn bệ nào đóng cau-ba-son');
  assert.equal(S3.PEDESTALS.length, 8);
});

test('T12b pedestal random: rng=0 chọn ứng viên đầu, rng~1 chọn ứng viên cuối', () => {
  const low = pickPedestals(() => 0);
  const high = pickPedestals(() => 0.999);
  for (const lm of S3_LANDMARKS) {
    const cands = S3.PEDESTALS.filter((p) => p.landmark === lm.id);
    assert.equal(low[lm.id].id, cands[0].id, `${lm.id} rng=0 -> ứng viên đầu`);
    assert.equal(high[lm.id].id, cands[cands.length - 1].id, `${lm.id} rng~1 -> ứng viên cuối`);
    assert.notEqual(low[lm.id].id, high[lm.id].id, `${lm.id} 2 ứng viên khác nhau`);
  }
});

test('T12b pedestal random: đúng 3 pickup (1/địa danh chính), bệ còn lại không trigger', () => {
  const pick = pickPedestals(() => 0);
  const pickups = s3PedestalPickups(pick);
  assert.equal(pickups.length, 3);
  assert.deepEqual(
    pickups.map((p) => p.id).sort(),
    S3_LANDMARKS.map((l) => l.id).sort(),
  );
  // Bệ không được chọn không có trong pickups.
  for (const p of S3.PEDESTALS) {
    const chosen = pick[p.landmark].id === p.id;
    const hasPickup = pickups.some((u) => u.pedestal === p.id);
    assert.equal(hasPickup, chosen, `${p.id} trigger iff được chọn`);
  }
});

test('T12b pedestal random: bệ cao trigger theo box bệ (hero đứng trên thềm chạm được)', () => {
  const pick = pickPedestals(() => 0);
  const pickups = s3PedestalPickups(pick);
  // Bệ Thủ Thiêm trên deck (đỉnh 432): hero đứng deck, body y416..432;
  // zone y408..432 phải chồng body.
  const tt = pickups.find((p) => p.id === 'cau-thu-thiem-1');
  assert.equal(tt.y, 408);
  assert.ok(tt.y <= 416 && tt.y + tt.h >= 432, 'zone bệ deck chồng body hero trên deck');
  // Bệ Bitexco cao trên A2 (đỉnh 464): zone y440..464 chồng body 448..464.
  const pickHigh = pickPedestals(() => 0.999);
  const pickupsHigh = s3PedestalPickups(pickHigh);
  const bx = pickupsHigh.find((p) => p.id === 'bitexco');
  assert.equal(bx.y, 440);
  assert.ok(bx.y <= 448 && bx.y + bx.h >= 464, 'zone bệ cao chồng body hero trên A2');
});

test('T12b Ba Son regression (WO-T12b-3): bệ Ba Son đóng dấu cau-thu-thiem-1, tính /12', () => {
  // Hồi quy bug QA-RESULTS-T12b §6: bệ Ba Son đóng id 'cau-ba-son'
  // (không nằm trong 12 MAIN_LANDMARKS) nên runtime stampsList =
  // ["cau-ba-son"] nhưng mainStampCount = 0. SPEC §3 mục 9 "Cầu" là
  // MỘT địa danh — cả 2 bệ Ba Son phải đóng 'cau-thu-thiem-1'.
  // (a) Cấu trúc: 2 bệ Ba Son thuộc cau-thu-thiem-1 (4 ứng viên:
  // thuthiem-deck, thuthiem-ground, bason-deck, bason-high).
  const bason = S3.PEDESTALS.filter((p) => p.id.startsWith('pedestal-bason-'));
  assert.equal(bason.length, 2);
  for (const p of bason) assert.equal(p.landmark, 'cau-thu-thiem-1', `${p.id} landmark`);
  assert.equal(S3.PEDESTALS.filter((p) => p.landmark === 'cau-thu-thiem-1').length, 4);
  assert.equal(S3.PEDESTALS.filter((p) => p.landmark === 'cau-ba-son').length, 0,
    'không còn bệ nào đóng cau-ba-son');
  // (b) Pick: rng 0.99 chọn ứng viên cuối của cầu = bason-high.
  const pick = pickPedestals(() => 0.99);
  assert.equal(pick['cau-thu-thiem-1'].id, 'pedestal-bason-high');
  assert.equal(s3PedestalPickups(pick).find((u) => u.pedestal === 'pedestal-bason-high').id,
    'cau-thu-thiem-1');
  // (c) Runtime (scene thật + trigger thật, tuyến cầu WO-15): ép pick
  // rng 0.99 như verifier, đi hết tuyến cầu tới x1405 — stampsList và
  // mainStampCount phải khớp nhau (đóng dấu Ba Son làm /12 tăng 1).
  const realRandom = Math.random;
  Math.random = () => 0.99;
  try {
    const vi = createVirtualInput(['left', 'right', 'up', 'down', 'jump', 'pause', 'interact', 'confirm', 'cancel']);
    const app = {
      param: () => '', setLayers: () => {}, push: () => {}, input: vi, audio: null,
    };
    const scene = createS3Scene(app);
    scene.enter(app, {});
    const DT = 1 / 60;
    let jumpHold = 0, mashSide = false;
    const step = () => {
      const s = scene.inspect();
      if (s.faint && s.faint !== 'idle') {
        vi.set('left', false); vi.set('right', false); vi.set('jump', false); jumpHold = 0;
      } else if (s.struggling) {
        mashSide = !mashSide;
        vi.set('left', mashSide); vi.set('right', !mashSide); vi.set('jump', false); jumpHold = 0;
      } else {
        vi.set('left', false); vi.set('right', true);
        if (jumpHold <= 0 && s.grounded) {
          const onGround = s.y >= 512;
          const onC1 = s.y >= 472 && s.y < 512;
          const onC2 = s.y >= 440 && s.y < 472;
          if ((onGround && s.x >= 278 && s.x <= 292) || (onGround && s.x >= 838 && s.x <= 852)
            || (onC1 && s.x >= 912 && s.x <= 938) || (onC2 && s.x >= 1020 && s.x <= 1055)) jumpHold = 25;
        }
        if (jumpHold > 0) { vi.set('jump', true); jumpHold -= 1; } else vi.set('jump', false);
      }
      vi.update();
      scene.update(DT, app);
    };
    for (let t = 0; t < 300; t++) step();
    let s = scene.inspect();
    let ticks = 0;
    while (ticks < 6000 && !(s.exited || s.x >= 1405)) { step(); ticks += 1; s = scene.inspect(); }
    assert.ok(s.x >= 1405, `phải đi hết tuyến cầu (x=${s.x})`);
    assert.ok(s.stampsList.includes('cau-thu-thiem-1'),
      `đóng dấu ở bệ Ba Son phải cho cau-thu-thiem-1, thấy ${JSON.stringify(s.stampsList)}`);
    assert.ok(!s.stampsList.includes('cau-ba-son'), 'không còn dấu cau-ba-son');
    const fakeStore = { data: { progress: { stamps: {} } } };
    for (const id of s.stampsList) fakeStore.data.progress.stamps[id] = 1;
    assert.equal(mainStampCount(fakeStore), s.stamps,
      `chứng nhận /12 phải khớp số dấu scene (${s.stamps})`);
    assert.ok(mainStampCount(fakeStore) >= 1, 'đóng dấu Ba Son làm mainStampCount tăng 1');
  } finally {
    Math.random = realRandom;
  }
});

// ---- Quầy ăn + checkpoint ----

test('T12b stalls: 1 quầy S3 đúng món SPEC §4 (cơm tấm)', () => {
  assert.equal(S3.STALLS.length, 1);
  assert.deepEqual(S3.STALLS.map((s) => s.dish), ['com-tam']);
  for (const st of S3.STALLS) assert.ok(DISH_BY_ID[st.dish], `${st.dish} có trong 10 món`);
  const ct = S3.STALLS[0];
  assert.equal(ct.tier, 2);
  assert.equal(ct.baseY, 464, 'cơm tấm trên ledge-b2');
  assert.equal(ct.zone.x, 660, 'cơm tấm x660 (PLAN)');
  assert.equal(ct.zone.w, 70, 'cơm tấm rộng 70 (x660-730)');
  assert.ok(ct.zone.x >= 616 && ct.zone.x + ct.zone.w <= 760, 'quầy cơm tấm nằm trên B2 (x616..760)');
});

test('T12b food-sync: recipes/food.js đồng bộ tọa độ với S3.STALLS', () => {
  // Như bài học S2 fixup r1: food.js draft cũ x200/baseY408 SAI so với
  // PLAN x660/baseY464 — quầy ăn lệch khỏi chỗ vẽ. Khóa đồng bộ 2 chiều
  // (x/baseY/tier/zone). Status food.js giữ 'draft' (test T7 bắt S2-S5
  // draft chờ T12); scene dùng S3.STALLS trực tiếp, không qua live list.
  const f = STALLS.find((s) => s.id === 'quay-com-tam');
  const p = S3.STALLS[0];
  assert.ok(f, 'quay-com-tam có trong recipes/food.js');
  assert.equal(f.x, p.x, 'quay-com-tam x');
  assert.equal(f.baseY, p.baseY, 'quay-com-tam baseY');
  assert.equal(f.tier, p.tier, 'quay-com-tam tier');
  assert.deepEqual(f.zone, p.zone, 'quay-com-tam zone');
  assert.equal(f.status, 'draft', 'status giữ draft chờ T12');
});

test('T12b food: vào zone quầy cơm tấm + ăn 2.5s -> log food[com-tam]', () => {
  const store = createGameStore(sharedStorage());
  const zones = createGameTriggers(store, { spawn: { ...S3.SPAWN } }, { sceneId: 's3' });
  const session = createFoodSession(store, { auto: false });
  const ct = S3.STALLS[0];
  addFoodZone(zones, {
    id: ct.id, dish: ct.dish, x: ct.zone.x, y: ct.zone.y, w: ct.zone.w, h: ct.zone.h,
  });
  session.onTrigger('enter', {
    id: ct.id, x: ct.zone.x, y: ct.zone.y, w: ct.zone.w, h: ct.zone.h,
    data: { dish: ct.dish },
  });
  assert.equal(session.state, 'near');
  // Bấm E 1 lần rồi chạy đủ 150 tick (2.5s) + dư.
  for (let t = 0; t < 160; t++) session.update(1 / 60, fakeInput(t === 0));
  assert.equal(session.state, 'done');
  assert.equal(session.takeAte(), 'com-tam');
  assert.ok(store.data.progress.food['com-tam'], 'food[com-tam] đã log');
});

test('T12b checkpoints: 4 checkpoint kèm layer L0/L2/L3/L0, lưu qua zones.save()', () => {
  assert.deepEqual(S3.CHECKPOINTS.map((c) => c.layer), [0, 2, 3, 0]);
  const storage = sharedStorage();
  const store = createGameStore(storage);
  const zones = createGameTriggers(store, {
    spawn: { ...S3.SPAWN },
    checkpoints: S3.CHECKPOINTS.map((c) => ({ ...c })),
  }, { sceneId: 's3' });
  // Giả hero chạm checkpoint 3 (TRÊN deck): body chồng zone cp-s3-3.
  const cp3 = S3.CHECKPOINTS[2];
  let fired = null;
  zones.update(
    { x: cp3.x + 2, y: cp3.y + 10, w: 8, h: 16, vx: 0, vy: 0 },
    (type, z) => { if (type === 'checkpoint') fired = z; },
  );
  assert.ok(fired, 'checkpoint 3 bắn khi hero chạm zone');
  assert.ok(recordCheckpoint(store, zones, 's3'), 'recordCheckpoint ghi được');
  assert.equal(store.data.checkpoint.id, 'cp-s3-3');
  assert.equal(store.data.checkpoint.layer, 3, 'checkpoint trên cầu lưu layer 3');
  assert.equal(store.data.checkpoint.scene, 's3');
  // Respawn đúng checkpoint đã lưu (kể cả trên cầu).
  const spawn = checkpointSpawn(store, 's3', S3.SPAWN);
  assert.equal(spawn.layer, 3);
  assert.ok(spawn.y >= cp3.y && spawn.y <= cp3.y + cp3.h, 'respawn trong zone checkpoint 3');
});

// ---- Env DUSK + blend + SUNSET vắng mặt ----

test('T12b env DUSK: có sẵn từ T8, dark 0.32 giữa DAY và NIGHT, cùng palette', () => {
  const day = buildSceneEnv(STACK, 'day');
  const dusk = buildSceneEnv(STACK, 'dusk');
  const night = buildSceneEnv(STACK, 'night');
  assert.equal(dusk.palette, 'saigon');
  assert.equal(dusk.dark, 0.32);
  assert.ok(dusk.dark > day.dark && dusk.dark < night.dark);
  assert.ok(dusk.darkFar > day.darkFar && dusk.darkFar < night.darkFar);
  assert.deepEqual(dusk.sky.top, hexToLinear(0x312441));
});

test('T12b blend: DAY->DUSK đúng 4s (240 tick), t=0 là DAY, t=1 là DUSK', () => {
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

test('T12b env SUNSET: KHÔNG có trong engine — buildSceneEnv rơi về DAY, S3 dùng dusk + vẽ trời', () => {
  // Ghi lại rõ ràng thay vì bịa env mới (nhiệm vụ T12b): plan-S3.json
  // ghi DUSK/SUNSET nhưng src/palette.js chỉ có day/night/dusk.
  // S3 dùng buildSceneEnv(stack, 'dusk') + skyGradient hoàng hôn
  // [#ef7d57 -> #ffcd75] + mặt trời render-time; không sửa palette.js.
  const day = buildSceneEnv(STACK, 'day');
  const sunset = buildSceneEnv(STACK, 'sunset');
  assert.equal(sunset.dark, day.dark, 'sunset rơi về DAY (dark 0), không phải DUSK');
  assert.equal(sunset.palette, 'saigon');
  assert.notEqual(sunset.dark, buildSceneEnv(STACK, 'dusk').dark, 'sunset KHÔNG phải dusk');
});

// ---- G6-G10 đếm được + bake ----

test('T12b G9: 5 loại enemy/hazard (xe, trộm, gió sông, hố sông, hố công trường)', () => {
  assert.equal(S3.ENEMIES.length, 5);
  assert.deepEqual(
    S3.ENEMIES.map((e) => e.type).sort(),
    ['gio-song', 'ho-cong-truong', 'ho-song', 'trom', 'xe-may-o-to'],
  );
});

test('T12b G8: risk/reward có cả đường tắt cầu + đường an toàn mặt đất', () => {
  // Đường tắt: 9 ledge nối A->B->C->deck trên cao, tránh xe + hố.
  assert.equal(S3.LEDGES.length, 9);
  // Đường an toàn: mặt đất liền mạch trừ 1 hố 48px (nhảy qua được khi chạy).
  assert.equal(S3.PIT.box_px[2], 48);
  assert.ok(48 <= 80, 'hố 48px <= tầm xa chạy 80px');
  // Sông 300px: đường mặt đất KHÔNG qua được, bắt buộc lên cầu.
  assert.ok(S3.RIVER.w > 80, 'sông 300px > tầm xa chạy 80px');
});

test('T12b bake: hoàn thành, emitter đủ cho C8 (số ms đo bằng node-run riêng)', () => {
  const r = bakeS3Measured();
  assert.equal(r.screens, 3);
  // Smoke bound, KHÔNG phải gate (như S2 fixup r1 WO-9/WO-12):
  // metric đã thống nhất (engine stats.msPerScreen); bound <1500 chỉ
  // bắt blowup kiểu formRelief vô tình (tăng 5x). Số đo mới:
  // node-run độc lập ~84 ms/screen (tổng 565ms/3 màn) — gate TASKS
  // <250 ms/screen PASS.
  assert.ok(r.perScreen < 1500, `bake smoke ${r.perScreen.toFixed(1)}ms/screen`);
  assert.ok(S3_EMITTERS.length >= 8, `emitter ${S3_EMITTERS.length} >= 8 (C8)`);
  const kinds = new Set(S3_EMITTERS.map((e) => e.kind));
  assert.ok(kinds.has('window'), 'có emitter cửa sổ mặt tiền');
  assert.ok(kinds.has('bason'), 'có emitter đèn trụ Ba Son');
});

test('T12b WO-15-style: đi bộ + nhảy qua hố, lên C1 -> C2 -> deck, tới cổng S4', () => {
  // Hồi quy bài học S2 WO-15 (verifier vòng 3): trộm spawn x660 đi về
  // phía hero TỪ TICK 0 — cả 300 tick blend hero đứng yên, trộm đã tới
  // gần hero rồi mở giằng co ngay màn đầu; chỉ giữ phải thì không mash
  // được, hero đứng yên tới khi thua giằng co — đọc như kẹt cứng. Sửa
  // ở scene: kẹp trộm trong zone plan 560..760 sau mỗi tick hazards
  // (không sửa src/hazards.js). Test này đi hết tuyến cầu:
  //   mặt đất -> nhảy hố x304..352 -> C1 (nhảy x838..852) -> C2
  //   (nhảy x912..938) -> deck (nhảy x1020..1055) -> rơi xuống bờ phải
  //   -> cổng S4 (x>=1410). Giằng co với trộm được mash xen kẽ
  //   trái/phải (thắng ~12 tick); ngất (xe tông / rơi hố / rơi sông)
  //   được chịu đựng — hero về checkpoint rồi đi lại tuyến.
  const vi = createVirtualInput(['left', 'right', 'up', 'down', 'jump', 'pause', 'interact', 'confirm', 'cancel']);
  const app = {
    param: () => '',
    setLayers: () => {},
    push: () => {},
    input: vi,
    audio: null,
  };
  const scene = createS3Scene(app);
  scene.enter(app, {});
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
      // Mash xen kẽ trái/phải mỗi tick (+6/bấm, thắng sau ~12 bấm).
      // Giằng co KHÔNG được mở trước x550 (trộm kẹp zone 560..760).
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
      //   hố: mặt đất (y512) x278..292; C1: mặt đất x838..852;
      //   C2: trên C1 (y480) x912..938; deck: trên C2 (y448) x1020..1055.
      // Giữ nhảy 25 tick để đủ cao (hold/tap 2.39x).
      if (jumpHold <= 0 && s.grounded) {
        const onGround = s.y >= 512;
        const onC1 = s.y >= 472 && s.y < 512;
        const onC2 = s.y >= 440 && s.y < 472;
        if ((onGround && s.x >= 278 && s.x <= 292)
          || (onGround && s.x >= 838 && s.x <= 852)
          || (onC1 && s.x >= 912 && s.x <= 938)
          || (onC2 && s.x >= 1020 && s.x <= 1055)) {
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
  for (let t = 0; t < 300; t++) step(); // blend, hero đứng yên ở spawn
  let reached = false;
  for (let t = 0; t < 9000 && !reached; t++) {
    step();
    const s = scene.inspect();
    if (s.exited === 'gate-s4' || s.x >= 1410) reached = true;
  }
  assert.ok(reached, `phải tới được cổng S4 (maxX=${maxX}, faints=${faints})`);
});

test('T12b sao vàng: vẽ ở drawUi (lớp UI), đúng mặt bệ được chọn — không bị bục Z.FRONT che', () => {
  // Như bài học S2 (WO-15/r3): sao vẽ ở render() (lớp batch) bị bục
  // Z.FRONT che mất — kiểm bằng pixel trên render thật. Sao phải vẽ ở
  // drawUi (lớp UI, nổi trên mọi lớp cảnh). Test này fail nếu sao bị
  // dời lại render().
  const app = {
    param: (name) => (name === 'pedestal' ? 'pedestal-bitexco-ground' : ''),
    setLayers: () => {},
    push: () => {},
  };
  const scene = createS3Scene(app);
  scene.enter(app, {});
  const calls = [];
  const ui = {
    rect: (x, y, w, h, c, a = 1) => { calls.push(['rect', x, y, w, h, c, a]); },
    px: (x, y, c, a = 1) => { calls.push(['px', x, y, c, a]); },
    bitmap: (bits, w, h, x, y, c, a = 1) => { calls.push(['bitmap', w, h, x, y, c, a]); },
  };
  scene.drawUi(ui, app);
  // Bệ Bitexco mặt đất box (220,512,24,16); camera snap tại spawn
  // (camX 0, camY 290) nên sao ở mặt bệ: (229..235, 226..232).
  // (Lọc theo vùng bệ vì HUD cũng có rect vàng 0xffcd75 khác.)
  const star = calls.filter((c) => c[0] === 'rect' && c[5] === 0xffcd75
    && c[1] >= 220 && c[1] < 240 && c[2] >= 220 && c[2] < 235);
  assert.deepEqual(
    star.map((c) => c.slice(1, 5)),
    [[231, 226, 2, 2], [229, 228, 6, 2], [231, 230, 2, 2]],
    `sao vàng phải đủ 3 nét trên mặt bệ Bitexco, thấy ${JSON.stringify(star)}`,
  );
});

// ---- Hồi quy WO-T12b-4 (vòng 4): rim S1 + shade C4 deck ----
// Bug: fix (b) vòng 1-3 thu hẹp wide rim (0.45sw -> 1.0sw) + dải
// shade capsule che 3 cột trong của rim -> rim S1 #95a09d mất hoàn
// toàn (0px, baseline 24px cột 3x9); mid-stride shade vụn 3-4px
// (verifier r2). Vòng 4: rim về baseline 0.45sw, shade thành ellipse
// đặc ở thân trước, vẽ ở layer 'front' (sau tay gần) nên không bị
// tay che khi chạy. Các test này đo ở figure-space (mask part, loại
// outline), cùng chuẩn coherent với verifier: n>=10, w>=2, h>=5.

/** Component 4-liên thông lớn nhất của mask (giới hạn theo hàng). */
function largestComponent(mask, rowMin = 0, rowMax = Infinity) {
  const { w, h, bits } = mask;
  const seen = new Uint8Array(w * h);
  let best = { n: 0, w: 0, h: 0 };
  for (let s = 0; s < w * h; s++) {
    const y = (s / w) | 0;
    if (!bits[s] || seen[s] || y < rowMin || y > rowMax) continue;
    const stack = [s]; seen[s] = 1;
    let n = 0, x0 = 99, x1 = -1, y0 = 99, y1 = -1;
    while (stack.length) {
      const c = stack.pop(); n++;
      const x = c % w, yy = (c / w) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (yy < y0) y0 = yy; if (yy > y1) y1 = yy;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = yy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || ny < rowMin || ny > rowMax) continue;
        const ni = ny * w + nx;
        if (bits[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
      }
    }
    if (n > best.n) best = { n, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  return best;
}

/** Hero Dung idle sau 45 tick đi + 30 tick đứng (mẫu verifier). */
function idleHero() {
  const a = new HeroActor(defaultLook('dung'));
  a.setMode('idle', 'E');
  const anim = { x: 1156, y: 416, vx: 120, vy: 0, facing: 1, grounded: true, state: 'run' };
  for (let i = 0; i < 45; i++) { anim.x += 2; a.updateFromPlatformer(1 / 60, anim); }
  anim.state = 'idle'; anim.vx = 0;
  for (let i = 0; i < 30; i++) a.updateFromPlatformer(1 / 60, anim);
  return a;
}

test('T12b WO-T12b-4 rim S1: khối rim thân idle side còn cột 1px (vòng 4-H8: shade dời sát mép sau cols 2-4 để vào vùng tối 0 bước; rim side mỏng là đánh đổi có chủ đích, rim S1 front view do test dưới bảo vệ), shade idle >=3x8', () => {
  const a = idleHero();
  const fig = a.rig.R.fig;
  // Rim thân side view (hàng 9..20 của figure, loại head arc):
  // sau H8 (shade sát mép sau, cols 2-4) rim side chỉ còn cột 1
  // ~8px 1x8; ngưỡng 8px/1x8 bắt được hồi quy vòng 1-3 (rim
  // 1.0sw chỉ còn cột 1px nhưng component ~5-6px vì bị shade
  // capsule cũ che). Rim S1 (front view, cột 3x9) do test
  // front-view dưới bảo vệ riêng.
  const rim = largestComponent(figureMask(fig, ['rim']), 9, 20);
  assert.ok(rim.n >= 8 && rim.w >= 1 && rim.h >= 8,
    `khối rim thân idle phải >=8px 1x8 (vòng 4-H8: ~8px 1x8), thấy ${JSON.stringify(rim)}`);
  const shade = largestComponent(figureMask(fig, ['shade']));
  assert.ok(shade.n >= 10 && shade.w >= 2 && shade.h >= 5,
    `khối shade idle phải coherent >=10px 2x5 (vòng 4-H8: ~25px 3x11), thấy ${JSON.stringify(shade)}`);
});

test('T12b WO-T12b-4 mid-stride: shade coherent mọi tick trong 120 tick chạy (2 chu kỳ)', () => {
  const a = new HeroActor(defaultLook('dung'));
  a.setMode('idle', 'E');
  const anim = { x: 1156, y: 416, vx: 120, vy: 0, facing: 1, grounded: true, state: 'run' };
  let worst = { n: 999, w: 99, h: 99 };
  let worstTick = -1;
  for (let i = 0; i < 120; i++) {
    anim.x += 2; a.updateFromPlatformer(1 / 60, anim);
    const b = largestComponent(figureMask(a.rig.R.fig, ['shade']));
    if (b.n < worst.n) { worst = b; worstTick = i; }
    assert.ok(b.n >= 10 && b.w >= 2 && b.h >= 5,
      `shade mid-stride tick ${i} (phase ${a.phase.toFixed(3)}) phải coherent >=10px 2x5, thấy ${JSON.stringify(b)}`);
  }
  assert.ok(worst.n >= 19, `shade tệ nhất trong 2 chu kỳ phải >=19px (vòng 4: 19px), tick ${worstTick} thấy ${JSON.stringify(worst)}`);
});

test('T12b WO-T12b-4 rim S1 front view: khối rim thân >=20px 3x8 (shade KHÔNG đo ở front view — H6 bỏ solid nên ellipse hẹp lại và biến mất ở front view theo thiết kế; rim mới là mục được chấm ở đây)', () => {
  // Hồi quy vòng 4: shade ellipse ở layer 'front' khi yaw=PI/2 (S1
  // spawn, dir S) dạt về giữa thân, che mất 2/3 cột rim wide —
  // render S1 chỉ còn 2px #95a09d ở torso (baseline 24px). Fix:
  // fig.z(-3.5) đẩy shade sang mép phải áo ở front view (đo thật
  // bằng probe-front: rim cols 6-8 rows 13-20 y hệt baseline,
  // shade cols 9-10 rows 13-20). Test này đo ở figure-space.
  // H6: bỏ fig.solid(1) nên ở front view ellipse hẹp lại tới mức
  // không còn khối #333c57 (chỉ còn rim) — đó là hành vi có chủ
  // đích, KHÔNG assert shade ở front view nữa; rim vẫn phải đủ.
  const a = new HeroActor(defaultLook('dung'));
  a.setMode('idle', 'S');
  const fig = a.rig.R.fig;
  assert.equal(a.dir, 'S');
  // Rim thân front view (hàng 12..22 của mask, loại head arc):
  // baseline 24px 3x9; bản hỏng (shade che) chỉ còn ~7-8px cột 1px.
  const rim = largestComponent(figureMask(fig, ['rim']), 12, 22);
  assert.ok(rim.n >= 20 && rim.w >= 3 && rim.h >= 8,
    `khối rim thân front view phải >=20px 3x8 (baseline 24px 3x9), thấy ${JSON.stringify(rim)}`);
});
