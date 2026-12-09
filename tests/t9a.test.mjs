// @ts-check
// T9a — TDD, RED trước: hazards logic side-view (xe, chó, trộm, giằng co,
// cúp, ngất). Chạy: node --test tests/t9a.test.mjs
// API dự kiến (chưa viết khi test này đỏ):
//   src/struggle.js — createStruggle() {value, elapsed, state, lastDir,
//     press(dir), update(dt)}; STRUGGLE {START, WIN, LOSE, STEP,
//     DECAY_START, DECAY_RAMP}; applyStrugglePenalty(store, rng?).
//   src/dog.js — createDog({x, groundY, heroSpeed?, minX?, maxX?, onEvent?})
//     {body, fig, state, speed, box(), update(dt, heroBody)}; DOG
//     {CHASE_RADIUS: 80, SPEED_MULT: 0.9, BODY_W, BODY_H}.
//   src/hazards.js — createVehicle(kind, {x, groundY, speed?, dir?});
//     VEHICLE_DEFS {bike:{w,h}, car:{w,h}}; VEHICLE_SPEED {MIN:120, MAX:180};
//     canJumpOver(vehicle, feel?); createThief({x, groundY, speed?});
//     THIEF {SPEED, BODY_W, BODY_H}; createHazards({groundY, minX, maxX,
//     store?, sceneId?, fallback?, onEvent?, rng?}) {vehicles, dogs,
//     thieves, struggle, paused, addVehicle, addDog, addThief,
//     spawnVehicle(kind, dir), startStruggle(), resolveStruggle(),
//     update(dt, heroBody, opts?)}.
//   src/cub.js — createCub() {state, rideT, cooldownT, timeLeft, canRide,
//     startRide(), update(dt), applyFeel(hero), removeFeel(hero)};
//     CUB {RECHARGE_S: 60, RIDE_S: 20, SPEED_MULT: 1.3};
//     CUB_FEEL_PATCH {RUN_MAX: 156}; ramResult(kind).
//   src/ambulance.js — createFaint({store, sceneId, fallback, onEvent?})
//     {phase, cause, start(cause), update(dt), respawnPoint()};
//     FAINT {FADE_S: 0.5, SIREN_S: 1.5}.
// Mọi số trong test này là SỐ ĐO (playtest), không bịa. Các cờ CHƯA CHỐT
// (SPEC §14) được ghi rõ trong tên test + DECISIONS.md, không tự chốt:
//   - câu 4 (chó nhảy theo?): GIẢ ĐỊNH TẠM chó chỉ chạy mặt đất.
//   - câu 5 (cúp nhảy?): cúp giữ nguyên JUMP_SPEED như đi bộ (không đổi
//     feel nhảy) — vẫn là câu hỏi mở, không phải quyết định chốt.
//   - câu 6 (rơi hố/sông?): task này CHỈ code ngất do xe/chó; nhánh rơi
//     không code.
//   - câu 9 (tốc xe 120-180 + nhảy qua xe máy/không qua ô tô?): 120-180
//     là ĐIỂM BẮT ĐẦU playtest, không phải số chốt; đo thật cho thấy với
//     apex mặc định 43.25px thì cả xe máy lẫn ô tô đều nhảy qua được
//     bằng hình học — đề xuất "ô tô không nhảy qua được" CHƯA thỏa,
//     cần playtest quyết (xem test 'xe: do that...').
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  setFrame, createVirtualInput, boxesOverlap, jumpArc,
} from '../engine/pixelcore.js';
import { FEEL, createPlatformerHero } from '../src/platformer.js';
import { worldFromRows } from '../src/levels.js';
import { createGameStore } from '../src/save.js';
import {
  STRUGGLE, createStruggle, applyStrugglePenalty,
} from '../src/struggle.js';
import { DOG, createDog } from '../src/dog.js';
import {
  VEHICLE_DEFS, VEHICLE_SPEED, THIEF,
  createVehicle, canJumpOver, createThief, createHazards,
} from '../src/hazards.js';
import { CUB, CUB_FEEL_PATCH, createCub, ramResult } from '../src/cub.js';
import { FAINT, createFaint } from '../src/ambulance.js';

setFrame(480, 270);

const DT = 1 / 60;
const ACTIONS = ['left', 'right', 'up', 'down', 'jump', 'pause'];
/** Mặt đất phẳng: rows 18..19 đặc (top y=144), tường biên, trần row 0. */
const GROUND_Y = 144;

function flatRows(w = 60, h = 20) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    let row = '';
    for (let x = 0; x < w; x++) {
      let ch = '.';
      if (y === 0 || x === 0 || x === w - 1) ch = '#';
      if (y >= 18) ch = '#';
      row += ch;
    }
    rows.push(row);
  }
  return rows;
}

function makeInput() { return createVirtualInput(ACTIONS); }

/** Một tick: input -> world -> hero (đúng thứ tự engine, framework.md §10.5). */
function step(world, hero, vi) {
  vi.update();
  world.update(DT);
  hero.update(DT, vi);
}

