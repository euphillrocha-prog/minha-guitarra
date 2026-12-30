'use strict';
Player.init();
// tela travada: sem zoom de pinça (o iPhone ignora a regra do viewport)
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
document.querySelectorAll('#nav button[data-tab], #mais button').forEach(b => (b.onclick = () => { if (b.dataset.tab === 'repertorio') TABS.repertorio.author = null; show(b.dataset.tab); }));
$('#btn-mais').onclick = e => { e.stopPropagation(); $('#mais').hidden = !$('#mais').hidden; };
document.addEventListener('click', e => { if (!$('#mais').contains(e.target)) $('#mais').hidden = true; });
$('#btn-export').onclick = () => exportBackup();
$('#inp-import').onchange = e => { if (e.target.files[0]) importBackup(e.target.files[0]); e.target.value = ''; };
window.onhashchange = () => { const n = location.hash.slice(1); if (n !== window.current) show(n); };
navigator.storage?.persist?.(); // pede ao navegador para não apagar os dados sozinho
GOOGLE.share();
if (location.protocol.startsWith('http')) Guitar.load();
show(location.hash.slice(1));
if (location.protocol.startsWith('http') && navigator.serviceWorker) {
  const hadVersion = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg =>
    // no iPhone o app volta do fundo sem recarregar: confere de novo ao voltar
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); }));
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadVersion && !$('#update')) document.body.append(h('button', { id: 'update', class: 'go', onclick: () => location.reload() }, '🔄 Versão nova. Tocar para atualizar'));
  });
}
