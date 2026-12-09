// @ts-check
// T11 — test headless cho logic HUD / certificate / nút nhảy (không cần browser).
// Chạy: node --test tests/t11.test.mjs
// Phần nhìn thấy (title/HUD/menu/certificate/nút nhảy 390px) kiểm bằng ảnh
// render thật ở t11-sheet (chế độ ui) — test này chỉ khóa logic thuần.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGameStore } from '../src/save.js';
import {
  TOTAL_STAMPS, TOTAL_FOOD, MAIN_LANDMARKS, BONUS_LANDMARKS,
  mainStampCount, foodCount, hudCounts, HUD_LAYOUT, JUMP_BUTTON, PAUSE_HIT,
  createTouchJump, withTouchJump, applySettings,
  integerScale, cssSize, CSS_VIEWPORTS,
} from '../src/hud.js';
import {
  canOpenCertificate, markCertificate, earnedMainStamps, earnedBonusStamps,
  certificateTime, playFanfare,
  drawGlyph2x, drawSlotFrame, drawDashedFrame, drawTitlePlaque,
} from '../src/scenes/certificate.js';
import { hasProgress, createTitleScene, drawSignboard, drawLeafSprig, drawFootIcon, drawAlbumIcon } from '../src/scenes/title.js';
import {
  SG_UI_THEME, SG_UI_COLORS, sgThemeColorsInPalette, drawSgPanel,
  drawLandmarkGlyph, LANDMARK_GLYPHS, LANDMARK_GLYPH_IDS,
} from '../src/ui-theme.js';
import { SG_DAY } from '../src/palette-spec.js';
import { measureText, FONT_UI, createVirtualInput } from '../engine/pixelcore.js';

/** Storage dùng chung cho 2 store (giả lập localStorage qua reload). */
function sharedStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

const T = 1730000000000;
/** Store có n stamp chính đầu tiên + m món (timestamp tăng dần). */
function seededStore(nMain = 0, nFood = 0, bonus = 0) {
  const store = createGameStore(sharedStorage());
  for (let i = 0; i < nMain; i++) store.data.progress.stamps[MAIN_LANDMARKS[i].id] = T + i * 1000;
  for (let i = 0; i < bonus; i++) store.data.progress.stamps[BONUS_LANDMARKS[i].id] = T + 500;
  const dishes = ['com-tam', 'banh-mi', 'pho', 'hu-tieu', 'bun-bo-hue', 'banh-xeo', 'che-ba-mau', 'ca-phe-sua-da', 'oc', 'banh-trang-nuong'];
  for (let i = 0; i < nFood; i++) store.data.progress.food[dishes[i]] = T + i;
  store.save();
  return store;
}

// ---- Đăng ký địa danh ----
test('MAIN_LANDMARKS: đúng 12 id duy nhất, gồm 3 id S1 thật (T5)', () => {
  assert.equal(MAIN_LANDMARKS.length, TOTAL_STAMPS);
  const ids = MAIN_LANDMARKS.map((l) => l.id);
  assert.equal(new Set(ids).size, 12);
  for (const id of ['dinh-doc-lap', 'nha-tho-duc-ba', 'buu-dien-trung-tam']) {
    assert.ok(ids.includes(id), `thiếu ${id}`);
  }
  assert.equal(BONUS_LANDMARKS.length, 2);
  for (const b of BONUS_LANDMARKS) assert.ok(!ids.includes(b.id), `bonus ${b.id} trùng main`);
  assert.equal(TOTAL_FOOD, 10);
});

// ---- HUD counts từ save thật ----
test('hudCounts: stamp chính /12, bonus không tính; món /10', () => {
  const store = seededStore(3, 1, 2); // 3 chính + 2 bonus + 1 món
  assert.equal(mainStampCount(store), 3);
  assert.equal(foodCount(store), 1);
  assert.deepEqual(hudCounts(store), { stamps: 3, food: 1, album: 0 });
  const full = seededStore(12, 10, 2);
  assert.deepEqual(hudCounts(full), { stamps: 12, food: 10, album: 0 });
});

