// @ts-check
// T3p — TDD, RED trước: test cho platformer controller side-view.
// Chạy: node --test tests/platformer.test.mjs
// API dự kiến (src/platformer.js + src/levels.js, chưa viết khi test này đỏ):
//   FEEL (= PLATFORMER_FEEL mặc định của engine — điểm bắt đầu playtest,
//     KHÔNG phải số đã chốt), GATE_FADE {out:11, hold:2, in:14},
//     BODY_W/BODY_H (8/16), createPlatformerHero(world, {x, y, feel?, onExit?, onEvent?})
//     — bọc createPlatformer: pause (Esc/P), phát hiện cổng qua tilemap.exitAt,
//     box()/reset()/place(), expose body/feel/vx/vy/grounded/anim cho createPilot.
//   createPlatformerCamera(viewW, viewH, sceneW, sceneH) — bọc createCamera
//     (follow ngang + dọc, dead zone, look-ahead ngang, clamp mép, shake).
//   Level mẫu T3p (src/levels.js): T3P_LEVEL {w:960, h:480 (cao hơn 270,
//     camera cuộn dọc), rows, exits, spawn, checkpoints, pickups, route},
//     buildT3pWorld(), createT3pTriggers(), countTiers(rows), tierHeights(rows),
//     worldFromRows(rows, exits), T3P_ROUTE.
// Mọi số trong test này là SỐ ĐO (playtest), không bịa: G1 đo arc + sim thật;
// G2-G5 đối chiếu khoảng THAM CHIẾU của ART-BENCHMARK.md §5 (không phải số chốt).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  setFrame, createVirtualInput, jumpArc, createPilot, lintRoute, boxesOverlap,
} from '../engine/pixelcore.js';
import {
  FEEL, GATE_FADE, BODY_W, BODY_H,
  createPlatformerHero, createPlatformerCamera,
} from '../src/platformer.js';
import {
  T3P_LEVEL, T3P_ROUTE, buildT3pWorld, createT3pTriggers,
  countTiers, tierHeights, worldFromRows,
} from '../src/levels.js';

setFrame(480, 270);

const DT = 1 / 60;
const TILE = 8;
const ACTIONS = ['left', 'right', 'up', 'down', 'jump', 'pause'];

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

function makeHero(world, x, y, extra = {}) {
  const events = [];
  const hero = createPlatformerHero(world, {
    x, y,
    onEvent: (type, e) => events.push({ type, ...e }),
    ...extra,
  });
  return { hero, events };
}

/** Lưới phẳng: mặt đất rows 18..19 (y 144..160), tường biên, trần row 0. */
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

/** Chiều cao nhảy (px) của một cú nhảy: giữ phím `holdTicks` tick rồi nhả. */
function jumpHeight(world, hero, vi, holdTicks) {
  const startFeet = hero.body.y + hero.body.h;
  let minFeet = startFeet;
  vi.set('jump', true);
  for (let i = 0; i < 90; i++) {
    if (i === holdTicks) vi.set('jump', false);
    step(world, hero, vi);
    minFeet = Math.min(minFeet, hero.body.y + hero.body.h);
    if (i > 5 && hero.grounded && hero.vy >= 0) break;
  }
  vi.set('jump', false);
  return startFeet - minFeet;
}

test('RED-check: FEEL = PLATFORMER_FEEL mặc định (điểm bắt đầu playtest, chưa chốt)', () => {
  assert.equal(FEEL.RUN_MAX, 120);
  assert.equal(FEEL.JUMP_SPEED, 285);
  assert.equal(FEEL.GRAVITY, 900);
  assert.equal(FEEL.COYOTE_TIME, 0.1);
  assert.equal(FEEL.INPUT_BUFFER, 0.1);
  assert.equal(BODY_W, 8);
  assert.equal(BODY_H, 16);
  assert.deepEqual(GATE_FADE, { out: 11, hold: 2, in: 14 });
});

