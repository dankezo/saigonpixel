// @ts-check
// T11 fixup UI — Theme Sài Gòn duy nhất cho cả game (UI-BENCHMARK.md U1,
// user duyệt 2026-12-05 10:35: "Duyệt chuẩn U, làm lại UI đi").
//
// Trước fixup, mỗi scene tự copy theme navy `fill 0x1a1c2c` (hud.js,
// title.js, certificate.js, select.js, struggle.js, triggers.js) hoặc gọi
// createUiTheme() không tham số (xám mặc định 0x1c1c20) — U1 FAIL, panel
// phẳng + viền 1px — U2 FAIL. Từ đây CHỈ file này gọi createUiTheme cho
// game: mọi màn hình T11 (title, certificate, HUD, pause) dùng SG_UI_THEME
// + drawSgPanel. Các scene khác (select, struggle, triggers, s1, t3-mover,
// s6, s7) vẫn còn theme riêng — migrate từng task sau (ghi ở DECISIONS.md),
// không sửa trong T11.
//
// Màu CHỈ từ palette đã khóa SG-DAY (Sweetie 16, src/palette-spec.js):
// giấy trắng 0xf4f4f4, khung gạch 0xb13e53 / mận 0x5d275d, vàng
// 0xffcd75, cá hồi 0xef7d57, mực 0x1a1c2c, lá 0x38b764/0xa7f070,
// đá 0x566c86/0x94b0c2. Không màu ngoài palette.
import { createUiTheme, panel } from '../engine/pixelcore.js';
import { SG_DAY } from './palette-spec.js';

/** Màu theme Sài Gòn — mọi giá trị đều là thành viên SG_DAY (test kiểm). */
export const SG_UI_COLORS = Object.freeze({
  ink: 0x1a1c2c, fill: 0xf4f4f4, fillAlpha: 0.96, cell: 0xffcd75,
  frame: 0xb13e53, frameLo: 0x5d275d, inner: 0xef7d57,
  text: 0x1a1c2c, textHi: 0xb13e53, textDim: 0x566c86, textOff: 0x94b0c2,
  accent: 0xef7d57, barFrom: 0x38b764, barTo: 0xa7f070,
  ghost: 0xf4f4f4, keyCap: 0xffcd75, keyLip: 0x5d275d, keyLegend: 0x1a1c2c,
});

/**
 * Theme duy nhất của game. Khung stepped 2 tone (cut 2: gạch sáng trên,
 * mận tối dưới) + ornament góc (cornerOrnament của engine) + shadow mực
 * 1px cho chữ (U3: chữ trên gameplay có outline/shadow tối).
 * Button states (idle/hover/press/disabled) engine tự suy từ panels.tag
 * (U6) — không tự vẽ nút riêng.
 */
export const SG_UI_THEME = createUiTheme({
  ...SG_UI_COLORS,
  panels: {
    window: {
      fill: SG_UI_COLORS.fill, fillAlpha: 0.96,
      frame: SG_UI_COLORS.frame, frameLo: SG_UI_COLORS.frameLo,
      inner: SG_UI_COLORS.inner, cut: 2, ornament: true, accent: SG_UI_COLORS.accent,
    },
    tag: {
      fill: SG_UI_COLORS.cell, fillAlpha: 0.96,
      frame: SG_UI_COLORS.frameLo, frameLo: SG_UI_COLORS.frameLo,
      inner: null, cut: 1,
    },
    cell: {
      fill: SG_UI_COLORS.cell, frame: SG_UI_COLORS.frameLo,
      inner: null, cut: 1,
    },
    strip: {
      fill: SG_UI_COLORS.fill, fillAlpha: 0.9,
      frame: SG_UI_COLORS.frame, frameLo: SG_UI_COLORS.frame,
      inner: null, cut: 0,
    },
  },
});

/**
 * Dọc hay ngang (U6 portrait, user duyệt 2026-12-06): canvas chỉ set
 * kích thước lúc boot nên hướng cố định cả phiên — đọc từ layout của
 * renderer (canvasW < canvasH = dọc); layout chưa có (trước render đầu)
 * thì mặc định ngang.
 * @param {any} app
 */
export function isPortraitView(app) {
  const l = app && app.renderer && app.renderer.layout;
  if (!l || !l.canvasW || !l.canvasH) return false;
  return l.canvasW < l.canvasH;
}

/** Mọi màu theme đều nằm trong SG_DAY — verifier U1 kiểm bằng test này. */
export function sgThemeColorsInPalette() {
  return Object.entries(SG_UI_COLORS)
    // fillAlpha là độ mờ (0..1), không phải màu — bỏ qua.
    .filter(([k, v]) => k !== 'fillAlpha' && typeof v === 'number')
    .every(([, c]) => SG_DAY.includes(c));
}

