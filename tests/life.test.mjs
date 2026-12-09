// @ts-check
// T10 — Vivid: test headless (node --test tests/life.test.mjs).
// Chế độ kiểm chứng của T10 là `ui` (bench + clip 10s); suite này kiểm
// phần logic thuần KHÔNG cần browser: wind duy nhất, proximity NGANG,
// cap 10 lamp, lap mây 20-40 s, bóng đổ theo key, chim chỉ ngày, nước
// chỉ S3/S5, người qua đường, đám đông định hướng. Render/clip kiểm ở
// life-bench (xem DECISIONS.md mục T10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GAME_WIND, BIRD_SCARE, LAMP_RADIUS_X, LAMP_HYSTERESIS,
  MAX_LAMPS_PER_FRAME, CLOUD_LAP_MIN, CLOUD_LAP_MAX,
  S1_POI_LAMPS, createGameLife, lampShouldLight, pickLampsToLight,
  cloudLapSeconds, cloudSpeedForLap, keyShadowDx, drawHeroCastShadow,
} from '../src/life.js';

const DT = 1 / 60;
/** Step life n tick với camera cố định, hero cho trước (hoặc null). */
function stepLife(g, n, heroBox = null, cam = { x: 0, y: 0 }) {
  for (let i = 0; i < n; i++) g.update(DT, cam, heroBox);
}

test('một wind duy nhất cho cả game: 2 createGameLife dùng chung GAME_WIND', () => {
  const a = createGameLife({ worldW: 1200 });
  const b = createGameLife({ worldW: 960, day: false });
  assert.equal(a.wind, GAME_WIND);
  assert.equal(b.wind, GAME_WIND);
  assert.equal(a.wind, b.wind);
});

test('proximity NGANG: lamp bật khi |dx| <= 60, tắt khi > 72 (hysteresis 12)', () => {
  assert.equal(LAMP_RADIUS_X, 60);
  assert.equal(LAMP_HYSTERESIS, 12);
  // Chưa sáng: bật đúng ở biên 60, không bật ở 61.
  assert.equal(lampShouldLight(100, 160, false), true);
  assert.equal(lampShouldLight(100, 161, false), false);
  // Đang sáng: giữ tới 72, tắt ở 73.
  assert.equal(lampShouldLight(100, 172, true), true);
  assert.equal(lampShouldLight(100, 173, true), false);
  // Chỉ tính X: hero lệch Y nhiều vẫn bật (side-view: chạy ngang qua
  // chân công trình, không đo khoảng cách Euclid mọi hướng).
  assert.equal(lampShouldLight(100, 160, false), true);
});

test('cap 10 lamp/frame: 12 lamp trong tầm thì chỉ 10 gần nhất bật', () => {
  const lamps = [];
  for (let i = 0; i < 12; i++) lamps.push({ id: `l${i}`, x: 100 + i * 5 });
  const lit = pickLampsToLight(100, lamps);
  assert.equal(lit.size, MAX_LAMPS_PER_FRAME);
  assert.equal(MAX_LAMPS_PER_FRAME, 10);
  // Gần nhất (l0..l9) bật, xa nhất (l10, l11) không.
  for (let i = 0; i < 10; i++) assert.ok(lit.has(`l${i}`), `l${i} phải bật`);
  assert.ok(!lit.has('l10') && !lit.has('l11'));
});

test('mây: lap 20-40 s/vòng trên band 1200 px', () => {
  assert.ok(CLOUD_LAP_MIN === 20 && CLOUD_LAP_MAX === 40);
  const speed = cloudSpeedForLap(1200, 30);
  const lap = cloudLapSeconds(1200, speed);
  assert.ok(Math.abs(lap - 30) < 0.01, `lap phải 30 s, được ${lap}`);
  assert.ok(cloudLapSeconds(1200, 40) >= 20 && cloudLapSeconds(1200, 40) <= 40);
  assert.ok(cloudLapSeconds(1200, 33) >= 20 && cloudLapSeconds(1200, 33) <= 40);
});

