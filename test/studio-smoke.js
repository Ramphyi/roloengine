const { chromium, _electron } = require("playwright");
const server = require("../offline");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
async function check(p, label) {
  p.setDefaultTimeout(14000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
  });
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const shot = async (name) => {
    if (process.env.STUDIO_SHOTS && label === "Chrome")
      await p.screenshot({
        path: path.join(process.env.STUDIO_SHOTS, name + ".png"),
      });
  };
  await click("Projects");
  await shot("Studio");
  const order = await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 960;
    c.height = 540;
    const ctx = c.getContext("2d");
    return [
      [2, 6],
      [6, 2],
    ].map((set) => {
      const m = Rolo3D.frame(ctx, { x: 0, y: 0, z: 0, pitch: 0, yaw: 0 });
      for (const d of set) {
        m.tag(d);
        m.box(0, -0.5, d, 1, 1, 1, 0x775599);
      }
      m.finish();
      return m.pick(0.5, 0.5);
    });
  });
  assert.deepEqual(order, [2, 2]);
  for (const game of ["Slipstream", "Lantern Vale"]) {
    await click(game);
    await p.keyboard.down("w");
    await p.waitForFunction(
      () =>
        parseInt(document.querySelector(".st-controls code").textContent) > 65,
    );
    await p.keyboard.up("w");
    await shot(game.replace(" ", "-"));
    await p.keyboard.press("p");
    await click("Inspector");
    await p.locator('[title="Render resolution"]').selectOption("1440");
    assert.equal(
      await p.locator(".st-stage canvas").getAttribute("height"),
      "810",
    );
    await p.locator('[title="Render resolution"]').selectOption("720");
    await click("Save");
    await click("Restart");
    await click("Load");
    await p.getByText("Verified recording", { exact: false }).waitFor();
    await click("Sample run");
    const slider = p.locator("input[type=range]");
    await p.waitForFunction(
      () => Number(document.querySelector("input[type=range]").max) > 1000,
    );
    await slider.evaluate((el) => {
      el.value = el.max;
      el.dispatchEvent(new Event("input"));
    });
    await p.waitForFunction(
      () => document.querySelector(".st-controls button").disabled,
    );
    assert.match(
      await p.locator(".st-details pre").innerText(),
      /Finish|The five lights/,
    );
    await slider.evaluate((el) => {
      el.value = 300;
      el.dispatchEvent(new Event("input"));
    });
    await p.waitForFunction(() =>
      document
        .querySelector(".st-controls code")
        .textContent.startsWith("300 /"),
    );
    await click("Step");
    await p.waitForFunction(() =>
      document
        .querySelector(".st-controls code")
        .textContent.startsWith("301 /"),
    );
    await p.locator('.st-details input[type="number"]').fill("30");
    await click("Replay");
    await p.waitForFunction(
      () =>
        document
          .querySelector(".st-controls code")
          .textContent.startsWith("30 /") &&
        document.querySelector(".st-controls button").innerText === "Play",
    );
  }
  for (const game of ["Slipstream", "Lantern Vale"]) {
    await click(game);
    await click("Edit code");
    await click("Run");
    await p.waitForFunction(() =>
      document.querySelector(".st-console").innerText.includes("Game ready"),
    );
    assert.match(await p.locator(".st-console").innerText(), new RegExp(game));
    await p.frameLocator("iframe").locator("canvas").click();
    await p.keyboard.down("w");
    await p.waitForTimeout(200);
    await p.keyboard.up("w");
  }
  await click("Scene editor");
  await shot("Editor");
  const tree = p.locator(".ed-tree button");
  const count = await tree.count();
  await click("+ Add");
  assert.equal(await tree.count(), count + 1);
  await click("Undo");
  assert.equal(await tree.count(), count);
  await click("Redo");
  await click("Undo");
  await p.locator('[title="Project name"]').fill("Fixture");
  await p.locator('[title="Project name"]').blur();
  await click("Script");
  const script = p.locator(".ed-code textarea");
  await script.fill(
    (await script.inputValue()) + '\nconsole.log("custom scene ready")',
  );
  await click("Save");
  await p.locator('[title="Saved projects"]').selectOption("empty");
  assert.equal(await tree.count(), 0);
  await p.locator('[title="Saved projects"]').selectOption("scene/Fixture");
  assert.equal(await tree.count(), count);
  await click("Output");
  await click("▶  Play");
  await p.waitForFunction(() =>
    document
      .querySelector(".ed-code pre")
      .innerText.includes("custom scene ready"),
  );
  await p.frameLocator("iframe").locator("canvas").click();
  await p.keyboard.down("w");
  await p.waitForTimeout(380);
  await p.keyboard.up("w");
  await click("■  Stop");
  assert.equal(await tree.count(), count);
  if (label === "Chrome") {
    const result = p.waitForEvent("download");
    await click("Build HTML");
    await click("Download HTML");
    const file = await result;
    const standalone = await p.context().newPage();
    standalone.setDefaultTimeout(4000);
    const ready = standalone.waitForEvent("console", (m) =>
      m.text().includes("custom scene ready"),
    );
    const output = path.join(path.dirname(await file.path()), "preview.html");
    await file.saveAs(output);
    await standalone.goto("file://" + output);
    await ready;
    await standalone.frameLocator("iframe").locator("canvas").click();
    await standalone.close();
  }
  await click("Script lab");
  await click("Return to draft");
  await click("Run");
  const f = p.frameLocator("iframe");
  await f.locator("button").click();
  const out = p.locator(".st-console");
  assert.match(await out.innerText(), /Count 1/);
  await click("Inspect DOM");
  await p.waitForFunction(() =>
    document.querySelector(".st-console").innerText.includes("article"),
  );
  await shot("Web-Lab");
  await click("3D example");
  await click("Run");
  await p
    .waitForFunction(
      () =>
        document.querySelector(".st-console").innerText.includes("Triangles"),
      null,
      { timeout: 3500 },
    )
    .catch(async (e) => {
      console.log(await out.innerText());
      throw e;
    });
  await shot("3D-Lab");
  await click("Return to draft");
  await click("JS");
  await p
    .locator("textarea")
    .fill(
      'console.log(typeof require, typeof window.browser, typeof process);throw Error("fixture error")',
    );
  await click("Run");
  await p.waitForFunction(() =>
    document.querySelector(".st-console").innerText.includes("fixture error"),
  );
  assert.match(await out.innerText(), /undefined undefined undefined/);
  await click("Slipstream");
  await p.locator(".st-stage canvas").waitFor();
  assert.deepEqual(
    errors.filter((e) => !e.includes("fixture error")),
    [],
  );
  console.log(label, "3D gameplay, recorded sessions, DOM and code lab passed");
}
async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-"));
  let b, app;
  try {
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    b = await chromium.launch({ channel: "chrome", args: ["--disable-gpu"] });
    const ctx = await b.newContext({ viewport: { width: 1360, height: 910 } });
    const p = await ctx.newPage();
    await p.goto("http://127.0.0.1:" + server.address().port);
    await check(p, "Chrome");
    app = await _electron.launch({ args: ["--user-data-dir=" + dir, "."] });
    await check(await app.firstWindow(), "Electron");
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