/**
 * Hash giả-ngẫu nhiên xác định từ tọa độ (không Math.random — texture
 * panel phải giống nhau mọi frame, mọi lần chạy).
 */
function hash2(x, y) {
  // Trộn bit kiểu integer hash (Math.imul): bản cũ (x*37 + y*91) % 7 suy
  // biến vì bước lưới 7 trùng modulo 7 (91/98 ô cùng một giá trị).
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) % 7;
}

/**
 * Panel Sài Gòn (U2/U4): khung stepped + ornament của engine + fill có
 * texture — không panel nào chỉ là fill phẳng + viền 1px.
 * kind 'paper': chấm giấy (vàng nhạt + đá, mật độ thấp, không át chữ).
 * kind 'wood': vân gỗ (vạch ngang mỗi 9px + chấm thớ) cho bảng hiệu title.
 * @param {any} ui UiBatch (drawUi) @param {number} x @param {number} y
 * @param {number} w @param {number} h @param {any} [theme] @param {'paper'|'wood'} [kind]
 */
export function drawSgPanel(ui, x, y, w, h, theme = SG_UI_THEME, kind = 'paper') {
  panel(ui, x, y, w, h, theme.panels.window);
  const x0 = x + 3, y0 = y + 3, x1 = x + w - 3, y1 = y + h - 3;
  if (kind === 'wood') {
    for (let py = y0 + 8; py < y1; py += 9) {
      ui.rect(x0, py, x1 - x0, 1, 0xef7d57, 0.35);
    }
  }
  for (let gy = y0; gy < y1; gy += 8) {
    for (let gx = x0; gx < x1; gx += 7) {
      const hh = hash2(gx, gy);
      if (hh === 0) ui.px(gx, gy, 0xffcd75, 0.6);
      else if (hh === 1) ui.px(gx, gy, 0x94b0c2, 0.4);
    }
  }
}

/**
 * Chip HUD vàng (U7/U9): nền vàng 0xffcd75 + khung mận + vạch trạng thái
 * 1px trên cùng. Chữ mực trên vàng, icon + số mã hóa kép (màu + hình).
 * @param {any} ui @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {number} stripColor màu vạch trạng thái @param {any} [theme]
 */
export function drawSgChip(ui, x, y, w, h, stripColor, theme = SG_UI_THEME) {
  panel(ui, x, y, w, h, theme.panels.tag);
  ui.rect(x, y, w, 1, stripColor, 1);
}

// ---- Icon 10x10 cho HUD (U7: ý nghĩa mã hóa kép, không chỉ số) ----

/** Con dấu đỏ: khung vuông + mặt trắng + tâm đỏ (stamp x/12). */
export function drawStampIcon(ui, x, y, color = 0xb13e53) {
  ui.rect(x, y, 10, 10, color, 1);
  ui.rect(x + 2, y + 2, 6, 6, 0xf4f4f4, 1);
  ui.rect(x + 4, y + 4, 2, 2, color, 1);
}

/** Bát phở: vành + thân + 2 đũa (món x/10). */
export function drawFoodIcon(ui, x, y) {
  ui.rect(x, y + 5, 10, 4, 0xb13e53, 1);
  ui.rect(x, y + 4, 10, 1, 0xef7d57, 1);
  ui.px(x + 3, y + 1, 0x1a1c2c, 1); ui.px(x + 4, y + 2, 0x1a1c2c, 1);
  ui.px(x + 7, y + 1, 0x1a1c2c, 1); ui.px(x + 6, y + 2, 0x1a1c2c, 1);
}

/** Xe cúp mini: 2 bánh + khung (đồng hồ cúp). */
export function drawCupIcon(ui, x, y, color = 0x1a1c2c) {
  ui.rect(x, y + 6, 3, 3, color, 1);
  ui.rect(x + 7, y + 6, 3, 3, color, 1);
  ui.rect(x + 1, y + 4, 8, 1, color, 1);
  ui.rect(x + 4, y + 2, 2, 2, color, 1);
}

