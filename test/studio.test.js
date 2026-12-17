const test = require("node:test");
const assert = require("node:assert/strict");
const { Timeline, digest } = require("../ui/runtime");
const race = require("../ui/race"),
  vale = require("../ui/vale"),
  sample = require("../ui/traces");
for (const [game, seed] of [
  [race, 1],
  [race, 2],
  [race, 3],
  [vale, 1],
]) {
  test(
    game.name + " " + seed + " completes and restores from serialized inputs",
    () => {
      const t = sample(game, seed);
      assert.ok(t.state.end);
      if (game === race) {
        assert.equal(t.state.place, 1);
        assert.equal(t.state.splits.length, 2);
      } else assert.equal(new Set(t.state.lit).size, 5);
      const data = JSON.parse(JSON.stringify(t.pack()));
      const r = Timeline.restore(game, data);
      assert.deepEqual(r.state, t.state);
      const n = t.frame,
        hash = digest(t.state);
      for (const i of [1, 299, 300, 301, 611, n - 1]) {
        t.seek(i);
        const fresh = new Timeline(game, seed);
        data.inputs.slice(0, i).forEach((k) => fresh.step(k));
        assert.deepEqual(t.state, fresh.state);
      }
      t.seek(n);
      assert.equal(digest(t.state), hash);
    },
  );
}
test("future checkpoints are discarded on branch", () => {
  const t = sample(race);
  t.seek(100);
  t.step(2);
  assert.equal(t.inputs.length, 101);
  assert.equal(t.checkpoints.size, 1);
  assert.equal(t.inputs[100], 2);
});
test("invalid input, wrong game and hash mismatch are rejected", () => {
  const data = sample(vale).pack();
  assert.throws(() => Timeline.restore(race, data));
  assert.throws(() => Timeline.restore(vale, { ...data, inputs: [-1] }));
  assert.throws(() => Timeline.restore(vale, { ...data, hash: "changed" }));
});
test("build uses a rising edge, jump lands and construction persists", () => {
  const t = new Timeline(vale);
  for (let i = 0; i < 60; i++) t.step(48);
  assert.equal(t.state.planks, 11);
  assert.equal(t.state.y, 0.45);
  assert.equal(Timeline.restore(vale, t.pack()).state.blocks["0,1"], 2);
});
