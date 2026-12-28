'use strict';
const pad = n => String(n).padStart(2, '0');
const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const brDay = iso => new Date(iso + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });

// Arquivo .ics: abre na agenda do celular ou do computador.
function downloadIcs(events) {
  const esc = s => String(s || '').replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Minha Guitarra//PT'];
  for (const e of events) {
    const day = e.data.replace(/-/g, '');
    lines.push('BEGIN:VEVENT', `UID:${e.id}@minha-guitarra`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
      e.hora ? `DTSTART:${day}T${e.hora.replace(':', '')}00` : `DTSTART;VALUE=DATE:${day}`,
      e.hora ? 'DURATION:PT2H' : 'DURATION:P1D',
      `SUMMARY:${esc(e.nome)}`, `LOCATION:${esc(e.local)}`,
      `DESCRIPTION:${esc([e.musicas, e.obs].filter(Boolean).join('\n'))}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Lembrete', 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }));
  const a = h('a', { href: url, download: 'escala.ics' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

TABS.escala = {
  month: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  async render(el) {
    const events = (await DB.all('eventos')).sort((a, b) => (a.data + (a.hora || '')).localeCompare(b.data + (b.hora || '')));
    const songs = (await DB.all('musicas')).sort(byName);
    const today = isoDay(new Date());

    const edit = async ev => {
      const v = await formDialog(ev.id ? 'Editar data' : 'Nova data', [
        { k: 'nome', label: 'Onde / o que vou tocar', value: ev.nome, required: true },
        { k: 'data', label: 'Dia', type: 'date', value: ev.data, required: true },
        { k: 'hora', label: 'Horário', type: 'time', value: ev.hora },
        { k: 'local', label: 'Local', value: ev.local },
        { k: 'musicas', label: 'Músicas (uma por linha)', type: 'textarea', value: ev.musicas ?? '' },
        { k: 'obs', label: 'Observações (roupa, ensaio, timbres…)', type: 'textarea', value: ev.obs },
      ]);
      if (!v) return;
      await DB.put('eventos', { id: ev.id || uid(), ...v });
      this.month = new Date(+v.data.slice(0, 4), +v.data.slice(5, 7) - 1, 1);
      this.render(el);
    };

    const card = e => h('div', { class: 'card item' },
      h('div', { class: 'grow' }, h('b', {}, e.nome),
        h('div', { class: 'mute' }, [brDay(e.data), e.hora, e.local].filter(Boolean).join(' · ')),
        e.musicas && h('div', { style: 'white-space:pre-line' }, e.musicas),
        e.obs && h('div', { class: 'mute', style: 'white-space:pre-line' }, e.obs),
        // músicas com o mesmo nome no Repertório ganham botão para ouvir
        h('div', { class: 'row' }, (e.musicas || '').split('\n').map(line => songs.find(s => s.nome.toLowerCase() === line.trim().toLowerCase()))
          .filter(Boolean).map(s => h('button', { onclick: () => { Player.list = songs; Player.play(s); } }, '▶ ' + s.nome)))),
      h('button', { onclick: () => edit(e) }, 'Editar'),
      h('button', { onclick: () => downloadIcs([e]) }, 'Pôr na agenda'),
      h('button', { class: 'danger', onclick: async () => {
        if (confirm(`Apagar "${e.nome}"?`)) { await DB.del('eventos', e.id); this.render(el); }
      } }, 'Apagar'));

    const y = this.month.getFullYear(), m = this.month.getMonth();
    const move = d => { this.month = new Date(y, m + d, 1); this.render(el); };
    const cells = [...'DSTQQSS'].map(d => h('div', { class: 'dow' }, d));
    for (let i = 0; i < new Date(y, m, 1).getDay(); i++) cells.push(h('div'));
    for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) {
      const iso = `${y}-${pad(m + 1)}-${pad(d)}`;
      const found = events.filter(e => e.data === iso);
      cells.push(h('button', { class: (found.length ? 'has ' : '') + (iso === today ? 'today' : ''),
        title: found.map(e => e.nome).join(', '),
        onclick: () => (found.length ? edit(found[0]) : edit({ data: iso })) },
        String(d), found.length ? h('small', {}, '🎸'.repeat(Math.min(3, found.length))) : null));
    }

    const next = events.filter(e => e.data >= today);
    const past = events.filter(e => e.data < today).reverse();
    el.replaceChildren(...[h('h2', {}, 'Escala'),
      h('div', { class: 'card' },
        h('div', { class: 'item' },
          h('button', { onclick: () => move(-1) }, '‹'),
          h('b', {}, this.month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })),
          h('button', { onclick: () => move(1) }, '›')),
        h('div', { class: 'cal' }, cells)),
      h('div', { class: 'row' },
        h('button', { class: 'primary', onclick: () => edit({ data: today }) }, '+ Nova data'),
        next.length ? h('button', { onclick: () => downloadIcs(next) }, 'Pôr todas na agenda') : null),
      h('h3', {}, 'Próximas'),
      ...(next.length ? next.map(card) : [h('p', { class: 'mute' }, 'Nenhuma data marcada.')]),
      past.length ? h('details', {}, h('summary', {}, `Anteriores (${past.length})`), past.map(card)) : null].filter(Boolean));
  },
};
