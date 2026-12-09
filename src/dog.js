// @ts-check
// T9a — Chó: figure createQuadruped + AI đuổi trên mặt đất.
// SPEC §6.2: chó chạy trên mặt đất đuổi theo hero trong 80px, tốc 0.9x tốc
// chạy hero, cắn khi overlap -> ngất. Có thể nhảy qua chó hoặc nhảy lên
// thềm cao để tránh.
//
// GIẢ ĐỊNH THIẾT KẾ TẠM (SPEC §14 câu 4 CHƯA CHỐT — chó có nhảy theo hero
// không): chó CHỈ chạy mặt đất, không nhảy; nhảy lên thềm cao là tránh
// được. Đây là giả định tạm, KHÔNG phải quyết định đã chốt; nếu câu 4
// chốt "chó nhảy theo" thì dog.js phải thêm nhảy (feel riêng / bám theo
// platformer) ở task sau.
//
// Figure: createQuadruped L=22, coat BRICK (nâu đỏ, ramp có sẵn, không
// thêm ramp mới), belly STUCCO, dark HAIR. Vẽ figure (pose walk/stand,
// draw) thuộc T9b; ở đây chỉ dựng figure + AI + body va chạm.
// Body va chạm 20x12 (nhỏ hơn figure ~30px, như hero body 8x16 nhỏ hơn
// figure 30px ở T4).
import { createQuadruped, boxesOverlap } from '../engine/pixelcore.js';
import { BRICK, STUCCO, HAIR, INK } from './palette-spec.js';
import { FEEL } from './platformer.js';

/**
 * Hằng số chó — ĐIỂM BẮT ĐẦU playtest, chưa phải số chốt.
 * CHASE_RADIUS: 80px (SPEC §6.2). SPEED_MULT: 0.9x tốc chạy hero.
 */
export const DOG = Object.freeze({
  CHASE_RADIUS: 80,
  SPEED_MULT: 0.9,
  BODY_W: 20,
  BODY_H: 12,
  /** Chiều dài figure createQuadruped (px). */
  L: 22,
});

/**
 * Một con chó đứng trên mặt đất (feet = groundY, không bao giờ rời đất).
 * @param {{ x: number, groundY: number, heroSpeed?: number,
 *   minX?: number, maxX?: number,
 *   onEvent?: (type: string, payload: any) => void }} opts
 */
export function createDog(opts) {
  const heroSpeed = opts.heroSpeed ?? FEEL.RUN_MAX;
  const speed = DOG.SPEED_MULT * heroSpeed;
  const minX = opts.minX ?? 0;
  const maxX = opts.maxX ?? Infinity;
  const body = {
    x: Math.round(opts.x),
    y: opts.groundY - DOG.BODY_H,
    w: DOG.BODY_W,
    h: DOG.BODY_H,
  };
  const fig = createQuadruped({
    L: DOG.L, coat: BRICK, belly: STUCCO, dark: HAIR, outline: INK,
  });
  let onEvent = opts.onEvent ?? (() => {});
  let state = 'idle';
  let dir = -1;
  let biting = false;

  const dog = {
    body,
    fig,
    speed,
    get x() { return body.x; },
    get y() { return body.y; },
    get state() { return state; },
    get dir() { return dir; },
    get onEvent() { return onEvent; },
    set onEvent(fn) { onEvent = fn ?? (() => {}); },
    box() { return { x: body.x, y: body.y, w: body.w, h: body.h }; },
    /**
     * Một tick: hero trong bán kính 80px (khoảng cách Euclid giữa 2 tâm
     * body) thì đuổi theo chiều ngang với 0.9x tốc hero; ngoài thì đứng
     * yên. Chó KHÔNG rời mặt đất (giả định tạm, câu 4 chưa chốt). Cắn
     * khi overlap — event 'bite' chỉ bắn 1 lần lúc bắt đầu chồng nhau
     * (edge-triggered, không spam mỗi tick).
     * @param {number} dt @param {{ x: number, y: number, w: number, h: number }} heroBody
     */
    update(dt, heroBody) {
      const cx = body.x + body.w / 2;
      const cy = body.y + body.h / 2;
      const hx = heroBody.x + heroBody.w / 2;
      const hy = heroBody.y + heroBody.h / 2;
      const dx = hx - cx;
      const dy = hy - cy;
      const dist = Math.hypot(dx, dy);
      if (dist <= DOG.CHASE_RADIUS) {
        state = 'chase';
        fig.pose.mode = 'walk';
        if (dx !== 0) dir = Math.sign(dx);
        fig.pose.turn = dir;
        const moved = dir * speed * dt;
        body.x = Math.max(minX, Math.min(maxX - body.w, body.x + moved));
        fig.pose.stride += Math.abs(moved) * 0.12;
      } else {
        state = 'idle';
        fig.pose.mode = 'stand';
      }
      // Chân chó luôn ở mặt đất (không nhảy theo hero — giả định tạm).
      body.y = opts.groundY - DOG.BODY_H;
      const overlap = boxesOverlap(this.box(), heroBody);
      if (overlap && !biting) {
        biting = true;
        onEvent('bite', { x: body.x, y: body.y });
      } else if (!overlap) {
        biting = false;
      }
    },
  };
  return dog;
}
