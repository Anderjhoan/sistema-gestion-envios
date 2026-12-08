// Code 39 minimalista, sin dependencias. Adecuado para códigos ENV-/DSP-/FAC-
// (mayúsculas, dígitos y guion). Devuelve anchos de módulos para dibujar en SVG.

// Cada patrón son 9 anchos: barra, espacio, barra, espacio, ..., barra.
const PATRONES = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  A: 'nnnwnnwnw', B: 'wnnwnnwnn', C: 'nnwwnnwnn', D: 'nnnwwnwnn',
  E: 'wnnwwnwnw', F: 'nnwwwnwnw', G: 'nnnwnwwnw', H: 'wnnwnwwnn',
  I: 'nnwwnwwnn', J: 'nnnwwwwnn', K: 'wnnwnnwnw', L: 'nnwwnnwnw',
  M: 'wnnwwnwnn', N: 'nnnwwnwnn', O: 'wnnwwnwnw', P: 'nnwwwnwnn',
  Q: 'nnnwnnwwn', R: 'wnnwnnwwn', S: 'nnwwnnwwn', T: 'nnnwwnwwn',
  U: 'wnnwwnwwn', V: 'nnwwwnwwn', W: 'nnnwwnwnn', X: 'wnnwwnwnn',
  Y: 'nnwwwnwnn', Z: 'wnnwnnwnw',
  '-': 'nwnnnnwnw', '.': 'wnnnnwnnw', ' ': 'nwnnwnwnn',
  $: 'nwnwnwnnn', '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn',
  '*': 'nwnnwnwnn',
};

const ANCHO = { n: 1, w: 3 };

export function barrasCode39(texto) {
  const limpio = String(texto || '')
    .toUpperCase()
    .replace(/[^0-9A-Z\-. ]/g, '')
    .slice(0, 45);
  if (!limpio) return [];
  const contenido = `*${limpio}*`;
  const modulos = [];
  for (const ch of contenido) {
    const patron = PATRONES[ch] || PATRONES['-'];
    for (let i = 0; i < patron.length; i++) {
      modulos.push(ANCHO[patron[i]]);
      if (i < patron.length - 1) modulos.push(1); // espacio entre elementos
    }
    modulos.push(1); // espacio intercarácter
  }
  return modulos;
}

export function rectangulosCode39(texto, altura = 34) {
  const modulos = barrasCode39(texto);
  const rects = [];
  let x = 0;
  modulos.forEach((ancho, i) => {
    if (i % 2 === 0) rects.push({ x, ancho, alto: altura });
    x += ancho;
  });
  return { rects, anchoTotal: x };
}
