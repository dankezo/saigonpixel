// @ts-check
// T8 — Neon + cửa sổ sáng + đèn lồng cho scene đêm S6/S7 (Bùi Viện, Đêm Sài Gòn).
//
// Luật ánh sáng (ART-BENCHMARK.md L4/L7 + ARCH §1.5):
//   - Mỗi emitter (cửa sổ / biển neon / đèn lồng) được bake ở FULL emissive
//     rồi bật/tắt bằng createEmitterSwitch — 1 emitter = 1 litRamp
//     (NEON_LIT trong palette-spec.js: cyan / yellow / red; đèn vàng dùng
//     NIGHT_LAMP_LIGHT). Không vẽ lại khi ngày/đêm đổi.
//   - Glow là sprite RIÊNG, vẽ bằng bước đồng tâm + dither checker — KHÔNG
//     halo mờ gaussian (L4): vòng 1 đặc 1px, vòng 2 checker 50%, vòng 3
//     chấm thưa. Mọi px glow đều là màu palette, không có màu nội suy.
//   - Đèn = tín hiệu gameplay (L7): mỗi emitter gắn với POI stamp / lối đi
//     trong plan của scene (xem S6/S7 POIS) — không đặt ngẫu nhiên.
// Mọi màu lấy từ SG-DAY / SG-NIGHT (palette-spec.js), outline INK 0x0b0a0e.
// Không thêm màu mới, không thêm ramp mới (budget giữ 137/256).
import {
  setFrame, shapeRect, shapeEllipse, formFlat, paintSurface, Z,
} from '../engine/pixelcore.js';
import {
  NIGHT_WALL, NIGHT_LAMP, INK, NEON,
} from '../src/palette-spec.js';

const S = setFrame(480, 270);

/** Màu neon bão hòa Bùi Viện (SPEC §5: 3-4 màu + đèn vàng), từ SG-DAY. */
export const NEON_COLORS = {
  cyan: NEON.cyan,
  yellow: NEON.yellow,
  red: NEON.red,
  green: NEON.green,
};

/** Màu đèn vàng ấm (đèn đường / đèn lồng / cửa sổ ấm). */
export const LAMP_WARM = 0xffcd75;

/** Emissive bake cho emitter: 220/255 — switch nhân level 0..1 lên. */
export const EMIS_FULL = 220;

/** Brush rect nhanh 1 màu (như landmarks.js). */
function rect(pb, x, y, w, h, c, z = Z.PROP, emis = 0) {
  pb.brush({ z, occ: 0, emis }).rect(
    Math.round(x), Math.round(y), Math.round(w), Math.round(h), c);
}

/**
 * Glow bước đồng tâm + dither quanh một khung (L4): vòng 1 đặc 1px ở r+1,
 * vòng 2 checker 50% ở r+2, vòng 3 chấm thưa (1/3 px) ở r+4. Toàn px rời
 * rạc, không blur. `steps` = số vòng (mặc định 3).
 */
export function paintGlowSteps(pb, x, y, w, h, color, steps = 3, z = Z.WALL) {
  const rings = [
    { d: 1, every: 1 },
    { d: 2, every: 2 },
    { d: 4, every: 3 },
  ];
  for (let s = 0; s < Math.min(steps, rings.length); s++) {
    const { d, every } = rings[s];
    const x0 = x - d, y0 = y - d, x1 = x + w + d, y1 = y + h + d;
    for (let px = x0; px < x1; px++) {
      for (let py = y0; py < y1; py++) {
        const onEdge = px === x0 || px === x1 - 1 || py === y0 || py === y1 - 1;
        if (!onEdge) continue;
        if ((px + py) % every !== 0) continue;
        rect(pb, px, py, 1, 1, color, z, 0);
      }
    }
  }
}

/**
 * Biển neon: bảng tối + viền ống neon + glyph trừu tượng (3-4 vạch) —
 * ống + glyph emissive để switch bật/tắt. Ghi rect mặt biển vào o.rects
 * (khung biển, KHÔNG gồm glow) để scene làm emitter switch.
 * @param {any} pb @param {number} x @param {number} y @param {number} w
 * @param {number} h @param {number} color @param {{ rects?: any[], glow?: boolean }} [o]
 */
export function paintNeonSign(pb, x, y, w, h, color, o = {}) {
  const z = o.z ?? Z.WALL;
  // Bảng tối (nền biển) + viền INK.
  paintSurface(pb, shapeRect(x, y, w, h), formFlat(),
    { ramp: NIGHT_WALL, body: 0, occ: 0 }, { z });
  rect(pb, x, y, w, 1, INK, z);
  rect(pb, x, y + h - 1, w, 1, INK, z);
  rect(pb, x, y, 1, h, INK, z);
  rect(pb, x + w - 1, y, 1, h, INK, z);
  // Ống neon viền trong (emissive) + glyph vạch trừu tượng (emissive).
  rect(pb, x + 2, y + 2, w - 4, 1, color, z, EMIS_FULL);
  rect(pb, x + 2, y + h - 3, w - 4, 1, color, z, EMIS_FULL);
  rect(pb, x + 2, y + 2, 1, h - 4, color, z, EMIS_FULL);
  rect(pb, x + w - 3, y + 2, 1, h - 4, color, z, EMIS_FULL);
  const gw = Math.max(2, Math.floor((w - 10) / 4));
  for (let i = 0; i < 3; i++) {
    const gx = x + 5 + i * (gw + 2);
    const gh = 3 + ((i * 5) % 5);
    rect(pb, gx, y + Math.floor((h - gh) / 2), gw, gh, color, z, EMIS_FULL);
  }
  // Glow đồng tâm + dither (L4) — chỉ khi o.glow !== false.
  if (o.glow !== false) paintGlowSteps(pb, x, y, w, h, color, 3, z);
  if (o.rects) o.rects.push({ x, y, w, h, kind: 'neon', color });
}

