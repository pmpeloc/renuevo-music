/**
 * Referencia de la percusión: qué golpes toca en cada compás. Sin React, sin audio y sin dependencias; siempre da lo mismo.
 * Las frases, los golpes y los volúmenes son los de la maqueta que aprobó Misael. Lo que se sumó para canciones reales está en `compasesDe`:
 * partes de cualquier largo, compases cortos, cortes de la banda y canciones rápidas.
 * Lo que da con las canciones de prueba está en `esperado.json`.
 */
export const PASOS = 16; // semicorcheas de un compás de percusión
/** Se elige por el tempo original de la canción, nunca por el que está probando el que canta. */
export function ritmoDe(bpm, feel) {
  // Más rápido que esto, dieciséis golpes por compás vuelven a sonar como una metralleta: la percusión cuenta a la mitad.
  const doble = bpm > 112;
  const real = doble ? bpm / 2 : bpm;
  const n = (real < 75 ? 0 : real < 90 ? 1 : 2) + (feel === 'drive' ? 1 : 0);
  return { ritmo: ['lento', 'medio', 'movido'][Math.min(2, n)], doble };
}

// --- Qué parte de la canción es ---

/** `fuerza`: del primer al último compás. `frases`: de qué lista de `frases.json`. `shaker`: cuánto toca, repartido a lo largo de la parte. */
const PARTES = {
  entrada: { fuerza: [0.5, 0.56], frases: 'entrada', shaker: [''] },
  estrofa: { fuerza: [0.52, 0.64], frases: 'estrofa', shaker: ['', '', '', '', 'dosycuatro', 'corcheas', 'corcheas', 'corcheas'] },
  precoro: { fuerza: [0.64, 0.9], frases: 'puente', shaker: ['dosycuatro', 'corcheas', 'corcheas', 'casi'] },
  coro: { fuerza: [0.94, 1], frases: 'coro', shaker: ['casi', 'casi', 'casi', 'casi', 'todo', 'todo', 'casi', 'todo'] },
  vuelta: { fuerza: [0.8, 0.84], frases: 'vuelta', shaker: ['corcheas', 'dosycuatro', 'dosycuatro', 'corcheas'] },
  puente: { fuerza: [0.64, 0.96], frases: 'puente', shaker: ['dosycuatro', 'dosycuatro', 'corcheas', 'corcheas', 'corcheas', 'corcheas', 'casi', 'todo'] },
  corofinal: { fuerza: [1, 1], frases: 'corofinal', shaker: ['todo', 'casi', 'todo', 'todo', 'casi', 'todo', 'todo', 'todo'] },
};
/** Por el `kind` de `sectionName()`. Lo que no reconoce («Oh», «Tag») se toca con una fuerza intermedia, entre la estrofa y el coro. */
const POR_TIPO = { In: 'entrada', V: 'estrofa', P: 'precoro', C: 'coro', Pu: 'puente', It: 'vuelta', Is: 'vuelta', So: 'vuelta', F: 'vuelta' };

/** La subida de antes del coro: corcheas que crecen y cuatro golpes seguidos al final. */
const SUBIDA = [0, 2, 4, 6, 8, 10, 12, 13, 14, 15].flatMap((q, i) => {
  const v = 0.42 + 0.058 * i, corre = [0, 0.05, -0.03, 0.06][i % 4];
  return [[q + corre, 'S', +v.toFixed(2)], ...(q % 4 ? [] : [[q, 'K', +(0.6 + q / 30).toFixed(2)]])];
});
const conGrave = (golpes, q = 0) => [...golpes, ...(golpes.some(([t, k]) => k === 'K' && Math.abs(t - q) < 0.6) ? [] : [[q, 'K', 1]])];

/**
 * Los compases de percusión de toda la canción, sobre el arreglo COMPLETO (antes de `entrance`). Pulsos desde el comienzo del arreglo.
 * `bars`: los de `arrange()`, y en cada uno con `down`, `part`: el nombre de su sección. `tipo`: `(titulo) => sectionName(titulo)?.kind`.
 */
