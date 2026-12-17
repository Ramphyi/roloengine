"use strict";
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
require("../build");
async function run() {
  const dir =
    process.env.GAME_OUTPUT ||
    fs.mkdtempSync(path.join(os.tmpdir(), "rolo-journey-"));
  const record = process.env.DEMO_DIR;
  const video = record
    ? { recordVideo: { dir: record, size: { width: 1440, height: 900 } } }
    : {};
  const browser = await chromium.launch({
    slowMo: record ? 130 : 0,
    channel: "chrome",
    args: ["--disable-gpu"],
  });
  const errors = [];
  function watch(page) {
    page.setDefaultTimeout(14000);
    page.on("pageerror", (err) => {
      if (!err.message.includes("check error mapping"))
        errors.push(err.message);
    });
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    page.on("console", (m) => {
      if (m.type() === "error" && !m.text().includes("check error mapping"))
        errors.push(m.text());
    });
  }
  try {
    const p = await browser.newPage({
      offline: true,
      viewport: { width: 1440, height: 900 },
      ...video,
    });
    watch(p);
    const hold = async (page, ms = 850) => {
      if (record) await page.waitForTimeout(ms);
    };
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    const shot = async (name, page = p) => {
      await hold(page, name === "Victory" ? 2300 : 1350);
      if (process.env.GAME_OUTPUT)
        await page.screenshot({ path: path.join(dir, name + ".png") });
    };
    const file = (name) => pathToFileURL(path.resolve(name)).href;
    const field = (title) => p.getByTitle(title, { exact: true });
    await p.goto(file("dist/Rolo.html"));
    await shot("Editor");
    await click("+ New");
    await field("Game title").fill("Beacon Trail");
    await field("Landscape").selectOption("Highlands");
    await field("Crystals").fill("1");
    await field("Seed").fill("349");
    await shot("Create");
    await click("Create game");
    const initial = await p.evaluate(() =>
      JSON.parse(localStorage["scene/Beacon Trail"]),
    );
    assert.equal(initial.objects.filter((o) => o.kind === "Crystal").length, 1);
    const canvas = p.locator(".ed-view canvas"),
      b = await canvas.boundingBox();
    const x = b.x + b.width * 0.63,
      y = b.y + b.height * 0.56;
    await click("Terrain");
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 30, y + 22, { steps: 5 });
    await p.mouse.up();
    await field("Terrain operation").selectOption("Paint");
    await field("Terrain material").selectOption({ label: "Dune" });
    await p.mouse.click(x, y);
    await shot("Terrain");
    await click("Done");
    const fir = p.locator(".asset-shelf button").filter({ hasText: /^Fir$/ });
    await fir.dragTo(canvas, {
      targetPosition: { x: b.width * 0.37, y: b.height * 0.58 },
    });
    assert.equal(
      await p.locator(".ed-tree button").count(),
      initial.objects.length + 1,
    );
    await field("Object name").fill("West fir");
    await field("Object name").blur();
    await field("Search assets").fill("Crystal");
    for (const z of [-1.17, 0.82]) {
      await p
        .locator(".asset-shelf button")
        .filter({ hasText: "Crystal" })
        .click();
      await p.locator("[data-field=z]").fill(String(z));
      await p.locator("[data-field=z]").blur();
    }
    await field("Search assets").fill("");
    await click("Game settings");
    await field("Movement speed").fill("4.8");
    await field("Victory message").fill("You found the beacon!");
    await field("Objective").fill("Follow the path north");
    await hold(p);
    await click("Apply");
    await click("Script");
    const code = p.getByLabel("Game script");
    await code.fill(
      (await code.inputValue())
        .replace(
          "world.message = world.settings.victory;",
          "world.message = world.settings.victory;\n    world.message += ' 3/3';",
        )
        .replace("1.6", "1.8"),
    );
    await hold(p);
    await click("Save");
    if (!record) {
      const correctScript = await code.inputValue();
      await code.fill(correctScript + "\nthrow Error('check error mapping')");
      await click("▶  Play");
      await click("Go to error");
      assert.equal(
        await code.evaluate((el) =>
          el.value.substring(el.selectionStart, el.selectionEnd),
        ),
        "throw Error('check error mapping')",
      );
      await code.fill(correctScript);
      await field("Object name").fill("Draft pickup");
      await field("Object name").blur();
      await field("Saved projects").selectOption("new");
      await field("Saved projects").selectOption("recovery/Beacon Trail");
      await p
        .locator(".ed-tree button")
        .filter({ hasText: "Draft pickup" })
        .waitFor();
    }
    await p.reload();
    await field("Saved projects").selectOption("scene/Beacon Trail");
    await click("▶  Play");
    await p
      .frameLocator("iframe")
      .locator("canvas[data-state=playing]")
      .waitFor();
    await p.waitForFunction(() =>
      document
        .querySelector(".view-footer code")
        .textContent.includes("Playing"),
    );
    await hold(p, 1200);
    await click("■  Stop");
    await click("Build HTML");
    await p.getByText("This version ran in Play", { exact: false }).waitFor();
    await shot("Export");
    async function download(label, ext) {
      const event = p.waitForEvent("download");
      await click(label);
      const item = await event,
        dest = path.join(dir, "Beacon Trail." + ext);
      assert.equal(item.suggestedFilename(), path.basename(dest));
      await item.saveAs(dest);
      return dest;
    }
    const source = await download("Download project", "json");
    const packageFile = await download("Download HTML", "html");
    const doc = JSON.parse(fs.readFileSync(source, "utf8"));
    assert.notDeepEqual(doc.terrain.height, initial.terrain.height);
    assert.notDeepEqual(doc.terrain.paint, initial.terrain.paint);
    assert.ok(doc.objects.some((o) => o.name === "West fir"));
    assert.equal(doc.objects.filter((o) => o.kind === "Crystal").length, 3);
    assert.equal(doc.settings.speed, 4.8);
    assert.match(doc.script, /3\/3/);
    if (!record) {
      await field("Saved projects").selectOption("empty");
      await p.locator('[accept=".json"]').setInputFiles(source);
      await p
        .locator(".ed-tree button")
        .filter({ hasText: "West fir" })
        .waitFor();
    }
    await p.close();
    if (record) await p.video().saveAs(path.join(record, "editor.webm"));
    const game = await browser.newPage({
      offline: true,
      viewport: { width: 1440, height: 900 },
      ...video,
    });
    watch(game);
    await game.goto(file(packageFile));
    const f = game.frameLocator("iframe"),
      view = f.locator("canvas");
    await f.locator("canvas[data-state=title]").waitFor();
    await shot("Title", game);
    await game.bringToFront();
    await view.click();
    await f.locator("canvas[data-state=playing]").waitFor();
    await view.focus();
    await hold(game, 950);
    await game.keyboard.down("w");
    await f
      .locator("canvas[data-state=won]")
      .waitFor()
      .catch(async (err) => {
        console.log(
          await view.evaluate((c) => [
            c.dataset.state,
            c.dataset.score,
            document.activeElement.tagName,
          ]),
          errors,
        );
        throw err;
      });
    await game.keyboard.up("w");
    await shot("Victory", game);
    assert.equal(await view.getAttribute("data-score"), "3");
    assert.equal(
      await view.getAttribute("aria-label"),
      "You found the beacon! 3/3",
    );
    await game.keyboard.press("Enter");
    await f.locator('canvas[data-state=playing][data-score="0"]').waitFor();
    await hold(game);
    await game.close();
    if (record) await game.video().saveAs(path.join(record, "game.webm"));
    assert.deepEqual(errors, []);
    console.log(
      record
        ? "Recorded creation and gameplay."
        : "Created, sculpted, painted, placed, scripted, saved, reopened, played, exported, reimported, won and restarted offline.",
    );
  } finally {
    await browser.close();
    if (!process.env.GAME_OUTPUT)
      fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
