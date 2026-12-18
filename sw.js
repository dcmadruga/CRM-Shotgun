// Aviso para aparelhos que ainda estão na numeração antiga (até a v301): eles leem este número e mostram "nova versão". Não mexer: shotgun-v302
// Funciona sem internet: guarda o app no aparelho. Parâmetros sempre tentam a rede primeiro.
// Aviso para aparelhos que ainda estão na numeração com ano de 2 dígitos (até 26.12.06.006): eles leem este número e mostram "nova versão". Não mexer: shotgun-26.12.06.007
// Versão no formato A.MM.DD.NNN: ano do app (1 = 2026, 2 = 2027...), mês, dia (data de Cuiabá) e número da publicação no dia. Calcule com: node scripts/versao.mjs --aplicar
const VERSAO = 'shotgun-1.12.18.002'; // numerações antigas: AA.MM.DD.NNN (26.12.06.006), A.M.R (1.13.11), vNNN (shotgun-v301, argo-v301). O app reconhece todas
const ARQUIVOS = ['./', 'index.html', 'log.js', 'versao-app.js', 'log-adm.js', 'inconsistencias.js', 'versoes-adm.js', 'online-adm.js', 'verificar.html', 'termo-pix.html', 'termo-pix.js', 'pagamento.js', 'dados.html', 'ditado.js', 'marca-cliente.js', 'auth.js', 'whats.js', 'colar-imagem.js', 'rosto.js', 'task.js', 'anexos-cliente.js', 'crm.js', 'cidade-uf.js', 'vias.js', 'agenda.js', 'roteiro.js', 'despesas.js', 'telemetria.js', 'sel-bandeiras.js', 'financeiro.js', 'nfse.js', 'lib/ctribnac.js', 'lib/nbs.js', 'painel-leads.js', 'contratos.js', 'busca-cnpj.js', 'clientes-argo.js', 'telemetria-anp.js', 'novidades.js', 'excluir.js', 'busca-adm.js', 'reajuste.js', 'radar.js', 'notificacoes.js', 'anp.js', 'firebase-config.js', 'etapa2-padrao.js', 'aprovar.html', 'contrato.html', 'fechar.js', 'etapa3-padrao.js', 'etapa4-padrao.js', 'contrato-pdf.js', 'contrato-social.js', 'documento.js', 'tipo-doc.js', 'sefaz.js', 'pista.js', 'pretask.js', 'olho-senha.js', 'obrigatorio.js', 'lib/bancos.js', 'lib/qrcode.js', 'lib/planilha.js', 'modulos-padrao.js', 'setores-pretask.js', 'lib/municipios.js', 'lib/forge.min.js', 'lib/pdf.min.js', 'lib/pdf.worker.min.js', 'jspdf.umd.min.js', 'manifest.webmanifest', 'icons/shotgun-s-192.png', 'icons/shotgun-s-512.png', 'icons/shotgun-s-transp-192.png', 'icons/shotgun-s-transp-512.png', 'icons/shotgun-s-maskable-512.png', 'icons/shotgun-s-180.png', 'icons/shotgun-s-32.png', 'icons/shotgun-s-16.png', 'icons/argo-192.png', 'icons/aqui-tem-argo.png', 'tema.css', 'icons/shotgun-logo.png', 'icons/shotgun-logo-negativo.png', 'icons/shotgun-simbolo-negativo.png', 'icons/shotgun-simbolo.png', 'icons/bandeiras/petrobras.svg', 'icons/bandeiras/ipiranga.svg', 'icons/bandeiras/ale.svg', 'icons/uf/ac.png', 'icons/uf/al.png', 'icons/uf/ap.png', 'icons/uf/am.png', 'icons/uf/ba.png', 'icons/uf/ce.png', 'icons/uf/df.png', 'icons/uf/es.png', 'icons/uf/go.png', 'icons/uf/ma.png', 'icons/uf/mt.png', 'icons/uf/ms.png', 'icons/uf/mg.png', 'icons/uf/pa.png', 'icons/uf/pb.png', 'icons/uf/pr.png', 'icons/uf/pe.png', 'icons/uf/pi.png', 'icons/uf/rj.png', 'icons/uf/rn.png', 'icons/uf/ro.png', 'icons/uf/rr.png', 'icons/uf/rs.png', 'icons/uf/sc.png', 'icons/uf/sp.png', 'icons/uf/se.png', 'icons/uf/to.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())) });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())) });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === 'https://www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) { // bibliotecas do login: guarda para usar sem internet
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const c = res.clone(); caches.open(VERSAO).then(ca => ca.put(e.request, c)); return res })));
    return;
  }
  if (url.origin !== location.origin) return;
  if (url.pathname.endsWith('parametros.json')) return; // sempre da rede; o app guarda a última cópia
  // App: rede primeiro (pega atualizações), cache se estiver sem internet.
  // 'no-cache' confere com o servidor a cada vez: sem isso o navegador podia entregar por até 10 min a cópia antiga do GitHub Pages
  const req = e.request.mode === 'navigate' ? new Request(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(e.request, { cache: 'no-cache' });
  // Resposta com erro (ex.: 404 por alguns instantes logo depois de uma publicação): usa a cópia guardada, se houver
  e.respondWith(fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(VERSAO).then(ca => ca.put(e.request, c)); return r } return caches.match(e.request, { ignoreSearch: true }).then(c => c || r) })
    .catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('index.html'))));
});
