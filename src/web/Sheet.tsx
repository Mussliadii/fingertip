import { useMemo, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { labelBox } from "../core/braille.ts";
import { FINGER } from "../core/finger.ts";
import { isClosed, outline, renderSvg } from "../core/render.ts";
import { SHEET, type Pt, type TactileSpec } from "../core/spec.ts";

export type Selection = { type: "shape"; id: string } | { type: "label"; index: number } | null;
interface Props {
  spec: TactileSpec; raised: boolean; sel: Selection; touches?: Pt[];
  onSelect(s: Selection): void; onDrag(s: TactileSpec): void; onCommit(next: TactileSpec, from?: TactileSpec): void;
}

const round = (n: number) => Math.round(n * 2) / 2;
function move(spec: TactileSpec, sel: NonNullable<Selection>, dx: number, dy: number): TactileSpec {
  const m = <T extends Pt>(p: T): T => ({ ...p, x: round(p.x + dx), y: round(p.y + dy) });
  return sel.type === "shape"
    ? { ...spec, shapes: spec.shapes.map((s) => (s.id === sel.id ? { ...s, points: s.points.map(m) } : s)) }
    : { ...spec, labels: spec.labels.map((l, i) => (i === sel.index ? m(l) : l)) };
}

export function Sheet({ spec, raised, sel, touches, onSelect, onDrag, onCommit }: Props) {
  const art = useMemo(() => renderSvg(spec), [spec]);
  const box = useRef<SVGSVGElement>(null);
  const drag = useRef<{ from: TactileSpec; sel: NonNullable<Selection>; x: number; y: number; last: TactileSpec } | null>(null);

  const start = (e: PointerEvent, s: NonNullable<Selection>) => {
    e.stopPropagation();
    onSelect(s);
    box.current!.setPointerCapture(e.pointerId);
    drag.current = { from: spec, sel: s, x: e.clientX, y: e.clientY, last: spec };
  };
  const during = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const k = SHEET.w / box.current!.getBoundingClientRect().width;
    d.last = move(d.from, d.sel, (e.clientX - d.x) * k, (e.clientY - d.y) * k);
    onDrag(d.last);
  };
  const end = () => {
    const d = drag.current;
    drag.current = null;
    if (d && JSON.stringify(d.last) !== JSON.stringify(d.from)) onCommit(d.last, d.from);
    else if (d) onDrag(d.from);
  };
  const keys = (e: KeyboardEvent, s: NonNullable<Selection>) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (step) { e.preventDefault(); onSelect(s); onCommit(move(spec, s, step[0], step[1])); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(s); }
  };

  return (
    <div className={`paper${raised ? " raised" : ""}`}>
      <svg width="0" height="0" className="defs" aria-hidden="true"><filter id="emboss" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -1 0 0 0 1" /><feGaussianBlur stdDeviation="1.3" />
        <feDiffuseLighting surfaceScale="3.2" diffuseConstant="1.12" lightingColor="#fdfdfb"><feDistantLight azimuth="225" elevation="58" /></feDiffuseLighting>
      </filter></svg>
      <div className="art" aria-hidden="true" dangerouslySetInnerHTML={{ __html: art }} />
      <svg ref={box} className="hits" viewBox={`0 0 ${SHEET.w} ${SHEET.h}`} onPointerDown={() => onSelect(null)} onPointerMove={during} onPointerUp={end} onPointerCancel={end}>
        {spec.shapes.map((s) => {
          const on = sel?.type === "shape" && sel.id === s.id, target = { type: "shape", id: s.id } as const;
          const p = { points: outline(s).map((q) => `${q.x},${q.y}`).join(" "), className: on ? "hit on" : "hit", tabIndex: 0, role: "button", "aria-label": `${s.name}. Arrow keys move it.`, onPointerDown: (e: PointerEvent) => start(e, target), onKeyDown: (e: KeyboardEvent) => keys(e, target) };
          return isClosed(s) ? <polygon key={s.id} {...p} /> : <polyline key={s.id} {...p} />;
        })}
        {spec.labels.map((l, i) => {
          const b = labelBox(l), on = sel?.type === "label" && sel.index === i, target = { type: "label", index: i } as const;
          return <rect key={i} x={b.x - 2} y={b.y - 2} width={b.w + 4} height={b.h + 4} rx="1.5" className={on ? "hit lab on" : "hit lab"} tabIndex={0} role="button" aria-label={`Braille label ${l.code}, ${l.meaning}. Arrow keys move it.`}
            onPointerDown={(e) => start(e, target)} onKeyDown={(e) => keys(e, target)}><title>{l.code}: {l.meaning}</title></rect>;
        })}
        {touches?.map((t, i) => <circle key={i} cx={t.x} cy={t.y} r={FINGER.diameter / 2} className={i === touches.length - 1 ? "touch now" : "touch"} />)}
      </svg>
    </div>
  );
}
