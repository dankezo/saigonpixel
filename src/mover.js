// @ts-check
// T3 — Top-down mover + camera + input (tự viết; pixelcore KHÔNG có sẵn
// controller top-down: createPlatformer là side-view có trọng lực/nhảy,
// framework.md §10.5, ARCH §0.1).
//
// Nền: createTilemap (parseGrid, tile 8px) + createMoverWorld (Actor AABB,
// moveX/moveY 1px/tick, không xuyên) + createCamera (follow, dead zone,
// look-ahead, clamp). Không sửa engine/.
//
// Luật va chạm top-down:
//   - Di chuyển tách trục X rồi Y: chéo dọc tường thì trượt theo tường,
//     chéo vào góc lõm thì dừng sạch cả 2 trục, bấm ngược thoát được.
//   - Actor.stepUp/stepDown = 0, stickDown = false: không "bước lên" bậc
//     1px kiểu platformer; ignoreOneWay = true: one-way top không chặn
//     đi dọc trong top-down.
//   - Tốc độ chéo chuẩn hoá (1/√2 mỗi trục) nên chéo không nhanh hơn thẳng.
// Input preset topdown (main.js đăng ký thêm extraActions run/restart):
//   arrows/WASD di chuyển, Space/Z chính, X phụ, E tương tác, R restart,
//   Shift chạy nhanh x1.5, Esc pause.
import {
  createCamera, createMoverWorld, createTilemap, parseGrid,
} from '../engine/pixelcore.js';

/** Tốc độ đi bộ, px/s — giữa khoảng thử 60-90 (ARCH §2.1), chốt bằng sim T3. */
export const WALK_SPEED = 75;
/** Hệ số chạy nhanh (Shift). */
export const RUN_MULT = 1.5;
/** Body va chạm của hero (nhỏ hơn figure 28-30px của T4): footprint top-down. */
export const BODY_W = 12;
export const BODY_H = 16;

/** 8 hướng mặt (S/N/E/W + chéo), giữ hướng cuối khi đứng yên. */
const DIR8 = (ax, ay) => {
  if (ax === 0 && ay === 0) return null;
  if (ax === 0) return ay < 0 ? 'N' : 'S';
  if (ay === 0) return ax > 0 ? 'E' : 'W';
  return (ay < 0 ? 'N' : 'S') + (ax > 0 ? 'E' : 'W');
};

/**
 * Controller top-down trên một MoverWorld có sẵn.
 * @param {ReturnType<typeof createMoverWorld>} world
 * @param {{ x: number, y: number, w?: number, h?: number, walkSpeed?: number,
 *   onExit?: (exit: any, mover: any) => void }} opts
 */
export function createTopDownMover(world, opts) {
  const w = opts.w ?? BODY_W;
  const h = opts.h ?? BODY_H;
  const walkSpeed = opts.walkSpeed ?? WALK_SPEED;
  const spawn = { x: Math.round(opts.x), y: Math.round(opts.y) };
  const body = world.addActor(spawn.x, spawn.y, w, h);
  // Top-down thuần: không bước bậc, không dính dốc, one-way không chặn.
  body.stepUp = 0;
  body.stepDown = 0;
  body.stickDown = false;
  body.ignoreOneWay = true;

  const mover = {
    body,
    get x() { return body.x; },
    get y() { return body.y; },
    get w() { return w; },
    get h() { return h; },
    walkSpeed,
    runSpeed: walkSpeed * RUN_MULT,
    /** px/s ở tick vừa rồi (0 khi đứng yên). */
    vx: 0,
    vy: 0,
    /** Tốc độ đang chạy (0 khi đứng yên), px/s. */
    speed: 0,
    dir: 'S',
    moving: false,
    paused: false,
    /** Exit đã đi qua (tilemap.exitAt), null khi chưa qua cổng nào. */
    exited: null,
    /** Tick vừa rồi có bị chặn theo trục X / Y không. */
    blockedX: false,
    blockedY: false,
    box() { return { x: body.x, y: body.y, w, h }; },
    reset(x, y) {
      body.x = Math.round(x ?? spawn.x);
      body.y = Math.round(y ?? spawn.y);
      body.rx = 0;
      body.ry = 0;
      mover.vx = 0;
      mover.vy = 0;
      mover.speed = 0;
      mover.moving = false;
      mover.blockedX = false;
      mover.blockedY = false;
      mover.exited = null;
      body.updateContacts();
    },
    /**
     * Một tick cố định (dt = 1/60). Input là app.input (preset topdown +
     * extraActions run/restart) hoặc createVirtualInput cùng actions.
     */
    update(dt, input) {
      // Đọc action an toàn: createVirtualInput throw khi action không có
      // trong danh sách của nó (createInput thì trả false). Guard bằng has().
      const can = (a) => !input.has || input.has(a);
      const pressed = (a) => can(a) && input.pressed && input.pressed(a);
      if (pressed('pause')) {
        mover.paused = !mover.paused;
        mover.vx = 0; mover.vy = 0; mover.speed = 0; mover.moving = false;
        return;
      }
      if (mover.paused) return;
      if (pressed('restart')) { mover.reset(); return; }

      let ax = input.axisX ? input.axisX() : 0;
      let ay = input.axisY ? input.axisY() : 0;
      // Chuẩn hoá chéo: |v| = 1 mọi hướng (không nhanh hơn khi đi chéo).
      const len = Math.hypot(ax, ay);
      if (len > 1) { ax /= len; ay /= len; }
      const run = can('run') && !!(input.down && input.down('run'));
      const speed = walkSpeed * (run ? RUN_MULT : 1);
      mover.vx = ax * speed;
      mover.vy = ay * speed;
      mover.speed = len > 0 ? speed : 0;
      mover.moving = len > 0;
      const d = DIR8(ax, ay);
      if (d) mover.dir = d;

      // Tách trục: X trước rồi Y — trượt tường, không kẹt góc.
      mover.blockedX = body.moveX(mover.vx * dt);
      mover.blockedY = body.moveY(mover.vy * dt);
      body.updateContacts();

      if (!mover.exited) {
        const exit = world.tilemap.exitAt(body.x, body.y, w, h);
        if (exit) {
          mover.exited = exit;
          if (opts.onExit) opts.onExit(exit, mover);
        }
      }
    },
  };
  return mover;
}

/**
 * Camera follow bọc createCamera (ARCH §1.4): follow hero, dead zone,
 * look-ahead theo hướng đi (trục X của engine), clamp mép scene.
 * Target là mover (x/y/w/h/vx/vy): KHÔNG có onGround/camAnchored nên trục Y
 * đi theo AIR_BAND (dead zone dọc), không snap kiểu platformer.
 * @param {number} viewW @param {number} viewH @param {number} sceneW @param {number} sceneH
 */
export function createTopDownCamera(viewW, viewH, sceneW, sceneH) {
  const cam = createCamera({ viewW, viewH });
  cam.setScene({ pxW: sceneW, pxH: sceneH });
  return {
    cam,
    snap(target) { cam.snap(target); },
    update(dt, target) { cam.update(dt, target); },
  };
}

/** Tiện ích cho scene test: dựng MoverWorld từ rows ASCII + exits (parseGrid). */
export function worldFromGrid(rows, exits) {
  const grid = parseGrid(rows, undefined, { exits: exits ?? [] });
  return createMoverWorld(createTilemap(grid));
}
