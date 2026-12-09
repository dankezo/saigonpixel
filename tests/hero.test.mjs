// @ts-check
// T4 — test-after cho hero look + save + dance/stride (node:test, headless).
// Test phải FAIL khi revert code (đổi look không lưu / dance không đổi frame).
import test from 'node:test';
import assert from 'node:assert/strict';
import { HeroActor, heroStore, loadHeroLook, saveHeroLook, DANCE_TICKS_PER_FRAME } from '../src/hero.js';
import { defaultLook, clampLook, paintRim } from '../recipes/hero.js';
import { stridePhase } from '../engine/pixelcore.js';

/** Storage stub dùng chung cho 2 store (giả lập localStorage qua reload). */
function sharedStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

test('defaultLook: Dung ao xanh toc ngan, Trang ao do toc dai', () => {
  assert.deepEqual(defaultLook('dung'), { who: 'dung', clothes: 0, hat: 0, hair: 0 });
  assert.deepEqual(defaultLook('trang'), { who: 'trang', clothes: 1, hat: 0, hair: 2 });
});

test('clampLook: chi so lac kep ve mac dinh, khong vo rig', () => {
  assert.deepEqual(clampLook({ who: 'dung', clothes: 99, hat: -1, hair: 7 }), defaultLook('dung'));
  assert.deepEqual(clampLook({ who: 'la', clothes: 2, hat: 1, hair: 1 }), { who: 'dung', clothes: 2, hat: 1, hair: 1 });
  assert.deepEqual(clampLook(null), defaultLook('dung'));
});

test('save: doi look -> save -> store moi load lai van giu (reload)', () => {
  const storage = sharedStorage();
  const s1 = heroStore(storage);
  const look = { who: 'trang', clothes: 3, hat: 1, hair: 3 };
  saveHeroLook(s1, look);
  const s2 = heroStore(storage);
  assert.deepEqual(loadHeroLook(s2), look);
});

test('save: chua co save -> mac dinh Dung', () => {
  const s = heroStore(sharedStorage());
  assert.deepEqual(loadHeroLook(s), defaultLook('dung'));
});

test('stridePhase: di du 1 chu ky thi phase ve gan 0; nua chu ky = 0.5', () => {
  const cycleLen = (2 * 0.26 * 30 * 1) / 0.4; // H=30, sk=1 -> 39
  assert.ok(Math.abs(stridePhase(0, cycleLen, cycleLen)) < 1e-9);
  assert.ok(Math.abs(stridePhase(0, cycleLen / 2, cycleLen) - 0.5) < 1e-9);
});

test('hero rig: Dung va Trang cung H=30, cung foot row khi doi huong', () => {
  const dung = new HeroActor(defaultLook('dung'));
  const trang = new HeroActor(defaultLook('trang'));
  for (const dir of ['S', 'N', 'E', 'W']) {
    dung.setMode('walk', dir);
    trang.setMode('walk', dir);
    dung.x = 100; dung.y = 200;
    trang.x = 200; trang.y = 200;
    const bd = dung.bounds();
    const bt = trang.bounds();
    // Chieu cao ve bang nhau (cung H), day box cham dung foot row y=200.
    assert.ok(Math.abs(bd.h - bt.h) <= 1, `h ${dir}: dung ${bd.h} trang ${bt.h}`);
    assert.ok(Math.abs((bd.y + bd.h) - 200) <= 2, `foot ${dir}: ${bd.y + bd.h}`);
    assert.ok(Math.abs((bt.y + bt.h) - 200) <= 2, `foot trang ${dir}: ${bt.y + bt.h}`);
  }
});

test('dance: 4 frame, moi frame 8 tick, xoay vong dung nhip', () => {
  const a = new HeroActor(defaultLook('dung'));
  a.setMode('dance', 'S');
  const frames = [];
  for (let i = 0; i < 40; i++) {
    a.updateDance(1 / 60);
    if (i % DANCE_TICKS_PER_FRAME === 0) frames.push(a.danceFrame);
  }
  assert.deepEqual(frames, [0, 1, 2, 3, 0]);
});

test('walk: phase chay theo quang duong, dung yen thi phase dung', () => {
  const a = new HeroActor(defaultLook('dung'));
  a.setMode('walk', 'S');
  const p0 = a.phase;
  a.updateWalk(1, 75); // 1s o 75 px/s = 75px, strideLen 39px -> 75/39 = 1.923 vong
  const moved = (((a.phase - p0) % 1) + 1) % 1;
  assert.ok(moved > 0.9 && moved < 0.95, `phase tien ${moved} (doi 0.923)`);
  const p1 = a.phase;
  a.updateIdle(1);
  assert.equal(a.phase, p1);
});

test('setLook: doi ao/mu/toc tao rig moi, giu phase/dir', () => {
  const a = new HeroActor(defaultLook('dung'));
  a.setMode('walk', 'E');
  a.phase = 0.42;
  const rig0 = a.rig;
  a.setLook({ who: 'trang', clothes: 3, hat: 2, hair: 3 });
  assert.notEqual(a.rig, rig0);
  assert.equal(a.phase, 0.42);
  assert.equal(a.dir, 'E');
  assert.deepEqual(a.look, { who: 'trang', clothes: 3, hat: 2, hair: 3 });
});

