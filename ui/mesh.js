"use strict";
// Perspective software renderer. Positive Z faces forward, Y points up.
// A scanline interpolates inverse camera depth so distant triangles cannot
// overwrite nearer geometry. Alpha zero leaves the painted sky visible.
function makeRolo3D() {
  const cache = new WeakMap();
  function frame(ctx, camera) {
    const W = ctx.canvas.width,
      H = ctx.canvas.height,
      k = W / 720;
    let r = cache.get(ctx);
    if (r && r.canvas.width !== W) r = null;
    if (!r) {
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const c = canvas.getContext("2d"),
        image = c.createImageData(W, H);
      r = {
        canvas,
        c,
        image,
        pixels: new Uint32Array(image.data.buffer),
        ids: new Uint32Array(W * H),
        depth: new Float32Array(W * H),
      };
      cache.set(ctx, r);
    }
    const { pixels, depth, ids } = r;
    let current = 0,
      receiver = 0;
    ids.fill(0);
    depth.fill(0);
    pixels.fill(0);
    const {
      x,
      y,
      z,
      yaw,
      pitch,
      fov = 470,
      fog = 150,
      haze = 0xffc7aa,
    } = camera;
    const si = Math.sin(yaw),
      co = Math.cos(yaw),
      sp = Math.sin(pitch),
      cp = Math.cos(pitch);
    let triangles = 0;
    function point(X, Y, Z) {
      const dx = X - x,
        dy = Y - y,
        dz = Z - z,
        d = dx * si + dz * co;
      return [dx * co - dz * si, dy * cp + d * sp, d * cp - dy * sp];
    }
    function project(p) {
      const q = 1 / p[2];
      return [k * (360 + p[0] * fov * q), k * (202.5 - p[1] * fov * q), q];
    }
    function tri(a, b, c, color) {
      if (b[1] < a[1]) {
        const v = a;
        a = b;
        b = v;
      }
      if (c[1] < b[1]) {
        const v = c;
        c = b;
        b = v;
      }
      if (b[1] < a[1]) {
        const v = a;
        a = b;
        b = v;
      }
      const top = Math.max(0, Math.ceil(a[1])),
        bottom = Math.min(H, Math.ceil(c[1]));
      if (top >= bottom) return;
      triangles++;
      const inv = 1 / (c[1] - a[1]),
        dx = (c[0] - a[0]) * inv,
        dq = (c[2] - a[2]) * inv;
      for (let row = top; row < bottom; row++) {
        const start = row < b[1] ? a : b,
          end = row < b[1] ? b : c;
        const f = (row - start[1]) / (end[1] - start[1]);
        let l = a[0] + (row - a[1]) * dx,
          r = start[0] + (end[0] - start[0]) * f;
        let q = a[2] + (row - a[1]) * dq,
          v = start[2] + (end[2] - start[2]) * f;
        if (r < l) {
          let tmp = l;
          l = r;
          r = tmp;
          tmp = q;
          q = v;
          v = tmp;
        }
        const left = Math.max(0, Math.ceil(l)),
          right = Math.min(W, Math.ceil(r));
        if (left >= right) continue;
        const step = (v - q) / (r - l);
        q += step * (left - l);
        for (
          let i = left + row * W, last = right + row * W;
          i < last;
          i++, q += step
        ) {
          if (receiver) {
            // The projected silhouette must land on the visible top of this block.
            if (ids[i] === receiver && Math.abs(q - depth[i]) < q * q * 0.025)
              pixels[i] = color;
          } else if (q > depth[i]) {
            depth[i] = q;
            pixels[i] = color;
            ids[i] = current;
          }
        }
      }
    }
    function face(vertices, col, shade = 1) {
      if (
        vertices.every((p) => p[2] < 0.15) ||
        vertices.every((p) => p[2] > fog * 1.6)
      )
        return;
      let points = vertices;
      if (vertices.some((p) => p[2] < 0.15)) {
        points = [];
        let a = vertices.at(-1);
        for (const b of vertices) {
          if (a[2] < 0.15 !== b[2] < 0.15) {
            const t = (0.15 - a[2]) / (b[2] - a[2]);
            points.push([
              a[0] + (b[0] - a[0]) * t,
              a[1] + (b[1] - a[1]) * t,
              0.15,
            ]);
          }
          if (b[2] >= 0.15) points.push(b);
          a = b;
        }
      }
      const projected = points.map(project);
      if (projected.every((p) => p[0] < 0) || projected.every((p) => p[0] >= W))
        return;
      const mist = Math.min(
        0.97,
        (points.reduce((s, p) => s + p[2], 0) / points.length / fog) ** 1.65,
      );
      const channel = (n) =>
        Math.min(
          255,
          ((col >> n) & 255) * shade * (1 - mist) + ((haze >> n) & 255) * mist,
        ) | 0;
      const color =
        0xff000000 | (channel(0) << 16) | (channel(8) << 8) | channel(16);
      for (let i = 2; i < projected.length; i++)
        tri(projected[0], projected[i - 1], projected[i], color);
    }
    // Box center is at the base. Taper changes roof size for trees and bodywork.
    function box(X, Y, Z, w, h, d, col, angle = 0, taper = 1) {
      const ca = Math.cos(angle),
        sa = Math.sin(angle);
      const center = point(X, Y + h * 0.5, Z),
        radius = (w + h + d) * 0.6;
      if (
        center[2] + radius < 0.15 ||
        center[2] - radius > fog * 1.6 ||
        Math.abs(center[0]) > (center[2] * 360) / fov + radius * 2 ||
        Math.abs(center[1]) > (center[2] * 203) / fov + radius * 2
      )
        return;
      const ring = (height, k) =>
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([u, v]) =>
          point(
            X + (ca * u * w + sa * v * d) * 0.5 * k,
            Y + height,
            Z + (ca * v * d - sa * u * w) * 0.5 * k,
          ),
        );
      const a = ring(0, 1),
        b = ring(h, taper);
      if (y > Y + h) face(b, col, 1);
      if (y < Y) face(a, col, 0.46);
      const rx = (x - X) * ca - (z - Z) * sa,
        rz = (z - Z) * ca + (x - X) * sa;
      const sides = [-rz, rx, rz, -rx];
      for (let i = 0; i < 4; i++) {
        if (sides[i] < (i % 2 ? w : d) * 0.5 && taper === 1) continue;
        const j = (i + 1) % 4;
        face([a[i], a[j], b[j], b[i]], col, [0.77, 0.6, 0.67, 0.91][i]);
      }
    }
    function screen(X, Y, Z) {
      const p = point(X, Y, Z);
      if (p[2] < 0.15) return null;
      const [a, b, q] = project(p);
      if (
        a < 0 ||
        b < 0 ||
        a >= W ||
        b >= H ||
        depth[Math.floor(b) * W + Math.floor(a)] > q * 1.03
      )
        return null;
      return [(a * 960) / W, (b * 540) / H, p[2]];
    }
    function finish(selection) {
      // Contact shading on the far side of depth discontinuities.
      if (W >= 960) {
        const stride = W * 4;
        for (let i = stride + 4; i < pixels.length - stride - 4; i++) {
          const q = depth[i];
          if (q < 0.02) continue;
          const lo = q + q * q * 0.09,
            hi = q + q * q * 2;
          let n = 0;
          const a = depth[i - 4],
            b = depth[i + 4],
            d = depth[i - stride],
            e = depth[i + stride];
          if (a > lo && a < hi) n++;
          if (b > lo && b < hi) n++;
          if (d > lo && d < hi) n++;
          if (e > lo && e < hi) n++;
          if (n) {
            const v = pixels[i],
              mul = 256 - 19 * n;
            pixels[i] =
              0xff000000 |
              (((v & 255) * mul) >> 8) |
              ((((v & 65280) * mul) >> 8) & 65280) |
              (((((v >>> 16) & 255) * mul) >> 8) << 16);
          }
        }
      }
      if (selection?.size) {
        const mask = new Uint8Array(ids.length);
        for (let i = 0; i < ids.length; i++)
          if (ids[i] && selection.has(ids[i])) mask[i] = 1;
        for (let i = 2 * W; i < ids.length - 2 * W; i++)
          if (
            !mask[i] &&
            (mask[i - 2] || mask[i + 2] || mask[i - 2 * W] || mask[i + 2 * W])
          )
            pixels[i] = 0xff52caff;
      }
      r.c.putImageData(r.image, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(r.canvas, 0, 0, 960, 540);
      return triangles;
    }
    return {
      box,
      point,
      face,
      finish,
      screen,
      shadow(id, points, color) {
        receiver = id;
        face(points, color, 0.64);
        receiver = 0;
      },
      tag: (id) => (current = id),
      pick: (u, v) => ids[Math.floor(v * H) * W + Math.floor(u * W)],
    };
  }
  function glow(ctx, x, y, r, color) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + "00");
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    ctx.restore();
  }
  function lens(ctx) {
    const g = ctx.createRadialGradient(480, 240, 186, 480, 250, 595);
    g.addColorStop(0, "#100d2600");
    g.addColorStop(1, "#0c102866");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 960, 540);
  }
  return { frame, glow, lens };
}
const Rolo3D = makeRolo3D();
