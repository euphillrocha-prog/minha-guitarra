'use strict';
// ---------- Ler fotos: limpar, endireitar e reconhecer o texto, tudo dentro do aparelho ----------

// Foto -> página em preto e branco, sem sombra e reta.
async function cleanPhoto(file) {
  const url = URL.createObjectURL(file), img = new Image();
  img.src = url;
  await img.decode();
  URL.revokeObjectURL(url);
  const k = Math.min(2000, Math.max(1600, img.naturalWidth)) / img.naturalWidth;
  const W = Math.round(img.naturalWidth * k), H = Math.round(img.naturalHeight * k);
  const canvas = h('canvas', { width: W, height: H }), ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(img, 0, 0, W, H);
  const data = ctx.getImageData(0, 0, W, H), px = data.data;
  const gray = new Uint8Array(W * H), sum = new Float64Array((W + 1) * (H + 1));
  // print de tela com fundo escuro: inverte, para virar tinta escura no papel claro
  let light = 0;
  for (let i = 0; i < W * H; i += 16) light += px[i * 4] * 0.3 + px[i * 4 + 1] * 0.6 + px[i * 4 + 2] * 0.1 > 110 ? 1 : 0;
  const invert = light < W * H / 16 * 0.4;
  if (invert) for (let i = 0; i < W * H * 4; i += 4) { px[i] = 255 - px[i]; px[i + 1] = 255 - px[i + 1]; px[i + 2] = 255 - px[i + 2]; }
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      const i = y * W + x, v = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.6 + px[i * 4 + 2] * 0.1;
      gray[i] = v; row += v;
      sum[(y + 1) * (W + 1) + x + 1] = sum[y * (W + 1) + x + 1] + row;
    }
  }
  // preto é o que está bem mais escuro que a vizinhança (assim a sombra não vira mancha)
  const levels = new Uint32Array(32);
  for (let i = 0; i < W * H; i++) levels[gray[i] >> 3]++;
  const screenshot = Math.max(...levels) > W * H * 0.55; // um fundo de uma cor só
  if (screenshot) {
    for (let i = 0; i < W * H; i++) {
      px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = gray[i]; px[i * 4 + 3] = 255;
    }
    eraseButtons(px, W, H);
    ctx.putImageData(data, 0, 0);
    return canvas;
  }
  const r = Math.round(W / 60), dark = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
    const mean = (sum[y1 * (W + 1) + x1] - sum[y0 * (W + 1) + x1] - sum[y1 * (W + 1) + x0] + sum[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    const i = y * W + x, black = gray[i] < mean * 0.85;
    if (black) dark.push(x, y);
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = black ? 0 : 255; px[i * 4 + 3] = 255;
  }
  ctx.putImageData(data, 0, 0);
  // endireita: no ângulo certo, as linhas ficam concentradas em poucas fileiras
  const step = Math.max(1, Math.floor(dark.length / 2 / 60000)) * 2;
  const score = deg => {
    const t = Math.tan(deg * Math.PI / 180), rows = new Float64Array(H * 2);
    for (let i = 0; i < dark.length; i += step) rows[Math.round(dark[i + 1] - dark[i] * t + H / 2)]++;
    return rows.reduce((s, v) => s + v * v, 0);
  };
  let best = 0, top = score(0);
  const search = (from, to, by) => { for (let a = from; a <= to + 1e-9; a += by) { const s = score(a); if (s > top) { top = s; best = a; } } };
  search(-7, 7, 0.5); search(best - 0.5, best + 0.5, 0.05);
  if (Math.abs(best) < 0.04) return canvas;
  const straight = h('canvas', { width: W, height: H }), c2 = straight.getContext('2d', { willReadFrequently: true });
  c2.fillStyle = '#fff'; c2.fillRect(0, 0, W, H);
  c2.translate(W / 2, H / 2); c2.rotate(-best * Math.PI / 180); c2.drawImage(canvas, -W / 2, -H / 2);
  return straight;
}

