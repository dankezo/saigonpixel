// @ts-check
// T8 — Scene S6 Bùi Viện đêm (SG-NIGHT): phố bar/club, neon 3 màu bão hòa
// (cyan/vàng/đỏ, SPEC §5) + đèn vàng, DJ + vũ công, đám đông, đóng dấu
// "BUI VIEN" tại bệ trước club.
//
// Side-view platformer (như level mẫu T3p): 960x480, mặt đất feet 448,
// 2 thềm one-way (ban công tầng 1 / sân thượng tầng 2, cách nhau 40px =
// 5 tile, vừa tầm nhảy apex 43px), camera cuộn ngang + dọc.
// Đêm: blendEnv DAY -> NIGHT đúng 4s (240 tick) khi vào scene; cửa sổ /
// biển neon / đèn lồng bake FULL emissive rồi bật lần lượt bằng
// createEmitterSwitch theo cùng nhịp blend (xem recipes/neon.js).
// L4: mỗi biển neon + đèn lồng có glow sprite riêng (bước đồng tâm +
// dither, KHÔNG halo gaussian). L7: đèn đánh dấu POI stamp (2 đèn lồng
// 2 bên bệ) + lối đi (6 đèn đường dọc phố) — xem S6.POIS.
// Cổng sang S7 chưa có (S7 vẽ ở task này nhưng nối cổng là việc T12/T15);
// tường phải hiện là đặc.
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
  paintNeonSign, paintLitWindow, paintLantern, paintGlowSteps, emitterLevel,
  NEON_COLORS, LAMP_WARM,
} from '../../recipes/neon.js';

const VIEW_W = 480;
const VIEW_H = 270;
const S = setFrame(VIEW_W, VIEW_H);

registerPalettes();

/** Bố cục S6 (world px, scene 960x480). Đồng bộ với plan S6 trong file này. */
export const S6 = {
  W: 960, H: 480, VIEW_W, VIEW_H,
  SPAWN: { x: 48, y: 432 }, // feet 448, trên mặt đất
  GROUND_Y: 448,
  // Thềm one-way: ban công tầng 1 (row 52, y 416) + sân thượng (row 48, y 384).
  // T13: leo 32px/tầng (trước 40px/tầng, row 51/46) — khớp S2–S5, khôi
  // phục margin clearance ≥4px theo luật apex−4px (apex đo 43.25, clearance 39.25).
  TIERS: [
    { row: 52, x0: 20, x1: 32 }, // x 160..264
    { row: 48, x0: 36, x1: 50 }, // x 288..408 (cách mép tier1 24px — nhảy lên được)
  ],
  // 4 mặt tiền dọc phố (Z.WALL): bar / quán ăn / club / hotel.
  BUILDINGS: [
    { x: 40, w: 190, name: 'BAR', sign: { x: 80, y: 228, w: 90, h: 22, color: NEON_COLORS.cyan } },
    { x: 250, w: 190, name: 'QUÁN ĂN', sign: { x: 280, y: 228, w: 110, h: 22, color: NEON_COLORS.yellow } },
    { x: 460, w: 190, name: 'CLUB', sign: { x: 500, y: 222, w: 100, h: 26, color: NEON_COLORS.red } },
    { x: 670, w: 250, name: 'HOTEL', sign: { x: 700, y: 228, w: 90, h: 22, color: NEON_COLORS.yellow } },
  ],
  // Bệ đóng dấu "BUI VIEN" trước club (POI stamp), 2 đèn lồng 2 bên.
  PEDESTAL: { x: 508, y: 424, w: 36, h: 24 },
  STAMP: { id: 'bui-vien', name: 'BÙI VIỆN', x: 496, y: 424, w: 48, h: 24, cx: 520, cy: 436 },
  // 6 đèn đường dọc phố (lối đi, L7) — vị trí x, y chân đèn.
  LAMPS: [60, 200, 360, 520, 680, 840],
  // Sân khấu DJ bên phải (mặt đường): sàn y 400..448, DJ + 2 vũ công.
  STAGE: { x: 760, y: 400, w: 160, h: 48 },
  DANCERS: [{ x: 795, y: 400 }, { x: 880, y: 400 }],
  DJ: { x: 838, y: 400 },
};

