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
const STORES = ['cifras', 'musicas', 'eventos', 'estudo', 'autores'];
const dbReady = new Promise((res, rej) => {
  const r = indexedDB.open('minha-guitarra', 3);
  r.onupgradeneeded = () => [...STORES, 'arquivos'].forEach(s => r.result.objectStoreNames.contains(s) || r.result.createObjectStore(s, { keyPath: 'id' }));
  r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); res(r.result); };
  r.onerror = () => rej(r.error);
  r.onblocked = () => toast('Feche as outras janelas do app e abra de novo.');
});
async function tx(store, mode, fn) {
  const db = await dbReady;
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req && req.result);
    t.onerror = t.onabort = () => {
      console.error(t.error);
      toast(`Não consegui salvar (${t.error?.name || 'erro'}). Tente fechar e abrir o app.`);
      rej(t.error);
    };
  });
}
// Nomes vindos do celular às vezes chegam com os acentos embaralhados.
function fixName(name = '') {
  if (/[\u00c2-\u00df][\u0080-\u00bf]/.test(name) && !/[^\u0000-\u00ff]/.test(name)) {
    try { name = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(name, c => c.charCodeAt(0))); } catch { /* já estava certo */ }
  }
  return name.normalize('NFC');
}
// O iPhone falha ao regravar um arquivo lido do próprio banco. Por isso o arquivo
// mora em 'arquivos' e não é gravado de novo quando só o nome, o tom etc. mudam.
const stored = new WeakSet();
async function attach(item, file) {
  if (!item) return item;
  if (item.nome) item.nome = fixName(item.nome);
  if (item.file) return item; // gravado pela versão anterior: passa para 'arquivos' ao salvar
  if (item.temArquivo) {
    const f = file || (await tx('arquivos', 'readonly', o => o.get(item.id)))?.file;
    if (f) { item.file = f; stored.add(f); }
  }
  return item;
}
const DB = {
  async all(s) {
    const items = await tx(s, 'readonly', o => o.getAll());
    return Promise.all(items.map(i => attach(i)));
  },
  get: async (s, id) => attach(await tx(s, 'readonly', o => o.get(id))),
  async put(s, v) {
    const { file, ...meta } = v;
    if (file) {
      if (!stored.has(file)) {
        const copy = new File([await file.arrayBuffer()], file.name || 'arquivo', { type: file.type });
        await tx('arquivos', 'readwrite', o => o.put({ id: v.id, file: copy }));
        stored.add(file);
      }
      meta.temArquivo = true;
    }
    return tx(s, 'readwrite', o => o.put(meta));
  },
  async del(s, id) {
    await tx(s, 'readwrite', o => o.delete(id));
    await tx('arquivos', 'readwrite', o => o.delete(id));
  },
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const byName = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR');

// Janela de formulário: fields = [{k, label, type, value, options}]
// linha de lista: o nome é o botão principal; ao lado, só o lápis de editar
function listRow(name, open, edit, attrs = {}) {
  const pencil = h('button', { class: 'edit', title: 'Editar', 'aria-label': `Editar ${name}`, onclick: edit });
  pencil.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.5L16 4.5a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19 4 20zM14 6.5 17.5 10"/></svg>';
  return h('div', { class: 'list-row', ...attrs }, h('button', { class: 'name', onclick: open }, name), pencil);
}

function formDialog(title, fields, removeAsk) {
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
      if (f.accept) i.accept = f.accept;
      if (f.type === 'number') { i.min = f.min || 0; i.step = 'any'; }
      if (f.type !== 'file') i.value = f.value ?? '';
      inputs[f.k] = i;
      return h('label', { class: 'field' }, f.label, i);
    });
    let ok = false, removed = false;
    const d = h('dialog');
    const form = h('form', { onsubmit: e => { e.preventDefault(); ok = true; d.close(); } },
      h('h2', {}, title), rows,
      h('div', { class: 'row' },
        h('button', { class: 'primary' }, 'Salvar'),
        h('button', { type: 'button', onclick: () => d.close() }, 'Cancelar'),
        removeAsk ? h('button', { type: 'button', class: 'danger', style: 'margin-left:auto', onclick: () => { if (confirm(removeAsk)) { removed = true; d.close(); } } }, 'Apagar') : null));
    d.append(form);
    d.onclose = () => {
      d.remove();
      resolve(removed ? { apagar: true } : ok ? Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.type === 'file' ? i.files[0] : i.value.trim()])) : null);
    };
    document.body.append(d);
    d.showModal();
  });
}

// ---------- Abas ----------
const TABS = {};
function show(name) {
  if (!TABS[name]) name = backFromGoogle ? 'estudo' : 'repertorio'; // volta do login do Google vai para as aulas
  document.querySelectorAll('main section').forEach(s => (s.hidden = s.id !== 'tab-' + name));
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  if (window.current && window.current !== name) TABS[window.current].leave?.();
  window.current = name;
  location.hash = name;
  // todo menu começa do topo (de novo depois de montar, porque o conteúdo chega aos poucos)
  window.scrollTo(0, 0);
  Promise.resolve(TABS[name].render($('#tab-' + name))).then(() => window.scrollTo(0, 0));
}

// ---------- Cópia de segurança ----------
// Formato: 4 bytes (tamanho do índice) + índice em JSON + arquivos em sequência.
async function exportBackup() {
  const data = {}, blobs = [];
  for (const s of STORES) {
    data[s] = (await DB.all(s)).map(item => {
      if (!item.file) return item;
      const { file, temArquivo, ...rest } = item;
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
