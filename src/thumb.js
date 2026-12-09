// @ts-check
// T6 — Thumbnail album 120x68, thuần JS (không DOM, chạy được cả Node test
// lẫn browser). Pipeline: capture RGBA 480x270 của renderer → downsample
// nearest về 120x68 → lượng tử hoá về SG-DAY (Sweetie 16, palette-spec.js)
// → PNG indexed-color (color type 3) encode tay (CRC32 + Adler-32 +
// deflate stored blocks), trả data URL.
//
// Vì sao indexed PNG thay vì RGBA: 120x68x1 byte + PLTE 16 màu = 8228 byte
// raw → base64 ~11KB/mục, 14 mục ~154KB, còn xa dưới quota localStorage
// thường gặp (5MB). RGBA stored sẽ ~43KB/mục (610KB/14 mục) — vẫn qua
// nhưng phí quota. Lượng tử hoá về đúng palette game nên ảnh vẫn đọc đúng
// màu Sài Gòn, không bịa màu mới.
import { SG_DAY } from './palette-spec.js';

/** Kích thước thumbnail album (ARCH §2.2). */
export const THUMB_W = 120;
export const THUMB_H = 68;

/** Tách SG_DAY thành bảng [r, g, b] để lượng tử hoá. */
const PALETTE_RGB = SG_DAY.map((c) => [(c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff]);

/** Màu gần nhất trong SG_DAY (khoảng cách RGB bình phương). */
export function nearestPaletteIndex(r, g, b) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < PALETTE_RGB.length; i++) {
    const p = PALETTE_RGB[i];
    const d = (r - p[0]) ** 2 + (g - p[1]) ** 2 + (b - p[2]) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/**
 * Downsample capture RGBA ({width, height, data}) về 120x68, lượng tử hoá
 * về SG_DAY. Trả {w, h, idx: Uint8Array} (mỗi px 1 byte = chỉ số palette).
 * Trả null khi capture hỏng (rỗng / quá nhỏ / toàn 0).
 */
export function downsampleThumb(cap) {
  if (!cap || !cap.data || cap.width < THUMB_W || cap.height < THUMB_H) return null;
  const { width: sw, height: sh, data } = cap;
  const idx = new Uint8Array(THUMB_W * THUMB_H);
  let nonZero = 0;
  for (let y = 0; y < THUMB_H; y++) {
    const sy = Math.min(sh - 1, Math.floor((y * sh) / THUMB_H));
    for (let x = 0; x < THUMB_W; x++) {
      const sx = Math.min(sw - 1, Math.floor((x * sw) / THUMB_W));
      const o = (sy * sw + sx) * 4;
      const r = data[o], g = data[o + 1], b = data[o + 2], a = data[o + 3];
      if (r | g | b | a) nonZero++;
      idx[y * THUMB_W + x] = nearestPaletteIndex(r, g, b);
    }
  }
  // Capture chưa render lần nào trả toàn 0 (renderer.capture: !rendered):
  // coi như không chụp được, đừng lưu ảnh đen.
  if (nonZero === 0) return null;
  return { w: THUMB_W, h: THUMB_H, idx };
}

// ---- PNG encode thuần (không DOM) ----

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes) {
  let a = 1, b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function u32be(v) {
  return [(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff];
}

function chunk(type, data) {
  const out = [];
  out.push(...u32be(data.length));
  const typeBytes = [type.charCodeAt(0), type.charCodeAt(1), type.charCodeAt(2), type.charCodeAt(3)];
  out.push(...typeBytes, ...data);
  out.push(...u32be(crc32(new Uint8Array([...typeBytes, ...data]))));
  return out;
}

/** base64 thuần: Buffer ở Node, btoa ở browser (chunk để khỏi vỡ stack). */
function toBase64(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(bin);
}

/**
 * Encode thumb {w, h, idx} thành `data:image/png;base64,...` (PNG indexed,
 * filter 0 mỗi scanline, deflate stored — không nén, chỉ đóng gói).
 */
export function encodeThumbPng(thumb) {
  const { w, h, idx } = thumb;
  if (w !== THUMB_W || h !== THUMB_H || idx.length !== w * h) return null;
  const ihdr = new Uint8Array([
    ...u32be(w), ...u32be(h), 8, 3, 0, 0, 0, // bit depth 8, color type 3, comp/filter/interlace 0
  ]);
  const plte = [];
  for (const c of SG_DAY) plte.push((c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff);
  // Raw scanlines: filter byte 0 + 120 index byte mỗi hàng.
  const raw = new Uint8Array(h * (1 + w));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w)] = 0;
    raw.set(idx.subarray(y * w, (y + 1) * w), y * (1 + w) + 1);
  }
  // zlib: header 0x78 0x01 + 1 stored block (raw < 65535) + Adler-32.
  const zlib = new Uint8Array(2 + 5 + raw.length + 4);
  zlib[0] = 0x78; zlib[1] = 0x01;
  zlib[2] = 0x01; // BFINAL=1, BTYPE=00 (stored)
  zlib[3] = raw.length & 0xff; zlib[4] = (raw.length >> 8) & 0xff;
  zlib[5] = (~raw.length) & 0xff; zlib[6] = (~(raw.length >> 8)) & 0xff;
  zlib.set(raw, 7);
  const ad = adler32(raw);
  const tail = 7 + raw.length;
  zlib[tail] = (ad >>> 24) & 0xff; zlib[tail + 1] = (ad >>> 16) & 0xff;
  zlib[tail + 2] = (ad >>> 8) & 0xff; zlib[tail + 3] = ad & 0xff;
  const png = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...chunk('IHDR', ihdr),
    ...chunk('PLTE', new Uint8Array(plte)),
    ...chunk('IDAT', zlib),
    ...chunk('IEND', new Uint8Array(0)),
  ]);
  return `data:image/png;base64,${toBase64(png)}`;
}

/**
 * Một bước: capture RGBA → data URL thumbnail 120x68. Trả null khi capture
 * hỏng (renderer chưa render / headless không có renderer).
 */
export function captureToThumb(cap) {
  const thumb = downsampleThumb(cap);
  if (!thumb) return null;
  return encodeThumbPng(thumb);
}
