// @ts-check
// T9a — Xe cúp: state machine READY -> RIDE (20s) -> COOLDOWN (60s).
// SPEC §6.4 (số đã chốt): hồi mỗi 1 phút, chạy được 20 giây, chạy trên
// mặt đất, tông được kẻ thù (xe máy/chó/trộm), nhanh hơn chút (x1.3),
// KHÔNG tông được ô tô (đâm vào thì ngất).
//
// Cúp là FEEL PATCH trên createPlatformer (framework.md §10.5: mode switch
// đổi feel tại chỗ, không controller thứ hai): applyFeel/removeFeel dùng
// Object.assign(hero.feel, PLATFORMER_FEEL, CUB_FEEL_PATCH) như mẫu
// setMode của framework. Patch chỉ đổi tốc chạy (RUN_MAX 120 -> 156).
//
// CÂU HỎI MỞ — SPEC §14 câu 5 (xe cúp có nhảy được không) CHƯA CHỐT:
// patch KHÔNG đặt JUMP_SPEED (giữ nguyên như đi bộ) vì task này không tự
// chốt; nếu câu 5 chốt "cúp không nhảy" thì patch sẽ tắt nhảy (hoặc đổi
// feel khác) và kẹt trước hố/thềm cao cũng để ngỏ theo câu 5. Ghi rõ ở
// DECISIONS.md, không claim đã quyết.
import { PLATFORMER_FEEL } from '../engine/pixelcore.js';

/**
 * Hằng số cúp — SPEC §6.4 (đã chốt): hồi 60s, chạy 20s, tốc x1.3.
 * RUN_MAX: 120 x 1.3 = 156 px/s (số đo thật, tests/t9a.test.mjs).
 */
export const CUB = Object.freeze({
  RECHARGE_S: 60,
  RIDE_S: 20,
  SPEED_MULT: 1.3,
  RUN_MAX: Math.round(PLATFORMER_FEEL.RUN_MAX * 1.3),
});

/**
 * Feel patch của cúp — CHỈ đổi tốc chạy. Không có JUMP_SPEED (câu 5
 * chưa chốt, xem đầu file). applyFeel bắt đầu từ PLATFORMER_FEEL như
 * mẫu setMode của framework để key mode trước không rò sang mode sau.
 */
export const CUB_FEEL_PATCH = Object.freeze({ RUN_MAX: CUB.RUN_MAX });

/**
 * Kết quả khi cúp đang chạy đâm vào một thứ: 'ram' = tông bay được
 * (xe máy/chó/trộm), 'crash' = không tông được, đâm vào thì ngất (ô tô),
 * null = không phải enemy (không làm gì).
 * @param {string} kind 'bike' | 'car' | 'dog' | 'thief' | ...
 */
export function ramResult(kind) {
  if (kind === 'bike' || kind === 'dog' || kind === 'thief') return 'ram';
  if (kind === 'car') return 'crash';
  return null;
}

/**
 * State machine cúp. Bắt đầu ở READY (có xe ngay từ đầu game — chưa có
 * quyết định nào khác; nếu design muốn cúp phải hồi 60s ngay từ đầu thì
 * đổi state khởi đầu ở task sau, không tự chốt ở đây).
 * timeLeft: giây còn lại của phase hiện tại (0 khi READY).
 */
export function createCub() {
  let state = 'ready';
  let rideT = 0;
  let cooldownT = 0;
  // Tổng 3600 lần dt=1/60 thiếu ~1e-13 so với 60s đúng (float) — hết giờ
  // phải chuyển phase dù còn dư epsilon, không kẹt ở COOLDOWN.
  const EPS = 1e-9;

  return {
    get state() { return state; },
    get rideT() { return rideT; },
    get cooldownT() { return cooldownT; },
    get canRide() { return state === 'ready'; },
    get timeLeft() {
      if (state === 'ride') return rideT;
      if (state === 'cooldown') return cooldownT;
      return 0;
    },
    /** Lên xe: chỉ được khi READY. Trả false khi đang RIDE/COOLDOWN. */
    startRide() {
      if (state !== 'ready') return false;
      state = 'ride';
      rideT = CUB.RIDE_S;
      return true;
    },
    /** Một tick: hết 20s RIDE -> COOLDOWN 60s -> READY. */
    update(dt) {
      if (state === 'ride') {
        rideT -= dt;
        if (rideT <= EPS) {
          rideT = 0;
          state = 'cooldown';
          cooldownT = CUB.RECHARGE_S;
        }
      } else if (state === 'cooldown') {
        cooldownT -= dt;
        if (cooldownT <= EPS) {
          cooldownT = 0;
          state = 'ready';
        }
      }
    },
    /** Bật feel cúp lên hero (đổi tại chỗ, không controller thứ hai). */
    applyFeel(hero) {
      Object.assign(hero.feel, PLATFORMER_FEEL, CUB_FEEL_PATCH);
    },
    /** Xuống xe: trả feel hero về mặc định. */
    removeFeel(hero) {
      Object.assign(hero.feel, PLATFORMER_FEEL);
    },
  };
}