test('bóng đổ hero theo key az 120/el 45: sang trái, dài >= nửa chiều cao', () => {
  assert.equal(keyShadowDx(30), -26); // 0.866 * 30, làm tròn
  assert.ok(keyShadowDx(30) < 0, 'bóng đổ sang trái (mặt trời phía phải)');
  assert.ok(Math.abs(keyShadowDx(30)) >= 30 / 2, 'L3: bóng dài >= h/2');
  assert.equal(keyShadowDx(0), 0);
  // drawHeroCastShadow không throw với fx giả, trả số ellipse đã vẽ.
  let ellipses = 0;
  const calls = [];
  const fx = { style: () => {}, ellipse: (cx, cy, rx, ry) => { ellipses += 1; calls.push({ cx, cy, rx, ry }); } };
  const n = drawHeroCastShadow(fx, 100, 210, 30);
  assert.equal(n, 3);
  assert.equal(ellipses, 3);
  // Hình học: 3 vệt lùi dần sang TRÁI (cx giảm), đều nằm TRÊN mặt đất dưới chân —
  // mép dưới mỗi ellipse chạm 1.5px dưới hàng chân (cy = y + 1.5 - ry, tức đáy ở
  // 211.5), vệt trải đều 2 phía hàng chân (cy - ry < 210.5 < cy + ry), thu hẹp dần
  // (rx giảm) — bóng key az 120 đổ về phía trái hero.
  // (WO-E1 r2, 2026-12-06: r1 đặt tâm ngay trên hàng chân (cy = y - 0.5, 209.5 cho
  // mọi vệt) — vệt vẫn trải 2 phía hàng chân nhưng với S6/S7 mép dưới ellipse chạm
  // đường đêm và hàng rộng nhất của ellipse rơi đúng chỗ chân rộng nhất nên lõi tối
  // bị chân che; r2 neo mép dưới ở hàng chân + 1.5 để hàng rộng nằm TRÊN mặt đất
  // (vỉa hè) bên cạnh chân. Xem tests/engine-fix.test.mjs. Assertion cy mới này
  // FAIL trên code r1 (cy 209.5 cho mọi vệt: vệt đầu lệch 0.6) và trên code v1
  // (cy 211.8-212.75).)
  assert.ok(calls[0].cx < 100 && calls[1].cx < calls[0].cx && calls[2].cx < calls[1].cx,
    `cx phải giảm dần sang trái, được ${calls.map((c) => c.cx).join(', ')}`);
  assert.ok(calls.every((c) => Math.abs(c.cy - (211.5 - c.ry)) <= 0.3),
    `mép dưới mỗi vệt phải ở 211.5 (cy = 211.5 - ry), được ${calls.map((c) => `${c.cy.toFixed(1)} (ry ${c.ry.toFixed(1)})`).join(', ')}`);
  assert.ok(calls.every((c) => c.cy - c.ry < 210.5 && c.cy + c.ry > 210.5),
    `mỗi vệt phải trải đều 2 phía hàng chân, được ${calls.map((c) => `${(c.cy - c.ry).toFixed(1)}..${(c.cy + c.ry).toFixed(1)}`).join(', ')}`);
  assert.ok(calls[0].rx > calls[1].rx && calls[1].rx > calls[2].rx, 'vệt thu hẹp dần');
});

test('chim chỉ scene ngày: day:false thì không có kit chim', () => {
  const day = createGameLife({ worldW: 1200, day: true });
  const night = createGameLife({ worldW: 1200, day: false });
  assert.ok(day.birds, 'ngày có chim');
  assert.equal(night.birds, null, 'đêm không có chim');
  assert.equal(BIRD_SCARE, 56);
});

