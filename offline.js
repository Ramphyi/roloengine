const http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path");
const types = {
  "coast.js": "text/javascript",
  "tide.js": "text/javascript",
  "tide-studio.js": "text/javascript",
  "levels.js": "text/javascript",
  "atelier.js": "text/javascript",
  "atelier.css": "text/css",
  "world.js": "text/javascript",
  "editor.js": "text/javascript",
  "traces.js": "text/javascript",
  "runner.html": "text/html",
  "runtime.js": "text/javascript",
  "mesh.js": "text/javascript",
  "race.js": "text/javascript",
  "vale.js": "text/javascript",
  "studio.js": "text/javascript",
  "index.html": "text/html",
  "style.css": "text/css",
  "engine.js": "text/javascript",
};
const server = http.createServer((req, res) => {
  if (req.url === "/favicon.ico") return res.writeHead(204).end();
  const file = req.url === "/" ? "index.html" : req.url.slice(1);
  if (!Object.hasOwn(types, file)) return res.writeHead(404).end();
  res.setHeader("Content-Type", types[file] + "; charset=utf-8");
  res.setHeader(
    "X-Frame-Options",
    file === "runner.html" ? "SAMEORIGIN" : "DENY",
  );
  fs.createReadStream(path.join(__dirname, "ui", file)).pipe(res);
});
if (require.main === module)
  server.listen(4173, "127.0.0.1", () =>
    console.log("Open http://127.0.0.1:4173 in Chrome"),
  );
module.exports = server;
