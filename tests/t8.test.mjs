// @ts-check
// T8 — test-after headless (không cần browser): env NIGHT/DUSK + blendEnv
// 4s + emitter stagger + neon recipe bookkeeping + lưới level S6/S7.
// Chạy: node --test tests/t8.test.mjs
// Số trong test này là SỐ ĐÃ CHỐT ở TASKS/ARCH (dark 0.5, darkFar 0.2-0.3,
// bloom 1.2/radius 6, blend 4s) hoặc số đếm được từ code (số emitter/lamp).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  setFrame, blendEnv, layerStack, hexToLinear, PixelBuf,
} from '../engine/pixelcore.js';
import {
  buildSceneEnv, blendProgress, BLEND_TICKS, registerPalettes,
} from '../src/palette.js';
import {
  paintNeonSign, paintLitWindow, paintLantern, paintNeonTube,
  emitterLevel, EMIS_FULL, C8_MIN_LIT,
} from '../recipes/neon.js';
import { s6Rows, S6, S6_EMITTERS, S6_POIS, S6_DARK_BAND_COLOR, S6_DARK_BANDS } from '../src/scenes/s6-buivien.js';
import { s7Rows, S7, S7_EMITTERS, S7_POIS, S7_DARK_BAND_COLOR, S7_DARK_BANDS } from '../src/scenes/s7-demsaigon.js';
import { NIGHT_STREET } from '../src/palette-spec.js';
import { countTiers, tierHeights } from '../src/levels.js';

setFrame(480, 270);
registerPalettes();

const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.8 }, { name: 'far', z: 0.92 }],
  near: 1,
  haze: { preset: 'day', color: hexToLinear(0x312441) },
  light: false,
});

test('T8 env NIGHT: dark 0.5, darkFar 0.2-0.3, bloom 1.2/radius 6', () => {
  const night = buildSceneEnv(STACK, 'night');
  assert.equal(night.palette, 'saigon');
  assert.equal(night.dark, 0.5);
  assert.ok(night.darkFar >= 0.2 && night.darkFar <= 0.3, `darkFar ${night.darkFar}`);
  assert.equal(night.bloom.intensity, 1.2);
  assert.equal(night.bloom.radius, 6);
});

test('T8 env DUSK: blue hour giữa DAY và NIGHT', () => {
  const day = buildSceneEnv(STACK, 'day');
  const dusk = buildSceneEnv(STACK, 'dusk');
  const night = buildSceneEnv(STACK, 'night');
  assert.equal(dusk.palette, 'saigon');
  assert.ok(dusk.dark > day.dark && dusk.dark < night.dark, `dusk dark ${dusk.dark}`);
  assert.ok(dusk.darkFar > day.darkFar && dusk.darkFar < night.darkFar);
  // Trời blue hour: tím sẫm, khác cả trời ngày (xanh) lẫn trời đêm (đen navy).
  assert.deepEqual(dusk.sky.top, hexToLinear(0x312441));
});

test('T8 blendEnv: 2 env cùng palette name, t=0 là DAY, t=1 là NIGHT', () => {
  const day = buildSceneEnv(STACK, 'day');
  const night = buildSceneEnv(STACK, 'night');
  assert.equal(day.palette, night.palette);
  const out = blendEnv({}, day, night, 0);
  assert.equal(out.dark, day.dark);
  assert.equal(out.darkFar, day.darkFar);
  blendEnv(out, day, night, 1);
  assert.equal(out.dark, night.dark);
  assert.equal(out.darkFar, night.darkFar);
  blendEnv(out, day, night, 0.5);
  assert.ok(Math.abs(out.dark - 0.25) < 1e-9, `mid dark ${out.dark}`);
});

test('T8 blend đúng 4s: 240 tick @60fps, blendProgress clamp 0..1', () => {
  assert.equal(BLEND_TICKS, 240);
  assert.equal(BLEND_TICKS / 60, 4);
  assert.equal(blendProgress(0), 0);
  assert.equal(blendProgress(120), 0.5);
  assert.equal(blendProgress(240), 1);
  assert.equal(blendProgress(9999), 1);
  assert.equal(blendProgress(-5), 0);
});

