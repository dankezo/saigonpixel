// @ts-check
// Runtime palette for Sài Gòn pixel core (T1).
// The spec lives in palette-spec.js (shared with the Node budget check);
// this module builds + registers the one palette both envs share ('saigon',
// see palette-spec.js for why DAY and NIGHT share a palette name).
import {
  buildPalette, registerPalette,
} from '../engine/pixelcore.js';
import {
  keyLight, mergeEnv, withUrlEnv, hexToLinear,
} from '../engine/pixelcore.js';
import { PALETTE_SPEC, SG_DAY, SG_NIGHT, INK, NEON } from './palette-spec.js';

export { SG_DAY, SG_NIGHT, INK, NEON };
export { DAY_RAMPS, NIGHT_RAMPS } from './palette-spec.js';

/** The built 'saigon' palette (union of SG-DAY + SG-NIGHT + mixed/lit ramps). */
export const PALETTE_SAIGON = buildPalette(PALETTE_SPEC);

/** Register 'saigon' with the renderer. Call once at boot, before any scene. */
export function registerPalettes() {
  registerPalette('saigon', PALETTE_SAIGON);
  return PALETTE_SAIGON;
}

// ---- T8 — env ngày / hoàng hôn / đêm cho blendEnv -------------------------
// Cả 3 env xây từ CÙNG một base qua cùng một STACK.apply(mergeEnv(...), KEY)
// nên có cùng palette name ('saigon') và cùng hình dạng shafts/well/glow —
// điều kiện blendEnv chạy được mà không re-freeze nền mỗi frame (light.md
// §17.3). Chỉ các số (sky, ambient, sun, dark, darkFar, bloom) khác nhau.
// NIGHT theo ARCH §1.5: dark 0.5, darkFar 0.2-0.3, bloom 1.2 / radius 6.
// DUSK = blue hour Nguyễn Huệ: dark 0.32, giữa DAY và NIGHT (round 1 S7:
// light plane 43% vs 21% — DUSK 0.25 quá sáng, tăng lên 0.32).
/** Số tick blend ngày -> đêm (4s @ 60fps, TASKS T8). */
export const BLEND_TICKS = 240;
/** Key mặt trời chung (DECISIONS.md): azimuth 120, elevation 45. */
export const SCENE_KEY = keyLight({ azimuth: 120, elevation: 45 });

const ENV_BASE = {
  palette: 'saigon',
  ambient: { near: [0.2, 0.2, 0.2], far: [0.3, 0.3, 0.3] },
  sun: { color: hexToLinear(0xfff2d8), intensity: 1.0 },
  sky: { top: hexToLinear(0x29366f), bottom: hexToLinear(0x94b0c2) },
  dark: 0,
  darkFar: 0,
  bloom: { threshold: 0.9, intensity: 1.2, radius: 6 },
};

/** Env theo kind — cùng shape, chỉ số khác (xem chú thích trên). */
export function buildSceneEnv(stack, kind) {
  const patch = { ...ENV_BASE };
  if (kind === 'night') {
    patch.sky = { top: hexToLinear(0x081431), bottom: hexToLinear(0x312441) };
    patch.ambient = { near: [0.08, 0.08, 0.1], far: [0.12, 0.1, 0.14] };
    patch.sun = { color: hexToLinear(0x9ca1a4), intensity: 0.25 };
    patch.dark = 0.5;
    patch.darkFar = 0.25;
  } else if (kind === 'dusk') {
    patch.sky = { top: hexToLinear(0x312441), bottom: hexToLinear(0x6a445a) };
    patch.ambient = { near: [0.12, 0.12, 0.14], far: [0.18, 0.16, 0.2] };
    patch.sun = { color: hexToLinear(0xffcd75), intensity: 0.5 };
    patch.dark = 0.32;
    patch.darkFar = 0.18;
  }
  return withUrlEnv(stack.apply(mergeEnv(patch, SCENE_KEY)));
}

/** Tiến trình blend 0..1 theo tick (clamp, 240 tick = 4s). */
export function blendProgress(tick) {
  return Math.max(0, Math.min(1, tick / BLEND_TICKS));
}
