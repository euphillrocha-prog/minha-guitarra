'use strict';
// ---------- Progressões: em quais tons o acorde se encaixa e que sequências dá para tocar ----------
const LETTERS = 'CDEFGAB';
const LETTER_PITCH = [0, 2, 4, 5, 7, 9, 11];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const FIELDS = [
  { id: 'maior', label: 'maior', group: 'Tons maiores', steps: [0, 2, 4, 5, 7, 9, 11],
    tonics: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'],
    progressions: [[0, 4, 5, 3], [0, 3, 4], [1, 4, 0], [0, 5, 3, 4], [5, 3, 0, 4], [3, 0, 4, 5], [3, 4, 2, 5], [0, 2, 3, 4],
      [2, 5, 1, 4, 0], [0, 6, 2, 5], [0, 4, 5, 2, 3, 0, 3, 4], [0, 3, 6, 2, 5, 1, 4, 0]] },
  { id: 'menor', label: 'menor', group: 'Tons menores', steps: [0, 2, 3, 5, 7, 8, 10],
    tonics: ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'],
    progressions: [[0, 5, 2, 6], [0, 3, 4], [0, 6, 5, 6], [1, 4, 0], [0, 5, 6, 0], [0, 3, 6, 2], [5, 6, 0], [0, 3, 6, 2, 5, 1, 4, 0]] },
  { id: 'harmonica', label: 'menor harmônica', group: 'Menor harmônica (V maior)', steps: [0, 2, 3, 5, 7, 8, 11],
    tonics: ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'],
    progressions: [[0, 3, 4, 0], [1, 4, 0], [0, 5, 4], [0, 2, 3, 4], [0, 6, 0], [0, 3, 1, 4, 0]] },
];

// Nome da nota de um grau, com a letra certa (ex.: em D maior o III é F#, não Gb).
function degreeNote(tonic, steps, degree) {
  const letter = (LETTERS.indexOf(tonic[0]) + degree) % 7;
  const pc = (pitch(tonic) + steps[degree]) % 12;
  const diff = (pc - LETTER_PITCH[letter] + 18) % 12 - 6;
  const name = LETTERS[letter] + (diff === 1 ? '#' : diff === -1 ? 'b' : '');
  // dobrado sustenido/bemol e grafias como E# confundem: usa o nome comum
  return Math.abs(diff) > 1 || ['E#', 'B#', 'Fb', 'Cb'].includes(name) ? MIX[pc] : name;
}

// Acorde do grau, empilhando terças da própria escala (com ou sem a sétima).
function degreeChord(field, tonic, degree, seventh) {
  const at = i => (field.steps[(degree + i) % 7] - field.steps[degree] + 12) % 12;
  const tones = [0, at(2), at(4), ...(seventh ? [at(6)] : [])].join();
  const suffix = { '0,4,7': '', '0,3,7': 'm', '0,3,6': '°', '0,4,8': '+', '0,4,7,11': '7M', '0,4,7,10': '7',
    '0,3,7,10': 'm7', '0,3,6,10': 'm7(b5)', '0,3,6,9': '°', '0,3,7,11': 'm(7M)', '0,4,8,11': '7M(#5)' }[tones] ?? '';
  const roman = ROMAN[degree] + suffix;
  return { name: degreeNote(tonic, field.steps, degree) + suffix, roman };
}

// Tons e graus em que o acorde cabe. Se as tensões saírem da escala, vale o acorde básico.
function keysFor(name) {
  const c = parseChord(name);
  if (!c) return { keys: [], loose: false };
  const find = tones => {
    const notes = tones.map(t => (c.root + t) % 12);
    return FIELDS.flatMap(field => field.tonics.flatMap(tonic => {
      const scale = field.steps.map(s => (pitch(tonic) + s) % 12);
      const degree = scale.indexOf(c.root);
      // a terça e a quinta do acorde precisam ser as do acorde daquele grau
      const triad = [0, 2, 4].map(i => scale[(degree + i) % 7]);
      const sameTriad = tones.filter(t => [3, 4, 6, 7, 8].includes(t)).every(t => triad.includes((c.root + t) % 12));
      return degree >= 0 && sameTriad && notes.every(n => scale.includes(n)) ? [{ field, tonic, degree }] : [];
    })).sort((a, b) => FIELDS.indexOf(a.field) - FIELDS.indexOf(b.field) || a.degree - b.degree);
  };
  const exact = find(c.tones);
  return exact.length ? { keys: exact, loose: false } : { keys: find(c.tones.filter(t => [0, 7, 10, 11].includes(t) || t === (c.tones.includes(4) ? 4 : 3))), loose: true };
}

