'use strict';
const TUNINGS = {
  'Padrão (E A D G B E)': [40, 45, 50, 55, 59, 64],
  'Meio tom abaixo (Eb)': [39, 44, 49, 54, 58, 63],
  'Um tom abaixo (D)': [38, 43, 48, 53, 57, 62],
  'Drop D': [38, 45, 50, 55, 59, 64],
  'Drop C': [36, 43, 48, 53, 57, 62],
  'Open G': [38, 43, 50, 55, 59, 62],
  'Open D': [38, 45, 50, 54, 57, 62],
  'DADGAD': [38, 45, 50, 55, 57, 62],
  'Drop C#': [37, 44, 49, 54, 58, 63],
  'Open E': [40, 47, 52, 56, 59, 64],
  'Open C': [36, 43, 48, 55, 60, 64],
};
const freqOf = midi => 440 * 2 ** ((midi - 69) / 12);
const nameOf = midi => NOTES[((midi % 12) + 12) % 12];
const STANDARD = Object.keys(TUNINGS)[0];
// letras das cordas, da 6ª para a 1ª (meio tom abaixo se escreve com bemol)
const stringNames = tuning => TUNINGS[tuning].map(m => (tuning.includes('(Eb)') ? FLATS[m % 12] : nameOf(m)));

// Detecção de altura (método YIN). Devolve a frequência em Hz ou 0 se não houver nota clara.
function detectPitch(buf, rate) {
  let rms = 0;
  for (const v of buf) rms += v * v;
  if (Math.sqrt(rms / buf.length) < 0.008) return 0;
  const min = Math.floor(rate / 1200), max = Math.ceil(rate / 55), size = buf.length - max;
  const d = new Float32Array(max + 1);
  let sum = 0;
  d[0] = 1;
  for (let tau = 1; tau <= max; tau++) {
    let s = 0;
    for (let i = 0; i < size; i++) { const x = buf[i] - buf[i + tau]; s += x * x; }
    sum += s;
    d[tau] = sum ? s * tau / sum : 1;
  }
  for (let tau = min; tau < max; tau++) {
    if (d[tau] < 0.15) {
      while (tau + 1 < max && d[tau + 1] < d[tau]) tau++;
      const a = d[tau - 1], b = d[tau], c = d[tau + 1];
      const shift = (a - c) / (2 * (a - 2 * b + c)) || 0;
      return rate / (tau + shift);
    }
  }
  return 0;
}

