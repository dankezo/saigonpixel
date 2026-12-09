// @ts-check
// T9a — Giằng co với kẻ trộm: logic thuần, không UI (UI modal ở T9b).
// SPEC §6.3: trộm overlap hero -> modal giằng co, game pause; mash
// trái/phải xen kẽ +1 bước, thanh tự lùi liên tục, tốc lùi tăng theo thời
// gian, thắng sau ~4-6s mash đều; thua mất 1 stamp ngẫu nhiên (chưa có
// stamp thì chỉ mất 3-5s — ĐÃ CHỐT 2026-12-04).
//
// Số liệu CHI TIẾT (tốc lùi, bước tăng) là điểm bắt đầu playtest, chưa
// chốt: STEP 6, DECAY_START 5/s, DECAY_RAMP 2/s^2. Số đo thật bằng sim
// headless (tests/t9a.test.mjs, probe 2026-12-05, ghi vào DECISIONS.md):
//   - mash 4 lần/s -> thắng 4.50s; mash 5 lần/s -> thắng 3.00s;
//     mash 6 lần/s -> thắng 2.33s.
//   - mash 3 lần/s không thắng được (thanh lên tối đa 77.9 rồi lùi về 0).
//   - không bấm gì -> thua 3.53s.
// Verifier test tay phải thắng được: mash đều 4-5 lần/s là thắng.
import {
  createUiHits, uiText, fade, drawButton,
  FONT_UI, FONT_BOLD, scaleFont, measureText, font as pxFont,
} from '../engine/pixelcore.js';
import { SG_UI_THEME, drawSgPanel } from './ui-theme.js';

/**
 * Theme nút giằng co — T14-fix U10: cùng SG_UI_THEME nhưng font nút là
 * BOLD 2x (drawButton lấy theme.font làm font nhãn; theme gốc giữ
 * FONT_UI 1x cho các màn khác). Nhãn 'TRÁI'/'PHẢI' BOLD 2x = 50px,
 * vừa nút 110x30, đọc được ở squint 120x68. Hit-rect KHÔNG đổi.
 */
const STRUGGLE_BTN_THEME = { ...SG_UI_THEME, font: scaleFont(FONT_BOLD, 2) };

/**
 * Font số điểm + tracking. BOLD 2x, vẽ từng ký tự bằng font.draw
 * (shadow: null, tracking +4px/ký tự) thay uiText: uiText luôn vẽ shadow
 * (+2,+2 ở scale 2) đúng bằng khe glyph tự nhiên (advance 14 − mực 10
 * = 4px, shadow lấp 2px còn 2px) nên ở squint 120x68 các số dính thành
 * vệt tối; không shadow + khe 8px (2px ở squint) thì tách nhau ra.
 * '100/100' rộng 110px (đo thật bằng measureText từng ký tự), vừa tag
 * 114px với lề 2px mỗi bên; ký tự cuối luôn là '0' (mực rộng 10px).
 */
const SCORE_FONT = scaleFont(FONT_BOLD, 2);
const SCORE_TRACK = 4;
const SCORE_LAST_INK_W = 10;

/**
 * Hằng số giằng co — ĐIỂM BẮT ĐẦU playtest, chưa phải số chốt.
 * START: thanh bắt đầu ở 30/100 (kẻ trộm đang nắm được một phần).
 * WIN/LOSE: 100 = thắng (giật lại được), 0 = thua (trộm chạy mất).
 * STEP: mỗi lần bấm xen kẽ trái/phải +6.
 * DECAY_START/DECAY_RAMP: tốc lùi lúc đầu 5/s, tăng 2/s sau mỗi giây
 *   giằng co (tốc lùi tại thời điểm t là DECAY_START + DECAY_RAMP * t).
 */
export const STRUGGLE = Object.freeze({
  START: 30,
  WIN: 100,
  LOSE: 0,
  STEP: 6,
  DECAY_START: 5,
  DECAY_RAMP: 2,
});

/**
 * Một ván giằng co. Scene tạo khi trộm chạm hero, gọi press(dir) theo
 * input trái/phải, gọi update(dt) mỗi tick trong lúc modal mở (game chính
 * pause nên chỉ struggle chạy). state: 'active' | 'won' | 'lost'.
 */
