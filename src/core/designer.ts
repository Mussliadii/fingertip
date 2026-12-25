import type { AI } from "./ai.ts";
import { check, CLEARANCE, type Issue } from "./check.ts";
import type { Question, Reading } from "./reader.ts";
import { SHEET, TactileSpec } from "./spec.ts";

const SYSTEM = `You turn textbook diagrams into raised-line sheets that a blind student reads with their fingers.
Coordinates are mm on a ${SHEET.w} x ${SHEET.h} landscape sheet, origin top-left. Keep everything ${SHEET.margin} mm inside the edges.
- Keep what the diagram teaches: which parts there are, how many, where, how they connect and how they compare. Drop decoration and colour.
- Use the whole sheet. Closed shapes are at least 8 mm across.
- Give the most important parts a texture or a thicker line, so different things feel different.
- Label parts with 1 to 3 letter codes. A code is about 6 mm wide per letter and 7 mm high. Its box must stay ${CLEARANCE} mm away from every line and every other label.
- Separate lines stay ${CLEARANCE} mm apart unless they really cross or join.
- Fingers follow straight level or upright lines best. Where a line only shows a link, as in food webs, flow charts and cycles, run it straight across or straight up and down. Set the parts out on a grid so links do not slant, bend or cross, and say in the omitted list that parts were moved. Never move parts whose place carries meaning, as on maps, charts, circuits and drawings of real things.
- Put every code in the same place beside its part: just above its left edge with 4 mm clear, or just to its right if there is no room above.
- For an ellipse give exactly two points: the centre, then centre plus (rx, ry).
- Key meanings are names only. Never put a position, count or value from the picture in the title or key, except numbers printed on an axis.
- Later shapes are drawn over earlier ones; a closed shape hides what is under it.`;

async function design(ai: AI, image: Buffer, ask: string): Promise<TactileSpec> {
  const session = ai.open({ system: SYSTEM, schema: TactileSpec, effort: "medium" });
  try { return await session.send([{ png: image }, { text: ask }]); } finally { session.close(); }
}

const show = (issues: Issue[]) => issues.map((i) => `- [${i.rule}] ${i.where}: ${i.detail}`).join("\n");

/** Fixes rule breaks, keeping whichever version breaks the fewest. */
async function settle(ai: AI, image: Buffer, first: TactileSpec, tries: number) {
  let best = first, issues = check(first);
  for (let i = 0; i < tries && issues.length; i++) {
    const next = await design(ai, image, `This is the source diagram. Your sheet breaks these rules:\n${show(issues)}\n\nMove or resize only what is needed and return the whole sheet.\n\n${JSON.stringify(best)}`);
    const left = check(next);
    if (left.length < issues.length) [best, issues] = [next, left];
  }
  return { spec: best, issues };
}

/** The ordinary way to do it: draw, then satisfy the layout rules. */
export async function draft(ai: AI, image: Buffer, tries = 2) {
  return settle(ai, image, await design(ai, image, "Make the raised-line sheet for this diagram."), tries);
}

/** Redraws after a touch reader got something wrong. */
export async function revise(ai: AI, image: Buffer, spec: TactileSpec, reading: Reading, wrong: Question[], tries = 1) {
  const misses = wrong.map((q) => `- "${q.text}" Reader said "${reading.answers[q.id] ?? "nothing"}"; the source shows "${q.options[q.answer]}".`).join("\n");
  const next = await design(ai, image, `This is the source diagram. A reader explored your sheet with one fingertip at a time.
${misses ? `They got these wrong:\n${misses}` : "They answered every question, but reported some difficulty."}
Their notes: ${reading.notes}

Work out why the sheet misled them, then redraw so that any question about this diagram is easier by touch, not only these. Do not write answers into the title or key. Return the whole sheet.

${JSON.stringify(spec)}`);
  return settle(ai, image, next, tries);
}
