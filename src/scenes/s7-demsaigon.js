// @ts-check
// T8 — Scene S7 Đêm Sài Gòn: cầu Ánh Sao (LED 3 màu + thác nước) +
// Nguyễn Huệ blue hour (DUSK) + Bến Thành đêm + skyline Landmark 81,
// đóng dấu "CAU ANH SAO" tại bệ chân cầu.
//
// Side-view platformer (như S6/T3p): 960x480, mặt đất feet 448,
// 2 thềm one-way: bậc lên cầu (row 52) + mặt cầu Ánh Sao (row 48, đi trên
// cầu, x 320..440). Đêm: blendEnv DAY -> DUSK (blue hour Nguyễn Huệ,
// dark 0.25) đúng 4s (240 tick); emitter switch bật lần lượt theo nhịp.
// L4: LED cầu + đèn lồng có glow sprite riêng (bước đồng tâm + dither).
// L7: đèn đánh dấu POI stamp (2 đèn lồng 2 bên bệ chân cầu + vòm LED
// trên đầu) + lối đi (6 đèn đường dọc phố đi bộ).
import {
  bakeScene, parseGrid, layerStack, Z, hexToLinear, skyGradient,
  createWind, createLife, createCloudDrift, uiText, measureText,
  FONT_TINY, FONT_UI, setFrame, createEmitterSwitch, blendEnv, drawTiny,
  crowdMember, createCrowdMember,
} from '../../engine/pixelcore.js';
import { registerPalettes, buildSceneEnv, blendProgress, BLEND_TICKS } from '../palette.js';
import { SG_UI_THEME, drawSgChip } from '../ui-theme.js';
import { createGameHud, withTouchJump, textureChip } from '../hud.js';
import { createCub } from '../cub.js';
import {
  NIGHT_SKY, NIGHT_WALL, NIGHT_STREET, NIGHT_LAMP, NIGHT_LAMP_LIGHT, INK,
} from '../palette-spec.js';
import { createPlatformerHero, createPlatformerCamera } from '../platformer.js';
import { worldFromRows } from '../levels.js';
import { HeroActor, heroStore, loadHeroLook } from '../hero.js';
import {
  createGameTriggers, stampLandmark, stampCount,
  captureThumb, recordCheckpoint, checkpointSpawn,
  addFoodZone, createFoodSession, dishDisplayName,
} from '../triggers.js';
import { liveStallsForScene, paintStall } from '../../recipes/food.js';
import {
  paintNeonSign, paintLitWindow, paintLantern, paintNeonTube, paintGlowSteps,
  emitterLevel, NEON_COLORS, LAMP_WARM,
} from '../../recipes/neon.js';

const VIEW_W = 480;
const VIEW_H = 270;
const S = setFrame(VIEW_W, VIEW_H);

registerPalettes();

/** Bố cục S7 (world px, scene 960x480). */
export const S7 = {
  W: 960, H: 480, VIEW_W, VIEW_H,
  SPAWN: { x: 48, y: 432 }, // feet 448, trên mặt đất
  GROUND_Y: 448,
  // Thềm one-way: bậc lên cầu (row 52, y 416) + mặt cầu Ánh Sao (row 48, y 384).
  // T13: leo 32px/tầng (trước 40px/tầng, row 51/46) — khớp S2–S5, khôi
  // phục margin clearance ≥4px theo luật apex−4px (apex đo 43.25, clearance 39.25).
  // T13 fixup: tier2 dời trái 32px (x0 44->40, x1 58->54) — khe tier1->tier2
  // 56px -> 24px (như S6, khe 24px đã leo được). Thử x336 (khe 40px) vẫn đáp
  // đất: hero tới y384 ở x~328, chưa tới mép thềm 336 — cung nhảy lên 32px
  // chỉ bay ~59px ngang tới độ cao thềm, nên khe phải ≤ ~32px mới leo được.
  TIERS: [
    { row: 52, x0: 24, x1: 36 }, // x 192..296
    { row: 48, x0: 40, x1: 54 }, // x 320..440 (mặt cầu Ánh Sao)
  ],
  // Bến Thành đêm (trái): tháp đồng hồ + mặt đồng hồ sáng.
  BEN_THANH: { x: 40, w: 190, tower: { x: 120, y: 150, w: 40, h: 298 }, clock: { x: 128, y: 250, w: 24, h: 24 } },
  // Cafe Apartment 42 (giữa): 6 cửa sổ sáng 2 hàng.
  APARTMENT: { x: 250, w: 180, windows: 6 },
  // Cầu Ánh Sao (phải): vòm từ (470, 360) lên đỉnh (690, 180) xuống (910, 360).
  BRIDGE: { x0: 470, apexX: 690, apexY: 240, x1: 910, baseY: 380 },
  PEDESTAL: { x: 468, y: 424, w: 36, h: 24 },
  STAMP: { id: 'cau-anh-sao', name: 'CẦU ÁNH SAO', x: 456, y: 424, w: 48, h: 24, cx: 480, cy: 436 },
  LAMPS: [60, 200, 360, 480, 680, 840],
};

