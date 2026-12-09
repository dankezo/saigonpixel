// @ts-check
// T3 — TDD, RED trước: test cho top-down mover + camera + input.
// Chạy: node --test tests/mover.test.mjs
// API dự kiến (src/mover.js, chưa viết khi test này đỏ):
//   createTopDownMover(world, { x, y, onExit }) — đọc input preset topdown
//     (left/right/up/down, run, pause, restart), va chạm AABB qua Actor
//     moveX/moveY (trục tách riêng -> trượt tường, không kẹt góc),
//     phát hiện cổng qua tilemap.exitAt.
//   createTopDownCamera(viewW, viewH, sceneW, sceneH) — bọc createCamera
//     (follow + dead zone + look-ahead + clamp mép scene).
// Tốc độ chốt thử: đi bộ 75 px/s (giữa khoảng 60-90, ARCH §2.1), Shift x1.5.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  setFrame, parseGrid, createTilemap, createMoverWorld, boxesOverlap,
  createVirtualInput,
} from '../engine/pixelcore.js';
import {
  createTopDownMover, createTopDownCamera,
  WALK_SPEED, RUN_MULT, BODY_W, BODY_H,
} from '../src/mover.js';

setFrame(480, 270);

const DT = 1 / 60;
const ACTIONS = ['left', 'right', 'up', 'down', 'primary', 'secondary', 'interact', 'pause', 'run', 'restart'];

function worldFromRows(rows, exits) {
  const grid = parseGrid(rows, undefined, { exits: exits ?? [] });
  return createMoverWorld(createTilemap(grid));
}

function openRows(w, h) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    rows.push(y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + '.'.repeat(w - 2) + '#');
  }
  return rows;
}

/** Lưới 40x20 (320x160): tường dọc col 20 rows 5..14 + tường ngang row 14 cols 10..20
 *  -> góc lõm (concave) tại (160, 112): đi chéo SE vào đó phải dừng, không xuyên, thoát ra được. */
function cornerRows() {
  const rows = openRows(40, 20);
  for (let y = 5; y <= 14; y++) rows[y] = rows[y].slice(0, 20) + '#' + rows[y].slice(21);
  rows[14] = rows[14].slice(0, 10) + '#'.repeat(11) + rows[14].slice(21);
  return rows;
}

function makeInput() { return createVirtualInput(ACTIONS); }

/** Chạy n tick: mỗi tick set giữ phím đã cho, vi.update(), mover.update(). */
function runTicks(mover, vi, n, holds) {
  for (const a of ACTIONS) vi.set(a, false);
  for (const a of (holds ?? [])) vi.set(a, true);
  for (let i = 0; i < n; i++) { vi.update(); mover.update(DT, vi); }
}

/** Bấm 1 tick (pressed edge) rồi nhả; nhả hết các phím khác trước để
 *  tick sau reset không bị phím còn giữ kéo đi. */
function tap(mover, vi, action) {
  for (const a of ACTIONS) vi.set(a, false);
  vi.set(action, true); vi.update(); mover.update(DT, vi);
  vi.set(action, false); vi.update(); mover.update(DT, vi);
}

/** Chạy n tick, mỗi tick mover + camera cùng cập nhật (camera là follow
 *  theo tick, không phải chụp sau: windowX/look-ahead chỉ đổi trong update). */
function runTicksCam(mover, cam, vi, n, holds) {
  for (const a of ACTIONS) vi.set(a, false);
  for (const a of (holds ?? [])) vi.set(a, true);
  for (let i = 0; i < n; i++) { vi.update(); mover.update(DT, vi); cam.update(DT, mover); }
}

test('RED-check: hằng số tốc độ đúng hợp đồng ARCH §2.1 (đi 60-90, Shift x1.5)', () => {
  assert.ok(WALK_SPEED >= 60 && WALK_SPEED <= 90, `WALK_SPEED=${WALK_SPEED} ngoài 60-90`);
  assert.equal(RUN_MULT, 1.5);
  assert.equal(BODY_W, 12);
  assert.equal(BODY_H, 16);
});

test('va chạm: đi phải vào tường dọc thì dừng ở mặt tường, không xuyên', () => {
  const world = worldFromRows(cornerRows());
  const mover = createTopDownMover(world, { x: 100, y: 80 });
  const vi = makeInput();
  runTicks(mover, vi, 180, ['right']);
  // Tường dọc col 20: mặt trái x=160; body w=12 -> x dừng ở 148.
  assert.equal(mover.x, 148, `x=${mover.x}, lẽ ra dừng ở 148`);
  assert.equal(mover.blockedX, true);
  assert.equal(boxesOverlap(mover.box(), { x: 160, y: 40, w: 8, h: 80 }), false, 'body chồng lên tường!');
});