test('G1 — jump arc đo được: jumpArc + sim thật khớp nhau (apex/tick/land)', () => {
  const arc = jumpArc(FEEL, { vx: FEEL.RUN_MAX });
  // Số đo thật, ghi vào DECISIONS.md (không bịa): apex px + tile, thời gian lên đỉnh, tầm xa.
  assert.ok(arc.apex > 0 && arc.apexTick > 0 && arc.land > 0, 'arc rỗng');
  const apexTiles = arc.apex / TILE;
  const apexSec = (arc.apexTick + 1) / 60;
  const landTiles = arc.land / TILE;
  // Sim thật: chạy phải rồi nhảy giữ tới đỉnh, đo apex.
  const world = worldFromRows(flatRows());
  const { hero } = makeHero(world, 100, 128);
  const vi = makeInput();
  runTicks(world, hero, vi, 30, ['right']);
  const startFeet = hero.body.y + hero.body.h;
  let minFeet = startFeet;
  vi.set('jump', true);
  for (let i = 0; i < 90; i++) {
    step(world, hero, vi);
    minFeet = Math.min(minFeet, hero.body.y + hero.body.h);
    if (i > 5 && hero.grounded && hero.vy >= 0) break;
  }
  const liveApex = startFeet - minFeet;
  assert.ok(Math.abs(liveApex - arc.apex) <= 2, `sim apex ${liveApex}px vs arc ${arc.apex}px`);
  assert.ok(apexTiles >= 3, `apex ${apexTiles.toFixed(1)} tile (ghi số thật, xem LOG)`);
  assert.ok(apexSec >= 0.25 && apexSec <= 0.45, `lên đỉnh ${apexSec.toFixed(2)}s`);
  assert.ok(landTiles >= 8, `tầm xa ${landTiles.toFixed(1)} tile`);
});

test('G2 — nhảy biến thiên: giữ cao hơn chạm 3 frame, tỉ lệ >= 1.8x', () => {
  const world = worldFromRows(flatRows());
  const vi = makeInput();
  const full = makeHero(world, 100, 128);
  const fullH = jumpHeight(world, full.hero, vi, 999);
  const world2 = worldFromRows(flatRows());
  const tap3 = makeHero(world2, 100, 128);
  const tapH = jumpHeight(world2, tap3.hero, vi, 3);
  const ratio = fullH / tapH;
  assert.ok(fullH > tapH, `giữ ${fullH}px phải cao hơn chạm ${tapH}px`);
  assert.ok(ratio >= 1.8, `tỉ lệ giữ/chạm ${ratio.toFixed(2)}x < 1.8x (giữ ${fullH}px, chạm ${tapH}px)`);
});

test('G3 — coyote time: chạy khỏi mép, nhảy muộn 3/5 frame được, 8 frame không', () => {
  // Lưới: mặt đất cols 0..29 (x 0..240), hố cols 30..39, đất lại cols 40+.
  const rows = flatRows(60, 20);
  for (let y = 18; y < 20; y++) rows[y] = rows[y].slice(0, 30) + '.'.repeat(10) + rows[y].slice(40);
  const boundary = [];
  for (let k = 1; k <= 10; k++) {
    const world = worldFromRows(rows);
    const { hero, events } = makeHero(world, 100, 128);
    const vi = makeInput();
    let leftAt = -1;
    let jumped = false;
    for (let tick = 0; tick < 240; tick++) {
      vi.set('right', true);
      vi.set('jump', leftAt >= 0 && tick === leftAt + k);
      step(world, hero, vi);
      if (events.some((e) => e.type === 'jump')) jumped = true;
      if (leftAt < 0 && tick > 5 && !hero.grounded) leftAt = tick;
      if (jumped) break;
      if (leftAt >= 0 && tick > leftAt + k + 2) break;
    }
    boundary.push(jumped);
  }
  // boundary[k-1] = nhảy muộn k frame có nhảy được không.
  assert.equal(boundary[2], true, 'coyote: muộn 3 frame phải nhảy được');
  assert.equal(boundary[4], true, 'coyote: muộn 5 frame phải nhảy được');
  assert.equal(boundary[7], false, 'coyote: muộn 8 frame không được nhảy nữa');
  const maxK = boundary.lastIndexOf(true) + 1;
  assert.ok(maxK >= 5 && maxK <= 7, `coyote biên thực ${maxK} frame (tham chiếu 5-7 frame = 0.08-0.12s)`);
});

