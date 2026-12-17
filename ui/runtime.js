"use strict";
// One integer per simulation tick. No wall clock, DOM or random source in game updates.
function makeRoloEngine() {
  const keys = {
    ArrowUp: 1,
    KeyW: 1,
    ArrowDown: 2,
    KeyS: 2,
    ArrowLeft: 4,
    KeyA: 4,
    ArrowRight: 8,
    KeyD: 8,
    Space: 16,
    KeyE: 32,
    ShiftLeft: 64,
    ShiftRight: 64,
    KeyQ: 128,
    KeyR: 256,
  };
  const clamp = (v, l, h) => Math.max(l, Math.min(v, h));
  function noise(x, z, seed = 1) {
    let n =
      Math.imul(x, 374761393) +
      Math.imul(z, 668265263) +
      Math.imul(seed, 69069);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function digest(s) {
    const txt = JSON.stringify(s);
    let h = 2166136261;
    for (let i = 0; i < txt.length; i++)
      h = Math.imul(h ^ txt.charCodeAt(i), 16777619);
    return (h >>> 0).toString(16).padStart(8, "0");
  }
  const LIMIT = 60 * 60 * 30;
  class Timeline {
    constructor(game, seed = 1) {
      this.game = game;
      this.seed = seed;
      this.state = game.init(seed);
      this.frame = 0;
      this.inputs = [];
      this.checkpoints = new Map([[0, structuredClone(this.state)]]);
    }
    step(input, replay = false) {
      if (this.state.end || this.frame >= LIMIT) return false;
      if (replay) {
        if (this.frame >= this.inputs.length) return false;
        input = this.inputs[this.frame];
      } else {
        if (this.frame < this.inputs.length) {
          this.inputs.length = this.frame;
          for (const n of this.checkpoints.keys())
            if (n > this.frame) this.checkpoints.delete(n);
        }
        this.inputs.push(input);
      }
      this.game.update(
        this.state,
        input,
        input & ~(this.inputs[this.frame - 1] || 0),
        this.frame,
      );
      this.frame++;
      if (this.frame % 300 === 0)
        this.checkpoints.set(this.frame, structuredClone(this.state));
      return true;
    }
    seek(frame) {
      const target = clamp(Math.trunc(frame), 0, this.inputs.length);
      let n = target - (target % 300);
      while (n && !this.checkpoints.has(n)) n -= 300;
      this.state = structuredClone(this.checkpoints.get(n));
      this.frame = n;
      while (this.frame < target && this.step(0, true)) {}
    }
    pack() {
      return {
        version: 1,
        id: this.game.id,
        seed: this.seed,
        inputs: this.inputs.slice(0, this.frame),
        hash: digest(this.state),
      };
    }
    static restore(game, data) {
      if (
        data.version !== 1 ||
        game.id !== data.id ||
        !Number.isInteger(data.seed) ||
        data.seed < 1 ||
        data.seed > 9999 ||
        !Array.isArray(data.inputs) ||
        data.inputs.length > LIMIT ||
        !data.inputs.every((n) => Number.isInteger(n) && n >= 0 && n <= 511)
      )
        throw Error("Invalid recording or wrong game");
      const t = new Timeline(game, data.seed);
      t.inputs = data.inputs.slice();
      t.seek(t.inputs.length);
      if (t.frame !== t.inputs.length || digest(t.state) !== data.hash)
        throw Error("Replay mismatch");
      return t;
    }
  }
  function clock(sec) {
    return Math.floor(sec / 60) + ":" + (sec % 60).toFixed(2).padStart(5, "0");
  }
  function pen(c) {
    function rect(x, y, w, h, color) {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    }
    function poly(color, ...p) {
      c.beginPath();
      c.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
      c.closePath();
      c.fillStyle = color;
      c.fill();
    }
    function txt(
      s,
      x,
      y,
      size,
      color = "#fff",
      align = "left",
      font = "sans-serif",
    ) {
      c.fillStyle = color;
      c.font = "bold " + size + "px " + font;
      c.textAlign = align;
      c.fillText(s, x, y);
    }
    function dot(x, y, r, color) {
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
    return { rect, poly, txt, dot };
  }
  return { keys, Timeline, noise, clamp, digest, clock, pen, LIMIT };
}
const RoloEngine = makeRoloEngine();
if (typeof module !== "undefined") module.exports = RoloEngine;
