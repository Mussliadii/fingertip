import { CELL, labelBox, labelDots } from "./braille.ts";
import { SHEET, STROKE_MM, type Pt, type Shape, type TactileSpec } from "./spec.ts";

export const isClosed = (s: Shape) => s.kind !== "line";
const f = (n: number) => n.toFixed(2);

/** Closed Catmull-Rom spline through the points, sampled as a polyline. */
function smooth(p: Pt[], steps = 14): Pt[] {
  const n = p.length;
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [p[(i + n - 1) % n], p[i], p[(i + 1) % n], p[(i + 2) % n]];
    for (let k = 0; k < steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t;
      const q = (u: "x" | "y") =>
        0.5 * (2 * b[u] + (c[u] - a[u]) * t + (2 * a[u] - 5 * b[u] + 4 * c[u] - d[u]) * t2 + (3 * b[u] - a[u] - 3 * c[u] + d[u]) * t3);
      out.push({ x: q("x"), y: q("y") });
    }
  }
  return out;
}

/** The outline as a polyline; closed shapes repeat their first point. */
export function outline(s: Shape): Pt[] {
  if (s.kind === "ellipse") {
    const [c, e] = s.points;
    const rx = Math.abs(e.x - c.x), ry = Math.abs(e.y - c.y);
    return Array.from({ length: 73 }, (_, i) => {
      const a = (i / 72) * 2 * Math.PI;
      return { x: c.x + rx * Math.cos(a), y: c.y + ry * Math.sin(a) };
    });
  }
  if (s.kind === "line") return s.points;
  const p = s.kind === "curve" ? smooth(s.points) : s.points;
  return [...p, p[0]];
}

function arrowHead(p: Pt[]): string {
  const tip = p[p.length - 1], from = p[p.length - 2];
  const a = Math.atan2(tip.y - from.y, tip.x - from.x), len = 7;
  const at = (d: number) => `${f(tip.x + len * Math.cos(a + d))},${f(tip.y + len * Math.sin(a + d))}`;
  return `<polygon points="${f(tip.x)},${f(tip.y)} ${at(Math.PI - 0.5)} ${at(Math.PI + 0.5)}" fill="#000"/>`;
}

/** Print-ready art: black swells, white stays flat. */
export function renderSvg(spec: TactileSpec): string {
  const parts: string[] = [];
  for (const s of spec.shapes) {
    if (!isClosed(s)) continue;
    const d = outline(s).map((p) => `${f(p.x)},${f(p.y)}`).join(" ");
    parts.push(`<polygon points="${d}" fill="#fff"/>`);
    if (s.texture !== "none") parts.push(`<polygon points="${d}" fill="${s.texture === "solid" ? "#000" : `url(#${s.texture})`}"/>`);
    parts.push(strokeOf(s, d));
  }
  for (const s of spec.shapes) {
    if (isClosed(s)) continue;
    parts.push(strokeOf(s, s.points.map((p) => `${f(p.x)},${f(p.y)}`).join(" ")));
    if (s.arrow) parts.push(arrowHead(s.points));
  }
  for (const l of spec.labels) {
    const b = labelBox(l), pad = 3; // keeps texture dots from being read as braille
    parts.push(`<rect x="${f(b.x - pad)}" y="${f(b.y - pad)}" width="${f(b.w + 2 * pad)}" height="${f(b.h + 2 * pad)}" fill="#fff"/>`);
    for (const p of labelDots(l)) parts.push(`<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${CELL.dotDiameter / 2}" fill="#000"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET.w}mm" height="${SHEET.h}mm" viewBox="0 0 ${SHEET.w} ${SHEET.h}">
<defs><pattern id="dots" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="0.8"/></pattern>
<pattern id="stripes" width="4.5" height="4.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1" height="4.5"/></pattern></defs>
<rect width="100%" height="100%" fill="#fff"/>
${parts.join("\n")}
</svg>`;
}

function strokeOf(s: Shape, d: string) {
  return `<polyline points="${d}" fill="none" stroke="#000" stroke-width="${STROKE_MM[s.stroke]}" stroke-linejoin="round"${s.dashed ? ' stroke-dasharray="5 3.5"' : ""}/>`;
}
