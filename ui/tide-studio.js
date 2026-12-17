"use strict";
const TideStudio = (() => {
  const key = "tide/draft";
  let current;
  function fresh(seed = 81) {
    return { ...Tide.chart(seed), source: makeTide.toString() };
  }
  function valid(d) {
    Tide.validate(d);
    if (typeof d.source !== "string" || d.source.length > 150000)
      throw Error("Missing or oversized rules file");
    return d;
  }
  function get() {
    if (!current) {
      try {
        current = valid(JSON.parse(localStorage[key]));
      } catch {
        current = fresh();
      }
    }
    return current;
  }
  const css = tideStyle,
    html = '<div id="game"></div>';
  function source(doc, save = null) {
    const { source, ...data } = valid(doc);
    return (
      source +
      '\nmakeTide().mount(document.getElementById("game"),JSON.parse(' +
      JSON.stringify(JSON.stringify(data)) +
      "),JSON.parse(" +
      JSON.stringify(JSON.stringify(save)) +
      "));"
    );
  }
  function preview(c) {
    const d = get(),
      s = Tide.start(d, 4);
    const board = document.createElement("canvas");
    board.width = 900;
    board.height = 720;
    Tide.draw(board.getContext("2d"), d, s, 18);
    c.getContext("2d").drawImage(
      board,
      0,
      85,
      900,
      506,
      0,
      0,
      c.width,
      c.height,
    );
  }
  function player(parent, d, signal, onError, resume = false) {
    const hash = RoloEngine.digest(d),
      saveKey = "tide/match/" + hash;
    let loaded = null;
    if (resume)
      try {
        loaded = JSON.parse(localStorage[saveKey]);
      } catch {}
    const frame = node(parent, "iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.src = "runner.html";
    frame.title = "Tidewright match";
    frame.className = "tide-frame";
    const files = { CSS: css, HTML: html, JS: source(d, loaded) };
    window.addEventListener(
      "message",
      (e) => {
        if (e.source !== frame.contentWindow) return;
        if (e.data === "ready")
          frame.contentWindow.postMessage({ engine: "", files }, "*");
        if (resume && e.data?.tideSave) {
          try {
            localStorage[saveKey] = JSON.stringify(e.data.tideSave);
          } catch {
            onError("Storage full. Match could not be saved.");
          }
        }
        if (typeof e.data?.line === "string" && /error/i.test(e.data.line))
          onError(e.data.line);
      },
      { signal },
    );
    return frame;
  }
  function play(root, signal, go) {
    const d = get(),
      line = node(root, "div", "", "level-line");
    button(line, "Open in editor", () => LevelDesk.open("tide", 1, go));
    const note = node(
      line,
      "span",
      "Tidewright   /   " + d.name + "   ·   Local match autosave",
    );
    player(root, d, signal, (s) => (note.textContent = s), true);
  }
  function edit(root, signal) {
    let d = get(),
      undo = [],
      redo = [],
      mode = "Board",
      active = 0,
      paint = 0,
      color = "#ffcc65",
      tool = "Pencil",
      drag = false,
      frame,
      hover = -1;
    const wrap = node(root, "div", "", "atelier tide-editor");
    const bar = node(wrap, "div", "", "level-bar");
    const name = node(bar, "input");
    name.title = "Chart name";
    name.value = d.name;
    name.maxLength = 80;
    name.onchange = () => {
      remember();
      d.name = name.value.trim() || "Untitled";
      name.value = d.name;
      save();
    };
    const vault = node(bar, "select");
    vault.title = "Saved charts";
    function list() {
      vault.replaceChildren();
      node(vault, "option", "Saved charts").value = "";
      for (const k of Object.keys(localStorage).filter((k) =>
        k.startsWith("tide/chart/"),
      ))
        node(vault, "option", k.slice(11)).value = k;
    }
    list();
    vault.onchange = () => {
      if (vault.value)
        guard(() => {
          const doc = valid(JSON.parse(localStorage[vault.value]));
          remember();
          load(doc);
          vault.value = "";
        });
    };
    button(bar, "Save", () =>
      guard(() => {
        valid(d);
        localStorage["tide/chart/" + d.name] = JSON.stringify(d);
        list();
        note("Saved " + d.name);
      }),
    );
    const back = button(bar, "Undo", () => history(undo, redo)),
      next = button(bar, "Redo", () => history(redo, undo));
    const run = button(bar, "▶  Play", () => {
      if (frame) {
        output.hidden = false;
        frame.remove();
        frame = null;
        grid.hidden = false;
        run.textContent = "▶  Play";
        for (const el of bar.children) el.disabled = false;
        save();
        return;
      }
      guard(() => {
        valid(d);
        frame = player(wrap, d, signal, (text) => {
          output.hidden = false;
          note(text);
        });
        output.hidden = true;
        grid.hidden = true;
        run.textContent = "■  Stop";
        for (const el of bar.children) el.disabled = el !== run;
      });
    });
    run.className = "primary";
    const file = node(bar, "input");
    file.type = "file";
    file.hidden = true;
    file.accept = ".json";
    file.onchange = async () => {
      const f = file.files[0];
      file.value = "";
      if (!f) return;
      try {
        if (f.size > 800000) throw Error("Chart file too large");
        const v = valid(JSON.parse(await f.text()));
        remember();
        load(v);
      } catch (e) {
        note(e.message);
      }
    };
    button(bar, "Import", () => file.click());
    button(bar, "Export JSON", () =>
      guard(() =>
        downloadFile(
          d.name + ".json",
          JSON.stringify(valid(d)),
          "application/json",
        ),
      ),
    );
    button(bar, "Build HTML", () =>
      guard(() =>
        downloadFile(
          d.name + ".html",
          standalone(source(d), html, css),
          "text/html",
        ),
      ),
    );
    const grid = node(wrap, "div", "", "tide-grid"),
      left = node(grid, "section", "", "tide-pane"),
      middle = node(grid, "div", "", "tide-view"),
      right = node(grid, "section", "", "tide-pane");
    const tabs = node(middle, "div", "", "level-tabs"),
      buttons = {};
    for (const k of ["Board", "Pixel art", "Code"])
      buttons[k] = button(tabs, k, () => {
        mode = k;
        refresh();
      });
    const surface = node(middle, "div", "", "tide-surface");
    const board = node(surface, "canvas");
    board.width = 900;
    board.height = 720;
    const pad = node(surface, "canvas");
    pad.width = 576;
    pad.height = 576;
    pad.className = "pixel-pad";
    const code = node(surface, "textarea");
    code.setAttribute("aria-label", "Tidewright source");
    code.value = d.source;
    code.spellcheck = false;
    code.maxLength = 150000;
    code.oninput = () => {
      d.source = code.value;
      save();
    };
    const output = node(wrap, "div", "", "level-output");
    function note(text) {
      output.textContent = text;
    }
    function guard(fn) {
      try {
        fn();
      } catch (err) {
        note(err.message);
      }
    }
    function remember() {
      undo.push(structuredClone(d));
      if (undo.length > 48) undo.shift();
      redo = [];
    }
    function history(a, b) {
      if (!a.length) return;
      b.push(d);
      load(a.pop());
    }
    function load(v) {
      current = d = v;
      name.value = d.name;
      code.value = d.source;
      refresh();
    }
    function save() {
      back.disabled = !undo.length;
      next.disabled = !redo.length;
      guard(() => {
        localStorage[key] = JSON.stringify(d);
      });
    }
    function tileAt(e) {
      const b = board.getBoundingClientRect();
      return Tide.hit(
        ((e.clientX - b.left) * 900) / b.width,
        ((e.clientY - b.top) * 720) / b.height,
      );
    }
    function draw() {
      if (mode === "Pixel art") {
        const c = pad.getContext("2d");
        c.clearRect(0, 0, 576, 576);
        for (let i = 0; i < 576; i++) {
          c.fillStyle = (i + Math.floor(i / 24)) % 2 ? "#253341" : "#304050";
          c.fillRect((i % 24) * 24, Math.floor(i / 24) * 24, 24, 24);
        }
        Tide.sprite(c, d.art[active], 0, 0, 24);
        c.strokeStyle = "#10192245";
        c.lineWidth = 1;
        for (let i = 0; i <= 24; i++) {
          c.beginPath();
          c.moveTo(i * 24, 0);
          c.lineTo(i * 24, 576);
          c.moveTo(0, i * 24);
          c.lineTo(576, i * 24);
          c.stroke();
        }
        for (const cv of wrap.querySelectorAll("[data-art]")) {
          const a = cv.getContext("2d");
          a.clearRect(0, 0, 24, 24);
          Tide.sprite(a, d.art[+cv.dataset.art], 0, 0);
        }
      } else if (mode === "Board")
        Tide.draw(board.getContext("2d"), d, Tide.start(d, 4), -1, true, hover);
    }
    function brush(i) {
      if (i < 0) return;
      if (paint === 4 && d.homes.includes(i))
        return note("Move this home port before placing an exchange.");
      if (
        paint !== 4 &&
        paint < 5 &&
        d.tiles[i] === 4 &&
        d.tiles.filter((k) => k === 4).length === 1
      )
        return note("Add another exchange before replacing this one.");
      if (paint < 5) d.tiles[i] = paint;
      else {
        if (d.tiles[i] === 4)
          return note("Home ports need a producing island.");
        const idx = paint - 5,
          old = d.homes.indexOf(i);
        if (old !== -1) d.homes[old] = d.homes[idx];
        d.homes[idx] = i;
      }
      draw();
    }
    board.onpointerdown = (e) => {
      if (tileAt(e) < 0) return;
      remember();
      drag = true;
      board.setPointerCapture(e.pointerId);
      brush(tileAt(e));
    };
    board.onpointermove = (e) => {
      const i = tileAt(e);
      if (hover === i) return;
      hover = i;
      if (drag && paint < 5) brush(i);
      else draw();
    };
    board.onlostpointercapture = () => {
      drag = false;
      save();
    };
    function artIcon(p, i) {
      const c = node(p, "canvas");
      c.width = c.height = 24;
      c.dataset.art = i;
      Tide.sprite(c.getContext("2d"), d.art[i], 0, 0);
    }
    function numeric(label, field, l, h) {
      const box = node(right, "label", label);
      const v = node(box, "input");
      v.type = "number";
      v.value = d[field];
      v.min = l;
      v.max = h;
      v.onchange = () => {
        remember();
        d[field] = RoloEngine.clamp(Math.trunc(+v.value), l, h);
        v.value = d[field];
        draw();
        save();
      };
    }
    const swatches = [
      "#18263d",
      "#384b67",
      "#5588a6",
      "#a8e3dd",
      "#ffefd0",
      "#ffffff",
      "#5dbc80",
      "#9ccc50",
      "#26775e",
      "#be6840",
      "#ffcc65",
      "#fa8b48",
      "#ed5153",
      "#964365",
      "#856ddd",
      "#e59dd2",
    ];
    let last = null;
    function pixel(x, y) {
      if (x < 0 || y < 0 || x > 23 || y > 23) return;
      const i = x + y * 24,
        a = d.art[active],
        col = tool === "Eraser" ? null : color;
      if (tool === "Pick") {
        if (a[i]) color = a[i];
        tool = "Pencil";
        refresh();
        return;
      }
      if (tool === "Fill") {
        const old = a[i],
          todo = [i];
        if (old === col) return;
        while (todo.length) {
          const j = todo.pop();
          if (j < 0 || j >= 576 || a[j] !== old) continue;
          a[j] = col;
          if (j % 24) todo.push(j - 1);
          if (j % 24 < 23) todo.push(j + 1);
          todo.push(j - 24, j + 24);
        }
      } else a[i] = col;
    }
    function pen(e) {
      const b = pad.getBoundingClientRect(),
        x = Math.floor((24 * (e.clientX - b.left)) / b.width),
        y = Math.floor((24 * (e.clientY - b.top)) / b.height);
      if (last && ["Pencil", "Eraser"].includes(tool)) {
        const [u, v] = last,
          n = Math.max(Math.abs(x - u), Math.abs(y - v));
        for (let i = 1; i <= n; i++)
          pixel(
            Math.round(u + ((x - u) * i) / n),
            Math.round(v + ((y - v) * i) / n),
          );
      } else pixel(x, y);
      last = [x, y];
      draw();
    }
    pad.onpointerdown = (e) => {
      remember();
      last = null;
      drag = ["Pencil", "Eraser"].includes(tool);
      pad.setPointerCapture(e.pointerId);
      pen(e);
    };
    pad.onpointermove = (e) => {
      if (drag) pen(e);
    };
    pad.onlostpointercapture = () => {
      drag = false;
      last = null;
      save();
    };
    function refresh() {
      for (const [k, b] of Object.entries(buttons))
        b.classList.toggle("selected", k === mode);
      left.replaceChildren();
      right.replaceChildren();
      board.hidden = mode !== "Board";
      pad.hidden = mode !== "Pixel art";
      code.hidden = mode !== "Code";
      if (mode === "Board") {
        node(left, "h3", "Island brush");
        for (let i = 0; i < 9; i++) {
          if (i === 5) node(left, "h3", "Starting ports");
          const b = button(
            left,
            i < 5 ? Tide.names[i] : "P" + (i - 4) + "  ·  " + Tide.crews[i - 5],
            () => {
              paint = i;
              refresh();
            },
          );
          if (i < 5) artIcon(b, i);
          if (i === paint) b.className = "selected";
        }
        node(right, "h3", "Match settings");
        numeric("Prestige target", "goal", 5, 40);
        numeric("Round limit", "rounds", 5, 40);
        numeric("Map seed", "seed", 1, 999999);
        button(right, "Regenerate chart", () => {
          remember();
          const { tiles, homes } = Tide.chart(d.seed);
          Object.assign(d, { tiles, homes });
          refresh();
        });
        node(
          right,
          "p",
          "Regenerating keeps your artwork and rules. Each home port must produce a good.",
        );
        button(right, "Draw sprites", () => {
          mode = "Pixel art";
          refresh();
        });
        note(
          "Paint islands by dragging, or pick a starting port and click a new location. Play tests the current draft.",
        );
      } else if (mode === "Pixel art") {
        node(left, "h3", "Sprites  /  24 × 24");
        Tide.names.forEach((v, i) => {
          const b = button(left, v, () => {
            active = i;
            refresh();
          });
          artIcon(b, i);
          if (i === active) b.className = "selected";
        });
        node(right, "h3", Tide.names[active]);
        const row = node(right, "div", "", "pixel-buttons");
        for (const t of ["Pencil", "Eraser", "Fill", "Pick"]) {
          const b = button(row, t, () => {
            tool = t;
            refresh();
          });
          if (tool === t) b.className = "selected";
        }
        const custom = node(right, "input");
        custom.type = "color";
        custom.value = color;
        custom.title = "Brush color";
        custom.oninput = () => (color = custom.value);
        const palette = node(right, "div", "", "pixel-swatches");
        for (const hex of swatches) {
          const b = button(palette, "", () => {
            custom.value = color = hex;
            tool = "Pencil";
            refresh();
          });
          b.title = hex;
          const chip = node(b, "canvas");
          chip.width = chip.height = 22;
          const g = chip.getContext("2d");
          g.fillStyle = hex;
          g.fillRect(0, 0, 22, 22);
        }
        function transform(fn) {
          remember();
          d.art[active] = fn(d.art[active]);
          draw();
          save();
        }
        button(right, "Mirror", () =>
          transform((a) => a.map((_, i) => a[i + 23 - 2 * (i % 24)])),
        );
        button(right, "Clear sprite", () =>
          transform(() => Array(576).fill(null)),
        );
        button(right, "Restore original", () =>
          transform(() => Tide.defaultArt()[active]),
        );
        const upload = node(right, "input");
        upload.type = "file";
        upload.hidden = true;
        upload.accept = "image/png,image/jpeg,image/webp";
        upload.onchange = async () => {
          const f = upload.files[0];
          upload.value = "";
          if (!f) return;
          if (
            f.size > 8000000 ||
            !["image/png", "image/jpeg", "image/webp"].includes(f.type)
          )
            return note("Choose a PNG, JPEG or WebP under 8 MB.");
          try {
            const img = await createImageBitmap(f),
              cv = document.createElement("canvas");
            cv.width = cv.height = 24;
            const c = cv.getContext("2d"),
              k = 24 / Math.max(img.width, img.height);
            c.imageSmoothingEnabled = false;
            c.drawImage(
              img,
              (24 - k * img.width) / 2,
              (24 - k * img.height) / 2,
              k * img.width,
              k * img.height,
            );
            img.close();
            const pixels = c.getImageData(0, 0, 24, 24).data;
            transform(() =>
              Array.from({ length: 576 }, (_, i) =>
                pixels[i * 4 + 3] < 128
                  ? null
                  : "#" +
                    Array.from(pixels.slice(i * 4, i * 4 + 3))
                      .map((n) => n.toString(16).padStart(2, "0"))
                      .join(""),
              ),
            );
            note("Imported locally. Transparent pixels remain empty.");
          } catch {
            note("Could not decode image.");
          }
        };
        button(right, "Import image", () => upload.click());
        button(right, "Export PNG", () =>
          left
            .querySelector('[data-art="' + active + '"]')
            .toBlob((blob) =>
              downloadFile(Tide.names[active] + ".png", blob, "image/png"),
            ),
        );
        note(
          "Draw directly on the grid. Import your own PNG, JPEG or WebP to fit 24 × 24. Undo reverses a whole stroke.",
        );
      } else {
        node(left, "h3", "Rules");
        node(
          left,
          "p",
          "Edit the complete game factory. Board settings and sprites are supplied separately.",
        );
        node(right, "h3", "Quick jump");
        for (const fn of ["start", "check", "act", "policy", "draw", "mount"])
          button(right, fn + "()", () => {
            const i = code.value.indexOf("function " + fn + "(");
            if (i >= 0) {
              code.focus();
              code.setSelectionRange(i, i + fn.length + 9);
              code.scrollTop =
                (code.value.slice(0, i).split("\n").length - 3) * 20;
            }
          });
        note(
          "Play runs this source in a sandboxed preview. Stop returns to the editor.",
        );
      }
      draw();
      save();
    }
    refresh();
  }
  function openSaved(k, go) {
    current = valid(JSON.parse(localStorage[k]));
    LevelDesk.open("tide", 1, go);
  }
  return { get, preview, play, edit, source, fresh, openSaved };
})();
