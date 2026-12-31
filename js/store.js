// Récord histórico: todo se guarda en el teléfono.
import { pcOf } from './music.js';
import { LEVELS, starsFor } from './levels.js';

export const KEY = 'oido.v1';
const LAST = 24;      // respuestas recientes por nota que cuentan para el dominio
const KEEP = 300;     // partidas guardadas

export const blank = () => ({
  v: 1,
  levels: {},         // id → { best, q, stars, plays, at }
  endless: {},        // id → { best, plays, at }
  notes: {},          // pc → { n, ok, last: '1101…' }
  mix: {},            // 'pc>pc' → veces que confundiste la primera con la segunda
  oct: { n: 0, ok: 0 },
  days: {},           // 'AAAA-MM-DD' → { n, ok }
  games: [],          // { t, k, id, ok, n, stars }
  run: 0,             // racha viva, cruza partidas
  best: { run: 0, at: null },
  n: 0, ok: 0, ms: 0, msn: 0, plays: 0,
  set: { names: 'sol', labels: true, haptics: true, ref: false, theme: 'auto', open: false },
  seen: {},
});

export const dayKey = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export class Store {
  constructor(storage) { this.storage = storage; this.d = this.read(); }
  read() {
    try {
      const raw = JSON.parse(this.storage?.getItem(KEY) || 'null');
      return raw && raw.v === 1 ? merge(blank(), raw) : blank();
    } catch { return blank(); }
  }
  save() { try { this.storage?.setItem(KEY, JSON.stringify(this.d)); return true; } catch { return false; } }

  /* ---------- niveles ---------- */
  stars(id) { return this.d.levels[id]?.stars || 0; }
  unlocked(id) { return this.d.set.open || id === 1 || this.stars(id - 1) > 0 || this.stars(id) > 0; }
  get nextLevel() { return LEVELS.find((l) => this.stars(l.id) === 0)?.id || LEVELS.find((l) => this.stars(l.id) < 3)?.id || LEVELS.length; }
  get totalStars() { return LEVELS.reduce((s, l) => s + this.stars(l.id), 0); }

  /* ---------- registrar ---------- */
  /** Una respuesta. Devuelve si la racha viva acaba de romper el récord. */
  hit({ m, a, ok, noteOk, ms, ask }, t = Date.now()) {
    const d = this.d, pc = pcOf(m), note = (d.notes[pc] ||= { n: 0, ok: 0, last: '' });
    note.n++; if (noteOk) note.ok++;
    note.last = (note.last + (noteOk ? '1' : '0')).slice(-LAST);
    if (!noteOk) { const k = `${pc}>${pcOf(a)}`; d.mix[k] = (d.mix[k] || 0) + 1; }
    if (ask === 'octava') { d.oct.n++; if (ok || (noteOk === false && Math.floor(m / 12) === Math.floor(a / 12))) d.oct.ok++; }
    d.n++; if (ok) d.ok++;
    if (ok && ms > 0 && ms < 20000) { d.ms += ms; d.msn++; }
    const day = (d.days[dayKey(t)] ||= { n: 0, ok: 0 }); day.n++; if (ok) day.ok++;
    d.run = ok ? d.run + 1 : 0;
    const record = d.run > d.best.run;
    if (record) d.best = { run: d.run, at: t };
    this.save();
    return record;
  }
  /** Fin de partida. Devuelve estrellas y si hubo récord. */
  finish({ kind, id, ok, n }, t = Date.now()) {
    const d = this.d; d.plays++;
    let out;
    if (kind === 'nivel') {
      const stars = starsFor(ok, n), old = d.levels[id];
      const lv = (d.levels[id] ||= { best: 0, q: n, stars: 0, plays: 0, at: t });
      lv.plays++;
      const better = !old || ok > lv.best;
      if (better) { lv.best = ok; lv.at = t; }
      const opens = stars > 0 && lv.stars === 0 && id < LEVELS.length;
      lv.stars = Math.max(lv.stars, stars);
      d.games.unshift({ t, k: 'nivel', id, ok, n, stars });
      out = { stars, record: !!old && better, opens };
    } else {
      const e = (d.endless[id] ||= { best: 0, plays: 0, at: null });
      const prev = e.best; e.plays++;
      const record = ok > prev; if (record) { e.best = ok; e.at = t; }
      d.games.unshift({ t, k: 'fin', id, ok, n });
      out = { stars: 0, record, prev };
    }
    d.games.length = Math.min(d.games.length, KEEP);
    this.save();
    return out;
  }

  /* ---------- leer ---------- */
  /** Dominio 0–1 de una nota: precisión reciente, creíble solo después de varias respuestas. */
  mastery(pc) {
    const s = this.d.notes[pc]; if (!s?.n) return { n: 0, acc: 0, value: 0 };
    const acc = [...s.last].filter((c) => c === '1').length / s.last.length;
    return { n: s.n, acc, value: acc * Math.min(1, s.last.length / 12) };
  }
  /** Las notas que más fallas salen más seguido. */
  weight = (pc) => {
    const s = this.d.notes[pc]; if (!s?.n) return 1.6;
    const acc = ([...s.last].filter((c) => c === '1').length + 2) / (s.last.length + 3);
    return 1 + 2.5 * (1 - acc);
  };
  confusions(limit = 3) {
    const pair = {};
    for (const [k, v] of Object.entries(this.d.mix)) { const [a, b] = k.split('>').map(Number); const id = a < b ? `${a}-${b}` : `${b}-${a}`; pair[id] = (pair[id] || 0) + v; }
    return Object.entries(pair).map(([k, v]) => ({ pcs: k.split('-').map(Number), times: v })).sort((x, y) => y.times - x.times).slice(0, limit);
  }
  lastDays(count = 14, t = Date.now()) {
    return Array.from({ length: count }, (_, i) => { const d = new Date(t); d.setHours(12); d.setDate(d.getDate() - (count - 1 - i)); const k = dayKey(d); return { key: k, date: d, ...(this.d.days[k] || { n: 0, ok: 0 }) }; });
  }
  dayRun(t = Date.now()) {
    let run = 0; const d = new Date(t); d.setHours(12);
    if (!this.d.days[dayKey(d)]) d.setDate(d.getDate() - 1);
    while (this.d.days[dayKey(d)]) { run++; d.setDate(d.getDate() - 1); }
    return run;
  }

  /* ---------- respaldo ---------- */
  export() { return JSON.stringify({ app: 'Oído', at: new Date().toISOString(), data: this.d }); }
  import(text) {
    const raw = JSON.parse(text), d = raw?.data;
    if (raw?.app !== 'Oído' || d?.v !== 1) throw new Error('No es un respaldo de Oído');
    this.d = merge(blank(), d); this.save();
  }
  reset() { const set = this.d.set; this.d = blank(); this.d.set = { ...set, open: false }; this.save(); }
}

function merge(base, raw) {
  const out = { ...base };
  for (const k of Object.keys(base)) {
    const a = base[k], b = raw[k];
    if (b === undefined || b === null) continue;
    if (Array.isArray(a)) out[k] = Array.isArray(b) ? b : a;
    else if (a && typeof a === 'object') out[k] = typeof b === 'object' ? { ...a, ...b } : a;
    else if (typeof a === typeof b) out[k] = b;
  }
  return out;
}
