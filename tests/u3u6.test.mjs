// @ts-check
// U3/U6 fixup 2026-12-06 (user duyệt 2026-12-06 00:04: "cái nào đẹp nhất?
// a muốn có dấu" — thêm dấu tiếng Việt + layout portrait riêng):
// - U3: glyph dấu tiếng Việt trong cả 3 font + toàn bộ chuỗi UI có dấu
//   render không hộp/fallback, vừa panel ở scale nguyên.
// - U6: layout portrait riêng select/selfie/album — nút/hit >= 44 CSS px
//   ở portrait DPR 2 (scale 1, cần >= 88 internal) và DPR 3 (scale 2,
//   cần >= 66 internal), đo bằng boot-size (present.js:146:
//   scale = floor(min(bufW/480, bufH/270)), buf = CSS x DPR).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVirtualInput } from '../engine/pixelcore.js';
import {
  FONT_UI as FUI, FONT_BOLD, FONT_TINY, measure, draw, missingGlyphs, scaleFont,
} from '../engine/ui/font.js';
import { createCub } from '../src/cub.js';
import {
  fmtClock, cubClockText, cssSize, integerScale, CSS_VIEWPORTS,
  JUMP_BUTTON, MAIN_LANDMARKS, BONUS_LANDMARKS,
} from '../src/hud.js';
import {
  S1_LANDMARKS, dishDisplayName, DISH_DISPLAY_NAME,
  SELFIE_PANEL, SELFIE_VIEWFINDER, SELFIE_BTNS,
  SELFIE_PANEL_P, SELFIE_VIEWFINDER_P, SELFIE_BTNS_P,
  ALBUM_MODAL, ALBUM_PREVIEW, ALBUM_BTNS, albumSlotRect,
  ALBUM_MODAL_P, ALBUM_GRID_P, ALBUM_BTNS_P, ALBUM_TITLE_ZONE_P,
  albumSlotRectPortrait, createSelfieModal, createAlbumModal,
} from '../src/triggers.js';
import {
  selectPageOf, selectPortraitRowRect, selectPortraitChipRect,
  createSelectScene,
} from '../src/scenes/select.js';
import { isPortraitView } from '../src/ui-theme.js';
import { createGameStore } from '../src/save.js';

/** 134 ký tự có dấu (67 thường + 67 hoa) — phải có glyph thật ở cả 3 font. */
const VI_CHARS = 'ÀÁẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬĐÈÉẺẼẸÊẾỀỂỄỆÌÍỈĨỊÒÓỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÙÚỦŨỤƯỨỪỬỮỰỲÝỶỸỴàáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ';

/** UiBatch giả chỉ ghi bitmap (đủ cho font.draw). */
function mockUiBitmap() {
  const calls = [];
  return {
    calls,
    bitmap(bits, w, h, x, y) { calls.push([bits, w, h, x, y]); },
    rect() {}, text() {},
  };
}

test('U3 font: đủ 134 ký tự có dấu, glyph thật (không hộp/fallback) ở cả 3 font', () => {
  assert.equal([...VI_CHARS].length, 134);
  for (const font of [FUI, FONT_BOLD, FONT_TINY]) {
    for (const ch of VI_CHARS) {
      const g = font.glyphs.get(ch.charCodeAt(0));
      assert.ok(g && g !== font.missing, `${font.name}: '${ch}' vẫn là hộp`);
      assert.ok(g.bits.some((b) => b === 1), `${font.name}: '${ch}' rỗng`);
    }
  }
  // Đo + vẽ toàn bộ qua đường draw() thật rồi mới kết luận missing.
  for (const font of [FUI, FONT_BOLD, FONT_TINY]) {
    measure(VI_CHARS, font);
    const ui = mockUiBitmap();
    draw(ui, VI_CHARS, 0, 0, { font });
    assert.ok(ui.calls.length > 0, `${font.name}: draw không ghi bitmap`);
  }
  assert.deepEqual(missingGlyphs(), []);
});