/**
 * POI + đèn tín hiệu (L7):
 *   - stamp 'cau-anh-sao': 2 đèn lồng ở (458, 408) + (506, 408), 2 bên bệ
 *     + vòm LED cầu ngay trên đầu (điểm sáng lớn nhất scene).
 *   - lối đi: 6 đèn đường x = LAMPS dọc phố đi bộ.
 *   - chỗ nguy hiểm: chưa có (T9a/T9b).
 */
export const S7_POIS = [
  { id: 'cau-anh-sao', kind: 'stamp', x: 468, y: 424, markers: ['lantern-458', 'lantern-506', 'bridge-arch'] },
  { id: 'walkway', kind: 'path', markers: ['lamp-60', 'lamp-200', 'lamp-360', 'lamp-480', 'lamp-680', 'lamp-840'] },
];

/**
 * Dải tường tối sau lưng đường hero chạy — C8 fixup round 1 (verifier FAIL
 * c4cad8c, chuẩn T4). Như S6: đèn đường (point light r 60, intensity 1.6)
 * nhân sáng tường ~1.9x ngay dưới đầu đèn — dải chân tường tối cũ #312441
 * (lum 0.160) render thành #6a445a (0.305) sau lưng hero ở spawn và bệ,
 * C8 chỉ 2.44:1 (spawn) / 2.59:1 (bệ). Dải này vẽ bằng màu tối nhất palette
 * NIGHT_STREET[1] = 0x081431 (lum 0.077), render ~0.15 dưới đèn -> C8
 * ~5:1 (nhắm ≥3.2:1). Vùng: spawn (x 0-120, đèn x 60) + bệ cau-anh-sao
 * (x 440-560, đèn x 480), y 400-448. Bệ: dải chỉ phủ tới x 470, phần còn
 * lại là mặt nước dưới cầu — mặt nước cũng tối xuống cùng màu (xem
 * paintBridgeArch) để nền sau lưng hero đồng nhất. Không chạm thềm
 * (tier1 x 192-296, tier2 x 320-440 ở y 384).
 */
export const S7_DARK_BAND_COLOR = 0x081431; // = NIGHT_STREET[1]
export const S7_DARK_BANDS = [
  { x0: 0, x1: 120, y0: 400, y1: 448 },
  { x0: 440, x1: 560, y0: 400, y1: 448 },
];

const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],
  near: 1,
  haze: { preset: 'day', color: hexToLinear(0x312441), floor: { near: 0.02, far: 0.08 } },
  light: false,
});
const ENV_DAY = buildSceneEnv(STACK, 'day');
const ENV_DUSK = buildSceneEnv(STACK, 'dusk');

/** Lưới va chạm 120x60 (tile 8px): trần + 2 tường biên + mặt đất + 2 thềm. */
export function s7Rows() {
  const rows = [];
  for (let y = 0; y < 60; y++) {
    let row = '';
    for (let x = 0; x < 120; x++) {
      let ch = '.';
      if (y === 0 || x === 0 || x === 119) ch = '#';
      if (y >= 56) ch = '#';
      row += ch;
    }
    rows.push(row);
  }
  const set = (r, x0, x1) => { rows[r] = rows[r].slice(0, x0) + '-'.repeat(x1 - x0 + 1) + rows[r].slice(x1 + 1); };
  for (const t of S7.TIERS) set(t.row, t.x0, t.x1);
  return rows;
}

function rect(pb, x, y, w, h, c, z = Z.FRONT, emis = 0) {
  pb.brush({ z, occ: 0, emis }).rect(
    Math.round(x), Math.round(y), Math.round(w), Math.round(h), c);
}

function paintStreetNight(pb) {
  const { W, H, GROUND_Y } = S7;
  pb.brush({ z: Z.SURFACE, occ: 255 }).rect(0, GROUND_Y, W, H - GROUND_Y, NIGHT_STREET[1]);
  pb.brush({ z: Z.SURFACE, occ: 255 }).rect(0, GROUND_Y - 12, W, 12, NIGHT_LAMP[1]);
  rect(pb, 0, GROUND_Y - 12, W, 1, NIGHT_WALL[2], Z.SURFACE);
  rect(pb, 0, GROUND_Y - 1, W, 1, NIGHT_WALL[0], Z.SURFACE);
  // Lát đá phố đi bộ Nguyễn Huệ: ô vuông xen kẽ 2 tone.
  for (let x = 0; x < W; x += 32) {
    for (let y = GROUND_Y + 4; y < H; y += 16) {
      if (((x / 32) + ((y - GROUND_Y) / 16)) % 2 === 0) {
        rect(pb, x, y, 30, 14, NIGHT_WALL[2], Z.SURFACE);
      }
    }
  }
}