// Botão flutuante no print (o "play" do Cifra Club): mancha grande e cheia no canto direito.
function eraseButtons(px, W, H) {
  const seen = new Uint8Array(W * H), from = Math.round(W * 0.82), min = W * 0.028;
  for (let y = 0; y < H; y++) for (let x = from; x < W; x++) {
    if (seen[y * W + x] || px[(y * W + x) * 4] >= 160) continue;
    const spots = [y * W + x];
    let x0 = x, x1 = x, y0 = y, y1 = y;
    seen[y * W + x] = 1;
    for (let n = 0; n < spots.length; n++) {
      const i = spots[n], cx = i % W, cy = (i - cx) / W;
      x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy);
      for (const j of [cx > 0 ? i - 1 : i, cx < W - 1 ? i + 1 : i, i - W, i + W]) {
        if (j >= 0 && j < W * H && !seen[j] && px[j * 4] < 160) { seen[j] = 1; spots.push(j); }
      }
    }
    const w = x1 - x0 + 1, hh = y1 - y0 + 1;
    if (w > min && hh > min && spots.length > w * hh * 0.4) {
      for (let cy = Math.max(0, y0 - 4); cy <= Math.min(H - 1, y1 + 4); cy++) for (let cx = Math.max(0, x0 - 4); cx <= Math.min(W - 1, x1 + 4); cx++) {
        const i = (cy * W + cx) * 4; px[i] = px[i + 1] = px[i + 2] = 255;
      }
    }
  }
}

function loadScript(src) {
  return new Promise((res, rej) => document.head.append(h('script', { src, onload: res, onerror: () => rej(new Error('sem ' + src)) })));
}
let ocrWorker = null;
async function ocr() {
  if (ocrWorker) return ocrWorker;
  const base = new URL('vendor/ocr/', location.href).href;
  if (!window.Tesseract) await loadScript(base + 'tesseract.min.js');
  ocrWorker = await Tesseract.createWorker('por', 1, {
    workerPath: base + 'worker.min.js', corePath: base + 'tesseract-core-simd-lstm.wasm.js', langPath: base.slice(0, -1), workerBlobURL: false,
  });
  return ocrWorker;
}

// Palavras de uma página já limpa, com a posição de cada uma.
async function readWords(canvas, mode = '3') {
  const worker = await ocr();
  await worker.setParameters({ tessedit_pageseg_mode: mode, preserve_interword_spaces: '1' });
  const { data } = await worker.recognize(canvas, {}, { blocks: true });
  const words = [];
  for (const block of data.blocks || []) for (const par of block.paragraphs) for (const line of par.lines) {
    for (const w of line.words) if (w.text.trim() && (w.confidence > 25 || isChord(fixChord(w.text.trim())))) words.push({ str: w.text.trim(), ...w.bbox, line: line.bbox });
  }
  return words;
}

// Cifra: separa as linhas de texto pela tinta e lê uma de cada vez (acorde solto não se perde).
async function readLines(canvas, progress) {
  const W = canvas.width, H = canvas.height, data = canvas.getContext('2d').getImageData(0, 0, W, H).data;
  const ink = y => { let n = 0; for (let x = 0; x < W; x++) if (data[(y * W + x) * 4] < 128) n++; return n; };
  const rows = [];
  for (let y = 0, start = -1; y <= H; y++) {
    const on = y < H && ink(y) > 1 && ink(y) < W * 0.6;
    if (on && start < 0) start = y;
    else if (!on && start >= 0) { if (y - start > 8 && y - start < H / 8) rows.push({ y0: start, y1: y }); start = -1; }
  }
  const words = [];
  for (const [i, row] of rows.entries()) {
    if (!(i % 10)) progress(Math.round(i / rows.length * 100));
    const height = row.y1 - row.y0, pad = Math.round(height * 0.5);
    // cada grupo de letras é lido com o seu lugar; espaços grandes separam os grupos
    const used = [];
    for (let x = 0; x < W; x++) {
      let n = 0;
      for (let y = row.y0; y < row.y1; y++) if (data[(y * W + x) * 4] < 128) n++;
      if (!n) continue;
      const last = used[used.length - 1];
      if (last && x - last.x1 <= height * 0.9) last.x1 = x; else used.push({ x0: x, x1: x });
    }
    const line = { x0: used[0]?.x0 || 0, x1: used[used.length - 1]?.x1 || 0, y0: row.y0, y1: row.y1 };
    for (const part of used) {
      const width = part.x1 - part.x0 + 1;
      if (width < 4) continue;
      const read = async (target, mode = '7') => {
        const k = Math.max(1, target / height);
        const crop = h('canvas', { width: Math.round((width + pad * 2) * k), height: Math.round((height + pad * 2) * k) }), ctx = crop.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, crop.width, crop.height);
        ctx.drawImage(canvas, part.x0, row.y0, width, height, pad * k, pad * k, width * k, height * k);
        return (await readWords(crop, mode))
          .filter(w => /[\p{L}\p{N}|%-]/u.test(w.str)) // setinhas e sujeira
          .map(w => ({ str: w.str, x0: part.x0 + w.x0 / k - pad, x1: part.x0 + w.x1 / k - pad, y0: row.y0, y1: row.y1, line }));
      };
      let found = await read(64);
      // pedaço curto (um acorde): lê em três tamanhos e fica com o que mais se repete
      if (width < height * 6) {
        const tries = [found, await read(44), await read(96)];
        const text = t => t.map(w => fixChord(w.str)).join(' ');
        const points = t => (t.length ? tries.filter(o => text(o) === text(t)).length * 2 + (t.every(w => isChord(fixChord(w.str))) ? 1 : 0) : 0);
        found = tries.reduce((best, t) => (points(t) > points(best) ? t : best));
      }
      if (!found.length) found = await read(64, '8');
      if (!found.length) found = await read(96, '13');
      words.push(...found);
    }
  }
  return words;
}

