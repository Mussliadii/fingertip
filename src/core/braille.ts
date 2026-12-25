import type { Label } from "./spec.ts";

const LETTERS: Record<string, string> = {
  a: "1", b: "12", c: "14", d: "145", e: "15", f: "124", g: "1245", h: "125", i: "24", j: "245",
  k: "13", l: "123", m: "134", n: "1345", o: "135", p: "1234", q: "12345", r: "1235", s: "234", t: "2345",
  u: "136", v: "1236", w: "2456", x: "1346", y: "13456", z: "1356",
};
const NUMBER_SIGN = "3456";

/** Standard braille spacing in mm. */
export const CELL = { dot: 2.5, pitch: 6.0, dotDiameter: 1.6, h: 6.6 } as const;

/** Uncontracted braille: one string of raised dot numbers per cell. */
export function toCells(text: string): string[] {
  const cells: string[] = [];
  let inNumber = false;
  for (const ch of text.toLowerCase()) {
    if (/[0-9]/.test(ch)) {
      if (!inNumber) cells.push(NUMBER_SIGN);
      inNumber = true;
      cells.push(LETTERS["jabcdefghi"[Number(ch)]]);
    } else if (LETTERS[ch]) {
      // A letter a-j straight after a number would read as a digit without the letter sign.
      if (inNumber && ch <= "j") cells.push("56");
      inNumber = false;
      cells.push(LETTERS[ch]);
    } else throw new Error(`No braille cell for "${ch}"`);
  }
  return cells;
}

export function labelBox(l: Label) {
  const n = toCells(l.code).length;
  return { x: l.x, y: l.y, w: (n - 1) * CELL.pitch + CELL.dot + CELL.dotDiameter, h: CELL.h };
}

export function labelDots(l: Label) {
  const r = CELL.dotDiameter / 2;
  return toCells(l.code).flatMap((cell, i) =>
    [...cell].map((d) => {
      const n = Number(d) - 1;
      return { x: l.x + r + i * CELL.pitch + (n > 2 ? CELL.dot : 0), y: l.y + r + (n % 3) * CELL.dot };
    }),
  );
}
