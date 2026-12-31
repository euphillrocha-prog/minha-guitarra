'use strict';
// ---------- Login: trava o app neste aparelho ----------
// Não há servidor: usuário e senha ficam só aqui, e a senha é guardada embaralhada (PBKDF2).
const Login = {
  saved() { try { return JSON.parse(localStorage.getItem('login')); } catch { return null; } },
  async hash(text, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(text), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 200000 }, key, 256);
    return btoa(String.fromCharCode(...new Uint8Array(bits)));
  },
  random(n) {
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    return [...crypto.getRandomValues(new Uint8Array(n))].map(v => chars[v % chars.length]).join('');
  },
  async create(user, password) {
    const salt = this.random(16), code = this.random(8);
    localStorage.setItem('login', JSON.stringify({ user, salt, hash: await this.hash(password, salt), code: await this.hash(code, salt) }));
    return code;
  },
  close() {
    sessionStorage.setItem('logado', '1');
    document.body.classList.remove('locked');
    $('#login')?.remove();
  },
  lock() {
    sessionStorage.removeItem('logado');
    closeViewer(); Player.stop(); Metro.stop();
    if (NUVEM.convidado()) return NUVEM.sair().then(() => { show('repertorio'); this.gate(); });
    this.gate();
  },
  gate() {
    // convidado: entra com a conta da internet e continua conectado
    const convite = NUVEM.ligada() ? new URLSearchParams(location.search).get('convite') || '' : '';
    const guest = NUVEM.ligada() && (NUVEM.convidado() || (convite && !this.saved()));
    if (guest && NUVEM.sessao()?.papel) { this.close(); modoConvidado(); return NUVEM.sincronizar(); }
    if (!guest && this.saved() && sessionStorage.getItem('logado')) return;
    document.body.classList.add('locked');
    $('#login')?.remove();
    const box = h('div', { id: 'login' });
    document.body.append(box);
    guest ? this.guest(box, convite) : this.saved() ? this.enter(box) : this.register(box);
  },
  // tela do convidado: criar o acesso com o convite, ou entrar numa conta que já existe
  guest(box, convite, novo = !!convite && !NUVEM.convidado()) {
    const nome = this.field('Seu nome', { type: 'text', autocapitalize: 'words' });
    const email = this.field('E-mail', { type: 'email', autocomplete: 'username' });
    const pass = this.field('Senha (6 caracteres ou mais)', { type: 'password', autocomplete: novo ? 'new-password' : 'current-password' });
    const code = this.field('Código do convite', { type: 'text', value: convite, autocapitalize: 'characters' });
    const back = h('button', { type: 'button', class: 'ghost', onclick: () => this.guest(box, convite, !novo) }, novo ? 'Já tenho conta' : 'Tenho um convite');
    const own = !this.saved() && !NUVEM.convidado() ? h('button', { type: 'button', class: 'ghost', onclick: () => this.register(box) }, 'Voltar') : null;
    this.form(box, novo ? 'Você foi convidado' : 'Entrar', 'Minha Guitarra', novo ? [nome, email, pass, code] : [email, pass], novo ? 'Criar e entrar' : 'Entrar', async () => {
      if (novo && pass.input.value.length < 6) return 'A senha precisa de pelo menos 6 caracteres.';
      let p;
      try {
        p = novo ? await NUVEM.cadastrar(nome.input.value.trim(), email.input.value.trim(), pass.input.value, code.input.value)
          : await NUVEM.entrar(email.input.value.trim(), pass.input.value);
      } catch (e) {
        console.error(e);
        if (/convite/i.test(e.message)) return 'Convite inválido ou já usado.';
        if (/credentials|already/i.test(e.message)) return 'E-mail ou senha incorretos.';
        return 'Não deu certo. Confira a internet e tente de novo.';
      }
      if (!p) { NUVEM.guardar(null); return 'Esta conta não tem acesso. Peça um convite novo.'; }
      if (p.papel === 'dono') { NUVEM.guardar(null); return 'A conta de dono entra pelo botão Convidados.'; }
      this.close(); modoConvidado(); show('repertorio'); NUVEM.sincronizar();
    }, h('div', {}, back, own || ''));
  },
  field(label, props) {
    const input = h('input', { autocapitalize: 'none', spellcheck: false, required: true, ...props });
    return { input, el: h('label', { class: 'field' }, label, input) };
  },
  form(box, title, note, fields, action, submit, extra) {
    const error = h('p', { class: 'error' });
    const button = h('button', { class: 'go' }, action);
    box.replaceChildren(h('form', { onsubmit: async e => {
      e.preventDefault();
      button.disabled = true; error.textContent = '';
      const message = await submit().catch(err => { console.error(err); return 'Não deu certo. Feche o app e abra de novo.'; });
      button.disabled = false;
      if (message) error.textContent = message;
    } }, h('h2', {}, title), h('p', { class: 'mute' }, note), ...fields.map(f => f.el), error, button, extra || ''));
  },
  register(box, known = '') {
    const user = this.field('Usuário', { type: 'text', autocomplete: 'username', value: known });
    const pass = this.field('Senha (6 caracteres ou mais)', { type: 'password', autocomplete: 'new-password' });
    const again = this.field('Repita a senha', { type: 'password', autocomplete: 'new-password' });
    this.form(box, 'Crie o seu acesso', 'Vale só para este aparelho.', [user, pass, again], 'Criar e entrar', async () => {
      if (!user.input.value.trim()) return 'Escreva um usuário.';
      if (pass.input.value.length < 6) return 'A senha precisa de pelo menos 6 caracteres.';
      if (pass.input.value !== again.input.value) return 'As duas senhas estão diferentes.';
      const code = await this.create(user.input.value.trim(), pass.input.value);
      box.replaceChildren(h('form', { onsubmit: e => { e.preventDefault(); this.close(); } },
        h('h2', {}, 'Guarde este código'),
        h('p', { class: 'mute' }, 'Se esquecer a senha, só ele abre o app. Anote no papel ou nas Notas; ele não aparece de novo.'),
        h('p', { class: 'code' }, code), h('button', { class: 'go' }, 'Já anotei')));
    }, NUVEM.ligada() && !known ? h('button', { type: 'button', class: 'ghost', onclick: () => this.guest(box, '', true) }, 'Tenho um convite') : null);
  },
  enter(box) {
    const user = this.field('Usuário', { type: 'text', autocomplete: 'username' });
    const pass = this.field('Senha', { type: 'password', autocomplete: 'current-password' });
    this.form(box, 'Entrar', 'Minha Guitarra', [user, pass], 'Entrar', async () => {
      const s = this.saved();
      if (user.input.value.trim().toLowerCase() !== s.user.toLowerCase() || (await this.hash(pass.input.value, s.salt)) !== s.hash) return 'Usuário ou senha incorretos.';
      this.close();
    }, h('button', { type: 'button', class: 'ghost', onclick: () => this.recover(box) }, 'Esqueci a senha'));
  },
  recover(box) {
    const code = this.field('Código de recuperação', { type: 'text', autocapitalize: 'characters' });
    this.form(box, 'Esqueci a senha', 'Digite o código que você anotou. Suas músicas continuam guardadas.', [code], 'Criar senha nova', async () => {
      const s = this.saved();
      if ((await this.hash(code.input.value.replace(/\s/g, '').toUpperCase(), s.salt)) !== s.code) return 'Código incorreto.';
      this.register(box, s.user);
    }, h('button', { type: 'button', class: 'ghost', onclick: () => this.enter(box) }, 'Voltar'));
  },
};
