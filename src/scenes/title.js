// @ts-check
// T11 — Màn title đầu game (src/scenes/title.js).
//
// Title → select → chơi trong 2 tap: CHOI (tap 1) → màn select, BAT DAU
// (tap 2) → vào scene chơi. TIEP TUC (1 tap) về đúng checkpoint đã lưu;
// CHUNG NHAN mở khi đủ 12 dấu chính (canOpenCertificate — lần đầu nhận;
// đã có certificate thì xem lại, ARCH §2.11); chưa đủ 12 thì khóa
// (CHUA CO). ALBUM mở modal album. Số liệu (DAU x/12, MON x/10)
// đọc từ save thật (src/hud.js).
//
// Nối vào main.js (task nối dây sau, main.js đang là WIP của T8 nên T11
// không chạm): đăng ký 'title' + 'certificate' và initial: 'title'.
// Chữ ký factory theo mẫu select.js: createTitleScene(app, env, nav, store?).
import {
  bakeScene, parseGrid, layerStack, Z, keyLight, mergeEnv, withUrlEnv,
  hexToLinear, skyGradient, shapeRect, shapePoly, formFlat, formRelief,
  patternOf, paintSurface, bakeOcclusion, valueNoise,
  createWind, createLife, createMenu,
  uiText, drawPointer, FONT_BOLD, scaleFont, measureText,
} from '../../engine/pixelcore.js';
import { registerPalettes } from '../palette.js';
import { ASPHALT, PAVE, STONE, BRICK, STUCCO, SKIN, CLOTH } from '../palette-spec.js';
import { heroStore } from '../hero.js';
import { hudCounts, TOTAL_STAMPS, TOTAL_FOOD } from '../hud.js';
import { canOpenCertificate } from './certificate.js';
import { SG_UI_THEME, drawSgPanel, drawStampIcon, drawFoodIcon, drawCupIcon } from '../ui-theme.js';

const VIEW_W = 480;
const VIEW_H = 270;
// T14-fix U10 chặt: mọi chữ chính ở BOLD 2x (glyph 10x14, stem 4px — cỡ
// duy nhất đã chứng minh đọc được ở squint 120x68: plaque title BOLD 2x
// PASS, còn nhãn menu FONT_UI 1x chỉ là blob). Menu 4 hàng x 26px =
// 104px; plaque menu 320x110 chứa nhãn dài nhất 'CHỨNG NHẬN (CHƯA CÓ)'
// BOLD 2x = 262px + icon + cursor.
const MENU_X = 128;
const MENU_Y = 140;
const MENU_W = 264;
const MENU_ROW_H = 26;
// Hàng menu engine vẽ cách nhau 26px (lineHeight 13 * scale BOLD 2x),
// không phải MENU_ROW_H cũ 13 — icon menu dùng 26 cho khớp hàng chữ.
const MENU_ROW_STEP = 26;
const MENU_ICON_X = MENU_X - 28;
// U3: chữ chính dùng 1 cỡ duy nhất BOLD 2x (title + subtitle + stats +
// menu + footer); không còn FONT_UI 1x / FONT_TINY trên màn title.
const TITLE_FONT = scaleFont(FONT_BOLD, 2);
const MENU_FONT = TITLE_FONT;
const TITLE_PLAQUE = { x: 100, y: 18, w: 280, h: 48 };
const MENU_PLAQUE = { x: 80, y: 134, w: 320, h: 110 };

/** Hash xác định cho texture biển (cùng cách hash ui-theme.js — không import hàm nội bộ). */
function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) % 7;
}

/**
 * Biển vàng Bưu điện (U8, UI-THEME-BRIEF §2): dải ngói đỏ-cam trên đỉnh +
 * khung gạch đỏ stepped (viền mận ngoài, vành gạch trong, chỉ cá hồi) +
 * nền vàng 0xffcd75 có chấm texture + đinh 2 góc. Biển phải đọc là vật thể
 * treo ngoài đường, không phải tờ giấy trắng.
 */
