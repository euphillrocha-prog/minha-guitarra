'use strict';
// ---------- Aulas particulares ----------
// A lista (nomes e endereços no Google Drive) é importada de um arquivo e fica só neste aparelho.
// Os vídeos continuam no Drive e só abrem para quem tem permissão lá.
function readCourses(data) {
  const ok = a => a && typeof a.t === 'string' && /^[\w-]{10,}$/.test(a.id);
  if (!Array.isArray(data?.cursos)) throw new Error('Este não é um arquivo de aulas.');
  return data.cursos.map(c => ({ nome: String(c.nome), modulos: c.modulos.map(m => ({ nome: String(m.nome), aulas: m.aulas.filter(ok) })) }));
}

// Aulas baixadas: o arquivo fica em 'arquivos' e a ficha em 'estudo', com o mesmo id (DB.del apaga os dois).
const offlineKey = id => 'offline:' + id;
const mega = n => (n >= 1e9 ? (n / 1e9).toFixed(1).replace('.', ',') + ' GB' : Math.max(1, Math.round(n / 1e6)) + ' MB');
const storedFile = async key => (await tx('arquivos', 'readonly', o => o.get(key)))?.file;
let lessonUrl = '';
// No iPhone/iPad o player do Drive não recebe o login do Google dentro do app: abre fora.
const NO_EMBED = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

async function keepLesson(lesson, file) {
  const key = offlineKey(lesson.id);
  navigator.storage?.persist?.(); // pede ao celular para não limpar sozinho
  await tx('arquivos', 'readwrite', o => o.put({ id: key, file }));
  const meta = { id: key, nome: file.name, tipo: file.type, tamanho: file.size };
  await DB.put('estudo', meta);
  return meta;
}

function localMedia(lesson, meta, file) {
  URL.revokeObjectURL(lessonUrl);
  const type = meta.tipo || file.type, name = meta.nome.toLowerCase();
  lessonUrl = URL.createObjectURL(file);
  if (type.startsWith('video') || /\.(mov|mp4|m4v|webm)$/.test(name)) return h('video', { src: lessonUrl, controls: true, playsInline: true });
  if (type.startsWith('audio')) return h('audio', { src: lessonUrl, controls: true });
  if (type.startsWith('image')) return h('img', { src: lessonUrl, alt: lesson.t });
  if (type === 'application/pdf') return h('iframe', { src: lessonUrl, title: lesson.t });
  return h('a', { class: 'button', href: lessonUrl, download: meta.nome }, 'Abrir arquivo');
}

