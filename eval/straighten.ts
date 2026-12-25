// How often does "Straighten paths" work? 300 random diagrams of linked parts, fixed seeds, no AI.
// Run: node eval/straighten.ts
import { writeFileSync } from "node:fs";
import { check } from "../src/core/check.ts";
import { TactileSpec } from "../src/core/spec.ts";
import { measure, straighten, toGraph } from "../src/core/straighten.ts";

function random(seed: number) { return () => (seed = (seed * 48271) % 2147483647) / 2147483647; }

/** Boxes scattered without touching, joined into one connected diagram with 0 to 2 extra links. */
export function diagram(seed: number): TactileSpec {
  const rnd = random(seed * 7919 + 13), n = 4 + (seed % 7), at: { x: number; y: number }[] = [];
  for (let tries = 0; at.length < n && tries < 20_000; tries++) {
    const p = { x: 32 + rnd() * 233, y: 26 + rnd() * 158 };
    if (at.every((q) => Math.abs(p.x - q.x) > 42 || Math.abs(p.y - q.y) > 30)) at.push(p);
  }
  const links = new Map<string, [number, number]>();
  const join = (a: number, b: number) => { if (a !== b) links.set([a, b].sort((x, y) => x - y).join(), [a, b]); };
  for (let i = 1; i < at.length; i++) join(i, Math.floor(rnd() * i));
  for (let i = 0; i < seed % 3; i++) join(Math.floor(rnd() * at.length), Math.floor(rnd() * at.length));
  const W = 15, H = 9;
  const edge = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const dx = b.x - a.x, dy = b.y - a.y, k = Math.min((W + 4) / Math.abs(dx || 1e-9), (H + 4) / Math.abs(dy || 1e-9));
    return { x: a.x + dx * k, y: a.y + dy * k };
  };
  return TactileSpec.parse({
    title: `Random diagram ${seed}`, omitted: [],
    shapes: [
      ...at.map((p, i) => ({ id: `n${i}`, name: `Part ${i}`, kind: "polygon", stroke: "medium", dashed: false, arrow: false, texture: "none", points: [[-W, -H], [W, -H], [W, H], [-W, H]].map(([x, y]) => ({ x: p.x + x, y: p.y + y })) })),
      ...[...links.values()].map(([a, b], i) => ({ id: `l${i}`, name: `Arrow ${i}`, kind: "line", stroke: "medium", dashed: false, arrow: true, texture: "none", points: [edge(at[a], at[b]), edge(at[b], at[a])] })),
    ],
    labels: at.map((p, i) => ({ code: String.fromCharCode(97 + i), meaning: `part ${i}`, x: p.x - 2, y: p.y - 3.3 })),
  });
}

if (import.meta.main) {
  const N = 300, sum = { diagrams: N, notReadAsLinks: 0, alreadyStraight: 0, noBetterLayout: 0, straightened: 0, fullyStraight: 0, slantedBefore: 0, slantedAfter: 0, crossingsBefore: 0, crossingsAfter: 0, bendsAfter: 0, linksChanged: 0, ruleBreaksAfter: 0 };
  const ms: number[] = [], bySize: Record<string, string> = {}, tally: Record<number, [number, number]> = {};
  for (let seed = 1; seed <= N; seed++) {
    const spec = diagram(seed), g = toGraph(spec);
    if (!g) { sum.notReadAsLinks++; continue; }
    const m = measure(g), t = performance.now(), r = straighten(spec);
    ms.push(performance.now() - t);
    const c = (tally[g.nodes.length] ??= [0, 0]);
    c[1]++;
    if (!r) { if (m.slanted + m.crossings === 0) sum.alreadyStraight++; else sum.noBetterLayout++; continue; }
    c[0]++;
    sum.straightened++;
    sum.slantedBefore += r.before.slanted; sum.slantedAfter += r.after.slanted;
    sum.crossingsBefore += r.before.crossings; sum.crossingsAfter += r.after.crossings;
    sum.bendsAfter += r.after.bends;
    if (r.after.slanted + r.after.crossings + r.after.bends === 0) sum.fullyStraight++;
    if (toGraph(r.spec)!.links.some((l, i) => l.from !== g.links[i].from || l.to !== g.links[i].to)) sum.linksChanged++;
    sum.ruleBreaksAfter += check(r.spec).length;
  }
  for (const [n, [a, b]] of Object.entries(tally)) bySize[n] = `${a} of ${b}`;
  ms.sort((a, b) => a - b);
  const out = { ...sum, straightenedByNumberOfParts: bySize, medianMs: Math.round(ms[ms.length >> 1]), slowestMs: Math.round(ms[ms.length - 1]) };
  writeFileSync("eval/results-straighten.json", JSON.stringify(out, null, 1));
  console.log(out);
}
