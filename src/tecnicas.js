'use strict';
// ---------- Biblioteca de técnicas ----------
// [id, nome, símbolo na tab, como fazer, para soar limpo, exercício(s)]
const T = (tab, bpm = 70, div = 2, title) => ({ tab, bpm, div, title });
const TECHNIQUES = [
  ['Palhetada', [
    ['alternada', 'Palhetada alternada', '↓ ↑', 'Para baixo e para cima, sem repetir o sentido. O movimento nasce no punho e é curto.', 'Deixe só a pontinha da palheta passar da corda. Palheta um pouco inclinada raspa menos.',
      [T('1:5 1:5 1:5 1:5 1:6 1:6 1:6 1:6 1:7 1:7 1:7 1:7 1:8 1:8 1:8 1:8', 80, 4)]],
    ['tremolo', 'Tremolo picking', '≡', 'Alternada o mais rápido possível numa única nota, mantendo o braço solto.', 'Se o antebraço travar, diminua. Tensão é o que limita a velocidade.',
      [T('2:8 2:8 2:8 2:8 2:8 2:8 2:8 2:8 2:10 2:10 2:10 2:10 2:10 2:10 2:10 2:10', 90, 4)]],
    ['saltos', 'Salto de cordas', '', 'Toque cordas não vizinhas sem encostar na do meio.', 'Levante a palheta só o suficiente e abafe a corda pulada com a mão esquerda.',
      [T('3:7 1:5 3:9 1:8 3:7 1:5 3:9 1:8 4:7 2:5 4:9 2:8', 60, 2)]],
    ['economy', 'Economy picking', '↓↓ ↑↑', 'Ao trocar de corda, continue no mesmo sentido num movimento só.', 'Cada nota deve ter o mesmo volume e a mesma duração.',
      [T('6:5 6:7 6:8 5:5 5:7 5:8 4:5 4:7 4:9', 60, 3)]],
    ['sweep', 'Sweep picking', '', 'A palheta "cai" pelas cordas num gesto contínuo; cada dedo solta a nota logo depois de ela soar.', 'As notas não podem soar juntas como acorde. Treine muito devagar.',
      [T('3:5 2:5 1:5 h1:8 p1:5 2:5 3:5 .', 50, 3, 'Am em 3 cordas'), T('5:12 h5:15 4:14 3:14 2:13 1:12 h1:17 p1:12 2:13 3:14 4:14 p5:15', 45, 4, 'Am em 5 cordas')]],
    ['hibrida', 'Palhetada híbrida', 'P m a', 'Palheta nas cordas graves e dedos médio e anelar nas agudas.', 'Equilibre o volume: os dedos tendem a soar mais fracos ou estalados.',
      [T('4:5 2:5 3:5 1:5 4:7 2:8 3:7 1:8', 70, 2)]],
  ]],
  ['Mão esquerda', [
    ['hammer', 'Hammer-on', 'h', 'Palhete a primeira nota e "martele" a segunda com outro dedo.', 'Caia com a ponta do dedo, perto do traste e com decisão, sem dobrar a corda.',
      [T('3:5 h3:7 2:5 h2:8 1:5 h1:8 . .', 70, 2)]],
    ['pull', 'Pull-off', 'p', 'Com os dois dedos já posicionados, puxe o de cima levemente para o lado.', 'Puxe, não apenas levante. Cuide para não tocar a corda vizinha.',
      [T('1:8 p1:5 2:8 p2:5 3:7 p3:5 . .', 70, 2)]],
    ['legato', 'Legato', 'h p', 'Frases longas ligando hammer-ons e pull-offs com poucas palhetadas.', 'Todas as notas no mesmo volume e no mesmo tempo. Use o metrônomo em tercinas.',
      [T('3:5 h3:7 h3:9 p3:7 p3:5 h3:7 2:5 h2:7 h2:8 p2:7 p2:5 h2:7', 60, 3)]],
    ['slide', 'Slide', '/ \\', 'Deslize o dedo até a casa alvo sem aliviar a pressão.', 'Olhe para a casa de chegada e pare exatamente nela.',
      [T('3:5 /3:7 /3:9 /3:7 2:8 /2:10 /2:12~ .', 70, 2)]],
    ['trinado', 'Trinado', 'tr', 'Hammer-on e pull-off repetidos rapidamente entre duas notas.', 'Movimento mínimo do dedo; força constante.',
      [T('2:5 h2:7 p2:5 h2:7 p2:5 h2:7 p2:5 h2:7 p2:5 h2:8 p2:5 h2:8 p2:5 h2:8 p2:5 .', 80, 4)]],
    ['tapping', 'Tapping', 'T', 'A mão direita martela uma nota mais aguda e puxa para soltar a nota presa pela esquerda.', 'Abafe as cordas não usadas, senão a distorção transforma tudo em ruído.',
      [T('t1:12 p1:5 h1:8 t1:12 p1:5 h1:8 t1:12 p1:5 h1:8 t1:12 p1:5 h1:8', 70, 3)]],
  ]],
  ['Expressão', [
    ['bend', 'Bend', 'b', 'Empurre a corda até soar a nota de destino, apoiando com dois ou três dedos e girando o punho.', 'Toque antes a nota de destino e compare. Bend desafinado é o erro que mais aparece.',
      [T('3:9 . 3:7b2 . 3:8 . 3:7b1 .', 60, 1, 'Ouça a nota e alcance no bend'), T('2:8b2 2:8br2 1:5 2:8~', 60, 1, 'Subir e soltar')]],
    ['prebend', 'Pre-bend e release', 'pb r', 'Estique a corda antes de palhetar e solte depois.', 'Decore a distância do tom pelo tato; confira no afinador.',
      [T('2:8pb2 . 3:7pb2 . 2:8b2 1:8~', 60, 1)]],
    ['unison', 'Unison bend', 'b', 'Duas cordas juntas: uma parada e a outra subindo até a mesma nota.', 'Quando afinar, o "batimento" entre as notas desaparece.',
      [T('2:5+3:7b2 . 2:8+3:10b2 . 1:5+2:8b2 .', 60, 1)]],
    ['vibrato', 'Vibrato', '~', 'Pequenos bends repetidos, partindo do punho, em ritmo regular.', 'Sempre volte à nota original. Faça no tempo da música, não nervoso.',
      [T('3:7~ . 2:8~ . 1:5~ . 3:9~ .', 55, 1)]],
    ['dinamica', 'Dinâmica e ghost notes', 'x', 'Varie a força da palheta e use notas abafadas para dar balanço.', 'Treine a mesma frase fraca, média e forte.',
      [T('5:3 5:x 5:3 5:x 4:5 5:x 4:3 5:x', 80, 2)]],
    ['volume', 'Volume swell e alavanca', '', 'Swell: ataque a nota com o volume zerado e abra em seguida (dedo mínimo ou pedal). Alavanca: abaixe ou levante a afinação com suavidade, se a sua guitarra tiver.', 'Com alavanca, confira a afinação depois do treino.',
      [T('3:9~ . 2:10~ . 1:12~ . . .', 60, 1)]],
  ]],
  ['Notas especiais', [
    ['oitavas', 'Notas oitavadas', '', 'A mesma nota em duas alturas. Da 6ª e 5ª corda: 2 cordas abaixo, 2 casas à frente. Da 4ª e 3ª: 3 casas à frente.', 'A corda do meio precisa ficar muda: encoste nela com o dedo que faz a nota grave.',
      [T('6:5+4:7 6:8+4:10 6:10+4:12 6:8+4:10 5:5+3:7 5:7+3:9 4:5+2:8 4:7+2:10', 80, 2)]],
    ['doublestops', 'Double stops', '', 'Duas notas juntas, em geral terças, quartas ou sextas.', 'Palhete só as duas cordas e abafe o resto.',
      [T('3:5+2:5 3:7+2:8 3:9+2:10 3:7+2:8 4:7+3:7 4:5+3:5', 75, 2)]],
    ['natural', 'Harmônicos naturais', '<12>', 'Encoste o dedo sobre o traste 12, 7 ou 5 sem apertar, palhete e tire o dedo.', 'Fica mais fácil no captador da ponte, com um pouco de ganho.',
      [T('3:12* 2:12* 1:12* . 3:7* 2:7* 1:7* . 4:5* 3:5* 2:5* .', 70, 1)]],
    ['artificial', 'Harmônicos artificiais', '°', 'Segure a nota e, com a mão direita, encoste o indicador 12 casas acima enquanto palheta com o polegar ou o anelar.', 'Mire exatamente em cima do traste.',
      [T('3:5° . 3:7° . 2:5° . 2:8° .', 60, 1)]],
    ['pinch', 'Harmônico de palheta (pinch)', 'PH °', 'Ao palhetar para baixo, deixe a lateral do polegar roçar a corda logo depois da palheta.', 'O ponto certo muda com a casa: procure entre o captador do braço e o da ponte. Use ganho.',
      [T('3:7~° . 4:5~° . 3:5° 3:7~° . .', 60, 1)]],
  ]],
  ['Som limpo', [
    ['palmmute', 'Palm mute', 'PM', 'A lateral da mão direita encosta nas cordas, bem junto da ponte.', 'Mais para dentro abafa demais; mais para fora não abafa. Ache o ponto e fique.',
      [T('6:0m 6:0m 6:0m 6:0m 5:2 6:0m 6:0m 5:3 6:0m 6:0m 5:2 6:0m', 90, 2)]],
    ['abafamento', 'Abafamento das duas mãos', '', 'A direita cala as cordas graves; o indicador esquerdo, levemente deitado, cala as agudas.', 'Toque com distorção: se só a nota do exercício soar, está certo.',
      [T('3:7 . 3:9 . 2:8 . 2:10 . 1:8~ . .', 70, 2)]],
    ['raking', 'Raking', 'x x', 'Arraste a palheta por cordas abafadas antes de chegar na nota.', 'As cordas do caminho soam só como ataque, sem altura definida.',
      [T('5:x 4:x 3:x 2:8~ . 4:x 3:x 2:x 1:8b2 .', 80, 4)]],
    ['timbre', 'Timbre e afinação', '', 'Afine antes de cada treino. Braço: som cheio. Ponte: som cortante. Use menos ganho do que parece necessário.', 'Grave o treino e ouça depois: a gravação mostra o que passa despercebido tocando.', []],
  ]],
];