export function createStruggle() {
  let value = STRUGGLE.START;
  let elapsed = 0;
  let state = 'active';
  let lastDir = null;

  return {
    get value() { return value; },
    get elapsed() { return elapsed; },
    get state() { return state; },
    get lastDir() { return lastDir; },
    /** Bấm một hướng ('left' | 'right'): chỉ bấm XEN KẼ mới +bước. */
    press(dir) {
      if (state !== 'active') return;
      if (dir !== 'left' && dir !== 'right') return;
      if (dir === lastDir) return; // bấm trùng hướng: không +bước
      lastDir = dir;
      value = Math.min(STRUGGLE.WIN, value + STRUGGLE.STEP);
      if (value >= STRUGGLE.WIN) state = 'won';
    },
    /** Một tick: thanh tự lùi (tích phân đúng tốc lùi tăng dần). */
    update(dt) {
      if (state !== 'active') return;
      const t0 = elapsed;
      elapsed += dt;
      value -= STRUGGLE.DECAY_START * dt
        + STRUGGLE.DECAY_RAMP * (t0 * dt + (dt * dt) / 2);
      if (value <= STRUGGLE.LOSE) {
        value = STRUGGLE.LOSE;
        state = 'lost';
      }
    },
  };
}

/**
 * Hình phạt khi thua giằng co (SPEC §6.3 — ĐÃ CHỐT): mất 1 stamp ngẫu
 * nhiên đã có (ghi save ngay); chưa có stamp nào thì chỉ mất 3-5s
 * (timeLost, scene dùng làm thời gian choáng/chờ). `rng` chích được để
 * test xác định (mặc định Math.random). Trả { lostStamp, timeLost }.
 * @param {any} store createGameStore() (src/save.js)
 * @param {() => number} [rng]
 */
export function applyStrugglePenalty(store, rng = Math.random) {
  const stamps = store.data.progress.stamps ?? {};
  const ids = Object.keys(stamps);
  if (ids.length > 0) {
    const idx = Math.min(ids.length - 1, Math.floor(rng() * ids.length));
    const lost = ids[idx];
    delete stamps[lost];
    store.save();
    return { lostStamp: lost, timeLost: 0 };
  }
  return { lostStamp: null, timeLost: 3 + Math.floor(rng() * 3) };
}

// ---- T9b — UI modal giằng co (presentation, KHÔNG sửa logic trên) --------
// SPEC §6.3: modal overlay, game chính pause; thanh trên đầu + hướng
// bấm + 2 nút cảm ứng mobile. Bàn phím: mũi tên trái/phải (hoặc A/D,
// preset platformer) bấm trực tiếp qua input.pressed — mỗi lần bấm là
// 1 lần mash xen kẽ (logic press() ở trên, không đổi). Cảm ứng: 2 nút
// lớn TRAI/PHAI qua createUiHits (pointer press+release = clicked).
// Modal tự chạy struggle.update(dt) vì hazards đã pause (game chính
// đứng yên); thắng/thua thì gọi hazards.resolveStruggle() 1 lần rồi
// pop — không tự phạt, không tự mở lại.
//
// UI fixup (UI-BENCHMARK.md U1-U10, UI-THEME-BRIEF.md §1): KHÔNG còn
// theme navy riêng — dùng SG_UI_THEME duy nhất (src/ui-theme.js), panel
// giấy kem drawSgPanel 'paper', tiêu đề gạch đỏ, thanh có khung gạch +
// fill lá 2 tone + vạch chia, 2 portrait pixel 24x24 đối đầu thay 2
// nhân vật mini cũ, 2 nút gạch vàng (drawButton của engine: pressed tối
// xuống + lún 1px). Chỉ đổi presentation, logic/số giằng co giữ nguyên.

/** Layout modal giằng co (frame 480x270) — nút vẽ 110x30; vùng chạm
 * 110x88 (y 93..181, vừa trong panel 45..181, chứa nút 134..164): tính
 * đúng scale nguyên (Gap 2 r1, present.js:146) — dọc 390x844 DPR 2
 * (scale 1) còn 55x44 CSS, DPR 3 (scale 2) còn 73.3x58.7 CSS, đủ ngưỡng
 * U6 ≥44x44. Số cũ 110x56 chỉ còn 55x28 / 73.3x37.3 CSS ở dọc — FAIL.
 * Vùng chạm là vùng vô hình: nới lên trên không đổi hình nút/panel. */
