'use strict';
// ---------- Tom, escalas e ritmo para improvisar ----------
function guessKey(chordNames) {
  const chords = chordNames.map(parseChord).filter(Boolean);
  if (!chords.length) return '';
  const degrees = { false: { 0: 'M', 2: 'm', 4: 'm', 5: 'M', 7: 'M', 9: 'm' }, true: { 0: 'm', 3: 'M', 5: 'm', 7: 'm', 8: 'M', 10: 'M' } };
  let best = null;
  for (const minor of [false, true]) for (let k = 0; k < 12; k++) {
    let score = 0;
    for (const c of chords) {
      const d = (c.root - k + 12) % 12, q = c.minor ? 'm' : 'M';
      if (degrees[minor][d] === q) score += d === 0 ? 2 : 1;
      else if (minor && d === 7 && q === 'M') score += 1;
      else score -= 1;
    }
    const first = chords[0], last = chords[chords.length - 1];
    for (const [c, w] of [[first, 2], [last, 3]]) if (c.root === k && c.minor === minor) score += w;
    if (!best || score > best.score) best = { score, name: MIX[k] + (minor ? 'm' : '') };
  }
  return best.name;
}

function scaleIdeas(key, chordNames) {
  const minor = key.endsWith('m'), k = pitch(key.replace(/m$/, ''));
  const root = NOTES[k], at = n => MIX[(k + n) % 12];
  const chords = chordNames.map(parseChord).filter(Boolean);
  const ideas = minor ? [
    [root, 'Pentatônica menor', 'Comece por aqui: cinco notas que quase não erram.'],
    [root, 'Menor natural', 'Todas as notas do tom, para melodias completas.'],
    [root, 'Blues', 'A pentatônica com a "blue note", para dar tempero.'],
  ] : [
    [root, 'Pentatônica maior', `Comece por aqui. É o mesmo desenho da pentatônica menor de ${at(9)}m.`],
    [root, 'Escala maior', 'Todas as notas do tom, para melodias completas.'],
    [NOTES[(k + 9) % 12], 'Pentatônica menor', 'A relativa: os desenhos que você já conhece, com som alegre se repousar na tônica.'],
  ];
  const has = (d, test) => chords.some(c => (c.root - k + 12) % 12 === d && test(c));
  if (minor && has(7, c => !c.minor)) ideas.push([root, 'Menor harmônica', `Use quando o acorde ${at(7)} (maior) aparecer.`]);
  if (!minor && has(10, c => !c.minor)) ideas.push([root, 'Mixolídio', `A música usa ${at(10)}: este modo encaixa.`]);
  if (!minor && has(0, c => c.tones.includes(10))) ideas.push([root, 'Blues', `${root}7 pede blues.`]);
  if (minor && has(5, c => !c.minor)) ideas.push([root, 'Dórico', `A música usa ${at(5)} maior: o dórico encaixa.`]);
  return ideas;
}

function rhythmIdeas(bpm, beats) {
  const feel = bpm < 76 ? ['Lenta', 'Notas longas, bends e vibrato. Deixe espaço entre as frases.']
    : bpm < 112 ? ['Média', 'Frases em colcheias (1 e 2 e), com pausas para respirar.']
    : bpm < 140 ? ['Animada', 'Motivos curtos repetidos, em colcheias, acentuando o 2 e o 4.']
    : ['Rápida', 'Menos notas e bem no tempo. Power chords e riffs curtos.'];
  const strumming = beats == 3 ? 'Batida: ↓   ↓ ↑   ↓ ↑  (um, dois e, três e)'
    : beats == 6 ? 'Batida: ↓ . . ↓ ↑ ↓  (acento no 1 e no 4)'
    : beats == 2 ? 'Batida: ↓ ↑ ↓ ↑  (um e dois e)'
    : bpm < 76 ? 'Batida: ↓   ↓   ↓ ↑ ↓ ↑  (balada)'
    : 'Batida: ↓   ↓ ↑   ↑ ↓ ↑  (1 e 2 e 3 e 4 e)';
  return [`${feel[0]} · ${bpm} BPM · compasso ${beats == 6 ? '6/8' : beats + '/4'}`, feel[1], strumming];
}

// Estima o andamento de um MP3/WAV procurando o intervalo que mais se repete entre as batidas.
async function detectBpm(file) {
  const ctx = new OfflineAudioContext(1, 1, 22050);
  const audio = await ctx.decodeAudioData(await file.arrayBuffer());
  const data = audio.getChannelData(0), hop = 256, rate = audio.sampleRate / hop;
  const from = Math.floor(Math.min(20, audio.duration / 4) * rate);
  const n = Math.min(Math.floor(data.length / hop), from + Math.floor(90 * rate));
  const onset = [];
  let prev = 0;
  for (let i = from; i < n; i++) {
    let e = 0;
    for (let j = i * hop; j < (i + 1) * hop; j++) e += data[j] * data[j];
    e = Math.log(1 + 1000 * e / hop);
    onset.push(Math.max(0, e - prev));
    prev = e;
  }
  const corr = lag => {
    let s = 0;
    for (let i = lag; i < onset.length; i++) s += onset[i] * onset[i - lag];
    return s / (onset.length - lag);
  };
  let best = 0, bpm = 0;
  for (let t = 60; t <= 190; t++) {
    const lag = 60 * rate / t, lo = Math.floor(lag), frac = lag - lo;
    const v = (1 - frac) * corr(lo) + frac * corr(lo + 1);
    const score = v * Math.exp(-0.5 * Math.log2(t / 105) ** 2);
    if (score > best) { best = score; bpm = t; }
  }
  return bpm;
}
