// Los 30 niveles y los tres modos sin fin. En los textos, {0}…{11} es el nombre de la nota (Do Re Mi o C D E).
import { WHITES, BLACKS, ALL, midi } from './music.js';

const PENTA = [0, 2, 4, 7, 9];
const FIVE = [0, 2, 4, 5, 7];

/* ask: 'nota'   → basta el nombre
        'octava' → nombre y octava
   ref: 'cada'   → Do antes de cada nota    (solo si el ajuste «Do automático» está encendido;
        'inicio' → Do al empezar la partida  apagado, Do queda en un botón)
        'no'     → sin Do ni botón, con barrido entre notas */
const plan = [
  { id: 'blancas', name: 'Teclas blancas', icon: 'piano', about: 'Una octava, sin sostenidos.', ask: 'nota', ref: 'cada', levels: [
    ['Dos notas', [0, 7], [4]],
    ['Tres notas', [0, 4, 7], [4]],
    ['Tres vecinas', [0, 2, 4], [4]],
    ['Cinco notas', PENTA, [4]],
    ['Cinco seguidas', FIVE, [4]],
    ['Las siete blancas', WHITES, [4]],
  ] },
  { id: 'negras', name: 'Teclas negras', icon: 'sharp', about: 'Los sostenidos entran de a poco.', ask: 'nota', ref: 'cada', levels: [
    ['Entra {6}', [0, 4, 6, 7], [4]],
    ['Entra {3}', [0, 2, 3, 4, 7], [4]],
    ['Entran {8} y {10}', [0, 7, 8, 9, 10], [4]],
    ['Entra {1}', [0, 1, 2, 10, 11], [4]],
    ['Solo negras', BLACKS, [4]],
    ['Las doce', ALL, [4]],
  ] },
  { id: 'salto', name: 'Cualquier octava', icon: 'jump', about: 'La nota salta de octava. Tú solo di el nombre.', ask: 'nota', ref: 'inicio', levels: [
    ['{0} y {7}', [0, 7], [3, 4, 5]],
    ['{0}, {4}, {7}', [0, 4, 7], [3, 4, 5]],
    ['Cinco seguidas', FIVE, [3, 4, 5]],
    ['Siete blancas', WHITES, [3, 4, 5]],
    ['Doce en dos octavas', ALL, [4, 5]],
    ['Doce en cuatro', ALL, [3, 4, 5, 6]],
  ] },
  { id: 'octava', name: 'Nota y octava', icon: 'stairs', about: 'Ahora también cuenta en qué octava está.', ask: 'octava', ref: 'inicio', levels: [
    ['¿Cuál {0} es?', [0], [3, 4, 5]],
    ['{0} y {7}', [0, 7], [3, 4, 5]],
    ['{0}, {4}, {7}', [0, 4, 7], [3, 4, 5]],
    ['Blancas en dos', WHITES, [4, 5]],
    ['Blancas en tres', WHITES, [3, 4, 5]],
    ['Doce en tres', ALL, [3, 4, 5]],
  ] },
  { id: 'absoluto', name: 'Oído absoluto', icon: 'ear', about: 'Sin botón de {0}. Un barrido borra la nota anterior.', ref: 'no', ask: 'nota', levels: [
    ['Tres notas', [0, 4, 7], [4]],
    ['Siete blancas', WHITES, [4]],
    ['Las doce', ALL, [4]],
    ['Blancas que saltan', WHITES, [3, 4, 5]],
    ['Blancas y octava', WHITES, [3, 4, 5], 'octava'],
    ['El piano completo', ALL, [2, 3, 4, 5, 6], 'octava'],
  ] },
];

const howMany = (pcs, octs) => (pcs.length * octs.length <= 9 ? 10 : pcs.length * octs.length <= 14 ? 12 : 15);

let id = 0;
export const CHAPTERS = plan.map((c, ci) => ({
  ...c, index: ci,
  levels: c.levels.map(([name, pcs, octs, ask]) => ({
    id: ++id, chapter: ci, name, pcs, octs, ask: ask || c.ask, ref: c.ref, q: howMany(pcs, octs),
  })),
}));
export const LEVELS = CHAPTERS.flatMap((c) => c.levels);
export const levelById = (n) => LEVELS[n - 1];

export const poolOf = ({ pcs, octs }) => octs.flatMap((o) => pcs.map((p) => midi(p, o))).sort((a, b) => a - b);

/** Estrellas: 70 % abre el siguiente nivel, 85 % da dos, todo bien da tres. */
export const goals = (q) => [Math.ceil(q * 0.7), Math.ceil(q * 0.85), q];
export const starsFor = (ok, q) => goals(q).filter((g) => ok >= g).length;

/* ---------- sin fin: empieza con pocas notas y entra una nueva cada `every` aciertos ---------- */

const grow = (start, adds, octs) => {
  const stages = [{ pcs: start, octs }];
  for (const a of adds) stages.push({ pcs: [...stages.at(-1).pcs, a].sort((x, y) => x - y), octs });
  return stages;
};
export const ENDLESS = [
  { id: 'blancas', name: 'Siete blancas', icon: 'piano', about: 'Empieza con {0}, {4} y {7}.', ask: 'nota', ref: 'cada', every: 4,
    stages: grow([0, 4, 7], [2, 9, 5, 11], [4]) },
  { id: 'doce', name: 'Doce notas', icon: 'sharp', about: 'Empieza con las blancas y van entrando las negras.', ask: 'nota', ref: 'cada', every: 4,
    stages: grow(WHITES, [6, 10, 3, 8, 1], [4]) },
  { id: 'octavas', name: 'Nota y octava', icon: 'stairs', about: 'De una octava a tres, y al final las doce.', ask: 'octava', ref: 'inicio', every: 4,
    stages: [
      { pcs: [0, 4, 7], octs: [4] }, { pcs: [0, 4, 7], octs: [4, 5] }, { pcs: [0, 4, 7], octs: [3, 4, 5] },
      { pcs: PENTA, octs: [3, 4, 5] }, { pcs: WHITES, octs: [3, 4, 5] }, { pcs: ALL, octs: [3, 4, 5] },
    ] },
];
export const endlessById = (x) => ENDLESS.find((e) => e.id === x);
