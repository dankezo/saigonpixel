// @ts-check
// T4 — Màn chọn nhân vật đầu game (src/scenes/select.js).
//
// createMenu (bàn phím: lên/xuống chọn mục, trái/phải đổi lựa chọn,
// Enter xác nhận) + createUiHits (chuột/chạm: bấm chip màu để đổi lựa
// chọn, bấm vào preview để xem nhảy). Menu giữ phím mũi tên, hits để
// keys: false nên không tranh phím (framework.md §10.5, formats.md §7).
//
// Preview là rig hero thật H=60 (x2) trên bệ sáng, idle thở; đổi lựa
// chọn là rig tạo lại ngay trong cùng tick nên thấy ngay. Lựa chọn lưu
// vào save ngay khi đổi (src/hero.js: saveHeroLook) — reload mở lại
// màn này vẫn giữ. ?look=trang,2,1,3 trên URL ép một look (dùng cho
// shot kiểm chứng; cũng lưu vào save như đổi tay).
import {
  bakeScene, parseGrid, layerStack, Z, keyLight, mergeEnv, withUrlEnv,
  hexToLinear, skyGradient, shapeRect, shapePoly, formFlat, formRelief,
  patternOf, paintSurface, bakeOcclusion, valueNoise,
  createWind, createLife, createMenu, createUiHits,
  uiText, uiHeld, drawPointer, panel, measureText,
  FONT_UI, FONT_BOLD, FONT_TINY, scaleFont,
} from '../../engine/pixelcore.js';
import { registerPalettes } from '../palette.js';
import { LAMP_DAY, ASPHALT, STONE, PAVE, SKIN, BRICK, STUCCO, CLOTH } from '../palette-spec.js';
import { SG_UI_THEME, drawSgPanel, drawStampIcon, drawFoodIcon, isPortraitView } from '../ui-theme.js';
import {
  HeroActor, heroStore, loadHeroLook, saveHeroLook,
} from '../hero.js';
import {
  HERO_PREVIEW_H, WHO, WHO_IDS, CLOTHES, HAIRS, HATS, defaultLook,
} from '../../recipes/hero.js';

const VIEW_W = 480;
const VIEW_H = 270;
const PREVIEW_X = 110;
const PREVIEW_FEET_Y = 216;
const MENU_X = 246;
const MENU_Y = 38;
const MENU_W = 180;
// UI fixup select r1 (WO-U6a, ĐÃ HIỆU CHỈNH scale): renderer vẽ frame
// 480x270 ở scale NGUYÊN lớn nhất vừa canvas (present.js:146) nên
// CSS px = internal px x layout.scale / DPR — KHÔNG phải 390/480 hay
// 844/480 như brief gốc. Hàng cao 44px game:
// - Landscape 844x390 DPR 2 (hướng chơi chính): scale 2 -> 44 CSS px = ĐẠT U6.
// - Landscape DPR 3: scale 4 -> 44 x 4/3 = 58.7 CSS px, đạt.
// - Portrait 390x844: hàng 44px chỉ 22 CSS px (DPR 2) / 29.3 (DPR 3),
//   KHÔNG đạt — nên portrait dùng layout RIÊNG bên dưới (U3/U6 fixup
//   2026-12-06, user duyệt "layout portrait riêng"): menu phân trang,
//   2 hàng/trang, mỗi hàng 88px nội bộ -> 44 CSS px (DPR 2, scale 1)
//   / 58.7 CSS px (DPR 3, scale 2), đo bằng boot-size (xem
//   tests/u3u6.test.mjs). 5 hàng x 44 = 220px: vừa khung 270 chỉ khi bỏ
//   dòng phụ 'CHON NHAN VAT' và dời footer xuống 1 dòng y262 (ghi ở
//   DECISIONS.md).
const MENU_ROW_H = 44;
// ---- Layout portrait RIÊNG (U6, user duyệt 2026-12-06 — không bóp
// landscape): menu phân trang 2 hàng/trang, mỗi hàng 88px nội bộ.
// Trang 0 = hàng [0,1] (NHÂN VẬT, QUẦN ÁO), trang 1 = [2,3] (MŨ, TÓC),
// trang 2 = [4] (BẮT ĐẦU); trang đi theo menu.index (lên/xuống qua
// trang, wrap-around). Dải preview y36..88: hero H=48, chân y88, tâm
// x76; tag XEM TRƯỚC x112,y60; cột phải x204: TRANG n/3 + 2 dòng hint
// (footer landscape dời lên đây — hàng chiếm hết y90..268, không còn
// chỗ footer). Preview portrait chỉ để xem (KHÔNG có hit chạm nhảy:
// hit ≥88px không vừa dải 54px, cấm phồng hit vô hình — xem DECISIONS.md).
const P_PREVIEW_CX = 76;
const P_PREVIEW_FEET_Y = 88;
const P_PREVIEW_H = 48;
const P_TAG = { x: 112, y: 60, w: 76, h: 13 };
const P_PAGE_X = 204;
const P_ROWS = [[0, 1], [2, 3], [4]];
const P_ROW_X = 16;
const P_ROW_W = 448;
const P_ROW_H = 88;
const P_ROW_Y = [90, 180];
const P_LABEL_X = 36; // nhãn 2x, căn trái trong hàng (cursor ◀ ở x20, trong panel)
const P_VALUE_END = 360;
const P_ARROW_X = 362;
const P_CHIP = 88;
const P_CHIP_X = 376;

