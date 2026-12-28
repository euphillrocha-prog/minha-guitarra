'use strict';
// ---------- Metrônomo ----------
let audioCtx;
function wakeAudio() {
  // no iPhone, toca mesmo com o aparelho no silencioso
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  audioCtx ||= new AudioContext();
  if (audioCtx.state !== 'running') audioCtx.resume();
}

const SONS = { bip: 'Bip', clique: 'Clique', madeira: 'Madeira', chimbal: 'Chimbal', sino: 'Sino' };
const Metro = {
  timer: 0,
  // niveis: um por tempo do compasso — 2 = forte, 1 = normal, 0 = mudo
  cfg: { som: 'clique', sub: 1, vol: 0.8, niveis: [2, 1, 1, 1], ...JSON.parse(localStorage.getItem('metronomo') || '{}') },
  save() { localStorage.setItem('metronomo', JSON.stringify(this.cfg)); },
  level(beat, total) {
    return this.cfg.niveis.length === total ? this.cfg.niveis[beat] : (beat === 0 ? 2 : 1);
  },
  levels(total) { return Array.from({ length: total }, (_, i) => this.level(i, total)); },
  // um clique; strength: 2 forte, 1 normal, 0.5 subdivisão
  sound(strength, when) {
    wakeAudio();
    const t = when || audioCtx.currentTime, strong = strength === 2;
    const gain = audioCtx.createGain();
    const peak = Math.max(0.001, this.cfg.vol * (strong ? 1 : strength === 1 ? 0.6 : 0.3));
    const length = { bip: 0.09, clique: 0.04, madeira: 0.07, chimbal: 0.05, sino: 0.18 }[this.cfg.som] || 0.05;
    gain.gain.setValueAtTime(peak, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    gain.connect(audioCtx.destination);
    const osc = (type, freq, to = gain) => {
      const o = audioCtx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      o.connect(to); o.start(t); o.stop(t + length);
      return o;
    };
    if (this.cfg.som === 'chimbal') {
      if (!this.noise) {
        this.noise = audioCtx.createBuffer(1, audioCtx.sampleRate / 4, audioCtx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const src = audioCtx.createBufferSource(), filter = audioCtx.createBiquadFilter();
      src.buffer = this.noise;
      filter.type = 'highpass'; filter.frequency.value = strong ? 5000 : 8000;
      src.connect(filter).connect(gain); src.start(t); src.stop(t + length);
    } else if (this.cfg.som === 'madeira') {
      osc('sine', strong ? 1300 : 950).frequency.exponentialRampToValueAtTime(strong ? 700 : 500, t + length);
    } else if (this.cfg.som === 'sino') {
      osc('square', strong ? 845 : 587); osc('square', strong ? 1250 : 870);
    } else if (this.cfg.som === 'bip') {
      osc('sine', strong ? 1320 : 880);
    } else {
      osc('square', strong ? 1600 : 1000);
    }
  },
  // getBpm e getBeats são lidos a cada batida: dá para mudar com ele tocando
  start(getBpm, getBeats, onBeat) {
    this.stop(); wakeAudio();
    let next = audioCtx.currentTime + 0.06, beat = 0, part = 0;
    const schedule = () => {
      while (next < audioCtx.currentTime + 0.15) {
        const total = getBeats(), sub = this.cfg.sub, level = this.level(beat % total, total);
        if (next >= audioCtx.currentTime) {
          if (level && (part === 0 || part < sub)) this.sound(part === 0 ? level : 0.5, next);
          if (part === 0 && onBeat) {
            const i = beat % total;
            setTimeout(() => this.timer && onBeat(i), Math.max(0, (next - audioCtx.currentTime) * 1000));
          }
        }
        next += 60 / getBpm() / sub;
        if (++part >= sub) { part = 0; beat++; }
      }
    };
    this.timer = setInterval(schedule, 40);
    schedule();
  },
  stop() { clearInterval(this.timer); this.timer = 0; },
};
