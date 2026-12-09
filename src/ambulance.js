// @ts-check
// T9a — Ngất: ngất -> fade -> cấp cứu (còi synth 1-2s) -> respawn
// checkpoint, giữ nguyên stamp/món/album (SPEC §6.5).
// Respawn dùng checkpointSpawn của T6 (src/triggers.js): trả {x, y, layer}
// top-left của body — KỂ CẢ checkpoint trên thềm (layer 1+, ARCH §3).
// Quy tắc "checkpoint gần nhất" khi checkpoint ở tầng khác CHƯA CHỐT
// (SPEC §14 câu 10) — ở đây chỉ đọc đúng checkpoint đã lưu, không tự
// chốt quy tắc.
//
// Hậu quả rơi xuống hố/vực/sông CHƯA CHỐT (SPEC §14 câu 6): task này CHỈ
// code ngất do xe/chó; nhánh rơi chỉ code sau khi câu 6 chốt, không tự
// code ở đây. Màn cấp cứu (fade đen + xe cấp cứu + còi) vẽ ở T9b; ở đây
// chỉ có phase + timing + event 'siren'/'respawn' để scene phát còi synth
// và vẽ màn.
import { checkpointSpawn } from './triggers.js';
import { fade, uiText, FONT_UI, FONT_TINY, FONT_BOLD } from '../engine/pixelcore.js';
import { paintAmbulance } from '../recipes/hazards.js';

/**
 * Hằng số ngất — SPEC §6.5: fade rồi còi synth 1-2s. FADE_S 0.5s +
 * SIREN_S 1.5s = tổng ~2.0s (số đo thật, tests/t9a.test.mjs).
 */
export const FAINT = Object.freeze({
  FADE_S: 0.5,
  SIREN_S: 1.5,
});

/**
 * Một lần ngất. Scene gọi start(cause) khi hero bị xe tông/chó cắn,
 * gọi update(dt) mỗi tick trong lúc ngất (game chính pause), rồi lấy
 * respawnPoint() để hero.place(x, y) khi phase === 'done'.
 * phase: 'idle' | 'fade' | 'siren' | 'done'. cause: 'car' | 'bike' | 'dog'.
 * @param {{ store: any, sceneId: string,
 *   fallback: { x: number, y: number, layer?: number },
 *   onEvent?: (type: string, payload: any) => void }} opts
 */
export function createFaint(opts) {
  const emit = opts.onEvent ?? (() => {});
  let phase = 'idle';
  let cause = null;
  let t = 0;
  let sirenFired = false;

  /** Điểm respawn: checkpoint đã lưu của scene, không có thì fallback. */
  function respawnPoint() {
    return checkpointSpawn(opts.store, opts.sceneId, opts.fallback);
  }

  return {
    get phase() { return phase; },
    get cause() { return cause; },
    respawnPoint,
    /** Bắt đầu ngất. Trả false nếu đang ngất dở (không ngất chồng). */
    start(c) {
      if (phase !== 'idle') return false;
      cause = c;
      phase = 'fade';
      t = 0;
      sirenFired = false;
      return true;
    },
    /** Một tick: fade 0.5s -> siren 1.5s (bắn event 'siren' 1 lần để
     *  scene phát còi synth) -> done (bắn event 'respawn'). */
    update(dt) {
      if (phase === 'idle' || phase === 'done') return;
      t += dt;
      if (phase === 'fade' && t >= FAINT.FADE_S) {
        phase = 'siren';
        t = 0;
        if (!sirenFired) {
          sirenFired = true;
          emit('siren', { cause, seconds: FAINT.SIREN_S });
        }
      } else if (phase === 'siren' && t >= FAINT.SIREN_S) {
        phase = 'done';
        emit('respawn', { cause, point: respawnPoint() });
      }
    },
  };
}

