import { labelBox } from "./braille.ts";
import { check } from "./check.ts";
import { isClosed } from "./render.ts";
import { SHEET, type Label, type Pt, type Shape, type TactileSpec } from "./spec.ts";

/**
 * Lays a diagram of linked parts out again so that its paths run level or upright.
 * Plain code, no AI: read the sheet as a graph, search for a grid layout, draw it, then check it.
 */
export interface Link { shape: Shape; from: number; to: number }
export interface Graph { nodes: Shape[]; links: Link[] }
export interface Measure { slanted: number; bends: number; crossings: number }
export interface Result { spec: TactileSpec; before: Measure; after: Measure }

const COLS = 5, ROWS = 4, REACH = 10, GAP = 4, MAX_NODES = 12;
const box = (s: Shape) => {
  if (s.kind === "ellipse") {
    const [c, r] = s.points, rx = Math.abs(r.x - c.x), ry = Math.abs(r.y - c.y);
    return { x0: c.x - rx, x1: c.x + rx, y0: c.y - ry, y1: c.y + ry };
  }
  const xs = s.points.map((p) => p.x), ys = s.points.map((p) => p.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};
const away = (b: ReturnType<typeof box>, p: Pt) => Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.y0 - p.y, 0, p.y - b.y1));

/** The sheet as parts and links, or null when position carries meaning (maps, charts, drawings of real things). */
export function toGraph(spec: TactileSpec): Graph | null {
  const nodes = spec.shapes.filter(isClosed), lines = spec.shapes.filter((s) => !isClosed(s));
  if (nodes.length < 3 || nodes.length > MAX_NODES || lines.length < 2) return null;
  if (nodes.some((s) => s.points.length < 2) || lines.some((s) => s.points.length < 2)) return null;
  const boxes = nodes.map(box);
  // Parts that touch, overlap or sit inside each other show a real arrangement, so they must not be moved.
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1) < 2 && Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1) < 2) return null;
    }
  const seen = new Set<string>(), used = new Set<number>(), links: Link[] = [];
  for (const shape of lines) {
    const [from, to] = [shape.points[0], shape.points[shape.points.length - 1]].map((p) => {
      const d = boxes.map((b) => away(b, p)), k = d.indexOf(Math.min(...d));
      return d[k] <= REACH ? k : -1;
    });
    const pair = [from, to].sort((a, b) => a - b).join();
    if (from < 0 || to < 0 || from === to || seen.has(pair)) return null;
    seen.add(pair);
    used.add(from).add(to);
    links.push({ shape, from, to });
  }
  if (used.size < nodes.length || links.filter((l) => l.shape.arrow).length * 2 < links.length) return null;
  return { nodes, links };
}

const crosses = (a: Pt, b: Pt, c: Pt, d: Pt) => {
  const side = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
};

/** Counted from the drawn lines alone, so it judges any sheet the same way, whoever laid it out. */
export function measure({ links }: Graph): Measure {
  const parts = links.map(({ shape: { points: p } }) => p.slice(1).map((q, i) => [p[i], q] as const));
  let crossings = 0;
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length; j++)
      for (const [a, b] of parts[i]) for (const [c, d] of parts[j]) if (crosses(a, b, c, d)) crossings++;
  return {
    slanted: parts.filter((p) => p.some(([a, b]) => Math.min(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) > 2)).length,
    bends: parts.reduce((n, p) => n + p.length - 1, 0),
    crossings,
  };
}
const effort = (m: Measure) => 10 * m.slanted + 10 * m.crossings + 3 * m.bends;

type Cell = number; // row * COLS + column
const col = (c: Cell) => c % COLS, row = (c: Cell) => Math.floor(c / COLS);
/** Cells from a to b along one row or column, both ends included. */
function run(a: Cell, b: Cell): Cell[] {
  const step = row(a) === row(b) ? Math.sign(b - a) : Math.sign(b - a) * COLS, out = [a];
  for (let c = a; c !== b;) out.push((c += step));
  return out;
}

