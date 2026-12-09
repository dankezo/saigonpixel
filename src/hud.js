// @ts-check
// T9b — HUD đồng hồ hồi cúp (chỉ phần cúp; HUD đầy đủ — stamp/món/
// menu/title/certificate — thuộc T11, không làm ở đây).
//
// SPEC §6.4 (số đã chốt): cúp hồi 60s (COOLDOWN) → chạy 20s (RIDE).
// Đồng hồ hiển thị đúng giây còn lại của phase hiện tại: ceil(timeLeft)
// nên số nhảy đúng mỗi giây (59.9s hiện 1:00, 42.0s hiện 0:42). READY
// (có xe ngay, chưa chạy) hiện "CUP SAN SANG", không hiện số.
// Mọi số lấy từ createCub (src/cub.js, T9a) — file này chỉ format + vẽ.
//
// FIXUP UI T11 (UI-BENCHMARK U1/U9): chip đồng hồ + chip số liệu đổi nền
// sang chip vàng SG_UI_THEME (src/ui-theme.js) — logic số (fmtClock /
// cubClockText) KHÔNG đổi, test T9b giữ nguyên. Màu chữ theo trạng thái
// đổi cho đọc được trên nền vàng (READY gạch, RIDE teal, COOLDOWN đá).
import { uiText, measureText, font as pxFont } from '../engine/pixelcore.js';
import {
  SG_UI_THEME, drawStampIcon, drawFoodIcon, drawCupIcon,
} from './ui-theme.js';

/** Chip đồng hồ cúp (frame 480x270) — WO-1/WO-6: rộng 160 để chứa nhãn
 * 2x / giờ 3x, cao 30 để số 3x (21px) vừa + viền. */
export const CUB_CLOCK = Object.freeze({ w: 160, h: 30 });

/** "1:00" / "0:42" / "0:05" từ số giây (làm tròn lên — đúng giây). */
export function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Text đồng hồ cúp theo state machine T9a (pure, test được headless).
 * ready → { label: 'CÚP SẴN SÀNG', time: '' }
 * ride → { label: 'ĐANG CHẠY', time: fmtClock(rideT) }
 * cooldown → { label: 'HỒI CÚP', time: fmtClock(cooldownT) }
 * @param {any} cub createCub() (src/cub.js)
 */
export function cubClockText(cub) {
  if (cub.state === 'ride') return { label: 'ĐANG CHẠY', time: fmtClock(cub.timeLeft) };
  if (cub.state === 'cooldown') return { label: 'HỒI CÚP', time: fmtClock(cub.timeLeft) };
  return { label: 'CÚP SẴN SÀNG', time: '' };
}

/**
 * Vẽ chip đồng hồ cúp tại (x, y) — chip vật liệu SG (WO-2) + chữ lớn
 * (WO-6): nhãn trạng thái 1x/2x, GIỜ ĐẾM NGƯỢC 3x để đọc được ở squint.
 * READY: "CUP SAN SANG" 2x (134px, vừa chip 160). RIDE/COOLDOWN: nhãn 1x
 * + giờ 3x (51px). Logic số giữ nguyên từ cubClockText (T9b).
 * @param {any} ui UiBatch (drawUi) @param {any} cub createCub()
 * @param {number} x @param {number} y
 */
export function drawCubClock(ui, cub, x, y) {
  const { label, time } = cubClockText(cub);
  const color = cub.state === 'ride' ? 0x257179
    : cub.state === 'cooldown' ? 0x566c86 : 0xb13e53;
  drawMaterial(ui, x, y, CUB_CLOCK.w, CUB_CLOCK.h, { fill: 0xffcd75, strip: color });
  drawCupIcon(ui, x + 5, y + 10);
  if (time) {
    uiText(ui, label, x + 20, y + 12, SG_UI_THEME, { color });
    uiText(ui, time, x + 20 + measureText(label, FONT_UI) + 6, y + 5, SG_UI_THEME,
      { font: scaleFont(FONT_UI, 3), color });
  } else {
    uiText(ui, label, x + 20, y + 8, SG_UI_THEME,
      { font: scaleFont(FONT_UI, 2), color });
  }
}

// =====================================================================
// T11 — HUD đầy đủ + menu pause + nút nhảy mobile (SPEC §11, TASKS T11).
//
// HUD: số stamp (x/12), số món (x/10), đồng hồ cúp (T9b, giữ nguyên),
// nút pause. Menu pause: đổi nhân vật/quần áo/mũ/tóc (thấy ngay trên
// preview), xem album, setting (lang/sfx/music/quality). Nút nhảy mobile:
// cảm ứng, đi qua đúng input nhảy của preset platformer (SPEC §12).
//
// LAYOUT NÚT NHẢY LÀ TẠM — SPEC §12 chưa chốt layout cuối: nút đặt góc
// phải-dưới (64x48), không che HUD trên và không che giữa màn hình, bấm
// được ở 390px. Chờ user chốt layout cuối, không tự chốt ở đây.
// =====================================================================
import {
  createMenu, createUiHits, fade, drawPointer, backPressed, FONT_UI, FONT_TINY, scaleFont, FONT_BOLD,
} from '../engine/pixelcore.js';

// =====================================================================
// UI fixup Gap 2 r1 (WO-2/WO-4/WO-6): vật liệu SG vẽ tay + đo CSS đúng.
//
// U2: engine panel() chỉ vẽ ornament khi h >= 24 và panels.tag là fill
// phẳng + viền 1px (cut 1, không texture) — chip h16/nút tag KHÔNG BAO
// GIỜ qua được U2 bằng panel() có sẵn. drawMaterial dưới đây vẽ trực
// tiếp bằng ui.rect/ui.px (không qua panel): khung stepped 2 tone (sáng
// trên/trái, tối dưới/phải) + vạch trạng thái + grain giấy + courses
// gạch + ornament góc 3x3 — thấy rõ ở 1x và 4x.
// =====================================================================

