'use strict';
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SHAPES = {
  'Escala maior': [0, 2, 4, 5, 7, 9, 11],
  'Menor natural': [0, 2, 3, 5, 7, 8, 10],
  'Menor harmônica': [0, 2, 3, 5, 7, 8, 11],
  'Menor melódica': [0, 2, 3, 5, 7, 9, 11],
  'Pentatônica maior': [0, 2, 4, 7, 9],
  'Pentatônica menor': [0, 3, 5, 7, 10],
  'Blues': [0, 3, 5, 6, 7, 10],
  'Dórico': [0, 2, 3, 5, 7, 9, 10],
  'Frígio': [0, 1, 3, 5, 7, 8, 10],
  'Lídio': [0, 2, 4, 6, 7, 9, 11],
  'Mixolídio': [0, 2, 4, 5, 7, 9, 10],
  'Lócrio': [0, 1, 3, 5, 6, 8, 10],
  'Lídio b7': [0, 2, 4, 6, 7, 9, 10],
  'Alterada': [0, 1, 3, 4, 6, 8, 10],
  'Arpejo maior': [0, 4, 7],
  'Arpejo menor': [0, 3, 7],
  'Arpejo maj7': [0, 4, 7, 11],
  'Arpejo m7': [0, 3, 7, 10],
  'Arpejo 7': [0, 4, 7, 10],
  'Arpejo m7(b5)': [0, 3, 6, 10],
};

// Blocos de uma lição: texto, {t: tabela}, {neck: [tônica, escala, casa inicial, casa final, título]} ou exercício de tablatura {tab}.
const E = (kind, title, blocks) => ({ kind, title, blocks });
const neck = (root, shape, from, to, title) => ({ neck: [root, shape, from, to, title] });