function paintTiers(pb) {
  for (const t of S7.TIERS) {
    const x = t.x0 * 8, w = (t.x1 - t.x0 + 1) * 8, y = t.row * 8;
    pb.brush({ z: Z.SURFACE, occ: 255 }).rect(x, y, w, 8, NIGHT_WALL[2]);
    rect(pb, x, y, w, 1, NIGHT_LAMP[1], Z.SURFACE);
    for (let px = x + 4; px < x + w; px += 16) rect(pb, px, y - 8, 1, 8, NIGHT_WALL[0], Z.FRONT);
    rect(pb, x, y - 8, w, 1, NIGHT_WALL[0], Z.FRONT);
  }
  // Mặt cầu: dải LED dọc mép thềm trên (trang trí, không phải emitter switch).
  const deck = S7.TIERS[1];
  for (let x = deck.x0 * 8; x < (deck.x1 + 1) * 8; x += 8) {
    rect(pb, x, deck.row * 8 - 1, 4, 1,
      (x / 8) % 3 === 0 ? NEON_COLORS.cyan : (x / 8) % 3 === 1 ? NEON_COLORS.yellow : NEON_COLORS.red,
      Z.FRONT, 100);
  }
}

/** Vẽ dải tường tối sau lưng hero (C8): nền tối + gờ trên + vạch panel mờ. */
function paintDarkBands(pb, bands, color) {
  for (const b of bands) {
    rect(pb, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, color, Z.WALL);
    rect(pb, b.x0, b.y0, b.x1 - b.x0, 1, NIGHT_WALL[0], Z.WALL);
    for (let tx = b.x0 + 24; tx < b.x1 - 8; tx += 32) {
      rect(pb, tx, b.y0 + 4, 1, b.y1 - b.y0 - 8, NIGHT_WALL[0], Z.WALL);
    }
  }
}

/** Bến Thành + Apartment 42 (Z.WALL). Ghi emitter rects. */
function paintFacades(pb, emitterRects) {
  const bt = S7.BEN_THANH;
  // Thân chợ + tháp đồng hồ (silhouette tối, viền sáng trên đỉnh).
  pb.brush({ z: Z.WALL, occ: 0 }).rect(bt.x, 300, bt.w, S7.GROUND_Y - 300, NIGHT_WALL[1]);
  // Dải chân tường tối (C8: hero đi trên vỉa hè có nền tối sau lưng).
  rect(pb, bt.x, 400, bt.w, S7.GROUND_Y - 400, NIGHT_WALL[0], Z.WALL);
  pb.brush({ z: Z.WALL, occ: 0 }).rect(bt.tower.x, bt.tower.y, bt.tower.w, bt.tower.h, NIGHT_WALL[1]);
  rect(pb, bt.tower.x, bt.tower.y, bt.tower.w, 2, NIGHT_LAMP[1], Z.WALL);
  // Dải tone ngang tháp (điểm ngắt mỗi 60px, phá mảng phẳng).
  for (const by of [210, 310, 370]) rect(pb, bt.tower.x, by, bt.tower.w, 2, NIGHT_WALL[0], Z.WALL);
  // Mặt đồng hồ sáng (emitter): mặt tròn vàng + kim tối.
  const c = bt.clock;
  paintLitWindow(pb, c.x, c.y, c.w, c.h, LAMP_WARM, { rects: emitterRects });
  rect(pb, c.x + 11, c.y + 3, 2, 9, INK, Z.WALL);
  rect(pb, c.x + 12, c.y + 11, 8, 2, INK, Z.WALL);
  // 4 cửa sổ chợ sáng (hàng y 330), biến thể rộng/chia ô.
  for (let i = 0; i < 4; i++) {
    paintLitWindow(pb, bt.x + 18 + i * 44, 330, i % 2 ? 12 : 14, 18, 0xd5ba9c,
      { rects: emitterRects, figure: i === 2, split: i % 2 ? 'h' : 'v' });
  }
  // Cafe Apartment 42: khối nhà + 6 cửa sổ sáng 2 hàng x 3 cột.
  const ap = S7.APARTMENT;
  pb.brush({ z: Z.WALL, occ: 0 }).rect(ap.x, 200, ap.w, S7.GROUND_Y - 200, NIGHT_WALL[2]);
  rect(pb, ap.x, 200, ap.w, 3, NIGHT_WALL[0], Z.WALL);
  // Dải chân tường tối (C8 + dark plane).
  rect(pb, ap.x, 400, ap.w, S7.GROUND_Y - 400, NIGHT_WALL[0], Z.WALL);
  for (let r = 0; r < 2; r++) {
    for (let col = 0; col < 3; col++) {
      paintLitWindow(pb, ap.x + 24 + col * 52, 270 + r * 60,
        col % 2 ? 10 : 12, r === 0 ? 14 : 12,
        col % 2 ? LAMP_WARM : NEON_COLORS.cyan,
        { rects: emitterRects, figure: r === 1 && col === 1, split: (r + col) % 2 ? 'h' : 'v' });
    }
  }
  // Biển hiệu dọc Apartment (neon vàng, dọc).
  paintNeonSign(pb, ap.x + ap.w - 22, 250, 16, 60, NEON_COLORS.yellow, { rects: emitterRects });
  // Dải tường tối sau lưng đường hero chạy (C8 fixup round 1): vẽ sau mặt
  // tiền, trước cột đèn/đèn lồng để các đèn vẫn nằm trên dải.
  paintDarkBands(pb, S7_DARK_BANDS, S7_DARK_BAND_COLOR);
  // Cột đèn đường: cột + đầu đèn trắng nóng (C3 p95 + L7 đánh dấu lối đi).
  for (const lx of S7.LAMPS) {
    rect(pb, lx - 1, 416, 2, 20, INK, Z.WALL);
    rect(pb, lx - 3, 416, 6, 4, 0xd5ba9c, Z.WALL);
    rect(pb, lx - 1, 417, 2, 2, 0xfff6dd, Z.WALL);
  }
  // Đèn lồng 2 bên bệ chân cầu (POI stamp, L7) + 2 cái trước Bến Thành.
  paintLantern(pb, 458, 388, 0xb13e53, { rects: emitterRects });
  paintLantern(pb, 506, 388, 0xb13e53, { rects: emitterRects });
  paintLantern(pb, 60, 300, 0xb13e53, { rects: emitterRects });
  paintLantern(pb, 200, 300, 0xb13e53, { rects: emitterRects });
}