// ---- Glyph địa danh 12x12 cho ô dấu chứng nhận (U5) ----
//
// Mỗi landmark một silhouette riêng (cung điện / tháp chuông nhà thờ /
// vòm bưu điện / mái vòm nhà hát / đèn phố đi bộ / tháp đồng hồ chợ /
// tháp Bitexco / tháp Landmark 81 / cầu dây văng / mái chợ Bình Tây /
// mái chùa Thiên Hậu / sừng rồng Bến Nhà Rồng) — không còn 12 dấu đỏ
// giống hệt nhau. '#' = nét, '.' = trống. Test kiểm 12x12 + phân biệt.
export const LANDMARK_GLYPHS = Object.freeze({
  'dinh-doc-lap': [
    '....####....',
    '...######...',
    '..########..',
    '.##########.',
    '.##########.',
    '.#..#..#..#.',
    '.#..#..#..#.',
    '.#..#..#..#.',
    '.##########.',
    '............',
    '............',
    '............',
  ],
  'nha-tho-duc-ba': [
    '.....#......',
    '....###.....',
    '....###.....',
    '....#.#.....',
    '...#####....',
    '..#######...',
    '..##...##...',
    '..##...##...',
    '..##...##...',
    '..#######...',
    '............',
    '............',
  ],
  'buu-dien-trung-tam': [
    '...######...',
    '..########..',
    '..##....##..',
    '..##.##.##..',
    '..##.##.##..',
    '..########..',
    '..##....##..',
    '..########..',
    '............',
    '............',
    '............',
    '............',
  ],
  'nha-hat-thanh-pho': [
    '.....##.....',
    '....####....',
    '...######...',
    '..########..',
    '..########..',
    '..#.#..#.#..',
    '..#.#..#.#..',
    '..########..',
    '............',
    '............',
    '............',
    '............',
  ],
  'pho-di-bo-nguyen-hue': [
    '....#.......',
    '....#.......',
    '...###......',
    '....#.......',
    '....#.......',
    '..#######...',
    '..#######...',
    '..#######...',
    '............',
    '............',
    '............',
    '............',
  ],
  'cho-ben-thanh': [
    '.....##.....',
    '....####....',
    '....#.##....',
    '....####....',
    '..########..',
    '..########..',
    '..##....##..',
    '..##....##..',
    '..########..',
    '............',
    '............',
    '............',
  ],
  bitexco: [
    '....####....',
    '....####....',
    '...######...',
    '...######...',
    '...######...',
    '....####....',
    '....####....',
    '...######...',
    '............',
    '............',
    '............',
    '............',
  ],
  'landmark-81': [
    '.....#......',
    '.....#......',
    '....###.....',
    '....###.....',
    '...#####....',
    '...#####....',
    '...#####....',
    '..#######...',
    '............',
    '............',
    '............',
    '............',
  ],
  'cau-thu-thiem-1': [
    '.#........#.',
    '.##......##.',
    '..#......#..',
    '..##....##..',
    '...######...',
    '..########..',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
  ],
  'cho-binh-tay': [
    '..########..',
    '.##########.',
    '..##....##..',
    '..##....##..',
    '..########..',
    '..##....##..',
    '..########..',
    '............',
    '............',
    '............',
    '............',
    '............',
  ],
  'chua-thien-hau': [
    '.....##.....',
    '....####....',
    '..########..',
    '...######...',
    '..########..',
    '...######...',
    '....####....',
    '....####....',
    '............',
    '............',
    '............',
    '............',
  ],
  'ben-nha-rong': [
    '..#......#..',
    '..##....##..',
    '..########..',
    '..########..',
    '..##....##..',
    '..##....##..',
    '..########..',
    '............',
    '............',
    '............',
    '............',
    '............',
  ],
  // Bonus (không bắt buộc nhưng vẫn có glyph riêng — ô bonus trống thì
  // hiện ghost, không để trống).
  'nha-tho-tan-dinh': [
    '.....##.....',
    '.....##.....',
    '....####....',
    '....####....',
    '...######...',
    '..########..',
    '..##....##..',
    '..##....##..',
    '..########..',
    '............',
    '............',
    '............',
  ],
  'cau-mong': [
    '............',
    '...######...',
    '..########..',
    '..##....##..',
    '.###....###.',
    '.##########.',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
  ],
});

/** Id glyph = 12 id MAIN_LANDMARKS + 2 bonus (test kiểm). */
export const LANDMARK_GLYPH_IDS = Object.freeze(Object.keys(LANDMARK_GLYPHS));

/**
 * Vẽ glyph địa danh 12x12 tại (x, y) — nét màu `color`, alpha 1 mặc định
 * (ghost chưa có dấu: alpha 0.45, màu đá).
 * @param {any} ui @param {number} x @param {number} y @param {string} id
 * @param {number} [color] @param {number} [alpha]
 */
export function drawLandmarkGlyph(ui, x, y, id, color = 0xb13e53, alpha = 1) {
  const g = LANDMARK_GLYPHS[id];
  if (!g) return;
  for (let r = 0; r < g.length; r++) {
    const row = g[r];
    for (let c = 0; c < row.length; c++) {
      if (row[c] === '#') ui.px(x + c, y + r, color, alpha);
    }
  }
}
