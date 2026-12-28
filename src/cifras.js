'use strict';
pdfjsLib.GlobalWorkerOptions.workerSrc = 'embutido'; // o worker já vai dentro do arquivo

let audioCtx;
function wakeAudio() {
  // no iPhone, toca mesmo com o aparelho no silencioso
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  audioCtx ||= new AudioContext();
  if (audioCtx.state !== 'running') audioCtx.resume();
}
function click(accent, when) {
  wakeAudio();
  const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = when || audioCtx.currentTime;
  o.type = 'square';
  o.frequency.value = accent ? 1600 : 1000;
  g.gain.setValueAtTime(0.5, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
  o.connect(g).connect(audioCtx.destination);
  o.start(t); o.stop(t + 0.07);
}
const Metronome = {
  timer: 0,
  start(bpm, beatsPerBar) {
    this.stop(); wakeAudio();
    let next = audioCtx.currentTime + 0.08, n = 0;
    const schedule = () => {
      while (next < audioCtx.currentTime + 0.2) {
        if (next >= audioCtx.currentTime) click(n % beatsPerBar === 0, next);
        next += 60 / bpm; n++;
      }
    };
    schedule();
    this.timer = setInterval(schedule, 50);
  },
  stop() { clearInterval(this.timer); this.timer = 0; },
};

const chordsOf = text => parseSheet(text || '').flatMap(b => (b.chords || []).filter(c => c.chord).map(c => bare(c.text)));
const isPdf = f => f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''));

async function editCifra(c) {
  const songs = (await DB.all('musicas')).sort(byName);
  const v = await formDialog(c.id ? 'Editar cifra' : 'Nova cifra', [
    { k: 'nome', label: 'Nome da música', value: c.nome, required: true },
    { k: 'texto', label: 'Cifra (acordes na linha de cima da letra)', type: 'textarea', mono: true, value: c.texto ?? '', hint: 'G            D\nAqui vai a sua letra' },
    { k: 'musicaId', label: 'Música do repertório para tocar junto', type: 'select', value: c.musicaId ?? '', options: [['', 'Nenhuma'], ...songs.map(s => [s.id, s.nome])] },
    { k: 'tom', label: 'Tom original (ex.: G ou Am). Vazio = o app sugere', value: c.tom },
    { k: 'bpm', label: 'BPM', type: 'number', value: c.bpm || 80, min: 20 },
    { k: 'compassos', label: 'Quantos compassos (só para rolar sem música)', type: 'number', value: c.compassos || 64, min: 1 },
    { k: 'tempos', label: 'Compasso', type: 'select', value: c.tempos || '4', options: [['4', '4/4'], ['3', '3/4'], ['2', '2/4'], ['6', '6/8']] },
  ]);
  if (!v) return null;
  // ao mudar a letra ou a música, as marcações de tempo antigas deixam de valer
  const same = v.texto === (c.texto ?? '').trim() && v.musicaId === (c.musicaId ?? '');
  const next = { ...c, ...v, id: c.id || uid(), marcas: same ? c.marcas : [] };
  await DB.put('cifras', next);
  return next;
}

