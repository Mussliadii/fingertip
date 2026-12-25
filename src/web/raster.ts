import { FINGER } from "../core/finger.ts";
import { renderSvg } from "../core/render.ts";
import { SHEET, type Pt, type TactileSpec } from "../core/spec.ts";
import type { Mask } from "../core/stl.ts";

/** Draws the print art to a canvas at the given resolution. */
export async function paint(spec: TactileSpec, pxPerMm: number, blurMm = 0): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderSvg(spec))}`;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = Math.round(SHEET.w * pxPerMm);
  c.height = Math.round(SHEET.h * pxPerMm);
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff";
  x.fillRect(0, 0, c.width, c.height);
  if (blurMm) x.filter = `blur(${blurMm * pxPerMm}px)`;
  x.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

/** The same numbered fingertip patches the experiment used. */
export async function patches(spec: TactileSpec, points: Pt[]): Promise<string> {
  const k = FINGER.pxPerMm, d = FINGER.diameter * k, gap = 12, cols = Math.min(4, points.length);
  const sheet = await paint(spec, k, FINGER.blurSigma), c = document.createElement("canvas");
  c.width = gap + cols * (d + gap);
  c.height = gap + Math.ceil(points.length / cols) * (d + gap);
  const x = c.getContext("2d")!;
  x.fillStyle = "#7a8ca3";
  x.fillRect(0, 0, c.width, c.height);
  points.forEach((p, i) => {
    const cx = gap + (i % cols) * (d + gap) + d / 2, cy = gap + Math.floor(i / cols) * (d + gap) + d / 2;
    x.save();
    x.beginPath();
    x.arc(cx, cy, d / 2, 0, 7);
    x.clip();
    x.fillStyle = "#fff";
    x.fillRect(cx - d / 2, cy - d / 2, d, d);
    x.drawImage(sheet, cx - p.x * k, cy - p.y * k);
    x.restore();
  });
  return c.toDataURL("image/png").split(",")[1];
}

/** Raised cells for one half of the sheet, so each half fits a common 220 mm printer bed. */
export async function halfMask(spec: TactileSpec, half: 0 | 1, mm = 0.3): Promise<Mask> {
  const c = await paint(spec, 1 / mm), w = Math.floor(c.width / 2);
  const { data } = c.getContext("2d")!.getImageData(half * w, 0, w, c.height);
  return { w, h: c.height, mm, raised: Uint8Array.from({ length: w * c.height }, (_, i) => (data[i * 4] < 128 ? 1 : 0)) };
}
