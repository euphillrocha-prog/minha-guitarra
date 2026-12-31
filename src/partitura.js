'use strict';
// ---------- Partitura: recorta o PDF em compassos para remontar na largura do celular ----------

// Acha, numa página já desenhada, os sistemas (linhas da partitura) e as barras de compasso.
function analyzeScore(data, W, H) {
  const dark = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) dark[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.6 + data[i * 4 + 2] * 0.1 < 170 ? 1 : 0;
  const ink = new Int32Array(H), longest = new Int32Array(H), left = new Int32Array(H), right = new Int32Array(H);
  for (let y = 0; y < H; y++) {
    let run = 0, gap = 0, start = 0;
    for (let x = 0; x < W; x++) {
      if (dark[y * W + x]) {
        ink[y]++;
        if (!run) start = x;
        run += 1 + gap; gap = 0;
        if (run > longest[y]) { longest[y] = run; left[y] = start; right[y] = x; }
      } else if (run && gap < 2) gap++;
      else { run = 0; gap = 0; }
    }
  }
  // linhas do pentagrama: traços compridos; várias fileiras de pixel da mesma linha viram uma
  const lines = [];
  for (let y = 0; y < H; y++) {
    if (longest[y] < W * 0.4) continue;
    const last = lines[lines.length - 1];
    if (last && y - last.end <= 1) last.end = y;
    else lines.push({ start: y, end: y, left: left[y], right: right[y] });
  }
  const staves = [];
  for (let i = 0; i + 4 < lines.length;) {
    const five = lines.slice(i, i + 5), gaps = five.slice(1).map((l, k) => l.start - five[k].start);
    const space = (five[4].start - five[0].start) / 4;
    if (gaps.every(g => Math.abs(g - space) <= Math.max(2, space * 0.25))) {
      staves.push({ top: five[0].start, bottom: five[4].end, space, left: five[0].left, right: five[0].right });
      i += 5;
    } else i++;
  }
  if (!staves.length) return null;
  const column = (x, y0, y1) => { let n = 0; for (let y = y0; y <= y1; y++) n += dark[y * W + x]; return n / (y1 - y0 + 1); };
  // pentagramas ligados por um traço vertical à esquerda formam um sistema (piano, coral)
  const systems = [];
  for (const staff of staves) {
    const last = systems[systems.length - 1], above = last?.staves[last.staves.length - 1];
    let joined = false;
    if (above) for (let x = Math.max(0, staff.left - staff.space * 3); x <= staff.left + 3 && !joined; x++) joined = column(x | 0, above.bottom, staff.top) > 0.97;
    if (joined) last.staves.push(staff); else systems.push({ staves: [staff] });
  }
  // barra de compasso: vai da 1ª à 5ª linha de todos os pentagramas e não passa muito delas (haste passa)
  for (const sys of systems) {
    const first = sys.staves[0], space = first.space;
    const isBar = x => sys.staves.every(s => {
      if (column(x, s.top, s.bottom) < 0.97) return false;
      const out = Math.round(s.space * 0.8), alone = sys.staves.length === 1;
      return !alone || (column(x, s.top - out - 2, s.top - 2) < 0.3 && column(x, s.bottom + 2, s.bottom + out + 2) < 0.3);
    });
    const bars = [];
    for (let x = first.left + 1; x <= Math.min(W - 1, first.right + 2); x++) {
      if (!isBar(x)) continue;
      const last = bars[bars.length - 1];
      if (last && x - last.end <= space * 1.6) last.end = x; // barra dupla ou final
      else bars.push({ start: x, end: x });
    }
    const cuts = [Math.max(0, first.left - Math.round(space * 3))];
    for (const bar of bars) if (bar.end - cuts[cuts.length - 1] > space * 6) cuts.push(bar.end + 1);
    const end = Math.min(W, first.right + 3);
    if (end - cuts[cuts.length - 1] > space * 6) cuts.push(end); else cuts[cuts.length - 1] = end;
    const thick = x => bars.some(b => Math.abs(b.end + 1 - x) < 2 && b.end - b.start >= space * 0.4);
    const dark2 = (x, y) => dark[Math.round(y) * W + Math.round(x)] === 1;
    const run = (x, y, dx, dy) => { let n = 0; while (n < space * 2 && dark2(x + dx * (n + 1), y + dy * (n + 1))) n++; return n; };
    // ponto: pequeno na largura e na altura (haste e cabeça de nota são maiores)
    const dot = (x, y) => dark2(x, y) && run(x, y, 1, 0) + run(x, y, -1, 0) < space * 0.65 && run(x, y, 0, 1) + run(x, y, 0, -1) < space * 0.75;
    const dots = (x0, x1) => {
      for (let x = Math.max(1, x0 | 0); x < x1; x++) if (dot(x, first.top + space * 1.5) && dot(x, first.top + space * 2.5) && !dark2(x, first.top + space * 0.5) && !dark2(x, first.top + space * 3.5)) return true;
      return false;
    };
    sys.measures = cuts.slice(1).map((x, i) => [cuts[i], x]);
    sys.repeats = sys.measures.map(([x0, x1], i) => ({ re: thick(x1) && dots(x1 - space * 3, x1), rs: thick(x0) && dots(x0, x0 + space * 2.5) }));
  }
  // altura de cada sistema: entre dois, corta no maior vão em branco
  const blankCut = (y0, y1) => {
    let best = [(y0 + y1) >> 1, 0], run = 0;
    for (let y = y0; y <= y1; y++) {
      run = ink[y] < 2 ? run + 1 : 0;
      if (run > best[1]) best = [y - (run >> 1), run];
    }
    return best[0];
  };
  systems.forEach((sys, i) => {
    const first = sys.staves[0], lastStaff = sys.staves[sys.staves.length - 1], space = first.space;
    if (i) { sys.top = blankCut(systems[i - 1].staves.at(-1).bottom, first.top); systems[i - 1].bottom = sys.top; }
    else sys.top = Math.max(0, Math.round(first.top - space * 7));
    if (i === systems.length - 1) {
      let y = lastStaff.bottom, blank = 0;
      while (y < H - 1 && blank < space * 2.5) blank = ink[++y] < 2 ? blank + 1 : 0;
      sys.bottom = y;
    }
  });
  // tira o branco de cima e de baixo
  for (const sys of systems) {
    while (sys.top < sys.staves[0].top && ink[sys.top] < 2) sys.top++;
    while (sys.bottom > sys.top && ink[sys.bottom] < 2) sys.bottom--;
  }
  if (systems.length > 1) {
    const room = Math.max(...systems.slice(1).map(x => x.staves[0].top - x.top));
    systems[0].top = Math.max(systems[0].top, systems[0].staves[0].top - room);
    while (systems[0].top < systems[0].staves[0].top && ink[systems[0].top] < 2) systems[0].top++;
  }
  return { systems, space: staves[0].space };
}

