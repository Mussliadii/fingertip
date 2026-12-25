import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import type { AI, Session, SessionOptions } from "./ai.ts";
import type { Budget } from "./budget.ts";

/** Free-tier calls can hang or be refused when the model is busy; fail fast and let the caller decide. */
const TIMEOUT_MS = 90_000;

export class Gemini implements AI {
  private readonly client: GoogleGenAI;
  private readonly budget: Budget;
  readonly model: string;
  constructor(apiKey: string, budget: Budget, model: string) {
    this.client = new GoogleGenAI({ apiKey });
    this.budget = budget;
    this.model = model;
  }

  open<S extends z.ZodType>({ system, schema, effort }: SessionOptions<S>): Session<z.infer<S>> {
    let previous: string | undefined;
    return {
      send: async (blocks) => {
        this.budget.assertRoom();
        const res = await this.client.interactions.create({
          model: this.model,
          system_instruction: system,
          previous_interaction_id: previous,
          input: blocks.map((b) => "text" in b
            ? { type: "text" as const, text: b.text }
            : { type: "image" as const, mime_type: "image/png" as const, data: b.png.toString("base64") }),
          response_format: { type: "text", mime_type: "application/json", schema: z.toJSONSchema(schema) },
          generation_config: { thinking_level: effort },
        }, { timeout: TIMEOUT_MS, maxRetries: 0 });
        this.budget.add({ input_tokens: res.usage?.total_input_tokens ?? 0, output_tokens: (res.usage?.total_output_tokens ?? 0) + (res.usage?.total_thought_tokens ?? 0) });
        previous = res.id;
        return schema.parse(JSON.parse(res.output_text ?? "")) as z.infer<S>;
      },
      close() {},
    };
  }
}