test('G4 — jump buffer: nhấn sớm 3/6 frame trước khi đáp vẫn nhảy, 9 frame không', () => {
  // Đo tick đáp L bằng 1 lần nhảy không nhấn thêm, rồi replay với nhấn sớm L-k.
  function landingTick() {
    const world = worldFromRows(flatRows());
    const { hero } = makeHero(world, 100, 128);
    const vi = makeInput();
    tap(world, hero, vi, 'jump');
    for (let tick = 0; tick < 120; tick++) {
      step(world, hero, vi);
      if (tick > 5 && hero.grounded) return tick;
    }
    return -1;
  }
  const L = landingTick();
  assert.ok(L > 10, `không đo được tick đáp (L=${L})`);
  function jumpsWithEarlyPress(k) {
    const world = worldFromRows(flatRows());
    const { hero, events } = makeHero(world, 100, 128);
    const vi = makeInput();
    tap(world, hero, vi, 'jump');
    let secondJump = false;
    for (let tick = 0; tick < 120; tick++) {
      vi.set('jump', tick === L - k);
      step(world, hero, vi);
      if (events.filter((e) => e.type === 'jump').length >= 2) secondJump = true;
      if (secondJump) break;
    }
    return secondJump;
  }
  // Đo biên thực: nhấn sớm k frame trước khi đáp, k nào còn nhảy được.
  const boundary = [];
  for (let k = 1; k <= 10; k++) boundary.push(jumpsWithEarlyPress(k));
  assert.equal(boundary[2], true, 'buffer: nhấn sớm 3 frame phải nhảy khi đáp');
  assert.equal(boundary[8], false, 'buffer: nhấn sớm 9 frame đã hết hạn, không nhảy');
  const maxK = boundary.lastIndexOf(true) + 1;
  assert.ok(maxK >= 4 && maxK <= 6, `buffer biên thực ${maxK} frame (INPUT_BUFFER 0.1s = 6 tick, tham chiếu <= 0.15s)`);
});

test('G5 — rơi nặng hơn bay: trọng lực rơi ~900, gần đỉnh khi giữ chỉ ~450 (apex hang)', () => {
  // Rơi tự do từ trên cao: đo Δvy/tick khi đang rơi (không giữ nhảy).
  const world = worldFromRows(flatRows());
  const { hero } = makeHero(world, 100, 40);
  const vi = makeInput();
  const fallDv = [];
  let prevVy = 0;
  for (let i = 0; i < 40; i++) {
    step(world, hero, vi);
    // Chỉ lấy mẫu khi chưa chạm tốc rơi tối đa (đã chạm thì Δvy = 0, kéo trung bình xuống).
    if (hero.vy > 0 && hero.vy < FEEL.MAX_FALL && !hero.grounded) fallDv.push(hero.vy - prevVy);
    prevVy = hero.vy;
    if (hero.grounded) break;
  }
  const gFall = (fallDv.reduce((a, b) => a + b, 0) / fallDv.length) * 60;
  assert.ok(gFall >= 850 && gFall <= 950, `trọng lực rơi ${gFall.toFixed(0)} px/s², lẽ ra ~900`);
  // Bay lên giữ nhảy: đo Δvy/tick trong vùng gần đỉnh (|vy| < 40) — gravity halved.
  const world2 = worldFromRows(flatRows());
  const { hero: hero2 } = makeHero(world2, 100, 128);
  const vi2 = makeInput();
  vi2.set('jump', true);
  const riseDv = [];
  let prevVy2 = 0;
  for (let i = 0; i < 40; i++) {
    step(world2, hero2, vi2);
    // Chỉ lấy mẫu tick bắt đầu ĐÃ trong vùng gần đỉnh (|vy| < 40): tick đó
    // gravity mới halved; tick đi từ ngoài vùng vào có Δvy 15 (full gravity).
    if (hero2.vy < 0 && prevVy2 < 0 && Math.abs(prevVy2) < 40) riseDv.push(hero2.vy - prevVy2);
    prevVy2 = hero2.vy;
    if (hero2.vy >= 0) break;
  }
  vi2.set('jump', false);
  assert.ok(riseDv.length > 0, 'không đo được vùng gần đỉnh');
  const gRiseApex = (riseDv.reduce((a, b) => a + b, 0) / riseDv.length) * 60;
  const ratio = gFall / gRiseApex;
  assert.ok(ratio >= 1.5 && ratio <= 2.0, `rơi/bay gần đỉnh ${ratio.toFixed(2)}x (rơi ${gFall.toFixed(0)}, bay ${gRiseApex.toFixed(0)})`);
});