test('hasProgress: false khi save trắng, true khi có stamp/món/album/checkpoint', () => {
  const empty = createGameStore(sharedStorage());
  assert.equal(hasProgress(empty), false);
  assert.equal(hasProgress(seededStore(1, 0)), true);
  assert.equal(hasProgress(seededStore(0, 1)), true);
  const cp = createGameStore(sharedStorage());
  cp.data.checkpoint = { scene: 's1', x: 40, y: 200, layer: 0 };
  assert.equal(hasProgress(cp), true);
});

// ---- Menu title: CHUNG NHAN mở khi đủ 12 dấu (Gap 1, T11r2) ----
/** menuRows của màn title với store đã seed (headless: enter() bake được, không cần browser). */
function titleMenuRows(store) {
  const app = {
    input: createVirtualInput(['left', 'right', 'up', 'down', 'confirm', 'cancel']),
    setLayers: () => {},
  };
  const scene = createTitleScene(app, null, {}, store);
  scene.enter(app, {});
  return scene.inspect().menuRows;
}

test('title menu CHUNG NHAN: bật khi 12 dấu chưa certificate, tắt khi <12, bật khi đã có', () => {
  const row = (rows) => rows.find((r) => r.id === 'certificate');
  // 3 dấu: khóa, nhãn (CHUA CO).
  assert.deepEqual(row(titleMenuRows(seededStore(3, 0))),
    { id: 'certificate', index: 2, label: 'CHỨNG NHẬN (CHƯA CÓ)', disabled: true });
  // 12 dấu chưa certificate: BẬT lần đầu, nhãn (MOI) — không '(CHUA CO)' trên nút bật.
  assert.deepEqual(row(titleMenuRows(seededStore(12, 0))),
    { id: 'certificate', index: 2, label: 'CHỨNG NHẬN (MỚI)', disabled: false });
  // 12 dấu + certificate: xem lại, BẬT, nhãn trơn.
  const reviewed = seededStore(12, 0);
  reviewed.data.progress.certificate = true;
  reviewed.save();
  assert.deepEqual(row(titleMenuRows(reviewed)),
    { id: 'certificate', index: 2, label: 'CHỨNG NHẬN', disabled: false });
  // Edge: có certificate nhưng mất 1 dấu (thua giằng co, struggle.js:93
  // delete stamps[lost]) — khóa lại tới khi đóng lại đủ 12, nhãn (MAT
  // DAU); không mở màn khóa bằng nút đang bật.
  const lost = seededStore(11, 0);
  lost.data.progress.certificate = true;
  lost.save();
  assert.deepEqual(row(titleMenuRows(lost)),
    { id: 'certificate', index: 2, label: 'CHỨNG NHẬN (MẤT DẤU)', disabled: true });
  // Mọi nhãn CHUNG NHAN vừa trong hàng menu 120px (đo thật).
  for (const l of ['CHỨNG NHẬN (CHƯA CÓ)', 'CHỨNG NHẬN (MỚI)', 'CHỨNG NHẬN', 'CHỨNG NHẬN (MẤT DẤU)']) {
    assert.ok(measureText(l, FONT_UI) <= 120, `nhãn ${l} tràn hàng menu 120px`);
  }
});

// ---- Bố cục HUD + nút nhảy (hình học, không bịa) ----
test('HUD_LAYOUT: chips + đồng hồ + pause trong 480px, không chồng nhau', () => {
  const boxes = [HUD_LAYOUT.stamps, HUD_LAYOUT.food, HUD_LAYOUT.cub, HUD_LAYOUT.pause];
  for (const b of boxes) {
    assert.ok(b.x >= 0 && b.x + b.w <= 480, `box x ${b.x} w ${b.w} tràn 480`);
    assert.ok(b.y >= 0 && b.y + b.h <= 270, `box y ${b.y} h ${b.h} tràn 270`);
    assert.ok(b.h >= 16, 'chip cao tối thiểu 16px để đọc được');
  }
  const sorted = [...boxes].sort((a, b2) => a.x - b2.x);
  for (let i = 1; i < sorted.length; i++) {
    assert.ok(sorted[i].x >= sorted[i - 1].x + sorted[i - 1].w, '2 chip HUD chồng nhau');
  }
});

