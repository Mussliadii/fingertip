// Step 1: draw a sheet for each diagram, then find which questions can be answered without touching it.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { draft } from "../src/core/designer.ts";
import { grade, read } from "../src/core/reader.ts";
import { renderSvg } from "../src/core/render.ts";
import { QUESTIONS } from "./questions.ts";
import { ai, load, saveBudget } from "./setup.ts";

const done = await Promise.allSettled(Object.entries(QUESTIONS).map(async ([name, { repair, test }]) => {
  const file = `eval/out/${name}-sheet.json`;
  if (!existsSync(file)) {
    const sheet = await draft(ai, readFileSync(`eval/diagrams/${name}.png`), 1);
    writeFileSync(file, JSON.stringify(sheet, null, 1));
    writeFileSync(`eval/out/${name}-sheet.svg`, renderSvg(sheet.spec));
  }
  const { spec, issues } = load(file), all = [...repair, ...test];
  const guess = await read(ai, spec, all, 0);
  const kept = grade(all, guess).wrong.map((q) => q.id);
  writeFileSync(`eval/out/${name}-kept.json`, JSON.stringify({ kept, guess: guess.answers }));
  console.log(`${name}: ${issues.length} rule breaks, guessed ${all.length - kept.length} of ${all.length}, kept ${kept.join(" ")}`);
}));
for (const d of done) if (d.status === "rejected") console.error(d.reason);
saveBudget();
