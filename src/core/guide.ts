import { labelBox } from "./braille.ts";
import { isClosed, outline } from "./render.ts";
import { SHEET, type Pt, type Shape, type TactileSpec } from "./spec.ts";

const bounds = (p: Pt[]) => {
  const xs = p.map((q) => q.x), ys = p.map((q) => q.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};

/** Where on the sheet, in words a teacher can say aloud. */
export function place(p: Pt): string {
  const col = p.x < SHEET.w / 3 ? "left" : p.x > (2 * SHEET.w) / 3 ? "right" : "";
  const row = p.y < SHEET.h / 3 ? "top" : p.y > (2 * SHEET.h) / 3 ? "bottom" : "";
  return [row, col].filter(Boolean).join(" ") || "centre";
}

/** "Cell wall" reads better mid-sentence as "cell wall"; "DNA" keeps its capitals. */
const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

const feel = (s: Shape) => [
  { thin: "thin outline", medium: "medium outline", thick: "thick outline" }[s.stroke],
  { none: "smooth inside", dots: "dotted inside", stripes: "striped inside", solid: "solid raised patch" }[s.texture],
].join(", ");

export interface Step { id: string; text: string }

/** A route for guiding a student's hand: the frame first, then areas from large to small, then lines. */
export function guide(spec: TactileSpec): Step[] {
  const areas = spec.shapes.filter(isClosed).map((s) => ({ s, b: bounds(outline(s)) }))
    .map((a) => ({ ...a, w: a.b.x1 - a.b.x0, h: a.b.y1 - a.b.y0 })).sort((a, b) => b.w * b.h - a.w * a.h);
  const steps: Step[] = areas.map(({ s, b, w, h }, i) => {
    const mid = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
    const frame = i === 0 && w > SHEET.w * 0.6 && h > SHEET.h * 0.6;
    return { id: s.id, text: frame
      ? `Start with both hands on the outer edge. This is the ${lower(s.name)}: ${feel(s)}. Follow it all the way round.`
      : `Move to the ${place(mid)}. Find the ${lower(s.name)}: ${feel(s)}, about ${Math.round(w / 10) || 1} by ${Math.round(h / 10) || 1} cm.` };
  });
  for (const s of spec.shapes) {
    if (isClosed(s) || s.points.length < 2) continue;
    const a = s.points[0], b = s.points[s.points.length - 1];
    if (Math.hypot(a.x - b.x, a.y - b.y) < 15) continue;
    steps.push({ id: s.id, text: `Follow the ${s.dashed ? "dashed " : ""}line for ${lower(s.name)}, from the ${place(a)} to the ${place(b)}.${s.arrow ? " It ends in an arrowhead." : ""}` });
  }
  return steps;
}

export const keyOf = (spec: TactileSpec) => [...new Map(spec.labels.map((l) => [l.code, l.meaning]))];
export const labelCentre = (l: TactileSpec["labels"][number]): Pt => { const b = labelBox(l); return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; };
