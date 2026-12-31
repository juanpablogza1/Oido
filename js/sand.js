// La placa: arena que baila con el sonido y se ordena en la figura de la nota.
import { figureOf, colorOfMidi } from './music.js';

const TAU = Math.PI * 2, LUT = 4096;
const COS = new Float32Array(LUT + 1); for (let i = 0; i <= LUT; i++) COS[i] = Math.cos((i / LUT) * TAU);
const cos = (x) => COS[((x * (LUT / TAU)) | 0) & (LUT - 1)];
const sin = (x) => cos(x - Math.PI / 2 + TAU * 64);
const PI = Math.PI;

/** Paso que acerca un grano a la línea nodal más cercana. Escribe en `out` [dx, dy] en píxeles. */
const out = [0, 0];
function toward(fig, x, y, cx, cy, side, off, max) {
  const k = fig.z / side, u = PI * (0.5 + (x - cx) * k + 8), v = PI * (0.5 + (y - cy) * k + 8);
  const cnu = cos(fig.n * u), cmv = cos(fig.m * v), cmu = cos(fig.m * u), cnv = cos(fig.n * v);
  const f = cnu * cmv + fig.s * cmu * cnv;
  const fu = (-fig.n * sin(fig.n * u) * cmv - fig.s * fig.m * sin(fig.m * u) * cnv) * PI * k;
  const fv = (-fig.m * cnu * sin(fig.m * v) - fig.s * fig.n * cmu * sin(fig.n * v)) * PI * k;
  const g = Math.sqrt(fu * fu + fv * fv) + 0.0016;
  let d = f / g - off; if (d > max) d = max; else if (d < -max) d = -max;
  out[0] = (-d * fu) / g; out[1] = (-d * fv) / g;
}
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;
const rgba = (hex, a) => ((Math.round(a * 255) << 24) | (parseInt(hex.slice(5, 7), 16) << 16) | (parseInt(hex.slice(3, 5), 16) << 8) | parseInt(hex.slice(1, 3), 16)) >>> 0;

/** Figura quieta para fichas e íconos. `clarity` 0 = arena regada, 1 = figura nítida. */
export function paintFigure(canvas, m, { clarity = 1, color, grains, grain = 1, scale = 1, seed = 0 } = {}) {
  const dpr = Math.min(3, globalThis.devicePixelRatio || 1), w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
  if (!w || !h) return;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d'), fig = figureOf(m), side = Math.max(w, h) * scale;
  const n = grains || Math.round((w * h) / 11), size = grain * dpr;
  let s = seed || m * 9301 + 49297; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    let x = Math.random() * w, y = Math.random() * h;
    if (rnd() < clarity) { const o = gauss() * (0.9 + (1 - clarity) * 9); for (let t = 0; t < 9; t++) { toward(fig, x, y, w / 2, h / 2, side, o, w * 0.12); x += out[0] * 0.8; y += out[1] * 0.8; } }
    ctx.globalAlpha = 0.5 + 0.5 * Math.random();
    ctx.fillRect(x * dpr, y * dpr, size, size);
  }
}

export class Plate {
  /** root: contenedor con dos <canvas>: .bg (color) y .grains (arena). level(): volumen 0–1. */
  constructor(root, { level = () => 0, steel = '#1f262e', sand = '#eef2f5' } = {}) {
    this.root = root; this.bg = root.querySelector('.bg'); this.top = root.querySelector('.grains');
    this.bx = this.bg.getContext('2d'); this.tx = this.top.getContext('2d', { willReadFrequently: true });
    this.level = level; this.steel = steel; this.sandColor = sand;
    this.calmMode = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.fig = null; this.pull = 0; this.flood = null; this.wave = null; this.n = 0; this.quiet = 0; this.raf = 0;
    this.ink = sand; this.fade = null; this.under = null;
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(root); this.resize();
  }
  destroy() { cancelAnimationFrame(this.raf); this.raf = 0; this.ro.disconnect(); }