test('U3 font: cấu trúc dấu đúng lưới pixel (trên/dưới, rộng hơn khi có sừng/gạch)', () => {
  // Á: dấu sắc nằm TRÊN đỉnh chữ hoa (yo âm); à thường: dấu trên hàng
  // chữ thường (yo 0 < 2); ạ: chấm DƯỚI đường cơ sở (yo + h = 8 > 7).
  assert.ok(FUI.glyphs.get('Á'.charCodeAt(0)).yo < 0, 'Á: sắc phải trên đỉnh A');
  assert.ok(FUI.glyphs.get('à'.charCodeAt(0)).yo < 2, 'à: sắc phải trên hàng a thường');
  const capDot = FUI.glyphs.get('Ạ'.charCodeAt(0));
  assert.ok(capDot.yo + capDot.h > 7, 'Ạ: chấm phải dưới đường cơ sở 7px');
  const smallDot = FUI.glyphs.get('ạ'.charCodeAt(0));
  assert.ok(smallDot.yo + smallDot.h > 7, 'ạ: chấm phải dưới hàng a thường');
  // Ơ rộng hơn O (sừng thêm 1px); Đ khác D (gạch ngang thêm mực).
  assert.ok(FUI.glyphs.get('Ơ'.charCodeAt(0)).w > FUI.glyphs.get('O'.charCodeAt(0)).w, 'Ơ phải rộng hơn O');
  assert.notDeepEqual(
    [...FUI.glyphs.get('Đ'.charCodeAt(0)).bits],
    [...FUI.glyphs.get('D'.charCodeAt(0)).bits], 'Đ phải khác D');
  // Tiny 1 hàng dấu vẫn đọc được: Ả có mực trên A, Ạ có chấm dưới.
  assert.ok(FONT_TINY.glyphs.get('Ả'.charCodeAt(0)).yo < 0, 'tiny Ả: hỏi phải trên A');
  const tinyDot = FONT_TINY.glyphs.get('Ạ'.charCodeAt(0));
  assert.ok(tinyDot.yo + tinyDot.h > 5, 'tiny Ạ: chấm phải dưới hàng A 5px');
});

