// @ts-check
// T3p — Platformer controller side-view trên createPlatformer CÓ SẴN của
// pixelcore (framework.md §10.5). KHÔNG viết lại vật lý: trọng lực, nhảy,
// thềm one-way, dốc, wall slide/jump, bơi đều là feel keys của engine.
// File này chỉ là wiring + tuning surface:
//   - FEEL: bản sao PLATFORMER_FEEL mặc định — điểm bắt đầu playtest, số
//     CHƯA CHỐT (SPEC §12, ARCH §2.1). Mọi số đo thật ghi vào DECISIONS.md.
//   - createPlatformerHero: pause (Esc/P), phát hiện cổng qua tilemap.exitAt,
//     box()/reset()/place(), expose body/feel/vx/vy/grounded/anim cho createPilot.
//   - createPlatformerCamera: bọc createCamera — follow hero ngang + dọc,
//     dead zone giữa frame, look-ahead ngang, clamp mép level, shake khi bị tông.
//   - GATE_FADE {out:11, hold:2, in:14}: fade chuyển level, scene gọi
//     app.switchTo(level kế, ..., GATE_FADE) khi onExit chạy.
// Chỉ dùng những gì SPEC yêu cầu: chạy, nhảy, thềm one-way, rơi hố.
// Dốc / wall slide / wall jump / thang / bơi là khả năng engine có sẵn,
// CHƯA CHỐT, không tự thêm vào gameplay (ARCH §2.1).
import {
  createCamera, createPlatformer, createPilot, lintRoute, jumpArc,
  PLATFORMER_FEEL,
} from '../engine/pixelcore.js';

// Re-export để scene/test sau dùng chung một điểm import.
export { createPilot, lintRoute, jumpArc };

/** Feel mặc định của engine — điểm bắt đầu playtest (apex 43px tại tick 19,
 *  lands 80px, framework.md §10.5). CHƯA CHỐT: số cuối playtest quyết. */
export const FEEL = { ...PLATFORMER_FEEL };
/** Fade chuyển level: out 11 + hold 2 + in 14 ticks (như T3, ARCH §1.3). */
export const GATE_FADE = Object.freeze({ out: 11, hold: 2, in: 14 });
/** Body va chạm của hero (PLATFORMER_FEEL: 1x2 tile). */
export const BODY_W = PLATFORMER_FEEL.BODY_W;
export const BODY_H = PLATFORMER_FEEL.BODY_H;

/**
 * Hero platformer trên một MoverWorld có sẵn.
 * @param {ReturnType<typeof import('../engine/pixelcore.js').createMoverWorld>} world
 * @param {{ x: number, y: number, feel?: Partial<typeof PLATFORMER_FEEL>,
 *   onExit?: (exit: any, hero: any) => void,
 *   onEvent?: (type: string, payload: any) => void }} opts
 */
export function createPlatformerHero(world, opts) {
  const F = { ...PLATFORMER_FEEL, ...(opts.feel ?? {}) };
  const spawn = { x: Math.round(opts.x), y: Math.round(opts.y) };
  const pl = createPlatformer(world, spawn.x, spawn.y, {
    feel: F,
    onEvent: opts.onEvent ?? (() => {}),
  });
  const body = pl.body;
  let paused = false;
  let exited = null;

  const hero = {
    body,
    feel: pl.feel,
    anim: pl.anim,
    get x() { return body.x; },
    get y() { return body.y; },
    get vx() { return pl.vx; },
    get vy() { return pl.vy; },
    get facing() { return pl.facing; },
    get grounded() { return pl.grounded; },
    get climbing() { return pl.climbing; },
    get sliding() { return pl.sliding; },
    get wallSliding() { return pl.wallSliding; },
    get swimming() { return pl.swimming; },
    get paused() { return paused; },
    /** Exit đã đi qua (tilemap.exitAt), null khi chưa qua cổng nào. */
    get exited() { return exited; },
    box() { return { x: body.x, y: body.y, w: body.w, h: body.h }; },
    place(nx, ny) { pl.place(nx, ny); exited = null; },
    reset(x, y) {
      pl.place(x ?? spawn.x, y ?? spawn.y);
      paused = false;
      exited = null;
    },
    /**
     * Một tick cố định (dt = 1/60). Input là app.input (preset platformer:
     * Z/Space/K nhảy, X tấn công, E tương tác, Esc/P pause) hoặc
     * createVirtualInput / pilot.input cùng actions. Scene gọi
     * world.update(dt) TRƯỚC hero.update(dt, input) mỗi tick.
     */
    update(dt, input) {
      // Đọc action an toàn: createVirtualInput throw khi action không có
      // trong danh sách của nó (createInput thì trả false). Guard bằng has().
      const can = (a) => !input.has || input.has(a);
      if (can('pause') && input.pressed && input.pressed('pause')) {
        paused = !paused;
        pl.vx = 0;
        pl.vy = 0;
        return;
      }
      if (paused) return;
      pl.update(dt, input);
      if (!exited) {
        const ex = world.tilemap.exitAt(body.x, body.y, body.w, body.h);
        if (ex) {
          exited = ex;
          if (opts.onExit) opts.onExit(ex, hero);
        }
      }
    },
  };
  return hero;
}

/** Target cho createCamera: body + vận tốc + onGround của hero. */
function camTarget(hero) {
  const b = hero.body;
  return {
    x: b.x, y: b.y, w: b.w, h: b.h,
    vx: hero.vx, vy: hero.vy, onGround: hero.grounded,
  };
}

/**
 * Camera follow bọc createCamera (ARCH §1.4): follow hero ngang + dọc,
 * dead zone ở giữa frame, look-ahead ngang theo hướng chạy, clamp mép level,
 * shake nhẹ khi bị tông (addTrauma, trauma từ createFeel).
 * @param {number} viewW @param {number} viewH @param {number} sceneW @param {number} sceneH
 */
export function createPlatformerCamera(viewW, viewH, sceneW, sceneH) {
  const cam = createCamera({ viewW, viewH });
  cam.setScene({ pxW: sceneW, pxH: sceneH });
  return {
    cam,
    snap(hero) { cam.snap(camTarget(hero)); },
    update(dt, hero) { cam.update(dt, camTarget(hero)); },
    /** Shake khi bị tông: hit 0.15, kill 0.3, hurt 0.5 (camera.js). */
    addTrauma(amount) { cam.addTrauma(amount); },
  };
}
