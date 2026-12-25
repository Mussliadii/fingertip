// Step 2: does the touch test notice a wrong sheet?
// Fixed before any result was seen:
// - Two faulty copies per diagram: one label swap, one drawing fault. A seed picks which parts, not a person.
// - A sheet is flagged when any of the 9 answers differs from the source diagram ("cannot tell" counts as different).
// - Pass: at least 7 of 10 faulty sheets flagged and at most 1 of 5 correct sheets flagged.
// - Also reported: the same with only the questions that could not be guessed, and what the layout rules catch.
import { existsSync, writeFileSync } from "node:fs";
import { check } from "../src/core/check.ts";
import { grade, read, shuffled } from "../src/core/reader.ts";
import { renderSvg } from "../src/core/render.ts";
import { SHEET, type TactileSpec } from "../src/core/spec.ts";
import { QUESTIONS } from "./questions.ts";
import { ai, load, saveBudget } from "./setup.ts";

const SEED = "fingertip-1", ROUNDS = 6;

/** Parts a fault may hit: shape ids that belong together, and the label that goes with them. */
const PARTS: Record<string, { ids: string[]; code?: string }[]> = {
  cell: [{ ids: ["chloroplast1"], code: "ch" }, { ids: ["chloroplast2"] }, { ids: ["chloroplast3"] }, { ids: ["chloroplast4"] }, { ids: ["vacuole"], code: "v" }, { ids: ["nucleus", "nucleolus1", "nucleolus2"], code: "n" }, { ids: ["nucleolus1"] }, { ids: ["nucleolus2"] }],
  circuit: [{ ids: ["p", "p1", "p2"], code: "lp" }, { ids: ["q", "q1", "q2"], code: "lq" }, { ids: ["r", "r1", "r2"], code: "lr" }, { ids: ["s1", "s2", "s3"], code: "sw" }, { ids: ["re"], code: "re" }, { ids: ["b1", "b2"], code: "ba" }],
  chart: ["jan", "feb", "mar", "apr", "may", "jun"].map((m) => ({ ids: [`bar_${m}`] })),
  web: ["algae_snail", "algae_beetle", "reeds_beetle", "reeds_duck", "snail_fish", "beetle_fish", "fish_heron", "duck_heron"].map((a) => ({ ids: [a] })),
  map: [{ ids: ["lake"], code: "la" }, { ids: ["river"], code: "ri" }, { ids: ["mountain1", "mountain2"], code: "mo" }, { ids: ["road"], code: "ro" }, { ids: ["arda"], code: "ar" }, { ids: ["belu"], code: "be" }],
};
const SWAPPABLE: Record<string, string[]> = {
  cell: ["ch", "v", "n", "nu"], circuit: ["lp", "lq", "lr", "sw", "re", "ba"], chart: ["jan", "feb", "mar", "apr", "may", "jun"],
  web: ["he", "fi", "du", "sn", "be", "al", "re"], map: ["la", "mo", "ri", "ro", "ar", "be"],
};
const OTHER = { cell: "mirror", circuit: "mirror", map: "mirror", chart: "halve", web: "reverse" } as Record<string, string>;

function swapLabels(name: string, spec: TactileSpec) {
  const s = structuredClone(spec), [a, b] = shuffled(SWAPPABLE[name], `${SEED}${name}swap`);
  const la = s.labels.find((l) => l.code === a)!, lb = s.labels.find((l) => l.code === b)!;
  [la.code, la.meaning, lb.code, lb.meaning] = [lb.code, lb.meaning, la.code, la.meaning];
  return { spec: s, fault: `labels ${a} and ${b} swapped` };
}

function breakDrawing(name: string, spec: TactileSpec) {
  const s = structuredClone(spec);
  const part = shuffled(PARTS[name], `${SEED}${name}part`)[0], kind = shuffled(["delete", OTHER[name]], `${SEED}${name}kind`)[0];
  const hit = s.shapes.filter((x) => part.ids.includes(x.id));
  if (hit.length !== part.ids.length) throw new Error(`${name}: missing ${part.ids}`);
  if (kind === "delete") {
    s.shapes = s.shapes.filter((x) => !hit.includes(x));
    s.labels = s.labels.filter((l) => l.code !== part.code);
  } else if (kind === "reverse") hit[0].points.reverse();
  else if (kind === "halve") {
    const ys = hit[0].points.map((p) => p.y), top = Math.min(...ys), mid = (top + Math.max(...ys)) / 2;
    for (const p of hit[0].points) if (p.y === top) p.y = mid;
  } else {
    for (const x of hit) for (const p of x.points) p.x = SHEET.w - p.x;
    for (const l of s.labels) if (l.code === part.code) l.x = SHEET.w - l.x - 8;
  }
  return { spec: s, fault: `${kind} ${part.ids.join("+")}` };
}

const jobs = Object.keys(QUESTIONS).flatMap((name) => {
  const { spec } = load(`eval/out/${name}-sheet.json`) as { spec: TactileSpec };
  const base = new Set(check(spec).map((i) => i.rule + i.where));
  return [{ id: "correct", spec, fault: "" }, { id: "swap", ...swapLabels(name, spec) }, { id: "drawing", ...breakDrawing(name, spec) }]
    .map((j) => ({ ...j, name, file: `eval/out/fault-${name}-${j.id}.json`, rules: check(j.spec).some((i) => !base.has(i.rule + i.where)) }));
});
if (process.argv.includes("--list")) {
  for (const j of jobs) console.log(j.name, j.id, j.fault, j.rules ? "(rules notice)" : "");
  process.exit();
}

const queue = [...jobs];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let j = queue.shift(); j; j = queue.shift()) {
    if (existsSync(j.file)) continue;
    const { repair, test } = QUESTIONS[j.name];
    try {
      const reading = await read(ai, j.spec, [...repair, ...test], ROUNDS);
      const wrong = grade([...repair, ...test], reading).wrong.map((q) => q.id);
      writeFileSync(j.file, JSON.stringify({ name: j.name, id: j.id, fault: j.fault, wrong, rules: j.rules, reading }, null, 1));
      writeFileSync(j.file.replace(".json", ".svg"), renderSvg(j.spec));
    } catch (e) { console.error(j.name, j.id, (e as Error).message); }
  }
}));

const rows = jobs.filter((j) => existsSync(j.file)).map((j) => {
  const r = load(j.file), kept: string[] = load(`eval/out/${j.name}-kept.json`).kept;
  return { diagram: j.name, fault: r.fault || "none (correct)", touch: r.wrong.length > 0, unguessableOnly: r.wrong.some((w: string) => kept.includes(w)), rules: r.rules, wrong: r.wrong.join(" ") };
});
console.table(rows);
const count = (faulty: boolean, k: "touch" | "unguessableOnly" | "rules") => { const s = rows.filter((r) => (r.fault !== "none (correct)") === faulty); return `${s.filter((r) => r[k]).length}/${s.length}`; };
for (const k of ["touch", "unguessableOnly", "rules"] as const) console.log(`${k}: caught ${count(true, k)}, false alarms ${count(false, k)}`);
saveBudget();