TABS.afinador = {
  tuning: Object.keys(TUNINGS)[0],
  target: null, // corda escolhida; null = automático
  stream: null,
  run: 0,
  render(el) {
    this.leave();
    const NS = 'http://www.w3.org/2000/svg';
    const svg = (tag, attrs, ...kids) => {
      const e = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      e.append(...kids);
      return e;
    };
    // mostrador: -50 a +50 cents viram -42 a +42 graus em volta do pino (180, 330)
    const tick = (angle, from = 250, to = 290) => svg('line', { x1: 180, y1: 330 - from, x2: 180, y2: 330 - to, transform: `rotate(${angle} 180 330)`, class: 'tick' });
    const needle = svg('g', { class: 'needle' }, svg('polygon', { points: '177,330 183,330 180.6,40 179.4,40' }), svg('circle', { cx: 180, cy: 330, r: 7 }));
    const dial = svg('svg', { viewBox: '-16 0 392 380', class: 'dial' },
      tick(-42), tick(-24), tick(-4.5), tick(4.5), tick(24), tick(42),
      svg('text', { x: -4, y: 140 }, '♭'), svg('text', { x: 364, y: 140 }, '♯'),
      svg('circle', { cx: 180, cy: 330, r: 36, class: 'hub' }), needle);
    const letter = h('span', {}, '—'), octave = h('sub');
    const note = h('div', { class: 'note' }, letter, octave);
    const hz = h('div', { class: 'hz' }, ' ');
    const hint = h('p', { class: 'hint' }, 'Toque no microfone e depois numa corda.');
    const level = h('i');
    const notes = h('div', { class: 'chromatic' }, [9, 10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8].map(n =>
      h('button', { 'data-n': n, 'aria-label': `Ouvir ${NOTES[n]}`, onclick: () => tone(57 + (n + 3) % 12) }, NOTES[n])));
    const strings = h('div', { class: 'row', style: 'justify-content:center' });
    const drawStrings = () => strings.replaceChildren(
      h('button', { class: this.target === null ? 'on' : '', onclick: () => { this.target = null; drawStrings(); } }, 'Auto'),
      ...TUNINGS[this.tuning].map((m, i) => h('button', { class: this.target === m ? 'on' : '', onclick: () => {
        this.target = m; drawStrings(); tone(m);
      } }, `${6 - i}ª ${nameOf(m)}`)));
    drawStrings();
    const sel = h('select', { onchange: () => { this.tuning = sel.value; this.target = null; drawStrings(); } },
      Object.keys(TUNINGS).map(k => h('option', { value: k }, k)));
    sel.value = this.tuning;

    const show = (midi, goal) => {
      const cents = (midi - goal) * 100, ok = Math.abs(cents) <= 5;
      letter.textContent = nameOf(goal);
      octave.textContent = Math.floor(goal / 12) - 1;
      needle.style.transform = `rotate(${Math.max(-50, Math.min(50, cents)) * 0.84}deg)`;
      tuner.classList.toggle('ok', ok);
      tuner.classList.add('hearing');
      notes.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.n === ((goal % 12) + 12) % 12));
      hint.textContent = ok ? '✅ Afinada!' : `${cents < 0 ? 'Baixa: aperte a corda' : 'Alta: afrouxe a corda'} (${cents > 0 ? '+' : ''}${Math.round(cents)} cents)`;
    };
    const micBtn = h('button', { class: 'mic', 'aria-label': 'Ligar ou desligar o microfone', onclick: async () => {
      if (this.stream) { this.leave(); tuner.classList.remove('listening', 'hearing', 'ok'); level.style.height = '0'; hint.textContent = 'Microfone desligado.'; return; }
      const run = ++this.run;
      if (navigator.audioSession) navigator.audioSession.type = 'play-and-record';
      const ctx = this.ctx = new AudioContext();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
        if (run !== this.run) return stream.getTracks().forEach(t => t.stop());
        this.stream = stream;
      } catch {
        ctx.close(); if (this.ctx === ctx) this.ctx = null;
        hint.textContent = 'Não consegui usar o microfone. Libere a permissão no navegador. Você ainda pode afinar de ouvido tocando nas notas abaixo.';
        return;
      }
      tuner.classList.add('listening');
      hint.textContent = 'Toque uma corda por vez.';
      await ctx.resume();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 4096;
      ctx.createMediaStreamSource(this.stream).connect(analyser);
      const buf = new Float32Array(analyser.fftSize), history = [];
      let silent = 0;
      this.timer = setInterval(() => {
        analyser.getFloatTimeDomainData(buf);
        let power = 0;
        for (const v of buf) power += v * v;
        level.style.height = Math.min(100, Math.sqrt(power / buf.length) * 500) + '%';
        const f = detectPitch(buf, ctx.sampleRate);
        if (!f) { if (++silent > 12) { history.length = 0; tuner.classList.remove('hearing', 'ok'); } return; }
        silent = 0;
        history.push(f); if (history.length > 5) history.shift();
        const freq = [...history].sort((a, b) => a - b)[history.length >> 1];
        const midi = 69 + 12 * Math.log2(freq / 440);
        hz.textContent = freq.toFixed(1).replace('.', ',') + ' Hz';
        show(midi, this.target ?? Math.round(midi)); // automático: a nota mais próxima
      }, 80);
    } }, h('span', {}, '🎤'), h('span', { class: 'level' }, level));

    let toneCtx;
    const tone = midi => {
      toneCtx ||= new AudioContext();
      const t = toneCtx.currentTime, o = toneCtx.createOscillator(), g = toneCtx.createGain();
      o.type = 'triangle';
      o.frequency.value = freqOf(midi);
      g.gain.setValueAtTime(0.5, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 2.5);
      o.connect(g).connect(toneCtx.destination);
      o.start(t); o.stop(t + 2.5);
    };

    const tuner = h('div', { class: 'card tuner' },
      h('div', { class: 'top' }, micBtn, sel), note, hz, dial, notes, hint, strings,
      h('p', { class: 'mute' }, 'Toque numa nota ou corda para ouvir a referência.'));
    el.replaceChildren(h('h2', {}, 'Afinador'), tuner);
  },
  leave() {
    this.run++;
    clearInterval(this.timer);
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
    this.ctx?.close(); this.ctx = null;
  },
};
