// Notas, nombres, colores y figuras de cada sonido. Sin dependencias del navegador.

export const NAMES = {
  sol: ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'],
  abc: ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'],
};
export const WHITES = [0, 2, 4, 5, 7, 9, 11];
export const BLACKS = [1, 3, 6, 8, 10];
export const ALL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
export const LOW = 36;   // Do 2
export const HIGH = 95;  // Si 6
export const DO = 60;    // Do central (Do 4)

export const isBlack = (pc) => BLACKS.includes(pc);
export const midi = (pc, oct) => (oct + 1) * 12 + pc;
export const pcOf = (m) => m % 12;
export const octOf = (m) => Math.floor(m / 12) - 1;
export const nameOf = (m, sys = 'sol') => NAMES[sys][pcOf(m)];
export const spoken = (m, sys = 'sol', withOct = false) =>
  nameOf(m, sys).replace('♯', ' sostenido') + (withOct ? `, octava ${octOf(m)}` : '');

/* ---------- color: el tono es la nota, la luz es la octava ---------- */

const INK = '#18212b';
const BASE = ['#d9303b', '#e4551f', '#ea7a0b', '#f0a00c', '#f3c80f', '#66a51a',
  '#229a4e', '#0a948d', '#1583c4', '#3a5fe5', '#8742d6', '#d43183'];
const LIGHT = { 2: -0.17, 3: -0.085, 4: 0, 5: 0.07, 6: 0.14 };

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const parse = (h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));
const toHex = (rgb) => '#' + rgb.map((c) => Math.round(Math.min(1, Math.max(0, gam(c))) * 255).toString(16).padStart(2, '0')).join('');

function toLab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromLab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
const inGamut = (rgb) => rgb.every((c) => c > -0.001 && c < 1.001);

export function shift(hex, dL) {
  const [L, a, b] = toLab(parse(hex));
  const L2 = Math.min(0.92, Math.max(0.2, L + dL));
  let k = 1, rgb = fromLab([L2, a, b]);
  while (!inGamut(rgb) && k > 0) { k -= 0.03; rgb = fromLab([L2, a * k, b * k]); }
  return toHex(rgb);
}
export const luminance = (hex) => { const [r, g, b] = parse(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

const cache = new Map();
/** Color de una nota: bg = fondo, on = lo que va encima, lip = canto oscuro, glow = arena de color. */
export function colorOf(pc, oct = 4) {
  const id = pc + oct * 12;
  if (!cache.has(id)) {
    const bg = shift(BASE[pc], LIGHT[oct] ?? 0);
    cache.set(id, {
      bg,
      on: contrast(bg, '#ffffff') >= 2.6 ? '#ffffff' : INK,
      lip: shift(bg, -0.12),
      glow: shift(bg, Math.max(0, 0.74 - toLab(parse(bg))[0])),
    });
  }
  return cache.get(id);
}
export const colorOfMidi = (m) => colorOf(pcOf(m), octOf(m));

/* ---------- figuras de Chladni: cada nota ordena la arena a su manera ----------
   cos(nπu)·cos(mπv) + s·cos(mπu)·cos(nπv) = 0
   Un sostenido usa la misma pareja (n, m) que su natural, con el signo contrario.
   Al subir de octava la figura se aprieta: más frecuencia, más líneas. */

export const FIGURES = [
  [1, 3, 1], [1, 3, -1], [2, 4, 1], [2, 4, -1], [1, 5, 1], [3, 5, 1],
  [3, 5, -1], [2, 6, 1], [2, 6, -1], [4, 6, 1], [4, 6, -1], [3, 7, 1],
];
export const ZOOM = { 2: 0.52, 3: 0.74, 4: 1, 5: 1.4, 6: 1.9 };
export const figureOf = (m) => { const [n, k, s] = FIGURES[pcOf(m)]; return { n, m: k, s, z: ZOOM[octOf(m)] ?? 1 }; };