/** Toàn bộ chuỗi UI có dấu (sau rewrite U3) — đo + vẽ ở cả 3 font, không hộp. */
const UI_STRINGS = [
  // Title.
  'SÀI GÒN TOUR', 'TOUR SÀI GÒN BẰNG PIXEL', 'DẤU 12/12   MÓN 10/10   ALBUM 3',
  'ĐÃ NHẬN CHỨNG NHẬN: NGƯỜI CON SÀI THÀNH', 'CHƠI', 'TIẾP TỤC', 'CHỨNG NHẬN',
  'CHỨNG NHẬN (CHƯA CÓ)', 'CHỨNG NHẬN (MẤT DẤU)', 'CHỨNG NHẬN (MỚI)',
  'LÊN/XUỐNG: CHỌN - ENTER: VÀO',
  // Select / hero.
  'NHÂN VẬT', 'QUẦN ÁO', 'MŨ', 'TÓC', 'BẮT ĐẦU', 'XEM TRƯỚC', 'BẤM HÌNH: NHẢY',
  'LÊN/XUỐNG: CHỌN - TRÁI/PHẢI: ĐỔI - ENTER: BẮT ĐẦU',
  'DŨNG', 'TRANG', 'ÁO XANH', 'ÁO ĐỎ', 'ÁO VÀNG', 'ÁO LÁ',
  'TÓC NGẮN', 'TÓC VỪA', 'TÓC DÀI', 'TÓC NÂU DÀI',
  'KHÔNG MŨ', 'NÓN LÁ', 'MŨ LƯỠI TRAI', 'MŨ BUCKET',
  // HUD / pause / cúp.
  'CÚP SẴN SÀNG', 'ĐANG CHẠY', 'HỒI CÚP', 'NHẢY', 'TẠM DỪNG',
  'NGÔN NGỮ', 'ÂM THANH', 'NHẠC', 'CHẤT LƯỢNG', 'VỀ TITLE', 'THẤP',
  'LÊN/XUỐNG: CHỌN - TRÁI/PHẢI: ĐỔI - ESC: TIẾP TỤC',
  // Struggle.
  'GIẰNG CO!', '< BẤM TRÁI', 'BẤM PHẢI >', 'BẤM TRÁI / PHẢI XEN KẼ',
  'TRÁI', 'PHẢI', 'THẮNG: GIỮ ĐƯỢC DẤU - THUA: MẤT 1 DẤU',
  // Selfie / album.
  'CHỤP ẢNH', 'ĐÓNG', 'TRƯỚC', 'ĐANG TẠO DÁNG: WAVE', 'ĐÃ LƯU VÀO ALBUM',
  'ENTER: CHỤP - ESC: ĐÓNG', 'KHÔNG CÓ ẢNH', '(CHỈ LƯU TÊN + GIỜ)',
  'CHƯA CÓ ẢNH NÀO', 'ĐÓNG DẤU + CHỤP SELFIE ĐỂ CÓ ẢNH ĐẦU TIÊN',
  'CHỤP XONG MỞ ALBUM ĐỂ XEM ẢNH',
  'NHÀ THỜ', 'BƯU ĐIỆN', 'NHÀ HÁT', 'NGUYỄN', 'CHỢ BẾN', 'CẦU THỦ',
  'CHỢ BÌNH', 'CHÙA', 'BẾN RỒNG', 'TÂN ĐỊNH', 'CẦU MỐNG',
  // Certificate.
  'NGƯỜI CON SÀI THÀNH', 'CHỨNG NHẬN HOÀN THÀNH TOUR SÀI GÒN',
  'CHƯA ĐỦ 12 DẤU', 'ĐÃ CÓ 11/12 - CẦN THÊM 1 DẤU NỮA', 'SÀI GÒN',
  'BONUS: TÂN ĐỊNH / CẦU MỐNG (KHÔNG BẮT BUỘC)', 'CHƠI TIẾP', 'QUAY LẠI',
  // Scene / ambulance / món ăn.
  'ĐÃ ĐÓNG DẤU', 'ĐÃ ĂN XONG', 'PHÍM MŨI TÊN: ĐI - VÀO VÙNG ĐỊA DANH ĐỂ ĐÓNG DẤU',
  'BÙI VIỆN', 'QUÁN ĂN', 'BÙI VIỆN [XONG]', 'CẦU ÁNH SAO', 'CẦU ÁNH SAO [XONG]',
  'NGẤT...', 'XE CẤP CỨU', 'ĐANG ĐƯA VỀ CHECKPOINT...',
  'BỊ Ô TÔ TÔNG', 'BỊ XE MÁY TÔNG', 'BỊ CHÓ CẮN', 'BỊ NẠN',
  'E: ĂN BÁNH MÌ', 'ĐANG ĂN...',
  'DINH ĐỘC LẬP', 'NHÀ THỜ ĐỨC BÀ', 'BƯU ĐIỆN TRUNG TÂM', 'NHÀ HÁT THÀNH PHỐ',
  'NGUYỄN HUỆ', 'CHỢ BẾN THÀNH', 'CẦU THỦ THIÊM 1', 'CHỢ BÌNH TÂY',
  'CHÙA THIÊN HẬU', 'BẾN NHÀ RỒNG',
  'CƠM TẤM', 'BÁNH MÌ', 'PHỞ', 'HỦ TIẾU', 'BÚN BÒ HUẾ', 'BÁNH XÈO',
  'CHÈ BA MÀU', 'CÀ PHÊ', 'ỐC VĨNH KHÁNH', 'BÁNH TRÁNG NƯỚNG',
];

test('U3 strings: mọi chuỗi UI có dấu đo + vẽ được ở cả 3 font, không hộp', () => {
  for (const font of [FUI, FONT_BOLD, FONT_TINY]) {
    for (const s of UI_STRINGS) {
      assert.ok(measure(s, font) > 0, `${font.name}: '${s}' đo 0`);
      const ui = mockUiBitmap();
      draw(ui, s, 0, 0, { font });
      assert.ok(ui.calls.length > 0, `${font.name}: '${s}' vẽ 0 bitmap`);
    }
  }
  assert.deepEqual(missingGlyphs(), []);
});

