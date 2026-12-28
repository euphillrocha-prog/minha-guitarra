'use strict';
// ---------- Dicionário de acordes: pelo desenho ou pelo nome ----------
// sufixo e notas (em semitons a partir da tônica), dos mais comuns aos mais raros
const QUALITIES = [
  ['', [0, 4, 7]], ['m', [0, 3, 7]], ['5', [0, 7]], ['7', [0, 4, 7, 10]], ['m7', [0, 3, 7, 10]], ['7M', [0, 4, 7, 11]],
  ['sus4', [0, 5, 7]], ['sus2', [0, 2, 7]], ['add9', [0, 2, 4, 7]], ['m(add9)', [0, 2, 3, 7]], ['6', [0, 4, 7, 9]], ['m6', [0, 3, 7, 9]],
  ['m(b5)', [0, 3, 6]], ['°', [0, 3, 6, 9]], ['m7(b5)', [0, 3, 6, 10]], ['+', [0, 4, 8]], ['m(7M)', [0, 3, 7, 11]],
  ['7sus4', [0, 5, 7, 10]], ['7(9)', [0, 2, 4, 7, 10]], ['m7(9)', [0, 2, 3, 7, 10]], ['7M(9)', [0, 2, 4, 7, 11]], ['6(9)', [0, 2, 4, 7, 9]],
  ['7(b9)', [0, 1, 4, 7, 10]], ['7(#9)', [0, 3, 4, 7, 10]], ['7(b5)', [0, 4, 6, 10]], ['7(#5)', [0, 4, 8, 10]],
  ['7(11)', [0, 4, 5, 7, 10]], ['m7(11)', [0, 3, 5, 7, 10]], ['7(13)', [0, 4, 7, 9, 10]],
];