// PDF -> lista de compassos (cada um uma imagem) na ordem de leitura.
async function scoreMeasures(file, ocrPages, width = 2000) {
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
  const measures = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    const found = analyzeScore(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
    if (!found) continue;
    found.systems.forEach(sys => sys.measures.forEach(([x0, x1], i) => {
      const piece = document.createElement('canvas');
      piece.width = x1 - x0; piece.height = sys.bottom - sys.top + 6;
      const c = piece.getContext('2d');
      c.fillStyle = '#fff'; c.fillRect(0, 0, piece.width, piece.height);
      c.drawImage(canvas, x0, sys.top - 3, piece.width, piece.height, 0, 0, piece.width, piece.height);
      measures.push({ canvas: piece, space: found.space, symbols: { ...(sys.repeats[i].rs && { rs: true }), ...(sys.repeats[i].re && { re: true }) }, parts: [], chords: [], digits: [] });
      sys.ids = sys.ids || []; sys.ids[i] = measures.length - 1;
    }));
    // palavras da partitura (D.C., D.S., Fine, Coda, casas)
    // partitura de foto não tem texto no PDF: vem da leitura feita ao salvar
    const scanned = ocrPages?.[n - 1], k = scanned ? canvas.width / scanned.width : 1;
    const texts = scanned
      ? [...scanned.words.map(w => ({ str: w.str, x: w.x0 * k, y: w.y1 * k, size: (w.y1 - w.y0) * k, width: (w.x1 - w.x0) * k, noChord: true })),
        ...(scanned.chords || []).map(w => ({ str: 'C', x: w.x0 * k, y: (w.y1 - (w.y1 - w.y0) * 0.15) * k, size: (w.y1 - w.y0) * 1.05 * k, width: (w.x1 - w.x0) * k }))]
      : (await page.getTextContent()).items.map(item => {
        const [, , c2, d2, x, y] = pdfjsLib.Util.transform(viewport.transform, item.transform);
        return { str: item.str, x, y, size: Math.hypot(c2, d2), width: item.width * viewport.scale };
      });
    for (const item of texts) {
      const { x, y, size } = item;
      const sys = found.systems.find(t => y >= t.top && y <= t.bottom);
      if (!sys) continue;
      const i = sys.measures.findIndex(([x0, x1]) => x >= x0 - found.space && x < x1 - found.space);
      if (i < 0) continue;
      const above = y < sys.staves[0].top;
      const str = item.str.trim();
      if (above && !item.noChord && str && str.length <= 14) {
        const m = measures[sys.ids[i]], left = sys.measures[i][0], top = sys.top - 3;
        m.parts.push({ str, x0: x - left, x1: x - left + item.width, y0: y - size * 0.8 - top, y1: y + size * 0.15 - top });
      }
      // números da fórmula de compasso: grandes e dentro do 1º pentagrama
      const staff = sys.staves[0], level = (y - staff.top) / staff.space;
      if (/^\d{1,2}$/.test(str) && size > staff.space * 3 && size < staff.space * 5 && level > 0.5 && level < 4.6)
        measures[sys.ids[i]].digits.push({ str, x, low: level > 2 });
      const found2 = symbolFromText(item.str, above);
      if (found2) Object.assign(measures[sys.ids[i]].symbols, found2);
    }
  }
  for (const m of measures) { m.chords = chordBoxes(m); m.formula = timeSignature(m.digits); }
  return measures;
}

