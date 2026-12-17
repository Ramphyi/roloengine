"use strict";
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const path = require("node:path"),
  assert = require("node:assert/strict");
require("../build");
async function run() {
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--disable-gpu"],
  });
  try {
    const p = await browser.newPage({
      offline: true,
      viewport: { width: 1440, height: 900 },
    });
    const errors = [];
    p.on("pageerror", (err) => errors.push(err.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    p.setDefaultTimeout(15000);
    await p.goto(pathToFileURL(path.resolve("dist/Rolo.html")).href);
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    const canvas = p.locator(".ed-view canvas");
    const tree = p.locator(".ed-tree button");
    if (process.env.WORKSPACE_SHOT)
      await p.screenshot({ path: process.env.WORKSPACE_SHOT });
    const count = await tree.count();
    const box = await canvas.boundingBox();
    // Locate the active player's red handle from the rendered pixels.
    const pt = await canvas.evaluate((c) => {
      const a = c.getContext("2d").getImageData(0, 0, 960, 540).data;
      let sx = 0,
        sy = 0,
        n = 0;
      for (let i = 0; i < a.length; i += 4)
        if (a[i] === 255 && a[i + 1] === 87 && a[i + 2] === 92) {
          sx += (i / 4) % 960;
          sy += Math.floor(i / 3840);
          n++;
        }
      return [sx / n, sy / n];
    });
    const x = box.x + (pt[0] * box.width) / 960,
      y = box.y + (pt[1] * box.height) / 540;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 55, y + 7, { steps: 5 });
    await p.mouse.up();
    assert.ok(+(await p.locator("[data-field=x]").inputValue()) > 0.25);
    assert.equal(+(await p.locator("[data-field=z]").inputValue()), -3);
    await click("Undo");
    await tree.nth(1).click({ modifiers: ["Shift"] });
    await click("Save as prefab");
    await p.locator(".asset-shelf button").first().click();
    assert.equal(await tree.count(), count + 2);
    await click("Undo");
    await p
      .locator('[accept=".obj"]')
      .setInputFiles({
        name: "Fin.obj",
        mimeType: "text/plain",
        buffer: Buffer.from("v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3"),
      });
    await tree.filter({ hasText: "Fin" }).waitFor();
    await p.getByTitle("Spin (degrees per second)").fill("25");
    await click("Save");
    await p.reload();
    assert.equal(await tree.count(), count + 1);
    await click("▶  Play");
    await p.waitForFunction(() =>
      document.querySelector(".view-footer").textContent.includes("Playing"),
    );
    await click("Pause");
    const tick = () =>
      p
        .locator(".view-footer code")
        .textContent()
        .then((s) => Number(s.match(/\d+/)[0]));
    await p.waitForFunction(() =>
      document.querySelector(".view-footer").textContent.includes("Paused"),
    );
    const t = await tick();
    await click("Step");
    await p.waitForFunction(
      (t) =>
        document
          .querySelector(".view-footer code")
          .textContent.startsWith("Tick " + (t + 1) + " "),
      t,
    );
    assert.equal(await tick(), t + 1);
    await click("■  Stop");
    assert.equal(await tree.count(), count + 1);
    for (const game of ["Slipstream", "Lantern Vale", "Tidewright"]) {
      await p.locator(".level-switch").getByText(game).click();
      await click("▶  Play");
      await p
        .frameLocator("iframe")
        .locator("canvas")
        .first()
        .waitFor({ state: "attached" });
      await click("■  Stop");
    }
    assert.deepEqual(errors, []);
    console.log(
      "Offline HTML editor passed axis drag, prefab, OBJ, reload, pause, step and all play frames",
    );
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
