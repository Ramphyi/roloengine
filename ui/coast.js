"use strict";
// Shared terrain, art and collision primitives. No DOM dependencies in simulation.
function makeCoast() {
  const { sin, cos, hypot, PI } = Math,
    sea = -1.85,
    S = 33,
    step = 0.56,
    half = 16;
  const palette = {
    Lighthouse: "#ec4936",
    Cottage: "#cf4b2e",
    Fir: "#257564",
    Skiff: "#fff0cd",
    Fence: "#e7c493",
    Boulder: "#797585",
    Barrel: "#b86a38",
    Lantern: "#f9ba46",
    Wildflowers: "#fff5cc",
    Jetty: "#a46949",
    Buoy: "#f25236",
  };
  const heights = {
    Lighthouse: 7.1,
    Cottage: 2.8,
    Fir: 3,
    Skiff: 3.1,
    Fence: 1,
    Boulder: 1,
    Barrel: 1,
    Lantern: 2.3,
    Wildflowers: 0.55,
    Jetty: 1.6,
    Buoy: 1.5,
  };
  function random(seed) {
    return () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  }
  const terrainColor = [
    0x8db458, 0xe1b473, 0x697882, 0x73987c, 0xa9c15a, 0xffcf88,
  ];
  function land() {
    const rng = random(886),
      height = [],
      paint = [];
    for (let j = 0; j < S; j++)
      for (let i = 0; i < S; i++) {
        const x = (i - half) * step,
          z = (j - half) * step,
          r =
            hypot(x * 0.94, z * 1.14) +
            0.28 * sin(z * 1.6 + x * 0.6) +
            0.19 * cos(x * 2.7 - z * 0.5) +
            0.28 * rng();
        const h =
          r > 7.72
            ? sea
            : r > 6.8
              ? -1.35 + 0.76 * rng()
              : r > 6.34
                ? -0.25 * rng()
                : 0;
        height.push(+h.toFixed(3));
        const trail =
          (Math.abs(x - 0.47 * z - 0.4 * sin(z * 1.35) - 0.46) < 0.74 &&
            z < 2.8) ||
          (Math.abs(z + 0.73 + 0.19 * x) < 0.64 && x < 0.58 && x > -4.7);
        paint.push(trail ? 1 : rng() < 0.24 ? 4 : 0);
      }
    return { height, paint };
  }
  function validate(g) {
    if (
      !g ||
      !Array.isArray(g.height) ||
      !Array.isArray(g.paint) ||
      g.height.length !== S * S ||
      g.paint.length !== S * S ||
      !g.height.every((h) => Number.isFinite(h) && h >= sea && h <= 5) ||
      !g.paint.every(
        (i) => Number.isInteger(i) && i >= 0 && i < terrainColor.length,
      )
    )
      throw Error("Invalid island terrain");
  }
  // The diagonal of every cell matches the triangle split in drawLand.
  function sample(g, x, z) {
    if (!g) return null;
    const u = x / step + half,
      v = z / step + half,
      i = Math.floor(u),
      j = Math.floor(v);
    if (i < 0 || j < 0 || i >= S - 1 || j >= S - 1) return sea;
    const k = j * S + i,
      fx = u - i,
      fz = v - j,
      H = g.height;
    return fx + fz <= 1
      ? H[k] * (1 - fx - fz) + H[k + 1] * fx + H[k + S] * fz
      : H[k + S + 1] * (fx + fz - 1) +
          H[k + 1] * (1 - fz) +
          H[k + S] * (1 - fx);
  }
  function brush(g, x, z, radius, mode, material) {
    for (let j = 1; j < S - 1; j++)
      for (let i = 1; i < S - 1; i++) {
        const a =
          1 - hypot(x - (i - half) * step, z - (j - half) * step) / radius;
        if (a <= 0) continue;
        const k = j * S + i;
        if (mode === "Paint") g.paint[k] = material;
        else
          g.height[k] = +Math.max(
            sea,
            Math.min(
              5,
              mode === "Level"
                ? 0
                : g.height[k] + a * (mode === "Raise" ? 0.26 : -0.26),
            ),
          ).toFixed(3);
      }
  }
  function scene(object) {
    const objects = [],
      terrain = land();
    function add(
      kind,
      name,
      x,
      z,
      size = 1,
      yaw = 0,
      y = sample(terrain, x, z),
      color,
    ) {
      const o = object(kind, objects.length + 1, x, y, z);
      Object.assign(o, {
        name,
        w: size,
        h: size,
        d: size,
        yaw,
        color: color || o.color,
      });
      objects.push(o);
      return o;
    }
    add("Player", "Harbor keeper", 0, -3, 0.82, 0, 0, "#ffb32a");
    add("Lighthouse", "North light", 1.58, 2.52, 1, 7);
    add("Cottage", "Keeper’s cottage", -3.22, 1.43, 1.08, -12);
    add("Jetty", "East pier", 7.72, -0.34, 1, 0, sea);
    add("Skiff", "Morning tide", 9.74, 2.38, 1.07, -12, sea).bob = 0.06;
    add("Skiff", "Outbound sail", -11.1, -3.75, 1.15, -7, sea, "#ffc669").bob =
      0.08;
    for (const [x, z] of [
      [-2.7, -2.14],
      [-4.7, -0.02],
      [-0.65, 3.54],
      [4.56, 1.31],
    ]) {
      const o = add(
        "Crystal",
        "Sun shard " + (objects.filter((a) => a.kind === "Crystal").length + 1),
        x,
        z,
        0.88,
        30,
        0.19,
        "#ffb62e",
      );
      o.spin = 75;
    }
    for (const [x, z, a] of [
      [-4.9, -2.47, 56],
      [-3.66, -3.78, 30],
      [-2.06, -4.47, 16],
      [2.25, -4.2, -28],
      [3.6, -3.31, -40],
      [4.86, -2.28, -40],
      [3.88, 2.89, 32],
    ])
      add("Fence", "Split rail", x, z, 0.86, a);
    for (const [x, z] of [
      [-1.42, -1.03],
      [2.86, 0.34],
      [-4.28, 0.25],
    ])
      add("Lantern", "Path light", x, z, 0.77);
    for (const [x, z, s] of [
      [-5.22, 1.4, 1.05],
      [-4.7, 2.5, 1.31],
      [-3.64, 3.58, 1.52],
      [-2, 4.14, 0.91],
      [-1.28, 4.85, 1.25],
      [0.38, 4.84, 1.16],
      [3.19, 3.82, 1.12],
      [4.48, 2.94, 0.97],
      [5.41, 2.02, 0.72],
      [4.56, -1.55, 0.61],
      [-5.04, -1.59, 0.67],
      [-3.62, -3.13, 0.53],
    ])
      add(
        "Fir",
        "Coastal fir",
        x,
        z,
        s,
        Math.round(z * 60),
        0,
        s > 0.97 ? "#176052" : "#338156",
      );
    for (const [x, z] of [
      [-2.3, -0.05],
      [-1.8, 0.22],
      [5.15, 0.42],
      [4.75, 0.26],
    ])
      add("Barrel", "Oak cask", x, z, 0.72);
    for (const [x, z] of [
      [-7.5, -5.7],
      [8, -4.6],
      [10, 4.5],
    ])
      add("Buoy", "Channel buoy", x, z, 0.82, 0, sea).bob = 0.08;
    const rng = random(889);
    for (let n = 0; n < 27; n++) {
      const a = n * 2.4,
        r = 7.5 + rng() * 0.95;
      if (Math.abs(sin(a)) < 0.17 && cos(a) > 0) continue;
      add(
        "Boulder",
        "Basalt",
        cos(a) * r,
        sin(a) * r * 0.85,
        0.45 + 1.09 * rng(),
        a * 10,
        sea - 0.09,
        n % 3 ? "#635c68" : "#84767a",
      );
    }
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      add(
        "Wildflowers",
        "Sea asters",
        cos(a) * 4.65,
        sin(a) * 3.94,
        0.71,
        30 * i,
        0,
        i % 3 ? "#fff0c1" : "#ff7352",
      );
    }
    return {
      version: 1,
      name: "Breakwater",
      terrain,
      objects,
      script: `// Light the beacon before the fishing boats return.
function update(world, keys, dt) {
  world.speed = keys.ShiftLeft ? 5.2 : 3.25;
  world.jump = 6.2;
  const tower = world.objects.find(o => o.kind === "Lighthouse" && o.visible);
  const player = world.player;
  if (!player || !tower) return;
  const nearby = Math.hypot(player.x - tower.x, player.z - tower.z) < 1.9;
  if (world.score === world.target && nearby) {
    world.won = true;
    tower.lit = true;
  }
  world.message = world.won ? "The beacon is lit" :
    world.score === world.target ? "Return to the lighthouse" : "Find the sun shards";
}`,
    };
  }
  // Colored faces are built once per model. The same geometry drives asset previews.
  const models = new Map();
  function geometry(kind, C) {
    const out = [],
      dark = 0x253850,
      cream = 0xffefcd,
      wood = 0x805038,
      glass = 0xffd469;
    function face(color, ...p) {
      out.push({ color, p });
    }
    function lathe(x, y, z, r, h, top, color, n = 10, offset = 0, depth = 1) {
      const ring = (r, y) =>
        Array.from({ length: n }, (_, i) => [
          x + r * cos((i * 2 * PI) / n + offset),
          y,
          z + depth * r * sin((i * 2 * PI) / n + offset),
        ]);
      const base = ring(r, y),
        cap = ring(top, y + h);
      face(color, ...cap);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        face(color, base[i], base[j], cap[j], cap[i]);
      }
    }
    function box(x, y, z, w, h, d, c) {
      const p = (u, v) => [x + w * u, y, z + d * v],
        base = [p(-0.5, -0.5), p(0.5, -0.5), p(0.5, 0.5), p(-0.5, 0.5)],
        cap = base.map(([a, b, c]) => [a, b + h, c]);
      face(c, ...cap);
      face(c, ...base.slice().reverse());
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        face(c, base[i], base[j], cap[j], cap[i]);
      }
    }
    switch (kind) {
      case "Lighthouse": {
        let y = 0;
        for (const [h, r, s, c] of [
          [0.28, 1.32, 1.23, dark],
          [0.14, 1.23, 1.22, 0xae8870],
          [1.16, 1.11, 1.02, cream],
          [0.84, 1.02, 0.955, C],
          [0.92, 0.955, 0.88, cream],
          [0.86, 0.88, 0.8, C],
          [0.8, 0.8, 0.735, cream],
          [0.23, 0.81, 1.1, dark],
          [0.13, 1.17, 1.17, dark],
          [0.12, 0.73, 0.68, C],
          [0.94, 0.65, 0.65, glass],
          [0.13, 0.81, 0.81, dark],
          [0.53, 0.91, 0.2, C],
          [0.15, 0.19, 0.16, dark],
          [0.44, 0.037, 0.025, dark],
        ]) {
          lathe(0, y, 0, r, h, s, c, 16, 0.196);
          y += h;
        }
        for (let i = 0; i < 12; i++) {
          const a = (i * PI) / 6,
            x = cos(a),
            z = sin(a);
          box(x * 1.05, 5.36, z * 1.05, 0.047, 0.53, 0.047, dark);
          if (i % 2 === 0)
            box(x * 0.645, 5.45, z * 0.645, 0.077, 1.05, 0.077, dark);
        }
        for (const h of [5.65, 5.89]) {
          for (let i = 0; i < 12; i++) {
            const p = (a, y) => [
              1.07 * cos((a * PI) / 6),
              y,
              1.07 * sin((a * PI) / 6),
            ];
            face(
              dark,
              p(i, h),
              p(i + 1, h),
              p(i + 1, h + 0.047),
              p(i, h + 0.047),
            );
          }
        }
        box(0, 0.27, -1.07, 0.62, 1.07, 0.14, dark);
        box(0, 0.31, -1.153, 0.45, 0.95, 0.05, wood);
        box(0, 0.91, -1.19, 0.25, 0.24, 0.02, glass);
        for (const h of [1.73, 2.82, 3.83, 4.48]) {
          const r = 1.09 - h * 0.073;
          box(0, h, -r, 0.25, 0.41, 0.11, dark);
          box(0, h + 0.04, -r - 0.06, 0.14, 0.27, 0.02, glass);
          box(r, h - 0.29, 0, 0.1, 0.38, 0.26, dark);
        }
        box(0, 0.11, -1.34, 0.83, 0.17, 0.4, 0xba9980);
        box(0, 0, -1.58, 0.95, 0.14, 0.4, 0x8b7b70);
        face(C, [0, y - 0.06, 0], [0.82, y - 0.23, 0], [0, y - 0.41, 0]);
        break;
      }
      case "Cottage": {
        box(0, 0, 0, 2.84, 0.22, 1.96, 0x655663);
        box(0, 0.22, 0, 2.75, 1.37, 1.89, cream);
        for (const s of [-1, 1]) {
          face(
            cream,
            [s * 1.374, 1.58, -0.95],
            [s * 1.374, 1.58, 0.95],
            [s * 1.374, 2.59, 0],
          );
          for (let j = 0; j < 5; j++) {
            const p = (a, b) => [a * 1.61, 2.63 - b * 1.12, s * b * 1.19];
            face(
              j % 2 ? C : 0xe65734,
              p(-1, j / 5),
              p(1, j / 5),
              p(1, (j + 1) / 5),
              p(-1, (j + 1) / 5),
            );
          }
          box(0, 1.43, s * 1.189, 3.27, 0.13, 0.11, wood);
          for (const x of [-1.34, 1.34])
            box(x, 0.19, s * 0.937, 0.11, 1.34, 0.1, wood);
          for (const x of [-0.84, 0.84]) {
            box(x, 0.66, s * 0.967, 0.55, 0.63, 0.1, dark);
            box(x, 0.72, s * 1.02, 0.43, 0.48, 0.03, glass);
            box(x, 0.74, s * 1.04, 0.046, 0.53, 0.02, wood);
            box(x, 0.59, s * 1.02, 0.72, 0.09, 0.18, wood);
          }
          box(s * 1.38, 0.68, 0, 0.09, 0.6, 0.54, dark);
          box(s * 1.44, 0.72, 0, 0.03, 0.5, 0.4, glass);
        }
        box(0, 0.21, -0.96, 0.6, 1.12, 0.1, wood);
        box(0, 0.22, -1.02, 0.47, 1.04, 0.03, 0x226376);
        box(0, 2.57, 0, 3.32, 0.1, 0.15, C);
        box(-0.99, 2, 0.22, 0.38, 0.98, 0.41, 0x845252);
        box(-0.99, 2.91, 0.22, 0.5, 0.14, 0.55, dark);
        box(0, 0, -1.21, 0.8, 0.22, 0.48, wood);
        break;
      }
      case "Fir":
        lathe(0, 0, 0, 0.125, 1.4, 0.085, wood, 6);
        for (let i = 0; i < 4; i++)
          lathe(
            0,
            0.4 + i * 0.52,
            0,
            0.88 - 0.153 * i,
            1.32 - 0.09 * i,
            0.014,
            [0x174e47, C, C, 0x479863][i],
            8,
            0.41 * i,
          );
        break;
      case "Fence":
        for (const x of [-0.87, 0.87]) {
          box(x, 0, 0, 0.145, 0.88, 0.15, wood);
          box(x, 0.8, 0, 0.17, 0.09, 0.17, C);
        }
        for (const y of [0.23, 0.58]) box(0, y, 0, 1.84, 0.133, 0.084, C);
        break;
      case "Boulder":
        lathe(0, 0, 0, 0.71, 0.56, 0.58, C, 6, 0.35, 0.76);
        lathe(0, 0.56, 0, 0.58, 0.41, 0.29, C, 6, 0.35, 0.76);
        break;
      case "Barrel":
        lathe(0, 0, 0, 0.36, 0.48, 0.41, C);
        lathe(0, 0.48, 0, 0.41, 0.47, 0.36, C);
        for (const h of [0.12, 0.76]) lathe(0, h, 0, 0.396, 0.082, 0.396, dark);
        break;
      case "Lantern":
        lathe(0, 0, 0, 0.115, 1.88, 0.068, wood, 6);
        box(0, 1.68, 0, 0.41, 0.1, 0.41, dark);
        box(0, 1.78, 0, 0.32, 0.42, 0.32, C);
        lathe(0, 2.2, 0, 0.34, 0.24, 0.055, dark, 4, PI / 4);
        break;
      case "Wildflowers":
        for (let i = 0; i < 8; i++) {
          const x = 0.41 * cos(2.4 * i),
            z = 0.26 * sin(2.4 * i),
            h = 0.22 + 0.14 * sin(i);
          lathe(x, 0, z, 0.037, h, 0.012, 0x558048, 3);
          lathe(x, h, z, 0.065, 0.074, 0.099, C, 5);
        }
        break;
      case "Buoy":
        lathe(0, 0, 0, 0.42, 0.42, 0.32, C);
        lathe(0, 0.42, 0, 0.32, 0.24, 0.24, cream);
        lathe(0, 0.66, 0, 0.24, 0.24, 0.15, C);
        box(0, 0.9, 0, 0.08, 0.54, 0.08, dark);
        box(0, 1.44, 0, 0.19, 0.18, 0.19, glass);
        break;
      case "Skiff":
        lathe(0, 0, 0, 1.24, 0.46, 1.59, 0x993b2e, 8, 0, 0.36);
        lathe(0, 0.46, 0, 1.61, 0.12, 1.63, cream, 8, 0, 0.36);
        lathe(0, 0.59, 0, 1.43, 0.04, 1.44, wood, 8, 0, 0.35);
        box(0, 0.58, 0, 0.062, 2.87, 0.062, wood);
        face(C, [0.08, 0.87, 0], [1.42, 0.87, 0], [0.08, 3.19, 0]);
        face(cream, [-0.11, 1, 0], [-1.33, 1.03, 0], [-0.11, 2.76, 0]);
        face(0xff5634, [0, 3.45, 0], [0.61, 3.32, 0], [0, 3.2, 0]);
        break;
      case "Jetty":
        for (let i = 0; i < 15; i++)
          box((i - 7) * 0.35, 1.67, 0, 0.336, 0.18, 1.62, i % 3 ? C : 0xcc9160);
        for (const x of [-2.4, -0.79, 0.79, 2.4])
          for (const z of [-0.72, 0.72]) {
            lathe(x, 0, z, 0.12, 2.23, 0.12, wood, 7);
            lathe(x, 2.04, z, 0.134, 0.09, 0.134, cream, 7);
          }
        break;
    }
    return out.map(({ p, color }) => {
      const [a, b, c] = p,
        u = b.map((x, i) => x - a[i]),
        v = c.map((x, i) => x - a[i]);
      // Clockwise winding when viewed from above.
      const x = u[2] * v[1] - u[1] * v[2],
        y = u[0] * v[2] - u[2] * v[0],
        z = u[1] * v[0] - u[0] * v[1],
        l = hypot(x, y, z) || 1;
      return { p, color, n: [x / l, y / l, z / l] };
    });
  }
  function drawModel(m, o, C, s, c) {
    const key = o.kind + C;
    if (!models.has(key)) {
      if (models.size > 100) models.clear();
      models.set(key, geometry(o.kind, C));
    }
    for (const { p, color, n } of models.get(key)) {
      const q = p.map(([x, y, z]) =>
        m.point(
          o.x + x * o.w * c + z * o.d * s,
          o.y + y * o.h,
          o.z + z * o.d * c - x * o.w * s,
        ),
      );
      const light =
        0.68 +
        0.41 *
          Math.max(
            0,
            n[1] * 0.83 -
              (n[0] * c + n[2] * s) * 0.48 -
              (n[2] * c - n[0] * s) * 0.33,
          );
      m.face(q, color, color === 0xffd469 ? 1.13 : light);
    }
  }
  function drawLand(m, g, objects, grid) {
    const H = g.height,
      P = H.map((y, i) =>
        m.point(((i % S) - half) * step, y, (Math.floor(i / S) - half) * step),
      );
    const rng = random(838);
    const shadows = objects
      .filter(
        (o) =>
          o.visible &&
          [
            "Lighthouse",
            "Cottage",
            "Player",
            "Fir",
            "Boulder",
            "Barrel",
            "Fence",
            "Lantern",
            "Crystal",
          ].includes(o.kind),
      )
      .map((o) => {
        const h = (heights[o.kind] || 1) * o.h;
        return [
          o.x + 0.25 * h,
          o.z + 0.135 * h,
          h * 0.42 + 0.33,
          o.w *
            ({ Lighthouse: 1.04, Cottage: 1.1, Fir: 0.71, Player: 0.41 }[
              o.kind
            ] || 0.3),
        ];
      });
    for (let j = 0; j < S - 1; j++)
      for (let i = 0; i < S - 1; i++) {
        const a = j * S + i,
          b = a + 1,
          c = a + S,
          d = c + 1;
        const x = (i - half + 0.5) * step,
          z = (j - half + 0.5) * step,
          lo = Math.min(H[a], H[b], H[c], H[d]),
          hi = Math.max(H[a], H[b], H[c], H[d]);
        if (hi <= sea) continue;
        const cliff = lo < -0.63;
        let col = cliff
          ? [0x524c5c, 0x64576a, 0x837376, 0x725f68][Math.floor(rng() * 4)]
          : terrainColor[g.paint[a]];
        let light = 0.956 + rng() * 0.078;
        if (!cliff) {
          for (const [u, v, w, r] of shadows) {
            const dx = x - u,
              dz = z - v;
            if (
              ((dx * 0.88 + dz * 0.47) / w) ** 2 +
                ((dz * 0.88 - dx * 0.47) / r) ** 2 <
              1
            ) {
              light *= 0.713;
              break;
            }
          }
        }
        if (grid && (i + j) % 2 === 0) light *= 0.79;
        m.face([P[a], P[b], P[c]], col, light * (cliff ? 0.88 : 1));
        m.face([P[b], P[d], P[c]], col, light * (cliff ? 0.72 : 0.972));
        if (!cliff && g.paint[a] === 0 && rng() < 0.61) {
          const y = sample(g, x, z);
          for (let n = 0; n < 3; n++) {
            const u = x + rng() * 0.19 - 0.08,
              v = z + rng() * 0.16;
            m.face(
              [
                m.point(u - 0.052, y - 0.04, v),
                m.point(u + 0.04, y - 0.04, v),
                m.point(u + 0.09, y + 0.09 + rng() * 0.15, v),
              ],
              n === 0 ? 0xc2d765 : 0x679343,
              light,
            );
          }
        }
        if (lo <= sea) {
          const p = m.point(x, sea, z);
          const u = (x - 0.08 * z) * 1.053,
            v = z * 1.065;
          m.face(
            [
              p,
              m.point(u - 0.5, sea, v - 0.45),
              m.point(u + 0.5, sea, v + 0.44),
              m.point(u + 0.47, sea, v + 0.54),
            ],
            0x9de8d9,
          );
        }
      }
  }
  function background(ctx, camera, t) {
    const horizon = 270 - 627 * Math.tan(camera.pitch),
      line = Math.min(540, Math.max(-100, horizon));
    const sky = ctx.createLinearGradient(0, line - 282, 0, line);
    sky.addColorStop(0, "#409aca");
    sky.addColorStop(0.75, "#ffcc9f");
    sky.addColorStop(1, "#fff2c7");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 960, 540);
    const water = ctx.createLinearGradient(0, line, 0, 540);
    water.addColorStop(0, "#94d9d4");
    water.addColorStop(0.38, "#369fab");
    water.addColorStop(1, "#135e78");
    ctx.fillStyle = water;
    ctx.fillRect(0, line, 960, 540 - line);
    const rng = random(425),
      sun = 220 - 500 * Math.sin(camera.yaw + 0.45);
    if (line > 0) {
      ctx.fillStyle = "#fff7d4";
      ctx.beginPath();
      ctx.arc(sun, line - 27, 19, 0, 7);
      ctx.fill();
    }
    for (let i = 0; i < 580; i++) {
      const y = rng() ** 1.5,
        x = rng() * 960 + 7 * sin(t * 0.022 + i);
      ctx.fillStyle =
        Math.abs(x - sun) < rng() * 130
          ? "#fff1c985"
          : i % 3
            ? "#b4ffed35"
            : "#00648824";
      ctx.fillRect(
        x,
        line + y * (540 - line),
        rng() * 54 * (0.15 + y),
        0.65 + y * 2.7,
      );
    }
    for (let i = 0; i < 8; i++) {
      const x = ((((i * 155 - camera.yaw * 506) % 1280) + 1280) % 1280) - 132;
      const y = line + 6 + rng() * 21;
      ctx.fillStyle = i % 2 ? "#7eb4b6" : "#94c1bc";
      ctx.beginPath();
      ctx.moveTo(x - 102, y);
      for (let j = -5; j <= 5; j++)
        ctx.lineTo(x + j * 16, y - (6 - Math.abs(j)) * (3 + 6 * rng()));
      ctx.lineTo(x + 106, y);
      ctx.fill();
    }
    ctx.strokeStyle = "#2a5368";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) {
      const x = 732 + i * 28 + 14 * sin(t * 0.009 + i),
        y = line + 67 + 23 * cos(i * 2.1 + t * 0.012),
        a = 3 + sin(t * 0.12 + i) * 2;
      ctx.beginPath();
      ctx.moveTo(x - 8, y - a);
      ctx.quadraticCurveTo(x - 3, y - a, x, y);
      ctx.quadraticCurveTo(x + 3, y - a, x + 8, y - a);
      ctx.stroke();
    }
  }
  function tide(m, t) {
    // A narrow shallows band around the coast. Geometry is behind the rocks.
    for (let i = 0; i < 74; i++) {
      const a = (i / 74) * 2 * PI,
        b = ((i + 1) / 74) * 2 * PI,
        r = 8.67 + 0.27 * sin(a * 12) + 0.12 * sin(t * 0.031 + i * 0.4);
      const p = (a, r) => m.point(r * cos(a), sea - 0.02, r * 0.84 * sin(a));
      m.face([p(a, 0), p(a, r), p(b, r)], 0x41bdbc, 0.96 + 0.04 * sin(a * 3));
      m.face(
        [p(a, r), p(b, r), p(b, r + 0.22), p(a, r + 0.22)],
        i % 4 ? 0x96ebe0 : 0x62cbc2,
      );
      if (i % 3)
        m.face([p(a, r + 0.52), p(b, r + 0.52), p(b, r + 0.62)], 0x92d9d4);
    }
  }
  function overlay(ctx, m, objects, t) {
    for (const o of objects) {
      if (!o.visible) continue;
      const high = o.kind === "Lighthouse",
        shard = o.kind === "Crystal",
        lamp = o.kind === "Lantern";
      if (!high && !shard && !lamp) continue;
      const point = m.screen(
        o.x,
        o.y + o.h * (high ? 5.96 : shard ? 0.98 : 2.08),
        o.z,
      );
      if (!point) continue;
      const [x, y, z] = point,
        r = Math.min(125, (high ? (o.lit ? 1800 : 550) : 220) / z);
      if (high && o.lit) {
        ctx.fillStyle = "#fff5a650";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 450 * cos(t * 0.02), y - 70);
        ctx.lineTo(x + 450 * cos(t * 0.02), y + 46);
        ctx.fill();
      }
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, high ? "#fff4afbd" : "#ffdc6b99");
      glow.addColorStop(1, "#ffd36200");
      ctx.fillStyle = glow;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  }
  function hud(ctx, w) {
    ctx.save();
    ctx.textAlign = "left";
    ctx.fillStyle = "#0a222add";
    ctx.beginPath();
    ctx.roundRect(24, 22, 336, 64, 10);
    ctx.fill();
    ctx.fillStyle = "#ffd584";
    ctx.font = "bold 12px system-ui";
    ctx.fillText(w.name.toUpperCase(), 42, 45, 218);
    ctx.font = "600 18px system-ui";
    ctx.fillStyle = "#fff5de";
    ctx.fillText(w.message || "Find the sun shards", 42, 70, 219);
    ctx.fillStyle = "#ffd584";
    ctx.fillText("◆  " + w.score + " / " + w.target, 278, 62, 70);
    if (w.won) {
      ctx.fillStyle = "#0c2530e8";
      ctx.fillRect(0, 383, 960, 157);
      ctx.textAlign = "center";
      ctx.font = "bold 33px Georgia";
      ctx.fillStyle = "#ffe5ae";
      ctx.fillText(
        w.settings?.victory || "The fleet can find its way home.",
        480,
        446,
        850,
      );
      ctx.font = "16px system-ui";
      ctx.fillStyle = "white";
      ctx.fillText("Press Enter to play again", 480, 487);
    } else if (w.tick < 440 || w.tick - w.reset < 180) {
      ctx.textAlign = "center";
      ctx.fillStyle = "#0c2530dd";
      ctx.beginPath();
      ctx.roundRect(248, 478, 464, 38, 19);
      ctx.fill();
      ctx.fillStyle = "#fff4e2";
      ctx.font = "15px system-ui";
      ctx.fillText(
        w.tick - w.reset < 180
          ? "Back on shore"
          : "WASD   Move      ·      Space   Jump      ·      Shift   Run",
        480,
        503,
      );
    }
    ctx.restore();
  }
  return {
    random,
    palette,
    heights,
    land,
    scene,
    validate,
    sample,
    brush,
    drawLand,
    background,
    tide,
    drawModel,
    overlay,
    hud,
    sea,
  };
}
if (typeof module !== "undefined") module.exports = makeCoast;
