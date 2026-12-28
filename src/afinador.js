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
};
const freqOf = midi => 440 * 2 ** ((midi - 69) / 12);
const nameOf = midi => NOTES[((midi % 12) + 12) % 12];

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
    const note = h('div', { class: 'note' }, '—');
    const hint = h('p', {}, 'Ligue o microfone e toque uma corda por vez.');
    const needle = h('div', { class: 'needle' });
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

    const micBtn = h('button', { class: 'primary', onclick: async () => {
      if (this.stream) { this.leave(); micBtn.textContent = '🎤 Ligar microfone'; return; }
      const run = ++this.run;
      if (navigator.audioSession) navigator.audioSession.type = 'play-and-record';
      const ctx = this.ctx = new AudioContext();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
        if (run !== this.run) return stream.getTracks().forEach(t => t.stop());
        this.stream = stream;
      } catch {
        ctx.close(); if (this.ctx === ctx) this.ctx = null;
        hint.textContent = 'Não consegui usar o microfone. Libere a permissão no navegador (ícone ao lado do endereço). Você ainda pode afinar de ouvido tocando nas cordas acima.';
        return;
      }
      micBtn.textContent = '⏹ Desligar microfone';
      await ctx.resume();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 4096;
      ctx.createMediaStreamSource(this.stream).connect(analyser);
      const buf = new Float32Array(analyser.fftSize), history = [];
      let silent = 0;
      this.timer = setInterval(() => {
        analyser.getFloatTimeDomainData(buf);
        const f = detectPitch(buf, ctx.sampleRate);
        if (!f) { if (++silent > 12) history.length = 0; return; }
        silent = 0;
        history.push(f); if (history.length > 5) history.shift();
        const freq = [...history].sort((a, b) => a - b)[history.length >> 1];
        const midi = 69 + 12 * Math.log2(freq / 440);
        const strs = TUNINGS[this.tuning];
        const goal = this.target ?? strs.reduce((a, b) => Math.abs(b - midi) < Math.abs(a - midi) ? b : a);
        const cents = (midi - goal) * 100;
        const ok = Math.abs(cents) <= 5;
        note.textContent = nameOf(goal);
        needle.style.left = 50 + Math.max(-50, Math.min(50, cents)) + '%';
        needle.classList.toggle('ok', ok);
        hint.textContent = (ok ? '✅ Afinada!' : cents < 0 ? 'Está baixa: aperte a corda ⬆' : 'Está alta: afrouxe a corda ⬇') +
          `  (${freq.toFixed(1)} Hz, ${cents > 0 ? '+' : ''}${Math.round(cents)} cents)`;
      }, 80);
    } }, '🎤 Ligar microfone');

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

    el.replaceChildren(h('h2', {}, 'Afinador'),
      h('div', { class: 'card tuner' },
        h('div', { class: 'row', style: 'justify-content:center' }, sel, micBtn),
        note, h('div', { class: 'meter' }, needle), hint, strings,
        h('p', { class: 'mute' }, 'Toque num botão de corda para ouvir a nota de referência.')));
  },
  leave() {
    this.run++;
    clearInterval(this.timer);
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
    this.ctx?.close(); this.ctx = null;
  },
};
