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

// ---------- Pastas ----------
// A pasta é um campo da cifra (ou do áudio sem cifra). Os nomes ficam também numa lista, para a pasta vazia existir.
const folderOf = e => ((e.cifra ? e.cifra.pasta : e.song?.pasta) || '').trim();
const savedFolders = () => { try { return JSON.parse(localStorage.getItem('pastas')) || []; } catch { return []; } };
const keepFolders = list => localStorage.setItem('pastas', JSON.stringify(list));
function allFolders(entries) {
  const names = [...savedFolders(), ...entries.map(folderOf)].filter(Boolean);
  return [...new Map(names.map(n => [plainName(n), n])).values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
// muda só o campo da pasta; a música, o PDF e o áudio não são tocados
async function setFolder(e, pasta) {
  const [store, item] = e.cifra ? ['cifras', e.cifra] : ['musicas', e.song];
  item.pasta = pasta;
  await DB.put(store, item);
}

async function newFolder(entries) {
  const v = await formDialog('Nova pasta', [{ k: 'nome', label: 'Nome da pasta', hint: 'Ex.: Louvor', required: true }]);
  if (!v?.nome) return null;
  const existing = allFolders(entries).find(n => plainName(n) === plainName(v.nome));
  if (!existing) keepFolders([...savedFolders(), v.nome]);
  return existing || v.nome;
}

// marcar várias músicas de uma vez para dentro da pasta
function pickSongs(folder, entries, done) {
  const d = h('dialog', { class: 'song-dialog song-form' });
  d.onclose = () => d.remove();
  const boxes = entries.map(e => {
    const box = h('input', { type: 'checkbox', checked: folderOf(e) === folder });
    const where = folderOf(e) && folderOf(e) !== folder ? `está em ${folderOf(e)}` : '';
    return { e, box, el: h('label', { class: 'pick' }, box, h('span', {}, h('b', {}, e.nome), h('small', {}, [authorOf(e), where].filter(Boolean).join(' • ')))) };
  });
  const search = h('input', { type: 'search', placeholder: '🔍 Buscar', oninput: () => {
    const q = plainName(search.value);
    boxes.forEach(b => (b.el.hidden = !plainName(`${b.e.nome} ${authorOf(b.e)} ${folderOf(b.e)}`).includes(q)));
  } });
  const all = h('button', { type: 'button', onclick: () => boxes.forEach(b => { if (!b.el.hidden) b.box.checked = true; }) }, '✔ Marcar todas que aparecem');
  d.append(h('h2', {}, folder), search, all, h('div', { class: 'web-box' }, boxes.map(b => b.el)),
    h('div', { class: 'row actions-bar' }, h('button', { class: 'go', onclick: async () => {
      for (const { e, box } of boxes) {
        if (box.checked && folderOf(e) !== folder) await setFolder(e, folder);
        else if (!box.checked && folderOf(e) === folder) await setFolder(e, '');
      }
      d.close(); done();
    } }, 'Salvar'), h('button', { onclick: () => d.close() }, 'Cancelar')));
  document.body.append(d);
  d.showModal();
}

TABS.repertorio = {
  folder: null, // null = tela das pastas; '' = músicas sem pasta
  async render(el) {
    const { entries, songs } = await repertoire();
    const photos = new Map((await DB.all('autores')).map(a => [a.id, a]));
    const folders = allFolders(entries);
    const inFolder = name => entries.filter(e => folderOf(e) === name);
    const open = name => { this.folder = name; this.render(el); window.scrollTo(0, 0); };
    const redraw = () => this.render(el);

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
    const fill = items => { list.replaceChildren(...items.map(row)); list.hidden = !items.length; Player.mark(); };
    const count = n => (n === 1 ? '1 música' : `${n} músicas`);
    const newSong = preset => h('button', { class: 'primary new-song', onclick: async () => saved(await editCifra(preset), el) }, '+ Nova música');

    // ----- dentro de uma pasta -----
    if (this.folder !== null && (this.folder === '' || folders.includes(this.folder))) {
      const name = this.folder, items = inFolder(name);
      const audios = items.filter(e => e.song).map(e => e.song);
      Player.list = audios.length ? audios : songs;
      const rename = async () => {
        const v = await formDialog('Pasta', [{ k: 'nome', label: 'Nome da pasta', value: name, required: true }],
          `Apagar a pasta "${name}"? As músicas não são apagadas: voltam para "Sem pasta".`);
        if (!v) return;
        const next = v.apagar ? '' : folders.find(n => n !== name && plainName(n) === plainName(v.nome)) || v.nome;
        if (next === name) return;
        for (const e of items) await setFolder(e, next);
        keepFolders([...savedFolders().filter(n => plainName(n) !== plainName(name)), ...(next ? [next] : [])]);
        open(next || null);
      };
      el.replaceChildren(...[
        h('div', { class: 'folder-head' }, h('button', { class: 'round', 'aria-label': 'Voltar', onclick: () => open(null) }, '‹'),
          h('div', {}, h('h2', {}, name || 'Sem pasta'), h('small', {}, count(items.length))),
          name ? h('button', { class: 'owner ghost', onclick: rename }, 'Editar') : null),
        name ? h('button', { class: 'owner add-here', onclick: () => pickSongs(name, entries, redraw) }, '☑ Escolher músicas') : null,
        newSong(name ? { pasta: name } : {}),
        audios.length ? h('button', { class: 'play-all ghost-all', onclick: () => Player.play(audios[0]) }, '▶ Tocar todas') : null,
        items.length ? list : h('p', { class: 'mute' }, 'Pasta vazia.')].filter(Boolean));
      return fill(items);
    }

    // ----- tela das pastas -----
    this.folder = null;
    Player.list = songs;
    const card = (name, label, n) => {
      const photo = name && photos.get(plainName(name));
      return h('button', { class: 'folder', onclick: () => open(name) },
        photo ? cover(name, photo, 'thumb') : h('i', {}, name ? '📁' : '🎵'), h('b', {}, label), h('small', {}, count(n)));
    };
    const loose = inFolder('');
    const grid = h('div', { class: 'folders' }, folders.map(n => card(n, n, inFolder(n).length)),
      loose.length ? card('', 'Sem pasta', loose.length) : null,
      h('button', { class: 'folder new owner', onclick: async () => { const n = await newFolder(entries); if (n) open(n); } }, h('i', {}, '＋'), h('b', {}, 'Nova pasta')));
    const byAuthor = loose.filter(authorOf);
    const organize = byAuthor.length ? h('button', { class: 'owner ghost organize', onclick: async () => {
      if (!confirm(`Colocar ${count(byAuthor.length)} em pastas com o nome do autor? Dá para mudar depois.`)) return;
      const names = new Map(folders.map(n => [plainName(n), n]));
      for (const e of byAuthor) {
        const key = plainName(authorOf(e));
        if (!names.has(key)) names.set(key, authorOf(e));
        await setFolder(e, names.get(key));
      }
      redraw();
    } }, '✨ Criar pastas pelos autores') : null;
    // junta tudo em "Cifras", menos o hinário e os repertórios
    const stays = n => /hinario|repertorio/.test(plainName(n));
    const toMove = entries.filter(e => folderOf(e) !== 'Cifras' && !stays(folderOf(e)));
    const gather = toMove.length ? h('button', { class: 'owner ghost organize', onclick: async () => {
      const kept = folders.filter(stays);
      if (!confirm(`Juntar ${count(toMove.length)} na pasta "Cifras"? Ficam como estão: ${kept.join(', ') || 'nenhuma pasta'}. Nenhuma música é apagada.`)) return;
      for (const e of toMove) await setFolder(e, 'Cifras');
      keepFolders([...new Set([...savedFolders().filter(stays), 'Cifras'])]);
      redraw();
    } }, '🗂 Juntar o resto em "Cifras"') : null;
    const actions = h('div', { class: 'home-actions' }, newSong({}),
      h('button', { class: 'find-song', onclick: () => searchSong(el) }, '🔍 Pesquisar'));
    const nothing = h('p', { class: 'mute', hidden: true }, 'Não achei nada.');
    const search = h('input', { type: 'search', class: 'search', placeholder: '🔍 Buscar música, autor ou pasta', oninput: () => {
      const q = plainName(search.value);
      const found = q ? entries.filter(e => plainName(`${e.nome} ${authorOf(e)} ${folderOf(e)}`).includes(q)) : [];
      grid.hidden = actions.hidden = !!q;
      if (organize) organize.hidden = !!q;
      if (gather) gather.hidden = !!q;
      nothing.hidden = !q || !!found.length;
      fill(found);
    } });
    el.replaceChildren(...[h('h2', { class: 'greeting' }, 'Músicas'), search, actions, grid, organize, gather, nothing, list,
      entries.length ? null : h('p', { class: 'mute' }, NUVEM.convidado() ? 'Nenhuma cifra por aqui ainda.' : 'Nenhuma música ainda. Toque em "+ Nova música" para subir a primeira.')].filter(Boolean));
    fill([]);
  },
  leave() { closeViewer(); this.folder = null; },
};
