// Piano de verdad: muestras del Salamander Grand Piano cada tres semitonos.
export const FIRST = 36, LAST = 96, STEP = 3;

// Desviación medida de cada muestra, en cents. Se corrige al tocar para que todo quede afinado a La 440.
const TUNE = { 36: -9.2, 39: -6.1, 42: -4, 45: -2.1, 48: -4.5, 51: -1.9, 54: -4, 57: 0.4, 60: -0.2, 63: 1, 66: -2.1,
  69: 1.8, 72: 2.9, 75: 3.7, 78: 3.6, 81: 3.8, 84: 6.1, 87: 7, 90: 13.7, 93: 10.9, 96: 23.6 };

export function pick(m) {
  const base = Math.min(LAST, Math.max(FIRST, FIRST + STEP * Math.round((m - FIRST) / STEP)));
  return { base, rate: 2 ** ((m - base) / 12 - TUNE[base] / 1200) };
}

const AC = globalThis.AudioContext || globalThis.webkitAudioContext;

export class Piano {
  constructor() { this.buf = {}; this.voices = new Set(); this.loading = {}; this.ctx = null; this.failed = false; }

  /** Arma la cadena: voces → sala → compresor → medidor → salida. */
  init() {
    if (this.ctx || !AC) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* iOS viejo */ }
    const c = this.ctx = new AC({ latencyHint: 'interactive' });
    this.bus = c.createGain(); this.bus.gain.value = 0.92;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.22;
    const room = c.createConvolver(); room.buffer = this.room(1.5);
    const wet = c.createGain(); wet.gain.value = 0.2;
    this.meter = c.createAnalyser(); this.meter.fftSize = 512; this.wave = new Float32Array(512);
    this.bus.connect(comp); this.bus.connect(room); room.connect(wet); wet.connect(comp);
    comp.connect(this.meter); this.meter.connect(c.destination);
  }
  room(sec) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let y = 0;
      for (let i = 0; i < n; i++) { const t = i / n; y += (Math.random() * 2 - 1 - y) * (0.5 - 0.38 * t); d[i] = y * (1 - t) ** 3.2 * 0.55; }
    }
    return b;
  }

  /** Carga muestras; las del centro del teclado primero. */
  prepare() {
    this.init();
    const all = []; for (let m = FIRST; m <= LAST; m += STEP) all.push(m);
    all.sort((a, b) => Math.abs(a - 66) - Math.abs(b - 66));
    return all.reduce((p, m, i) => (i % 5 === 0 ? p.then(() => Promise.all(all.slice(i, i + 5).map((k) => this.load(k)))) : p), Promise.resolve());
  }
  load(base) {
    return (this.loading[base] ||= (async () => {
      try {
        const res = await fetch(`audio/${base}.mp3`); if (!res.ok) throw new Error(res.status);
        const data = await res.arrayBuffer();
        const b = await new Promise((ok, no) => { const p = this.ctx.decodeAudioData(data, ok, no); p?.then?.(ok, no); });
        this.buf[base] = { b, start: onset(b) };
      } catch { delete this.loading[base]; this.buf[base] ||= null; }
    })());
  }
  ready(notes) { this.init(); return Promise.all([...new Set(notes.map((m) => pick(m).base))].map((b) => this.load(b))); }

  /** Debe llamarse dentro de un toque: iOS no suelta el audio de otra forma. */
  unlock() {
    this.init(); if (!this.ctx) return Promise.resolve();
    if (!navigator.audioSession && !this.silent && /iP(hone|ad|od)/.test(navigator.userAgent)) { // iOS viejo: evita que el switch de silencio lo calle
      this.silent = new Audio(URL.createObjectURL(hush(2))); this.silent.loop = true; this.silent.play().catch(() => {});
    }
    return this.ctx.state === 'running' ? Promise.resolve() : Promise.race([this.ctx.resume(), new Promise((r) => setTimeout(r, 400))]).catch(() => {});
  }

  play(m, { at = 0, vel = 1, len = 0 } = {}) {
    const c = this.ctx; if (!c) return;
    if (c.state !== 'running') c.resume().catch(() => {});
    const t = c.currentTime + at + 0.005, { base, rate } = pick(m), s = this.buf[base], g = c.createGain();
    g.connect(this.bus);
    let src;
    if (s) {
      src = c.createBufferSource(); src.buffer = s.b; src.playbackRate.value = rate; src.connect(g);
      g.gain.setValueAtTime(vel, t); src.start(t, s.start);
    } else { src = this.synth(m, t, vel, g); this.load(base); }
    const v = { g, src, t, m }; this.voices.add(v);
    src.onended = () => { this.voices.delete(v); try { g.disconnect(); } catch { /* ya */ } };
    if (len) this.release(v, t + len);
    return v;
  }
  release(v, when = this.ctx.currentTime, tail = 0.09) {
    const t = Math.max(when, this.ctx.currentTime);
    v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, tail);
    try { v.src.stop(t + tail * 7); } catch { /* ya paró */ }
  }
  /** Apaga lo que siga sonando, como soltar el pedal. */
  damp(tail = 0.09) { if (this.ctx) for (const v of this.voices) this.release(v, this.ctx.currentTime, tail); }

  /** Respaldo si una muestra no cargó: cuerda sintetizada con los primeros armónicos. */
  synth(m, t, vel, out) {
    const c = this.ctx, f = 440 * 2 ** ((m - 69) / 12), n = 8, re = new Float32Array(n + 1), im = new Float32Array(n + 1);
    for (let k = 1; k <= n; k++) im[k] = 1 / k ** 1.7;
    const o = c.createOscillator(); o.setPeriodicWave(c.createPeriodicWave(re, im)); o.frequency.value = f; o.connect(out);
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(0.32 * vel, t + 0.006); out.gain.setTargetAtTime(0, t + 0.01, Math.max(0.25, 1.1 - (m - 48) * 0.012));
    o.start(t); o.stop(t + 4); return o;
  }

  noise() {
    if (!this.hiss) { const c = this.ctx, b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.hiss = b; }
    const s = this.ctx.createBufferSource(); s.buffer = this.hiss; s.loop = true; return s;
  }
  /** Arena que corre sobre la placa. */
  sand(sec = 0.35, vel = 0.05) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t = c.currentTime, s = this.noise(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.Q.value = 0.7; f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(2300, t + sec);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + sec * 0.25); g.gain.linearRampToValueAtTime(0, t + sec);
    s.connect(f); f.connect(g); g.connect(this.meter); s.start(t, Math.random() * 0.5); s.stop(t + sec + 0.02);
  }
  /** Barrido del oído absoluto: alturas sueltas fuera del teclado para borrar la nota anterior. */
  wipe(sec = 0.9) {
    const c = this.ctx; if (!c) return;
    this.damp(0.05); this.sand(sec, 0.09);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const t = c.currentTime + (i / n) * sec, o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle'; o.frequency.value = 180 * 2 ** (Math.random() * 2.6);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.012); g.gain.setTargetAtTime(0, t + 0.05, 0.03);
      o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 0.25);
    }
  }
  /** Nudillo en la madera: error, sin altura que confunda. */
  knock() {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime, s = this.noise(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.value = 420; g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    s.connect(f); f.connect(g); g.connect(this.meter); s.start(t); s.stop(t + 0.1);
  }

  /** Volumen instantáneo 0–1, para mover la arena. */
  level() {
    if (!this.ctx || this.ctx.state !== 'running') return 0;
    this.meter.getFloatTimeDomainData(this.wave);
    let s = 0; for (const x of this.wave) s += x * x;
    return Math.min(1, Math.sqrt(s / this.wave.length) * 5);
  }
}

/** WAV de silencio: 8 bits, 8 kHz. */
function hush(sec) {
  const n = 8000 * sec, v = new DataView(new ArrayBuffer(44 + n)), txt = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  txt(0, 'RIFF'); v.setUint32(4, 36 + n, true); txt(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); txt(36, 'data'); v.setUint32(40, n, true);
  for (let i = 44; i < 44 + n; i++) v.setUint8(i, 128);
  return new Blob([v], { type: 'audio/wav' });
}

function onset(b) {
  const d = b.getChannelData(0); let i = 0;
  while (i < d.length && Math.abs(d[i]) < 0.003) i++;
  return Math.max(0, i / b.sampleRate - 0.003);
}