/** Trang (0..2) chứa hàng menu i — export để test khóa phân trang. */
export function selectPageOf(i) {
  return i < 2 ? 0 : i < 4 ? 1 : 2;
}
/** Hình chữ nhật hàng portrait thứ slot (0/1) trên trang hiện tại. */
export function selectPortraitRowRect(slot) {
  return { x: P_ROW_X, y: P_ROW_Y[slot], w: P_ROW_W, h: P_ROW_H };
}
/** Hình chữ nhật chip portrait của hàng menu i (null: hàng không có chip). */
export function selectPortraitChipRect(i) {
  const page = selectPageOf(i);
  const slot = P_ROWS[page].indexOf(i);
  return slot < 0 || i >= 4 ? null : { x: P_CHIP_X, y: P_ROW_Y[slot], w: P_CHIP, h: P_CHIP };
}
// Chữ menu font pixel 2x (bội nguyên, U3): nhãn dài nhất
// 'MŨ LƯỠI TRAI' 130px + nhãn 'MŨ' 22px + chỗ ◀▶ 12px = 164px
// < MENU_W 180 (đo bằng measureText, không ước).
const MENU_FONT = scaleFont(FONT_UI, 2);
const PLAQUE_X = MENU_X - 20; // 226
const PLAQUE_Y = MENU_Y - 2;  // 36
const PLAQUE_W = 250;         // 226..476
const PLAQUE_H = 5 * MENU_ROW_H + 4; // 224 -> 36..260
// Chip vuông = cao bằng hàng (U6a): 44px game = 44 CSS px landscape
// DPR 2. Chip ở cuối hàng (428..472); giá trị + ◀▶ kết thúc ở x426
// để không đè lên chip; panel hàng kết thúc x428 (sát chip).
// Số đo chữ 2x (measureText): ▶/◀ rộng 8px; hàng chật nhất QUAN AO
// (78) + ◀ (8) + AO XANH (78) + ▶ (8) + khe 2+2+2 = 178px < 181px
// từ x246 tới chip (x428) — vừa, khe hẹp nhất 2px (◀ sau QUAN AO).
const CHIP = 44;
const CHIP_X = 428; // 428..472, trong plaque (kết thúc 476)
const VALUE_END_SEL = MENU_X + 168; // 414: mép phải giá trị khi được chọn
const VALUE_END = MENU_X + 180;     // 426: mép phải giá trị khi không chọn
const ARROW_X = MENU_X + 170;       // 416: ▶ khi hàng được chọn (416..424)
const TITLE_FONT = scaleFont(FONT_BOLD, 2);

// ---- Backdrop bake (trời + skyline xa + đường + bệ preview) ----
const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],
  near: 1,
  haze: { preset: 'day', color: hexToLinear(0x808890) },
  light: false,
});
const KEY = keyLight({ azimuth: 120, elevation: 45 });
const ENV = withUrlEnv(STACK.apply(mergeEnv({
  palette: 'saigon',
  sky: { top: hexToLinear(0x29366f), bottom: hexToLinear(0x94b0c2) },
  ambient: { near: [0.2, 0.2, 0.2], far: [0.3, 0.3, 0.3] },
  sun: { color: hexToLinear(0xfff2d8), intensity: 1.0 },
}, KEY)));

