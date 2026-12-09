// @ts-check
// Palette lock (T1) — Sài Gòn pixel core. Pure data + ramp math only (no DOM):
// this module runs in the browser AND in Node, so `scripts/check-palette.mjs`
// and the page share the exact same spec.
//
// SOURCES (verified live 2026-12-04, NOT invented, NOT from the reference
// artifact — the hex on the reference page was the builder's illustration
// choice, not research data):
//   SG-DAY  = "Sweetie 16" by GrafxKid, Lospec (16 colours)
//             https://lospec.com/palette-list/sweetie-16
//             hex file: https://lospec.com/palette-list/sweetie-16.hex
//   SG-NIGHT = "Jeepers12" by beachboogeyman, Lospec (12 colours, night themed)
//             https://lospec.com/palette-list/jeepers12
//             hex file: https://lospec.com/palette-list/jeepers12.hex
//   INK 0x0b0a0e is NOT from either palette: it is the project's outline ink
//   (DECISIONS.md: darkest dark, no absolute black). Jeepers12 contains a
//   literal 0x000000; that colour is used only for the deep night sky / void,
//   never for outlines.
//   Neon accents (cyan / yellow / red-magenta / green) are taken from SG-DAY
//   itself (Sweetie 16 anchors), not invented: 0x73eff7, 0xffcd75, 0xb13e53,
//   0xa7f070. Jeepers12 has no saturated neon, so night neon reuses the
//   Sweetie accents via litRamp (see NEON_LIT below).
//
// RUNTIME PALETTE: the two envs (DAY / NIGHT) share ONE palette name
// ('saigon'), because blendEnv only runs when both envs share a palette
// name (light.md §17.3). SG-DAY and SG-NIGHT stay separate locked lists
// above; the built palette is their union + the mixed / lit ramps light needs.

import { rampFrom, mixRamps, litRamp, hexToLinear } from '../engine/gfx/palette.js';

/** SG-DAY — Sweetie 16 (GrafxKid, Lospec), 16 colours, dark → light order as published. */
export const SG_DAY = [
  0x1a1c2c, 0x5d275d, 0xb13e53, 0xef7d57, 0xffcd75, 0xa7f070, 0x38b764, 0x257179,
  0x29366f, 0x3b5dc9, 0x41a6f6, 0x73eff7, 0xf4f4f4, 0x94b0c2, 0x566c86, 0x333c57,
];

/** SG-NIGHT — Jeepers12 (beachboogeyman, Lospec), 12 colours, order as published. */
export const SG_NIGHT = [
  0x081431, 0x312441, 0x6a445a, 0x523c52, 0x000000, 0x5a616a,
  0x9ca1a4, 0xbdcacd, 0xb47139, 0x83854a, 0xd5ba9c, 0xbdc6b4,
];

/** Project outline ink (DECISIONS.md) — not a Lospec colour. */
export const INK = 0x0b0a0e;

/** Neon accent colours, from SG-DAY (Sweetie 16) anchors. */
export const NEON = {
  cyan: 0x73eff7,
  yellow: 0xffcd75,
  red: 0xb13e53,
  green: 0xa7f070,
};

// ---- Material ramps (rampFrom, anchors drawn only from SG-DAY / SG-NIGHT) ----
// Day materials — DECISIONS.md §Materials.
export const BRICK = rampFrom([0x5d275d, 0xb13e53, 0xef7d57, 0xffcd75], 5); // gạch đỏ Nhà thờ
export const STUCCO = rampFrom([0xef7d57, 0xffcd75, 0xf4f4f4], 5);           // stucco vàng Bưu điện / Dinh
export const STONE = rampFrom([0x333c57, 0x566c86, 0x94b0c2, 0xf4f4f4], 4);  // đá tre xám-be Dinh
export const ROOF = rampFrom([0xb13e53, 0xef7d57, 0xffcd75], 4);             // ngói đỏ-cam
export const ASPHALT = rampFrom([0x1a1c2c, 0x333c57, 0x566c86, 0x94b0c2], 4); // mặt đường nhựa
export const PAVE = rampFrom([0x566c86, 0x94b0c2, 0xf4f4f4], 3);             // vỉa hè
export const LEAF = rampFrom([0x257179, 0x38b764, 0xa7f070], 4);             // lá cây
export const WATER = rampFrom([0x29366f, 0x3b5dc9, 0x41a6f6, 0x73eff7], 4);  // nước sông
export const SKIN = rampFrom([0xb13e53, 0xef7d57, 0xffcd75], 5);             // da hero (T4: 5 bước cho đủ form tone)
export const HAIR = rampFrom([0x1a1c2c, 0x333c57, 0x5d275d], 4);             // tóc (T4: 4 bước cho đủ form tone)
export const CLOTH = rampFrom([0x1a1c2c, 0x29366f, 0x3b5dc9], 5);            // áo (Dũng, T4: 5 bước)
 // T12a fixup F1 (C4, 2026-12-06): ramp cũ [29366f, 3b5dc9, 41a6f6] — albedo
 // thân áo đúng là navy #29366f (probe Node: body 24px step0 + 2px step2,
 // figure-classify, TRƯỚC lighting) nhưng render DUSK nâng albedo ~+2 bước
 // ramp (29366f -> 3b5dc9, 32499b -> 3e82e0, 3b5dc9 -> 41a6f6; dưới đèn +3
 // bước), nên tone đậm nhất render chỉ còn #3b5dc9 (lum 0.367, C4 2.61:1
 // vs nền #f4f4f4) — navy KHÔNG BAO GIỜ lên hình. Dời ramp xuống 1 anchor:
 // step0 #1a1c2c (SG-DAY, đã có trong palette), base step2 #29366f, top
 // #3b5dc9 — đo render thật sau sửa (spawn fix-f1f2, 2026-12-06): thân
 // áo albedo #1a1c2c render #333c57 chủ đạo 26px (lum 0.235, C4 4.07:1
 // vs #f4f4f4; tone xanh đậm nhất #32499b 5px, 3.30:1). Không thêm màu
 // ngoài SG-DAY; số bước vẫn 5 nên palette budget không đổi
 // (check-palette.mjs PASS lại sau sửa).
