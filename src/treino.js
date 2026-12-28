'use strict';
// ---------- Medidor de velocidade ----------
const DRILLS = [
  ['alternada', 'Palhetada alternada (1 corda)'], ['troca', 'Troca de corda'], ['cromatico', 'Cromático 1-2-3-4'], ['3npc', '3 notas por corda'],
  ['legato', 'Legato'], ['sequencias', 'Sequências de 4'], ['sweep', 'Sweep'], ['tapping', 'Tapping'],
];

function speedChart(entries) {
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, text) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const list = entries.slice(-12), W = 320, H = 140;
  const min = Math.min(...list.map(e => e.bpm)) - 10, max = Math.max(...list.map(e => e.bpm)) + 10;
  const x = i => (list.length === 1 ? W / 2 : 20 + i * (W - 40) / (list.length - 1));
  const y = v => H - 22 - (v - min) / (max - min) * (H - 44);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' });
  svg.append(el('polyline', { points: list.map((e, i) => `${x(i)},${y(e.bpm)}`).join(' '), fill: 'none', stroke: 'var(--acc)', 'stroke-width': 2 }));
  list.forEach((e, i) => {
    const dot = el('circle', { cx: x(i), cy: y(e.bpm), r: 4, fill: 'var(--acc)' });
    dot.append(el('title', {}, `${e.bpm} BPM em ${e.dia.split('-').reverse().join('/')}`));
    svg.append(dot);
    if (i === 0 || i === list.length - 1) {
      svg.append(el('text', { x: x(i), y: y(e.bpm) - 9, fill: 'var(--text)', 'font-size': 12, 'text-anchor': 'middle' }, e.bpm));
      svg.append(el('text', { x: x(i), y: H - 4, fill: 'var(--mute)', 'font-size': 10, 'text-anchor': 'middle' }, e.dia.slice(8) + '/' + e.dia.slice(5, 7)));
    }
  });
  return svg;
}

const Speed = { drill: 'alternada', bpm: 80 };
async function renderSpeed(el) {
  const all = (await DB.all('estudo')).filter(x => x.id.startsWith('vel:'));
  const mine = all.filter(x => x.drill === Speed.drill).sort((a, b) => a.quando - b.quando);
  const best = mine.length ? Math.max(...mine.map(e => e.bpm)) : 0;
  const value = h('div', { class: 'result' }, String(Speed.bpm));
  const change = d => { Speed.bpm = Math.min(250, Math.max(40, Speed.bpm + d)); value.textContent = Speed.bpm; };
  const sel = h('select', { onchange: () => { Speed.drill = sel.value; Study.stopAll(); el.replaceChildren(); renderSpeed(el); } }, DRILLS.map(([v, t]) => h('option', { value: v }, t)));
  sel.value = Speed.drill;
  let running = false;
  const play = h('button', { class: 'primary', onclick: () => {
    const was = running;
    Study.stopAll();
    if (was) return;
    running = true; play.textContent = '⏹ Parar';
    Study.onStop = () => { running = false; play.textContent = '⏱ Metrônomo'; };
    wakeAudio(); Metro.start(() => Speed.bpm, () => 4);
  } }, '⏱ Metrônomo');
  el.replaceChildren(
    h('div', { class: 'card', style: 'text-align:center' }, sel, value, h('div', { class: 'mute' }, 'BPM (4 notas por clique)'),
      h('div', { class: 'row', style: 'justify-content:center' }, [-10, -2, 2, 10].map(d => h('button', { onclick: () => change(d) }, (d > 0 ? '+' : '') + d))),
      h('div', { class: 'row', style: 'justify-content:center;margin-top:8px' }, play,
        h('button', { onclick: async () => {
          await DB.put('estudo', { id: 'vel:' + uid(), drill: Speed.drill, bpm: Speed.bpm, dia: isoDay(new Date()), quando: Date.now() });
          toast('Velocidade registrada.'); Study.stopAll(); renderSpeed(el);
        } }, '💾 Saiu limpo, registrar'))),
    h('div', { class: 'card' }, mine.length
      ? h('div', {}, h('b', {}, `Recorde: ${best} BPM`), h('span', { class: 'mute' }, ` · ${mine.length} registro(s)`), speedChart(mine),
        h('button', { class: 'ghost', onclick: async () => { await DB.del('estudo', mine[mine.length - 1].id); renderSpeed(el); } }, 'Apagar o último'))
      : h('p', { class: 'mute' }, 'Ainda sem registros neste exercício. Comece num andamento confortável e registre o maior que sair limpo.')),
    h('div', { class: 'card' }, h('b', {}, 'Como subir a velocidade'),
      h('p', {}, '1. Aqueça devagar e ache o BPM em que sai perfeito. 2. Faça rajadas curtas (1 compasso) 10% acima, relaxando entre elas. 3. Volte um pouco abaixo do limite e toque contínuo. 4. Se travar o braço, pare e reduza.')));
}

// ---------- Base para improvisar ----------
// graus: [semitons a partir do tom, tipo do acorde]
const BACKINGS = [
  ['Pop: I V vi IV', false, [[0, ''], [7, ''], [9, 'm'], [5, '']]],
  ['I IV V', false, [[0, ''], [5, ''], [7, ''], [5, '']]],
  ['II V I (jazz)', false, [[2, 'm7'], [7, '7'], [0, '7M'], [0, '7M']]],
  ['Menor: i VI III VII', true, [[0, 'm'], [8, ''], [3, ''], [10, '']]],
  ['Menor com V7', true, [[0, 'm'], [5, 'm'], [7, '7'], [0, 'm']]],
  ['Blues 12 compassos', false, [0, 0, 0, 0, 5, 5, 0, 0, 7, 5, 0, 7].map(d => [d, '7']), 'Blues'],
  ['Vamp mixolídio', false, [[0, ''], [10, ''], [5, ''], [0, '']], 'Mixolídio'],
  ['Vamp dórico', true, [[0, 'm7'], [5, '7']], 'Dórico'],
];