TABS.cifras = {
  async render(el) {
    const items = (await DB.all('cifras')).sort(byName);
    const input = h('input', { type: 'file', accept: 'application/pdf,image/*', hidden: true, onchange: async () => {
      const file = input.files[0];
      if (!file) return;
      let texto = '';
      if (isPdf(file)) {
        toast('Lendo a cifra…');
        try { texto = await pdfToText(file); } catch (e) { console.error(e); }
      }
      const c = { id: uid(), nome: fixName(file.name.replace(/\.[^.]+$/, '')), file, texto, tom: findKeyInText(texto), bpm: '80', compassos: '64', tempos: '4' };
      await DB.put('cifras', c);
      await this.render(el);
      openViewer(c);
    } });
    const list = h('div');
    const draw = q => list.replaceChildren(...items.filter(c => c.nome.toLowerCase().includes(q.toLowerCase())).map(c =>
      h('div', { class: 'card item' },
        h('div', { class: 'grow' }, h('b', {}, c.nome), h('div', { class: 'mute' }, [c.tom && 'Tom ' + c.tom, c.bpm && c.bpm + ' BPM', c.musicaId && '🎵 com música'].filter(Boolean).join(' · '))),
        h('button', { class: 'primary', onclick: () => openViewer(c) }, 'Abrir'),
        h('button', { onclick: async () => { if (await editCifra(c)) this.render(el); } }, 'Editar'),
        h('button', { class: 'danger', onclick: async () => {
          if (confirm(`Apagar "${c.nome}"?`)) { await DB.del('cifras', c.id); this.render(el); }
        } }, 'Apagar'))));
    draw('');
    el.replaceChildren(h('h2', {}, 'Cifras e partituras'),
      h('div', { class: 'row card' },
        h('label', { class: 'btn primary' }, '+ Enviar PDF ou foto', input),
        h('button', { onclick: async () => {
          const c = await editCifra({});
          if (c) { await this.render(el); openViewer(c); }
        } }, '+ Colar cifra'),
        h('input', { type: 'search', placeholder: 'Buscar…', oninput: e => draw(e.target.value) })),
      items.length ? list : h('p', { class: 'mute' }, 'Nenhuma cifra ainda. Envie um PDF ou cole o texto de uma.'));
  },
  leave() { closeViewer(); },
};

let closeViewer = () => {};

