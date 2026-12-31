import test from 'node:test';
import assert from 'node:assert/strict';
import { midi, pcOf, octOf, colorOf, contrast, ALL, FIGURES, nameOf, DO } from '../js/music.js';
import { LEVELS, CHAPTERS, ENDLESS, poolOf, starsFor, goals } from '../js/levels.js';
import { buildDeck, Round } from '../js/engine.js';
import { Store, KEY, dayKey } from '../js/store.js';

const mem = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };
const seeded = (s) => () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);

test('notas: Do central es 60 y se llama Do', () => {
  assert.equal(DO, midi(0, 4)); assert.equal(nameOf(60), 'Do'); assert.equal(nameOf(69), 'La'); assert.equal(octOf(59), 3); assert.equal(pcOf(66), 6);
});
test('color: el texto encima siempre se lee, y las 12 notas tienen figura distinta', () => {
  for (const pc of ALL) for (const o of [2, 3, 4, 5, 6]) { const c = colorOf(pc, o); assert.ok(contrast(c.bg, c.on) >= 2.6, `${pc}/${o} ${c.bg} ${contrast(c.bg, c.on)}`); }
  assert.equal(new Set(FIGURES.map(String)).size, 12);
});
test('niveles: 5 capítulos de 6, en orden, con notas dentro del piano', () => {
  assert.equal(LEVELS.length, 30); assert.deepEqual(CHAPTERS.map((c) => c.levels.length), [6, 6, 6, 6, 6]);
  LEVELS.forEach((l, i) => { assert.equal(l.id, i + 1); for (const m of poolOf(l)) assert.ok(m >= 36 && m <= 95); });
  assert.ok(LEVELS.slice(0, 18).every((l) => l.ask === 'nota'), 'los primeros 18 no piden octava');
});
test('estrellas: 70 % abre, todo bien da tres', () => {
  assert.deepEqual(goals(10), [7, 9, 10]); assert.equal(starsFor(6, 10), 0); assert.equal(starsFor(7, 10), 1); assert.equal(starsFor(9, 10), 2); assert.equal(starsFor(10, 10), 3);
});
test('mazo: largo exacto, solo notas del nivel, todas aparecen si caben, nunca tres iguales seguidas', () => {
  for (const l of LEVELS) for (let s = 1; s <= 40; s++) {
    const deck = buildDeck(l, { rnd: seeded(s * 7919) }), pool = poolOf(l);
    assert.equal(deck.length, l.q);
    assert.ok(deck.every((m) => pool.includes(m)));
    const key = l.ask === 'octava' ? (m) => m : pcOf, keys = new Set((l.ask === 'octava' ? pool : l.pcs));
    if (keys.size <= l.q) assert.equal(new Set(deck.map(key)).size, keys.size, `nivel ${l.id}`);
    if (keys.size > 1) deck.forEach((m, i) => assert.ok(i < 2 || !(key(m) === key(deck[i - 1]) && key(m) === key(deck[i - 2])), `nivel ${l.id} semilla ${s}`));
  }
});
test('mazo: la nota que más fallas sale más', () => {
  const l = LEVELS[1]; let hard = 0, easy = 0;
  for (let s = 1; s < 300; s++) for (const m of buildDeck(l, { rnd: seeded(s * 31), weight: (pc) => (pc === 4 ? 3 : 1) })) { if (pcOf(m) === 4) hard++; if (pcOf(m) === 0) easy++; }
  assert.ok(hard > easy * 1.25, `${hard} vs ${easy}`);
});
test('respuesta: sin octava basta el nombre; con octava cuentan las dos', () => {
  const a = new Round(LEVELS[13], { rnd: seeded(3) }); const m = a.next().m; assert.equal(a.answer(midi(pcOf(m), 4)).ok, true);
  const b = new Round(LEVELS[20], { rnd: seeded(5) }); const k = b.next().m; const r = b.answer(k > 60 ? k - 12 : k + 12);
  assert.deepEqual([r.ok, r.noteOk, r.octOk], [false, true, false]);
});
test('nivel: termina en la última pregunta', () => {
  const r = new Round(LEVELS[0]); while (!r.over) { r.next(); r.answer(r.current); } assert.equal(r.count, 10); assert.equal(r.ok, 10);
});
test('sin fin: tres vidas, crece cada 4 aciertos y presenta la nota nueva', () => {
  for (const e of ENDLESS) {
    const r = new Round(e, { rnd: seeded(11) }); let size = 0;
    for (let i = 0; i < e.stages.length * e.every + 6; i++) { const { m, added } = r.next(); if (added.length && i) assert.ok(added.includes(m)); assert.ok(r.pool.length >= size); size = r.pool.length; r.answer(m); }
    assert.equal(r.stage, e.stages.length - 1); assert.equal(r.over, false);
    for (let i = 0; i < 3; i++) { const { m } = r.next(); r.answer(r.pool.find((x) => pcOf(x) !== pcOf(m))); }
    assert.equal(r.over, true);
  }
});
test('récord: racha, desbloqueo, confusiones y días', () => {
  const s = new Store(mem()), t = Date.now();
  assert.equal(s.unlocked(1), true); assert.equal(s.unlocked(2), false); assert.equal(s.nextLevel, 1);
  for (let i = 0; i < 5; i++) s.hit({ m: 60, a: 60, ok: true, noteOk: true, ms: 1000, ask: 'nota' }, t);
  s.hit({ m: 67, a: 65, ok: false, noteOk: false, ms: 900, ask: 'nota' }, t);
  s.hit({ m: 65, a: 67, ok: false, noteOk: false, ms: 900, ask: 'nota' }, t);
  assert.equal(s.d.best.run, 5); assert.equal(s.d.run, 0); assert.deepEqual(s.confusions(), [{ pcs: [5, 7], times: 2 }]);
  assert.equal(s.dayRun(t), 1); assert.equal(s.lastDays(14, t).at(-1).n, 7); assert.ok(s.weight(7) > s.weight(0));
  assert.deepEqual(s.finish({ kind: 'nivel', id: 1, ok: 6, n: 10 }), { stars: 0, record: false, opens: false }); assert.equal(s.unlocked(2), false);
  assert.deepEqual(s.finish({ kind: 'nivel', id: 1, ok: 9, n: 10 }), { stars: 2, record: true, opens: true }); assert.equal(s.unlocked(2), true); assert.equal(s.nextLevel, 2);
  s.finish({ kind: 'nivel', id: 1, ok: 7, n: 10 }); assert.equal(s.stars(1), 2); assert.equal(s.d.levels[1].best, 9);
  assert.equal(s.finish({ kind: 'fin', id: 'doce', ok: 12, n: 15 }).record, true); assert.equal(s.finish({ kind: 'fin', id: 'doce', ok: 12, n: 15 }).record, false);
});
test('récord: sobrevive a cerrar la app, a datos dañados y al respaldo', () => {
  const box = mem(), a = new Store(box); a.hit({ m: 60, a: 60, ok: true, noteOk: true, ms: 1, ask: 'nota' }); a.finish({ kind: 'nivel', id: 1, ok: 10, n: 10 });
  const b = new Store(box); assert.equal(b.stars(1), 3); assert.equal(b.d.best.run, 1);
  const c = new Store(mem()); c.import(a.export()); assert.equal(c.stars(1), 3); assert.throws(() => c.import('{"x":1}'));
  box.setItem(KEY, '{roto'); assert.equal(new Store(box).stars(1), 0);
  box.setItem(KEY, JSON.stringify({ v: 1, levels: { 1: { stars: 2 } }, games: 'x' })); const d = new Store(box); assert.equal(d.stars(1), 2); assert.deepEqual(d.d.games, []);
  assert.match(dayKey(), /^\d{4}-\d{2}-\d{2}$/);
});

