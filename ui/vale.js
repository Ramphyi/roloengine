"use strict";
function makeLanternVale(E, level = null) {
  const { noise, clamp, pen } = E;
  const entities = (kind) =>
    level?.objects.filter((o) => o.kind === kind && o.visible) || [];
  const spawn = entities("Start")[0],
    shrines = entities("Beacon");
  const props =
    level?.objects.filter(
      (o) => o.visible && !["Start", "Beacon", "Crystal"].includes(o.kind),
    ) || [];
  const originalSites = [
    [0, 8],
    [-12, 12],
    [13, 13],
    [15, -9],
    [-13, -11],
  ];
  const sites = level ? shrines.map((o) => [o.x, o.z]) : originalSites;
  function terrain(seed, x, z) {
    if (Math.hypot(x, z) > 22 + 2 * Math.sin(x * 0.45 + seed)) return -2;
    if (originalSites.some(([a, b]) => Math.hypot(x - a, z - b) < 2)) return 1;
    if (Math.abs(x) < 2 && z >= -1 && z < 10) return 1;
    const v =
      Math.sin(x * 0.29 + seed) * 0.72 +
      Math.cos(z * 0.32) * 0.62 +
      Math.sin((x + z) * 0.48) * 0.35;
    return v < -1.25 ? -1 : Math.max(0, Math.floor(1.48 + v * 1.25));
  }
  function tile(s, x, z) {
    const a = Math.round(x),
      b = Math.round(z);
    return (
      s.blocks[a + "," + b] ??
      level?.heights[a + "," + b] ??
      terrain(s.seed, a, b)
    );
  }
  function floor(s, x, z) {
    return tile(s, x, z) * 0.45;
  }
  function init(seed) {
    const gems = entities("Crystal").map((o) => ({ ...o }));
    if (!level)
      for (let i = 0; i < 50; i++) {
        const x = i === 0 ? 0 : Math.round(noise(i, 1, seed) * 36 - 18),
          z = i === 0 ? 3 : Math.round(noise(i, 2, seed) * 36 - 18);
        if (
          terrain(seed, x, z) >= 0 &&
          !gems.some((a) => a.x === x && a.z === z)
        )
          gems.push({ x, z });
      }
    return {
      seed,
      x: spawn?.x ?? 0,
      z: spawn?.z ?? 0,
      y: spawn ? floor({ seed, blocks: {} }, spawn.x, spawn.z) : 0.45,
      vy: 0,
      angle: 0,
      yaw: ((spawn?.yaw || 0) * Math.PI) / 180,
      walk: 0,
      vigor: 100,
      hearts: 4,
      hit: 0,
      charge: 0,
      total: 0,
      lit: [],
      gems,
      blocks: {},
      planks: 12,
      home: [spawn?.x ?? 0, spawn?.z ?? 0],
      message: "",
      timer: 0,
      end: "",
    };
  }
  function mob(i, t) {
    const [x, z] = sites[i];
    return [
      x + Math.cos(t * 0.023 + i) * 2.65,
      z + Math.sin(t * 0.023 + i) * 2.65,
    ];
  }
  function update(s, k, edge, t) {
    const note = (text) => {
      s.message = text;
      s.timer = 100;
    };
    if (s.timer) s.timer--;
    if (s.hit) s.hit--;
    if (k & 128) s.yaw += 0.037;
    if (k & 256) s.yaw -= 0.037;
    let u = !!(k & 8) - !!(k & 4),
      v = !!(k & 1) - !!(k & 2);
    const moving = u || v,
      sprint = !!(k & 64) && s.vigor > 1 && moving;
    const speed = (sprint ? 0.118 : 0.071) / Math.max(1, Math.hypot(u, v));
    s.vigor = clamp(s.vigor + (sprint ? -0.6 : 0.22), 0, 100);
    const dx = (u * Math.cos(s.yaw) + v * Math.sin(s.yaw)) * speed,
      dz = (v * Math.cos(s.yaw) - u * Math.sin(s.yaw)) * speed;
    if (moving) {
      s.angle = Math.atan2(dx, dz);
      s.walk += speed * 4;
    }
    const ground = floor(s, s.x, s.z);
    if (edge & 16 && s.y <= ground + 0.01) s.vy = 0.155;
    if (edge & 32) {
      const a = Math.round(s.x + Math.sin(s.angle)),
        b = Math.round(s.z + Math.cos(s.angle)),
        h = tile(s, a, b);
      if (s.planks && h < 4 && Math.abs(a) <= 24 && Math.abs(b) <= 24) {
        s.blocks[a + "," + b] = Math.max(0, h + 1);
        s.planks--;
        note("Built a step · " + s.planks + " left");
      } else note("Collect more crystals or choose a lower tile");
    }
    const beforeX = s.x,
      beforeZ = s.z;
    if (floor(s, s.x + dx, s.z) <= s.y + 0.46) s.x = clamp(s.x + dx, -24, 24);
    if (floor(s, s.x, s.z + dz) <= s.y + 0.46) s.z = clamp(s.z + dz, -24, 24);
    for (const o of props) {
      if (!o.solid || s.y > floor(s, o.x, o.z) + o.h) continue;
      const a = (o.yaw * Math.PI) / 180,
        c = Math.cos(a),
        r = Math.sin(a);
      const ox = s.x - o.x,
        oz = s.z - o.z;
      if (
        Math.abs(ox * c - oz * r) < o.w / 2 + 0.18 &&
        Math.abs(oz * c + ox * r) < o.d / 2 + 0.18
      ) {
        s.x = beforeX;
        s.z = beforeZ;
        break;
      }
    }
    s.vy -= 0.009;
    s.gliding = !!(
      s.lit.length &&
      k & 16 &&
      s.vy < -0.032 &&
      s.vigor > 1 &&
      s.y > ground + 0.03
    );
    if (s.gliding) {
      s.vy = -0.032;
      s.vigor = Math.max(0, s.vigor - 0.74);
    }
    s.y += s.vy;
    const next = floor(s, s.x, s.z);
    if (s.y <= next) {
      s.y = next;
      s.vy = 0;
    }
    function reset() {
      [s.x, s.z] = s.home;
      s.y = floor(s, s.x, s.z);
      s.vy = 0;
      s.hit = 120;
      s.hearts = 4;
      note("Returned to camp");
    }
    if (s.y < -0.21) {
      reset();
      return;
    }
    s.gems = s.gems.filter((g) => {
      if (Math.hypot(g.x - s.x, g.z - s.z) > 0.85) return true;
      s.charge++;
      s.total++;
      s.planks += 2;
      note("Sun crystal  +1   /   Steps  +2");
      return false;
    });
    for (let i = 0; i < sites.length; i++) {
      if (s.lit.includes(i)) continue;
      const [x, z] = sites[i],
        [a, b] = mob(i, t);
      if (
        shrines[i]?.wisp !== false &&
        !s.hit &&
        Math.hypot(a - s.x, b - s.z) < 0.73 &&
        s.y < floor(s, a, b) + 0.93
      ) {
        s.hit = 85;
        s.hearts--;
        note("Jump over the roaming wisps");
        if (!s.hearts) {
          reset();
          return;
        }
      }
      if (Math.hypot(x - s.x, z - s.z) < 1.36) {
        if (!s.charge) {
          note("Bring a sun crystal here");
          continue;
        }
        s.lit.push(i);
        s.charge--;
        s.home = [x, z];
        s.hearts = 4;
        note(
          s.lit.length === 1
            ? "Glider unlocked · hold Space in air"
            : "Beacon lit · new camp",
        );
        if (s.lit.length === sites.length)
          s.end = level
            ? "All " + sites.length + " beacons restored"
            : "The five lights of Lantern Vale";
      }
    }
  }
  function draw(c, s, t, debug, cover = false, edit = null) {
    const { rect, txt, dot, poly } = pen(c);
    const sky = c.createLinearGradient(0, 0, 0, 380);
    sky.addColorStop(0, "#83cef9");
    sky.addColorStop(1, "#e1fff7");
    rect(0, 0, 960, 540, sky);
    const sin = Math.sin(s.yaw),
      cos = Math.cos(s.yaw);
    const m = Rolo3D.frame(
      c,
      edit?.camera || {
        x: s.x - 6.5 * sin,
        y: s.y + (cover ? 3.2 : 4.48),
        z: s.z - 6.5 * cos,
        yaw: s.yaw,
        pitch: cover ? 0.219 : 0.39,
        fov: 445,
        fog: 37,
        haze: 0xa8e9f4,
      },
    );
    const box = m.box,
      lights = [];
    // Staggered ridges and cloud terraces beyond the playable island.
    if (!edit)
      for (let i = -11; i < 12; i++) {
        const a = s.yaw + i * 0.1,
          d = 30 + noise(i, 1, s.seed) * 7;
        const x = s.x + Math.sin(a) * d,
          z = s.z + Math.cos(a) * d,
          h = 6 + noise(i, 3, s.seed) * 12;
        box(x, -2, z, 12, h, 12, 0x557fb3, 0.4, 0.21);
        box(x, h - 2, z, 2.52, 1.31, 2.52, 0xfffcf6, 0.4, 0.27);
        if (i % 3 === 0) box(x, 9 + noise(i, 0) * 5, z, 12, 1.32, 5, 0xffffff);
      }
    const shade = (x, z, w, d, col) =>
      box(x, floor(s, x, z) + 0.014, z, w, 0.012, d, col);

    const cx = edit?.x ?? s.x,
      cz = edit?.z ?? s.z;
    const radius = edit ? Math.min(50, Math.ceil(edit.range * 1.6) + 8) : 22;
    for (let x = Math.round(cx) - radius; x <= Math.round(cx) + radius; x++)
      for (let z = Math.round(cz) - radius; z <= Math.round(cz) + radius; z++) {
        const u = (x - s.x) * sin + (z - s.z) * cos;
        if (
          edit
            ? Math.abs(x) > 24 || Math.abs(z) > 24
            : u < -4 ||
              Math.abs((x - s.x) * cos - (z - s.z) * sin) > 7 + u ||
              Math.hypot(x - s.x, z - s.z) > 23
        )
          continue;
        m.tag(10000 + (x + 24) * 49 + z + 24);
        const h = tile(s, x, z),
          v = h * 0.45,
          r = noise(x, z, s.seed),
          built = s.blocks[x + "," + z] !== undefined;
        if (h < 0) {
          box(x, -0.75, z, 1.008, 0.55, 1.008, r < 0.5 ? 0x26b5c8 : 0x2fbbc9);
          if (r > 0.67)
            box(
              x,
              -0.19,
              z,
              0.4 + 0.24 * Math.sin(t * 0.04 + r * 30),
              0.02,
              0.08,
              0xa9ffff,
            );
          continue;
        }
        const tint =
          h === 0 ? 0xf9dd96 : x < -5 ? 0x55cfaa : z < -6 ? 0xd4cc75 : 0x91ce50;
        if (h > 0)
          box(x, -0.65, z, 1, v + 0.48, 1, built ? 0xb6764b : 0xaf764f);
        box(
          x,
          v - 0.18,
          z,
          1,
          0.18,
          1,
          built
            ? 0xf5c073
            : (level?.paint[x + "," + z] ?? tint + (Math.floor(r * 14) << 8)),
        );
        if (debug) box(x, v + 0.01, z, 0.97, 0.012, 0.026, 0x151538);
        if (
          (!edit || edit.range < 19) &&
          h > 0 &&
          !built &&
          r < 0.6 &&
          u < 12
        ) {
          for (let f = 0; f < 3; f++)
            box(
              x + noise(x, f, z) * 0.82 - 0.41,
              v,
              z + 0.26 - f * 0.28,
              0.062,
              0.1 + noise(z, x, f) * 0.14,
              0.063,
              f === 1 ? 0x639f45 : 0xa5df58,
              0,
              0.4,
            );
        }
        if (
          !edit &&
          u < 0.5 &&
          Math.abs((x - s.x) * cos - (z - s.z) * sin) < 2.5
        )
          continue;
        if (
          sites.some(([a, b]) => Math.hypot(x - a, z - b) < 2.2) ||
          s.gems.some((g) => g.x === x && g.z === z) ||
          built ||
          (Math.abs(x) < 2 && z >= 0 && z <= 10)
        )
          continue;
        if (r > 0.93 && h > 0) {
          if (level) continue;
          box(x, v, z, 0.42, 1.98, 0.42, 0x91563e);
          shade(x, z, 0.98, 0.98, 0x558342);
          if (tile(s, x - 1, z) > 0) shade(x - 1, z, 0.98, 0.98, 0x618f45);
          if (tile(s, x - 1, z + 1) > 0)
            shade(x - 1, z + 1, 0.96, 0.96, 0x689845);
          box(x, v + 0.04, z, 0.6, 0.35, 0.6, 0x774237, 0, 0.7);
          const cherry = x < -5 || r > 0.982;
          if (cherry) {
            for (let i = 0; i < 9; i++) {
              const a = i * 2.39,
                b = i * 0.135;
              box(
                x + b * Math.cos(a),
                v + 1.72 + (1 - b) * 1.23,
                z + b * Math.sin(a),
                1.37,
                1.31,
                1.33,
                i % 2 ? 0xf79288 : 0xffbc99,
              );
            }
          } else {
            const color = z < -6 ? 0xdf8c26 : 0x146949;
            for (let i = 0; i < 5; i++) {
              const w = 2.38 - i * 0.39;
              box(
                x,
                v + 1.17 + i * 0.67,
                z,
                w,
                0.85,
                w,
                color + i * 0x081004,
                0,
                0.76,
              );
            }
          }
        } else if (r > 0.78) {
          box(x, v, z, 0.062, 0.28, 0.062, 0x338c54);
          box(x, v + 0.27, z, 0.2, 0.16, 0.2, r > 0.88 ? 0xff7076 : 0xfff0ac);
        } else if (r < 0.09) box(x, v, z, 0.36, 0.19, 0.3, 0x939fa0);
      }
    for (const o of props) {
      m.tag(o.id);
      if (
        !edit &&
        (o.x - s.x) * sin + (o.z - s.z) * cos < 0 &&
        Math.abs((o.x - s.x) * cos - (o.z - s.z) * sin) < 1.9 &&
        o.kind === "Pine"
      )
        continue;
      const y = floor(s, o.x, o.z) + o.y;
      if (o.kind === "Pine") {
        shade(o.x, o.z, 0.98, 0.98, 0x538449);
        if (parseInt(o.color.slice(1, 3), 16) > 210) {
          box(o.x, y, o.z, 0.4 * o.w, 2 * o.h, 0.4 * o.d, 0x884237);
          for (let i = 0; i < 9; i++) {
            const a = i * 2.39 + o.yaw * 0.01745,
              b = i * 0.135;
            box(
              o.x + b * Math.cos(a) * o.w,
              y + (1.6 + (1 - b) * 1.1) * o.h,
              o.z + b * Math.sin(a) * o.d,
              1.35 * o.w,
              1.29 * o.h,
              1.35 * o.d,
              parseInt(o.color.slice(1), 16),
              o.yaw * 0.01745,
            );
          }
          continue;
        }
      }
      World.model(m, { ...o, y }, t, false);
    }
    for (const g of s.gems) {
      m.tag(g.id || 0);
      const y =
        floor(s, g.x, g.z) +
        (g.y || 0) +
        0.49 +
        Math.sin(t * 0.055 + g.x) * 0.09;
      shade(g.x, g.z, 0.54, 0.49, 0x718c3a);
      box(
        g.x,
        y,
        g.z,
        0.44 * (g.w || 1),
        0.48 * (g.h || 1),
        0.44 * (g.d || 1),
        g.color ? parseInt(g.color.slice(1), 16) : 0xffbb27,
        t * 0.04,
        0.3,
      );
      const pt = m.screen(g.x, y + 0.32, g.z);
      if (pt) lights.push(pt);
      box(g.x, y - 0.23, g.z, 0.15, 0.23, 0.15, 0xffdb44, t * 0.04, 2.9);
    }
    sites.forEach(([x, z], i) => {
      const beacon = shrines[i];
      m.tag(beacon?.id || 0);
      const h = floor(s, x, z),
        on = s.lit.includes(i);
      box(x, h, z, 1.55, 0.29, 1.55, 0x51677e);
      for (const d of [-1, 1])
        box(x + d * 0.59, h + 0.3, z, 0.29, 2.12, 0.42, 0xffefcf);
      box(x, h + 2.42, z, 2.68, 0.22, 0.94, 0x443441);
      for (let j = 0; j < 4; j++)
        box(
          x,
          h + 2.65 + j * 0.17,
          z,
          2.55 - j * 0.53,
          0.18,
          0.98 - j * 0.16,
          beacon
            ? parseInt(beacon.color.slice(1), 16)
            : 0xbe4f3a + j * 0x070b00,
        );
      for (const side of [-1, 1]) {
        box(x + side * 0.6, h + 0.26, z, 0.47, 0.44, 0.61, 0x3c465c);
        box(x + side * 0.6, h + 1.98, z, 0.48, 0.23, 0.61, 0xe88d4b);
        box(x + side * 1.14, h + 1.87, z, 0.26, 0.45, 0.26, 0xffb03e);
        box(x + side * 1.14, h + 2.28, z, 0.34, 0.15, 0.31, 0x3b414b);
      }
      box(
        x,
        h + 1.27,
        z,
        0.53,
        0.74,
        0.53,
        on ? 0x55ffbb : 0xff9145,
        t * 0.023,
      );
      box(x, h + 3.36, z, 0.09, 6, 0.09, on ? 0x5efcb1 : 0xffd262);
      const lamp = m.screen(x, h + 1.59, z - 0.39);
      if (lamp) lights.push(lamp);
      if (!on && beacon?.wisp !== false) {
        const [a, b] = mob(i, t),
          y = Math.max(0, floor(s, a, b)) + 0.31 + Math.sin(t * 0.1) * 0.12;
        box(a, y, b, 0.67, 0.56, 0.67, 0xb85cf1, t * 0.035);
        for (const d of [-1, 1])
          box(a + d * 0.13, y + 0.22, b - 0.35, 0.09, 0.13, 0.09, 0xffffff);
      }
    });
    // Articulated voxel courier, facing the direction of travel.
    m.tag(spawn?.id || 0);
    shade(s.x, s.z, 0.75, 0.49, 0x405e39);
    const a = s.angle;
    function part(u, y, v, w, h, d, color) {
      box(
        s.x + u * Math.cos(a) + v * Math.sin(a),
        s.y + y,
        s.z + v * Math.cos(a) - u * Math.sin(a),
        w,
        h,
        d,
        color,
        a,
      );
    }
    for (const d of [-1, 1]) {
      const swing = d * Math.sin(s.walk) * 0.15;
      part(0.15 * d, 0.02, swing, 0.23, 0.42, 0.26, 0x3e354e);
      part(0.15 * d, 0.02, swing + 0.04, 0.25, 0.16, 0.34, 0x71443c);
      part(0.38 * d, 0.49, -swing, 0.18, 0.51, 0.21, 0xffbc8c);
      part(0.38 * d, 0.73, -swing, 0.21, 0.29, 0.26, 0xfa8f38);
      part(0.14 * d, 1.29, 0.34, 0.075, 0.105, 0.04, 0x2d233a);
    }
    part(0, 0.41, 0, 0.61, 0.62, 0.43, 0xff932d);
    part(0, 0.57, -0.29, 0.46, 0.43, 0.22, 0x834139);
    part(0, 0.85, -0.32, 0.49, 0.11, 0.25, 0xf4b94c);
    part(0, 1.04, 0, 0.73, 0.11, 0.58, 0xff4b55);
    part(0, 1.15, 0, 0.64, 0.5, 0.65, 0xffbc8c);
    part(0, 1.31, -0.23, 0.7, 0.36, 0.27, 0x663747);
    part(0, 1.56, 0, 0.79, 0.27, 0.76, 0x217ea1);
    part(0, 1.53, 0.39, 0.82, 0.09, 0.35, 0x289cb1);
    if (s.gliding)
      for (const d of [-1, 1]) {
        for (let i = 0; i < 5; i++)
          part(
            d * (0.42 + 0.32 * i),
            1.12 + 0.09 * i,
            -0.39,
            0.36,
            0.1,
            1.3 - 0.16 * i,
            i % 2 ? 0xffaf3f : 0xf45742,
          );
      }
    part(0, 0.71, -0.418, 0.48, 0.08, 0.04, 0x462944);
    part(0, 0.68, -0.46, 0.11, 0.14, 0.045, 0xffc653);
    for (const d of [-1, 1]) {
      part(d * 0.19, 0.61, -0.424, 0.063, 0.34, 0.05, 0x5f3941);
      part(d * 0.31, 1.26, -0.04, 0.1, 0.2, 0.16, 0xf39474);
    }
    for (let i = 0; i < 6; i++)
      part(
        0.31 + i * 0.047,
        1.03 - i * 0.042 + Math.sin(t * 0.1 + i) * 0.047,
        -0.22 - i * 0.084,
        0.16,
        0.11,
        0.13,
        0xe23a42,
      );
    part(0.25, 1.78, 0, 0.12, 0.25, 0.12, 0xffbf4b);
    const triangles = m.finish();
    for (const [x, y, z] of lights) Rolo3D.glow(c, x, y, 302 / z, "#ffb32cbb");
    if (edit) return { triangles, pick: m.pick };
    for (let j = 0; j < 46; j++) {
      const x = (noise(j, 10) * 960 + t * 0.21) % 960,
        y = (noise(j, 3) * 540 + t * 0.25) % 540;
      if (y > 98) dot(x, y, noise(j, 2) * 2, "#ffef9fcc");
    }
    Rolo3D.lens(c);
    if (cover) return triangles;
    if (s.hit > 75) rect(0, 0, 960, 540, "#ff553f24");
    rect(22, 20, 234, 96, "#102e42df");
    txt("LANTERN VALE", 38, 45, 15, "#cdfcec");
    txt("◆".repeat(s.hearts) + "◇".repeat(4 - s.hearts), 38, 76, 23, "#ff8b79");
    txt("◆ " + s.charge, 182, 76, 21, "#ffd472");
    rect(39, 92, 198, 7, "#102638");
    rect(39, 92, s.vigor * 1.98, 7, "#63efb3");
    rect(784, 18, 158, 183, "#12293ee8");
    txt(
      "BEACONS   " + s.lit.length + " / " + sites.length,
      863,
      43,
      14,
      "white",
      "center",
    );
    function map(x, z, color, r) {
      dot(863 + x * 3, 122 - z * 3, r, color);
    }
    for (const g of s.gems) map(g.x, g.z, "#ffe997", 2);
    sites.forEach(([x, z], i) =>
      map(x, z, s.lit.includes(i) ? "#40f3ab" : "#ff884c", 5),
    );
    map(s.x, s.z, "white", 4);
    const px = 863 + s.x * 3,
      pz = 122 - s.z * 3;
    poly(
      "white",
      px + sin * 10,
      pz - cos * 10,
      px - cos * 4,
      pz - sin * 4,
      px + cos * 4,
      pz + sin * 4,
    );
    rect(22, 474, 245, 46, "#102e42e6");
    txt("Steps  " + s.planks + "    /    Crystals  " + s.total, 39, 503, 17);
    if (!s.timer) {
      const targets = s.charge
        ? sites.filter((_, i) => !s.lit.includes(i))
        : s.gems.map((g) => [g.x, g.z]);
      const dist = ([x, z]) => Math.hypot(s.x - x, s.z - z);
      const target = targets.sort((a, b) => dist(a) - dist(b))[0];
      if (target && !s.end) {
        const angle = Math.atan2(target[0] - s.x, target[1] - s.z) - s.yaw;
        rect(322, 20, 316, 46, "#102e42df");
        c.save();
        c.translate(348, 43);
        c.rotate(angle);
        poly("#ffdc72", 0, -13, 9, 10, 0, 6, -9, 10);
        c.restore();
        txt(
          (s.charge ? "Reach a beacon" : "Find a crystal") +
            "   ·   " +
            Math.ceil(dist(target)) +
            " m",
          370,
          49,
          17,
        );
      }
    }
    if (s.timer) {
      rect(285, 473, 391, 47, "#102e42e6");
      txt(s.message, 480, 503, 17, "white", "center");
    }
    return triangles;
  }
  return {
    factory: makeLanternVale,
    id: "vale",
    name: "Lantern Vale",
    init,
    draw,
    update,
    sites,
    terrain,
    tile,
    controls:
      "WASD move   ·   Space jump / glide   ·   Shift run   ·   Q R orbit   ·   E build",
    goal: "Collect gold crystals and visit all five orange beacons. Jump over purple wisps.",
  };
}
const LanternVale = makeLanternVale(
  typeof module !== "undefined" ? require("./runtime") : RoloEngine,
);
if (typeof module !== "undefined") module.exports = LanternVale;
