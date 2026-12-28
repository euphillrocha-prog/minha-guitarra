'use strict';
// ---------- Som de guitarra: gravações reais ----------
// Amostras de guitarra elétrica da Karoryfer (pacote tonejs-instruments), licença CC-BY 3.0.
const Guitar = {
  notes: { E2: 40, Cs2: 37, Fs2: 42, A2: 45, C3: 48, Ds3: 51, Fs3: 54, A3: 57, C4: 60, Ds4: 63, Fs4: 66, A4: 69, C5: 72, Ds5: 75, Fs5: 78, A5: 81, C6: 84 },
  buffers: new Map(), // midi -> áudio
  out: null,
  async load() {
    const decoder = new OfflineAudioContext(1, 1, 44100);
    await Promise.all(Object.entries(this.notes).map(async ([name, midi]) => {
      try {
        const res = await fetch(`sons/${name}.mp3`);
        const data = await res.arrayBuffer();
        this.buffers.set(midi, await new Promise((ok, fail) => decoder.decodeAudioData(data, ok, fail)));
      } catch (e) { console.warn('Sem a amostra', name, e); }
    }));
  },
  get ready() { return this.buffers.size > 0; },
  output() {
    if (!this.out || this.out.context !== audioCtx) {
      this.out = audioCtx.createDynamicsCompressor(); // segura o volume quando várias cordas soam juntas
      this.out.connect(audioCtx.destination);
    }
    return this.out;
  },
  // opts: vol, soft (ligado, sem palhetada), mute, dead, harm, bend ('b2', 'br1', 'pb2'), slide, vib
  play(midi, t, dur, { vol = 0.8, soft, mute, dead, harm, bend = '', slide, vib } = {}) {
    let near = null;
    for (const m of this.buffers.keys()) if (near === null || Math.abs(m - midi) < Math.abs(near - midi)) near = m;
    const src = audioCtx.createBufferSource(), gain = audioCtx.createGain(), filter = audioCtx.createBiquadFilter();
    src.buffer = this.buffers.get(near);
    const rate = 2 ** ((midi - near) / 12), up = rate * 2 ** (+bend.slice(-1) / 12), p = src.playbackRate;
    const length = dead ? 0.06 : mute ? Math.min(0.16, Math.max(0.1, dur)) : bend || vib ? Math.max(0.9, dur * 1.8) : Math.max(0.18, dur * 1.15);
    if (bend.startsWith('pb')) { p.setValueAtTime(up, t); p.setValueAtTime(up, t + length * 0.3); p.linearRampToValueAtTime(rate, t + length * 0.6); }
    else if (bend) {
      p.setValueAtTime(rate, t); p.linearRampToValueAtTime(up, t + length * 0.25);
      if (bend.startsWith('br')) { p.setValueAtTime(up, t + length * 0.5); p.linearRampToValueAtTime(rate, t + length * 0.75); }
    } else if (slide) { p.setValueAtTime(rate * 2 ** (-2 / 12), t); p.linearRampToValueAtTime(rate, t + Math.min(0.12, dur)); }
    else p.setValueAtTime(rate, t);
    const extra = [];
    if (vib) {
      const lfo = audioCtx.createOscillator(), depth = audioCtx.createGain();
      lfo.frequency.value = 5.5; depth.gain.value = rate * 0.018;
      lfo.connect(depth).connect(p);
      lfo.start(t + length * (bend ? 0.35 : 0.15)); lfo.stop(t + length);
      extra.push(lfo);
    }
    filter.type = 'lowpass';
    filter.frequency.value = mute ? 900 : dead ? 1600 : harm ? 3500 : soft ? 4500 : 9000;
    const level = vol * (soft ? 0.75 : 1), attack = soft || harm ? 0.02 : 0.003;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(level, t + attack);
    if (mute || dead) gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    else { gain.gain.setValueAtTime(level, t + length - 0.05); gain.gain.linearRampToValueAtTime(0.0001, t + length); }
    src.connect(filter).connect(gain).connect(this.output());
    src.start(t, soft ? 0.06 : 0.027); // as gravações têm um instante de silêncio no começo
    src.stop(t + length + 0.02);
    return [src, ...extra];
  },
};
