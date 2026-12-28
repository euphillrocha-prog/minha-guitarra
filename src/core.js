'use strict';
const $ = (s, el = document) => el.querySelector(s);

// Cria elementos sem usar innerHTML (os nomes digitados nunca viram código).
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith('on')) el[k] = v;
    else if (k === 'class') el.className = v;
    else if (k in el) el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
  return el;
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 3500);
}

// ---------- Banco de dados local (IndexedDB) ----------
const STORES = ['cifras', 'musicas', 'eventos', 'estudo'];
const dbReady = new Promise((res, rej) => {
  const r = indexedDB.open('minha-guitarra', 1);
  r.onupgradeneeded = () => STORES.forEach(s => r.result.createObjectStore(s, { keyPath: 'id' }));
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
async function tx(store, mode, fn) {
  const db = await dbReady;
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req && req.result);
    t.onerror = t.onabort = () => {
      toast('Não consegui salvar. O espaço do navegador pode estar cheio.');
      rej(t.error);
    };
  });
}
const DB = {
  all: s => tx(s, 'readonly', o => o.getAll()),
  get: (s, id) => tx(s, 'readonly', o => o.get(id)),
  put: (s, v) => tx(s, 'readwrite', o => o.put(v)),
  del: (s, id) => tx(s, 'readwrite', o => o.delete(id)),
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const byName = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR');

// Janela de formulário: fields = [{k, label, type, value, options}]
function formDialog(title, fields) {
  return new Promise(resolve => {
    const inputs = {};
    const rows = fields.map(f => {
      let i;
      if (f.type === 'select') i = h('select', {}, f.options.map(([v, t]) => h('option', { value: v }, t)));
      else if (f.type === 'textarea') i = h('textarea');
      else i = h('input', { type: f.type || 'text' });
      if (f.mono) { i.className = 'mono'; i.wrap = 'off'; i.spellcheck = false; }
      if (f.hint) i.placeholder = f.hint;
      if (f.required) i.required = true;
      if (f.type === 'number') { i.min = f.min || 0; i.step = 'any'; }
      i.value = f.value ?? '';
      inputs[f.k] = i;
      return h('label', { class: 'field' }, f.label, i);
    });
    let ok = false;
    const d = h('dialog');
    const form = h('form', { onsubmit: e => { e.preventDefault(); ok = true; d.close(); } },
      h('h2', {}, title), rows,
      h('div', { class: 'row' },
        h('button', { class: 'primary' }, 'Salvar'),
        h('button', { type: 'button', onclick: () => d.close() }, 'Cancelar')));
    d.append(form);
    d.onclose = () => {
      d.remove();
      resolve(ok ? Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value.trim()])) : null);
    };
    document.body.append(d);
    d.showModal();
  });
}

// ---------- Abas ----------
const TABS = {};
function show(name) {
  if (!TABS[name]) name = 'estudo';
  document.querySelectorAll('main section').forEach(s => (s.hidden = s.id !== 'tab-' + name));
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  if (window.current && window.current !== name) TABS[window.current].leave?.();
  window.current = name;
  location.hash = name;
  TABS[name].render($('#tab-' + name));
}

// ---------- Cópia de segurança ----------
// Formato: 4 bytes (tamanho do índice) + índice em JSON + arquivos em sequência.
async function exportBackup() {
  const data = {}, blobs = [];
  for (const s of STORES) {
    data[s] = (await DB.all(s)).map(item => {
      if (!item.file) return item;
      const { file, ...rest } = item;
      blobs.push(file);
      return { ...rest, _file: { size: file.size, type: file.type } };
    });
  }
  const index = new TextEncoder().encode(JSON.stringify({ app: 'minha-guitarra', data }));
  const len = new Uint32Array([index.length]);
  const name = `minha-guitarra-${new Date().toISOString().slice(0, 10)}.guitarra`;
  const blob = new Blob([len, index, ...blobs]);
  const files = [new File([blob], name, { type: 'text/plain' })];
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  toast('Cópia criada. Guarde esse arquivo em um lugar seguro.');
}
async function importBackup(file) {
  try {
    const len = new Uint32Array(await file.slice(0, 4).arrayBuffer())[0];
    const index = JSON.parse(await file.slice(4, 4 + len).text());
    if (index.app !== 'minha-guitarra') throw new Error('formato');
    let offset = 4 + len;
    for (const s of STORES) {
      for (const item of index.data[s] || []) {
        if (item._file) {
          item.file = file.slice(offset, offset + item._file.size, item._file.type);
          offset += item._file.size;
          delete item._file;
        }
        if (offset > file.size) throw new Error('incompleto');
        await DB.put(s, item);
      }
    }
    toast('Cópia restaurada.');
    show(window.current);
  } catch (e) {
    console.error(e);
    toast('Não consegui ler essa cópia. O arquivo pode estar incompleto.');
  }
}
