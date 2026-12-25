import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { brailleAt, FINGER } from "../core/finger.ts";
import { keyOf, place } from "../core/guide.ts";
import { SHEET, type Pt, type TactileSpec } from "../core/spec.ts";
import { paint } from "./raster.ts";

const K = 4;

/** The sheet stays dark except for the small circle one fingertip can feel. */
export function Touch({ spec }: { spec: TactileSpec }) {
  const canvas = useRef<HTMLCanvasElement>(null), art = useRef<HTMLCanvasElement>(null), said = useRef("");
  const [at, setAt] = useState<Pt>({ x: SHEET.w / 2, y: SHEET.h / 2 });
  const [ready, setReady] = useState(false), [shown, setShown] = useState(false), [sound, setSound] = useState(true);
  const codes = brailleAt(spec, at), key = new Map(keyOf(spec));
  const heard = codes.map((c) => key.get(c) ?? c).join(", ");

  useEffect(() => {
    let on = true;
    setReady(false);
    paint(spec, K, FINGER.blurSigma).then((c) => { if (on) { art.current = c; setReady(true); } });
    return () => { on = false; };
  }, [spec]);

  useEffect(() => {
    const x = canvas.current?.getContext("2d");
    if (!x || !art.current) return;
    x.fillStyle = "#14161c";
    x.fillRect(0, 0, SHEET.w * K, SHEET.h * K);
    x.save();
    if (!shown) { x.beginPath(); x.arc(at.x * K, at.y * K, (FINGER.diameter / 2) * K, 0, 7); x.clip(); }
    x.drawImage(art.current, 0, 0);
    x.restore();
    x.lineWidth = 5;
    x.strokeStyle = "#ffc61a";
    x.beginPath();
    x.arc(at.x * K, at.y * K, (FINGER.diameter / 2) * K + 3, 0, 7);
    x.stroke();
  }, [at, ready, shown]);

  useEffect(() => {
    if (heard === said.current) return;
    said.current = heard;
    if (!sound || !heard || !("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(heard);
    u.lang = "en";
    speechSynthesis.speak(u);
  }, [heard, sound]);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const to = (x: number, y: number) => setAt({ x: Math.min(SHEET.w, Math.max(0, x)), y: Math.min(SHEET.h, Math.max(0, y)) });
  const keys = (e: KeyboardEvent) => {
    const d = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, -3], ArrowDown: [0, 3] }[e.key];
    if (d) { e.preventDefault(); to(at.x + d[0], at.y + d[1]); }
  };

  return (
    <div className="feel">
      <canvas ref={canvas} width={SHEET.w * K} height={SHEET.h * K} tabIndex={0} role="application" aria-label="Feel the sheet. Move with the arrow keys; braille labels are read aloud." onKeyDown={keys}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); to(((e.clientX - r.left) / r.width) * SHEET.w, ((e.clientY - r.top) / r.height) * SHEET.h); }} />
      <div className="bar">
        <p aria-live="polite">{heard ? <>Braille here: <strong>{heard}</strong></> : `You are at the ${place(at)}. Move your finger, mouse or arrow keys.`}</p>
        <span className="push" />
        <label className="tick"><input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />Speak labels</label>
        <label className="tick"><input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} />Show whole sheet</label>
      </div>
    </div>
  );
}
