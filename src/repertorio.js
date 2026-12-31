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


const plainName = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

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
  d.append(h('h2', {}, song.nome),
    h('button', { class: 'go play', onclick: () => Player.play(song) }, '▶ Tocar / pausar'),
    h('p', { class: 'mute' }, 'Esta música ainda não tem cifra.'),
    h('div', { class: 'row' },
      h('button', { onclick: async () => { d.close(); await saved(await editCifra({}, null, song), el); } }, '+ Adicionar cifra'),
      h('button', { class: 'ghost', onclick: () => d.close() }, 'Fechar')));
  document.body.append(d);
  d.showModal();
}

// Depois de salvar o cadastro: atualiza a lista e, se era música nova com cifra, já abre.
async function saved(result, el, open = true) {
  if (!result) return;
  await TABS.repertorio.render(el);
  if (result.id && open) openViewer(result);
}

const authorOf = e => (e.cifra?.autor || e.song?.artista || '').trim();
const NO_AUTHOR = 'Sem autor';

// Capa do autor: a foto escolhida ou um degradê próprio com as iniciais.
const photoUrls = new Map();
function cover(name, photo, cls = '') {
  const hue = [...plainName(name)].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 360, 7);
  const el = h('div', { class: 'cover ' + cls });
  if (photo?.file) {
    if (!photoUrls.has(photo.file)) photoUrls.set(photo.file, URL.createObjectURL(photo.file));
    el.style.backgroundImage = `url("${photoUrls.get(photo.file)}")`;
  } else {
    el.style.backgroundImage = `radial-gradient(circle at 80% 15%, hsl(28 85% 62% / .75), transparent 55%), linear-gradient(150deg, hsl(${hue} 45% 45%), hsl(${(hue + 50) % 360} 55% 16%))`;
    el.textContent = name === NO_AUTHOR ? '♪' : name.split(/\s+/).filter(w => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  }
  return el;
}

TABS.repertorio = {
  author: null,
  async render(el) {
    const { entries, songs } = await repertoire();
    const photos = new Map((await DB.all('autores')).map(a => [a.id, a]));
    const groups = new Map();
    for (const e of entries) {
      const name = authorOf(e) || NO_AUTHOR, key = plainName(name);
      if (!groups.has(key)) groups.set(key, { key, name, entries: [] });
      groups.get(key).entries.push(e);
    }
    const open = key => { this.author = key; this.render(el); window.scrollTo(0, 0); };

    const row = e => {
      const who = authorOf(e);
      const line = listRow(e.nome, () => (e.cifra ? openViewer(e.cifra) : openSong(e.song, el)), async () => {
        const ask = `Apagar "${e.nome}"?${e.cifra && e.song ? ' A cifra e o áudio serão apagados.' : ''}`;
        await saved(await editCifra(e.cifra || {}, ask, e.cifra ? undefined : e.song), el, false);
      }, e.song ? { 'data-song': e.song.id } : {});
      const kind = [e.cifra && (e.cifra.partitura ? 'Partitura' : 'Cifra'), e.cifra?.youtube ? 'YouTube' : e.song && 'Áudio'].filter(Boolean).join(' · ');
      line.querySelector('.name').append(h('small', {}, [who, kind].filter(Boolean).join(' • ')));
      line.prepend(cover(who || NO_AUTHOR, photos.get(plainName(who)), 'thumb'));
      return line;
    };
    const list = h('div', { class: 'songs songs-card' });
    const fill = items => { list.replaceChildren(...items.map(row)); Player.mark(); };

    const group = this.author && groups.get(this.author);
    if (group) {
      const audios = group.entries.filter(e => e.song).map(e => e.song);
      Player.list = audios.length ? audios : songs;
      const photo = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
        if (!photo.files[0]) return;
        // uma foto trocada precisa de arquivo novo gravado no lugar
        await DB.del('autores', group.key);
        await DB.put('autores', { id: group.key, file: photo.files[0] });
        this.render(el);
      } });
      const hero = cover(group.name, photos.get(group.key), 'hero');
      hero.append(h('button', { class: 'round back', 'aria-label': 'Voltar', onclick: () => open(null) }, '‹'),
        h('div', { class: 'hero-text' }, h('h2', {}, group.name),
          h('span', {}, group.entries.length === 1 ? '1 música' : `${group.entries.length} músicas`),
          group.key === plainName(NO_AUTHOR) ? null : h('label', { class: 'btn pill' }, '📷 Foto', photo)));
      el.replaceChildren(...[hero,
        h('button', { class: 'primary add-here', onclick: async () => saved(await editCifra(group.key === plainName(NO_AUTHOR) ? {} : { autor: group.name }), el) },
          '+ Nova música aqui'),
        audios.length ? h('button', { class: 'play-all ghost-all', onclick: () => Player.play(audios[0]) }, '▶ Tocar todas') : null,
        list].filter(Boolean));
      return fill(group.entries);
    }
    this.author = null;
    Player.list = songs;
    const cards = [...groups.values()].sort((a, b) => (a.name === NO_AUTHOR) - (b.name === NO_AUTHOR) || a.name.localeCompare(b.name, 'pt-BR'));
    const actions = h('div', { class: 'home-actions' },
      h('button', { class: 'primary new-song', onclick: async () => saved(await editCifra({}), el) }, '+ Nova música'),
      h('button', { class: 'find-song', onclick: () => searchSong(el) }, '🔍 Pesquisar'));
    // autores em lista, abaixo das músicas
    const grid = h('div', { class: 'author-grid' }, cards.map(g => h('button', { class: 'tile', title: g.name, onclick: () => open(g.key) },
      cover(g.name, photos.get(g.key)), h('b', {}, g.name), h('small', {}, g.entries.length === 1 ? '1 música' : `${g.entries.length} músicas`))));
    // o começo do código de cada música é a hora em que ela foi cadastrada
    const added = e => parseInt((e.cifra?.id || e.song.id).slice(0, 8), 36) || 0;
    const recent = [...entries].sort((a, b) => added(b) - added(a)).slice(0, 10);
    const authorsTitle = h('h3', {}, 'Autores e ministérios'), songsTitle = h('h3', {}, 'Mais recentes');
    const search = h('input', { type: 'search', class: 'search', placeholder: '🔍 Buscar música ou ministério', oninput: () => {
      const q = plainName(search.value);
      actions.hidden = authorsTitle.hidden = grid.hidden = !!q;
      songsTitle.textContent = q ? 'Resultados' : 'Mais recentes';
      fill(q ? entries.filter(e => plainName(e.nome + ' ' + authorOf(e)).includes(q)) : recent);
    } });
    el.replaceChildren(...[
      h('h2', { class: 'greeting' }, 'Seu louvor,', h('br'), 'sempre à mão'),
      h('p', { class: 'tagline' }, 'Ensaie e toque sem complicação'),
      search, actions,
      ...(entries.length ? [songsTitle, list, authorsTitle, grid] : [h('p', { class: 'mute' }, NUVEM.convidado() ? 'Nenhuma cifra por aqui ainda.' : 'Nenhuma música ainda. Toque em "+ Nova música" para subir a primeira.')])]);
    fill(recent);
  },
  leave() { closeViewer(); this.author = null; },
};
