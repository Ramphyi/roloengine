"use strict";
const { app, BrowserWindow, Menu } = require("electron");
const path = require("node:path");
app.enableSandbox();
app.disableHardwareAcceleration();
app.commandLine.appendSwitch("disable-background-networking");
app.whenReady().then(() => {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: "appMenu" },
      { role: "editMenu" },
      { role: "windowMenu" },
    ]),
  );
  const win = new BrowserWindow({
    width: 1420,
    height: 940,
    minWidth: 920,
    minHeight: 660,
    backgroundColor: "#101213",
    title: "Rolo Engine",
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      webSecurity: true,
    },
  });
  const web = win.webContents;
  web.on("will-navigate", (e) => e.preventDefault());
  web.setWindowOpenHandler(() => ({ action: "deny" }));
  const s = web.session;
  s.setPermissionCheckHandler(() => false);
  s.setPermissionRequestHandler((_, __, cb) => cb(false));
  s.webRequest.onBeforeRequest((d, cb) =>
    cb({
      cancel: !["file:", "blob:", "data:"].includes(new URL(d.url).protocol),
    }),
  );
  win.loadFile(path.join(__dirname, "ui/index.html"));
});
app.on("window-all-closed", () => app.quit());