/** Chạy n tick với các phím giữ nguyên. */
function runTicks(world, hero, vi, n, holds) {
  for (const a of ACTIONS) vi.set(a, false);
  for (const a of (holds ?? [])) vi.set(a, true);
  for (let i = 0; i < n; i++) step(world, hero, vi);
}

/** Bấm 1 tick (pressed edge) rồi nhả. */
function tap(world, hero, vi, action) {
  for (const a of ACTIONS) vi.set(a, false);
  vi.set(action, true);
  step(world, hero, vi);
  vi.set(action, false);
  step(world, hero, vi);
}

function makeHero(world, x = 100, y = 128) {
  const events = [];
  const hero = createPlatformerHero(world, {
    x, y, onEvent: (type, e) => events.push({ type, ...e }),
  });
  return { hero, events };
}

/** Mash giằng co xen kẽ trái/phải, `perSec` lần/giây, trong `seconds` giây. */
function mash(struggle, perSec, seconds) {
  const every = Math.max(1, Math.round(60 / perSec));
  let dir = 'left';
  let wonAt = -1;
  let lostAt = -1;
  const ticks = Math.round(seconds * 60);
  for (let t = 0; t < ticks; t++) {
    if (perSec > 0 && t % every === 0) {
      struggle.press(dir);
      dir = dir === 'left' ? 'right' : 'left';
    }
    struggle.update(DT);
    if (struggle.state === 'won' && wonAt < 0) wonAt = struggle.elapsed;
    if (struggle.state === 'lost' && lostAt < 0) lostAt = struggle.elapsed;
    if (struggle.state !== 'active') break;
  }
  return { wonAt, lostAt, value: struggle.value, state: struggle.state };
}

/** Store bộ nhớ (không localStorage) với stamp/món/album cho sẵn. */
function storeWith(stamps = {}, food = {}, album = []) {
  const s = createGameStore(null);
  s.data.progress.stamps = { ...stamps };
  s.data.progress.food = { ...food };
  s.data.progress.album = [...album];
  return s;
}

// ---------------------------------------------------------------- struggle

test('RED-check: hằng số giằng co (điểm bắt đầu playtest, chưa chốt)', () => {
  assert.equal(STRUGGLE.START, 30);
  assert.equal(STRUGGLE.WIN, 100);
  assert.equal(STRUGGLE.LOSE, 0);
  assert.ok(STRUGGLE.STEP > 0, 'mỗi lần mash xen kẽ phải +bước');
  assert.ok(STRUGGLE.DECAY_START > 0, 'thanh phải tự lùi liên tục');
  assert.ok(STRUGGLE.DECAY_RAMP > 0, 'tốc lùi phải tăng theo thời gian');
});

test('giằng co: mash xen kẽ +bước, bấm trùng hướng không +bước', () => {
  const s = createStruggle();
  assert.equal(s.value, STRUGGLE.START);
  assert.equal(s.state, 'active');
  s.press('left');
  assert.equal(s.value, STRUGGLE.START + STRUGGLE.STEP, 'mash trái lần 1 phải +STEP');
  s.press('left');
  assert.equal(s.value, STRUGGLE.START + STRUGGLE.STEP, 'bấm trùng hướng không được +bước');
  s.press('right');
  assert.equal(s.value, STRUGGLE.START + 2 * STRUGGLE.STEP, 'mash phải xen kẽ phải +STEP');
});

test('giằng co: thanh tự lùi liên tục, tốc lùi tăng theo thời gian', () => {
  const s = createStruggle();
  s.update(1); // 1s không bấm: lùi DECAY_START
  const after1 = s.value;
  assert.ok(after1 < STRUGGLE.START, `1s không bấm mà thanh không lùi: ${after1}`);
  assert.ok(Math.abs(after1 - (STRUGGLE.START - STRUGGLE.DECAY_START - STRUGGLE.DECAY_RAMP / 2)) < 0.6,
    `lùi 1s phải ≈ DECAY_START + RAMP/2 (tốc lùi tăng dần): ${after1}`);
  s.update(1); // giây thứ 2: tốc lùi cao hơn giây đầu
  const drop2 = after1 - s.value;
  const drop1 = STRUGGLE.START - after1;
  assert.ok(drop2 > drop1, `giây 2 phải lùi nhiều hơn giây 1 (${drop2.toFixed(1)} vs ${drop1.toFixed(1)})`);
});

test('giằng co: thắng sau ~4-6s mash đều 4 lần/giây (số đo thật)', () => {
  const s = createStruggle();
  const r = mash(s, 4, 12);
  assert.equal(r.state, 'won', `mash 4/s phải thắng được, state=${r.state} value=${r.value}`);
  assert.ok(r.wonAt >= 4 && r.wonAt <= 6,
    `thắng ở ${r.wonAt.toFixed(2)}s, lẽ ra ~4-6s (SPEC §6.3)`);
});

test('giằng co: mash nhanh hơn thắng nhanh hơn (6/s < 4/s)', () => {
  const fast = mash(createStruggle(), 6, 12);
  const slow = mash(createStruggle(), 4, 12);
  assert.equal(fast.state, 'won', 'mash 6/s phải thắng');
  assert.equal(slow.state, 'won', 'mash 4/s phải thắng');
  assert.ok(fast.wonAt < slow.wonAt,
    `6/s (${fast.wonAt.toFixed(2)}s) phải thắng nhanh hơn 4/s (${slow.wonAt.toFixed(2)}s)`);
});

