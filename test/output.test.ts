import assert from "node:assert/strict";
import { test } from "node:test";
import { guide, place } from "../src/core/guide.ts";
import { toRects, toStl, type Mask } from "../src/core/stl.ts";
import samples from "../src/web/samples.json" with { type: "json" };
import { TactileSpec } from "../src/core/spec.ts";

const mask = (rows: string[]): Mask => ({ w: rows[0].length, h: rows.length, mm: 1, raised: Uint8Array.from(rows.join(""), (c) => Number(c)) });

test("stl: rectangles cover exactly the raised cells", () => {
  const m = mask(["0110", "0110", "1000", "1111"]), seen = new Uint8Array(16);
  for (const r of toRects(m)) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) seen[y * 4 + x]++;
  assert.deepEqual(seen, m.raised);
});

test("stl: every triangle's winding matches its normal, and the volume is right", () => {
  const buf = toStl(mask(["10", "00"]), 2, 1), v = new DataView(buf), n = v.getUint32(80, true);
  assert.equal(buf.byteLength, 84 + n * 50);
  let volume = 0;
  for (let i = 0; i < n; i++) {
    const f = Array.from({ length: 12 }, (_, k) => v.getFloat32(84 + i * 50 + k * 4, true));
    const [a, b, c] = [f.slice(3, 6), f.slice(6, 9), f.slice(9, 12)];
    const u = b.map((q, k) => q - a[k]), w = c.map((q, k) => q - a[k]);
    const x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    assert.ok(x[0] * f[0] + x[1] * f[1] + x[2] * f[2] > 0);
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  assert.ok(Math.abs(volume - (2 * 2 * 2 + 1.3)) < 1e-4); // plate plus one block sunk 0.3 mm
});

test("guide: starts with the frame and places parts correctly", () => {
  assert.equal(place({ x: 10, y: 10 }), "top left");
  assert.equal(place({ x: 148, y: 105 }), "centre");
  const cell = guide(TactileSpec.parse(samples.find((s) => s.id === "cell")!.spec));
  assert.match(cell[0].text, /^Start with both hands/);
});

test("samples: all five are valid sheets", () => {
  assert.equal(samples.length, 5);
  for (const s of samples) { TactileSpec.parse(s.spec); assert.ok(guide(s.spec as TactileSpec).length > 3); }
});