test('T8 emitterLevel: bật lần lượt, mỗi cái lên trong 0.5s, xong trước 4s', () => {
  // S6: 24 emitter, start 0.3s, stagger 0.13s, ramp 0.5s.
  const last = emitterLevel(23, 4, { start: 0.3, stagger: 0.13, ramp: 0.5 });
  assert.equal(last, 1);
  assert.equal(emitterLevel(0, 0.2, { start: 0.3, stagger: 0.13, ramp: 0.5 }), 0);
  assert.equal(emitterLevel(0, 0.3, { start: 0.3, stagger: 0.13, ramp: 0.5 }), 0);
  assert.equal(emitterLevel(0, 0.8, { start: 0.3, stagger: 0.13, ramp: 0.5 }), 1);
  assert.ok(emitterLevel(1, 0.8, { start: 0.3, stagger: 0.13, ramp: 0.5 }) < 1);
  // S7: 27 emitter, start 0.3s, stagger 0.12s, ramp 0.5s -> xong ở 3.92s.
  assert.equal(emitterLevel(26, 4, { start: 0.3, stagger: 0.12, ramp: 0.5 }), 1);
});

test('T8 neon recipe: mỗi painter ghi đúng 1 emitter rect, emis đầy', () => {
  assert.equal(EMIS_FULL, 220);
  assert.equal(C8_MIN_LIT, 4);
  // PixelBuf thật (Node): đếm px emissive sau khi vẽ.
  const emisCount = (pb) => {
    let n = 0;
    for (let i = 0; i < pb.w * pb.h; i++) if (pb.aux[i * 4 + 1] > 0) n++;
    return n;
  };
  const rects = [];
  const pb1 = new PixelBuf(120, 80);
  paintNeonSign(pb1, 10, 20, 40, 12, 0x73eff7, { rects, glow: false });
  assert.equal(rects.length, 1);
  assert.deepEqual(
    { x: rects[0].x, y: rects[0].y, w: rects[0].w, h: rects[0].h, kind: rects[0].kind },
    { x: 10, y: 20, w: 40, h: 12, kind: 'neon' });
  assert.ok(emisCount(pb1) > 50, `neon sign emis px ${emisCount(pb1)}`);
  rects.length = 0;
  const pb2 = new PixelBuf(120, 80);
  paintLitWindow(pb2, 30, 40, 14, 18, 0xffcd75, { rects });
  assert.equal(rects.length, 1);
  assert.equal(rects[0].kind, 'window');
  assert.ok(emisCount(pb2) > 100, `window emis px ${emisCount(pb2)}`);
  rects.length = 0;
  const pb3 = new PixelBuf(120, 80);
  paintLantern(pb3, 50, 60, 0xb13e53, { rects, glow: false });
  assert.equal(rects.length, 1);
  assert.equal(rects[0].kind, 'lantern');
  assert.ok(emisCount(pb3) > 20, `lantern emis px ${emisCount(pb3)}`);
  rects.length = 0;
  const pb4 = new PixelBuf(120, 80);
  paintNeonTube(pb4, 0, 0, 20, 0, 0x73eff7, { rects });
  assert.equal(rects.length, 1);
  assert.equal(rects[0].kind, 'tube');
  assert.ok(emisCount(pb4) >= 21, `tube emis px ${emisCount(pb4)}`);
});

test('T8 lưới S6/S7: ≥2 tầng chơi được (SPEC §12.8), tầng cao ≥4 tile', () => {
  for (const [name, rows] of [['s6', s6Rows()], ['s7', s7Rows()]]) {
    assert.equal(countTiers(rows), 2, `${name} tiers`);
    const heights = tierHeights(rows);
    assert.ok(heights[0] >= 4, `${name} tầng cao ${heights[0]} tile`);
    assert.deepEqual(heights, [8, 4], `${name} cao độ tầng (tile so với mặt đất)`);
  }
});

