const { chromium, _electron } = require("playwright");
const server = require("../offline");
const { pathToFileURL } = require("node:url");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const assert = require("node:assert/strict");
async function test(p, label, folder) {
  p.setDefaultTimeout(16000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const shot = async (n) => {
    if (process.env.LEVEL_SHOTS && label === "Chrome")
      await p.screenshot({
        path: path.join(process.env.LEVEL_SHOTS, n + ".png"),
      });
  };
  await click("Projects");
  await shot("Library");
  await p.locator(".project-actions .primary").nth(2).click();
  await shot("Chart");
  const canvas = p.locator(".tide-surface canvas").first();
  await click("Copper");
  const bounds = await canvas.boundingBox();
  await p.mouse.click(
    bounds.x + (bounds.width * 285) / 900,
    bounds.y + (bounds.height * 65) / 720,
  );
  const draft = () => p.evaluate(() => JSON.parse(localStorage["tide/draft"]));
  assert.equal((await draft()).tiles[0], 2);
  await click("Pixel art");
  await shot("Pixel-art");
  const pad = p.locator(".pixel-pad");
  await pad.click({ position: { x: 4, y: 4 } });
  assert.equal((await draft()).art[0][0], "#ffcc65");
  await click("Undo");
  assert.equal((await draft()).art[0][0], null);
  await click("Redo");
  assert.equal((await draft()).art[0][0], "#ffcc65");
  const png = await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 8;
    const g = c.getContext("2d");
    g.fillStyle = "#be5833";
    g.fillRect(0, 0, 8, 8);
    return c.toDataURL().split(",")[1];
  });
  await p
    .locator(".tide-pane input[type=file]")
    .setInputFiles({
      name: "fixture.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
  await p.waitForFunction(
    () => JSON.parse(localStorage["tide/draft"]).art[0][0] === "#be5833",
  );
  assert.ok((await draft()).art[0].every((c) => c === "#be5833"));
  await click("Save");
  await click("▶  Play");
  const f = p.frameLocator("iframe"),
    action = (name) => f.getByRole("button", { name, exact: true }).click();
  await f.locator("section select").nth(0).selectOption("0");
  await f.locator("section select").nth(1).selectOption("1");
  await action("Begin voyage");
  await action("Trade");
  await action("Propose trade");
  await action("Accept");
  await action("End turn");
  await action("Take the helm");
  await action("End turn");
  await action("Take the helm");
  await f.getByText(/Round 2 of/).waitFor();
  await click("■  Stop");
  await click("Undo");
  await click("Save");
  await click("Projects");
  await p
    .locator(".saved-row")
    .filter({ hasText: "Saffron" })
    .getByRole("button", { name: "Edit level" })
    .click();
  await click("▶  Play");
  await action("Begin voyage");
  await action("End turn");
  await f.getByText(/Round 2 of/).waitFor();
  await click("■  Stop");
  if (label === "Chrome") {
    const result = p.waitForEvent("download");
    await click("Build HTML");
    const game = path.join(folder, "Tidewright.html");
    await (await result).saveAs(game);
    const tab = await p.context().newPage();
    tab.setDefaultTimeout(10000);
    await tab.setViewportSize({ width: 1400, height: 840 });
    await tab.goto(pathToFileURL(game).href);
    const view = tab.frameLocator("iframe");
    await view.getByText("Begin voyage").click();
    const map = view.locator("main canvas");
    await map.waitFor();
    if (process.env.LEVEL_SHOTS)
      await tab.screenshot({
        path: path.join(process.env.LEVEL_SHOTS, "Tidewright.png"),
      });
    await view.getByRole("button", { name: "Orders" }).click();
    await view.getByText(/Deliver at your port/).waitFor();
    await tab.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    label,
    "art edits, PNG import, turn handoff, trading, save and match passed",
  );
}
async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tide-check-"));
  let b, app;
  try {
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    b = await chromium.launch({ channel: "chrome", args: ["--disable-gpu"] });
    const ctx = await b.newContext({ viewport: { width: 1440, height: 940 } });
    const p = await ctx.newPage();
    await p.goto("http://127.0.0.1:" + server.address().port);
    await test(p, "Chrome", dir);
    await b.close();
    b = null;
    app = await _electron.launch({ args: ["--user-data-dir=" + dir, "."] });
    await test(await app.firstWindow(), "Electron", dir);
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