/** Routes every link through free cells. A stretch between two cells carries at most one link. */
function route(at: Cell[], graph: Graph): { cost: number; corners: (Cell | null)[] } {
  const taken = new Set(at), edges = new Set<number>(), through = new Map<Cell, number>(), corners: (Cell | null)[] = graph.links.map(() => null);
  const edge = (a: Cell, b: Cell) => Math.min(a, b) * 100 + Math.max(a, b);
  let cost = 0;
  const price = (path: Cell[]) => {
    let c = 0;
    for (let i = 1; i < path.length; i++) {
      if (edges.has(edge(path[i - 1], path[i]))) return Infinity;
      if (i < path.length - 1) { if (taken.has(path[i])) return Infinity; c += 100 * (through.get(path[i]) ?? 0); }
    }
    return c;
  };
  const lay = (path: Cell[]) => path.forEach((c, i) => {
    if (i) edges.add(edge(path[i - 1], c));
    if (i && i < path.length - 1) through.set(c, (through.get(c) ?? 0) + 1);
  });
  const level = (l: Link) => row(at[l.from]) === row(at[l.to]) || col(at[l.from]) === col(at[l.to]);
  const order = graph.links.map((_, i) => i).sort((i, j) => Number(level(graph.links[j])) - Number(level(graph.links[i])));
  for (const i of order) {
    const a = at[graph.links[i].from], b = at[graph.links[i].to];
    const options = level(graph.links[i]) ? [{ corner: null, path: run(a, b), c: 0 }]
      : [row(a) * COLS + col(b), row(b) * COLS + col(a)].map((corner) => ({ corner, path: [...run(a, corner), ...run(corner, b).slice(1)], c: 30 }));
    let best: { corner: Cell | null; path: Cell[]; c: number } | undefined;
    for (const o of options) { const c = o.c + price(o.path); if (c < (best?.c ?? Infinity)) best = { ...o, c }; }
    if (!best) { cost += 1000; continue; }
    cost += best.c;
    corners[i] = best.corner;
    lay(best.path);
  }
  return { cost, corners };
}

/** Same input, same answer: the search uses a fixed seed. */
function random(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function search(graph: Graph): { at: Cell[]; corners: (Cell | null)[] } | null {
  const centres = graph.nodes.map((s) => { const b = box(s); return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; });
  const n = centres.length;
  const total = (at: Cell[]) => {
    let c = route(at, graph).cost + 2 * (new Set(at.map(col)).size + new Set(at.map(row)).size);
    // Mild pull towards the source: what was above stays above, what was left stays left.
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const dx = centres[j].x - centres[i].x, dy = centres[j].y - centres[i].y;
        if (Math.abs(dx) > 15 && Math.sign(dx) * (col(at[j]) - col(at[i])) < 0) c += 1;
        if (Math.abs(dy) > 15 && Math.sign(dy) * (row(at[j]) - row(at[i])) < 0) c += 1;
      }
    return c;
  };
  let best: Cell[] = [], bestCost = Infinity;
  for (let start = 0; start < 6; start++) {
    const rnd = random(start + 1), free = Array.from({ length: COLS * ROWS }, (_, i) => i);
    // Each part starts in the free cell nearest to where it was drawn.
    let at = centres.map((p) => {
      const want = (c: Cell) => Math.hypot(col(c) - (p.x / SHEET.w) * COLS + 0.5, row(c) - (p.y / SHEET.h) * ROWS + 0.5) + rnd() * start * 0.4;
      const k = free.map(want).reduce((m, v, i, all) => (v < all[m] ? i : m), 0);
      return free.splice(k, 1)[0];
    });
    let cost = total(at);
    for (let i = 0, steps = 5000; i < steps; i++) {
      const heat = 60 * (1 - i / steps) ** 2 + 0.3, a = Math.floor(rnd() * n), cell = Math.floor(rnd() * COLS * ROWS), b = at.indexOf(cell);
      if (b === a) continue;
      const next = [...at];
      if (b >= 0) next[b] = at[a];
      next[a] = cell;
      const c = total(next);
      if (c <= cost || rnd() < Math.exp((cost - c) / heat)) { at = next; cost = c; }
      if (cost < bestCost) { best = [...at]; bestCost = cost; }
    }
  }
  return bestCost < 1000 ? { at: best, corners: route(best, graph).corners } : null;
}