/** Hash giả-ngẫu nhiên xác định từ tọa độ (như ui-theme.js: grain phải
 * giống nhau mọi frame, không Math.random). */
function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) % 7;
}

/**
 * Scale nguyên của renderer (engine/gfx/passes/present.js:146):
 * scale = floor(min(canvasW/480, canvasH/270)), canvasW/H = CSS x DPR;
 * scale < 1 thì rơi về fractional (chỉ cửa sổ tí hon, không gặp ở 390px).
 * @param {number} cssW @param {number} cssH @param {number} dpr
 */
export function integerScale(cssW, cssH, dpr) {
  const cw = cssW * dpr, ch = cssH * dpr;
  let s = Math.floor(Math.min(cw / 480, ch / 270));
  if (s < 1) s = Math.min(cw / 480, ch / 270);
  return s;
}

/**
 * Kích thước CSS thật của một cạnh nội bộ: CSS px = internal x scale / DPR.
 * Số đo verifier Gap 2: NHAY 64x56 nội bộ -> 32x28 CSS (390x844 DPR 2,
 * scale 1), 42.7x37.3 (DPR 3, scale 2) — KHÔNG phải 52x45.5 như test cũ
 * tính bằng scale 0.8125 (giả định DPR 1).
 * @param {number} internal @param {number} cssW @param {number} cssH @param {number} dpr
 */
export function cssSize(internal, cssW, cssH, dpr) {
  return (internal * integerScale(cssW, cssH, dpr)) / dpr;
}

/** 3 viewport U6 phải PASS: dọc DPR 2, dọc DPR 3, ngang DPR 2 (hướng chơi chính). */
export const CSS_VIEWPORTS = Object.freeze([
  { name: 'portrait DPR 2', cssW: 390, cssH: 844, dpr: 2 },
  { name: 'portrait DPR 3', cssW: 390, cssH: 844, dpr: 3 },
  { name: 'landscape DPR 2', cssW: 844, cssH: 390, dpr: 2 },
]);

/**
 * Hộp vật liệu Sài Gòn: fill + grain giấy + khung stepped 2 tone +
 * ornament góc. Không dùng engine panel() (xem đầu mục).
 * @param {any} ui @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {{ fill: number, frame?: number, frameLo?: number, accent?: number,
 *   strip?: number, courses?: boolean, grain?: boolean, shade?: number,
 *   tint?: number, tintAlpha?: number }} o
 *   strip: vạch trạng thái 1px trên cùng; courses: vạch gạch ngang mỗi 7px;
 *   shade: 0..1 phủ mực tối lên fill (pressed); tint: phủ màu accent (hover);
 *   grain: chấm giấy (mặc định có); clearBand: { y0, y1 } — dải giữ sạch
 *   courses + grain (nhãn nút NHAY: courses lum ~162 / grain mận lum ~165
 *   đều có thể bị đếm là "tối" dưới ngưỡng lỏng, xem DECISIONS Gap 2 r2).
 */
export function drawMaterial(ui, x, y, w, h, o) {
  const frame = o.frame ?? 0xb13e53;
  const frameLo = o.frameLo ?? 0x5d275d;
  const accent = o.accent ?? 0xef7d57;
  ui.rect(x, y, w, h, o.fill, 1);
  const inBand = (yy) => !!o.clearBand && yy >= o.clearBand.y0 && yy < o.clearBand.y1;
  // Grain giấy kem: chấm vàng nhạt + đá, mật độ thấp, không át chữ/icon.
  if (o.grain !== false) {
    for (let gy = y + 2; gy < y + h - 1; gy += 8) {
      if (inBand(gy)) continue;
      for (let gx = x + 2; gx < x + w - 1; gx += 7) {
        const hh = hash2(gx, gy);
        if (hh === 0) ui.px(gx, gy, 0xffcd75, 0.55);
        else if (hh === 1) ui.px(gx, gy, 0x94b0c2, 0.4);
        else if (hh === 2) ui.px(gx, gy, 0x5d275d, 0.28);
      }
    }
  }
  // Courses gạch: vạch ngang mỗi 7px (mái ngói / tường gạch Nhà thờ).
  if (o.courses) {
    for (let cy = y + 7; cy < y + h - 2; cy += 7) {
      if (inBand(cy)) continue;
      ui.rect(x + 1, cy, w - 2, 1, frameLo, 0.32);
    }
  }
  if (o.shade) ui.rect(x + 1, y + 1, w - 2, h - 2, 0x1a1c2c, o.shade);
  // Tint hover: phủ accent nhạt lên fill (hover phải khác normal ở 1x).
  if (o.tint !== undefined) ui.rect(x + 1, y + 1, w - 2, h - 2, o.tint, o.tintAlpha ?? 0.18);
  // Vạch trạng thái trên cùng (màu theo trạng thái chip/nút).
  if (o.strip !== undefined) ui.rect(x, y, w, 1, o.strip, 1);
  // Khung stepped 2 tone: sáng trên/trái, tối dưới/phải + đường chỉ trong.
  ui.rect(x, y, w, 1, frame, 1);
  ui.rect(x, y + h - 1, w, 1, frameLo, 1);
  ui.rect(x, y + 1, 1, h - 2, frame, 1);
  ui.rect(x + w - 1, y + 1, 1, h - 2, frameLo, 1);
  ui.rect(x + 2, y + 2, w - 4, 1, frame, 0.45);
  ui.rect(x + 2, y + h - 3, w - 4, 1, frameLo, 0.45);
  // Ornament góc 3x3 (stud gạch) — thấy rõ ở 1x, không cần h >= 24.
  const stud = (sx, sy) => {
    ui.px(sx + 1, sy, accent, 0.9); ui.px(sx, sy + 1, accent, 0.9);
    ui.px(sx + 2, sy + 1, accent, 0.9); ui.px(sx + 1, sy + 2, accent, 0.9);
    ui.px(sx + 1, sy + 1, accent, 1);
  };
  stud(x + 2, y + 2); stud(x + w - 5, y + 2);
  stud(x + 2, y + h - 5); stud(x + w - 5, y + h - 5);
}

