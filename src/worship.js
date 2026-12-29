'use strict';
// ---------- Acordes para somar ao violão (estilo worship) ----------
const same = (a, b) => a.join() === b.join();
const noteAt = (string, fret) => (OPEN_STRINGS[string] + fret) % 12;

// Todas as formas tocáveis numa região (casas p a p+3, mais cordas soltas). fixed = {corda: casa}.
function shapesAt(p, allowed, fixed = {}) {
  const options = OPEN_STRINGS.map((_, s) => (s in fixed ? [fixed[s]]
    : [-1, 0, p, p + 1, p + 2, p + 3].filter(f => f < 0 || allowed.has(noteAt(s, f)))));
  const found = [], frets = [];
  const walk = s => {
    if (s < 6) { for (const f of options[s]) { frets[s] = f; walk(s + 1); } return; }
    const first = frets.findIndex(f => f >= 0);
    if (first < 0 || frets.slice(first).some(f => f < 0)) return; // só abafa as cordas graves
    if (6 - first < 4) return;
    const pressed = frets.filter(f => f > 0);
    if (!pressed.length) return;
    const low = Math.min(...pressed);
    if (Math.max(...pressed) - low > 3) return;
    // pestana: só se não houver corda solta depois da primeira nota dela
    let fingers = pressed.length;
    if (fingers > 4) {
      if (frets.slice(frets.findIndex(f => f > 0)).includes(0)) return;
      fingers = 1 + pressed.filter(f => f > low).length;
    }
    if (fingers <= 4) found.push([...frets]);
  };
  walk(0);
  return found;
}

// Acorde com cordas soltas, em várias regiões do braço, para não soar como o violão.
function ambientShapes(chord, limit = 6) {
  const { root } = chord, minor = chord.tones.includes(3);
  const base = chord.tones.map(t => (root + t) % 12);
  const colors = (minor ? [2, 5, 10] : [2, 9, 11]).map(t => (root + t) % 12);
  const allowed = new Set([...base, ...colors]), third = (root + (chord.tones.includes(3) ? 3 : 4)) % 12;
  const out = [];
  for (const p of [2, 3, 5, 7, 8, 10]) {
    let best = null;
    for (const frets of shapesAt(p, allowed)) {
      const open = [3, 4, 5].filter(s => frets[s] === 0).length;
      if (!open) continue;
      const notes = frets.map((f, s) => (f < 0 ? null : noteAt(s, f))).filter(n => n !== null);
      const midis = frets.map((f, s) => (f < 0 ? 999 : OPEN_STRINGS[s] + f));
      if (Math.min(...midis) % 12 !== root || !notes.includes(third)) continue;
      const name = identifyChord(frets)[0];
      if (!name || name.includes('/')) continue;
      // 6ª e 7M soam mais "jazz": o worship pede add9 e acorde limpo
      const jazz = minor ? 0 : (notes.includes((root + 9) % 12) ? 1 : 0) + (notes.includes((root + 11) % 12) ? 1 : 0);
      const score = open * 2 + notes.length * 2 + new Set(notes).size * 3 - frets.filter(f => f > 0).length - jazz * 9;
      if (!best || score > best.score) best = { score, frets, name };
    }
    if (best && !out.some(o => same(o.frets.slice(2), best.frets.slice(2)))) out.push(best); // mudar só o grave não conta
  }
  return out.slice(0, limit);
}

// Acorde nas cordas dadas, com as notas na ordem pedida (da grave para a aguda), no desenho mais compacto.
function voicing(strings, pcs) {
  let best = null;
  const walk = (i, frets, last) => {
    if (i === strings.length) {
      const pressed = frets.filter(f => f > 0);
      const span = pressed.length ? Math.max(...pressed) - Math.min(...pressed) : 0;
      const stretched = frets.includes(0) && Math.max(...frets) > 4; // corda solta longe da mão
      const score = span * 10 + Math.max(...frets) + (stretched ? 100 : 0);
      if (span <= 4 && (!best || score < best.score)) best = { score, frets };
      return;
    }
    for (let f = 0; f <= 15; f++) {
      const n = OPEN_STRINGS[strings[i]] + f;
      if (n % 12 === pcs[i] && n > last) walk(i + 1, [...frets, f], n);
    }
  };
  walk(0, [], 0);
  const out = [-1, -1, -1, -1, -1, -1];
  best?.frets.forEach((f, i) => (out[strings[i]] = f));
  return out;
}