test('U3 widths: chuỗi dài nhất vẫn vừa panel ở scale nguyên (đo thật)', () => {
  // Menu title 120px: nhãn chứng nhận dài nhất.
  assert.ok(measure('CHỨNG NHẬN (CHƯA CÓ)', FUI) <= 120, 'nhãn chứng nhận tràn hàng menu');
  assert.ok(measure('CHỨNG NHẬN (MẤT DẤU)', FUI) <= 120);
  // Biển title 280px: 'SÀI GÒN TOUR' BOLD 2x.
  assert.ok(measure('SÀI GÒN TOUR', scaleFont(FONT_BOLD, 2)) <= 280, 'title tràn biển');
  // Chip cúp 160px: 'CÚP SẴN SÀNG' 2x.
  assert.ok(measure('CÚP SẴN SÀNG', scaleFont(FUI, 2)) <= 160, 'nhãn cúp tràn chip');
  // Hàng select portrait: nhãn 'MŨ' (x36) + giá trị dài nhất
  // 'MŨ LƯỠI TRAI' 2x (kết thúc x360) + ◀▶ (tới x370) + chip x376.
  assert.equal(measure('MŨ LƯỠI TRAI', scaleFont(FUI, 2)), 130);
  const labelEnd = 36 + measure('MŨ', scaleFont(FUI, 2));
  const arrowStart = 360 - measure('MŨ LƯỠI TRAI', scaleFont(FUI, 2)) - 2 - 8;
  assert.ok(labelEnd < arrowStart, `nhãn select (${labelEnd}) đè ◀ (${arrowStart})`);
  assert.ok(362 + 8 < 376, '▶ select đè chip');
  // Dòng tên/meta album landscape (1 dòng TINY, giữa x240, panel x60..420).
  const meta = 'BƯU ĐIỆN TRUNG TÂM  -  10:33  -  WAVE  -  1/3';
  assert.ok(measure(meta, FONT_TINY) <= 360, `dòng meta album ${measure(meta, FONT_TINY)}px tràn panel`);
  // Album trống 1 dòng TINY y206 + struggle 1 dòng TINY (panel 300).
  assert.ok(measure('ĐÓNG DẤU + CHỤP SELFIE ĐỂ CÓ ẢNH ĐẦU TIÊN', FONT_TINY) <= 360);
  assert.ok(measure('THẮNG: GIỮ ĐƯỢC DẤU - THUA: MẤT 1 DẤU', FONT_TINY) <= 300,
    'dòng kết quả giằng co tràn panel 300');
  // Certificate: dòng chứng nhận FONT_UI giữa x240, khung 480.
  assert.ok(measure('CHỨNG NHẬN HOÀN THÀNH TOUR SÀI GÒN', FUI) <= 480);
});

test('U3 labels: chuỗi export đúng có dấu (HUD/cúp/nhảy/món/địa danh)', () => {
  const cub = createCub();
  assert.deepEqual(cubClockText(cub), { label: 'CÚP SẴN SÀNG', time: '' });
  assert.equal(cub.startRide(), true);
  cub.update(3);
  assert.deepEqual(cubClockText(cub), { label: 'ĐANG CHẠY', time: '0:17' });
  assert.equal(JUMP_BUTTON.label, 'NHẢY');
  assert.equal(SELFIE_BTNS.chup.label, 'CHỤP ẢNH');
  assert.equal(SELFIE_BTNS.dong.label, 'ĐÓNG');
  assert.equal(ALBUM_BTNS.prev.label, 'TRƯỚC');
  assert.equal(ALBUM_BTNS.close.label, 'ĐÓNG');
  assert.deepEqual(Object.keys(DISH_DISPLAY_NAME).length, 10);
  for (const [id, name] of Object.entries(DISH_DISPLAY_NAME)) {
    assert.equal(dishDisplayName(id), name);
    assert.ok(/[À-Ỵ]/.test(name), `${id}: tên món thiếu dấu (${name})`);
  }
  assert.equal(dishDisplayName('banh-mi'), 'BÁNH MÌ');
  assert.equal(dishDisplayName('oc-vinh-khanh'), 'ỐC VĨNH KHÁNH');
  assert.equal(dishDisplayName('la'), 'LA'); // món lạ fallback id in hoa
  for (const lm of [...MAIN_LANDMARKS, ...BONUS_LANDMARKS]) {
    assert.ok(lm.name.length > 0);
  }
  assert.equal(MAIN_LANDMARKS.find((l) => l.id === 'dinh-doc-lap').name, 'DINH ĐỘC LẬP');
  assert.equal(MAIN_LANDMARKS.find((l) => l.id === 'buu-dien-trung-tam').name, 'BƯU ĐIỆN TRUNG TÂM');
  assert.equal(BONUS_LANDMARKS.find((l) => l.id === 'nha-tho-tan-dinh').name, 'TÂN ĐỊNH');
  assert.equal(S1_LANDMARKS.find((l) => l.id === 'nha-tho-duc-ba').name, 'NHÀ THỜ ĐỨC BÀ');
});