const STAGES = [
  { id: 'a1', title: 'Limpeza', bpm: 70, test: 'Tocar uma frase com distorção sem nenhuma corda sobrando, com bends afinados.',
    lessons: [
      E('Velocidade', 'Sincronia das mãos e abafamento', [
        'Velocidade só aparece quando as duas mãos atacam juntas. Treine devagar, ouvindo se há "sujeira" entre as notas.',
        T('6:5 6:6 6:7 6:8 5:5 5:6 5:7 5:8 4:5 4:6 4:7 4:8 3:5 3:6 3:7 3:8', 70, 4, 'Cromático, palhetada alternada'),
        T('3:7 3:7 3:7 3:7 3:9 3:9 3:9 3:9 2:8 2:8 2:8 2:8 2:10 2:10 2:10 2:10', 80, 4, 'Uma corda, sem deixar as outras soarem')]),
      E('Escalas', 'Os 5 desenhos da pentatônica ligados na diagonal', [
        'Em vez de ficar num desenho, atravesse o braço subindo dois desenhos de cada vez.',
        T('6:5 6:8 5:5 5:7 /5:10 4:7 4:10 3:7 3:9 /3:12 2:10 2:13 1:10 1:12 /1:15 1:17~', 70, 2, 'Diagonal em Am, da casa 5 à 17'),
        neck('A', 'Pentatônica menor', 0, 15, 'Mapa completo em Am')]),
      E('Improviso', 'Bend afinado e vibrato', [
        'Uma nota bem tocada vale mais que dez corridas. Toque a nota alvo, depois chegue nela com o bend.',
        T('3:9 . 3:7b2~ . 2:8b2 2:8br2 1:5 2:8~', 60, 1, 'Frase com bends'),
        'Exercício: improvise 3 minutos na base (aba Improvisar) usando no máximo 3 notas por frase.']),
    ] },
  { id: 'a2', title: 'Fluência', bpm: 90, test: 'Escala maior em 3 notas por corda, subindo e descendo, a 90 BPM em semicolcheias.',
    lessons: [
      E('Velocidade', 'Troca de corda e rajadas', [
        'A troca de corda costuma ser o gargalo. Rajada: um grupo curto em velocidade alta, parada, e repete.',
        T('2:5 2:7 1:5 2:7 2:5 2:7 1:5 2:7 3:5 3:7 2:5 3:7 3:5 3:7 2:5 3:7', 80, 4, 'Palhetada por dentro e por fora'),
        T('1:5 1:7 1:8 1:7 1:5~ . . . 2:5 2:7 2:8 2:7 2:5~ . . .', 110, 4, 'Rajadas')]),
      E('Escalas', 'Escala maior com 3 notas por corda (7 posições)', [
        'Cada posição começa num grau da escala. O movimento da palheta fica sempre igual.',
        T('6:3 6:5 6:7 5:3 5:5 5:7 4:4 4:5 4:7 3:4 3:5 3:7 2:5 2:7 2:8 1:5 1:7 1:8', 70, 3, '1ª posição de G maior'),
        T('6:5 6:7 6:8 5:5 5:7 5:9 4:5 4:7 4:9 3:5 3:7 3:9 2:7 2:8 2:10 1:7 1:8 1:10', 70, 3, '2ª posição'),
        neck('G', 'Escala maior', 0, 15, 'As 7 posições saem deste mapa: comece em cada nota da 6ª corda')]),
      E('Improviso', 'Notas-alvo (3ª e 7ª)', [
        'Na troca de acorde, caia na 3ª ou na 7ª. É o que faz o solo soar "em cima" da harmonia.',
        { t: [['Acorde', '3ª', '7ª'], ['Dm7', 'F', 'C'], ['G7', 'B', 'F'], ['C7M', 'E', 'B']] },
        T('2:6 . . . 3:4 . . . 2:5~ . . .', 70, 2, 'F, B e E: uma nota por acorde em II–V–I'),
        'Exercício: na aba Improvisar, escolha "II V I" e toque só as notas em destaque.']),
    ] },
  { id: 'a3', title: 'Ligados e modos', bpm: 100, test: 'Reconhecer de ouvido mixolídio, dórico e lídio e improvisar em cada um.',
    lessons: [
      E('Velocidade', 'Legato e sequências de 3, 4 e 6', [
        T('3:5 h3:7 h3:9 p3:7 2:5 h2:7 h2:8 p2:7 1:5 h1:7 h1:8 p1:7 p1:5 .', 70, 4, 'Legato'),
        T('3:4 3:5 3:7 2:5 3:5 3:7 2:5 2:7 3:7 2:5 2:7 2:8 2:5 2:7 2:8 1:5', 70, 4, 'Sequência de 4 em G maior'),
        T('1:8 1:7 1:5 1:7 1:8 1:7 1:5 1:7 1:8 1:7 1:5 1:7', 90, 6, 'Sextina')]),
      E('Escalas', 'Modos pela nota característica', [
        { t: [['Modo', 'Nota característica', 'Base'], ['Mixolídio', 'b7', 'acorde 7'], ['Dórico', '6 maior', 'm7'], ['Lídio', '#4', '7M'], ['Frígio', 'b2', 'm'], ['Eólio', 'b6', 'm']] },
        neck('A', 'Mixolídio', 4, 8, 'A mixolídio'), neck('A', 'Dórico', 4, 8, 'A dórico'), neck('A', 'Lídio', 4, 8, 'A lídio'), neck('A', 'Frígio', 4, 8, 'A frígio'),
        'Todos no mesmo lugar do braço: assim você ouve o que muda.']),
      E('Improviso', 'Motivos e ritmo', [
        'Crie uma ideia de 3 ou 4 notas e desenvolva: repita, mude o ritmo, o final ou a oitava.',
        T('3:7 3:9 2:8~ . 3:7 3:9 2:10~ . 3:7 3:9 1:8b2 1:8br2', 75, 2, 'Um motivo, três finais'),
        'Exercício: base "Vamp dórico", um motivo por minuto.']),
    ] },
  { id: 'a4', title: 'Explosão', bpm: 110, test: 'Improvisar num II–V–I usando arpejos, sem perder o tempo.',
    lessons: [
      E('Velocidade', 'Economy picking e sweep de 3 cordas', [
        T('6:5 6:7 6:8 5:5 5:7 5:8 4:5 4:7 4:9 3:5 3:7 3:9', 80, 3, 'Economy'),
        T('3:5 2:5 1:5 h1:8 p1:5 2:5 3:5 . 3:4 2:3 1:3 h1:7 p1:3 2:3 3:4 .', 60, 3, 'Sweep: Am e G')]),
      E('Escalas', 'Arpejos de tétrade e menor harmônica', [
        neck('C', 'Arpejo maj7', 7, 10, 'C7M'), neck('D', 'Arpejo m7', 9, 13, 'Dm7'), neck('G', 'Arpejo 7', 7, 10, 'G7'), neck('B', 'Arpejo m7(b5)', 7, 10, 'Bm7(b5)'),
        neck('A', 'Menor harmônica', 4, 8, 'A menor harmônica (sobre o E7)')]),
      E('Improviso', 'II–V–I', [
        'Primeiro só as notas-alvo, depois arpejos, depois a escala ligando tudo.',
        T('2:6 1:5 1:8 1:10 2:6 . 3:4 2:3 2:6 1:7 2:6 . 2:5~ . . .', 80, 2, 'Frase em C')]),
    ] },
  { id: 'a5', title: 'Avançado', bpm: 130, test: 'Gravar um solo de 2 minutos com ideias claras, saindo da tonalidade e voltando.',
    lessons: [
      E('Velocidade', 'Sweep de 5 cordas, tapping e híbrida', [
        T('5:12 h5:15 4:14 3:14 2:13 1:12 h1:17 p1:12 2:13 3:14 4:14 p5:15', 60, 4, 'Sweep em Am'),
        T('t1:12 p1:5 h1:8 t1:13 p1:5 h1:8 t1:15 p1:7 h1:10 t1:17 p1:8 h1:12', 80, 3, 'Tapping'),
        T('4:5 2:5 3:5 1:5 4:7 2:8 3:7 1:8', 100, 4, 'Híbrida')]),
      E('Escalas', 'Menor melódica, alterada e pentatônicas sobrepostas', [
        neck('A', 'Menor melódica', 4, 8, 'A menor melódica'), neck('G', 'Alterada', 2, 6, 'G alterada (sobre G7 que resolve)'), neck('D', 'Lídio b7', 4, 8, 'D lídio b7'),
        { t: [['Sobre', 'Toque a pentatônica', 'Soa como'], ['C7M', 'Em ou Bm', '7M, 9, 6 e #11'], ['Dm7', 'Am ou Em', '9 e 11'], ['G7', 'Bbm', 'tensões alteradas']] }]),
      E('Improviso', 'Tocar "fora" e voltar', [
        'Repita a frase meio tom acima por um instante e volte. A volta, no tempo forte, é o que faz soar de propósito.',
        T('3:5 3:7 2:5 2:8 3:6 3:8 2:6 2:9 3:5 3:7 2:5~ .', 80, 2, 'Dentro, fora, dentro')]),
    ] },
];
const LESSONS = STAGES.flatMap(st => st.lessons.map((l, i) => ({ ...l, id: `${st.id}-${i}` })));