test('thềm one-way: nhảy lên xuyên qua, đáp đứng được từ trên', () => {
  const world = buildT3pWorld();
  // Dưới tier1 (cols 20..30, top y=408): spawn x=200, mặt đất feet 448.
  const { hero } = makeHero(world, 200, 432);
  const vi = makeInput();
  assert.equal(hero.grounded, true, 'chưa đứng trên mặt đất lúc spawn');
  // Nhảy giữ: phải xuyên qua thềm (đỉnh đầu lên trên top thềm) rồi đáp lên thềm.
  const fullH = jumpHeight(world, hero, vi, 999);
  assert.ok(fullH >= 40, `nhảy giữ chỉ ${fullH}px, không với tới tier1 (cao 40px)`);
  assert.equal(hero.grounded, true, 'không đáp được lên thềm');
  assert.equal(hero.body.y + hero.body.h, 408, `feet=${hero.body.y + hero.body.h}, lẽ ra đứng trên tier1 (408)`);
});

test('thềm one-way: đứng từ trên (rơi xuống thềm) vẫn đứng được', () => {
  const world = buildT3pWorld();
  const { hero } = makeHero(world, 200, 300); // rơi từ trên cao xuống tier1
  const vi = makeInput();
  runTicks(world, hero, vi, 90, []);
  assert.equal(hero.grounded, true, 'rơi xuống thềm mà không đứng được');
  assert.equal(hero.body.y + hero.body.h, 408, `feet=${hero.body.y + hero.body.h}, lẽ ra 408 (tier1)`);
});

test('thềm one-way: down + jump rơi xuống, event drop', () => {
  const world = buildT3pWorld();
  const { hero, events } = makeHero(world, 200, 392); // đứng sẵn trên tier1 (feet 408)
  const vi = makeInput();
  runTicks(world, hero, vi, 5, []);
  assert.equal(hero.grounded, true, 'chưa đứng trên tier1');
  assert.equal(hero.body.y + hero.body.h, 408, 'feet không ở 408');
  // Giữ down + bấm nhảy (tap() xóa hết phím nên làm tay ở đây).
  vi.set('down', true);
  vi.set('jump', true);
  step(world, hero, vi);
  vi.set('jump', false);
  step(world, hero, vi);
  vi.set('down', false);
  assert.ok(events.some((e) => e.type === 'drop'), `không có event 'drop': ${JSON.stringify(events.map((e) => e.type))}`);
  runTicks(world, hero, vi, 60, []);
  assert.equal(hero.grounded, true, 'rơi qua thềm mà không đáp mặt đất');
  assert.equal(hero.body.y + hero.body.h, 448, `feet=${hero.body.y + hero.body.h}, lẽ ra 448 (mặt đất)`);
});

test('rơi hố: chạy vào hố thì rơi xuống dưới, tới tốc rơi tối đa', () => {
  const world = buildT3pWorld();
  const { hero } = makeHero(world, 48, 432);
  const vi = makeInput();
  runTicks(world, hero, vi, 600, ['right']);
  assert.ok(hero.body.y > 480, `rơi hố mà y=${hero.body.y}, lẽ ra dưới đáy scene (480)`);
  assert.equal(hero.vy, FEEL.MAX_FALL, `vy=${hero.vy}, lẽ ra tốc rơi tối đa ${FEEL.MAX_FALL}`);
  assert.equal(hero.grounded, false, 'rơi hố mà vẫn grounded');
});

test('kẹt góc: chạy vào tường dọc thì dừng ở mặt tường, không xuyên, thoát ngược được', () => {
  // Tường dọc: khối đặc cols 30..31 rows 10..19 trên mặt đất.
  const rows = flatRows(60, 20);
  for (let y = 10; y < 18; y++) rows[y] = rows[y].slice(0, 30) + '##' + rows[y].slice(32);
  const world = worldFromRows(rows);
  const { hero } = makeHero(world, 100, 128);
  const vi = makeInput();
  runTicks(world, hero, vi, 240, ['right']);
  // Mặt trái tường x=240; body w=8 -> x dừng ở 232.
  assert.equal(hero.body.x, 232, `x=${hero.body.x}, lẽ ra dừng ở 232`);
  assert.equal(boxesOverlap(hero.box(), { x: 240, y: 80, w: 16, h: 64 }), false, 'body chồng lên tường!');
  runTicks(world, hero, vi, 60, ['left']);
  assert.ok(hero.body.x < 232, `không thoát ngược được khỏi tường: x=${hero.body.x}`);
});

