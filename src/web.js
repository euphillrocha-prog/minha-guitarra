'use strict';
// ---------- Buscar cifra na web e música no YouTube ----------
const openWeb = url => window.open(url, '_blank', 'noopener');

// Lista de músicas vinda da busca do Cifra Club (só nomes; a cifra em si é a pessoa que abre e traz).
async function findSongs(q) {
  const res = await fetch('https://solr.sscdn.co/cc/h2/?q=' + encodeURIComponent(q));
  const text = await res.text();
  const data = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  return data.response.docs.filter(d => d.t === '2' && d.u && d.d).map(d => ({ nome: d.m, autor: d.a, url: `https://www.cifraclub.com.br/${d.d}/${d.u}/` }));
}

// PDF sem texto (print de página inteira, escaneado): vira imagens para o app ler.
async function pdfToImages(file) {
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
  const out = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n), viewport = page.getViewport({ scale: 1400 / page.getViewport({ scale: 1 }).width });
    const full = h('canvas', { width: Math.round(viewport.width), height: Math.round(viewport.height) }), ctx = full.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, full.width, full.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    // página muito comprida: corta em pedaços, numa fileira lisa para não partir uma linha
    for (let top = 0; top < full.height;) {
      let end = Math.min(full.height, top + 2600);
      while (end < full.height && end > top + 1800) {
        const row = ctx.getImageData(0, end, full.width, 1).data;
        if (row.every((v, i) => Math.abs(v - row[i % 4]) < 12)) break;
        end--;
      }
      const part = h('canvas', { width: full.width, height: end - top });
      part.getContext('2d').drawImage(full, 0, top, full.width, end - top, 0, 0, full.width, end - top);
      out.push(new File([await new Promise(ok => part.toBlob(ok))], `pagina${out.length + 1}.png`, { type: 'image/png' }));
      top = end;
    }
  }
  return out;
}

// Tela "Pesquisar música": escolhe a música e traz a cifra por PDF, print ou texto copiado.
function searchSong(el) {
  const d = h('dialog', { class: 'song-dialog song-form' });
  d.onclose = () => d.remove();
  const q = h('input', { type: 'search', placeholder: 'Nome da música ou do ministério', enterkeyhint: 'search' });
  const body = h('div', { class: 'web-box' });
  const link = (label, url, cls = 'option') => h('button', { type: 'button', class: cls, onclick: () => openWeb(url) }, label);
  const google = words => 'https://www.google.com/search?q=' + encodeURIComponent(words);
  const everywhere = words => [h('small', {}, 'Na internet toda:'),
    h('div', { class: 'row' }, link('PDF de cifra', google(`cifra ${words} filetype:pdf`), ''), link('Partitura', google(`partitura ${words} filetype:pdf`), ''), link('Outros sites', google(`cifra ${words}`), ''))];

  const bring = async preset => {
    d.close();
    await saved(await editCifra({}, null, null, preset), el);
  };
  const choose = song => {
    const info = { nome: song.nome, autor: song.autor };
    const file = (label, accept, key, multiple) => {
      const input = h('input', { type: 'file', accept, multiple, hidden: true, onchange: () => input.files.length &&
        bring({ ...info, ...(key === 'foto' ? { photos: [...input.files] } : { key, file: input.files[0] }) }) });
      return h('label', { class: 'btn option' }, h('span', {}, label), input);
    };
    body.replaceChildren(
      h('button', { type: 'button', onclick: () => list(last) }, '‹ Voltar à lista'),
      h('h3', {}, song.nome), h('small', {}, song.autor),
      h('b', {}, '1. Abra a cifra'),
      link('🖨️ Abrir a versão para imprimir', song.url + 'imprimir.html'),
      link('Abrir a página normal', song.url, 'ghost'),
      h('b', {}, '2. Traga para o app'),
      file('📄 Importar PDF', 'application/pdf,.pdf', 'pdf'),
      file('📷 Importar prints', 'image/*', 'foto', true),
      h('button', { type: 'button', class: 'option', onclick: async () => {
        let text = '';
        try { text = cleanSheet(await navigator.clipboard.readText()); } catch { return toast('Não consegui ler o que foi copiado. Use o PDF ou os prints.'); }
        if (!text) return toast('Não há nada copiado.');
        bring({ ...info, text });
      } }, '📋 Importar texto copiado'),
      file('🎼 Importar partitura (PDF)', 'application/pdf,.pdf', 'partitura'),
      h('details', {}, h('summary', {}, 'Como salvar o PDF no iPhone'),
        h('small', {}, 'Na cifra aberta, toque em Compartilhar, depois em Imprimir. Na tela de impressão, toque de novo em Compartilhar e em "Salvar em Arquivos". Volte aqui e toque em Importar PDF.')),
      ...everywhere(`${song.nome} ${song.autor}`));
    d.scrollTop = 0;
  };
  let last = [], asked = 0;
  const list = songs => {
    last = songs;
    body.replaceChildren(...songs.map(s => h('button', { type: 'button', class: 'found', onclick: () => choose(s) }, h('span', {}, h('b', {}, s.nome), h('small', {}, s.autor)), h('em', {}, 'Importar'))),
      ...(songs.length ? [] : [h('small', {}, 'Não achei no Cifra Club.')]), ...everywhere(q.value.trim()));
  };
  const search = async () => {
    const words = q.value.trim(), n = ++asked;
    if (words.length < 2) return body.replaceChildren();
    try { const songs = await findSongs(words); if (n === asked) list(songs); }
    catch (e) {
      console.error(e);
      if (n === asked) body.replaceChildren(h('small', {}, 'A busca não respondeu. Confira a internet.'), ...everywhere(words));
    }
  };
  let timer = 0;
  q.oninput = () => { clearTimeout(timer); timer = setTimeout(search, 400); };
  d.append(h('h2', {}, 'Pesquisar música'), q, body, h('div', { class: 'row actions-bar' }, h('button', { type: 'button', onclick: () => d.close() }, 'Fechar')));
  q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); q.blur(); search(); } };
  document.body.append(d);
  d.showModal();
  q.focus();
}
const cleanSheet = text => text.replace(/\r/g, '').replace(/\u00a0/g, ' ').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');

