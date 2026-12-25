import assert from "node:assert/strict";
import { test } from "node:test";
import { diagram } from "../eval/straighten.ts";
import { check } from "../src/core/check.ts";
import type { TactileSpec } from "../src/core/spec.ts";
import { measure, straighten, toGraph } from "../src/core/straighten.ts";
import samples from "../src/web/samples.json" with { type: "json" };

const sample = (id: string) => samples.find((s) => s.id === id)!;
const pairs = (s: TactileSpec) => toGraph(s)!.links.map((l) => [l.from, l.to]);

test("straighten: the first food web becomes 8 straight paths with the same links", () => {
  const first = sample("web").first as TactileSpec, r = straighten(first)!;
  assert.equal(r.before.slanted, 7);
  assert.deepEqual(r.after, { slanted: 0, bends: 0, crossings: 0 });
  assert.deepEqual(pairs(r.spec), pairs(first));
  assert.deepEqual(check(r.spec), []);
  assert.deepEqual(r.spec.labels.map((l) => [l.code, l.meaning]), first.labels.map((l) => [l.code, l.meaning]));
});

test("straighten: leaves sheets alone where position carries meaning", () => {
  for (const id of ["cell", "map", "chart", "circuit"]) assert.equal(straighten(sample(id).spec as TactileSpec), null, id);
});

test("straighten: does nothing when paths are already straight", () => {
  assert.equal(straighten(sample("web").spec as TactileSpec), null);
});

test("straighten: same input gives the same sheet", () => {
  assert.deepEqual(straighten(diagram(5)), straighten(diagram(5)));
});

test("straighten: random diagrams never lose a link, break a rule or get worse", () => {
  for (let seed = 1000; seed < 1030; seed++) {
    const spec = diagram(seed), r = straighten(spec);
    if (!r) continue;
    assert.deepEqual(pairs(r.spec), pairs(spec), `seed ${seed}`);
    assert.deepEqual(check(r.spec), [], `seed ${seed}`);
    assert.ok(measure(toGraph(r.spec)!).slanted <= r.before.slanted, `seed ${seed}`);
  }
});