// ---- T4sv side-view: frame nhảy/rơi từ máy trạng thái createHero ----
// Anim giả lập record của createPlatformer ({x, y, vx, vy, facing,
// grounded}); step đủ tick để blend 4 tick của máy xong hẳn.

/** @param {HeroActor} a @param {any} anim @param {number} [n] */
function stepPlatformer(a, anim, n = 8) {
  let st = '';
  for (let i = 0; i < n; i++) st = a.updateFromPlatformer(1 / 60, anim);
  return st;
}

test('platformer: vy am manh -> rise, |vy| nho -> apex, vy duong manh -> fall', () => {
  const a = new HeroActor(defaultLook('dung'));
  const base = { x: 100, y: 200, vx: 0, facing: 1, grounded: false };
  assert.equal(stepPlatformer(a, { ...base, vy: -300 }), 'rise');
  assert.equal(a.mode, 'air');
  assert.equal(stepPlatformer(a, { ...base, vy: -20 }), 'apex');
  assert.equal(stepPlatformer(a, { ...base, vy: 260 }), 'fall');
});

test('platformer: dung yen -> idle, chay ngang -> run/walk', () => {
  const a = new HeroActor(defaultLook('dung'));
  assert.equal(stepPlatformer(a, { x: 100, y: 200, vx: 0, vy: 0, facing: 1, grounded: true }), 'idle');
  assert.equal(a.mode, 'idle');
  assert.equal(stepPlatformer(a, { x: 100, y: 200, vx: 119, vy: 0, facing: 1, grounded: true }), 'run');
  assert.equal(a.mode, 'walk');
});

test('platformer: roi manh roi cham dat -> land, squash theo toc do roi', () => {
  const hard = new HeroActor(defaultLook('dung'));
  const soft = new HeroActor(defaultLook('dung'));
  const idle = new HeroActor(defaultLook('dung'));
  idle.setMode('idle', 'E');
  const hIdle = idle.bounds().h;
  // Rơi mạnh (vy 300) rồi đáp: landK = 300/420 = 0.71.
  stepPlatformer(hard, { x: 100, y: 200, vx: 0, vy: 300, facing: 1, grounded: false }, 10);
  hard.updateFromPlatformer(1 / 60, { x: 100, y: 200, vx: 0, vy: 0, facing: 1, grounded: true });
  assert.equal(hard.airState, 'land');
  assert.equal(hard.mode, 'land');
  // Rơi nhẹ (vy 60) rồi đáp: landK kẹp về 0.35.
  stepPlatformer(soft, { x: 100, y: 200, vx: 0, vy: 60, facing: 1, grounded: false }, 10);
  soft.updateFromPlatformer(1 / 60, { x: 100, y: 200, vx: 0, vy: 0, facing: 1, grounded: true });
  assert.equal(soft.airState, 'land');
  const hHard = hard.bounds().h, hSoft = soft.bounds().h;
  assert.ok(hHard < hIdle, `dap manh lun xuong: ${hHard} < idle ${hIdle}`);
  assert.ok(hSoft < hIdle, `dap nhe lun xuong: ${hSoft} < idle ${hIdle}`);
  assert.ok(hHard < hSoft, `dap manh lun sau hon dap nhe: ${hHard} < ${hSoft}`);
});

test('platformer: doi huong E<->W khi chay khong bong - cung foot row, cung chieu cao', () => {
  const a = new HeroActor(defaultLook('dung'));
  a.x = 100; a.y = 200;
  stepPlatformer(a, { x: 100, y: 200, vx: 119, vy: 0, facing: 1, grounded: true }, 10);
  const bE = a.bounds();
  assert.equal(a.dir, 'E');
  stepPlatformer(a, { x: 100, y: 200, vx: -119, vy: 0, facing: -1, grounded: true }, 10);
  const bW = a.bounds();
  assert.equal(a.dir, 'W');
  assert.ok(Math.abs(bE.h - bW.h) <= 1, `h E ${bE.h} W ${bW.h}`);
  assert.ok(Math.abs((bE.y + bE.h) - 200) <= 2, `foot E: ${bE.y + bE.h}`);
  assert.ok(Math.abs((bW.y + bW.h) - 200) <= 2, `foot W: ${bW.y + bW.h}`);
});