  resize() {
    const w = this.root.clientWidth, h = this.root.clientHeight; if (!w || !h || (w === this.w && h === this.h)) return;
    const ow = this.w, oh = this.h; this.w = w; this.h = h; this.dpr = Math.min(2, devicePixelRatio || 1);
    for (const c of [this.bg, this.top]) { c.width = Math.round(w * this.dpr); c.height = Math.round(h * this.dpr); }
    this.img = this.tx.createImageData(this.top.width, this.top.height); this.px = new Uint32Array(this.img.data.buffer);
    this.side = Math.min(w, h * 1.15); this.cx = w / 2; this.cy = Math.min(h * 0.44, w * 0.62);
    const n = Math.round(Math.min(9500, Math.max(2600, (w * h) / 19)));
    if (!this.n) this.seed(n); else { const kx = w / ow, ky = h / oh; for (let i = 0; i < this.n; i++) { this.x[i] *= kx; this.y[i] *= ky; } }
    this.wake();
  }
  seed(n) {
    this.n = n; for (const k of ['x', 'y', 'vx', 'vy', 'off', 'late']) this[k] = new Float32Array(n);
    this.kind = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      this.x[i] = Math.random() * this.w; this.y[i] = Math.random() * this.h;
      this.off[i] = gauss() * 1.5; this.late[i] = Math.random(); this.kind[i] = Math.random() < 0.62 ? 0 : Math.random() < 0.7 ? 1 : 2;
    }
  }
  wake() { this.quiet = 0; if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); } }

  /** Vuelve al acero: el color se va y la figura se suelta. */
  clear() {
    if (this.flood) this.fade = { from: this.flood.color, k: 0 };
    this.flood = null; this.under = null; this.fig = null; this.pull = 0; this.ink = this.sandColor; this.wake();
  }
  /** Golpe del martillo: una onda sale del centro y levanta la arena. */
  strike(power = 1) { this.fig = null; this.pull = 0; if (!this.calmMode) this.wave = { r: 0, power }; this.wake(); }
  /** Respuesta. Con acierto el color inunda la placa desde la tecla; si no, solo la arena toma color. */
  reveal(m, { lit = true, x = this.w / 2, y = this.h, kick = 0.5 } = {}) {
    const c = colorOfMidi(m); this.fig = figureOf(m); this.pull = 0; this.wave = null; this.fade = null;
    this.under = lit && this.flood ? this.flood : null;
    if (kick && !this.calmMode) for (let i = 0; i < this.n; i++) { const a = Math.random() * TAU, p = kick * (1 + this.late[i] * 7); this.vx[i] += Math.cos(a) * p; this.vy[i] += Math.sin(a) * p; }
    if (lit) { this.flood = { color: c.bg, on: c.on, x, y, r: 0, max: Math.hypot(Math.max(x, this.w - x), Math.max(y, this.h - y)) + 4 }; } else { this.flood = null; this.ink = c.glow; }
    if (this.calmMode) { if (this.flood) this.flood.r = this.flood.max; for (let t = 0; t < 14; t++) this.settle(0.8); this.pull = 1; }
    this.wake();
  }
  settle(rate) {
    const { x, y, off, fig, cx, cy, side } = this;
    for (let i = 0; i < this.n; i++) { toward(fig, x[i], y[i], cx, cy, side, off[i], 26); x[i] += out[0] * rate; y[i] += out[1] * rate; }
  }

  frame = (now) => {
    const dt = Math.min(2.2, (now - this.last) / 16.67) || 1; this.last = now;
    const { x, y, vx, vy, off, late, w, h, fig, cx, cy, side } = this;
    const loud = this.calmMode ? 0 : this.level(), wave = this.wave; let r0 = 0, r1 = 0;
    if (wave) { r0 = wave.r; wave.r += 17 * dt; r1 = wave.r; if (r0 > Math.hypot(w, h)) this.wave = null; }
    if (fig) this.pull = Math.min(1, this.pull + 0.045 * dt);
    const fr = 0.86 ** dt, jig = fig ? loud * 0.55 : loud * 2.6, moving = fig ? this.pull < 1 || this.settling > 0 : false;
    if (fig && this.pull >= 1) this.settling = Math.max(0, (this.settling ?? 40) - dt); else this.settling = 40;
    for (let i = 0; i < this.n; i++) {
      if (wave) {
        const dx = x[i] - cx, dy = y[i] - cy, d = Math.sqrt(dx * dx + dy * dy);
        if (d >= r0 && d < r1) { const a = Math.random() * TAU, p = wave.power * (2.4 + late[i] * late[i] * 13), k = d > 1 ? 1.1 / d : 0; vx[i] += Math.cos(a) * p + dx * k * wave.power; vy[i] += Math.sin(a) * p + dy * k * wave.power; }
      }
      if (fig) {
        const p = (this.pull - late[i] * 0.45) * 1.9;
        if (p > 0) { toward(fig, x[i], y[i], cx, cy, side, off[i], 24); const q = (p > 1 ? 1 : p) * 0.2 * dt; x[i] += out[0] * q; y[i] += out[1] * q; }
      }
      if (jig > 0.02) { x[i] += (Math.random() - 0.5) * jig * dt; y[i] += (Math.random() - 0.5) * jig * dt; }
      if (vx[i] || vy[i]) { x[i] += vx[i] * dt; y[i] += vy[i] * dt; vx[i] *= fr; vy[i] *= fr; if (Math.abs(vx[i]) + Math.abs(vy[i]) < 0.02) vx[i] = vy[i] = 0; }
      if (x[i] < 0) { x[i] = -x[i]; vx[i] = -vx[i]; } else if (x[i] > w) { x[i] = 2 * w - x[i]; vx[i] = -vx[i]; }
      if (y[i] < 0) { y[i] = -y[i]; vy[i] = -vy[i]; } else if (y[i] > h) { y[i] = 2 * h - y[i]; vy[i] = -vy[i]; }
    }
    if (this.flood && this.flood.r < this.flood.max) { const f = this.flood; f.r = Math.min(f.max, f.r + (16 + (f.max - f.r) * 0.11) * dt); }
    if (this.fade) { this.fade.k += 0.06 * dt; if (this.fade.k >= 1) this.fade = null; }
    this.draw();
    const busy = this.wave || moving || loud > 0.012 || this.fade || (this.flood && this.flood.r < this.flood.max);
    this.quiet = busy ? 0 : this.quiet + dt;
    this.raf = this.quiet < 40 ? requestAnimationFrame(this.frame) : 0;
  };

  draw() {
    const { bx, dpr, w, h, px, flood } = this, W = this.top.width, H = this.top.height;
    bx.setTransform(dpr, 0, 0, dpr, 0, 0); bx.globalAlpha = 1; bx.fillStyle = this.under ? this.under.color : this.steel; bx.fillRect(0, 0, w, h);
    if (this.fade) { bx.globalAlpha = 1 - this.fade.k; bx.fillStyle = this.fade.from; bx.fillRect(0, 0, w, h); bx.globalAlpha = 1; }
    if (flood) { bx.fillStyle = flood.color; if (flood.r >= flood.max) bx.fillRect(0, 0, w, h); else { bx.beginPath(); bx.arc(flood.x, flood.y, flood.r, 0, TAU); bx.fill(); } }

    px.fill(0);
    const tone = (hex) => [rgba(hex, 0.92), rgba(hex, 0.66), rgba(hex, 0.44)];
    const dry = tone(this.under ? this.under.on : this.ink), wet = flood ? tone(flood.on) : dry, fr2 = flood ? flood.r * flood.r : -1;
    const { x, y, kind } = this, one = dpr < 1.5;
    for (let i = 0; i < this.n; i++) {
      const X = (x[i] * dpr) | 0, Y = (y[i] * dpr) | 0; if (X < 0 || Y < 0 || X >= W - 2 || Y >= H - 2) continue;
      const dx = flood ? x[i] - flood.x : 0, dy = flood ? y[i] - flood.y : 0, k = kind[i];
      const c = (flood && dx * dx + dy * dy < fr2 ? wet : dry)[k], p = Y * W + X;
      px[p] = c; if (one) { if (k === 0) px[p + 1] = c; continue; }
      px[p + 1] = c; px[p + W] = c; px[p + W + 1] = c;
      if (k === 1) { px[p + 2] = c; px[p + W + 2] = c; } else if (k === 2) { px[p + 2 * W] = c; px[p + 2 * W + 1] = c; px[p + 2] = c; px[p + W + 2] = c; px[p + 2 * W + 2] = c; }
    }
    this.tx.putImageData(this.img, 0, 0);
  }
}