// Junta os pedaços de texto de um acorde (C + m7, B + bemol, C sobre F) numa caixa só.
function chordBoxes({ parts, space, canvas }) {
  const root = /^[A-G](?![a-zà-ú]{3})/;
  const boxes = [];
  for (const p of [...parts].sort((a, b) => a.x0 - b.x0 || a.y0 - b.y0)) {
    const height = p.y1 - p.y0;
    const near = boxes.find(b => {
      const overlap = Math.min(b.x1, p.x1) - Math.max(b.x0, p.x0);
      const stacked = overlap > 0 && Math.abs((b.y0 + b.y1) - (p.y0 + p.y1)) / 2 > height * 0.6 && Math.min(Math.abs(p.y0 - b.y1), Math.abs(b.y0 - p.y1)) < height;
      const beside = p.x0 - b.x1 < space * 0.45 && p.y0 < b.y1 && p.y1 > b.y0 && !root.test(p.str);
      return stacked || beside;
    });
    if (near) Object.assign(near, { x0: Math.min(near.x0, p.x0), x1: Math.max(near.x1, p.x1), y0: Math.min(near.y0, p.y0), y1: Math.max(near.y1, p.y1) });
    else if (root.test(p.str)) boxes.push({ ...p });
  }
  const pad = space * 0.2, pct = (v, total) => `${(Math.max(0, v) / total * 100).toFixed(2)}%`;
  return boxes.sort((a, b) => a.x0 - b.x0).map(b => ({ left: pct(b.x0 - pad, canvas.width), top: pct(b.y0 - pad, canvas.height),
    width: pct(b.x1 - b.x0 + 2 * pad, canvas.width), height: pct(b.y1 - b.y0 + 2 * pad, canvas.height) }));
}

// Número de cima sobre o de baixo. Há fontes (como a do hinário) que gravam cada algarismo com 1 a menos.
function timeSignature(digits) {
  const text = low => digits.filter(d => d.low === low).sort((a, b) => a.x - b.x).map(d => d.str).join('');
  let top = text(false), bottom = text(true);
  if (!top || !bottom) return null;
  const valid = v => ['2', '4', '8', '16'].includes(v);
  const plus = v => [...v].map(n => (+n + 1) % 10).join('');
  if (!valid(bottom) && valid(plus(bottom))) { top = plus(top); bottom = plus(bottom); }
  return valid(bottom) && +top > 0 && +top <= 16 ? `${+top}/${bottom}` : null;
}

// Quantas batidas do BPM cabem no compasso: em 6/8, 9/8 e 12/8 a batida vale três colcheias.
function pulses(formula) {
  const [n, d] = formula.split('/').map(Number);
  return d >= 8 && n > 3 && n % 3 === 0 ? n / 3 : n;
}

const FORMULAS = ['2/4', '3/4', '4/4', '5/4', '2/2', '3/2', '3/8', '6/8', '9/8', '12/8'];

