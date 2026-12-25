// Runs the reader against a scripted client: no network, no key.
import assert from "node:assert/strict";
import { test } from "node:test";
import type Anthropic from "@anthropic-ai/sdk";
import { QUESTIONS } from "../eval/questions.ts";
import { ClaudeAPI } from "../src/core/ai.ts";
import { Budget } from "../src/core/budget.ts";
import { grade, read, shuffled } from "../src/core/reader.ts";
import type { TactileSpec } from "../src/core/spec.ts";

const spec: TactileSpec = { title: "T", omitted: [], shapes: [], labels: [{ code: "a", x: 50, y: 50, meaning: "thing" }] };
const usage = { input_tokens: 100, output_tokens: 10 };
function scripted(steps: object[], limit = 1e6) {
  const sent: any[] = [], budget = new Budget(limit);
  const client = { messages: { parse: async (p: any) => {
    sent.push(structuredClone({ ...p, output_config: null }));
    const reply = { points: [], answers: [], notes: "", ...steps[Math.min(sent.length, steps.length) - 1] };
    return { stop_reason: "end_turn", usage, content: [{ type: "text", text: JSON.stringify(reply) }], parsed_output: reply };
  } } } as unknown as Anthropic;
  return { ai: new ClaudeAPI(client, budget), sent, budget };
}
const answers = (id: string, choice: string) => ({ action: "answer", answers: [{ id, choice }], notes: "n" });
const touch = (x: number, y: number) => ({ action: "touch", points: [{ x, y }] });

test("reader: touches, then answers, and is never told which option is right", async () => {
  const q = QUESTIONS.cell.test[0];
  const { ai, sent, budget } = scripted([touch(52, 53), answers("t1", "lower left")]);
  const r = await read(ai, spec, [q], 3);
  assert.equal(grade([q], r).score, 1);
  assert.equal(budget.total, 220);
  const [image, text] = sent[1].messages.at(-1).content;
  assert.equal(image.type, "image");
  assert.match(text.text, /braille "a"[^]*Rounds left: 2/);
  assert.equal(JSON.stringify(sent[0]).includes('"answer":0'), false);
});

test("reader: the touch limit holds, and the guess condition gets no picture", async () => {
  const q = QUESTIONS.cell.test[0];
  const { ai, sent } = scripted([touch(1, 1), touch(1, 1), answers("t1", "left")]);
  const r = await read(ai, spec, [q], 1);
  assert.equal(r.touches.length, 1);
  assert.equal(grade([q], r).score, 0);
  assert.equal(sent[2].messages.at(-1).content.length, 1);
  const g = scripted([touch(1, 1), answers("t1", "left")]);
  assert.equal((await read(g.ai, spec, [q], 0)).touches.length, 0);
});

test("budget: refuses to start a request it can't afford", async () => {
  const { ai, sent } = scripted([answers("t1", "lower left")], 10_000);
  await assert.rejects(read(ai, spec, [QUESTIONS.cell.test[0]]), /budget/);
  assert.equal(sent.length, 0);
});

test("questions: 6 test and 3 repair each, unique options, correct answer not always first", () => {
  const all = Object.values(QUESTIONS).flatMap((s) => { assert.equal(s.test.length, 6); assert.equal(s.repair.length, 3); return [...s.test, ...s.repair]; });
  for (const q of all) assert.equal(new Set(q.options).size, q.options.length);
  const first = all.filter((q) => shuffled(q.options, q.id + q.text)[0] === q.options[0]).length;
  assert.ok(first > 4 && first < 22, `correct option came first ${first} of ${all.length} times`);
});
