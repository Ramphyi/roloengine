const { chromium, _electron } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { pathToFileURL } = require("node:url");
const server = require("../offline");
async function check(p, desktop, dir) {
  p.setDefaultTimeout(12000);
  const errors = [];
  p.on("pageerror", (err) => {
    errors.push(err.message);
    console.log(err.message);
  });
  const click = (s) => {
    return p.getByRole("button", { name: s, exact: true }).click();
  };
  const shot = async (n) => {
    if (!desktop && process.env.LEVEL_SHOTS)
      await p.screenshot({
        path: path.join(process.env.LEVEL_SHOTS, n + ".png"),
      });
  };
  const status = p.locator(".level-output");
  const field = async (name, value) => {
    const n = p.getByTitle(name, { exact: true });
    await n.fill(String(value));
    await n.blur();
  };
  for (const [index, id] of ["race", "vale"].entries()) {
    const race = id === "race",
      title = race ? "Slipstream" : "Lantern Vale";
    await click("Projects");
    if (!index) await shot("Projects");
    await p.locator(".project-actions .primary").nth(index).click();
    await p.locator(".level-stage canvas").waitFor();
    await shot(title.replace(" ", "-"));
    await field("Level name", "Test " + id);
    const canvas = p.locator(".level-stage canvas");
    const count = await p.locator(".outliner h3").textContent();
    await click("+ Add");
    assert.notEqual(await p.locator(".outliner h3").textContent(), count);
    await p.getByTitle("Undo · Ctrl Z").click();
    assert.equal(await p.locator(".outliner h3").textContent(), count);
    await p.getByTitle("Redo · Ctrl Shift Z").click();
    await click("Delete");
    await click("Map");
    await shot(id + "-map");
    const b = await canvas.boundingBox();
    if (race) {
      await p
        .locator(".actor-list summary")
        .filter({ hasText: "Road" })
        .click();
      await click("Bend 08");
      const old = Number(await p.getByTitle("Map X").inputValue());
      await field("Map X", old + 25);
      await field("Left bank", 12);
      await field("Elevation", 4);
      await field("Road width ×", 1.25);
      await click("Player car");
      await field("Laps", 3);
      await field("Lane offset", 2);
    } else {
      await p.getByTitle("Viewport tool").selectOption("Raise");
      await field("Brush radius", 0);
      await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
      await p.getByTitle("Viewport tool").selectOption("Move");
      await click("Beacon 1");
      await field("Position X", 1);
    }
    await click("Scene");
    await click("Code");
    const src = p.getByLabel("Game source");
    const expr = race
      ? "levelData.points[8].left,levelData.points[8].y,levelData.laps,levelData.objects[0].x"
      : 'levelData.heights["0,0"],levelData.objects[1].x';
    const text =
      (await src.inputValue()) +
      '\nsetTimeout(()=>console.log("EDIT VERIFIED",' +
      expr +
      "),120)";
    await src.fill(text);
    await click("Save");
    assert.match(await status.textContent(), /Saved/);
    await click("▶  Play");
    const pattern = race ? "EDIT VERIFIED 12 4 3 2" : "EDIT VERIFIED 2 1";
    await p.waitForFunction(
      (msg) =>
        document.querySelector(".level-output").textContent.includes(msg),
      pattern,
    );
    await p.frameLocator("iframe").locator("canvas").click();
    await p.keyboard.down("w");
    await p.waitForTimeout(600);
    await p.keyboard.up("w");
    await click("Pause");
    await p.getByRole("button", { name: "Resume" }).waitFor();
    const tick = () => p.locator(".level-tabs code").innerText();
    const n = parseInt((await tick()).slice(5));
    await click("Step");
    await p.waitForFunction(
      (n) =>
        document.querySelector(".level-tabs code").textContent ===
        "Tick " + (n + 1),
      n,
    );
    await click("■  Stop");
    assert.equal(await src.inputValue(), text);
    await click("Reset level");
    await p.getByTitle("Open saved level").selectOption("level/Test " + id);
    await click("Code");
    assert.equal(await src.inputValue(), text);
    if (!desktop) {
      async function download(action, extension) {
        const dest = path.join(dir, id + extension);
        const file = p.waitForEvent("download");
        await click(action);
        await (await file).saveAs(dest);
        return dest;
      }
      const json = await download("Export JSON", ".json");
      await click("Reset level");
      await p.locator(".level-bar input[type=file]").setInputFiles(json);
      await p.waitForFunction(() =>
        document.querySelector(".level-output").innerText.startsWith("Opened"),
      );
      const game = await download("Build HTML", ".html");
      const tab = await p.context().newPage();
      const msg = tab.waitForEvent("console", {
        predicate: (m) => m.text().includes(pattern),
        timeout: 15000,
      });
      await tab.goto(pathToFileURL(game).href);
      await msg;
      await tab.close();
    }
    await click("Projects");
    await p.reload();
    await click("Projects");
    await p
      .locator(".st-top")
      .getByRole("button", { name: title, exact: true })
      .click();
    await click("Open in editor");
    await click("Code");
    assert.equal(await src.inputValue(), text);
    console.log(
      desktop ? "Electron" : "Chrome",
      id,
      "edited, stepped, saved and restored",
    );
  }
  assert.deepEqual(errors, []);
}
async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rolo-levels-"));
  let b, app;
  try {
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    b = await chromium.launch({ channel: "chrome", args: ["--disable-gpu"] });
    const ctx = await b.newContext({ viewport: { width: 1440, height: 940 } });
    const p = await ctx.newPage();
    await p.goto("http://127.0.0.1:" + server.address().port);
    await check(p, false, dir);
    await b.close();
    b = null;
    app = await _electron.launch({ args: ["--user-data-dir=" + dir, "."] });
    await check(await app.firstWindow(), true, dir);
  } finally {
    await app?.close();
    await b?.close();
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
