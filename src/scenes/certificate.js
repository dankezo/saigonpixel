// @ts-check
// T11 — Màn chứng nhận "Người con Sài thành" (src/scenes/certificate.js).
//
// Mở khi đủ 12 stamp CHÍNH (bonus không bắt buộc, SPEC §2.6 / ARCH §2.11):
// `stampPanel` + `stampSlots` bake 12 ô dấu (6x2) + 2 ô bonus, chữ
// "NGUOI CON SAI THANH", confetti + fanfare synth, nút "CHOI TIEP" và
// "XEM ALBUM". Lưu `certificate: true` vào save (store T6) — xem lại được
// từ menu chính (màn title chỉ bật nút CHUNG NHAN khi đã có certificate).
// Chưa đủ 12 dấu thì màn chỉ hiện khóa (đã có x/12) + nút QUAY LAI, không
// tự mở, không ghi certificate.
//
// Giờ nhận chứng nhận không lưu field riêng (sanitize T6 ở src/save.js chỉ
// giữ `certificate` boolean — không sửa save.js ở đây): lấy từ timestamp
// của dấu chính thứ 12 (certificateTime).
//
// Nối vào main.js (task nối dây sau, main.js đang là WIP của T8 nên T11
// không chạm): đăng ký 'certificate' (modal overlay).
import {
  bakeScene, parseGrid, layerStack, Z, keyLight, mergeEnv, withUrlEnv,
  hexToLinear, skyGradient, shapeRect, formFlat, paintSurface, bakeOcclusion,
  createMenu, stampPanel, stampSlots,
  uiText, fade, drawPointer, FONT_UI, FONT_BOLD, FONT_TINY, scaleFont,
} from '../../engine/pixelcore.js';
import { registerPalettes } from '../palette.js';
import { ASPHALT, STONE, LAMP_DAY } from '../palette-spec.js';
import { heroStore } from '../hero.js';
import { MAIN_LANDMARKS, BONUS_LANDMARKS, TOTAL_STAMPS, mainStampCount } from '../hud.js';
import { SG_UI_THEME, drawSgPanel, drawLandmarkGlyph, LANDMARK_GLYPHS } from '../ui-theme.js';

const VIEW_W = 480;
const VIEW_H = 270;
const PANEL = { x: 60, y: 52, w: 360, h: 168 };
const SLOT_SIZE = 40;
const SLOT_GAP = 6;
const SLOT_X0 = 105;
const SLOT_Y0 = 76;
const BONUS_Y0 = 172;
const MENU_X = 180;
const MENU_Y = 224;
const MENU_W = 120;
const MENU_ROW_H = 13;
const MENU_PLAQUE = { x: 150, y: 218, w: 180, h: 36 };
const TITLE_FONT = scaleFont(FONT_BOLD, 2);
const CONFETTI_COLORS = [0xef7d57, 0xffcd75, 0xa7f070, 0x73eff7, 0xf4f4f4, 0xb13e53];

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
let MAIN_CELLS = null;
let BONUS_CELLS = null;
function bakeCertificate() {
  if (BAKED) return BAKED;
  const rows = [];
  for (let y = 0; y < Math.ceil(VIEW_H / 8); y++) {
    rows.push('.'.repeat(Math.ceil(VIEW_W / 8)));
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
        },
      },
      {
        name: 'surface', paint(ctx) {
          const P = ctx.layers.surface;
          paintSurface(P, shapeRect(0, 236, VIEW_W, VIEW_H - 236), formFlat(),
            { ramp: ASPHALT, body: 1, occ: 255, seed: 3 }, { z: Z.SURFACE });
          // Bảng chứng nhận: khung vàng + mặt giấy trắng (màu SG-DAY, không thêm màu).
          stampPanel(P, PANEL.x, PANEL.y, PANEL.w, PANEL.h,
            { z: Z.SURFACE, frame: 0xffcd75, face: 0xf4f4f4, border: 3 });
          MAIN_CELLS = stampSlots(P, SLOT_X0, SLOT_Y0, 6, 2, SLOT_SIZE, SLOT_GAP,
            { z: Z.SURFACE, frame: 0x94b0c2, face: 0x1a1c2c });
          const bonusW = 2 * SLOT_SIZE + SLOT_GAP;
          const bonusX0 = Math.round((VIEW_W - bonusW) / 2);
          BONUS_CELLS = stampSlots(P, bonusX0, BONUS_Y0, 2, 1, SLOT_SIZE, SLOT_GAP,
            { z: Z.SURFACE, frame: 0xffcd75, face: 0x1a1c2c });
          bakeOcclusion(P, { reach: 4 });
        },
      },
    ],
  });
  return BAKED;
}

