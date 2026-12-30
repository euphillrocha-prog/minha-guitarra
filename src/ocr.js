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
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      const i = y * W + x, v = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.6 + px[i * 4 + 2] * 0.1;
      gray[i] = v; row += v;
      sum[(y + 1) * (W + 1) + x + 1] = sum[y * (W + 1) + x + 1] + row;
    }
  }
  // preto é o que está bem mais escuro que a vizinhança (assim a sombra não vira mancha)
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

// Erros típicos da leitura de acordes: a barra vira I/l/|, o sustenido vira H, it, f ou t.
function fixChord(token) {
  return token.replace(/^([A-G](?:#|b)?(?:m|7M|maj7|sus4?|add)?\d{0,2})[\/Il|1!]([A-G])(#|b|H|it|f|t|tt|ff)?$/,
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
    if (row.filter(w => isChord(fixChord(w.str))).length >= row.length * 0.7) row.forEach(w => (w.str = fixChord(w.str)));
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
async function readPhotos(files, progress) {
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
    texts.push(wordsToText(await readWords(p.canvas), p.canvas.width));
  }
  return { score: false, text: texts.filter(Boolean).join('\n\n') };
}
