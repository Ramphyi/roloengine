const test = require("node:test");
const assert = require("node:assert/strict");
const Levels = require("../ui/levels"),
  E = require("../ui/runtime"),
  sample = require("../ui/traces");
function build(d) {
  return Levels.factory(d.game)(E, Levels.validate(d, true));
}
for (const [id, n] of [
  ["vale", 1],
  ["race", 1],
  ["race", 2],
  ["race", 3],
]) {
  test("Playable level round trip " + id + " " + n, () => {
    const doc = Levels.fresh(id, n),
      copy = JSON.parse(JSON.stringify(doc)),
      game = build(copy);
    const sim = sample(game, n);
    assert.ok(sim.state.end);
    assert.deepEqual(doc, copy);
    const restored = E.Timeline.restore(game, sim.pack());
    assert.deepEqual(restored.state, sim.state);
  });
}
test("Sculpting affects collision, respects stroke boundaries and supports restore", () => {
  const d = Levels.fresh("vale"),
    seen = new Set();
  Levels.brush(d, 0, 1, 0, "Raise", 0, seen);
  Levels.brush(d, 0, 1, 0, "Raise", 0, seen);
  assert.equal(d.heights["0,1"], 2);
  Levels.brush(d, 0, 1, 0, "Flatten", 6, new Set());
  const sim = new E.Timeline(build(d));
  for (let i = 0; i < 60; i++) sim.step(1);
  assert.ok(sim.state.z < 0.5);
  Levels.brush(d, 0, 1, 0, "Restore", 0, new Set());
  const open = new E.Timeline(build(d));
  for (let i = 0; i < 60; i++) open.step(1);
  assert.ok(open.state.z > 3);
});
test("Changed beacon and crystal positions control gameplay", () => {
  const doc = Levels.fresh("vale");
  doc.objects.find((a) => a.kind === "Crystal").z = 0;
  const o = doc.objects.find((a) => a.kind === "Beacon");
  o.z = 0;
  const sim = new E.Timeline(build(doc));
  sim.step(0);
  assert.deepEqual(sim.state.lit, [0]);
  assert.equal(sim.state.total, 1);
});
test("Circuit edges, widths, slopes and driving surfaces follow control points", () => {
  const d = Levels.fresh("race");
  Object.assign(d.points[0], {
    x: -530,
    y: 8,
    left: 9,
    right: -2,
    width: 1.45,
  });
  const game = build(d),
    start = game.track(d, 0);
  assert.deepEqual(start.at(0), [-530, 8, 0]);
  assert.deepEqual(start.at(0), game.track(d, 2600).at(0));
  assert.equal(start.width, 1.45);
  assert.equal(start.verge(-50), 9);
  assert.equal(start.verge(50), -2);
  d.objects.push(Levels.entity("Boost", 4200, 0, 0));
  const sim = new E.Timeline(build(d));
  sim.step(1);
  assert.equal(sim.state.charge, 100);
});
test("Invalid imports and impossible starts are blocked", () => {
  const d = Levels.fresh("vale");
  d.heights["0,0"] = -1;
  assert.throws(() => build(d), /water/);
  d.objects[0].id = 2;
  assert.throws(() => Levels.validate(d));
});