/** Vòm cầu Ánh Sao + thác LED (surface layer, Z.WALL — sau play plane).
 *  Vẽ ở surface để rect emitter là world px (parallax 1), một switch duy
 *  nhất cho cả scene; mid layer parallax 0.8 có texel khác world px nên
 *  không đặt emitter ở đó. Ghi emitter rects. */
function paintBridgeArch(M, emitterRects) {
  const b = S7.BRIDGE;
  const z = Z.WALL;
  // Vòm: bậc thang cong từ 2 chân lên đỉnh (mỗi bậc 1 rect).
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps; // 0..1 trái -> phải
    const x = b.x0 + (b.x1 - b.x0) * u;
    const y = b.baseY - (b.baseY - b.apexY) * Math.sin(u * Math.PI);
    M.brush({ z, occ: 0 }).rect(Math.round(x) - 8, Math.round(y), 20, 10, NIGHT_WALL[0]);
  }
  // LED dọc vòm: 6 đoạn ống neon xen kẽ 3 màu (emitter, Z.WALL).
  const ledColors = [NEON_COLORS.cyan, NEON_COLORS.yellow, NEON_COLORS.red,
    NEON_COLORS.cyan, NEON_COLORS.yellow, NEON_COLORS.red];
  for (let i = 0; i < 6; i++) {
    const u0 = i / 6, u1 = (i + 1) / 6;
    const x0 = b.x0 + (b.x1 - b.x0) * u0;
    const y0 = b.baseY - (b.baseY - b.apexY) * Math.sin(u0 * Math.PI);
    const x1 = b.x0 + (b.x1 - b.x0) * u1;
    const y1 = b.baseY - (b.baseY - b.apexY) * Math.sin(u1 * Math.PI);
    paintNeonTube(M, Math.round(x0), Math.round(y0) - 2, Math.round(x1), Math.round(y1) - 2,
      ledColors[i], { rects: emitterRects, z });
  }
  // Thác 7 màu -> 3 màu neon xen kẽ: 5 dải dọc dưới đỉnh vòm.
  const fallColors = [NEON_COLORS.cyan, NEON_COLORS.yellow, NEON_COLORS.red,
    NEON_COLORS.cyan, NEON_COLORS.yellow];
  for (let i = 0; i < 5; i++) {
    const fx = b.apexX - 40 + i * 20;
    paintNeonTube(M, fx, b.apexY + 12, fx, b.apexY + 90, fallColors[i],
      { rects: emitterRects, z });
  }
  // Mặt nước dưới cầu (sau play plane): dải tối + vệt phản chiếu đứt đoạn 3 màu.
  // C8 fixup round 1: mặt nước tối xuống cùng màu dải tường tối
  // (NIGHT_STREET[1] = 0x081431) để nền sau lưng hero ở bệ chân cầu đồng
  // nhất tối — trước đây #312441 bị đèn bệ (x 480) nhân sáng thành #6a445a.
  M.brush({ z, occ: 0 }).rect(b.x0, 400, b.x1 - b.x0, 48, NIGHT_STREET[1]);
  const streaks = [NEON_COLORS.cyan, NEON_COLORS.yellow, NEON_COLORS.red];
  for (let i = 0; i < 18; i++) {
    const sx = b.x0 + 12 + i * 24;
    const sy = 408 + (i % 3) * 10;
    rect(M, sx, sy, 10, 2, streaks[i % 3], z, 60);
  }
}

/** Bệ đóng dấu + ghế đá + cây (Z.FRONT). */
function paintStreetProps(pb) {
  const p = S7.PEDESTAL;
  pb.brush({ z: Z.FRONT, occ: 0 }).rect(p.x, p.y, p.w, p.h, NIGHT_LAMP[1]);
  rect(pb, p.x, p.y, p.w, 2, NIGHT_LAMP[2], Z.FRONT);
  rect(pb, p.x + 15, p.y + 6, 6, 6, LAMP_WARM, Z.FRONT, 120);
  // Ghế đá dọc phố đi bộ + cây xanh tối.
  for (const bx of [150, 320, 640, 820]) {
    rect(pb, bx, 432, 24, 4, NIGHT_WALL[2], Z.FRONT);
    rect(pb, bx + 2, 436, 3, 12, NIGHT_WALL[0], Z.FRONT);
    rect(pb, bx + 19, 436, 3, 12, NIGHT_WALL[0], Z.FRONT);
  }
  for (const tx of [240, 560, 760]) {
    rect(pb, tx, 420, 3, 28, NIGHT_WALL[0], Z.FRONT);
    rect(pb, tx - 6, 408, 15, 12, NIGHT_WALL[1], Z.FRONT);
  }
}

