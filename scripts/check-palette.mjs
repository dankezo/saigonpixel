// @ts-check
// T1 budget check: counts the 'saigon' palette BEFORE any sprite is drawn.
// Usage: node scripts/check-palette.mjs   (run from the project root)
// Exits non-zero when the palette is over the 256-colour cap.
import { paletteBudget } from '../engine/gfx/palette.js';
import { PALETTE_SPEC } from '../src/palette-spec.js';

const b = paletteBudget(PALETTE_SPEC);
console.log(b.message);
for (const r of b.ramps) console.log(`  ${r.name}: size ${r.size}, adds ${r.adds}`);
console.log(`  near-twins (Oklab < 0.012): ${b.twins}`);
console.log(`  total colours: ${b.count} / 256 (left: ${b.left}) — ok: ${b.ok}`);
// Material rows: 0 at T1. No material is registered yet (no sprite is drawn
// before the palette lock); the ≤32-row budget is checked again when the
// first materials are created (T2 test strip).
console.log('  material rows registered: 0 / 32 (no materials yet at T1)');
if (!b.ok) {
  console.error('paletteBudget: FAIL — over 256 colours, STOP, do not draw sprites.');
  process.exit(1);
}
console.log('paletteBudget: PASS');