/**
 * Texture phủ lên chip nhỏ đã vẽ bằng drawSgChip (toast/biển tên ở scene):
 * grain + stud góc 2x2 — chip 12-16px không đủ chỗ cho ornament 3x3.
 * @param {any} ui @param {number} x @param {number} y @param {number} w @param {number} h
 */
export function textureChip(ui, x, y, w, h) {
  for (let gy = y + 3; gy < y + h - 2; gy += 8) {
    for (let gx = x + 3; gx < x + w - 2; gx += 7) {
      const hh = hash2(gx, gy);
      if (hh === 0) ui.px(gx, gy, 0x5d275d, 0.3);
      else if (hh === 1) ui.px(gx, gy, 0xf4f4f4, 0.5);
    }
  }
  const dot = (sx, sy) => { ui.px(sx, sy, 0xef7d57, 1); ui.px(sx + 1, sy, 0xef7d57, 0.8); ui.px(sx, sy + 1, 0xef7d57, 0.8); };
  dot(x + 1, y + 1); dot(x + w - 3, y + 1); dot(x + 1, y + h - 3); dot(x + w - 3, y + h - 3);
}

/**
 * Ornament phủ lên modal pause (sau drawSgPanel): bracket góc chữ L 2px
 * (thấy rõ ở 1x — stud 3x3 của engine quá mờ nên verifier đọc là không
 * có ornament) + vạch gạch ngang dưới tiêu đề.
 * @param {any} ui @param {number} x @param {number} y @param {number} w @param {number} h
 */
export function drawPanelOrnament(ui, x, y, w, h) {
  const arm = 9, t = 2;
  // Bracket chữ L ở 4 góc: cánh ngang + cánh dọc đều hướng vào trong panel.
  const corners = [
    { hx: x + 1, hy: y + 1, vx: x + 1, vy: y + 1, sx: x + 4, sy: y + 4 },
    { hx: x + w - 1 - arm, hy: y + 1, vx: x + w - 1 - t, vy: y + 1, sx: x + w - 7, sy: y + 4 },
    { hx: x + 1, hy: y + h - 1 - t, vx: x + 1, vy: y + h - 1 - arm, sx: x + 4, sy: y + h - 7 },
    { hx: x + w - 1 - arm, hy: y + h - 1 - t, vx: x + w - 1 - t, vy: y + h - 1 - arm, sx: x + w - 7, sy: y + h - 7 },
  ];
  for (const c of corners) {
    ui.rect(c.hx, c.hy, arm, t, 0xb13e53, 1);
    ui.rect(c.vx, c.vy, t, arm, 0xb13e53, 1);
    ui.rect(c.sx, c.sy, 3, 3, 0xef7d57, 1);
  }
  ui.rect(x + 10, y + 24, w - 20, 1, 0xb13e53, 0.8);
  ui.rect(x + 10, y + 25, w - 20, 1, 0x5d275d, 0.8);
}
import { drawSgPanel } from './ui-theme.js';
import { heroStore, loadHeroLook, saveHeroLook, HeroActor } from './hero.js';
import { WHO, WHO_IDS, CLOTHES, HAIRS, HATS, defaultLook } from '../recipes/hero.js';
import { LAMP_DAY } from './palette-spec.js';

/** Tổng stamp chính / món ăn (SPEC §3, §4: 12 chính + 2 bonus, 10 món). */
export const TOTAL_STAMPS = 12;
export const TOTAL_FOOD = 10;

/**
 * Đăng ký 12 địa danh chính (id save + tên hiển thị, ARCH §3).
 * S1 (3) đã có thật (T5: dinh-doc-lap / nha-tho-duc-ba / buu-dien-trung-tam);
 * id S2-S5 là ĐĂNG KÝ TẠM cho T12a-d dùng khi nối stamp — scene chưa vẽ,
 * id có thể đổi khi T12 chốt tên, nhưng certificate chỉ đếm đúng 12 id này.
 */
export const MAIN_LANDMARKS = Object.freeze([
  { id: 'dinh-doc-lap', name: 'DINH ĐỘC LẬP' },
  { id: 'nha-tho-duc-ba', name: 'NHÀ THỜ ĐỨC BÀ' },
  { id: 'buu-dien-trung-tam', name: 'BƯU ĐIỆN TRUNG TÂM' },
  { id: 'nha-hat-thanh-pho', name: 'NHÀ HÁT THÀNH PHỐ' },
  { id: 'pho-di-bo-nguyen-hue', name: 'NGUYỄN HUỆ' },
  { id: 'cho-ben-thanh', name: 'CHỢ BẾN THÀNH' },
  { id: 'bitexco', name: 'BITEXCO' },
  { id: 'landmark-81', name: 'LANDMARK 81' },
  { id: 'cau-thu-thiem-1', name: 'CẦU THỦ THIÊM 1' },
  { id: 'cho-binh-tay', name: 'CHỢ BÌNH TÂY' },
  { id: 'chua-thien-hau', name: 'CHÙA THIÊN HẬU' },
  { id: 'ben-nha-rong', name: 'BẾN NHÀ RỒNG' },
]);

