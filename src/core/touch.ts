import sharp from "sharp";
import { brailleAt, FINGER } from "./finger.ts";
import { renderSvg } from "./render.ts";
import { SHEET, type Pt, type TactileSpec } from "./spec.ts";

export class TouchSheet {
  private readonly spec: TactileSpec;
  private readonly image: Promise<Buffer>;
  constructor(spec: TactileSpec) {
    this.spec = spec;
    const k = FINGER.pxPerMm;
    this.image = sharp(Buffer.from(renderSvg(spec)), { density: 96 })
      .resize(SHEET.w * k, SHEET.h * k, { fit: "fill" })
      .grayscale().blur(FINGER.blurSigma * k).png().toBuffer();
  }

  brailleAt(p: Pt): string[] { return brailleAt(this.spec, p); }

  /** Numbered fingertip patches, four to a row. Nothing outside the discs is shown. */
  async touch(points: Pt[]): Promise<Buffer> {
    const k = FINGER.pxPerMm, d = FINGER.diameter * k, gap = 12, cols = Math.min(4, points.length);
    const src = await this.image, pad = d;
    const padded = await sharp(src).extend({ top: pad, bottom: pad, left: pad, right: pad, background: "#fff" }).png().toBuffer();
    const mask = Buffer.from(`<svg width="${d}" height="${d}"><circle cx="${d / 2}" cy="${d / 2}" r="${d / 2}"/></svg>`);
    const tiles = await Promise.all(points.map(async (p, i) => {
      const x = Math.min(SHEET.w, Math.max(0, p.x)), y = Math.min(SHEET.h, Math.max(0, p.y));
      const patch = await sharp(padded)
        .extract({ left: Math.round(x * k - d / 2 + pad), top: Math.round(y * k - d / 2 + pad), width: d, height: d })
        .ensureAlpha().composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
      return { input: patch, left: gap + (i % cols) * (d + gap), top: gap + Math.floor(i / cols) * (d + gap) };
    }));
    return sharp({ create: { width: gap + cols * (d + gap), height: gap + Math.ceil(points.length / cols) * (d + gap), channels: 3, background: "#7a8ca3" } })
      .composite(tiles).png().toBuffer();
  }
}