function trebleTriads(chord) {
  const pcs = chord.tones.slice(0, 3).map(t => (chord.root + t) % 12);
  if (pcs.length < 3) return [];
  const out = [];
  for (const strings of [[3, 4, 5], [2, 3, 4]]) {
    for (const [a, b, c] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) {
      const frets = voicing(strings, [pcs[a], pcs[b], pcs[c]]);
      if (frets.some(f => f > 0)) out.push(frets);
    }
  }
  return out;
}

// Duas notas do acorde nas cordas G e E aguda: preenchimento que "canta".
function sixthFills(chord) {
  const pcs = chord.tones.slice(0, 3).map(t => (chord.root + t) % 12);
  if (pcs.length < 3) return [];
  return [[1, 0], [2, 1], [0, 2]] // intervalos de sexta
    .map(([low, high]) => voicing([3, 5], [pcs[low], pcs[high]]))
    .filter(f => f.some(x => x >= 0))
    .sort((a, b) => Math.max(...a) - Math.max(...b));
}

// Progressão I V vi IV com as duas cordas agudas paradas (5ª e tônica do tom).
function droneProgression(key) {
  const k = pitch(key);
  const fretFor = (string, pc) => (pc - noteAt(string, 0) + 12) % 12;
  const fb = fretFor(4, (k + 7) % 12), fe = fretFor(5, k);
  // prefere as duas agudas na mesma região; corda solta quando o tom permite
  const fixed = { 4: fb, 5: fe };
  const top = Math.max(fb, fe) || 3;
  return [[0, '', 'I'], [7, '', 'V'], [9, 'm', 'vi'], [5, '', 'IV']].map(([step, q, degree]) => {
    const root = (k + step) % 12, third = (root + (q ? 3 : 4)) % 12, fifth = (root + 7) % 12;
    const allowed = new Set([root, third, fifth, k, (k + 7) % 12, (root + 2) % 12]);
    let best = null;
    for (let p = 1; p <= 11; p++) {
      for (const frets of shapesAt(p, allowed, fixed)) {
        const midis = frets.map((f, s) => (f < 0 ? 999 : OPEN_STRINGS[s] + f));
        const notes = frets.map((f, s) => (f < 0 ? null : noteAt(s, f))).filter(n => n !== null);
        if (Math.min(...midis) % 12 !== root) continue;
        const pressed = frets.filter(f => f > 0);
        const score = (notes.includes(third) ? 12 : 0) + (notes.includes(fifth) ? 3 : 0) + notes.length * 2
          - pressed.length - (Math.max(...pressed) - Math.min(...pressed)) - Math.abs(Math.min(...pressed) - top) * 0.5;
        if (!best || score > best.score) best = { score, frets };
      }
    }
    return best && { degree, chord: MIX[root] + q, frets: best.frets, name: identifyChord(best.frets).find(n => n.startsWith(MIX[root]) && !n.includes('/')) || MIX[root] + q };
  }).filter(Boolean);
}

// Dedilhado em colcheias sobre a forma: baixo, depois as agudas alternando.
function pickingTab(frets) {
  const used = frets.map((f, s) => (f < 0 ? null : `${6 - s}:${f}`)).filter(Boolean);
  const n = used.length, at = i => used[Math.max(0, Math.min(n - 1, i))];
  return [at(0), at(n - 3), at(n - 1), at(n - 2), at(n - 4), at(n - 1), at(n - 2), at(n - 1)].join(' ');
}

function openShape(name, frets, onSaved, tuning = STANDARD) {
  const d = h('dialog', { class: 'chord-dialog' });
  d.onclose = () => { TabPlayer.stop(); d.remove(); };
  const label = h('input', { value: name, maxLength: 40 });
  d.append(h('h2', {}, name), chordSvg(frets),
    h('button', { class: 'go', style: 'width:100%;margin-bottom:8px', onclick: () => { d.close(); openProgression(name, frets, TUNINGS[tuning]); } }, '🎼 Criar progressão'),
    // o tocador de tablatura só conhece a afinação padrão
    tuning === STANDARD ? tabBlock({ tab: pickingTab(frets), bpm: 72, div: 2, title: 'Dedilhado' })
      : h('p', { class: 'mute' }, `Afinação ${tuning}: ${stringNames(tuning).join(' ')}`),
    h('div', { class: 'row' }, label, h('button', { onclick: async () => {
      await DB.put('estudo', { id: 'acorde:' + uid(), nome: label.value.trim() || name, frets, afinacao: tuning });
      toast('Salvo em Meus acordes.'); d.close(); onSaved?.();
    } }, '💾 Salvar')),
    h('div', { class: 'row', style: 'justify-content:flex-end' }, h('button', { class: 'ghost', onclick: () => d.close() }, 'Fechar')));
  document.body.append(d);
  d.showModal();
}