test('giằng co: không bấm gì thì thua trong ~3-6s (kẻ trộm giật được)', () => {
  const s = createStruggle();
  const r = mash(s, 0, 12);
  assert.equal(r.state, 'lost', `không bấm mà không thua: state=${r.state} value=${r.value}`);
  assert.ok(r.lostAt >= 3 && r.lostAt <= 6,
    `thua ở ${r.lostAt.toFixed(2)}s, lẽ ra ~3-6s`);
});

test('giằng co: thua mất 1 stamp ngẫu nhiên (đã chốt SPEC §6.3)', () => {
  const store = storeWith({ 'dinh-doc-lap': 1, 'nha-tho-duc-ba': 2, 'buu-dien-trung-tam': 3 });
  const r = applyStrugglePenalty(store, () => 0.5); // rng 0.5 -> stamp giữa
  assert.equal(r.lostStamp, 'nha-tho-duc-ba', `rng 0.5 trên 3 stamp phải mất stamp giữa, got ${r.lostStamp}`);
  assert.equal(r.timeLost, 0, 'có stamp thì không mất thời gian');
  assert.deepEqual(Object.keys(store.data.progress.stamps).sort(),
    ['buu-dien-trung-tam', 'dinh-doc-lap'], 'stamp đã mất phải biến khỏi save');
  assert.equal(store.data.progress.food && Object.keys(store.data.progress.food).length, 0, 'không được mất món ăn');
});

test('giằng co: chưa có stamp thì chỉ mất 3-5s (đã chốt SPEC §6.3)', () => {
  const store = storeWith();
  const r0 = applyStrugglePenalty(store, () => 0);
  assert.equal(r0.lostStamp, null, 'không có stamp thì không mất stamp');
  assert.equal(r0.timeLost, 3, 'rng 0 -> mất 3s');
  const r1 = applyStrugglePenalty(store, () => 0.99);
  assert.equal(r1.timeLost, 5, 'rng 0.99 -> mất 5s');
  const r2 = applyStrugglePenalty(store, () => 0.5);
  assert.equal(r2.timeLost, 4, 'rng 0.5 -> mất 4s');
});

// --------------------------------------------------------------------- chó

test('RED-check: hằng số chó (điểm bắt đầu playtest, chưa chốt)', () => {
  assert.equal(DOG.CHASE_RADIUS, 80);
  assert.equal(DOG.SPEED_MULT, 0.9);
  assert.ok(DOG.BODY_W > 0 && DOG.BODY_H > 0, 'chó phải có body va chạm');
});

test('chó: figure createQuadruped dựng được headless, đứng yên lúc đầu', () => {
  const events = [];
  const dog = createDog({ x: 300, groundY: GROUND_Y, onEvent: (t, e) => events.push({ t, ...e }) });
  assert.ok(dog.fig, 'chó phải có figure createQuadruped');
  assert.equal(typeof dog.fig.build, 'function', 'figure phải có build()');
  assert.equal(dog.fig.pose.mode, 'stand', 'chó đứng yên lúc đầu');
  assert.equal(dog.state, 'idle', 'state idle lúc đầu');
  assert.equal(dog.body.y + dog.body.h, GROUND_Y, 'chân chó phải ở mặt đất');
});

test('chó: ngoài 80px thì đứng yên, trong 80px thì đuổi với 0.9x tốc hero', () => {
  const dog = createDog({ x: 300, groundY: GROUND_Y, heroSpeed: FEEL.RUN_MAX });
  assert.equal(dog.speed, 0.9 * FEEL.RUN_MAX, `tốc chó phải 0.9x tốc chạy hero (${0.9 * FEEL.RUN_MAX} px/s)`);
  const far = { x: 190, y: 128, w: 8, h: 16 }; // tâm cách chó ~106px
  dog.update(DT, far);
  assert.equal(dog.state, 'idle', 'hero xa hơn 80px mà chó đã đuổi');
  assert.equal(dog.body.x, 300, 'chó idle mà vẫn di chuyển');
  const near = { x: 230, y: 128, w: 8, h: 16 }; // tâm cách chó ~76px
  const x0 = dog.body.x;
  for (let i = 0; i < 30; i++) dog.update(DT, near);
  assert.equal(dog.state, 'chase', 'hero trong 80px mà chó không đuổi');
  assert.equal(dog.fig.pose.mode, 'walk', 'đuổi thì figure phải ở mode walk');
  const moved = x0 - dog.body.x; // đuổi sang trái về phía hero
  assert.ok(moved >= 50 && moved <= 58,
    `đuổi 0.5s ở 108 px/s phải đi ~54px, đi ${moved.toFixed(1)}px`);
});

