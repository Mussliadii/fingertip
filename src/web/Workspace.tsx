import { useEffect, useMemo, useRef, useState } from "react";
import { toCells } from "../core/braille.ts";
import { check, type Issue } from "../core/check.ts";
import { guide, keyOf } from "../core/guide.ts";
import type { Label, Shape, TactileSpec } from "../core/spec.ts";
import type { Doc, Reading } from "./App.tsx";
import { savePdf, saveStl } from "./download.ts";
import { liveRead } from "./liveRead.ts";
import { Sheet, type Selection } from "./Sheet.tsx";
import { measure, straighten, toGraph } from "../core/straighten.ts";
import { Touch } from "./Touch.tsx";

const TITLE: Record<string, string> = { margin: "Too near the edge", size: "Too small to feel", gap: "Lines too close", label: "Label too close", braille: "Braille problem", key: "Key problem", geometry: "Drawing problem" };
const explain = (i: Issue, spec: TactileSpec) => {
  const name = (id: string) => spec.shapes.find((s) => s.id === id)?.name ?? id;
  return `${i.where.split(" / ").map(name).join(" and ")}: ${i.detail}`;
};

export function Workspace({ doc }: { doc: Doc }) {
  const [past, setPast] = useState<TactileSpec[]>([]);
  const [spec, setSpec] = useState(doc.spec);
  const [sel, setSel] = useState<Selection>(null);
  const [mode, setMode] = useState<"edit" | "touch">("edit");
  const [raised, setRaised] = useState(false);
  const [reading, setReading] = useState<Reading | undefined>(doc.reading);
  const [readSpec, setReadSpec] = useState(doc.spec);
  const [replay, setReplay] = useState(0);
  const [work, setWork] = useState("");
  const [failed, setFailed] = useState("");
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const issues = useMemo(() => check(spec), [spec]);
  const steps = useMemo(() => guide(spec), [spec]);
  const paths = useMemo(() => { const g = toGraph(spec); return g && measure(g); }, [spec]);
  const [outcome, setOutcome] = useState<{ spec: TactileSpec; text: string }>();
  const straightened = outcome?.spec === spec ? outcome.text : "";

  const commit = (next: TactileSpec, from = spec) => { setPast((p) => [...p.slice(-49), from]); setSpec(next); };
  const undo = () => { const last = past.at(-1); if (last) { setSpec(last); setPast(past.slice(0, -1)); setSel(null); } };
  const editShape = (id: string, o: Partial<Shape>) => commit({ ...spec, shapes: spec.shapes.map((s) => (s.id === id ? { ...s, ...o } : s)) });
  const editLabel = (i: number, o: Partial<Label>) => commit({ ...spec, labels: spec.labels.map((l, k) => (k === i ? { ...l, ...o } : l)) });

  useEffect(() => {
    const t = reading?.touches.length ?? 0;
    if (!replay || replay >= t) return;
    const h = setTimeout(() => setReplay(replay + 1), 110);
    return () => clearTimeout(h);
  }, [replay, reading]);

  async function run(label: string, job: () => Promise<void>) {
    setWork(label);
    setFailed("");
    try { await job(); } catch (e) { if (alive.current) setFailed((e as Error).message || "That did not work. Please try again."); }
    if (alive.current) setWork("");
  }
  const askReader = () => run("The touch reader is starting", async () => {
    const at = spec, r = await liveRead(at, (message) => { if (alive.current) setWork(message); });
    if (alive.current) { setReading(r); setReadSpec(at); setReplay(1); }
  });

  const straightenPaths = () => run("Looking for a straighter layout", async () => {
    await new Promise((r) => setTimeout(r, 30)); // lets the notice appear before the search
    const r = straighten(spec);
    if (!r) return setOutcome({ spec, text: "No better layout was found, so nothing was changed." });
    setSel(null);
    setReplay(0);
    commit(r.spec);
    const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
    setOutcome({ spec: r.spec, text: `Slanted paths: ${r.before.slanted} before, ${r.after.slanted} now. Crossings: ${r.before.crossings} before, ${r.after.crossings} now.${r.after.bends ? ` ${count(r.after.bends, "path")} now ${r.after.bends === 1 ? "has" : "have"} a right-angle bend.` : ""} The links are the same.` });
  });

  const shape = sel?.type === "shape" ? spec.shapes.find((s) => s.id === sel.id) : undefined;
  const label = sel?.type === "label" ? spec.labels[sel.index] : undefined;

  return (
    <main>
      <section className="stage" aria-label="Sheet">
        <div className="bar">
          <div className="seg" role="group" aria-label="Mode">
            <button aria-pressed={mode === "edit"} onClick={() => setMode("edit")}>Edit</button>
            <button aria-pressed={mode === "touch"} onClick={() => setMode("touch")}>Feel it</button>
          </div>
          {mode === "edit" && <>
            <label className="tick"><input type="checkbox" checked={raised} onChange={(e) => setRaised(e.target.checked)} />Show raised</label>
            <button className="btn" disabled={!past.length} onClick={undo}>Undo</button>
          </>}
          <span className="push" />
          <button className="btn" disabled={!!work} onClick={() => run("Making the 3D files", () => saveStl(spec))}>3D print (STL)</button>
          <button className="btn primary" disabled={!!work} onClick={() => run("Making the PDF", () => savePdf(spec))}>Print sheet (PDF)</button>
        </div>
        {mode === "edit"
          ? <Sheet spec={spec} raised={raised} sel={sel} onSelect={setSel} onCommit={commit} onDrag={setSpec} touches={replay ? reading?.touches.slice(0, replay) : undefined} />
          : <Touch spec={spec} />}
      </section>

      <aside>
        <figure className="source"><img src={doc.source} alt={`The source diagram: ${spec.title}`} /><figcaption>{doc.live ? `Your photo. Sheet drawn by ${doc.live}.` : "The source diagram"}</figcaption></figure>
        <div aria-live="polite">{work && <p className="notice">{work}…</p>}{failed && <p className="notice bad">{failed}</p>}</div>
        {mode === "edit" && (shape || label) && (
          <section className="panel edit">
            <h2>{shape ? "Selected part" : "Selected label"}</h2>
            {shape && <>
              <label>Name<input value={shape.name} onChange={(e) => editShape(shape.id, { name: e.target.value })} /></label>
              {shape.kind !== "line" && <label>Feel inside<select value={shape.texture} onChange={(e) => editShape(shape.id, { texture: e.target.value as Shape["texture"] })}><option value="none">Smooth</option><option value="dots">Dots</option><option value="stripes">Stripes</option><option value="solid">Solid</option></select></label>}
              <label>Line<select value={shape.stroke} onChange={(e) => editShape(shape.id, { stroke: e.target.value as Shape["stroke"] })}><option value="thin">Thin</option><option value="medium">Medium</option><option value="thick">Thick</option></select></label>
              <button className="btn" onClick={() => { commit({ ...spec, shapes: spec.shapes.filter((s) => s !== shape) }); setSel(null); }}>Delete part</button>
            </>}
            {label && sel?.type === "label" && <>
              <label>Braille code<input value={label.code} maxLength={3} onChange={(e) => { const code = e.target.value.toLowerCase(); try { toCells(code); if (code) editLabel(sel.index, { code }); } catch { /* no braille cell for this character */ } }} /></label>
              <label>Stands for<input value={label.meaning} onChange={(e) => editLabel(sel.index, { meaning: e.target.value })} /></label>
              <button className="btn" onClick={() => { commit({ ...spec, labels: spec.labels.filter((l) => l !== label) }); setSel(null); }}>Delete label</button>
            </>}
          </section>
        )}
        <section className="panel">
          <h2>Layout rules</h2>
          {issues.length === 0 ? <p>No rule breaks found: spacing, size, margins and labels.</p>
            : <ul className="issues">{issues.map((i, k) => <li key={k}><strong>{TITLE[i.rule] ?? i.rule}</strong>{explain(i, spec)}</li>)}</ul>}
        </section>
        {mode === "edit" && paths && (
          <section className="panel" aria-live="polite">
            <h2>Paths</h2>
            {straightened && <p>{straightened}</p>}
            {paths.slanted + paths.crossings > 0 ? <>
              <p>{paths.slanted} slanted and {paths.crossings} crossing. A teacher told us that straight level or upright paths are easier to follow by touch.</p>
              <button className="btn" disabled={!!work} onClick={straightenPaths}>Straighten paths</button>
            </> : !straightened && <p>Every path runs level or upright, and none cross.</p>}
            {doc.first && paths.slanted === 0 && <button className="btn" onClick={() => { setSel(null); setReplay(0); commit(doc.first!); }}>Try it on our first version</button>}
          </section>
        )}
        <section className="panel">
          <h2>Touch reader's notes</h2>
          {reading ? <>
            {readSpec !== spec && <p className="stale">You have changed the sheet since these notes were written.</p>}
            <blockquote>{reading.notes}</blockquote>
            <p className="fine">Written by an AI that felt {reading.touches.length} spots and never saw the sheet. It misses mistakes, so check against the source.</p>
            {mode === "edit" && <button className="btn" onClick={() => setReplay(1)}>{replay && replay < reading.touches.length ? `Touch ${replay} of ${reading.touches.length}` : "Replay its touches"}</button>}
            {mode === "edit" && replay > 0 && <button className="btn" onClick={() => setReplay(0)}>Hide</button>}
          </> : <p>Ask an AI to explore this sheet by touch and tell you what felt confusing. Takes a few minutes, and the free AI service is sometimes busy.</p>}
          {(!reading || readSpec !== spec) && <button className="btn" disabled={!!work} onClick={askReader}>Ask the touch reader</button>}
        </section>
        <section className="panel">
          <h2>Key</h2>
          <dl className="key">{keyOf(spec).map(([c, m]) => <div key={c}><dt>{c}</dt><dd>{m}</dd></div>)}</dl>
        </section>
        <section className="panel">
          <h2>Guide the student's hand</h2>
          <ol>{steps.slice(0, 6).map((s) => <li key={s.id}>{s.text}</li>)}</ol>
          {steps.length > 6 && <details><summary>{steps.length - 6} more steps</summary><ol start={7}>{steps.slice(6).map((s) => <li key={s.id}>{s.text}</li>)}</ol></details>}
        </section>
        {spec.omitted.length > 0 && <section className="panel"><h2>Left out or changed</h2><ul>{spec.omitted.map((o) => <li key={o}>{o}</li>)}</ul></section>}
      </aside>
    </main>
  );
}
