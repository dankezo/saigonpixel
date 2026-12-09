// @ts-check
// T9b — test headless cho phần presentation thuần (không cần browser):
// đồng hồ cúp (đúng giây), hướng bấm giằng co, bề rộng thanh, đèn cấp
// cứu nhấp nháy, painter sprite nằm trong box va chạm + phân biệt được
// bằng màu thân. Render thật (1x, modal, màn cấp cứu, HUD) kiểm bằng
// ảnh shots/t9b-*.png ở bench t9b-sheet (chế độ ui).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCub } from '../src/cub.js';
import { fmtClock, cubClockText, cssSize, CSS_VIEWPORTS } from '../src/hud.js';
import {
  createStruggle, nextStruggleDir, struggleBarFill, STRUGGLE_MODAL,
  DUNG_PORTRAIT_ROWS, THIEF_PORTRAIT_ROWS, PORTRAIT_COLORS, paintPortrait,
} from '../src/struggle.js';
import { readFileSync } from 'node:fs';
import { ambulanceFlashColor } from '../src/ambulance.js';
import {
  HAZARD_SIZES, paintBike, paintCar, paintThief, paintAmbulance,
} from '../recipes/hazards.js';
import { ROOF, WATER, BRICK, INK } from '../src/palette-spec.js';

// ---- Đồng hồ cúp: đúng giây (SPEC §6.4: hồi 60s, chạy 20s) ----
test('fmtClock: 60 -> 1:00, 42 -> 0:42, 5 -> 0:05, 0 -> 0:00', () => {
  assert.equal(fmtClock(60), '1:00');
  assert.equal(fmtClock(42), '0:42');
  assert.equal(fmtClock(5), '0:05');
  assert.equal(fmtClock(0), '0:00');
});

test('fmtClock làm tròn lên: 59.9s còn hiện 1:00, 0.2s hiện 0:01', () => {
  assert.equal(fmtClock(59.9), '1:00');
  assert.equal(fmtClock(0.2), '0:01');
});

test('cubClockText: READY hiện SAN SANG không số; RIDE 17s; COOLDOWN 42s', () => {
  const cub = createCub();
  assert.deepEqual(cubClockText(cub), { label: 'CÚP SẴN SÀNG', time: '' });
  assert.equal(cub.startRide(), true);
  cub.update(3); // chạy 3s -> còn 17s
  assert.deepEqual(cubClockText(cub), { label: 'ĐANG CHẠY', time: '0:17' });
  cub.update(17); // hết 20s RIDE -> COOLDOWN 60s
  assert.equal(cub.state, 'cooldown');
  cub.update(18); // hồi 18s -> còn 42s
  assert.deepEqual(cubClockText(cub), { label: 'HỒI CÚP', time: '0:42' });
});

test('cubClockText: hết 60s hồi thì về READY (không kẹt COOLDOWN)', () => {
  const cub = createCub();
  cub.startRide();
  cub.update(20);
  cub.update(60);
  assert.equal(cub.state, 'ready');
  assert.deepEqual(cubClockText(cub), { label: 'CÚP SẴN SÀNG', time: '' });
});

// ---- Giằng co: hướng bấm + thanh ----
test('nextStruggleDir: chưa bấm -> trái; trái -> phải; phải -> trái', () => {
  const s = createStruggle();
  assert.equal(nextStruggleDir(s), 'left');
  s.press('left');
  assert.equal(nextStruggleDir(s), 'right');
  s.press('right');
  assert.equal(nextStruggleDir(s), 'left');
});

test('struggleBarFill: 55/100 trên thanh 240px -> 132px; kẹp 0..100', () => {
  assert.equal(struggleBarFill(55, 240), 132);
  assert.equal(struggleBarFill(0, 240), 0);
  assert.equal(struggleBarFill(100, 240), 240);
  assert.equal(struggleBarFill(150, 240), 240);
  assert.equal(struggleBarFill(-5, 240), 0);
});

// ---- UI fixup struggle (U1-U10): theme SG duy nhất, portrait 24x24 ----
test('struggle.js: 0 lần gọi createUiTheme, dùng SG_UI_THEME + drawSgPanel (U1)', () => {
  const src = readFileSync(new URL('../src/struggle.js', import.meta.url), 'utf8');
  assert.equal((src.match(/createUiTheme/g) ?? []).length, 0, 'struggle.js còn gọi createUiTheme');
  assert.ok(src.includes("import { SG_UI_THEME, drawSgPanel } from './ui-theme.js'"), 'thiếu import SG_UI_THEME');
  assert.ok(src.includes('drawSgPanel(ui, P.x, P.y, P.w, P.h, theme, \'paper\')'), 'panel phải là drawSgPanel paper');
  assert.ok(src.includes('scaleFont(FONT_BOLD, 2)'), 'tiêu đề phải cỡ title 2x (U10, như title.js)');
  assert.ok(!src.includes('paintThief') && !src.includes('uiRect'), 'còn nhân vật mini cũ');
});