test('chó: đuổi kịp thì cắn (overlap -> bite)', () => {
  const events = [];
  const dog = createDog({ x: 150, groundY: GROUND_Y, onEvent: (t, e) => events.push({ t, ...e }) });
  const heroBody = { x: 100, y: 128, w: 8, h: 16 }; // hero đứng yên, chó đuổi từ 50px
  let bit = false;
  for (let i = 0; i < 180; i++) {
    dog.update(DT, heroBody);
    if (events.some((e) => e.t === 'bite')) { bit = true; break; }
  }
  assert.equal(bit, true, 'chó đuổi kịp hero đứng yên mà không cắn');
  assert.ok(boxesOverlap(dog.box(), heroBody), 'lúc cắn 2 body phải overlap');
});

test('chó: GIẢ ĐỊNH TẠM (SPEC §14 câu 4 chưa chốt) — chó chỉ chạy mặt đất, hero nhảy lên thềm cao thì tránh được', () => {
  const events = [];
  const dog = createDog({ x: 150, groundY: GROUND_Y, onEvent: (t, e) => events.push({ t, ...e }) });
  // Hero đứng trên thềm cao 40px (feet 104), ngay trên đầu chó.
  const heroHigh = { x: 150, y: 88, w: 8, h: 16 };
  const y0 = dog.body.y;
  for (let i = 0; i < 120; i++) dog.update(DT, heroHigh);
  assert.equal(dog.body.y, y0, 'chó không được rời mặt đất (giả định tạm: không nhảy theo hero)');
  assert.equal(events.some((e) => e.t === 'bite'), false,
    'hero trên thềm cao mà chó vẫn cắn được thì giả định tạm vỡ');
});

// --------------------------------------------------------------------- xe

test('RED-check: xe — kích thước + khoảng tốc 120-180 px/s (điểm bắt đầu playtest, chưa chốt)', () => {
  assert.deepEqual(VEHICLE_DEFS.bike, { w: 24, h: 12 }, 'xe máy thấp: 24x12');
  assert.deepEqual(VEHICLE_DEFS.car, { w: 44, h: 20 }, 'ô tô: 44x20');
  assert.equal(VEHICLE_SPEED.MIN, 120);
  assert.equal(VEHICLE_SPEED.MAX, 180);
});

test('xe: chạy trên lòng đường cùng hướng hero, tốc đúng số đặt, spawn ngoài mép / despawn qua mép', () => {
  const bike = createVehicle('bike', { x: -32, groundY: GROUND_Y, speed: 150, dir: 1 });
  assert.equal(bike.box().y + bike.box().h, GROUND_Y, 'bánh xe phải ở mặt đất');
  bike.update(DT);
  assert.ok(Math.abs(bike.x - (-32 + 150 / 60)) < 1e-9, `1 tick ở 150 px/s phải đi 2.5px, x=${bike.x}`);
  for (let i = 0; i < 59; i++) bike.update(DT);
  assert.ok(Math.abs(bike.x - (-32 + 150)) < 1e-6, `60 tick ở 150 px/s phải đi 150px, x=${bike.x}`);
  assert.equal(bike.offEdge(0, 480), false, 'xe giữa đường mà đã offEdge');
  bike.x = 481;
  assert.equal(bike.offEdge(0, 480), true, 'xe qua mép phải mà không offEdge');
  const left = createVehicle('car', { x: 500, groundY: GROUND_Y, speed: 120, dir: -1 });
  left.update(DT);
  assert.equal(left.x, 498, 'xe chạy trái phải lùi 2px/tick ở 120 px/s');
  left.x = -45;
  assert.equal(left.offEdge(0, 480), true, 'xe qua mép trái mà không offEdge');
});

test('xe: hero đứng trên đường thì bị tông (hit)', () => {
  const events = [];
  const hz = createHazards({
    groundY: GROUND_Y, minX: 0, maxX: 480,
    onEvent: (t, e) => events.push({ t, ...e }),
  });
  hz.addVehicle(createVehicle('bike', { x: 50, groundY: GROUND_Y, speed: 150, dir: 1 }));
  const heroBody = { x: 200, y: 128, w: 8, h: 16 };
  let hit = false;
  for (let i = 0; i < 180; i++) {
    hz.update(DT, heroBody, {});
    if (events.some((e) => e.t === 'hit' && e.kind === 'bike')) { hit = true; break; }
  }
  assert.equal(hit, true, 'xe máy chạy tới hero đứng yên mà không tông');
});

test('xe: nhảy qua được xe máy thấp (chân hero cao hơn nóc xe lúc xe đi qua)', () => {
  const world = worldFromRows(flatRows());
  const { hero } = makeHero(world, 200, 128);
  const vi = makeInput();
  const events = [];
  const hz = createHazards({
    groundY: GROUND_Y, minX: 0, maxX: 480,
    onEvent: (t, e) => events.push({ t, ...e }),
  });
  hz.addVehicle(createVehicle('bike', { x: 50, groundY: GROUND_Y, speed: 150, dir: 1 }));
  // Xe tới hero ở tick ~50; hero nhảy ở tick 40 (giữ nhảy tới tick 55 rồi
  // nhả để không nhảy lại lúc đáp), xe chui qua dưới chân.
  let hit = false;
  for (let tick = 0; tick < 120; tick++) {
    if (tick === 40) vi.set('jump', true);
    if (tick === 55) vi.set('jump', false);
    step(world, hero, vi);
    hz.update(DT, hero.box(), {});
    if (events.some((e) => e.t === 'hit')) { hit = true; break; }
  }
  assert.equal(hit, false, 'nhảy qua xe máy mà vẫn bị tông');
  assert.ok(hero.grounded, 'sau cú nhảy hero phải đáp lại mặt đất');
});

