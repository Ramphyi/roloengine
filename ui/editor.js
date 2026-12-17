"use strict";
function engineSource() {
  return (
    "const RoloEngine=(" +
    makeRoloEngine.toString() +
    ")();const Rolo3D=(" +
    makeRolo3D.toString() +
    ")();const World=(" +
    makeWorld.toString() +
    ")(" +
    makeCoast.toString() +
    ");"
  );
}
function gameSource(doc) {
  return (
    "const project=" +
    JSON.stringify(doc) +
    ";\n" +
    doc.script +
    "\nWorld.play(project,update);"
  );
}
function downloadFile(name, body, type) {
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(new Blob([body], { type }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}
const gameHTML = '<canvas width="960" height="540" tabindex="0"></canvas>';
const gameStyle =
  "body{margin:0;background:#0a0c12;display:grid;place-items:center;height:100vh;overflow:hidden}canvas{width:100%;max-height:100vh;object-fit:contain;outline:none}";
function buildGame(doc) {
  const code = engineSource() + gameSource({ ...doc, showIntro: true });
  return standalone(code).replace(
    "<title>Rolo game</title>",
    () =>
      "<title>" +
      doc.name.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
      "</title>",
  );
}
function standalone(code, html = gameHTML, css = gameStyle) {
  const inside =
    "<meta charset=utf-8><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';base-uri 'none'\"><style>" +
    css +
    "</style>" +
    html +
    "<script>" +
    code.replace(/<\/script/gi, "<\\/script") +
    "</script>";
  return (
    '<!doctype html><meta charset=utf-8><title>Rolo game</title><style>body{margin:0;background:#080b12}iframe{width:100%;height:100vh;border:0;display:block}</style><iframe title="Game" sandbox="allow-scripts" srcdoc="' +
    inside
      .replaceAll("&", "&amp;")
      .replaceAll('"', "&quot;")
      .replaceAll("<", "&lt;") +
    '"></iframe>'
  );
}
let currentDraft,
  startCreation = false;
function editor(root, signal) {
  root.classList.add("forge");
  if (!currentDraft)
    try {
      currentDraft = World.validate(JSON.parse(localStorage["draft/world-v5"]));
    } catch {}
  let doc = currentDraft || World.breakwater(),
    selected = doc.objects[0]?.id,
    undo = [],
    redo = [],
    yaw = -0.33,
    pitch = 0.45,
    distance = 18,
    center = [0, 0, 3],
    render,
    drag,
    frame;
  let selection = new Set(selected ? [selected] : []),
    handles = [],
    showGrid = !doc.terrain,
    persistTimer;
  let baseline = JSON.stringify(doc),
    dirty = false;
  const members = () => doc.objects.filter((o) => selection.has(o.id));
  const selectOnly = (id) => {
    selected = id;
    selection = new Set(id ? [id] : []);
  };
  function persist() {
    clearTimeout(persistTimer);
    try {
      const data = JSON.stringify(doc),
        key = "recovery/" + doc.name;
      localStorage["draft/world-v5"] = data;
      if (localStorage["scene/" + doc.name] === data)
        localStorage.removeItem(key);
      else if (data !== baseline) localStorage[key] = data;
      else if (localStorage[key] && localStorage[key] !== baseline && dirty)
        localStorage.removeItem(key);
      dirty = false;
    } catch {
      log("Draft storage full. Export JSON to keep changes.");
    }
  }
  const bar = node(root, "div", "", "ed-bar");
  const name = node(bar, "input");
  name.title = "Project name";
  name.maxLength = 80;
  name.value = doc.name;
  name.onchange = () => {
    remember();
    doc.name = name.value.trim() || "Untitled";
    name.value = doc.name;
    syncTitle();
  };
  const play = button(bar, "▶  Play", run);
  play.className = "primary";
  const pause = button(bar, "Pause", () =>
    frame?.contentWindow.postMessage({ control: "pause" }, "*"),
  );
  const step = button(bar, "Step", () =>
    frame?.contentWindow.postMessage({ control: "step" }, "*"),
  );
  pause.hidden = step.hidden = true;
  const back = button(bar, "Undo", () => history(undo, redo));
  const forward = button(bar, "Redo", () => history(redo, undo));
  const vault = node(bar, "select");
  vault.title = "Saved projects";
  function list() {
    vault.replaceChildren();
    node(vault, "option", "Open project…").value = "";
    if (localStorage["draft/world"])
      node(vault, "option", "Previous editor draft").value = "draft/world";
    node(vault, "option", "New · Breakwater").value = "coast";
    node(vault, "option", "New · Sky Steps").value = "new";
    node(vault, "option", "New · Empty scene").value = "empty";
    for (const k of Object.keys(localStorage).filter((k) =>
      k.startsWith("recovery/"),
    ))
      node(vault, "option", "Draft · " + k.slice(9)).value = k;
    for (const k of Object.keys(localStorage).filter((k) =>
      k.startsWith("scene/"),
    ))
      node(vault, "option", k.slice(6)).value = k;
  }
  list();
  vault.onpointerdown = () => {
    persist();
    list();
  };
  window.addEventListener("pagehide", persist, { signal });
  vault.onchange = () =>
    guard(() => {
      const k = vault.value;
      vault.value = "";
      if (!k) return;
      const next =
        k === "coast"
          ? World.breakwater()
          : k === "new" || k === "empty"
            ? World.fresh()
            : World.validate(JSON.parse(localStorage[k]));
      if (k === "empty") {
        next.objects = [];
        next.name = "Untitled";
        next.script =
          "function update(world, keys, dt) {\n  // Add your scene logic here.\n}";
      }
      load(next);
    });
  const saveButton = button(bar, "Save", () =>
    guard(() => {
      World.validate(doc);
      baseline = JSON.stringify(doc);
      localStorage["scene/" + doc.name] = baseline;
      persist();
      list();
      log("Saved locally · " + doc.name);
    }),
  );
  button(bar, "Export JSON", () =>
    guard(() =>
      downloadFile(
        doc.name + ".json",
        JSON.stringify(World.validate(doc)),
        "application/json",
      ),
    ),
  );
  const picker = node(bar, "input");
  picker.type = "file";
  picker.accept = ".json";
  picker.hidden = true;
  picker.onchange = async () => {
    const f = picker.files[0];
    picker.value = "";
    if (!f) return;
    if (f.size > 4000000) return log("Project is larger than 4 MB");
    try {
      load(World.validate(JSON.parse(await f.text())));
      log("Review imported scripts before Play or Build.");
    } catch (e) {
      log(e.message);
    }
  };
  button(bar, "Import", () => picker.click());
  function field(parent, label, value, type = "text") {
    const row = node(parent, "label", label);
    const el = node(row, "input");
    el.type = type;
    el.value = value;
    el.title = label;
    return el;
  }
  function options(parent, label, choices) {
    const row = node(parent, "label", label);
    const el = node(row, "select");
    el.title = label;
    for (const [id, title] of choices) node(el, "option", title).value = id;
    return el;
  }
  function modal(title) {
    const box = node(root, "dialog", "", "project-dialog");
    const head = node(box, "header");
    node(head, "h2", title);
    button(head, "Close", () => box.close());
    box.onclose = () => box.remove();
    return box;
  }
  function newGame() {
    const box = modal("New game");
    const group = node(box, "div", "", "project-form");
    const props = node(group, "div", "", "project-fields");
    const title = field(props, "Game title", "Island Run");
    title.maxLength = 80;
    const template = options(props, "Starting point", [
      ["island", "Island Run · Generated terrain"],
      ["coast", "Breakwater · Lighthouse quest"],
      ["sky", "Sky Steps · Platformer"],
      ["blank", "Empty scene · Custom script"],
    ]);
    const setup = node(props, "div", "", "project-fields");
    const biome = options(setup, "Landscape", [
      ["Meadow", "Meadow"],
      ["Highlands", "Highlands"],
      ["Dunes", "Sand dunes"],
    ]);
    const row = node(setup, "div", "", "seed-row");
    const seed = field(row, "Seed", 37, "number");
    seed.min = 0;
    seed.max = 999999;
    button(row, "Shuffle", () => {
      seed.value = Math.floor(Math.random() * 1000000);
      preview();
    });
    const count = field(setup, "Crystals", 4, "number");
    count.min = 1;
    count.max = 12;
    const info = node(group, "div", "", "project-preview");
    const c = node(info, "canvas");
    c.width = 480;
    c.height = 270;
    const v = c.getContext("2d");
    v.scale(0.5, 0.5);
    const note = node(info, "p");
    const footer = node(box, "footer");
    const state = node(footer, "span");
    let next;
    const create = button(footer, "Create game", () => {
      preview();
      if (!next) return;
      const key = "scene/" + next.name;
      if (localStorage.getItem(key) !== null) {
        state.textContent = "A saved game has that name. Choose a new title.";
        return;
      }
      guard(() => {
        World.validate(next);
        localStorage.setItem(key, JSON.stringify(next));
        list();
        load(next);
        box.close();
        showDock("Assets");
        log("Created " + next.name + " · Select an object or drag in an asset");
      });
    });
    function preview() {
      const k = template.value;
      setup.hidden = k !== "island";
      next = null;
      if (!title.value.trim()) {
        state.textContent = "Give your game a title.";
        return;
      }
      if (
        k === "island" &&
        (!seed.value ||
          !count.value ||
          !seed.checkValidity() ||
          !count.checkValidity())
      ) {
        state.textContent = "Choose a seed from 0 to 999999 and 1–12 crystals.";
        return;
      }
      next =
        k === "island"
          ? World.createIsland(+seed.value, biome.value, +count.value)
          : k === "coast"
            ? World.breakwater()
            : World.fresh();
      if (k === "blank") {
        next.objects = [];
        next.script =
          "function update(world, keys, dt) {\n  // Add your rules here.\n}";
      }
      next.name = title.value.trim();
      const island = !!next.terrain;
      World.view(
        v,
        next.objects,
        island
          ? { x: 9, y: 8.3, z: -18.2, yaw: -0.46, pitch: 0.328 }
          : { x: 5.25, y: 7.8, z: -12.3, yaw: -0.33, pitch: 0.45 },
        0,
        null,
        k === "blank",
        next.terrain,
      );
      state.textContent = "Saved locally as an editable project";
      note.textContent = {
        island:
          "Collect every crystal to win. Sculpt the island, place more pickups and change the win message in Game settings.",
        coast:
          "Recover four sun shards, then walk to the lighthouse to guide the fleet home.",
        sky: "Jump through floating islands to collect four crystals. Change the route with platforms and lifts.",
        blank:
          "Start with a grid and a JavaScript update function. Place a Block and a Player to begin.",
      }[k];
    }
    const names = {
      island: "Island Run",
      coast: "Breakwater",
      sky: "Sky Steps",
      blank: "Untitled",
    };
    template.onchange = () => {
      if (Object.values(names).includes(title.value))
        title.value = names[template.value];
      preview();
    };
    props.oninput = preview;
    create.className = "affirm";
    box.showModal();
    preview();
    title.select();
  }
  const newButton = button(bar, "+ New", newGame);
  bar.insertBefore(newButton, vault);
  function settings() {
    const box = modal("Game settings");
    const fields = node(box, "div", "", "project-fields");
    const speed = field(fields, "Movement speed", doc.settings.speed, "number");
    const jump = field(fields, "Jump speed", doc.settings.jump, "number");
    for (const el of [speed, jump]) {
      el.min = 1;
      el.max = 20;
      el.step = 0.1;
    }
    const objective = field(fields, "Objective", doc.settings.objective);
    objective.maxLength = 26;
    const victory = field(fields, "Victory message", doc.settings.victory);
    victory.maxLength = 42;
    const intro = options(fields, "Export launch", [
      ["yes", "Title screen"],
      ["no", "Start immediately"],
    ]);
    intro.value = doc.settings.intro ? "yes" : "no";
    node(
      fields,
      "p",
      "The update script reads these values from world.settings. Changes apply on the next play or build.",
    );
    const foot = node(box, "footer"),
      msg = node(foot, "span");
    button(foot, "Apply", () => {
      if (
        !speed.value ||
        !jump.value ||
        !speed.checkValidity() ||
        !jump.checkValidity() ||
        !objective.value.trim() ||
        !victory.value.trim()
      ) {
        msg.textContent = "Use speeds between 1 and 20 and fill both messages.";
        return;
      }
      remember();
      doc.settings = {
        speed: +speed.value,
        jump: +jump.value,
        objective: objective.value.trim(),
        victory: victory.value.trim(),
        intro: intro.value === "yes",
      };
      persist();
      box.close();
      log("Game settings updated");
    }).className = "affirm";
    box.showModal();
  }
  const configure = button(bar, "Game settings", settings);
  configure.hidden = !doc.settings;
  function build() {
    const box = modal("Build game");
    const body = node(box, "div", "", "project-fields");
    const name =
      doc.name.replace(/[^\p{L}\p{N} _.-]/gu, "_").slice(0, 80) || "Game";
    node(body, "b", name + ".html");
    node(
      body,
      "p",
      "Open the HTML file directly in a desktop browser. It includes the game, models, terrain and code. Export the project JSON separately to keep editing.",
    );
    const ready = played === JSON.stringify(doc),
      visible = doc.objects.filter((o) => o.visible);
    const checks = [
      [
        ready,
        ready
          ? "This version ran in Play"
          : "This version has not finished a test run",
      ],
      [visible.some((o) => o.kind === "Player"), "Player spawn"],
      [visible.some((o) => o.kind === "Crystal"), "Collectible objects"],
      [
        !doc.terrain ||
          visible.every(
            (o) =>
              !["Player", "Crystal"].includes(o.kind) ||
              World.coast.sample(doc.terrain, o.x, o.z) >
                World.coast.sea + 0.08,
          ),
        "Spawn and collectibles on dry ground",
      ],
    ];
    for (const [ok, text] of checks)
      node(body, "div", (ok ? "✓   " : "!   ") + text, ok ? "pass" : "caution");
    const foot = node(box, "footer");
    button(foot, "Test in editor", () => {
      box.close();
      run();
    });
    button(foot, "Download project", () =>
      downloadFile(name + ".json", JSON.stringify(doc), "application/json"),
    );
    button(foot, "Download HTML", () => {
      downloadFile(name + ".html", buildGame(doc), "text/html");
      box.close();
      log("Built " + name + ".html");
    }).className = "affirm";
    box.showModal();
  }
  let played = "",
    playError = false;
  button(bar, "Build HTML", () =>
    guard(() => {
      World.validate(doc);
      build();
    }),
  );
  const grid = node(root, "div", "", "ed-grid");
  const left = node(grid, "section", "", "ed-pane");
  node(left, "h3", "Outliner").prepend(glyph("scene"));
  const filter = node(left, "input");
  filter.placeholder = "Filter by name or type";
  filter.type = "search";
  filter.oninput = refresh;
  const add = node(left, "div", "", "ed-line");
  const type = node(add, "select");
  type.title = "Object type";
  World.kinds.forEach((k) => node(type, "option", k));
  function insert(items, at) {
    if (at === center && doc.terrain)
      at = [at[0], World.coast.sample(doc.terrain, at[0], at[2]), at[2]];
    if (doc.objects.length + items.length > 256)
      return log("Object limit reached");
    if (
      [...doc.objects, ...items].reduce(
        (n, o) => n + (o.mesh?.triangles?.length || 0),
        0,
      ) > 24000
    )
      return log("Scene exceeds 24,000 imported triangles");
    remember();
    filter.value = "";
    selection.clear();
    for (const src of items) {
      const o = { ...src, id: nextId() };
      if (src.name === src.kind + " " + src.id) o.name = src.kind + " " + o.id;
      for (const [i, k] of ["x", "y", "z"].entries())
        o[k] = RoloEngine.clamp(o[k] - items[0][k] + at[i], -10000, 10000);
      doc.objects.push(o);
      selection.add(o.id);
    }
    selected = [...selection][0];
    refresh();
    reveal();
  }
  function spawn(kind, at = center) {
    insert([World.object(kind, nextId())], at);
  }
  button(add, "+ Add", () => spawn(type.value));
  const total = node(left, "small", "", "count");
  const tree = node(left, "div", "", "ed-tree");
  const middle = node(grid, "div", "", "ed-middle");
  const viewport = node(middle, "div", "", "ed-view");
  const canvas = node(viewport, "canvas");
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext("2d");
  const tools = node(middle, "div", "", "ed-line");
  const transform = node(tools, "select");
  transform.title = "Drag operation";
  for (const k of ["Move", "Rotate", "Scale", "Orbit"])
    node(transform, "option", k);
  transform.hidden = true;
  function setTool(k) {
    if (k === "Terrain" && !doc.terrain) return;
    terrainMode = k === "Terrain";
    brushBar.hidden = !terrainMode;
    ring.hidden = true;
    transform.value = k;
    for (const b of tools.querySelectorAll("[data-mode]"))
      b.classList.toggle("selected", b.dataset.mode === k);
    draw();
  }
  for (const [i, k] of ["Move", "Rotate", "Scale", "Orbit"].entries()) {
    const b = button(
      tools,
      ["✥  Move", "↻  Rotate", "⤢  Scale", "◉  Orbit"][i],
      () => setTool(k),
    );
    b.dataset.mode = k;
    b.title = k + " · " + "WERQ"[i];
  }
  let terrainMode = false;
  const terrain = button(tools, "Terrain", () =>
    setTool(terrainMode ? "Move" : "Terrain"),
  );
  terrain.dataset.mode = "Terrain";
  terrain.title = "Sculpt or paint the ground · T";
  node(transform, "option", "Terrain");
  const ring = node(viewport, "div", "", "brush-ring");
  ring.hidden = true;
  const brushBar = node(viewport, "div", "", "brush-controls");
  brushBar.hidden = true;
  const brushMode = node(brushBar, "select");
  brushMode.title = "Terrain operation";
  for (const name of ["Raise", "Lower", "Level", "Paint"])
    node(brushMode, "option", name);
  const material = node(brushBar, "select");
  material.title = "Terrain material";
  for (const name of ["Grass", "Sand", "Slate", "Moss", "Meadow", "Dune"])
    node(material, "option", name);
  material.hidden = true;
  brushMode.onchange = () => (material.hidden = brushMode.value !== "Paint");
  node(brushBar, "span", "Radius");
  const radius = node(brushBar, "input");
  radius.type = "range";
  radius.min = 0.45;
  radius.max = 3;
  radius.step = 0.05;
  radius.value = 1.45;
  radius.title = "Brush radius";
  const stick = node(brushBar, "input");
  stick.type = "checkbox";
  stick.checked = true;
  stick.id = "stick";
  node(brushBar, "label", "Carry props").htmlFor = "stick";
  button(brushBar, "Done", () => setTool("Move"));
  canvas.onpointerleave = () => (ring.hidden = true);
  const lines = button(tools, "Grid", () => {
    showGrid = !showGrid;
    lines.classList.toggle("selected", showGrid);
    draw();
  });
  lines.classList.toggle("selected", showGrid);
  const snap = node(tools, "input");
  snap.type = "checkbox";
  snap.id = "snap";
  node(tools, "label", "Snap").htmlFor = "snap";
  const focusButton = button(tools, "Frame", () => {
    const o = active();
    if (!o) return;
    const size = o.h * (World.coast.heights[o.kind] || 1);
    center = [o.x, o.y + size * 0.46, o.z];
    distance = Math.max(5, Math.max(o.w, size, o.d) * 1.94);
    draw();
  });
  function resetView() {
    center = [0, 0, 3];
    distance = 18;
    yaw = -0.33;
    pitch = 0.45;
    if (doc.terrain) {
      center = [0, 1.36, 0];
      distance = 21.5;
      pitch = 0.328;
      yaw = -0.46;
    }
    terrain.hidden = !doc.terrain;
    showGrid = !doc.terrain;
    lines.classList.toggle("selected", showGrid);
  }
  button(tools, "Reset view", () => {
    resetView();
    draw();
  });
  resetView();
  middle.prepend(tools);
  const footer = node(middle, "div", "", "view-footer");
  const hint = node(
    footer,
    "span",
    "RMB orbit    ·    MMB pan    ·    Wheel zoom    ·    F focus",
  );
  const status = node(footer, "code");
  const banner = node(viewport, "span", "Perspective   /   Lit", "view-badge");
  const cinema = button(tools, "⛶", () => root.classList.toggle("cinema"));
  cinema.title = "Maximize viewport · Tab";
  const dock = node(root, "section", "", "asset-dock");
  const tabs = node(dock, "div", "", "dock-tabs");
  const shelf = node(dock, "div", "", "asset-shelf");
  const split = node(root, "div", "", "dock-resize");
  split.onpointerdown = (e) => {
    split.setPointerCapture(e.pointerId);
  };
  split.onpointermove = (e) => {
    if (split.hasPointerCapture(e.pointerId))
      root.style.setProperty(
        "--dock",
        RoloEngine.clamp(innerHeight - e.clientY, 100, innerHeight * 0.55) +
          "px",
      );
  };
  root.insertBefore(split, dock);
  const rightDock = node(grid, "div", "", "inspector-wrap");
  const right = node(rightDock, "section", "", "ed-pane");

  const codeRow = node(dock, "div", "", "ed-code");
  const source = node(codeRow, "div"),
    messages = node(codeRow, "div");
  node(source, "h3", "Game script  /  JavaScript");
  const script = node(source, "textarea");
  script.maxLength = 60000;
  script.spellcheck = false;
  script.value = doc.script;
  script.setAttribute("aria-label", "Game script");
  const gutter = node(source, "div", "", "line-count");
  function syncScript() {
    const total = script.value.split("\n").length;
    if (gutter.dataset.lines !== String(total)) {
      gutter.dataset.lines = total;
      gutter.textContent = Array.from({ length: total }, (_, i) => i + 1).join(
        "\n",
      );
    }
    gutter.scrollTop = script.scrollTop;
  }
  script.wrap = "off";
  script.onscroll = syncScript;
  syncScript();
  const codeTools = node(tabs, "div", "", "script-tools");
  const find = node(codeTools, "input");
  find.placeholder = "Find in script";
  find.type = "search";
  function findNext() {
    const s = script.value,
      q = find.value;
    if (!q) return;
    let i = s.indexOf(q, script.selectionEnd);
    if (i === -1) i = s.indexOf(q);
    if (i === -1) return log("No results for " + q);
    script.focus();
    script.setSelectionRange(i, i + q.length);
    script.scrollTop = Math.max(0, (s.slice(0, i).split("\n").length - 3) * 20);
  }
  find.onkeydown = (e) => {
    if (e.key === "Enter") findNext();
  };
  button(codeTools, "Next", findNext);
  const expand = button(codeTools, "Expand", () => {
    const large = root.classList.toggle("edit-large");
    expand.textContent = large ? "Restore" : "Expand";
  });
  const locate = button(codeTools, "Go to error", () => {
    if (!fault) return;
    if (frame) stop();
    showDock("Script");
    const rows = script.value.split("\n");
    const idx =
      rows.slice(0, fault - 1).join("\n").length + (fault > 1 ? 1 : 0);
    script.focus();
    script.setSelectionRange(idx, idx + (rows[fault - 1]?.length || 0));
    script.scrollTop = Math.max(0, (fault - 3) * 20);
  });
  let fault = 0;
  locate.hidden = true;
  script.oninput = () => {
    doc.script = script.value;
    dirty = true;
    syncScript();
    persist();
  };
  script.onkeydown = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
      e.preventDefault();
      find.focus();
      find.select();
    }
    if (e.key === "Tab" || e.key === "Enter") {
      e.preventDefault();
      const before = script.value
        .slice(0, script.selectionStart)
        .split("\n")
        .at(-1);
      const insert =
        e.key === "Tab"
          ? "  "
          : "\n" +
            before.match(/^ */)[0] +
            (before.trimEnd().endsWith("{") ? "  " : "");
      if (script.value.length + insert.length > 60000) return;
      script.setRangeText(
        insert,
        script.selectionStart,
        script.selectionEnd,
        "end",
      );
      script.oninput();
    }
  };
  node(messages, "h3", "Output");
  const consoleView = node(messages, "pre");
  function showDock(tab) {
    codeTools.hidden = tab === "Assets";
    find.hidden = tab !== "Script";
    find.nextElementSibling.hidden = find.hidden;
    locate.hidden = !fault || tab === "Assets";
    if (tab === "Assets") {
      root.classList.remove("edit-large");
      expand.textContent = "Expand";
    }
    shelf.hidden = tab !== "Assets";
    search.hidden = category.hidden = shelf.hidden;
    codeRow.hidden = tab === "Assets";
    source.hidden = tab === "Output";
    messages.hidden = tab === "Script";
    for (const b of tabs.querySelectorAll(":scope > button"))
      b.classList.toggle("selected", b.textContent === tab);
  }
  for (const tab of ["Assets", "Script", "Output"])
    button(tabs, tab, () => showDock(tab));
  const objInput = node(tabs, "input");
  objInput.type = "file";
  objInput.accept = ".obj";
  objInput.hidden = true;
  const importObj = button(tabs, "Import OBJ", () => objInput.click());
  objInput.onchange = async () => {
    const f = objInput.files[0];
    objInput.value = "";
    if (!f || frame) return;
    try {
      if (f.size > 1000000) throw Error("OBJ file exceeds 1 MB");
      const mesh = World.readOBJ(await f.text());
      if (frame || signal.aborted) return;
      const o = {
        ...World.object("Block", nextId()),
        name: f.name.replace(/\.obj$/i, "").slice(0, 80),
        kind: "Mesh",
        mesh,
        solid: false,
        color: "#87bde2",
      };
      insert([o], center);
      if (active()?.mesh === mesh)
        log(
          "Imported " +
            mesh.triangles.length +
            " triangles. Save as prefab to reuse.",
        );
    } catch (err) {
      log(err.message);
    }
  };
  // Keep the command bar small at laptop sizes, without duplicating project tabs.
  const command = (b, key, iconOnly = false) => {
    if (!b) return;
    const label = b.textContent;
    b.title = b.title || label;
    b.setAttribute("aria-label", label);
    if (iconOnly) b.textContent = "";
    b.prepend(glyph(key));
  };
  for (const b of bar.querySelectorAll("button")) {
    const key = b.textContent.split(" ")[0];
    if (["Save", "Import", "Export", "Build", "Undo", "Redo"].includes(key))
      command(b, key, ["Undo", "Redo"].includes(key));
    b.dataset.action = key;
  }
  back.title = "Undo · Ctrl Z";
  forward.title = "Redo · Ctrl Shift Z";
  for (const b of tools.querySelectorAll("button")) {
    const k = b.dataset.mode || b.textContent;
    if (b.dataset.mode) b.textContent = k;
    if (k === "Reset view") {
      b.textContent = "Reset";
      b.title = "Reset view";
    } else if (k !== "⛶") command(b, k, ["Frame", "Grid"].includes(k));
  }
  for (const b of tabs.querySelectorAll(":scope > button"))
    command(b, b.textContent.split(" ")[0]);
  const search = node(tabs, "input");
  search.type = "search";
  search.placeholder = "Search assets";
  search.title = "Search assets";
  const category = node(tabs, "select");
  category.title = "Asset category";
  for (const tag of [
    "All assets",
    "Architecture",
    "Nature",
    "Props",
    "Gameplay",
    "My prefabs",
  ])
    node(category, "option", tag);
  function filterAssets() {
    for (const tile of shelf.children)
      tile.hidden =
        (category.selectedIndex > 0 &&
          tile.dataset.category !== category.value) ||
        !tile.textContent
          .toLowerCase()
          .includes(search.value.trim().toLowerCase());
  }
  search.oninput = category.onchange = filterAssets;
  const help = button(footer, "Shortcuts", () => guide.showModal());
  const guide = node(root, "dialog", "", "key-guide");
  node(guide, "h2", "Viewport shortcuts");
  for (const [keys, action] of [
    ["W   E   R", "Move, rotate, scale"],
    ["Q   /   T", "Orbit or sculpt terrain"],
    ["F   /   Tab", "Frame object or maximize viewport"],
    ["Right drag", "Orbit around the focus point"],
    ["Middle drag", "Pan the camera"],
    ["Shift + click", "Select multiple objects"],
    ["Ctrl + D", "Duplicate selection"],
    ["F5   /   Esc", "Play or stop"],
    ["Ctrl + S", "Save project"],
    ["Ctrl + Z", "Undo an edit"],
  ]) {
    const row = node(guide, "div");
    node(row, "kbd", keys);
    node(row, "span", action);
  }
  button(guide, "Close", () => guide.close());
  help.title = "Keyboard and mouse controls";
  const fileLabel = node(bar, "span", "", "project-glyph");
  fileLabel.append(glyph("cube"));
  bar.prepend(fileLabel);
  const tab = root.querySelector(".level-switch button.selected");
  function syncTitle() {
    tab.textContent = doc.name;
    tab.prepend(glyph("scene"));
    tab.title = "Current editable project";
  }
  syncTitle();
  tabs.append(codeTools);
  const notice = node(tabs, "span", "", "notice");
  notice.setAttribute("role", "status");
  function log(text) {
    notice.textContent = text.split("\n")[0];
    notice.title = text;
    consoleView.textContent = (consoleView.textContent + text + "\n").slice(
      -10000,
    );
    consoleView.scrollTop = consoleView.scrollHeight;
  }
  function guard(fn) {
    try {
      fn();
    } catch (e) {
      log(e.message);
    }
  }
  log(
    "Drag an object to transform it. Drag empty space to orbit. Scroll to zoom.\nPlay in a separate preview. Click it for keyboard control.\nWASD move · Space jump · Shift sprint",
  );
  function active() {
    return doc.objects.find((o) => o.id === selected);
  }
  function nextId() {
    let n = 1;
    while (doc.objects.some((o) => o.id === n)) n++;
    return n;
  }
  // Geometry is immutable during editing. Share it between history entries.
  let documentId = 1,
    documentCounter = 1;
  function snapshot() {
    return {
      scene: {
        ...doc,
        ...(doc.terrain ? { terrain: structuredClone(doc.terrain) } : {}),
        objects: doc.objects.map((o) => ({ ...o })),
      },
      documentId,
      selection: [...selection],
      selected,
    };
  }
  function remember() {
    dirty = true;
    clearTimeout(persistTimer);
    persistTimer = setTimeout(persist, 250);
    back.disabled = false;
    forward.disabled = true;
    undo.push(snapshot());
    if (undo.length > 60) undo.shift();
    redo = [];
  }
  function history(a, b) {
    if (!a.length) return;
    b.push(snapshot());
    const item = a.pop();
    if (item.documentId === documentId) item.scene.script = doc.script;
    documentId = item.documentId;
    load(item.scene, false);
    selected = item.selected;
    selection = new Set(item.selection);
    refresh();
    reveal();
  }
  function load(next, record = true) {
    stop();
    if (record) {
      persist();
      remember();
      documentId = ++documentCounter;
      baseline = JSON.stringify(next);
      dirty = false;
      list();
    }
    if (record || !next.terrain) setTool("Move");
    const change = !!doc.terrain !== !!next.terrain;
    doc = next;
    if (change || record) resetView();
    name.value = doc.name;
    syncTitle();
    configure.hidden = !doc.settings;
    script.value = doc.script;
    syncScript();
    fault = 0;
    locate.hidden = true;
    selectOnly(doc.objects[0]?.id);
    filter.value = "";
    refresh();
    persist();
  }
  function reveal() {
    const folder = tree.querySelector(".selected")?.closest("details");
    if (folder) folder.open = true;
    tree.querySelector(".selected")?.scrollIntoView({ block: "nearest" });
  }
  function choose(id, toggle) {
    if (!toggle) selectOnly(id);
    else if (selection.has(id)) {
      selection.delete(id);
      selected = [...selection].at(-1);
    } else {
      selection.add(id);
      selected = id;
    }
    refresh();
  }
  const folded = new Set();
  function categoryOf(o) {
    if (["Player", "Crystal"].includes(o.kind)) return "Gameplay";
    if (
      [
        "Lighthouse",
        "Cottage",
        "Tower",
        "Jetty",
        "Arch",
        "Fence",
        "Block",
      ].includes(o.kind)
    )
      return "Architecture";
    if (["Pine", "Fir", "Boulder", "Cloud", "Wildflowers"].includes(o.kind))
      return "Nature";
    return "Props";
  }
  function refresh() {
    back.disabled = !undo.length;
    forward.disabled = !redo.length;
    const scroll = left.scrollTop;
    tree.replaceChildren();
    total.textContent =
      doc.objects.length + " objects   ·   " + selection.size + " selected";
    const term = filter.value.trim().toLowerCase();
    const groups = new Map();
    const groupFor = (o) => {
      const key = categoryOf(o);
      if (!groups.has(key)) {
        const folder = node(tree, "details");
        folder.open = !!term || !folded.has(key);
        const title = node(folder, "summary", key);
        title.prepend(glyph("folder"));
        folder.ontoggle = () => {
          if (!term) {
            if (folder.open) folded.delete(key);
            else folded.add(key);
          }
        };
        groups.set(key, folder);
      }
      return groups.get(key);
    };
    for (const o of doc.objects) {
      if (!(o.name + " " + o.kind).toLowerCase().includes(term)) continue;
      const b = button(groupFor(o), "", (e) =>
        choose(o.id, e.shiftKey || e.ctrlKey || e.metaKey),
      );
      const mark = node(
        b,
        "span",
        {
          Block: "⬡",
          Crystal: "◆",
          Player: "♟",
          Pine: "▲",
          Tower: "♜",
          Arch: "Π",
          Cloud: "☁",
          Mesh: "◈",
        }[o.kind] || "◇",
      );
      mark.textContent = "";
      mark.append(
        glyph(
          {
            Player: "player",
            Crystal: "gem",
            Fir: "tree",
            Pine: "tree",
            Cottage: "house",
            Skiff: "boat",
          }[o.kind],
        ),
      );
      mark.style.color = o.color;
      b.ondblclick = () => {
        selectOnly(o.id);
        refresh();
        focusButton.click();
      };
      node(b, "span", o.name || o.kind);
      const eye = node(b, "span", o.visible ? "◉" : "○", "eye");
      eye.textContent = "";
      eye.append(glyph(o.visible ? "eye" : "hide"));
      eye.title = o.visible ? "Hide" : "Show";
      eye.onclick = (e) => {
        e.stopPropagation();
        remember();
        o.visible = !o.visible;
        refresh();
      };
      if (selection.has(o.id)) b.className = "selected";
      b.title = o.kind + "  #" + o.id;
    }
    left.scrollTop = scroll;
    inspector();
    draw();
  }
  function duplicate() {
    const items = members();
    if (!items.length) return;
    const a = items[0];
    insert(
      items.map((o) => ({ ...o, name: o.name.slice(0, 74) + " copy" })),
      [a.x + 1, a.y, a.z + 1],
    );
  }
  function remove() {
    if (!selection.size) return;
    remember();
    doc.objects = doc.objects.filter((o) => !selection.has(o.id));
    selectOnly(doc.objects[0]?.id);
    refresh();
  }
  function assets() {
    shelf.replaceChildren();
    function tile(label, items, key) {
      const b = button(shelf, "", () => insert(items, center));
      b.dataset.category = key ? "My prefabs" : categoryOf(items[0]);
      b.draggable = true;
      b.ondragstart = (e) =>
        e.dataTransfer.setData("application/x-rolo", JSON.stringify(items));
      const thumb = node(b, "canvas");
      thumb.width = 116;
      thumb.height = 68;
      const c = thumb.getContext("2d");
      c.scale(116 / 960, 68 / 540);
      const pic = document.createElement("canvas");
      pic.width = 288;
      pic.height = 162;
      const v = pic.getContext("2d");
      v.scale(0.3, 0.3);
      const size =
        World.coast.heights[items[0].kind] ||
        { Cloud: 3, Pine: 3, Tower: 4, Arch: 3, Player: 1.55 }[items[0].kind] ||
        1;
      const m = Rolo3D.frame(v, {
        x: 1.05 * size,
        y: 1.24 * size,
        z: -1.64 * size,
        pitch: 0.36,
        yaw: -0.57,
      });
      World.model(
        m,
        { ...items[0], x: 0, y: 0, z: 0, w: 1, d: 1, h: 1, yaw: 0 },
        0,
      );
      m.finish();
      c.drawImage(pic, 0, 0, 960, 540);
      pic.width = pic.height = 1;
      node(b, "span", label);
      b.title = label + " · Drag into scene or click to place at orbit center";
      if (key) {
        const x = node(b, "i", "×");
        x.title = "Remove from shelf";
        x.onclick = (e) => {
          e.stopPropagation();
          localStorage.removeItem(key);
          assets();
        };
      }
    }
    for (const k of Object.keys(localStorage).filter((k) =>
      k.startsWith("prefab/"),
    )) {
      try {
        const items = JSON.parse(localStorage[k]);
        World.validate({ ...doc, objects: items });
        if (items.length) tile(k.slice(7), items, k);
      } catch {}
    }
    for (const k of [
      ...Object.keys(World.coast.palette),
      ...World.kinds.filter((k) => !Object.hasOwn(World.coast.palette, k)),
    ])
      tile(k, [World.object(k, 1)]);
  }
  function stash() {
    const objects = members();
    if (!objects.length) return;
    let key = "prefab/" + (active().name || active().kind),
      n = 2,
      base = key;
    while (localStorage.getItem(key) !== null) key = base + " " + n++;
    guard(() => {
      localStorage[key] = JSON.stringify(objects);
      search.value = "";
      category.selectedIndex = 0;
      assets();
      shelf.scrollLeft = 0;
      showDock("Assets");
      log("Saved " + objects.length + " nodes to the asset shelf");
    });
  }
  function inspector() {
    right.replaceChildren();
    node(right, "h3", "Inspector").prepend(glyph("Inspector"));
    const o = active();
    if (!o) return node(right, "p", "Select or add an object.");
    node(
      right,
      "small",
      o.kind +
        "    /    #" +
        o.id +
        (selection.size > 1 ? "    ·    Active node" : ""),
    );
    const title = node(right, "input");
    title.value = o.name;
    title.maxLength = 80;
    title.title = "Object name";
    title.onchange = () => {
      remember();
      o.name = title.value.trim() || o.kind;
      refresh();
    };
    for (const [label, props] of [
      ["Position", ["x", "y", "z"]],
      ["Size", ["w", "h", "d"]],
      ["Rotation", ["yaw"]],
      ["Motion", ["spin", "bob", "period"]],
    ]) {
      node(right, "h4", label);
      const group = node(right, "div", "", "ed-fields");
      for (const k of props) {
        const l = node(group, "label", k.toUpperCase()),
          input = node(l, "input");
        input.type = "number";
        input.step = k === "yaw" ? 5 : 0.1;
        input.value = +(o[k] ?? (k === "period" ? 3 : 0)).toFixed(2);
        input.title =
          {
            spin: "Spin (degrees per second)",
            bob: "Bob height",
            period: "Period (seconds)",
          }[k] || k;
        input.dataset.field = k;
        input.onchange = () => {
          remember();
          o[k] = RoloEngine.clamp(
            +input.value,
            "whd".includes(k)
              ? 0.05
              : k === "period"
                ? 0.1
                : k.length > 1 && k !== "yaw"
                  ? -1000
                  : -10000,
            "whd".includes(k)
              ? 500
              : k.length > 1 && k !== "yaw"
                ? 1000
                : 10000,
          );
          input.value = o[k];
          persist();
          draw();
        };
      }
    }
    const swatch = node(right, "div", "", "swatch");
    node(swatch, "span", "Material");
    const hex = node(swatch, "code", o.color.toUpperCase());
    const color = node(swatch, "input");
    color.type = "color";
    color.value = o.color;
    color.title = "Material color";
    color.onfocus = remember;
    color.oninput = () => {
      o.color = color.value;
      hex.textContent = o.color.toUpperCase();
      persist();
      draw();
    };
    for (const k of [
      "visible",
      "solid",
      ...(o.kind === "Block" ? ["island"] : []),
    ]) {
      const l = node(
        right,
        "label",
        k === "solid"
          ? "Platform collider"
          : k === "island"
            ? "Island trim"
            : "Visible",
        "ed-check",
      );
      const input = node(l, "input");
      input.type = "checkbox";
      input.checked = o[k];
      input.onchange = () => {
        remember();
        o[k] = input.checked;
        refresh();
      };
    }
    const actions = node(right, "div", "", "ed-line");
    button(actions, "Duplicate", duplicate);
    button(actions, "Delete", remove);
    button(actions, "Save as prefab", stash);
  }
  function draw() {
    const d = distance * Math.cos(pitch);
    const camera = {
      x: center[0] - d * Math.sin(yaw),
      y: center[1] + distance * Math.sin(pitch),
      z: center[2] - d * Math.cos(yaw),
      pitch,
      yaw,
    };
    render = World.view(
      ctx,
      doc.objects,
      camera,
      0,
      selection,
      showGrid,
      doc.terrain,
    );
    status.textContent = render.triangles.toLocaleString("en-US") + " tris";
    handles = [];
    const o = active();
    if (terrainMode || !o || !o.visible || transform.value === "Orbit") return;
    const [x, y, z] = render.point(o.x, o.y, o.z);
    if (z < 0.2) return;
    const u = 480 + (627 * x) / z,
      v = 270 - (627 * y) / z;
    ctx.save();
    ctx.translate(u, v);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    function stroke(color) {
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#091322aa";
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    if (transform.value === "Rotate") {
      ctx.beginPath();
      ctx.ellipse(0, 0, 82, 82 * Math.sin(pitch), 0, 0, Math.PI * 2);
      stroke("#96ef8b");
      handles.push({ ring: true, u, v });
    } else {
      const scale = transform.value === "Scale";
      const axes = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ];
      for (let i = 0; i < 3; i++) {
        const [a, b, c] = axes[i],
          color = ["#ff575c", "#79ef92", "#499dff"][i];
        const [px, py, pz] = render.point(o.x + a, o.y + b, o.z + c);
        const dx = (627 * (px - x - (x * (pz - z)) / z)) / z,
          dy = (-627 * (py - y - (y * (pz - z)) / z)) / z;
        const len = Math.hypot(dx, dy);
        if (len < 0.1) continue;
        const ex = (dx / len) * 83,
          ey = (dy / len) * 83;
        handles.push({ i, u, v, ex, ey, dx, dy });
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(ex, ey);
        stroke(color);
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(Math.atan2(ey, ex));
        ctx.fillStyle = color;
        if (scale) ctx.fillRect(-6, -6, 12, 12);
        else {
          ctx.beginPath();
          ctx.moveTo(9, 0);
          ctx.lineTo(-7, 7);
          ctx.lineTo(-7, -7);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        ctx.fillStyle = "#101922";
        ctx.beginPath();
        ctx.arc(ex * 1.29, ey * 1.29, 10, 0, 7);
        ctx.fill();
        ctx.fillStyle = color;
        ctx.font = "bold 14px monospace";
        ctx.textAlign = "center";
        ctx.fillText("XYZ"[i], ex * 1.29, ey * 1.29 + 5);
      }
    }
    ctx.fillStyle = "white";
    ctx.fillRect(-4, -4, 8, 8);
    ctx.restore();
  }
  function coords(e) {
    const b = canvas.getBoundingClientRect();
    return [
      ((e.clientX - b.left) * 960) / b.width,
      ((e.clientY - b.top) * 540) / b.height,
    ];
  }
  function hit(x, y) {
    return handles.find((h) => {
      const a = x - h.u,
        b = y - h.v;
      if (h.ring) return Math.abs(Math.hypot(a, b / Math.sin(pitch)) - 82) < 14;
      const t = (a * h.ex + b * h.ey) / (83 * 83);
      return (
        t > 0.12 && t < 1.46 && Math.hypot(a - t * h.ex, b - t * h.ey) < 11
      );
    });
  }
  function plane(x, y, height) {
    const r = (x - 480) / 627,
      t = (270 - y) / 627;
    const depth =
      (center[1] + distance * Math.sin(pitch) - height) /
      (Math.sin(pitch) - t * Math.cos(pitch));
    if (depth <= 0 || depth > 10000) return null;
    const forward =
      depth * (Math.cos(pitch) + t * Math.sin(pitch)) -
      distance * Math.cos(pitch);
    return [
      center[0] + forward * Math.sin(yaw) + depth * r * Math.cos(yaw),
      height,
      center[2] + forward * Math.cos(yaw) - depth * r * Math.sin(yaw),
    ];
  }
  // Intersect a viewport ray with the same triangulated surface used by play.
  function surface(x, y) {
    if (!doc.terrain) return plane(x, y, 0);
    let above = Math.min(5, center[1] + distance * Math.sin(pitch) - 0.001);
    for (let h = above; h >= World.coast.sea - 0.125; h -= 0.125) {
      const p = plane(x, y, h);
      if (!p || h > World.coast.sample(doc.terrain, p[0], p[2])) {
        above = h;
        continue;
      }
      let low = h;
      for (let i = 0; i < 8; i++) {
        const mid = (low + above) / 2,
          q = plane(x, y, mid);
        if (!q || mid > World.coast.sample(doc.terrain, q[0], q[2]))
          above = mid;
        else low = mid;
      }
      return plane(x, y, low);
    }
    return null;
  }
  function strokeTerrain(x, y) {
    const p = surface(x, y);
    if (!p || Math.abs(p[0]) > 9 || Math.abs(p[2]) > 9) return;
    if (!drag.moved) {
      remember();
      drag.moved = true;
    }
    const ground = doc.terrain,
      r = +radius.value;
    const sampled = doc.objects.map((o) =>
      World.coast.sample(ground, o.x, o.z),
    );
    const a = drag.last || p,
      n = Math.max(
        1,
        Math.ceil(Math.hypot(p[0] - a[0], p[2] - a[2]) / (r * 0.7)),
      );
    for (let j = 1; j <= n; j++)
      World.coast.brush(
        ground,
        a[0] + ((p[0] - a[0]) * j) / n,
        a[2] + ((p[2] - a[2]) * j) / n,
        r,
        brushMode.value,
        material.selectedIndex,
      );
    drag.last = p;
    if (stick.checked)
      doc.objects.forEach((o, i) => {
        if (
          !["Skiff", "Jetty", "Buoy"].includes(o.kind) &&
          Math.abs(o.y - sampled[i]) < 0.31
        )
          o.y += World.coast.sample(ground, o.x, o.z) - sampled[i];
      });
    draw();
    for (const input of right.querySelectorAll("[data-field=y]"))
      input.value = +active().y.toFixed(2);
  }
  function brushCursor(x, y) {
    const p = surface(x, y);
    if (!p) return;
    const [a, b, z] = render.point(...p);
    ring.hidden = false;
    const size = (+radius.value * 2 * 627) / z;
    ring.style.left =
      canvas.offsetLeft -
      canvas.clientWidth / 2 +
      (x / 960) * canvas.clientWidth +
      "px";
    ring.style.top =
      canvas.offsetTop -
      canvas.clientHeight / 2 +
      (y / 540) * canvas.clientHeight +
      "px";
    ring.style.width = (size / 960) * canvas.clientWidth + "px";
    ring.style.height =
      ((size * Math.sin(pitch)) / 540) * canvas.clientHeight + "px";
  }
  canvas.ondragover = (e) => e.preventDefault();
  canvas.ondrop = (e) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData("application/x-rolo");
    if (!raw) return;
    guard(() => {
      const items = JSON.parse(raw);
      World.validate({ ...doc, objects: items });
      const p = coords(e),
        base = doc.objects.find(
          (o) => o.id === render.pick(p[0] / 960, p[1] / 540),
        );
      const at = base?.solid ? plane(...p, base.y + base.h) : surface(...p);
      if (at && items.length) insert(items, at);
    });
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    distance = RoloEngine.clamp(distance * Math.exp(e.deltaY * 0.0015), 2, 200);
    draw();
  };
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onpointerdown = (e) => {
    if (drag) return;
    const [x, y] = coords(e),
      pan = e.button === 1 || (e.shiftKey && e.button === 2);
    const orbit = e.button === 2 || e.altKey || transform.value === "Orbit";
    if (terrainMode && !pan && !orbit) {
      drag = { brush: true };
      canvas.setPointerCapture(e.pointerId);
      strokeTerrain(x, y);
      return;
    }
    const handle = !pan && !orbit && hit(x, y);
    const id = render.pick(x / 960, y / 540);
    if (!pan && !orbit && !handle && id) {
      const toggle = e.shiftKey || e.ctrlKey || e.metaKey;
      if (toggle || !selection.has(id)) choose(id, toggle);
      reveal();
      if (toggle) return;
    }
    const o = active();
    drag = {
      x,
      y,
      pan,
      center,
      yaw,
      pitch,
      handle,
      move: !pan && !orbit && (handle || id) && o,
      items: members().map((o) => ({ ...o })),
      pivot: o && { ...o },
      start: o && plane(x, y, o.y),
    };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    const [x, y] = coords(e);
    if (terrainMode && (!drag || drag.brush)) {
      if (drag) strokeTerrain(x, y);
      brushCursor(x, y);
      canvas.style.cursor = "crosshair";
      return;
    }
    if (!drag) {
      canvas.style.cursor = hit(x, y)
        ? "crosshair"
        : render.pick(x / 960, y / 540)
          ? "move"
          : "grab";
      return;
    }
    const dx = x - drag.x,
      dy = y - drag.y,
      h = drag.handle;
    if (drag.pan) {
      const s = distance / 627;
      center = [
        drag.center[0] -
          s * (dx * Math.cos(yaw) + dy * Math.sin(yaw) * Math.sin(pitch)),
        drag.center[1] + s * dy * Math.cos(pitch),
        drag.center[2] +
          s * (dx * Math.sin(yaw) - dy * Math.cos(yaw) * Math.sin(pitch)),
      ];
    } else if (!drag.move) {
      yaw = drag.yaw + dx * 0.008;
      pitch = RoloEngine.clamp(drag.pitch + dy * 0.008, 0.06, 1.56);
    } else {
      if (!drag.moved && Math.hypot(dx, dy) < 2) return;
      if (!drag.moved) {
        remember();
        drag.moved = true;
      }
      const pivot = drag.pivot,
        round = (v, unit = 0.5) =>
          snap.checked
            ? Math.round(v / unit) * unit
            : Math.round(v * 100) / 100;
      const delta =
        h && !h.ring
          ? (dx * h.dx + dy * h.dy) / (h.dx * h.dx + h.dy * h.dy)
          : 0;
      const pos = plane(x, y, pivot.y);
      for (const src of drag.items) {
        const o = doc.objects.find((a) => a.id === src.id);
        if (transform.value === "Rotate") {
          const angle = round(
            h?.ring
              ? ((Math.atan2(y - h.v, (x - h.u) * Math.sin(pitch)) -
                  Math.atan2(drag.y - h.v, (drag.x - h.u) * Math.sin(pitch))) *
                  180) /
                  Math.PI
              : dx,
            15,
          );
          const rad = (angle * Math.PI) / 180,
            u = src.x - pivot.x,
            v = src.z - pivot.z;
          o.yaw = (src.yaw + angle) % 360;
          o.x = pivot.x + u * Math.cos(rad) + v * Math.sin(rad);
          o.z = pivot.z + v * Math.cos(rad) - u * Math.sin(rad);
        } else if (transform.value === "Scale") {
          for (const [i, k] of [..."whd"].entries())
            if (!h || i === h.i)
              o[k] = RoloEngine.clamp(
                round(h ? src[k] + delta : src[k] * Math.exp(dx * 0.008)),
                0.05,
                500,
              );
        } else if (h) {
          const k = "xyz"[h.i];
          o[k] = src[k] + round(pivot[k] + delta) - pivot[k];
        } else if (pos && drag.start) {
          o.x = src.x + round(pivot.x + pos[0] - drag.start[0]) - pivot.x;
          o.z = src.z + round(pivot.z + pos[2] - drag.start[2]) - pivot.z;
        }
        if (
          doc.terrain &&
          stick.checked &&
          transform.value === "Move" &&
          (!h || h.i !== 1)
        ) {
          const base = World.coast.sample(doc.terrain, src.x, src.z);
          if (Math.abs(src.y - base) < 0.35)
            o.y = src.y + World.coast.sample(doc.terrain, o.x, o.z) - base;
        }
        for (const k of "xyz") o[k] = RoloEngine.clamp(o[k], -10000, 10000);
      }
      for (const el of right.querySelectorAll("[data-field]"))
        if (el.dataset.field in active())
          el.value = +active()[el.dataset.field].toFixed(2);
    }
    draw();
  };
  canvas.onlostpointercapture = () => {
    if (drag?.moved) persist();
    drag = null;
  };
  window.addEventListener(
    "keydown",
    (e) => {
      if (root.querySelector("dialog[open]")) return;
      if (frame) {
        if (e.key === "Escape") stop();
        return;
      }
      const mod = e.metaKey || e.ctrlKey,
        k = e.key.toLowerCase();
      if (mod && k === "s") {
        e.preventDefault();
        if (e.target.matches("input")) e.target.blur();
        saveButton.click();
        return;
      }
      if (e.key === "F5") {
        e.preventDefault();
        run();
        return;
      }
      if (e.target.matches("input,textarea,select") || drag) return;
      const cmd = mod
        ? {
            z: e.shiftKey ? forward : back,
            y: forward,
            d: { click: duplicate },
          }[k]
        : {
            f: focusButton,
            tab: cinema,
            delete: { click: remove },
            backspace: { click: remove },
            f5: play,
          }[k];
      if (!mod && k === "t") {
        terrain.click();
        return;
      }
      if (cmd) {
        e.preventDefault();
        cmd.click();
      } else if (!mod && ["w", "e", "r", "q"].includes(k))
        setTool(["Move", "Rotate", "Scale", "Orbit"]["werq".indexOf(k)]);
    },
    { signal },
  );
  function stop() {
    frame?.remove();
    frame = null;
    canvas.hidden = false;
    play.textContent = "▶  Play";
    grid.classList.remove("playing");
    script.disabled = false;
    toggleRuntime(false);
  }
  function toggleRuntime(running) {
    pause.hidden = step.hidden = !running;
    pause.textContent = "Pause";
    for (const n of [...bar.children, left, right, tools, shelf, importObj])
      if (![play, pause, step].includes(n)) n.inert = running;
    banner.hidden = running;
    brushBar.hidden = running || !terrainMode;
    ring.hidden = true;
    if (!running) draw();
  }
  function run() {
    if (frame) return stop();
    if (document.activeElement?.matches("input")) document.activeElement.blur();
    played = "";
    playError = false;
    fault = 0;
    locate.hidden = true;
    root.classList.remove("edit-large");
    expand.textContent = "Expand";
    guard(() => {
      World.validate(doc);
      frame = document.createElement("iframe");
      frame.title = "Play scene";
      frame.setAttribute("sandbox", "allow-scripts");
      frame.src = "runner.html";
      canvas.hidden = true;
      viewport.append(frame);
      play.textContent = "■  Stop";
      grid.classList.add("playing");
      script.disabled = true;
      toggleRuntime(true);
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
            editorScript: true,
            files: { HTML: gameHTML, CSS: gameStyle, JS: gameSource(doc) },
          },
          "*",
        );
        frame.focus();
      }
      if (e.data?.stopPreview) return stop();
      if (Number.isFinite(e.data?.tick)) {
        if (e.data.tick > 0 && !played && !playError)
          played = JSON.stringify(doc);
        pause.textContent = e.data.paused ? "Resume" : "Pause";
        status.textContent =
          "Tick " +
          e.data.tick +
          "   /   " +
          (e.data.paused ? "Paused" : "Playing");
      }
      if (typeof e.data?.line === "string") {
        if (e.data.failure) {
          played = "";
          playError = true;
          fault =
            Number.isInteger(e.data.row) &&
            e.data.row > 0 &&
            e.data.row <= script.value.split("\n").length
              ? e.data.row
              : 0;
          showDock("Output");
        }
        log(e.data.line);
      }
    },
    { signal },
  );
  signal.addEventListener("abort", () => {
    currentDraft = doc;
    persist();
    stop();
  });
  assets();
  showDock("Assets");
  setTool("Move");
  refresh();
  if (startCreation) {
    startCreation = false;
    newGame();
  }
  log("Shift-click to select multiple nodes   ·   Drag assets into the scene");
}
function playFork(makeGame, seed, level = null) {
  const game = makeGame(RoloEngine, level);
  const canvas = document.querySelector("canvas"),
    ctx = canvas.getContext("2d");
  const held = new Set();
  let sim = new RoloEngine.Timeline(game, seed),
    paused = false,
    last = performance.now(),
    bank = 0;
  if (level) {
    window.addEventListener("message", (e) => {
      if (e.source !== parent) return;
      if (e.data?.control === "pause") paused = !paused;
      if (e.data?.control === "step") {
        paused = true;
        sim.step(0);
      }
      if (e.data?.control === "restart") {
        sim = new RoloEngine.Timeline(game, seed);
        paused = false;
      }
    });
  }
  window.onkeydown = (e) => {
    if (e.code === "Enter") {
      sim = new RoloEngine.Timeline(game, seed);
      paused = false;
    }
    if (e.code === "KeyP" && !e.repeat) paused = !paused;
    if (RoloEngine.keys[e.code]) {
      held.add(e.code);
      e.preventDefault();
    }
  };
  window.onkeyup = (e) => held.delete(e.code);
  window.onblur = () => held.clear();
  function loop(now) {
    bank += Math.min(0.2, Math.max(0, now - last) / 1000);
    last = now;
    let keys = 0;
    for (const code of held) keys |= RoloEngine.keys[code];
    while (bank >= 1 / 60) {
      bank -= 1 / 60;
      if (!paused && (level || sim.frame || keys)) sim.step(keys);
    }
    game.draw(ctx, sim.state, sim.frame, false);
    if (level && parent !== window)
      parent.postMessage(
        {
          tick: sim.frame,
          paused,
          position: [sim.state.x, sim.state.z ?? sim.state.d],
        },
        "*",
      );
    if (!sim.frame || paused || sim.state.end) {
      const { rect, txt } = RoloEngine.pen(ctx);
      rect(78, 350, 804, 75, "#0d1325dc");
      txt(sim.state.end || game.name, 480, 381, 23, "white", "center");
      txt(
        !sim.frame
          ? game.controls
          : "Enter to restart · P to pause or continue",
        480,
        409,
        16,
        "#e3fbb1",
        "center",
      );
    }
    requestAnimationFrame(loop);
  }
  console.log("Game ready", game.name);
  loop(last);
}