test('T8 POI stamp có đèn đánh dấu trong cùng scene (L7 — đối chiếu plan)', () => {
  // S6: bệ (508..544) nằm giữa 2 đèn lồng (tâm 503 + 551, y 408).
  assert.equal(S6.STAMP.id, 'bui-vien');
  const s6poi = S6_POIS.find((p) => p.id === 'bui-vien');
  assert.ok(s6poi && s6poi.markers.length >= 2, 'S6 stamp có ≥2 đèn đánh dấu');
  assert.ok(498 + 5 < S6.PEDESTAL.x && 546 + 5 > S6.PEDESTAL.x + S6.PEDESTAL.w,
    'S6: 2 đèn lồng kẹp 2 bên bệ');
  // S7: bệ (468..504) giữa 2 đèn lồng (tâm 463 + 511, y 408) + vòm LED trên đầu.
  assert.equal(S7.STAMP.id, 'cau-anh-sao');
  const s7poi = S7_POIS.find((p) => p.id === 'cau-anh-sao');
  assert.ok(s7poi && s7poi.markers.length >= 3, 'S7 stamp có ≥3 đèn đánh dấu');
  assert.ok(458 + 5 < S7.PEDESTAL.x && 506 + 5 > S7.PEDESTAL.x + S7.PEDESTAL.w,
    'S7: 2 đèn lồng kẹp 2 bên bệ');
  // Đèn đường dọc phố: 6 cái mỗi scene.
  assert.equal(S6.LAMPS.length, 6);
  assert.equal(S7.LAMPS.length, 6);
});

test('T8 C8 fixup r1: dải tường tối sau lưng hero ở spawn + bệ (chuẩn T4)', () => {
  // lum() của ART-BENCHMARK §8 (chuẩn đo T4): plain ratio, không +0.05,
  // không gamma. Đèn đường nhân sáng tường ~1.9x ngay dưới đầu đèn (đo
  // trên PNG commit c4cad8c: #312441 lum 0.160 -> #6a445a lum 0.305) nên
  // màu dải phải đủ tối để sau khi nhân vẫn ≤ 0.743/3.2 = 0.232 (rim hero
  // sáng nhất #d5ba9c lum 0.743, nhắm C8 ≥ 3.2:1): lum(màu) ≤ 0.122.
  const lum = (c) => 0.2126 * (((c >> 16) & 255) / 255)
    + 0.7152 * (((c >> 8) & 255) / 255) + 0.0722 * ((c & 255) / 255);
  for (const [name, color, bands, S, tiers] of [
    ['s6', S6_DARK_BAND_COLOR, S6_DARK_BANDS, S6, S6.TIERS],
    ['s7', S7_DARK_BAND_COLOR, S7_DARK_BANDS, S7, S7.TIERS],
  ]) {
    assert.equal(color, NIGHT_STREET[1], `${name} màu dải = NIGHT_STREET[1]`);
    assert.ok(lum(color) <= 0.122, `${name} lum dải ${lum(color).toFixed(3)} > 0.122`);
    assert.ok(lum(color) * 1.9 <= 0.743 / 3.2, `${name} C8 ước tính sau nhân đèn`);
    // Dải phủ hàng thân hero (world y 410-430, màn hình 200-220) tại
    // spawn và tại bệ đóng dấu.
    const covers = (x) => bands.some((b) => x >= b.x0 && x <= b.x1 && 410 >= b.y0 && 430 <= b.y1);
    assert.ok(covers(S.SPAWN.x + 8), `${name} dải phủ spawn`);
    assert.ok(covers(S.STAMP.cx), `${name} dải phủ bệ`);
    // Không che thềm chơi được (slab y = row*8 .. +8).
    for (const t of tiers) {
      const ty = t.row * 8, tx0 = t.x0 * 8, tx1 = (t.x1 + 1) * 8;
      for (const b of bands) {
        const overlap = !(b.x1 <= tx0 || b.x0 >= tx1 || b.y1 <= ty || b.y0 >= ty + 8);
        assert.ok(!overlap, `${name} dải ${b.x0}-${b.x1} che thềm x${tx0}-${tx1} y${ty}`);
      }
    }
  }
});

test('T8 emitter đã đăng ký trong scene module (đếm sau bake — xem node-run)', () => {
  // Trước khi bake, list rỗng; sau bake (node-run --state) S6 = 24,
  // S7 = 27 — số này kiểm bằng inspect() ở node-run, không assert ở đây
  // vì bake chưa chạy trong test này.
  assert.ok(Array.isArray(S6_EMITTERS) && Array.isArray(S7_EMITTERS));
});