test('va chạm: đi lên vào tường biên trên thì dừng, không xuyên', () => {
  const world = worldFromRows(cornerRows());
  const mover = createTopDownMover(world, { x: 100, y: 40 });
  const vi = makeInput();
  runTicks(mover, vi, 120, ['up']);
  assert.equal(mover.y, 8, `y=${mover.y}, lẽ ra dừng ở 8 (đáy tường row 0)`);
  assert.equal(mover.blockedY, true);
  assert.equal(boxesOverlap(mover.box(), { x: 0, y: 0, w: 320, h: 8 }), false, 'body chồng lên tường biên!');
});

test('đi đủ 8 hướng: mỗi hướng dịch đúng dấu, chéo không nhanh hơn thẳng', () => {
  const world = worldFromRows(openRows(60, 34)); // 480x272: đủ chỗ đi 75px mọi hướng từ giữa
  const cases = [
    { holds: ['right'], dx: 1, dy: 0 },
    { holds: ['left'], dx: -1, dy: 0 },
    { holds: ['down'], dx: 0, dy: 1 },
    { holds: ['up'], dx: 0, dy: -1 },
    { holds: ['right', 'down'], dx: 1, dy: 1 },
    { holds: ['right', 'up'], dx: 1, dy: -1 },
    { holds: ['left', 'down'], dx: -1, dy: 1 },
    { holds: ['left', 'up'], dx: -1, dy: -1 },
  ];
  for (const c of cases) {
    const mover = createTopDownMover(world, { x: 240, y: 120 });
    const vi = makeInput();
    runTicks(mover, vi, 60, c.holds);
    const dx = mover.x - 240, dy = mover.y - 120;
    const mag = Math.hypot(dx, dy);
    assert.ok(Math.abs(mag - WALK_SPEED) <= 2, `${c.holds}: |d|=${mag.toFixed(1)}, lẽ ra ~${WALK_SPEED}`);
    assert.equal(Math.sign(dx), c.dx, `${c.holds}: dx=${dx}`);
    assert.equal(Math.sign(dy), c.dy, `${c.holds}: dy=${dy}`);
    if (c.dx === 0) assert.equal(dx, 0, `${c.holds}: đi dọc mà x lệch ${dx}`);
    if (c.dy === 0) assert.equal(dy, 0, `${c.holds}: đi ngang mà y lệch ${dy}`);
  }
});

test('kẹt góc: chéo vào góc lõm thì dừng sạch, không xuyên, bấm ngược thoát được', () => {
  const world = worldFromRows(cornerRows());
  const mover = createTopDownMover(world, { x: 100, y: 60 });
  const vi = makeInput();
  runTicks(mover, vi, 240, ['right', 'down']);
  // Góc lõm (160,112): x dừng 148, y dừng 96 (112-16).
  assert.equal(mover.x, 148, `x=${mover.x} (góc lõm)`);
  assert.equal(mover.y, 96, `y=${mover.y} (góc lõm)`);
  assert.equal(boxesOverlap(mover.box(), { x: 160, y: 40, w: 8, h: 80 }), false, 'chồng tường dọc!');
  assert.equal(boxesOverlap(mover.box(), { x: 80, y: 112, w: 88, h: 8 }), false, 'chồng tường ngang!');
  // Thoát ngược: bấm lên-trái 60 tick phải rời khỏi góc.
  runTicks(mover, vi, 60, ['left', 'up']);
  assert.ok(mover.x < 148 && mover.y < 96, `không thoát được góc: (${mover.x},${mover.y})`);
});

test('trượt góc: chéo dọc tường thì trượt theo tường (x kẹp, y vẫn tăng)', () => {
  const world = worldFromRows(cornerRows());
  const mover = createTopDownMover(world, { x: 140, y: 40 });
  const vi = makeInput();
  runTicks(mover, vi, 120, ['right', 'down']);
  assert.equal(mover.x, 148, `x=${mover.x}, lẽ ra kẹp ở mặt tường 148`);
  assert.ok(mover.y > 80, `y=${mover.y}, lẽ ra đã trượt xuống dọc tường`);
  assert.equal(boxesOverlap(mover.box(), { x: 160, y: 40, w: 8, h: 80 }), false, 'chồng tường khi trượt!');
});

test('cổng: tới mép phải đúng hàng cổng thì thoát (onExit + exited)', () => {
  const exits = [{ side: 'right', from: 8, to: 11, id: 'to-b' }];
  // Mở cổng: col 59 rows 8..11 thành '.' (tilemap: exit là khe hở ở tường ngoài,
  // nhưng tile '#' ở cột biên vẫn đặc -> phải đục lỗ trên grid).
  const rows = openRows(60, 20);
  for (let y = 8; y <= 11; y++) rows[y] = rows[y].slice(0, 59) + '.' + rows[y].slice(60);
  const w2 = worldFromRows(rows, exits);
  let seen = null;
  const mover = createTopDownMover(w2, { x: 400, y: 70, onExit: (ex) => { seen = ex; } });
  const vi = makeInput();
  runTicks(mover, vi, 240, ['right']);
  assert.ok(seen && seen.id === 'to-b', `onExit không gọi / sai id: ${JSON.stringify(seen)}`);
  assert.ok(mover.exited && mover.exited.id === 'to-b', 'mover.exited không ghi cổng');
});

