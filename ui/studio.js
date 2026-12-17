"use strict";
const Studio = (() => {
  const games = [Slipstream, LanternVale];
  const registry = [
    ["studio", "Projects"],
    ["editor", "Scene editor"],
    ["race", "Slipstream"],
    ["vale", "Lantern Vale"],
    ["tide", "Tidewright"],
    ["web", "Script lab"],
  ];
  const session = {};
  let fork = null;
  let cleanup = () => {};
  function dispose() {
    cleanup();
    cleanup = () => {};
  }
  function mount(parent, id, go) {
    const abort = new AbortController(),
      signal = abort.signal;
    let raf = 0;
    cleanup = () => {
      abort.abort();
      cancelAnimationFrame(raf);
    };
    const wrap = node(parent, "div", "", "studio");
    const top = node(wrap, "div", "", "st-top");
    const brand = button(top, "Rolo Engine", () => go("studio"));
    brand.className = "st-brand";
    for (const [key, name] of registry) {
      if (id === "editor" && !["studio", "web"].includes(key)) continue;
      const b = button(top, name, () => go(key));
      if (id === "editor")
        b.prepend(glyph(key === "studio" ? "folder" : "Script"));
      if (key === id) b.className = "selected";
    }
    const badge = node(top, "span", "CPU renderer", "st-badge");
    if (id === "editor") return LevelDesk.mount(wrap, signal, go);
    if (id === "tide") return TideStudio.play(wrap, signal, go);
    if (id === "web") return lab(wrap, signal);
    if (id === "studio") {
      const intro = node(wrap, "div", "", "st-intro");
      node(intro, "span", "WORKSPACE    /    BUILT-IN SCENES", "kicker");
      node(intro, "h1", "Project library");
      node(
        intro,
        "p",
        "Run a scene, inspect its simulation or branch from a recorded frame.",
      );
      const cards = node(wrap, "div", "", "st-cards");
      for (const game of games) {
        const card = node(cards, "article", "", "st-card");
        const preview = node(card, "canvas");
        preview.width = 960;
        preview.height = 540;
        const view = game.init(1);
        if (game.id === "race") {
          view.d = 48;
          view.rivals.forEach((v, i) => (v.d = 69 + i * 21));
        }
        game.draw(preview.getContext("2d"), view, 0, false, true);
        preview.onclick = () => LevelDesk.open(game.id, 1, go);
        const desc = node(card, "div");
        node(
          desc,
          "span",
          game.id === "race"
            ? "01   /   ARCADE RACING"
            : "02   /   VOXEL ADVENTURE",
          "kicker",
        );
        node(desc, "h2", game.name);
        node(desc, "p", game.goal);
        const actions = node(desc, "footer", "", "project-actions");
        button(actions, "Play", () => go(game.id));
        button(actions, "Open in editor", () =>
          LevelDesk.open(game.id, 1, go),
        ).className = "primary";
      }
      const sea = node(cards, "article", "", "st-card");
      const chart = node(sea, "canvas");
      chart.width = 960;
      chart.height = 540;
      TideStudio.preview(chart);
      chart.onclick = () => LevelDesk.open("tide", 1, go);
      const seaDesc = node(sea, "div");
      node(seaDesc, "span", "03   /   TRADE & EXPLORATION", "kicker");
      node(seaDesc, "h2", "Tidewright");
      node(
        seaDesc,
        "p",
        "Sail between 37 islands, trade cargo and build a fleet of ports. Play solo or pass the helm.",
      );
      const seaActions = node(seaDesc, "footer", "", "project-actions");
      button(seaActions, "Play", () => go("tide"));
      button(seaActions, "Open in editor", chart.onclick).className = "primary";
      const bar = node(wrap, "div", "", "st-web");
      node(bar, "b", "◇   Scene editor");
      node(
        bar,
        "span",
        "Build your own game with 3D objects, JavaScript and a standalone HTML export.",
      );
      button(bar, "Create a game  ↗", () => {
        startCreation = true;
        LevelDesk.open("basic", 1, go);
      });
      const saved = Object.keys(localStorage)
        .filter(
          (k) =>
            k.startsWith("level/") ||
            k.startsWith("scene/") ||
            k.startsWith("tide/chart/"),
        )
        .sort();
      if (saved.length) {
        const gallery = node(wrap, "div", "", "saved-levels");
        node(gallery, "h2", "Saved levels");
        for (const k of saved) {
          const entry = node(gallery, "div", "", "saved-row");
          const tide = k.startsWith("tide/"),
            custom = k.startsWith("scene/");
          try {
            const doc = JSON.parse(localStorage[k]);
            node(entry, "b", doc.name);
            node(
              entry,
              "span",
              custom
                ? "3D scene"
                : tide
                  ? "Tidewright"
                  : doc.game === "race"
                    ? "Slipstream"
                    : "Lantern Vale",
            );
            node(
              entry,
              "span",
              tide ? "37 islands" : doc.objects.length + " objects",
            );
            button(entry, "Edit level", () => {
              try {
                if (custom) {
                  currentDraft = World.validate(JSON.parse(localStorage[k]));
                  LevelDesk.open("basic", 1, go);
                } else if (tide) TideStudio.openSaved(k, go);
                else LevelDesk.openSaved(k, go);
              } catch (err) {
                entry.textContent = err.message;
              }
            });
          } catch {
            entry.textContent = "Unavailable level";
          }
        }
      }
      return;
    }
    const game = games.find((g) => g.id === id),
      key = "rolo.game." + id;
    const { Timeline, keys, pen, digest, LIMIT } = RoloEngine;

    signal.addEventListener("abort", () => {
      session[id] = sim;
    });
    let sim = session[id] || new Timeline(game),
      running = false,
      replay = false,
      pressed = new Set(),
      pending = 0,
      debug = false,
      acc = 0,
      last = 0,
      rate = 1,
      frames = 0,
      stamp = 0,
      triangles = 0,
      dirty = true;
    const title = node(wrap, "div", "", "st-title");
    node(title, "h2", game.name);
    const seed = node(title, id === "race" ? "select" : "input");
    seed.title = id === "race" ? "Circuit" : "World seed, 1 to 9999";
    if (id === "race")
      game.courses.forEach((v, i) => (node(seed, "option", v).value = i + 1));
    else {
      seed.type = "number";
      seed.min = 1;
      seed.max = 9999;
      seed.value = 1;
      node(title, "span", "World seed");
    }
    const reset = () => {
      sim = new Timeline(
        game,
        Math.max(1, Math.min(9999, Math.trunc(+seed.value) || 1)),
      );
      seed.value = sim.seed;
      pause();
      note.textContent = game.goal;
    };
    seed.value = sim.seed;
    seed.onchange = reset;
    button(title, "Restart", reset);
    button(title, "Open in editor", () =>
      LevelDesk.open(game.id, sim.seed, go),
    ).className = "primary";
    button(title, "Edit code", () => {
      fork = { game, seed: sim.seed };
      go("web");
    });
    const inspector = button(title, "Inspector", () => {
      details.hidden = !details.hidden;
      dirty = true;
      inspector.classList.toggle("selected", !details.hidden);
      if (!details.hidden) details.scrollIntoView({ block: "nearest" });
    });
    const quality = node(title, "select");
    quality.title = "Render resolution";
    for (const [w, name] of [
      [720, "Eco · 405p"],
      [960, "Native · 540p"],
      [1440, "Fine · 810p"],
    ])
      node(quality, "option", name).value = w;
    quality.value = 960;
    quality.onchange = () => {
      canvas.width = +quality.value;
      canvas.height = (canvas.width * 9) / 16;
      ctx.setTransform(canvas.width / 960, 0, 0, canvas.width / 960, 0, 0);
      dirty = true;
    };
    button(title, "Focus  ⤢", () => {
      stage.classList.add("focus");
      canvas.focus();
    });
    const stage = node(wrap, "div", "", "st-stage");
    const canvas = node(stage, "canvas");
    canvas.width = 960;
    canvas.height = 540;
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-label", game.name + " game view");
    const ctx = canvas.getContext("2d", { alpha: false });
    const controls = node(wrap, "div", "", "st-controls");
    const run = button(controls, "Play", () =>
      running ? pause() : start(false),
    );
    run.className = "primary";
    const step = button(controls, "Step", () => {
      pause();
      sim.step(0, sim.frame < sim.inputs.length);
      dirty = true;
    });
    const watch = button(controls, "Replay", () => {
      if (!sim.inputs.length) return;
      sim.seek(0);
      start(true);
    });
    const speed = node(controls, "select");
    speed.title = "Simulation speed";
    for (const v of [0.25, 0.5, 1, 2]) {
      const opt = node(speed, "option", v + "×");
      opt.value = v;
      opt.selected = v === 1;
    }
    speed.onchange = () => (rate = +speed.value);
    const timeline = node(controls, "input");
    timeline.type = "range";
    timeline.min = 0;
    timeline.value = 0;
    timeline.title = "Seek through recorded inputs";
    timeline.oninput = () => {
      pause();
      sim.seek(+timeline.value);
    };
    const tick = node(controls, "code", "0");
    const fps = node(controls, "code", "Paused");
    node(wrap, "div", game.controls + "   ·   P pause", "st-help");
    const note = node(wrap, "div", game.goal, "st-note");
    const details = node(wrap, "div", "", "st-details");
    details.hidden = true;
    const tools = node(details, "div", "", "st-controls");
    const overlay = button(tools, "Geometry", () => {
      debug = !debug;
      overlay.classList.toggle("selected", debug);
      dirty = true;
    });
    const guard = (fn) => {
      try {
        fn();
      } catch (e) {
        note.textContent = e.message;
      }
    };
    const restore = (data) => {
      const loaded = Timeline.restore(game, data);
      sim = loaded;
      seed.value = sim.seed;
      pause();
      note.textContent = "Verified recording · " + digest(sim.state);
    };
    {
      button(tools, "Save", () =>
        guard(() => {
          localStorage.setItem(key, JSON.stringify(sim.pack()));
          note.textContent = "Checkpoint saved locally at tick " + sim.frame;
        }),
      );
      button(tools, "Load", () =>
        guard(() => {
          const v = localStorage.getItem(key);
          if (!v) throw Error("No checkpoint saved yet");
          restore(JSON.parse(v));
        }),
      );
    }
    button(tools, "Export", () => {
      const link = document.createElement("a");
      link.download = id + "-" + sim.frame + ".json";
      link.href = URL.createObjectURL(
        new Blob([JSON.stringify(sim.pack())], { type: "application/json" }),
      );
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    });
    const file = node(tools, "input");
    file.type = "file";
    file.accept = ".json";
    file.hidden = true;
    file.onchange = async () => {
      const f = file.files[0];
      file.value = "";
      if (!f) return;
      if (f.size > 500000) return (note.textContent = "File too large");
      try {
        restore(JSON.parse(await f.text()));
      } catch (e) {
        note.textContent = e.message;
      }
    };
    button(tools, "Import", () => file.click());
    button(tools, "Sample run", () => {
      pause();
      sim = sampleRun(game, sim.seed);
      seed.value = sim.seed;
      sim.seek(0);
      note.textContent =
        "Complete sample loaded. Replay or scrub to inspect. Play branches at the current tick.";
    });
    const stats = node(tools, "code");
    const diagnostics = node(details, "div", "", "st-controls");
    node(diagnostics, "span", "Pause at tick");
    const breakpoint = node(diagnostics, "input");
    breakpoint.type = "number";
    breakpoint.min = 1;
    breakpoint.max = LIMIT;
    breakpoint.placeholder = "Off";
    let base = null;
    button(diagnostics, "Compare from here", () => {
      base = structuredClone(sim.state);
      dirty = true;
    });
    button(diagnostics, "All fields", () => {
      base = null;
      dirty = true;
    });
    const state = node(details, "pre");
    function mask() {
      let n = pending;
      pending = 0;
      for (const a of pressed) n |= keys[a];
      return n;
    }
    function pause() {
      running = false;
      replay = false;
      dirty = true;
      acc = 0;
      pressed.clear();
      pending = 0;
    }
    function start(playback) {
      if (!playback && (sim.state.end || sim.frame === LIMIT)) return;
      running = true;
      replay = playback;
      last = performance.now();
      stamp = last;
      frames = 0;
      dirty = true;
      canvas.focus({ preventScroll: true });
    }

    canvas.onclick = () => {
      if (!running) start(false);
    };
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.code === "Escape") {
          stage.classList.remove("focus");
          return;
        }
        if (
          e.ctrlKey ||
          e.metaKey ||
          e.altKey ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)
        )
          return;
        if (e.code === "KeyP" && !e.repeat) {
          running ? pause() : start(false);
          return;
        }
        if (!keys[e.code]) return;
        e.preventDefault();
        if (!running) start(false);
        if (!replay) {
          pressed.add(e.code);
          if (!e.repeat) pending |= keys[e.code];
        }
      },
      { signal },
    );
    window.addEventListener("keyup", (e) => pressed.delete(e.code), { signal });
    window.addEventListener("blur", pause, { signal });
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden) pause();
      },
      { signal },
    );

    function paint() {
      triangles = game.draw(ctx, sim.state, sim.frame, debug);
      tick.textContent = sim.frame + " / " + sim.inputs.length;
      timeline.max = sim.inputs.length;
      timeline.value = sim.frame;
      run.textContent = running ? "Pause" : "Play";
      run.disabled = !!sim.state.end || sim.frame === LIMIT;
      watch.disabled = !sim.inputs.length;
      if (!running) fps.textContent = "Paused";
      if (!running) {
        const { rect, txt } = pen(ctx);
        const msg =
          sim.state.end ||
          (sim.frame === LIMIT
            ? "30 minute recording limit"
            : sim.frame
              ? "Paused  /  P to resume"
              : "Press W to start");
        rect(220, 380, 520, 50, "#0e1020d9");
        txt(msg, 480, 413, 22, "#fff", "center");
      }
      if (!details.hidden) {
        stats.textContent =
          triangles +
          " triangles · " +
          digest(sim.state) +
          (replay ? " · Replay" : "");
        const values = base
          ? Object.fromEntries(
              Object.entries(sim.state)
                .filter(
                  ([key, v]) => JSON.stringify(base[key]) !== JSON.stringify(v),
                )
                .map(([key, v]) => [key, { before: base[key], now: v }]),
            )
          : sim.state;
        state.textContent = JSON.stringify(
          values,
          (_, v) => (typeof v === "number" ? Math.round(v * 1000) / 1000 : v),
          2,
        );
      }
      dirty = false;
    }
    function loop(now) {
      if (running) {
        const oldFrame = sim.frame;
        acc += Math.max(0, Math.min(now - last, 200)) * rate;
        last = now;
        while (acc >= 1000 / 60) {
          acc -= 1000 / 60;
          if (
            !sim.step(replay ? 0 : mask(), replay) ||
            sim.state.end ||
            sim.frame === LIMIT ||
            sim.frame === +breakpoint.value
          ) {
            pause();
            break;
          }
        }
        if (sim.frame !== oldFrame) frames++;
        if (now - stamp >= 600) {
          fps.textContent =
            Math.round((1000 * frames) / (now - stamp)) + " FPS";
          frames = 0;
          stamp = now;
        }
        if (sim.frame !== oldFrame) dirty = true;
      }
      if (dirty) paint();
      raf = requestAnimationFrame(loop);
    }
    loop(performance.now());
  }
  function lab(wrap, signal) {
    const files = {
      HTML: "<article>\n  <small>ROLO / COMPONENT 01</small>\n  <h1>Orbit counter</h1>\n  <button>Launch  ·  0</button>\n</article>",
      CSS: "body { background:#151529; color:white; font:16px system-ui; display:grid; place-items:center; min-height:90vh }\narticle { padding:32px; border:1px solid #625693; border-radius:24px; background:linear-gradient(140deg,#493975,#211f40) }\nsmall { color:#efbdff }\nbutton { padding:12px 24px; background:#ffbe97; border:0; border-radius:99px; cursor:pointer }",
      JS: 'let count = 0;\nconst button = document.querySelector("button");\nbutton.onclick = () => {\n  button.textContent = "Launch  ·  " + ++count;\n  console.log("Count", count);\n};\nconsole.log("Component ready");',
    };
    try {
      const saved = JSON.parse(localStorage.roloLab);
      for (const k in files)
        if (typeof saved?.[k] === "string") files[k] = saved[k];
    } catch {}
    const projects = node(wrap, "div", "", "ed-bar");
    const projectName = node(projects, "input");
    projectName.value = fork ? fork.game.name + " remix" : "Playground";
    projectName.maxLength = 80;
    projectName.title = "Script project name";
    const savedScripts = node(projects, "select");
    function slots() {
      savedScripts.replaceChildren();
      node(savedScripts, "option", "Load local script…").value = "";
      for (const k of Object.keys(localStorage).filter((k) =>
        k.startsWith("script/"),
      ))
        node(savedScripts, "option", k.slice(7)).value = k;
    }
    slots();
    savedScripts.onchange = () => {
      const key = savedScripts.value;
      if (!key) return;
      Object.assign(files, JSON.parse(localStorage[key]));
      projectName.value = key.slice(7);
      delete tools.dataset.example;
      sample.textContent = "3D example";
      savedScripts.value = "";
      tabs[2].click();
      preview.replaceChildren();
      frame = null;
      log("Loaded " + projectName.value + " · press Run to start");
    };
    const tools = node(wrap, "div", "", "st-controls");
    let current = "HTML",
      frame;
    const tabs = [];
    for (const k in files)
      tabs.push(
        button(tools, k, () => {
          current = k;
          editor.value = files[k];
          tabs.forEach((b) =>
            b.classList.toggle("selected", b.textContent === k),
          );
        }),
      );
    tabs[0].className = "selected";
    button(tools, "3D example", () => {
      if (!tools.dataset.example) {
        tools.dataset.example = "yes";
        tools.sampleBackup = { ...files };
        files.HTML = '<canvas width="960" height="540"></canvas>';
        files.CSS =
          "body { margin:0; background:#192536 } canvas { width:100%; }";
        files.JS = `// Edit the model, camera or speed, then Run.
const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const demo = {
  id: "spin",
  init: () => ({ angle: 0 }),
  update: state => state.angle += 0.02
};
const sim = new RoloEngine.Timeline(demo);
function draw() {
  const view = Rolo3D.frame(ctx, {
    x: 0, y: 3, z: -6, pitch: 0.33, yaw: 0
  });
  ctx.clearRect(0, 0, 960, 540);
  view.box(0, -0.2, 0, 6, 0.2, 6, 0x37536c);
  view.box(0, 0, 0, 2, 2, 2, 0xff9563, sim.state.angle);
  view.box(0, 2, 0, 1, 1, 1, 0x50eac5, -sim.state.angle);
  const count = view.finish();
  if (sim.frame % 120 === 0)
    console.log("Tick", sim.frame, "Triangles", count);
  if (sim.step(0)) requestAnimationFrame(draw);
}
draw();`;
      } else {
        Object.assign(files, tools.sampleBackup);
        delete tools.dataset.example;
      }
      sample.textContent = tools.dataset.example
        ? "Return to draft"
        : "3D example";
      tabs[2].click();
    });
    const sample = tools.lastChild;
    const sizes = node(tools, "select");
    for (const v of ["Fit", "375", "768", "1280"])
      node(sizes, "option", v).value = v;
    sizes.title = "Preview width in CSS pixels";
    sizes.onchange = () => {
      if (frame) frame.width = sizes.value === "Fit" ? "100%" : sizes.value;
    };
    button(tools, "Run", run).className = "primary";
    button(tools, "Stop", () => {
      preview.replaceChildren();
      frame = null;
      log("Stopped");
    });
    button(tools, "Inspect DOM", () =>
      frame?.contentWindow.postMessage({ inspect: true }, "*"),
    );
    button(tools, "Save", () => {
      try {
        const title = projectName.value.trim() || "Playground";
        localStorage["script/" + title] = JSON.stringify(files);
        slots();
        log("Saved locally · " + title);
      } catch {
        log("Could not save");
      }
    });
    button(tools, "Build HTML", () =>
      downloadFile(
        (projectName.value || "rolo-game") + ".html",
        standalone(engineSource() + files.JS, files.HTML, files.CSS),
        "text/html",
      ),
    );
    const split = node(wrap, "div", "", "st-split"),
      editor = node(split, "textarea");
    editor.spellcheck = false;
    editor.value = files.HTML;
    editor.setAttribute("aria-label", "Code editor");
    editor.oninput = () => (files[current] = editor.value);
    editor.onkeydown = (e) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        run();
      }
    };
    const preview = node(split, "div", "", "st-preview");
    const head = node(wrap, "div", "", "st-controls");
    node(head, "b", "Console");
    button(head, "Clear", () => (out.textContent = ""));
    const out = node(wrap, "pre", "", "st-console");
    node(
      wrap,
      "p",
      "Run only your own snippets. The preview uses a sandboxed frame with external resources disabled. Save before navigating away.",
    );
    function log(msg) {
      out.textContent = (
        out.textContent +
        String(msg).slice(0, 8000) +
        "\n"
      ).slice(-24000);
      out.scrollTop = out.scrollHeight;
    }
    window.addEventListener(
      "message",
      (e) => {
        if (!frame || e.source !== frame.contentWindow) return;
        if (e.data === "ready")
          frame.contentWindow.postMessage(
            { files, engine: engineSource() },
            "*",
          );
        if (typeof e.data?.line === "string") log(e.data.line);
      },
      { signal },
    );
    function run() {
      out.textContent = "";
      preview.replaceChildren();
      frame = document.createElement("iframe");
      frame.setAttribute("sandbox", "allow-scripts");
      frame.title = "Component preview";
      frame.src = "runner.html";
      sizes.onchange();
      preview.append(frame);
    }
    if (fork) {
      const make = fork.game.id === "race" ? makeSlipstream : makeLanternVale;
      files.HTML = gameHTML;
      files.CSS = gameStyle;
      files.JS =
        "// Editable copy of " +
        fork.game.name +
        ". Change the seed or edit the game below.\nconst seed = " +
        fork.seed +
        ";\n" +
        make.toString() +
        "\n;(" +
        playFork.toString() +
        ")(" +
        make.name +
        ",seed);";
      tabs[2].click();
      fork = null;
    } else if (!localStorage.roloLab) sample.click();
    log(
      "Press Run to start the preview. Saved snippets never run automatically.",
    );
  }
  return { mount, dispose, registry };
})();
