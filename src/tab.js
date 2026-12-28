'use strict';
// ---------- Tablatura que se lê, se ouve e se acompanha ----------
// Cada coluna é um tempo, separada por espaço. Formato de uma nota: [como chega]corda:casa[efeito]
// corda 1 = E aguda ... 6 = E grave · "+" junta notas · "." é pausa
// como chega: h hammer-on, p pull-off, / slide, t tapping
// efeito: b1/b2 bend (semitons), br2 bend e solta, pb2 já esticada e solta, ~ vibrato,
//         m palm mute, * harmônico natural, ° harmônico artificial/de palheta, x (no lugar da casa) abafada
const NOTE_RE = /^([hp\/t]?)([1-6]):(x|\d+)(br[12]|pb[12]|b[12])?(~)?(m)?([*°])?$/;
const STRING_MIDI = [64, 59, 55, 50, 45, 40]; // 1ª a 6ª

function parseTab(src) {
  return src.trim().split(/\s+/).map(col => (col === '.' || col === '|') ? { bar: col === '|', notes: [] } : {
    notes: col.split('+').map(tok => {
      const m = tok.match(NOTE_RE);
      if (!m) throw new Error('Tablatura inválida: ' + tok);
      const [, how, string, fret, bend = '', vib, mute, harm] = m;
      return { how, string: +string, fret: fret === 'x' ? 'x' : +fret, bend, vib: !!vib, mute: !!mute, harm };
    }),
  });
}
function noteLabel(n) {
  if (n.fret === 'x') return 'x';
  let t = String(n.fret);
  const semis = +n.bend.slice(-1);
  if (n.bend.startsWith('br')) t += 'b' + (n.fret + semis) + 'r';
  else if (n.bend.startsWith('pb')) t = `(${n.fret + semis})r${n.fret}`;
  else if (n.bend) t += 'b' + (n.fret + semis);
  if (n.harm === '*') t = `<${t}>`;
  if (n.harm === '°') t += '°';
  return (n.how === 't' ? 'T' : n.how) + t + (n.vib ? '~' : '');
}