/* ---------- archivos ---------- */
import fs from 'node:fs';
import { pick, FIRST, LAST } from '../js/audio.js';
const root = new URL('../', import.meta.url), at = (p) => new URL(p, root);

test('sin conexión: el service worker guarda todos los archivos de la app', () => {
  const sw = fs.readFileSync(at('sw.js'), 'utf8');
  for (const dir of ['js', 'css', 'fonts', 'icons']) for (const f of fs.readdirSync(at(dir))) if (!/^LICENSE|^splash/.test(f)) assert.ok(sw.includes(`'${dir}/${f}'`), `${dir}/${f}`);
  for (const f of sw.match(/'[a-z]+\/[^']+'/g).map((x) => x.slice(1, -1))) assert.ok(fs.existsSync(at(f)), f);
  assert.equal(fs.readdirSync(at('audio')).filter((f) => f.endsWith('.mp3')).length, (LAST - FIRST) / 3 + 1);
});
test('manifest e index: los íconos y pantallas que nombran existen', () => {
  for (const i of JSON.parse(fs.readFileSync(at('manifest.webmanifest'))).icons) assert.ok(fs.existsSync(at(i.src)));
  for (const [, h] of fs.readFileSync(at('index.html'), 'utf8').matchAll(/href="([^"]+)"/g)) assert.ok(fs.existsSync(at(h)), h);
});
test('afinación: cada nota parte de una muestra a un semitono o menos y corrige su desviación', () => {
  for (let m = 36; m <= 95; m++) { const { base, rate } = pick(m); assert.ok(Math.abs(m - base) <= 1); assert.ok(Math.abs(base + 12 * Math.log2(rate) - m) < 0.25); }
});
test('íconos: todos los que pide la interfaz existen', () => {
  const src = ['app', 'levels'].map((f) => fs.readFileSync(at(`js/${f}.js`), 'utf8')).join('\n'), lib = fs.readFileSync(at('js/icons.js'), 'utf8');
  const used = new Set([...src.matchAll(/icon\('([a-z]+)'/g), ...src.matchAll(/icon: '([a-z]+)'/g), ...src.matchAll(/(?:stat|sw)\((?:'[a-z]+', )?'([a-z]+)'/g)].map((x) => x[1]));
  assert.ok(used.size > 25); for (const u of used) assert.ok(lib.includes(`"${u}":`), u);
});