function portraitRects(rows) {
  const rects = [];
  paintPortrait({ rect: (x, y, w, h, c) => { rects.push({ x, y, w, h, c }); } }, rows, 0, 0);
  return rects;
}

test('portrait: 24 hàng x 24 cột, chỉ ký tự trong PORTRAIT_COLORS', () => {
  for (const [name, rows] of [['dung', DUNG_PORTRAIT_ROWS], ['thief', THIEF_PORTRAIT_ROWS]]) {
    assert.equal(rows.length, 24, `${name}: thiếu hàng`);
    for (const row of rows) {
      assert.equal(row.length, 24, `${name}: hàng dài ${row.length}, cần 24`);
      for (const ch of row) assert.ok(ch === '.' || ch in PORTRAIT_COLORS, `${name}: ký tự lạ '${ch}'`);
    }
  }
});

test('portrait Dũng: mặt da + áo xanh 0x3b5dc9/0x29366f, mắt nhìn trái', () => {
  const rects = portraitRects(DUNG_PORTRAIT_ROWS);
  assert.ok(rects.some((r) => r.c === 0x3b5dc9 && r.w >= 8), 'dung: thiếu áo xanh');
  assert.ok(rects.some((r) => r.c === 0x29366f), 'dung: thiếu bóng áo xanh tối');
  assert.ok(rects.some((r) => r.c === 0xffcd75), 'dung: thiếu mặt da');
  // Con ngươi K nằm ở nửa trái mỗi mắt (hàng 7: K ở cột 7 và 12, W ở 8 và 13).
  assert.equal(DUNG_PORTRAIT_ROWS[7][7], 'K');
  assert.equal(DUNG_PORTRAIT_ROWS[7][8], 'W');
  assert.equal(DUNG_PORTRAIT_ROWS[7][12], 'K');
  assert.equal(DUNG_PORTRAIT_ROWS[7][13], 'W');
  for (const r of rects) assert.ok(r.x >= 0 && r.x + r.w <= 24 && r.y >= 0 && r.y + r.h <= 24, 'dung: rect vượt 24x24');
});

test('portrait trộm: mặt nạ đen ngang mắt + áo đỏ sẫm 0x5d275d/0xb13e53, mắt nhìn phải', () => {
  const rects = portraitRects(THIEF_PORTRAIT_ROWS);
  // Hàng 7-9 là dải mặt nạ đen gần như kín (K từ cột 4 tới 19).
  for (const r of [7, 9]) assert.ok(THIEF_PORTRAIT_ROWS[r].slice(4, 20).split('').every((c) => c === 'K'), `thief: hàng ${r} không phải dải mặt nạ kín`);
  assert.ok(rects.some((r) => r.c === 0x5d275d && r.w >= 8), 'thief: thiếu áo đỏ sẫm');
  assert.ok(rects.some((r) => r.c === 0xb13e53), 'thief: thiếu accent gạch đỏ');
  // Mắt trắng trong mặt nạ, con ngươi K lệch phải (hàng 8: W ở cột 10 và 15, K ở 11 và 16).
  assert.equal(THIEF_PORTRAIT_ROWS[8][10], 'W');
  assert.equal(THIEF_PORTRAIT_ROWS[8][11], 'K');
  assert.equal(THIEF_PORTRAIT_ROWS[8][15], 'W');
  assert.equal(THIEF_PORTRAIT_ROWS[8][16], 'K');
  // Hai portrait phân biệt được: Dũng không có mặt nạ kín, trộm không có áo xanh.
  assert.ok(!rects.some((r) => r.c === 0x3b5dc9), 'thief: lẫn áo xanh của Dũng');
  assert.ok(!portraitRects(DUNG_PORTRAIT_ROWS).some((r) => r.c === 0x5d275d), 'dung: lẫn áo đỏ của trộm');
  for (const r of rects) assert.ok(r.x >= 0 && r.x + r.w <= 24 && r.y >= 0 && r.y + r.h <= 24, 'thief: rect vượt 24x24');
});