test('xe: ĐO THẬT — với apex mặc định 43.25px thì cả xe máy lẫn ô tô đều nhảy qua được bằng hình học (đề xuất "ô tô không nhảy qua được" CHƯA thỏa, cần playtest SPEC §14 câu 9)', () => {
  const arc = jumpArc(FEEL, { vx: FEEL.RUN_MAX });
  assert.ok(Math.abs(arc.apex - 43.25) < 0.6, `apex đo ${arc.apex}px, lẽ ra ~43.25px (T3p)`);
  const bike = createVehicle('bike', { x: 0, groundY: GROUND_Y, speed: 150, dir: 1 });
  const car = createVehicle('car', { x: 0, groundY: GROUND_Y, speed: 150, dir: 1 });
  assert.equal(canJumpOver(bike), true, 'xe máy 12px phải nhảy qua được');
  // Ô tô 20px < apex 43.25px - margin 4px: bằng hình học VẪN nhảy qua được.
  // Đây là số đo, không phải quyết định: muốn ô tô không nhảy qua được thì
  // playtest phải chọn (hạ apex / tăng chiều cao va chạm ô tô / chấp nhận
  // nhảy qua được) — ghi vào DECISIONS.md, không tự chốt ở đây.
  assert.equal(canJumpOver(car), true,
    'ô tô 20px vẫn nhảy qua được với apex 43.25px — đề xuất SPEC §6.1 chưa thỏa, chờ playtest');
});

test('xe: spawn tốc ngẫu nhiên nằm trong 120-180 px/s', () => {
  const hz = createHazards({
    groundY: GROUND_Y, minX: 0, maxX: 960, rng: () => 0.5,
    onEvent: () => {},
  });
  const v = hz.spawnVehicle('car', 1);
  assert.equal(v.speed, 150, 'rng 0.5 trên [120,180] phải ra 150 px/s');
  assert.ok(v.x < 0, `xe chạy phải phải spawn ngoài mép trái, x=${v.x}`);
  const v2 = hz.spawnVehicle('bike', -1);
  assert.ok(v2.x > 960, `xe chạy trái phải spawn ngoài mép phải, x=${v2.x}`);
});

// ------------------------------------------------------------------- trộm

test('RED-check: trộm — NPC đi bộ về phía hero, tốc 60 px/s (điểm bắt đầu, chưa chốt)', () => {
  assert.equal(THIEF.SPEED, 60);
  assert.deepEqual({ w: THIEF.BODY_W, h: THIEF.BODY_H }, { w: 8, h: 16 });
});

test('trộm: đi về phía hero trên mặt đất, chạm hero thì mở giằng co + game pause', () => {
  const events = [];
  const hz = createHazards({
    groundY: GROUND_Y, minX: 0, maxX: 480,
    onEvent: (t, e) => events.push({ t, ...e }),
  });
  hz.addThief(createThief({ x: 100, groundY: GROUND_Y }));
  const heroBody = { x: 200, y: 128, w: 8, h: 16 };
  const x0 = hz.thieves[0].x;
  hz.update(DT, heroBody, {});
  assert.ok(hz.thieves[0].x > x0, 'trộm phải đi về phía hero (sang phải)');
  assert.equal(hz.thieves[0].box().y + hz.thieves[0].box().h, GROUND_Y, 'trộm đi trên mặt đất');
  let started = false;
  for (let i = 0; i < 300; i++) {
    hz.update(DT, heroBody, {});
    if (hz.struggle) { started = true; break; }
  }
  assert.equal(started, true, 'trộm chạm hero mà không mở giằng co');
  assert.equal(hz.paused, true, 'giằng co mở thì hazards phải pause');
  assert.ok(events.some((e) => e.t === 'struggle-start'), 'thiếu event struggle-start');
  // Đang pause: xe/chó/trộm đứng yên.
  const tx = hz.thieves[0].x;
  hz.update(DT, heroBody, {});
  assert.equal(hz.thieves[0].x, tx, 'đang giằng co mà trộm vẫn đi');
});

test('trộm: thắng giằng co thì trộm bỏ chạy, game tiếp tục, không mất stamp', () => {
  const events = [];
  const store = storeWith({ 'dinh-doc-lap': 1 });
  const hz = createHazards({
    groundY: GROUND_Y, minX: 0, maxX: 480, store,
    onEvent: (t, e) => events.push({ t, ...e }),
  });
  hz.addThief(createThief({ x: 195, groundY: GROUND_Y }));
  const heroBody = { x: 200, y: 128, w: 8, h: 16 };
  hz.update(DT, heroBody, {}); // chạm ngay -> struggle
  assert.ok(hz.struggle, 'trộm kề hero mà không mở giằng co');
  const r = mash(hz.struggle, 5, 12);
  assert.equal(r.state, 'won', 'mash 5/s phải thắng giằng co');
  hz.resolveStruggle();
  assert.equal(hz.thieves.length, 0, 'thắng rồi mà trộm còn ở đó');
  assert.equal(hz.paused, false, 'thắng rồi mà game vẫn pause');
  assert.equal(hz.struggle, null, 'thắng rồi mà struggle còn treo');
  assert.ok(events.some((e) => e.t === 'struggle-win'), 'thiếu event struggle-win');
  assert.deepEqual(Object.keys(store.data.progress.stamps), ['dinh-doc-lap'], 'thắng mà vẫn mất stamp');
});

