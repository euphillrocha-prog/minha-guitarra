'use strict';
// ---------- Desenho (shape) dos acordes no braço ----------
const OPEN_STRINGS = [40, 45, 50, 55, 59, 64];
const shapeCache = new Map();

// Desenhos que todo mundo usa (da 6ª para a 1ª corda). Vêm antes dos calculados.
const OPEN_SHAPES = {
  C: 'x32010', D: 'xx0232', E: '022100', G: '320003', A: 'x02220', Am: 'x02210', Em: '022000', Dm: 'xx0231',
  C7: 'x32310', D7: 'xx0212', E7: '020100', G7: '320001', A7: 'x02020', B7: 'x21202', Am7: 'x02010', Em7: '020000', Dm7: 'xx0211',
  C7M: 'x32000', D7M: 'xx0222', G7M: '320002', A7M: 'x02120', E7M: '021100', F7M: 'xx3210',
  Asus4: 'x02230', Dsus4: 'xx0233', Esus4: '022200', A4: 'x02230', D4: 'xx0233', E4: '022200', C9: 'x32030',
};
// Desenhos com pestana, pelo formato de E (tônica na 6ª) e de A (tônica na 5ª).
const BARRE = {
  '0,4,7': ['022100', 'x02220'], '0,3,7': ['022000', 'x02210'], '0,4,7,10': ['020100', 'x02020'],
  '0,3,7,10': ['020000', 'x02010'], '0,4,7,11': ['0x110x', 'x02120'], '0,5,7': ['022200', 'x02230'], '0,7': ['022xxx', 'x022xx'],
};
const toFrets = (s, add = 0) => [...s].map(ch => (ch === 'x' ? -1 : +ch + add));

function usualShapes(key, c) {
  const list = OPEN_SHAPES[key] ? [toFrets(OPEN_SHAPES[key])] : [];
  const forms = c.bass === c.root && BARRE[[...c.tones].sort((a, b) => a - b).join()];
  if (forms) {
    [[forms[0], (c.root + 8) % 12], [forms[1], (c.root + 3) % 12]]
      .sort((a, b) => a[1] - b[1]).forEach(([s, fret]) => list.push(toFrets(s, fret)));
  }
  return list.filter((s, i) => list.findIndex(o => o.join() === s.join()) === i);
}

function chordShapes(name) {
  const key = bare(name);
  if (shapeCache.has(key)) return shapeCache.get(key);
  const c = parseChord(key);
  if (!c) return [];
  const want = c.tones.map(t => (c.root + t) % 12);
  const allowed = new Set([...want, c.bass]);
  // a quinta pode faltar em acordes com 4 ou mais notas; a tônica, em acordes muito cheios
  const optional = new Set();
  if (want.length >= 4) optional.add((c.root + 7) % 12);
  if (want.length >= 5) optional.add(c.root);
  const found = [];
  for (let base = 1; base <= 10; base++) {
    const options = OPEN_STRINGS.map(open => {
      const o = [-1];
      if (allowed.has(open % 12) && base <= 3) o.push(0);
      for (let f = base; f < base + 4; f++) if (allowed.has((open + f) % 12)) o.push(f);
      return o;
    });
    const frets = [];
    const walk = s => {
      if (s === 6) { const sc = scoreShape(frets, c, want, optional); if (sc !== null) found.push({ frets: [...frets], score: sc }); return; }
      for (const f of options[s]) {
        if (f === -1 && frets.some(x => x >= 0) && s < 4) continue; // sem corda muda no meio
        frets.push(f); walk(s + 1); frets.pop();
      }
    };
    walk(0);
  }
  found.sort((a, b) => b.score - a.score);
  const position = frets => Math.min(...frets.filter(f => f > 0), 99);
  const picked = usualShapes(key, c).map(frets => ({ frets, pos: position(frets) }));
  for (const s of found) {
    if (picked.length >= 5) break;
    const pos = position(s.frets);
    if (picked.every(p => Math.abs(p.pos - pos) >= 2)) picked.push({ frets: s.frets, pos });
  }
  shapeCache.set(key, picked.map(p => p.frets));
  return shapeCache.get(key);
}

function scoreShape(frets, c, want, optional) {
  const sounding = frets.map((f, i) => (f < 0 ? null : OPEN_STRINGS[i] + f)).filter(n => n !== null);
  const power = want.length === 2;
  if (sounding.length < (power ? 2 : 4) || (power && sounding.length > 3)) return null;
  if (Math.min(...sounding) % 12 !== c.bass) return null;
  const has = new Set(sounding.map(n => n % 12));
  if (want.some(n => !has.has(n) && !optional.has(n))) return null;
  const pressed = frets.filter(f => f > 0);
  const min = Math.min(...pressed), max = Math.max(...pressed, 0);
  let fingers = pressed.length, barre = false;
  if (fingers > 1) {
    const first = frets.indexOf(min), last = frets.lastIndexOf(min);
    if (first !== last && frets.slice(first, last + 1).every(f => f >= min)) {
      fingers = 1 + pressed.filter(f => f > min).length; barre = true;
    }
  }
  if (fingers > 4) return null;
  const open = frets.filter(f => f === 0).length;
  const innerMute = frets.slice(frets.findIndex(f => f >= 0)).some(f => f < 0);
  const span = pressed.length ? max - min : 0;
  return sounding.length * 10 + open * 4 - (pressed.length ? min : 0) * 4 - fingers * 3 - span * 3 -
    (barre ? 2 : 0) - (innerMute ? 14 : 0) - (span > 2 && min < 3 ? 2 : 0);
}