test('STRUGGLE_MODAL: panel chứa hết portrait/thanh/nút, portrait không chồng thanh', () => {
  const { panel, bar, leftBtn, rightBtn, thiefPortrait, dungPortrait } = STRUGGLE_MODAL;
  const inside = (r) => r.x >= panel.x && r.y >= panel.y
    && r.x + r.w <= panel.x + panel.w && r.y + r.h <= panel.y + panel.h;
  for (const [name, r] of [['bar', bar], ['leftBtn', leftBtn], ['rightBtn', rightBtn],
    ['thiefPortrait', thiefPortrait], ['dungPortrait', dungPortrait]]) {
    assert.ok(inside(r), `${name} vượt panel`);
  }
  const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  assert.ok(!overlap(thiefPortrait, bar) && !overlap(dungPortrait, bar), 'portrait chồng thanh');
  assert.ok(thiefPortrait.x + thiefPortrait.w < bar.x, 'trộm phải ở trái thanh');
  assert.ok(bar.x + bar.w < dungPortrait.x, 'Dũng phải ở phải thanh');
  assert.ok(leftBtn.x + leftBtn.w < rightBtn.x, '2 nút không chồng nhau');
});

test('U4 r1: modal gọn, không dải trống dài — panel 136, tag sát thanh, 2 dải gạch', () => {
  const M = STRUGGLE_MODAL;
  assert.equal(M.panel.h, 136, 'panel phải thu 180->136 (U4 r1)');
  // Tag điểm nằm sát đáy thanh (cũ số trơ cách đáy thanh 29px -> dải trống y107-125).
  assert.ok(M.scoreTag.y - (M.bar.y + M.bar.h) <= 4, 'tag điểm phải sát đáy thanh');
  assert.equal(M.scoreTag.x + M.scoreTag.w / 2, 240, 'tag điểm căn giữa 240');
  // 2 dải gạch divider trong panel, cao 4 hàng.
  for (const s of [M.stripTop, M.stripBottom]) {
    assert.equal(s.h, 4, 'strip gạch cao 4 hàng');
    assert.ok(s.x >= M.panel.x && s.x + s.w <= M.panel.x + M.panel.w, 'strip vượt panel');
  }
  // Chồng xếp dọc: khoảng trống giữa các khối nội dung liên tiếp <= 5 hàng.
  // Khối: tiêu đề 52..66, stripTop, portrait/thanh 78..102, tag 99..110,
  // hint1 114..121, hint2 124..129, nút 134..163, dòng thắng/thua 168..173,
  // stripBottom, khung đáy 180.
  const blocks = [
    [52, 66], [M.stripTop.y, M.stripTop.y + 3], [78, 102],
    [M.scoreTag.y, M.scoreTag.y + M.scoreTag.h - 1], [114, 121], [124, 129],
    [M.leftBtn.y, M.leftBtn.y + M.leftBtn.h - 1], [168, 173],
    [M.stripBottom.y, M.stripBottom.y + 3], [180, 180],
  ];
  for (let i = 1; i < blocks.length; i++) {
    const gap = blocks[i][0] - blocks[i - 1][1] - 1;
    assert.ok(gap <= 5, `khoảng trống ${blocks[i - 1][1] + 1}..${blocks[i][0] - 1} dài ${gap} hàng, vượt 5 (U4)`);
  }
});

test('STRUGGLE_MODAL hit: vùng chạm chứa nút vẽ, trong panel, đủ 44x44 CSS px ở 390px (U6)', () => {
  const { panel, leftBtn, rightBtn, leftHit, rightHit } = STRUGGLE_MODAL;
  const contains = (o, i) => o.x <= i.x && o.y <= i.y
    && o.x + o.w >= i.x + i.w && o.y + o.h >= i.y + i.h;
  for (const [name, hit, btn] of [['left', leftHit, leftBtn], ['right', rightHit, rightBtn]]) {
    assert.ok(contains(hit, btn), `${name}Hit không chứa nút vẽ`);
    assert.ok(hit.x >= panel.x && hit.y >= panel.y
      && hit.x + hit.w <= panel.x + panel.w && hit.y + hit.h <= panel.y + panel.h, `${name}Hit vượt panel`);
    // 390px: CSS thật = internal x scale nguyên / DPR (present.js:146),
    // KHÔNG phải x0.8125 (giả định DPR 1 — sai, xem DECISIONS Gap 2 r1).
    // Hit 110x88: dọc DPR 2 (scale 1) -> 55x44 CSS; DPR 3 (scale 2) ->
    // 73.3x58.7 CSS; ngang DPR 2 -> 110x88 CSS. Số cũ 110x56 chỉ còn
    // 55x28 / 73.3x37.3 CSS ở dọc — FAIL U6 (đã nới hit lên 88).
    for (const v of CSS_VIEWPORTS) {
      assert.ok(cssSize(hit.w, v.cssW, v.cssH, v.dpr) >= 44 && cssSize(hit.h, v.cssW, v.cssH, v.dpr) >= 44,
        `${name}Hit ${v.name}: ${cssSize(hit.w, v.cssW, v.cssH, v.dpr).toFixed(1)}x${cssSize(hit.h, v.cssW, v.cssH, v.dpr).toFixed(1)} CSS px, thiếu 44`);
    }
  }
  assert.ok(leftHit.x + leftHit.w < rightHit.x, '2 vùng chạm chồng nhau');
});