/** 2 bonus (SPEC §3): không bắt buộc cho chứng nhận, chỉ hiện mờ/đủ. */
export const BONUS_LANDMARKS = Object.freeze([
  { id: 'nha-tho-tan-dinh', name: 'TÂN ĐỊNH' },
  { id: 'cau-mong', name: 'CẦU MỐNG' },
]);

/** Số stamp CHÍNH đã có trong save (bonus không tính vào /12). */
export function mainStampCount(store) {
  const stamps = store?.data?.progress?.stamps ?? {};
  let n = 0;
  for (const lm of MAIN_LANDMARKS) if (stamps[lm.id]) n++;
  return n;
}

/** Số món đã ăn trong save. */
export function foodCount(store) {
  return Object.keys(store?.data?.progress?.food ?? {}).length;
}

/** Số liệu HUD từ save thật: { stamps (chính /12), food (/10), album }. */
export function hudCounts(store) {
  return {
    stamps: mainStampCount(store),
    food: foodCount(store),
    album: (store?.data?.progress?.album ?? []).length,
  };
}

// ---- Bố cục HUD (frame 480x270, đo bằng test, không bịa) ----
/**
 * Chip h30 (WO-6): số 3x cao 21px + viền mới vừa; chip w92 chứa icon
 * 10px + số "0/12" 3x (63px). Nhãn chữ DAU/MON bỏ khỏi chip — icon
 * (dấu/bát) + số là mã hóa kép như HUD Shovel Knight; chữ 1x trên chip
 * 30px không đọc được ở squint mà số 3x thì đọc được (DECISIONS Gap 2 r1).
 * Dải HUD: DAU 8..100, MON 104..196, CUP 200..360, pause 428..472 —
 * khoảng trống lớn nhất 360..428 = 68px = 14% < 20% (U4).
 */
export const HUD_LAYOUT = Object.freeze({
  stamps: { x: 8, y: 4, w: 92, h: 30 },
  food: { x: 104, y: 4, w: 92, h: 30 },
  cub: { x: 200, y: 4, w: CUB_CLOCK.w, h: CUB_CLOCK.h },
  pause: { x: 428, y: 4, w: 44, h: 30 },
});

/**
 * Vẽ 2 chip số liệu (stamp x/12, món x/10) — số lấy từ save thật.
 * Vật liệu SG (WO-2) + số 3x (WO-6): icon 10px + số 21px.
 * @param {any} ui @param {any} store createGameStore()
 */
export function drawHudChips(ui, store) {
  const c = hudCounts(store);
  const s = HUD_LAYOUT.stamps, f = HUD_LAYOUT.food;
  const NUM3 = scaleFont(FONT_UI, 3);
  drawMaterial(ui, s.x, s.y, s.w, s.h, { fill: 0xffcd75, strip: 0xb13e53 });
  drawStampIcon(ui, s.x + 5, s.y + 10);
  uiText(ui, `${c.stamps}/${TOTAL_STAMPS}`, s.x + 20, s.y + 5, SG_UI_THEME,
    { font: NUM3, color: 0x1a1c2c });
  drawMaterial(ui, f.x, f.y, f.w, f.h, { fill: 0xffcd75, strip: 0x38b764 });
  drawFoodIcon(ui, f.x + 5, f.y + 10);
  uiText(ui, `${c.food}/${TOTAL_FOOD}`, f.x + 20, f.y + 5, SG_UI_THEME,
    { font: NUM3, color: 0x1a1c2c });
}

// ---- Nút nhảy mobile (TẠM — SPEC §12 chưa chốt layout cuối) ----
/**
 * Vị trí nút nhảy (WO-4): góc phải-dưới, 88x88 px nội bộ.
 * Tính đúng (integerScale + DPR, present.js:146): dọc 390x844 DPR 2
 * (scale 1) -> 44x44 CSS; DPR 3 (scale 2) -> 58.7x58.7 CSS; ngang
 * 844x390 DPR 2 (scale 2) -> 88x88 CSS. Số cũ 64x56 chỉ được 32x28 /
 * 42.7x37.3 CSS ở dọc — FAIL U6. 88px là mức TỐI THIỂU cho dọc DPR 2,
 * không phải phóng đại tùy ý (DECISIONS Gap 2 r1).
 */
export const JUMP_BUTTON = Object.freeze({ x: 392, y: 182, w: 88, h: 88, label: 'NHẢY' });

/**
 * Vùng bấm nút pause (U6): 88x88 px nội bộ (x 392..480, y 0..88) —
 * dọc DPR 2 còn đúng 44x44 CSS, DPR 3 còn 58.7x58.7. Chứa nút vẽ
 * 44x30 (x 428..472, y 4..34), không chồng chip cúp (hết ở x360).
 * Vùng chạm là góc trên-phải, không chồng chip nào (chip không bấm được).
 */
export const PAUSE_HIT = Object.freeze({ x: 392, y: 0, w: 88, h: 88 });

/**
 * Trạng thái nhảy cảm ứng: `held` = đang giữ nút, `edge` = vừa bấm (cạnh
 * lên, platformer tiêu thụ qua consume). Nhấn giữ nhảy cao, chạm nhanh
 * nhảy thấp — đúng luật nhảy biến thiên của preset platformer (SPEC §12.1):
 * held=false sau khi nhả thì engine cắt vận tốc nhảy (JUMP_CUT).
 */
export function createTouchJump() {
  return {
    held: false,
    edge: false,
    /** Bấm xuống: cạnh lên + giữ. */
    press() { this.edge = true; this.held = true; },
    /** Nhả ra: hết giữ (cạnh lên còn đó cho tới khi platformer consume). */
    release() { this.held = false; },
  };
}

