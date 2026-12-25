import { z } from "zod";
import type { AI, Block } from "./ai.ts";
import { SHEET, type TactileSpec } from "./spec.ts";
import { FINGER, MAX_POINTS } from "./finger.ts";
import { TouchSheet } from "./touch.ts";

export const UNSURE = "cannot tell";
export interface Question { id: string; text: string; options: string[]; answer: number }
export interface Reading { answers: Record<string, string>; notes: string; touches: { x: number; y: number }[] }

const Action = z.object({
  action: z.enum(["touch", "answer"]),
  points: z.array(z.object({ x: z.number(), y: z.number() })).describe(`For touch: up to ${MAX_POINTS} spots in mm from the top-left corner. Empty for answer`),
  answers: z.array(z.object({ id: z.string(), choice: z.string().describe("Copy one option exactly") })).describe("For answer: every question. Empty for touch"),
  notes: z.string().describe("For answer: what was hard to find, follow or tell apart by touch, and where in mm, under 120 words. Empty for touch"),
});

/** Small seeded shuffle, so option order is stable between runs and carries no hint. */
export function shuffled<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) + 1;
    const j = (h >>> 0) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const list = (qs: Question[]) => qs.map((q) => `${q.id}. ${q.text} [${[...shuffled(q.options, q.id + q.text), UNSURE].join(" | ")}]`).join("\n");
const keyOf = (s: TactileSpec) => [...new Map(s.labels.map((l) => [l.code, l.meaning]))].map(([c, m]) => `${c} = ${m}`).join("\n");

/**
 * Answers the questions by touch alone. With `rounds: 0` it gets the title and key but no touches,
 * which measures how much can be guessed.
 */
export async function read(ai: AI, spec: TactileSpec, questions: Question[], rounds = 10): Promise<Reading> {
  const sheet = new TouchSheet(spec);
  const touches: Reading["touches"] = [];
  const system = rounds
    ? `You are reading a raised-line sheet by touch. You can't see it. The sheet is ${SHEET.w} mm wide and ${SHEET.h} mm high. Reply with action "touch" to rest one fingertip on up to ${MAX_POINTS} spots; you then get a picture of a ${FINGER.diameter} mm circle for each spot, numbered in your order, four to a row: dark is raised, white is flat. Braille under your finger is read out to you. You have ${rounds} rounds. Survey the sheet first, then follow lines. Answer from what you felt, not from general knowledge, and choose "${UNSURE}" if you could not feel it. Finish with action "answer".`
    : `A raised-line sheet exists but you can't touch it. Reply with action "answer" and your best guess for every question from the title and key. Do not choose "${UNSURE}".`;
  const session = ai.open({ system, schema: Action, effort: "low" });
  try {
    let next: Block[] = [{ text: `Title: ${spec.title}\nKey:\n${keyOf(spec) || "(none)"}\n\nQuestions:\n${list(questions)}` }];
    for (let used = 0; used <= rounds + 1; used++) {
      const a = await session.send(next);
      if (a.action === "answer") return { answers: Object.fromEntries(a.answers.map((x) => [x.id, x.choice])), notes: a.notes, touches };
      const points = a.points.slice(0, MAX_POINTS);
      if (used >= rounds || !points.length) {
        next = [{ text: 'No touch was made. Reply with action "answer" now.' }];
        continue;
      }
      touches.push(...points);
      const felt = points.map((p, i) => {
        const b = sheet.brailleAt(p);
        return `${i + 1}: (${p.x}, ${p.y})${b.length ? ` braille "${b.join('", "')}"` : ""}`;
      }).join("\n");
      next = [{ png: await sheet.touch(points) }, { text: `${felt}\nRounds left: ${rounds - used - 1}` }];
    }
    throw new Error("Reader never answered");
  } finally { session.close(); }
}

export function grade(questions: Question[], r: Reading) {
  const wrong = questions.filter((q) => r.answers[q.id]?.trim().toLowerCase() !== q.options[q.answer].toLowerCase());
  return { score: questions.length - wrong.length, wrong };
}
