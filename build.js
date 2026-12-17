"use strict";
// Assemble the same self-contained, sandboxed HTML used by the editor.
// This build reads only bundled source, never imported project scripts.
const fs = require("node:fs"),
  path = require("node:path");
const Levels = require("./ui/levels");
const out = path.join(__dirname, "dist");
fs.mkdirSync(out, { recursive: true });
const read = (file) =>
  fs.readFileSync(path.join(__dirname, "ui", file + ".js"), "utf8");
const source = [
  "runtime",
  "mesh",
  "coast",
  "world",
  "editor",
  "race",
  "vale",
  "tide",
  "tide-studio",
]
  .map(read)
  .join("\n;\n");
// Local source factories are pure. Use the actual declarations for serialization.
const bundle = Function(
  source +
    "\nreturn {TideStudio,tideStyle,engineSource,standalone,playFork,makeSlipstream,makeLanternVale,buildGame,World}",
)();
for (const [name, make] of [
  ["Slipstream", bundle.makeSlipstream],
  ["Lantern-Vale", bundle.makeLanternVale],
]) {
  fs.writeFileSync(
    path.join(out, name + ".json"),
    JSON.stringify(Levels.fresh(name === "Slipstream" ? "race" : "vale")),
  );
  const code =
    bundle.engineSource() +
    "\n;(" +
    bundle.playFork.toString() +
    ")(" +
    make.toString() +
    ",1);";
  fs.writeFileSync(path.join(out, name + ".html"), bundle.standalone(code));
}
fs.writeFileSync(
  path.join(out, "Sky-Steps.html"),
  bundle.buildGame(bundle.World.fresh()),
);
fs.writeFileSync(
  path.join(out, "Sky-Steps.json"),
  JSON.stringify(bundle.World.fresh(), null, 2),
);
const harbor = bundle.World.breakwater();
fs.writeFileSync(path.join(out, "Breakwater.html"), bundle.buildGame(harbor));
fs.writeFileSync(path.join(out, "Breakwater.json"), JSON.stringify(harbor));
const chart = bundle.TideStudio.fresh();
fs.writeFileSync(
  path.join(out, "Tidewright.html"),
  bundle.standalone(
    bundle.TideStudio.source(chart),
    '<div id="game"></div>',
    bundle.tideStyle,
  ),
);
fs.writeFileSync(path.join(out, "Tidewright.json"), JSON.stringify(chart));
console.log("Built five offline games in dist/");

// Embed the sandbox bootstrap separately. User scripts run only in the opaque frame.
const readUI = (file) =>
  fs.readFileSync(path.join(__dirname, "ui", file), "utf8");
const bootstrap = JSON.stringify(readUI("runner.html")).replaceAll(
  "<",
  "\\u003c",
);
const studio = readUI("index.html")
  .replace(
    "script-src 'self'; style-src 'self'; frame-src 'self'",
    "script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-src 'self' about:",
  )
  .replace(
    /<link rel="stylesheet" href="([^"]+)" \/>/g,
    (_, file) => "<style>" + readUI(file) + "</style>",
  )
  .replace(
    /<script src="([^"]+)"><\/script>/g,
    (_, file) =>
      "<script>" +
      readUI(file)
        .replaceAll(
          'frame.src = "runner.html";',
          () => "frame.srcdoc = " + bootstrap + ";",
        )
        .replace(/<\/script/gi, "<\\/script") +
      "</script>",
  );
fs.writeFileSync(path.join(out, "Rolo.html"), studio);