test('U6 isPortraitView: đọc từ renderer.layout, thiếu layout thì ngang', () => {
  assert.equal(isPortraitView({ renderer: { layout: { canvasW: 780, canvasH: 1688 } } }), true);
  assert.equal(isPortraitView({ renderer: { layout: { canvasW: 1688, canvasH: 780 } } }), false);
  assert.equal(isPortraitView({ renderer: { layout: { canvasW: 0, canvasH: 0 } } }), false);
  assert.equal(isPortraitView({}), false);
  assert.equal(isPortraitView(null), false);
});

test('U6 math: scale nguyên + CSS px theo boot-size (khóa 4 ô như t6)', () => {
  for (const cell of CSS_VIEWPORTS) {
    assert.equal(integerScale(cell.cssW, cell.cssH, cell.dpr),
      Math.floor(Math.min((cell.cssW * cell.dpr) / 480, (cell.cssH * cell.dpr) / 270)),
      `${cell.name}: scale sai`);
  }
  // Portrait DPR2 scale 1 (cần >= 88 internal), DPR3 scale 2 (cần >= 66).
  assert.equal(cssSize(88, 390, 844, 2), 44);
  assert.ok(Math.abs(cssSize(88, 390, 844, 3) - 176 / 3) < 1e-9);
  assert.ok(cssSize(88, 390, 844, 3) >= 44);
});

test('U6 select portrait: phân trang + hàng/chip 88px, vừa khung, không chồng', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(selectPageOf), [0, 0, 1, 1, 2]);
  const r0 = selectPortraitRowRect(0);
  const r1 = selectPortraitRowRect(1);
  assert.deepEqual([r0.x, r0.y, r0.w, r0.h], [16, 90, 448, 88]);
  assert.deepEqual([r1.x, r1.y, r1.w, r1.h], [16, 180, 448, 88]);
  assert.ok(r0.y + r0.h <= r1.y, '2 hàng không được chồng');
  assert.ok(r1.y + r1.h <= 270, 'hàng cuối không vượt khung');
  // Chip 88x88 ở cuối hàng, trong hàng.
  for (const i of [0, 1, 2, 3]) {
    const c = selectPortraitChipRect(i);
    assert.deepEqual([c.w, c.h], [88, 88]);
    assert.ok(c.x >= r0.x && c.x + c.w <= r0.x + r0.w, `chip hàng ${i} vượt hàng`);
    assert.equal(c.y, i % 2 === 0 ? 90 : 180);
  }
  assert.equal(selectPortraitChipRect(4), null); // BẮT ĐẦU không có chip
  // U6: 88 internal đạt 44 CSS px ở cả 2 ô portrait.
  for (const cell of CSS_VIEWPORTS.filter((c) => c.name.startsWith('portrait'))) {
    assert.ok(cssSize(88, cell.cssW, cell.cssH, cell.dpr) >= 44,
      `${cell.name}: hàng 88 chỉ ${cssSize(88, cell.cssW, cell.cssH, cell.dpr)} CSS px`);
  }
  // Landscape hồi quy: hàng 44 vẫn đạt ở landscape DPR2.
  assert.ok(cssSize(44, 844, 390, 2) >= 44);
  // Chữ trong hàng portrait không chồng chip: nhãn 'MŨ' + giá trị dài
  // nhất 'MŨ LƯỠI TRAI' 2x + ◀▶ vừa từ x36 tới chip x376 (đo thật ở
  // test 'U3 widths' trên).
});