export function compasesDe(bars, frases, { doble, tipo }) {
  const largo = doble ? 8 : 4, porPulso = PASOS / largo; // pulsos por compás de percusión, y semicorcheas por pulso
  const donde = []; let suma = 0;
  for (const { beats } of bars) { donde.push(suma); suma += beats; }
  const ultimo = bars.length - 1, final = donde[ultimo];
  const barEn = (p) => bars[donde.findLastIndex((d) => d <= p + 1e-6)];

  // Los cortes cortos de la banda. Los de un compás o más no: ahí la banda deja sola a la percusión, como hoy hace con el metrónomo.
  const cortes = [];
  bars.forEach(({ riff, over, quiet, beats }, i) => {
    if (i === ultimo || quiet || over || !riff || riff.length) return;
    if (cortes.at(-1)?.[1] === donde[i]) cortes.at(-1)[1] += beats; else cortes.push([donde[i], donde[i] + beats]);
  });
  const callados = cortes.filter(([a, b]) => b - a < 4);

  const partes = bars.flatMap((bar, i) => (bar.down && i < ultimo ? [{ titulo: bar.part, id: POR_TIPO[tipo(bar.part)] ?? 'vuelta', desde: donde[i], media: Boolean(bar.half) }] : []));
  partes.forEach((p, i) => (p.hasta = partes[i + 1]?.desde ?? final));
  const coros = partes.filter(({ id }) => id === 'coro');
  if (coros.length > 1) coros.at(-1).id = 'corofinal';

  const out = [];
  partes.forEach((parte, k) => {
    const sigue = partes[k + 1];
    const tramos = []; let p = parte.desde;
    if (parte.media) { const b = Math.min(2, parte.hasta - p); tramos.push({ desde: p, pulsos: b, alzada: true }); p += b; }
    for (; p < parte.hasta; p += largo) tramos.push({ desde: p, pulsos: Math.min(largo, parte.hasta - p) });
    const de = tramos.filter((t) => !t.alzada).length;
    let i = parte.media ? -1 : 0;
    for (const t of tramos) {
      // Lo medido en la grabación manda sobre el nombre: suave se toca como estrofa y fuerte, como coro.
      const medida = barEn(t.desde).force;
      const id = medida === 1 && parte.id !== 'entrada' ? 'estrofa' : medida === 3 && parte.id !== 'corofinal' ? 'coro' : parte.id;
      const { fuerza: [a, z], frases: lista, shaker } = PARTES[id];
      const c = { id, compas: Math.max(0, i), de, n: out.length + 1, desde: t.desde, pulsos: t.pulsos, doble };
      const l = frases[lista]; let golpes = l[(i + l.length) % l.length];
      if (i === 0 && (id === 'coro' || id === 'corofinal')) golpes = conGrave(golpes);
      if (i === de - 1 && !t.alzada) {
        // Se anuncia la parte que viene. Si se repite la misma y es corta, no: serían remates todo el tiempo.
        const cambia = !sigue || de >= 4 || sigue.titulo !== parte.titulo;
        if (!sigue) { golpes = frases.final[0]; c.remate = true; }
        else if (!cambia || de < 2) { /* sigue la frase */ }
        else if (id === 'entrada') golpes = [...golpes.filter(([x]) => x < 11.5), ...frases.remate[0].filter(([x, q]) => x >= 11.5 && 'KSXT1T2T3'.includes(q)).map(([x, q, v]) => [x, q, v * 0.75])];
        else if ((parte.id === 'puente' || parte.id === 'precoro') && de >= 4 && sigue.id.startsWith('coro') && medida !== 1) { golpes = SUBIDA; c.subida = true; }
        else { golpes = frases.remate[0]; c.remate = true; }
      }
      const base = a + (z - a) * (de > 1 ? c.compas / (de - 1) : 1);
      c.fuerza = c.remate ? Math.max(base, id === 'estrofa' ? 0.78 : 0.85) : base;
      c.shaker = shaker[Math.floor((c.compas * shaker.length) / de)];
      // Un compás corto toca el final de la frase si anuncia o empieza por la mitad; si no, el comienzo.
      c.salta = c.remate || c.subida || t.alzada ? PASOS - t.pulsos * porPulso : 0;
      const pasoDe = (pulso) => (pulso - t.desde) * porPulso + c.salta;
      c.calla = callados.filter(([x, y]) => x < t.desde + t.pulsos && y > t.desde).map(([x, y]) => [Math.max(0, pasoDe(x)), Math.min(PASOS, pasoDe(y))]);
      for (const [, vuelve] of callados) if (vuelve >= t.desde && vuelve < t.desde + t.pulsos) golpes = conGrave(golpes, pasoDe(vuelve));
      c.golpes = golpes;
      out.push(c); i++;
    }
  });
  // Con el último acorde, un golpe y se deja sonar. No se frena: el tiempo lo lleva el piano.
  if (partes.length) out.push({ id: 'final', compas: 0, de: 1, n: out.length + 1, desde: final, pulsos: bars[ultimo].beats, doble, ultimo: true, golpes: [[0, 'K', 1]], fuerza: bars[ultimo].force === 1 ? 0.6 : 1, shaker: 'uno', salta: 0, calla: [] });
  return out;
}