function fretboard(root, shape, from = 0, to = 15) {
  const r = NOTES.indexOf(root), set = SHAPES[shape];
  const frets = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const table = h('table', { class: to - from < 8 ? 'fret short' : 'fret' },
    h('tr', {}, frets.map(f => h('th', {}, String(f)))),
    [4, 11, 7, 2, 9, 4].map(open => h('tr', {}, frets.map(f => {
      const n = (open + f) % 12, step = (n - r + 12) % 12;
      return h('td', { class: f === 0 ? 'nut' : '' }, set.includes(step) ? h('span', { class: 'dot' + (step ? '' : ' root') }, NOTES[n]) : '');
    }))));
  return [h('p', { class: 'mute' }, 'Notas: ' + set.map(x => NOTES[(r + x) % 12]).join('  ') + '  (laranja = tônica)'),
    h('div', { class: 'scroll-x' }, table)];
}

function studyBlock(b) {
  if (typeof b === 'string') return h('p', {}, b);
  if (b.tab) return tabBlock(b);
  if (b.t) return h('div', { class: 'scroll-x' }, h('table', { class: 'grid' }, b.t.map((row, i) => h('tr', {}, row.map(c => h(i ? 'td' : 'th', {}, c))))));
  const [root, shape, from, to, title] = b.neck;
  return h('div', {}, h('b', {}, title), fretboard(root, shape, from, to));
}

// Para todo som do Estudo (metrônomo, tablatura e base).
const Study = {
  onStop: null,
  stopAll() { Metro.stop(); this.onStop?.(); this.onStop = null; TabPlayer.stop(); Backing.stop(); },
};

// Metrônomo do exercício, com o BPM sugerido para a etapa.
function studyMetro(start) {
  let bpm = start, running = false;
  const value = h('b', {}, `${bpm} BPM`);
  const button = h('button', { onclick: () => {
    const was = running;
    Study.stopAll();
    if (was) return;
    running = true; button.textContent = '⏹ Parar';
    Study.onStop = () => { running = false; button.textContent = '⏱ Metrônomo'; };
    wakeAudio(); Metro.start(() => bpm, () => 4);
  } }, '⏱ Metrônomo');
  const change = d => { bpm = Math.min(220, Math.max(40, bpm + d)); value.textContent = `${bpm} BPM`; };
  return h('div', { class: 'row' }, button, h('button', { onclick: () => change(-5) }, '−5'), value, h('button', { onclick: () => change(5) }, '+5'));
}