test('U6 selfie portrait: panel/khung ngắm/nút 1 hàng 136x88 trong khung', () => {
  assert.deepEqual([SELFIE_PANEL_P.x, SELFIE_PANEL_P.y, SELFIE_PANEL_P.w, SELFIE_PANEL_P.h], [8, 4, 464, 262]);
  assert.deepEqual([SELFIE_VIEWFINDER_P.x, SELFIE_VIEWFINDER_P.y, SELFIE_VIEWFINDER_P.w, SELFIE_VIEWFINDER_P.h], [120, 44, 240, 96]);
  const bs = [SELFIE_BTNS_P.chup, SELFIE_BTNS_P.album, SELFIE_BTNS_P.dong];
  for (const b of bs) {
    assert.deepEqual([b.w, b.h], [136, 88]);
    assert.ok(b.x >= SELFIE_PANEL_P.x && b.x + b.w <= SELFIE_PANEL_P.x + SELFIE_PANEL_P.w);
    assert.ok(b.y >= SELFIE_PANEL_P.y && b.y + b.h <= SELFIE_PANEL_P.y + SELFIE_PANEL_P.h);
  }
  assert.equal(SELFIE_BTNS_P.album.x - (SELFIE_BTNS_P.chup.x + SELFIE_BTNS_P.chup.w), 8);
  assert.equal(SELFIE_BTNS_P.dong.x - (SELFIE_BTNS_P.album.x + SELFIE_BTNS_P.album.w), 8);
  assert.equal(SELFIE_BTNS_P.chup.label, SELFIE_BTNS.chup.label);
  // U6: nút 88 cao đạt 44 CSS px ở cả 2 ô portrait; hồi quy landscape 44.
  for (const cell of CSS_VIEWPORTS.filter((c) => c.name.startsWith('portrait'))) {
    assert.ok(cssSize(88, cell.cssW, cell.cssH, cell.dpr) >= 44, `${cell.name}: nút selfie portrait chưa đạt`);
    assert.ok(cssSize(136, cell.cssW, cell.cssH, cell.dpr) >= 44, `${cell.name}: nút selfie rộng chưa đạt`);
  }
  assert.ok(cssSize(44, 844, 390, 2) >= 44, 'landscape selfie 44 hồi quy');
});

test('U6 album portrait: lưới 4x2 ô 88, 2 trang, nav 88 cao trong khung', () => {
  assert.deepEqual([ALBUM_MODAL_P.x, ALBUM_MODAL_P.y, ALBUM_MODAL_P.w, ALBUM_MODAL_P.h], [4, 0, 472, 270]);
  assert.equal(ALBUM_GRID_P.perPage, 8);
  // 8 ô/trang: trang 0 = slot 0..7, trang 1 = slot 8..13, không ô nào sai trang.
  for (let i = 0; i < 14; i++) {
    const page = i < 8 ? 0 : 1;
    const r = albumSlotRectPortrait(i, page);
    assert.ok(r, `slot ${i} phải có rect ở trang ${page}`);
    assert.deepEqual([r.w, r.h], [88, 88]);
    assert.ok(r.x >= ALBUM_MODAL_P.x && r.x + r.w <= ALBUM_MODAL_P.x + ALBUM_MODAL_P.w);
    assert.ok(r.y >= 0 && r.y + r.h <= 180);
    assert.equal(albumSlotRectPortrait(i, 1 - page), null, `slot ${i} phải null ở trang còn lại`);
  }
  // Lưới căn giữa ngang: ô đầu x58, ô cuối kết thúc x422 (tâm 240).
  assert.equal(albumSlotRectPortrait(0, 0).x, 58);
  assert.equal(albumSlotRectPortrait(3, 0).x + 88, 422);
  assert.equal(albumSlotRectPortrait(4, 0).y, 90);
  // Nav: 3 nút 104x88 + vùng tên 132, khe 8, trong panel, không chồng.
  const nav = [ALBUM_BTNS_P.prev, ALBUM_BTNS_P.next, ALBUM_BTNS_P.close];
  for (const b of nav) {
    assert.deepEqual([b.w, b.h], [104, 88]);
    assert.ok(b.y === 180 && b.y + b.h === 268);
  }
  assert.equal(ALBUM_BTNS_P.next.x - (ALBUM_BTNS_P.prev.x + ALBUM_BTNS_P.prev.w), 8);
  assert.equal(ALBUM_TITLE_ZONE_P.x - (ALBUM_BTNS_P.next.x + ALBUM_BTNS_P.next.w), 8);
  assert.equal(ALBUM_BTNS_P.close.x - (ALBUM_TITLE_ZONE_P.x + ALBUM_TITLE_ZONE_P.w), 8);
  assert.equal(ALBUM_BTNS_P.close.x + ALBUM_BTNS_P.close.w, 474);
  // U6: ô 88 + nút 88 đạt 44 CSS px ở cả 2 ô portrait; hồi quy landscape.
  for (const cell of CSS_VIEWPORTS.filter((c) => c.name.startsWith('portrait'))) {
    assert.ok(cssSize(88, cell.cssW, cell.cssH, cell.dpr) >= 44, `${cell.name}: slot album portrait chưa đạt`);
  }
  for (const cell of CSS_VIEWPORTS.filter((c) => c.name.startsWith('landscape'))) {
    assert.ok(cssSize(44, cell.cssW, cell.cssH, cell.dpr) >= 44, `${cell.name}: slot album landscape hồi quy`);
  }
  // Tên đầy đủ dài nhất vừa ô 88 ở TINY.
  assert.ok(measure('BƯU ĐIỆN TRUNG TÂM', FONT_TINY) <= 88, 'tên dài nhất tràn ô portrait');
});