// --- Qué toca cada uno ---

const pasoSeg = (bpm) => 15 / bpm;
/** Un número entre -1 y 1 que parece al azar pero siempre es el mismo. */
const casi = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return 2 * (x - Math.floor(x)) - 1; };
/** Dónde golpea el cajonero lo que tocó el baterista. G: grave. A: seco, en el borde. M: abierto. t e i: la yema de cada mano. */
const AL_CAJON = { K: ['G', 1], S: ['A', 1], X: ['A', 0.75], T1: ['M', 0.85], T2: ['M', 0.75], T3: ['G', 0.9], H: ['t', 0.75], O: ['t', 0.9], R: ['t', 0.75], B: ['t', 0.9] };
/** Toquecitos sueltos para cuando el baterista no tocó semicorcheas. */
const PREPARA = [[[3, 0.34], [11, 0.26]], [[7, 0.24], [15, 0.36]], [[3, 0.3], [5, 0.2]], [[2.97, 0.26], [11, 0.36], [15, 0.22]], [[13, 0.24], [15, 0.32]]];

function cajonDe(c, shaker) {
  const paso = pasoSeg(c.bpm), g = [], cerca = (l, t, s) => l.some((o) => Math.abs(o.t - t) * paso < s);
  for (const [t, k, v] of c.golpes) {
    const m = AL_CAJON[k]; if (!m) continue;
    // Un golpe de redoblante muy flojo es un roce: va más adentro.
    g.push(k === 'S' && v < 0.4 ? { t, m: 'M', v: v * 0.9 } : { t, m: m[0], v: v * m[1] });
  }
  const llena = c.golpes.some(([t, k]) => 'HOR'.includes(k) && Math.round(t) % 2);
  if (!llena && !shaker.length && !c.remate && !c.ultimo && !c.subida)
    for (const [t, v] of PREPARA[Math.floor((casi(c.n * 3.7) + 1) * 2.499)]) g.push({ t: t + casi(c.n + t) * 0.05, m: 'i', v });
  const rango = { G: 2, A: 2, M: 1.5, t: 0, i: 0 };
  g.sort((a, b) => rango[b.m] - rango[a.m] || b.v - a.v);
  let out = [];
  for (const x of g) {
    const yema = x.m === 't' || x.m === 'i';
    // Dos manos: nada más cerca que esto, en segundos. Es lo que evita el efecto de metralleta.
    if (cerca(out, x.t, yema ? 0.125 : 0.1)) continue;
    // Se reparten el ritmo: donde suena el shaker, el cajón no rellena.
    if (yema && cerca(shaker, x.t, 0.07)) continue;
    // Algunos huecos quedan en silencio, y cambian de compás a compás.
    if (yema && llena && Math.round(x.t) % 2 && casi(c.n * 1.9 + x.t * 0.7) > 0.2) continue;
    if (yema && Math.round(x.t) % 2) x.m = 'i';
    out.push(x);
  }
  out.sort((a, b) => a.t - b.t);
  // De un repique de más de tres golpes seguidos quedan los de la corchea y los tres del final.
  const fila = []; let run = [];
  for (const x of out) { if (x.m === 't' || x.m === 'i') { fila.push(run); run = []; continue; } if (run.length && Math.round(x.t) - Math.round(run.at(-1).t) > 1) { fila.push(run); run = []; } run.push(x); }
  fila.push(run);
  const saca = new Set(fila.filter((l) => l.length > 3).flatMap((l) => l.slice(0, -3).filter((x) => Math.round(x.t) % 2)));
  out = out.filter((x) => !saca.has(x));
  // En un repique las manos se turnan: una en el borde y la otra más adentro.
  let antes = null;
  for (const x of out) { if (x.m === 'A' && antes?.m === 'A' && x.t - antes.t < 2.6) { x.m = 'M'; x.v *= 0.94; } if (x.m === 'A' || x.m === 'M' || x.m === 'G') antes = x; }
  return out;
}

