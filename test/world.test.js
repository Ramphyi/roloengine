const test = require("node:test");
const assert = require("node:assert/strict");
const World = require("../ui/world");
const idle = () => {};
test("project round-trip and isolated play state", () => {
  const doc = World.fresh(),
    copy = JSON.parse(JSON.stringify(doc));
  assert.deepEqual(World.validate(copy), doc);
  const w = World.init(doc);
  for (let i = 0; i < 33; i++) World.step(w, { KeyW: true }, idle);
  assert.equal(w.score, 1);
  assert.equal(w.ground, true);
  assert.deepEqual(doc, copy);
});
test("sky steps can be completed using normal movement and jumps", () => {
  const w = World.init(World.fresh());
  World.step(w, {}, idle);
  for (const [x, z] of [
    [0, 0],
    [-1, 2.4],
    [1, 5.2],
    [0, 8.5],
  ]) {
    for (let i = 0; i < 62; i++) {
      const dx = x - w.player.x,
        dz = z - w.player.z;
      World.step(
        w,
        { Space: i === 0, KeyA: dx < -0.04, KeyD: dx > 0.04, KeyW: dz > 0.04 },
        idle,
      );
    }
    assert.equal(w.ground, true);
  }
  assert.equal(w.score, 4);
});
test("invalid transforms, duplicate IDs and invalid type are rejected", () => {
  for (const patch of [{ h: NaN }, { d: -1 }, { id: 2 }, { kind: "Other" }]) {
    const doc = World.fresh();
    Object.assign(doc.objects[0], patch);
    assert.throws(() => World.validate(doc));
  }
});
test("jump depends on contact and cannot repeat in air", () => {
  const w = World.init(World.fresh());
  World.step(w, {}, idle);
  World.step(w, { Space: true }, idle);
  const a = w.vy;
  World.step(w, {}, idle);
  World.step(w, { Space: true }, idle);
  assert.ok(a > 0 && w.vy < a);
});
test("OBJ import preserves proportions, resolves relative references and rejects invalid topology", () => {
  const mesh = World.readOBJ(
    "v -2 0 0\nv 2 0 0\nv 2 2 0\nv -2 2 0\nf -4/1 -3/2 -2/3 -1/4",
  );
  assert.deepEqual(mesh.triangles, [
    [0, 1, 2],
    [0, 2, 3],
  ]);
  assert.deepEqual(mesh.vertices[2], [0.5, 0.5, 0]);
  const d = World.fresh();
  d.objects.push({ ...World.object("Block", 80), kind: "Mesh", mesh });
  World.validate(JSON.parse(JSON.stringify(d)));
  mesh.triangles[0][1] = 4;
  assert.throws(() => World.validate(d));
  assert.throws(() => World.readOBJ("v 0 0 1\nf 1 1 0"));
});
test("motion components rotate and carry the player through a full lift cycle", () => {
  const d = World.fresh();
  Object.assign(d.objects[1], { bob: 1, period: 2 });
  d.objects[5].spin = 45;
  const w = World.init(d);
  for (let i = 0; i < 120; i++) {
    World.step(w, {}, idle);
    assert.equal(w.ground, true);
    assert.ok(Math.abs(w.player.y - Math.sin(((i + 1) * Math.PI) / 60)) < 1e-8);
  }
  assert.equal(w.objects[5].yaw, 90);
  assert.equal(d.objects[5].yaw, 0);
});