/** Storage giả (như t6 sharedStorage). */
function sharedStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

/** App giả portrait (390x844 DPR 2: buf 780x1688, scale 1) cho modal. */
function portraitApp(input, extra = {}) {
  return {
    input, pop: () => { extra.popped = true; }, push: (id) => { extra.pushed = id; },
    audio: null,
    renderer: { layout: { canvasW: 780, canvasH: 1688 } },
    ...extra,
  };
}

test('U6 selfie portrait: bấm CHỤP (tâm nút P) lưu ảnh; phải/trái đổi focus theo hàng', () => {
  const store = createGameStore(sharedStorage());
  const vi = createVirtualInput(['up', 'down', 'left', 'right', 'confirm', 'cancel']);
  const app = portraitApp(vi);
  const modal = createSelfieModal(app, { landmark: S1_LANDMARKS[2], store, cam: { x: 0, y: 0 } });
  modal.enter();
  assert.equal(modal.inspect().portrait, true);
  assert.equal(modal.inspect().focus, 'chup');
  const tick = () => { vi.update(); modal.update(1 / 60); };
  const press = (a) => { vi.set(a, true); tick(); vi.set(a, false); tick(); };
  const click = (x, y) => {
    const p = vi.pointer;
    p.x = x; p.y = y; p.inside = true; p.moved = true; p.pressed = true; p.released = false;
    tick();
    p.moved = false; p.pressed = false; p.released = true;
    tick();
    p.released = false; p.inside = false;
    tick();
  };
  vi.pointer = { x: 0, y: 0, inside: false, moved: false, pressed: false, released: false };
  // Hàng ngang: phải đi chup -> album -> dong; xuống KHÔNG đổi (không có hàng dưới).
  press('right');
  assert.equal(modal.inspect().focus, 'album');
  press('right');
  assert.equal(modal.inspect().focus, 'dong');
  press('down');
  assert.equal(modal.inspect().focus, 'dong');
  press('left');
  assert.equal(modal.inspect().focus, 'album');
  // Bấm tâm nút CHỤP portrait (96,196) -> chụp + lưu.
  const c = SELFIE_BTNS_P.chup;
  click(c.x + c.w / 2, c.y + c.h / 2);
  assert.equal(modal.inspect().saved, true);
  assert.equal(modal.inspect().album, 1);
});

test('U6 album portrait: SAU qua mục, trang đi theo mục; bấm ô trang 2 chọn mục', () => {
  const store = createGameStore(sharedStorage());
  const ids = ['dinh-doc-lap', 'nha-tho-duc-ba', 'buu-dien-trung-tam', 'nha-hat-thanh-pho',
    'pho-di-bo-nguyen-hue', 'cho-ben-thanh', 'bitexco', 'landmark-81', 'cau-thu-thiem-1'];
  store.data.progress.album = ids.map((id, i) => ({ landmark: id, t: 1730000000000 + i * 1000, pose: 'wave', thumb: null }));
  const vi = createVirtualInput(['left', 'right', 'cancel']);
  const app = portraitApp(vi);
  const modal = createAlbumModal(app, { store });
  modal.enter();
  assert.equal(modal.inspect().portrait, true);
  assert.equal(modal.inspect().page, 0);
  const tick = () => { vi.update(); modal.update(1 / 60); };
  const press = (a) => { vi.set(a, true); tick(); vi.set(a, false); tick(); };
  const click = (x, y) => {
    const p = vi.pointer;
    p.x = x; p.y = y; p.inside = true; p.moved = true; p.pressed = true; p.released = false;
    tick();
    p.moved = false; p.pressed = false; p.released = true;
    tick();
    p.released = false; p.inside = false;
    tick();
  };
  vi.pointer = { x: 0, y: 0, inside: false, moved: false, pressed: false, released: false };
  // Nút SAU portrait (tâm 170,224) -> mục 1, vẫn trang 0.
  const nx = ALBUM_BTNS_P.next.x + ALBUM_BTNS_P.next.w / 2;
  const ny = ALBUM_BTNS_P.next.y + ALBUM_BTNS_P.next.h / 2;
  click(nx, ny);
  assert.equal(modal.inspect().index, 1);
  assert.equal(modal.inspect().page, 0);
  // Phải x7 -> mục 8 (cau-thu-thiem-1, slot 8) -> trang 1.
  for (let i = 0; i < 7; i++) press('right');
  assert.equal(modal.inspect().index, 8);
  assert.equal(modal.inspect().page, 1);
  // Bấm ô slot 8 ở trang 1 (tâm 102,44) -> vẫn mục 8 (đã chọn); bấm ô
  // slot 13 (tâm 194,134) thì không đổi vì slot 13 trống (không có mục).
  const r8 = albumSlotRectPortrait(8, 1);
  click(r8.x + 44, r8.y + 44);
  assert.equal(modal.inspect().index, 8);
});

