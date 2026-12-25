import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import sharp from "sharp";
import { z } from "zod";
import type { Block } from "../src/core/ai.ts";
import { Budget } from "../src/core/budget.ts";
import { draft } from "../src/core/designer.ts";
import { FINGER, MAX_POINTS } from "../src/core/finger.ts";
import { Gemini } from "../src/core/gemini.ts";
import { SHEET } from "../src/core/spec.ts";

const local = existsSync(".env.local") ? parseEnv(readFileSync(".env.local", "utf8")) : {};
const env = (k: string) => local[k] || process.env[k] || "";
// Each model has its own small free daily quota, so several are listed.
const MODELS = (env("GEMINI_MODELS") || "gemini-3.6-flash,gemini-helium,gemini-3.5-flash-lite,gemini-3-flash-preview").split(",");
const ROUNDS = 3, MAX_BODY = 6_000_000;

class Refusal extends Error { readonly status: number; constructor(status: number, message: string) { super(message); this.status = status; } }
const BUSY = "The free AI service is busy or out of quota right now. The five examples work without it.";

// Best effort: keeps one visitor from using up the shared free quota.
const hits = new Map<string, number[]>();
function limit(who: string, max: number, windowMs = 10 * 60_000) {
  const now = Date.now(), recent = (hits.get(who) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) throw new Refusal(429, "You have used this several times in a few minutes. Please wait a little, or try the examples.");
  hits.set(who, [...recent, now]);
  if (hits.size > 5000) hits.clear();
}

async function body(req: Request) {
  const text = await req.text();
  if (text.length > MAX_BODY) throw new Refusal(413, "That picture is too large.");
  try { return JSON.parse(text); } catch { throw new Refusal(400, "The request was not valid JSON."); }
}
async function picture(b64: string, max: number) {
  try {
    return await sharp(Buffer.from(b64, "base64"), { limitInputPixels: 40_000_000 }).rotate().resize(max, max, { fit: "inside", withoutEnlargement: true }).png().toBuffer();
  } catch { throw new Refusal(400, "That file could not be read as a picture. Try a PNG or JPEG."); }
}
const budget = () => new Budget(80_000);
function key() {
  const k = env("GEMINI_API_KEY");
  if (!k) throw new Refusal(503, "Live AI is not set up on this server. The five examples work without it.");
  return k;
}

/** Tries each model in turn. Busy errors arrive quickly and often clear within seconds, so it goes round again. */
async function firstToAnswer<T>(job: string, models: string[], ask: (model: string) => Promise<T>): Promise<T> {
  const started = Date.now();
  for (const wait of [0, 5000, 10_000]) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    let busy = false;
    for (const model of models) {
      // One call can take 90 s, and hosts often stop a request after 300 s.
      if (Date.now() - started > 200_000) throw new Refusal(503, BUSY);
      try { return await ask(model); } catch (e) {
        const m = (e as Error).message;
        console.error(job, model, m.slice(0, 200));
        busy ||= /^503|high demand|overloaded|timed out/i.test(m);
      }
    }
    if (!busy) break;
  }
  throw new Refusal(503, BUSY);
}

async function makeSheet(req: Request, who: string) {
  const { image } = z.object({ image: z.string().min(100) }).parse(await body(req));
  const apiKey = key();
  limit(`draft ${who}`, 5);
  const png = await picture(image, 1400);
  return firstToAnswer("draft", MODELS, async (model) => ({ ...(await draft(new Gemini(apiKey, budget(), model), png, 0)), model }));
}

const Explore = z.object({
  done: z.boolean().describe("True when you have explored enough, or no rounds are left"),
  points: z.array(z.object({ x: z.number(), y: z.number() })).describe(`Up to ${MAX_POINTS} spots to touch next, in mm. Empty when done`),
  notes: z.string().describe("When done: up to 120 words for the teacher on anything confusing, missing, crowded, or labelled in a way that doesn't match how it feels, with positions in mm. Otherwise empty"),
});
const READER = `You check a raised-line sheet by touch, for a teacher. You can't see it. It is ${SHEET.w} mm wide and ${SHEET.h} mm high. Each round you name up to ${MAX_POINTS} spots and get a ${FINGER.diameter} mm circle for each: dark is raised, white is flat. Braille under your finger is read out. You have ${ROUNDS} rounds. Report what you actually felt, including what looks wrong. Do not smooth over anything odd, and do not say the sheet is correct, because you have not seen the source.`;

async function touchRound(req: Request, who: string) {
  const { start, steps } = z.object({
    start: z.string().max(6000),
    steps: z.array(z.object({ text: z.string().max(3000), image: z.string() })).max(ROUNDS),
  }).parse(await body(req));
  const apiKey = key();
  limit(`touch ${who}`, 30);
  const last = steps.length === ROUNDS;
  // The whole history travels with each request, so another model can take over when one is busy.
  const blocks: Block[] = [{ text: start }];
  for (const [i, s] of steps.entries()) blocks.push({ text: `Round ${i + 1}, the spots you touched:\n${s.text}` }, { png: await picture(s.image, 700) });
  blocks.push({ text: last ? "No rounds left. Set done to true and write your notes now." : `Rounds left: ${ROUNDS - steps.length}. Choose your next spots.` });
  return firstToAnswer("touch", MODELS, async (model) => {
    const reply = await new Gemini(apiKey, budget(), model).open({ system: READER, schema: Explore, effort: "low" }).send(blocks);
    return { ...reply, points: reply.points.slice(0, MAX_POINTS), model };
  });
}

/** Web-standard handler, so it runs under Node, Vite and serverless hosts alike. */
export async function handle(req: Request, who: string): Promise<Response> {
  const path = new URL(req.url).pathname;
  try {
    if (path === "/api/status") return Response.json({ live: Boolean(env("GEMINI_API_KEY")) });
    if (req.method !== "POST") throw new Refusal(405, "Use POST.");
    if (path === "/api/sheet") return Response.json(await makeSheet(req, who));
    if (path === "/api/touch") return Response.json(await touchRound(req, who));
    throw new Refusal(404, "Not found.");
  } catch (e) {
    if (e instanceof Refusal) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof z.ZodError) return Response.json({ error: "The request was missing something." }, { status: 400 });
    console.error(e);
    return Response.json({ error: "Something went wrong on the server." }, { status: 500 });
  }
}