function symbolFromText(text, above) {
  const t = text.trim();
  if (/\bD\.?\s?C\.?(\s|$)/.test(t)) return { dc: true };
  if (/\bD\.?\s?S\.?(\s|$)/.test(t)) return { ds: true };
  if (/^(to|ao|al)\s+coda/i.test(t)) return { tocoda: true };
  if (/^coda$/i.test(t)) return { coda: true };
  if (above && /^(fine|fim)$/i.test(t)) return { fine: true };
  if (above && /^[123]\.$/.test(t)) return { volta: +t[0] };
  return null;
}

// Segue os símbolos e devolve a ordem em que os compassos são tocados.
function unroll(marks, n) {
  const m = i => marks[i] || {};
  const find = k => { for (let i = 0; i < n; i++) if (m(i)[k]) return i; return -1; };
  const order = [];
  let i = 0, pass = 1, start = 0, jumped = false;
  // quantas casas tem o trecho que começa aqui
  const casas = from => {
    let max = 2;
    for (let j = from; j < n; j++) { if (j > from && m(j).rs) break; max = Math.max(max, m(j).volta || 0); }
    return max;
  };
  while (i < n && order.length < 2000) {
    const x = m(i);
    if (x.rs && i !== start) { start = i; if (!jumped) pass = 1; }
    if (x.volta && x.volta !== (jumped ? casas(start) : pass)) {
      let j = i;
      while (j < n - 1 && !m(j).re && !m(j + 1).volta) j++;
      i = j + 1; continue;
    }
    order.push(i);
    if (jumped && x.fine) break;
    if (jumped && x.tocoda && find('coda') > i) { i = find('coda'); continue; }
    if (x.re && !jumped && pass < casas(start)) { pass++; i = start; continue; }
    if ((x.dc || x.ds) && !jumped) { jumped = true; i = x.ds ? Math.max(0, find('segno')) : 0; start = i; continue; }
    if ((x.re || x.volta) && !m(i + 1).volta) { pass = 1; start = i + 1; }
    i++;
  }
  return order;
}

const SYMBOLS = [['rs', '𝄆 Começo da repetição'], ['re', '𝄇 Fim da repetição (volta)'], ['v1', 'Casa 1'], ['v2', 'Casa 2'], ['v3', 'Casa 3'],
  ['segno', '𝄋 Segno'], ['ds', 'D.S.: voltar ao Segno'], ['dc', 'D.C.: voltar ao início'], ['tocoda', 'Pular para o Coda'], ['coda', '𝄌 Coda'], ['fine', 'Fine: acaba aqui']];
const BADGES = { rs: '𝄆', re: '𝄇', segno: '𝄋', ds: 'D.S.', dc: 'D.C.', tocoda: 'vai ao 𝄌', coda: '𝄌', fine: 'Fine' };

