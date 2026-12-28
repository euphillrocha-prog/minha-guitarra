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

// Blocos de uma lição: texto, {t: tabela}, {p: tablatura}, {neck: [tônica, escala, casa inicial, casa final, título]},
// {chords: ['C7M', ...]} (toque para ver) e {shapes: [[rótulo, casas]]} (desenhos prontos).
const E = (title, blocks) => ({ title, blocks });

// Monta um acorde nas cordas dadas, com as notas na ordem pedida (da grave para a aguda).
function voicing(strings, pcs) {
  let best = null;
  const walk = (i, frets, last) => {
    if (i === strings.length) {
      const pressed = frets.filter(f => f > 0);
      const span = pressed.length ? Math.max(...pressed) - Math.min(...pressed) : 0;
      const score = span * 10 + Math.max(...frets);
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
// pcs por grau: 0 = tônica, 1 = terça, 2 = quinta, 3 = sétima
const inversions = (strings, notes, orders) => orders.map(([label, order]) => [label, voicing(strings, order.map(i => pitch(notes[i])))]);
const TRIAD = [['Fundamental', [0, 1, 2]], ['1ª inversão', [1, 2, 0]], ['2ª inversão', [2, 0, 1]]];
const DROP2 = [['Fundamental', [0, 2, 3, 1]], ['1ª inversão', [1, 3, 0, 2]], ['2ª inversão', [2, 0, 1, 3]], ['3ª inversão', [3, 1, 2, 0]]];
const DROP3 = [['Fundamental', [0, 3, 1, 2]], ['1ª inversão', [1, 0, 2, 3]], ['2ª inversão', [2, 1, 3, 0]], ['3ª inversão', [3, 2, 0, 1]]];

const STAGES = [
  { id: 'e1', title: 'Mapa do braço', bpm: 70,
    test: 'Achar qualquer nota do braço em menos de 2 segundos.',
    lessons: [
      E('Escala: as notas nas 6 cordas', [
        'Decore primeiro as naturais da 6ª e da 5ª corda. As outras saem pelos desenhos de oitava.',
        { p: 'Oitavas (mesma nota, mais aguda):\n6ª e 5ª corda → 2 cordas abaixo, 2 casas à frente\n4ª e 3ª corda → 2 cordas abaixo, 3 casas à frente\n6ª e 1ª corda → mesma casa' },
        'Exercício: escolha uma nota e toque-a nas 6 cordas, no metrônomo, uma por clique.',
        { neck: ['C', 'Escala maior', 0, 12, 'Notas naturais até a casa 12'] }]),
      E('Acorde: intervalos no braço', [
        'Intervalo é a distância até a tônica. Saber onde ficam 3ª, 5ª e 7ª é o que permite montar qualquer acorde.',
        { t: [['A partir da tônica na 6ª ou 5ª corda', 'Onde está'], ['3ª maior', 'corda abaixo, 1 casa atrás'], ['3ª menor', 'corda abaixo, 2 casas atrás'], ['5ª justa', 'corda abaixo, 2 casas à frente'], ['7ª menor', '2 cordas abaixo, mesma casa'], ['7ª maior', '2 cordas abaixo, 1 casa à frente'], ['Oitava', '2 cordas abaixo, 2 casas à frente']] },
        'Atenção: ao cruzar da 3ª para a 2ª corda, some 1 casa.',
        'Exercício: escolha uma tônica e toque, falando o nome: 1, 3, 5, 7, 8.']),
      E('Improviso: pentatônica com direção', [
        'Use só o 1º desenho. Toda frase termina na tônica (laranja). Frases curtas, com silêncio entre elas.',
        { neck: ['A', 'Pentatônica menor', 5, 8, '1º desenho em Am'] },
        'Exercício: 4 compassos tocando, 4 compassos em silêncio cantando a próxima frase.']),
      E('Velocidade: palhetada alternada', [
        'Semicolcheias: 4 notas por clique, sempre ↓ ↑ ↓ ↑, com movimento pequeno. Comece em 70 BPM.',
        { p: 'Cromático 1-2-3-4, corda por corda, subindo e descendo:\ne|--------------------------------5-6-7-8-|\nB|----------------------------5-6---------|\n...\nA|---------5-6-7-8------------------------|\nE|-5-6-7-8--------------------------------|' },
        'Deixe os dedos perto das cordas e não levante o dedo anterior antes da hora.']),
    ] },
  { id: 'e2', title: 'Tríades', bpm: 80,
    test: 'Tocar uma música inteira só com tríades, sem pular pelo braço.',
    lessons: [
      E('Acorde: tríades maiores e menores', [
        'Três notas (1, 3, 5) em cada grupo de três cordas. Invertendo a ordem, o acorde aparece em três regiões. Toque num desenho para ouvir.',
        'C maior nas cordas G, B e E:', { shapes: inversions([3, 4, 5], ['C', 'E', 'G'], TRIAD) },
        'C maior nas cordas D, G e B:', { shapes: inversions([2, 3, 4], ['C', 'E', 'G'], TRIAD) },
        'A menor nas cordas G, B e E:', { shapes: inversions([3, 4, 5], ['A', 'C', 'E'], TRIAD) },
        'A menor nas cordas D, G e B:', { shapes: inversions([2, 3, 4], ['A', 'C', 'E'], TRIAD) },
        'Exercício: toque C – F – G usando sempre a inversão mais próxima da anterior.']),
      E('Escala: os 5 desenhos da pentatônica', [
        'Aprenda um por vez e depois ligue cada um ao vizinho: as notas da direita de um são as da esquerda do próximo.',
        { neck: ['A', 'Pentatônica menor', 5, 8, '1º desenho'] }, { neck: ['A', 'Pentatônica menor', 7, 10, '2º desenho'] },
        { neck: ['A', 'Pentatônica menor', 9, 13, '3º desenho'] }, { neck: ['A', 'Pentatônica menor', 12, 15, '4º desenho'] },
        { neck: ['A', 'Pentatônica menor', 2, 5, '5º desenho'] },
        'Exercício: suba um desenho, deslize para o próximo e desça por ele.']),
      E('Improviso: terminar na nota do acorde', [
        'Enquanto o acorde toca, encerre a frase numa das três notas dele. É o primeiro passo para o solo "conversar" com a base.',
        { t: [['Acorde (tom de Am)', 'Notas para repousar'], ['Am', 'A  C  E'], ['C', 'C  E  G'], ['Dm', 'D  F  A'], ['G', 'G  B  D']] }]),
      E('Velocidade: ligados', [
        'Hammer-on (h) e pull-off (p): uma palhetada para várias notas. O som do ligado deve ter o mesmo volume da nota palhetada.',
        { p: 'e|-----------------------5h8p5---|\nB|------------------5h8p5--------|\nG|-------------5h7p5-------------|\nD|--------5h7p5------------------|\nA|---5h7p5-----------------------|\nE|-------------------------------|' }]),
    ] },
  { id: 'e3', title: 'Escala maior e campo harmônico', bpm: 90,
    test: 'Dizer os acordes de qualquer tom sem consultar.',
    lessons: [
      E('Escala: os 5 desenhos da escala maior (CAGED)', [
        'Cada desenho acompanha uma forma de acorde. Em C maior:',
        { neck: ['C', 'Escala maior', 0, 3, 'Forma de C'] }, { neck: ['C', 'Escala maior', 2, 6, 'Forma de A'] },
        { neck: ['C', 'Escala maior', 4, 8, 'Forma de G'] }, { neck: ['C', 'Escala maior', 7, 10, 'Forma de E'] },
        { neck: ['C', 'Escala maior', 9, 13, 'Forma de D'] },
        'A relativa menor (Am) usa as mesmas notas: muda só a nota de repouso.']),
      E('Acorde: campo harmônico com sétimas', [
        'Os graus seguem sempre o mesmo padrão: I7M, IIm7, IIIm7, IV7M, V7, VIm7, VIIm7(b5).',
        { t: [['Tom', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'], ['C', 'C7M', 'Dm7', 'Em7', 'F7M', 'G7', 'Am7', 'Bm7(b5)'], ['G', 'G7M', 'Am7', 'Bm7', 'C7M', 'D7', 'Em7', 'F#m7(b5)'], ['D', 'D7M', 'Em7', 'F#m7', 'G7M', 'A7', 'Bm7', 'C#m7(b5)'], ['A', 'A7M', 'Bm7', 'C#m7', 'D7M', 'E7', 'F#m7', 'G#m7(b5)'], ['E', 'E7M', 'F#m7', 'G#m7', 'A7M', 'B7', 'C#m7', 'D#m7(b5)']] },
        { chords: ['C7M', 'Dm7', 'Em7', 'F7M', 'G7', 'Am7', 'Bm7(b5)'] }]),
      E('Improviso: pergunta e resposta', [
        'Frase 1 "pergunta": termina numa nota que pede continuação (2ª, 5ª ou 7ª). Frase 2 "resposta": começa parecida e termina na tônica.',
        'Respeite a pausa. Cantar a frase antes de tocar ajuda a não sair subindo e descendo escala.']),
      E('Velocidade: sequências de 3 e de 4', [
        'Quebram o "sobe e desce" e treinam a troca de corda. Aplique na escala de C maior.',
        { p: 'De 3 em 3:  C D E · D E F · E F G · F G A ...\nDe 4 em 4:  C D E F · D E F G · E F G A ...' },
        'Faça subindo e descendo, sempre com palhetada alternada.']),
    ] },
  { id: 'e4', title: 'Notas-alvo', bpm: 100,
    test: 'Ouvir a harmonia no seu solo, mesmo sem a base.',
    lessons: [
      E('Improviso: cair na 3ª ou na 7ª', [
        'A 3ª e a 7ª dizem qual é o acorde. Mire numa delas exatamente na troca.',
        { t: [['Acorde', '3ª', '7ª'], ['Dm7', 'F', 'C'], ['G7', 'B', 'F'], ['C7M', 'E', 'B']] },
        'Repare: a 7ª de um acorde desce meio tom ou um tom até a 3ª do próximo (C → B, F → E).',
        'Exercício: uma nota por acorde, só terças e sétimas. Depois preencha o caminho entre elas.']),
      E('Escala: arpejos dentro dos desenhos', [
        'Arpejo é o acorde tocado nota por nota. Ache-o dentro do desenho de escala que você já sabe.',
        { neck: ['C', 'Arpejo maj7', 7, 10, 'C7M na forma de E'] }, { neck: ['D', 'Arpejo m7', 9, 13, 'Dm7'] },
        { neck: ['G', 'Arpejo 7', 7, 10, 'G7'] }, { neck: ['B', 'Arpejo m7(b5)', 7, 10, 'Bm7(b5)'] }]),
      E('Acorde: inversões com baixo, add9 e sus', [
        'O baixo fora da tônica faz a linha do baixo caminhar. add9 e sus dão cor sem mudar a função do acorde.',
        { chords: ['D/F#', 'G/B', 'C/E', 'A/C#', 'Cadd9', 'Gadd9', 'Dsus4', 'Asus4', 'Dsus2'] },
        'Exercício: G – D/F# – Em – C9, ouvindo o baixo descer.']),
      E('Velocidade: 3 notas por corda', [
        'Mesma quantidade de notas em cada corda dá um movimento regular, ótimo para ganhar velocidade.',
        { p: 'G maior, 3 notas por corda:\ne|--------------------------------5-7-8-|\nB|--------------------------5-7-8-------|\nG|--------------------4-5-7-------------|\nD|--------------4-5-7-------------------|\nA|--------3-5-7-------------------------|\nE|--3-5-7-------------------------------|' }]),
    ] },
  { id: 'e5', title: 'Modos', bpm: 110,
    test: 'Reconhecer de ouvido maior, mixolídio e dórico.',
    lessons: [
      E('Escala: mixolídio e dórico primeiro', [
        'São os dois que mais aparecem. Mixolídio: maior com b7. Dórico: menor com 6ª maior.',
        { neck: ['G', 'Mixolídio', 2, 6, 'G mixolídio'] }, { neck: ['A', 'Dórico', 4, 8, 'A dórico'] },
        'Depois: lídio (#4), frígio (b2) e eólio (b6).',
        { neck: ['F', 'Lídio', 7, 10, 'F lídio'] }, { neck: ['E', 'Frígio', 7, 10, 'E frígio'] }]),
      E('Acorde: tensões 9, 11 e 13', [
        'São as notas 2, 4 e 6 uma oitava acima, somadas ao acorde com sétima.',
        { chords: ['C7M(9)', 'Dm7(9)', 'Dm7(11)', 'G7(9)', 'G7(13)', 'Am7(9)'] },
        'Na guitarra, a 5ª (e às vezes a tônica) costuma ser omitida para caber a tensão.']),
      E('Improviso: a nota característica', [
        'Deixe uma base parada (um acorde só) e destaque a nota que dá o nome ao modo.',
        { t: [['Modo', 'Nota característica', 'Base'], ['Mixolídio', 'b7', 'G7'], ['Dórico', '6 maior', 'Am7'], ['Lídio', '#4', 'F7M'], ['Frígio', 'b2', 'Em'], ['Eólio', 'b6', 'Am']] },
        'Alterne: 8 compassos em G maior e 8 em G mixolídio, até ouvir a diferença.']),
      E('Velocidade: economy picking e sweep de 3 cordas', [
        'Economy: ao mudar de corda, a palheta segue no mesmo sentido, num movimento só.',
        'Sweep: a palheta "escorrega" pelas cordas e cada dedo solta a nota assim que ela soa.',
        { p: 'Sweep em Am\n   ↓ ↓ ↓  h  p ↑ ↑\ne|-----5h8p5-------|\nB|---5-------5-----|\nG|-5-----------5---|' }]),
    ] },
  { id: 'e6', title: 'Fraseado e cor', bpm: 120,
    test: 'Improvisar 2 minutos sem repetir as mesmas frases.',
    lessons: [
      E('Improviso: ouvido, motivo, bend e vibrato', [
        'Tire um solo curto de ouvido por semana, frase por frase, e cante junto.',
        'Motivo: crie uma ideia de 3 ou 4 notas e repita mudando o ritmo, o final ou a oitava.',
        'Bend: toque antes a nota de chegada, depois suba a corda até ela. Confira no afinador. Vibrato: no tempo da música, largo e regular.']),
      E('Escala: blues, cromatismo e menor harmônica', [
        { neck: ['A', 'Blues', 5, 8, 'A blues (a "blue note" é o Eb)'] },
        'Cromatismo de aproximação: chegue na nota-alvo vindo de meio tom abaixo ou acima, num tempo fraco.',
        { neck: ['A', 'Menor harmônica', 4, 8, 'A menor harmônica'] },
        'Use a menor harmônica em cima do V7 do tom menor (E7 em Am).']),
      E('Acorde: dominantes secundários e empréstimo modal', [
        'Dominante secundário: um V7 que "puxa" para um acorde do campo. Em C: A7 → Dm, D7 → G, E7 → Am, B7 → Em, C7 → F.',
        'Empréstimo modal: acordes tomados do tom menor de mesmo nome. Em C: Fm, Bb, Ab e Eb.',
        { chords: ['A7', 'D7', 'E7', 'Fm', 'Bb', 'Ab', 'Eb'] },
        'Exercício: C – E7 – Am – C7 – F – Fm – C.']),
      E('Velocidade: legato e sweep de 5 cordas', [
        'Legato: palhete só a primeira nota de cada corda e ligue o resto.',
        { p: 'Sweep em Am, forma de A na casa 12\ne|---------------12h17p12---------------|\nB|------------13----------13------------|\nG|---------14----------------14---------|\nD|------14----------------------14------|\nA|-12h15---------------------------15p12|' }]),
    ] },
  { id: 'e7', title: 'Avançado', bpm: 130,
    test: 'Improvisar num II–V–I que muda de tom, sem se perder.',
    lessons: [
      E('Escala: menor melódica', [
        { neck: ['A', 'Menor melódica', 4, 8, 'A menor melódica'] },
        'Dois modos dela são os mais usados: lídio b7 (sobre dominante que não resolve) e alterada (sobre V7 que resolve).',
        { neck: ['D', 'Lídio b7', 4, 8, 'D lídio b7'] }, { neck: ['G', 'Alterada', 2, 6, 'G alterada'] }]),
      E('Acorde: drop 2, drop 3 e trítono', [
        'Drop 2: tétrade em 4 cordas vizinhas. C7M nas cordas D, G, B e E:', { shapes: inversions([2, 3, 4, 5], ['C', 'E', 'G', 'B'], DROP2) },
        'Drop 3: pula uma corda. C7M com o baixo na 6ª:', { shapes: inversions([0, 2, 3, 4], ['C', 'E', 'G', 'B'], DROP3) },
        'Substituição de trítono: troque G7 por Db7. Os dois têm as mesmas 3ª e 7ª (B e F).',
        { chords: ['Dm7', 'Db7', 'C7M'] }]),
      E('Improviso: mudanças de tom (II–V–I)', [
        { t: [['Tom', 'II', 'V', 'I'], ['C', 'Dm7', 'G7', 'C7M'], ['Bb', 'Cm7', 'F7', 'Bb7M'], ['Ab', 'Bbm7', 'Eb7', 'Ab7M'], ['Am (menor)', 'Bm7(b5)', 'E7', 'Am7']] },
        'Comece com notas-alvo (3ª e 7ª), depois arpejos, depois as escalas.',
        'Exercício: encadeie os tons de C, Bb e Ab sem parar o metrônomo.']),
      E('Velocidade: tapping e palhetada híbrida', [
        { p: 'Tapping em Am (T = dedo da mão direita)\ne|-T12p5h8-T12p5h8-T12p5h8-|\n\nHíbrida (P = palheta, m = médio, a = anelar)\n   P m a m\ne|-------5-----|\nB|-----5---5---|\nG|---5---------|' }]),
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
  if (b.p) return h('pre', {}, b.p);
  if (b.t) return h('div', { class: 'scroll-x' }, h('table', { class: 'grid' }, b.t.map((row, i) => h('tr', {}, row.map(c => h(i ? 'td' : 'th', {}, c))))));
  if (b.neck) { const [root, shape, from, to, title] = b.neck; return h('div', {}, h('b', {}, title), fretboard(root, shape, from, to)); }
  if (b.chords) return h('div', { class: 'row' }, b.chords.map(c => h('button', { class: 'chip', onclick: () => showChord(c) }, c)));
  return h('div', { class: 'shapes' }, b.shapes.map(([label, frets]) => h('button', { class: 'card', onclick: () => strum(frets) }, chordSvg(frets), h('span', { class: 'mute' }, label))));
}

// Metrônomo do exercício, com o BPM sugerido para a etapa.
function studyMetro(start) {
  let bpm = start, running = false;
  const value = h('b', {}, `${bpm} BPM`);
  const button = h('button', { class: 'primary', onclick: () => {
    const wasRunning = running;
    TABS.estudo.stopMetro();
    if (wasRunning) return;
    running = true; button.textContent = '⏹ Parar';
    TABS.estudo.stop = () => { running = false; button.textContent = '⏱ Metrônomo'; };
    wakeAudio(); Metro.start(() => bpm, () => 4);
  } }, '⏱ Metrônomo');
  const change = d => { bpm = Math.min(220, Math.max(40, bpm + d)); value.textContent = `${bpm} BPM`; };
  return h('div', { class: 'row' }, button, h('button', { onclick: () => change(-5) }, '−5'), value, h('button', { onclick: () => change(5) }, '+5'));
}

// "Onde está esta nota?" para o teste da etapa 1.
function noteQuiz() {
  const names = ['6ª (E grave)', '5ª (A)', '4ª (D)', '3ª (G)', '2ª (B)', '1ª (E aguda)'];
  let string = 0, note = 'C';
  const question = h('p'), answer = h('p', { class: 'mute' });
  const next = () => {
    string = Math.floor(Math.random() * 6);
    note = NOTES[Math.floor(Math.random() * 12)];
    question.replaceChildren('Toque ', h('b', {}, note), ' na corda ', h('b', {}, names[string]), '.');
    answer.textContent = '';
  };
  next();
  return h('div', { class: 'card' }, h('b', {}, 'Treino: ache a nota'), question,
    h('div', { class: 'row' },
      h('button', { onclick: () => { const f = (pitch(note) - OPEN_STRINGS[string] % 12 + 12) % 12; answer.textContent = `Casa ${f} (e casa ${f + 12}).`; } }, 'Ver resposta'),
      h('button', { class: 'primary', onclick: next }, 'Outra nota')),
    answer);
}

TABS.estudo = {
  fret: { root: 'A', shape: 'Pentatônica menor' },
  open: new Set(), // etapas e lições abertas, para continuar de onde parou
  stop: null,
  stopMetro() { if (this.stop) { Metro.stop(); this.stop(); this.stop = null; } },
  leave() { this.stopMetro(); },
  async render(el) {
    this.stopMetro();
    const done = new Set((await DB.all('estudo')).map(x => x.id));
    const fretBox = h('div');
    const drawFret = () => {
      const { root, shape } = this.fret;
      const sel = (key, opts) => {
        const s = h('select', { onchange: e => { this.fret[key] = e.target.value; drawFret(); } }, opts.map(o => h('option', { value: o }, o)));
        s.value = this.fret[key];
        return s;
      };
      fretBox.replaceChildren(h('div', { class: 'row' }, sel('root', NOTES), sel('shape', Object.keys(SHAPES))), ...fretboard(root, shape));
    };
    drawFret();

    const updaters = [];
    const refresh = () => updaters.forEach(f => f());
    const total = h('p', { class: 'mute' });
    const bar = h('progress', { max: LESSONS.length + STAGES.length });
    updaters.push(() => {
      const n = LESSONS.filter(l => done.has(l.id)).length, t = STAGES.filter(s => done.has(s.id + '-teste')).length;
      total.textContent = `${n} de ${LESSONS.length} lições · ${t} de ${STAGES.length} testes`;
      bar.value = n + t;
    });
    const check = (id, label) => {
      const box = h('input', { type: 'checkbox', checked: done.has(id), onchange: async () => {
        if (box.checked) { done.add(id); await DB.put('estudo', { id }); } else { done.delete(id); await DB.del('estudo', id); }
        refresh();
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

    const stages = STAGES.map((st, n) => {
      const summary = h('summary');
      updaters.push(() => {
        const got = st.lessons.filter((_, i) => done.has(`${st.id}-${i}`)).length;
        summary.textContent = `${done.has(st.id + '-teste') ? '✅ ' : ''}Etapa ${n + 1} · ${st.title} (${got}/${st.lessons.length})`;
      });
      return section(st.id, 'card stage', summary, () => [
        ...st.lessons.map((l, i) => {
          const id = `${st.id}-${i}`, title = h('summary');
          updaters.push(() => (title.textContent = (done.has(id) ? '✅ ' : '') + l.title));
          const node = section(id, 'lesson', title, () => [...l.blocks.map(studyBlock), studyMetro(st.bpm), check(id, 'Já domino')]);
          title.textContent = (done.has(id) ? '✅ ' : '') + l.title;
          return node;
        }),
        n === 0 ? noteQuiz() : null,
        h('div', { class: 'test' }, h('b', {}, 'Teste para avançar'), h('p', {}, st.test), check(st.id + '-teste', 'Passei no teste')),
      ].filter(Boolean));
    });
    refresh();
    el.replaceChildren(h('h2', {}, 'Estudo: intermediário ao avançado'),
      h('div', { class: 'card' },
        h('p', {}, 'Antes de começar: pestana sem abafar, 1º desenho da pentatônica e a fórmula da escala maior.'),
        h('p', {}, 'Rotina de 45 minutos: 10 de velocidade, 10 de escala, 10 de acorde e 15 de improviso numa música do repertório. Suba 5 BPM só quando sair limpo 3 vezes seguidas.'),
        bar, total),
      section('braco', 'card', h('summary', {}, '🎸 Braço interativo (consulta)'), () => [fretBox]),
      ...stages);
  },
};