let BAKED = null;
function bakeBackdrop() {
  if (BAKED) return BAKED;
  const rows = [];
  for (let y = 0; y < Math.ceil(VIEW_H / 8); y++) {
    rows.push(y >= Math.floor(PREVIEW_FEET_Y / 8) ? '#'.repeat(Math.ceil(VIEW_W / 8)) : '.'.repeat(Math.ceil(VIEW_W / 8)));
  }
  BAKED = bakeScene({
    seed: 1, view: [VIEW_W, VIEW_H], size: [VIEW_W, VIEW_H],
    grid: parseGrid(rows),
    layers: STACK.layers,
    stages: [
      // Không có stage 'mid': đã thử skyline mid ở T4 (formRelief +
      // grain, đỉnh y 132-168) nhưng render ra như dãy núi băng vỡ,
      // che cả menu — REVERT về backdrop trời + ridge xa + đường
      // (đã kiểm chứng). Skyline lặng để T5 thử lại dạng flat
      // silhouette (formFlat, không pattern, đỉnh y 175-200).
      {
        name: 'far', paint(ctx) {
          const F = ctx.layers.far;
          skyGradient(F, 0, 0, F.w, F.h, [0x41a6f6, 0x94b0c2, 0xf4f4f4], { seam: 5, warp: 6, seed: ctx.seed });
          const top = new Int16Array(F.w);
          for (let x = 0; x < F.w; x++) {
            top[x] = Math.round(F.h * (0.62 + 0.08 * valueNoise(x * 0.02, 0, ctx.seed)));
          }
          const ridge = shapePoly([0, F.h, 0, top[0], ...Array.from({ length: F.w }, (_, x) => [x, top[x]]).flat(), F.w, F.h]);
          paintSurface(F, ridge, formRelief({ shape: ridge, round: 36, bumps: [[0.012 / 0.75, 14], [0.04 / 0.75, 6]], seed: ctx.seed }),
            { ramp: STONE, body: 1, pattern: patternOf('grain', { cell: [56, 5], small: 0, seed: ctx.seed + 5 }), detail: STACK.planes[1].detail, seed: ctx.seed });
          // UI fixup select r1 (WO-U4): nền cũ chỉ có mặt trời vuông
          // phẳng + 4 khối skyline thưa + 2 mây nhỏ + 3 chấm chim nên
          // ridge xám chiếm 29.1% frame, 41 hàng >90% một màu
          // (verifier độc lập, QA-RESULTS-UI-select §3). Vẽ lại thành
          // phố đọc được như title.js (đã PASS U4/U8): mặt trời bát
          // giác + Dinh + dãy nhà cao thấp có cửa sổ + đèn đường +
          // người đi bộ + xe cúp đỗ + nhiều dải mây. Khối đặt ở dải
          // nhìn thấy được: trái x0..226 (plaque menu che x226..474),
          // trời y0..54 (plaque title che giữa y4..34).
          // Mặt trời bát giác phải, tâm (418,23) — như title.js, dời +395x.
          paintSurface(F, shapePoly([432, 23, 428, 13, 418, 9, 408, 13, 404, 23, 408, 33, 418, 37, 428, 33]), formFlat(),
            { ramp: STUCCO, body: 1, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapePoly([428, 23, 425, 16, 418, 13, 411, 16, 408, 23, 411, 30, 418, 33, 425, 30]), formFlat(),
            { ramp: STUCCO, body: 2, occ: 255 }, { z: Z.PROP });
          for (const [rx, ry, rw, rh] of [[417, 3, 2, 5], [434, 22, 5, 2], [398, 22, 5, 2], [429, 10, 2, 2], [405, 10, 2, 2], [429, 34, 2, 2], [405, 34, 2, 2]]) {
            // Không vẽ tia dưới (417,39): plaque menu mới lên tới y36
            // nên tia đó bị che hẳn — chỉ còn 7 tia thấy được.
            paintSurface(F, shapeRect(rx, ry, rw, rh), formFlat(),
              { ramp: STUCCO, body: 0, occ: 255 }, { z: Z.PROP });
          }
          // Mây sát mép trên (phá 4 hàng y0-3 vốn 100% một màu trời).
          paintSurface(F, shapeRect(30, 0, 90, 5), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(330, 0, 110, 5), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(345, 5, 80, 4), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          // Mây dải trời y10..72 — mỗi dải đủ rộng để hàng không còn
          // >90% một màu; mây phải nằm trên y36 (plaque menu mới lên
          // tới y36 nên mây y40+ bên phải bị che hẳn); 2 dải y33-34
          // lấp khe giữa plaque title (hết y33) và mây y36.
          for (const [cx, cy, cw, ch] of [
            [16, 40, 80, 6], [28, 36, 56, 4], [352, 24, 48, 5], [350, 10, 44, 4],
            [8, 64, 90, 6], [20, 60, 66, 4], [130, 66, 80, 6], [142, 62, 56, 4],
            [60, 34, 70, 4], [200, 33, 90, 4],
          ]) {
            paintSurface(F, shapeRect(cx, cy, cw, ch), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          }
          // Chim (7 điểm) — chỉ đặt ở vùng nhìn thấy được (trái plaque
          // menu x<226, trên y<36 bên phải).
          for (const [bx, by] of [[150, 42], [168, 36], [60, 30], [90, 58], [200, 48], [100, 24], [380, 28]]) {
            paintSurface(F, shapeRect(bx, by + 1, 2, 1), formFlat(), { ramp: STONE, body: 0, occ: 255 }, { z: Z.PROP });
            paintSurface(F, shapeRect(bx + 2, by, 2, 1), formFlat(), { ramp: STONE, body: 0, occ: 255 }, { z: Z.PROP });
            paintSurface(F, shapeRect(bx + 4, by + 1, 2, 1), formFlat(), { ramp: STONE, body: 0, occ: 255 }, { z: Z.PROP });
          }
          // Dãy nhà trái x0..226, cao thấp khác nhau, đứng trên ridge;
          // mỗi khối có dải mái sáng + cửa sổ (sáng trên khối tối,
          // tối trên khối sáng) để không còn mặt phẳng trơ.
          for (const [bx, by, bw, bh, body] of [
            [8, 120, 26, 96, 2], [44, 140, 20, 76, 3], [74, 108, 24, 108, 2],
            [108, 132, 18, 84, 3], [128, 152, 16, 64, 2], [176, 124, 22, 92, 2],
            [208, 142, 20, 74, 3],
          ]) {
            paintSurface(F, shapeRect(bx, by, bw, bh), formFlat(), { ramp: STONE, body, occ: 255 }, { z: Z.PROP });
            paintSurface(F, shapeRect(bx, by, bw, 2), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
            const winBody = body === 2 ? 0 : 3;
            for (let wy = by + 6; wy + 3 <= by + bh - 4; wy += 9) {
              for (let wx = bx + 3; wx + 2 <= bx + bw - 3; wx += 7) {
                paintSurface(F, shapeRect(wx, wy, 2, 3), formFlat(), { ramp: STONE, body: winBody, occ: 255 }, { z: Z.PROP });
              }
            }
          }
          // Tháp vát (Bitexco gợi ý) x146..166, đỉnh y116, cửa sổ giữa.
          paintSurface(F, shapePoly([146, 216, 146, 140, 151, 116, 161, 116, 166, 140, 166, 216]), formFlat(),
            { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          for (let wy = 124; wy + 3 <= 208; wy += 9) {
            paintSurface(F, shapeRect(154, wy, 2, 3), formFlat(), { ramp: STONE, body: 0, occ: 255 }, { z: Z.PROP });
          }
          // Dinh Độc Lập trái (như title.js): khối kem + màn đá tre +
          // mái đá + chân tối. Hero preview đứng trước Dinh.
          paintSurface(F, shapeRect(24, 158, 108, 58), formFlat(),
            { ramp: STUCCO, body: 2, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(20, 152, 116, 6), formFlat(),
            { ramp: STONE, body: 2, occ: 255 }, { z: Z.PROP });
          for (let sx = 30; sx <= 126; sx += 8) {
            paintSurface(F, shapeRect(sx, 164, 2, 44), formFlat(),
              { ramp: STUCCO, body: 1, occ: 255 }, { z: Z.PROP });
          }
          paintSurface(F, shapeRect(24, 208, 108, 8), formFlat(),
            { ramp: STUCCO, body: 1, occ: 255 }, { z: Z.PROP });
          // Đèn đường x150/x200 (cột đá + đầu đèn vàng).
          for (const lx of [150, 200]) {
            paintSurface(F, shapeRect(lx, 182, 2, 30), formFlat(), { ramp: STONE, body: 0, occ: 255 }, { z: Z.PROP });
            paintSurface(F, shapeRect(lx - 2, 178, 6, 4), formFlat(), { ramp: STUCCO, body: 2, occ: 255 }, { z: Z.PROP });
          }
          // Người đi bộ trên vỉa hè, 3 người 3 áo (như title.js).
          for (const [wx, ramp] of [[36, CLOTH], [158, BRICK], [214, STONE]]) {
            paintSurface(F, shapeRect(wx + 2, 196, 3, 3), formFlat(),
              { ramp: SKIN, body: 2, occ: 255 }, { z: Z.PROP });
            paintSurface(F, shapeRect(wx + 1, 199, 5, 6), formFlat(),
              { ramp, body: 2, occ: 255 }, { z: Z.PROP });
            paintSurface(F, shapeRect(wx + 1, 205, 2, 5), formFlat(),
              { ramp: STONE, body: 0, occ: 255 }, { z: Z.PROP });
            paintSurface(F, shapeRect(wx + 4, 205, 2, 5), formFlat(),
              { ramp: STONE, body: 0, occ: 255 }, { z: Z.PROP });
          }
          // Xe cúp đỗ x182..198 (2 bánh + khung + yên).
          paintSurface(F, shapeRect(182, 210, 4, 4), formFlat(), { ramp: STONE, body: 0, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(194, 210, 4, 4), formFlat(), { ramp: STONE, body: 0, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(184, 206, 12, 2), formFlat(), { ramp: STONE, body: 0, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(190, 203, 5, 2), formFlat(), { ramp: STONE, body: 0, occ: 255 }, { z: Z.PROP });
        },
      },
      {
        name: 'surface', paint(ctx) {
          const P = ctx.layers.surface;
          paintSurface(P, shapeRect(0, PREVIEW_FEET_Y, VIEW_W, VIEW_H - PREVIEW_FEET_Y), formFlat(),
            { ramp: ASPHALT, body: 1, pattern: patternOf('grain', { cell: [24, 6], small: 0, seed: 3 }), occ: 255, seed: 3 },
            { z: Z.SURFACE });
          // UI fixup select r1 (WO-U4): vỉa hè sáng full-width y210..216
          // (như title.js) + vạch kẻ đường đứt y238, không đè footer y248.
          paintSurface(P, shapeRect(0, 210, VIEW_W, 6), formFlat(),
            { ramp: PAVE, body: 2, occ: 255 }, { z: Z.SURFACE });
          for (let dx = 12; dx + 14 <= VIEW_W; dx += 40) {
            paintSurface(P, shapeRect(dx, 238, 14, 3), formFlat(),
              { ramp: STONE, body: 2, occ: 255 }, { z: Z.SURFACE });
          }
          // Bệ preview: vỉa hè sáng dưới chân hero.
          paintSurface(P, shapeRect(PREVIEW_X - 34, PREVIEW_FEET_Y - 6, 68, 6), formFlat(),
            { ramp: PAVE, body: 2, occ: 255 }, { z: Z.SURFACE });
          bakeOcclusion(P, { reach: 4 });
        },
      },
    ],
  });
  return BAKED;
}

/** Chip màu của từng lựa chọn (vẽ cạnh menu + hit region). */
function chipColor(row, look) {
  if (row === 0) return SKIN[1];
  if (row === 1) return CLOTHES[look.clothes].chip;
  if (row === 2) return (HATS[look.hat].chip ?? null);
  return HAIRS[look.hair].ramp[1];
}

function menuItems(look) {
  return [
    { id: 'who', label: 'NHÂN VẬT', type: 'choice', choices: WHO_IDS.map((w) => WHO[w].label), value: WHO[look.who].label },
    { id: 'clothes', label: 'QUẦN ÁO', type: 'choice', choices: CLOTHES.map((c) => c.label), value: CLOTHES[look.clothes].label },
    { id: 'hat', label: 'MŨ', type: 'choice', choices: HATS.map((h) => h.label), value: HATS[look.hat].label },
    { id: 'hair', label: 'TÓC', type: 'choice', choices: HAIRS.map((h) => h.label), value: HAIRS[look.hair].label },
    { id: 'start', label: 'BẮT ĐẦU', type: 'action' },
  ];
}

/** ?look=trang,2,1,3 → ép look (shot kiểm chứng; lưu như đổi tay). */
function lookFromParam(app, base) {
  const raw = app.param ? app.param('look', '') : '';
  if (!raw) return base;
  const [who, clothes, hat, hair] = String(raw).split(',');
  const look = { ...base };
  if (WHO[who]) look.who = who;
  const n = (v, dflt) => (v === undefined || v === '' ? dflt : Math.max(0, parseInt(v, 10) || 0));
  look.clothes = n(clothes, look.clothes);
  look.hat = n(hat, look.hat);
  look.hair = n(hair, look.hair);
  return look;
}

/**
 * Factory scene select.
 * @param {any} app
 * @param {any} env LightEnv dùng chung của game (main.js) — select dùng ENV riêng, tham số chỉ để giữ chữ ký chung
 * @param {() => void} onStart bấm BAT DAU thì đi đâu (main: t3a; sheet: sheet)
 */
export function createSelectScene(app, env, onStart) {
  void env;
  registerPalettes();
  const store = heroStore();
  // U1: theme Sài Gòn duy nhất từ ui-theme.js — không theme riêng nữa.
  const theme = SG_UI_THEME;
  const wind = createWind({ x: 10, gust: 16, seed: 1 });
  const life = createLife({ wind, view: [VIEW_W, VIEW_H], seed: 1 });
  const CAM = { x: 0, y: 0 };
  let look = defaultLook('dung');
  let menu = null;
  let hits = null;
  let preview = null;
  let previewP = null; // rig portrait H=48 (dải preview y36..88)
  let danceUntil = -1;
  let savedLook = null;

  /** Đổi một mục lựa chọn: rig preview tạo lại + lưu ngay. */
  function applyChange(id, value) {
    const next = { ...look };
    if (id === 'who') next.who = WHO_IDS.find((w) => WHO[w].label === value) ?? next.who;
    else if (id === 'clothes') next.clothes = CLOTHES.findIndex((c) => c.label === value);
    else if (id === 'hat') next.hat = HATS.findIndex((h) => h.label === value);
    else if (id === 'hair') next.hair = HAIRS.findIndex((h) => h.label === value);
    if (next.clothes < 0) next.clothes = look.clothes;
    if (next.hat < 0) next.hat = look.hat;
    if (next.hair < 0) next.hair = look.hair;
    // Đổi nhân vật: giữ nguyên chỉ số đã chọn (bảng lựa chọn dùng chung);
    // mặc định riêng của nhân vật chỉ áp khi chưa có save (defaultLook).
    look = next;
    if (preview) preview.setLook(look);
    if (previewP) previewP.setLook(look);
    savedLook = saveHeroLook(store, look);
    if (app.audio) app.audio.ui('ui_select');
  }

  /** Đổi lựa chọn theo vòng (chip màu bấm vào). */
  function cycleOption(row) {
    const ids = ['who', 'clothes', 'hat', 'hair'];
    const id = ids[row];
    const item = menu.get(id);
    if (!item) return;
    const i = item.choices.indexOf(String(item.value));
    const next = item.choices[(i + 1) % item.choices.length];
    item.value = next;
    applyChange(id, next);
  }

  /**
   * Hàng đang bị đè (U6b — pressed phải khác selected): giữ phím
   * confirm trên hàng đang chọn, hoặc chuột/chạm đang đè trên panel
   * / chip của hàng đó. menu.update đã chuyển index sang hàng bị đè
   * trong cùng tick nên hàng đè luôn là hàng chọn lúc drawUi chạy.
   * Trả -1 khi không có hàng nào bị đè.
   */
  function pressedRow() {
    if (!menu) return -1;
    const sel = menu.index;
    if (uiHeld(app.input, theme.actions.confirm)) return sel;
    const p = app.input && app.input.pointer;
    if (p && p.down && p.inside) {
      if (isPortraitView(app)) {
        const slot = P_ROWS[selectPageOf(sel)].indexOf(sel);
        if (slot < 0) return -1;
        const rowY = P_ROW_Y[slot];
        const inRow = p.x >= P_ROW_X && p.x < P_ROW_X + P_ROW_W
          && p.y >= rowY - 1 && p.y < rowY + P_ROW_H;
        const inChip = sel < 4 && p.x >= P_CHIP_X && p.x < P_CHIP_X + P_CHIP
          && p.y >= rowY && p.y < rowY + P_CHIP;
        if (inRow || inChip) return sel;
        return -1;
      }
      const rowY = MENU_Y + sel * MENU_ROW_H;
      const inRow = p.x >= MENU_X - 20 && p.x < MENU_X + MENU_W + 4
        && p.y >= rowY - 1 && p.y < rowY + MENU_ROW_H;
      const inChip = sel < 4 && p.x >= CHIP_X && p.x < CHIP_X + CHIP
        && p.y >= rowY && p.y < rowY + CHIP;
      if (inRow || inChip) return sel;
    }
    return -1;
  }

  /**
   * Đồng bộ hit rects theo hướng + trang (U6 portrait): hits.add ghi
   * đè rect cũ theo id nên gọi mỗi frame là an toàn; id không còn trên
   * trang thì remove để rect landscape cũ không bắt nhầm chạm.
   * Portrait: bỏ hit preview (dải 54px không chứa nổi hit 88px),
   * hàng portrait 'prow-0/1' + chip của đúng 2 hàng trên trang.
   */
  function syncSelectHits(portrait) {
    if (!hits) return;
    if (!portrait) {
      for (let i = 0; i < 4; i++) hits.add(`chip-${i}`, CHIP_X, MENU_Y + i * MENU_ROW_H, CHIP, CHIP);
      hits.add('preview', PREVIEW_X - 36, PREVIEW_FEET_Y - HERO_PREVIEW_H - 8, 72, HERO_PREVIEW_H + 8);
      for (let s = 0; s < 2; s++) hits.remove(`prow-${s}`);
      return;
    }
    hits.remove('preview');
    const rows = P_ROWS[selectPageOf(menu ? menu.index : 0)];
    for (let s = 0; s < 2; s++) {
      if (s < rows.length) {
        const r = selectPortraitRowRect(s);
        hits.add(`prow-${s}`, r.x, r.y, r.w, r.h);
      } else hits.remove(`prow-${s}`);
    }
    for (let row = 0; row < 4; row++) {
      const cr = rows.includes(row) ? selectPortraitChipRect(row) : null;
      if (cr) hits.add(`chip-${row}`, cr.x, cr.y, cr.w, cr.h);
      else hits.remove(`chip-${row}`);
    }
  }

  const scene = {
    camera: CAM,
    enter(_app, _data) {
      bakeBackdrop();
      app.renderer?.setEnvironment(ENV);
      app.renderer?.preloadPalette('saigon');
      app.setLayers(BAKED);
      look = lookFromParam(app, loadHeroLook(store));
      // ?look=... cũng lưu như đổi tay để shot sau thấy được.
      if (app.param && app.param('look', '')) savedLook = saveHeroLook(store, look);
      else savedLook = { ...look };
      menu = createMenu(menuItems(look), { index: 0, theme });
      hits = createUiHits({ theme, keys: false });
      for (let i = 0; i < 4; i++) {
        hits.add(`chip-${i}`, CHIP_X, MENU_Y + i * MENU_ROW_H, CHIP, CHIP);
      }
      hits.add('preview', PREVIEW_X - 36, PREVIEW_FEET_Y - HERO_PREVIEW_H - 8, 72, HERO_PREVIEW_H + 8);
      preview = new HeroActor(look, { H: HERO_PREVIEW_H });
      preview.setMode('idle', 'S');
      previewP = new HeroActor(look, { H: P_PREVIEW_H });
      previewP.setMode('idle', 'S');
      danceUntil = -1;
    },
    update(dt, _app) {
      life.update(dt, CAM);
      const portrait = isPortraitView(app);
      syncSelectHits(portrait);
      const ev = menu ? menu.update(dt, app.input) : null;
      if (ev && ev.type === 'change') applyChange(ev.id, String(ev.value));
      else if (ev && ev.type === 'select' && ev.id === 'start' && onStart) onStart();
      const clicked = hits ? hits.update(app.input) : null;
      if (clicked && clicked.startsWith('chip-')) cycleOption(Number(clicked.slice(5)));
      else if (clicked === 'preview') danceUntil = preview.t + 2;
      else if (clicked && clicked.startsWith('prow-')) {
        const slot = Number(clicked.slice(5));
        const row = P_ROWS[selectPageOf(menu.index)][slot];
        if (row === 4) { if (onStart) onStart(); }
        else if (row !== undefined) {
          // Đã chọn -> đổi lựa chọn (như bấm pointer hàng landscape);
          // chưa chọn -> chọn hàng đó.
          if (menu.index === row) cycleOption(row);
          else menu.select(row);
        }
      }
      // Hover di chuột qua hàng portrait cũng chọn hàng đó (như
      // menu.update landscape) — hits.hover tính từ hits.update().
      if (portrait && hits && hits.hover && hits.hover.startsWith('prow-')) {
        const slot = Number(hits.hover.slice(5));
        const row = P_ROWS[selectPageOf(menu.index)][slot];
        if (row !== undefined && row !== menu.index) menu.select(row);
      }
      if (!preview) return;
      if (danceUntil >= 0 && preview.t < danceUntil) {
        preview.updateDance(dt);
        if (previewP) previewP.updateDance(dt);
      } else {
        if (danceUntil >= 0) {
          danceUntil = -1;
          preview.setMode('idle', 'S');
          if (previewP) previewP.setMode('idle', 'S');
        }
        preview.updateIdle(dt);
        if (previewP) previewP.updateIdle(dt);
      }
    },
    render(r) {
      life.draw(r.batch, 0, r.camera);
      // Bài học T2 (DECISIONS.md): render() PHẢI gọi life.lights(r) dù
      // không có lamp kit — không gọi thì kit vẽ không lên GPU.
      life.lights(r);
      if (isPortraitView(app)) {
        // Bệ sáng dưới chân hero portrait (như bệ bake landscape):
        // vẽ trước hero để chân không bị che.
        r.batch.rect(P_PREVIEW_CX - 36, P_PREVIEW_FEET_Y - 6, 72, 6, 0x94b0c2, 1);
        r.addLight({ x: P_PREVIEW_CX, y: P_PREVIEW_FEET_Y - 40, color: LAMP_DAY, intensity: 1.2, radius: 60, kind: 'point' });
        if (previewP) previewP.draw(r, P_PREVIEW_CX, P_PREVIEW_FEET_Y);
        return;
      }
      r.addLight({ x: PREVIEW_X, y: PREVIEW_FEET_Y - 70, color: LAMP_DAY, intensity: 1.2, radius: 90, kind: 'point' });
      if (preview) preview.draw(r, PREVIEW_X, PREVIEW_FEET_Y);
    },
    drawUi(ui, _app) {
      // U8/U5: title là bảng hiệu gỗ (như title.js) + icon dấu/bát 2 đầu.
      const titleW = measureText('SÀI GÒN TOUR', TITLE_FONT) + 64;
      const titleX = Math.round((VIEW_W - titleW) / 2);
      drawSgPanel(ui, titleX, 4, titleW, 30, theme, 'wood');
      drawStampIcon(ui, titleX + 12, 14);
      drawFoodIcon(ui, titleX + titleW - 22, 14);
      uiText(ui, 'SÀI GÒN TOUR', VIEW_W / 2, 8, theme, { font: TITLE_FONT, align: 'center', color: theme.textHi });
      if (isPortraitView(app) && menu) {
        // ---- Layout portrait riêng (U6): dải preview + menu phân trang.
        const page = selectPageOf(menu.index);
        const rows = P_ROWS[page];
        const sel = menu.index;
        const press = pressedRow();
        const bob = Math.round(Math.sin(menu.time * 6) * 0.6) * MENU_FONT.scale;
        const aw = measureText('\u25B6', MENU_FONT); // 8px
        // Tag XEM TRƯỚC (như landscape) + cột phải: TRANG n/3 + 2 hint.
        panel(ui, P_TAG.x, P_TAG.y, P_TAG.w, P_TAG.h, theme.panels.tag);
        drawStampIcon(ui, P_TAG.x + 4, P_TAG.y + 2, 0xb13e53);
        uiText(ui, 'XEM TRƯỚC', P_TAG.x + 44, P_TAG.y + 2, theme, { font: FONT_TINY, align: 'center', color: theme.text });
        uiText(ui, `TRANG ${page + 1}/3`, P_PAGE_X, 42, theme, { font: FONT_UI, align: 'left', color: theme.textHi });
        uiText(ui, 'LÊN/XUỐNG: CHỌN', P_PAGE_X, 56, theme, { font: FONT_TINY, align: 'left', color: theme.textDim });
        uiText(ui, 'TRÁI/PHẢI: ĐỔI - ENTER: BẮT ĐẦU', P_PAGE_X, 70, theme, { font: FONT_TINY, align: 'left', color: theme.textDim });
        // menu.draw vô hình ngoài màn hình: chỉ để engine tính rowAt
        // (không cho pointer landscape bắt nhầm); chữ + hit vẽ tay.
        menu.draw(ui, -1000, -1000, { align: 'left', width: MENU_W, font: MENU_FONT, lineHeight: MENU_ROW_H, alpha: 0 });
        for (let s = 0; s < rows.length; s++) {
          const i = rows[s];
          const it = menu.items[i];
          const rowY = P_ROW_Y[s];
          const isSel = i === sel;
          const isPress = i === press;
          // Mỗi hàng là panel giấy riêng (U2); hàng chọn = tag vàng,
          // hàng đè / BẮT ĐẦU = cam ngói chìm 1px (như landscape U6b).
          drawSgPanel(ui, P_ROW_X, rowY, P_ROW_W, P_ROW_H, theme, 'paper');
          const panelY = rowY + (isPress ? 1 : 0);
          const panelH = P_ROW_H - (isPress ? 1 : 0);
          if (isSel && !isPress) {
            panel(ui, P_ROW_X, panelY, P_ROW_W, panelH, theme.panels.tag);
          } else if (isPress || i === 4) {
            panel(ui, P_ROW_X, panelY, P_ROW_W, panelH,
              { fill: 0xef7d57, fillAlpha: 0.96, frame: 0x5d275d, frameLo: 0x5d275d, inner: null, cut: 1 });
          }
          const ty = rowY + 37 + (isPress ? 1 : 0);
          const col = (isSel || isPress) ? theme.textHi : theme.text;
          if (i === 4) {
            const cx = P_ROW_X + (P_ROW_W >> 1);
            const tw = measureText(it.label, MENU_FONT);
            uiText(ui, it.label, cx, ty, theme, { font: MENU_FONT, align: 'center', color: col });
            if (isSel) uiText(ui, theme.cursor, cx - (tw >> 1) - 8 * MENU_FONT.scale - bob, ty, theme, { font: MENU_FONT, color: col });
          } else {
            uiText(ui, it.label, P_LABEL_X, ty, theme, { font: MENU_FONT, align: 'left', color: col });
            if (isSel) uiText(ui, theme.cursor, P_LABEL_X - 8 * MENU_FONT.scale - bob, ty, theme, { font: MENU_FONT, color: col });
            const val = String(it.value);
            const vw = measureText(val, MENU_FONT);
            uiText(ui, val, P_VALUE_END, ty, theme, { font: MENU_FONT, align: 'right', color: col });
            if (isSel) {
              uiText(ui, '\u25B6', P_ARROW_X, ty, theme, { font: MENU_FONT, color: col });
              uiText(ui, '\u25C0', P_VALUE_END - vw - 2 - aw, ty, theme, { font: MENU_FONT, color: col });
            }
          }
        }
        // Chip 88x88 của 2 hàng trên trang (U6a): 3 trạng thái như landscape.
        for (let s = 0; s < rows.length; s++) {
          const i = rows[s];
          if (i >= 4) continue;
          const c = chipColor(i, look);
          const cx = P_CHIP_X;
          const y = P_ROW_Y[s];
          const st = hits ? hits.state(`chip-${i}`) : 'idle';
          if (st === 'hover' || st === 'press') ui.rect(cx - 1, y - 1, P_CHIP + 2, P_CHIP + 2, theme.accent, 1);
          ui.rect(cx, y, P_CHIP, P_CHIP, 0x5d275d, 1);
          if (st === 'press') {
            if (c === null) ui.rect(cx + 3, y + 3, P_CHIP - 6, P_CHIP - 6, theme.cell, 1);
            else ui.rect(cx + 3, y + 3, P_CHIP - 6, P_CHIP - 6, c, 1);
          } else if (c === null) {
            ui.rect(cx + 1, y + 1, P_CHIP - 2, P_CHIP - 2, theme.cell, 1);
            uiText(ui, 'x', cx + (P_CHIP >> 1), y + 37, theme, { font: MENU_FONT, align: 'center', color: theme.textDim });
          } else {
            ui.rect(cx + 1, y + 1, P_CHIP - 2, P_CHIP - 2, c, 1);
          }
        }
        drawPointer(ui, app.input.pointer, theme);
        return;
      }
      // UI fixup select r1: BỎ dòng phụ 'CHON NHAN VAT' (y40 cũ) —
      // 5 hàng x 44px + plaque title đã chiếm y4..260, không còn chỗ
      // cho dòng phụ mà không đè plaque; mục đích màn này đã rõ từ
      // biển title + nhãn các hàng + tag XEM TRUOC (ghi ở DECISIONS.md).
      // U5: nhãn preview trên tag vàng + icon dấu (hero preview là portrait).
      panel(ui, PREVIEW_X - 38, 131, 76, 13, theme.panels.tag);
      drawStampIcon(ui, PREVIEW_X - 34, 133, 0xb13e53);
      uiText(ui, 'XEM TRƯỚC', PREVIEW_X + 6, 133, theme, { font: FONT_TINY, align: 'center', color: theme.text });
      // U2/U6a: menu trên plaque giấy kem; hàng cao 44px game
      // (44 CSS px ở landscape DPR 2 — đạt U6; xem hằng số trên).
      drawSgPanel(ui, PLAQUE_X, PLAQUE_Y, PLAQUE_W, PLAQUE_H, theme, 'paper');
      if (menu) {
        // Hit-test chuột/chạm: menu.draw vô hình (alpha 0) để engine
        // vẫn tính rowAt/rowX; chữ vẽ tay căn giữa hàng 44px vì
        // menu.draw vẽ chữ ở đỉnh hàng (chữ 2x ~14px trong hàng 44px
        // sẽ lệch lên trên). Chữ vẽ tay đọc đúng state từ menu.items.
        menu.draw(ui, MENU_X, MENU_Y, { align: 'left', width: MENU_W, font: MENU_FONT, lineHeight: MENU_ROW_H, alpha: 0 });
        const sel = menu.index;
        const press = pressedRow();
        const bob = Math.round(Math.sin(menu.time * 6) * 0.6) * MENU_FONT.scale;
        const aw = measureText('\u25B6', MENU_FONT); // 8px
        for (let i = 0; i < menu.items.length; i++) {
          const it = menu.items[i];
          const rowY = MENU_Y + i * MENU_ROW_H;
          const isSel = i === sel;
          const isPress = i === press;
          // U6b: pressed KHÁC selected — fill cam ngói (tối hơn 1 bước
          // ramp so với tag vàng) + chìm 1px (panel y+1, cao -1, chữ +1).
          // BAT DAU idle cũng cam ngói nhưng KHÔNG chìm + chữ mực
          // (pressed: chữ gạch đỏ) nên vẫn phân biệt được.
          const panelY = rowY - 1 + (isPress ? 1 : 0);
          const panelH = MENU_ROW_H - (isPress ? 1 : 0);
          if (isSel && !isPress) {
            panel(ui, MENU_X - 4, panelY, MENU_W + 6, panelH, theme.panels.tag);
          } else if (isPress || i === 4) {
            panel(ui, MENU_X - 4, panelY, MENU_W + 6, panelH,
              { fill: 0xef7d57, fillAlpha: 0.96, frame: 0x5d275d, frameLo: 0x5d275d, inner: null, cut: 1 });
          }
          const ty = rowY + 15 + (isPress ? 1 : 0);
          const col = (isSel || isPress) ? theme.textHi : theme.text;
          if (i === 4) {
            const cx = MENU_X + (MENU_W >> 1);
            const tw = measureText(it.label, MENU_FONT);
            uiText(ui, it.label, cx, ty, theme, { font: MENU_FONT, align: 'center', color: col });
            if (isSel) uiText(ui, theme.cursor, cx - (tw >> 1) - 8 * MENU_FONT.scale - bob, ty, theme, { font: MENU_FONT, color: col });
          } else {
            uiText(ui, it.label, MENU_X, ty, theme, { font: MENU_FONT, align: 'left', color: col });
            if (isSel) uiText(ui, theme.cursor, MENU_X - 8 * MENU_FONT.scale - bob, ty, theme, { font: MENU_FONT, color: col });
            const val = String(it.value);
            const vw = measureText(val, MENU_FONT);
            const vEnd = isSel ? VALUE_END_SEL : VALUE_END;
            uiText(ui, val, vEnd, ty, theme, { font: MENU_FONT, align: 'right', color: col });
            if (isSel) {
              uiText(ui, '\u25B6', ARROW_X, ty, theme, { font: MENU_FONT, color: col });
              uiText(ui, '\u25C0', vEnd - vw - 2 - aw, ty, theme, { font: MENU_FONT, color: col });
            }
          }
        }
      }
      // Chip màu từng lựa chọn (thấy ngay màu đang chọn), vuông 44x44
      // = cao bằng hàng (U6a) — 3 trạng thái nhìn khác nhau ở 1x (U6):
      // thường = khung mận, hover = viền cam ngói, press = lõi nhỏ lại.
      for (let i = 0; i < 4; i++) {
        const c = chipColor(i, look);
        const cx = CHIP_X;
        const y = MENU_Y + i * MENU_ROW_H;
        const st = hits ? hits.state(`chip-${i}`) : 'idle';
        if (st === 'hover' || st === 'press') ui.rect(cx - 1, y - 1, CHIP + 2, CHIP + 2, theme.accent, 1);
        ui.rect(cx, y, CHIP, CHIP, 0x5d275d, 1);
        if (st === 'press') {
          if (c === null) ui.rect(cx + 3, y + 3, CHIP - 6, CHIP - 6, theme.cell, 1);
          else ui.rect(cx + 3, y + 3, CHIP - 6, CHIP - 6, c, 1);
        } else if (c === null) {
          ui.rect(cx + 1, y + 1, CHIP - 2, CHIP - 2, theme.cell, 1);
          uiText(ui, 'x', cx + (CHIP >> 1), y + 15, theme, { font: MENU_FONT, align: 'center', color: theme.textDim });
        } else {
          ui.rect(cx + 1, y + 1, CHIP - 2, CHIP - 2, c, 1);
        }
      }
      // Footer 1 dòng duy nhất y262 (plaque menu hết y260): dòng 2 cũ
      // 'BẤM HÌNH: NHẢY' dời xuống dưới chân hero (y222, trái).
      // Chữ giấy trắng trên nền đường tối như title.js.
      uiText(ui, 'BẤM HÌNH: NHẢY', PREVIEW_X, 222, theme, { font: FONT_TINY, align: 'center', color: 0xf4f4f4 });
      uiText(ui, 'LÊN/XUỐNG: CHỌN - TRÁI/PHẢI: ĐỔI - ENTER: BẮT ĐẦU', VIEW_W / 2, 262, theme, { font: FONT_TINY, align: 'center', color: 0xf4f4f4 });
      drawPointer(ui, app.input.pointer, theme);
    },
    boxes() {
      const pv = isPortraitView(app) ? previewP : preview;
      if (!pv) return [];
      const b = pv.bounds();
      return [{ name: 'hero', x: b.x, y: b.y, w: b.w, h: b.h, role: 'hero', state: danceUntil >= 0 ? 'dance' : 'idle' }];
    },
    inspect() {
      return {
        scene: 'select', look: { ...look },
        saved: savedLook ? { ...savedLook } : null,
        persistent: store.persistent,
        previewH: HERO_PREVIEW_H,
        dancing: danceUntil >= 0,
        portrait: isPortraitView(app),
        page: selectPageOf(menu ? menu.index : 0),
      };
    },
  };
  return scene;
}
