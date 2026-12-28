'use strict';
pdfjsLib.GlobalWorkerOptions.workerSrc = 'embutido'; // o worker já vai dentro do arquivo

const cifraFields = c => [
  { k: 'nome', label: 'Nome da música', value: c.nome, required: true },
  { k: 'bpm', label: 'BPM', type: 'number', value: c.bpm, required: true, min: 20 },
  { k: 'compassos', label: 'Quantos compassos a música tem (usado na rolagem)', type: 'number', value: c.compassos, required: true, min: 1 },
  { k: 'tempos', label: 'Compasso', type: 'select', value: c.tempos, options: [['4', '4/4'], ['3', '3/4'], ['2', '2/4'], ['6', '6/8 (BPM conta cada colcheia)']] },
  { k: 'tom', label: 'Tom (opcional)', value: c.tom },
];

let audioCtx;
function click(accent) {
  audioCtx ||= new AudioContext();
  audioCtx.resume();
  const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime;
  o.frequency.value = accent ? 1600 : 1000;
  g.gain.setValueAtTime(0.25, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
  o.connect(g).connect(audioCtx.destination);
  o.start(t); o.stop(t + 0.07);
}

TABS.cifras = {
  async render(el) {
    const items = (await DB.all('cifras')).sort(byName);
    const input = h('input', { type: 'file', accept: 'application/pdf,image/*', multiple: true, hidden: true, onchange: async () => {
      for (const file of input.files) {
        const nome = file.name.replace(/\.[^.]+$/, '');
        const v = await formDialog('Nova cifra', cifraFields({ nome, bpm: 80, compassos: 64, tempos: '4' }));
        if (v) await DB.put('cifras', { id: uid(), ...v, file });
      }
      this.render(el);
    } });
    const list = h('div');
    const draw = q => list.replaceChildren(...items.filter(c => c.nome.toLowerCase().includes(q.toLowerCase())).map(c =>
      h('div', { class: 'card item' },
        h('div', { class: 'grow' }, h('b', {}, c.nome), h('div', { class: 'mute' }, `${c.bpm} BPM · ${c.compassos} compassos${c.tom ? ' · Tom ' + c.tom : ''}`)),
        h('button', { class: 'primary', onclick: () => openViewer(c) }, 'Abrir'),
        h('button', { onclick: async () => {
          const v = await formDialog('Editar cifra', cifraFields(c));
          if (v) { await DB.put('cifras', { ...c, ...v }); this.render(el); }
        } }, 'Editar'),
        h('button', { class: 'danger', onclick: async () => {
          if (confirm(`Apagar "${c.nome}"?`)) { await DB.del('cifras', c.id); this.render(el); }
        } }, 'Apagar'))));
    draw('');
    el.replaceChildren(h('h2', {}, 'Cifras e partituras'),
      h('div', { class: 'row card' },
        h('label', { class: 'btn primary' }, '+ Enviar PDF ou foto', input),
        h('input', { type: 'search', placeholder: 'Buscar…', oninput: e => draw(e.target.value) })),
      items.length ? list : h('p', { class: 'mute' }, 'Nenhuma cifra ainda. Envie um PDF ou uma foto para começar.'));
  },
  leave() { closeViewer(); },
};

let closeViewer = () => {};

async function openViewer(c) {
  closeViewer();
  const pages = h('div', { id: 'pages' }, h('p', { class: 'mute' }, 'Abrindo…'));
  const count = h('div', { id: 'count', hidden: true });
  const beats = c.compassos * c.tempos;
  let beat = 0, playing = false, last = 0, acc = 0, countIn = 0, raf = 0, auto = 0, lock = null, closed = false;
  let bpm = +c.bpm, metro = false;

  const playBtn = h('button', { class: 'primary' }, '▶ Rolar');
  const info = h('span', { class: 'mute' });
  const bpmInput = h('input', { type: 'number', value: bpm, min: 20, max: 300, onchange: async () => {
    bpm = Math.min(300, Math.max(20, +bpmInput.value || bpm));
    bpmInput.value = bpm; c.bpm = String(bpm);
    await DB.put('cifras', c); updateInfo();
  } });
  const metroBtn = h('button', { onclick: () => { metro = !metro; metroBtn.classList.toggle('on', metro); if (metro) click(); } }, 'Metrônomo');
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const updateInfo = () => (info.textContent = `${fmt(beat * 60 / bpm)} / ${fmt(beats * 60 / bpm)}`);

  // A "linha de leitura" fica a 35% da altura da tela e percorre o documento inteiro.
  const readLine = () => pages.clientHeight * 0.35;
  const scrollToBeat = () => { auto = Math.max(0, beat / beats * pages.scrollHeight - readLine()); pages.scrollTop = auto; };

  const pause = () => {
    playing = false; count.hidden = true; cancelAnimationFrame(raf);
    playBtn.textContent = '▶ Rolar';
    lock?.release().catch(() => {}); lock = null;
  };
  const frame = now => {
    const delta = Math.min(0.1, (now - last) / 1000) * bpm / 60; // em batidas
    last = now;
    const before = Math.floor(acc);
    acc += delta;
    const tick = Math.floor(acc) !== before;
    if (countIn > 0) {
      if (tick) { countIn--; if (countIn) { click(); count.textContent = countIn; } else count.hidden = true; }
    } else {
      beat = Math.min(beats, beat + delta);
      if (tick && metro) click(Math.floor(beat) % c.tempos === 0);
      scrollToBeat(); updateInfo();
      if (beat >= beats) return pause();
    }
    raf = requestAnimationFrame(frame);
  };
  const play = async () => {
    if (playing) return pause();
    if (beat >= beats) beat = 0;
    playing = true; acc = 0; countIn = +c.tempos; last = performance.now();
    playBtn.textContent = '⏸ Pausar';
    count.textContent = countIn; count.hidden = false; click(true);
    raf = requestAnimationFrame(frame);
    try { lock = await navigator.wakeLock?.request('screen'); } catch { /* tela pode apagar */ }
  };
  playBtn.onclick = play;

  // Se a pessoa rolar com o dedo ou mouse, a contagem continua dali.
  pages.onscroll = () => {
    if (Math.abs(pages.scrollTop - auto) < 4) return;
    auto = pages.scrollTop;
    beat = auto <= 0 ? 0 : Math.min(beats, (auto + readLine()) / pages.scrollHeight * beats);
    updateInfo();
  };

  const onKey = e => {
    if (e.code === 'Space' && !/INPUT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); play(); }
    if (e.code === 'Escape') closeViewer();
  };
  const viewer = h('div', { id: 'viewer' },
    h('div', { class: 'bar' },
      h('button', { onclick: () => closeViewer() }, '← Voltar'),
      h('b', {}, c.nome), playBtn,
      h('button', { onclick: () => { pause(); beat = 0; pages.scrollTop = auto = 0; updateInfo(); } }, '⏮ Início'),
      h('label', { class: 'row' }, 'BPM', bpmInput), metroBtn, info),
    pages, count);
  document.body.append(viewer);
  document.addEventListener('keydown', onKey);
  updateInfo();

  let url;
  closeViewer = () => {
    closed = true; pause(); viewer.remove();
    document.removeEventListener('keydown', onKey);
    if (url) URL.revokeObjectURL(url);
    closeViewer = () => {};
  };

  try {
    if (c.file.type.startsWith('image/')) {
      url = URL.createObjectURL(c.file);
      pages.replaceChildren(h('img', { src: url, alt: c.nome }));
      return;
    }
    const data = await c.file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data, isEvalSupported: false }).promise;
    pages.replaceChildren();
    for (let n = 1; n <= pdf.numPages && !closed; n++) {
      const page = await pdf.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: Math.min(2.5, Math.min(1600, Math.max(900, screen.width * devicePixelRatio)) / base.width) });
      const canvas = h('canvas', { width: vp.width, height: vp.height });
      pages.append(canvas);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    }
  } catch (e) {
    console.error(e);
    pages.replaceChildren(h('p', {}, 'Não consegui abrir esse arquivo. Veja se o PDF não está protegido por senha.'));
  }
}
