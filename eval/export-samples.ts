// Turns saved experiment output into the samples the app ships with. Only the food web is different:
// eval/revise-web.ts lays it out again after a teacher's feedback.
import { copyFileSync, writeFileSync } from "node:fs";
import { load } from "./setup.ts";

const TITLES: Record<string, string> = { cell: "Plant cell", web: "Food web", map: "Island map", chart: "Rainfall chart", circuit: "Circuit" };
const samples = Object.entries(TITLES).map(([id, name]) => {
  const { spec } = load(`eval/out/${id}-sheet.json`), { reading } = load(`eval/out/fault-${id}-correct.json`);
  const revised = id === "web" ? load("eval/revised/web.json") : undefined;
  copyFileSync(`eval/diagrams/${id}.png`, `public/samples/${id}.png`);
  return { id, name, source: `samples/${id}.png`, spec: revised?.spec ?? spec, first: revised && spec, reading: revised?.reading ?? { notes: reading.notes, touches: reading.touches } };
});
writeFileSync("src/web/samples.json", JSON.stringify(samples));
writeFileSync("eval/results-faults.json", JSON.stringify(
  ["cell", "circuit", "chart", "web", "map"].flatMap((d) => ["correct", "swap", "drawing"].map((k) => {
    try { const { reading: _, ...r } = load(`eval/out/fault-${d}-${k}.json`); return r; } catch { return { name: d, id: k, notRun: "token budget reached" }; }
  })), null, 1));