/** Dónde agrega semicorcheas la mano que vuelve, si el baterista no las tocó. */
const VUELVE = [[3, 7, 11, 15], [3, 11, 15], [7, 11, 15], [1, 3, 7, 11, 15], [3, 7, 13, 15]];
/** El shaker toma del platillo del baterista el lugar y la fuerza de cada golpe. `c.shaker`: '' nada; 'dosycuatro'; 'corcheas'; 'casi' y 'todo', con semicorcheas. */
function shakerDe(c) {
  const como = c.shaker, p = pasoSeg(c.bpm); if (!como) return [];
  const uno = (q, v) => ({ q, t: q, v });
  let l;
  if (como === 'uno') l = [uno(0, 1)];
  else if (c.subida) l = [0, 2, 4, 6, 8, 10, 11, 12, 13, 14, 15].map((q) => uno(q, (q % 2 ? 0.3 : 0.42) + 0.035 * q));
  else {
    const visto = new Map();
    for (const [t, k, v] of c.golpes) { const q = Math.round(t); if ('HORBC'.includes(k) && q >= 0 && q < PASOS && !(visto.get(q)?.v >= v)) visto.set(q, { q, t: q + (t - q) * 0.75, v }); }
    // Los golpes 2 y 4 son del shaker aunque el baterista no los haya marcado, salvo en el remate.
    if (!c.remate) for (const q of [4, 12]) if (!visto.has(q)) visto.set(q, uno(q, 0.8));
    l = [...visto.values()].filter(({ q }) => como === 'dosycuatro' ? q % 8 === 4 : como === 'corcheas' ? q % 2 === 0 : como === 'todo' || q % 2 === 0 || q % 4 === 3 || casi(c.n * 5.3 + q) > 0);
    const fin = c.remate ? Math.max(0, ...l.map((x) => x.q)) : PASOS;
    if ((como === 'casi' || como === 'todo') && ![...visto.keys()].some((q) => q % 2)) {
      const de = VUELVE[Math.floor((casi(c.n * 2.3) + 1) * 2.499)];
      for (const q of como === 'todo' ? [...new Set([...de, 3, 11])] : de.slice(0, 3)) if (q < fin) l.push(uno(q, 0.3 + casi(c.n + q * 0.7) * 0.09));
    }
  }
  const lleva = c.id === 'estrofa' || c.id === 'vuelta' || (c.id !== 'coro' && c.id !== 'corofinal' && como !== 'casi' && como !== 'todo' && como !== 'uno') ? 0.84 : 1;
  return l.sort((a, b) => a.q - b.q).map(({ q, t, v }) => {
    const n = c.n * 16 + q, acento = q % 8 === 4 ? 1.06 : q % 8 === 0 ? 0.84 : q % 4 === 0 ? 0.88 : q % 2 === 0 ? 0.86 : 0.8;
    // Una frase de dos compases sube y baja apenas, como la respiración.
    const oleada = 1 + 0.07 * Math.sin(((c.n % 2) * 16 + q) / 32 * 2 * Math.PI - 1.2);
    const fuerte = Math.max(0.16, Math.min(1, (como === 'uno' ? 1 : v * acento * oleada * lleva) + casi(n + 0.5) * 0.05));
    return { m: fuerte > 0.76 ? 'F' : fuerte > 0.42 ? 'Z' : 'S', q, t: Math.max(-0.02, t * p + (q % 2 ? 0.007 : 0) + casi(n) * 0.005), v: fuerte };
  });
}