export const STRUGGLE_MODAL = Object.freeze({
  panel: Object.freeze({ x: 90, y: 45, w: 300, h: 136 }),
  thiefPortrait: Object.freeze({ x: 104, y: 78, w: 24, h: 24 }),
  dungPortrait: Object.freeze({ x: 352, y: 78, w: 24, h: 24 }),
  bar: Object.freeze({ x: 136, y: 86, w: 208, h: 10 }),
  // T14-fix2 U10: tag rộng hơn (114x16 thay 84x16) để số điểm vẽ được ở
  // FONT_BOLD 2x + tracking (xem SCORE_FONT: '100/100' = 110px, vừa tag
  // 114px với lề 2px mỗi bên; '66/100' = 96px). Vẫn căn giữa 240
  // (x183), vẫn sát đáy thanh (y99 - 96 = 3 ≤ 4, test t9b). Tag 183..297
  // không chạm portrait (trái kết thúc x128, phải bắt đầu x352).
  // Hit-rect KHÔNG đổi.
  scoreTag: Object.freeze({ x: 183, y: 99, w: 114, h: 16 }),
  stripTop: Object.freeze({ x: 95, y: 70, w: 290, h: 4 }),
  stripBottom: Object.freeze({ x: 95, y: 175, w: 290, h: 4 }),
  leftBtn: Object.freeze({ x: 110, y: 134, w: 110, h: 30 }),
  rightBtn: Object.freeze({ x: 260, y: 134, w: 110, h: 30 }),
  leftHit: Object.freeze({ x: 110, y: 93, w: 110, h: 88 }),
  rightHit: Object.freeze({ x: 260, y: 93, w: 110, h: 88 }),
});

/** Màu portrait — chỉ màu palette SG-DAY đã khóa + mực/da/trắng. */
export const PORTRAIT_COLORS = Object.freeze({
  K: 0x1a1c2c, S: 0xffcd75, W: 0xf4f4f4,
  B: 0x3b5dc9, b: 0x29366f, R: 0x5d275d, r: 0xb13e53,
});

/**
 * Portrait Dũng 24x24, nhìn sang TRÁI (về phía trộm).
 * K mực (tóc), S da, W trắng mắt (con ngươi K lệch trái), B/b áo xanh.
 */
export const DUNG_PORTRAIT_ROWS = Object.freeze([
  '........................',
  '......KKKKKKKKKK........',
  '....KKKKKKKKKKKKKKKK....',
  '....KKKKKKKKKKKKKKKK....',
  '....KKSSSSSSSSSSSSKK....',
  '....KSSSSSSSSSSSSSSK....',
  '....KSSSSSSSSSSSSSSK....',
  '....KSSKWSSSKWSSSSSK....',
  '....KSSSSSSSSSSSSSSK....',
  '...SSSSSSSSSSSSSSSSK....',
  '...SSSSSSSSSSSSSSSSK....',
  '....KSSSSKKKKSSSSSSK....',
  '....KSSSSSSSSSSSSSSK....',
  '......SSSSSSSSSSSS......',
  '..........SSSS..........',
  '..BBBBBBBBbbbbBBBBBBBB..',
  '..BBBBBBBBBBBBBBBBBBBB..',
  '..BBBBBBBBBBBBBBBBBbbb..',
  '..BBBBBBBBBBBBBBBBBbbb..',
  '..BBBBBBBBBBBBBBBBBbbb..',
  '..BBBBBBBBBBBBBBBBBbbb..',
  '..BBBBBBBBBBBBBBBBBbbb..',
  '..BBBBBBBBBBBBBBBBBbbb..',
  '..BBBBBBBBBBBBBBBBBbbb..',
]);

/**
 * Portrait trộm 24x24, nhìn sang PHẢI (về phía Dũng).
 * K mặt nạ đen (dải ngang mắt, mắt trắng W + con ngươi K lệch phải),
 * R/r áo đỏ sẫm (cổ + dải ngang gạch đỏ).
 */
