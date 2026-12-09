// @ts-check
// Test-strip recipe (T2, P1) — MAI NGOI (pitched tile roof).
// The one shape the strip proves, reused later by every landmark with a
// roof (Ben Thanh, Thien Hau, Binh Tay, Nha tho, Nha Rong...).
//
// Why the roof, not the brick wall: it is the riskiest primitive in the
// game in one surface — a tilted plane (formPlane pitch + yaw) + horizontal
// ridges (formRidged) + overlapping scales (pattern 'scales') + a form
// caster (OCC_CAST). A brick wall is flat + courses, already proven by the
// starter's back wall. Lock the roof here; every later roof inherits it.
//
// A roof is TWO surfaces (two faces of one fold): the left slope faces
// left, the right slope faces right, so the key separates them by its own
// normals. Drawn as one face-on rectangle the courses would read as
// upright boards (surfaces.md §3).
import {
  setFrame, shapePoly, shapeRect, formPlane, formRidged, formFlat,
  patternOf, paintSurface, OCC_CAST, Z,
} from '../engine/pixelcore.js';

/**
 * Paint a gable roof on a layer.
 * @param {any} pb the layer (PixelBuf)
 * @param {ReturnType<typeof setFrame>} S the frame scale
 * @param {{ apex: [number, number], eaveL: [number, number], eaveR: [number, number] }} box
 *   apex = ridge peak, eaveL/eaveR = the two eave ends (same y as the wall top)
 * @param {{ ramp: number[], seed?: number, body?: number }} o
 * @returns {{ left: number, right: number }} px written per slope
 */
export function paintRoof(pb, S, box, o) {
  const { apex, eaveL, eaveR } = box;
  const seed = o.seed ?? 7;
  const px = S.px;
  // Tile courses run HORIZONTAL (along u), one ridge per course.
  // DECISIONS.md: ridged ngang, period ~4px (as at a 360px short side).
  // formRidged drops out under 3 screen px, so period is px(6) = ~4-5px
  // on the 480x270 frame — the smallest period that still reads.
  const ridged = (base) => formRidged(base, { along: 'u', profile: 'round', period: px(6) });
  const mat = {
    ramp: o.ramp,
    body: o.body ?? 2, // mid-tone: leave steps above/below for the key + pattern
    pattern: patternOf('scales', { cell: [px(8), px(6)], seed }),
    wear: 0.15,
    occ: OCC_CAST, // a form caster: keeps its own light, throws a cast shadow
    seed,
  };
  // Left slope: faces left (yaw +40) and up (pitch 35).
  const left = shapePoly([...apex, ...eaveL, apex[0], eaveL[1]]);
  const nL = paintSurface(pb, left,
    ridged(formPlane({ origin: apex, pitch: 35, yaw: 40 })), mat, { z: Z.PROP });
  // Right slope: faces right (yaw -40) and up (pitch 35).
  const right = shapePoly([...apex, ...eaveR, apex[0], eaveR[1]]);
  const nR = paintSurface(pb, right,
    ridged(formPlane({ origin: apex, pitch: 35, yaw: -40 })), mat, { z: Z.PROP });
  // Ridge cap: one flat strip along the peak, darkest step of the ramp,
  // so the fold reads at 1x even where the two slopes meet.
  const capH = 3;
  paintSurface(pb, shapeRect(apex[0] - 2, apex[1] - 1, 4, capH),
    formFlat(), { ramp: o.ramp, body: 0, occ: OCC_CAST, seed }, { z: Z.PROP });
  return { left: nL, right: nR };
}