const ROOTS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'];
// acordes cujo nome começa com o que foi digitado; com "/", sugere os baixos
function suggestions(text) {
  const [head, bass] = text.split('/');
  const names = ROOTS.flatMap(r => QUALITIES.map(q => r + q[0]));
  // primeiro os da nota natural, depois os com # e b
  if (bass === undefined) return names.filter(n => n.startsWith(head)).sort((a, z) => /^.[#b]/.test(a) - /^.[#b]/.test(z));
  if (!names.includes(head)) return [];
  return ROOTS.filter(b => b.startsWith(bass) && pitch(b) !== parseChord(head).root).map(b => `${head}/${b}`);
}

function identifyChord(frets) {
  const sounding = frets.map((f, i) => (f < 0 ? null : OPEN_STRINGS[i] + f)).filter(n => n !== null);
  if (!sounding.length) return [];
  const bass = Math.min(...sounding) % 12;
  const notes = [...new Set(sounding.map(n => n % 12))];
  const found = [];
  for (let root = 0; root < 12; root++) {
    const have = notes.map(n => (n - root + 12) % 12);
    QUALITIES.forEach(([suffix, tones], order) => {
      if (have.some(x => !tones.includes(x))) return;
      const missing = tones.filter(x => !have.includes(x));
      // só a quinta pode faltar, e só em acordes com 4 notas ou mais
      if (missing.length && !(tones.length >= 4 && missing.length === 1 && missing[0] === 7 && have.includes(0))) return;
      const name = MIX[root] + suffix + (bass === root ? '' : '/' + BASS[bass]);
      found.push({ name, score: (bass === root ? 0 : 50) + missing.length * 30 + order });
    });
  }
  return found.sort((a, b) => a.score - b.score).map(f => f.name).slice(0, 4);
}

TABS.dicionario = {
  mode: 'desenho',
  frets: [-1, -1, -1, -1, -1, -1], // da 6ª para a 1ª corda
  start: 1,
  query: '',
  render(el) {
    const body = h('div');
    const tab = (mode, label) => h('button', { class: this.mode === mode ? 'on' : '', onclick: () => { this.mode = mode; this.render(el); } }, label);
    el.replaceChildren(h('h2', {}, 'Dicionário de acordes'),
      h('div', { class: 'row card' }, tab('desenho', '✍️ Desenhar'), tab('nome', '🔎 Digitar'), tab('worship', '✨ Worship')), body);
    if (this.mode === 'desenho') this.drawMode(body); else if (this.mode === 'nome') this.nameMode(body); else renderWorship(body);
  },
  drawMode(body) {
    const paint = () => {
      const set = (s, f) => { this.frets[s] = f; paint(); };
      const names = identifyChord(this.frets);
      const cells = [];
      this.frets.forEach((f, s) => cells.push(h('button', { class: 'open', onclick: () => set(s, f === 0 ? -1 : 0), title: 'Corda solta ou muda' }, f === 0 ? '○' : f < 0 ? '✕' : '')));
      for (let fret = this.start; fret < this.start + 5; fret++) {
        this.frets.forEach((f, s) => cells.push(h('button', { class: 'cell', 'data-s': s, 'data-f': fret, title: `${6 - s}ª corda, casa ${fret}`,
          onclick: () => set(s, f === fret ? -1 : fret) }, f === fret ? h('span', {}, NOTES[(OPEN_STRINGS[s] + fret) % 12]) : (s === 0 ? h('small', {}, String(fret)) : ''))));
      }
      const notes = this.frets.map((f, s) => (f < 0 ? null : NOTES[(OPEN_STRINGS[s] + f) % 12])).filter(Boolean);
      body.replaceChildren(
        h('div', { class: 'card', style: 'text-align:center' },
          h('div', { class: 'result' }, names[0] || (notes.length ? '?' : '—')),
          h('div', { class: 'mute' }, !notes.length ? 'Toque nas casas para montar o acorde.' : (names[0] ? 'Notas: ' + notes.join('  ') : 'Não reconheci essas notas como um acorde.')),
          names.length > 1 ? h('div', { class: 'mute' }, 'Também pode ser: ' + names.slice(1).join(', ')) : null,
          h('div', { class: 'neck' }, cells),
          h('div', { class: 'row', style: 'justify-content:center' },
            h('button', { onclick: () => { this.start = Math.max(1, this.start - 1); paint(); } }, '‹'),
            h('span', { class: 'mute' }, `casas ${this.start} a ${this.start + 4}`),
            h('button', { onclick: () => { this.start = Math.min(12, this.start + 1); paint(); } }, '›'),
            h('button', { class: 'primary', onclick: () => strum(this.frets) }, '🔊 Ouvir'),
            h('button', { onclick: () => (notes.length ? openShape(names[0] || 'Meu acorde', [...this.frets]) : toast('Monte o acorde primeiro.')) }, '💾 Salvar'),
            h('button', { onclick: () => { this.frets = [-1, -1, -1, -1, -1, -1]; this.start = 1; paint(); } }, 'Limpar')),
          h('p', { class: 'mute' }, 'No topo: ✕ é corda que não toca e ○ é corda solta. Toque para trocar.')));
    };
    paint();
  },
  nameMode(body) {
    const result = h('div');
    // um desenho com o nome em cima; tocar no cartão faz ouvir (ou abre o acorde, nas sugestões)
    const card = (name, frets, hint, onclick) => h('button', { class: 'card shape', onclick },
      h('b', {}, name), chordSvg(frets), h('span', { class: 'mute' }, hint));
    const search = text => {
      this.query = text;
      let name = text.replace(/\s+/g, '').replace(/\*/g, '°'); // * vale como o ° de diminuto
      name = name.charAt(0).toUpperCase() + name.slice(1);
      name = name.replace(/\/([a-g])/, (_, n) => '/' + n.toUpperCase());
      if (!name) return result.replaceChildren(h('p', { class: 'mute' }, 'Comece a digitar: G, Am, G7, D/F#, C7M, Bm7(b5). Para diminuto use *, como G*.'));
      const out = [];
      const c = parseChord(name), shapes = c ? chordShapes(name) : [];
      if (shapes.length) {
        out.push(h('p', { class: 'mute' }, 'Notas: ' + [...new Set([c.bass, ...c.tones.map(t => (c.root + t) % 12)])].map(n => NOTES[n]).join('  ')),
          h('div', { class: 'shapes' }, shapes.map(frets => card(name, frets, '🔊 ouvir', () => strum(frets)))));
      }
      const others = suggestions(name).filter(x => x !== name)
        .map(x => [x, chordShapes(x)[0]]).filter(x => x[1]);
      if (others.length) {
        out.push(h('h3', {}, `Outros que começam com "${name}"`),
          h('div', { class: 'shapes' }, others.map(([x, frets]) => card(x, frets, 'ver mais formas', () => { input.value = x; search(x); input.scrollIntoView(); }))));
      }
      result.replaceChildren(...(out.length ? out : [h('p', { class: 'mute' }, `Não reconheci "${name}". Use a cifra, como C, F#m ou A7M.`)]));
    };
    const input = h('input', { type: 'search', value: this.query, placeholder: 'Digite o acorde, ex.: F#m7', autocapitalize: 'sentences', autocorrect: 'off', autocomplete: 'off', spellcheck: false, oninput: () => search(input.value) });
    body.replaceChildren(h('div', { class: 'card' }, input), result);
    search(this.query);
  },
};
