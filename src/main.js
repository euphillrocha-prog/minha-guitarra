'use strict';
Player.init();
document.querySelectorAll('#nav button[data-tab], #mais button').forEach(b => (b.onclick = () => show(b.dataset.tab)));
$('#btn-mais').onclick = e => { e.stopPropagation(); $('#mais').hidden = !$('#mais').hidden; };
document.addEventListener('click', e => { if (!$('#mais').contains(e.target)) $('#mais').hidden = true; });
$('#btn-export').onclick = () => exportBackup();
$('#inp-import').onchange = e => { if (e.target.files[0]) importBackup(e.target.files[0]); e.target.value = ''; };
window.onhashchange = () => { const n = location.hash.slice(1); if (n !== window.current) show(n); };
navigator.storage?.persist?.(); // pede ao navegador para não apagar os dados sozinho
GOOGLE.share();
if (location.protocol.startsWith('http')) Guitar.load();
show(location.hash.slice(1));
if (location.protocol.startsWith('http')) navigator.serviceWorker?.register('sw.js');