// Prints seguidos repetem um pedaço: tira do começo de um o que já veio no fim do anterior.
function joinPages(texts) {
  const flat = l => l.replace(/\s+/g, '').toLowerCase();
  // linhas quase iguais (a leitura pode trocar uma letra ou perder uma palavra)
  const pairs = t => new Set([...t].map((c, i) => c + (t[i + 1] || '')));
  const alike = (a, b) => { if (a === b) return true; const x = pairs(a), y = pairs(b); return 2 * [...x].filter(v => y.has(v)).length / (x.size + y.size) > 0.75; };
  let all = [];
  for (const text of texts.filter(Boolean)) {
    const lines = text.split('\n');
    const tail = all.map(flat).filter(Boolean), head = lines.map((l, i) => [flat(l), i]).filter(x => x[0]);
    let cut = 0;
    for (let skip = 0; skip <= 2 && !cut; skip++) {
      for (let n = Math.min(14, head.length - skip, tail.length); n >= 2; n--) {
        const same = head.slice(skip, skip + n).filter((x, i) => alike(x[0], tail[tail.length - n + i])).length;
        if (same >= n * 0.8) { cut = head[skip + n - 1][1] + 1; break; }
      }
    }
    all = all.concat(all.length ? [''] : [], lines.slice(cut));
  }
  return all.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Erros típicos da leitura de acordes: a barra vira I/l/|, o sustenido vira H, it, f ou t.
function fixChord(token) {
  return token.replace(/^6(?=$|m|7|\/)/, 'G')
    .replace(/^([A-G][#b]?)\/7?(?=sus)/, '$17').replace(/^([A-G][#b]?)7\/(?=sus)/, '$17')
    .replace(/^([A-G][#b]?)\/7?$/, '$17').replace(/^([A-G][#b]?m7)\/7$/, '$1').replace(/^([A-G])[tH#]{1,2}[o°º]$/, '$1#º').replace(/^Cc$/, 'C')
    .replace(/^([A-G](?:#|b)?(?:m|7M|maj7|sus4?|add)?\d{0,2})[\/Il|1!]([A-G])(#|b|H|it|f|t|tt|ff)?$/,
    (_, chord, bass, sign) => `${chord}/${bass}${sign ? (sign === 'b' ? 'b' : '#') : ''}`)
    .replace(/^([A-G])(H|tt)(m?\d*)$/, '$1#$3');
}

// Palavras da foto -> texto da cifra, com o acorde em cima da sílaba certa (mesmo caminho do PDF).
function wordsToText(words, width) {
  if (!words.length) return '';
  // tamanho da letra pela largura média, para o espaço entre palavras sair certo
  const widths = words.filter(w => w.str.length > 2).map(w => (w.x1 - w.x0) / w.str.length).sort((a, b) => a - b);
  const size = (widths[widths.length >> 1] || 20) / 0.5;
  // numa linha em que quase tudo é acorde, conserta os que foram lidos errado
  const rows = new Map();
  for (const w of words) rows.set(w.line, [...(rows.get(w.line) || []), w]);
  for (const row of rows.values()) {
    if (row.filter(w => isChord(fixChord(w.str))).length >= row.length * 0.6) row.forEach(w => (w.str = fixChord(w.str)));
  }
  const items = words.map(w => ({ str: w.str.replace(/[‘’´`]/g, "'"), x: w.x0, y: -(w.line.y0 + w.line.y1) / 2, w: w.x1 - w.x0, size, font: 'sans-serif' }));
  const measure = h('canvas').getContext('2d'), out = [];
  for (const column of columns(items, width)) out.push(...layout(column, measure), '');
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Onde estão os acordes: blocos de tinta acima de cada pentagrama (só a posição importa para marcar).
function chordBlobs(canvas, score) {
  const W = canvas.width, data = canvas.getContext('2d').getImageData(0, 0, W, canvas.height).data;
  const dark = (x, y) => data[(y * W + x) * 4] < 170;
  const out = [];
  for (const sys of score?.systems || []) {
    const staff = sys.staves[0], space = staff.space, top = sys.top, bottom = staff.top - 2;
    const seen = new Set(), pieces = [];
    for (let y = top; y <= bottom; y++) for (let x = staff.left; x < Math.min(W, staff.right); x++) {
      if (seen.has(y * W + x) || !dark(x, y)) continue;
      // um pedaço de tinta: todos os pontos pretos que se encostam
      const piece = { x0: x, x1: x, y0: y, y1: y }, queue = [[x, y]];
      seen.add(y * W + x);
      while (queue.length) {
        const [cx, cy] = queue.pop();
        piece.x0 = Math.min(piece.x0, cx); piece.x1 = Math.max(piece.x1, cx); piece.y0 = Math.min(piece.y0, cy); piece.y1 = Math.max(piece.y1, cy);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || nx >= W || ny < top || ny > bottom || seen.has(ny * W + nx) || !dark(nx, ny)) continue;
          seen.add(ny * W + nx); queue.push([nx, ny]);
        }
      }
      // o que desce até o pentagrama é haste ou nota; o muito largo é ligadura ou barra
      if (piece.y1 < bottom - 1 && piece.x1 - piece.x0 < space * 4 && piece.y1 - piece.y0 < space * 5) pieces.push(piece);
    }
    // junta letras vizinhas e acordes empilhados (C sobre F)
    const blobs = [];
    for (const piece of pieces.sort((a, b) => a.x0 - b.x0)) {
      const near = blobs.find(b => piece.x0 - b.x1 < space * 0.6 && b.x0 - piece.x1 < space * 0.6 && piece.y0 - b.y1 < space * 0.6 && b.y0 - piece.y1 < space * 0.6);
      if (near) Object.assign(near, { x0: Math.min(near.x0, piece.x0), x1: Math.max(near.x1, piece.x1), y0: Math.min(near.y0, piece.y0), y1: Math.max(near.y1, piece.y1) });
      else blobs.push({ ...piece });
    }
    // fora: o número do compasso no começo da linha e sujeiras pequenas
    out.push(...blobs.filter(b => b.x0 > staff.left + space * 1.5 && b.y1 - b.y0 > space * 0.6 && b.x1 - b.x0 > space * 0.35));
  }
  return out;
}

// Lê as fotos de uma música: cifra (volta o texto) ou partitura (volta as páginas e as palavras).
async function readPhotos(files, progress, overlap = true) {
  const pages = [];
  for (const [i, file] of files.entries()) {
    progress(`Lendo a foto ${i + 1} de ${files.length}…`);
    const canvas = await cleanPhoto(file);
    const { width, height } = canvas;
    const staves = analyzeScore(canvas.getContext('2d').getImageData(0, 0, width, height).data, width, height);
    pages.push({ canvas, systems: staves?.systems.length || 0, found: staves });
  }
  if (pages.some(p => p.systems >= 2)) {
    const words = [];
    for (const [i, p] of pages.entries()) {
      progress(`Lendo os acordes da partitura (${i + 1} de ${pages.length})…`);
      const found = await readWords(p.canvas, '11');
      // as palavras servem para os símbolos (D.C., Fine, casas); os acordes são achados pela tinta
      words.push({ width: p.canvas.width, words: found.map(({ line, ...w }) => w), chords: chordBlobs(p.canvas, p.found) });
    }
    return { score: true, canvases: pages.map(p => p.canvas), words };
  }
  const texts = [];
  for (const [i, p] of pages.entries()) {
    progress(`Lendo a cifra (${i + 1} de ${pages.length})…`);
    texts.push(wordsToText(await readLines(p.canvas, n => progress(`Lendo a cifra (${i + 1} de ${pages.length}): ${n}%`)), p.canvas.width));
  }
  return { score: false, text: overlap ? joinPages(texts) : texts.filter(Boolean).join('\n\n') };
}
