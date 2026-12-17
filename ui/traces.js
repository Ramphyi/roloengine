"use strict";
// Synthetic regression runs. Generate only inputs, with the same rules as keyboard play.
function sampleRun(game, seed = 1) {
  const engine =
    typeof module === "undefined" ? RoloEngine : require("./runtime");
  const t = new engine.Timeline(game, game.id === "race" ? seed : 1),
    s = t.state;
  if (game.id === "race") {
    for (let i = 0; i < 10000 && !s.end; i++) {
      const steer = s.x > 0.3 ? 4 : s.x < -0.3 ? 8 : 0;
      t.step(1 | steer | (s.charge > 3 ? 16 : 0));
    }
  } else {
    const path = [
      [0, 8],
      [-8, 12],
      [-12, 12],
      [-13, -11],
      [-4, -12],
      [13, -9],
      [15, -9],
      [14, -5],
      [17, 5],
      [17, 12],
      [13, 13],
    ];
    for (const [x, z] of path) {
      for (let i = 0; i < 600 && !s.end; i++) {
        const dx = x - s.x,
          dz = z - s.z;
        if (Math.hypot(dx, dz) < 0.14) break;
        t.step(
          (dx > 0.08 ? 8 : dx < -0.08 ? 4 : 0) |
            (dz > 0.08 ? 1 : dz < -0.08 ? 2 : 0) |
            (i % 36 === 0 ? 16 : 0),
        );
      }
    }
  }
  return t;
}
if (typeof module !== "undefined") module.exports = sampleRun;
