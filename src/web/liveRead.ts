import { brailleAt } from "../core/finger.ts";
import { keyOf } from "../core/guide.ts";
import { SHEET, type Pt, type TactileSpec } from "../core/spec.ts";
import type { Reading } from "./App.tsx";
import { patches } from "./raster.ts";

const ROUNDS = 3;

/** Runs the reader one round at a time, so each request stays short and progress can be shown. */
export async function liveRead(spec: TactileSpec, progress: (message: string) => void): Promise<Reading> {
  const touches: Pt[] = [];
  const start = `Title: ${spec.title}\nKey:\n${keyOf(spec).map(([c, m]) => `${c} = ${m}`).join("\n")}`;
  const steps: { text: string; image: string }[] = [];
  for (let round = 0; round <= ROUNDS; round++) {
    progress(round < ROUNDS ? `The touch reader is exploring: round ${round + 1} of ${ROUNDS}` : "The touch reader is writing its notes");
    const res = await fetch("/api/touch", { method: "POST", body: JSON.stringify({ start, steps }) }).catch(() => { throw new Error("Could not reach the server."); });
    const r = await res.json().catch(() => ({ error: "The server did not answer properly." }));
    if (!res.ok) throw new Error(r.error);
    if (r.done || !r.points.length || round === ROUNDS) {
      if (!r.notes) throw new Error("The reader finished without leaving notes. Please try again.");
      return { notes: r.notes, touches };
    }
    const points: Pt[] = r.points.map((p: Pt) => ({ x: Math.min(SHEET.w, Math.max(0, p.x)), y: Math.min(SHEET.h, Math.max(0, p.y)) }));
    touches.push(...points);
    const text = points.map((p, i) => { const b = brailleAt(spec, p); return `${i + 1}: (${p.x}, ${p.y})${b.length ? ` braille "${b.join('", "')}"` : ""}`; }).join("\n");
    steps.push({ text, image: await patches(spec, points) });
  }
  throw new Error("The reader did not finish.");
}