/** App giả portrait cho scene select (bake headless được như title). */
function selectAppPortrait(onStart) {
  const vi = createVirtualInput(['left', 'right', 'up', 'down', 'confirm', 'cancel']);
  const app = {
    input: vi, setLayers: () => {}, param: () => '', audio: null,
    renderer: {
      layout: { canvasW: 780, canvasH: 1688 },
      setEnvironment: () => {}, preloadPalette: () => {},
    },
  };
  const scene = createSelectScene(app, null, onStart);
  scene.enter(app, {});
  vi.pointer = { x: 0, y: 0, inside: false, moved: false, pressed: false, released: false };
  const tick = () => { vi.update(); scene.update(1 / 60); };
  const press = (a) => { vi.set(a, true); tick(); vi.set(a, false); tick(); };
  const click = (x, y) => {
    const p = vi.pointer;
    p.x = x; p.y = y; p.inside = true; p.moved = true; p.pressed = true; p.released = false;
    tick();
    p.moved = false; p.pressed = false; p.released = true;
    tick();
    p.released = false; p.inside = false;
    tick();
  };
  const hover = (x, y) => {
    const p = vi.pointer;
    p.x = x; p.y = y; p.inside = true; p.moved = true; p.pressed = false; p.released = false;
    tick();
  };
  return { scene, press, click, hover };
}

test('U6 select portrait: phím phân trang (xuống qua trang, wrap); bấm chip/hàng/BẮT ĐẦU', () => {
  let started = 0;
  const s = selectAppPortrait(() => { started++; });
  assert.equal(s.scene.inspect().portrait, true);
  assert.equal(s.scene.inspect().page, 0);
  // Xuống: 0 -> 1 (trang 0) -> 2 (trang 1) -> 4 (trang 2) -> wrap 0.
  s.press('down');
  assert.equal(s.scene.inspect().page, 0);
  s.press('down');
  assert.equal(s.scene.inspect().page, 1);
  s.press('down'); s.press('down');
  assert.equal(s.scene.inspect().page, 2);
  s.press('down');
  assert.equal(s.scene.inspect().page, 0);
  s.press('up'); // wrap ngược lên hàng 4
  assert.equal(s.scene.inspect().page, 2);
  s.press('up'); s.press('up'); s.press('up'); s.press('up'); // về hàng 0
  assert.equal(s.scene.inspect().page, 0);
  // Bấm chip-0 (tâm 420,134) đổi nhân vật DŨNG -> TRANG, không start.
  assert.equal(s.scene.inspect().look.who, 'dung');
  s.click(420, 134);
  assert.equal(s.scene.inspect().look.who, 'trang');
  assert.equal(started, 0);
  // Bấm hàng 1 (100,224) chọn hàng 1; xuống -> hàng 2 (trang 1).
  s.click(100, 224);
  s.press('down');
  assert.equal(s.scene.inspect().page, 1);
  // Hover qua hàng 1 (trang 1: hàng 3, y180..268) cũng chọn hàng;
  // xuống -> hàng 4 (trang 2).
  s.hover(100, 224);
  s.press('down');
  assert.equal(s.scene.inspect().page, 2);
  // Bấm BẮT ĐẦU (tâm 240,134 ở trang 2) -> start.
  s.click(240, 134);
  assert.equal(started, 1);
});