TABS.estudo = {
  part: backFromGoogle ? 'aulas' : 'trilha',
  open: new Set(), // seções abertas, para continuar de onde parou
  leave() { Study.stopAll(); },
  async render(el) {
    Study.stopAll();
    const done = new Set((await DB.all('estudo')).map(x => x.id));
    const updaters = [];
    const refresh = () => updaters.forEach(f => f());
    const check = (id, label, after) => {
      const box = h('input', { type: 'checkbox', checked: done.has(id), onchange: async () => {
        if (box.checked) { done.add(id); await DB.put('estudo', { id }); } else { done.delete(id); await DB.del('estudo', id); }
        after?.(box.checked); refresh();
      } });
      return h('label', { class: 'row check' }, box, label);
    };
    // o conteúdo só é montado quando a seção abre
    const section = (key, cls, summary, build) => {
      const body = h('div');
      const d = h('details', { class: cls }, summary, body);
      const fill = () => { if (!body.childElementCount) body.append(...build()); };
      d.ontoggle = () => { if (d.open) { this.open.add(key); fill(); } else this.open.delete(key); };
      if (this.open.has(key)) { d.open = true; fill(); }
      return d;
    };
    const body = h('div');
    const tab = (part, label) => h('button', { class: this.part === part ? 'on' : '', onclick: () => { this.part = part; this.render(el); window.scrollTo(0, 0); } }, label);
    el.replaceChildren(h('h2', {}, 'Estudo'),
      h('div', { class: 'subtabs' }, tab('trilha', '🧭 Trilha'), tab('tecnicas', '🎸 Técnicas'), tab('velocidade', '⚡ Velocidade'), tab('base', '🎧 Improvisar'), tab('aulas', '🎬 Aulas')),
      body);
    if (this.part === 'tecnicas') return renderTechniques(body, done, check, section);
    if (this.part === 'velocidade') return renderSpeed(body);
    if (this.part === 'base') return renderBacking(body);
    if (this.part === 'aulas') return renderLessons(body, done, section);

    const total = h('p', { class: 'mute' });
    const bar = h('progress', { max: LESSONS.length + STAGES.length });
    updaters.push(() => {
      const n = LESSONS.filter(l => done.has(l.id)).length, t = STAGES.filter(s => done.has(s.id + '-teste')).length;
      total.textContent = `${n} de ${LESSONS.length} lições · ${t} de ${STAGES.length} testes`;
      bar.value = n + t;
    });
    const stages = STAGES.map((st, n) => {
      const summary = h('summary');
      updaters.push(() => {
        const got = st.lessons.filter((_, i) => done.has(`${st.id}-${i}`)).length;
        summary.textContent = `${done.has(st.id + '-teste') ? '✅ ' : ''}Etapa ${n + 1} · ${st.title} (${got}/${st.lessons.length})`;
      });
      return section(st.id, 'card stage', summary, () => [
        ...st.lessons.map((l, i) => {
          const id = `${st.id}-${i}`, title = h('summary');
          const label = () => (title.textContent = `${done.has(id) ? '✅ ' : ''}${l.kind}: ${l.title}`);
          label();
          return section(id, 'lesson', title, () => [...l.blocks.map(studyBlock), studyMetro(st.bpm), check(id, 'Já domino', label)]);
        }),
        h('div', { class: 'test' }, h('b', {}, 'Teste para avançar'), h('p', {}, st.test), check(st.id + '-teste', 'Passei no teste')),
      ]);
    });
    refresh();
    body.append(h('div', { class: 'card' },
      h('p', {}, 'Foco em velocidade, escalas e improviso. Rotina de 45 minutos: 20 de velocidade, 10 de escala e 15 de improviso.'),
      bar, total),
      section('braco', 'card', h('summary', {}, '🗺 Braço interativo (consulta)'), () => [this.fretTool()]),
      ...stages);
  },
  fret: { root: 'A', shape: 'Pentatônica menor' },
  fretTool() {
    const box = h('div');
    const draw = () => {
      const sel = (key, opts) => {
        const s = h('select', { onchange: e => { this.fret[key] = e.target.value; draw(); } }, opts.map(o => h('option', { value: o }, o)));
        s.value = this.fret[key];
        return s;
      };
      box.replaceChildren(h('div', { class: 'row' }, sel('root', NOTES), sel('shape', Object.keys(SHAPES))), ...fretboard(this.fret.root, this.fret.shape));
    };
    draw();
    return box;
  },
};