const TAB_SYMBOLS = [['Símbolo', 'Significa'], ['0, 5, 12', 'casa (0 = corda solta)'], ['h', 'hammer-on'], ['p', 'pull-off'], ['/  \\', 'slide subindo / descendo'], ['7b9', 'bend da casa 7 até soar como a 9'], ['r', 'release (soltar o bend)'], ['~', 'vibrato'], ['PM', 'palm mute'], ['x', 'nota abafada'], ['<12>', 'harmônico natural'], ['T', 'tapping'], ['PH', 'harmônico de palheta (aqui: °)']];

function tabReading() {
  // treino de leitura: uma posição, quatro opções de nota
  const box = h('div', { class: 'card' });
  let hits = 0, total = 0;
  const next = (feedback = '') => {
    const string = 1 + Math.floor(Math.random() * 6), fret = Math.floor(Math.random() * 16);
    const note = NOTES[(STRING_MIDI[string - 1] + fret) % 12];
    const options = new Set([note]);
    while (options.size < 4) options.add(NOTES[Math.floor(Math.random() * 12)]);
    box.replaceChildren(h('b', {}, 'Treino de leitura: que nota é essa?'),
      h('pre', {}, [...'eBGDAE'].map((s, i) => `${s}|${i + 1 === string ? `-${fret}-`.padEnd(5, '-') : '-----'}|`).join('\n')),
      h('div', { class: 'row' }, [...options].sort().map(o => h('button', { onclick: () => { total++; if (o === note) hits++; next(o === note ? '✅ Certo!' : `❌ Era ${note}.`); } }, o))),
      h('p', { class: 'mute' }, `${feedback} ${total ? `${hits} de ${total} certas.` : ''}`));
  };
  next();
  return box;
}