// ---- T9b — Màn cấp cứu (presentation, KHÔNG sửa logic ngất trên) --------
// SPEC §6.5: fade đen + xe cấp cứu đơn giản + còi; luôn về checkpoint,
// không kẹt. Scene này chỉ VẼ theo phase của createFaint (fade 0.5s ->
// siren 1.5s -> done, tổng 2.03s đo thật ở T9a) và gọi onRespawn(point)
// đúng 1 lần khi phase 'done'. Watchdog 5s: nếu phase kẹt ở fade/siren
// quá 5s (logic không bao giờ kẹt theo test T9a, nhưng màn hình không
// được đứng hình) thì vẫn respawn về checkpoint và đóng màn — đây là
// an toàn phía presentation, không đổi luật ngất.
/** Đèn ưu tiên đổi màu theo tick: 10 tick đỏ, 10 tick xanh (còi nhấp nháy). */
export function ambulanceFlashColor(tick) {
  return Math.floor(tick / 10) % 2 === 0 ? 'red' : 'blue';
}

const CAUSE_TEXT = { car: 'BỊ Ô TÔ TÔNG', bike: 'BỊ XE MÁY TÔNG', dog: 'BỊ CHÓ CẮN' };

/**
 * Màn cấp cứu (modal overlay trong suốt, scene dưới vẫn render lúc fade).
 * @param {any} app createApp
 * @param {any} faint createFaint() đã start(cause)
 * @param {{ onRespawn?: (point: any) => void, onDone?: () => void }} [opts]
 */
export function createAmbulanceScene(app, faint, opts = {}) {
  let t = 0;
  let lastPhase = faint.phase;
  let phaseT0 = 0;
  let startT = -1;
  let respawned = false;
  let closed = false;

  function close() {
    if (closed) return;
    closed = true;
    if (opts.onDone) opts.onDone();
    app.pop();
  }

  function doRespawn() {
    if (respawned) return;
    respawned = true;
    if (opts.onRespawn) opts.onRespawn(faint.respawnPoint());
  }

  const scene = {
    modal: true,
    transparent: true,
    camera: { x: 0, y: 0 },
    enter() {
      t = 0; lastPhase = faint.phase; phaseT0 = 0;
      startT = faint.phase === 'idle' ? -1 : 0;
      respawned = false; closed = false;
    },
    update(dt) {
      if (closed) return;
      t += dt * 60;
      if (faint.phase !== lastPhase) {
        lastPhase = faint.phase;
        phaseT0 = t;
        if (startT < 0 && faint.phase !== 'idle') startT = t;
      }
      if (faint.phase === 'done') {
        doRespawn();
        close();
        return;
      }
      // Watchdog 5s (300 tick): phase kẹt thì vẫn về checkpoint, không kẹt màn.
      if (startT >= 0 && t - startT > 300) {
        doRespawn();
        close();
      }
    },
    render() { /* trong suốt: scene dưới tự render */ },
    drawUi(ui) {
      const phase = faint.phase;
      const alpha = phase === 'idle' ? 0
        : phase === 'fade' ? Math.min(1, (t - phaseT0) / 30)
        : 1;
      fade(ui, alpha, 0x000000, 480, 270);
      if (phase === 'fade') {
        uiText(ui, 'NGẤT...', 240, 130, undefined,
          { font: FONT_UI, align: 'center', color: 0xf4f4f4 });
        return;
      }
      if (phase !== 'siren' && phase !== 'done') return;
      // Xe cấp cứu 2x giữa màn + đèn ưu tiên nhấp nháy theo tick.
      const flash = ambulanceFlashColor(Math.floor(t));
      const R = (lx, ly, lw, lh, c) => ui.rect(196 + lx * 2, 140 + ly * 2, lw * 2, lh * 2, c, 1);
      paintAmbulance(R, 0, 0, 1, flash);
      uiText(ui, 'XE CẤP CỨU', 240, 112, undefined,
        { font: FONT_BOLD, align: 'center', color: 0xffcd75 });
      uiText(ui, CAUSE_TEXT[faint.cause] ?? 'BỊ NẠN', 240, 192, undefined,
        { font: FONT_UI, align: 'center', color: 0xf4f4f4 });
      uiText(ui, 'ĐANG ĐƯA VỀ CHECKPOINT...', 240, 208, undefined,
        { font: FONT_TINY, align: 'center', color: 0x94b0c2 });
    },
    boxes() { return []; },
    inspect() {
      return {
        screen: 'ambulance', phase: faint.phase, cause: faint.cause,
        respawned, t: Math.round(t),
        flash: ambulanceFlashColor(Math.floor(t)),
      };
    },
  };
  return scene;
}