export const THIEF_PORTRAIT_ROWS = Object.freeze([
  '........................',
  '......KKKKKKKKKK........',
  '....KKKKKKKKKKKKKKKK....',
  '....KKKKKKKKKKKKKKKK....',
  '....KKKKKKKKKKKKKKKK....',
  '....KSSSSSSSSSSSSSSK....',
  '....KSSSSSSSSSSSSSSK....',
  '....KKKKKKKKKKKKKKKK....',
  '....KKKKKKWKKKKWKKKK....',
  '....KKKKKKKKKKKKKKKK....',
  '....KSSSSSSSSSSSSSSSS...',
  '....KSSSSSSKKKKSSSSK....',
  '....KSSSSSSSSSSSSSSK....',
  '......SSSSSSSSSSSS......',
  '..........SSSS..........',
  '..RRRRRRRRrrrrRRRRRRRR..',
  '..RRRRRRRRRRRRRRRRRRRR..',
  '..rrrrrrrrrrrrrrrrrrrr..',
  '..RRRRRRRRRRRRRRRRRRRR..',
  '..RRRRRRRRRRRRRRRRRRRR..',
  '..RRRRRRRRRRRRRRRRRRRR..',
  '..RRRRRRRRRRRRRRRRRRRR..',
  '..RRRRRRRRRRRRRRRRRRRR..',
  '..RRRRRRRRRRRRRRRRRRRR..',
]);

/**
 * Vẽ portrait 24x24 từ hàng ký tự (mỗi ký tự 1px, '.' trong suốt).
 * Nền giấy 0xf4f4f4 vẽ trước để mặt nổi trên panel.
 * @param {any} ui UiBatch @param {readonly string[]} rows
 * @param {number} x @param {number} y
 */
export function paintPortrait(ui, rows, x, y) {
  ui.rect(x, y, 24, 24, 0xf4f4f4, 1);
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    let c = 0;
    while (c < row.length) {
      const ch = row[c];
      if (ch === '.' || !(ch in PORTRAIT_COLORS)) { c++; continue; }
      let e = c + 1;
      while (e < row.length && row[e] === ch) e++;
      ui.rect(x + c, y + r, e - c, 1, PORTRAIT_COLORS[ch], 1);
      c = e;
    }
  }
}

/**
 * Portrait có khung gạch 1px stepped 2 tone (sáng trên/trái, tối dưới/phải).
 * @param {any} ui UiBatch @param {readonly string[]} rows
 * @param {number} x @param {number} y
 */
export function drawPortrait(ui, rows, x, y) {
  ui.rect(x - 1, y - 1, 26, 1, 0xb13e53, 1);
  ui.rect(x - 1, y, 1, 24, 0xb13e53, 1);
  ui.rect(x - 1, y + 24, 26, 1, 0x5d275d, 1);
  ui.rect(x + 24, y, 1, 24, 0x5d275d, 1);
  paintPortrait(ui, rows, x, y);
}

/** Hướng phải bấm tiếp theo: ngược với lần bấm trước (xen kẽ mới +bước). */
export function nextStruggleDir(struggle) {
  return struggle.lastDir === 'left' ? 'right' : 'left';
}

/** Bề rộng phần đầy của thanh (px) theo value 0..100. */
export function struggleBarFill(value, w) {
  const v = Math.max(0, Math.min(100, value));
  return Math.round((v / 100) * w);
}

/**
 * Dải gạch divider 4 hàng (U4 r1): 2 hàng gạch 2px, mạch so le như
 * tường gạch đỏ Nhà thờ — hàng trên đỏ/cam, hàng dưới mận/đỏ, gạch
 * 11px + mạch giấy 1px. Chỉ màu palette SG-DAY đã khóa. Mỗi hàng
 * ~92% không-giấy nên hàng divider luôn tính là có nội dung (U4:
 * hàng ≥95% giấy mới tính trống).
 * @param {any} ui UiBatch @param {number} x @param {number} y @param {number} w
 */
export function drawBrickStrip(ui, x, y, w) {
  for (let bx = x, i = 0; bx < x + w; bx += 12, i++) {
    ui.rect(bx, y, Math.min(11, x + w - bx), 2, i % 2 === 0 ? 0xb13e53 : 0xef7d57, 1);
  }
  for (let bx = x - 6, i = 0; bx < x + w; bx += 12, i++) {
    const sx = Math.max(x, bx);
    const ex = Math.min(x + w, bx + 11);
    if (ex > sx) ui.rect(sx, y + 2, ex - sx, 2, i % 2 === 0 ? 0x5d275d : 0xb13e53, 1);
  }
}

/**
 * Modal giằng co. Scene gọi khi hazards.startStruggle() đã mở struggle.
 * @param {any} app createApp
 * @param {{ hazards: any, onDone?: (result: any) => void }} opts
 */
