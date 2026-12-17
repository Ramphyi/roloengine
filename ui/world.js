"use strict";
// This module is shared by the editor, isolated play mode and exported games.
function makeWorld(coastFactory) {
  const coast = coastFactory();
  const kinds = [
    "Block",
    "Player",
    "Crystal",
    "Pine",
    "Tower",
    "Arch",
    "Cloud",
    ...Object.keys(coast.palette),
  ];
  function object(kind, id, x = 0, y = 0, z = 0) {
    const color = [
      "#6781ab",
      "#fe8342",
      "#ffe16c",
      "#29a67e",
      "#e4ba78",
      "#fb7269",
      "#fffcfa",
    ][kinds.indexOf(kind)];
    return {
      id,
      name: kind + " " + id,
      kind,
      x,
      y,
      z,
      w: 1,
      h: 1,
      d: 1,
      yaw: 0,
      color: color || coast.palette[kind],
      visible: true,
      solid: kind === "Block",
    };
  }
  function fresh() {
    const objects = [];
    function add(kind, x, y, z, w = 1, h = 1, d = 1, color) {
      const obj = object(kind, objects.length + 1, x, y, z);
      objects.push(Object.assign(obj, { w, h, d, color: color || obj.color }));
      return obj;
    }
    add("Player", 0, 0, -3).name = "Courier";
    add("Block", 0, -1, -2, 7, 1, 6, "#4e9a86").name = "Start island";
    add("Block", -1, -0.58, 2.4, 3.8, 1, 2.3, "#4797a3");
    add("Block", 1, -0.24, 5.2, 3.5, 1, 2.3, "#6180a8");
    add("Block", 0, 0.12, 9, 7, 1, 5, "#4b9789").name = "Summit";
    for (const o of objects) if (o.kind === "Block") o.island = true;
    add("Crystal", 0, 0.25, -0.6);
    add("Crystal", -1, 0.69, 2.4);
    add("Crystal", 1, 1.04, 5.2);
    add("Crystal", 0, 1.42, 8.5);
    add("Arch", 0, 1.12, 10);
    for (const x of [-2.7, 2.7]) {
      add("Pine", x, 0, -1);
      add("Pine", x, 1.12, 9, 1.3, 1.3, 1.3);
      add("Tower", x * 3, -5, 9, 2, 2, 2);
    }
    for (let i = 0; i < 9; i++)
      add("Cloud", Math.cos(i * 2.7) * 11, -3 + (i % 3), 4 + i * 2, 2, 1, 2);
    const script = `// Called once per tick (60 Hz). Movement and jumps are built in.
// Try changing speed, jump height, or adding a moving platform.
function update(world, keys, dt) {
  world.speed = keys.ShiftLeft ? 7 : 4.5;
  world.jump = 8.6;
  for (const piece of world.objects) {
    if (piece.kind === "Crystal") piece.yaw += dt * 85;
  }
  world.message = world.score === world.target
    ? "All crystals recovered!"
    : "Collect all " + world.target + " crystals";
}`;
    return { version: 1, name: "Sky Steps", objects, script };
  }
  // Geometry-only OBJ reader. Normalize around the base and preserve aspect ratio.
  function readOBJ(text) {
    const vertices = [],
      triangles = [];
    const fail = () => {
      throw Error("Invalid OBJ. Use up to 4096 vertices and 6000 triangles.");
    };
    if (text.length > 1000000) fail();
    for (const line of text.split(/\r?\n/)) {
      const [op, ...parts] = line.split("#")[0].trim().split(/\s+/);
      if (op === "v") {
        const p = parts.slice(0, 3).map(Number);
        if (
          p.length !== 3 ||
          p.some((x) => !Number.isFinite(x) || Math.abs(x) > 1e8) ||
          vertices.length >= 4096
        )
          fail();
        vertices.push(p);
      } else if (op === "f") {
        const ids = parts.map((token) => {
          const i = Number(token.split("/")[0]),
            j = i < 0 ? vertices.length + i : i - 1;
          if (!Number.isInteger(j) || !vertices[j]) fail();
          return j;
        });
        if (ids.length < 3 || triangles.length + ids.length - 2 > 6000) fail();
        for (let i = 2; i < ids.length; i++)
          triangles.push([ids[0], ids[i - 1], ids[i]]);
      }
    }
    if (!triangles.length) fail();
    const lo = [0, 1, 2].map((i) => Math.min(...vertices.map((p) => p[i])));
    const hi = [0, 1, 2].map((i) => Math.max(...vertices.map((p) => p[i])));
    const size = Math.max(...hi.map((x, i) => x - lo[i]));
    if (!size) fail();
    return {
      vertices: vertices.map((p) =>
        p.map(
          (x, i) =>
            +((x - lo[i] - (i === 1 ? 0 : (hi[i] - lo[i]) / 2)) / size).toFixed(
              6,
            ),
        ),
      ),
      triangles,
    };
  }
  function checkMesh(mesh) {
    const valid = (list, max, test) =>
      Array.isArray(list) &&
      list.length > 0 &&
      list.length <= max &&
      list.every(
        (row) => Array.isArray(row) && row.length === 3 && row.every(test),
      );
    if (
      !valid(
        mesh?.vertices,
        4096,
        (n) => Number.isFinite(n) && Math.abs(n) <= 1,
      ) ||
      !valid(
        mesh?.triangles,
        6000,
        (n) => Number.isInteger(n) && n >= 0 && n < mesh.vertices.length,
      )
    )
      throw Error("Invalid mesh geometry");
  }
  function createIsland(seed, biome, count) {
    const rng = coast.random(seed),
      g = coast.land(),
      objects = [];
    const tones = { Meadow: [0, 4], Dunes: [1, 5], Highlands: [3, 2] };
    const colors = tones[biome] || tones.Meadow;
    const phase = rng() * 6.28;
    for (let i = 0; i < g.height.length; i++) {
      const x = ((i % 33) - 16) * 0.56,
        z = (Math.floor(i / 33) - 16) * 0.56;
      const r =
        Math.hypot(x, z) +
        0.47 * Math.sin(x * 1.14 + phase) +
        0.52 * Math.cos(z * 1.21 + phase);
      const h =
        0.23 * Math.sin(x + phase) * Math.cos(z * 0.93) +
        0.16 * Math.sin(x * 0.71 + z * 0.92 + phase);
      g.height[i] =
        r > 7.93
          ? coast.sea
          : r > 6.56
            ? -1.31 + rng() * 0.67
            : +(h * Math.min(1, Math.abs(x) * 0.68)).toFixed(3) || 0;
      g.paint[i] =
        Math.abs(x) < 0.68 && Math.abs(z) < 4.4
          ? 1
          : colors[rng() > 0.8 ? 1 : 0];
    }
    function add(kind, x, z, size) {
      const o = object(kind, objects.length + 1, x, coast.sample(g, x, z), z);
      o.w = o.h = o.d = size;
      objects.push(o);
      return o;
    }
    add("Player", 0, -3, 0.85).name = "Player";
    for (let i = 0; i < count; i++) {
      const a = (i * 6.283) / count;
      const o = add(
        "Crystal",
        Math.sin(a) * 3.36,
        Math.cos(a) * 2.34 + 0.5,
        0.95,
      );
      o.spin = 65;
      o.y += 0.14;
    }
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4,
        r = 4.75 + rng() * 0.62;
      const o = add(
        i % 3 === 0 ? "Boulder" : i % 3 === 1 ? "Wildflowers" : "Fir",
        Math.sin(a) * r,
        Math.cos(a) * r,
        0.47 + rng() * 0.62,
      );
      o.yaw = Math.round(rng() * 360);
      if (biome === "Dunes" && o.kind === "Fir") o.color = "#8a9236";
    }
    return {
      version: 1,
      name: "Island Run",
      terrain: g,
      objects,
      settings: {
        speed: 4,
        jump: 7,
        objective: "Collect the crystals",
        victory: "All crystals found!",
        intro: true,
      },
      script: `// Called 60 times a second. Change sprint speed or add your own rules.
function update(world, keys, dt) {
  const sprint = keys.ShiftLeft ? 1.6 : 1;
  world.speed = world.settings.speed * sprint;
  world.jump = world.settings.jump;
  world.message = world.settings.objective;
  if (world.target > 0 && world.score === world.target) {
    world.won = true;
    world.message = world.settings.victory;
  }
}`,
    };
  }
  function validate(doc) {
    if (doc?.settings !== undefined) {
      const s = doc.settings;
      if (
        !s ||
        ![s.speed, s.jump].every(
          (x) => Number.isFinite(x) && x >= 1 && x <= 20,
        ) ||
        typeof s.intro !== "boolean" ||
        typeof s.objective !== "string" ||
        s.objective.length > 26 ||
        typeof s.victory !== "string" ||
        s.victory.length > 42
      )
        throw Error("Invalid game settings");
    }
    if (
      !doc ||
      doc.version !== 1 ||
      typeof doc.name !== "string" ||
      doc.name.length > 80 ||
      typeof doc.script !== "string" ||
      doc.script.length > 60000 ||
      !Array.isArray(doc.objects) ||
      doc.objects.length > 256
    )
      throw Error(
        "Invalid project. Maximum 256 objects and 60,000 script characters.",
      );
    if (doc.terrain !== undefined) coast.validate(doc.terrain);
    const ids = new Set();
    let triangleCount = 0;
    for (const a of doc.objects) {
      if (
        !a ||
        !Number.isInteger(a.id) ||
        a.id < 1 ||
        a.id > 1000000 ||
        ids.has(a.id) ||
        typeof a.name !== "string" ||
        a.name.length > 80 ||
        (!kinds.includes(a.kind) && a.kind !== "Mesh") ||
        !/^#[0-9a-f]{6}$/i.test(a.color) ||
        typeof a.visible !== "boolean" ||
        typeof a.solid !== "boolean"
      )
        throw Error("Invalid object");
      for (const field of ["spin", "bob", "period"]) {
        if (
          field in a &&
          (!Number.isFinite(a[field]) ||
            Math.abs(a[field]) > 1000 ||
            (field === "period" && a[field] < 0.1))
        )
          throw Error("Invalid motion");
      }
      if (a.kind === "Mesh") {
        checkMesh(a.mesh);
        triangleCount += a.mesh.triangles.length;
        if (triangleCount > 24000)
          throw Error("Scene exceeds 24,000 imported triangles");
      }
      ids.add(a.id);
      for (const k of ["x", "y", "z", "yaw", "w", "h", "d"])
        if (
          !Number.isFinite(a[k]) ||
          Math.abs(a[k]) > 10000 ||
          ("whd".includes(k) && (a[k] < 0.05 || a[k] > 500))
        )
          throw Error("Invalid transform");
    }
    return doc;
  }
  function model(m, o, t, selected = false) {
    const a = (o.yaw * Math.PI) / 180,
      cs = Math.cos(a),
      sn = Math.sin(a),
      C = parseInt(o.color.slice(1), 16);
    function part(x, y, z, w, h, d, color, k = 1) {
      m.box(
        o.x + x * o.w * cs + z * o.d * sn,
        o.y + y * o.h,
        o.z + z * o.d * cs - x * o.w * sn,
        w * o.w,
        h * o.h,
        d * o.d,
        color,
        a,
        k,
      );
    }
    if (Object.hasOwn(coast.palette, o.kind))
      return coast.drawModel(m, o, C, sn, cs);
    switch (o.kind) {
      case "Mesh": {
        const points = o.mesh.vertices.map(([x, y, z]) => [
          o.x + x * o.w * cs + z * o.d * sn,
          o.y + y * o.h,
          o.z + z * o.d * cs - x * o.w * sn,
        ]);
        const projected = points.map((p) => m.point(...p));
        for (const [i, j, k] of o.mesh.triangles) {
          const p = points[i],
            q = points[j],
            r = points[k];
          const ux = q[0] - p[0],
            uy = q[1] - p[1],
            uz = q[2] - p[2],
            vx = r[0] - p[0],
            vy = r[1] - p[1],
            vz = r[2] - p[2];
          const nx = uy * vz - uz * vy,
            ny = uz * vx - ux * vz,
            nz = ux * vy - uy * vx;
          const norm = Math.hypot(nx, ny, nz);
          if (norm)
            m.face(
              [projected[i], projected[j], projected[k]],
              C,
              0.56 +
                0.52 * Math.max(0, (-0.48 * nx + 0.8 * ny - 0.36 * nz) / norm),
            );
        }
        break;
      }
      case "Block":
        if (o.island) {
          part(0, -0.8, 0, 0.68, 0.94, 0.68, 0x354362, 1.42);
          part(0, 0.1, 0, 0.99, 0.74, 0.99, 0x4c5f78);
          part(0, 0.76, 0, 1.01, 0.12, 1.01, 0xbb9668);
          for (let i = 0; i < 8; i++) {
            const t = ((i * 0.382 + 0.17) % 1) - 0.5;
            part(
              t,
              -0.28 - (i % 3) * 0.2,
              0.43,
              0.115,
              0.85,
              0.105,
              i % 2 ? 0x536d82 : 0x42546f,
            );
          }
          for (const side of [-1, 1])
            for (let i = 0; i < 9; i++) {
              const x = side * (0.42 + 0.028 * Math.sin(i * 12)),
                z = 0.38 * Math.cos(i * 4);
              part(
                x,
                1,
                z,
                0.018,
                0.05 + (i % 4) * 0.035,
                0.024,
                i % 3 ? 0x90cc80 : 0xffcb65,
                0.42,
              );
            }
        } else part(0, 0, 0, 1, 0.85, 1, C);
        part(0, 0.85, 0, 1, 0.15, 1, C | 0x202820);
        break;
      case "Pine":
        part(0, 0, 0, 0.32, 1.27, 0.32, 0x714450);
        for (let i = 0; i < 4; i++)
          part(
            0,
            0.65 + i * 0.5,
            0,
            1.8 - i * 0.36,
            0.8,
            1.8 - i * 0.36,
            C,
            0.37,
          );
        break;
      case "Cloud":
        part(0, 0, 0, 3, 0.6, 1.5, C);
        part(-0.4, 0.57, 0, 1.45, 0.46, 1, C);
        break;
      case "Tower":
        part(0, 0, 0, 1, 3, 1, C);
        for (let i = 0; i < 3; i++) {
          part(0, 0.52 + i * 0.81, -0.502, 0.27, 0.39, 0.025, 0x263e60);
          part(0, 0.56 + i * 0.81, -0.52, 0.14, 0.26, 0.016, 0xffd06a);
          part(0, 0.42 + i * 0.81, 0, 1.04, 0.07, 1.04, 0x855b56);
        }
        part(0, 3, 0, 1.3, 0.28, 1.3, 0x364267);
        part(0, 3.28, 0, 1.4, 0.94, 1.4, C, 0.05);
        break;
      case "Arch":
        for (const v of [-1, 1]) part(v, 0, 0, 0.32, 2.8, 0.34, 0x35506a);
        for (const v of [-1, 1]) {
          part(v, 0, 0, 0.52, 0.45, 0.54, 0x203654);
          part(v, 2.1, 0, 0.48, 0.12, 0.52, 0xffb653);
          part(v * 0.68, 2.05, 0, 0.22, 0.46, 0.24, 0xffd484);
        }
        part(0, 2.62, 0, 2.95, 0.36, 0.64, C);
        part(0, 3, 0, 3.32, 0.19, 0.82, 0x302d59);
        break;
      case "Player":
        for (const v of [-1, 1]) {
          part(
            v * 0.17,
            Math.max(0, v * Math.sin(o.stride || 0)) * 0.09,
            v * Math.sin(o.stride || 0) * 0.14,
            0.21,
            0.35,
            0.32,
            0x1d2545,
          );
          part(
            v * 0.32,
            0.4,
            -v * Math.sin(o.stride || 0) * 0.14,
            0.16,
            0.44,
            0.28,
            C,
          );
        }
        part(0, 0.32, 0, 0.56, 0.58, 0.41, C);
        part(0, 0.9, 0, 0.62, 0.46, 0.56, 0xffbb82);
        part(0, 1.23, 0, 0.73, 0.31, 0.64, 0x2a4661);
        part(0, 0.42, -0.22, 0.44, 0.4, 0.21, 0x6e3b46);
        break;
      case "Crystal":
        const h = 0.48 + 0.08 * Math.sin(t * 0.05 + o.id);
        part(0, h, 0, 0.55, 0.44, 0.55, C, 0.09);
        part(0, h - 0.4, 0, 0.06, 0.4, 0.06, C, 9);
        break;
    }
    if (selected) part(0, 0.015, 0, 1.08, 0.04, 1.08, 0xc3ff63);
  }
  function view(
    ctx,
    objects,
    camera,
    t,
    selected,
    grid = false,
    terrain = null,
  ) {
    const { rect, txt } = RoloEngine.pen(ctx);
    const g = ctx.createLinearGradient(0, 0, 0, 540);
    g.addColorStop(0, "#5c8cd0");
    g.addColorStop(0.68, "#b4e6f4");
    g.addColorStop(1, "#ffd7bc");
    rect(0, 0, 960, 540, g);
    const m = Rolo3D.frame(ctx, {
      ...camera,
      haze: 0xe6e1ff,
      fog: terrain ? 135 : 60,
    });
    if (terrain) {
      coast.background(ctx, camera, t);
      coast.tide(m, t);
      coast.drawLand(m, terrain, objects, grid);
    }
    if (grid && !terrain)
      for (let i = -16; i <= 16; i++) {
        m.box(i, -1.24, 0, 0.017, 0.017, 32, 0x80aebb);
        m.box(0, -1.24, i, 32, 0.017, 0.017, 0x80aebb);
      }
    for (const o of objects)
      if (o.visible) {
        if (
          terrain &&
          camera.follow &&
          ["Cottage", "Lighthouse", "Fir"].includes(o.kind)
        ) {
          const p = camera.follow;
          if (
            o.z < p.z &&
            p.z - o.z < o.h * coast.heights[o.kind] * 1.3 &&
            Math.abs(o.x - p.x) < o.w * (o.kind === "Cottage" ? 1.8 : 1.12)
          )
            continue;
        }
        m.tag(o.id);
        model(m, o, t, selected === o.id);
      }
    const blocks = objects.filter((o) => o.visible && o.kind === "Block");
    for (const o of objects) {
      if (!o.visible || o.kind === "Block" || o.kind === "Cloud") continue;
      let floor = null;
      for (const b of blocks) {
        const top = b.y + b.h;
        if (
          top > o.y + 0.01 ||
          o.y - top > 4 ||
          (floor && top <= floor.y + floor.h)
        )
          continue;
        const a = (b.yaw * Math.PI) / 180,
          u = o.x - b.x,
          v = o.z - b.z;
        if (
          Math.abs(Math.cos(a) * u - Math.sin(a) * v) <= b.w / 2 &&
          Math.abs(Math.sin(a) * u + Math.cos(a) * v) <= b.d / 2
        )
          floor = b;
      }
      if (!floor) continue;
      const y = floor.y + floor.h,
        height =
          o.h *
          ({ Player: 1.55, Pine: 2.95, Arch: 3.18, Tower: 4.22 }[o.kind] || 1);
      const radius = o.w * (o.kind === "Pine" ? 0.69 : 0.36);
      const shape = [];
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6,
          shift = o.y - y + height * (0.45 + 0.45 * Math.cos(a));
        shape.push(
          m.point(
            o.x + shift * 0.55 + radius * Math.sin(a) * 0.56,
            y,
            o.z + shift * 0.36 - radius * Math.sin(a) * 0.86,
          ),
        );
      }
      m.shadow(floor.id, shape, parseInt(floor.color.slice(1), 16));
    }
    const triangles = m.finish(selected instanceof Set ? selected : null);
    if (terrain) coast.overlay(ctx, m, objects, t);
    Rolo3D.lens(ctx);
    return { triangles, pick: m.pick, point: m.point };
  }
  function init(doc) {
    const objects = structuredClone(doc.objects);
    const player = objects.find((a) => a.kind === "Player" && a.visible);
    return {
      name: doc.name,
      settings: doc.settings && { ...doc.settings },
      objects,
      terrain: doc.terrain && structuredClone(doc.terrain),
      player,
      start: player && [player.x, player.y, player.z],
      speed: 4.5,
      jump: 8,
      vy: 0,
      ground: false,
      score: 0,
      target: objects.filter((o) => o.kind === "Crystal" && o.visible).length,
      tick: 0,
      message: "",
      prevJump: false,
    };
  }
  function step(w, keys, update) {
    const dt = 1 / 60;
    for (const o of w.objects) {
      if (o.spin) o.yaw = (o.yaw + o.spin * dt) % 360;
      if (o.bob) {
        const speed = (2 * Math.PI * dt) / (o.period || 3);
        const lift =
          o.bob * (Math.sin((w.tick + 1) * speed) - Math.sin(w.tick * speed));
        o.y += lift;
        o.lift = lift;
        if (w.player && w.support === o.id) w.player.y += lift;
      }
    }
    update(w, keys, dt);
    w.tick++;
    const p = w.player;
    if (!p || w.won) return;
    const dx =
        !!(keys.KeyD || keys.ArrowRight) - !!(keys.KeyA || keys.ArrowLeft),
      dz = !!(keys.KeyW || keys.ArrowUp) - !!(keys.KeyS || keys.ArrowDown);
    const step = (w.speed * dt) / Math.max(1, Math.hypot(dx, dz));
    const oldX = p.x,
      oldZ = p.z;
    p.x += dx * step;
    p.z += dz * step;
    if (w.terrain) {
      for (const o of w.objects) {
        if (!o.visible || o === p || p.y > o.y + 1.4 * o.h) continue;
        const radius = {
          Lighthouse: 1.13,
          Cottage: 1.31,
          Fir: 0.2,
          Barrel: 0.43,
          Lantern: 0.14,
        }[o.kind];
        if (!radius) continue;
        const dist = Math.hypot(o.x - p.x, o.z - p.z);
        const limit = radius * o.w + 0.15;
        if (dist > 0 && dist < limit) {
          p.x = o.x + ((p.x - o.x) * limit) / dist;
          p.z = o.z + ((p.z - o.z) * limit) / dist;
        }
      }
      if (coast.sample(w.terrain, p.x, p.z) > p.y + 0.34) {
        p.x = oldX;
        p.z = oldZ;
      }
      p.stride = (p.stride || 0) + Math.hypot(p.x - oldX, p.z - oldZ) * 4;
    }
    if (dx || dz) p.yaw = (180 * Math.atan2(dx, dz)) / Math.PI;
    if (keys.Space && w.ground && !w.prevJump) w.vy = w.jump;
    w.prevJump = !!keys.Space;
    const last = p.y;
    w.vy -= 18 * dt;
    p.y += w.vy * dt;
    const previousSupport = w.support;
    w.ground = false;
    w.support = null;
    for (const o of w.objects) {
      if (!o.visible || o === p) continue;
      if (
        o.kind === "Crystal" &&
        Math.hypot(p.x - o.x, p.z - o.z, p.y - o.y) < 1.02
      ) {
        o.visible = false;
        w.score++;
      }
      if (!o.solid) continue;
      const a = (o.yaw * Math.PI) / 180,
        u = p.x - o.x,
        v = p.z - o.z;
      if (
        Math.abs(Math.cos(a) * u - Math.sin(a) * v) > o.w / 2 + 0.18 ||
        Math.abs(Math.sin(a) * u + Math.cos(a) * v) > o.d / 2 + 0.18
      )
        continue;
      const top = o.y + o.h;
      const previousTop = top - (previousSupport === o.id ? 0 : o.lift || 0);
      if (last >= previousTop - 0.003 && p.y <= top && w.vy <= 0) {
        p.y = top;
        w.ground = true;
        w.support = o.id;
        w.vy = 0;
      }
    }
    if (w.terrain) {
      for (const o of w.objects)
        if (o.kind === "Jetty" && o.visible) {
          const a = (o.yaw * Math.PI) / 180,
            u = p.x - o.x,
            v = p.z - o.z;
          if (
            Math.abs(Math.cos(a) * u - Math.sin(a) * v) < 2.64 * o.w &&
            Math.abs(Math.sin(a) * u + Math.cos(a) * v) < 0.87 * o.d &&
            p.y <= o.y + o.h * 1.85 &&
            last >= o.y + o.h * 1.85 - 0.15 &&
            w.vy <= 0
          ) {
            p.y = o.y + o.h * 1.85;
            w.ground = true;
            w.vy = 0;
          }
        }
      const y = coast.sample(w.terrain, p.x, p.z);
      if (y > coast.sea + 0.08 && p.y <= y && w.vy <= 0) {
        p.y = y;
        w.ground = true;
        w.support = null;
        w.vy = 0;
      }
    }
    if (p.y < (w.terrain ? coast.sea : -12)) {
      w.reset = w.tick;
      [p.x, p.y, p.z] = w.start;
      w.vy = 0;
    }
  }
  function play(doc, update) {
    let world = init(doc),
      keys = {},
      canvas = document.querySelector("canvas"),
      ctx = canvas.getContext("2d");
    let waiting = !!(doc.settings?.intro && doc.showIntro);
    function start() {
      if (waiting) {
        waiting = false;
        last = performance.now();
        dirty = true;
      }
      canvas.focus();
    }
    canvas.addEventListener("click", start);
    let paused = false,
      pending = 0,
      dirty = true;
    window.addEventListener("message", (e) => {
      if (e.source !== parent) return;
      if (e.data?.control === "pause") paused = !paused;
      if (e.data?.control === "step") {
        paused = true;
        pending++;
      }
      dirty = true;
    });
    let last = performance.now(),
      bank = 0;
    window.onkeydown = (e) => {
      if (e.code === "Escape") parent.postMessage({ stopPreview: true }, "*");
      if (waiting) {
        if (e.code === "Enter" || e.code === "Space") {
          e.preventDefault();
          start();
        }
        return;
      }
      if (e.code === "Enter" && world.won) world = init(doc);
      keys[e.code] = true;
      e.preventDefault();
    };
    window.onkeyup = (e) => (keys[e.code] = false);
    window.onblur = () => Object.keys(keys).forEach((k) => (keys[k] = false));
    function loop(now) {
      bank += Math.min(0.2, Math.max(0, now - last) / 1000);
      last = now;
      if (waiting) {
        bank = 0;
        if (!dirty) return requestAnimationFrame(loop);
      }
      if (paused) {
        bank = 0;
        if (!dirty && !pending) return requestAnimationFrame(loop);
        while (pending > 0) {
          step(world, keys, update);
          pending--;
        }
      }
      dirty = false;
      while (bank >= 1 / 60) {
        step(world, keys, update);
        bank -= 1 / 60;
      }
      if (
        parent !== window &&
        (paused || world.tick < 12 || world.tick % 3 === 0)
      )
        parent.postMessage(
          { tick: world.tick, paused, score: world.score },
          "*",
        );
      const p = world.player || { x: 0, y: 0, z: 0 };
      view(
        ctx,
        world.objects,
        world.terrain
          ? {
              x: p.x * 0.66,
              y: 10.45 + Math.max(p.y, 0) * 0.64,
              z: p.z * 0.66 - 13.2,
              yaw: 0,
              pitch: 0.543,
              follow: p,
            }
          : {
              x: p.x,
              y: Math.max(p.y, 0) + 5.6,
              z: p.z - 8,
              yaw: 0,
              pitch: 0.42,
            },
        world.tick,
        null,
        false,
        world.terrain,
      );
      const { rect, txt } = RoloEngine.pen(ctx);
      canvas.dataset.state = waiting
        ? "title"
        : world.won
          ? "won"
          : paused
            ? "paused"
            : "playing";
      canvas.dataset.score = world.score;
      canvas.setAttribute("aria-label", world.won ? world.message : doc.name);
      if (waiting) {
        ctx.save();
        rect(0, 0, 960, 540, "#102133ad");
        ctx.font = "bold 39px system-ui";
        ctx.textAlign = "center";
        ctx.fillStyle = "#fff2cb";
        ctx.fillText(doc.name, 480, 222, 830);
        txt(world.settings.objective, 480, 268, 20, "white", "center");
        rect(378, 320, 204, 49, "#ffdf95");
        txt("Start game", 480, 352, 18, "#1b2435", "center");
        ctx.restore();
      } else if (world.terrain) coast.hud(ctx, world);
      else {
        rect(20, 18, 370, 66, "#10182bde");
        txt(world.message || doc.name, 36, 45, 19);
        txt(
          "◆ " + world.score + " / " + world.target + "     TICK " + world.tick,
          36,
          70,
          14,
          "#dcff9e",
        );
      }
      requestAnimationFrame(loop);
    }
    console.log("Playing", doc.name, world.objects.length, "objects");
    loop(last);
  }
  return {
    kinds,
    coast,
    createIsland,
    breakwater: () => coast.scene(object),
    readOBJ,
    object,
    fresh,
    validate,
    model,
    view,
    init,
    step,
    play,
  };
}
const World = makeWorld(
  typeof makeCoast !== "undefined" ? makeCoast : require("./coast"),
);
if (typeof module !== "undefined") module.exports = World;