test('trộm: thua giằng co thì mất 1 stamp (hoặc 3-5s khi chưa có stamp), trộm bỏ chạy', () => {
  const events = [];
  const store = storeWith({ 'dinh-doc-lap': 1, 'nha-tho-duc-ba': 2 });
  const hz = createHazards({
    groundY: GROUND_Y, minX: 0, maxX: 480, store, rng: () => 0,
    onEvent: (t, e) => events.push({ t, ...e }),
  });
  hz.addThief(createThief({ x: 195, groundY: GROUND_Y }));
  const heroBody = { x: 200, y: 128, w: 8, h: 16 };
  hz.update(DT, heroBody, {});
  assert.ok(hz.struggle, 'trộm kề hero mà không mở giằng co');
  const r = mash(hz.struggle, 0, 12); // không bấm -> thua
  assert.equal(r.state, 'lost', 'không bấm mà không thua');
  const res = hz.resolveStruggle();
  assert.equal(res.lostStamp, 'dinh-doc-lap', 'rng 0 trên 2 stamp phải mất stamp đầu');
  assert.equal(hz.thieves.length, 0, 'thua rồi mà trộm còn ở đó');
  assert.equal(hz.paused, false, 'thua rồi mà game vẫn pause');
  assert.ok(events.some((e) => e.t === 'struggle-lose'), 'thiếu event struggle-lose');
  assert.deepEqual(Object.keys(store.data.progress.stamps), ['nha-tho-duc-ba'], 'stamp thua phải biến khỏi save');
});

// -------------------------------------------------------------------- cúp

test('RED-check: cúp — hồi 60s, chạy 20s, tốc x1.3 (SPEC §6.4, số đã chốt)', () => {
  assert.equal(CUB.RECHARGE_S, 60);
  assert.equal(CUB.RIDE_S, 20);
  assert.equal(CUB.SPEED_MULT, 1.3);
  assert.equal(CUB_FEEL_PATCH.RUN_MAX, 156, '120 x 1.3 = 156 px/s');
});

test('cúp: READY -> RIDE (20s) -> COOLDOWN (60s) -> READY; startRide chỉ được lúc READY', () => {
  const cub = createCub();
  assert.equal(cub.state, 'ready', 'lúc đầu cúp phải READY');
  assert.equal(cub.canRide, true);
  assert.equal(cub.startRide(), true, 'READY mà không startRide được');
  assert.equal(cub.state, 'ride');
  assert.equal(cub.startRide(), false, 'đang RIDE mà startRide lại được');
  for (let i = 0; i < 20 * 60; i++) cub.update(DT);
  assert.equal(cub.state, 'cooldown', 'hết 20s RIDE mà không sang COOLDOWN');
  assert.equal(cub.canRide, false, 'đang COOLDOWN mà canRide');
  assert.equal(cub.startRide(), false, 'đang COOLDOWN mà startRide được');
  assert.ok(Math.abs(cub.timeLeft - 60) < 0.11, `COOLDOWN phải còn ~60s, còn ${cub.timeLeft}s`);
  for (let i = 0; i < 30 * 60; i++) cub.update(DT);
  assert.ok(Math.abs(cub.timeLeft - 30) < 0.11, `sau 30s hồi phải còn ~30s, còn ${cub.timeLeft}s`);
  for (let i = 0; i < 30 * 60; i++) cub.update(DT);
  assert.equal(cub.state, 'ready', 'hết 60s hồi mà không về READY');
  assert.equal(cub.canRide, true);
});

test('cúp: feel patch trên createPlatformer — chạy ~156 px/s lúc RIDE, về 120 px/s lúc xuống xe', () => {
  const world = worldFromRows(flatRows());
  const { hero } = makeHero(world, 100, 128);
  const vi = makeInput();
  const cub = createCub();
  cub.startRide();
  cub.applyFeel(hero);
  assert.equal(hero.feel.RUN_MAX, 156, 'applyFeel phải đổi RUN_MAX thành 156 tại chỗ');
  runTicks(world, hero, vi, 60, ['right']);
  const dxRide = hero.body.x - 100;
  assert.ok(dxRide >= 140 && dxRide <= 160,
    `chạy cúp 1s phải đi ~150px (156 px/s trừ tăng tốc), đi ${dxRide}px`);
  cub.removeFeel(hero);
  assert.equal(hero.feel.RUN_MAX, 120, 'removeFeel phải trả RUN_MAX về 120');
  assert.equal(hero.feel.JUMP_SPEED, FEEL.JUMP_SPEED, 'cúp không được đổi JUMP_SPEED (câu 5 chưa chốt)');
});