/**
 * Bọc input thật cho platformer: nút nhảy cảm ứng OR vào action 'jump'
 * (buffered/consume/down/pressed đều thấy cạnh lên của nút), các action
 * khác đi thẳng. Đồng thời HUD GIỮ action 'pause': platformer hero bọc
 * sẵn tự toggle paused khi thấy pressed('pause') — menu pause (modal) là
 * đường pause duy nhất nên proxy che 'pause' khỏi hero, tránh hero kẹt
 * ở paused=true sau khi đóng menu (modal dừng update nên hero không tự
 * bật lại được).
 * @param {any} input app.input (preset platformer)
 * @param {{ held: boolean, edge: boolean }} touch createTouchJump()
 */
export function withTouchJump(input, touch) {
  const base = input;
  const has = (a) => !base.has || base.has(a);
  return {
    has,
    down(a) {
      if (a === 'jump') return touch.held || (base.down ? !!base.down(a) : false);
      return base.down ? !!base.down(a) : false;
    },
    pressed(a) {
      if (a === 'pause') return false; // HUD giữ pause, hero không tự toggle
      if (a === 'jump') return touch.edge || (base.pressed ? !!base.pressed(a) : false);
      return base.pressed ? !!base.pressed(a) : false;
    },
    buffered(a, w) {
      if (a === 'jump') return touch.edge || (base.buffered ? !!base.buffered(a, w) : false);
      return base.buffered ? !!base.buffered(a, w) : false;
    },
    consume(a) {
      if (a === 'jump') touch.edge = false;
      if (base.consume) base.consume(a);
    },
    axisX() { return base.axisX ? base.axisX() : 0; },
    axisY() { return base.axisY ? base.axisY() : 0; },
    get pointer() { return base.pointer; },
    get script() { return base.script; },
  };
}

/**
 * Nhãn NHAY vẽ glyph-by-glyph (WO-6r2, xem DECISIONS Gap 2 r2): KHÔNG qua
 * uiText — uiText ép shadow theme với offset = font.scale (3px ở 3x, lấp
 * kín khe 3px giữa các chữ) và kern AY -3px dính A-Y. Vẽ từng chữ riêng
 * bằng font.draw (không shadow theme, không kern liên chữ) + tracking 6px
 * (2px ở 1x) + pass shadow thật 1px lệch (+1,+1, chỉ lấn 1 cột vào khe).
 * Trả về span từng glyph (disabled dùng vẽ gạch chéo đứt đoạn).
 * Rộng nhãn: 4x15 + 3x6 = 78px (đo trên font thật).
 */
const JUMP_LABEL_FONT = scaleFont(FONT_UI, 3);
const JUMP_LABEL_TRACK = 6;
function jumpLabelWidth() {
  let w = 0;
  for (const ch of JUMP_BUTTON.label) w += measureText(ch, JUMP_LABEL_FONT) + JUMP_LABEL_TRACK;
  return w - JUMP_LABEL_TRACK;
}
function drawJumpLabel(ui, x, y, color, o = {}) {
  const spans = [];
  let cx = x;
  for (const ch of JUMP_BUTTON.label) {
    const w = measureText(ch, JUMP_LABEL_FONT);
    if (o.shadow) pxFont.draw(ui, ch, cx + 1, y + 1, { font: JUMP_LABEL_FONT, color: o.shadow });
    pxFont.draw(ui, ch, cx, y, { font: JUMP_LABEL_FONT, color });
    spans.push({ x: cx, w });
    cx += w + JUMP_LABEL_TRACK;
  }
  return spans;
}

/**
 * Nút nhảy cảm ứng: hit region + vẽ + theo dõi cạnh bấm.
 * update() trả { pressed (cạnh lên), held } — scene gọi touch.press() /
 * touch.release() theo đó, hoặc dùng trực tiếp với withTouchJump.
 * WO-5: `disabled` (S1 top-down chưa có nhảy) — không đăng ký hit, vẽ
 * xám đá + chữ dim, không hover/press: nút chết trông chết.
 * WO-2/WO-6: vẽ tay bằng drawMaterial (khung stepped + courses gạch +
 * grain + ornament góc), nhãn NHAY 3x vẽ glyph-by-glyph (78x21, khe thật,
 * xem drawJumpLabel — WO-6r2).
 * @param {any} [theme] mặc định SG_UI_THEME
 * @param {boolean} [disabled] S1: nút nhảy chưa có tác dụng
 */
export function createJumpButton(theme = SG_UI_THEME, disabled = false) {
  const hits = createUiHits({ theme, keys: false });
  if (!disabled) hits.add('jump', JUMP_BUTTON.x, JUMP_BUTTON.y, JUMP_BUTTON.w, JUMP_BUTTON.h);
  const touch = createTouchJump();
  let wasHeld = false;
  return {
    hits,
    touch,
    disabled,
    /** Đọc input mỗi tick: cập nhật touch.press/release theo trạng thái nút. */
    update(input) {
      if (disabled) return { pressed: false, held: false };
      hits.update(input);
      const held = hits.state('jump') === 'press';
      const edge = held && !wasHeld;
      if (edge) touch.press();
      if (!held && wasHeld) touch.release();
      wasHeld = held;
      return { pressed: edge, held };
    },
    draw(ui) {
      const b = JUMP_BUTTON;
      const labelX = b.x + Math.round((b.w - jumpLabelWidth()) / 2);
      if (disabled) {
        const ly = b.y + 34;
        drawMaterial(ui, b.x, b.y, b.w, b.h, {
          fill: 0x94b0c2, frame: 0x566c86, frameLo: 0x566c86, accent: 0x566c86,
          strip: 0x566c86, courses: true, clearBand: { y0: ly, y1: ly + 21 },
        });
        const spans = drawJumpLabel(ui, labelX, ly, 0x1a1c2c, { shadow: 0x1a1c2c });
        // Gạch chéo "không dùng được" ĐỨT ĐOẠN chỉ trên thân từng chữ (r2):
        // gạch liền cũ là thanh tối nối các khe — cùng cơ chế lỗi U10.
        // Nhãn disabled dùng mực 0x1a1c2c (không dim 0x566c86): dim trên nền
        // xám ở squint chỉ còn vệt mờ, chữ A mất chân (đo ở lần chụp r2 đầu);
        // disabled vẫn rõ bằng fill xám + gạch chéo + không hover/press/lip.
        for (const s of spans) ui.rect(s.x + 2, ly + 10, s.w - 4, 2, 0x1a1c2c, 1);
        return;
      }
      const st = hits.state('jump');
      const dy = st === 'press' ? 1 : 0;
      if (st !== 'press') ui.rect(b.x + 2, b.y + b.h, b.w - 4, 2, 0x1a1c2c, 0.5);
      const ly = b.y + 34 + dy;
      drawMaterial(ui, b.x, b.y + dy, b.w, b.h, {
        fill: 0xffcd75, courses: true,
        shade: st === 'press' ? 0.3 : 0,
        tint: st === 'hover' ? 0xef7d57 : undefined,
        strip: st === 'hover' ? 0xef7d57 : 0xb13e53,
        clearBand: { y0: ly, y1: ly + 21 },
      });
      drawJumpLabel(ui, labelX, ly, st === 'hover' ? 0xb13e53 : 0x1a1c2c,
        { shadow: 0x1a1c2c });
    },
  };
}