async function renderLessons(el, done, section) {
  const saved = (await DB.all('estudo')).find(x => x.id === 'aulas:cursos');
  const input = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    try {
      const cursos = readCourses(JSON.parse(await input.files[0].text()));
      await DB.put('estudo', { id: 'aulas:cursos', cursos });
      toast('Aulas adicionadas.');
      el.replaceChildren();
      renderLessons(el, done, section);
    } catch (e) { toast('Não consegui ler o arquivo de aulas.'); }
  } });
  const choose = label => h('button', { class: saved ? 'ghost' : 'primary', onclick: () => input.click() }, label);
  if (!saved) {
    el.append(h('div', { class: 'card' }, h('p', {}, 'Suas aulas não ficam dentro do app público. Importe o arquivo "minhas-aulas.json" uma vez e a lista aparece aqui, só neste aparelho.'), choose('📂 Importar minhas aulas'), input));
    return;
  }
  const all = saved.cursos.flatMap(c => c.modulos.flatMap(m => m.aulas));
  const offline = new Map((await DB.all('estudo')).filter(x => x.id.startsWith('offline:')).map(x => [x.id, x]));
  const player = h('div'), count = h('p', { class: 'mute' }), rows = new Map();
  let current = null;
  const update = () => {
    const used = [...offline.values()].reduce((n, m) => n + m.tamanho, 0);
    count.textContent = `${all.filter(a => done.has('visto:' + a.id)).length} de ${all.length} vistos · ${offline.size} no aparelho` + (offline.size ? ` (${mega(used)})` : '');
  };
  const paint = lesson => {
    const row = rows.get(lesson.id);
    if (row) row.textContent = (offline.has(offlineKey(lesson.id)) ? '📱 ' : '') + lesson.t;
  };
  const close = () => { current = null; URL.revokeObjectURL(lessonUrl); player.replaceChildren(); };
  const open = async lesson => {
    current = lesson;
    const key = offlineKey(lesson.id), url = 'https://drive.google.com/file/d/' + lesson.id;
    let meta = offline.get(key);
    const file = meta && await storedFile(key);
    if (meta && !file) { offline.delete(key); await DB.del('estudo', key); meta = null; paint(lesson); update(); }
    if (current !== lesson) return;
    el.querySelectorAll('.aula.on').forEach(b => b.classList.remove('on'));
    rows.get(lesson.id)?.classList.add('on');
    const picker = h('input', { type: 'file', class: 'guardar', hidden: true, onchange: async () => {
      if (!picker.files[0]) return;
      toast('Guardando a aula. Não feche o app.');
      try {
        offline.set(key, await keepLesson(lesson, picker.files[0]));
        toast('Aula guardada. Agora funciona sem internet.');
        paint(lesson); update(); open(lesson);
      } catch (e) { console.error(e); toast('Não coube ou não consegui guardar. Libere espaço e tente de novo.'); }
    } });
    const actions = meta
      ? [h('p', { class: 'mute' }, `📱 No aparelho (${mega(meta.tamanho)}): funciona sem internet.`),
        h('div', { class: 'row' },
          h('button', { class: 'danger', onclick: async () => {
            if (!confirm('Apagar esta aula do aparelho? Ela continua disponível online.')) return;
            await DB.del('estudo', key); offline.delete(key); toast('Apagada do aparelho.'); paint(lesson); update(); open(lesson);
          } }, '🗑 Apagar do aparelho'),
          h('button', { class: 'ghost', onclick: close }, 'Fechar'))]
      : [h('div', { class: 'row' }, NO_EMBED ? null : h('a', { class: 'button', href: url + '/view', target: '_blank', rel: 'noopener' }, '↗ Abrir no Drive'), h('button', { class: 'ghost', onclick: close }, 'Fechar')),
        h('div', { class: 'baixar' }, h('b', {}, 'Ver sem internet'),
          h('a', { class: 'button', href: 'https://drive.google.com/uc?export=download&id=' + lesson.id, target: '_blank', rel: 'noopener' }, '1. ⬇ Baixar do Drive'),
          h('button', { onclick: () => picker.click() }, '2. 📱 Colocar no app'), picker,
          h('p', { class: 'mute' }, 'Depois do passo 2, apague a cópia que ficou em Downloads, no app Arquivos, para não ocupar o dobro.'))];
    player.replaceChildren(h('div', { class: 'card player-aula' }, h('b', {}, lesson.t),
      meta ? localMedia(lesson, meta, file) : NO_EMBED
        ? h('a', { class: 'assistir', href: url + '/view', target: '_blank', rel: 'noopener' }, '▶', h('span', {}, 'Assistir (abre o Drive)'))
        : h('iframe', { src: url + '/preview', allow: 'autoplay; fullscreen', allowFullscreen: true, title: lesson.t }),
      ...actions));
    player.scrollIntoView({ behavior: 'smooth' });
  };
  update();
  const row = lesson => {
    const key = 'visto:' + lesson.id;
    const box = h('input', { type: 'checkbox', checked: done.has(key), title: 'Já vi', onchange: async () => {
      if (box.checked) { done.add(key); await DB.put('estudo', { id: key }); } else { done.delete(key); await DB.del('estudo', key); }
      update();
    } });
    const button = h('button', { class: 'aula', onclick: () => open(lesson) });
    rows.set(lesson.id, button);
    paint(lesson);
    return h('div', { class: 'aula-row' }, box, button);
  };
  el.append(player, count,
    ...saved.cursos.map((c, i) => h('div', {}, h('h3', {}, c.nome),
      c.modulos.map((m, k) => section(`aulas-${i}-${k}`, 'card', h('summary', {}, `${m.nome} (${m.aulas.length})`), () => m.aulas.map(row))))),
    h('div', { class: 'row' }, choose('Atualizar lista'), input));
}