// ----- YouTube -----
function youtubeId(link) {
  const m = String(link).match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})(?![\w-])/);
  return m ? m[1] : '';
}
const unescapeHtml = s => new DOMParser().parseFromString(s, 'text/html').documentElement.textContent;
const YT_KEY = 'yt-chave';

// Escolha da música no cadastro: pesquisa dentro do app (com a chave) ou link copiado do YouTube.
function youtubePicker(current, name, author) {
  let video = current || null;
  const chosen = h('div', { class: 'yt-chosen' }), results = h('div', { class: 'yt-results' }), box = h('div', { class: 'web-box' });
  const q = h('input', { type: 'search', placeholder: 'Nome da música e do ministério', enterkeyhint: 'search' });
  const words = () => q.value.trim() || `${name.value} ${author.value}`.trim();
  const card = (v, onclick) => h('button', { type: 'button', class: 'yt-item', onclick },
    h('img', { src: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`, alt: '' }), h('span', {}, h('b', {}, v.title), h('small', {}, v.channel || '')));
  const pick = v => { video = v; results.replaceChildren(); show(); };
  const show = () => chosen.replaceChildren(...(video ? [card(video, () => openWeb('https://www.youtube.com/watch?v=' + video.id)),
    h('button', { type: 'button', onclick: () => pick(null) }, '✕ Tirar o vídeo')] : []));

  const search = async () => {
    if (!words()) return toast('Escreva o nome da música.');
    const key = localStorage.getItem(YT_KEY);
    if (!key) return openWeb('https://www.youtube.com/results?search_query=' + encodeURIComponent(words()));
    results.replaceChildren(h('small', {}, 'Procurando…'));
    try {
      const res = await fetch('https://www.googleapis.com/youtube/v3/search?' + new URLSearchParams({ part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: 8, q: words(), key }));
      if (!res.ok) throw new Error(res.status);
      const items = (await res.json()).items.map(i => ({ id: i.id.videoId, title: unescapeHtml(i.snippet.title), channel: unescapeHtml(i.snippet.channelTitle) }));
      results.replaceChildren(...(items.length ? items.map(v => card(v, () => pick(v))) : [h('small', {}, 'Não achei nada.')]));
    } catch (e) {
      console.error(e);
      results.replaceChildren(h('small', {}, 'A busca não funcionou. Confira a internet e a chave (o limite é de cerca de 100 buscas por dia).'));
    }
  };
  q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); search(); } };

  const link = h('input', { type: 'url', placeholder: 'ou cole aqui o link do vídeo' });
  const useLink = async value => {
    const id = youtubeId(value);
    if (!id) return toast('Esse link não é de um vídeo do YouTube.');
    link.value = '';
    pick({ id, title: words() || 'Vídeo do YouTube' });
    try { // o título certo, se o YouTube deixar perguntar
      const info = await (await fetch('https://www.youtube.com/oembed?format=json&url=https://youtu.be/' + id)).json();
      if (video?.id === id) { video = { id, title: info.title, channel: info.author_name }; show(); }
    } catch { /* fica o nome da música */ }
  };
  link.oninput = () => { if (youtubeId(link.value)) useLink(link.value); };
  const paste = async () => {
    try { useLink(await navigator.clipboard.readText()); } catch { toast('Segure no campo do link e escolha Colar.'); }
  };

  const draw = () => {
    const has = !!localStorage.getItem(YT_KEY);
    const key = h('input', { type: 'text', placeholder: 'Cole a chave aqui', autocapitalize: 'off', autocomplete: 'off' });
    box.replaceChildren(chosen, q,
      h('button', { type: 'button', class: 'option', onclick: search }, has ? '🔍 Pesquisar no YouTube' : '▶️ Abrir a busca no YouTube'),
      results,
      h('div', { class: 'row nowrap' }, link, h('button', { type: 'button', onclick: paste }, '📋 Colar')),
      h('details', {}, h('summary', {}, has ? 'Chave da busca (guardada neste aparelho)' : 'Ver os resultados aqui dentro do app'),
        h('small', {}, 'Precisa de uma chave gratuita do Google, criada uma vez só. Ela fica guardada apenas neste aparelho.'),
        h('div', { class: 'row nowrap' }, key, h('button', { type: 'button', onclick: () => {
          if (!key.value.trim()) return toast('Cole a chave primeiro.');
          localStorage.setItem(YT_KEY, key.value.trim()); toast('Chave guardada.'); draw();
        } }, 'Guardar')),
        has ? h('button', { type: 'button', onclick: () => { localStorage.removeItem(YT_KEY); draw(); } }, 'Apagar a chave') : null));
  };
  draw(); show();
  return { el: box, value: () => video };
}

// Vídeo tocando na tela da música, com os mesmos comandos do áudio (tocar, pausar, posição, velocidade).
let ytReady = null;
function ytApi() {
  return ytReady ||= new Promise((ok, fail) => {
    if (window.YT?.Player) return ok();
    window.onYouTubeIframeAPIReady = ok;
    loadScript('https://www.youtube.com/iframe_api').catch(e => { ytReady = null; fail(e); });
  });
}
function ytPlayer(id) {
  let player = null, ready = false, wanted = false, gone = false;
  const target = h('div');
  const el = h('div', { class: 'yt-player' }, target);
  return {
    el,
    mount() {
      ytApi().then(() => {
        if (gone) return;
        player = new YT.Player(target, { videoId: id, width: '100%', height: '100%', host: 'https://www.youtube-nocookie.com',
          playerVars: { playsinline: 1, rel: 0 }, events: { onReady: () => { ready = true; if (wanted) player.playVideo(); } } });
      }).catch(() => el.replaceChildren(h('p', { class: 'mute' }, 'O vídeo do YouTube precisa de internet.')));
    },
    get currentTime() { return (ready && player.getCurrentTime()) || 0; },
    set currentTime(t) { if (ready) player.seekTo(t, true); },
    get duration() { return (ready && player.getDuration()) || 0; },
    get paused() { return !ready || ![1, 3].includes(player.getPlayerState()); },
    get playbackRate() { return (ready && player.getPlaybackRate()) || 1; },
    set playbackRate(v) { if (ready && Math.abs(v - player.getPlaybackRate()) > 0.01) player.setPlaybackRate(v); },
    play() {
      wanted = true;
      if (ready) player.playVideo();
      // no iPhone o primeiro toque às vezes precisa ser no próprio vídeo
      setTimeout(() => { if (wanted && !gone && this.paused) toast('Toque no ▶ do próprio vídeo para começar.'); }, 2500);
      return Promise.resolve();
    },
    pause() { wanted = false; if (ready) player.pauseVideo(); },
    destroy() { gone = true; wanted = false; player?.destroy(); },
  };
}

// ---------- Apple Music: player oficial da Apple na tela da música ----------
// Link de uma música (ou álbum) do Apple Music → endereço do player. Qualquer outra coisa → ''.
function appleEmbed(link) {
  const m = String(link).trim().match(/^https:\/\/(?:embed\.|geo\.)?music\.apple\.com(\/[a-z]{2}\/(?:album|song)\/[^\s"'<>]+)$/i);
  return m ? 'https://embed.music.apple.com' + m[1] : '';
}
function applePlayer(song) {
  const src = appleEmbed(song.url);
  if (!src) return null;
  return h('div', { class: 'am-player' }, h('iframe', { src, title: 'Apple Music', loading: 'lazy', allow: 'autoplay *; encrypted-media *; clipboard-write',
    sandbox: 'allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation' }));
}
// Busca pública da Apple (não precisa de chave). Usa JSONP para funcionar em qualquer navegador.
function appleSearch(term) {
  return new Promise((resolve, reject) => {
    const name = 'apple' + uid(), script = h('script');
    const end = () => { clearTimeout(timer); delete window[name]; script.remove(); };
    const timer = setTimeout(() => { end(); reject(new Error('tempo esgotado')); }, 10000);
    window[name] = data => { end(); resolve(data.results || []); };
    script.onerror = () => { end(); reject(new Error('sem conexão')); };
    script.src = `https://itunes.apple.com/search?country=BR&media=music&entity=song&limit=8&term=${encodeURIComponent(term)}&callback=${name}`;
    document.head.append(script);
  });
}
function applePicker(current, name, author) {
  let song = current || null;
  const chosen = h('div', { class: 'yt-chosen' }), results = h('div', { class: 'yt-results' });
  const q = h('input', { type: 'search', placeholder: 'Nome da música e do ministério', enterkeyhint: 'search' });
  const link = h('input', { type: 'url', placeholder: 'ou cole aqui o link do Apple Music' });
  const show = () => chosen.replaceChildren(...(song ? [h('span', {}, '🍎 ' + song.titulo), h('button', { type: 'button', onclick: () => { song = null; show(); } }, 'Tirar')] : []));
  const pick = next => { song = next; results.replaceChildren(); link.value = ''; show(); };
  const search = async () => {
    const only = name.value.replace(/^\d+\.\s*/, '').trim();
    const term = q.value.trim() || `${only} ${author.value}`.trim();
    if (!term) return toast('Escreva o nome da música.');
    q.value = term;
    results.replaceChildren(h('p', { class: 'mute' }, 'Procurando…'));
    try {
      let found = (await appleSearch(term)).filter(r => appleEmbed(r.trackViewUrl));
      if (!found.length && only && term !== only) found = (await appleSearch(only)).filter(r => appleEmbed(r.trackViewUrl));
      results.replaceChildren(...(found.length ? found.map(r => h('button', { type: 'button', onclick: () => pick({ url: r.trackViewUrl, titulo: `${r.trackName} · ${r.artistName}` }) },
        h('b', {}, r.trackName), h('small', {}, r.artistName))) : [h('p', { class: 'mute' }, 'Não achei. Tente outro nome ou cole o link.')]));
    } catch (e) { console.error(e); results.replaceChildren(h('p', { class: 'mute' }, 'Não consegui pesquisar agora. Cole o link da música.')); }
  };
  q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); search(); } };
  link.onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
  link.oninput = () => { if (appleEmbed(link.value)) pick({ url: link.value.trim(), titulo: name.value.trim() || 'Música do Apple Music' }); };
  show();
  return { el: h('div', { class: 'web-box' }, chosen, h('div', { class: 'row nowrap' }, q, h('button', { type: 'button', onclick: search }, 'Buscar')), results, link), value: () => song, search };
}