test('cúp: tông được xe máy/chó/trộm, KHÔNG tông được ô tô (SPEC §6.4)', () => {
  assert.equal(ramResult('bike'), 'ram');
  assert.equal(ramResult('dog'), 'ram');
  assert.equal(ramResult('thief'), 'ram');
  assert.equal(ramResult('car'), 'crash', 'ô tô không tông được — đâm vào thì ngất');
  assert.equal(ramResult('unknown'), null);
});

test('cúp: đang RIDE thì tông xe máy/chó/trộm bay khỏi đường, xe/chó/trộm biến mất', () => {
  const events = [];
  const hz = createHazards({
    groundY: GROUND_Y, minX: 0, maxX: 480,
    onEvent: (t, e) => events.push({ t, ...e }),
  });
  hz.addVehicle(createVehicle('bike', { x: 195, groundY: GROUND_Y, speed: 0, dir: 1 }));
  hz.addDog(createDog({ x: 195, groundY: GROUND_Y }));
  hz.addThief(createThief({ x: 200, groundY: GROUND_Y, speed: 0 }));
  const heroBody = { x: 200, y: 128, w: 8, h: 16 };
  hz.update(DT, heroBody, { riding: true });
  assert.equal(hz.vehicles.length, 0, 'tông xe máy mà xe còn đó');
  assert.equal(hz.dogs.length, 0, 'tông chó mà chó còn đó');
  assert.equal(hz.thieves.length, 0, 'tông trộm mà trộm còn đó');
  assert.equal(hz.struggle, null, 'tông trộm lúc cưỡi cúp mà vẫn mở giằng co');
  assert.equal(events.filter((e) => e.t === 'ram').length, 3, 'phải có đúng 3 event ram');
});

test('cúp: đang RIDE mà đâm ô tô thì ngất (hit car, không ram)', () => {
  const events = [];
  const hz = createHazards({
    groundY: GROUND_Y, minX: 0, maxX: 480,
    onEvent: (t, e) => events.push({ t, ...e }),
  });
  hz.addVehicle(createVehicle('car', { x: 195, groundY: GROUND_Y, speed: 0, dir: 1 }));
  const heroBody = { x: 200, y: 128, w: 8, h: 16 };
  hz.update(DT, heroBody, { riding: true });
  assert.equal(hz.vehicles.length, 1, 'đâm ô tô mà xe biến mất (phải còn đó)');
  assert.ok(events.some((e) => e.t === 'hit' && e.kind === 'car'),
    'đâm ô tô lúc cưỡi cúp phải ra event hit car');
  assert.equal(events.some((e) => e.t === 'ram'), false, 'đâm ô tô mà lại ram được');
});

test('cúp: GIẢ ĐỊNH MỞ (SPEC §14 câu 5 chưa chốt) — cúp giữ nguyên JUMP_SPEED như đi bộ; nhảy hay không vẫn là câu hỏi mở', () => {
  assert.equal(CUB_FEEL_PATCH.JUMP_SPEED, undefined,
    'feel patch cúp không được tự đặt JUMP_SPEED — câu 5 chưa chốt');
  assert.equal(CUB_FEEL_PATCH.RUN_MAX, 156, 'patch cúp chỉ đổi tốc chạy');
});

// ------------------------------------------------------------------ ngất

test('RED-check: ngất — fade 0.5s + còi 1-2s (SPEC §6.5)', () => {
  assert.equal(FAINT.FADE_S, 0.5);
  assert.ok(FAINT.SIREN_S >= 1 && FAINT.SIREN_S <= 2, `còi phải 1-2s, đang ${FAINT.SIREN_S}s`);
});

test('ngất: fade -> còi (1 event siren) -> done, tổng ~2s', () => {
  const events = [];
  const store = storeWith();
  const faint = createFaint({
    store, sceneId: 't9a', fallback: { x: 40, y: 128, layer: 0 },
    onEvent: (t, e) => events.push({ t, ...e }),
  });
  assert.equal(faint.phase, 'idle');
  faint.start('car');
  assert.equal(faint.phase, 'fade');
  assert.equal(faint.cause, 'car');
  let doneAt = -1;
  for (let t = 0; t < 300; t++) {
    faint.update(DT);
    if (faint.phase === 'done' && doneAt < 0) doneAt = t / 60;
  }
  assert.equal(faint.phase, 'done', 'ngất 5s mà chưa xong');
  assert.ok(doneAt >= 1.9 && doneAt <= 2.2,
    `ngất phải xong sau ~2s (fade 0.5 + còi 1.5), xong ở ${doneAt.toFixed(2)}s`);
  assert.equal(events.filter((e) => e.t === 'siren').length, 1, 'còi synth phải kêu đúng 1 lần');
  assert.ok(events.some((e) => e.t === 'respawn'), 'xong ngất phải có event respawn');
});