test('JUMP_BUTTON (WO-4): trong 480x270, đủ lớn để bấm, không che hàng HUD', () => {
  const b = JUMP_BUTTON;
  assert.ok(b.x >= 0 && b.x + b.w <= 480 && b.y >= 0 && b.y + b.h <= 270, 'nút nhảy tràn frame');
  assert.ok(b.w >= 44 && b.h >= 44, 'nút nhảy tối thiểu 44x44 (ngón tay)');
  // U6: CSS thật = internal x scale nguyên / DPR (present.js:146), KHÔNG
  // phải x0.8125 (giả định DPR 1 — sai, xem DECISIONS Gap 2 r1). 88x88 là
  // mức tối thiểu cho dọc DPR 2 (scale 1 -> 44x44 CSS).
  for (const v of CSS_VIEWPORTS) {
    assert.ok(cssSize(b.w, v.cssW, v.cssH, v.dpr) >= 44 && cssSize(b.h, v.cssW, v.cssH, v.dpr) >= 44,
      `nút nhảy ${v.name}: ${cssSize(b.w, v.cssW, v.cssH, v.dpr).toFixed(1)}x${cssSize(b.h, v.cssW, v.cssH, v.dpr).toFixed(1)} CSS px, thiếu 44`);
  }
  assert.ok(b.y >= HUD_LAYOUT.pause.y + HUD_LAYOUT.pause.h, 'nút nhảy che hàng HUD trên');
  assert.ok(b.x + b.w / 2 > 240, 'nút nhảy phải ở nửa phải (không che giữa màn hình)');
});

test('cssSize (WO-4): scale nguyên theo present.js:146 — số cũ 64x56 FAIL ở dọc', () => {
  // Dọc 390x844: DPR 2 scale 1, DPR 3 scale 2; ngang 844x390 DPR 2 scale 2.
  assert.equal(integerScale(390, 844, 2), 1);
  assert.equal(integerScale(390, 844, 3), 2);
  assert.equal(integerScale(844, 390, 2), 2);
  // Số verifier đo: NHAY cũ 64x56 -> 32x28 (DPR 2) / 42.7x37.3 (DPR 3) CSS.
  assert.equal(cssSize(64, 390, 844, 2), 32);
  assert.equal(cssSize(56, 390, 844, 2), 28);
  assert.ok(Math.abs(cssSize(64, 390, 844, 3) - 42.67) < 0.01);
  assert.ok(Math.abs(cssSize(56, 390, 844, 3) - 37.33) < 0.01);
  // Pause cũ 55x55 -> 27.5 CSS (DPR 2) / 36.7 (DPR 3) — FAIL.
  assert.equal(cssSize(55, 390, 844, 2), 27.5);
  // Số mới 88 -> đúng 44 (DPR 2 dọc), 58.7 (DPR 3 dọc), 88 (ngang).
  assert.equal(cssSize(88, 390, 844, 2), 44);
  assert.ok(Math.abs(cssSize(88, 390, 844, 3) - 58.67) < 0.01);
  assert.equal(cssSize(88, 844, 390, 2), 88);
});

test('PAUSE_HIT (U6): vùng chạm pause 88x88 nội bộ, chứa nút vẽ', () => {
  const p = HUD_LAYOUT.pause;
  for (const v of CSS_VIEWPORTS) {
    assert.ok(cssSize(PAUSE_HIT.w, v.cssW, v.cssH, v.dpr) >= 44 && cssSize(PAUSE_HIT.h, v.cssW, v.cssH, v.dpr) >= 44,
      `vùng chạm pause ${v.name}: ${cssSize(PAUSE_HIT.w, v.cssW, v.cssH, v.dpr).toFixed(1)}x${cssSize(PAUSE_HIT.h, v.cssW, v.cssH, v.dpr).toFixed(1)} CSS px, thiếu 44`);
  }
  assert.ok(PAUSE_HIT.x <= p.x && PAUSE_HIT.y <= p.y
    && PAUSE_HIT.x + PAUSE_HIT.w >= p.x + p.w && PAUSE_HIT.y + PAUSE_HIT.h >= p.y + p.h,
    'vùng chạm phải chứa nút pause vẽ ra');
  assert.ok(PAUSE_HIT.x + PAUSE_HIT.w <= 480 && PAUSE_HIT.y + PAUSE_HIT.h <= 270, 'vùng chạm tràn frame');
  assert.ok(PAUSE_HIT.x >= HUD_LAYOUT.cub.x + HUD_LAYOUT.cub.w, 'vùng chạm pause chồng chip cúp');
});