// ---- Cấp cứu: đèn nhấp nháy ----
test('ambulanceFlashColor: 10 tick đỏ, 10 tick xanh, lặp lại', () => {
  assert.equal(ambulanceFlashColor(0), 'red');
  assert.equal(ambulanceFlashColor(9), 'red');
  assert.equal(ambulanceFlashColor(10), 'blue');
  assert.equal(ambulanceFlashColor(19), 'blue');
  assert.equal(ambulanceFlashColor(20), 'red');
});

// ---- Painter sprite: trong box + phân biệt được ----
/** Ghi lại mọi rect painter vẽ ra. */
function recorder() {
  const rects = [];
  return {
    rects,
    rect: (x, y, w, h, c) => { rects.push({ x, y, w, h, c }); },
  };
}

function assertInBox(rects, x, groundY, w, h, name) {
  for (const r of rects) {
    assert.ok(r.x >= x && r.x + r.w <= x + w, `${name}: rect x vượt box (${r.x}+${r.w} vs ${x}..${x + w})`);
    assert.ok(r.y >= groundY - h && r.y + r.h <= groundY,
      `${name}: rect y vượt box (${r.y}+${r.h} vs ${groundY - h}..${groundY})`);
    assert.ok(r.w > 0 && r.h > 0, `${name}: rect rỗng`);
  }
  assert.ok(rects.length > 0, `${name}: không vẽ gì`);
}

test('paintBike: trong box 24x12 cả 2 hướng; thân đỏ ROOF', () => {
  for (const dir of [1, -1]) {
    const rec = recorder();
    paintBike(rec.rect, 100, 200, dir, 0);
    assertInBox(rec.rects, 100, 200, 24, 12, `bike dir ${dir}`);
    assert.ok(rec.rects.some((r) => r.c === ROOF[1] && r.w >= 18), 'bike: thiếu thân đỏ dài');
    assert.ok(rec.rects.some((r) => r.c === 0xffcd75), 'bike: thiếu đèn trước vàng');
  }
});

test('paintCar: trong box 44x20 cả 2 hướng; thân xanh WATER, khác màu xe máy', () => {
  for (const dir of [1, -1]) {
    const rec = recorder();
    paintCar(rec.rect, 100, 200, dir, 0);
    assertInBox(rec.rects, 100, 200, 44, 20, `car dir ${dir}`);
    assert.ok(rec.rects.some((r) => r.c === WATER[1] && r.w >= 40), 'car: thiếu thân xanh dài');
    assert.ok(rec.rects.some((r) => r.c === 0x73eff7), 'car: thiếu kính sáng');
  }
  // Xe máy và ô tô khác màu thân + khác bề rộng -> phân biệt được ở 1x.
  assert.notEqual(ROOF[1], WATER[1]);
  assert.notEqual(HAZARD_SIZES.bike.w, HAZARD_SIZES.car.w);
});

test('paintThief: trong box 8x16 cả 2 hướng; có mặt nạ đen + áo đỏ sẫm', () => {
  for (const dir of [1, -1]) {
    for (const phase of [0, 1]) {
      const rec = recorder();
      paintThief(rec.rect, 100, 200, dir, phase);
      assertInBox(rec.rects, 100, 200, 8, 16, `thief dir ${dir} phase ${phase}`);
    }
  }
  const rec = recorder();
  paintThief(rec.rect, 100, 200, 1, 0);
  assert.ok(rec.rects.some((r) => r.c === BRICK[1] && r.w >= 6), 'thief: thiếu áo đỏ sẫm');
  assert.ok(rec.rects.some((r) => r.c === INK && r.y >= 200 - 14 && r.w >= 4),
    'thief: thiếu mặt nạ đen ngang mặt');
});

test('paintAmbulance: thân trắng + chữ thập đỏ + bánh', () => {
  const rec = recorder();
  paintAmbulance(rec.rect, 50, 100, 1, 'red');
  assert.ok(rec.rects.some((r) => r.c === ROOF[1] && r.w === 2 && r.h === 6), 'ambulance: thiếu chữ thập đỏ');
  assert.ok(rec.rects.filter((r) => r.c === INK).length >= 2, 'ambulance: thiếu bánh');
  const rec2 = recorder();
  paintAmbulance(rec2.rect, 50, 100, 1, 'blue');
  assert.ok(rec2.rects.some((r) => r.c === 0x41a6f6), 'ambulance: flash xanh không đổi màu đèn');
});