/** Skyline xa đêm (far layer): L81 + Bitexco + khối nhà, cửa sáng tĩnh. */
function paintFarSkylineNight(F) {
  const blocks = [
    [60, 200, 50, 70], [180, 210, 60, 60], [300, 190, 44, 80],
    [360, 215, 70, 55], [760, 210, 64, 60], [850, 195, 46, 75],
  ];
  for (const [x, y, w, h] of blocks) {
    F.brush({ z: 0.95, occ: 0 }).rect(x, y, w, h, NIGHT_WALL[0]);
  }
  F.brush({ z: 0.95, occ: 0 }).rect(136, 120, 22, 50, NIGHT_WALL[0]);
  F.brush({ z: 0.95, occ: 0 }).rect(140, 104, 14, 16, NIGHT_WALL[0]);
  F.brush({ z: 0.95, occ: 0 }).rect(706, 150, 28, 35, NIGHT_WALL[0]);
  F.brush({ z: 0.95, occ: 0 }).rect(712, 138, 16, 12, NIGHT_WALL[0]);
  const lit = [[70, 220], [140, 190], [190, 230], [310, 210], [710, 200], [860, 215]];
  for (const [x, y] of lit) rect(F, x, y, 2, 2, LAMP_WARM, 0.95, 200);
}

let BAKED = null;
let BAKE_MS = null;
/** Emitter rects — surface layer + mid layer (vòm cầu). Ghi khi bake. */
export const S7_EMITTERS = [];
function bakeS7() {
  if (BAKED) return BAKED;
  const t0 = performance.now();
  const grid = parseGrid(s7Rows());
  S7_EMITTERS.length = 0;
  BAKED = bakeScene({
    seed: 1, view: [VIEW_W, VIEW_H], size: [S7.W, S7.H],
    grid,
    layers: STACK.layers,
    stages: [
      {
        name: 'far', paint(ctx) {
          const F = ctx.layers.far;
          // Trời blue hour: tím sẫm -> tím hồng (DUSK).
          skyGradient(F, 0, 0, F.w, Math.round(F.h * 0.6),
            [0x312441, 0x6a445a, 0x523c52], { seed: ctx.seed });
          let s = 11;
          const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
          for (let i = 0; i < 24; i++) {
            const x = Math.floor(rnd() * F.w), y = Math.floor(rnd() * 70);
            rect(F, x, y, 1, 1, 0x9ca1a4, 0.95, rnd() < 0.3 ? 120 : 0);
          }
          paintFarSkylineNight(F);
        },
      },
      {
        name: 'mid', paint(ctx) {
          const M = ctx.layers.mid;
          // Dãy mái nhà giữa (tối) bên trái.
          const roofs = [[0, 230, 240, 40], [250, 215, 200, 55]];
          for (const [x, y, w, h] of roofs) {
            M.brush({ z: 0.85, occ: 0 }).rect(x, y, w, h, NIGHT_WALL[0]);
            M.brush({ z: 0.85, occ: 0 }).rect(x, y, w, 2, NIGHT_WALL[1]);
          }
        },
      },
      {
        name: 'surface', paint(ctx) {
          const P = ctx.layers.surface;
          paintStreetNight(P);
          paintTiers(P);
          paintFacades(P, S7_EMITTERS);
          paintBridgeArch(P, S7_EMITTERS);
          paintStreetProps(P);
          // T7: quầy cà phê sữa đá trên thềm 1 (bậc lên cầu).
          for (const st of liveStallsForScene('s7')) paintStall(P, st);
        },
      },
    ],
  });
  BAKE_MS = performance.now() - t0;
  return BAKED;
}
/** Bake S7 + số ms đo được (T13, như S2–S5; fallback ÷3.56 = 960×480 ÷ 480×270). */
export function bakeS7Measured() {
  bakeS7();
  const perScreen = BAKED.stats && BAKED.stats.msPerScreen != null
    ? BAKED.stats.msPerScreen : BAKE_MS / 3.56;
  return { baked: BAKED, ms: BAKE_MS, screens: S7.W / VIEW_W, perScreen };
}

/** Timeline demo (?demo=1): đi phải suốt phố, qua bệ chân cầu. */
const DEMO_TIMELINE = [{ at: 0, hold: 'right' }];

const CROWD_COLORS = [
  { skin: 0xd5ba9c, hair: 0x312441, top: 0xb13e53, topLit: 0xef7d57, legs: 0x1a1c2c },
  { skin: 0xd5ba9c, hair: 0x081431, top: 0x3b5dc9, topLit: 0x41a6f6, legs: 0x312441 },
  { skin: 0xb47139, hair: 0x1a1c2c, top: 0x38b764, topLit: 0xa7f070, legs: 0x1a1c2c },
];
// Người đi dạo Nguyễn Huệ (walk 1, phase trôi theo tick).
const CROWD = [
  { x: 150, h: 12, c: 0, dir: 1 }, { x: 260, h: 11, c: 1, dir: -1 },
  { x: 380, h: 13, c: 2, dir: 1 }, { x: 520, h: 10, c: 0, dir: -1 },
  { x: 660, h: 12, c: 1, dir: 1 }, { x: 800, h: 11, c: 2, dir: -1 },
];