// ---- Certificate: cửa 12 dấu ----
test('canOpenCertificate: 11 không mở, 12 mở, bonus không tính', () => {
  assert.equal(canOpenCertificate(seededStore(11, 0, 2)), false);
  assert.equal(canOpenCertificate(seededStore(12, 0, 0)), true);
  assert.equal(canOpenCertificate(seededStore(0, 0, 2)), false);
  assert.deepEqual(earnedMainStamps(seededStore(3, 0)), ['dinh-doc-lap', 'nha-tho-duc-ba', 'buu-dien-trung-tam']);
  assert.deepEqual(earnedBonusStamps(seededStore(0, 0, 1)), ['nha-tho-tan-dinh']);
});

test('markCertificate: chưa đủ không ghi, đủ 12 ghi true + reload vẫn còn', () => {
  const st = sharedStorage();
  const a = createGameStore(st);
  for (let i = 0; i < 11; i++) a.data.progress.stamps[MAIN_LANDMARKS[i].id] = T + i;
  a.save();
  assert.equal(markCertificate(a), false);
  assert.equal(a.data.progress.certificate, false);
  a.data.progress.stamps[MAIN_LANDMARKS[11].id] = T + 11;
  a.save();
  assert.equal(markCertificate(a), true);
  assert.equal(a.data.progress.certificate, true);
  const b = createGameStore(st); // reload từ cùng storage
  b.load();
  assert.equal(b.data.progress.certificate, true);
  assert.equal(canOpenCertificate(b), true);
});

test('certificateTime: null khi chưa đủ, = timestamp dấu thứ 12 khi đủ', () => {
  assert.equal(certificateTime(seededStore(11, 0)), null);
  assert.equal(certificateTime(seededStore(12, 0)), T + 11 * 1000);
});

// ---- Fanfare ----
test('playFanfare: 4 nốt khi sfx bật, 0 khi sfx tắt hoặc không có audio', () => {
  let calls = 0;
  const app = { audio: { note: () => { calls++; return 0.6; } } };
  const store = seededStore(12, 0);
  assert.equal(playFanfare(app, store), 4);
  assert.equal(calls, 4);
  store.data.settings.sfx = false;
  assert.equal(playFanfare(app, store), 0);
  assert.equal(playFanfare({}, store), 0);
  assert.equal(playFanfare(null, store), 0);
});

// ---- Nút nhảy: proxy input ----
function fakeBaseInput() {
  return {
    has: () => true,
    down: (a) => a === 'left',
    pressed: (a) => a === 'left',
    buffered: (a) => a === 'left',
    consume: () => {},
    axisX: () => -1,
    axisY: () => 0,
    pointer: { x: 1, y: 2 },
    script: { timeline: () => {} },
  };
}

test('withTouchJump: nút OR vào jump, consume xóa cạnh, pause bị che khỏi hero', () => {
  const touch = createTouchJump();
  const proxy = withTouchJump(fakeBaseInput(), touch);
  assert.equal(proxy.down('jump'), false);
  assert.equal(proxy.buffered('jump', 0.1), false);
  touch.press();
  assert.equal(proxy.down('jump'), true);
  assert.equal(proxy.pressed('jump'), true);
  assert.equal(proxy.buffered('jump', 0.1), true);
  proxy.consume('jump');
  assert.equal(proxy.pressed('jump'), false);
  assert.equal(proxy.buffered('jump', 0.1), false);
  assert.equal(proxy.down('jump'), true); // vẫn đang giữ: down theo held
  touch.release();
  assert.equal(proxy.down('jump'), false);
  // Pause: HUD giữ, hero không thấy pressed('pause') dù base có.
  const base2 = fakeBaseInput();
  base2.pressed = () => true;
  assert.equal(withTouchJump(base2, touch).pressed('pause'), false);
  // Action khác đi thẳng + axis/pointer/script passthrough.
  assert.equal(proxy.down('left'), true);
  assert.equal(proxy.pressed('left'), true);
  assert.equal(proxy.axisX(), -1);
  assert.equal(proxy.pointer.x, 1);
  assert.equal(typeof proxy.script.timeline, 'function');
});

