import { labelBox } from "./braille.ts";
import type { Pt, TactileSpec } from "./spec.ts";

/**
 * What one still fingertip can feel: a 14 mm disc, blurred so detail under about 1.5 mm merges.
 * Simplifications: no pressure, no movement cues, one finger.
 */
export const FINGER = { diameter: 14, blurSigma: 0.6, pxPerMm: 8 } as const;
export const MAX_POINTS = 12;

/** Braille under the finger. We assume a fluent reader, so the code comes back as text. */
export function brailleAt(spec: TactileSpec, p: Pt): string[] {
  return spec.labels.filter((l) => {
    const b = labelBox(l);
    return Math.hypot(b.x + b.w / 2 - p.x, b.y + b.h / 2 - p.y) <= FINGER.diameter / 2 + b.w / 4;
  }).map((l) => l.code);
}