const TabPlayer = {
  timers: [], nodes: [], onStop: null,
  stop() {
    this.timers.forEach(clearTimeout);
    this.nodes.forEach(n => { try { n.stop(); } catch { /* já parou */ } });
    this.timers = []; this.nodes = [];
    this.onStop?.(); this.onStop = null;
  },
  // pitch de uma nota; harmônicos naturais soam acima da casa escrita
  midi(n) {
    const open = STRING_MIDI[n.string - 1];
    if (n.harm === '*') return open + ({ 12: 12, 7: 19, 19: 19, 5: 24, 4: 28, 9: 28 }[n.fret] ?? n.fret);
    return open + n.fret + (n.harm === '°' ? 12 : 0);
  },
  pluck(n, t, dur) {
    if (Guitar.ready) {
      const midi = n.fret === 'x' ? STRING_MIDI[n.string - 1] : this.midi(n);
      this.nodes.push(...Guitar.play(midi, t, dur, { soft: n.how === 'h' || n.how === 'p', slide: n.how === '/', mute: n.mute, dead: n.fret === 'x', harm: !!n.harm, bend: n.bend, vib: n.vib }));
      return;
    }
    const gain = audioCtx.createGain();
    gain.connect(audioCtx.destination);
    const soft = n.how === 'h' || n.how === 'p';
    const length = n.fret === 'x' ? 0.04 : n.mute ? Math.min(0.12, dur) : Math.max(0.25, dur * (n.vib || n.bend ? 2 : 1.3));
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(soft ? 0.14 : 0.22, t + (soft ? 0.02 : 0.005));
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    const o = audioCtx.createOscillator(), filter = audioCtx.createBiquadFilter();
    o.type = n.harm ? 'sine' : n.fret === 'x' ? 'square' : 'sawtooth';
    filter.type = 'lowpass'; filter.frequency.value = n.mute ? 700 : 2400;
    const base = n.fret === 'x' ? 90 : freqOf(this.midi(n));
    const up = base * 2 ** (+n.bend.slice(-1) / 12);
    if (n.bend.startsWith('pb')) { o.frequency.setValueAtTime(up, t); o.frequency.setValueAtTime(up, t + length * 0.3); o.frequency.linearRampToValueAtTime(base, t + length * 0.6); }
    else if (n.bend) {
      o.frequency.setValueAtTime(base, t); o.frequency.linearRampToValueAtTime(up, t + length * 0.3);
      if (n.bend.startsWith('br')) { o.frequency.setValueAtTime(up, t + length * 0.5); o.frequency.linearRampToValueAtTime(base, t + length * 0.75); }
    } else if (n.how === '/') { o.frequency.setValueAtTime(base * 2 ** (-2 / 12), t); o.frequency.linearRampToValueAtTime(base, t + Math.min(0.12, dur)); }
    else o.frequency.setValueAtTime(base, t);
    if (n.vib) {
      const lfo = audioCtx.createOscillator(), depth = audioCtx.createGain();
      lfo.frequency.value = 5.5; depth.gain.value = base * 0.018;
      lfo.connect(depth).connect(o.frequency); lfo.start(t + length * 0.2); lfo.stop(t + length); this.nodes.push(lfo);
    }
    o.connect(filter).connect(gain); o.start(t); o.stop(t + length + 0.02);
    this.nodes.push(o);
  },
  play(cols, bpm, div, onColumn, onEnd) {
    this.stop(); wakeAudio();
    const step = 60 / bpm / div, start = audioCtx.currentTime + 0.08;
    cols.filter(c => !c.bar).forEach((col, i) => {
      col.notes.forEach(n => this.pluck(n, start + i * step, step));
      this.timers.push(setTimeout(() => onColumn(col), (0.08 + i * step) * 1000));
    });
    this.onStop = onEnd;
    this.timers.push(setTimeout(() => this.stop(), (0.4 + cols.filter(c => !c.bar).length * step) * 1000));
  },
};

// Bloco pronto: tablatura + botão de ouvir + velocidade.
function tabBlock({ tab, bpm = 70, div = 2, title }) {
  const cols = parseTab(tab);
  const nodes = cols.map(c => {
    if (c.bar) return h('div', { class: 'col bar' }, Array.from({ length: 6 }, () => h('span')));
    const cells = Array.from({ length: 6 }, (_, i) => {
      const n = c.notes.find(x => x.string === i + 1);
      return h('span', {}, n ? h('b', {}, noteLabel(n)) : '');
    });
    const col = h('div', { class: 'col' }, cells, h('small', {}, c.notes.some(n => n.mute) ? 'PM' : '\u00a0'));
    c.el = col;
    return col;
  });
  let speed = bpm, playing = false;
  const value = h('span', { class: 'mute' }, `${speed} BPM`);
  const clear = () => cols.forEach(c => c.el?.classList.remove('on'));
  const button = h('button', { class: 'primary', onclick: () => {
    if (playing) return TabPlayer.stop();
    playing = true; button.textContent = '⏹ Parar';
    TabPlayer.play(cols, speed, div, col => { clear(); col.el.classList.add('on'); }, () => { playing = false; button.textContent = '▶ Ouvir'; clear(); });
  } }, '▶ Ouvir');
  const change = d => { speed = Math.min(220, Math.max(30, speed + d)); value.textContent = `${speed} BPM`; };
  const labels = h('div', { class: 'col labels' }, [...'eBGDAE'].map(s => h('span', {}, s)));
  return h('div', { class: 'tabbox' }, title ? h('b', {}, title) : null,
    h('div', { class: 'tab' }, labels, nodes),
    h('div', { class: 'row' }, button, h('button', { onclick: () => change(-10) }, '−'), value, h('button', { onclick: () => change(10) }, '+'),
      h('span', { class: 'mute' }, div === 1 ? '1 nota por tempo' : `${div} notas por tempo`)));
}