test('chim bay khi hero đi ngang dưới: scare 56 Euclid, y 188 (không phải 138)', () => {
  // Config tối thiểu (không đèn/cỏ/nước/người) để stats.reacted chỉ đếm chim.
  const g = createGameLife({ worldW: 1200, lamps: [], birdSpots: [[520, 188]] });
  const cam = { x: 0, y: 0 };
  // Hero đi bộ ngang qua dưới chim: box 12x16, y 216 (tâm 224) -> dy 36,
  // dx -> 0 thì dist ~36 < 56 -> chim phải bay (reacted >= 1).
  let heroX = 48;
  for (let i = 0; i < 600; i++) {
    heroX += 75 / 60;
    g.update(DT, cam, { x: heroX, y: 216, w: 12, h: 16 });
  }
  assert.ok(g.stats().reacted >= 1,
    `chim ở y 188 phải bay khi hero đi ngang dưới, reacted=${g.stats().reacted}`);
  // Đối chứng: chim ở y 138 (dây cao) thì KHÔNG bay — dy 86 > 56.
  const high = createGameLife({ worldW: 1200, lamps: [], birdSpots: [[520, 138]] });
  heroX = 48;
  for (let i = 0; i < 600; i++) {
    heroX += 75 / 60;
    high.update(DT, cam, { x: heroX, y: 216, w: 12, h: 16 });
  }
  assert.equal(high.stats().reacted, 0,
    `chim ở y 138 không thể bay (dy 86 > scare 56), reacted=${high.stats().reacted}`);
});

test('nước sông chỉ khi cấu hình (S3/S5): S1 không có water kit', () => {
  const s1 = createGameLife({ worldW: 1200, lamps: S1_POI_LAMPS });
  assert.equal(s1.water, null);
  const river = createGameLife({
    worldW: 1200, water: { x: 0, y: 240, w: 1200 },
  });
  assert.ok(river.water, 'S3/S5 có water kit');
  const y = river.water.heightAt(600);
  assert.ok(Math.abs(y - 240) <= 6, `mặt nước quanh y=240, được ${y}`);
});

test('đèn S1 theo plan.json: 3 đèn POI, đúng id địa danh (L7)', () => {
  assert.deepEqual(S1_POI_LAMPS.map((l) => l.poiId),
    ['dinh-doc-lap', 'nha-tho-duc-ba', 'buu-dien']);
  assert.deepEqual(S1_POI_LAMPS.map((l) => l.x), [400, 700, 1080]);
  const g = createGameLife({ worldW: 1200, lamps: S1_POI_LAMPS });
  assert.equal(g.lampDefs.length, 3);
  assert.equal(g.stats().lampsTotal, 3);
});

test('đèn bật/tắt theo hero chạy NGANG: xa thì 0 đèn, tới gần thì 1 đèn, đi qua thì tắt', () => {
  const g = createGameLife({ worldW: 1200, lamps: S1_POI_LAMPS });
  const boxAt = (cx) => ({ x: cx - 6, y: 200, w: 12, h: 16 });
  stepLife(g, 5, boxAt(48)); // spawn xa đèn Dinh (400)
  assert.equal(g.stats().lampsLit, 0, 'xa đèn thì 0 đèn sáng');
  stepLife(g, 20, boxAt(400)); // đứng dưới đèn Dinh, kindle 12 tick
  const st = g.stats();
  assert.equal(st.lampsLit, 1, 'chỉ 1 đèn sáng khi đứng dưới đèn Dinh');
  assert.equal(st.lamps[0].id, 'lamp-s1-dinh');
  assert.equal(st.lamps[0].level, 1);
  assert.equal(st.lamps[1].lit, false);
  assert.equal(st.lamps[2].lit, false);
  stepLife(g, 30, boxAt(1100)); // chạy qua đèn Bưu điện
  const st2 = g.stats();
  assert.equal(st2.lamps[2].lit, true, 'đèn Bưu điện sáng khi hero tới');
  assert.equal(st2.lamps[0].lit, false, 'đèn Dinh tắt khi hero đi xa');
});

test('người qua đường đi: pingpong trong [x0, x1], không đi ra ngoài', () => {
  const g = createGameLife({
    worldW: 1200,
    pedestrians: [
      { x: 300, groundY: 210, act: 'walk', x0: 200, x1: 400, speed: 30, H: 26 },
    ],
  });
  assert.equal(g.pedestrians.length, 1);
  const p = g.pedestrians[0];
  stepLife(g, 600, null); // 10 s
  assert.ok(p.x >= 200 && p.x <= 400, `walker trong [200, 400], được ${p.x}`);
  assert.ok(p.stride !== 0, 'stride chạy theo quãng đường');
  assert.equal(p.rig.pose.legs, 'walk');
});

