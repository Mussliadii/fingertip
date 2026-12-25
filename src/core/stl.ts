export interface Mask { w: number; h: number; mm: number; raised: Uint8Array }
export interface Rect { x: number; y: number; w: number; h: number }

/** Covers every raised cell with non-overlapping rectangles. */
export function toRects({ w, h, raised }: Mask): Rect[] {
  const used = new Uint8Array(w * h), out: Rect[] = [];
  const free = (x: number, y: number) => raised[y * w + x] === 1 && used[y * w + x] === 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!free(x, y)) continue;
      let rw = 1, rh = 1;
      while (x + rw < w && free(x + rw, y)) rw++;
      grow: while (y + rh < h) {
        for (let i = 0; i < rw; i++) if (!free(x + i, y + rh)) break grow;
        rh++;
      }
      for (let j = 0; j < rh; j++) used.fill(1, (y + j) * w + x, (y + j) * w + x + rw);
      out.push({ x, y, w: rw, h: rh });
    }
  return out;
}

/** Binary STL: a base plate with raised blocks sunk slightly into it, so slicers join them. */
export function toStl(mask: Mask, base = 1.6, raise = 1.0): ArrayBuffer {
  const { mm, h } = mask, rects = toRects(mask);
  const boxes = [[0, 0, 0, mask.w * mm, h * mm, base], ...rects.map((r) => [r.x * mm, (h - r.y - r.h) * mm, base - 0.3, (r.x + r.w) * mm, (h - r.y) * mm, base + raise])];
  const buf = new ArrayBuffer(84 + boxes.length * 12 * 50), v = new DataView(buf);
  v.setUint32(80, boxes.length * 12, true);
  // Corner index bits: 1 = x max, 2 = y max, 4 = z max. Two triangles per face, wound outwards.
  const faces: [number[], number[]][] = [
    [[0, 0, -1], [0, 2, 3, 0, 3, 1]], [[0, 0, 1], [4, 5, 7, 4, 7, 6]], [[0, -1, 0], [0, 1, 5, 0, 5, 4]],
    [[0, 1, 0], [2, 6, 7, 2, 7, 3]], [[-1, 0, 0], [0, 4, 6, 0, 6, 2]], [[1, 0, 0], [1, 3, 7, 1, 7, 5]],
  ];
  let o = 84;
  for (const b of boxes)
    for (const [n, idx] of faces)
      for (let t = 0; t < 6; t += 3) {
        for (const c of n) { v.setFloat32(o, c, true); o += 4; }
        for (const i of idx.slice(t, t + 3)) {
          for (const c of [b[i & 1 ? 3 : 0], b[i & 2 ? 4 : 1], b[i & 4 ? 5 : 2]]) { v.setFloat32(o, c, true); o += 4; }
        }
        o += 2;
      }
  return buf;
}