const Worship = { chord: 'G', key: 'G' };
function renderWorship(el) {
  const chordBox = h('div'), progression = h('div'), mine = h('div');
  const card = (title, frets, extra, tuning) => h('button', { class: 'card shape', onclick: () => openShape(title, frets, drawMine, tuning) },
    h('b', {}, title), chordSvg(frets), extra ? h('span', { class: 'mute' }, extra) : null);
  const group = (title, hint, cards) => (cards.length ? [h('h3', {}, title), h('p', { class: 'mute' }, hint), h('div', { class: 'shapes' }, cards)] : []);
  const drawChord = () => {
    let name = Worship.chord.replace(/\s+/g, '').replace(/\*/g, '°');
    name = name.charAt(0).toUpperCase() + name.slice(1);
    const c = parseChord(name);
    if (!c) return chordBox.replaceChildren(h('p', { class: 'mute' }, 'Digite um acorde, como G, C ou Em.'));
    chordBox.replaceChildren(
      ...group('Com cordas soltas', 'Soam abertas e longas, ótimas com um pouco de delay e reverb.', ambientShapes(c).map(o => card(o.name, o.frets))),
      ...group('Tríades agudas', 'Ficam acima do violão. Toque curto ou em arpejo.', trebleTriads(c).map(f => card(name, f))),
      ...group('Duas notas para preencher', 'Passeie entre elas nos espaços da voz.', sixthFills(c).map(f => card(name, f))));
  };
  const drawProgression = () => {
    const list = droneProgression(Worship.key);
    progression.replaceChildren(
      h('div', { class: 'shapes' }, list.map(o => card(o.name, o.frets, `${o.degree} · violão toca ${o.chord}`))),
      h('button', { class: 'primary', onclick: () => list.forEach((o, i) => setTimeout(() => strum(o.frets), i * 1600)) }, '▶ Ouvir a progressão'));
  };
  const drawMine = async () => {
    const list = (await DB.all('estudo')).filter(x => x.id.startsWith('acorde:'));
    mine.replaceChildren(...(list.length ? [h('div', { class: 'shapes' }, list.map(o => h('div', {}, card(o.nome, o.frets, o.afinacao && o.afinacao !== STANDARD ? o.afinacao : null, TUNINGS[o.afinacao] ? o.afinacao : STANDARD),
      h('button', { class: 'ghost', onclick: async () => { if (!confirm(`Apagar "${o.nome}"?`)) return; await DB.del('estudo', o.id); drawMine(); } }, '🗑 Apagar'))))]
      : [h('p', { class: 'mute' }, 'Nada salvo ainda. Toque numa forma e em Salvar, ou crie a sua em "Desenhar o acorde".')]));
  };
  const input = h('input', { type: 'search', value: Worship.chord, autocapitalize: 'sentences', autocorrect: 'off', autocomplete: 'off', spellcheck: false,
    oninput: () => { Worship.chord = input.value; drawChord(); } });
  const keys = h('select', { onchange: () => { Worship.key = keys.value; drawProgression(); } }, MIX.map(n => h('option', { value: n }, n)));
  keys.value = Worship.key;
  el.replaceChildren(
    h('div', { class: 'card' }, h('b', {}, 'Progressão com ambiência'),
      h('p', { class: 'mute' }, 'As duas cordas agudas ficam paradas e só o grave muda.'), h('div', { class: 'row' }, 'Tom', keys), progression),
    h('div', { class: 'card' }, h('b', {}, 'Outras formas para um acorde'), h('div', { class: 'row' }, 'Violão toca', input)),
    chordBox, h('h3', {}, 'Meus acordes'), mine);
  drawProgression(); drawChord(); drawMine();
}