test('người qua đường ngồi + vẫy: ngồi giữ pose sit; vẫy giơ tay khi hero gần', () => {
  const g = createGameLife({
    worldW: 1200,
    pedestrians: [
      { x: 300, groundY: 210, act: 'sit', H: 26 },
      { x: 600, groundY: 210, act: 'wave', H: 26 },
    ],
  });
  const [sit, wave] = g.pedestrians;
  stepLife(g, 30, { x: 594, y: 200, w: 12, h: 16 }); // hero cạnh người vẫy
  assert.equal(sit.rig.pose.legs, 'sit');
  assert.equal(wave.waving, true, 'hero trong 60 px thì vẫy');
  assert.ok(!Number.isNaN(wave.rig.pose.hands[0]), 'tay giơ lên khi vẫy');
  stepLife(g, 30, { x: 100, y: 200, w: 12, h: 16 }); // hero đi xa
  assert.equal(wave.waving, false, 'hero xa thì hạ tay');
  assert.ok(Number.isNaN(wave.rig.pose.hands[0]), 'tay buông khi không vẫy');
});

test('đám đông Bùi Viện: định hướng từ seed, di chuyển + wrap trong phố', () => {
  const cfg = { x0: 100, x1: 500, groundY: 210, count: 8, seed: 7 };
  const a = createGameLife({ worldW: 1200, crowd: cfg });
  const b = createGameLife({ worldW: 1200, crowd: cfg });
  assert.equal(a.crowd.length, 8);
  for (let i = 0; i < 8; i++) {
    assert.equal(a.crowd[i].x, b.crowd[i].x, `member ${i} cùng seed thì cùng vị trí`);
    assert.equal(a.crowd[i].variant, b.crowd[i].variant);
  }
  const x0 = a.crowd.map((m) => m.x);
  stepLife(a, 120, null); // 2 s
  let moved = 0;
  for (let i = 0; i < 8; i++) {
    assert.ok(a.crowd[i].x >= 100 - 8 && a.crowd[i].x <= 500 + 8, 'crowd ở trong phố');
    if (Math.abs(a.crowd[i].x - x0[i]) > 0.5) moved += 1;
  }
  assert.ok(moved >= 6, `ít nhất 6/8 member di chuyển, được ${moved}`);
});

test('life.stats: S1 đủ kit (kits >= 6); active phụ thuộc camera nên chỉ kiểm > 0', () => {
  const g = createGameLife({
    worldW: 1200, lamps: S1_POI_LAMPS,
    grass: [{ x: 60, y: 190, w: 200 }],
  });
  stepLife(g, 10, { x: 48, y: 200, w: 12, h: 16 });
  const s = g.stats();
  assert.ok(s.kits >= 6, `kits >= 6, được ${s.kits} (clouds+birds+3 lamps+grass)`);
  // active = kit trong drawMargin (96 px) của view hiện tại — camera ở
  // x=0 chỉ thấy clouds+grass+lamp Dinh+chim (4), đèn xa chưa active.
  // Đây là hành vi đúng của engine (culling), không phải thiếu kit:
  // camera đi tới đâu thì kit ở đó active.
  assert.ok(s.active > 0, `active > 0, được ${s.active}`);
  assert.ok(s.reactive > 0, 'có kit reactive (chim/nước)');
  assert.ok(s.cloudLap >= 20 && s.cloudLap <= 40, `lap mây 20-40 s, được ${s.cloudLap}`);
});

test('boxes(): người qua đường + đám đông có row để round kiểm', () => {
  const g = createGameLife({
    worldW: 1200,
    pedestrians: [{ x: 300, groundY: 210, act: 'walk', x0: 200, x1: 400 }],
    crowd: { x0: 100, x1: 500, groundY: 210, count: 4 },
  });
  const rows = g.boxes();
  assert.ok(rows.some((r) => r.role === 'pedestrian' && r.state === 'walk'));
  assert.ok(rows.some((r) => r.role === 'crowd'));
});
