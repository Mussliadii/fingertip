import { useEffect, useRef, useState } from "react";
import type { TactileSpec } from "../core/spec.ts";
import data from "./samples.json" with { type: "json" };
import { Workspace } from "./Workspace.tsx";

export interface Reading { notes: string; touches: { x: number; y: number }[] }
export interface Doc { id: string; name: string; source: string; spec: TactileSpec; reading?: Reading; live?: string; first?: TactileSpec }
const SAMPLES = data as Doc[];

/** Shrinks a photo in the browser before it is sent. */
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff";
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.88);
}

export function App() {
  const [doc, setDoc] = useState<Doc>(SAMPLES[0]);
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController>(null);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setBusy((s) => (s ? s + 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [busy > 0]);

  async function upload(file?: File) {
    if (!file) return;
    setError("");
    setBusy(1);
    abort.current = new AbortController();
    try {
      const source = await shrink(file).catch(() => { throw new Error("That file could not be read as a picture. Try a PNG or JPEG."); });
      const res = await fetch("/api/sheet", { method: "POST", body: JSON.stringify({ image: source.split(",")[1] }), signal: abort.current.signal });
      const body = await res.json().catch(() => ({ error: "The server did not answer properly. The examples still work." }));
      if (!res.ok) throw new Error(body.error);
      setDoc({ id: `upload-${Date.now()}`, name: "Your diagram", source, spec: body.spec, live: body.model });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError(e instanceof TypeError ? "Could not reach the server. The examples still work." : (e as Error).message);
    } finally {
      setBusy(0);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <>
      <header className="top">
        <h1><span className="mark" aria-hidden="true"><i /><i /><i /></span>Fingertip</h1>
        <p>Turn a textbook diagram into a raised sheet that a blind student can read by touch.</p>
        <input ref={input} id="photo" type="file" accept="image/*" className="sr" disabled={busy > 0} onChange={(e) => upload(e.target.files?.[0])} />
        <label htmlFor="photo" className="btn primary" aria-disabled={busy > 0}>Use your own photo</label>
      </header>
      <nav className="samples" aria-label="Examples">
        {SAMPLES.map((s) => (
          <button key={s.id} aria-pressed={doc.id === s.id} onClick={() => setDoc(s)}>
            <img src={s.source} alt="" /><span>{s.name}</span>
          </button>
        ))}
        <p>Examples were made earlier with Claude and saved, so they open at once. Your own photo goes to Google Gemini; leave out names and faces.</p>
      </nav>
      <div aria-live="polite">
        {busy > 0 && <p className="notice"><span>Drawing your sheet: {busy} s. The free AI service often takes one to three minutes.</span><button className="btn" onClick={() => abort.current?.abort()}>Cancel</button></p>}
        {error && <p className="notice bad"><span>{error}</span><button className="btn" onClick={() => setError("")}>Close</button></p>}
      </div>
      <Workspace key={doc.id} doc={doc} />
      <footer>
        <h2>What we tested, and what failed</h2>
        <p>An AI "touch reader" explores each sheet through 14&nbsp;mm fingertip circles. We hoped its answers would catch wrong sheets. We broke sheets on purpose to find out, and it missed too many: <strong>3 of 7 caught, with no false alarms on 5 correct sheets</strong>. We had set the bar at 7 of 10; three more runs were cut off by our token limit and could not have changed the result.</p>
        <p>So Fingertip never says a sheet is correct. The reader's notes point to spots worth checking, and the teacher decides.</p>
        <h2>What a teacher changed</h2>
        <p>A teacher of blind students looked at two examples on screen. They called the idea very useful, but said slanted lines are hard to follow and labels should always sit in the same place. So the food web now has only straight paths with each label above its box, and new drawings are asked to do the same where they can. No blind reader has tested these sheets yet.</p>
      </footer>
    </>
  );
}