export function drawSignboard(ui, x, y, w, h) {
  // Dải ngói: viên 8px xen gạch đỏ / cá hồi, cao 6px, trên đỉnh biển.
  for (let tx = x; tx < x + w; tx += 8) {
    const tile = (((tx - x) / 8) | 0) % 2 === 0 ? 0xb13e53 : 0xef7d57;
    ui.rect(tx, y - 6, Math.min(8, x + w - tx), 6, tile, 1);
  }
  ui.rect(x, y - 1, w, 1, 0x5d275d, 1); // chỉ tối dưới dải ngói
  // Khung stepped: viền mận 1px (hở góc 2px) + vành gạch 2px.
  ui.rect(x + 2, y, w - 4, 1, 0x5d275d, 1);
  ui.rect(x + 2, y + h - 1, w - 4, 1, 0x5d275d, 1);
  ui.rect(x, y + 2, 1, h - 4, 0x5d275d, 1);
  ui.rect(x + w - 1, y + 2, 1, h - 4, 0x5d275d, 1);
  ui.rect(x + 1, y + 1, w - 2, 2, 0xb13e53, 1);
  ui.rect(x + 1, y + h - 3, w - 2, 2, 0xb13e53, 1);
  ui.rect(x + 1, y + 1, 2, h - 2, 0xb13e53, 1);
  ui.rect(x + w - 3, y + 1, 2, h - 2, 0xb13e53, 1);
  // Nền vàng + chấm texture (ngói nhạt + gạch mờ) + chỉ sáng trong.
  ui.rect(x + 3, y + 3, w - 6, h - 6, 0xffcd75, 1);
  for (let gy = y + 4; gy < y + h - 4; gy += 8) {
    for (let gx = x + 4; gx < x + w - 4; gx += 7) {
      const hh = hash2(gx, gy);
      if (hh === 0) ui.px(gx, gy, 0xef7d57, 0.5);
      else if (hh === 1) ui.px(gx, gy, 0xb13e53, 0.3);
    }
  }
  ui.rect(x + 3, y + 3, w - 6, 1, 0xef7d57, 1);
  // Đinh 2 góc trên.
  ui.rect(x + 7, y + 7, 2, 2, 0x5d275d, 1);
  ui.rect(x + w - 9, y + 7, 2, 2, 0x5d275d, 1);
}

/** Cành lá xanh 2 bên biển (brief §2): thân teal + 3 cụm lá xanh lá/non. */
export function drawLeafSprig(ui, x, y, flip) {
  ui.rect(x + 4, y, 2, 20, 0x257179, 1);
  const spots = flip ? [[5, 1], [0, 7], [5, 13]] : [[0, 1], [5, 7], [0, 13]];
  for (const [lx, ly] of spots) {
    ui.rect(x + lx, y + ly, 5, 4, 0x38b764, 1);
    ui.px(x + lx + 1, y + ly, 0xa7f070, 1);
    ui.px(x + lx + 2, y + ly + 1, 0xa7f070, 0.8);
  }
}

/** Dấu chân (icon menu TIEP TUC, brief §2): 1 bàn chân mực trên giấy. */
export function drawFootIcon(ui, x, y, color = 0x1a1c2c) {
  ui.rect(x + 2, y, 5, 3, color, 1);     // ngón
  ui.rect(x + 3, y + 3, 3, 3, color, 1); // lòng
  ui.rect(x + 2, y + 6, 4, 4, color, 1); // gót
}

/** Quyển album (icon menu ALBUM, brief §2): bìa gạch + gáy mận + trang giấy. */
export function drawAlbumIcon(ui, x, y, color = 0xb13e53) {
  ui.rect(x, y + 1, 10, 8, color, 1);
  ui.rect(x, y + 1, 2, 8, 0x5d275d, 1);
  ui.rect(x + 3, y + 3, 5, 4, 0xf4f4f4, 1);
}