test('kẹt góc: nhảy lên trần thấp không kẹt, đáp xong đi lại được', () => {
  // Trần thấp: khối đặc cols 30..35 rows 14..15 (y 112..128), mặt đất y 144.
  const rows = flatRows(60, 20);
  for (let y = 14; y < 16; y++) rows[y] = rows[y].slice(0, 30) + '######' + rows[y].slice(36);
  for (const spawnX of [236, 235]) { // body chồng mép trái trần 4px / 5px
    const world = worldFromRows(rows);
    const { hero } = makeHero(world, spawnX, 128);
    const vi = makeInput();
    tap(world, hero, vi, 'jump');
    runTicks(world, hero, vi, 90, []);
    assert.equal(hero.grounded, true, `spawn ${spawnX}: nhảy lên trần mà không đáp lại được`);
    assert.equal(boxesOverlap(hero.box(), { x: 240, y: 112, w: 48, h: 16 }), false, `spawn ${spawnX}: body kẹt trong trần!`);
    const x0 = hero.body.x;
    runTicks(world, hero, vi, 30, ['left']);
    assert.ok(hero.body.x < x0, `spawn ${spawnX}: đáp xong không đi trái được (kẹt góc)`);
    runTicks(world, hero, vi, 60, ['right']);
    assert.ok(hero.body.x > x0, `spawn ${spawnX}: đáp xong không đi phải được (kẹt góc)`);
  }
});

test('cổng: tới mép phải đúng hàng cổng thì thoát (onExit + exited)', () => {
  const world = buildT3pWorld();
  let seen = null;
  const { hero } = makeHero(world, 600, 432, { onExit: (ex) => { seen = ex; } });
  const vi = makeInput();
  runTicks(world, hero, vi, 600, ['right']);
  assert.ok(seen && seen.id === 'to-next', `onExit không gọi / sai id: ${JSON.stringify(seen)}`);
  assert.ok(hero.exited && hero.exited.id === 'to-next', 'hero.exited không ghi cổng');
});

test('cổng: mép phải ngoài hàng cổng thì bị chặn, không thoát', () => {
  // Tường phải kín trừ cổng rows 8..11 (y 64..96); hero ở mặt đất (y 128..144).
  const rows = flatRows(60, 20);
  for (let y = 8; y <= 11; y++) rows[y] = rows[y].slice(0, 59) + '.' + rows[y].slice(60);
  const exits = [{ side: 'right', from: 8, to: 11, id: 'to-b' }];
  const world = worldFromRows(rows, exits);
  let seen = null;
  const { hero } = makeHero(world, 400, 128, { onExit: (ex) => { seen = ex; } });
  const vi = makeInput();
  runTicks(world, hero, vi, 240, ['right']);
  assert.equal(seen, null, 'thoát nhầm qua mép không có cổng!');
  assert.equal(hero.exited, null);
  assert.equal(hero.body.x, 464, `x=${hero.body.x}, lẽ ra dừng ở mặt tường biên 464`);
});

