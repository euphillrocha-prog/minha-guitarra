'use strict';
// ---------- Cifras compartilhadas com convidados (Supabase) ----------
// Endereço e chave "publishable" são públicos: quem protege os dados são as regras de nuvem.sql.
// Só vão para a internet as cifras e a foto dos autores.
// Aulas, agenda, estudo e áudios nunca saem do aparelho. Com os dois vazios, o app funciona como antes.
const NUVEM = {
  url: 'https://kygzuhgqmpexnsublbzo.supabase.co',
  chave: 'sb_publishable_Co79FoAx89uoq-YN4mhOvw_d1jo7BaX',
  lojas: ['cifras', 'autores'],

  ligada() { return !!(this.url && this.chave); },
  ler(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  sessao() { return this.ler('nuvem'); },
  guardar(s) { s ? localStorage.setItem('nuvem', JSON.stringify(s)) : localStorage.removeItem('nuvem'); },
  convidado() { return localStorage.getItem('convidado') === '1'; },

  async pedir(path, { method = 'GET', body, headers = {}, semSessao } = {}) {
    let s = semSessao ? null : this.sessao();
    if (s && s.until < Date.now()) s = await this.renovar(s);
    const raw = body instanceof Blob;
    const res = await fetch(this.url + path, {
      method, body: raw || body === undefined ? body : JSON.stringify(body),
      headers: { apikey: this.chave, ...(s ? { Authorization: 'Bearer ' + s.access } : {}), ...(body !== undefined && !raw ? { 'Content-Type': 'application/json' } : {}), ...headers },
    });
    if (!res.ok) {
      const info = await res.json().catch(() => ({}));
      throw Object.assign(new Error(info.msg || info.message || info.error_description || 'erro ' + res.status), { status: res.status });
    }
    return res;
  },
  async json(path, options) {
    const text = await (await this.pedir(path, options)).text();
    return text ? JSON.parse(text) : null;
  },
  abrir(data, email) {
    const s = { ...this.sessao(), access: data.access_token, refresh: data.refresh_token, id: data.user.id, until: Date.now() + (data.expires_in - 60) * 1000 };
    if (email) s.email = email;
    this.guardar(s);
    return s;
  },
  async renovar(s) {
    return this.abrir(await this.json('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh }, semSessao: true }));
  },
  async entrar(email, password) {
    this.guardar(null);
    this.abrir(await this.json('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password }, semSessao: true }), email);
    return this.perfil();
  },
  async perfil() {
    const s = this.sessao();
    const [p] = await this.json(`/rest/v1/perfis?user_id=eq.${s.id}&select=nome,papel`);
    if (!p) return null;
    this.guardar({ ...this.sessao(), nome: p.nome, papel: p.papel });
    return p;
  },
  // cria a conta (ou entra, se ela já existe) e usa o convite
  async cadastrar(nome, email, password, codigo) {
    this.guardar(null);
    let data = null;
    try { data = await this.json('/auth/v1/signup', { method: 'POST', body: { email, password }, semSessao: true }); }
    catch (e) { if (!/already/i.test(e.message)) throw e; }
    if (data?.access_token) this.abrir(data, email);
    else if (await this.entrar(email, password)) return this.sessao();
    await this.json('/rest/v1/rpc/usar_convite', { method: 'POST', body: { p_codigo: codigo, p_nome: nome } });
    return this.perfil();
  },

  // ----- dono -----
  // o nome do arquivo vai em hexadecimal: o armazenamento recusa acentos e símbolos
  caminho: (tipo, id) => `/storage/v1/object/base/${tipo}/${[...new TextEncoder().encode(id)].map(b => b.toString(16).padStart(2, '0')).join('')}`,
  async resumo(file) {
    const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return { hash: btoa(String.fromCharCode(...new Uint8Array(hash))), tipo: file.type, nome: file.name || 'arquivo' };
  },
  remotos() { return this.json('/rest/v1/base?select=tipo,id,dados,arquivo,atualizado&limit=10000'); },
  // copia para a internet só o que mudou e tira de lá o que foi apagado aqui
  async enviar(andamento = () => {}) {
    const antes = new Map((await this.remotos()).map(r => [r.tipo + '/' + r.id, r]));
    const locais = [], musicas = new Map((await DB.all('musicas')).map(m => [m.id, m]));
    for (const tipo of this.lojas) for (const item of await DB.all(tipo)) locais.push({ tipo, item });
    const sobram = new Set(antes.keys());
    locais.forEach(l => sobram.delete(l.tipo + '/' + l.item.id));
    if (sobram.size && !confirm(`${sobram.size} item(ns) que estão na internet não estão neste aparelho e serão retirados dos convidados. Continuar?`)) return null;
    let enviados = 0, n = 0;
    for (const { tipo, item } of locais) {
      andamento(++n, locais.length);
      const { file, temArquivo, ...dados } = item;
      // o áudio não é compartilhado: a ficha dele fica aqui e só o autor acompanha a cifra
      if (tipo === 'cifras') { dados.autor ||= musicas.get(dados.musicaId)?.artista || ''; delete dados.musicaId; }
      const old = antes.get(tipo + '/' + item.id);
      const comArquivo = !!file;
      if (comArquivo) dados._arq = await this.resumo(file);
      if (old && igualDados(old.dados, dados)) continue;
      if (comArquivo && old?.dados._arq?.hash !== dados._arq.hash) {
        await this.pedir(this.caminho(tipo, item.id), { method: 'POST', body: file, headers: { 'x-upsert': 'true', 'Content-Type': file.type || 'application/octet-stream' } });
      }
      await this.pedir('/rest/v1/base?on_conflict=tipo,id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' },
        body: { tipo, id: item.id, dados, arquivo: comArquivo, atualizado: new Date().toISOString() } });
      enviados++;
    }
    for (const key of sobram) {
      const { tipo, id, arquivo } = antes.get(key);
      await this.pedir(`/rest/v1/base?tipo=eq.${tipo}&id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (arquivo) await this.pedir(this.caminho(tipo, id), { method: 'DELETE' }).catch(console.error);
    }
    return { enviados, retirados: sobram.size };
  },
  pessoas() { return this.json('/rest/v1/perfis?select=user_id,nome,papel&order=criado_em'); },
  convites() { return this.json('/rest/v1/convites?usado=is.false&papel=eq.convidado&select=codigo,para&order=criado_em'); },
  async convidar(para) {
    const [c] = await this.json('/rest/v1/convites', { method: 'POST', body: { para }, headers: { Prefer: 'return=representation' } });
    return c.codigo;
  },
  cancelar(codigo) { return this.pedir('/rest/v1/convites?codigo=eq.' + encodeURIComponent(codigo), { method: 'DELETE' }); },
  remover(id) { return this.pedir('/rest/v1/perfis?user_id=eq.' + encodeURIComponent(id), { method: 'DELETE' }); },
  link(codigo) { return location.origin + location.pathname + '?convite=' + codigo; },

  // ----- convidado -----
  // traz o que o dono enviou; o que você mudou de tom numa cifra continua
  async receber() {
    if (!(await this.perfil())) { await this.sair(); return 'removido'; }
    const vistos = this.ler('nuvem-vistos') || {}, agora = {};
    const linhas = await this.remotos();
    let mudou = 0;
    for (const r of linhas) {
      const key = r.tipo + '/' + r.id;
      if (!this.lojas.includes(r.tipo)) continue;
      agora[key] = { quando: r.atualizado, hash: r.dados._arq?.hash };
      if (vistos[key]?.quando === r.atualizado) continue;
      const { _arq, ...dados } = r.dados;
      const atual = await DB.get(r.tipo, r.id);
      const item = { ...dados, id: r.id };
      if (atual?.transp !== undefined) item.transp = atual.transp;
      if (r.arquivo && _arq) {
        if (atual?.file && vistos[key]?.hash === _arq.hash) item.temArquivo = true;
        else {
          const blob = await (await this.pedir(this.caminho(r.tipo, r.id).replace('/object/', '/object/authenticated/'))).blob();
          item.file = new File([blob], _arq.nome, { type: _arq.tipo });
        }
      }
      await DB.put(r.tipo, item);
      mudou++;
    }
    for (const key of Object.keys(vistos)) {
      if (agora[key]) continue;
      const cut = key.indexOf('/');
      await DB.del(key.slice(0, cut), key.slice(cut + 1));
      mudou++;
    }
    localStorage.setItem('nuvem-vistos', JSON.stringify(agora));
    return mudou;
  },
  async sincronizar() {
    try {
      const r = await this.receber();
      if (r && window.current === 'repertorio') show('repertorio');
      if (r === 'removido') { toast('O seu acesso foi retirado.'); Login.gate(); }
    } catch (e) { console.error(e); } // sem internet: fica o que já está no aparelho
  },
  // convidado que sai não leva as cifras no aparelho
  async sair() {
    if (this.convidado()) {
      for (const key of Object.keys(this.ler('nuvem-vistos') || {})) {
        const cut = key.indexOf('/');
        await DB.del(key.slice(0, cut), key.slice(cut + 1));
      }
      localStorage.removeItem('nuvem-vistos');
    }
    this.guardar(null);
  },
};

// compara sem ligar para a ordem dos campos (o banco devolve em outra)
function igualDados(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => igualDados(a[k], b[k]));
}

function modoConvidado() {
  localStorage.setItem('convidado', '1');
  document.body.classList.add('convidado');
}

// Tela "Convidados" (só o dono): entrar, enviar as cifras, criar convites e tirar acesso.
function telaConvidados() {
  const d = h('dialog', { class: 'song-dialog song-form' });
  d.onclose = () => d.remove();
  const body = h('div', { class: 'web-box' });
  d.append(h('h2', {}, 'Convidados'), body, h('div', { class: 'row actions-bar' }, h('button', { type: 'button', onclick: () => d.close() }, 'Fechar')));

  const fail = e => { console.error(e); toast('Não deu certo: ' + e.message); };
  const entrada = (primeira) => {
    const nome = h('input', { type: 'text', placeholder: 'Seu nome' });
    const email = h('input', { type: 'email', placeholder: 'Seu e-mail', autocapitalize: 'none', autocomplete: 'username' });
    const senha = h('input', { type: 'password', placeholder: 'Senha (6 ou mais)', autocomplete: primeira ? 'new-password' : 'current-password' });
    const codigo = h('input', { type: 'text', placeholder: 'Código de dono', autocapitalize: 'characters' });
    const go = h('button', { type: 'button', class: 'option', onclick: async () => {
      go.disabled = true;
      try {
        const p = primeira ? await NUVEM.cadastrar(nome.value.trim() || 'Dono', email.value.trim(), senha.value, codigo.value)
          : await NUVEM.entrar(email.value.trim(), senha.value);
        if (p?.papel !== 'dono') { NUVEM.guardar(null); throw new Error('esta não é a conta do dono'); }
        await painel();
      } catch (e) { fail(e); }
      go.disabled = false;
    } }, primeira ? 'Criar minha conta de dono' : 'Entrar');
    body.replaceChildren(h('small', {}, 'Uma vez só: a conta que envia as cifras e cria os convites.'),
      ...(primeira ? [nome, email, senha, codigo] : [email, senha]), go,
      h('button', { type: 'button', class: 'ghost', onclick: () => entrada(!primeira) }, primeira ? 'Já tenho conta' : 'Primeira vez'));
  };

  const painel = async () => {
    const [pessoas, convites] = await Promise.all([NUVEM.pessoas(), NUVEM.convites()]);
    const enviar = h('button', { type: 'button', class: 'option', onclick: async () => {
      enviar.disabled = true;
      try {
        const r = await NUVEM.enviar((n, total) => (enviar.textContent = `Enviando ${n} de ${total}…`));
        if (r) toast(`Pronto: ${r.enviados} enviado(s), ${r.retirados} retirado(s).`);
      } catch (e) { fail(e); }
      enviar.disabled = false; enviar.textContent = '⬆️ Enviar minhas cifras';
    } }, '⬆️ Enviar minhas cifras');
    const para = h('input', { type: 'text', placeholder: 'Nome da pessoa', autocapitalize: 'words' });
    const copiar = async codigo => {
      try { await navigator.clipboard.writeText(NUVEM.link(codigo)); toast('Link copiado. Mande para a pessoa.'); }
      catch { prompt('Copie o link:', NUVEM.link(codigo)); }
    };
    const linha = (nome, ...botoes) => h('div', { class: 'row nowrap' }, h('span', { class: 'grow' }, nome), ...botoes);
    body.replaceChildren(enviar,
      h('b', {}, 'Novo convite'), h('div', { class: 'row nowrap' }, para, h('button', { type: 'button', onclick: async () => {
        if (!para.value.trim()) return toast('Escreva o nome da pessoa.');
        try { const codigo = await NUVEM.convidar(para.value.trim()); await painel(); await copiar(codigo); } catch (e) { fail(e); }
      } }, 'Criar')),
      ...convites.map(c => linha(`${c.para || 'Convite'} (ainda não entrou)`,
        h('button', { type: 'button', onclick: () => copiar(c.codigo) }, 'Copiar'),
        h('button', { type: 'button', class: 'danger', onclick: () => NUVEM.cancelar(c.codigo).then(painel).catch(fail) }, '✕'))),
      h('b', {}, 'Quem tem acesso'),
      ...pessoas.filter(p => p.papel !== 'dono').map(p => linha(p.nome, h('button', { type: 'button', class: 'danger', onclick: () => {
        if (confirm(`Tirar o acesso de "${p.nome}"?`)) NUVEM.remover(p.user_id).then(painel).catch(fail);
      } }, 'Tirar'))),
      ...(pessoas.length > 1 ? [] : [h('small', {}, 'Ninguém ainda.')]));
  };

  document.body.append(d);
  d.showModal();
  if (NUVEM.sessao()?.papel === 'dono') painel().catch(e => { fail(e); entrada(false); });
  else entrada(true);
}