/** Null when the sheet is not a diagram of links, or when no better layout that keeps the rules was found. */
export function straighten(spec: TactileSpec): Result | null {
  const graph = toGraph(spec);
  if (!graph) return null;
  const before = measure(graph), found = effort(before) ? search(graph) : null;
  if (!found) return null;
  const { nodes, links } = graph, { at, corners } = found;

  // Give each braille code to the part or link it is nearest to.
  const nodeCodes = nodes.map((): Label[] => []), linkCodes = links.map((): Label[] => []);
  for (const l of spec.labels) {
    const b = labelBox(l), mid = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const toNode = nodes.map((s) => away(box(s), mid));
    const toLink = links.map(({ shape: { points: p } }) => Math.min(...p.slice(1).map((q, i) => {
      const a = p[i], len = (q.x - a.x) ** 2 + (q.y - a.y) ** 2 || 1, t = Math.min(1, Math.max(0, ((mid.x - a.x) * (q.x - a.x) + (mid.y - a.y) * (q.y - a.y)) / len));
      return Math.hypot(mid.x - a.x - t * (q.x - a.x), mid.y - a.y - t * (q.y - a.y));
    })));
    const n = Math.min(...toNode), k = Math.min(...toLink);
    if (n <= k) nodeCodes[toNode.indexOf(n)].push(l); else linkCodes[toLink.indexOf(k)].push(l);
  }
  if ([...nodeCodes, ...linkCodes].some((c) => c.length > 1)) return null;

  const used = { c: [...new Set(at.map(col))].sort((a, b) => a - b), r: [...new Set(at.map(row))].sort((a, b) => a - b) };
  const maxW = used.c.length > 4 ? 32 : 44, maxH = used.r.length > 3 ? 18 : 24;
  const size = nodes.map((s) => { const b = box(s), k = Math.min(1, maxW / (b.x1 - b.x0), maxH / (b.y1 - b.y0)); return { k, w: (b.x1 - b.x0) * k, h: (b.y1 - b.y0) * k, b }; });
  const codeW = nodeCodes.map((c) => (c[0] ? labelBox(c[0]).w : 0));
  // A code sits above its part, left of the middle, so a path leaving the top never touches it.
  const left = Math.max(...size.map((s, i) => Math.max(s.w / 2, codeW[i] && codeW[i] + 4.6))), right = Math.max(...size.map((s) => s.w / 2));
  const head = nodeCodes.some((c) => c.length) ? 10.6 : 0, half = Math.max(...size.map((s) => s.h / 2));
  const spread = (k: number, count: number, lo: number, hi: number) => (count === 1 ? (lo + hi) / 2 : lo + ((hi - lo) * k) / (count - 1));
  const m = SHEET.margin + 1;
  const place = (c: Cell): Pt => ({
    x: spread(used.c.indexOf(col(c)), used.c.length, m + left, SHEET.w - m - right),
    y: spread(used.r.indexOf(row(c)), used.r.length, m + head + half, SHEET.h - m - half),
  });

  const moved = new Map<Shape, Shape>(), labels = new Map<Label, Label>();
  nodes.forEach((s, i) => {
    const p = place(at[i]), { k, b, w, h } = size[i], cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    moved.set(s, { ...s, points: s.points.map((q) => ({ x: p.x + (q.x - cx) * k, y: p.y + (q.y - cy) * k })) });
    const code = nodeCodes[i][0];
    if (code) labels.set(code, { ...code, x: Math.min(p.x - w / 2, p.x - codeW[i] - 4.6), y: p.y - h / 2 - 10.6 });
  });
  links.forEach(({ shape, from, to }, i) => {
    const a = place(at[from]), b = place(at[to]), corner = corners[i] === null ? null : place(corners[i]);
    const leave = (p: Pt, n: number, towards: Pt): Pt => ({
      x: p.x + Math.sign(Math.round(towards.x - p.x)) * (size[n].w / 2 + GAP),
      y: p.y + Math.sign(Math.round(towards.y - p.y)) * (size[n].h / 2 + GAP),
    });
    const points = [leave(a, from, corner ?? b), ...(corner ? [corner] : []), leave(b, to, corner ?? a)];
    moved.set(shape, { ...shape, points });
    const code = linkCodes[i][0];
    if (code) {
      const p = points[0], q = points[1], c = labelBox(code), upright = Math.abs(p.x - q.x) < 1;
      labels.set(code, upright ? { ...code, x: p.x + 4.6, y: (p.y + q.y - c.h) / 2 } : { ...code, x: (p.x + q.x - c.w) / 2, y: p.y - 4.6 - c.h });
    }
  });
  const note = "Parts were moved so that paths run straight. The links are the same";
  const next: TactileSpec = {
    ...spec,
    shapes: spec.shapes.map((s) => moved.get(s)!),
    labels: spec.labels.map((l) => labels.get(l)!),
    omitted: spec.omitted.includes(note) ? spec.omitted : [...spec.omitted, note],
  };
  // Never trust the search: read the new sheet back and compare it with the old one.
  const again = toGraph(next);
  if (!again || again.links.some((l, i) => l.from !== links[i].from || l.to !== links[i].to)) return null;
  const after = measure(again);
  if (effort(after) >= effort(before) || check(next).length > check(spec).length) return null;
  return { spec: next, before, after };
}