/**
 * Los golpes de un compás. `bpm`: el que está sonando, a la mitad si va doble.
 * `q`: en qué semicorchea del compás cae, desde 0; `corre`: cuántos segundos antes o después de ella. Se programa en `q` + `corre`.
 */
export function golpesDe(compas, bpm, { cajon, shaker }) {
  const c = { ...compas, bpm }, paso = pasoSeg(bpm), out = [];
  const s = shaker ? shakerDe(c) : [];
  if (cajon) for (const g of cajonDe(c, s.map(({ q }) => ({ t: q })))) { const q = Math.max(0, Math.min(PASOS - 1, Math.round(g.t))); out.push({ ins: 'cajon', m: g.m, q, t: Math.max(-0.02, g.t * paso), v: g.v }); }
  out.push(...s.map((x) => ({ ins: 'shaker', ...x })));
  const hasta = c.ultimo ? PASOS : c.salta + c.pulsos * (PASOS / (c.doble ? 8 : 4));
  return out
    .filter(({ q }) => q >= c.salta && q < hasta && !c.calla.some(([a, b]) => q >= a && q < b))
    .map(({ ins, m, q, t, v }) => ({ ins, m, q: q - c.salta, corre: t - q * paso, v, f: c.fuerza }));
}

// --- Con qué grabación y a qué volumen ---

const PESO = { G: 0, A: -2.5, M: -4, t: -14, i: -15 }; // en decibeles
export const ganancia = ({ m, v, f }) => 10 ** ((-15 * (1 - Math.min(1, v)) - 9 * (1 - f) + (PESO[m] ?? 0)) / 20);
/** Cuál de las fuerzas grabadas: más fuerte se toca, más brillante la toma. */
export const capaDe = ({ v, f }, capas) => Math.max(0, Math.min(capas - 1, Math.floor((0.55 * Math.min(1, v) + 0.45 * f) ** 1.6 * capas)));
/** Cuánto se corre el tono de cada golpe. */
export const FINO = { S: 0.025, Z: 0.02, F: 0.015, t: 0.015, i: 0.015, M: 0.008, A: 0.006, G: 0.004 };
/** Elige la toma de cada golpe: nunca una de las últimas que sonaron. `clave`: tipo de golpe + capa. Uno por canción. */
export function elegidor() {
  const usadas = {}; let n = 0;
  return (clave, cuantas, fino) => {
    const u = (usadas[clave] ??= []), libres = Array.from({ length: cuantas }, (_, i) => i).filter((i) => !u.includes(i));
    n++; const toma = libres[Math.min(libres.length - 1, Math.floor(((casi(n * 1.37) + 1) / 2) * libres.length))];
    u.push(toma); if (u.length > Math.floor(cuantas * 0.6)) u.shift();
    return { toma, tono: 1 + casi(n * 2.11) * fino, fuerza: 10 ** (casi(n * 3.19) * 0.7 / 20) };
  };
}
