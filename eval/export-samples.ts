// Turns saved experiment output into the samples the app ships with. Nothing here is edited by hand.
import { copyFileSync, writeFileSync } from "node:fs";
import { load } from "./setup.ts";

const TITLES: Record<string, string> = { cell: "Plant cell", web: "Food web", map: "Island map", chart: "Rainfall chart", circuit: "Circuit" };
const samples = Object.entries(TITLES).map(([id, name]) => {
  const { spec } = load(`eval/out/${id}-sheet.json`), { reading } = load(`eval/out/fault-${id}-correct.json`);
  copyFileSync(`eval/diagrams/${id}.png`, `public/samples/${id}.png`);
  return { id, name, source: `samples/${id}.png`, spec, reading: { notes: reading.notes, touches: reading.touches } };
});
writeFileSync("src/web/samples.json", JSON.stringify(samples));
writeFileSync("eval/results-faults.json", JSON.stringify(
  ["cell", "circuit", "chart", "web", "map"].flatMap((d) => ["correct", "swap", "drawing"].map((k) => {
    try { const { reading: _, ...r } = load(`eval/out/fault-${d}-${k}.json`); return r; } catch { return { name: d, id: k, notRun: "token budget reached" }; }
  })), null, 1));
