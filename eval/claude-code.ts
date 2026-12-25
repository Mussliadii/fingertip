// Development only: runs the experiment on the author's own Claude Code sign-in instead of an API key.
// Each session is a separate process with no tools, no project settings and an empty working folder,
// so the reader can't open the questions or the source diagram.
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { z } from "zod";
import { MODEL, toContent, type AI, type Session, type SessionOptions } from "../src/core/ai.ts";
import type { Budget } from "../src/core/budget.ts";

const TURN_TIMEOUT = 8 * 60_000;

export class ClaudeCode implements AI {
  private readonly budget: Budget;
  constructor(budget: Budget) { this.budget = budget; }

  open<S extends z.ZodType>({ system, schema, effort }: SessionOptions<S>): Session<z.infer<S>> {
    const prompt = `${system}\n\nEvery reply is one JSON object matching this schema, with no other text and no code fence:\n${JSON.stringify(z.toJSONSchema(schema))}`;
    const child = spawn("claude", ["-p", "--verbose", "--input-format", "stream-json", "--output-format", "stream-json",
      "--model", MODEL, "--effort", effort, "--tools", "", "--safe-mode", "--strict-mcp-config", "--disable-slash-commands",
      "--no-session-persistence", "--system-prompt", prompt], { cwd: mkdtempSync(join(tmpdir(), "fingertip-")), stdio: ["pipe", "pipe", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (d) => { stderr += d; });
    const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();

    const turn = async (content: unknown): Promise<string> => {
      this.budget.assertRoom();
      child.stdin.write(`${JSON.stringify({ type: "user", message: { role: "user", content } })}\n`);
      const timer = setTimeout(() => child.kill(), TURN_TIMEOUT);
      try {
        for (;;) {
          const { value, done } = await lines.next();
          if (done) throw new Error(`Claude Code ended early. ${stderr.slice(-400)}`);
          const m = JSON.parse(value);
          if (m.type !== "result") continue;
          if (m.usage) this.budget.add(m.usage);
          if (m.is_error || m.subtype !== "success") throw new Error(`Claude Code: ${m.result ?? m.subtype}`);
          return m.result;
        }
      } finally { clearTimeout(timer); }
    };
    const parse = (s: string) => schema.safeParse((() => { try { return JSON.parse(s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1)); } catch { return undefined; } })());
    return {
      send: async (blocks) => {
        let r = parse(await turn(toContent(blocks)));
        if (!r.success) r = parse(await turn([{ type: "text", text: "That was not valid JSON for the schema. Send only the corrected JSON object." }]));
        if (!r.success) throw new Error(`Bad JSON twice: ${r.error.message.slice(0, 300)}`);
        return r.data as z.infer<S>;
      },
      close() { child.stdin.end(); child.kill(); },
    };
  }
}