export const CLOTH2 = rampFrom([0x5d275d, 0xb13e53, 0xef7d57], 5);           // áo 2 (Trang, T4: 5 bước)

// Night materials — anchors from SG-NIGHT (Jeepers12).
export const NIGHT_SKY = rampFrom([0x081431, 0x312441, 0x6a445a, 0x523c52], 4);
export const NIGHT_WALL = rampFrom([0x312441, 0x523c52, 0x5a616a, 0x9ca1a4], 4);
export const NIGHT_STREET = rampFrom([0x000000, 0x081431, 0x312441], 3);
export const NIGHT_LAMP = rampFrom([0xb47139, 0xd5ba9c, 0xbdcacd], 3);       // đèn vàng ấm đêm
export const NIGHT_LEAF = rampFrom([0x312441, 0x83854a, 0xbdc6b4], 3);

// ---- Lights (linear rgb) ----
// SUN: key colour #fff2d8 from DECISIONS.md (warm-white sun), intensity 1.
// LAMP_DAY: warm lamp from Sweetie 16 yellow, ×1.4 like the starter's lamp.
// NIGHT_LAMP_LIGHT: warm night lamp from Jeepers12 tan, ×1.2.
export const SUN = hexToLinear(0xfff2d8);
export const LAMP_DAY = hexToLinear(0xffcd75).map((c) => c * 1.4);
export const NIGHT_LAMP_LIGHT = hexToLinear(0xd5ba9c).map((c) => c * 1.2);

// ---- Mixed / lit ramps: the colours light makes (light.md §14) ----
// Day: big-area materials × key + warm lamp, 6 steps each.
export const DAY_LIT = mixRamps(
  [BRICK, STUCCO, STONE, ASPHALT, LEAF, WATER],
  [SUN, LAMP_DAY],
  { steps: 6 },
);
// Night: walls + street under the warm night lamp, 5 steps each.
export const NIGHT_LIT = mixRamps(
  [NIGHT_WALL, NIGHT_STREET],
  [NIGHT_LAMP_LIGHT],
  { steps: 5 },
);
// Night neon: each neon colour gets its own litRamp over the night wall
// (DECISIONS.md: one litRamp per emitter colour), 5 steps each.
export const NEON_LIT = [
  litRamp(NIGHT_WALL, hexToLinear(NEON.cyan), { steps: 5 }),
  litRamp(NIGHT_WALL, hexToLinear(NEON.yellow), { steps: 5 }),
  litRamp(NIGHT_WALL, hexToLinear(NEON.red), { steps: 5 }),
];

// ---- The one runtime palette spec ('saigon') ----
export const DAY_RAMPS = { BRICK, STUCCO, STONE, ROOF, ASPHALT, PAVE, LEAF, WATER, SKIN, HAIR, CLOTH, CLOTH2 };
export const NIGHT_RAMPS = { NIGHT_SKY, NIGHT_WALL, NIGHT_STREET, NIGHT_LAMP, NIGHT_LEAF };

export const PALETTE_SPEC = {
  ramps: [
    BRICK, STUCCO, STONE, ROOF, ASPHALT, PAVE, LEAF, WATER, SKIN, HAIR, CLOTH, CLOTH2,
    NIGHT_SKY, NIGHT_WALL, NIGHT_STREET, NIGHT_LAMP, NIGHT_LEAF,
    ...DAY_LIT, ...NIGHT_LIT, ...NEON_LIT,
  ],
  colors: [INK, NEON.cyan, NEON.yellow, NEON.red, NEON.green],
  names: [
    'brick', 'stucco', 'stone', 'roof', 'asphalt', 'pave', 'leaf', 'water', 'skin', 'hair', 'cloth', 'cloth2',
    'night-sky', 'night-wall', 'night-street', 'night-lamp', 'night-leaf',
    ...DAY_LIT.map((_, i) => `day-lit-${i}`),
    ...NIGHT_LIT.map((_, i) => `night-lit-${i}`),
    'neon-cyan-lit', 'neon-yellow-lit', 'neon-red-lit',
  ],
};
