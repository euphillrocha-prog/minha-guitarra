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
  'Arpejo maior': [0, 4, 7],
  'Arpejo menor': [0, 3, 7],
  'Arpejo maj7': [0, 4, 7, 11],
  'Arpejo m7': [0, 3, 7, 10],
  'Arpejo 7': [0, 4, 7, 10],
  'Arpejo m7(b5)': [0, 3, 6, 10],
};

// Cada lição: [módulo, título, blocos]. Bloco: texto, {t: tabela} ou {p: desenho/tablatura}.
const LESSONS = [
  ['1. Começando', 'Partes da guitarra e postura', [
    'Partes principais: headstock (mão) com as tarraxas, nut (pestana), braço com trastes e casas, corpo, captadores, ponte, chave seletora e botões de volume e tonalidade.',
    'Postura: coluna reta, ombros soltos, braço da guitarra levemente inclinado para cima. O polegar da mão esquerda apoia atrás do braço e os dedos descem arqueados, tocando com a ponta.',
    'Dedos da mão esquerda: 1 indicador, 2 médio, 3 anelar, 4 mínimo. Aperte perto do traste (o metal), não no meio da casa: soa limpo com menos força.',
    'Palheta: segure entre o polegar e a lateral do indicador, deixando só a ponta para fora. O movimento é pequeno e vem do punho.']],
  ['1. Começando', 'Cordas, notas e o braço', [
    'Da mais fina para a mais grossa: 1ª E (Mi), 2ª B (Si), 3ª G (Sol), 4ª D (Ré), 5ª A (Lá), 6ª E (Mi).',
    'São 12 notas: C, C#, D, D#, E, F, F#, G, G#, A, A#, B. Cada casa sobe 1 semitom. Não existe sustenido entre E–F nem entre B–C.',
    'Em cifra: C = Dó, D = Ré, E = Mi, F = Fá, G = Sol, A = Lá, B = Si. # é sustenido (sobe 1 semitom) e b é bemol (desce 1). C# e Db são o mesmo som.',
    'Na casa 12 as notas se repetem uma oitava acima. Comece decorando as notas naturais da 6ª e da 5ª corda, que servem de tônica para quase todos os acordes.',
    { t: [['Casa', '0', '1', '3', '5', '7', '8', '10', '12'], ['6ª corda', 'E', 'F', 'G', 'A', 'B', 'C', 'D', 'E'], ['5ª corda', 'A', 'A#', 'C', 'D', 'E', 'F', 'G', 'A']] }]],
  ['1. Começando', 'Como ler cifra, tablatura e diagrama', [
    'Cifra: a letra do acorde fica em cima da sílaba onde ele entra. Am = Lá menor, G7 = Sol com sétima, D/F# = Ré com o baixo em Fá#.',
    'Tablatura: 6 linhas são as cordas (a de cima é a fina). O número é a casa; 0 é corda solta. Números empilhados tocam juntos.',
    { p: 'e|-------0---|\nB|-----1-----|\nG|---2-------|\nD|-2---------|\nA|0----------|\nE|-----------|   (arpejo de Am)' },
    'Sinais comuns: h = hammer-on, p = pull-off, / e \\ = slide, b = bend, ~ = vibrato, x = nota abafada, PM = palm mute.',
    'Partitura: a guitarra é escrita uma oitava acima do que soa. Na clave de sol, as linhas são E G B D F e os espaços F A C E.']],
  ['2. Ritmo', 'Tempo, BPM e figuras', [
    'BPM = batidas por minuto. Compasso é o grupo de tempos: 4/4 (o mais comum), 3/4 (valsa), 6/8 (balanço em dois grupos de três).',
    { t: [['Figura', 'Tempos em 4/4'], ['Semibreve', '4'], ['Mínima', '2'], ['Semínima', '1'], ['Colcheia', '1/2'], ['Semicolcheia', '1/4']] },
    'Conte em voz alta: semínimas "1 2 3 4"; colcheias "1 e 2 e"; semicolcheias "1 e a e"; tercinas "1-ta-ta".',
    'Estude sempre com metrônomo: comece num andamento em que saia 100% limpo e suba de 5 em 5 BPM.']],
  ['2. Ritmo', 'Palhetada e batidas', [
    'Palhetada alternada: uma para baixo (↓), uma para cima (↑), sem repetir. A mão segue o pulso mesmo quando não toca.',
    { p: 'Pop/rock     1 e 2 e 3 e 4 e\n             ↓   ↓ ↑   ↑ ↓ ↑\n\nBalada       ↓   ↓   ↓ ↑ ↓ ↑\n\nWorship 6/8  ↓ . . ↓ ↑ ↓' },
    'Palm mute: encoste a lateral da mão direita nas cordas, junto da ponte, para um som abafado e percussivo.',
    'Outras técnicas de palheta: sweep (um só movimento atravessando cordas), economy picking e híbrida (palheta + dedos).']],
  ['3. Teoria', 'Intervalos', [
    'Intervalo é a distância entre duas notas, medida em semitons. É a base de escalas e acordes.',
    { t: [['Semitons', 'Intervalo', 'A partir de C'], ['0', 'Tônica (1)', 'C'], ['1', '2ª menor (b2)', 'Db'], ['2', '2ª maior (2)', 'D'], ['3', '3ª menor (b3)', 'Eb'], ['4', '3ª maior (3)', 'E'], ['5', '4ª justa (4)', 'F'], ['6', '4ª aum./5ª dim.', 'F# / Gb'], ['7', '5ª justa (5)', 'G'], ['8', '6ª menor (b6)', 'Ab'], ['9', '6ª maior (6)', 'A'], ['10', '7ª menor (b7)', 'Bb'], ['11', '7ª maior (7M)', 'B'], ['12', 'Oitava (8)', 'C']] },
    'Desenho do power chord: tônica + 5ª (2 casas à frente, na corda abaixo). A oitava fica 2 casas à frente e 2 cordas abaixo (3 casas quando cruza a corda B).']],
  ['3. Teoria', 'Escala maior e tonalidades', [
    'Fórmula da escala maior: Tom – Tom – Semitom – Tom – Tom – Tom – Semitom. Em C: C D E F G A B.',
    { t: [['Tom', 'Armadura', 'Relativa menor'], ['C', 'nenhum acidente', 'Am'], ['G', '1 # (F)', 'Em'], ['D', '2 # (F C)', 'Bm'], ['A', '3 # (F C G)', 'F#m'], ['E', '4 # (F C G D)', 'C#m'], ['B', '5 # (F C G D A)', 'G#m'], ['F', '1 b (B)', 'Dm'], ['Bb', '2 b (B E)', 'Gm'], ['Eb', '3 b (B E A)', 'Cm'], ['Ab', '4 b (B E A D)', 'Fm']] },
    'Ciclo das quintas: C → G → D → A → E → B → F# (cada passo ganha um #). No sentido contrário, C → F → Bb → Eb (cada passo ganha um b).']],
  ['3. Teoria', 'Escalas menores', [
    'Menor natural: 1 2 b3 4 5 b6 b7. É a escala maior começando do 6º grau (Am usa as notas de C).',
    'Menor harmônica: 7ª maior (1 2 b3 4 5 b6 7). Cria o acorde V7 que puxa de volta para o menor.',
    'Menor melódica: 6ª e 7ª maiores (1 2 b3 4 5 6 7). Muito usada no jazz.']],
  ['3. Teoria', 'Pentatônica e blues', [
    'Pentatônica menor (1 b3 4 5 b7) é a porta de entrada do solo. O 1º desenho, em Am, na casa 5:',
    { p: 'e|-5--8-|\nB|-5--8-|\nG|-5--7-|\nD|-5--7-|\nA|-5--7-|\nE|-5--8-|' },
    'São 5 desenhos que se encaixam ao longo do braço. A pentatônica maior usa os mesmos desenhos da menor relativa (C maior = A menor).',
    'Escala de blues: pentatônica menor + b5 (a "blue note"), usada como nota de passagem.']],
  ['3. Teoria', 'Modos gregos', [
    'São as 7 escalas tiradas da escala maior, começando cada uma de um grau.',
    { t: [['Modo', 'Fórmula', 'Sensação', 'Use sobre'], ['Jônio', '1 2 3 4 5 6 7', 'alegre', 'maj7'], ['Dórico', '1 2 b3 4 5 6 b7', 'menor elegante', 'm7'], ['Frígio', '1 b2 b3 4 5 b6 b7', 'espanhol, tenso', 'm7'], ['Lídio', '1 2 3 #4 5 6 7', 'sonhador', 'maj7(#11)'], ['Mixolídio', '1 2 3 4 5 6 b7', 'rock, blues', '7'], ['Eólio', '1 2 b3 4 5 b6 b7', 'triste', 'm7'], ['Lócrio', '1 b2 b3 4 b5 b6 b7', 'instável', 'm7(b5)']] },
    'Dica: toque o modo sobre um acorde parado (ou um baixo contínuo) para ouvir a cor da nota característica.']],
  ['4. Acordes', 'Acordes abertos e pestana', [
    { p: '        E A D G B e          E A D G B e\nC       x 3 2 0 1 0    Am    x 0 2 2 1 0\nA       x 0 2 2 2 0    Em    0 2 2 0 0 0\nG       3 2 0 0 0 3    Dm    x x 0 2 3 1\nE       0 2 2 1 0 0    E7    0 2 0 1 0 0\nD       x x 0 2 3 2    A7    x 0 2 0 2 0' },
    'Pestana: o indicador prende várias cordas e o desenho anda pelo braço. A nota na corda grossa dá o nome do acorde.',
    { p: 'Forma de E (tônica na 6ª) — F: 1 3 3 2 1 1\nForma de A (tônica na 5ª) — B: x 2 4 4 4 2' }]],
  ['4. Acordes', 'Como os acordes são formados', [
    'Tríade = três notas da escala, pulando de uma em uma.',
    { t: [['Acorde', 'Fórmula', 'Exemplo'], ['Maior', '1 3 5', 'C E G'], ['Menor (m)', '1 b3 5', 'C Eb G'], ['Diminuto (°)', '1 b3 b5', 'C Eb Gb'], ['Aumentado (+)', '1 3 #5', 'C E G#'], ['sus2', '1 2 5', 'C D G'], ['sus4', '1 4 5', 'C F G'], ['maj7 / 7M', '1 3 5 7', 'C E G B'], ['7', '1 3 5 b7', 'C E G Bb'], ['m7', '1 b3 5 b7', 'C Eb G Bb'], ['m7(b5)', '1 b3 b5 b7', 'C Eb Gb Bb'], ['add9', '1 3 5 9', 'C E G D']] },
    'Inversão: quando o baixo não é a tônica (C/E tem o baixo na 3ª).']],
  ['4. Acordes', 'Campo harmônico', [
    'Montando uma tríade em cada grau da escala maior, saem os acordes "da mesma família": I, IIm, IIIm, IV, V, VIm, VII°.',
    { t: [['Tom', 'I', 'IIm', 'IIIm', 'IV', 'V', 'VIm', 'VII°'], ['C', 'C', 'Dm', 'Em', 'F', 'G', 'Am', 'B°'], ['D', 'D', 'Em', 'F#m', 'G', 'A', 'Bm', 'C#°'], ['E', 'E', 'F#m', 'G#m', 'A', 'B', 'C#m', 'D#°'], ['F', 'F', 'Gm', 'Am', 'Bb', 'C', 'Dm', 'E°'], ['G', 'G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#°'], ['A', 'A', 'Bm', 'C#m', 'D', 'E', 'F#m', 'G#°'], ['B', 'B', 'C#m', 'D#m', 'E', 'F#', 'G#m', 'A#°']] },
    'Funções: tônica (I, IIIm, VIm) = repouso; subdominante (IIm, IV) = movimento; dominante (V, VII°) = tensão que pede resolução.',
    'Com sétimas: Imaj7, IIm7, IIIm7, IVmaj7, V7, VIm7, VIIm7(b5).']],
  ['4. Acordes', 'Progressões e transposição', [
    { t: [['Progressão', 'Em G', 'Onde aparece'], ['I – V – VIm – IV', 'G D Em C', 'pop, louvor'], ['I – IV – V', 'G C D', 'rock, sertanejo'], ['VIm – IV – I – V', 'Em C G D', 'baladas'], ['IIm – V – I', 'Am D G', 'jazz, bossa'], ['Blues 12 compassos', 'G G G G C C G G D C G D', 'blues']] },
    'Para mudar de tom: descubra o grau de cada acorde no tom original e troque pelo mesmo grau no tom novo. O capotraste sobe o tom mantendo os desenhos (1 casa = 1 semitom).']],
  ['4. Acordes', 'Sistema CAGED', [
    'Os cinco desenhos abertos C, A, G, E e D se repetem ao longo do braço, nessa ordem, formando o mesmo acorde em regiões diferentes.',
    'Exemplo em C maior: forma de C (casa 0), forma de A (casa 3), forma de G (casa 5), forma de E (casa 8), forma de D (casa 10).',
    'Cada forma tem uma escala e um arpejo por perto: é o mapa para sair do "quadrado" nos solos.']],
  ['5. Técnica', 'Técnicas de expressão', [
    'Hammer-on: martele a próxima nota sem palhetar. Pull-off: puxe o dedo para soar a nota de trás.',
    'Slide: deslize sem aliviar a pressão. Bend: empurre a corda até a nota alvo (confira no afinador). Vibrato: pequenos bends repetidos e no tempo.',
    'Tapping: a mão direita martela notas no braço. Harmônicos naturais: encoste sem apertar sobre os trastes 12, 7 ou 5 e palhete.',
    'Abafamento: a lateral da mão direita cala as cordas graves e o indicador esquerdo cala as agudas. É o que deixa o solo limpo com distorção.']],
  ['5. Técnica', 'Timbre: amplificador e pedais', [
    'Captador do braço: som cheio e macio. Captador da ponte: brilhante e cortante.',
    'Controles: ganho (distorção), graves, médios, agudos e volume. Comece tudo no meio e ajuste de ouvido.',
    'Ordem comum dos pedais: afinador → compressor/wah → overdrive/distorção → modulação (chorus, phaser) → delay → reverb.']],
  ['6. Rotina', 'Plano de estudo diário', [
    'Melhor 30 minutos todo dia do que 4 horas no fim de semana.',
    { t: [['Tempo', 'O quê'], ['5 min', 'Aquecimento: cromático 1-2-3-4 em todas as cordas'], ['8 min', 'Escalas com metrônomo (ritmos diferentes)'], ['7 min', 'Acordes, trocas e campo harmônico'], ['10 min', 'Música do repertório']] },
    'Treine o ouvido: cante a nota antes de tocar e tente tirar melodias simples sem olhar a cifra. Grave-se uma vez por semana e compare.']],
];