test('cổng: mép phải ngoài hàng cổng thì bị chặn, không thoát', () => {
  const exits = [{ side: 'right', from: 8, to: 11, id: 'to-b' }];
  const rows = openRows(60, 20);
  for (let y = 8; y <= 11; y++) rows[y] = rows[y].slice(0, 59) + '.' + rows[y].slice(60);
  const world = worldFromRows(rows, exits);
  let seen = null;
  const mover = createTopDownMover(world, { x: 400, y: 130, onExit: (ex) => { seen = ex; } });
  const vi = makeInput();
  runTicks(mover, vi, 240, ['right']);
  assert.equal(seen, null, 'thoát nhầm qua mép không có cổng!');
  assert.equal(mover.exited, null);
  assert.equal(mover.x, 460, `x=${mover.x}, lẽ ra dừng ở mặt tường biên 460`);
  assert.equal(mover.blockedX, true);
});

test('Shift chạy nhanh x1.5 (đo bằng quãng đường / 60 tick)', () => {
  const world = worldFromRows(openRows(60, 20));
  const vi = makeInput();
  const walk = createTopDownMover(world, { x: 40, y: 80 });
  runTicks(walk, vi, 60, ['right']);
  const walkDx = walk.x - 40;
  const run = createTopDownMover(world, { x: 40, y: 80 });
  runTicks(run, vi, 60, ['right', 'run']);
  const runDx = run.x - 40;
  assert.ok(Math.abs(walkDx - WALK_SPEED) <= 2, `đi bộ ${walkDx}px/60 tick, lẽ ra ~${WALK_SPEED}`);
  assert.ok(Math.abs(runDx - WALK_SPEED * RUN_MULT) <= 2, `chạy ${runDx}px/60 tick, lẽ ra ~${WALK_SPEED * RUN_MULT}`);
});

test('camera: dead zone giữ yên, follow + look-ahead khi đi xa, clamp mép scene', () => {
  const world = worldFromRows(openRows(120, 34));
  const mover = createTopDownMover(world, { x: 48, y: 120 });
  const cam = createTopDownCamera(480, 270, 960, 272);
  const vi = makeInput();
  cam.snap(mover);
  assert.equal(cam.cam.x, 0, 'snap ở đầu scene: cam.x phải 0');
  assert.equal(cam.cam.y, 0, 'snap: cam.y phải 0');
  // Trong dead zone: đi phải ~7px, đi xuống ~37px (dưới AIR_BAND) -> camera đứng yên.
  runTicksCam(mover, cam, vi, 6, ['right']);
  assert.equal(cam.cam.x, 0, `dead zone X vỡ: cam.x=${cam.cam.x} sau khi hero chỉ nhích ${mover.x - 48}px`);
  runTicksCam(mover, cam, vi, 30, ['down']);
  assert.equal(cam.cam.y, 0, `dead zone Y vỡ: cam.y=${cam.cam.y}`);
  // Đi xa sang phải 5s: camera follow, look-ahead đẩy view đi trước hero.
  runTicksCam(mover, cam, vi, 300, ['right']);
  const cx = mover.x + BODY_W / 2;
  assert.ok(cam.cam.x > 0, `camera không follow: cam.x=${cam.cam.x}, hero x=${mover.x}`);
  assert.ok(cam.cam.x > cx - 240 + 10, `không có look-ahead: cam.x=${cam.cam.x}, tâm hero ${cx}, centre ${cx - 240}`);
  // Đi tới mép phải: clamp ở 960-480=480.
  runTicksCam(mover, cam, vi, 600, ['right']);
  assert.ok(Math.abs(cam.cam.x - 480) < 0.01, `clamp mép phải vỡ: cam.x=${cam.cam.x}`);
});

test('pause: Esc dừng di chuyển, Esc nữa chơi tiếp; R restart về spawn', () => {
  const world = worldFromRows(openRows(40, 20));
  const mover = createTopDownMover(world, { x: 100, y: 80 });
  const vi = makeInput();
  runTicks(mover, vi, 30, ['right']);
  const xBefore = mover.x;
  assert.ok(xBefore > 100, 'chưa di chuyển trước khi pause');
  tap(mover, vi, 'pause');
  assert.equal(mover.paused, true, 'pause không bật');
  runTicks(mover, vi, 60, ['right']);
  assert.equal(mover.x, xBefore, `đang pause mà vẫn đi: x=${mover.x} vs ${xBefore}`);
  tap(mover, vi, 'pause');
  assert.equal(mover.paused, false, 'pause không tắt');
  runTicks(mover, vi, 30, ['right']);
  assert.ok(mover.x > xBefore, 'resume xong không đi tiếp được');
  tap(mover, vi, 'restart');
  assert.equal(mover.x, 100, `restart không về spawn x: ${mover.x}`);
  assert.equal(mover.y, 80, `restart không về spawn y: ${mover.y}`);
});
