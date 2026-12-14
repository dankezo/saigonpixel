// @ts-check
// Composite / shade — SPLIT 2026-12-10 (Intel HD 4600 black screen: the single program failed to LINK on
// that GPU's D3D11 compiler with an empty info log). The old COMPOSITE_FS (826 lines: point-light shadow
// marches + rim-plane loops + area glow + shaft beams + sky levels in one program) is gone; the two
// halves live in shaders/light.glsl.js (LIGHT_FS: ambient + sun + GI + point lights + materials → lit)
// and shaders/air.glsl.js (AIR_FS: sky + fog + shafts + area glow + rim → hdr). Together they compute
// exactly what the old composite computed — see those files. This module stays as the entry point so
// existing imports (renderer.js MAX_AREAS, passes/composite.js) keep working.
export { MAX_POINTS, MAX_AREAS, LIGHT_FS } from './light.glsl.js';
export { AIR_FS } from './air.glsl.js';