/**
 * POI + đèn tín hiệu (L7 — đối chiếu vị trí đèn với POI, không đặt ngẫu nhiên):
 *   - stamp 'bui-vien': 2 đèn lồng ở (498, 408) + (546, 408), 2 bên bệ.
 *   - lối đi: 6 đèn đường x = LAMPS, chân đèn y 400, pool sáng r 90.
 *   - chỗ nguy hiểm: chưa có (hazard là việc T9a/T9b — đèn báo nguy hiểm
 *     gắn khi đó, không bịa vị trí ở đây).
 */
export const S6_POIS = [
  { id: 'bui-vien', kind: 'stamp', x: 508, y: 424, markers: ['lantern-498', 'lantern-546'] },
  { id: 'walkway', kind: 'path', markers: ['lamp-60', 'lamp-200', 'lamp-360', 'lamp-520', 'lamp-680', 'lamp-840'] },
];

/**
 * Dải tường tối sau lưng đường hero chạy — C8 fixup round 1 (verifier FAIL
 * c4cad8c, chuẩn T4). Nguyên nhân: đèn đường là point light (r 60,
 * intensity 1.6) nhân sáng tường ~1.9x ngay dưới đầu đèn — tường chân
 * #312441 (lum 0.160) render thành #6a445a (0.305) sau lưng hero ở spawn
 * và bệ, C8 chỉ 2.44:1. Dải này vẽ bằng màu tối nhất palette
 * NIGHT_STREET[1] = 0x081431 (lum 0.077), render ~0.15 dưới đèn -> C8
 * ~5:1 (nhắm ≥3.2:1). Vùng: spawn (x 0-120, đèn x 60) + bệ bui-vien
 * (x 440-600, đèn x 520), y 400-448 (hàng thân hero y 410-430, tức màn
 * hình 200-220). Không chạm thềm (tier1 x 160-264, tier2 x 288-408).
 */
export const S6_DARK_BAND_COLOR = 0x081431; // = NIGHT_STREET[1]
export const S6_DARK_BANDS = [
  { x0: 0, x1: 120, y0: 400, y1: 448 },
  { x0: 440, x1: 600, y0: 400, y1: 448 },
];

const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],
  near: 1,
  haze: { preset: 'day', color: hexToLinear(0x312441), floor: { near: 0.02, far: 0.08 } },
  light: false,
});
const ENV_DAY = buildSceneEnv(STACK, 'day');
const ENV_NIGHT = buildSceneEnv(STACK, 'night');

/** Lưới va chạm 120x60 (tile 8px): trần + 2 tường biên + mặt đất + 2 thềm. */
export function s6Rows() {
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
  for (const t of S6.TIERS) set(t.row, t.x0, t.x1);
  return rows;
}

/** Brush rect nhanh 1 màu. */
function rect(pb, x, y, w, h, c, z = Z.FRONT, emis = 0) {
  pb.brush({ z, occ: 0, emis }).rect(
    Math.round(x), Math.round(y), Math.round(w), Math.round(h), c);
}

/** Mặt đường đêm + vỉa hè + vạch làn (play plane, Z.SURFACE). */
function paintStreetNight(pb) {
  const { W, H, GROUND_Y } = S6;
  pb.brush({ z: Z.SURFACE, occ: 255 }).rect(0, GROUND_Y, W, H - GROUND_Y, NIGHT_STREET[1]);
  pb.brush({ z: Z.SURFACE, occ: 255 }).rect(0, GROUND_Y - 12, W, 12, NIGHT_LAMP[1]);
  rect(pb, 0, GROUND_Y - 12, W, 1, NIGHT_WALL[2], Z.SURFACE);
  rect(pb, 0, GROUND_Y - 1, W, 1, NIGHT_WALL[0], Z.SURFACE);
  // Vạch làn đứt giữa đường + 2 nắp cống.
  for (let x = 24; x < W; x += 48) rect(pb, x, GROUND_Y + 14, 12, 2, NIGHT_WALL[2], Z.SURFACE);
  for (const mx of [300, 700]) {
    pb.brush({ z: Z.SURFACE, occ: 255 }).rect(mx, GROUND_Y + 22, 10, 4, NIGHT_STREET[0]);
  }
}