/** Đủ 12 stamp chính chưa (bonus không tính). */
export function canOpenCertificate(store) {
  return mainStampCount(store) >= TOTAL_STAMPS;
}

/** Id stamp chính đã có (theo thứ tự MAIN_LANDMARKS). */
export function earnedMainStamps(store) {
  const stamps = store?.data?.progress?.stamps ?? {};
  return MAIN_LANDMARKS.filter((lm) => stamps[lm.id]).map((lm) => lm.id);
}

/** Id bonus đã có. */
export function earnedBonusStamps(store) {
  const stamps = store?.data?.progress?.stamps ?? {};
  return BONUS_LANDMARKS.filter((lm) => stamps[lm.id]).map((lm) => lm.id);
}

/**
 * Giờ nhận chứng nhận = timestamp dấu chính thứ 12 (lớn nhất trong 12
 * dấu chính); null khi chưa đủ. Không lưu field riêng (xem đầu file).
 */
export function certificateTime(store) {
  const stamps = store?.data?.progress?.stamps ?? {};
  let max = 0;
  for (const lm of MAIN_LANDMARKS) {
    if (typeof stamps[lm.id] === 'number' && stamps[lm.id] > max) max = stamps[lm.id];
  }
  return mainStampCount(store) >= TOTAL_STAMPS ? max : null;
}

/**
 * Ghi certificate vào save ngay (chỉ khi đủ 12 dấu chính). Trả false khi
 * chưa đủ (không ghi gì). `t` không lưu riêng — lấy từ certificateTime().
 */
export function markCertificate(store) {
  if (!canOpenCertificate(store)) return false;
  store.data.progress.certificate = true;
  store.save();
  return true;
}