test('route: lintRoute sạch, pilot đi hết route mẫu không stuck, nhặt gem tier3', () => {
  const issues = lintRoute(T3P_ROUTE);
  assert.deepEqual(issues, [], `lintRoute báo: ${JSON.stringify(issues)}`);
  const world = buildT3pWorld();
  const { hero } = makeHero(world, T3P_LEVEL.spawn.x, T3P_LEVEL.spawn.y);
  const zones = createT3pTriggers();
  const pilot = createPilot(hero, T3P_ROUTE, {
    onEvent: (type, e) => { if (type === 'stuck') throw new Error(`pilot stuck: ${JSON.stringify(e)}`); },
  });
  const vi = pilot.input;
  let done = false;
  for (let tick = 0; tick < 3600; tick++) {
    vi.update();
    world.update(DT);
    pilot.update(DT);
    hero.update(DT, vi);
    zones.update(hero.body, () => {});
    if (pilot.done) { done = true; break; }
  }
  assert.equal(done, true, `pilot không đi hết route (step ${pilot.index}/${T3P_ROUTE.length}, x=${hero.body.x})`);
  assert.equal(pilot.stuck, false, 'pilot stuck');
  const report = pilot.report();
  assert.deepEqual(report.issues, [], `pilot.lint() báo: ${JSON.stringify(report.issues)}`);
  assert.equal(zones.get('gem-t3').taken, true, 'pilot không nhặt được gem trên tier3');
  assert.equal(zones.checkpoint && zones.checkpoint.id, 'cp-tier2', `checkpoint cuối ${zones.checkpoint && zones.checkpoint.id}, lẽ ra cp-tier2`);
});

test('jumpArc reaches: gem tier3 với tới từ tier2 (inset 2px), không với tới từ mặt đất', () => {
  const arc = jumpArc(FEEL, { vx: FEEL.RUN_MAX });
  const gem = T3P_LEVEL.pickups.find((p) => p.id === 'gem-t3');
  assert.ok(gem, 'level thiếu gem-t3');
  // Từ tier2 (đứng ở mép phải x=360, feet 368, body top 352): dx/dy tương đối body.
  // Cất cánh ở mép tầng dưới — từ giữa tầng (x=300) gem cách 116px, vượt tầm nhảy.
  const bodyX = 360, bodyTop = 352;
  assert.equal(
    arc.reaches(gem.x - bodyX, gem.y - bodyTop, gem.w, gem.h, BODY_W, BODY_H, 2),
    true, 'gem tier3 phải với tới được từ tier2',
  );
  // Từ mặt đất (body top 432): gem cao hơn apex -> không với tới.
  assert.equal(
    arc.reaches(gem.x - bodyX, gem.y - 432, gem.w, gem.h, BODY_W, BODY_H, 2),
    false, 'gem tier3 không được với tới từ mặt đất phẳng',
  );
});

test('level T3p: >= 2 tầng chơi được (SPEC bắt buộc), tầng cao nhất >= 4 tile', () => {
  const tiers = countTiers(T3P_LEVEL.rows);
  assert.ok(tiers >= 2, `chỉ có ${tiers} tầng, SPEC đòi >= 2`);
  const heights = tierHeights(T3P_LEVEL.rows);
  assert.ok(Math.max(...heights) >= 4, `tầng cao nhất ${Math.max(...heights)} tile < 4 tile`);
});

test('camera: dead zone giữ yên, follow + look-ahead, clamp mép ngang/dọc', () => {
  const world = buildT3pWorld();
  const { hero } = makeHero(world, 48, 432);
  const cam = createPlatformerCamera(480, 270, T3P_LEVEL.w, T3P_LEVEL.h);
  const vi = makeInput();
  cam.snap(hero);
  assert.equal(cam.cam.x, 0, 'snap ở đầu level: cam.x phải 0');
  assert.equal(cam.cam.y, 210, `snap: cam.y phải 210 (đáy scene 480-270), got ${cam.cam.y}`);
  // Trong dead zone: đi phải ~7px -> camera đứng yên.
  for (let i = 0; i < 6; i++) { vi.set('right', true); step(world, hero, vi); cam.update(DT, hero); }
  assert.equal(cam.cam.x, 0, `dead zone vỡ: cam.x=${cam.cam.x} sau khi hero chỉ nhích ${hero.body.x - 48}px`);
  // Đi xa sang phải: camera follow, look-ahead đẩy view đi trước hero.
  for (let i = 0; i < 300; i++) { vi.set('right', true); step(world, hero, vi); cam.update(DT, hero); }
  const cx = hero.body.x + BODY_W / 2;
  assert.ok(cam.cam.x > 0, `camera không follow: cam.x=${cam.cam.x}, hero x=${hero.body.x}`);
  assert.ok(cam.cam.x > cx - 240 + 10, `không có look-ahead: cam.x=${cam.cam.x}, tâm hero ${cx}`);
  // Đi tới mép phải: clamp ở 960-480=480.
  for (let i = 0; i < 600; i++) { vi.set('right', true); step(world, hero, vi); cam.update(DT, hero); }
  assert.ok(Math.abs(cam.cam.x - 480) < 0.01, `clamp mép phải vỡ: cam.x=${cam.cam.x}`);
  assert.ok(cam.cam.y >= 0 && cam.cam.y <= 210, `cam.y ngoài [0,210]: ${cam.cam.y}`);
});