function openProgression(name, frets) {
  const d = h('dialog', { class: 'progression-dialog' });
  let timers = [];
  const stop = () => { timers.forEach(clearTimeout); timers = []; };
  d.onclose = () => { stop(); d.remove(); };
  const close = h('button', { class: 'ghost', onclick: () => d.close() }, 'Fechar');
  const c = parseChord(name);
  const seventh = c.tones.some(t => t === 10 || t === 11 || (t === 9 && c.tones.includes(6)));

  const showKeys = () => {
    stop();
    const { keys, loose } = keysFor(name);
    d.replaceChildren(h('h2', {}, `${name}: onde se encaixa`),
      h('p', { class: 'mute' }, !keys.length ? 'Não achei este acorde nas escalas maior e menor.'
        : loose ? 'As tensões deste acorde saem da escala. Os tons abaixo valem para o acorde básico.' : 'Escolha o tom. Ao lado, o grau do acorde nele.'),
      ...FIELDS.flatMap(field => {
        const list = keys.filter(k => k.field === field);
        return list.length ? [h('h3', {}, field.group), h('div', { class: 'keys' }, list.map(k =>
          h('button', { onclick: () => showKey(k) }, h('b', {}, `${k.tonic} ${field.id === 'maior' ? 'maior' : 'menor'}`),
            h('small', {}, `grau ${degreeChord(field, k.tonic, k.degree, seventh).roman}`))))] : [];
      }),
      h('div', { class: 'row end' }, close));
    d.scrollTop = 0;
  };

  const showKey = ({ field, tonic, degree }) => {
    const sequence = degrees => {
      const chords = degrees.map(g => {
        const x = degreeChord(field, tonic, g, seventh);
        const shape = g === degree ? frets : (allShapes(x.name)[0] || chordShapes(x.name)[0]);
        return { ...x, shape, current: g === degree };
      });
      const cards = chords.map(x => h('button', { class: 'shape' + (x.current ? ' current' : ''), onclick: () => x.shape && strum(x.shape) },
        h('small', {}, x.roman), h('b', {}, x.current ? name : x.name), x.shape ? chordSvg(x.shape) : null));
      const play = () => {
        stop();
        chords.forEach((x, i) => timers.push(setTimeout(() => {
          cards.forEach((el, j) => el.classList.toggle('playing', i === j));
          if (x.shape) strum(x.shape);
        }, i * 1500)));
        timers.push(setTimeout(() => cards.forEach(el => el.classList.remove('playing')), chords.length * 1500));
      };
      return h('div', { class: 'sequence' },
        h('div', { class: 'row between' }, h('b', {}, chords.map(x => x.roman).join(' – ')), h('button', { onclick: play }, '▶ Ouvir')),
        h('div', { class: 'shapes' }, cards));
    };
    stop();
    d.replaceChildren(h('h2', {}, `Tom de ${tonic} ${field.id === 'maior' ? 'maior' : 'menor'}`),
      h('p', { class: 'mute' }, `Para improvisar: escala de ${tonic} ${field.label}. O ${name} está destacado.`),
      h('div', { class: 'row' }, h('button', { onclick: showKeys }, '‹ Outros tons'), close),
      h('h3', {}, 'Progressões'), ...field.progressions.filter(p => p.includes(degree)).map(sequence),
      h('h3', {}, 'Campo harmônico completo'), sequence([0, 1, 2, 3, 4, 5, 6]));
    d.scrollTop = 0;
  };

  document.body.append(d);
  showKeys();
  d.showModal();
}
