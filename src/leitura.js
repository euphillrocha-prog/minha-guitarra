'use strict';
// ---------- Entender acordes e linhas de cifra ----------
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const MIX = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const pitch = n => (NOTES.indexOf(n) >= 0 ? NOTES.indexOf(n) : FLATS.indexOf(n));

const CHORD_RE = /^[A-G](#|b)?(maj|min|dim|aug|sus|add|m|M|º|°|ø|\+|-|#|b|\d{1,2}|\((?:[#b+\-]?\d{1,2}[M+\-]?|maj7|add\d{1,2}|no\d)(?:[\/,](?:[#b+\-]?\d{1,2}[M+\-]?))*\)|\/\d{1,2}[M+\-]?)*(\/[A-G](#|b)?)?$/;
const FILLER_RE = /^(\|:|:\||\|\|:|:\|\||→|->|:|\*+|\||\|\||%|-+|–|\.+|\/|\/\/|\(?\d+x\)?|\(?x\d+\)?|N\.?C\.?|\(|\))$/i;
// parte da música sozinha na linha, mesmo sem colchetes ou dois-pontos
const SECTION_RE = /^\s*(intro(dução)?|refr[ãa]o|pr[ée][ -]?refr[ãa]o|ponte|solo|interl[úu]dio|final|coro|(primeira|segunda|terceira) parte)\s*\d*\s*$/i;
const LABEL_RE = /^\s*(\[[^\]]{1,30}\]|(?:intro(?:dução)?|refr[ãa]o|pr[ée][ -]?refr[ãa]o|ponte|solo|verso|estrofe|parte \w+|final|interl[úu]dio|sa[íi]da|coro)\s*\d*\s*:)/i;
// nome de uma parte antes dos acordes, com ou sem dois-pontos
const PART_RE = /^\s*(\d[ªº]?\s*vez|bis|riff|base|passagem|instrumental|volta|intro(?:dução)?|refr[ãa]o|pr[ée][ -]?refr[ãa]o|ponte|solo|interl[úu]dio|final|coro|sa[íi]da)\s*\d*\s*:?(?=\s)/i;
const TAB_RE = /^\s*[A-Ga-g]?[#b]?\s*\|.*-{2,}|-{5,}.*\|/;

// Tira a pontuação em volta do acorde, sem estragar parênteses como em C7(9).
function bare(tok) {
  let t = tok.replace(/^[([|:]+(?=[A-G])/, '').replace(/[|\],.;:*]+$/, '');
  while (t.endsWith(')') && t.split(')').length > t.split('(').length) t = t.slice(0, -1);
  return t;
}
const isChord = tok => CHORD_RE.test(bare(tok));
function isChordLine(line) {
  // recados no meio dos acordes, como (Bis), (Refrão) ou "1ª vez:", não impedem de reconhecer a linha
  const rest = line.replace(LABEL_RE, ' ').replace(PART_RE, ' ')
    .replace(/(^|\s)\(([^()]*)\)/g, (all, space, inside) => (inside.split(/\s+/).some(isChord) ? all : space)).trim();
  if (!rest || TAB_RE.test(line)) return false;
  const toks = rest.split(/\s+/);
  return toks.some(isChord) && toks.every(t => isChord(t) || FILLER_RE.test(t));
}

const BASS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']; // baixos: D/F#, E/G#
function shiftNote(note, n, table) { return n % 12 ? table[(pitch(note) + n + 120) % 12] : note; }
function transposeChord(chord, n) {
  if (!(n % 12)) return chord;
  return chord.replace(/(^[([|]*|\/)([A-G][#b]?)/g, (_, pre, note) => pre + shiftNote(note, n, pre === '/' ? BASS : MIX));
}

// Notas (em semitons a partir da tônica) que formam o acorde.
function parseChord(chord) {
  const m = bare(chord).match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/);
  if (!m || !CHORD_RE.test(bare(chord))) return null;
  const root = pitch(m[1]);
  let s = m[2].replace(/[()\s,]/g, '/');
  let third = 4, fifth = 7;
  const extra = new Set();
  if (/^(m(?!aj)|min|-)/.test(s)) third = 3;
  if (/dim|º|°/.test(s)) { third = 3; fifth = 6; extra.add(9); }
  if (/ø/.test(s)) { third = 3; fifth = 6; extra.add(10); }
  if (/aug|^\+|#5|5\+|\+5/.test(s)) fifth = 8;
  if (/b5|5-|-5/.test(s)) fifth = 6;
  if (/sus2/.test(s)) third = 2;
  else if (/sus|^4|\/4/.test(s)) third = 5;
  if (/^5$/.test(s)) third = null;
  if (/7M|M7|maj7|maj9|7\+/.test(s)) extra.add(11);
  else if (/7/.test(s) && !/dim|º|°|ø/.test(s)) extra.add(10);
  if (/6/.test(s)) extra.add(9);
  if (/b9|9-/.test(s)) extra.add(1);
  else if (/#9|9\+/.test(s)) extra.add(3);
  else if (/9/.test(s) || (/(^|\/)2/.test(s) && third !== 2)) extra.add(2);
  if (/11/.test(s)) extra.add(5);
  if (/13/.test(s)) extra.add(9);
  const tones = [0, third, fifth, ...extra].filter(x => x !== null);
  return { root, bass: m[3] ? pitch(m[3]) : root, tones: [...new Set(tones)], minor: third === 3 };
}

// ---------- Transformar o texto da cifra em blocos para mostrar ----------
function parseSheet(text) {
  const lines = text.replace(/\r/g, '').replace(/\t/g, '    ').split('\n');
  const blocks = [];
  const tokens = l => [...l.matchAll(/\S+/g)].map(m => ({ pos: m.index, text: m[0], chord: isChord(m[0]) }));
  for (let i = 0; i < lines.length; i++) {
    const from = i, add = b => blocks.push({ ...b, from, to: i });
    let line = lines[i].replace(/\s+$/, '');
    if (!line.trim()) { add({ type: 'gap' }); continue; }
    if (/^\s*tom\s*:\s*[A-G][#b]?m?\s*$/i.test(line)) continue; // o tom aparece em Ajustes, já transposto
    if (TAB_RE.test(line)) {
      const tab = [line];
      while (i + 1 < lines.length && TAB_RE.test(lines[i + 1])) tab.push(lines[++i]);
      add({ type: 'tab', text: tab.join('\n') });
      continue;
    }
    if (SECTION_RE.test(line)) { add({ type: 'label', text: line.trim() }); continue; }
    const label = line.match(LABEL_RE);
    if (label) {
      add({ type: 'label', text: label[1].replace(/^\[|\]$|:$/g, '') });
      line = ' '.repeat(label[0].length) + line.slice(label[0].length);
      if (!line.trim()) continue;
    }
    if (isChordLine(line)) {
      const next = (lines[i + 1] || '').replace(/\s+$/, '');
      if (next.trim() && !isChordLine(next) && !TAB_RE.test(next) && !LABEL_RE.test(next) && !SECTION_RE.test(next)) {
        i++;
        add({ type: 'line', lyric: next, chords: tokens(line) });
      } else {
        add({ type: 'chords', chords: tokens(line.trim()) });
      }
    } else add({ type: 'line', lyric: line, chords: [] });
  }
  return blocks;
}

// Divide uma linha em palavras, e cada palavra nos pontos em que entra um acorde.
// Assim a letra quebra para caber na tela sem o acorde sair do lugar.
function splitLine(lyric, chords) {
  const last = chords.length ? chords[chords.length - 1].pos + 1 : 0;
  const text = lyric.padEnd(last);
  const at = new Map(chords.map(c => [c.pos, c]));
  const words = [];
  let word = [], piece = null;
  for (let i = 0; i < text.length; i++) {
    const newWord = i > 0 && text[i - 1] === ' ' && text[i] !== ' ';
    if (newWord || (at.has(i) && text[i] === ' ' && text[i - 1] === ' ')) { if (word.length) words.push(word); word = []; piece = null; }
    if (!piece || at.has(i)) { piece = { chord: at.get(i) || null, text: '' }; word.push(piece); }
    piece.text += text[i];
  }
  if (word.length) words.push(word);
  return words;
}

// ---------- Ler o PDF e reconstruir o texto, com o acorde em cima da sílaba certa ----------
async function pdfToText(file) {
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
  const out = [];
  const measure = document.createElement('canvas').getContext('2d');
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const width = page.getViewport({ scale: 1 }).width;
    const tc = await page.getTextContent();
    const items = tc.items.filter(i => i.str.trim()).map(i => ({
      str: i.str, x: i.transform[4], y: i.transform[5], w: i.width,
      size: Math.hypot(i.transform[2], i.transform[3]) || i.height || 10,
      font: tc.styles[i.fontName]?.fontFamily || 'sans-serif',
    }));
    for (const column of columns(items, width)) out.push(...layout(column, measure), '');
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Cifras em duas colunas: lê primeiro a da esquerda inteira.
function columns(items, width) {
  for (let g = width * 0.4; g <= width * 0.65; g += 4) {
    const crossing = items.filter(i => i.x < g && i.x + i.w > g);
    const right = items.filter(i => i.x >= g);
    if (crossing.length > 2 || right.length < items.length * 0.25) continue;
    const start = Math.min(...right.map(i => i.x));
    if (right.filter(i => Math.abs(i.x - start) < 4).length >= 5)
      return [[...crossing, ...items.filter(i => i.x + i.w <= g && !crossing.includes(i))], right];
  }
  return [items];
}

function layout(items, measure) {
  if (!items.length) return [];
  const rows = [];
  for (const it of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row.y - it.y) < it.size * 0.45) row.items.push(it);
    else rows.push({ y: it.y, items: [it] });
  }
  const margin = Math.min(...items.map(i => i.x));
  for (const row of rows) {
    row.text = ''; row.xs = []; // xs: posição na página de cada letra
    let end = margin;
    for (const it of row.items.sort((a, b) => a.x - b.x)) {
      measure.font = `${it.size}px ${it.font}`;
      const total = measure.measureText(it.str).width || 1;
      const xAt = k => it.x + it.w * measure.measureText(it.str.slice(0, k)).width / total;
      const space = it.size * (/mono/i.test(it.font) ? 0.6 : 0.3);
      const gap = it.x - end;
      if (gap > space * 0.5) {
        const k = Math.max(1, Math.round(gap / space));
        for (let j = 0; j < k; j++) { row.text += ' '; row.xs.push(end + j * gap / k); }
      }
      for (let k = 0; k < it.str.length; k++) { row.text += it.str[k]; row.xs.push(xAt(k)); }
      end = it.x + it.w;
      row.space = space; row.size = it.size;
    }
    row.end = end;
  }
  const lines = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i], next = rows[i + 1];
    if (i && rows[i - 1].y - row.y > row.size * 1.9) lines.push('');
    if (isChordLine(row.text) && next && !isChordLine(next.text) && !TAB_RE.test(next.text) &&
        !LABEL_RE.test(next.text) && row.y - next.y < row.size * 2.2) {
      let chordLine = '';
      for (const m of row.text.matchAll(/\S+/g)) {
        const x = row.xs[m.index];
        let pos = next.xs.findIndex((cx, k) => (cx + (next.xs[k + 1] ?? next.end)) / 2 > x);
        if (pos < 0) pos = next.text.length + Math.max(0, Math.round((x - next.end) / next.space));
        pos = Math.max(pos, chordLine ? chordLine.length + 1 : 0);
        chordLine = chordLine.padEnd(pos) + m[0];
      }
      lines.push(chordLine, next.text.replace(/\s+$/, ''));
      i++;
    } else lines.push(row.text.replace(/\s+$/, ''));
  }
  return lines;
}

// "Tom: G" escrito no PDF, ou o último acorde da música como palpite.
function findKeyInText(text) {
  const m = text.match(/\btom\s*:?\s*([A-G][#b]?m?)(?![\wÀ-ú])/i);
  return m ? m[1][0].toUpperCase() + m[1].slice(1) : '';
}
