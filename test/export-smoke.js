const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const assert = require("node:assert/strict");
require("../build");
async function run() {
  const b = await chromium.launch({
    channel: "chrome",
    args: ["--disable-gpu"],
  });
  try {
    for (const name of [
      "Slipstream",
      "Lantern-Vale",
      "Sky-Steps",
      "Breakwater",
      "Tidewright",
    ]) {
      const p = await b.newPage({ offline: true });
      const errors = [];
      p.on("pageerror", (err) => errors.push(err.message));
      p.setDefaultTimeout(7500);
      await p.goto(pathToFileURL(path.resolve("dist", name + ".html")).href);
      if (name === "Tidewright") {
        const f = p.frameLocator("iframe");
        await f.getByText("Begin voyage").click();
        await f.getByText("End turn").click();
        await f.getByText(/Round 2 of/).waitFor();
        assert.deepEqual(errors, []);
        console.log("Tidewright completed an offline round");
        await p.close();
        continue;
      }
      const canvas = p.frameLocator("iframe").locator("canvas");
      await canvas.click();
      const sample = () =>
        canvas.evaluate((c) => c.toDataURL("image/png").slice(-400));
      const before = await sample();
      await p.keyboard.down("w");
      await p.waitForTimeout(600);
      await p.keyboard.up("w");
      const after = await sample();
      assert.notEqual(before, after);
      assert.deepEqual(errors, []);
      console.log(name, "rendered offline and advanced");
      await p.close();
    }
  } finally {
    await b.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