// ---- applySettings ----
test('applySettings: sfx/music tắt → volume 0; quality auto → AUTO, cao → high', () => {
  const volumes = {};
  let auto = false;
  let tier = null;
  const app = {
    audio: { setVolume: (bus, v) => { volumes[bus] = v; } },
    renderer: { setAutoQuality: () => { auto = true; }, setQuality: (q) => { tier = q; } },
  };
  applySettings(app, { sfx: false, music: true, quality: 'auto' });
  assert.equal(volumes.sfx, 0);
  assert.equal(volumes.music, 1);
  assert.equal(auto, true);
  auto = false;
  applySettings(app, { sfx: true, music: false, quality: 'high' });
  assert.equal(volumes.sfx, 1);
  assert.equal(volumes.music, 0);
  assert.equal(tier, 'high');
  assert.equal(auto, false);
  // Không audio/renderer: không throw.
  applySettings({}, { sfx: true, music: true, quality: 'low' });
  applySettings(null, {});
});

// ---- Theme Sài Gòn duy nhất (UI-BENCHMARK U1/U2/U5, fixup T11) ----
test('SG_UI_THEME: đúng 1 theme, mọi màu đều trong palette khóa SG-DAY', () => {
  assert.equal(sgThemeColorsInPalette(), true);
  for (const [k, v] of Object.entries(SG_UI_COLORS)) {
    if (k === 'fillAlpha') continue; // độ mờ, không phải màu
    if (typeof v === 'number') assert.ok(SG_DAY.includes(v), `màu ${k}=${v.toString(16)} ngoài SG_DAY`);
  }
  // Khung stepped 2 tone + ornament góc (U2): cut 2, frame != frameLo.
  assert.equal(SG_UI_THEME.panels.window.cut, 2);
  assert.equal(SG_UI_THEME.panels.window.ornament, true);
  assert.notEqual(SG_UI_THEME.panels.window.frame, SG_UI_THEME.panels.window.frameLo);
  assert.equal(SG_UI_THEME.panels.window.frame, 0xb13e53);
  assert.equal(SG_UI_THEME.panels.window.frameLo, 0x5d275d);
  // Chữ: tối đa 2 cỡ UI + 1 cỡ title — theme chỉ dùng FONT_UI/FONT_TINY.
  assert.equal(SG_UI_THEME.font, FONT_UI);
});