const Backing = {
  key: 'A', which: 0, bpm: 80, scale: '', timer: 0,
  stop() { clearInterval(this.timer); this.timer = 0; this.pending?.forEach(clearTimeout); this.pending = []; this.onStop?.(); },
  chords() { const root = pitch(this.key); return BACKINGS[this.which][2].map(([d, q]) => MIX[(root + d) % 12] + q); },
  hit(t, freq, type, peak, length, cut) {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain(), f = audioCtx.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    f.type = 'lowpass'; f.frequency.value = cut;
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.001, t + length);
    o.connect(f).connect(g).connect(audioCtx.destination);
    o.start(t); o.stop(t + length);
    return o;
  },
  start(onChord) {
    this.stop(); wakeAudio();
    let next = audioCtx.currentTime + 0.1, beat = 0;
    const schedule = () => {
      while (next < audioCtx.currentTime + 0.2) {
        const chords = this.chords(), i = Math.floor(beat / 4) % chords.length, c = parseChord(chords[i]), b = beat % 4;
        const beatLength = 60 / this.bpm;
        if (next >= audioCtx.currentTime - 0.01) {
          // bumbo no 1 e 3, caixa no 2 e 4, baixo em todos, acorde no 1 e no 3
          if (b % 2 === 0) this.hit(next, 120, 'sine', 0.6, 0.15, 500).frequency.exponentialRampToValueAtTime(45, next + 0.12);
          else this.hit(next, 190, 'triangle', 0.25, 0.09, 3000);
          this.hit(next, freqOf(36 + c.root), 'triangle', 0.3, beatLength * 0.9, 600);
          if (b % 2 === 0) c.tones.forEach((t, k) => {
            const midi = 52 + ((c.root - 4 + 12) % 12) + t;
            if (Guitar.ready) Guitar.play(midi, next + 0.01 + k * 0.015, beatLength * 1.6, { vol: 0.22 });
            else this.hit(next + 0.01, freqOf(midi), 'sawtooth', 0.05, beatLength * 1.8, 1400);
          });
          if (b === 0) this.pending.push(setTimeout(() => onChord(i), Math.max(0, (next - audioCtx.currentTime) * 1000)));
        }
        next += beatLength; beat++;
      }
    };
    this.pending = [];
    this.timer = setInterval(schedule, 40);
    schedule();
  },
};

function renderBacking(el) {
  const [name, minor, degrees, mode] = BACKINGS[Backing.which];
  const scales = minor ? ['Pentatônica menor', 'Menor natural', 'Blues', 'Dórico', 'Menor harmônica', 'Menor melódica']
    : ['Pentatônica maior', 'Escala maior', 'Mixolídio', 'Lídio', 'Blues', 'Pentatônica menor'];
  if (!scales.includes(Backing.scale)) Backing.scale = mode || scales[0];
  const chords = Backing.chords();
  const neck = h('div'), chips = h('div', { class: 'row' }, chords.map(c => h('button', { class: 'chip', onclick: () => showChord(c) }, c)));
  // braço com as notas do acorde da vez em destaque
  const paint = i => {
    [...chips.children].forEach((b, k) => b.classList.toggle('on', k === i));
    const c = parseChord(chords[Math.max(0, i)]), tones = c.tones.map(t => (c.root + t) % 12);
    if (!SHAPES[Backing.scale]) return; // trocando de sequência: a tela vai ser refeita
    neck.replaceChildren(...fretboard(NOTES[pitch(Backing.key)], Backing.scale));
    if (i >= 0) neck.querySelectorAll('.dot').forEach(d => d.classList.add(tones.includes(pitch(d.textContent)) ? 'target' : 'dim'));
  };
  const select = (options, value, onchange) => {
    const s = h('select', { onchange: () => onchange(s.value) }, options.map(([v, t]) => h('option', { value: v }, t)));
    s.value = value; return s;
  };
  const redraw = () => { const was = !!Backing.timer; Study.stopAll(); renderBacking(el); if (was) el.querySelector('.play-backing').click(); };
  const play = h('button', { class: 'primary play-backing', onclick: () => {
    if (Backing.timer) return Study.stopAll();
    Study.stopAll();
    play.textContent = '⏹ Parar';
    Backing.onStop = () => { play.textContent = '▶ Tocar base'; paint(-1); };
    Backing.start(paint);
  } }, '▶ Tocar base');
  const bpm = h('b', {}, `${Backing.bpm} BPM`);
  const change = d => { Backing.bpm = Math.min(200, Math.max(40, Backing.bpm + d)); bpm.textContent = `${Backing.bpm} BPM`; };
  el.replaceChildren(
    h('div', { class: 'card' },
      h('div', { class: 'row' }, 'Tom', select(MIX.map(n => [n, n + (minor ? 'm' : '')]), Backing.key, v => { Backing.key = v; redraw(); }),
        select(BACKINGS.map((b, i) => [String(i), b[0]]), String(Backing.which), v => { Backing.which = +v; Backing.scale = ''; redraw(); })),
      h('div', { class: 'row' }, play, h('button', { onclick: () => change(-5) }, '−'), bpm, h('button', { onclick: () => change(5) }, '+')),
      chips),
    h('div', { class: 'card' },
      h('div', { class: 'row' }, 'Escala', select(scales.map(s => [s, s]), Backing.scale, v => { Backing.scale = v; paint(-1); })),
      h('p', { class: 'mute' }, 'Com a base tocando, as notas do acorde da vez ficam em destaque. Termine suas frases nelas.'),
      neck));
  paint(-1);
}