// ---- HUD game: chips + đồng hồ cúp + nút pause + nút nhảy ----
/**
 * HUD đầy đủ cho scene chơi: chips số liệu (save thật) + đồng hồ cúp T9b
 * + nút pause (hit 'pause') + nút nhảy mobile. Scene chơi gọi update()
 * mỗi tick và draw() trong drawUi; update() trả 'pause' khi bấm nút pause
 * hoặc phím Esc/P — scene đó mở menu pause (app.push('pause', ...)).
 * @param {{ store: any, cub?: any, theme?: any, jumpDisabled?: boolean }} o
 *   jumpDisabled: S1 top-down chưa có nhảy — nút NHAY vẽ disabled (WO-5).
 */
export function createGameHud(o) {
  const theme = o.theme ?? SG_UI_THEME;
  const hits = createUiHits({ theme, keys: false });
  const p = HUD_LAYOUT.pause;
  hits.add('pause', PAUSE_HIT.x, PAUSE_HIT.y, PAUSE_HIT.w, PAUSE_HIT.h);
  const jump = createJumpButton(theme, !!o.jumpDisabled);
  return {
    theme,
    hits,
    jump,
    /** @returns {'pause' | null} */
    update(input) {
      const clicked = hits.update(input);
      if (clicked === 'pause') return 'pause';
      if (input && input.pressed && input.pressed('pause')) return 'pause';
      jump.update(input);
      return null;
    },
    draw(ui) {
      drawHudChips(ui, o.store);
      if (o.cub) drawCubClock(ui, o.cub, HUD_LAYOUT.cub.x, HUD_LAYOUT.cub.y);
      // Nút pause vẽ tay (WO-2/WO-6): hộp vật liệu + glyph II là 2 vạch
      // mực 6x16 (không dùng chữ "II" 1x — ở squint chỉ còn 2 vạch mờ).
      const pst = hits.state('pause');
      const pdy = pst === 'press' ? 1 : 0;
      if (pst !== 'press') ui.rect(p.x + 2, p.y + p.h, p.w - 4, 2, 0x1a1c2c, 0.5);
      drawMaterial(ui, p.x, p.y + pdy, p.w, p.h, {
        fill: 0xffcd75,
        shade: pst === 'press' ? 0.3 : 0,
        tint: pst === 'hover' ? 0xef7d57 : undefined,
        strip: pst === 'hover' ? 0xef7d57 : 0xb13e53,
      });
      const barY = p.y + 7 + pdy;
      ui.rect(p.x + 13, barY, 6, 16, pst === 'hover' ? 0xb13e53 : 0x1a1c2c, 1);
      ui.rect(p.x + 25, barY, 6, 16, pst === 'hover' ? 0xb13e53 : 0x1a1c2c, 1);
      jump.draw(ui);
    },
  };
}

// ---- Setting: áp dụng lang/sfx/music/quality vào app ----
/**
 * Áp setting đã lưu vào app đang chạy (pure-ish, không throw):
 * sfx/music tắt → volume bus 0; quality auto → AUTO governor, còn lại →
 * tier cao/trung/thấp. Lang chỉ đổi nhãn menu pause (game VI-first,
 * SPEC §1.7 — i18n toàn game ngoài scope T11).
 * @param {any} app @param {{ sfx?: boolean, music?: boolean, quality?: string }} settings
 */
export function applySettings(app, settings) {
  const s = settings ?? {};
  try {
    if (app.audio) {
      if (typeof app.audio.setVolume === 'function') {
        app.audio.setVolume('sfx', s.sfx === false ? 0 : 1);
        app.audio.setVolume('music', s.music === false ? 0 : 1);
      }
    }
  } catch { /* audio vắng/khóa: setting vẫn lưu, không throw */ }
  try {
    const r = app.renderer;
    if (r) {
      if (s.quality === 'auto' && typeof r.setAutoQuality === 'function') r.setAutoQuality(true);
      else if (typeof r.setQuality === 'function') {
        r.setQuality(s.quality === 'high' ? 'high' : s.quality === 'med' ? 'med' : 'low');
      }
    }
  } catch { /* renderer vắng: không throw */ }
}

// ---- Menu pause (modal overlay) ----
const PAUSE_PANEL = { x: 205, y: 28, w: 195, h: 214 };
const PAUSE_PREVIEW_X = 140;
const PAUSE_PREVIEW_FEET_Y = 210;
const PAUSE_MENU_X = 232;
const PAUSE_MENU_Y = 58;
const PAUSE_MENU_W = 140;
const PAUSE_MENU_ROW_H = 13;
const PAUSE_TITLE_FONT = scaleFont(FONT_BOLD, 2);