// Desenho do acorde: número dos dedos, pestana e, embaixo, as cordas (● baixo, ○ toca, ✕ não toca).
function chordSvg(frets) {
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, text) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const svg = el('svg', { viewBox: '0 0 150 190', class: 'chord-svg' });
  const pressed = frets.filter(f => f > 0);
  const start = Math.max(...pressed, 0) <= 5 ? 1 : Math.min(...pressed);
  const x = s => 34 + s * 20, y = r => 14 + r * 29;
  for (let s = 0; s < 6; s++) svg.append(el('line', { x1: x(s), y1: y(0), x2: x(s), y2: y(5), stroke: '#77736c', 'stroke-width': 2 }));
  for (let r = 0; r <= 5; r++) svg.append(el('line', { x1: x(0), y1: y(r), x2: x(5), y2: y(r), stroke: '#55514a', 'stroke-width': 1.5 }));
  if (start === 1) svg.append(el('rect', { x: x(0) - 1, y: y(0) - 6, width: 102, height: 7, rx: 3, fill: '#8a857a' }));
  else svg.append(el('text', { x: 14, y: y(0) + 20, fill: 'var(--mute)', 'font-size': 16, 'text-anchor': 'middle' }, start));
  const hand = fingering(frets) || { fingers: [], barre: null };
  const dot = (s, fret, finger) => {
    const cy = y(fret - start) + 14.5;
    svg.append(el('circle', { cx: x(s), cy, r: 9.5, fill: 'var(--text)' }));
    if (finger) svg.append(el('text', { x: x(s), y: cy + 4.5, fill: '#121214', 'font-size': 13, 'font-weight': 700, 'text-anchor': 'middle' }, finger));
  };
  const { barre } = hand;
  if (barre) {
    const cy = y(barre.fret - start) + 14.5;
    svg.append(el('rect', { x: x(barre.from) - 8, y: cy - 7, width: x(barre.to) - x(barre.from) + 16, height: 14, rx: 7, fill: 'var(--text)' }));
  }
  frets.forEach((f, s) => { if (f > 0 && !(barre && f === barre.fret && s >= barre.from && s <= barre.to)) dot(s, f, hand.fingers[s]); });
  const bass = frets.findIndex(f => f >= 0);
  frets.forEach((f, s) => {
    if (f < 0) svg.append(el('text', { x: x(s), y: 180, fill: 'var(--text)', 'font-size': 15, 'text-anchor': 'middle' }, '✕'));
    else svg.append(el('circle', { cx: x(s), cy: 175, r: 5, fill: s === bass ? 'var(--text)' : 'none', stroke: 'var(--text)', 'stroke-width': 2 }));
  });
  return svg;
}

function strum(frets) {
  wakeAudio();
  frets.map((f, i) => (f < 0 ? null : OPEN_STRINGS[i] + f)).filter(n => n !== null).forEach((midi, i) => {
    const t = audioCtx.currentTime + i * 0.035;
    if (Guitar.ready) return Guitar.play(midi, t, 2.2, { vol: 0.55 });
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'triangle';
    o.frequency.value = freqOf(midi);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
    o.connect(g).connect(audioCtx.destination);
    o.start(t); o.stop(t + 1.7);
  });
}

function showChord(name) {
  const shapes = chordShapes(name);
  if (!shapes.length) return toast(`Ainda não sei desenhar o acorde ${bare(name)}.`);
  let i = 0;
  const d = h('dialog', { class: 'chord-dialog' });
  const draw = () => d.replaceChildren(
    h('h2', {}, bare(name)), chordSvg(shapes[i]),
    h('div', { class: 'row', style: 'justify-content:center' },
      h('button', { onclick: () => { i = (i + shapes.length - 1) % shapes.length; draw(); } }, '‹'),
      h('span', { class: 'mute' }, `${i + 1} de ${shapes.length}`),
      h('button', { onclick: () => { i = (i + 1) % shapes.length; draw(); } }, '›')),
    h('div', { class: 'row', style: 'justify-content:center' },
      h('button', { class: 'primary', onclick: () => strum(shapes[i]) }, '🔊 Ouvir'),
      h('button', { onclick: () => d.close() }, 'Fechar')));
  draw();
  d.onclose = () => d.remove();
  d.onclick = e => { if (e.target === d) d.close(); };
  document.body.append(d);
  d.showModal();
}
