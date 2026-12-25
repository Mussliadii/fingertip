import { labelBox, toCells } from "./braille.ts";
import { isClosed, outline } from "./render.ts";
import { SHEET, type Pt, type TactileSpec } from "./spec.ts";

/** 3 mm (1/8 in) is the clearance BANA gives around labels and point symbols. */
export const CLEARANCE = 3;
const MIN_SIZE = 8;

export interface Issue { rule: string; where: string; detail: string }

function resample(p: Pt[], step = 1): Pt[] {
  const out: Pt[] = [];
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
    for (let k = 0; k < n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  if (p.length) out.push(p[p.length - 1]);
  return out;
}

export function check(spec: TactileSpec): Issue[] {
  const issues: Issue[] = [];
  const add = (rule: string, where: string, detail: string) => issues.push({ rule, where, detail });
  const drawable = spec.shapes.filter((s) => {
    const min = { ellipse: 2, polygon: 3, curve: 3, line: 2 }[s.kind];
    if (s.points.length >= min) return true;
    add("geometry", s.id, `${s.kind} needs at least ${min} points`);
    return false;
  });
  const lines = drawable.map((s) => ({ s, pts: resample(outline(s)) }));

  for (const { s, pts } of lines) {
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    if (x0 < SHEET.margin || y0 < SHEET.margin || x1 > SHEET.w - SHEET.margin || y1 > SHEET.h - SHEET.margin)
      add("margin", s.id, `leaves the ${SHEET.margin} mm margin`);
    if (isClosed(s) && Math.min(x1 - x0, y1 - y0) < MIN_SIZE)
      add("size", s.id, `is ${Math.min(x1 - x0, y1 - y0).toFixed(1)} mm across; needs ${MIN_SIZE}`);
  }

  // Two outlines may cross or share an edge. Running side by side under 3 mm apart feels like one line.
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++) {
      // Measured from both sides: a small dot on the end of a line is a join, not two parallel lines.
      const beside = (a: Pt[], b: Pt[]) => a.filter((p) => {
        const d = Math.min(...b.map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
        return d > 0.8 && d < CLEARANCE;
      }).length;
      const near = Math.min(beside(lines[i].pts, lines[j].pts), beside(lines[j].pts, lines[i].pts));
      if (near > 10) add("gap", `${lines[i].s.id} / ${lines[j].s.id}`, `run closer than ${CLEARANCE} mm for about ${near} mm`);
    }

  const boxes = spec.labels.flatMap((l) => {
    try { toCells(l.code); } catch (e) { add("braille", l.code, (e as Error).message); return []; }
    if (l.code.length < 1 || l.code.length > 3) add("braille", l.code, "codes are 1 to 3 characters");
    return [{ l, b: labelBox(l) }];
  });
  const gapTo = (b: ReturnType<typeof labelBox>, p: Pt) =>
    Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.w), Math.max(b.y - p.y, 0, p.y - b.y - b.h));
  boxes.forEach(({ l, b }, i) => {
    if (b.x < SHEET.margin || b.y < SHEET.margin || b.x + b.w > SHEET.w - SHEET.margin || b.y + b.h > SHEET.h - SHEET.margin)
      add("margin", `label ${l.code}`, "leaves the margin");
    for (const { s, pts } of lines) {
      const d = Math.min(...pts.map((p) => gapTo(b, p)));
      if (d < CLEARANCE) add("label", `label ${l.code} / ${s.id}`, `${d.toFixed(1)} mm from the line; needs ${CLEARANCE}`);
    }
    for (const { l: m, b: c } of boxes.slice(i + 1)) {
      const dx = Math.max(b.x - c.x - c.w, c.x - b.x - b.w), dy = Math.max(b.y - c.y - c.h, c.y - b.y - b.h);
      if (Math.max(dx, dy) < CLEARANCE) add("label", `label ${l.code} / label ${m.code}`, "too close together");
    }
  });
  const meaning = new Map<string, string>();
  for (const l of spec.labels) {
    if (meaning.has(l.code) && meaning.get(l.code) !== l.meaning) add("key", l.code, "one code has two meanings");
    meaning.set(l.code, l.meaning);
  }
  return issues;
}