/**
 * Cửa sổ sáng: khung INK + ô kính emissive (màu ấm hoặc neon) + song/khung
 * chia ô. Có thể thêm silhouette người/cây trong ô (màu tối nhất ramp —
 * light.md §15: silhouette giữ silhouette dưới đèn). Ghi rect vào o.rects.
 * @param {any} pb @param {number} x @param {number} y @param {number} w
 * @param {number} h @param {number} color @param {{ rects?: any[], figure?: boolean }} [o]
 */
export function paintLitWindow(pb, x, y, w, h, color, o = {}) {
  const z = o.z ?? Z.WALL;
  paintSurface(pb, shapeRect(x, y, w, h), formFlat(),
    { ramp: NIGHT_LAMP, body: 2, occ: 0, emis: EMIS_FULL }, { z });
  // Ô kính sáng = màu emitter (ghi đè ramp body 2 bằng màu phẳng emissive).
  rect(pb, x + 1, y + 1, w - 2, h - 2, color, z, EMIS_FULL);
  // Khung chia ô: o.split 'v' (dọc) / 'h' (ngang) / mặc định chữ thập —
  // biến thể chống dập khuôn (round 1: objects 4.6% S6, 11% S7).
  if (o.split !== 'h') rect(pb, x + Math.floor(w / 2), y + 1, 1, h - 2, INK, z);
  if (o.split !== 'v') rect(pb, x + 1, y + Math.floor(h / 2), w - 2, 1, INK, z);
  rect(pb, x, y, w, 1, INK, z);
  rect(pb, x, y + h - 1, w, 1, INK, z);
  rect(pb, x, y, 1, h, INK, z);
  rect(pb, x + w - 1, y, 1, h, INK, z);
  // Silhouette trong ô (người đứng / chậu cây): tối nhất ramp, không emis.
  if (o.figure) {
    rect(pb, x + Math.floor(w / 2) - 1, y + h - 5, 3, 4, NIGHT_WALL[0], z);
    rect(pb, x + Math.floor(w / 2) - 1, y + 2, 3, 3, NIGHT_WALL[0], z);
  }
  if (o.rects) o.rects.push({ x, y, w, h, kind: 'window', color });
}

/**
 * Đèn lồng đỏ/vàng: bầu dục + nắp trên/dưới + tua rua, emissive, glow 2
 * vòng dither. Ghi rect (khung bầu lồng) vào o.rects.
 */
export function paintLantern(pb, x, y, color = 0xb13e53, o = {}) {
  const z = o.z ?? Z.WALL;
  const w = o.w ?? 10, h = o.h ?? 12;
  // Dây treo (đèn lồng treo trước mặt tiền, không lơ lửng).
  rect(pb, x + Math.floor(w / 2), y - 8, 1, 8, INK, z);
  paintSurface(pb, shapeEllipse(x + w / 2, y + h / 2, w / 2, h / 2), formFlat(),
    { ramp: NIGHT_LAMP, body: 0, occ: 0, emis: EMIS_FULL }, { z });
  rect(pb, x + 1, y + 1, w - 2, h - 2, color, z, EMIS_FULL);
  // Nan dọc tối + nắp + tua rua.
  rect(pb, x + Math.floor(w / 2), y + 1, 1, h - 2, NIGHT_WALL[0], z);
  rect(pb, x + 2, y - 1, w - 4, 1, LAMP_WARM, z, EMIS_FULL);
  rect(pb, x + 2, y + h, w - 4, 1, LAMP_WARM, z, EMIS_FULL);
  rect(pb, x + Math.floor(w / 2), y + h + 1, 1, 3, LAMP_WARM, z, 0);
  if (o.glow !== false) paintGlowSteps(pb, x, y, w, h, color, 2, z);
  if (o.rects) o.rects.push({ x, y, w, h, kind: 'lantern', color });
}

/**
 * Ống neon ngang/dọc (dây đèn LED cầu Ánh Sao, viền mái): đường 1px
 * emissive + chấm glow thưa dọc theo. Ghi rect bao vào o.rects.
 */
export function paintNeonTube(pb, x0, y0, x1, y1, color, o = {}) {
  const z = o.z ?? Z.WALL;
  const horiz = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
  const len = horiz ? x1 - x0 : y1 - y0;
  const step = len >= 0 ? 1 : -1;
  for (let d = 0; d !== len + step; d += step) {
    const px = horiz ? x0 + d : x0;
    const py = horiz ? y0 : y0 + d;
    rect(pb, px, py, 1, 1, color, z, EMIS_FULL);
    if (d % 4 === 0) rect(pb, px, py + 1, 1, 1, color, z, 0);
  }
  const rx = Math.min(x0, x1), ry = Math.min(y0, y1);
  const rw = horiz ? Math.abs(x1 - x0) + 1 : 1;
  const rh = horiz ? 1 : Math.abs(y1 - y0) + 1;
  if (o.rects) o.rects.push({ x: rx, y: ry, w: rw, h: rh, kind: 'tube', color });
}

/**
 * Mức sáng emitter i tại thời gian blend t (giây): bật lần lượt, mỗi cái
 * lên trong 0.5s, cách nhau `stagger` giây sau `start`. Thuần — test được
 * headless, scene dùng chung cho switch.setAll.
 */
export function emitterLevel(i, t, { start = 0, stagger = 0.35, ramp = 0.5 } = {}) {
  const k = (t - start - i * stagger) / ramp;
  return Math.max(0, Math.min(1, k));
}

/** Số emitter tối thiểu / màn hình để C8 PASS (≥4 cửa sổ/đèn sáng). */
export const C8_MIN_LIT = 4;
export { S };