/** Nhãn menu pause theo lang (VI mặc định; EN chỉ cho menu này, xem applySettings). */
function pauseLabels(lang) {
  if (lang === 'en') {
    return {
      title: 'PAUSED', who: 'CHARACTER', clothes: 'CLOTHES', hat: 'HAT', hair: 'HAIR',
      album: 'ALBUM', lang: 'LANGUAGE', sfx: 'SOUND', music: 'MUSIC', quality: 'QUALITY',
      resume: 'RESUME', quit: 'QUIT TO TITLE', hint: 'UP/DOWN: PICK - LEFT/RIGHT: CHANGE - ESC: RESUME',
    };
  }
  return {
    title: 'TẠM DỪNG', who: 'NHÂN VẬT', clothes: 'QUẦN ÁO', hat: 'MŨ', hair: 'TÓC',
    album: 'XEM ALBUM', lang: 'NGÔN NGỮ', sfx: 'ÂM THANH', music: 'NHẠC', quality: 'CHẤT LƯỢNG',
    resume: 'TIẾP TỤC', quit: 'VỀ TITLE', hint: 'LÊN/XUỐNG: CHỌN - TRÁI/PHẢI: ĐỔI - ESC: TIẾP TỤC',
  };
}

/** Mục menu pause từ look + setting hiện tại (đổi lựa chọn thấy ngay). */
function pauseMenuItems(look, settings, L) {
  return [
    { id: 'who', label: L.who, type: 'choice', choices: WHO_IDS.map((w) => WHO[w].label), value: WHO[look.who].label },
    { id: 'clothes', label: L.clothes, type: 'choice', choices: CLOTHES.map((c) => c.label), value: CLOTHES[look.clothes].label },
    { id: 'hat', label: L.hat, type: 'choice', choices: HATS.map((h) => h.label), value: HATS[look.hat].label },
    { id: 'hair', label: L.hair, type: 'choice', choices: HAIRS.map((h) => h.label), value: HAIRS[look.hair].label },
    { id: 'album', label: L.album, type: 'action' },
    { id: 'lang', label: L.lang, type: 'choice', choices: ['VI', 'EN'], value: (settings.lang ?? 'vi').toUpperCase() },
    { id: 'sfx', label: L.sfx, type: 'toggle', value: settings.sfx !== false },
    { id: 'music', label: L.music, type: 'toggle', value: settings.music !== false },
    { id: 'quality', label: L.quality, type: 'choice', choices: ['AUTO', 'CAO', 'TB', 'THẤP'], value: ({ auto: 'AUTO', high: 'CAO', med: 'TB', low: 'THẤP' })[settings.quality ?? 'auto'] },
    { id: 'resume', label: L.resume, type: 'action' },
    { id: 'quit', label: L.quit, type: 'action' },
  ];
}

/** Chip màu của từng lựa chọn look (như select.js — thấy ngay màu đang chọn). */
function pauseChipColor(row, look) {
  if (row === 0) return 0xef7d57;
  if (row === 1) return CLOTHES[look.clothes].chip;
  if (row === 2) return (HATS[look.hat].chip ?? null);
  return HAIRS[look.hair].ramp[1];
}

/**
 * Factory menu pause: app.push('pause', { store, onResume?, onTitle?, onAlbum? }).
 * Modal trong suốt, game dưới dừng update (modal mặc định). Đổi look thấy
 * ngay trên preview + lưu ngay vào save (như select.js); setting lưu ngay
 * + áp dụng ngay. Esc / TIEP TUC đóng menu, VE TITLE về màn title.
 * @param {any} app @param {{ store: any, onResume?: () => void, onTitle?: () => void, onAlbum?: () => void }} data
 */