export function createStruggleModal(app, opts) {
  const theme = SG_UI_THEME;
  const hz = opts.hazards;
  const s = hz.struggle;
  let hits = null;
  let closed = false;

  function press(dir) {
    if (s.state === 'active') s.press(dir);
  }

  const scene = {
    modal: true,
    transparent: true,
    camera: { x: 0, y: 0 },
    enter() {
      hits = createUiHits({ theme, keys: false });
      // Vùng chạm rộng hơn nút vẽ (U6: đủ 44x44 CSS px ở 390px).
      hits.add('left', STRUGGLE_MODAL.leftHit.x, STRUGGLE_MODAL.leftHit.y,
        STRUGGLE_MODAL.leftHit.w, STRUGGLE_MODAL.leftHit.h);
      hits.add('right', STRUGGLE_MODAL.rightHit.x, STRUGGLE_MODAL.rightHit.y,
        STRUGGLE_MODAL.rightHit.w, STRUGGLE_MODAL.rightHit.h);
      closed = false;
    },
    update(dt) {
      if (closed) return;
      const input = app.input;
      // Bàn phím: trái/phải (mũi tên hoặc A/D) — mỗi lần nhấn là 1 mash.
      if (input && input.has && input.has('left') && input.pressed('left')) press('left');
      if (input && input.has && input.has('right') && input.pressed('right')) press('right');
      // Cảm ứng/chuột: 2 nút lớn TRAI/PHAI.
      const clicked = hits ? hits.update(input) : null;
      if (clicked === 'left') press('left');
      else if (clicked === 'right') press('right');
      // Thanh tự lùi (game chính pause nên modal tự chạy logic giằng co).
      s.update(dt);
      if (s.state !== 'active') {
        closed = true;
        const result = hz.resolveStruggle();
        if (opts.onDone) opts.onDone(result);
        app.pop();
      }
    },
    render() { /* trong suốt: scene dưới tự render */ },
    drawUi(ui) {
      const P = STRUGGLE_MODAL.panel;
      const B = STRUGGLE_MODAL.bar;
      fade(ui, 0.5, 0x000000, 480, 270);
      drawSgPanel(ui, P.x, P.y, P.w, P.h, theme, 'paper');
      // U10: tiêu đề cỡ title 2x (như title.js) để squint 120x68 vẫn
      // thấy khối tiêu đề; y 52..66, không chạm strip (y 70).
      uiText(ui, 'GIẰNG CO!', 240, 52, theme,
        { font: scaleFont(FONT_BOLD, 2), align: 'center', color: theme.textHi });
      // U4 r1: dải gạch dưới tiêu đề — lấp khoảng trống tiêu đề ->
      // portrait (cũ 11 hàng trống y68-78), đối xứng với dải đáy.
      drawBrickStrip(ui, STRUGGLE_MODAL.stripTop.x, STRUGGLE_MODAL.stripTop.y,
        STRUGGLE_MODAL.stripTop.w);
      // Hai portrait đối đầu: trộm (trái, nhìn phải) vs Dũng (phải,
      // nhìn trái) — thanh giằng co nằm giữa hai người.
      drawPortrait(ui, THIEF_PORTRAIT_ROWS,
        STRUGGLE_MODAL.thiefPortrait.x, STRUGGLE_MODAL.thiefPortrait.y);
      drawPortrait(ui, DUNG_PORTRAIT_ROWS,
        STRUGGLE_MODAL.dungPortrait.x, STRUGGLE_MODAL.dungPortrait.y);
      // Thanh giằng co: khung gạch stepped 2 tone + track đá + fill lá
      // 2 tone (barFrom/barTo của theme) + vạch chia 25/50/75.
      ui.rect(B.x - 1, B.y - 1, B.w + 2, 1, 0xb13e53, 1);
      ui.rect(B.x - 1, B.y, 1, B.h, 0xb13e53, 1);
      ui.rect(B.x - 1, B.y + B.h, B.w + 2, 1, 0x5d275d, 1);
      ui.rect(B.x + B.w, B.y, 1, B.h, 0x5d275d, 1);
      ui.rect(B.x, B.y, B.w, B.h, 0x94b0c2, 1);
      const fill = struggleBarFill(s.value, B.w);
      if (fill > 0) {
        ui.rect(B.x, B.y, fill, B.h, theme.barFrom, 1);
        ui.rect(B.x, B.y, fill, 2, theme.barTo, 1);
      }
      for (const f of [0.25, 0.5, 0.75]) {
        ui.rect(B.x + Math.round(B.w * f), B.y, 1, B.h, 0x5d275d, 1);
      }
      // U4 r1: số điểm trên tag vàng có khung mận, sát đáy thanh.
      // T14-fix2 U10: số ở FONT_BOLD 2x + tracking, vẽ từng ký tự bằng
      // font.draw (shadow: null) thay uiText — xem SCORE_FONT: uiText
      // luôn vẽ shadow (+2,+2) lấp khe glyph nên ở squint 120x68 các số
      // dính thành vệt tối, không phân biệt được 66/72/78; không shadow
      // + khe 8px (2px ở squint) thì tách nhau, đọc được thành chữ.
      const T = STRUGGLE_MODAL.scoreTag;
      ui.rect(T.x, T.y, T.w, T.h, 0xffcd75, 1);
      ui.rect(T.x, T.y, T.w, 1, 0x5d275d, 1);
      ui.rect(T.x, T.y + T.h - 1, T.w, 1, 0x5d275d, 1);
      ui.rect(T.x, T.y, 1, T.h, 0x5d275d, 1);
      ui.rect(T.x + T.w - 1, T.y, 1, T.h, 0x5d275d, 1);
      const score = `${Math.round(s.value)}/100`;
      const scoreAdvs = [...score].map(
        (ch) => measureText(ch, SCORE_FONT) + SCORE_FONT.scale + SCORE_TRACK);
      const scoreSpan = scoreAdvs.reduce((a, b) => a + b, 0)
        - (scoreAdvs[scoreAdvs.length - 1] - SCORE_LAST_INK_W);
      let scoreX = 240 - scoreSpan / 2;
      for (let i = 0; i < score.length; i++) {
        pxFont.draw(ui, score[i], scoreX, T.y + 1,
          { font: SCORE_FONT, color: theme.text, shadow: null });
        scoreX += scoreAdvs[i];
      }
      // Hướng bấm tiếp theo (xen kẽ mới +bước) — T14-fix U10: MỘT dòng
      // BOLD 2x 'XEN KẼ: BẤM TRÁI/PHẢI' thay 2 dòng 1x/TINY (dòng cũ
      // 'BẤM TRÁI / PHẢI XEN KẼ' trùng ý với dòng hướng nên gộp vào đây).
      const next = nextStruggleDir(s);
      uiText(ui, next === 'left' ? '< XEN KẼ: BẤM TRÁI' : 'XEN KẼ: BẤM PHẢI >', 240, 116, theme,
        { font: scaleFont(FONT_BOLD, 2), align: 'center', color: theme.textHi });
      if (hits) {
        drawButton(ui, STRUGGLE_MODAL.leftBtn.x, STRUGGLE_MODAL.leftBtn.y,
          STRUGGLE_MODAL.leftBtn.w, STRUGGLE_MODAL.leftBtn.h,
          'TRÁI', hits.state('left'), STRUGGLE_BTN_THEME);
        drawButton(ui, STRUGGLE_MODAL.rightBtn.x, STRUGGLE_MODAL.rightBtn.y,
          STRUGGLE_MODAL.rightBtn.w, STRUGGLE_MODAL.rightBtn.h,
          'PHẢI', hits.state('right'), STRUGGLE_BTN_THEME);
      }
      // T14-fix U10: dòng kết quả gọn chữ + BOLD 2x ('THẮNG GIỮ - THUA
      // MẤT' = 270px). KHÔNG đặt trong panel: hàng y165..179 trong panel
      // bị kẹp giữa nút (lip y164) và khung đáy (y180) nên ở squint
      // 120x68 nét mực dày dính thành dải tối, không đọc được thành chữ
      // (tự kiểm vòng 1). Đặt dưới panel, chữ trắng trên nền tối đã làm
      // mờ (như footer title trắng trên đường — đọc được ở squint).
      uiText(ui, 'THẮNG GIỮ - THUA MẤT', 240, 190, theme,
        { font: scaleFont(FONT_BOLD, 2), align: 'center', color: 0xf4f4f4 });
      // U4 r1: dải gạch đáy — lấp khoảng trống nút -> đáy panel.
      drawBrickStrip(ui, STRUGGLE_MODAL.stripBottom.x, STRUGGLE_MODAL.stripBottom.y,
        STRUGGLE_MODAL.stripBottom.w);
    },
    boxes() { return []; },
    inspect() {
      return {
        modal: 'struggle', value: Math.round(s.value),
        state: s.state, lastDir: s.lastDir, nextDir: nextStruggleDir(s),
        buttons: ['left', 'right'],
      };
    },
  };
  return scene;
}
