// Usage: npm run eval -- [--claude-code] cell circuit ...   (no names = all five)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import { ClaudeAPI, type AI } from "../src/core/ai.ts";
import { Budget } from "../src/core/budget.ts";
import { draft, revise } from "../src/core/designer.ts";
import { grade, read } from "../src/core/reader.ts";
import { renderSvg } from "../src/core/render.ts";
import { ClaudeCode } from "./claude-code.ts";
import { QUESTIONS } from "./questions.ts";

const TOKEN_LIMIT = 500_000, ROUNDS_OF_REPAIR = 2;
const PRICE = { input: 4, output: 20 }; // USD per million tokens, claude-opus-5-6; ignores cache discounts

mkdirSync("eval/out", { recursive: true });
const ledger = "eval/out/budget.json"; // shared by every run, so the limit covers the whole experiment
const budget = new Budget(TOKEN_LIMIT, existsSync(ledger) ? JSON.parse(readFileSync(ledger, "utf8")) : undefined);
const args = process.argv.slice(2), viaClaudeCode = args.includes("--claude-code");

function connect(): AI {
  if (viaClaudeCode) return new ClaudeCode(budget);
  // Unlike --env-file, this also replaces variables that are set but empty in the shell.
  const local = existsSync(".env.local") ? parseEnv(readFileSync(".env.local", "utf8")) : {};
  const apiKey = local.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error("No API key. Put ANTHROPIC_API_KEY=... in .env.local");
    process.exit(1);
  }
  return new ClaudeAPI(new Anthropic({ apiKey, baseURL: "https://api.anthropic.com" }), budget);
}
const ai = connect();
const chosen = args.filter((a) => !a.startsWith("--"));
const names = chosen.length ? chosen : Object.keys(QUESTIONS);

try {
  for (const name of names) {
    const { repair, test } = QUESTIONS[name];
    const image = readFileSync(`eval/diagrams/${name}.png`);
    const before = budget.total;
    const first = await draft(ai, image);

    // Choose the final sheet on repair questions only. The test questions are not touched until it is fixed.
    let best = first;
    let reading = await read(ai, first.spec, repair);
    let result = grade(repair, reading);
    const history = [{ repairScore: result.score, issues: first.issues.length, notes: reading.notes }];
    let revisions = 0;
    while (revisions < ROUNDS_OF_REPAIR && (revisions === 0 || result.wrong.length)) {
      const next = await revise(ai, image, best.spec, reading, result.wrong);
      const r = await read(ai, next.spec, repair), g = grade(repair, r);
      revisions++;
      history.push({ repairScore: g.score, issues: next.issues.length, notes: r.notes });
      if (g.score >= result.score && next.issues.length <= best.issues.length) [best, reading, result] = [next, r, g];
    }

    const guess = await read(ai, best.spec, test, 0);
    const a = await read(ai, first.spec, test);
    const b = await read(ai, best.spec, test);
    const row = { name, of: test.length, guess: grade(test, guess).score, draft: grade(test, a).score, repaired: grade(test, b).score, changed: best !== first, tokens: budget.total - before };
    writeFileSync(`eval/out/${name}.json`, JSON.stringify({ ...row, history, answers: { guess, draft: a, repaired: b }, specs: { draft: first, repaired: best } }, null, 1));
    writeFileSync(`eval/out/${name}-draft.svg`, renderSvg(first.spec));
    writeFileSync(`eval/out/${name}-repaired.svg`, renderSvg(best.spec));
    console.table([row]);
    console.log(history.map((h) => `repair ${h.repairScore}/${repair.length}, ${h.issues} rule breaks`).join(" -> "));
  }
} finally {
  writeFileSync(ledger, JSON.stringify({ input: budget.input, output: budget.output, calls: budget.calls }));
  const usd = (budget.input * PRICE.input + budget.output * PRICE.output) / 1e6;
  console.log(`Total so far: ${budget.total} of ${TOKEN_LIMIT} tokens, ${budget.calls} calls, ${viaClaudeCode ? "on the Claude Code plan" : `about $${usd.toFixed(2)}`}`);
}
