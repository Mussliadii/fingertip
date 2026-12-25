import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Budget } from "../src/core/budget.ts";
import { ClaudeCode } from "./claude-code.ts";

mkdirSync("eval/out", { recursive: true });
const LEDGER = "eval/out/budget.json"; // shared by every run, so the limit covers the whole experiment
export const budget = new Budget(500_000, existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, "utf8")) : undefined);
export const ai = new ClaudeCode(budget);
export function saveBudget() {
  writeFileSync(LEDGER, JSON.stringify({ input: budget.input, output: budget.output, calls: budget.calls }));
  console.log(`Total so far: ${budget.total} of ${budget.limit} tokens, ${budget.calls} calls`);
}
export const load = (f: string) => JSON.parse(readFileSync(f, "utf8"));