async function openViewer(c) {
  closeViewer();
  // cifras enviadas antes desta versão: lê o PDF na primeira abertura
  if (c.texto === undefined && isPdf(c.file)) {
    try { c.texto = await pdfToText(c.file); c.tom ||= findKeyInText(c.texto); await DB.put('cifras', c); }
    catch (e) { console.error(e); }
  }
  const song = c.musicaId ? await DB.get('musicas', c.musicaId) : null;
  const audio = Player.audio;
  let original = !c.texto?.trim(), shift = c.transp || 0, font = +localStorage.getItem('fonte') || 16;
  let beat = 0, rolling = false, last = 0, acc = 0, countIn = 0, marking = false;
  let raf = 0, auto = 0, part = 0, timer = 0, touched = 0, lock = null, lines = [], current = null, url, closed = false;

  const pages = h('div', { id: 'pages' });
  const count = h('div', { id: 'count', hidden: true });
  const bpm = () => Math.min(300, Math.max(20, +c.bpm || 80));
  const tempos = () => +c.tempos || 4;
  const beats = () => (+c.compassos || 64) * tempos();
  const marks = () => c.marcas || [];
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const duration = () => (song ? audio.duration || 0 : beats() * 60 / bpm());
  const time = () => (song ? (Player.id === song.id ? audio.currentTime : 0) : beat * 60 / bpm());
  const save = () => DB.put('cifras', c);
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
      if (b.type === 'gap') return h('div', { class: 'gap' });
      if (b.type === 'label') return h('div', { class: 'label' }, b.text);
      if (b.type === 'tab') return h('pre', {}, b.text);
      const el = h('div', { class: 'ln' });
      if (b.type === 'chords') el.append(...b.chords.map(chordButton));
      else {
        const withChords = b.chords.length > 0;
        el.append(...splitLine(b.lyric, b.chords).map(word => h('span', { class: 'word' }, word.map(p =>
          h('span', { class: 'seg' }, withChords ? (p.chord ? chordButton(p.chord) : h('span', { class: 'chord' }, '\u00a0')) : null,
            h('span', { class: 'lyr' }, p.text))))));
      }
      const i = lines.push(el) - 1;
      el.onclick = () => tapLine(i);
      return el;
    });
    pages.replaceChildren(...nodes);
    karaoke();
  }

  async function drawOriginal() {
    if (!c.file) return pages.replaceChildren(h('p', {}, 'Esta cifra foi colada, não tem arquivo original.'));
    const note = !c.texto?.trim() && h('p', { class: 'mute' }, 'Não achei texto para montar a cifra (foto, PDF escaneado ou partitura). Mostro o original; em ⚙ Ajustes > Editar você pode colar a cifra.');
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

  // ----- karaokê e rolagem -----
  // Devolve a linha que está sendo cantada e quanto dela já passou (0 a 1).
  function position(t) {
    const dur = duration();
    if (!lines.length || !dur) return null;
    const m = song ? marks() : [];
    if (!m.length) {
      const x = Math.min(0.9999, t / dur) * lines.length;
      return { i: Math.floor(x), part: x % 1 };
    }
    let k = -1;
    while (k + 1 < m.length && m[k + 1].t <= t) k++;
    if (k < 0) return null;
    const end = m[k + 1]?.t ?? Math.min(dur, m[k].t + 6);
    return { i: Math.min(m[k].line, lines.length - 1), part: Math.min(1, (t - m[k].t) / Math.max(0.3, end - m[k].t)) };
  }

  function karaoke() {
    const t = time();
    const p = marking ? null : (t > 0 ? position(t) : null);
    const el = p ? lines[p.i] : null;
    part = p ? p.part : 0;
    if (current !== el) {
      current?.classList.remove('now');
      current?.querySelectorAll('.sung,.active').forEach(x => x.classList.remove('sung', 'active'));
      el?.classList.add('now');
      current = el;
    }
    if (!el) return;
    const lyr = [...el.querySelectorAll('.lyr')];
    let done = p.part * lyr.reduce((s, x) => s + x.textContent.length, 0), active = null;
    for (const x of lyr) {
      const sung = done > 0;
      x.classList.toggle('sung', sung);
      const chord = x.parentElement.querySelector('button.chord');
      if (chord && sung) active = chord;
      done -= x.textContent.length;
    }
    const chords = el.querySelectorAll('button.chord');
    if (!lyr.length && chords.length) active = chords[Math.floor(p.part * 0.999 * chords.length)];
    chords.forEach(x => x.classList.toggle('active', x === active));
  }

  const readLine = () => pages.clientHeight * 0.35;
  const top = el => el.offsetTop - pages.offsetTop;
  const marked = () => !!(song && marks().length);
  function follow() {
    if (marking || Date.now() - touched < 3000) return;
    let y;
    if (original) y = duration() ? time() / duration() * pages.scrollHeight : 0;
    else if (current) y = top(current) + (marked() ? 0 : part * current.offsetHeight);
    else return;
    const goal = Math.max(0, y - readLine());
    // com marcações a linha muda de uma vez, então a rolagem desliza até ela
    auto = marked() && Math.abs(goal - pages.scrollTop) > 3 ? pages.scrollTop + Math.sign(goal - pages.scrollTop) * Math.max(1, Math.abs(goal - pages.scrollTop) * 0.12) : goal;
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
  const playing = () => (song ? Player.id === song.id && !audio.paused : rolling);
  function update() {
    playBtn.textContent = playing() ? '⏸' : '▶';
    info.textContent = `${fmt(time())} / ${fmt(duration())}`;
    if (document.activeElement !== seek) seek.value = duration() ? time() / duration() * 1000 : 0;
    karaoke();
  }

  const stopRoll = () => { rolling = false; countIn = 0; count.hidden = true; };
  let metro = false;
  const metroBtn = h('button', { title: 'Metrônomo', onclick: () => setMetro(!metro) }, '⏱');
  const setMetro = on => {
    metro = on;
    metroBtn.classList.toggle('on', on);
    if (on) Metronome.start(bpm(), tempos()); else Metronome.stop();
    if (openPanel === 'ajustes') renderPanel();
  };
  const frame = now => {
    const delta = Math.min(0.1, (now - last) / 1000) * bpm() / 60;
    last = now;
    const before = Math.floor(acc);
    acc += delta;
    const tick = Math.floor(acc) !== before;
    if (rolling) {
      if (countIn > 0) {
        if (tick) { countIn--; if (countIn) { click(); count.textContent = countIn; } else { count.hidden = true; if (metro) Metronome.start(bpm(), tempos()); } }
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
      Player.load(song);
      if (audio.paused) audio.play().catch(() => toast('Não consegui tocar esse arquivo.')); else audio.pause();
      return;
    }
    if (rolling) { stopRoll(); if (metro) Metronome.start(bpm(), tempos()); return; }
    if (beat >= beats()) beat = 0;
    Metronome.stop(); // volta junto com a música, depois da contagem
    rolling = true; acc = 0; countIn = tempos(); last = performance.now();
    count.textContent = countIn; count.hidden = false; click(true);
  };
  playBtn.onclick = () => { wakeAudio(); toggle(); };

  // ----- marcar o tempo de cada linha -----
  const markBar = h('div', { class: 'bar mark-bar', hidden: true });
  let nextLine = 0;
  const showNext = () => {
    lines.forEach((l, i) => l.classList.toggle('next', marking && i === nextLine));
    lines[nextLine]?.scrollIntoView({ block: 'center' });
  };
  function tapLine(i) {
    if (!marking) return;
    c.marcas = [...marks(), { t: Math.max(0, audio.currentTime - 0.15), line: i }].sort((a, b) => a.t - b.t);
    nextLine = i + 1;
    save(); showNext();
  }
  const setMarking = on => {
    marking = on;
    markBar.hidden = !on;
    pages.classList.toggle('marking', on);
    if (on) {
      nextLine = 0; c.marcas = []; save();
      Player.load(song);
      audio.currentTime = 0; audio.play().catch(() => toast('Toque em ▶ para começar a música.'));
    }
    showNext();
  };
  markBar.append(
    h('button', { class: 'primary big', onclick: () => { if (nextLine < lines.length) tapLine(nextLine); } }, 'Começou a linha destacada'),
    h('button', { onclick: () => {
      const m = marks();
      if (!m.length) return;
      const lastMark = m[m.length - 1];
      c.marcas = m.slice(0, -1); nextLine = lastMark.line; audio.currentTime = Math.max(0, lastMark.t - 3);
      save(); showNext();
    } }, '↩ Desfazer'),
    h('button', { onclick: () => { setMarking(false); audio.currentTime = 0; touched = 0; toast('Pronto! Agora a letra acompanha a música.'); } }, 'Concluir'),
    h('span', { class: 'mute' }, 'Toque no botão quando cada linha começar. Se uma parte repetir, toque na própria linha.'));

  // ----- painéis -----
  const panel = h('div', { class: 'panel', hidden: true });
  let openPanel = '';
  const togglePanel = name => { openPanel = openPanel === name ? '' : name; renderPanel(); };
  const step = (label, fn) => h('button', { onclick: fn }, label);

  async function renderPanel() {
    panel.hidden = !openPanel;
    if (openPanel === 'ajustes') {
      const songs = (await DB.all('musicas')).sort(byName);
      const link = async id => { c.musicaId = id; c.marcas = []; await save(); Player.stop(); openViewer(c); };
      const sel = h('select', { onchange: () => link(sel.value) }, h('option', { value: '' }, 'Nenhuma música'), songs.map(s => h('option', { value: s.id }, s.nome)));
      sel.value = c.musicaId || '';
      const upload = h('input', { type: 'file', accept: '.mp3,.wav,audio/mpeg,audio/wav', hidden: true, onchange: async () => {
        const file = upload.files[0];
        if (!file) return;
        const s = { id: uid(), nome: fixName(file.name.replace(/\.[^.]+$/, '')), file };
        await DB.put('musicas', s);
        link(s.id);
      } });
      const changeKey = d => { shift = (shift + d) % 12; c.transp = shift; save(); draw(); renderPanel(); };
      const changeFont = d => { font = Math.min(32, Math.max(11, font + d)); localStorage.setItem('fonte', font); pages.style.fontSize = font + 'px'; };
      const bpmInput = h('input', { type: 'number', value: bpm(), min: 20, max: 300, onchange: () => { c.bpm = String(+bpmInput.value || bpm()); save(); update(); if (metro) setMetro(true); } });
      const speed = h('select', { onchange: () => { Player.speed.value = speed.value; audio.playbackRate = +speed.value; } },
        [...Player.speed.options].map(o => h('option', { value: o.value }, o.textContent)));
      speed.value = Player.speed.value;
      panel.replaceChildren(...[
        h('div', { class: 'row' }, 'Tom', step('−½', () => changeKey(-1)), h('b', {}, shifted(key()) || '?'), step('+½', () => changeKey(1)),
          shift ? step('Original', () => changeKey(-shift)) : null, 'Letra', step('A−', () => changeFont(-2)), step('A+', () => changeFont(2))),
        shift && song ? h('p', { class: 'mute' }, 'A música continua no tom original; só a cifra mudou.') : null,
        h('div', { class: 'row' }, sel, h('label', { class: 'btn' }, '+ Enviar música', upload),
          song ? speed : null, h('label', { class: 'row' }, 'BPM', bpmInput),
          step(metro ? '⏹ Parar metrônomo' : '⏱ Metrônomo', () => setMetro(!metro))),
        h('div', { class: 'row' },
          song && !original ? step('🎤 Marcar tempo do karaokê', () => { if (marks().length && !confirm('Marcar de novo? As marcações atuais serão apagadas.')) return; openPanel = ''; renderPanel(); setMarking(true); }) : null,
          song && marks().length ? step('Apagar marcações', () => { c.marcas = []; save(); renderPanel(); }) : null,
          c.file ? step(original ? 'Ver cifra' : 'Ver original', () => {
            if (original && !c.texto?.trim()) return toast('Não há cifra em texto. Toque em Editar para colar.');
            original = !original; draw(); renderPanel();
          }) : null,
          step('Editar', async () => { const next = await editCifra(c); if (next) openViewer(next); })),
        song && !marks().length ? h('p', { class: 'mute' }, 'O karaokê está estimado. Use "Marcar tempo" uma vez para ficar no tempo certo.') : null,
      ].filter(Boolean));
    }
    if (openPanel === 'improviso') renderImpro();
  }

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
    if (song) out.push(h('button', { onclick: async e => {
      e.target.disabled = true; e.target.textContent = 'Ouvindo a música…';
      try {
        const found = await detectBpm(song.file);
        if (found) { c.bpm = String(found); await save(); toast(`Andamento estimado: ${found} BPM. Se parecer o dobro ou a metade, corrija em Ajustes.`); }
      } catch (err) { console.error(err); toast('Não consegui analisar essa música.'); }
      renderImpro();
    } }, 'Estimar o BPM pela música'));
    panel.replaceChildren(...out);
  }

  const onKey = e => {
    if (document.querySelector('dialog')) return;
    if (e.code === 'Space' && !/INPUT|BUTTON|SELECT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); toggle(); }
    if (e.code === 'Escape') closeViewer();
  };

  const viewer = h('div', { id: 'viewer' },
    h('div', { class: 'bar' },
      h('button', { onclick: () => closeViewer() }, '←'),
      h('b', { class: 'title' }, c.nome),
      h('button', { onclick: () => togglePanel('improviso') }, '🎸 Improvisar'),
      h('button', { onclick: () => togglePanel('ajustes') }, '⚙ Ajustes')),
    panel, pages, markBar,
    h('div', { class: 'bar controls' }, playBtn,
      h('button', { onclick: () => { stopRoll(); beat = 0; if (song && Player.id === song.id) audio.currentTime = 0; pages.scrollTop = 0; touched = 0; update(); } }, '⏮'),
      metroBtn, seek, info),
    count);
  document.body.append(viewer);
  document.body.classList.add('viewing');
  document.addEventListener('keydown', onKey);
  if (song) Player.load(song);

  closeViewer = () => {
    closed = true; stopRoll(); Metronome.stop(); cancelAnimationFrame(raf); viewer.remove();
    document.body.classList.remove('viewing');
    document.removeEventListener('keydown', onKey);
    if (song && Player.id === song.id) audio.pause();
    lock?.release().catch(() => {});
    if (url) URL.revokeObjectURL(url);
    closeViewer = () => {};
    if (window.current === 'cifras') TABS.cifras.render($('#tab-cifras'));
  };

  await draw();
  if (closed) return;
  last = performance.now();
  raf = requestAnimationFrame(frame);
  try { lock = await navigator.wakeLock?.request('screen'); } catch { /* a tela pode apagar */ }
}
