'use strict';
pdfjsLib.GlobalWorkerOptions.workerSrc = 'embutido'; // o worker já vai dentro do arquivo

const chordsOf = text => parseSheet(text || '').flatMap(b => (b.chords || []).filter(c => c.chord).map(c => bare(c.text)));
const isPdf = f => f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''));

// Cadastro da música: nome e, dentro dele, vídeo do YouTube, foto, PDF e cifra escrita (um ou mais).
// Serve para música nova (c = {}), para editar uma cifra e para uma música que só tem o áudio (song).
// Várias fotos viram um PDF só (uma página por foto), que a tela da cifra já sabe mostrar.
async function photosToPdf(files) {
  const pages = [];
  for (const file of files) {
    let canvas = file;
    if (!(file instanceof HTMLCanvasElement)) {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      await img.decode();
      const k = Math.min(1, 1600 / img.naturalWidth);
      canvas = h('canvas', { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
    }
    const jpeg = await new Promise(ok => canvas.toBlob(ok, 'image/jpeg', 0.85));
    pages.push({ jpeg, w: canvas.width, h: canvas.height });
  }
  // PDF mínimo: catálogo, lista de páginas e, por foto, página + desenho + imagem
  const parts = [], offsets = [];
  let size = 0;
  const add = x => { const blob = new Blob([x]); parts.push(blob); size += blob.size; };
  const object = (id, ...body) => { offsets[id] = size; add(`${id} 0 obj\n`); body.forEach(add); add('\nendobj\n'); };
  add('%PDF-1.4\n');
  object(1, '<</Type/Catalog/Pages 2 0 R>>');
  object(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`);
  pages.forEach(({ jpeg, w, h: height }, i) => {
    const id = 3 + i * 3, draw = `q ${w} 0 0 ${height} 0 0 cm /F Do Q`;
    object(id, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${height}]/Contents ${id + 1} 0 R/Resources<</XObject<</F ${id + 2} 0 R>>>>>>`);
    object(id + 1, `<</Length ${draw.length}>>\nstream\n${draw}\nendstream`);
    object(id + 2, `<</Type/XObject/Subtype/Image/Width ${w}/Height ${height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.size}>>\nstream\n`, jpeg, '\nendstream');
  });
  const table = size;
  add(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${offsets.length}/Root 1 0 R>>\nstartxref\n${table}\n%%EOF`);
  return new File(parts, 'fotos.pdf', { type: 'application/pdf' });
}

function editCifra(c, removeAsk, song, preset) {
  return new Promise(resolve => {
    let result = null;
    const d = h('dialog', { class: 'song-dialog song-form' });
    const part = (label, control) => h('div', { class: 'field' }, label, control);
    const name = h('input', { type: 'text', value: c.nome || song?.nome || '', placeholder: 'Nome da música', autocapitalize: 'sentences' });
    const picked = {};
    const author = h('input', { type: 'text', value: c.autor || song?.artista || '', placeholder: 'Ex.: Ministério Zoe', autocapitalize: 'words' });
    // lista própria de autores já cadastrados (a sugestão nativa quase não aparece no iPhone)
    const suggestions = h('div', { class: 'authors', hidden: true });
    let known = [];
    const suggest = () => {
      const q = plainName(author.value);
      const found = known.filter(v => plainName(v).includes(q) && plainName(v) !== q);
      suggestions.replaceChildren(...found.map(v => h('button', { type: 'button', onclick: () => { author.value = v; suggestions.hidden = true; } }, v)));
      suggestions.hidden = !found.length;
    };
    author.autocomplete = 'off';
    author.onfocus = author.oninput = suggest;
    Promise.all([DB.all('cifras'), DB.all('musicas')]).then(([a, b]) => {
      const names = [...a.map(x => x.autor), ...b.map(x => x.artista)].map(v => (v || '').trim()).filter(Boolean);
      known = [...new Map(names.map(v => [plainName(v), v])).values()].sort((x, y) => x.localeCompare(y, 'pt-BR'));
      if (document.activeElement === author) suggest();
    });
    const option = (key, icon, label, accept) => {
      const input = h('input', { type: 'file', accept, hidden: true });
      const text = h('span', {}, `${icon} ${label}`);
      const el = h('label', { class: 'btn option' }, text, input);
      input.onchange = () => {
        const file = input.files[0];
        if (!file) return;
        picked[key]?.reset();
        // foto e PDF são a mesma coisa (o arquivo da cifra): vale o último escolhido
        ['pdf', 'foto', 'partitura'].forEach(k => k !== key && picked[k]?.reset());
        picked[key] = { file, reset: () => { delete picked[key]; input.value = ''; text.textContent = `${icon} ${label}`; el.classList.remove('on'); } };
        text.textContent = `✅ ${file.name}`;
        el.classList.add('on');
        if (!name.value.trim()) name.value = fixName(file.name.replace(/\.[^.]+$/, ''));
      };
      return el;
    };
    const photos = () => {
      const label = has((c.file && !isPdf(c.file)) || c.fotos, c.fotos ? 'as fotos' : 'a foto') || 'Fotos (na ordem das páginas)';
      const input = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
      const text = h('span', {}, `📷 ${label}`);
      const button = h('label', { class: 'btn option' }, text, input);
      const list = h('div', { class: 'photo-list' });
      let files = [], urls = [];
      const draw = () => {
        urls.forEach(u => URL.revokeObjectURL(u));
        urls = files.map(f => URL.createObjectURL(f));
        list.replaceChildren(...files.map((f, i) => h('div', {}, h('img', { src: urls[i], alt: `Foto ${i + 1}` }), h('b', {}, String(i + 1)),
          h('button', { type: 'button', 'aria-label': `Tirar foto ${i + 1}`, onclick: () => { files.splice(i, 1); files.length ? draw() : reset(); } }, '✕'))));
        text.textContent = `✅ ${files.length === 1 ? '1 foto' : `${files.length} fotos`} · tocar para juntar mais`;
        button.classList.add('on');
      };
      const reset = () => { files = []; delete picked.foto; list.replaceChildren(); text.textContent = `📷 ${label}`; button.classList.remove('on'); };
      input.onchange = () => {
        if (!input.files.length) return;
        picked.pdf?.reset(); picked.partitura?.reset();
        files.push(...input.files);
        input.value = '';
        picked.foto = { files, reset };
        if (!name.value.trim()) name.value = fixName(files[0].name.replace(/\.[^.]+$/, ''));
        draw();
      };
      return h('div', {}, button, list);
    };
    // um botão só: ao tocar, mostra os tipos de arquivo
    const upload = () => {
      const menu = h('div', { class: 'upload-menu', hidden: true },
        option('pdf', '📄', has(isPdf(c.file) && !c.partitura && !c.fotos, 'o PDF') || 'Cifra em PDF', 'application/pdf,.pdf'),
        option('partitura', '🎼', has(c.partitura, 'a partitura') || 'Partitura em PDF', 'application/pdf,.pdf'),
        photos());
      const button = h('button', { type: 'button', class: 'option upload', 'aria-expanded': 'false', onclick: () => {
        menu.hidden = !menu.hidden;
        button.setAttribute('aria-expanded', String(!menu.hidden));
      } }, c.file ? '📎 Trocar arquivo' : '📎 Subir arquivo');
      return h('div', { class: 'field' }, button, menu);
    };
    const area = h('textarea', { class: 'mono', wrap: 'off', spellcheck: false, placeholder: 'G            D\nAqui vai a sua letra' });
    area.value = c.texto || '';
    const has = (flag, label) => (flag ? `Trocar ${label}` : null);
    const tom = h('input', { type: 'text', value: c.tom || song?.tom || '', placeholder: 'Vazio = o app sugere' });
    const bpm = h('input', { type: 'number', min: 20, value: c.bpm || song?.bpm || '' , placeholder: '80' });
    const tempos = h('select', {}, [['4', '4/4'], ['3', '3/4'], ['2', '2/4'], ['6', '6/8']].map(([v, t]) => h('option', { value: v }, t)));
    tempos.value = c.tempos || '4';
    const video = youtubePicker(c.youtube, name, author);
    const folder = h('select', {});
    const current = (c.id ? c.pasta : c.pasta || song?.pasta) || '';
    const folderOptions = names => {
      folder.replaceChildren(...['', ...new Set([...names, current].filter(Boolean))].map(n => h('option', { value: n }, n || 'Sem pasta')));
      folder.value = current;
    };
    folderOptions(savedFolders());
    Promise.all([DB.all('cifras'), DB.all('musicas')]).then(([a, b]) => folderOptions(allFolders([...a.map(cifra => ({ cifra })), ...b.map(song => ({ song }))])));
    const save = h('button', { class: 'go' }, 'Salvar');
    const form = h('form', { onsubmit: async e => {
      e.preventDefault();
      const nome = name.value.trim(), texto = area.value.replace(/\u00a0/g, ' ').replace(/\s+$/, ''), autor = author.value.trim();
      if (!nome) return toast('Dê um nome para a música.');
      let sheetFile = (picked.partitura || picked.pdf)?.file;
      const youtube = video.value();
      const hasSheet = !!(c.id || sheetFile || picked.foto || texto.trim() || youtube);
      if (!hasSheet && !song) return toast('Escolha uma foto, um PDF, um vídeo ou escreva a cifra.');
      save.disabled = true;
      const shots = picked.foto?.files;
      if (shots) {
        try { sheetFile = shots.length === 1 ? shots[0] : (toast('Juntando as fotos…'), await photosToPdf(shots)); }
        catch (err) { console.error(err); save.disabled = false; return toast('Não consegui abrir uma das fotos.'); }
      }
      let musicaId = c.musicaId || song?.id || '';
      if (song) await DB.put('musicas', { ...song, nome });
      const linked = musicaId && (await DB.get('musicas', musicaId));
      if (linked && (linked.artista || '') !== autor) await DB.put('musicas', { ...linked, artista: autor });
      if (!hasSheet) { result = { soAudio: true }; return d.close(); }
      let text = texto;
      // PDF novo sem mexer no texto: o app lê o PDF
      if (picked.pdf && (!texto.trim() || texto === (c.texto || '').replace(/\s+$/, ''))) {
        toast('Lendo a cifra…');
        try { text = await pdfToText(picked.pdf.file); } catch (err) { console.error(err); }
      }
      // fotos (ou PDF sem texto): o app lê e monta a cifra (ou a partitura), a não ser que você tenha escrito o texto
      let scan = null, images = shots && [...shots];
      const newPdf = (picked.pdf || picked.partitura)?.file;
      if (!images && newPdf) {
        try { if (!(await pdfToText(newPdf)).trim()) images = await pdfToImages(newPdf); }
        catch (err) { console.error(err); }
      }
      if (images && (!texto.trim() || texto === (c.texto || '').replace(/\s+$/, ''))) {
        try { const cancel = save.nextElementSibling;
          cancel.disabled = true;
          scan = await readPhotos(images, msg => (save.textContent = msg), !!shots).finally(() => { cancel.disabled = false; save.textContent = 'Salvar'; }); }
        catch (err) { console.error(err); toast('Não consegui ler as fotos. Guardei as imagens.'); }
        if (scan?.score) {
          try { sheetFile = await photosToPdf(scan.canvases); text = ''; }
          catch (err) { console.error(err); scan = null; }
        } else if (scan) {
          text = scan.text;
          if (!text.trim()) toast('Não achei texto nas fotos. Guardei as imagens.');
        }
      }
      result = { compassos: '64', ...c, id: c.id || uid(), nome, autor, texto: text, musicaId, tom: tom.value.trim() || (picked.pdf || shots || preset ? findKeyInText(text) : ''),
        bpm: bpm.value || '80', pasta: folder.value, tempos: tempos.value, bpmMusica: musicaId === (c.musicaId || '') ? c.bpmMusica : 0 };
      if (youtube) result.youtube = youtube; else delete result.youtube;
      if (sheetFile) {
        result.file = sheetFile;
        result.partitura = !!(picked.partitura || scan?.score);
        result.fotos = shots && !scan?.score && shots.length > 1 ? shots.length : 0;
        if (scan?.score) result.ocr = scan.words; else delete result.ocr;
        delete result.simbolos;
      }
      await DB.put('cifras', result);
      d.close();
    } },
      h('h2', {}, c.id || song ? 'Editar música' : 'Nova música'),
      h('label', { class: 'field' }, 'Nome da música', name),
      h('div', { class: 'field' }, 'Autor ou ministério', author, suggestions),
      h('label', { class: 'field' }, 'Pasta', folder),
      h('label', { class: 'field' }, 'Cifra (cole ou escreva: acordes na linha de cima da letra)', area),
      upload(),
      h('label', { class: 'field' }, 'BPM (velocidade)', bpm),
      part('Música no YouTube (toca só com internet)', video.el),
      h('label', { class: 'field' }, 'Tom original (ex.: G ou Am)', tom),
      h('label', { class: 'field' }, 'Compasso', tempos),
      h('div', { class: 'row actions-bar' }, save,
        h('button', { type: 'button', onclick: () => d.close() }, 'Cancelar'),
        removeAsk ? h('button', { type: 'button', class: 'danger', style: 'margin-left:auto', onclick: async () => {
          if (!confirm(removeAsk)) return;
          await removeEntry(c.id ? c : null, song);
          result = { apagar: true }; d.close();
        } }, 'Apagar') : null));
    d.append(form);
    d.onclose = () => { d.remove(); resolve(result); };
    document.body.append(d);
    d.showModal();
    // veio da pesquisa: já preenche e salva sozinho
    if (preset) {
      name.value = preset.nome; author.value = preset.autor;
      if (preset.text) area.value = preset.text;
      if (preset.file) picked[preset.key] = { file: preset.file, reset: () => delete picked[preset.key] };
      if (preset.photos) picked.foto = { files: preset.photos, reset: () => delete picked.foto };
      form.requestSubmit();
    }
  });
}

let closeViewer = () => {};

// Toque no ritmo: a partir do 3º toque devolve o BPM; uma pausa de 2 s recomeça.
function tapper(done) {
  let taps = [];
  return () => {
    const now = performance.now();
    if (taps.length && now - taps[taps.length - 1] > 2000) taps = [];
    taps = [...taps.slice(-5), now];
    if (taps.length >= 3) done(60000 * (taps.length - 1) / (now - taps[0]));
    return taps.length;
  };
}

// Linha de BPM sempre à vista: − / escrever / + e o botão de tap tempo.
function bpmRow(set, step, tap) {
  const input = h('input', { type: 'number', inputmode: 'numeric', min: 20, max: 300, 'aria-label': 'BPM',
    onfocus: () => input.select(), onchange: () => (+input.value ? set(+input.value) : null),
    onkeydown: e => { if (e.key === 'Enter') input.blur(); } });
  let timer = 0;
  const button = h('button', { class: 'tap', onclick: () => {
    wakeAudio();
    const n = tap();
    button.textContent = n < 3 ? `👆 Mais ${3 - n}…` : '👆 Tap tempo';
    clearTimeout(timer);
    timer = setTimeout(() => (button.textContent = '👆 Tap tempo'), 2000);
  } }, '👆 Tap tempo');
  const el = h('div', { class: 'bar bpm-row' },
    h('button', { title: 'Mais devagar', onclick: () => step(-1) }, '−'),
    h('label', {}, 'BPM', input),
    h('button', { title: 'Mais rápido', onclick: () => step(1) }, '+'),
    button);
  return { el, show: v => { if (document.activeElement !== input) input.value = v; } };
}

async function openViewer(c, opts = {}) {
  if (c.partitura) return openScore(c, opts);
  closeViewer();
  // cifras enviadas antes desta versão: lê o PDF na primeira abertura
  if (c.texto === undefined && isPdf(c.file)) {
    try { c.texto = await pdfToText(c.file); c.tom ||= findKeyInText(c.texto); await DB.put('cifras', c); }
    catch (e) { console.error(e); }
  }
  // com vídeo do YouTube, ele faz o papel da música (um áudio enviado antes continua guardado)
  // o vídeo começa fechado: sem ele, o ▶ só rola a cifra pelo BPM
  const video = c.youtube && opts.video ? ytPlayer(c.youtube.id) : null;
  const song = video ? { id: 'yt:' + c.youtube.id } : c.musicaId ? await DB.get('musicas', c.musicaId) : null;
  const audio = video || Player.audio;
  const loaded = () => !!video || Player.id === song.id;
  const load = () => { if (!video) Player.load(song); };
  let original = !c.texto?.trim(), shift = c.transp || 0, font = +localStorage.getItem('fonte') || 16;
  let beat = 0, rolling = false, last = 0, acc = 0, countIn = 0;
  let raf = 0, auto = 0, part = 0, timer = 0, touched = 0, lock = null, lines = [], current = null, url, closed = false;

  const pages = h('div', { id: 'pages' });
  const count = h('div', { id: 'count', hidden: true });
  const limit = v => Math.min(300, Math.max(20, Math.round(v)));
  const bpm = () => limit(+c.bpm || 80);
  const tempos = () => +c.tempos || 4;
  const beats = () => (+c.compassos || 64) * tempos();
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const duration = () => (song ? audio.duration || 0 : beats() * 60 / bpm());
  const time = () => (song ? (loaded() ? audio.currentTime : 0) : beat * 60 / bpm());
  const save = () => DB.put('cifras', c);
  // com música: a velocidade dela acompanha o BPM escolhido (o tom não muda)
  const applyRate = () => {
    if (song) audio.playbackRate = c.bpmMusica ? Math.min(2, Math.max(0.5, bpm() / c.bpmMusica)) : 1;
  };
  const setBpm = v => {
    if (!v) return;
    c.bpm = String(limit(v));
    if (song && c.bpmMusica) c.bpm = String(limit(Math.min(c.bpmMusica * 2, Math.max(c.bpmMusica * 0.5, +c.bpm))));
    save(); applyRate(); refreshTools(); update();
    if (openPanel === 'metro') renderPanel();
  };
  const key = () => c.tom || guessKey(chordsOf(c.texto));
  const shifted = k => (k ? transposeChord(k, shift) : '');

  // ----- desenhar a cifra -----
  const chordButton = tok => (tok.chord
    ? h('button', { class: 'chord', onclick: e => { e.stopPropagation(); showChord(transposeChord(tok.text, shift)); } }, transposeChord(tok.text, shift))
    : h('span', { class: 'chord filler' }, tok.text));

  async function draw() {
    lines = []; current = null;
    pages.classList.toggle('sheet', !original);
    pages.style.fontSize = font + 'px';
    if (original) return drawOriginal();
    const nodes = parseSheet(c.texto).map(b => {
      const at = el => { el.block = b; return el; };
      if (b.type === 'gap') return at(h('div', { class: 'gap' }));
      if (b.type === 'label') return at(h('div', { class: 'label' }, b.text));
      if (b.type === 'tab') return at(h('pre', {}, b.text));
      const el = h('div', { class: 'ln' });
      if (b.type === 'chords') el.append(...b.chords.map(chordButton));
      else {
        const withChords = b.chords.length > 0;
        el.append(...splitLine(b.lyric, b.chords).map(word => h('span', { class: 'word' }, word.map(p =>
          h('span', { class: 'seg' }, withChords ? (p.chord ? chordButton(p.chord) : h('span', { class: 'chord hole' }, '\u200b')) : null,
            h('span', { class: 'lyr' }, p.text))))));
      }
      lines.push(el);
      return at(el);
    });
    pages.replaceChildren(...nodes);
    locate();
  }

  // ----- tablatura de solo: segurar o dedo na cifra -----
  async function writeText(rows) {
    const y = pages.scrollTop;
    c.texto = rows.join('\n');
    await save(); await draw();
    touched = Date.now(); pages.scrollTop = y;
  }
  function holdMenu(el) {
    if (original || NUVEM.convidado() || document.querySelector('dialog')) return;
    stopRoll();
    if (song && loaded()) audio.pause();
    const block = el?.block, rows = c.texto.replace(/\r/g, '').split('\n');
    const d = h('dialog', { class: 'song-dialog solo-menu' });
    d.onclose = () => d.remove();
    const item = (label, fn) => h('button', { onclick: () => { d.close(); fn(); } }, label);
    // põe a tablatura entre as linhas, separada por uma linha em branco
    const insert = at => tabEditor(null, tab => {
      const next = [...rows];
      next.splice(at, 0, ...(at > 0 && next[at - 1].trim() ? [''] : []), ...tab, ...(next[at]?.trim() ? [''] : []));
      return writeText(next);
    });
    const items = [];
    if (block?.type === 'tab') {
      const count = block.to - block.from + 1, cols = count === 6 && soloCols(rows.slice(block.from, block.to + 1));
      if (cols) items.push(item('✏️ Editar esta tablatura', () => tabEditor(cols, tab => { const next = [...rows]; next.splice(block.from, count, ...tab); return writeText(next); })));
      items.push(item('🗑 Apagar esta tablatura', () => { if (confirm('Apagar esta tablatura?')) { const next = [...rows]; next.splice(block.from, count);
        if (block.from && !next[block.from - 1].trim() && !next[block.from]?.trim()) next.splice(block.from, 1); // não deixa linha em branco sobrando
        writeText(next); } }));
    }
    items.push(item('🎸 Inserir tablatura aqui embaixo', () => insert(block ? block.to + 1 : rows.length)));
    if (block) items.push(item('Inserir tablatura aqui em cima', () => insert(block.from)));
    d.append(...items, item('Cancelar', () => {}));
    document.body.append(d);
    d.showModal();
  }
  function watchHold() {
    let timer = 0, x = 0, y = 0, held = false;
    const cancel = () => { clearTimeout(timer); timer = 0; };
    const blockAt = target => { let el = target; while (el && el.parentNode !== pages) el = el.parentNode; return el; };
    pages.addEventListener('pointerdown', e => {
      held = false; cancel(); x = e.clientX; y = e.clientY;
      const el = blockAt(e.target);
      timer = setTimeout(() => { held = true; holdMenu(el); }, 550);
    });
    pages.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - x, e.clientY - y) > 10) cancel(); });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'scroll']) pages.addEventListener(type, cancel);
    pages.addEventListener('contextmenu', e => { if (original) return; e.preventDefault(); cancel(); holdMenu(blockAt(e.target)); });
    // depois de segurar, soltar o dedo não abre o acorde
    pages.addEventListener('click', e => { if (held) { e.stopPropagation(); held = false; } }, true);
  }

  async function drawOriginal() {
    if (!c.file) return pages.replaceChildren(h('p', {}, c.texto?.trim() ? 'Esta cifra foi colada, não tem arquivo original.' : 'Ainda sem cifra. Toque em ⚙ Ajustes > Editar para pôr a cifra.'));
    const note = !c.texto?.trim() && !c.fotos && h('p', { class: 'mute' }, 'Não achei texto para montar a cifra (foto, PDF escaneado ou partitura). Mostro o original; em ⚙ Ajustes > Editar você pode colar a cifra.');
    if (c.file.type.startsWith('image/')) {
      url ||= URL.createObjectURL(c.file);
      return pages.replaceChildren(...[note, h('img', { src: url, alt: c.nome })].filter(Boolean));
    }
    pages.replaceChildren(h('p', { class: 'mute' }, 'Abrindo…'));
    try {
      const pdf = await pdfjsLib.getDocument({ data: await c.file.arrayBuffer(), isEvalSupported: false }).promise;
      const canvases = [];
      for (let n = 1; n <= pdf.numPages && !closed && original; n++) {
        const page = await pdf.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: Math.min(2.5, Math.min(1600, Math.max(900, screen.width * devicePixelRatio)) / base.width) });
        const canvas = h('canvas', { width: vp.width, height: vp.height });
        await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
        canvases.push(canvas);
      }
      if (original) pages.replaceChildren(...[note, ...canvases].filter(Boolean));
    } catch (e) {
      console.error(e);
      pages.replaceChildren(h('p', {}, 'Não consegui abrir esse arquivo. Veja se o PDF não está protegido por senha.'));
    }
  }

  // ----- rolagem -----
  // Devolve a linha em que a rolagem está e quanto dela já passou (0 a 1).
  function position(t) {
    const dur = duration();
    if (!lines.length || !dur) return null;
    const x = Math.min(0.9999, t / dur) * lines.length;
    return { i: Math.floor(x), part: x % 1 };
  }
  function locate() {
    const t = time(), p = t > 0 ? position(t) : null;
    current = p ? lines[p.i] : null;
    part = p ? p.part : 0;
  }

  const readLine = () => pages.clientHeight * 0.35;
  const top = el => el.offsetTop - pages.offsetTop;
  function follow() {
    if (Date.now() - touched < 3000) return;
    let y;
    if (original) y = duration() ? time() / duration() * pages.scrollHeight : 0;
    else if (current) y = top(current) + part * current.offsetHeight;
    else return;
    auto = Math.max(0, y - readLine());
    pages.scrollTop = auto;
  }
  // Se a pessoa rolar com o dedo: com música, espera 3 s; sem música, continua dali.
  const resync = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!song) {
        const y = pages.scrollTop + readLine();
        let frac = y / pages.scrollHeight;
        if (!original && lines.length) frac = Math.max(0, lines.findLastIndex(l => top(l) <= y)) / lines.length;
        beat = pages.scrollTop <= 0 ? 0 : Math.min(beats(), frac * beats());
        touched = 0; update();
      }
    }, 300);
  };
  const userScroll = () => { touched = Date.now(); resync(); };
  pages.addEventListener('wheel', userScroll, { passive: true });
  pages.addEventListener('touchmove', userScroll, { passive: true });
  pages.addEventListener('scroll', () => { if (touched && Math.abs(pages.scrollTop - auto) > 3) resync(); }, { passive: true });

  // ----- controles -----
  const playBtn = h('button', { class: 'primary' });
  const info = h('span', { class: 'mute' });
  const seek = h('input', { type: 'range', min: 0, max: 1000, value: 0, class: 'seek', oninput: () => {
    const t = seek.value / 1000 * duration();
    if (song) audio.currentTime = t || 0; else beat = t * bpm() / 60;
    touched = 0; update(); follow();
  } });
  const playing = () => (song ? loaded() && !audio.paused : rolling);
  function update() {
    playBtn.textContent = playing() ? '⏸' : '▶';
    info.textContent = `${fmt(time())} / ${fmt(duration())}`;
    if (document.activeElement !== seek) seek.value = duration() ? time() / duration() * 1000 : 0;
    locate();
  }

  const stopRoll = () => { rolling = false; countIn = 0; count.hidden = true; };
  let metro = false;
  const dots = h('div', { class: 'dots' });
  const flash = i => [...dots.children].forEach((d, k) => d.classList.toggle('lit', k === i));
  const startMetro = () => Metro.start(bpm, tempos, i => flash(i));
  const setMetro = on => {
    metro = on;
    if (on) startMetro(); else { Metro.stop(); flash(-1); }
    refreshTools();
    if (openPanel === 'metro') renderPanel();
  };
  const frame = now => {
    const delta = Math.min(0.1, (now - last) / 1000) * bpm() / 60;
    last = now;
    const before = Math.floor(acc);
    acc += delta;
    const tick = Math.floor(acc) !== before;
    if (rolling) {
      if (countIn > 0) {
        if (tick) { countIn--; if (countIn) { Metro.sound(1); count.textContent = countIn; } else { count.hidden = true; if (metro) startMetro(); } }
      } else {
        beat = Math.min(beats(), beat + delta);
        if (beat >= beats()) stopRoll();
      }
    }
    update();
    if (playing() && !countIn) follow();
    raf = requestAnimationFrame(frame);
  };

  const toggle = () => {
    touched = 0;
    if (song) {
      load();
      applyRate();
      if (audio.paused) { audio.play().catch(() => toast('Não consegui tocar esse arquivo.')); if (metro) startMetro(); }
      else audio.pause();
      return;
    }
    if (rolling) { stopRoll(); if (metro) startMetro(); return; }
    if (beat >= beats()) beat = 0;
    Metro.stop(); // volta junto com a música, depois da contagem
    rolling = true; acc = 0; countIn = tempos(); last = performance.now();
    count.textContent = countIn; count.hidden = false; Metro.sound(2);
  };
  playBtn.onclick = () => { wakeAudio(); toggle(); };

  // ----- painéis -----
  const panel = h('div', { class: 'panel', hidden: true });
  let openPanel = '';
  const togglePanel = name => { openPanel = openPanel === name ? '' : name; renderPanel(); };
  const step = (label, fn) => h('button', { onclick: fn }, label);

  async function renderPanel() {
    panel.hidden = !openPanel;
    panel.classList.toggle('tall', openPanel === 'metro');
    if (openPanel === 'metro') controls.before(panel); else pages.before(panel);
    if (openPanel === 'ajustes') {
      const songs = (await DB.all('musicas')).sort(byName);
      const link = async id => { c.musicaId = id; c.bpmMusica = 0; await save(); Player.stop(); openViewer(c); };
      const sel = h('select', { onchange: () => link(sel.value) }, h('option', { value: '' }, 'Nenhuma música'), songs.map(s => h('option', { value: s.id }, s.nome)));
      sel.value = c.musicaId || '';
      panel.replaceChildren(...[
        shift && song ? h('p', { class: 'mute' }, 'A música continua no tom original; só a cifra mudou.') : null,
        c.youtube || !songs.length ? null : h('div', { class: 'row' }, 'Áudio guardado', sel),
        song ? null : h('label', { class: 'row' }, 'Compassos da música (para a rolagem)',
          h('input', { type: 'number', min: 1, value: +c.compassos || 64, onchange: e => { c.compassos = String(Math.max(1, +e.target.value || 64)); save(); update(); } })),
        h('div', { class: 'row' },
          c.file ? step(original ? 'Ver cifra' : 'Ver original', () => {
            if (original && !c.texto?.trim()) return toast('Não há cifra em texto. Toque em Editar para colar.');
            original = !original; draw(); renderPanel();
          }) : null,
          step('Editar', async () => { const next = await editCifra(c); if (next) openViewer(next); })),
        c.texto?.trim() ? h('div', { class: 'row' }, step('📄 Baixar PDF para imprimir', () => sharePdf(c, shift, shifted(key())))) : null,
      ].filter(Boolean));
    }
    if (openPanel === 'improviso') renderImpro();
    if (openPanel === 'metro') renderMetro();
  }

  const tapTempo = tapper(value => {
    // com música, tocar no ritmo ensina ao app o andamento dela
    if (song) { c.bpmMusica = limit(value / audio.playbackRate); c.bpm = String(c.bpmMusica); save(); applyRate(); refreshTools(); if (openPanel === 'metro') renderPanel(); }
    else setBpm(value);
    if (metro) startMetro(); // o primeiro tempo cai junto com o toque
  });

  function renderMetro() {
    const cfg = Metro.cfg, total = tempos();
    const apply = () => { Metro.save(); renderPanel(); };
    const option = (label, on, fn) => h('button', { class: on ? 'on' : '', onclick: fn }, label);
    const levels = Metro.levels(total);
    const preset = list => () => { cfg.niveis = list; apply(); };
    const same = list => list.join() === levels.join();
    const presets = [['Contínuo', Array(total).fill(1)], ['Marca o 1º', Array.from({ length: total }, (_, i) => (i ? 1 : 2))]];
    if (total === 4) presets.push(['Só 2 e 4', [0, 1, 0, 1]]);
    if (total === 6) presets.push(['Marca 1 e 4', [2, 1, 1, 2, 1, 1]]);
    dots.replaceChildren(...levels.map((level, i) => h('button', { class: 'beat n' + level, title: 'Toque para mudar', onclick: () => {
      const next = [...levels]; next[i] = (next[i] + 2) % 3; cfg.niveis = next; apply();
    } }, String(i + 1))));
    const slider = h('input', { type: 'range', min: 40, max: 220, value: bpm(), class: 'seek', oninput: e => { number.value = e.target.value; }, onchange: e => setBpm(+e.target.value) });
    const number = h('input', { type: 'number', min: 20, max: 300, value: bpm(), onchange: e => setBpm(+e.target.value) });
    const sound = h('select', { onchange: e => { cfg.som = e.target.value; Metro.save(); wakeAudio(); Metro.sound(2); } }, Object.entries(SONS).map(([v, t]) => h('option', { value: v }, t)));
    sound.value = cfg.som;
    const bar = h('select', { onchange: e => { c.tempos = e.target.value; save(); renderPanel(); } },
      [['2', '2/4'], ['3', '3/4'], ['4', '4/4'], ['6', '6/8']].map(([v, t]) => h('option', { value: v }, t)));
    bar.value = String(total);
    panel.replaceChildren(...[
      h('div', { class: 'row' }, step(metro ? '⏹ Desligar metrônomo' : '▶ Ligar metrônomo', () => { wakeAudio(); setMetro(!metro); }), step('👆 Toque no ritmo', tapTempo)),
      h('div', { class: 'row nowrap' }, 'BPM', slider, number),
      song ? h('p', { class: 'mute' }, c.bpmMusica ? `A música tem ${c.bpmMusica} BPM (estimado). Você está a ${Math.round(audio.playbackRate * 100)}% da velocidade.` : video ? 'Use "Toque no ritmo" junto com o vídeo para o app saber o BPM dele.' : 'Descobrindo o BPM da música… Se não conseguir, use "Toque no ritmo".') : null,
      song && c.bpmMusica ? h('div', { class: 'row' },
        step('Velocidade original', () => setBpm(c.bpmMusica)),
        step('BPM errado: é o dobro', () => { c.bpmMusica = limit(c.bpmMusica * 2); setBpm(c.bpmMusica); }),
        step('é a metade', () => { c.bpmMusica = limit(c.bpmMusica / 2); setBpm(c.bpmMusica); })) : null,
      h('p', { class: 'mute' }, 'Tempos do compasso: toque num número para deixar forte, normal ou mudo.'),
      dots,
      h('div', { class: 'row' }, presets.map(([name, list]) => option(name, same(list), preset(list)))),
      h('div', { class: 'row' }, 'Divisão', [[1, '♩ 1'], [2, '♫ 2'], [3, '3'], [4, '4']].map(([v, t]) => option(t, cfg.sub === v, () => { cfg.sub = v; apply(); }))),
      h('div', { class: 'row' }, 'Som', sound, 'Compasso', bar),
      h('div', { class: 'row nowrap' }, 'Volume', h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: cfg.vol, class: 'seek', onchange: e => { cfg.vol = +e.target.value; Metro.save(); wakeAudio(); Metro.sound(2); } })),
    ].filter(Boolean));
  }

  // ----- botões de tom, BPM e metrônomo, sempre à mão -----
  const keyBtn = h('button', { class: 'value', title: 'Voltar ao tom original', onclick: () => changeKey(-shift) });
  const tempo = bpmRow(setBpm, d => setBpm(bpm() + d), tapTempo);
  const metroBtn = h('button', { class: 'named', title: 'Ligar ou desligar o metrônomo', onclick: () => { wakeAudio(); setMetro(!metro); } }, h('span', {}, '⏱'), h('small', {}, 'Ligar'));
  const changeKey = d => {
    shift = (shift + d) % 12; c.transp = shift; save(); refreshTools(); draw();
    if (openPanel) renderPanel();
  };
  function refreshTools() {
    keyBtn.replaceChildren(h('small', {}, 'TOM'), shifted(key()) || (shift > 0 ? '+' + shift : String(shift)));
    tempo.show(bpm());
    metroBtn.classList.toggle('on', metro);
    metroBtn.lastChild.textContent = metro ? 'Parar' : 'Ligar';
  }
  // tamanho da cifra (acordes e letra juntos)
  const changeFont = d => { font = Math.min(32, Math.max(11, font + d)); localStorage.setItem('fonte', font); pages.style.fontSize = font + 'px'; };
  const fontGroup = h('div', { class: 'group' }, h('button', { title: 'Diminuir a cifra', onclick: () => changeFont(-2) }, 'A−'), h('button', { title: 'Aumentar a cifra', onclick: () => changeFont(2) }, 'A+'));
  const tools = h('div', { class: 'bar tools' },
    h('div', { class: 'group' }, h('button', { title: 'Meio tom abaixo', onclick: () => changeKey(-1) }, '−'), keyBtn, h('button', { title: 'Meio tom acima', onclick: () => changeKey(1) }, '+')),
    fontGroup, metroBtn,
    h('button', { class: 'named', title: 'Opções do metrônomo', onclick: () => togglePanel('metro') }, h('span', {}, '☰'), h('small', {}, 'Cliques')));

  let chosen = 0;
  function renderImpro() {
    const k = shifted(key());
    const keys = [...MIX, ...MIX.map(n => n + 'm')];
    const sel = h('select', { onchange: () => { c.tom = transposeChord(sel.value, -shift); save(); chosen = 0; renderImpro(); } },
      h('option', { value: '' }, 'Escolha o tom'), keys.map(n => h('option', { value: n }, n)));
    const norm = k && MIX[pitch(k.replace(/m$/, ''))] + (k.endsWith('m') ? 'm' : '');
    sel.value = norm || '';
    const out = [h('div', { class: 'row' }, h('b', {}, 'Tom para improvisar'), sel,
      h('span', { class: 'mute' }, c.tom ? '' : k ? '(sugerido pelos acordes)' : ''))];
    if (k) {
      const ideas = scaleIdeas(k, chordsOf(c.texto).map(x => transposeChord(x, shift)));
      const [root, shape, why] = ideas[Math.min(chosen, ideas.length - 1)];
      out.push(h('div', { class: 'row' }, ideas.map(([r, s], i) => h('button', { class: i === chosen ? 'on' : '', onclick: () => { chosen = i; renderImpro(); } }, `${r} ${s}`))),
        h('p', {}, why), ...fretboard(root, shape));
    }
    const rhythm = rhythmIdeas(bpm(), tempos());
    out.push(h('h3', {}, 'Ritmo'), h('p', {}, h('b', {}, rhythm[0])), h('p', {}, rhythm[1]), h('pre', {}, rhythm[2]));
    panel.replaceChildren(...out);
  }

  const onKey = e => {
    if (document.querySelector('dialog')) return;
    if (e.code === 'Space' && !/INPUT|BUTTON|SELECT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); toggle(); }
    if (e.code === 'Escape') closeViewer();
  };

  const controls = h('div', { class: 'bar controls' }, playBtn,
    h('button', { onclick: () => { stopRoll(); beat = 0; if (song && loaded()) audio.currentTime = 0; pages.scrollTop = 0; touched = 0; update(); } }, '⏮'),
    seek, info);
  const viewer = h('div', { id: 'viewer' },
    h('div', { class: 'bar' },
      h('button', { onclick: () => closeViewer() }, '←'),
      h('b', { class: 'title' }, c.nome),
      h('button', { onclick: () => togglePanel('improviso') }, '🎸 Improvisar'),
      h('button', { onclick: () => togglePanel('ajustes') }, '⚙ Ajustes')),
    panel, videoArea(c, video, open => openViewer(c, { video: open, scroll: pages.scrollTop })), pages,
    controls,
    tempo.el,
    tools,
    count);
  document.body.append(viewer);
  document.body.classList.add('viewing');
  document.addEventListener('keydown', onKey);
  if (video) { video.mount(); video.play(); }
  if (song) { load(); applyRate(); }
  refreshTools();

  closeViewer = () => {
    closed = true; stopRoll(); Metro.stop(); cancelAnimationFrame(raf); viewer.remove();
    document.body.classList.remove('viewing');
    document.removeEventListener('keydown', onKey);
    if (video) video.destroy();
    else if (song && Player.id === song.id) { audio.pause(); audio.playbackRate = +Player.speed.value; }
    lock?.release().catch(() => {});
    if (url) URL.revokeObjectURL(url);
    closeViewer = () => {};
    if (window.current === 'repertorio') TABS.repertorio.render($('#tab-repertorio'));
  };

  watchHold();
  await draw();
  if (closed) return;
  pages.scrollTop = opts.scroll || 0;
  // descobre sozinho o andamento da música vinculada
  if (song && !video && !c.bpmMusica) {
    detectBpm(song.file).then(found => {
      if (closed || !found || c.bpmMusica) return;
      c.bpmMusica = found; c.bpm = String(found); save(); applyRate(); refreshTools();
      if (openPanel === 'metro') renderPanel();
    }).catch(e => console.error(e));
  }
  last = performance.now();
  raf = requestAnimationFrame(frame);
  try { lock = await navigator.wakeLock?.request('screen'); } catch { /* a tela pode apagar */ }
}

// ---------- Editor de tablatura: toque na corda e digite a casa ----------
const SOLO_STRINGS = ['e', 'B', 'G', 'D', 'A', 'E'];
// 6 linhas de texto → colunas (cada coluna tem o que se toca em cada corda)
function soloCols(rows) {
  if (rows.length !== 6 || !rows.every(r => r.includes('|'))) return null;
  const body = rows.map(r => r.slice(r.indexOf('|') + 1).replace(/\|\s*$/, '').trimEnd());
  const width = Math.max(...body.map(r => r.length)), cols = [];
  const used = i => body.some(r => i < r.length && r[i] !== '-' && r[i] !== ' ');
  for (let i = 0; i < width; i++) {
    if (!used(i)) continue;
    let j = i;
    while (j < width && used(j)) j++;
    cols.push(body.map(r => r.slice(i, j).replace(/[- ]/g, '')));
    i = j;
  }
  return cols;
}
function soloRows(cols) {
  const widths = cols.map(col => Math.max(1, ...col.map(v => v.length)));
  return SOLO_STRINGS.map((name, s) => `${name}|--${cols.map((col, i) => col[s].padEnd(widths[i], '-')).join('--')}--|`);
}
function tabEditor(cols, save) {
  cols = cols?.length ? cols.map(col => [...col]) : [];
  let row = 0, at = 0;
  const empty = () => ['', '', '', '', '', ''];
  const grid = h('div', { class: 'solo-grid' });
  const draw = () => {
    while (cols.length < Math.max(8, at + 2)) cols.push(empty());
    grid.replaceChildren(
      h('div', { class: 'solo-col' }, SOLO_STRINGS.map(n => h('b', {}, n))),
      ...cols.map((col, i) => h('div', { class: 'solo-col' }, col.map((v, s) =>
        h('button', { type: 'button', class: i === at && s === row ? 'on' : '', onclick: () => { row = s; at = i; draw(); } }, v || '–')))));
    grid.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  const type = ch => {
    const v = cols[at][row];
    if (ch === '|') cols[at] = cols[at].map(() => '|');
    else if (v.length < 6) cols[at][row] = (v === '|' ? '' : v) + ch;
    draw();
  };
  const key = (label, fn) => h('button', { type: 'button', onclick: fn }, label);
  const erase = () => {
    if (cols[at][row] === '|') cols[at] = empty();
    else if (cols[at][row]) cols[at][row] = cols[at][row].slice(0, -1);
    else if (at) at--;
    draw();
  };
  const d = h('dialog', { class: 'song-dialog song-form' });
  d.onclose = () => d.remove();
  d.append(h('h2', {}, 'Tablatura do solo'),
    h('p', { class: 'mute' }, 'Toque na corda e digite a casa. "Próxima" passa para a nota seguinte.'),
    grid,
    h('div', { class: 'solo-keys' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map(n => key(n, () => type(n))),
      ['h', 'p', '/', '\\', 'b', 'r', '~', 'x', '|'].map(n => key(n, () => type(n))), key('⌫', erase)),
    h('div', { class: 'row' }, key('◀ Anterior', () => { at = Math.max(0, at - 1); draw(); }), key('Próxima ▶', () => { at++; draw(); })),
    h('div', { class: 'row' }, h('button', { class: 'go', type: 'button', onclick: async () => {
      const used = cols.filter(col => col.some(Boolean));
      if (!used.length) return toast('Digite pelo menos uma nota.');
      d.close(); await save(soloRows(used));
    } }, 'Salvar'), key('Cancelar', () => d.close())));
  document.body.append(d);
  draw();
  d.showModal();
}

// ---------- PDF da cifra, para imprimir ----------
// Letra de máquina de escrever (Courier): cada letra tem a mesma largura, então o acorde fica no lugar certo.
const PDF_COLS = 78, PDF_ROWS_TOP = 790, PDF_BOTTOM = 46;
// linhas do PDF agrupadas: um grupo nunca é cortado entre duas páginas
function pdfGroups(text, shift) {
  const place = chords => chords.reduce((out, t) => {
    const name = t.chord ? transposeChord(t.text, shift) : t.text;
    return (out.length && out.length >= t.pos ? out + ' ' : out.padEnd(t.pos)) + name;
  }, '');
  const groups = [];
  for (const b of parseSheet(text)) {
    if (b.type === 'gap') groups.push([{ text: '' }]);
    else if (b.type === 'label') groups.push([{ text: b.text.toUpperCase(), style: 'label' }]);
    else if (b.type === 'tab') {
      const rows = b.text.split('\n'), width = Math.max(...rows.map(r => r.length));
      for (let at = 0; at < width; at += PDF_COLS) groups.push([...rows.map(r => ({ text: r.slice(at, at + PDF_COLS) })), { text: '' }]);
    } else {
      let top = place(b.chords), bottom = b.lyric || '';
      // linha comprida: quebra num espaço, cortando acordes e letra no mesmo ponto
      while (Math.max(top.length, bottom.length) > PDF_COLS) {
        let cut = PDF_COLS;
        while (cut > 20 && !((bottom[cut] ?? ' ') === ' ' && (top[cut] ?? ' ') === ' ' && (top[cut - 1] ?? ' ') === ' ')) cut--;
        if (cut <= 20) cut = PDF_COLS;
        groups.push([...(top.slice(0, cut).trim() ? [{ text: top.slice(0, cut), style: 'chord' }] : []), ...(b.type === 'line' ? [{ text: bottom.slice(0, cut) }] : [])]);
        top = top.slice(cut); bottom = bottom.slice(cut);
        const skip = Math.min(...[top, bottom].filter(x => x.trim()).map(x => x.search(/\S/)), PDF_COLS);
        top = top.slice(skip); bottom = bottom.slice(skip);
      }
      const rows = [];
      if (top.trim()) rows.push({ text: top, style: 'chord' });
      if (b.type === 'line' && bottom.trim()) rows.push({ text: bottom });
      if (rows.length) groups.push(rows);
    }
  }
  return groups;
}
// texto no formato que as letras padrão do PDF entendem (acentos do português incluídos)
function pdfString(text) {
  const extra = { '‘': '\x91', '’': '\x92', '“': '\x93', '”': '\x94', '•': '\x95', '–': '\x96', '—': '\x97', '…': '\x85', '♯': '#', '♭': 'b', '\u200b': '' };
  return '(' + [...text.normalize('NFC')].map(ch => extra[ch] ?? (ch.charCodeAt(0) < 256 ? ch : '?')).join('').replace(/[\\()]/g, '\\$&') + ')';
}
function sheetPdf(c, shift, tom) {
  const pages = [];
  let out, y;
  const write = (font, size, x, at, text, color = '0 0 0') => out.push(`BT /${font} ${size} Tf ${color} rg ${x} ${at} Td ${pdfString(text)} Tj ET`);
  const newPage = () => { out = []; pages.push(out); y = PDF_ROWS_TOP; };
  newPage();
  write('T', 16, 40, y, c.nome); y -= 16;
  const about = [c.autor, tom && 'Tom: ' + tom, c.bpm && c.bpm + ' BPM'].filter(Boolean).join('   •   ');
  if (about) { write('R', 10, 40, y, about, '0.35 0.35 0.35'); y -= 14; }
  y -= 10;
  for (const group of pdfGroups(c.texto, shift)) {
    if (y - group.length * 13 < PDF_BOTTOM && y < PDF_ROWS_TOP) newPage();
    for (const row of group) {
      if (!row.text && y === PDF_ROWS_TOP) continue; // página não começa com linha em branco
      if (y < PDF_BOTTOM) newPage();
      if (row.text) write(row.style ? 'B' : 'R', row.style === 'label' ? 10 : 11, 40, y, row.text, row.style === 'chord' ? '0.75 0.3 0' : row.style === 'label' ? '0.35 0.35 0.35' : '0 0 0');
      y -= 13;
    }
  }
  const font = name => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '', font('Courier'), font('Courier-Bold'), font('Helvetica-Bold')];
  const kids = pages.map(page => {
    const stream = page.join('\n');
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /R 3 0 R /B 4 0 R /T 5 0 R >> >> /Contents ${objects.length} 0 R >>`);
    return `${objects.length} 0 R`;
  });
  objects[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
  let file = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => { const at = file.length; file += `${i + 1} 0 obj\n${body}\nendobj\n`; return at; });
  const xref = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + offsets.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') +
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([Uint8Array.from(file, ch => ch.charCodeAt(0))], { type: 'application/pdf' });
}
// No celular abre o menu de compartilhar (Salvar em Arquivos ou Imprimir); no computador baixa o arquivo.
async function sharePdf(c, shift, tom) {
  const name = (c.nome.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'cifra') + '.pdf';
  const blob = sheetPdf(c, shift, tom);
  const files = [new File([blob], name, { type: 'application/pdf' })];
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  toast('PDF criado.');
}