export function createPauseMenu(app, data) {
  const theme = SG_UI_THEME;
  const store = data.store ?? heroStore();
  let look = defaultLook('dung');
  let menu = null;
  let hits = null;
  let preview = null;
  let closed = false;

  function labels() { return pauseLabels(store.data.settings?.lang ?? 'vi'); }

  function rebuildMenu() {
    menu = createMenu(pauseMenuItems(look, store.data.settings ?? {}, labels()), { index: 0, theme });
  }

  /** Đổi một mục look: rig preview tạo lại + lưu ngay (thấy ngay). */
  function applyLookChange(id, value) {
    const next = { ...look };
    if (id === 'who') next.who = WHO_IDS.find((w) => WHO[w].label === value) ?? next.who;
    else if (id === 'clothes') next.clothes = CLOTHES.findIndex((c) => c.label === value);
    else if (id === 'hat') next.hat = HATS.findIndex((h) => h.label === value);
    else if (id === 'hair') next.hair = HAIRS.findIndex((h) => h.label === value);
    if (next.clothes < 0) next.clothes = look.clothes;
    if (next.hat < 0) next.hat = look.hat;
    if (next.hair < 0) next.hair = look.hair;
    look = next;
    if (preview) preview.setLook(look);
    saveHeroLook(store, look);
    if (app.audio) app.audio.ui('ui_select');
  }

  /** Đổi một setting: lưu ngay + áp dụng ngay (nhạc/tiếng/chất lượng). */
  function applySettingChange(id, value) {
    const s = store.data.settings ?? (store.data.settings = {});
    if (id === 'lang') s.lang = String(value).toLowerCase() === 'en' ? 'en' : 'vi';
    else if (id === 'sfx') s.sfx = !!value;
    else if (id === 'music') s.music = !!value;
    else if (id === 'quality') {
      s.quality = { AUTO: 'auto', CAO: 'high', TB: 'med', 'THẤP': 'low' }[String(value)] ?? 'auto';
    }
    store.save();
    applySettings(app, s);
    if (id === 'lang') rebuildMenu(); // nhãn menu đổi theo lang ngay
    if (app.audio) app.audio.ui('ui_select');
  }

  function close() {
    if (closed) return;
    closed = true;
    if (data.onResume) data.onResume();
    else app.pop();
  }
  function quitToTitle() {
    if (closed) return;
    closed = true;
    if (data.onTitle) data.onTitle();
    else { app.pop(); app.switchTo('title'); }
  }
  function openAlbum() {
    if (data.onAlbum) data.onAlbum();
    else app.push('album', { store });
  }

  function cycleOption(row) {
    const ids = ['who', 'clothes', 'hat', 'hair'];
    const id = ids[row];
    const item = menu.get(id);
    if (!item) return;
    const i = item.choices.indexOf(String(item.value));
    const next = item.choices[(i + 1) % item.choices.length];
    item.value = next;
    applyLookChange(id, next);
  }

  const scene = {
    modal: true,
    transparent: true,
    enter() {
      look = loadHeroLook(store);
      rebuildMenu();
      hits = createUiHits({ theme, keys: false });
      for (let i = 0; i < 4; i++) {
        hits.add(`chip-${i}`, PAUSE_MENU_X + PAUSE_MENU_W + 10, PAUSE_MENU_Y + i * PAUSE_MENU_ROW_H, 12, 12);
      }
      // Preview rig hero thật (hero.js không import hud.js — không vòng).
      preview = new HeroActor(look, { H: 60 });
      preview.setMode('idle', 'S');
      closed = false;
    },
    update(dt, _app) {
      if (preview) preview.updateIdle(dt);
      const ev = menu ? menu.update(dt, app.input) : null;
      if (ev && ev.type === 'change') {
        if (['who', 'clothes', 'hat', 'hair'].includes(ev.id)) applyLookChange(ev.id, String(ev.value));
        else applySettingChange(ev.id, ev.value);
      } else if (ev && ev.type === 'select') {
        if (ev.id === 'album') openAlbum();
        else if (ev.id === 'resume') close();
        else if (ev.id === 'quit') quitToTitle();
      } else if (ev && ev.type === 'back') close();
      const clicked = hits ? hits.update(app.input) : null;
      if (clicked && clicked.startsWith('chip-')) cycleOption(Number(clicked.slice(5)));
      else if (backPressed(app.input, theme)) close();
    },
    render(r) {
      // Preview rig hero thật (như select.js) + đèn riêng (figure đi qua
      // pipeline ánh sáng, chỉ ambient 0.2 thì hero tối om — đã gặp ở
      // pauseshot vòng 2). KHÔNG vẽ nền sau lưng bằng batch.rect: rect
      // mặc định (z ACTOR 0.38) che mất thân hero (z HERO 0.36) — đã gặp
      // ở vòng 3 (chỉ còn 2 mắt + chân); panel đã dời sang phải nên
      // preview đứng trên nền game mờ, không cần nền riêng.
      r.addLight({ x: PAUSE_PREVIEW_X, y: PAUSE_PREVIEW_FEET_Y - 70, color: LAMP_DAY, intensity: 1.2, radius: 90, kind: 'point' });
      if (preview) preview.draw(r, PAUSE_PREVIEW_X, PAUSE_PREVIEW_FEET_Y);
    },
    drawUi(ui, _app) {
      const L = labels();
      fade(ui, 0.35, 0x000000, 480, 270);
      drawSgPanel(ui, PAUSE_PANEL.x, PAUSE_PANEL.y, PAUSE_PANEL.w, PAUSE_PANEL.h, theme, 'paper');
      drawPanelOrnament(ui, PAUSE_PANEL.x, PAUSE_PANEL.y, PAUSE_PANEL.w, PAUSE_PANEL.h);
      uiText(ui, L.title, 302, 36, theme, { font: PAUSE_TITLE_FONT, align: 'center', color: theme.textHi });
      uiText(ui, 'XEM TRƯỚC', PAUSE_PREVIEW_X, PAUSE_PREVIEW_FEET_Y - 68, theme,
        { font: FONT_TINY, align: 'center', color: theme.textDim });
      if (menu) menu.draw(ui, PAUSE_MENU_X, PAUSE_MENU_Y, { align: 'left', width: PAUSE_MENU_W });
      for (let i = 0; i < 4; i++) {
        const c = pauseChipColor(i, look);
        const y = PAUSE_MENU_Y + i * PAUSE_MENU_ROW_H;
        if (c === null) {
          ui.rect(PAUSE_MENU_X + PAUSE_MENU_W + 10, y, 12, 12, theme.cell, 1);
          uiText(ui, 'x', PAUSE_MENU_X + PAUSE_MENU_W + 13, y - 1, theme, { font: FONT_TINY, color: theme.textDim });
        } else {
          ui.rect(PAUSE_MENU_X + PAUSE_MENU_W + 10, y, 12, 12, c, 1);
        }
        const st = hits ? hits.state(`chip-${i}`) : 'idle';
        if (st === 'hover' || st === 'press') ui.rect(PAUSE_MENU_X + PAUSE_MENU_W + 9, y - 1, 14, 14, theme.accent, 1);
      }
      uiText(ui, L.hint, 302, 228, theme, { font: FONT_TINY, align: 'center', color: theme.textDim });
      drawPointer(ui, app.input.pointer, theme);
    },
    boxes() { return []; },
    inspect() {
      return {
        scene: 'pause', look: { ...look },
        saved: { ...(store.data.hero ?? {}) },
        settings: { ...(store.data.settings ?? {}) },
        closed,
      };
    },
  };
  return scene;
}
