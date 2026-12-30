'use strict';
// ---------- Buscar cifra na web e música no YouTube ----------
const openWeb = url => window.open(url, '_blank', 'noopener');

// Os sites de cifra não deixam outro app ler as páginas: a busca abre o site e a cifra copiada entra aqui.
function webSheet(area, name, author) {
  const q = h('input', { type: 'search', placeholder: 'Nome da música e do ministério', enterkeyhint: 'search' });
  const words = () => q.value.trim() || `${name.value} ${author.value}`.trim();
  const search = prefix => () => {
    if (!words()) return toast('Escreva o nome da música.');
    openWeb('https://www.google.com/search?q=' + encodeURIComponent(`${prefix} ${words()}`));
  };
  q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); search('cifra')(); } };
  const paste = async () => {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch { return toast('Toque no quadro da cifra, segure e escolha Colar.'); }
    text = cleanSheet(text);
    if (!text) return toast('Não há nada copiado.');
    if (area.value.trim() && !confirm('Trocar a cifra que está no quadro pela que você copiou?')) return;
    area.value = text;
    if (!name.value.trim() && q.value.trim()) name.value = fixName(q.value.trim());
    toast('Cifra importada! Confira no quadro e toque em Salvar.');
    area.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  return h('div', { class: 'web-box' }, q,
    h('div', { class: 'row' },
      h('button', { type: 'button', onclick: search('site:cifraclub.com.br') }, '🔍 Cifra Club'),
      h('button', { type: 'button', onclick: search('cifra') }, '🔍 Todos os sites')),
    h('small', {}, 'Abra a cifra, selecione o texto, toque em Copiar, volte aqui e toque no botão abaixo.'),
    h('button', { type: 'button', class: 'option', onclick: paste }, '📋 Importar a cifra copiada'));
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