const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],
  near: 1,
  haze: { preset: 'day', color: hexToLinear(0x94b0c2) },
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
    rows.push(y >= 27 ? '#'.repeat(Math.ceil(VIEW_W / 8)) : '.'.repeat(Math.ceil(VIEW_W / 8)));
  }
  BAKED = bakeScene({
    seed: 1, view: [VIEW_W, VIEW_H], size: [VIEW_W, VIEW_H],
    grid: parseGrid(rows),
    layers: STACK.layers,
    stages: [
      {
        name: 'far', paint(ctx) {
          const F = ctx.layers.far;
          skyGradient(F, 0, 0, F.w, F.h, [0x41a6f6, 0x94b0c2, 0xf4f4f4], { seam: 5, warp: 6, seed: ctx.seed });
          // Mặt trời góc trái — mặt trời pixel thật, đọc được ở 1x:
          // lõi bát giác vàng + quầng cam + 8 tia ngắn (4 tia chính +
          // 4 tia chéo), tâm (23,23). Trước đây là 2 hình chữ nhật
          // phẳng chồng nhau, verifier chấm là "khối nâu vàng lạ nổi
          // lơ lửng" (QA-RESULTS-UI-title §1, work order 1) — không
          // còn hình chữ nhật mồ côi trong trời.
          // Quầng bát giác r=14 (cam vàng STUCCO body 1).
          paintSurface(F, shapePoly([37, 23, 33, 13, 23, 9, 13, 13, 9, 23, 13, 33, 23, 37, 33, 33]), formFlat(),
            { ramp: STUCCO, body: 1, occ: 255 }, { z: Z.PROP });
          // Lõi bát giác r=10 (vàng STUCCO body 2).
          paintSurface(F, shapePoly([33, 23, 30, 16, 23, 13, 16, 16, 13, 23, 16, 30, 23, 33, 30, 30]), formFlat(),
            { ramp: STUCCO, body: 2, occ: 255 }, { z: Z.PROP });
          // 8 tia cá hồi (STUCCO body 0), cách quầng 1px, không chạm mây.
          paintSurface(F, shapeRect(22, 3, 2, 5), formFlat(),
            { ramp: STUCCO, body: 0, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(22, 39, 2, 5), formFlat(),
            { ramp: STUCCO, body: 0, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(39, 22, 5, 2), formFlat(),
            { ramp: STUCCO, body: 0, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(3, 22, 5, 2), formFlat(),
            { ramp: STUCCO, body: 0, occ: 255 }, { z: Z.PROP });
          for (const [rx, ry] of [[34, 10], [10, 10], [34, 34], [10, 34]]) {
            paintSurface(F, shapeRect(rx, ry, 2, 2), formFlat(),
              { ramp: STUCCO, body: 0, occ: 255 }, { z: Z.PROP });
          }
          // Khối xám x396-430/y18-52 cũ (STONE body 3, "skyline xa")
          // đã XÓA ở vòng này (work order 1): hình chữ nhật phẳng
          // nổi lơ lửng trong trời, không nối đất, không rõ là gì.
          // Skyline xa đã có 5 khối đứng trên ridge (y96-178) + Dinh/
          // Nhà thờ, đủ lý do — không vẽ thêm khối trên trời.
          const top = new Int16Array(F.w);
          for (let x = 0; x < F.w; x++) {
            top[x] = Math.round(F.h * (0.66 + 0.07 * valueNoise(x * 0.02, 0, ctx.seed)));
          }
          const ridge = shapePoly([0, F.h, 0, top[0], ...Array.from({ length: F.w }, (_, x) => [x, top[x]]).flat(), F.w, F.h]);
          paintSurface(F, ridge, formRelief({ shape: ridge, round: 36, bumps: [[0.012 / 0.75, 14], [0.04 / 0.75, 6]], seed: ctx.seed }),
            { ramp: STONE, body: 1, pattern: patternOf('grain', { cell: [56, 5], small: 0, seed: ctx.seed + 5 }), detail: STACK.planes[1].detail, seed: ctx.seed });
          // 5 khối skyline (Bitexco / Landmark 81 / tháp Bến Thành gợi ý
          // + 2 khối xa) — body 2-3 (đá sáng, có sương) thay vì body 1
          // tối om: ảnh cũ bị chấm "2 khối đen lạ không rõ là gì" (U5).
          paintSurface(F, shapeRect(52, 118, 26, 60), formFlat(), { ramp: STONE, body: 2, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(196, 96, 20, 82), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(330, 128, 30, 50), formFlat(), { ramp: STONE, body: 2, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(120, 132, 22, 46), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(280, 112, 18, 66), formFlat(), { ramp: STONE, body: 2, occ: 255 }, { z: Z.PROP });
          // Cảnh S1 thật làm nền title (U8: nền là cảnh game, không wash):
          // Dinh Độc Lập trái + Nhà thờ Đức Bà phải, người đi bộ trên vỉa hè.
          // Dinh: khối kem + màn đá tre (vạch dọc) + mái đá + chân tối.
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
          // Nhà thờ: 2 tháp gạch đỏ + chóp nhọn + thân + cửa vòm tối + cửa sổ sáng.
          paintSurface(F, shapeRect(368, 164, 34, 52), formFlat(),
            { ramp: BRICK, body: 2, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(350, 124, 16, 92), formFlat(),
            { ramp: BRICK, body: 2, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(404, 124, 16, 92), formFlat(),
            { ramp: BRICK, body: 2, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapePoly([348, 124, 368, 124, 358, 104]), formFlat(),
            { ramp: BRICK, body: 1, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapePoly([402, 124, 422, 124, 412, 104]), formFlat(),
            { ramp: BRICK, body: 1, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(380, 196, 10, 20), formFlat(),
            { ramp: BRICK, body: 0, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(356, 140, 4, 12), formFlat(),
            { ramp: STUCCO, body: 2, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(410, 140, 4, 12), formFlat(),
            { ramp: STUCCO, body: 2, occ: 255 }, { z: Z.PROP });
          // Người đi bộ trên vỉa hè (đầu da + áo + chân tối, 3 người 3 áo).
          for (const [wx, ramp] of [[56, CLOTH], [96, BRICK], [440, STONE]]) {
            paintSurface(F, shapeRect(wx + 2, 196, 3, 3), formFlat(),
              { ramp: SKIN, body: 2, occ: 255 }, { z: Z.PROP });
            paintSurface(F, shapeRect(wx + 1, 199, 5, 6), formFlat(),
              { ramp, body: 2, occ: 255 }, { z: Z.PROP });
            paintSurface(F, shapeRect(wx + 1, 205, 2, 5), formFlat(),
              { ramp: STONE, body: 0, occ: 255 }, { z: Z.PROP });
            paintSurface(F, shapeRect(wx + 4, 205, 2, 5), formFlat(),
              { ramp: STONE, body: 0, occ: 255 }, { z: Z.PROP });
          }
          // Mây trắng + chim (U4: nền không còn wash trống lớn).
          paintSurface(F, shapeRect(60, 28, 44, 7), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(70, 24, 24, 4), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(350, 58, 52, 7), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(362, 54, 28, 4), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(16, 44, 36, 6), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(24, 40, 20, 4), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(392, 82, 44, 6), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(402, 78, 24, 4), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          // Mây giữa dải trời y66..140 (U4: 5 hàng y91..95 phẳng 100% một màu
          // trước fix này — mây + chim cắt dải trời thành đoạn <90% chiều rộng).
          paintSurface(F, shapeRect(140, 88, 40, 6), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(148, 84, 24, 4), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(250, 92, 40, 6), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(258, 88, 24, 4), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(350, 74, 40, 6), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(358, 70, 24, 4), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(60, 72, 36, 6), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          paintSurface(F, shapeRect(68, 68, 20, 4), formFlat(), { ramp: STONE, body: 3, occ: 255 }, { z: Z.PROP });
          for (const [bx, by] of [[150, 42], [168, 36], [320, 54], [140, 70], [330, 92]]) {
            paintSurface(F, shapeRect(bx, by + 1, 2, 1), formFlat(), { ramp: STONE, body: 0, occ: 255 }, { z: Z.PROP });
            paintSurface(F, shapeRect(bx + 2, by, 2, 1), formFlat(), { ramp: STONE, body: 0, occ: 255 }, { z: Z.PROP });
            paintSurface(F, shapeRect(bx + 4, by + 1, 2, 1), formFlat(), { ramp: STONE, body: 0, occ: 255 }, { z: Z.PROP });
          }
        },
      },
      {
        name: 'surface', paint(ctx) {
          const P = ctx.layers.surface;
          paintSurface(P, shapeRect(0, 216, VIEW_W, VIEW_H - 216), formFlat(),
            { ramp: ASPHALT, body: 1, occ: 255, seed: 3 }, { z: Z.SURFACE });
          // Vỉa hè sáng dưới chân title (đường đi tour bắt đầu từ đây).
          paintSurface(P, shapeRect(0, 210, VIEW_W, 6), formFlat(),
            { ramp: PAVE, body: 2, occ: 255 }, { z: Z.SURFACE });
          bakeOcclusion(P, { reach: 4 });
        },
      },
    ],
  });
  return BAKED;
}

/** Có tiến độ để TIEP TUC không (stamp/món/album/checkpoint bất kỳ). */
export function hasProgress(store) {
  const p = store?.data?.progress ?? {};
  return Object.keys(p.stamps ?? {}).length > 0
    || Object.keys(p.food ?? {}).length > 0
    || (p.album ?? []).length > 0
    || !!store?.data?.checkpoint;
}

/**
 * Factory màn title.
 * @param {any} app
 * @param {any} env LightEnv dùng chung (title dùng ENV riêng, giữ chữ ký chung như select.js)
 * @param {{ select?: () => void, play?: () => void, certificate?: () => void, album?: () => void }} [nav]
 *   Điều hướng — mặc định: select → switchTo('select'), play → switchTo('s1'),
 *   certificate → push('certificate'), album → push('album'). Bench truyền nav riêng.
 * @param {any} [storeOverride] store đã seed sẵn (bench); mặc định heroStore() thật.
 */
export function createTitleScene(app, env, nav = {}, storeOverride) {
  void env;
  registerPalettes();
  const store = storeOverride ?? heroStore();
  const theme = SG_UI_THEME;
  const wind = createWind({ x: 10, gust: 16, seed: 1 });
  const life = createLife({ wind, view: [VIEW_W, VIEW_H], seed: 1 });
  const CAM = { x: 0, y: 0 };
  let menu = null;

  const go = {
    select: nav.select ?? (() => app.switchTo('select')),
    play: nav.play ?? (() => app.switchTo('s1')),
    certificate: nav.certificate ?? (() => app.push('certificate', { store })),
    album: nav.album ?? (() => app.push('album', { store })),
  };

  function menuItems() {
    const cert = store.data.progress?.certificate === true;
    const eligible = canOpenCertificate(store);
    // Gating T11r2 (Gap 1): mở khi đủ 12 dấu chính, KHÔNG chờ
    // certificate: true — nếu không chứng nhận lần đầu không ai mở được
    // (chicken-and-egg: certificate chỉ ghi khi màn đã mở). Nhãn phải
    // đọc đúng trạng thái, không '(CHUA CO)' trên nút đang bật: đủ 12
    // lần đầu → '(MOI)'; đã có → xem lại; có cert nhưng thiếu dấu (thua
    // giằng co mất 1 dấu, struggle.js:93) → '(MAT DAU)'.
    const certLabel = !eligible
      ? (cert ? 'CHỨNG NHẬN (MẤT DẤU)' : 'CHỨNG NHẬN (CHƯA CÓ)')
      : (cert ? 'CHỨNG NHẬN' : 'CHỨNG NHẬN (MỚI)');
    return [
      { id: 'play', label: 'CHƠI', type: 'action' },
      { id: 'continue', label: 'TIẾP TỤC', type: 'action', disabled: !hasProgress(store) },
      { id: 'certificate', label: certLabel, type: 'action', disabled: !eligible },
      { id: 'album', label: 'ALBUM', type: 'action' },
    ];
  }

  const scene = {
    camera: CAM,
    enter(_app, _data) {
      bakeBackdrop();
      app.renderer?.setEnvironment(ENV);
      app.renderer?.preloadPalette('saigon');
      app.setLayers(BAKED);
      store.load();
      menu = createMenu(menuItems(), { index: 0, theme });
    },
    update(dt, _app) {
      life.update(dt, CAM);
      const ev = menu ? menu.update(dt, app.input) : null;
      if (ev && ev.type === 'select') {
        if (ev.id === 'play') go.select();
        else if (ev.id === 'continue') go.play();
        else if (ev.id === 'certificate') go.certificate();
        else if (ev.id === 'album') go.album();
      }
    },
    render(r) {
      life.draw(r.batch, 0, r.camera);
      life.lights(r);
    },
    drawUi(ui, _app) {
      const c = hudCounts(store);
      const cert = store.data.progress?.certificate === true;
      // U8: title là VẬT THỂ — biển vàng Bưu điện (brief §2: nền vàng +
      // khung gạch đỏ + dải ngói + lá xanh 2 bên), không phải dòng chữ phẳng
      // trên nền wash. Icon dấu + bát 2 đầu biển (U5: dấu ấn Sài Gòn).
      drawSignboard(ui, TITLE_PLAQUE.x, TITLE_PLAQUE.y, TITLE_PLAQUE.w, TITLE_PLAQUE.h);
      drawLeafSprig(ui, TITLE_PLAQUE.x - 16, TITLE_PLAQUE.y + 8, false);
      drawLeafSprig(ui, TITLE_PLAQUE.x + TITLE_PLAQUE.w + 6, TITLE_PLAQUE.y + 8, true);
      drawStampIcon(ui, TITLE_PLAQUE.x + 18, TITLE_PLAQUE.y + 19);
      drawFoodIcon(ui, TITLE_PLAQUE.x + TITLE_PLAQUE.w - 28, TITLE_PLAQUE.y + 19);
      uiText(ui, 'SÀI GÒN TOUR', VIEW_W / 2, 32, theme, { font: TITLE_FONT, align: 'center', color: theme.textHi });
      // T14-fix U10: subtitle + stats + cert + footer đều BOLD 2x (như
      // title) — FONT_UI 1x / FONT_TINY ở squint 120x68 chỉ là blob.
      uiText(ui, 'TOUR SÀI GÒN BẰNG PIXEL', VIEW_W / 2, 74, theme, { font: TITLE_FONT, align: 'center', color: theme.text });
      const line = `DẤU ${c.stamps}/${TOTAL_STAMPS}   MÓN ${c.food}/${TOTAL_FOOD}   ALBUM ${c.album}`;
      drawStampIcon(ui, VIEW_W / 2 - measureText(line, TITLE_FONT) / 2 - 16, 97);
      uiText(ui, line, VIEW_W / 2, 94, theme,
        { font: TITLE_FONT, align: 'center', color: theme.text });
      if (cert) {
        // Gọn chữ cho vừa 480px ở BOLD 2x (bản dài 518px tràn màn hình).
        uiText(ui, 'CHỨNG NHẬN: NGƯỜI CON SÀI THÀNH', VIEW_W / 2, 114, theme,
          { font: TITLE_FONT, align: 'center', color: theme.textHi });
      }
      // Menu là plaque giấy (chữ mực trên giấy — đọc được trên nền đường tối).
      drawSgPanel(ui, MENU_PLAQUE.x, MENU_PLAQUE.y, MENU_PLAQUE.w, MENU_PLAQUE.h, theme, 'paper');
      if (menu) menu.draw(ui, MENU_X, MENU_Y, { align: 'left', width: MENU_W, font: MENU_FONT, disabledColor: theme.textDim });
      // Icon từng hàng menu (brief §2: menu là plaque có icon — chơi xe cúp,
      // tiếp tục dấu chân, chứng nhận con dấu, album quyển album). Hàng đang
      // khóa thì icon mờ theo chữ (màu textOff), như chữ menu.
      if (menu) {
        const menuIcons = [
          [drawCupIcon, 0x1a1c2c],
          [drawFootIcon, 0x1a1c2c],
          [drawStampIcon, 0xb13e53],
          [drawAlbumIcon, 0xb13e53],
        ];
        for (let i = 0; i < menu.items.length && i < menuIcons.length; i++) {
          const [draw, color] = menuIcons[i];
          draw(ui, MENU_ICON_X, MENU_Y + i * MENU_ROW_STEP + 2,
            menu.items[i].disabled ? 0x94b0c2 : color);
        }
      }
      uiText(ui, 'LÊN/XUỐNG: CHỌN - ENTER: VÀO', VIEW_W / 2, 252, theme,
        { font: TITLE_FONT, align: 'center', color: 0xf4f4f4 });
      drawPointer(ui, app.input.pointer, theme);
    },
    boxes() { return []; },
    inspect() {
      const c = hudCounts(store);
      return {
        scene: 'title',
        stamps: c.stamps, food: c.food, album: c.album,
        certificate: store.data.progress?.certificate === true,
        canContinue: hasProgress(store),
        menuRows: menu ? menu.items.map((it, i) => ({ id: it.id, index: i, label: it.label, disabled: !!it.disabled })) : [],
      };
    },
  };
  return scene;
}
