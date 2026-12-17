"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const W = require("../ui/world");
const coast = W.coast;
test("Generated terrain is deterministic and JSON preserves the walkable surface", () => {
  for (const seed of [0, 1, 349, 999999]) {
    const a = W.createIsland(seed, "Meadow", 12);
    assert.deepEqual(a, W.createIsland(seed, "Meadow", 12));
    assert.deepEqual(W.validate(JSON.parse(JSON.stringify(a))), a);
    assert.equal(W.init(a).target, 12);
    for (const o of a.objects.filter((o) => o.kind === "Crystal")) {
      assert.ok(Math.hypot(o.x, o.z + 3) > 1.02);
      assert.ok(coast.sample(a.terrain, o.x, o.z) > coast.sea + 0.08);
    }
  }
});
test("Sculpting modifies collision, painting preserves it and bad terrain is rejected", () => {
  const d = W.createIsland(204, "Dunes", 5);
  const g = d.terrain;
  const [x, z] = [0, -3];
  const initial = coast.sample(g, x, z);
  coast.brush(g, x, z, 1.8, "Raise", 0);
  const raised = coast.sample(g, x, z);
  assert.ok(raised > initial);
  coast.brush(g, x, z, 1.8, "Paint", 2);
  assert.equal(coast.sample(g, x, z), raised);
  d.objects[0].y = raised + 0.4;
  const w = W.init(d);
  for (let i = 0; i < 35; i++) W.step(w, {}, () => {});
  assert.equal(w.player.y, raised);
  assert.ok(w.ground);
  g.height[1] = NaN;
  assert.throws(() => W.validate(d));
  g.height[1] = 0;
  g.paint[12] = 64;
  assert.throws(() => W.validate(d));
});
test("Breakwater can be completed using directional input, with no simulation edits", () => {
  const d = W.breakwater(),
    w = W.init(d),
    update = Function(d.script + ";return update")();
  for (const [x, z] of [
    [-2.7, -2.14],
    [-4.7, -0.02],
    [-4.7, -1.65],
    [-0.65, -1.65],
    [-0.65, 3.54],
    [-0.57, 0.14],
    [4.3, 0.14],
    [4.56, 1.31],
    [3, 1.55],
  ]) {
    for (let i = 0; i < 160 && !w.won; i++) {
      const p = w.player,
        dx = x - p.x,
        dz = z - p.z;
      if (Math.hypot(dx, dz) < 0.1) break;
      W.step(
        w,
        {
          KeyA: dx < -0.05,
          KeyD: dx > 0.05,
          KeyS: dz < -0.05,
          KeyW: dz > 0.05,
        },
        update,
      );
    }
  }
  assert.equal(w.score, 4);
  assert.ok(w.won);
  assert.ok(w.objects.find((o) => o.kind === "Lighthouse").lit);
  assert.equal(
    d.objects.filter((o) => o.kind === "Crystal" && o.visible).length,
    4,
  );
});