async function openScore(c, opts = {}) {
  closeViewer();
  const video = c.youtube && opts.video ? ytPlayer(c.youtube.id) : null;
  const song = !video && c.musicaId ? await DB.get('musicas', c.musicaId) : null;
  let list = [], order = [], cells = [], at = 0, playing = false, counting = 0, marking = false, metro = false, closed = false, raf = 0, next = 0, lock = null;
  let zoom = +localStorage.getItem('zoomPartitura') || 1;
  const bpm = () => Math.min(300, Math.max(20, +c.bpm || 80));
  // vale o escolhido na tela; senão o lido na partitura (até ali); senão o do cadastro
  const formulaAt = i => {
    if (c.formula) return c.formula;
    for (let k = i; k >= 0; k--) if (list[k]?.formula) return list[k].formula;
    return { 2: '2/4', 3: '3/4', 6: '6/8' }[c.tempos] || '4/4';
  };
  const tempos = () => pulses(formulaAt(order[at] || 0));
  const formula = h('select', { 'aria-label': 'Compasso', onchange: () => { c.formula = formula.value; save(); if (playing && !counting) { next = performance.now() + length(); clicks(); } show(false); } });
  const showFormula = () => {
    const now = formulaAt(order[at] || 0);
    const auto = list.some(m => m.formula);
    formula.replaceChildren(h('option', { value: '' }, c.formula ? (auto ? 'Automático' : 'Do cadastro') : `${now}${auto ? ' (lido)' : ''}`), ...FORMULAS.map(f => h('option', { value: f }, f)));
    formula.value = c.formula || '';
  };
  const save = () => DB.put('cifras', c);
  const pages = h('div', { id: 'pages', class: 'score' }, h('p', {}, 'Separando os compassos…'));
  const count = h('div', { id: 'count', hidden: true });
  const info = h('span', { class: 'mute' });
  const hint = h('div', { class: 'bar score-hint', hidden: true }, 'Toque num compasso para pôr ou tirar um símbolo.');
  const playBtn = h('button', { class: 'primary' }, '▶');

  const badges = () => cells.forEach((cell, i) => {
    const x = c.simbolos[i] || {};
    const text = Object.keys(BADGES).filter(k => x[k]).map(k => BADGES[k]).concat(x.volta ? `Casa ${x.volta}` : []).join(' ');
    cell.querySelector('.badge')?.remove();
    if (text) cell.append(h('span', { class: 'badge' }, text));
  });
  // marca só o acorde da vez; compasso sem acorde mantém o anterior
  function markChord(part = 0) {
    let k = at, mine = list[order[k]]?.chords, index = mine?.length ? Math.min(mine.length - 1, Math.floor(part * mine.length)) : -1;
    while (index < 0 && k > 0) { k--; mine = list[order[k]].chords; index = mine.length - 1; }
    const key = index < 0 ? '' : `${order[k]}:${index}`;
    const old = pages.querySelector('.chord-mark');
    if (old?.dataset.key === key) return;
    old?.remove();
    if (!key) return;
    const mark = h('div', { class: 'chord-mark' });
    Object.assign(mark.style, mine[index]);
    mark.dataset.key = key;
    cells[order[k]].append(mark);
  }
  function show(scroll = true) {
    const cell = cells[order[at]];
    info.textContent = cell ? `Compasso ${order[at] + 1} de ${list.length}` : '';
    playBtn.textContent = playing ? '⏸' : '▶';
    tempo.show(bpm());
    showFormula();
    if (!cell) return;
    markChord();
    if (scroll) pages.scrollTo({ top: Math.max(0, cell.parentElement.offsetTop - pages.offsetTop - pages.clientHeight * 0.25), behavior: 'smooth' });
  }
  // junta compassos enquanto couberem e estica a linha até a largura da tela
  function layout() {
    const W = Math.min(pages.clientWidth, 900) - 12, k = 6.2 * zoom / list[0].space, rows = [];
    let row = [], sum = 0;
    list.forEach((m, i) => {
      const w = m.canvas.width * k;
      if (row.length && sum + w > W * 1.12) { rows.push([row, sum]); row = []; sum = 0; }
      row.push(i); sum += w;
    });
    rows.push([row, sum]);
    pages.replaceChildren(...rows.map(([ids, width], r) => {
      const f = k * Math.min(W / width, r === rows.length - 1 ? 1 : 1.6);
      return h('div', { class: 'score-row' }, ids.map(i => {
        list[i].canvas.style.width = `${list[i].canvas.width * f}px`;
        return cells[i] = h('div', { class: 'measure', onclick: () => tap(i) }, list[i].canvas);
      }));
    }));
    badges(); show(false);
  }
  function refresh() { order = unroll(c.simbolos, list.length); at = Math.min(at, order.length - 1); badges(); show(false); }

  function tap(i) {
    if (!marking) { const k = order.indexOf(i); if (k >= 0) { at = k; next = performance.now() + 60000 / bpm() * tempos(); show(false); } return; }
    const x = c.simbolos[i] || {};
    const d = h('dialog', { class: 'song-dialog' });
    const boxes = SYMBOLS.map(([key, label]) => {
      const box = h('input', { type: 'checkbox', checked: key[0] === 'v' ? x.volta === +key[1] : !!x[key] });
      if (key[0] === 'v') box.onchange = () => boxes.forEach(([k2, b]) => { if (k2[0] === 'v' && b !== box) b.checked = false; });
      return [key, box, h('label', { class: 'check' }, box, label)];
    });
    d.onclose = () => d.remove();
    d.append(h('h2', {}, `Compasso ${i + 1}`), ...boxes.map(b => b[2]),
      h('div', { class: 'row' }, h('button', { class: 'go', onclick: () => {
        const value = {};
        for (const [key, box] of boxes) if (box.checked) { if (key[0] === 'v') value.volta = +key[1]; else value[key] = true; }
        c.simbolos = { ...c.simbolos, [i]: value };
        if (!Object.keys(value).length) delete c.simbolos[i];
        save(); refresh(); d.close();
      } }, 'Salvar'), h('button', { onclick: () => d.close() }, 'Cancelar')));
    document.body.append(d);
    d.showModal();
  }

  const length = () => 60000 / bpm() * tempos();
  function stop() {
    playing = false; counting = 0; count.hidden = true; cancelAnimationFrame(raf); Metro.stop();
    if (song && Player.id === song.id) Player.audio.pause();
    video?.pause();
    show(false);
  }
  const clicks = () => { if (metro) Metro.start(bpm, tempos, () => {}); else Metro.stop(); };
  const go = () => {
    next = performance.now() + length(); clicks();
    if (video) { if (!at) video.currentTime = 0; video.play(); }
    if (song) { Player.load(song); if (!at) Player.audio.currentTime = 0; Player.audio.play().catch(() => toast('Não consegui tocar o áudio.')); }
    show();
  };
  const frame = now => {
    if (!playing) return;
    if (counting) {
      if (now >= next) {
        counting--; next += 60000 / bpm();
        if (counting) { count.textContent = counting; Metro.sound(1); } else { count.hidden = true; go(); }
      }
    } else if (now >= next) {
      if (at + 1 >= order.length) { stop(); at = 0; return; }
      const before = tempos(); at++; next += length(); show();
      if (metro && tempos() !== before) clicks();
    } else markChord(1 - (next - now) / length());
    raf = requestAnimationFrame(frame);
  };
  playBtn.onclick = () => {
    if (!list.length) return;
    wakeAudio();
    if (playing) return stop();
    playing = true; counting = tempos() < 3 ? tempos() * 2 : tempos(); next = performance.now() + 60000 / bpm();
    count.textContent = counting; count.hidden = false; Metro.sound(2); show();
    raf = requestAnimationFrame(frame);
  };

  const setZoom = d => { zoom = Math.min(2.2, Math.max(0.6, zoom + d)); localStorage.setItem('zoomPartitura', zoom); if (list.length) layout(); };
  const setBpm = v => { c.bpm = String(Math.min(300, Math.max(20, Math.round(v)))); save(); show(false); if (playing && !counting) clicks(); };
  const tempo = bpmRow(setBpm, d => setBpm(bpm() + d), tapper(setBpm));
  const markBtn = h('button', { onclick: () => { stop(); marking = !marking; markBtn.classList.toggle('on', marking); hint.hidden = !marking; } }, '🔁 Símbolos');
  const metroBtn = h('button', { onclick: () => { wakeAudio(); metro = !metro; metroBtn.classList.toggle('on', metro); if (metro || !playing) clicks(); else Metro.stop(); } }, '⏱ Cliques');
  const viewer = h('div', { id: 'viewer' },
    h('div', { class: 'bar' },
      h('button', { onclick: () => closeViewer() }, '←'),
      h('b', { class: 'title' }, c.nome),
      markBtn,
      h('button', { onclick: async () => { stop(); const next2 = await editCifra(c); if (next2) openViewer(next2); } }, '✏️')),
    hint, videoArea(c, video, open => openViewer(c, { video: open, scroll: pages.scrollTop })), pages,
    h('div', { class: 'bar controls' }, playBtn, h('button', { onclick: () => { stop(); at = 0; pages.scrollTop = 0; show(false); } }, '⏮'), info),
    tempo.el,
    h('div', { class: 'bar tools' },
      h('button', { onclick: () => setZoom(-0.15) }, 'A−'), h('button', { onclick: () => setZoom(0.15) }, 'A+'),
      formula, metroBtn),
    count);
  document.body.append(viewer);
  document.body.classList.add('viewing');
  if (video) { video.mount(); video.play(); }
  closeViewer = () => {
    closed = true; stop(); video?.destroy(); viewer.remove(); document.body.classList.remove('viewing');
    lock?.release().catch(() => {});
    closeViewer = () => {};
    if (window.current === 'repertorio') TABS.repertorio.render($('#tab-repertorio'));
  };
  try { list = await scoreMeasures(c.file, c.ocr); } catch (e) { console.error(e); }
  if (closed) return;
  if (!list.length) return pages.replaceChildren(h('p', {}, 'Não achei os compassos neste PDF. Ele precisa ser uma partitura gerada por computador, não uma foto escaneada.'));
  if (!c.simbolos) { c.simbolos = {}; list.forEach((m, i) => { if (Object.keys(m.symbols).length) c.simbolos[i] = m.symbols; }); save(); }
  order = unroll(c.simbolos, list.length);
  layout();
  try { lock = await navigator.wakeLock?.request('screen'); } catch { /* a tela pode apagar */ }
}
