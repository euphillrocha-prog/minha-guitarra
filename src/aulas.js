'use strict';
// ---------- Aulas particulares ----------
// A lista (nomes e endereços no Google Drive) é importada de um arquivo e fica só neste aparelho.
// Os vídeos continuam no Drive e só abrem para quem tem permissão lá.
function readCourses(data) {
  const ok = a => a && typeof a.t === 'string' && /^[\w-]{10,}$/.test(a.id);
  if (!Array.isArray(data?.cursos)) throw new Error('Este não é um arquivo de aulas.');
  return data.cursos.map(c => ({ nome: String(c.nome), modulos: c.modulos.map(m => ({ nome: String(m.nome), aulas: m.aulas.filter(ok) })) }));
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
  const player = h('div');
  const open = (lesson, button) => {
    const url = 'https://drive.google.com/file/d/' + lesson.id;
    el.querySelectorAll('.aula.on').forEach(b => b.classList.remove('on'));
    button.classList.add('on');
    player.replaceChildren(h('div', { class: 'card player-aula' }, h('b', {}, lesson.t),
      h('iframe', { src: url + '/preview', allow: 'autoplay; fullscreen', allowFullscreen: true, title: lesson.t }),
      h('div', { class: 'row' }, h('a', { class: 'button', href: url + '/view', target: '_blank', rel: 'noopener' }, '↗ Abrir no Drive'),
        h('button', { class: 'ghost', onclick: () => player.replaceChildren() }, 'Fechar')),
      h('p', { class: 'mute' }, 'Se o vídeo não aparecer aqui, use "Abrir no Drive" e entre com a sua conta Google.')));
    player.scrollIntoView({ behavior: 'smooth' });
  };
  const all = saved.cursos.flatMap(c => c.modulos.flatMap(m => m.aulas));
  const count = h('p', { class: 'mute' });
  const update = () => (count.textContent = `${all.filter(a => done.has('visto:' + a.id)).length} de ${all.length} itens vistos`);
  update();
  const row = lesson => {
    const key = 'visto:' + lesson.id;
    const box = h('input', { type: 'checkbox', checked: done.has(key), title: 'Já vi', onchange: async () => {
      if (box.checked) { done.add(key); await DB.put('estudo', { id: key }); } else { done.delete(key); await DB.del('estudo', key); }
      update();
    } });
    const button = h('button', { class: 'aula', onclick: () => open(lesson, button) }, lesson.t);
    return h('div', { class: 'aula-row' }, box, button);
  };
  el.append(player, count,
    ...saved.cursos.map((c, i) => h('div', {}, h('h3', {}, c.nome),
      c.modulos.map((m, k) => section(`aulas-${i}-${k}`, 'card', h('summary', {}, `${m.nome} (${m.aulas.length})`), () => m.aulas.map(row))))),
    h('div', { class: 'row' }, choose('Atualizar lista'), input));
}
