const { test } = require("node:test");
const assert = require("node:assert/strict");
const t = require("../ui/tide");
test("37 islands map to unique clickable hex centers and use complete artwork", () => {
  const d = t.chart();
  assert.equal(t.validate(d), d);
  for (let i = 0; i < 37; i++) assert.equal(t.hit(...t.xy(i)), i);
  for (const a of d.art) {
    assert.equal(a.length, 576);
    assert.ok(a.some(Boolean));
  }
});
test("600 deterministic matches finish with legal inventories", () => {
  for (let seed = 1; seed <= 200; seed++)
    for (let n = 2; n <= 4; n++) {
      const d = t.chart(seed),
        s = t.start(d, n);
      let k = 0;
      while (s.winner === -1 && k++ < 1000) t.act(d, s, t.policy(d, s));
      assert.ok(s.winner >= 0 && s.winner < n);
      assert.ok(s.round <= d.rounds);
      assert.equal(
        s.players[s.winner].vp,
        Math.max(...s.players.map((p) => p.vp)),
      );
      assert.ok(
        s.players.every((p) =>
          p.cargo.every((x) => Number.isSafeInteger(x) && x >= 0),
        ),
      );
    }
});
test("offers conserve inventory and freezes unrelated moves until resolved", () => {
  const d = t.chart(),
    s = t.start(d, 2, 2);
  const totals = () =>
    s.players[0].cargo.map((v, i) => v + s.players[1].cargo[i]);
  const old = totals();
  t.act(d, s, { type: "offer", give: 0, take: 1, qty: 1, want: 2, other: 1 });
  assert.throws(() => t.act(d, s, { type: "end" }));
  t.act(d, s, { type: "accept" });
  assert.deepEqual(totals(), old);
  assert.equal(s.actions, 2);
  assert.equal(s.players[0].cargo[1], 4);
  assert.throws(() =>
    t.act(d, s, { type: "offer", give: 0, take: 1, qty: 1, want: 1, other: 1 }),
  );
});
test("invalid actions do not mutate a match", () => {
  const d = t.chart(),
    s = t.start(d, 2),
    copy = structuredClone(s);
  for (const c of [
    { type: "sail", to: 0 },
    { type: "accept" },
    { type: "swap", give: 0, take: 0 },
    { type: "build" },
    { type: "deliver", index: 9 },
  ])
    assert.throws(() => t.act(d, s, c));
  assert.deepEqual(s, copy);
});
test("free sail, route building, upgrades and production", () => {
  const d = t.chart(),
    s = t.start(d, 2);
  t.act(d, s, { type: "sail", to: 17 });
  assert.equal(s.actions, 3);
  t.act(d, s, { type: "build" });
  assert.equal(s.owner[17], 0);
  assert.equal(s.routes.length, 1);
  t.act(d, s, { type: "end" });
  t.act(d, s, { type: "light" });
  assert.equal(s.rank[d.homes[1]], 2);
  const before = s.players[1].cargo[1];
  t.act(d, s, { type: "end" });
  assert.ok(s.players[1].cargo[1] >= before + 2);
});
