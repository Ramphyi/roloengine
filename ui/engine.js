"use strict";
function node(parent, tag, text, cls) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  parent.append(n);
  return n;
}
function button(parent, label, fn) {
  const b = node(parent, "button", label);
  b.onclick = fn;
  return b;
}
// Small line icons are drawn from local paths so the toolbar works offline.
function glyph(key) {
  const paths = {
    cube: "M12 2 3 7v10l9 5 9-5V7z M3 7l9 5 9-5M12 12v10M8 5l9 5",
    scene: "M12 2l10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5",
    edit: "M3 19l1-5L16 2l5 5L9 19l-6 2zM13 5l5 5M13 21h8",
    player:
      "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2Z",
    house: "M2 11l10-9 10 9M5 9v12h14V9M10 21v-7h4v7",
    boat: "M2 15h20l-4 5H6zM12 3v10H4zM15 5l5 7h-5z",
    tree: "M12 2l-7 9h3l-5 7h18l-5-7h3zM12 18v4",
    eye: "M2 12Q12 -3 22 12Q12 27 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    hide: "M3 3l18 18M3 9l-1 3q4 7 11 7M10 5q7-1 12 7l-2 3",
    gem: "M12 2 3 10l9 12 9-12zM3 10h18M12 2 9 10l3 12 3-12z",
    folder: "M2 5h8l2 3h10v12H2zM2 11h20",
    Undo: "M4 9h10q7 0 7 6t-7 6H9M9 4 4 9l5 5",
    Redo: "M20 9H10q-7 0-7 6t7 6h5M15 4l5 5-5 5",
    Save: "M4 3h13l4 4v14H3V3zM8 3v6h8V3M7 21v-8h10v8",
    Import: "M3 15v6h18v-6M12 3v13M7 11l5 5 5-5",
    Export: "M3 15v6h18v-6M12 16V3M7 8l5-5 5 5",
    Build: "M13 3h8v8M21 3 10 14M10 5H3v16h16v-7",
    Move: "M12 2v20M2 12h20M9 5l3-3 3 3M5 9l-3 3 3 3M19 9l3 3-3 3M9 19l3 3 3-3",
    Rotate: "M3 11a9 9 0 1 1 3 8M3 4v7h7",
    Scale: "M13 3h8v8M21 3 11 13M7 4H3v17h17v-5M4 13h7v7",
    Orbit: "M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 17C-1 11 19 1 22 7S5 23 2 17",
    Terrain: "M2 20 9 5l5 8 3-5 6 12zM6 12l4 1 2-3",
    Grid: "M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18",
    Frame:
      "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    Assets: "M10 3H3v7h7zM21 3h-7v7h7zM10 14H3v7h7zM21 14h-7v7h7z",
    Script: "M8 6l-6 6 6 6m8-12 6 6-6 6M14 3 10 21",
    Output: "M3 5l7 7-7 7m10 0h8",
    Inspector:
      "M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  };
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "glyph");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", paths[key] || paths.cube);
  svg.append(path);
  return svg;
}
const root = document.getElementById("workspace");
function openScene(key) {
  Studio.dispose();
  root.replaceChildren();
  Studio.mount(root, key, openScene);
  window.scrollTo(0, 0);
}
openScene("editor");