test('setAirPose: rise chan co len, fall chan duoi xuong, land lun xuong', () => {
  const a = new HeroActor(defaultLook('dung'));
  a.x = 100; a.y = 200;
  // J.footV = chiều cao đế giày trên mặt đất (ngữ nghĩa của engine,
  // body.js). Rise: gối co, đế giày lên cao; fall: chân duỗi xuống.
  // (Bounds không dùng được cho rise: mũi giày nhọn toe=1 + bán kính
  // giày chạm tới hàng đất dù đế đã lên 8.5px — xem probe T4sv.)
  a.setAirPose('rise', { vy: -300, facing: 1 });
  const riseV = [...a.rig.R.J.footV];
  assert.ok(riseV[0] > 6 && riseV[1] > 3, `rise: de len cao: ${riseV}`);
  a.setAirPose('apex', { vy: 0, facing: 1 });
  const bApex = a.bounds();
  assert.ok((bApex.y + bApex.h) < 200, `apex: ca chan len khoi foot row: day ${bApex.y + bApex.h}`);
  a.setAirPose('fall', { vy: 300, facing: 1 });
  const fallV = [...a.rig.R.J.footV];
  assert.ok(fallV[0] < riseV[0], `fall: chan gan duoi thap hon rise: ${fallV} < ${riseV}`);
  const bFall = a.bounds();
  assert.ok(Math.abs((bFall.y + bFall.h) - 200) <= 3, `fall: chan gan foot row: ${bFall.y + bFall.h}`);
  a.setAirPose('land', { fallVy: 420, k: 0, facing: 1 });
  const bLandHard = a.bounds();
  a.setAirPose('land', { fallVy: 100, k: 0, facing: 1 });
  const bLandSoft = a.bounds();
  assert.ok(bLandHard.h < bLandSoft.h, `land: roi manh lun sau hon: ${bLandHard.h} < ${bLandSoft.h}`);
  const idle = new HeroActor(defaultLook('dung'));
  idle.setMode('idle', 'E'); idle.x = 100; idle.y = 200;
  assert.ok(bLandHard.h < idle.bounds().h, `land: thap hon idle`);
});

test('setAirPose: apex nam giua rise va fall theo vy (ease, khong nhay coc)', () => {
  const a = new HeroActor(defaultLook('dung'));
  a.x = 100; a.y = 200;
  a.setAirPose('apex', { vy: 0, facing: 1 });
  const bApex = a.bounds();
  a.setAirPose('rise', { vy: -45, facing: 1 });
  const bMid = a.bounds();
  // vy -45 = nua nguong apex (90): pose nam giua apex va rise.
  assert.ok(bMid.h >= Math.min(bApex.h, 30) - 1 && bMid.h <= 32, `nua rise h=${bMid.h} (apex ${bApex.h})`);
});

test('rim light: part rim co mat, ve dung phia nang theo facing (E=-u, W=+u)', () => {
  const a = new HeroActor(defaultLook('dung'));
  a.setMode('walk', 'E');
  assert.ok(a.rig.R.fig.part.rim, 'fig co part rim');
  // Mock fig ghi lai capsule: kiem tra vi tri rim theo facing.
  const J = a.rig.R.J;
  /** @param {number} facing @param {string} layer */
  function drawRim(facing, layer) {
    const calls = [];
    const fig = {
      facing,
      part: { rim: 99 },
      capsule(u0, v0, u1, v1, r0, r1, part) { calls.push({ u0, v0, u1, v1, r0, part }); },
    };
    paintRim(fig, J, layer);
    return calls;
  }
  const bodyE = drawRim(1, 'body');
  const bodyW = drawRim(-1, 'body');
  assert.equal(bodyE.length, 1);
  assert.ok(bodyE[0].u0 < 0 && bodyE[0].u1 < 0, `rim than E o -u: ${bodyE[0].u0}, ${bodyE[0].u1}`);
  assert.ok(bodyW[0].u0 > 0 && bodyW[0].u1 > 0, `rim than W o +u: ${bodyW[0].u0}, ${bodyW[0].u1}`);
  assert.ok(Math.abs(bodyE[0].u0 + bodyW[0].u0) < 1e-9, 'rim E/W doi xung');
  const headE = drawRim(1, 'head');
  assert.equal(headE.length, 1);
  assert.ok(headE[0].u0 < J.headU && headE[0].u1 < J.headU, 'rim dau E o phia -u (tren-trai)');
  // Rim that su co trong hinh ve that: tone 0xf4f4f4 xuat hien o dai than
  // (khong phai o giay — giay cung dung 0xf4f4f4 nhung o day chan).
  const fig = a.rig.R.fig;
  const tone = fig.G.tone;
  const W = 63; // grid 63x63 (H=30: GW=ceil(30*1.7)+12, GH=ceil(30*1.3)+10+14)
  const rimKeys = [];
  fig.colors.forEach((c, k) => { if (c === 0xf4f4f4) rimKeys.push(k); });
  assert.ok(rimKeys.length > 0, 'co mau rim 0xf4f4f4 trong bang mau figure');
  let rimPx = 0;
  // Dai than: hang grid tuong ung v 11..19 (oy=45: grid y = 45 - v).
  for (let gy = 45 - 19; gy <= 45 - 11; gy++) {
    for (let gx = 0; gx < W; gx++) if (rimKeys.includes(tone[gy * W + gx])) rimPx++;
  }
  assert.ok(rimPx >= 3, `rim thay duoc o dai than: ${rimPx}px 0xf4f4f4`);
});
