// The food web, redrawn after a teacher of blind students said slanted lines are hard to follow
// and labels should always sit in the same place. The old sheet stays in the experiment's results.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { Budget } from "../src/core/budget.ts";
import { check } from "../src/core/check.ts";
import { Gemini } from "../src/core/gemini.ts";
import { grade, read } from "../src/core/reader.ts";
import { TactileSpec } from "../src/core/spec.ts";
import { QUESTIONS } from "./questions.ts";

const W = 44, H = 24, GAP = 4;
const AT: Record<string, [string, number, number]> = {
  snail: ["sn", 45, 36], fish: ["fi", 148, 36], heron: ["he", 251, 36], duck: ["du", 251, 110],
  algae: ["al", 45, 184], beetle: ["be", 148, 184], reeds: ["re", 251, 184],
};
const EATEN_BY = [["algae", "snail"], ["algae", "beetle"], ["reeds", "beetle"], ["reeds", "duck"], ["snail", "fish"], ["beetle", "fish"], ["fish", "heron"], ["duck", "heron"]];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const plain = { dashed: false, texture: "none" as const };

const spec = TactileSpec.parse({
  title: "Pond food web (arrow points to the eater)",
  shapes: [
    ...Object.entries(AT).map(([id, [, x, y]]) => ({
      id, name: `${cap(id)} box`, kind: "polygon", stroke: "medium", arrow: false, ...plain,
      points: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: x + (i * W) / 2, y: y + (j * H) / 2 })),
    })),
    ...EATEN_BY.map(([a, b]) => {
      const [, x, y] = AT[a], [, u, v] = AT[b], dx = Math.sign(u - x), dy = Math.sign(v - y);
      if (dx && dy) throw new Error(`${a} to ${b} would slant`);
      const ox = dx * (W / 2 + GAP), oy = dy * (H / 2 + GAP);
      return { id: `${a}_${b}`, name: `Arrow from ${a} to ${b}`, kind: "line", stroke: "thick", arrow: true, ...plain, points: [{ x: x + ox, y: y + oy }, { x: u - ox, y: v - oy }] };
    }),
  ],
  labels: Object.entries(AT).map(([meaning, [code, x, y]]) => ({ code, meaning, x: x - W / 2, y: y - H / 2 - 10.6 })),
  omitted: [
    "Green box colour and pale background",
    "Rounded corners of the boxes, drawn square here",
    "Full names inside the boxes, replaced by codes above each box",
    "The boxes are moved so that every arrow runs straight across or straight up. The links are the same as in the source",
  ],
});
const issues = check(spec);
if (issues.length) throw new Error(JSON.stringify(issues));

/** The same touch reader the other examples used, on Gemini. Only its notes and touches are kept. */
const MODEL = process.argv[2] ?? "gemini-helium";
const ASK = [...QUESTIONS.web.repair.slice(0, 2), ...QUESTIONS.web.test];
const key = parseEnv(readFileSync(".env.local", "utf8")).GEMINI_API_KEY!;
const reading = await read(new Gemini(key, new Budget(200_000), MODEL), spec, ASK);
const { score } = grade(ASK, reading);
mkdirSync("eval/revised", { recursive: true });
writeFileSync("eval/revised/web.json", JSON.stringify({ spec, reading: { notes: reading.notes, touches: reading.touches }, reader: MODEL, score, of: ASK.length }, null, 1));
console.log(`${score} of ${ASK.length}`, reading.touches.length, "touches\n" + reading.notes);
