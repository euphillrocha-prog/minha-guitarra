'use strict';
// ---------- Entrada com a conta Google (só leitura do Drive) ----------
// O ID do cliente é público. O acesso vale cerca de 1 hora e fica só neste aparelho.
const GOOGLE = {
  clientId: '919141012537-ias8inspoqclh7nprlq9iqq0qc8kd4fb.apps.googleusercontent.com',
  redirect: 'https://euphillrocha-prog.github.io/minha-guitarra/',
  scope: 'https://www.googleapis.com/auth/drive.readonly',
  token() {
    try {
      const t = JSON.parse(localStorage.getItem('google-token'));
      return t && t.until > Date.now() ? t.value : '';
    } catch { return ''; }
  },
  login() {
    const state = 'guitarra-' + uid();
    localStorage.setItem('google-state', state);
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
      client_id: this.clientId, redirect_uri: this.redirect, response_type: 'token', scope: this.scope, state,
    }));
  },
  logout() { localStorage.removeItem('google-token'); this.share(); },
  // entrega o acesso ao service worker, que é quem busca os pedaços do vídeo
  async share() {
    if (!('caches' in window)) return;
    const cache = await caches.open('guitarra-acesso'), value = this.token();
    if (value) await cache.put('token', new Response(value)); else await cache.delete('token');
  },
  // na volta do Google o endereço traz o acesso depois do "#"
  receive() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (!p.get('access_token') && !p.get('error')) return false;
    const ok = p.get('state') && p.get('state') === localStorage.getItem('google-state');
    localStorage.removeItem('google-state');
    history.replaceState(null, '', location.pathname + '#estudo');
    if (ok && p.get('access_token')) {
      localStorage.setItem('google-token', JSON.stringify({ value: p.get('access_token'), until: Date.now() + (+p.get('expires_in') || 3600) * 1000 - 60000 }));
    }
    return !!ok;
  },
  async api(id, query, headers = {}) {
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?supportsAllDrives=true&${query}`,
      { headers: { Authorization: 'Bearer ' + this.token(), ...headers } });
    if (res.status === 401) this.logout();
    if (!res.ok) throw Object.assign(new Error('Drive ' + res.status), { status: res.status });
    return res;
  },
  // baixa em pedaços, para mostrar o andamento e não estourar a memória
  async download(id, onProgress) {
    const info = await (await this.api(id, 'fields=name,mimeType,size')).json();
    const size = +info.size, step = 8 * 1024 * 1024, parts = [];
    for (let start = 0; start < size;) {
      const end = Math.min(size, start + step) - 1;
      const res = await this.api(id, 'alt=media', { Range: `bytes=${start}-${end}` });
      const part = await res.blob();
      if (!part.size) throw new Error('download interrompido');
      parts.push(part);
      start += part.size;
      onProgress(Math.min(1, start / size));
    }
    const type = info.mimeType === 'video/quicktime' ? 'video/mp4' : info.mimeType;
    return new File(parts, info.name, { type });
  },
};
const backFromGoogle = GOOGLE.receive();
