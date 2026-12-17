"use strict";
const LevelDesk = (() => {
  const drafts = new Map();
  let active = "basic";
  function open(id, seed, go) {
    active = id === "basic" || id === "tide" ? id : id + ":" + seed;
    if (!drafts.has(active) && id !== "basic" && id !== "tide") {
      let doc;
      try {
        doc = Levels.validate(JSON.parse(localStorage["draft/" + active]));
      } catch {
        doc = Levels.fresh(id, seed);
      }
      drafts.set(active, { doc, undo: [], redo: [] });
    }
    go("editor");
  }
  function mount(root, signal, go) {
    const switcher = node(root, "div", "", "level-switch");
    const choose = (label, id) => {
      const b = button(switcher, label, () => open(id, 1, go));
      if (active.split(":")[0] === id) b.className = "selected";
    };
    choose("My scene", "basic");
    choose("Slipstream", "race");
    choose("Lantern Vale", "vale");
    choose("Tidewright", "tide");
    root
      .querySelector(".st-top")
      .insertBefore(
        switcher,
        root.querySelector(".st-top button:nth-child(3)"),
      );
    if (active === "tide") return TideStudio.edit(root, signal);
    if (active === "basic") return editor(root, signal);
    const key = active,
      slot = drafts.get(key);
    let doc = slot.doc;
    const road = doc.game === "race",
      catalog = Levels.choices[doc.game],
      L = road ? Slipstream.length(doc) : 49;
    const clamp = RoloEngine.clamp,
      round = (v) => Math.round(v * 100) / 100;
    let selected = doc.objects[0].id,
      mode = "Scene",
      tool = "Move",
      drag = null,
      renderer,
      game,
      state,
      frame,
      stroke,
      delay,
      hot = [],
      camera,
      focusX = 0,
      focusZ = road ? 12 : 3,
      range = road ? 34 : 15,
      yaw = -0.48,
      pitch = 0.56;
    const host = node(root, "section", "", "atelier");
    const bar = node(host, "div", "", "level-bar");
    const title = node(bar, "input");
    title.title = "Level name";
    title.maxLength = 80;
    title.value = doc.name;
    title.onchange = () => {
      remember();
      doc.name = title.value.trim() || doc.name;
      title.value = doc.name;
      commit();
    };
    const saved = node(bar, "select");
    saved.title = "Open saved level";
    function slots() {
      saved.replaceChildren();
      node(saved, "option", "Saved levels").value = "";
      for (const k of Object.keys(localStorage)
        .filter((k) => k.startsWith("level/"))
        .sort())
        node(saved, "option", k.slice(6)).value = k;
    }
    slots();
    saved.onchange = () => {
      if (saved.value)
        guard(() => install(JSON.parse(localStorage[saved.value])));
      saved.value = "";
    };
    const save = button(bar, "Save", () =>
      guard(() => {
        Levels.validate(doc);
        localStorage["level/" + doc.name] = JSON.stringify(doc);
        slots();
        commit();
        report("Saved " + doc.name);
      }),
    );
    const undo = button(bar, "↶", () => history(slot.undo, slot.redo));
    undo.title = "Undo · Ctrl Z";
    const redo = button(bar, "↷", () => history(slot.redo, slot.undo));
    redo.title = "Redo · Ctrl Shift Z";
    const play = button(bar, "▶  Play", () => (frame ? stop() : run()));
    play.className = "primary";
    const pause = button(bar, "Pause", () => control("pause")),
      step = button(bar, "Step", () => control("step"));
    pause.hidden = step.hidden = true;
    const file = node(bar, "input");
    file.type = "file";
    file.accept = ".json";
    file.hidden = true;
    file.onchange = async () => {
      const f = file.files[0];
      file.value = "";
      if (!f) return;
      if (f.size > 2000000) return report("File too large", true);
      try {
        install(JSON.parse(await f.text()));
      } catch (e) {
        report(e.message, true);
      }
    };
    button(bar, "Import", () => file.click());
    button(bar, "Export JSON", () =>
      guard(() =>
        downloadFile(
          doc.name + ".json",
          JSON.stringify(Levels.validate(doc)),
          "application/json",
        ),
      ),
    );
    button(bar, "Build HTML", () =>
      guard(() =>
        downloadFile(
          doc.name + ".html",
          standalone(engineSource() + Levels.source(doc)),
          "text/html",
        ),
      ),
    );
    const grid = node(host, "div", "", "level-grid");
    const outliner = node(grid, "section", "", "outliner");
    const head = node(outliner, "h3", "Hierarchy");
    const search = node(outliner, "input");
    search.type = "search";
    search.placeholder = "Filter objects";
    search.oninput = tree;
    const addline = node(outliner, "div", "", "level-line");
    const type = node(addline, "select");
    type.title = "Object type";
    for (const k of catalog) node(type, "option", k);
    button(addline, "+ Add", () => add(type.value, focusX, focusZ));
    const list = node(outliner, "div", "", "actor-list");
    const mid = node(grid, "section", "", "level-mid");
    const actions = node(mid, "div", "", "level-tabs");
    const modes = {};
    for (const k of ["Scene", "Map", "Code"])
      modes[k] = button(actions, k, () => view(k));
    const counter = node(actions, "code");
    const area = node(mid, "div", "", "level-stage");
    const canvas = node(area, "canvas");
    canvas.width = 960;
    canvas.height = 540;
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-label", "Level viewport");
    const ctx = canvas.getContext("2d");
    const code = node(area, "textarea");
    code.spellcheck = false;
    code.setAttribute("aria-label", "Game source");
    code.value = doc.source;
    code.hidden = true;
    code.oninput = () => {
      doc.source = code.value;
      commit();
    };
    code.onkeydown = (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        code.setRangeText("  ", code.selectionStart, code.selectionEnd, "end");
        code.oninput();
      }
    };
    const sourceTools = node(mid, "div", "", "level-tools source-find");
    const query = node(sourceTools, "input");
    query.type = "search";
    query.placeholder = "Find in source";
    const line = node(sourceTools, "code");
    const jump = () => {
      const find = query.value.toLowerCase(),
        text = code.value.toLowerCase();
      if (!find) return;
      let i = text.indexOf(find, code.selectionEnd);
      if (i < 0) i = text.indexOf(find);
      if (i < 0) {
        line.textContent = "No match";
        return;
      }
      code.focus();
      code.setSelectionRange(i, i + find.length);
      const row = text.slice(0, i).split("\n").length;
      code.scrollTop = Math.max(0, (row - 4) * 20.8);
      line.textContent = "Line " + row;
    };
    button(sourceTools, "Find next", jump);
    query.onkeydown = (e) => {
      if (e.key === "Enter") jump();
    };
    const tools = node(mid, "div", "", "level-tools");
    const picker = node(tools, "select");
    picker.title = "Viewport tool";
    const operations = road
      ? ["Move", "Orbit", "Pan", "Place", "Rotate", "Scale", "Elevate"]
      : [
          "Move",
          "Orbit",
          "Pan",
          "Place",
          "Rotate",
          "Scale",
          "Raise",
          "Lower",
          "Flatten",
          "Smooth",
          "Water",
          "Paint",
          "Restore",
        ];
    for (const k of operations) node(picker, "option", k);
    const brushTools = node(tools, "span", "", "level-line");
    node(brushTools, "span", road ? "Height" : "Radius");
    const size = node(brushTools, "input");
    size.type = "number";
    size.title = road ? "Brush elevation" : "Brush radius";
    size.min = road ? -16 : 0;
    size.max = road ? 16 : 6;
    size.value = road ? 3 : 1;
    const target = node(brushTools, "input");
    target.type = "number";
    target.title = "Flatten height";
    target.min = 0;
    target.max = 10;
    target.value = 1;
    const tint = node(brushTools, "input");
    tint.type = "color";
    tint.title = "Ground color";
    tint.value = "#d69552";
    const snap = node(tools, "label", "Snap");
    const snapping = node(snap, "input");
    snapping.type = "checkbox";
    snapping.checked = !road;
    button(tools, "Frame", () => {
      focus();
      view("Scene");
    });
    button(tools, "Home", () => {
      yaw = -0.48;
      pitch = 0.56;
      focusX = 0;
      focusZ = road ? 12 : 3;
      range = road ? 34 : 15;
      view("Scene");
    });
    const help = node(mid, "div", "", "level-hint");
    function toolChanged() {
      tool = picker.value;
      brushTools.hidden = operations.indexOf(tool) < 6;
      target.hidden = tool !== "Flatten";
      tint.hidden = tool !== "Paint";
      help.textContent =
        tool === "Place"
          ? "Click to place the type selected in Hierarchy."
          : !brushTools.hidden
            ? road
              ? "Click a control point to set its elevation."
              : "Drag over the ground. Each brush stroke is one undo step."
            : "Drag to transform · Right drag to orbit · Shift drag to pan · Wheel to zoom";
    }
    picker.onchange = toolChanged;
    toolChanged();
    const output = node(mid, "pre", "", "level-output");
    output.setAttribute("role", "status");
    const side = node(grid, "section", "", "level-side");
    const info = node(side, "div", "", "level-inspector");
    const mini = node(side, "canvas");
    mini.width = 440;
    mini.height = 256;
    mini.title = "Click to navigate · Open Map to edit";
    const settings = node(side, "div", "", "level-settings");
    node(settings, "h3", road ? "Circuit" : "Island");
    if (road) {
      const course = node(settings, "select");
      course.title = "Circuit";
      Slipstream.courses.forEach(
        (v, i) => (node(course, "option", v).value = i + 1),
      );
      course.value = doc.seed;
      course.onchange = () => open("race", +course.value, go);
    } else {
      const line = node(settings, "div", "", "level-line");
      const seed = node(line, "input");
      seed.type = "number";
      seed.title = "World seed";
      seed.value = doc.seed;
      seed.min = 1;
      seed.max = 9999;
      button(line, "Open seed", () =>
        open("vale", clamp(Math.trunc(+seed.value), 1, 9999), go),
      );
    }
    button(settings, "Reset level", () => {
      remember();
      replace(Levels.fresh(doc.game, doc.seed));
      report("Original restored. Undo to recover your edits.");
    });
    function report(text, error = false) {
      output.textContent = text;
      output.classList.toggle("error", error);
    }
    function guard(fn) {
      try {
        fn();
      } catch (e) {
        report(e.message, true);
      }
    }
    function activeActor() {
      return (
        doc.objects.find((o) => o.id === selected) ||
        doc.points.find((o) => o.id === selected)
      );
    }
    function remember() {
      slot.undo.push({ doc: structuredClone(doc), selected });
      slot.redo.length = 0;
      if (slot.undo.length > 36) slot.undo.shift();
    }
    function history(from, to) {
      if (!from.length || frame) return;
      to.push({ doc, selected });
      const entry = from.pop();
      selected = entry.selected;
      replace(entry.doc);
    }
    function persist() {
      clearTimeout(delay);
      guard(() => {
        localStorage["draft/" + key] = JSON.stringify(doc);
      });
    }
    function commit() {
      slot.doc = doc;
      undo.disabled = !slot.undo.length;
      redo.disabled = !slot.redo.length;
      clearTimeout(delay);
      delay = setTimeout(persist, 350);
    }
    function replace(next) {
      doc = next;
      title.value = doc.name;
      code.value = doc.source;
      if (!activeActor()) selected = doc.objects[0].id;
      commit();
      refresh();
    }
    function install(next) {
      Levels.validate(next);
      stop();
      persist();
      const id = next.game + ":" + next.seed;
      if (id === key) {
        remember();
        replace(next);
        view("Scene");
        report("Opened " + doc.name);
        return;
      }
      const old = drafts.get(id);
      drafts.set(id, {
        doc: next,
        undo: old ? [{ doc: old.doc, selected: 1 }] : [],
        redo: [],
      });
      active = id;
      go("editor");
    }
    function view(k) {
      if (frame) return;
      mode = k;
      sourceTools.hidden = k !== "Code";
      canvas.hidden = k === "Code";
      code.hidden = !canvas.hidden;
      tools.hidden = canvas.hidden;
      for (const a in modes) modes[a].classList.toggle("selected", a === k);
      toolChanged();
      if (k === "Code")
        help.textContent =
          "Editable game factory · Play runs your code in a separate frame. The design view uses the built-in renderer.";
      if (k === "Map" && brushTools.hidden)
        help.textContent = road
          ? "Drag a numbered bend to reshape the circuit. Click the road to frame a section."
          : "Drag actors or paint the island. Click empty land to center the Scene view.";
      draw();
    }
    function tree() {
      list.replaceChildren();
      const filter = search.value.toLowerCase();
      const all = [...doc.points, ...doc.objects],
        groups = new Map();
      head.textContent = "Hierarchy   ·   " + all.length;
      for (const a of all) {
        if (![a.kind, a.name].join(" ").toLowerCase().includes(filter))
          continue;
        if (!groups.has(a.kind)) groups.set(a.kind, []);
        groups.get(a.kind).push(a);
      }
      for (const [kind, items] of groups) {
        const group = node(list, "details");
        group.open =
          !!filter || items.some((o) => o.id === selected) || items.length <= 7;
        node(group, "summary", kind + "   " + items.length);
        function populate() {
          if (group.children.length > 1) return;
          for (const o of items) {
            const b = button(group, o.name, () => select(o.id, true));
            b.title = o.name;
            b.setAttribute("aria-label", o.name);
            if (o.id === selected) b.className = "selected";
            if (!o.visible && o.kind !== "Road") b.classList.add("muted");
          }
        }
        group.ontoggle = () => {
          if (group.open) populate();
        };
        if (group.open) populate();
      }
      const b = list.querySelector(".selected");
      if (b) {
        const delta =
          b.getBoundingClientRect().top - list.getBoundingClientRect().top;
        if (delta < 0 || delta > list.clientHeight - 32)
          list.scrollTop += delta - 80;
      }
    }
    function focus() {
      const o = activeActor();
      if (!o) return;
      if (o.kind === "Road") {
        focusX = 0;
        focusZ = ((o.id - 5000) * L) / 32;
      } else {
        focusX = o.x;
        focusZ = o.z;
      }
    }
    function select(id, frameIt = false) {
      selected = id;
      if (frameIt) focus();
      refresh();
    }
    function add(kind, x, z, copy) {
      if (doc.objects.length >= 3500)
        return report("Object limit reached", true);
      let id = 1;
      const ids = new Set(doc.objects.map((o) => o.id));
      while (ids.has(id)) id++;
      remember();
      const obj = copy
        ? { ...copy, id, name: copy.name.slice(0, 70) + " copy" }
        : Levels.entity(kind, id, x, z);
      constrain(obj, x, z);
      doc.objects.push(obj);
      search.value = "";
      commit();
      select(id, true);
    }
    function erase() {
      const o = activeActor();
      if (!o || ["Start", "Road"].includes(o.kind)) return;
      remember();
      doc.objects = doc.objects.filter((a) => a !== o);
      selected = doc.objects[0].id;
      commit();
      refresh();
    }
    function constrain(o, x, z) {
      const unit = snapping.checked ? Math.round : round;
      if (o.kind === "Road") {
        o.x = clamp(unit(x), -820, 820);
        o.z = clamp(unit(z), -820, 820);
        return;
      }
      o.x = clamp(unit(x), road ? -90 : -24, road ? 90 : 24);
      o.z = clamp(unit(z), road ? 0 : -24, road ? L - 0.01 : 24);
      if (o.kind === "Start" && road) o.z = 0;
      if (road && ["Start", "Rival"].includes(o.kind)) o.x = clamp(o.x, -6, 6);
    }
    function inspect() {
      info.replaceChildren();
      node(info, "h3", "Details");
      const o = activeActor();
      if (!o) return;
      const knot = o.kind === "Road",
        start = o.kind === "Start",
        driver = o.kind === "Rival",
        objective = ["Crystal", "Beacon"].includes(o.kind);
      const name = node(info, "input");
      name.title = "Object name";
      name.value = o.name;
      name.maxLength = 80;
      name.onchange = () => {
        remember();
        o.name = name.value.trim() || o.name;
        commit();
        tree();
      };
      const group = node(info, "div", "", "property-grid");
      function number(label, k, lo, hi, step = 0.1, record = o) {
        const l = node(group, "label", label);
        const input = node(l, "input");
        input.type = "number";
        input.title = label;
        input.step = step;
        input.min = lo;
        input.max = hi;
        input.value = round(record[k]);
        input.onchange = () => {
          remember();
          record[k] = clamp(
            step === 1 ? Math.round(+input.value) : round(+input.value),
            lo,
            hi,
          );
          input.value = record[k];
          commit();
          draw();
        };
      }
      if (knot) {
        number("Map X", "x", -820, 820);
        number("Map Z", "z", -820, 820);
        number("Elevation", "y", -16, 16);
        number("Road width ×", "width", 0.75, 2, 0.05);
        number("Left bank", "left", -32, 32);
        number("Right bank", "right", -32, 32);
      } else {
        const edge = road ? (start || driver ? 6 : 90) : 24;
        number(road ? "Lane offset" : "Position X", "x", -edge, edge);
        if (!road || !start)
          number(
            road ? "Distance" : "Position Z",
            "z",
            road ? 0 : -24,
            road ? L - 0.01 : 24,
          );
        if (driver) number("Pace", "pace", 1, 100);
        if (start && road) number("Laps", "laps", 1, 12, 1, doc);
        if (!road && start) number("Heading", "yaw", -360, 360, 1);
        if (!driver && !start && !objective) {
          if (o.kind !== "Boost") {
            number("Lift", "y", -25, 60);
            number("Rotation", "yaw", -360, 360, 1);
          }
          number("Width", "w", 0.05, 100);
          if (o.kind !== "Boost") number("Height", "h", 0.05, 100);
          number("Depth", "d", 0.05, 100);
        }
      }
      if (!(start && !road)) {
        const l = node(
          info,
          "label",
          knot ? "Verge" : "Material",
          "check-line",
        );
        const color = node(l, "input");
        color.type = "color";
        color.value = o.color;
        color.onchange = () => {
          remember();
          o.color = color.value;
          commit();
          draw();
        };
      }
      function check(text, k) {
        const l = node(info, "label", text, "check-line"),
          v = node(l, "input");
        v.type = "checkbox";
        v.checked = o[k];
        v.onchange = () => {
          remember();
          o[k] = v.checked;
          commit();
          tree();
          draw();
        };
      }
      if (!knot && !start) {
        check("Visible", "visible");
        if (o.kind === "Beacon") check("Roaming wisp", "wisp");
        if (!driver && !objective && o.kind !== "Boost")
          check(road ? "Slows vehicles" : "Blocks movement", "solid");
        const row = node(info, "div", "", "level-line");
        button(row, "Duplicate", () => add(o.kind, o.x + 1, o.z, o));
        button(row, "Delete", erase);
      }
    }
    function refresh() {
      tree();
      inspect();
      draw();
    }
    function projectMap(c, small) {
      const W = c.canvas.width,
        H = c.canvas.height,
        pad = small ? 9 : 35;
      const radius = road
        ? Math.max(
            500,
            ...doc.points.map((a) => Math.max(Math.abs(a.x), Math.abs(a.z))),
          )
        : 24.5;
      const scale = (H - 2 * pad) / (2 * radius);
      const pos = (x, z) => [W / 2 + x * scale, H / 2 - z * scale];
      const inverse = (x, y) => [(x - W / 2) / scale, (H / 2 - y) / scale];
      if (!small) hot = [];
      c.fillStyle = "#11191e";
      c.fillRect(0, 0, W, H);
      c.lineWidth = 1;
      c.strokeStyle = "#213038";
      c.beginPath();
      for (let x = (W / 2) % 32; x < W; x += 32) {
        c.moveTo(x, 0);
        c.lineTo(x, H);
      }
      for (let y = (H / 2) % 32; y < H; y += 32) {
        c.moveTo(0, y);
        c.lineTo(W, y);
      }
      c.stroke();
      const dot = (x, y, r, color) => {
        c.fillStyle = color;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
      };
      const label = (x, y, text, color = "#b5c7ce") => {
        c.font = "bold 14px monospace";
        c.fillStyle = color;
        c.textAlign = "left";
        c.fillText(text, x, y);
      };
      if (road) {
        c.beginPath();
        for (let j = 0; j <= 384; j++) {
          const [x, , z] = game.track(state, (j * L) / 384).at(0);
          c.lineTo(...pos(x, z));
        }
        for (const [w, col] of [
          [small ? 7 : 15, "#070d12"],
          [small ? 4 : 10, "#516568"],
          [1, "#bccd9f"],
        ]) {
          c.strokeStyle = col;
          c.lineWidth = w;
          c.stroke();
        }
      } else {
        const palette = [
          "#d7bd81",
          "#91ba62",
          "#71a464",
          "#549474",
          "#44857c",
          "#357076",
          "#495f72",
          "#645875",
          "#796582",
          "#938499",
          "#b2b4c3",
        ];
        for (let x = -24; x <= 24; x++)
          for (let z = -24; z <= 24; z++) {
            const h = game.tile(state, x, z),
              p = pos(x - 0.5, z + 0.5),
              paint = doc.paint[x + "," + z];
            c.fillStyle =
              h < 0
                ? "#225374"
                : paint !== undefined
                  ? "#" + paint.toString(16).padStart(6, "0")
                  : palette[h];
            c.fillRect(...p, scale + 0.35, scale + 0.35);
            if (!small) {
              c.fillStyle = "#0c243428";
              c.fillRect(...p, scale, 0.65);
            }
          }
      }
      const mark = (o, x, z) => {
        const [a, b] = pos(x, z),
          sel = o.id === selected;
        const primary = ["Start", "Beacon", "Road", "Rival", "Boost"].includes(
          o.kind,
        );
        if (!sel && small && !primary && o.kind !== "Crystal") return;
        const r = small
          ? primary
            ? 3
            : 1.6
          : primary
            ? 7
            : o.kind === "Crystal"
              ? 4
              : 2.5;
        if (sel) dot(a, b, r + 5, "#f3ffe4");
        if (primary || sel) dot(a, b, r + 1.6, "#122028");
        dot(a, b, r, o.kind === "Road" ? "#d7fa84" : o.color);
        if (!small) {
          hot.push({ x: a, y: b, id: o.id });
          if (o.kind === "Road") label(a + 9, b - 7, String(o.id - 5000));
        }
      };
      for (const o of doc.objects) {
        if (!o.visible || o.id === selected) continue;
        if (road) {
          const [x, , z] = game.track(state, o.z).at(o.x);
          mark(o, x, z);
        } else mark(o, o.x, o.z);
      }
      if (road) for (const o of doc.points) mark(o, o.x, o.z);
      const o = activeActor();
      if (o && o.kind !== "Road") {
        if (road) {
          const [x, , z] = game.track(state, o.z).at(o.x);
          mark(o, x, z);
        } else mark(o, o.x, o.z);
      }
      if (small) {
        const [x, , z] = road
          ? game.track(state, focusZ).at(focusX)
          : [focusX, 0, focusZ];
        const [u, v] = pos(x, z);
        c.strokeStyle = "#fff";
        c.lineWidth = 2;
        c.strokeRect(u - 9, v - 9, 18, 18);
      } else {
        label(
          25,
          34,
          road ? "CIRCUIT   /   " + L + " m" : "ISLAND   /   49 × 49",
        );
        label(
          25,
          59,
          road ? "32 control points" : "Seed " + doc.seed,
          "#86a0ac",
        );
        label(W - 67, 39, "N ↑");
        label(25, H - 24, activeActor()?.name || "", "#d7fa84");
      }
      return inverse;
    }
    function nearest(x, z) {
      let at = 0,
        best = Infinity,
        offset = 0;
      function probe(d) {
        const b = game.track(state, d),
          [p, , q] = b.at(0);
        const r = (x - p) ** 2 + (z - q) ** 2;
        if (r < best) {
          best = r;
          at = d;
          offset =
            ((x - p) * Math.cos(b.yaw) - (z - q) * Math.sin(b.yaw)) / b.width;
        }
      }
      for (let d = 0; d < L; d += 8) probe(d);
      const mid = at;
      for (let d = mid - 9; d <= mid + 9; d += 0.25) probe(d);
      return [clamp(offset, -90, 90), (at + L) % L];
    }
    function draw() {
      game = Levels.factory(doc.game)(RoloEngine, doc);
      state = game.init(doc.seed);
      mini.inverse = projectMap(mini.getContext("2d"), true);
      if (mode === "Code") {
        counter.textContent = doc.source.split("\n").length + " lines";
        return;
      }
      if (mode === "Map") {
        canvas.inverse = projectMap(ctx, false);
        counter.textContent = doc.objects.length + " actors";
        return;
      }
      const section = road ? game.track(state, focusZ) : null;
      const [x, y, z] = road
        ? section.at(focusX)
        : [focusX, game.tile(state, focusX, focusZ) * 0.45, focusZ];
      const heading = yaw + (section?.yaw || 0),
        r = range * Math.cos(pitch);
      camera = {
        x: x - r * Math.sin(heading),
        y: y + range * Math.sin(pitch),
        z: z - r * Math.cos(heading),
        yaw: heading,
        pitch,
        fov: 460,
        fog: road ? 320 : Math.max(48, range * 3),
      };
      renderer = game.draw(ctx, state, 0, false, false, {
        camera,
        x: focusX,
        z: focusZ,
        range,
        distance: focusZ,
      });
      counter.textContent =
        renderer.triangles.toLocaleString("en-US") + " tris";
      const a = activeActor();
      if (a) {
        let point;
        if (road) {
          const b = game.track(
            state,
            a.kind === "Road" ? ((a.id - 5000) * L) / 32 : a.z,
          );
          point = b.at(
            a.kind === "Road" ? 0 : a.x,
            (a.kind === "Road" ? 0 : a.y + b.verge(a.x)) + 0.45,
          );
        } else
          point = [a.x, game.tile(state, a.x, a.z) * 0.45 + 0.35 + a.y, a.z];
        const dx = point[0] - camera.x,
          dz = point[2] - camera.z,
          dy = point[1] - camera.y;
        const deep = dx * Math.sin(heading) + dz * Math.cos(heading),
          depth = deep * Math.cos(pitch) - dy * Math.sin(pitch);
        const k = (460 * 4) / 3 / depth,
          u = 480 + k * (dx * Math.cos(heading) - dz * Math.sin(heading)),
          v = 270 - k * (deep * Math.sin(pitch) + dy * Math.cos(pitch));
        if (depth > 0 && u > 0 && u < 960 && v > 0 && v < 540) {
          ctx.beginPath();
          ctx.arc(u, v, 15, 0, 2 * Math.PI);
          ctx.strokeStyle = "#151b21";
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.strokeStyle = "#d5fa87";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.font = "bold 14px sans-serif";
          ctx.textAlign = "center";
          const w = ctx.measureText(a.name).width + 18;
          ctx.fillStyle = "#12191fe8";
          ctx.fillRect(u - w / 2, v - 49, w, 24);
          ctx.fillStyle = "#edffcd";
          ctx.fillText(a.name, u, v - 32);
        }
      }
    }
    const coords = (el, e) => {
      const b = el.getBoundingClientRect();
      return [
        ((e.clientX - b.left) * el.width) / b.width,
        ((e.clientY - b.top) * el.height) / b.height,
      ];
    };
    mini.onclick = (e) => {
      if (frame) return;
      const p = mini.inverse(...coords(mini, e));
      [focusX, focusZ] = road ? nearest(...p) : p.map((a) => clamp(a, -24, 24));
      view("Scene");
    };
    function locate(e) {
      const [x, y] = coords(canvas, e);
      if (mode === "Map") {
        const p = canvas.inverse(x, y);
        let id = 0,
          best = 100;
        for (const a of hot) {
          const dist =
            ((x - a.x) ** 2 + (y - a.y) ** 2) * (a.id >= 5000 ? 0.4 : 1);
          if (dist < best) {
            id = a.id;
            best = dist;
          }
        }
        const [u, v] = road ? nearest(...p) : p;
        return { x, y, id, u, v, p };
      }
      const id = renderer.pick(x / 960, y / 540);
      const tile = id >= 10000;
      const p = ground(x, y, road ? game.track(state, focusZ).at(0)[1] : 0);
      const [u, v] = tile
        ? [Math.floor((id - 10000) / 49) - 24, ((id - 10000) % 49) - 24]
        : road
          ? nearest(...p)
          : p;
      return { x, y, id: tile ? 0 : id, u, v, p };
    }
    function ground(x, y, h) {
      const q = ((270 - y) * 0.75) / 460,
        r = ((x - 480) * 0.75) / 460;
      const t =
          (camera.y - h) /
          Math.max(0.045, Math.sin(pitch) - q * Math.cos(pitch)),
        d = t * (Math.cos(pitch) + q * Math.sin(pitch));
      return [
        camera.x + d * Math.sin(camera.yaw) + r * t * Math.cos(camera.yaw),
        camera.z + d * Math.cos(camera.yaw) - r * t * Math.sin(camera.yaw),
      ];
    }
    function applyBrush(loc) {
      if (road) {
        const a =
          doc.points.find((o) => o.id === loc.id) ||
          doc.points[Math.round((loc.v * 32) / L) % 32];
        if (a) {
          a.y = clamp(+size.value, -16, 16);
          selected = a.id;
        }
      } else {
        Levels.brush(
          doc,
          Math.round(loc.u),
          Math.round(loc.v),
          clamp(Math.round(+size.value), 0, 6),
          tool,
          tool === "Paint" ? tint.value : Math.round(+target.value),
          stroke,
        );
      }
      draw();
    }
    canvas.onwheel = (e) => {
      if (mode !== "Scene") return;
      e.preventDefault();
      range = clamp(range * Math.exp(e.deltaY * 0.001), 4, road ? 124 : 72);
      draw();
    };
    canvas.oncontextmenu = (e) => e.preventDefault();
    canvas.onpointerdown = (e) => {
      const loc = locate(e);
      let op =
        e.button === 2 ? "Orbit" : e.shiftKey || e.button === 1 ? "Pan" : tool;
      if (op === "Place") return add(type.value, loc.u, loc.v);
      if (operations.indexOf(op) >= 6) {
        remember();
        stroke = new Set();
        drag = { op: "brush" };
        canvas.setPointerCapture(e.pointerId);
        applyBrush(loc);
        return;
      }
      if (op !== "Orbit" && op !== "Pan") {
        if (loc.id) select(loc.id);
        else if (mode === "Map") {
          focusX = clamp(loc.u, road ? -90 : -24, road ? 90 : 24);
          focusZ = clamp(loc.v, road ? 0 : -24, road ? L : 24);
          draw();
          return;
        } else op = "Orbit";
      }
      const o = activeActor();
      if (mode === "Map" && ["Orbit", "Pan"].includes(op)) return;
      drag = {
        op,
        loc,
        o: { ...o },
        cameraYaw: camera?.yaw,
        yaw,
        pitch,
        focusX,
        focusZ,
      };
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove = (e) => {
      if (!drag) return;
      const [x, y] = coords(canvas, e);
      if (drag.op === "brush") return applyBrush(locate(e));
      const dx = x - drag.loc.x,
        dy = y - drag.loc.y;
      if (Math.hypot(dx, dy) < 2 && !drag.moved) return;
      if (drag.op === "Orbit") {
        yaw = drag.yaw + dx * 0.008;
        pitch = clamp(drag.pitch + dy * 0.006, 0.08, 1.53);
      } else if (drag.op === "Pan") {
        focusX = clamp(
          drag.focusX -
            (range * (dx * Math.cos(yaw) - dy * Math.sin(yaw))) / 600,
          road ? -90 : -24,
          road ? 90 : 24,
        );
        const a =
          drag.focusZ +
          (range * (dy * Math.cos(yaw) + dx * Math.sin(yaw))) / 600;
        focusZ = road ? (a + L) % L : clamp(a, -24, 24);
      } else {
        if (!drag.moved) {
          remember();
          drag.moved = true;
        }
        const o = activeActor();
        if (drag.op === "Rotate" && "yaw" in o) o.yaw = round(drag.o.yaw + dx);
        else if (drag.op === "Scale") {
          if (o.kind === "Road")
            o.width = clamp(
              round(drag.o.width * Math.exp(dx * 0.006)),
              0.75,
              2,
            );
          else
            for (const k of ["w", "h", "d"])
              o[k] = clamp(round(drag.o[k] * Math.exp(dx * 0.006)), 0.05, 100);
        } else if (mode === "Map") {
          const p = canvas.inverse(x, y);
          if (road && o.kind !== "Road") constrain(o, ...nearest(...p));
          else constrain(o, ...p);
        } else {
          const a = o.kind === "Road" ? drag.cameraYaw : yaw;
          const step = range / 613;
          constrain(
            o,
            drag.o.x +
              step * (dx * Math.cos(a) - (dy * Math.sin(a)) / Math.sin(pitch)),
            drag.o.z -
              step * (dx * Math.sin(a) + (dy * Math.cos(a)) / Math.sin(pitch)),
          );
        }
        inspect();
      }
      draw();
    };
    canvas.onlostpointercapture = () => {
      if (drag?.op === "brush" || drag?.moved) {
        commit();
        tree();
        inspect();
      }
      drag = null;
      stroke = null;
    };
    function control(value) {
      frame?.contentWindow.postMessage({ control: value }, "*");
      frame?.focus();
    }
    function stop() {
      frame?.remove();
      frame = null;
      outliner.inert = false;
      side.inert = false;
      for (const el of bar.children) el.disabled = false;
      actions.inert = false;
      play.textContent = "▶  Play";
      step.hidden = pause.hidden = true;
      view(mode);
      commit();
    }
    function run() {
      guard(() => {
        const js = Levels.source(doc);
        report("Starting " + doc.name);
        frame = document.createElement("iframe");
        frame.title = "Play level";
        frame.setAttribute("sandbox", "allow-scripts");
        frame.src = "runner.html";
        frame.payload = js;
        sourceTools.hidden = true;
        canvas.hidden = code.hidden = tools.hidden = true;
        area.append(frame);
        play.textContent = "■  Stop";
        pause.hidden = step.hidden = false;
        pause.textContent = "Pause";
        outliner.inert = true;
        side.inert = true;
        actions.inert = true;
        for (const el of bar.children)
          el.disabled = ![pause, play, step].includes(el);
        help.textContent = (road ? Slipstream : LanternVale).controls;
      });
    }
    window.addEventListener(
      "message",
      (e) => {
        if (!frame || e.source !== frame.contentWindow) return;
        if (e.data === "ready") {
          frame.contentWindow.postMessage(
            {
              engine: engineSource(),
              files: { HTML: gameHTML, CSS: gameStyle, JS: frame.payload },
            },
            "*",
          );
          frame.focus();
        } else if (typeof e.data?.line === "string") {
          const msg = e.data.line;
          report(msg.slice(0, 1200), /error/i.test(msg));
        } else if (Number.isFinite(e.data?.tick)) {
          counter.textContent = "Tick " + e.data.tick;
          pause.textContent = e.data.paused ? "Resume" : "Pause";
        }
      },
      { signal },
    );
    window.addEventListener(
      "keydown",
      (e) => {
        if (
          mode === "Code" &&
          !frame &&
          (e.ctrlKey || e.metaKey) &&
          e.code === "KeyF"
        ) {
          e.preventDefault();
          query.focus();
          query.select();
          return;
        }
        if (frame || e.target.matches("input, textarea, select")) return;
        if (e.ctrlKey || e.metaKey) {
          if (e.code === "KeyZ") {
            e.preventDefault();
            e.shiftKey ? redo.click() : undo.click();
          }
          if (e.code === "KeyS") {
            e.preventDefault();
            save.click();
          }
          if (e.code === "KeyD") {
            e.preventDefault();
            const o = activeActor();
            if (!["Road", "Start"].includes(o.kind))
              add(o.kind, o.x + 1, o.z, o);
          }
        } else if (e.key === "Delete" || e.key === "Backspace") erase();
        else if (e.key === "f") {
          focus();
          view("Scene");
        }
      },
      { signal },
    );
    window.addEventListener("pagehide", persist, { signal });
    signal.addEventListener("abort", () => {
      persist();
      frame?.remove();
    });
    commit();
    tree();
    inspect();
    view("Scene");
    report(
      road
        ? "Map edits the racing line. Select a bend to change elevation, width or verge color."
        : "Choose Raise, Lower or Paint from Move to shape the island. Water returns the player to camp.",
    );
  }
  function openSaved(k, go) {
    const doc = Levels.validate(JSON.parse(localStorage[k]));
    const id = doc.game + ":" + doc.seed;
    const previous = drafts.get(id);
    drafts.set(id, {
      doc,
      undo: previous ? [{ doc: previous.doc, selected: 1 }] : [],
      redo: [],
    });
    active = id;
    go("editor");
  }
  return { open, mount, openSaved };
})();