test('camera: cuộn dọc theo hero khi leo lên tầng cao', () => {
  const world = buildT3pWorld();
  const { hero } = makeHero(world, 200, 392); // đứng trên tier1 (feet 408)
  const cam = createPlatformerCamera(480, 270, T3P_LEVEL.w, T3P_LEVEL.h);
  const vi = makeInput();
  cam.snap(hero);
  const yGround = cam.cam.y;
  // Nhảy lên tầng cao: tier1 -> tier2 (feet 368) -> tier3 (feet 328).
  // Mỗi cú nhảy lên tầng chỉ bay ngang ~42px nên phải đi tới gần mép phải
  // của tầng dưới trước khi nhảy (như route T3P_ROUTE).
  const climbTo = (walkX, feetY) => {
    vi.set('right', true);
    vi.set('jump', false);
    for (let i = 0; i < 120; i++) {
      step(world, hero, vi);
      cam.update(DT, hero);
      if (hero.grounded && hero.body.x + 4 >= walkX) break;
    }
    vi.set('jump', true);
    for (let i = 0; i < 120; i++) {
      step(world, hero, vi);
      cam.update(DT, hero);
      if (hero.grounded && hero.body.y + hero.body.h <= feetY) break;
    }
    vi.set('jump', false);
    vi.set('right', false);
    runTicks(world, hero, vi, 10, []);
  };
  runTicks(world, hero, vi, 5, []);
  climbTo(240, 368);
  climbTo(350, 328);
  runTicks(world, hero, vi, 60, []);
  for (let i = 0; i < 60; i++) cam.update(DT, hero);
  assert.ok(hero.body.y + hero.body.h <= 368, `hero không leo lên được tầng cao: feet=${hero.body.y + hero.body.h}`);
  assert.ok(cam.cam.y < yGround, `camera không cuộn dọc lên: cam.y=${cam.cam.y} vs lúc ở tier1 ${yGround}`);
  const heroCy = hero.body.y + BODY_H / 2;
  assert.ok(heroCy >= cam.cam.y && heroCy <= cam.cam.y + 270, 'hero ra ngoài khung dọc');
});

test('camera: shake nhẹ khi bị tông (addTrauma)', () => {
  const world = buildT3pWorld();
  const { hero } = makeHero(world, 48, 432);
  const cam = createPlatformerCamera(480, 270, T3P_LEVEL.w, T3P_LEVEL.h);
  const vi = makeInput();
  cam.snap(hero);
  cam.addTrauma(0.3);
  let shook = false;
  for (let i = 0; i < 10; i++) {
    step(world, hero, vi);
    cam.update(DT, hero);
    if (cam.cam.shakeX !== 0 || cam.cam.shakeY !== 0) shook = true;
  }
  assert.equal(shook, true, 'addTrauma(0.3) mà shakeX/shakeY luôn 0');
});

test('pause: Esc dừng di chuyển, Esc nữa chơi tiếp', () => {
  const world = worldFromRows(flatRows());
  const { hero } = makeHero(world, 100, 128);
  const vi = makeInput();
  runTicks(world, hero, vi, 30, ['right']);
  const xBefore = hero.body.x;
  assert.ok(xBefore > 100, 'chưa di chuyển trước khi pause');
  tap(world, hero, vi, 'pause');
  assert.equal(hero.paused, true, 'pause không bật');
  runTicks(world, hero, vi, 60, ['right']);
  assert.equal(hero.body.x, xBefore, `đang pause mà vẫn đi: x=${hero.body.x} vs ${xBefore}`);
  tap(world, hero, vi, 'pause');
  assert.equal(hero.paused, false, 'pause không tắt');
  runTicks(world, hero, vi, 30, ['right']);
  assert.ok(hero.body.x > xBefore, 'resume xong không đi tiếp được');
});