/** "14:32" từ timestamp (giờ địa phương, không giây). */
function fmtTime(t) {
  const d = new Date(t);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

/**
 * Fanfare synth: 4 nốt chuông đi lên (C5 E5 G5 C6). Chỉ phát khi sfx bật
 * (settings.sfx !== false); không có audio (headless) thì trả 0, không throw.
 * Trả số nốt đã phát (0 = không phát).
 */
export function playFanfare(app, store) {
  try {
    if (store?.data?.settings?.sfx === false) return 0;
    const audio = app?.audio;
    if (!audio || typeof audio.note !== 'function') return 0;
    const notes = ['C5', 'E5', 'G5', 'C6'];
    let n = 0;
    for (let i = 0; i < notes.length; i++) {
      const dur = audio.note('bell', notes[i], { len: 0.6, gain: 0.8, delay: i * 0.15 });
      if (dur > 0) n++;
    }
    return n;
  } catch {
    return 0;
  }
}

/** 24 hạt confetti, vị trí gieo từ seed cố định (deterministic, như triggers.js). */
function confettiSeed() {
  const out = [];
  let s = 987654;
  const rnd = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  for (let i = 0; i < 24; i++) {
    out.push({
      x: 80 + rnd() * 320, y: 20 + rnd() * 20,
      vx: (rnd() - 0.5) * 1.6, vy: 0.9 + rnd() * 1.1,
      c: CONFETTI_COLORS[i % CONFETTI_COLORS.length], ph: rnd() * 6,
    });
  }
  return out;
}

/**
 * Biển vàng nhỏ cho tiêu đề chứng nhận (echo biển title, U9): chữ gạch đỏ
 * trên nền vàng, không còn chữ phẳng trên nền trời.
 */
export function drawTitlePlaque(ui, text) {
  ui.rect(85, 6, 310, 26, 0xffcd75, 1);
  ui.rect(85, 6, 310, 2, 0xb13e53, 1);
  ui.rect(85, 30, 310, 2, 0xb13e53, 1);
  ui.rect(85, 6, 2, 26, 0xb13e53, 1);
  ui.rect(393, 6, 2, 26, 0xb13e53, 1);
  uiText(ui, text, 240, 11, SG_UI_THEME, { font: TITLE_FONT, align: 'center', color: 0xb13e53 });
}

/** Vẽ glyph địa danh 12x12 phóng 2x (24x24) — glyph 1x trong ô 40px quá nhỏ, không phân biệt được ở 1x (U5). */
export function drawGlyph2x(ui, x, y, id, color, alpha = 1) {
  const g = LANDMARK_GLYPHS[id];
  if (!g) return;
  for (let r = 0; r < g.length; r++) {
    for (let c = 0; c < g[r].length; c++) {
      if (g[r][c] === '#') ui.rect(x + c * 2, y + r * 2, 2, 2, color, alpha);
    }
  }
}

/** Khung ô dấu 2px: viền ngoài + nền trong. */
export function drawSlotFrame(ui, cell, frame, face) {
  ui.rect(cell.x, cell.y, cell.w, cell.h, frame, 1);
  ui.rect(cell.x + 2, cell.y + 2, cell.w - 4, cell.h - 4, face, 1);
}

/** Viền đứt cho ô bonus chưa có (brief §3): đoạn 4px, hở 3px. */
export function drawDashedFrame(ui, cell, color) {
  for (let x = cell.x; x < cell.x + cell.w; x += 7) {
    const w = Math.min(4, cell.x + cell.w - x);
    ui.rect(x, cell.y, w, 1, color, 1);
    ui.rect(x, cell.y + cell.h - 1, w, 1, color, 1);
  }
  for (let y = cell.y; y < cell.y + cell.h; y += 7) {
    const h = Math.min(4, cell.y + cell.h - y);
    ui.rect(cell.x, y, 1, h, color, 1);
    ui.rect(cell.x + cell.w - 1, y, 1, h, color, 1);
  }
}

/** Hoa văn góc panel: L gạch đỏ 8px + chấm vàng trong. */
function drawCorner(ui, x, y, dx, dy) {
  ui.rect(dx > 0 ? x : x - 8, y, 8, 2, 0xb13e53, 1);
  ui.rect(x, dy > 0 ? y : y - 8, 2, 8, 0xb13e53, 1);
  ui.px(x + 4 * dx, y + 4 * dy, 0xffcd75, 1);
}

/** Đèn lồng đỏ treo 2 bên lưới dấu (U4/U5: lấp khoảng giấy trống 2 bên). */
function drawLantern(ui, x, y) {
  ui.rect(x + 5, y, 1, 4, 0x5d275d, 1);     // dây treo
  ui.rect(x, y + 4, 12, 2, 0xffcd75, 1);    // vành trên
  ui.rect(x, y + 6, 12, 8, 0xb13e53, 1);    // thân đỏ
  ui.rect(x + 2, y + 6, 2, 8, 0xef7d57, 1); // sọc sáng
  ui.rect(x + 8, y + 6, 2, 8, 0xef7d57, 1);
  ui.rect(x, y + 14, 12, 2, 0xffcd75, 1);   // vành dưới
  ui.rect(x + 5, y + 16, 2, 5, 0xef7d57, 1); // tua
}

/**
 * Factory màn chứng nhận: app.push('certificate', { store, onContinue?, onAlbum? }).
 * Modal trong suốt (scene dưới vẫn thấy). Đủ 12 dấu: ghi certificate + fanfare
 * + confetti + 12 dấu đỏ + bonus vàng (nếu có). Chưa đủ: khóa, hiện x/12.
 * @param {any} app @param {{ store?: any, onContinue?: () => void, onAlbum?: () => void }} [data]
 */
export function createCertificateScene(app, data = {}) {
  const theme = SG_UI_THEME;
  const store = data.store ?? heroStore();
  const CAM = { x: 0, y: 0 };
  let menu = null;
  let eligible = false;
  let locked = true;
  let confetti = null;
  let confettiT0 = -1;
  let t = 0;
  let fanfareNotes = 0;
  let closed = false;

  function close() {
    if (closed) return;
    closed = true;
    if (data.onContinue) data.onContinue();
    else app.pop();
  }
  function openAlbum() {
    if (data.onAlbum) data.onAlbum();
    else app.push('album', { store });
  }

  /**
   * Con dấu riêng từng landmark (U5): khối đỏ + mặt giấy + glyph địa danh
   * đỏ ở giữa — không còn 12 ô cam phẳng giống hệt nhau. Glyph vẽ 2x
   * (24px trong ô 40px) để phân biệt được ở 1x. Ô chưa đóng: chỉ glyph mờ
   * (ghost) trên nền tối, để người chơi thấy còn thiếu gì.
   */
  function drawSeal(ui, cell, lmId, color) {
    ui.rect(cell.x + 3, cell.y + 3, cell.w - 6, cell.h - 6, color, 1);
    ui.rect(cell.x + 6, cell.y + 6, cell.w - 12, cell.h - 12, 0xf4f4f4, 1);
    drawGlyph2x(ui, cell.x + 8, cell.y + 8, lmId, color);
  }
  function drawGhostSeal(ui, cell, lmId, color) {
    drawGlyph2x(ui, cell.x + 8, cell.y + 8, lmId, color, 0.6);
  }

  const scene = {
    modal: true,
    transparent: true,
    camera: CAM,
    enter() {
      bakeCertificate();
      app.renderer?.setEnvironment(ENV);
      app.renderer?.preloadPalette('saigon');
      app.setLayers(BAKED);
      store.load();
      eligible = canOpenCertificate(store);
      locked = !eligible;
      t = 0;
      confetti = null;
      confettiT0 = -1;
      fanfareNotes = 0;
      closed = false;
      if (eligible) {
        markCertificate(store);
        fanfareNotes = playFanfare(app, store);
        confetti = confettiSeed();
        confettiT0 = 0;
        menu = createMenu([
          { id: 'continue', label: 'CHƠI TIẾP', type: 'action' },
          { id: 'album', label: 'XEM ALBUM', type: 'action' },
        ], { index: 0, theme });
      } else {
        menu = createMenu([
          { id: 'back', label: 'QUAY LẠI', type: 'action' },
        ], { index: 0, theme });
      }
    },
    update(dt, _app) {
      t += dt * 60;
      const ev = menu ? menu.update(dt, app.input) : null;
      if (ev && ev.type === 'select') {
        if (ev.id === 'continue' || ev.id === 'back') close();
        else if (ev.id === 'album') openAlbum();
      } else if (ev && ev.type === 'back') close();
    },
    render(r) {
      // Đèn riêng trên bảng chứng nhận: mặt giấy bake (0xf4f4f4) chỉ có
      // ambient 0.2 thì xám xỉn — đèn vàng làm giấy đọc sáng như giấy thật.
      r.addLight({ x: 240, y: 136, color: LAMP_DAY, intensity: 1.0, radius: 220, kind: 'point' });
    },
    drawUi(ui, _app) {
      fade(ui, 0.5, 0x000000, 480, 270);
      const earned = earnedMainStamps(store);
      const bonus = earnedBonusStamps(store);
      // Tiêu đề trên biển vàng nhỏ (echo biển title, U9).
      if (eligible) {
        drawTitlePlaque(ui, 'NGƯỜI CON SÀI THÀNH');
        const ct = certificateTime(store);
        uiText(ui, ct ? `CHỨNG NHẬN HOÀN THÀNH TOUR SÀI GÒN - ${fmtTime(ct)}` : 'CHỨNG NHẬN HOÀN THÀNH TOUR SÀI GÒN',
          240, 38, theme, { font: FONT_TINY, align: 'center', color: 0xf4f4f4 });
      } else {
        drawTitlePlaque(ui, 'CHƯA ĐỦ 12 DẤU');
        uiText(ui, `ĐÃ CÓ ${earned.length}/12 - CẦN THÊM ${TOTAL_STAMPS - earned.length} DẤU NỮA`,
          240, 38, theme, { font: FONT_TINY, align: 'center', color: 0xf4f4f4 });
      }
      // Panel giấy vẽ ở drawUi (U2): giấy kem sáng + khung gạch đỏ stepped +
      // texture chấm — khung giấy bake (ambient 0.2) xám xỉn như bùn, không
      // đọc là giấy. Viền đôi gạch đỏ trong (brief §3) + hoa văn góc.
      // (stampPanel/stampSlots bake vẫn chạy để lấy tọa độ ô; panel UI che phủ.)
      drawSgPanel(ui, PANEL.x, PANEL.y, PANEL.w, PANEL.h, theme, 'paper');
      ui.rect(PANEL.x + 5, PANEL.y + 5, PANEL.w - 10, 1, 0xb13e53, 1);
      ui.rect(PANEL.x + 5, PANEL.y + PANEL.h - 6, PANEL.w - 10, 1, 0xb13e53, 1);
      ui.rect(PANEL.x + 5, PANEL.y + 5, 1, PANEL.h - 10, 0xb13e53, 1);
      ui.rect(PANEL.x + PANEL.w - 6, PANEL.y + 5, 1, PANEL.h - 10, 0xb13e53, 1);
      drawCorner(ui, 70, 62, 1, 1);
      drawCorner(ui, 410, 62, -1, 1);
      drawCorner(ui, 70, 210, 1, -1);
      drawCorner(ui, 410, 210, -1, -1);
      // Dấu riêng từng landmark trong ô chính; ô chưa đóng hiện glyph mờ.
      // Khung ô vẽ ở drawUi (khung bake bị panel giấy che).
      for (let i = 0; i < MAIN_LANDMARKS.length; i++) {
        const cell = MAIN_CELLS[i];
        drawSlotFrame(ui, cell, 0x94b0c2, 0x1a1c2c);
        const lmId = MAIN_LANDMARKS[i].id;
        if (earned.includes(lmId)) drawSeal(ui, cell, lmId, 0xb13e53);
        else drawGhostSeal(ui, cell, lmId, 0x566c86);
      }
      // Bonus: vàng khi đã có, viền đứt + chữ BONUS mờ + glyph mờ khi chưa (brief §3).
      for (let i = 0; i < BONUS_LANDMARKS.length; i++) {
        const cell = BONUS_CELLS[i];
        const lmId = BONUS_LANDMARKS[i].id;
        if (bonus.includes(lmId)) {
          drawSlotFrame(ui, cell, 0xffcd75, 0x1a1c2c);
          drawSeal(ui, cell, lmId, 0xffcd75);
        } else {
          drawDashedFrame(ui, cell, 0xef7d57);
          drawLandmarkGlyph(ui, cell.x + 14, cell.y + 8, lmId, 0x94b0c2, 0.45);
          uiText(ui, 'BONUS', cell.x + 20, cell.y + 24, theme, { font: FONT_TINY, align: 'center', color: 0x566c86 });
        }
      }
      // Dải phân cách giữa lưới chính và hàng bonus.
      ui.rect(110, 167, 118, 1, 0xef7d57, 1);
      ui.rect(252, 167, 118, 1, 0xef7d57, 1);
      ui.rect(238, 165, 4, 4, 0xb13e53, 1);
      ui.px(239, 166, 0xffcd75, 1);
      ui.px(240, 167, 0xffcd75, 1);
      // Đèn lồng 2 bên lưới dấu + con dấu tròn + chữ ký (U4: lấp khoảng giấy trống).
      drawLantern(ui, 79, 100);
      drawLantern(ui, 389, 100);
      ui.rect(82, 186, 8, 2, 0xb13e53, 1);
      ui.rect(80, 188, 12, 12, 0xb13e53, 1);
      ui.rect(82, 200, 8, 2, 0xb13e53, 1);
      ui.rect(84, 190, 4, 8, 0xf4f4f4, 1);
      ui.rect(85, 192, 2, 4, 0xb13e53, 1);
      ui.rect(372, 190, 10, 1, 0x566c86, 1);
      ui.rect(382, 188, 10, 1, 0x566c86, 1);
      ui.rect(392, 190, 8, 1, 0x566c86, 1);
      uiText(ui, 'SÀI GÒN', 390, 196, theme, { font: FONT_TINY, align: 'center', color: 0x566c86 });
      uiText(ui, 'BONUS: TÂN ĐỊNH / CẦU MỐNG (KHÔNG BẮT BUỘC)', 240, 260, theme,
        { font: FONT_TINY, align: 'center', color: 0xf4f4f4 });
      // Menu trên plaque giấy (chữ mực trên giấy — đọc được trên nền tối).
      drawSgPanel(ui, MENU_PLAQUE.x, MENU_PLAQUE.y, MENU_PLAQUE.w, MENU_PLAQUE.h, theme, 'paper');
      if (menu) menu.draw(ui, MENU_X, MENU_Y, { align: 'left', width: MENU_W });
      // Confetti 24 hạt, rơi 150 tick sau khi mở.
      if (confetti && t - confettiT0 < 150) {
        const age = t - confettiT0;
        for (const p of confetti) {
          const px = Math.round(p.x + p.vx * age + Math.sin(age * 0.2 + p.ph) * 3);
          const py = Math.round(p.y + p.vy * age);
          if (py < 240) ui.rect(px, py, 3, 3, p.c, 1);
        }
      }
      drawPointer(ui, app.input.pointer, theme);
    },
    boxes() { return []; },
    inspect() {
      return {
        scene: 'certificate',
        eligible,
        locked,
        stamps: earnedMainStamps(store),
        bonus: earnedBonusStamps(store),
        certificate: store.data.progress?.certificate === true,
        fanfareNotes,
        confetti: confetti ? confetti.length : 0,
        t: Math.round(t),
        closed,
      };
    },
  };
  return scene;
}
