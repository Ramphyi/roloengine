"use strict";
function makeSlipstream(E, level = null) {
  const { noise, clamp, pen, clock } = E;
  const courses = ["Amber Bay", "Iris Pass", "Azure Peak"];
  const palettes = [
    ["#5256be", "#ff9790", "#ffe89c", "#865684", "#3d335f", "#272143"],
    ["#131243", "#7047ac", "#ff77be", "#453a86", "#272359", "#151835"],
    ["#287fd5", "#79dcf9", "#ffefcc", "#5b9ab2", "#23607a", "#174458"],
  ];
  const paint = [
    "#00e9ff",
    "#ce8aff",
    "#ffcc44",
    "#eb5672",
    "#b2fa73",
    "#ff8761",
  ];
  const course = (s) => (s.seed - 1) % 3;
  const length = (s) => 2600 + course(s) * 400;
  const objects = level?.objects.filter((o) => o.visible) || [];
  const triggers = objects.filter((o) => o.solid || o.kind === "Boost");
  const drivers = objects.filter((o) => o.kind === "Rival");
  const start = objects.find((o) => o.kind === "Start");
  const laps = level?.laps ?? 2;
  // Periodic Catmull–Rom interpolation keeps position and tangent continuous at the finish.
  function sample(d, L) {
    const points = level.points,
      n = points.length,
      q = ((((d / L) % 1) + 1) % 1) * n,
      i = Math.floor(q),
      t = q - i;
    const a = points[(i + n - 1) % n],
      b = points[i % n],
      c = points[(i + 1) % n],
      e = points[(i + 2) % n];
    function component(k, derivative = false) {
      const u = c[k] - a[k],
        v = 2 * a[k] - 5 * b[k] + 4 * c[k] - e[k],
        w = 3 * (b[k] - c[k]) + e[k] - a[k];
      return derivative
        ? (u + t * (2 * v + t * 3 * w)) / 2
        : b[k] + (t * (u + t * (v + t * w))) / 2;
    }
    const x = component("x"),
      z = component("z"),
      height = component("y"),
      yaw = Math.atan2(component("x", true), component("z", true));
    const width = clamp(component("width"), 0.75, 2);
    const at = (u, y = 0, f = 0) => [
      x + Math.cos(yaw) * u * width + Math.sin(yaw) * f,
      height + y,
      z - Math.sin(yaw) * u * width + Math.cos(yaw) * f,
    ];
    const verge = (u) =>
      Math.min(1, Math.max(0, (Math.abs(u) - 8) / 42)) *
      component(u < 0 ? "left" : "right");
    return { at, yaw, width, verge, height };
  }
  function bend(s, d) {
    const da = track(s, d + 4).yaw - track(s, d - 4).yaw;
    return clamp(Math.sin(da) * 29, -1.1, 1.1);
  }
  function init(seed) {
    return {
      seed,
      d: 0,
      x: (start?.x ?? 0) / 7,
      speed: 0,
      turn: 0,
      charge: 70,
      boost: false,
      drift: false,
      hits: 0,
      flash: 0,
      lap: 1,
      splits: [],
      place: level ? drivers.length + 1 : 7,
      end: "",
      rivals: level
        ? drivers.map((o) => ({ d: o.z, x: o.x / 7, pace: o.pace }))
        : paint.map((_, i) => ({
            d: 22 + i * 23,
            x: i % 2 ? 0.46 : -0.46,
            pace: 47 + noise(seed, i) * 16,
          })),
    };
  }
  function update(s, k, edge, t) {
    const steer = !!(k & 8) - !!(k & 4),
      curve = bend(s, s.d);
    s.drafting =
      s.rivals.some(
        (r) => r.d - s.d > 4.5 && r.d - s.d < 29 && Math.abs(r.x - s.x) < 0.19,
      ) && s.speed > 30;
    s.boost = !!(k & 16) && s.charge > 0.6 && s.speed > 16;
    s.drift = !!(k & 64) && !!steer && s.speed > 24;
    s.charge = clamp(
      s.charge + (s.boost ? -0.47 : s.drafting ? 0.52 : s.drift ? 0.33 : 0.035),
      0,
      100,
    );
    s.turn += (steer - s.turn) * 0.13;
    s.x +=
      (((s.drift ? 1.85 : 1.28) * s.turn - 0.78 * curve * (s.speed / 70) ** 2) *
        Math.min(s.speed / 23, 1)) /
      60;
    const slope = level
      ? (track(s, s.d + 2).height - track(s, s.d - 2).height) / 4
      : 0;
    s.speed = clamp(
      s.speed +
        ((k & 1 ? 24 : 0) -
          (k & 2 ? 46 : 0) -
          4 -
          clamp(slope * 10, -3, 6) -
          (s.drift ? 6 : 0) +
          (s.boost ? 33 : s.drafting ? 9 : 0) -
          s.speed * s.speed * 0.004) /
          60,
      0,
      98,
    );
    if (Math.abs(s.x) > 0.95) {
      s.speed *= 0.991;
      s.x = clamp(s.x, -1.1, 1.1);
    }
    s.d += s.speed / 60;
    if (s.flash) s.flash--;
    for (const [i, r] of s.rivals.entries()) {
      r.d += (r.pace - 5 * Math.abs(bend(s, r.d))) / 60;
      r.x = level
        ? clamp(
            drivers[i].x / 7 + 0.38 * Math.sin((r.d - drivers[i].z) * 0.006),
            -0.86,
            0.86,
          )
        : 0.58 * Math.sin(i * 2.7 + r.d * 0.006);
      if (
        !s.flash &&
        Math.abs(r.d - s.d) < 4.4 &&
        Math.abs(r.x - s.x) < 0.235
      ) {
        s.hits++;
        s.speed *= 0.75;
        s.flash = 45;
        s.x = clamp(s.x + (s.x > r.x ? 0.24 : -0.24), -1, 1);
      }
    }
    s.place = 1 + s.rivals.filter((r) => r.d > s.d).length;
    if (level) {
      const L = length(s);
      for (const o of triggers) {
        const delta = ((s.d - o.z + L * 1.5) % L) - L * 0.5;
        if (
          Math.abs(delta) > o.d * 0.5 + 1.6 ||
          Math.abs(o.x - 7 * s.x) > o.w * 0.5 + 1
        )
          continue;
        if (o.kind === "Boost") {
          s.charge = 100;
          s.speed = Math.min(98, s.speed + 1.6);
        } else if (!s.flash) {
          s.hits++;
          s.speed *= 0.46;
          s.flash = 45;
        }
      }
    }
    if (s.d >= s.lap * length(s)) {
      s.splits.push((t + 1) / 60 - s.splits.reduce((a, b) => a + b, 0));
      if (s.lap === laps)
        s.end =
          "Finish  ·  " +
          s.place +
          " / " +
          (1 + s.rivals.length) +
          "  ·  " +
          clock((t + 1) / 60);
      else s.lap++;
    }
  }
  function track(s, d) {
    if (level) return sample(d, length(s));
    const a = (d * 2 * Math.PI) / length(s),
      r = length(s) / (2 * Math.PI),
      n = 3 + course(s);
    const b = r * (1 + 0.108 * Math.sin(n * a) + 0.026 * Math.cos(7 * a)),
      v = r * (0.108 * n * Math.cos(n * a) - 0.182 * Math.sin(7 * a));
    const x = -b * Math.cos(a),
      z = b * Math.sin(a),
      yaw = Math.atan2(
        b * Math.sin(a) - v * Math.cos(a),
        b * Math.cos(a) + v * Math.sin(a),
      );
    const at = (u, y = 0, f = 0) => [
      x + Math.cos(yaw) * u + Math.sin(yaw) * f,
      y,
      z - Math.sin(yaw) * u + Math.cos(yaw) * f,
    ];
    return { at, yaw };
  }
  function draw(c, s, t, debug, cover = false, edit = null) {
    const { rect, poly, dot, txt } = pen(c),
      p = palettes[course(s)],
      road = track(s, s.d);
    const sky = c.createLinearGradient(0, 0, 0, 234);
    sky.addColorStop(0, p[0]);
    sky.addColorStop(0.72, p[1]);
    sky.addColorStop(1, p[2]);
    rect(0, 0, 960, 540, sky);
    dot(690, 135, 73, p[2]);
    for (let i = 0; i < 7; i++) rect(615, 121 + i * 10, 150, 1 + i * 0.7, p[1]);
    const [x, y, z] = road.at(
      s.x * 7,
      cover ? 2.36 : 2.96,
      cover ? -7.15 : -8.32,
    );
    const m = Rolo3D.frame(
      c,
      edit?.camera || {
        x,
        y,
        z,
        yaw: road.yaw + s.turn * 0.032,
        pitch:
          (cover ? 0.083 : 0.137) -
          (track(s, s.d + 12).at(0)[1] - y + (cover ? 2.36 : 2.96)) / 12,
        fov: s.boost ? 408 : 476,
        fog: 205,
        haze: parseInt(p[1].slice(1), 16),
      },
    );
    const box = m.box;
    const base = edit?.distance ?? s.d,
      first = edit ? -20 : -2;
    let prev = track(s, Math.floor(base / 5) * 5 + (first - 1) * 5);
    for (let i = first; i < 70; i++) {
      const j = Math.floor(base / 5) + i,
        d = j * 5,
        b = track(s, d);
      function strip(l, r, h, col) {
        m.face(
          [prev.at(l, h), prev.at(r, h), b.at(r, h), b.at(l, h)].map((v) =>
            m.point(...v),
          ),
          col,
        );
      }
      const section = ((j % (length(s) / 5)) + length(s) / 5) % (length(s) / 5);
      const knot =
        level?.points[
          Math.round((section * level.points.length) / (length(s) / 5)) %
            level.points.length
        ];
      m.tag(knot?.id || 0);
      if (knot) {
        const color = parseInt(knot.color.slice(1), 16);
        for (const side of [-1, 1]) {
          for (const [inner, outer] of [
            [7.2, 8],
            [8, 50],
            [50, 100],
          ]) {
            const l = side * inner,
              r = side * outer;
            const v = (track, u) =>
              m.point(...track.at(u, track.verge(u) - 0.21));
            m.face(
              [v(prev, l), v(prev, r), v(b, r), v(b, l)],
              color,
              side > 0 ? 1 : 0.87,
            );
          }
        }
      } else strip(-100, 100, -0.21, course(s) === 2 ? 0x3597ae : 0x403551);
      strip(-7.3, 7.3, 0, j % 2 ? 0x403c54 : 0x423e56);
      for (const u of [-5, 0, 5]) {
        strip(u - 0.93, u - 0.62, 0.007, 0x39374d);
        strip(u + 0.62, u + 0.93, 0.007, 0x39374d);
      }
      if (j % 8 === 2) strip(-7.2, 7.2, 0.009, 0x302d46);
      if (!level && j % 20 === 8) {
        box(...b.at(0, 7.2), 16, 1.13, 0.7, 0x26213b, b.yaw);
        for (let n = -6; n <= 6; n += 2)
          box(...b.at(n, 7.6), 1.2, 0.24, 0.82, 0x5cfcfd, b.yaw);
        for (const u of [-7.65, 7.65])
          box(...b.at(u, 0), 0.32, 8.35, 0.67, 0x282338, b.yaw);
      }
      if (j % 2)
        for (const u of [-2.4, 2.4]) strip(u - 0.07, u + 0.07, 0.018, 0xffeee6);
      if ((j + length(s)) % (length(s) / 5) === 0)
        for (let k = -8; k < 8; k++)
          strip(k * 0.9, (k + 1) * 0.9, 0.03, k % 2 ? 0x18152b : 0xfefffb);
      for (const side of [-1, 1]) {
        strip(6.7 * side, 7.3 * side, 0.02, j % 2 ? 0xff654b : 0xffe6be);
        strip(6.54 * side, 6.65 * side, 0.02, 0xfffbdb);
        const put = (u, h, w, height, depth, col) =>
          box(...b.at(u * side, h), w, height, depth, col, b.yaw);
        put(7.7, 0, 0.4, 0.7, 5.5, 0x302941);
        put(7.7, 0.7, 0.43, 0.09, 5.5, 0xffad81);
        if (!level && j % 4 === 0) {
          put(8, 0.7, 0.17, 6, 0.2, 0x2a233e);
          put(7, 6.7, 2.3, 0.15, 0.25, 0xfff9ab);
          put(8, 0.92, 1, 1.3, 0.2, 0x16192e);
          put(8, 1.35, 0.86, 0.27, 0.25, 0xffb255);
        }
        if (!level && j % 3 === 0) {
          const h = 5 + noise(j, side, s.seed) ** 2 * 34;
          const u = 28 + noise(j, s.seed, side) * 26;
          if (course(s) !== 2) {
            put(
              u,
              -1,
              12,
              h,
              12,
              [0x67517c, 0x493957, 0x373458, 0x554576][Math.abs(j) % 4],
            );
            for (let a = 2; a < h - 2; a += 2.25) {
              put(u - 6, a, 0.06, 0.62, 9, a % 2 ? 0xffa77e : 0x9387d0);
              put(
                u,
                a,
                10,
                0.4,
                12.08,
                noise(j, a) > 0.5 ? 0xff9673 : 0x8668a0,
              );
            }
            put(u + 3, h, 1, 4, 1, 0x31273e);
            put(u - 5.8, 0, 0.4, h, 12.14, 0x67517c);
            put(u, h - 1, 8, 2, 7, 0x4c446a);
          } else box(...b.at(u * side, -1), 24, h, 21, 0x3e7887, b.yaw, 0.07);
        }
        if (!level && j % 5 === 0) {
          put(11, 0, 0.45, 6, 0.45, 0x633f55);
          for (let k = 0; k < 8; k++) {
            const angle = k * 0.785,
              base = b.at(11 * side, 6);
            const leaf = (w, v, h) =>
              m.point(
                base[0] + Math.cos(angle) * v + Math.sin(angle) * w,
                h,
                base[2] - Math.sin(angle) * v + Math.cos(angle) * w,
              );
            for (const side of [-1, 1])
              m.face(
                [
                  leaf(0, 0, 6),
                  leaf(0, 1.43, 6.65),
                  leaf(0.55 * side, 1.8, 6.22),
                ],
                0x1d3f48,
              );
            m.face(
              [
                leaf(-0.6, 1.82, 6.22),
                leaf(0, 1.42, 6.65),
                leaf(0.6, 1.82, 6.22),
                leaf(0, 3.4, 5.05),
              ],
              0x173e46,
            );
          }
        }
      }
      prev = b;
    }
    const L = length(s);
    for (const o of objects) {
      if (o.kind === "Start" || o.kind === "Rival") continue;
      const delta = ((o.z - base + L * 10.5) % L) - L * 0.5;
      if (delta < first * 5 || delta > 340) continue;
      const origin = track(s, o.z),
        [x, y, z] = origin.at(o.x, o.y + origin.verge(o.x));
      const angle = origin.yaw + (o.yaw * Math.PI) / 180,
        col = parseInt(o.color.slice(1), 16);
      const part = (u, h, v, w, H, D, color, k = 1) =>
        box(
          x + (u * o.w * Math.cos(angle) + v * o.d * Math.sin(angle)),
          y + h * o.h,
          z + v * o.d * Math.cos(angle) - u * o.w * Math.sin(angle),
          w * o.w,
          H * o.h,
          D * o.d,
          color,
          angle,
          k,
        );
      m.tag(o.id);
      if (o.kind === "Lamp") {
        part(0, 0, 0, 0.18, 6.7, 0.18, 0x231e35);
        part(-Math.sign(o.x), 6.7, 0, 2.4, 0.15, 0.23, col);
        part(0, 0.95, 0, 1, 1.3, 0.22, 0x16192e);
        part(0, 1.35, 0, 0.87, 0.28, 0.26, col);
      } else if (o.kind === "Building") {
        part(0, -0.015, 0, 1, 1, 1, col);
        for (let h = 0.08; h < 0.97; h += 0.12)
          part(0, h, 0, 1.01, 0.021, 1.01, 0xef997d);
        part(0, 0.98, 0, 0.76, 0.1, 0.76, 0x443352);
      } else if (o.kind === "Summit") part(0, -0.05, 0, 1, 1, 1, col, 0.06);
      else if (o.kind === "Gantry") {
        part(0, 7.2, 0, 16, 1.1, 0.7, 0x25223b);
        for (let n = -6; n <= 6; n += 2) part(n, 7.6, 0, 1.2, 0.23, 0.8, col);
        for (const v of [-1, 1]) part(7.7 * v, 0, 0, 0.32, 8, 0.64, 0x282338);
      } else if (o.kind === "Boost") {
        part(0, 0.045, 0, 1, 0.04, 1, col);
        for (const v of [-0.3, 0, 0.3])
          part(0, 0.09, v, 0.82, 0.02, 0.08, 0xf8ffe9);
      } else if (o.kind === "Palm") {
        part(0, 0, 0, 0.43, 6, 0.45, 0x633f55);
        for (let k = 0; k < 8; k++)
          box(
            x,
            6 * o.h + y,
            z,
            0.94 * o.w,
            0.69 * o.h,
            6 * o.d,
            col,
            angle + k * 0.785,
            0.21,
          );
      } else World.model(m, { ...o, x, y, z, yaw: (angle * 180) / Math.PI }, t);
    }
    const lights = [];
    function car(distance, lane, color, turn, boost) {
      const origin = track(s, distance),
        a = origin.yaw + turn * 0.22,
        center = origin.at(lane * 7),
        ca = Math.cos(a),
        sa = Math.sin(a);
      const xyz = (u, h, v) => [
        center[0] + ca * u + sa * v,
        h + center[1],
        center[2] - sa * u + ca * v,
      ];
      const piece = (u, h, v, w, H, D, col, k = 1) =>
        box(...xyz(u, h, v), w, H, D, col, a, k);
      const skin = (col, shade, ...verts) =>
        m.face(
          verts.map((v) => m.point(...xyz(...v))),
          col,
          shade,
        );
      const near = distance - s.d < 45;
      piece(0.1, 0.049, -0.07, 2.88, 0.008, 5.05, 0x262036);
      piece(0, 0.064, 0, 2.58, 0.01, 4.87, 0x121121);
      const sections = [
        [-2.39, 1.08, 0.84],
        [-2.18, 1.31, 1.03],
        [-1.42, 1.32, 1.09],
        [-0.7, 1.21, 0.97],
        [0.8, 1.17, 0.92],
        [1.65, 1.27, 0.87],
        [2.39, 1.09, 0.61],
      ];
      function ring([v, w, h]) {
        return [
          [-w * 0.89, 0.21, v],
          [-w, 0.58, v],
          [-w * 0.92, h, v],
          [-w * 0.66, h + 0.045, v],
          [0, h + 0.075, v],
          [w * 0.66, h + 0.045, v],
          [w * 0.92, h, v],
          [w, 0.58, v],
          [w * 0.89, 0.21, v],
        ];
      }
      let prev = ring(sections[0]);
      skin(color, 0.84, ...prev);
      for (const section of sections.slice(1)) {
        const next = ring(section);
        for (let i = 0; i < 8; i++)
          skin(
            color,
            [0.46, 0.75, 1.17, 0.93, 1.06, 1.28, 0.72, 0.52][i],
            prev[i],
            prev[i + 1],
            next[i + 1],
            next[i],
          );
        prev = next;
      }
      skin(color, 0.91, ...prev);
      // Raked glass, rear deck vents, split spoiler and diffuser.
      skin(
        0x151930,
        1,
        [-0.93, 1.08, -1.47],
        [0.93, 1.08, -1.47],
        [0.76, 1.53, -0.42],
        [-0.76, 1.53, -0.42],
      );
      skin(
        0x50516d,
        1,
        [-0.8, 1.45, -0.63],
        [0.8, 1.45, -0.63],
        [0.76, 1.54, -0.42],
        [-0.76, 1.54, -0.42],
      );
      skin(
        color,
        1.18,
        [-0.8, 1.54, -0.44],
        [0.8, 1.54, -0.44],
        [0.72, 1.51, 0.59],
        [-0.72, 1.51, 0.59],
      );
      skin(
        0x243252,
        1,
        [-0.72, 1.51, 0.59],
        [0.72, 1.51, 0.59],
        [1, 0.9, 1.42],
        [-1, 0.9, 1.42],
      );
      piece(0, 0.47, -2.4, 2.12, 0.32, 0.07, 0x151624);
      piece(0, 0.19, -2.36, 2.22, 0.13, 0.23, 0x141425);
      piece(0, 0.51, -2.461, 0.43, 0.18, 0.04, 0xf5dbc2);
      if (near) {
        for (let i = -3; i <= 3; i++)
          piece(i * 0.215, 0.125, -2.4, 0.032, 0.24, 0.31, 0x28263a);
        for (let j = 0; j < 5; j++)
          piece(
            0,
            1.145 + j * 0.065,
            -1.41 + j * 0.15,
            1.52 - j * 0.039,
            0.023,
            0.04,
            0x303048,
          );
        for (let j = -2; j <= 2; j++)
          piece(j * 0.066, 0.55, -2.49, 0.033, 0.081, 0.013, 0x242437);
      }
      piece(0, 1.2, -2.19, 2.61, 0.062, 0.27, 0x202136);
      piece(0, 1.232, -2.31, 2.62, 0.029, 0.045, color);
      for (const v of [-1, 1]) {
        skin(
          0x17223c,
          1,
          [0.95 * v, 1.05, -1.45],
          [0.8 * v, 1.53, -0.44],
          [0.72 * v, 1.51, 0.59],
          [1.04 * v, 0.88, 1.42],
          [1.13 * v, 0.92, -0.6],
        );
        skin(
          color,
          1.1,
          [0.8 * v, 1.53, -0.44],
          [0.98 * v, 1.11, -1.48],
          [0.89 * v, 1.1, -1.48],
          [0.73 * v, 1.53, -0.44],
        );
        piece(0.78 * v, 0.96, -2.19, 0.068, 0.25, 0.16, 0x282633);
        piece(1.31 * v, 1.15, -2.2, 0.044, 0.16, 0.41, 0x171629);
        piece(v * 1.22, 1, 0.62, 0.44, 0.12, 0.19, color);
        piece(v * 0.71, 0.59, -2.45, 0.66, 0.114, 0.05, 0xff1525);
        piece(v * 0.72, 0.64, -2.48, 0.61, 0.038, 0.03, 0xffedb5);
        piece(v * 0.79, 0.28, -2.47, 0.36, 0.135, 0.06, 0x83819f);
        piece(
          v * 0.79,
          0.298,
          -2.516,
          0.3,
          0.095,
          0.04,
          boost ? 0xa9ffff : 0x151323,
        );
        piece(v * 1.02, 0.66, -2.48, 0.06, 0.12, 0.03, 0xff2151);
        if (boost)
          piece(
            v * 0.79,
            0.33,
            -3.37,
            0.19,
            0.09,
            1.86 + Math.sin(t) * 0.5,
            0x70f6ff,
          );
        if (near) {
          const p = m.screen(...xyz(v * 0.74, 0.66, -2.535));
          if (p) lights.push([...p, boost ? "#66ebffac" : "#ff163db0"]);
        }
        for (const axle of [-1, 1]) {
          piece(v * 1.14, 0.055, axle * 1.48, 0.39, 0.69, 0.86, 0x171624);
          piece(v * 1.35, 0.17, axle * 1.48, 0.04, 0.45, 0.52, 0x696373);
        }
      }
      if (debug) piece(0, 1.76, 0, 2.46, 0.05, 4.55, 0x6affc5);
    }
    s.rivals.forEach((r, i) => {
      m.tag(drivers[i]?.id || 0);
      if (edit || (r.d - s.d < 300 && r.d > s.d - 5))
        car(
          r.d,
          r.x,
          parseInt((drivers[i]?.color || paint[i]).slice(1), 16),
          0,
          false,
        );
    });
    m.tag(start?.id || 0);
    car(
      s.d,
      s.x,
      start ? parseInt(start.color.slice(1), 16) : 0xff5d2c,
      s.turn,
      s.boost,
    );
    const triangles = m.finish();
    Rolo3D.glow(c, 690, 130, 202, "#ffb56672");
    for (const [a, b, d, color] of lights) Rolo3D.glow(c, a, b, 240 / d, color);
    if (s.boost || s.speed > 76) {
      for (let j = 0; j < 34; j++) {
        const angle = noise(j, t) * 6.283,
          X = Math.cos(angle),
          Y = Math.sin(angle);
        poly(
          "#fff7",
          480 + 418 * X,
          266 + 241 * Y,
          480 + 530 * X,
          266 + 358 * Y,
          481 + 419 * X,
          267 + 241 * Y,
        );
      }
    }
    Rolo3D.lens(c);
    if (edit) return { triangles, pick: m.pick };
    if (cover) return triangles;
    if (s.flash > 30) rect(0, 0, 960, 540, "#ff633927");
    rect(20, 18, 202, 69, "#14162ad9");
    txt("POS", 36, 41, 12, "#ffb48e");
    txt(s.place + " / " + (1 + s.rivals.length), 35, 73, 28);
    txt("LAP", 137, 41, 12, "#ffb48e");
    txt(s.lap + " / " + laps, 136, 73, 28);
    rect(754, 18, 186, 69, "#14162ad9");
    txt(courses[course(s)].toUpperCase(), 922, 41, 13, "#ffb48e", "right");
    txt(clock(t / 60), 922, 73, 28, "white", "right", "monospace");
    rect(286, 45, 388, 5, "#1b1937");
    rect(286, 45, (388 * s.d) / (laps * length(s)), 5, "#ffcf77");
    for (const r of s.rivals)
      dot(286 + 388 * Math.min(1, r.d / (laps * length(s))), 47, 4, "#a5efff");
    dot(286 + (388 * s.d) / (laps * length(s)), 47, 6, "#ff613d");
    const mapPos = (d) => {
      const [x, _, z] = track(s, d).at(0);
      return [102 + (x * 329) / length(s), 178 - (z * 329) / length(s)];
    };
    c.beginPath();
    for (let j = 0; j <= 96; j++) c.lineTo(...mapPos((j * length(s)) / 96));
    c.lineWidth = 7;
    c.strokeStyle = "#14152ec9";
    c.stroke();
    c.lineWidth = 2;
    c.strokeStyle = "#ffddd1";
    c.stroke();
    for (const r of s.rivals) dot(...mapPos(r.d), 3, "#3fefff");
    dot(...mapPos(s.d), 6, "#ff5533");
    dot(...mapPos(s.d), 3, "white");
    if (s.drafting && !s.boost)
      txt("SLIPSTREAM", 480, 93, 17, "#b2ffff", "center");
    if (s.splits.length)
      txt("LAP 1   " + clock(s.splits[0]), 915, 118, 17, "white", "right");
    rect(729, 441, 211, 79, "#151326d9");
    rect(20, 451, 202, 69, "#151326d9");
    txt(Math.round(s.speed * 3.6), 884, 502, 55, "white", "right");
    txt("KM/H", 896, 500, 14);
    txt(
      s.boost
        ? "BOOST"
        : s.drafting
          ? "SLIPSTREAM +"
          : s.drift
            ? "DRIFT +"
            : "CHARGE",
      30,
      482,
      14,
      "#abfcff",
    );
    rect(30, 494, 176, 10, "#16142f");
    rect(30, 494, 1.76 * s.charge, 10, "#4de5fe");
    return triangles;
  }
  return {
    factory: makeSlipstream,
    id: "race",
    name: "Slipstream",
    init,
    draw,
    update,
    courses,
    track,
    length,
    bend,
    controls:
      "W / ↑ accelerate   ·   S brake   ·   A D steer   ·   Shift drift   ·   Space boost",
    goal: "Beat six rivals across two laps. Drift or draft behind a rival to refill boost.",
  };
}
const Slipstream = makeSlipstream(
  typeof module !== "undefined" ? require("./runtime") : RoloEngine,
);
if (typeof module !== "undefined") module.exports = Slipstream;
