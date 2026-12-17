"use strict";
// The level is data. Source is only evaluated in the isolated play frame.
const Levels = (() => {
  const E = typeof module === "undefined" ? RoloEngine : require("./runtime");
  const race = typeof module === "undefined" ? Slipstream : require("./race");
  const vale = typeof module === "undefined" ? LanternVale : require("./vale");
  const colors = {
    Start: "#ff612b",
    Rival: "#6ad5fd",
    Beacon: "#ca5432",
    Crystal: "#ffbb27",
    Pine: "#298d64",
    Tower: "#e4ba78",
    Block: "#73839f",
    Arch: "#fb7269",
    Palm: "#1e584e",
    Building: "#524268",
    Summit: "#387a92",
    Gantry: "#6ef4ff",
    Lamp: "#ffda96",
    Boost: "#0dd6cc",
    Cloud: "#fffbf6",
  };
  const choices = {
    race: [
      "Boost",
      "Block",
      "Rival",
      "Gantry",
      "Lamp",
      "Palm",
      "Building",
      "Summit",
      "Tower",
      "Arch",
      "Pine",
    ],
    vale: ["Crystal", "Beacon", "Pine", "Tower", "Block", "Arch", "Cloud"],
  };
  const factory = (id) =>
    typeof module === "undefined"
      ? id === "race"
        ? makeSlipstream
        : makeLanternVale
      : (id === "race" ? race : vale).factory;
  function entity(kind, id, x, z) {
    const [w, h, d] = {
      Building: [12, 19, 12],
      Summit: [22, 27, 22],
      Boost: [3, 1, 6],
      Block: [1, 1, 1],
    }[kind] || [1, 1, 1];
    return {
      id,
      kind,
      name: kind + " " + id,
      x: x || 0,
      y: 0,
      z: z || 0,
      w,
      h,
      d,
      yaw: 0,
      visible: true,
      solid: kind === "Block",
      color: colors[kind],
      pace: 55,
      wisp: true,
    };
  }
  function fresh(game, seed = 1) {
    const raceMode = game === "race",
      source = factory(game).toString();
    const doc = {
      version: 2,
      game,
      seed,
      name: raceMode
        ? "Slipstream · " + race.courses[seed - 1]
        : "Lantern Vale · " + seed,
      objects: [],
      points: [],
      heights: {},
      paint: {},
      laps: 2,
      source,
    };
    const counts = {};
    function add(kind, x, z, extra = {}) {
      const obj = entity(kind, doc.objects.length + 1, x, z);
      counts[kind] = (counts[kind] || 0) + 1;
      doc.objects.push(
        Object.assign(obj, { name: kind + " " + counts[kind] }, extra),
      );
    }
    add("Start", 0, 0, { name: raceMode ? "Player car" : "Player start" });
    if (!raceMode) {
      const s = vale.init(seed);
      for (const [x, z] of vale.sites) add("Beacon", x, z);
      for (const g of s.gems) add("Crystal", g.x, g.z);
      for (let x = -24; x <= 24; x++)
        for (let z = -24; z <= 24; z++) {
          const r = E.noise(x, z, seed);
          if (
            r <= 0.93 ||
            vale.terrain(seed, x, z) <= 0 ||
            (Math.abs(x) < 2 && z >= 0 && z <= 10) ||
            vale.sites.some(([a, b]) => Math.hypot(x - a, z - b) < 2.2) ||
            s.gems.some((g) => g.x === x && g.z === z)
          )
            continue;
          add("Pine", x, z, {
            color:
              x < -5 || r > 0.982 ? "#fe9591" : z < -6 ? "#ebaf35" : "#338758",
            h: 1.26,
          });
        }
    } else {
      const s = race.init(seed),
        L = race.length(s);
      for (let i = 0; i < 32; i++) {
        const [x, y, z] = race.track(s, (i * L) / 32).at(0);
        doc.points.push({
          id: 5000 + i,
          kind: "Road",
          name: i ? "Bend " + String(i).padStart(2, "0") : "Finish line",
          x,
          y,
          z,
          width: 1,
          left: 0,
          right: 0,
          color: seed === 3 ? "#3597ae" : "#403551",
        });
      }
      const paint = [
        "#00e9ff",
        "#ce8aff",
        "#ffcc44",
        "#eb5672",
        "#b2fa73",
        "#ff8761",
      ];
      s.rivals.forEach((r, i) =>
        add("Rival", r.x * 7, r.d, { color: paint[i], pace: r.pace }),
      );
      for (let j = 0; j < L / 5; j++) {
        const z = j * 5;
        if (j % 20 === 8) add("Gantry", 0, z);
        for (const sign of [-1, 1]) {
          if (j % 4 === 0) add("Lamp", sign * 8, z);
          if (j % 5 === 0) add("Palm", sign * 11, z);
          if (j % 3 === 0)
            add(
              seed === 3 ? "Summit" : "Building",
              sign * (28 + E.noise(j, seed, sign) * 26),
              z,
              { h: 5 + E.noise(j, sign, seed) ** 2 * 34 },
            );
        }
      }
    }
    return doc;
  }
  function validate(doc, play = false) {
    const fail = (msg) => {
      throw Error(msg);
    };
    if (
      !doc ||
      doc.version !== 2 ||
      !["race", "vale"].includes(doc.game) ||
      !Number.isInteger(doc.seed) ||
      doc.seed < 1 ||
      doc.seed > (doc.game === "race" ? 3 : 9999) ||
      typeof doc.name !== "string" ||
      !doc.name.trim() ||
      doc.name.length > 80 ||
      typeof doc.source !== "string" ||
      doc.source.length > 180000 ||
      !Array.isArray(doc.objects) ||
      doc.objects.length > 3500 ||
      !Array.isArray(doc.points)
    )
      fail("Invalid Rolo game project");
    const road = doc.game === "race";
    if (
      (road &&
        (doc.points.length !== 32 ||
          !Number.isInteger(doc.laps) ||
          doc.laps < 1 ||
          doc.laps > 12)) ||
      (!road && doc.points.length)
    )
      fail("Invalid circuit");
    const ids = new Set();
    for (const a of [...doc.points, ...doc.objects]) {
      if (
        !a ||
        !Number.isInteger(a.id) ||
        ids.has(a.id) ||
        typeof a.name !== "string" ||
        a.name.length > 80 ||
        !/^#[0-9a-f]{6}$/i.test(a.color) ||
        ![a.x, a.y, a.z].every((v) => Number.isFinite(v) && Math.abs(v) < 10000)
      )
        fail("Invalid actor or transform");
      ids.add(a.id);
      if (doc.points.includes(a)) {
        if (
          a.kind !== "Road" ||
          a.id !== 5000 + doc.points.indexOf(a) ||
          !Number.isFinite(a.width) ||
          a.width < 0.75 ||
          a.width > 2 ||
          ![a.left, a.right].every(
            (n) => Number.isFinite(n) && Math.abs(n) <= 32,
          )
        )
          fail("Invalid control point");
      } else {
        if (
          a.id < 1 ||
          a.id >= 5000 ||
          !["Start", ...choices[doc.game]].includes(a.kind) ||
          ![a.w, a.h, a.d].every(
            (n) => Number.isFinite(n) && n >= 0.05 && n <= 100,
          ) ||
          !Number.isFinite(a.yaw) ||
          typeof a.visible !== "boolean" ||
          typeof a.solid !== "boolean" ||
          (a.kind === "Rival" &&
            (!Number.isFinite(a.pace) || a.pace < 1 || a.pace > 100))
        )
          fail("Invalid object properties");
        if (road && (Math.abs(a.x) > 90 || a.z < 0 || a.z >= race.length(doc)))
          fail("Actor outside circuit");
        if (!road && (Math.abs(a.x) > 24 || Math.abs(a.z) > 24))
          fail("Actor outside island");
      }
    }
    for (const map of [doc.heights, doc.paint]) {
      if (
        !map ||
        typeof map !== "object" ||
        Array.isArray(map) ||
        Object.keys(map).length > 2401
      )
        fail("Invalid terrain");
      for (const [key, value] of Object.entries(map))
        if (
          !/^-?\d+,-?\d+$/.test(key) ||
          key.split(",").some((k) => Math.abs(+k) > 24) ||
          !Number.isInteger(value) ||
          value < (map === doc.paint ? 0 : -2) ||
          value > (map === doc.paint ? 0xffffff : 10)
        )
          fail("Invalid terrain tile");
    }
    const active = doc.objects.filter((o) => o.visible);
    if (active.filter((o) => o.kind === "Start").length !== 1)
      fail("Exactly one player start is required");
    if (play && !road) {
      const beacons = active.filter((o) => o.kind === "Beacon");
      if (
        !beacons.length ||
        beacons.length > active.filter((o) => o.kind === "Crystal").length
      )
        fail("Place at least one beacon and a crystal for each beacon");
      for (const a of active)
        if (
          ["Start", "Beacon", "Crystal"].includes(a.kind) &&
          height(doc, Math.round(a.x), Math.round(a.z)) < 0
        )
          fail(a.name + " is in water. Raise its tile or move it.");
    }
    return doc;
  }
  function height(doc, x, z) {
    if (doc.heights[x + "," + z] !== undefined) return doc.heights[x + "," + z];
    return vale.terrain(doc.seed, x, z);
  }
  function brush(doc, cx, cz, r, mode, target, touched) {
    const changes = [];
    for (let x = Math.max(-24, cx - r); x <= Math.min(24, cx + r); x++)
      for (let z = Math.max(-24, cz - r); z <= Math.min(24, cz + r); z++) {
        const key = x + "," + z;
        if (Math.hypot(x - cx, z - cz) > r || touched.has(key)) continue;
        touched.add(key);
        const h = height(doc, x, z);
        if (mode === "Paint") doc.paint[key] = parseInt(target.slice(1), 16);
        else if (mode === "Restore") {
          delete doc.heights[key];
          delete doc.paint[key];
        } else {
          let value =
            mode === "Raise"
              ? h + 1
              : mode === "Lower"
                ? h - 1
                : mode === "Water"
                  ? -1
                  : Number(target);
          if (mode === "Smooth")
            value = Math.round(
              (h +
                height(doc, x - 1, z) +
                height(doc, x + 1, z) +
                height(doc, x, z + 1) +
                height(doc, x, z - 1)) /
                5,
            );
          changes.push([key, E.clamp(value, -1, 10)]);
        }
      }
    for (const [key, h] of changes) doc.heights[key] = h;
  }
  function source(doc) {
    validate(doc, true);
    const { source, ...data } = doc;
    return (
      "const levelData=JSON.parse(" +
      JSON.stringify(JSON.stringify(data)) +
      ");\n" +
      source +
      "\n;(" +
      playFork.toString() +
      ")(" +
      factory(doc.game).name +
      ",levelData.seed,levelData);"
    );
  }
  return { choices, entity, fresh, validate, brush, height, source, factory };
})();
if (typeof module !== "undefined") module.exports = Levels;