function renderTechniques(el, done, check, section) {
  const intro = section('tab-leitura', 'card stage', h('summary', {}, '📄 Leitura de tablatura'), () => [
    h('p', {}, 'São 6 linhas, uma por corda: a de cima é a E aguda (e), a de baixo a E grave (E). O número é a casa. Lê-se da esquerda para a direita; números empilhados tocam juntos.'),
    h('p', {}, 'A tablatura mostra onde tocar, mas quase nunca o ritmo com precisão: ouça a música junto.'),
    h('div', { class: 'scroll-x' }, h('table', { class: 'grid' }, TAB_SYMBOLS.map((r, i) => h('tr', {}, r.map(c => h(i ? 'td' : 'th', {}, c)))))),
    tabBlock(T('5:0+3:2+2:1 . 3:2 h3:4 2:3 /2:5 1:3b2 1:3~', 70, 2, 'Leia e depois ouça para conferir')),
    tabReading(),
  ]);
  el.append(intro, ...TECHNIQUES.map(([group, list]) => h('div', {}, h('h3', {}, group), list.map(([id, name, symbol, how, clean, exercises]) => {
    const key = 'tec-' + id;
    const title = h('summary', {}, (done.has(key) ? '✅ ' : '') + name, symbol ? h('span', { class: 'symbol' }, symbol) : null);
    return section(key, 'card', title, () => [
      h('p', {}, how), h('p', {}, h('b', {}, 'Para soar limpo: '), clean),
      ...exercises.map(tabBlock), check(key, 'Já domino', on => { title.firstChild.textContent = (on ? '✅ ' : '') + name; }),
    ]);
  }))), h('p', { class: 'mute' }, 'Som: guitarra gravada pela Karoryfer (tonejs-instruments), licença CC-BY 3.0.'));
}
