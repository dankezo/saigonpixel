// @ts-check
// Engine fix (2026-12-06, user decision DECISIONS.md:61): C1 palette merge + present snap,
// L2 contact shadow on the ground, L3 key-light cast shadow. Headless, no GL needed.
// Chạy: node --test tests/engine-fix.test.mjs
// Mỗi test này PHẢI FAIL khi revert code engine tương ứng:
//   - C1 count: revert palette.js -> LUT count 137 (> 64)
//   - L2 geometry/alpha: revert shadow.js -> ellipse centre on the feet line, alpha 0.5
//   - L3: revert shadow.js -> keyCastShadow không tồn tại
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPaletteLUT, mergePaletteColors, SNAP_MERGE_DIST, SNAP_MAX_COLORS, hexToOklab } from '../engine/gfx/palette.js';
import { contactShadow, keyCastShadow, keyLightDir } from '../engine/anim/shadow.js';
import { PALETTE_SAIGON } from '../src/palette.js';

/** Oklab distance, unweighted (same metric as the merge). */
function oklabDist(a, b) {
  const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** Minimal r.fx stand-in that records what the shadow helpers draw. */
function mockFx() {
  return {
    e: [],
    b: [],
    style(s) { this.styled = s; return this; },
    ellipse(x, y, rx, ry, c, a) { this.e.push({ x, y, rx, ry, c, a }); return this; },
    band(x0, y0, x1, y1, w0, w1, c, a) { this.b.push({ x0, y0, x1, y1, w0, w1, c, a }); return this; },
  };
}

test('C1: the Saigon LUT merges 137 colours down to at most 64 representatives', () => {
  const lut = buildPaletteLUT(PALETTE_SAIGON);
  assert.equal(lut.mergedFrom, 137, 'the Saigon palette has 137 entries before the merge');
  assert.ok(lut.count <= SNAP_MAX_COLORS, `LUT count ${lut.count} must be <= ${SNAP_MAX_COLORS}`);
  assert.ok(lut.count >= 40, `LUT count ${lut.count} is suspiciously small — the merge ate the palette`);
  assert.equal(lut.mergeDist, SNAP_MERGE_DIST, 'the default merge distance holds for this palette (no escalation)');
});

test('C1: every merged representative is a real palette colour, and every original colour is within the merge distance of one', () => {
  const lut = buildPaletteLUT(PALETTE_SAIGON);
  const reps = [];
  for (let i = 0; i < lut.count; i++) {
    const c = (lut.palette[i * 4] << 16) | (lut.palette[i * 4 + 1] << 8) | lut.palette[i * 4 + 2];
    assert.ok(PALETTE_SAIGON.includes(c), `rep #${c.toString(16)} is not a palette colour`);
    reps.push(hexToOklab(c));
  }
  let worst = 0;
  for (const c of PALETTE_SAIGON) {
    const p = hexToOklab(c);
    let best = Infinity;
    for (const r of reps) best = Math.min(best, oklabDist(p, r));
    worst = Math.max(worst, best);
  }
  assert.ok(worst <= SNAP_MERGE_DIST + 1e-9, `worst original->rep distance ${worst.toFixed(4)} exceeds ${SNAP_MERGE_DIST}`);
});

test('C1: mergeDist 0 disables the merge (escape hatch)', () => {
  assert.equal(buildPaletteLUT(PALETTE_SAIGON, { mergeDist: 0 }).count, 137);
  assert.equal(mergePaletteColors([0xffffff, 0xfefefe, 0x000000], 0).length, 3);
});

test('L2: contact shadow sits ON the ground (bottom edge at the feet line), wide and dark', () => {
  const fx = mockFx();
  const n = contactShadow(fx, 100, 200, 34, 0.364);
  assert.equal(n, 3, '3 nested ellipses');
  assert.equal(fx.e.length, 3);
  const outer = fx.e[0];
  // WO-E1 r2 (2026-12-06): the ellipse is anchored by its BOTTOM edge 1.5px below the
  // ground row (cy = y + 1.5 - ry), so its wide rows sit ON the ground surface the
  // figure stands on. r1 centred it on the feet line (cy = y - 0.5): on S6/S7 the hero
  // stands at the bottom edge of a 12px sidewalk band, so the wide rows fell exactly
  // where the feet are widest and the core hid behind them, and the lower half spilled
  // onto the night road. v1 put the top edge at the feet line (cy = y + 0.5 + ry) —
  // the whole ellipse fell onto the road. For w=34 (ry 5): r2 cy 196.5, r1 cy 199.5,
  // v1 cy 205.5. (The old comment here mixed numbers from two calls: v1 cy 202.75
  // belongs to the hero w=15 call, v1 ry 5.1 to this w=34 call — both are listed
  // separately now.)
  assert.ok(Math.abs(outer.y - 196.5) <= 0.3, `ellipse centre y=${outer.y} must sit at y + 1.5 - ry = 196.5`);
  assert.ok(outer.y - outer.ry < 200 && outer.y + outer.ry > 200, 'the ellipse straddles the feet line');
  assert.ok(outer.y + outer.ry <= 202, `bottom edge ${outer.y + outer.ry} must sit just below the feet line (no deep spill)`);
  assert.ok(outer.rx >= 16 && outer.rx <= 18, `half-width ${outer.rx} for w=34`);
  assert.ok(outer.ry >= 4.5 && outer.ry <= 6, `half-height ${outer.ry} must span ground rows (ry min(0.60 x rx, 5))`);
  const coreAlpha = fx.e.reduce((s, el) => s + el.a, 0);
  assert.ok(coreAlpha >= 0.7, `stacked core alpha ${coreAlpha.toFixed(2)} must be >= 0.7 (default 0.9)`);
  assert.ok(fx.e.every((el) => el.c === 0x000000), 'black core (lands in-palette via the grade snap)');
});

test('L2 (WO-E1): the dark core is wider than a hero footprint, so it sticks out past the feet', () => {
  const fx = mockFx();
  contactShadow(fx, 100, 200, 22.5, 0.364);   // hero H=30 via body.js: w = H * 0.75
  assert.equal(fx.e.length, 3);
  const inner = fx.e[2];
  // WO-E1 r2 (2026-12-06): a hero's feet splay to 15px wide in stride (half-width 7
  // from the centre), so the dark core must reach rx >= 9 to stick out >= 2px past
  // the widest stance on each side. r1 nested the core at 0.7 x the outer width
  // (rx 5.25 for w=15): the whole dark core hid behind the feet — the no-shadow
  // probe proved r1 painted zero dark pixels on the sidewalk beside the feet
  // (diff r1 vs no-shadow: 46 px, all either shoe-pose noise or road). r2 widens the
  // biped shadow (body.js w 0.5 H -> 0.75 H, outer rx 11.25) and the core factor
  // (0.86 x, was 0.7 x): inner rx 9.7. These assertions FAIL on r1 code (inner 5.25,
  // outer 7.5) and on v1 (inner 3.75).
  assert.ok(fx.e[0].rx >= 10.5 && fx.e[0].rx <= 12, `outer half-width ${fx.e[0].rx} must be ~11.25 (w = 0.75 H)`);
  assert.ok(inner.rx >= 9, `inner half-width ${inner.rx} must reach >= 2px past the widest stance (r1: 5.25)`);
  // r2 anchors the bottom edge 1.5px below the ground row (cy = y + 1.5 - ry): the
  // wide rows sit on the sidewalk rows beside the feet instead of below them.
  assert.ok(Math.abs(fx.e[0].y - 196.5) <= 0.3, `ellipse centre y=${fx.e[0].y} must sit at y + 1.5 - ry = 196.5 (r1: 199.5)`);
  assert.ok(fx.e[0].ry >= 4, `outer half-height ${fx.e[0].ry} must span the sidewalk rows`);
  const coreAlpha = fx.e.reduce((s, el) => s + el.a, 0);
  assert.ok(coreAlpha >= 0.85, `stacked core alpha ${coreAlpha.toFixed(2)} must be >= 0.85 (v1 default: 0.8)`);
});

test('L2: contact shadow shrinks and fades with lift', () => {
  const fx = mockFx();
  const n = contactShadow(fx, 100, 200, 34, 0.364, 20);
  assert.ok(n === 0 || fx.e[0].rx < 17, 'a lifted figure casts a smaller shadow (or none)');
});

test('L3: key cast shadow runs right for az 120, at least half the height long, stepped', () => {
  const fx = mockFx();
  const len = keyCastShadow(fx, 100, 200, 16, 30, [0.5, 0.866], 0.364);
  assert.ok(len >= 15, `length ${len} must be >= H/2 = 15 for H=30`);
  assert.ok(len <= 30, `length ${len} must be <= H (geometric H*dx/dy = 17.3)`);
  assert.equal(fx.b.length, 2, 'two stepped bands');
  const [long, short] = fx.b;
  assert.ok(long.x1 > long.x0, 'the streak runs to the RIGHT (key az 120)');
  // WO-E2: the faint band is a 1.5 x penumbra tail past the geometric length, so the
  // streak reads LONG and detached from the contact shadow (S1: 17px total, ~9px
  // detached, borderline). The returned len stays the geometric length.
  assert.ok(Math.abs(long.x1 - long.x0 - len * 1.5) <= 1, 'faint band is the 1.5x penumbra tail');
  assert.ok(short.x1 - short.x0 < long.x1 - long.x0, 'the dark band is shorter than the faint one');
  assert.ok(short.a > long.a, 'the short band is darker (stepped falloff, no halo)');
  assert.ok(long.y0 >= 200 && long.y0 <= 205, 'the band sits on the ground strip below the feet');
});

test('L3: key cast shadow follows the key direction, and vanishes for an overhead sun', () => {
  const fxL = mockFx();
  const lenL = keyCastShadow(fxL, 100, 200, 16, 30, [-0.5, 0.866], 0.364);
  assert.ok(lenL >= 15 && fxL.b[0].x1 < fxL.b[0].x0, 'a leftward key casts left');
  const fxUp = mockFx();
  assert.equal(keyCastShadow(fxUp, 100, 200, 16, 30, [0, 1], 0.364), 0, 'overhead sun: no long shadow');
  assert.equal(fxUp.b.length, 0);
  assert.equal(keyCastShadow(mockFx(), 100, 200, 16, 30, null, 0.364), 0, 'no key direction: no shadow');
  assert.equal(keyCastShadow(mockFx(), 100, 200, 16, 0, [0.5, 0.866], 0.364), 0, 'zero height: no shadow');
});

test('L3: keyLightDir reads the resolved env, null when there is none', () => {
  assert.deepEqual(keyLightDir({ ctx: { env: { sun: { dir: [0.5, 0.866] } } } }), [0.5, 0.866]);
  assert.equal(keyLightDir({ ctx: {} }), null);
  assert.equal(keyLightDir({}), null);
  assert.equal(keyLightDir(null), null);
});