function fretboard(root, shape) {
  const r = NOTES.indexOf(root), set = SHAPES[shape];
  const table = h('table', { class: 'fret' },
    h('tr', {}, Array.from({ length: 16 }, (_, f) => h('th', {}, String(f)))),
    [4, 11, 7, 2, 9, 4].map(open => h('tr', {}, Array.from({ length: 16 }, (_, f) => {
      const n = (open + f) % 12, step = (n - r + 12) % 12;
      return h('td', {}, set.includes(step) ? h('span', { class: 'dot' + (step ? '' : ' root') }, NOTES[n]) : '');
    }))));
  return [h('p', { class: 'mute' }, 'Notas: ' + set.map(x => NOTES[(r + x) % 12]).join('  ') + '  (laranja = tônica)'),
    h('div', { class: 'scroll-x' }, table)];
}

TABS.estudo = {
  fret: { root: 'A', shape: 'Pentatônica menor' },
  async render(el) {
    const done = new Set((await DB.all('estudo')).map(x => x.id));
    const fretBox = h('div', { class: 'card' });
    const drawFret = () => {
      const { root, shape } = this.fret;
      const sel = (key, opts) => {
        const s = h('select', { onchange: e => { this.fret[key] = e.target.value; drawFret(); } }, opts.map(o => h('option', { value: o }, o)));
        s.value = this.fret[key];
        return s;
      };
      fretBox.replaceChildren(
        h('div', { class: 'row' }, h('b', {}, 'Braço interativo'), sel('root', NOTES), sel('shape', Object.keys(SHAPES))),
        ...fretboard(root, shape));
    };
    drawFret();

    const progress = h('p', { class: 'mute' });
    const count = () => (progress.textContent = `${LESSONS.filter(l => done.has(l[1])).length} de ${LESSONS.length} lições concluídas`);
    count();

    let module = '';
    const list = LESSONS.map(([mod, title, blocks]) => {
      const head = mod !== module ? h('h3', {}, (module = mod)) : null;
      const sum = h('summary', {}, (done.has(title) ? '✅ ' : '') + title);
      const body = blocks.map(b => typeof b === 'string' ? h('p', {}, b)
        : b.p ? h('pre', {}, b.p)
        : h('div', { class: 'scroll-x' }, h('table', {}, b.t.map((row, i) => h('tr', {}, row.map(c => h(i ? 'td' : 'th', {}, c)))))));
      const check = h('input', { type: 'checkbox', checked: done.has(title), onchange: async () => {
        if (check.checked) { done.add(title); await DB.put('estudo', { id: title }); }
        else { done.delete(title); await DB.del('estudo', title); }
        sum.textContent = (done.has(title) ? '✅ ' : '') + title;
        count();
      } });
      return [head, h('details', { class: 'card' }, sum, body, h('label', { class: 'row' }, check, 'Já estudei'))];
    });
    el.replaceChildren(h('h2', {}, 'Estudo'), progress, fretBox, ...list.flat().filter(Boolean));
  },
};
