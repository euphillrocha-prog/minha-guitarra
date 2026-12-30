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

const AUDIO_TYPES = '.mp3,.wav,audio/mpeg,audio/wav';
const plainName = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

async function addSong(file, nome) {
  const song = { id: uid(), nome: nome || fixName(file.name.replace(/\.[^.]+$/, '')), file };
  await DB.put('musicas', song);
  return song;
}

// Apaga a cifra e o áudio dela (o áudio fica, se outra cifra também usar).
async function removeEntry(c, song) {
  const id = song?.id || c?.musicaId;
  if (c) await DB.del('cifras', c.id);
  if (!id || (await DB.all('cifras')).some(x => x.musicaId === id)) return;
  if (Player.id === id) Player.stop();
  await DB.del('musicas', id);
}

// Uma linha por música: a cifra (com o áudio dela) ou um áudio que ainda não tem cifra.
async function repertoire() {
  const sheets = await DB.all('cifras'), songs = await DB.all('musicas');
  const used = new Set(sheets.map(c => c.musicaId));
  // cifra e áudio enviados separados, com o mesmo nome, viram uma música só
  for (const c of sheets.filter(c => !songs.some(s => s.id === c.musicaId))) {
    const song = songs.find(s => !used.has(s.id) && plainName(s.nome) === plainName(c.nome));
    if (!song) continue;
    c.musicaId = song.id; used.add(song.id);
    await DB.put('cifras', c);
  }
  const entries = [...sheets.map(c => ({ nome: c.nome, cifra: c, song: songs.find(s => s.id === c.musicaId) })),
    ...songs.filter(s => !used.has(s.id)).map(s => ({ nome: s.nome, song: s }))];
  return { entries: entries.sort(byName), songs: songs.sort(byName) };
}

// Música que só tem o áudio: tocar e, se quiser, pôr a cifra.
function openSong(song, el) {
  const d = h('dialog', { class: 'song-dialog' });
  d.onclose = () => d.remove();
  const done = async c => { d.close(); await TABS.repertorio.render(el); openViewer(c); };
  const file = h('input', { type: 'file', accept: 'application/pdf,image/*', hidden: true, onchange: async () => {
    if (file.files[0]) done(await addSheetFile(file.files[0], song));
  } });
  d.append(h('h2', {}, song.nome),
    h('button', { class: 'go play', onclick: () => Player.play(song) }, '▶ Tocar / pausar'),
    h('p', { class: 'mute' }, 'Esta música ainda não tem cifra.'),
    h('div', { class: 'row' },
      h('label', { class: 'btn' }, '+ PDF ou foto', file),
      h('button', { onclick: async () => {
        d.close();
        const c = await editCifra({ nome: song.nome, musicaId: song.id });
        if (c) done(c);
      } }, '+ Colar cifra'),
      h('button', { class: 'ghost', onclick: () => d.close() }, 'Fechar')));
  document.body.append(d);
  d.showModal();
}

// Uma porta de entrada só: o que for subir, escolhe aqui dentro.
function newSong(el) {
  const d = h('dialog', { class: 'song-dialog' });
  d.onclose = () => d.remove();
  const sheet = async file => {
    d.close();
    const c = await addSheetFile(file);
    await TABS.repertorio.render(el);
    openViewer(c);
  };
  const option = (icon, label, accept, multiple, onFiles) => {
    const input = h('input', { type: 'file', accept, multiple, hidden: true, onchange: () => { if (input.files.length) onFiles([...input.files]); } });
    return h('label', { class: 'btn option' }, `${icon} ${label}`, input);
  };
  d.append(h('h2', {}, 'Subir nova música'),
    option('🎵', 'Áudio (MP3 ou WAV)', AUDIO_TYPES, true, async files => {
      d.close();
      for (const file of files) await addSong(file);
      await TABS.repertorio.render(el);
      toast(files.length === 1 ? 'Música adicionada.' : `${files.length} músicas adicionadas.`);
    }),
    option('📷', 'Foto da cifra', 'image/*', false, files => sheet(files[0])),
    option('📄', 'PDF da cifra', 'application/pdf,.pdf', false, files => sheet(files[0])),
    h('button', { class: 'option', onclick: async () => {
      d.close();
      const c = await editCifra({});
      if (c) { await TABS.repertorio.render(el); openViewer(c); }
    } }, '✍️ Colar ou escrever cifra'),
    h('button', { class: 'ghost option', onclick: () => d.close() }, 'Cancelar'));
  document.body.append(d);
  d.showModal();
}

TABS.repertorio = {
  async render(el) {
    const { entries, songs } = await repertoire();
    Player.list = songs;
    const list = h('div');
    const row = e => listRow(e.nome, () => (e.cifra ? openViewer(e.cifra) : openSong(e.song, el)), async () => {
      if (e.cifra) { if (await editCifra(e.cifra, `Apagar "${e.nome}"? A cifra e o áudio serão apagados.`)) this.render(el); return; }
      const v = await formDialog('Editar música', songFields(e.song), `Apagar "${e.nome}"?`);
      if (!v) return;
      if (v.apagar) await removeEntry(null, e.song); else await DB.put('musicas', { ...e.song, ...v });
      this.render(el);
    }, e.song ? { 'data-song': e.song.id } : {});
    const draw = q => {
      list.replaceChildren(...entries.filter(e => plainName(e.nome + ' ' + (e.song?.artista || '')).includes(plainName(q))).map(row));
      Player.mark();
    };
    el.replaceChildren(h('h2', {}, 'Repertório'),
      h('div', { class: 'row card' },
        h('button', { class: 'primary new-song', onclick: () => newSong(el) }, '+ Subir nova música'),
        h('input', { type: 'search', placeholder: 'Buscar…', oninput: e => draw(e.target.value) })),
      entries.length ? list : h('p', { class: 'mute' }, 'Nenhuma música ainda. Toque em "Subir nova música".'));
    draw('');
  },
  leave() { closeViewer(); },
};