test('LANDMARK_GLYPHS: 12 chính + 2 bonus, mỗi glyph 12x12, chỉ # và ., phân biệt', () => {
  assert.deepEqual([...LANDMARK_GLYPH_IDS].sort(),
    [...MAIN_LANDMARKS.map((l) => l.id), ...BONUS_LANDMARKS.map((l) => l.id)].sort());
  const seen = new Set();
  for (const id of LANDMARK_GLYPH_IDS) {
    const g = LANDMARK_GLYPHS[id];
    assert.equal(g.length, 12, `${id}: glyph phải 12 hàng`);
    let filled = 0;
    for (const row of g) {
      assert.equal(row.length, 12, `${id}: hàng phải 12 ký tự`);
      assert.ok(/^[#.]{12}$/.test(row), `${id}: chỉ được # và .`);
      filled += [...row].filter((c) => c === '#').length;
    }
    assert.ok(filled >= 20, `${id}: glyph quá ít nét (${filled})`);
    const key = g.join('\n');
    assert.ok(!seen.has(key), `${id}: glyph trùng với landmark khác`);
    seen.add(key);
  }
});

/** UiBatch giả ghi lại mọi rect/px (đủ cho panel() + icon + glyph). */
function mockUi() {
  const calls = [];
  return {
    calls,
    rect: (x, y, w, h, c, a = 1) => { calls.push(['rect', x, y, w, h, c, a]); },
    px: (x, y, c, a = 1) => { calls.push(['px', x, y, c, a]); },
  };
}

test('drawSgPanel: panel có texture xác định (gọi 2 lần giống nhau, có chấm)', () => {
  const a = mockUi();
  const b = mockUi();
  drawSgPanel(a, 10, 10, 100, 60);
  drawSgPanel(b, 10, 10, 100, 60);
  assert.deepEqual(a.calls, b.calls, 'texture panel phải xác định, không random');
  // Chấm texture (vàng 0xffcd75 / đá 0x94b0c2) — panel() tự nó cũng vẽ px
  // (ornament góc + joint khung) nên lọc theo màu texture.
  const dots = a.calls.filter((c) => c[0] === 'px' && (c[3] === 0xffcd75 || c[3] === 0x94b0c2));
  assert.ok(dots.length > 20, `panel 100x60 phải có texture (chỉ ${dots.length} chấm)`);
  for (const [, x, y] of dots) {
    assert.ok(x >= 13 && x < 107 && y >= 13 && y < 67, 'chấm texture tràn khung panel');
  }
  // Wood: có vạch vân ngang.
  const w = mockUi();
  drawSgPanel(w, 10, 10, 100, 60, SG_UI_THEME, 'wood');
  const planks = w.calls.filter((c) => c[0] === 'rect' && c[3] === 94 && c[4] === 1);
  assert.ok(planks.length >= 4, 'bảng gỗ phải có vạch vân ngang');
});

test('drawLandmarkGlyph: vẽ đúng số nét # trong glyph, không vẽ ngoài 12x12', () => {
  const ui = mockUi();
  drawLandmarkGlyph(ui, 100, 50, 'dinh-doc-lap', 0xb13e53);
  const expected = LANDMARK_GLYPHS['dinh-doc-lap'].join('').split('').filter((c) => c === '#').length;
  assert.equal(ui.calls.length, expected);
  for (const [, x, y, c] of ui.calls) {
    assert.ok(x >= 100 && x < 112 && y >= 50 && y < 62, 'glyph tràn 12x12');
    assert.equal(c, 0xb13e53);
  }
  // Id lạ: không vẽ gì, không throw.
  const ui2 = mockUi();
  drawLandmarkGlyph(ui2, 0, 0, 'khong-co', 0xb13e53);
  assert.equal(ui2.calls.length, 0);
});

test('HUD chips: icon 10px + chữ vừa trong chip (đo bằng measureText thật)', () => {
  // DAU 12/12: icon ở x+4 (10px) + chữ ở x+17 phải vừa chip 92.
  const stampText = measureText('DẤU 12/12', FONT_UI);
  assert.ok(17 + stampText <= HUD_LAYOUT.stamps.w, `chữ stamp ${stampText}px tràn chip 92`);
  const foodText = measureText('MÓN 10/10', FONT_UI);
  assert.ok(17 + foodText <= HUD_LAYOUT.food.w, `chữ món ${foodText}px tràn chip 84`);
  // Đồng hồ dài nhất: DANG CHAY 0:17 (14 ký tự) vừa chip 116.
  const clockText = measureText('ĐANG CHẠY 0:17', FONT_UI);
  assert.ok(17 + clockText <= HUD_LAYOUT.cub.w, `chữ đồng hồ ${clockText}px tràn chip 116`);
});

// ---- UI fixup r1 (vòng rà title/certificate): biển vàng + glyph 2x + ô bonus viền đứt ----
/** UiBatch giả ghi cả bitmap (uiText vẽ chữ bằng ui.bitmap). */
function mockUiFull() {
  const calls = [];
  return {
    calls,
    rect: (x, y, w, h, c, a = 1) => { calls.push(['rect', x, y, w, h, c, a]); },
    px: (x, y, c, a = 1) => { calls.push(['px', x, y, c, a]); },
    bitmap: (...a) => { calls.push(['bitmap', ...a]); },
  };
}

test('UI fixup r1: biển vàng + glyph 2x + ô bonus viền đứt (presentation)', () => {
  // Biển vàng: xác định (2 lần giống nhau), nền vàng 0xffcd75, dải ngói
  // đỏ-cam trên đỉnh, khung gạch — không tràn khung 280x48 (+ ngói 6px).
  const a = mockUi();
  const b = mockUi();
  drawSignboard(a, 100, 18, 280, 48);
  drawSignboard(b, 100, 18, 280, 48);
  assert.deepEqual(a.calls, b.calls, 'biển phải xác định, không random');
  const fill = a.calls.filter((c) => c[0] === 'rect' && c[5] === 0xffcd75);
  assert.ok(fill.some((c) => c[3] === 274 && c[4] === 42), 'biển phải có nền vàng 0xffcd75');
  const tiles = a.calls.filter((c) => c[0] === 'rect' && c[2] === 12 && (c[5] === 0xb13e53 || c[5] === 0xef7d57));
  assert.ok(tiles.length >= 30, `dải ngói phải đủ viên (${tiles.length})`);
  for (const call of a.calls) {
    if (call[0] === 'rect') {
      const [, x, y, w, h] = call;
      assert.ok(x >= 100 && x + w <= 380 && y >= 12 && y + h <= 66, 'biển tràn khung');
    } else {
      const [, x, y] = call;
      assert.ok(x >= 100 && x < 380 && y >= 12 && y < 66, 'chấm texture tràn biển');
    }
  }
  // Lá 2 bên + icon chân/album: vẽ trong khung, không throw, đúng màu.
  const leaf = mockUi();
  drawLeafSprig(leaf, 84, 26, false);
  assert.ok(leaf.calls.some((c) => c[0] === 'rect' && c[5] === 0x38b764), 'lá phải có màu xanh lá');
  const foot = mockUi();
  drawFootIcon(foot, 170, 149);
  assert.ok(foot.calls.length >= 3, 'dấu chân phải có ngón + lòng + gót');
  const alb = mockUi();
  drawAlbumIcon(alb, 170, 149);
  assert.ok(alb.calls.some((c) => c[0] === 'rect' && c[5] === 0xf4f4f4), 'album phải có trang giấy');
  // Glyph 2x: mỗi # thành 1 rect 2x2, đúng số nét, trong 24x24.
  const g = mockUi();
  drawGlyph2x(g, 200, 100, 'nha-tho-duc-ba', 0xb13e53);
  const expected = LANDMARK_GLYPHS['nha-tho-duc-ba'].join('').split('').filter((c) => c === '#').length;
  assert.equal(g.calls.length, expected);
  for (const [, x, y, w, h, c] of g.calls) {
    assert.equal(w, 2);
    assert.equal(h, 2);
    assert.ok(x >= 200 && x < 224 && y >= 100 && y < 124, 'glyph 2x tràn 24x24');
    assert.equal(c, 0xb13e53);
  }
  // Id lạ: không vẽ gì, không throw.
  const g2 = mockUi();
  drawGlyph2x(g2, 0, 0, 'khong-co', 0xb13e53);
  assert.equal(g2.calls.length, 0);
  // Ô bonus viền đứt: nhiều đoạn ngắn, không viền liền.
  const d = mockUi();
  drawDashedFrame(d, { x: 100, y: 100, w: 40, h: 40 }, 0xef7d57);
  assert.ok(d.calls.length > 8, 'viền đứt phải có nhiều đoạn');
  for (const [, , , w, h] of d.calls) assert.ok(w <= 4 && h <= 4, 'đoạn viền đứt dài quá 4px');
  // Khung ô: viền + nền.
  const s = mockUi();
  drawSlotFrame(s, { x: 100, y: 100, w: 40, h: 40 }, 0x94b0c2, 0x1a1c2c);
  assert.ok(s.calls.some((c) => c[0] === 'rect' && c[3] === 40 && c[4] === 40 && c[5] === 0x94b0c2));
  assert.ok(s.calls.some((c) => c[0] === 'rect' && c[3] === 36 && c[4] === 36 && c[5] === 0x1a1c2c));
  // Biển tiêu đề chứng nhận: vàng + khung gạch + có chữ (bitmap).
  const t = mockUiFull();
  drawTitlePlaque(t, 'NGƯỜI CON SÀI THÀNH');
  assert.ok(t.calls.some((c) => c[0] === 'rect' && c[5] === 0xffcd75), 'biển tiêu đề phải nền vàng');
  assert.ok(t.calls.some((c) => c[0] === 'bitmap'), 'biển tiêu đề phải có chữ');
});
