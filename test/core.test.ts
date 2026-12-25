import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { labelDots, toCells } from "../src/core/braille.ts";
import { check } from "../src/core/check.ts";
import type { Shape, TactileSpec } from "../src/core/spec.ts";
import { TouchSheet } from "../src/core/touch.ts";

const shape = (o: Partial<Shape>): Shape => ({ id: "s", name: "s", kind: "ellipse", points: [{ x: 100, y: 100 }, { x: 140, y: 130 }], stroke: "medium", dashed: false, arrow: false, texture: "none", ...o });
const spec = (o: Partial<TactileSpec>): TactileSpec => ({ title: "t", shapes: [], labels: [], omitted: [], ...o });
const rules = (s: TactileSpec) => check(s).map((i) => i.rule);

test("braille: letters, numbers and the letter sign after a number", () => {
  assert.deepEqual(toCells("ab"), ["1", "12"]);
  assert.deepEqual(toCells("10"), ["3456", "1", "245"]);
  assert.deepEqual(toCells("1a"), ["3456", "1", "56", "1"]);
  assert.throws(() => toCells("é"));
});

test("braille: dot 4 sits right of dot 1", () => {
  const [d1, d4] = labelDots({ code: "c", x: 10, y: 10, meaning: "" });
  assert.equal(d4.x - d1.x, 2.5);
  assert.equal(d4.y, d1.y);
});

test("check: a clean sheet passes", () => {
  assert.deepEqual(check(spec({ shapes: [shape({})], labels: [{ code: "a", x: 98, y: 97, meaning: "x" }] })), []);
});

test("check: catches margin, size, gap, label and key problems", () => {
  assert.deepEqual(rules(spec({ shapes: [shape({ points: [{ x: 10, y: 100 }, { x: 40, y: 120 }] })] })), ["margin"]);
  assert.deepEqual(rules(spec({ shapes: [shape({ points: [{ x: 100, y: 100 }, { x: 102, y: 102 }] })] })), ["size"]);
  assert.deepEqual(rules(spec({ shapes: [shape({}), shape({ id: "b", points: [{ x: 100, y: 100 }, { x: 142, y: 132 }] })] })), ["gap"]);
  assert.deepEqual(rules(spec({ shapes: [shape({})], labels: [{ code: "a", x: 138, y: 97, meaning: "x" }] })), ["label"]);
  assert.ok(rules(spec({ labels: [{ code: "a", x: 50, y: 50, meaning: "x" }, { code: "a", x: 90, y: 50, meaning: "y" }] })).includes("key"));
});

test("check: crossing lines are allowed", () => {
  const l = (id: string, a: number[], b: number[]) => shape({ id, kind: "line", points: [{ x: a[0], y: a[1] }, { x: b[0], y: b[1] }] });
  assert.deepEqual(check(spec({ shapes: [l("a", [50, 100], [150, 100]), l("b", [100, 50], [100, 150])] })), []);
});

test("check: a small dot joined to a line is allowed", () => {
  const dot = shape({ id: "dot", points: [{ x: 100, y: 100 }, { x: 104.5, y: 104.5 }], texture: "solid" });
  const arm = shape({ id: "arm", kind: "line", points: [{ x: 100, y: 100 }, { x: 140, y: 80 }] });
  assert.deepEqual(check(spec({ shapes: [dot, arm] })), []);
});

test("touch: a finger feels a line under it and nothing on blank paper", async () => {
  const t = new TouchSheet(spec({ shapes: [shape({ stroke: "thick" })] }));
  const darkest = async (x: number, y: number) => {
    const img = sharp(await t.touch([{ x, y }]));
    const { data, info } = await img.extract({ left: 40, top: 40, width: 56, height: 56 }).grayscale().raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.width, 56);
    return Math.min(...data);
  };
  assert.ok((await darkest(140, 100)) < 120);
  assert.ok((await darkest(200, 180)) > 240);
});

test("touch: braille is read only under the finger, and edges do not crash", async () => {
  const t = new TouchSheet(spec({ labels: [{ code: "nu", x: 100, y: 100, meaning: "x" }] }));
  assert.deepEqual(t.brailleAt({ x: 105, y: 103 }), ["nu"]);
  assert.deepEqual(t.brailleAt({ x: 130, y: 103 }), []);
  assert.ok((await t.touch([{ x: 0, y: 0 }, { x: 999, y: 999 }])).length > 0);
});
