import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import type { Budget } from "./budget.ts";

export const MODEL = "claude-opus-5-6";
export type Block = { text: string } | { png: Buffer };
export type Effort = "low" | "medium" | "high";
export interface SessionOptions<S extends z.ZodType> { system: string; schema: S; effort: Effort }

/** One conversation whose every reply matches the schema. */
export interface Session<T> { send(blocks: Block[]): Promise<T>; close(): void }
export interface AI { open<S extends z.ZodType>(o: SessionOptions<S>): Session<z.infer<S>> }

export const toContent = (blocks: Block[]) => blocks.map((b) => "text" in b
  ? { type: "text" as const, text: b.text }
  : { type: "image" as const, source: { type: "base64" as const, media_type: "image/png" as const, data: b.png.toString("base64") } });

export class ClaudeAPI implements AI {
  private readonly client: Anthropic;
  private readonly budget: Budget;
  constructor(client: Anthropic, budget: Budget) { this.client = client; this.budget = budget; }

  open<S extends z.ZodType>({ system, schema, effort }: SessionOptions<S>): Session<z.infer<S>> {
    const messages: Anthropic.MessageParam[] = [];
    return {
      send: async (blocks) => {
        this.budget.assertRoom();
        messages.push({ role: "user", content: toContent(blocks) });
        const res = await this.client.messages.parse({
          model: MODEL, max_tokens: 16000, system, messages, cache_control: { type: "ephemeral" },
          output_config: { effort, format: zodOutputFormat(schema) },
        });
        this.budget.add(res.usage);
        if (res.stop_reason !== "end_turn" || res.parsed_output == null) throw new Error(`Claude stopped: ${res.stop_reason}`);
        messages.push({ role: "assistant", content: res.content });
        return res.parsed_output as z.infer<S>;
      },
      close() {},
    };
  }
}