/**
 * Factory scene S7.
 * @param {any} app
 * @param {any} env LightEnv dùng chung — S7 dùng env riêng (blend DAY->DUSK), tham số chỉ để giữ chữ ký chung
 */
export function createS7Scene(app, env) {
  void env;
  const world = worldFromRows(s7Rows(), []);
  // UI fixup Gap 2: theme Sài Gòn duy nhất (U1) — không gọi createUiTheme()
  // trần nữa; HUD T11 thật (chips + pause + nút nhảy) thay dòng HUD chữ trơ.
  const theme = SG_UI_THEME;
  const store = heroStore();
  // WO-1: cúp thật (createCub, T9a: READY -> RIDE 20s -> COOLDOWN 60s),
  // tick mỗi frame trong update(), chip CUP hiện trên HUD. Ride áp
  // feel cúp thật lên hero platformer (RUN_MAX 120 -> 156, x1.3).
  // Chưa có phím/nút lên cúp trong game — chỉ ?cub= test hook gọi
  // startRide (xem DECISIONS Gap 2 r1).
  const cub = createCub();
  const hud = createGameHud({ store, cub });
  let cubRiding = false;
  /** Ride thật: feel cúp chỉ khi đang RIDE, trả về khi hết ride. */
  function syncCubFeel() {
    if (!hero) return;
    const riding = cub.state === 'ride';
    if (riding && !cubRiding) { cub.applyFeel(hero); cubRiding = true; }
    else if (!riding && cubRiding) { cub.removeFeel(hero); cubRiding = false; }
  }
  const wind = createWind({ x: 10, gust: 16, seed: 1 });
  const life = createLife({ wind, view: [VIEW_W, VIEW_H], seed: 1 });
  life.add(createCloudDrift({
    x: 0, y: 8, w: S7.W, h: 50, count: 8, speed: 3,
    colors: [0x312441, 0x523c52, 0x523c52], plane: STACK.planes[1],
  }));
  const CAM = { x: 0, y: 0 };
  let hero = null;
  let cam = null;
  let heroActor = null;
  let zones = null;
  let food = null; // T7: phiên ăn tại quầy
  let tick = 0;
  let burst = null;
  let toast = null;
  let pendingSelfie = null;
  let demoSet = false;
  const blendEnvObj = blendEnv({}, ENV_DAY, ENV_DUSK, 0);
  /** @type {any} */ let emitterSwitchSurf = null;
  const lamps = [
    ...S7.LAMPS.map((lx) => ({
      x: lx, y: 430, color: NIGHT_LAMP_LIGHT, intensity: 1.6, radius: 60, kind: 'point',
    })),
    { x: 690, y: 260, color: hexToLinear(NEON_COLORS.cyan), intensity: 0.8, radius: 40, kind: 'point' },
    { x: 140, y: 262, color: hexToLinear(LAMP_WARM), intensity: 0.8, radius: 40, kind: 'point' },
  ];

  function openSelfie(lm, thumb = null) {
    app.push('selfie-s1', {
      landmark: lm, store, cam: CAM, thumb,
      auto: !!app.param && app.param('auto', false),
    });
  }

  function onTrigger(type, z) {
    // T7: zone quán ăn enter/exit -> phiên ăn.
    if (type === 'enter' || type === 'exit') {
      if (food) food.onTrigger(type, z);
      return;
    }
    if (type === 'checkpoint') {
      recordCheckpoint(store, zones, 's7');
      return;
    }
    if (type !== 'pickup') return;
    if (z.id !== S7.STAMP.id) return;
    if (!stampLandmark(store, z.id)) return;
    const thumb = captureThumb(app);
    burst = { x: z.x + z.w / 2, y: z.y + 12, t0: tick };
    toast = { text: `${S7.STAMP.name} - ĐÃ ĐÓNG DẤU`, until: tick + 180 };
    if (app.audio) app.audio.play('pickup');
    pendingSelfie = { lm: { id: S7.STAMP.id, name: S7.STAMP.name }, at: tick + 50, thumb };
  }

  const scene = {
    camera: CAM,
    enter(_app, data) {
      bakeS7();
      app.renderer?.setEnvironment(blendEnvObj);
      app.renderer?.preloadPalette('saigon');
      app.setLayers(BAKED);
      // 1 switch trên surface layer (rect = world px, parallax 1). Vòm cầu
      // cũng vẽ ở surface (Z.WALL) nên cùng switch — xem paintBridgeArch.
      emitterSwitchSurf = null;
      const surf = BAKED.layers.find((l) => l.name === 'surface');
      if (surf && app.renderer && typeof app.renderer.updateLayerRect === 'function') {
        emitterSwitchSurf = createEmitterSwitch(app.renderer, surf, S7_EMITTERS,
          { off: 0x1c1820, start: 0 });
      }
      let spawn = { ...S7.SPAWN };
      const poi = app.param ? String(app.param('poi', '')) : '';
      if (poi === S7.STAMP.id) {
        spawn = { x: S7.STAMP.cx - 6, y: 432 };
      } else if (data && data.spawn) {
        spawn = data.spawn;
      } else {
        spawn = checkpointSpawn(store, 's7', S7.SPAWN);
      }
      // T7: ?food=<dishId|stallId>: spawn ngay trong zone quầy (giống ?poi=),
      // đặt hero ở GHẾ NHỰA (mép trái quầy) để lúc ăn ngồi đúng ghế.
      const foodId = app.param ? String(app.param('food', '')) : '';
      if (foodId) {
        const st = liveStallsForScene('s7').find((s) => s.dish === foodId || s.id === foodId);
        if (st) spawn = { x: st.zone.x + 4, y: st.zone.y + st.zone.h - 16 };
      }
      hero = createPlatformerHero(world, { x: spawn.x, y: spawn.y });
      cam = createPlatformerCamera(VIEW_W, VIEW_H, S7.W, S7.H);
      cam.snap(hero);
      scene.camera = cam.cam;
      Object.assign(CAM, cam.cam);
      heroActor = new HeroActor(loadHeroLook(store), { H: 30 });
      heroActor.setMode('idle', 'E');
      // ?cub=ride|cooldown: test hook cho đồng hồ cúp (như ?poi=/?food=).
      const cubParam = app.param ? String(app.param('cub', '')) : '';
      if (cubParam === 'ride') { if (cub.startRide()) syncCubFeel(); }
      else if (cubParam === 'cooldown') { cub.startRide(); cub.update(20); }
      zones = createGameTriggers(store, {
        spawn: { ...S7.SPAWN },
        pickups: [{ id: S7.STAMP.id, x: S7.STAMP.x, y: S7.STAMP.y, w: S7.STAMP.w, h: S7.STAMP.h, pad: 4 }],
        checkpoints: [{ id: 'cp-s7-start', x: 40, y: 400, w: 16, h: 48, layer: 0 }],
      }, { sceneId: 's7' });
      // T7: zone quán ăn (enter/exit mỗi lần) + phiên ăn.
      food = createFoodSession(store, {
        auto: !!(app.param && app.param('autoeat', false)),
      });
      for (const st of liveStallsForScene('s7')) {
        addFoodZone(zones, {
          id: st.id, dish: st.dish, x: st.zone.x, y: st.zone.y, w: st.zone.w, h: st.zone.h,
        });
      }
      tick = 0;
      burst = null;
      toast = null;
      pendingSelfie = null;
      blendEnv(blendEnvObj, ENV_DAY, ENV_DUSK, 0);
      if (app.param && app.param('demo', false) && !demoSet) {
        demoSet = true;
        app.input.script.timeline(DEMO_TIMELINE);
      }
    },
    update(dt, _app) {
      tick += 1;
      cub.update(dt); // WO-1: đồng hồ cúp chạy theo thời gian game thật.
      syncCubFeel();
      const p = blendProgress(tick);
      blendEnv(blendEnvObj, ENV_DAY, ENV_DUSK, p);
      const lv = (i) => emitterLevel(i, tick / 60, { start: 0.3, stagger: 0.12, ramp: 0.5 });
      if (emitterSwitchSurf) emitterSwitchSurf.setAll(lv);
      life.update(dt, CAM);
      if (pendingSelfie && tick >= pendingSelfie.at) {
        const lm = pendingSelfie.lm;
        const thumb = pendingSelfie.thumb;
        pendingSelfie = null;
        openSelfie(lm, thumb);
        return;
      }
      if (!hero || !cam || !heroActor || !zones) return;
      // HUD T11 giữ phím pause (Esc/P) + nút II: mở menu pause. Hero chạy
      // qua withTouchJump để nút nhảy cảm ứng nhảy thật + hero không tự
      // toggle paused của nó khi thấy Esc (hud.js giữ pause).
      if (hud.update(app.input) === 'pause') {
        app.push('pause', { store });
        return;
      }
      world.update(dt);
      // T7: phiên ăn chạy trước — đang ăn thì hero đứng yên, pose ngồi.
      if (food) {
        food.update(dt, app.input);
        const ate = food.takeAte();
        if (ate) {
          toast = { text: `${dishDisplayName(ate)} - ĐÃ ĂN XONG`, until: tick + 180 };
          if (app.audio) app.audio.play('pickup');
        }
      }
      if (food && food.eating) {
        heroActor.updateSit(dt);
      } else {
        hero.update(dt, withTouchJump(app.input, hud.jump.touch));
        cam.update(dt, hero);
        Object.assign(CAM, cam.cam);
        heroActor.updateFromPlatformer(dt, hero.anim);
      }
      zones.update(hero.body, onTrigger);
    },
    render(r) {
      life.draw(r.batch, 0, r.camera);
      life.lights(r);
      for (const l of lamps) r.addLight(l);
      const cm = createCrowdMember();
      for (let i = 0; i < CROWD.length; i++) {
        const c = CROWD[i];
        crowdMember(cm, i, 1);
        drawTiny(r.batch, c.x, 448, c.h, CROWD_COLORS[c.c], {
          phase: ((tick / 60 + cm.phase) % 1),
          facing: c.dir, walk: 1,
        });
      }
      if (hero && heroActor) heroActor.draw(r, hero.x + 4, hero.y + 16);
      // T7: hơi nóng trên nồi quầy khi đứng gần / đang ăn.
      if (food) food.drawSteam(r);
      if (burst) {
        const age = tick - burst.t0;
        if (age >= 0 && age < 48) {
          const a = 1 - age / 48;
          const rad = 4 + (age / 48) * 22;
          for (let i = 0; i < 12; i++) {
            const ang = (i / 12) * Math.PI * 2;
            const sx = Math.round(burst.x + Math.cos(ang) * rad);
            const sy = Math.round(burst.y - 6 + Math.sin(ang) * rad * 0.7);
            r.fx.star(sx, sy, 3, i % 2 ? 0xf4f4f4 : 0xffcd75, a, 1);
          }
        } else if (age >= 48) {
          burst = null;
        }
      }
    },
    drawUi(ui, _app) {
      // HUD T11 thật: chips DAU/MON + nút pause II + nút nhảy (rìa màn hình,
      // giữa trống — U7). Bỏ dòng HUD chữ trơ cũ + tiêu đề giữa 'DEM SAI GON
      // - NGUYEN HUE' (nằm giữa hàng HUD, chồng chip cúp 192..308; tên bệ
      // đã có ở biển dưới, không mất thông tin).
      hud.draw(ui);
      // Toast trên chip vàng SG (U3): chữ mực trên vàng đọc được trên nền
      // đêm (tường tối / neon), không còn chữ đỏ trơ trên nền tối.
      if (toast && tick < toast.until) {
        const w = measureText(toast.text, FONT_UI) + 18;
        const x = Math.round(240 - w / 2);
        drawSgChip(ui, x, 38, w, 16, 0xb13e53);
        textureChip(ui, x, 38, w, 16);
        uiText(ui, toast.text, 240, 42, theme,
          { font: FONT_UI, align: 'center', color: 0x1a1c2c });
      }
      // T7: gợi ý / thanh tiến trình ăn trên đầu hero.
      if (food && hero && cam) {
        food.drawUi(ui, theme, hero.x + 4 - Math.round(cam.cam.x), hero.y + 16 - Math.round(cam.cam.y));
      }
      // Biển tên bệ trên chip vàng SG (U3) — BUG CŨ: y 412 là tọa độ world,
      // vẽ thẳng vào drawUi (screen 270) nên biển chưa bao giờ hiện; nay
      // tính đúng screen y = world y - cam.y, ngay trên đỉnh bệ.
      if (hero && cam) {
        const sx = S7.STAMP.cx - Math.round(cam.cam.x);
        if (sx > -40 && sx < VIEW_W + 40) {
          const done = !!(store.data.progress.stamps ?? {})[S7.STAMP.id];
          const label = done ? 'CẦU ÁNH SAO [XONG]' : 'CẦU ÁNH SAO';
          const w = measureText(label, FONT_TINY) + 14;
          const sy = S7.PEDESTAL.y - 14 - Math.round(cam.cam.y);
          drawSgChip(ui, Math.round(sx - w / 2), sy, w, 12, done ? 0x38b764 : 0xb13e53);
          textureChip(ui, Math.round(sx - w / 2), sy, w, 12);
          uiText(ui, label, sx, sy + 2, theme,
            { font: FONT_TINY, align: 'center', color: 0x1a1c2c });
        }
      }
    },
    boxes() {
      const out = [];
      if (hero) {
        const b = hero.box();
        out.push({
          name: 'hero', x: b.x, y: b.y, w: b.w, h: b.h, role: 'hero',
          state: hero.grounded ? (Math.abs(hero.vx) > 1 ? 'run' : 'idle') : 'air',
        });
      }
      out.push({
        name: 'poi-cau-anh-sao', x: S7.STAMP.x, y: S7.STAMP.y, w: S7.STAMP.w, h: S7.STAMP.h,
        role: 'poi', state: (store.data.progress.stamps ?? {})[S7.STAMP.id] ? 'stamped' : 'open',
      });
      return out;
    },
    inspect() {
      const b = hero ? hero.box() : { x: 0, y: 0 };
      return {
        scene: 's7',
        x: b.x, y: b.y,
        grounded: hero ? hero.grounded : false,
        blendTick: tick,
        blendT: Math.round(blendProgress(tick) * 1000) / 1000,
        blendMs: Math.min(tick, BLEND_TICKS) * (1000 / 60),
        blendDone: tick >= BLEND_TICKS,
        emitters: S7_EMITTERS.length,
        emittersLit: emitterSwitchSurf
          ? S7_EMITTERS.filter((_, i) => emitterSwitchSurf.level(i) >= 1).length
          : S7_EMITTERS.length,
        switchActive: !!emitterSwitchSurf,
        lamps: lamps.length,
        stamps: stampCount(store),
        cub: { state: cub.state, timeLeft: Math.round(cub.timeLeft * 100) / 100, riding: cubRiding },
        runMax: hero ? hero.feel.RUN_MAX : null,
        food: food ? food.inspect() : null,
        tick,
      };
    },
  };
  return scene;
}
