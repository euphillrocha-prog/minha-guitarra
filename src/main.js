'use strict';
Player.init();
// tela travada: sem zoom de pinça (o iPhone ignora a regra do viewport)
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
document.querySelectorAll('#nav button').forEach(b => (b.onclick = () => { if (b.dataset.tab === 'repertorio') TABS.repertorio.folder = null; show(b.dataset.tab); }));
// tema claro ou escuro, escolhido no botão do topo
function theme(light) {
  document.documentElement.classList.toggle('claro', light);
  $('#btn-theme').textContent = light ? '🌙' : '☀️';
  document.querySelector('meta[name="theme-color"]').content = light ? '#f7f3ef' : '#141110';
}
theme(localStorage.getItem('tema') === 'claro');
$('#btn-theme').onclick = () => {
  const light = !document.documentElement.classList.contains('claro');
  localStorage.setItem('tema', light ? 'claro' : 'escuro');
  theme(light);
};
$('#btn-export').onclick = () => exportBackup();
$('#inp-import').onchange = e => { if (e.target.files[0]) importBackup(e.target.files[0]); e.target.value = ''; };
window.onhashchange = () => { const n = location.hash.slice(1); if (n !== window.current) show(n); };
navigator.storage?.persist?.(); // pede ao navegador para não apagar os dados sozinho
GOOGLE.share();
if (location.protocol.startsWith('http')) Guitar.load();
show(location.hash.slice(1));
Login.gate();
$('#btn-logout').onclick = () => Login.lock();
if (NUVEM.ligada()) {
  $('#btn-guests').hidden = false;
  $('#btn-guests').onclick = () => telaConvidados();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && NUVEM.convidado() && NUVEM.sessao()?.papel) NUVEM.sincronizar(); });
}
if (location.protocol.startsWith('http') && navigator.serviceWorker) {
  const hadVersion = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg =>
    // no iPhone o app volta do fundo sem recarregar: confere de novo ao voltar
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); }));
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadVersion && !$('#update')) document.body.append(h('button', { id: 'update', class: 'go', onclick: () => location.reload() }, '🔄 Versão nova. Tocar para atualizar'));
  });
}