// Na tela da música: o player, ou o botão para escolher a música no Apple Music.
function appleArea(c, video, reopen) {
  if (c.apple && applePlayer(c.apple)) return applePlayer(c.apple);
  const add = h('button', { class: 'am-add', onclick: () => appleDialog(c, reopen) }, '🍎 Ouvir no Apple Music');
  return video ? video.el : add;
}
function appleDialog(c, reopen) {
  const picker = applePicker(null, { value: c.nome }, { value: c.autor || '' });
  const d = h('dialog', { class: 'song-dialog song-form' });
  const done = async () => {
    const song = picker.value();
    if (!song) return toast('Toque em uma das músicas da lista.');
    c.apple = song; await DB.put('cifras', c); d.close(); reopen();
  };
  // escolher na lista já salva
  // (na captura, antes de a lista ser limpa)
  picker.el.addEventListener('click', e => { if (e.target.closest('.yt-results button')) setTimeout(done); }, true);
  d.append(h('h2', {}, 'Apple Music'), picker.el, h('div', { class: 'row' },
    h('button', { class: 'go', onclick: done }, 'Salvar'), h('button', { onclick: () => d.close() }, 'Cancelar')));
  d.onclose = () => d.remove();
  document.body.append(d);
  d.showModal();
  picker.search();
}
