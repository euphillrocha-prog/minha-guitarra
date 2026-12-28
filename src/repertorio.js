'use strict';
const Player = {
  audio: h('audio', { controls: true, preload: 'auto' }),
  list: [], id: null, url: null, a: null, b: null,
  play(song) {
    if (this.id === song.id) { $('#player').hidden = false; this.audio.paused ? this.audio.play() : this.audio.pause(); return; }
    this.load(song);
    $('#player').hidden = false;
    this.audio.play().catch(() => toast('Não consegui tocar esse arquivo.'));
  },
  load(song) {
    if (this.id === song.id) return;
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = URL.createObjectURL(song.file);
    this.id = song.id; this.a = this.b = null;
    this.audio.src = this.url;
    this.audio.playbackRate = +this.speed.value;
    this.title.textContent = song.nome;
    this.abBtn.textContent = 'Repetir trecho';
    this.mark();
  },
  step(dir) {
    const i = this.list.findIndex(s => s.id === this.id);
    if (i >= 0) this.play(this.list[(i + dir + this.list.length) % this.list.length]);
  },
  stop() {
    this.audio.pause(); this.audio.removeAttribute('src');
    this.id = null; $('#player').hidden = true; this.mark();
  },
  mark() {
    document.querySelectorAll('[data-song]').forEach(e => e.classList.toggle('playing', e.dataset.song === this.id));
  },
  init() {
    this.title = h('b');
    this.speed = h('select', { onchange: () => (this.audio.playbackRate = +this.speed.value) },
      [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25].map(v => h('option', { value: v }, v === 1 ? 'Velocidade normal' : Math.round(v * 100) + '%')));
    this.speed.value = 1;
    this.abBtn = h('button', { onclick: () => {
      const t = this.audio.currentTime;
      if (this.a === null) { this.a = t; this.abBtn.textContent = 'Marcar fim'; }
      else if (this.b === null && t > this.a + 0.5) { this.b = t; this.abBtn.textContent = '🔁 Soltar trecho'; this.audio.currentTime = this.a; }
      else { this.a = this.b = null; this.abBtn.textContent = 'Repetir trecho'; }
    } }, 'Repetir trecho');
    const loop = h('button', { onclick: () => { this.audio.loop = !this.audio.loop; loop.classList.toggle('on', this.audio.loop); } }, '🔁');
    this.audio.ontimeupdate = () => { if (this.b !== null && this.audio.currentTime >= this.b) this.audio.currentTime = this.a; };
    this.audio.onended = () => {
      if (this.b !== null) { this.audio.currentTime = this.a; this.audio.play(); }
      else if (!document.body.classList.contains('viewing')) this.step(1); // na cifra, não pula de música
    };
    $('#player').append(
      h('div', { class: 'row' }, this.title,
        h('button', { onclick: () => this.step(-1) }, '⏮'), h('button', { onclick: () => this.step(1) }, '⏭'),
        loop, this.speed, this.abBtn, h('button', { onclick: () => this.stop() }, '✕')),
      this.audio);
  },
};

const songFields = s => [
  { k: 'nome', label: 'Nome da música', value: s.nome, required: true },
  { k: 'artista', label: 'Artista', value: s.artista },
  { k: 'tom', label: 'Tom', value: s.tom },
  { k: 'bpm', label: 'BPM', type: 'number', value: s.bpm },
];

TABS.repertorio = {
  async render(el) {
    const items = (await DB.all('musicas')).sort(byName);
    Player.list = items;
    const input = h('input', { type: 'file', accept: '.mp3,.wav,audio/mpeg,audio/wav', multiple: true, hidden: true, onchange: async () => {
      let n = 0;
      for (const file of input.files) {
        await DB.put('musicas', { id: uid(), nome: fixName(file.name.replace(/\.[^.]+$/, '')), file });
        n++;
      }
      await this.render(el);
      toast(n === 1 ? 'Música adicionada.' : `${n} músicas adicionadas.`);
    } });
    const list = h('div');
    const draw = q => {
      list.replaceChildren(...items.filter(s => (s.nome + ' ' + (s.artista || '')).toLowerCase().includes(q.toLowerCase())).map(s =>
        h('div', { class: 'card item', 'data-song': s.id },
          h('button', { class: 'primary', onclick: () => Player.play(s) }, '▶'),
          h('div', { class: 'grow' }, h('b', {}, s.nome),
            h('div', { class: 'mute' }, [s.artista, s.tom && 'Tom ' + s.tom, s.bpm && s.bpm + ' BPM', (s.file.size / 1048576).toFixed(1) + ' MB'].filter(Boolean).join(' · '))),
          h('button', { onclick: async () => {
            const v = await formDialog('Editar música', songFields(s));
            if (v) { await DB.put('musicas', { ...s, ...v }); this.render(el); }
          } }, 'Editar'),
          h('button', { class: 'danger', onclick: async () => {
            if (!confirm(`Apagar "${s.nome}"?`)) return;
            if (Player.id === s.id) Player.stop();
            await DB.del('musicas', s.id); this.render(el);
          } }, 'Apagar'))));
      Player.mark();
    };
    el.replaceChildren(h('h2', {}, 'Repertório'),
      h('div', { class: 'row card' },
        h('label', { class: 'btn primary' }, '+ Enviar MP3 ou WAV', input),
        h('input', { type: 'search', placeholder: 'Buscar…', oninput: e => draw(e.target.value) })),
      items.length ? list : h('p', { class: 'mute' }, 'Nenhuma música ainda.'));
    draw('');
  },
};