/** Thềm one-way: slab đá + lan can (vẽ theo đúng lưới va chạm). */
function paintTiers(pb) {
  for (const t of S6.TIERS) {
    const x = t.x0 * 8, w = (t.x1 - t.x0 + 1) * 8, y = t.row * 8;
    pb.brush({ z: Z.SURFACE, occ: 255 }).rect(x, y, w, 8, NIGHT_WALL[2]);
    rect(pb, x, y, w, 1, NIGHT_LAMP[1], Z.SURFACE);
    for (let px = x + 4; px < x + w; px += 16) rect(pb, px, y - 8, 1, 8, NIGHT_WALL[0], Z.FRONT);
    rect(pb, x, y - 8, w, 1, NIGHT_WALL[0], Z.FRONT);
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

/** Mặt tiền + biển neon + cửa sổ sáng + đèn lồng (Z.WALL). Ghi emitter rects. */
function paintFacades(pb, emitterRects) {
  for (const b of S6.BUILDINGS) {
    const body = b.name === 'QUÁN ĂN' || b.name === 'HOTEL' ? 2 : 1;
    pb.brush({ z: Z.WALL, occ: 0 }).rect(b.x, 120, b.w, S6.GROUND_Y - 120, NIGHT_WALL[body]);
    // Pilaster dọc (tone xen kẽ) + chân tường tối + gờ mái.
    rect(pb, b.x, 120, b.w, 3, NIGHT_WALL[0], Z.WALL);
    rect(pb, b.x, S6.GROUND_Y - 28, b.w, 28, NIGHT_WALL[0], Z.WALL);
    for (let px = b.x + 8; px < b.x + b.w - 4; px += 46) {
      rect(pb, px, 130, 3, S6.GROUND_Y - 130, NIGHT_WALL[0], Z.WALL);
    }
    // Mái hiên sọc trên cửa sổ (vàng / đỏ xen kẽ, 8px/sọc).
    for (let ax = b.x + 12; ax < b.x + b.w - 12; ax += 16) {
      rect(pb, ax, 256, 8, 10, NIGHT_LAMP[2], Z.WALL);
      rect(pb, ax + 8, 256, 8, 10, 0xb13e53, Z.WALL);
    }
    // Biển neon của quán (y 222-228: trong vùng camera y 210..480).
    const sg = b.sign;
    paintNeonSign(pb, sg.x, sg.y, sg.w, sg.h, sg.color, { rects: emitterRects });
    // 4 cửa sổ sáng / mặt tiền (hàng y 272), xen kẽ màu ấm / vàng,
    // biến thể rộng 14/12 + chia ô dọc/ngang (round 1: chống dập khuôn).
    for (let i = 0; i < 4; i++) {
      const wx = b.x + 20 + i * 46;
      paintLitWindow(pb, wx, 272, i % 2 ? 12 : 14, 18, i % 2 ? LAMP_WARM : 0xd5ba9c,
        { rects: emitterRects, figure: i === 1, split: i % 2 ? 'h' : 'v' });
    }
    // Hàng 2: cửa sổ TỐI (không emitter): khung ấm + bệ (edge ở giữa khung).
    for (let i = 0; i < 4; i++) {
      const wx = b.x + 20 + i * 46;
      rect(pb, wx, 330, 14, 18, NIGHT_WALL[0], Z.WALL);
      rect(pb, wx, 330, 14, 1, NIGHT_LAMP[1], Z.WALL);
      rect(pb, wx, 347, 14, 1, NIGHT_LAMP[1], Z.WALL);
      rect(pb, wx, 330, 1, 18, NIGHT_LAMP[1], Z.WALL);
      rect(pb, wx + 13, 330, 1, 18, NIGHT_LAMP[1], Z.WALL);
      rect(pb, wx - 1, 348, 16, 2, NIGHT_LAMP[1], Z.WALL);
      rect(pb, wx + 6, 330, 1, 18, INK, Z.WALL);
    }
  }
  // Dải tường tối sau lưng đường hero chạy (C8 fixup round 1): vẽ sau mặt
  // tiền, trước cột đèn/đèn lồng để các đèn vẫn nằm trên dải.
  paintDarkBands(pb, S6_DARK_BANDS, S6_DARK_BAND_COLOR);
  // Cột đèn đường: cột + đầu đèn trắng nóng (C3 p95 + L7 đánh dấu lối đi).
  for (const lx of S6.LAMPS) {
    rect(pb, lx - 1, 416, 2, 20, INK, Z.WALL);
    rect(pb, lx - 3, 416, 6, 4, 0xd5ba9c, Z.WALL);
    rect(pb, lx - 1, 417, 2, 2, 0xfff6dd, Z.WALL);
  }
  // Đèn lồng 2 bên bệ đóng dấu (POI stamp, L7) + 2 cái trước quán ăn.
  paintLantern(pb, 498, 388, 0xb13e53, { rects: emitterRects });
  paintLantern(pb, 546, 388, 0xb13e53, { rects: emitterRects });
  paintLantern(pb, 252, 300, 0xb13e53, { rects: emitterRects });
  paintLantern(pb, 428, 300, 0xb13e53, { rects: emitterRects });
}

/** Bệ đóng dấu + ghế nhựa + xe máy đậu + sân khấu DJ (Z.FRONT, trên đường). */
function paintStreetProps(pb) {
  const p = S6.PEDESTAL;
  // Bệ: đá sáng + ngôi sao vàng (điểm đóng dấu).
  pb.brush({ z: Z.FRONT, occ: 0 }).rect(p.x, p.y, p.w, p.h, NIGHT_LAMP[1]);
  rect(pb, p.x, p.y, p.w, 2, NIGHT_LAMP[2], Z.FRONT);
  rect(pb, p.x + 15, p.y + 6, 6, 6, LAMP_WARM, Z.FRONT, 120);
  // Ghế nhựa + bàn thấp: 3 cụm (đỏ / xanh / vàng).
  const chairs = [[150, 0xb13e53], [330, 0x3b5dc9], [620, 0xffcd75]];
  for (const [cx, cc] of chairs) {
    rect(pb, cx, 428, 10, 4, cc, Z.FRONT);
    rect(pb, cx + 1, 432, 2, 12, cc, Z.FRONT);
    rect(pb, cx + 7, 432, 2, 12, cc, Z.FRONT);
    rect(pb, cx + 14, 424, 12, 4, NIGHT_WALL[2], Z.FRONT);
    rect(pb, cx + 15, 428, 2, 16, NIGHT_WALL[2], Z.FRONT);
    rect(pb, cx + 24, 428, 2, 16, NIGHT_WALL[2], Z.FRONT);
  }
  // Xe máy đậu (profile đơn giản): 2 chiếc.
  for (const bx of [90, 880]) {
    rect(pb, bx, 436, 22, 4, NIGHT_WALL[2], Z.FRONT);
    rect(pb, bx + 2, 440, 4, 4, INK, Z.FRONT);
    rect(pb, bx + 16, 440, 4, 4, INK, Z.FRONT);
    rect(pb, bx + 8, 430, 6, 6, 0x3b5dc9, Z.FRONT);
  }
  // Sân khấu DJ: sàn + viền đèn + bàn DJ.
  const st = S6.STAGE;
  pb.brush({ z: Z.FRONT, occ: 0 }).rect(st.x, st.y, st.w, st.h, NIGHT_WALL[2]);
  rect(pb, st.x, st.y, st.w, 2, NEON_COLORS.cyan, Z.FRONT, 160);
  rect(pb, st.x + 60, st.y - 22, 40, 22, NIGHT_WALL[0], Z.FRONT);
  rect(pb, st.x + 62, st.y - 20, 36, 4, NEON_COLORS.red, Z.FRONT, 160);
}

/** Skyline xa đêm (far layer): L81 + Bitexco + khối nhà, cửa sổ sáng tĩnh. */
function paintFarSkylineNight(F, seed = 1) {
  void seed;
  const blocks = [
    [60, 200, 50, 70], [130, 170, 34, 100], [180, 210, 60, 60],
    [300, 190, 44, 80], [360, 215, 70, 55], [700, 185, 40, 85],
    [760, 210, 64, 60], [850, 195, 46, 75],
  ];
  for (const [x, y, w, h] of blocks) {
    F.brush({ z: 0.95, occ: 0 }).rect(x, y, w, h, NIGHT_WALL[0]);
  }
  // Landmark 81: tháp bậc cao nhất (x 130) + Bitexco búp sen (x 700).
  F.brush({ z: 0.95, occ: 0 }).rect(136, 120, 22, 50, NIGHT_WALL[0]);
  F.brush({ z: 0.95, occ: 0 }).rect(140, 104, 14, 16, NIGHT_WALL[0]);
  F.brush({ z: 0.95, occ: 0 }).rect(706, 150, 28, 35, NIGHT_WALL[0]);
  F.brush({ z: 0.95, occ: 0 }).rect(712, 138, 16, 12, NIGHT_WALL[0]);
  // Cửa sổ xa sáng tĩnh (không qua switch — skyline luôn đêm trong scene đêm).
  const lit = [[70, 220], [140, 190], [190, 230], [310, 210], [710, 200], [860, 215]];
  for (const [x, y] of lit) rect(F, x, y, 2, 2, LAMP_WARM, 0.95, 200);
}

/** Dãy mái nhà giữa (mid layer): silhouette tối, 2 tone. */
function paintMidRooflineNight(M) {
  const roofs = [[0, 230, 180, 40], [200, 215, 220, 55], [440, 235, 240, 35], [700, 220, 260, 50]];
  for (const [x, y, w, h] of roofs) {
    M.brush({ z: 0.85, occ: 0 }).rect(x, y, w, h, NIGHT_WALL[0]);
    M.brush({ z: 0.85, occ: 0 }).rect(x, y, w, 2, NIGHT_WALL[1]);
  }
}

let BAKED = null;
let BAKE_MS = null;
/** Emitter rects (surface layer) — ghi khi bake để scene + test cùng đọc. */
export const S6_EMITTERS = [];
function bakeS6() {
  if (BAKED) return BAKED;
  const t0 = performance.now();
  const grid = parseGrid(s6Rows());
  S6_EMITTERS.length = 0;
  BAKED = bakeScene({
    seed: 1, view: [VIEW_W, VIEW_H], size: [S6.W, S6.H],
    grid,
    layers: STACK.layers,
    stages: [
      {
        name: 'far', paint(ctx) {
          const F = ctx.layers.far;
          skyGradient(F, 0, 0, F.w, Math.round(F.h * 0.6),
            [0x081431, 0x312441, 0x523c52], { seed: ctx.seed });
          // Sao: chấm trắng, vài cái sáng (emis) thành chữ thập nhỏ.
          let s = 7;
          const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
          for (let i = 0; i < 46; i++) {
            const x = Math.floor(rnd() * F.w), y = Math.floor(rnd() * 90);
            const bright = rnd() < 0.2;
            rect(F, x, y, 1, 1, bright ? 0xf4f4f4 : 0x9ca1a4, 0.95, bright ? 120 : 0);
            if (bright) {
              rect(F, x - 1, y, 1, 1, 0x9ca1a4, 0.95, 0);
              rect(F, x + 1, y, 1, 1, 0x9ca1a4, 0.95, 0);
            }
          }
          // Trăng + glow dither (L4: trăng cũng là nguồn sáng có glow riêng).
          F.brush({ z: 0.95, occ: 0 }).rect(820, 28, 24, 24, 0xbdcacd);
          paintGlowSteps(F, 820, 28, 24, 24, 0x9ca1a4, 2, 0.95);
          paintFarSkylineNight(F, ctx.seed);
        },
      },
      {
        name: 'mid', paint(ctx) {
          paintMidRooflineNight(ctx.layers.mid);
        },
      },
      {
        name: 'surface', paint(ctx) {
          const P = ctx.layers.surface;
          paintStreetNight(P);
          paintTiers(P);
          paintFacades(P, S6_EMITTERS);
          paintStreetProps(P);
          // T7: 2 quầy ăn — ốc mặt đất + bánh tráng nướng trên thềm 2.
          for (const st of liveStallsForScene('s6')) paintStall(P, st);
        },
      },
    ],
  });
  BAKE_MS = performance.now() - t0;
  return BAKED;
}
/** Bake S6 + số ms đo được (T13, như S2–S5; fallback ÷3.56 = 960×480 ÷ 480×270). */
export function bakeS6Measured() {
  bakeS6();
  const perScreen = BAKED.stats && BAKED.stats.msPerScreen != null
    ? BAKED.stats.msPerScreen : BAKE_MS / 3.56;
  return { baked: BAKED, ms: BAKE_MS, screens: S6.W / VIEW_W, perScreen };
}

/** Timeline demo (?demo=1): đi phải suốt phố, qua bệ đóng dấu. */
const DEMO_TIMELINE = [{ at: 0, hold: 'right' }];

/** Màu tiny cho đám đông (da / tóc / áo / quần, từ SG). */
const CROWD_COLORS = [
  { skin: 0xd5ba9c, hair: 0x312441, top: 0xb13e53, topLit: 0xef7d57, legs: 0x1a1c2c },
  { skin: 0xd5ba9c, hair: 0x081431, top: 0x3b5dc9, topLit: 0x41a6f6, legs: 0x312441 },
  { skin: 0xb47139, hair: 0x1a1c2c, top: 0x38b764, topLit: 0xa7f070, legs: 0x1a1c2c },
  { skin: 0xd5ba9c, hair: 0x5d275d, top: 0xffcd75, topLit: 0xf4f4f4, legs: 0x333c57 },
];
// Đám đông: x, cao, màu, hướng, đang đứng (walk 0) hay đi dạo (phase).
const CROWD = [
  { x: 110, h: 12, c: 0, dir: 1, walk: 0 }, { x: 138, h: 11, c: 1, dir: -1, walk: 0 },
  { x: 300, h: 13, c: 2, dir: 1, walk: 0 }, { x: 330, h: 10, c: 3, dir: -1, walk: 0 },
  { x: 470, h: 12, c: 1, dir: 1, walk: 0 }, { x: 560, h: 11, c: 0, dir: -1, walk: 0 },
  { x: 640, h: 12, c: 2, dir: 1, walk: 0 }, { x: 700, h: 10, c: 3, dir: -1, walk: 0 },
  { x: 200, h: 12, c: 3, dir: 1, walk: 1 }, { x: 740, h: 11, c: 0, dir: -1, walk: 1 },
];

/**
 * Factory scene S6.
 * @param {any} app
 * @param {any} env LightEnv dùng chung của game — S6 dùng env riêng (blend DAY->NIGHT), tham số chỉ để giữ chữ ký chung
 */
export function createS6Scene(app, env) {
  void env;
  const world = worldFromRows(s6Rows(), []);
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
    x: 0, y: 8, w: S6.W, h: 50, count: 8, speed: 3,
    colors: [0x081431, 0x312441, 0x312441], plane: STACK.planes[1],
  }));
  const CAM = { x: 0, y: 0 };
  let hero = null;
  let cam = null;
  let heroActor = null;
  let zones = null;
  let food = null; // T7: phiên ăn tại quầy
  let dancers = [];
  let dj = null;
  let tick = 0;
  let burst = null;
  let toast = null;
  let pendingSelfie = null;
  let demoSet = false;
  // Env blend: object riêng, renderer đọc mỗi frame; blendEnv ghi đè vào nó.
  const blendEnvObj = blendEnv({}, ENV_DAY, ENV_NIGHT, 0);
  /** @type {any} */ let emitterSwitch = null;
  // 6 đèn đường + 2 điểm neon (cyan bar, đỏ club): ≤ 12 point light/view.
  const lamps = [
    ...S6.LAMPS.map((lx) => ({
      x: lx, y: 430, color: NIGHT_LAMP_LIGHT, intensity: 1.6, radius: 60, kind: 'point',
    })),
    { x: 125, y: 239, color: hexToLinear(NEON_COLORS.cyan), intensity: 0.8, radius: 40, kind: 'point' },
    { x: 550, y: 235, color: hexToLinear(NEON_COLORS.red), intensity: 0.8, radius: 40, kind: 'point' },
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
      recordCheckpoint(store, zones, 's6');
      return;
    }
    if (type !== 'pickup') return;
    if (z.id !== S6.STAMP.id) return;
    if (!stampLandmark(store, z.id)) return;
    const thumb = captureThumb(app);
    burst = { x: z.x + z.w / 2, y: z.y + 12, t0: tick };
    toast = { text: `${S6.STAMP.name} - ĐÃ ĐÓNG DẤU`, until: tick + 180 };
    if (app.audio) app.audio.play('pickup');
    pendingSelfie = { lm: { id: S6.STAMP.id, name: S6.STAMP.name }, at: tick + 50, thumb };
  }

  const scene = {
    camera: CAM,
    enter(_app, data) {
      bakeS6();
      app.renderer?.setEnvironment(blendEnvObj);
      app.renderer?.preloadPalette('saigon');
      app.setLayers(BAKED);
      // Emitter switch trên surface layer (rect = world px, parallax 1).
      // Headless (null renderer) không có updateLayerRect: bỏ switch, giữ
      // emitter bake full-on để node-run vẫn kiểm được bake/state.
      emitterSwitch = null;
      const surf = BAKED.layers.find((l) => l.name === 'surface');
      if (surf && app.renderer && typeof app.renderer.updateLayerRect === 'function') {
        emitterSwitch = createEmitterSwitch(app.renderer, surf, S6_EMITTERS,
          { off: 0x1c1820, start: 0 });
      }
      let spawn = { ...S6.SPAWN };
      const poi = app.param ? String(app.param('poi', '')) : '';
      if (poi === S6.STAMP.id) {
        spawn = { x: S6.STAMP.cx - 6, y: 432 };
      } else if (data && data.spawn) {
        spawn = data.spawn;
      } else {
        spawn = checkpointSpawn(store, 's6', S6.SPAWN);
      }
      // T7: ?food=<dishId|stallId>: spawn ngay trong zone quầy (giống ?poi=),
      // đặt hero ở GHẾ NHỰA (mép trái quầy) để lúc ăn ngồi đúng ghế.
      const foodId = app.param ? String(app.param('food', '')) : '';
      if (foodId) {
        const st = liveStallsForScene('s6').find((s) => s.dish === foodId || s.id === foodId);
        if (st) spawn = { x: st.zone.x + 4, y: st.zone.y + st.zone.h - 16 };
      }
      hero = createPlatformerHero(world, { x: spawn.x, y: spawn.y });
      cam = createPlatformerCamera(VIEW_W, VIEW_H, S6.W, S6.H);
      cam.snap(hero);
      scene.camera = cam.cam;
      Object.assign(CAM, cam.cam);
      heroActor = new HeroActor(loadHeroLook(store), { H: 30 });
      heroActor.setMode('idle', 'E');
      // ?cub=ride|cooldown: test hook cho đồng hồ cúp (như ?poi=/?food=).
      const cubParam = app.param ? String(app.param('cub', '')) : '';
      if (cubParam === 'ride') { if (cub.startRide()) syncCubFeel(); }
      else if (cubParam === 'cooldown') { cub.startRide(); cub.update(20); }
      // DJ + 2 vũ công (dance pose từ T4, updateDance mỗi tick).
      dj = new HeroActor({ who: 'dung', clothes: 2, hat: 2, hair: 0 }, { H: 30 });
      dj.setMode('dance', 'S');
      dancers = S6.DANCERS.map((d, i) => {
        const a = new HeroActor(
          i === 0 ? { who: 'trang', clothes: 1, hat: 0, hair: 2 } : { who: 'dung', clothes: 1, hat: 0, hair: 0 },
          { H: 30 });
        a.setMode('dance', i === 0 ? 'E' : 'W');
        a.x = d.x; a.y = d.y;
        return a;
      });
      zones = createGameTriggers(store, {
        spawn: { ...S6.SPAWN },
        pickups: [{ id: S6.STAMP.id, x: S6.STAMP.x, y: S6.STAMP.y, w: S6.STAMP.w, h: S6.STAMP.h, pad: 4 }],
        checkpoints: [{ id: 'cp-s6-start', x: 40, y: 400, w: 16, h: 48, layer: 0 }],
      }, { sceneId: 's6' });
      // T7: zone quán ăn (enter/exit mỗi lần) + phiên ăn.
      food = createFoodSession(store, {
        auto: !!(app.param && app.param('autoeat', false)),
      });
      for (const st of liveStallsForScene('s6')) {
        addFoodZone(zones, {
          id: st.id, dish: st.dish, x: st.zone.x, y: st.zone.y, w: st.zone.w, h: st.zone.h,
        });
      }
      tick = 0;
      burst = null;
      toast = null;
      pendingSelfie = null;
      blendEnv(blendEnvObj, ENV_DAY, ENV_NIGHT, 0);
      if (app.param && app.param('demo', false) && !demoSet) {
        demoSet = true;
        app.input.script.timeline(DEMO_TIMELINE);
      }
    },
    update(dt, _app) {
      tick += 1;
      cub.update(dt); // WO-1: đồng hồ cúp chạy theo thời gian game thật.
      syncCubFeel();
      // Blend ngày -> đêm 4s + emitter bật lần lượt theo cùng nhịp.
      const p = blendProgress(tick);
      blendEnv(blendEnvObj, ENV_DAY, ENV_NIGHT, p);
      if (emitterSwitch) {
        emitterSwitch.setAll((i) => emitterLevel(i, tick / 60,
          { start: 0.3, stagger: 0.13, ramp: 0.5 }));
      }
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
      for (const d of dancers) d.updateDance(dt);
      if (dj) dj.updateDance(dt);
      zones.update(hero.body, onTrigger);
    },
    render(r) {
      life.draw(r.batch, 0, r.camera);
      // Bài học T2: render() PHẢI gọi life.lights(r).
      life.lights(r);
      for (const l of lamps) r.addLight(l);
      // Đám đông (drawTiny, chân y 448) — người đi dạo nhích phase theo tick.
      const cm = crowdMember(createCrowdMember(), 0, 1);
      for (let i = 0; i < CROWD.length; i++) {
        const c = CROWD[i];
        crowdMember(cm, i, 1);
        drawTiny(r.batch, c.x, 448, c.h, CROWD_COLORS[c.c], {
          phase: c.walk ? ((tick / 60 + cm.phase) % 1) : 0,
          facing: c.dir, walk: c.walk,
        });
      }
      // DJ + vũ công trên sân khấu (chân y 400).
      if (dj) dj.draw(r, S6.DJ.x, S6.DJ.y);
      for (const d of dancers) d.draw(r, d.x, d.y);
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
      // giữa trống — U7). Bỏ dòng HUD chữ trơ cũ + tiêu đề giữa 'BUI VIEN -
      // DEM' (nằm giữa hàng HUD, chồng chip cúp 192..308; tên bệ đã có ở
      // biển dưới, không mất thông tin).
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
        const sx = S6.STAMP.cx - Math.round(cam.cam.x);
        if (sx > -40 && sx < VIEW_W + 40) {
          const done = !!(store.data.progress.stamps ?? {})[S6.STAMP.id];
          const label = done ? 'BÙI VIỆN [XONG]' : 'BÙI VIỆN';
          const w = measureText(label, FONT_TINY) + 14;
          const sy = S6.PEDESTAL.y - 14 - Math.round(cam.cam.y);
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
        name: 'poi-bui-vien', x: S6.STAMP.x, y: S6.STAMP.y, w: S6.STAMP.w, h: S6.STAMP.h,
        role: 'poi', state: (store.data.progress.stamps ?? {})[S6.STAMP.id] ? 'stamped' : 'open',
      });
      return out;
    },
    inspect() {
      const b = hero ? hero.box() : { x: 0, y: 0 };
      return {
        scene: 's6',
        x: b.x, y: b.y,
        grounded: hero ? hero.grounded : false,
        // Blend đo được: tick + tiến trình 0..1 + ms (240 tick = 4000 ms).
        blendTick: tick,
        blendT: Math.round(blendProgress(tick) * 1000) / 1000,
        blendMs: Math.min(tick, BLEND_TICKS) * (1000 / 60),
        blendDone: tick >= BLEND_TICKS,
        // Emitter: số lượng + số đã bật hết (level 1) + switch có chạy không.
        emitters: S6_EMITTERS.length,
        emittersLit: emitterSwitch
          ? S6_EMITTERS.filter((_, i) => emitterSwitch.level(i) >= 1).length
          : S6_EMITTERS.length,
        switchActive: !!emitterSwitch,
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