test('ngất: về checkpoint đã lưu — KỂ CẢ checkpoint trên thềm (layer 2), giữ nguyên stamp/món/album', () => {
  const store = storeWith(
    { 'dinh-doc-lap': 1, 'nha-tho-duc-ba': 2 },
    { 'com-tam': 3 },
    [{ landmark: 'dinh-doc-lap', t: 4, pose: 'wave', thumb: null }],
  );
  store.data.checkpoint = { scene: 't9a', id: 'cp-tier2', x: 310, y: 352, layer: 2 };
  const faint = createFaint({
    store, sceneId: 't9a', fallback: { x: 40, y: 128, layer: 0 },
    onEvent: () => {},
  });
  faint.start('dog');
  for (let i = 0; i < 180; i++) faint.update(DT);
  assert.equal(faint.phase, 'done');
  assert.deepEqual(faint.respawnPoint(), { x: 310, y: 352, layer: 2 },
    'respawn phải đúng checkpoint trên thềm (x/y/layer), không rơi về mặt đất');
  assert.deepEqual(Object.keys(store.data.progress.stamps).sort(),
    ['dinh-doc-lap', 'nha-tho-duc-ba'], 'ngất không được mất stamp');
  assert.deepEqual(Object.keys(store.data.progress.food), ['com-tam'], 'ngất không được mất món');
  assert.equal(store.data.progress.album.length, 1, 'ngất không được mất album');
});

test('ngất: chưa có checkpoint thì về điểm fallback của scene', () => {
  const store = storeWith();
  const faint = createFaint({
    store, sceneId: 't9a', fallback: { x: 40, y: 128, layer: 0 },
    onEvent: () => {},
  });
  faint.start('car');
  for (let i = 0; i < 180; i++) faint.update(DT);
  assert.deepEqual(faint.respawnPoint(), { x: 40, y: 128, layer: 0 });
});

// ------------------------------------------------------- tích hợp (sim)

test('tích hợp: hero đứng đường bị xe tông -> ngất -> về checkpoint, hero.place đúng điểm', () => {
  const world = worldFromRows(flatRows());
  const { hero } = makeHero(world, 200, 128);
  const vi = makeInput();
  const store = storeWith({ 'dinh-doc-lap': 1 });
  store.data.checkpoint = { scene: 't9a', id: 'cp-start', x: 40, y: 128, layer: 0 };
  const events = [];
  const hz = createHazards({
    groundY: GROUND_Y, minX: 0, maxX: 480, store,
    onEvent: (t, e) => events.push({ t, ...e }),
  });
  const faint = createFaint({
    store, sceneId: 't9a', fallback: { x: 40, y: 128, layer: 0 },
    onEvent: (t, e) => events.push({ t, ...e }),
  });
  hz.addVehicle(createVehicle('bike', { x: 50, groundY: GROUND_Y, speed: 150, dir: 1 }));
  let hitAt = -1;
  for (let tick = 0; tick < 600; tick++) {
    step(world, hero, vi);
    hz.update(DT, hero.box(), {});
    if (events.some((e) => e.t === 'hit') && hitAt < 0) {
      hitAt = tick;
      faint.start('bike');
    }
    if (hitAt >= 0) faint.update(DT);
    if (faint.phase === 'done') break;
  }
  assert.ok(hitAt >= 0 && hitAt < 120, `xe phải tông hero trong ~2s, hitAt=${hitAt}`);
  assert.equal(faint.phase, 'done', 'ngất chưa xong sau 10s sim');
  const rp = faint.respawnPoint();
  hero.place(rp.x, rp.y);
  assert.equal(hero.body.x, 40, 'respawn xong hero phải ở checkpoint x=40');
  assert.equal(hero.body.y, 128, 'respawn xong hero phải ở checkpoint y=128');
  assert.equal(hero.grounded, true, 'respawn xong hero phải đứng trên mặt đất');
  assert.deepEqual(Object.keys(store.data.progress.stamps), ['dinh-doc-lap'],
    'ngất xong stamp phải còn nguyên');
});

test('tích hợp: chó đuổi -> cắn -> ngất (xe/chó cùng đường ngất)', () => {
  const world = worldFromRows(flatRows());
  const { hero } = makeHero(world, 200, 128);
  const vi = makeInput();
  const store = storeWith();
  const events = [];
  const hz = createHazards({
    groundY: GROUND_Y, minX: 0, maxX: 480, store,
    onEvent: (t, e) => events.push({ t, ...e }),
  });
  const faint = createFaint({
    store, sceneId: 't9a', fallback: { x: 40, y: 128, layer: 0 },
    onEvent: (t, e) => events.push({ t, ...e }),
  });
  hz.addDog(createDog({ x: 260, groundY: GROUND_Y }));
  let bitAt = -1;
  for (let tick = 0; tick < 600; tick++) {
    step(world, hero, vi); // hero đứng yên
    hz.update(DT, hero.box(), {});
    if (events.some((e) => e.t === 'bite') && bitAt < 0) {
      bitAt = tick;
      faint.start('dog');
    }
    if (bitAt >= 0) faint.update(DT);
    if (faint.phase === 'done') break;
  }
  assert.ok(bitAt >= 0 && bitAt < 180, `chó phải đuổi kịp + cắn hero đứng yên trong ~3s, bitAt=${bitAt}`);
  assert.equal(faint.phase, 'done', 'ngất do chó cắn chưa xong');
  assert.equal(faint.cause, 'dog', 'ngất phải ghi đúng nguyên nhân dog');
});
