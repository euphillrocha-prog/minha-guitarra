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

function identifyChord(frets, open = OPEN_STRINGS) {
  const sounding = frets.map((f, i) => (f < 0 ? null : open[i] + f)).filter(n => n !== null);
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

// Dedos de um desenho: pestana (se houver) e o número de cada corda. null se não couber na mão.
function fingering(frets) {
  const pressed = frets.map((f, s) => ({ f, s })).filter(x => x.f > 0);
  const fingers = [];
  if (!pressed.length) return { fingers, barre: null };
  const low = Math.min(...pressed.map(x => x.f));
  const atLow = pressed.filter(x => x.f === low).map(x => x.s);
  const from = atLow[0], to = atLow[atLow.length - 1];
  const barre = atLow.length > 1 && (pressed.length > 4 || to - from >= 3) && frets.slice(from, to + 1).every(f => f >= low)
    ? { fret: low, from, to } : null;
  let n = barre ? 1 : 0;
  pressed.filter(x => !barre || x.f > low).sort((a, b) => a.f - b.f || a.s - b.s).forEach(x => (fingers[x.s] = ++n));
  return n > 4 ? null : { fingers, barre };
}

// Posições de um acorde pelo braço inteiro, da mais grave para a mais aguda.
function allShapes(name, tuning = OPEN_STRINGS, limit = 25) {
  const c = parseChord(name);
  if (!c) return [];
  const want = [...new Set(c.tones.map(t => (c.root + t) % 12))];
  const allowed = new Set([...want, c.bass]);
  const fifth = (c.root + 7) % 12;
  const found = [], seen = new Set();
  for (let p = 1; p <= 18; p++) {
    const options = tuning.map(open => [-1, 0, p, p + 1, p + 2, p + 3]
      .filter(f => f < 0 || (allowed.has((open + f) % 12) && (f > 0 || p <= 3))));
    const here = [], frets = [];
    const walk = i => {
      if (i < 6) { for (const f of options[i]) { frets[i] = f; walk(i + 1); } return; }
      const first = frets.findIndex(f => f >= 0);
      if (first < 0) return;
      let last = 5;
      while (frets[last] < 0) last--;
      const played = frets.slice(first, last + 1);
      if (played.includes(-1) || played.length < Math.min(4, want.length + 1)) return; // sem corda muda no meio
      const pressed = played.filter(f => f > 0);
      if (pressed.length ? Math.min(...pressed) !== p : p !== 1) return; // só cordas soltas também vale (afinações abertas)
      if (played.includes(0) && pressed.some(f => f > 4)) return; // corda solta só com a mão perto da pestana
      const notes = frets.map((f, s) => (f < 0 ? null : tuning[s] + f)).filter(n => n !== null);
      if (Math.min(...notes) % 12 !== c.bass) return;
      if (want.some(n => !(want.length >= 4 && n === fifth) && !notes.some(x => x % 12 === n))) return;
      const hand = fingering(frets);
      if (!hand) return;
      const used = hand.fingers.filter(Boolean).length + (hand.barre ? 1 : 0);
      here.push({ frets: [...frets], first, score: played.length * 3 - used - (pressed.length ? Math.max(...pressed) - p : 0) * 2 });
    };
    walk(0);
    // até dois desenhos por casa, com o baixo em cordas diferentes
    const strings = new Set();
    for (const o of here.sort((a, b) => b.score - a.score)) {
      const key = o.frets.join();
      if (strings.has(o.first) || seen.has(key)) continue;
      strings.add(o.first); seen.add(key); found.push(o.frets);
      if (strings.size === 2) break;
    }
  }
  return found.slice(0, limit);
}

const NOTE_WORDS = { C: 'dó', D: 'ré', E: 'mi', F: 'fá', G: 'sol', A: 'lá', B: 'si' };
const QUALITY_WORDS = {
  '': '', m: 'menor', 5: 'com quinta (power chord)', 7: 'com sétima', m7: 'menor com sétima', '7M': 'com sétima maior',
  sus4: 'com quarta suspensa', sus2: 'com segunda suspensa', add9: 'com nona', 'm(add9)': 'menor com nona', 6: 'com sexta', m6: 'menor com sexta',
  'm(b5)': 'menor com quinta diminuta', '°': 'diminuto', 'm7(b5)': 'meio diminuto', '+': 'aumentado', 'm(7M)': 'menor com sétima maior',
};
function chordWords(name) {
  const m = name.match(/^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/);
  if (!m) return '';
  const word = (n, a) => NOTE_WORDS[n] + (a === '#' ? ' sustenido' : a === 'b' ? ' bemol' : '');
  return [word(m[1], m[2]), QUALITY_WORDS[m[3]] || '', m[4] ? 'com baixo em ' + word(m[4], m[5]) : ''].filter(Boolean).join(' ');
}

// "f#m" -> "F#m", "g*" -> "G°", "d/f#" -> "D/F#"
function typedName(text) {
  let name = text.replace(/\s+/g, '').replace(/\*/g, '°');
  name = name.charAt(0).toUpperCase() + name.slice(1);
  return name.replace(/\/([a-g])/, (_, n) => '/' + n.toUpperCase());
}

const EMPTY_NECK = [0, 0, 0, 0, 0, 0];
TABS.dicionario = {
  mode: 'acordes',
  frets: [...EMPTY_NECK], // da 6ª para a 1ª corda
  start: 1,
  query: '',
  name: 'C',
  tuning: TUNINGS[localStorage.getItem('afinacao')] ? localStorage.getItem('afinacao') : STANDARD,
  render(el) {
    const body = h('div');
    const tab = (mode, label) => h('button', { class: this.mode === mode ? 'on' : '', onclick: () => { this.mode = mode; this.render(el); window.scrollTo(0, 0); } }, label);
    el.replaceChildren(h('h2', {}, 'Dicionário de acordes'),
      h('div', { class: 'row card' }, tab('acordes', '🎸 Acordes'), tab('worship', '✨ Worship')), body);
    if (this.mode === 'worship') renderWorship(body); else this.drawDictionary(body);
  },
  drawDictionary(body) {
    const results = h('div'), neck = h('div');
    const open_ = TUNINGS[this.tuning], letters = stringNames(this.tuning);
    const tuningSelect = h('select', { onchange: () => {
      this.tuning = tuningSelect.value; localStorage.setItem('afinacao', this.tuning);
      this.frets = [...EMPTY_NECK]; this.start = 1; this.drawDictionary(body);
    } }, Object.keys(TUNINGS).map(k => h('option', { value: k }, k)));
    tuningSelect.value = this.tuning;
    const open = name => { this.name = name; this.query = ''; input.value = ''; show(); };
    const show = () => {
      const typed = typedName(this.query), name = typed || this.name;
      const shapes = allShapes(name, open_);
      const others = typed ? suggestions(typed).filter(x => x !== typed).slice(0, 24) : [];
      const out = [];
      if (shapes.length) {
        const root = name.split('/')[0], c = parseChord(root);
        const basses = [...new Set(c.tones.slice(1, 4).map(t => (c.root + t) % 12))].filter(n => n !== c.root);
        const inversions = [root, ...basses.map(n => `${root}/${(root[1] === '#' ? NOTES : BASS)[n]}`)];
        out.push(h('div', { class: 'chord-title' }, name), h('div', { class: 'mute' }, chordWords(name)),
          h('div', { class: 'sequence-strings' }, `${this.tuning === STANDARD ? 'Afinação padrão' : 'Afinação ' + this.tuning}: `, h('b', {}, letters.join('  '))),
          h('div', { class: 'inversions' }, h('span', { class: 'mute' }, 'Inversões: '),
            inversions.map(n => h('button', { class: n === name ? 'on' : '', onclick: () => open(n) }, n))));
      }
      if (others.length) out.unshift(h('div', { class: 'suggest' }, others.map(n => h('button', { onclick: () => open(n) }, n))));
      if (shapes.length) {
        out.push(h('div', { class: 'shapes' }, shapes.map(frets => h('button', { class: 'shape', title: 'Ver o dedilhado', onclick: () => openShape(name, frets, null, this.tuning) },
          h('b', {}, name), chordSvg(frets)))));
      }
      if (!shapes.length && parseChord(name)) out.push(h('p', { class: 'mute' }, `Não achei posição para ${name} nesta afinação.`));
      if (!out.length) out.push(h('p', { class: 'mute' }, `Não reconheci "${name}". Use a cifra, como C, F#m ou A7M.`));
      results.replaceChildren(...out);
    };
    const paint = () => {
      const sounding = this.frets.map((f, s) => (f < 0 ? null : open_[s] + f)).filter(n => n !== null);
      const bass = this.frets.findIndex(f => f >= 0);
      const touched = this.frets.some(f => f > 0);
      const names = touched ? identifyChord(this.frets, open_) : [];
      const move = step => { this.start = Math.min(17, Math.max(1, this.start + step)); paint(); };
      const set = (s, f) => { this.frets[s] = f; paint(); };
      const cells = [];
      for (let fret = this.start; fret < this.start + 5; fret++) {
        cells.push(h('span', { class: 'num' }, String(fret)));
        this.frets.forEach((f, s) => cells.push(h('button', { class: 'cell', 'data-s': s, 'data-f': fret, 'aria-label': `${6 - s}ª corda, casa ${fret}`,
          onclick: () => set(s, f === fret ? 0 : fret) }, f === fret ? h('span', {}) : null)));
      }
      neck.replaceChildren(
        h('div', { class: 'editor' },
          h('div', { class: 'mover' },
            h('button', { onclick: () => move(-1), 'aria-label': 'Casas anteriores' }, '︿'),
            h('div', { class: 'mini' }, h('i', { style: `top:${(this.start - 1) / 21 * 100}%` })),
            h('button', { onclick: () => move(1), 'aria-label': 'Próximas casas' }, '﹀')),
          h('div', { class: 'board' },
            h('span'), letters.map(n => h('span', { class: 'string' }, n)),
            cells,
            h('span'), this.frets.map((f, s) => h('button', { class: 'mark ' + (f < 0 ? 'muted' : s === bass ? 'bass' : 'on'), 'aria-label': `${6 - s}ª corda: ${f < 0 ? 'não toca' : 'toca'}`,
              onclick: () => set(s, f < 0 ? 0 : -1) }, f < 0 ? '✕' : '')))),
        h('div', { class: 'found' }, names[0] || (touched ? 'Não reconheci' : '')),
        h('div', { class: 'row actions' },
          h('button', { onclick: () => { this.frets = [...EMPTY_NECK]; this.start = 1; paint(); } }, 'Limpar'),
          h('button', { class: 'go', onclick: () => {
            if (!sounding.length || !names[0]) return toast('Marque no braço as notas do acorde.');
            open(names[0]); search.scrollIntoView({ behavior: 'smooth' });
          } }, 'Buscar acorde')),
        h('button', { class: 'ghost save', onclick: () => (touched ? openShape(names[0] || 'Meu acorde', [...this.frets], null, this.tuning) : toast('Marque o acorde primeiro.')) }, '💾 Salvar este desenho'));
    };
    const input = h('input', { type: 'search', value: this.query, placeholder: 'Digite o acorde', autocapitalize: 'sentences', autocorrect: 'off', autocomplete: 'off', spellcheck: false,
      oninput: () => { this.query = input.value; show(); },
      // com o teclado aberto, a busca sobe para o topo e os acordes aparecem logo abaixo
      onfocus: () => setTimeout(() => search.scrollIntoView({ behavior: 'smooth' }), 300) });
    const search = h('div', { class: 'card results' }, input, results);
    body.replaceChildren(h('div', { class: 'dictionary' }, h('div', { class: 'card' },
      h('label', { class: 'field tuning' }, 'Afinação', tuningSelect),
      h('div', { class: 'sequence-strings' }, 'Cordas (6ª → 1ª): ', h('b', {}, letters.join('  '))),
      neck), search));
    paint(); show();
  },
};
