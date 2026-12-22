// Prévia do logo da revenda (Administração › Revendas › botão "Visualizar prévia"): mostra o logo em todos os lugares onde ele aparece.
// Nada aqui é desenho à parte: cada quadro usa o código de verdade, para a prévia não mentir quando uma tela mudar.
//   PDF da proposta     o buildPdf() do index.html com um cliente de exemplo, 1ª página desenhada pelo pdf.js
//   Páginas do cliente  o cabeçalho e os estilos de aprovar.html, contrato.html e complementar.html, com o marca-cliente.js (window.sgMarcaPrevia)
//   Topo da tela        o cabeçalho do index.html com o logo escolhido por logo-topo.js, nos dois temas
//   Painéis             as linhas dos rankings com os estilos do app, nos dois temas. A escolha do logo repete avatarRev (financeiro.js e
//                       painel-leads.js): mudou lá, mude em doPainel() aqui
// Uso: window.sgLogoPrevia({ nome, base, cfg, marca })
//   base = revendas/{id}.base; cfg = campos de logo que vão para o CFG (aplicarLogoRev); marca = logoRevEf(base), o que vai junto da proposta
(function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const imgOk = u => /^data:image\/(png|jpeg|webp);base64,/.test(String(u || '')) ? u : '';
  const NOME = { transp: 'Fundo transparente', claro: 'Fundo branco', escuro: 'Fundo escuro' };
  const PAGS = [['aprovar.html', 'Aprovar proposta', 'Proposta nº 123 · Cliente Exemplo'], ['contrato.html', 'Contrato', 'Contrato nº 123 · Cliente Exemplo'], ['complementar.html', 'Informações complementares', '']];
  const CAMPOS = ['logoRev', 'logoRevW', 'logoRevH', 'logoRevClaro', 'logoRevClaroW', 'logoRevClaroH', 'logoRevTransp', 'logoRevTranspW', 'logoRevTranspH'];
  let vez = 0, C = null, tela = '';

  /* ---------- PDF da proposta ---------- */
  let pdfjs = null;
  const carregarPdfjs = () => window.pdfjsLib ? Promise.resolve(window.pdfjsLib) : pdfjs || (pdfjs = new Promise((ok, err) => {
    const s = document.createElement('script'); s.src = 'lib/pdf.min.js'; s.onload = () => ok(window.pdfjsLib);
    s.onerror = () => { pdfjs = null; err(new Error('pdf.js')); }; document.head.appendChild(s);
  }));
  // buildPdf() lê S (proposta aberta) e CFG (parâmetros). Troca os dois só durante a montagem, que é síncrona, e devolve em seguida:
  // a proposta que a pessoa está fazendo não é tocada nem salva.
  function pdfExemplo(cfg) {
    const s0 = S, c0 = CFG;
    try {
      S = { ...propExemplo(), cliente: 'CLIENTE EXEMPLO LTDA', contato: 'Maria', data: new Date().toLocaleDateString('en-CA'), cidade: '' };
      CFG = { ...c0, vNome: 'Nome do vendedor', vFone: '(00) 00000-0000', vEmail: 'vendedor@revenda.com.br' };
      CAMPOS.forEach(k => { delete CFG[k]; }); Object.assign(CFG, cfg);
      return buildPdf().output('arraybuffer');
    } finally { S = s0; CFG = c0; }
  }
  async function desenharPdf(alvo, eu) {
    const cfg = C.cfg || {};
    await Promise.all([logoAtual(), cfg.logoRevTransp, cfg.logoRevClaro, cfg.logoRev].map(x => window.sgPrepLogoPdf(x)));
    const lib = await carregarPdfjs(); lib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
    const doc = await lib.getDocument({ data: new Uint8Array(pdfExemplo(cfg)) }).promise;
    try {
      const pag = await doc.getPage(1), v1 = pag.getViewport({ scale: 1 }), vp = pag.getViewport({ scale: 1800 / v1.width });
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height * 0.3); // só o alto da página
      await pag.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      if (eu !== vez) return;
      c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Alto da primeira página do PDF da proposta'); alvo.replaceChildren(c);
    } finally { doc.destroy(); }
  }
  // A mesma ordem do cabeçalho do PDF em buildPdf()
  function doPdf() {
    const c = C.cfg || {}, t = c.logoRevTransp && window.sgLogoPdf(c.logoRevTransp);
    return t && !t.claro ? 'transp' : c.logoRevClaro ? 'claro' : C.base.logoRev && c.logoRev ? 'escuro' : t ? 'transp' : '';
  }

  /* ---------- Quadros (iframe): estilos próprios, na largura de um computador ou de um celular, reduzidos para caber ---------- */
  function quadro(alvo, html, larg, titulo) {
    const f = document.createElement('iframe'); f.title = titulo; f.tabIndex = -1; f.setAttribute('scrolling', 'no'); f.dataset.larg = larg; alvo.style.maxWidth = larg === 390 ? '392px' : ''; // celular: o quadro fica da largura do aparelho
    f.addEventListener('load', () => { medir(f); const d = f.contentDocument; if (d && window.ResizeObserver) new ResizeObserver(() => medir(f)).observe(d.body); });
    f.srcdoc = html; alvo.replaceChildren(f); medir(f);
  }
  function medir(f) {
    const cx = f.parentElement, d = f.contentDocument; if (!cx || !cx.clientWidth) return;
    const w = +f.dataset.larg === 390 ? 390 : Math.max(+f.dataset.larg, cx.clientWidth), k = Math.min(1, cx.clientWidth / w), h = d && d.body ? Math.ceil(d.body.getBoundingClientRect().height) : 0;
    f.style.width = w + 'px'; f.style.height = (h || 80) + 'px'; f.style.transform = `scale(${k})`; cx.style.height = Math.ceil((h || 80) * k) + 'px';
  }

  /* ---------- Páginas do cliente ---------- */
  const paginas = {};
  const lerPagina = arq => paginas[arq] || (paginas[arq] = fetch(arq).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).catch(e => { delete paginas[arq]; throw e; }));
  async function desenharPagina(alvo, [arq, titulo, sub], tema, eu) {
    const d = new DOMParser().parseFromString(await lerPagina(arq), 'text/html'); if (eu !== vez) return;
    const cab = d.querySelector('body > header'); cab.querySelectorAll('script').forEach(s => s.remove());
    const p = cab.querySelector('#sub'); if (p && sub) p.textContent = sub;
    const logo = C.marca ? imgOk(C.marca.logoRev) : '';
    quadro(alvo, `<!DOCTYPE html><html lang="pt-BR" data-theme="${tema}"><head><meta charset="utf-8">${[...d.querySelectorAll('head link[rel=stylesheet],head style')].map(x => x.outerHTML).join('')}
      <style>html,body{margin:0;min-height:0!important;height:auto!important;overflow:hidden}</style></head><body>${cab.outerHTML}
      <script>window.sgMarcaPrevia=${JSON.stringify({ logo })}<\/script><script src="firebase-config.js"><\/script><script src="marca-cliente.js"><\/script></body></html>`, tela === 'cel' ? 390 : 900, titulo);
  }

  /* ---------- Topo da tela principal ---------- */
  async function desenharTopo(alvo, tema, eu) {
    const cab = document.querySelector('header.top').cloneNode(true);
    cab.querySelectorAll('.sgnpainel,.sgnqtd,#btnInstall').forEach(x => x.remove());
    const lt = cab.querySelector('#logoTopo'); lt.innerHTML = await window.sgLogoTopo.html(C.base); lt.hidden = false;
    if (eu !== vez) return;
    const css = [...document.querySelectorAll('link[rel=stylesheet],style')].map(x => x.outerHTML).join('');
    quadro(alvo, `<!DOCTYPE html><html lang="pt-BR" data-theme="${tema}"><head><meta charset="utf-8">${css}<style>html,body{margin:0!important;padding:0!important;min-height:0!important;height:auto!important;overflow:hidden!important}</style></head><body class="sg-app">${cab.outerHTML}</body></html>`,
      tela === 'cel' ? 390 : 900, 'Topo da tela no tema ' + (tema === 'light' ? 'claro' : 'escuro'));
  }

  /* ---------- Painéis ---------- */
  // Como avatarRev: no tema claro o de fundo branco, no escuro o de fundo escuro; falta um, vale o outro. O de fundo transparente não entra
  function doPainel(temaClaro) {
    const b = C.base, e = b.semLogo ? '' : imgOk(b.logoRev), c = b.semLogo ? '' : imgOk(b.logoRevClaro);
    return c && (temaClaro || !e) ? 'claro' : e ? 'escuro' : '';
  }
  const iniciais = n => String(n || '?').trim().split(/\s+/).filter(Boolean).map(s => s[0]).slice(0, 2).join('').toUpperCase() || '?';
  function desenharPainel(alvo, qual, tema) {
    const t = doPainel(tema === 'light'), src = t === 'claro' ? C.base.logoRevClaro : C.base.logoRev;
    const av = t ? `<span class="finav rev logo${t === 'claro' ? ' claro' : ''}"><img src="${esc(src)}" alt=""></span>` : `<span class="finav rev">${esc(iniciais(C.nome))}</span>`;
    const outra = '<span class="finav rev">OR</span>', nm = (n, s) => `<span class="finrnome"><b>${esc(n)}</b><small>${s}</small></span>`;
    const lin = (pos, a, n, w, v) => `<li class="top"><span class="finpos-n">${pos}</span>${a}${nm(n, '4 vendedores · 12 env · 5 aceit')}<span class="finbar"><i style="width:${w}%"></i></span><b class="finrval">${v}</b></li>`;
    const met = (pos, a, n, w, s, cls) => `<li><div class="mtrev" style="box-sizing:border-box"><span class="finpos-n">${pos}</span>${a}${nm(n, '4 vendedores · 5 contratos')}<span class="mtbarbox"><span class="mtbar ${cls}"><i style="width:${w}%"></i></span><small>${w}% da meta do mês</small></span><b class="mtpct">${w}%</b><span class="mtpill ${cls}">${s}</span></div></li>`;
    const corpo = qual === 'rank' ? `<ol class="finrank rev">${lin(1, av, C.nome, 100, '5')}${lin(2, outra, 'Outra revenda', 60, '3')}</ol>`
      : `<ol class="mtrank">${met(1, av, C.nome, 82, 'No ritmo', 'ritmo')}${met(2, outra, 'Outra revenda', 45, 'Atenção', 'aten')}</ol>`;
    const css = [...document.querySelectorAll('link[rel=stylesheet],style')].map(x => x.outerHTML).join('');
    quadro(alvo, `<!DOCTYPE html><html lang="pt-BR" data-theme="${tema}"><head><meta charset="utf-8">${css}<style>html,body{margin:0!important;padding:0!important;min-height:0!important;height:auto!important;overflow:hidden!important;background:var(--surface)!important}body::before,body::after{display:none!important}.fincard{border:0;border-radius:0;padding:8px 12px}</style></head><body><div class="fincard">${corpo}</div></body></html>`,
      tela === 'cel' ? 390 : 900, 'Ranking no tema ' + (tema === 'light' ? 'claro' : 'escuro'));
  }

  /* ---------- Janela ---------- */
  function dlg() {
    let d = document.getElementById('lgpDlg'); if (d) return d;
    d = document.createElement('dialog'); d.id = 'lgpDlg'; d.className = 'tkdlg largo novdlg lgpdlg'; d.setAttribute('aria-labelledby', 'lgpTit');
    d.innerHTML = '<div class="tkdlghead"><h3 id="lgpTit"></h3><button type="button" id="lgpFechar" aria-label="Fechar">✕</button></div><div id="lgpBody"></div>';
    document.body.appendChild(d);
    d.addEventListener('click', e => {
      if (e.target === d || e.target.closest('#lgpFechar')) { d.close(); return; }
      const b = e.target.closest('[data-lgptela]'); if (b && b.dataset.lgptela !== tela) { tela = b.dataset.lgptela; desenhar(); }
    });
    d.addEventListener('close', () => { vez++; C = null; d.querySelector('#lgpBody').replaceChildren(); });
    addEventListener('resize', () => d.querySelectorAll('iframe').forEach(medir));
    return d;
  }
  const usa = (t, semTxt) => `<span class="lgpusa">${t ? 'Usa o logo: <b>' + NOME[t] + '</b>' : semTxt}</span>`;
  const quad = (id, rot) => `<figure class="lgpq">${rot ? `<figcaption>${rot}</figcaption>` : ''}<div class="lgpcx" data-lgp="${id}"><span class="lgpesp">Montando…</span></div></figure>`;
  async function desenhar() {
    const eu = ++vez, d = dlg(), corpo = d.querySelector('#lgpBody'), topo = d.scrollTop;
    const marca = !C.marca ? '' : C.base.logoRev ? 'escuro' : C.base.logoRevClaro ? 'claro' : 'transp';
    const painel = [['light', 'Tema claro'], ['dark', 'Tema escuro']], pU = painel.map(([t]) => doPainel(t === 'light'));
    const usaPainel = pU[0] === pU[1] ? usa(pU[0], 'Sem logo: mostra as iniciais') : `<span class="lgpusa">Usa o logo: <b>${NOME[pU[0]]}</b> no tema claro e <b>${NOME[pU[1]]}</b> no escuro</span>`;
    const bt = (v, t) => `<button type="button" data-lgptela="${v}" aria-pressed="${tela === v}">${t}</button>`;
    corpo.innerHTML = `${C.base.semLogo ? '<p class="lgpav">A opção "Não vincular logo da revenda nas propostas" está marcada: o logo não aparece em nenhum destes lugares. No topo da tela entra o da Argo.</p>' : ''}
      <div class="lgptopo"><p class="hint">Cliente e números de exemplo. O logo aparece como está salvo agora.</p><span class="finseg" role="group" aria-label="Tamanho da tela">${bt('desk', 'Computador')}${bt('cel', 'Celular')}</span></div>
      <section class="lgps"><h4>PDF da proposta</h4><span class="lgpusa" data-lgpusapdf></span>${quad('pdf')}</section>
      <section class="lgps"><h4>Páginas que o cliente abre</h4>${usa(marca, 'Só o logo da Argo')}
        ${PAGS.map(([, t], i) => quad('pag' + i, t)).join('')}
        <p class="hint">Proposta já salva guarda o logo daquele dia. Para trocar, atualize a proposta.</p></section>
      <section class="lgps"><h4>Topo da tela principal</h4><span class="lgpusa" data-lgpusatopo></span>${painel.map(([t, r]) => quad('topo-' + t, r)).join('')}</section>
      <section class="lgps"><h4>Painel Financeiro e Painel de Leads <small>ranking de revendas</small></h4>${usaPainel}${painel.map(([t, r]) => quad('rank-' + t, r)).join('')}</section>
      <section class="lgps"><h4>Painel Financeiro <small>metas das revendas</small></h4>${usaPainel}${painel.map(([t, r]) => quad('meta-' + t, r)).join('')}</section>
      <p class="hint">O PDF do contrato sai só com o logo da Argo.</p>`;
    d.scrollTop = topo;
    const alvo = id => corpo.querySelector(`[data-lgp="${id}"]`);
    const falhou = (id, e) => { console.warn('prévia do logo', id, e); if (eu === vez) alvo(id).innerHTML = '<span class="lgpesp">Não foi possível montar esta prévia. Confira a internet e abra de novo.</span>'; };
    painel.forEach(([t]) => { desenharPainel(alvo('rank-' + t), 'rank', t); desenharPainel(alvo('meta-' + t), 'meta', t); });
    const tema = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    const usaTopo = async () => { const t = await window.sgLogoTopo.tipos(C.base); if (eu !== vez) return;
      corpo.querySelector('[data-lgpusatopo]').outerHTML = t.claro === t.escuro ? usa(t.claro, 'Sem logo: mostra o da Argo') : `<span class="lgpusa">Usa o logo: <b>${NOME[t.claro]}</b> no tema claro e <b>${NOME[t.escuro]}</b> no escuro</span>`; };
    await Promise.all([
      usaTopo().catch(e => console.warn('prévia do logo', 'topo', e)), ...painel.map(([t]) => desenharTopo(alvo('topo-' + t), t, eu).catch(e => falhou('topo-' + t, e))),
      ...PAGS.map((p, i) => desenharPagina(alvo('pag' + i), p, tema, eu).catch(e => falhou('pag' + i, e))),
      desenharPdf(alvo('pdf'), eu).then(() => { if (eu === vez) corpo.querySelector('[data-lgpusapdf]').outerHTML = usa(doPdf(), 'Só o logo da Argo'); }).catch(e => falhou('pdf', e))
    ]);
  }
  window.sgLogoPrevia = o => {
    C = { nome: o.nome || 'Revenda', base: o.base || {}, cfg: o.cfg || {}, marca: o.marca || null };
    if (!tela) tela = matchMedia('(max-width:760px)').matches ? 'cel' : 'desk';
    const d = dlg(); d.querySelector('#lgpTit').textContent = 'Prévia do logo · ' + C.nome;
    if (!d.open) d.showModal(); d.scrollTop = 0; desenhar();
  };

  const st = document.createElement('style'); st.id = 'lgpCss'; st.textContent = `
.rvprevia{display:inline-flex;align-items:center;gap:8px;min-height:44px;margin-top:12px;font-weight:600}.rvprevia svg{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
#lgpBody{padding:16px;display:grid;gap:16px;grid-template-columns:minmax(0,1fr)}#lgpBody .hint{margin:0}
.lgptopo{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.lgptopo .finseg button{min-height:40px}
.lgpav{margin:0;padding:12px;border-radius:8px;background:var(--warn-soft);color:var(--warn-text);font-size:13px}
.lgps{display:grid;gap:8px;grid-template-columns:minmax(0,1fr);border:1px solid var(--line);border-radius:12px;padding:16px;background:var(--bg)}
.lgps h4{margin:0;font-size:15px;font-weight:600}.lgps h4 small{font-weight:400;font-size:12px;color:var(--muted)}
.lgpusa{font-size:12.5px;color:var(--muted)}.lgpusa b{color:var(--fg);font-weight:600}
.lgpq{margin:4px 0 0;display:grid;gap:4px;grid-template-columns:minmax(0,1fr)}.lgpq figcaption{font-size:12px;font-weight:600}
.lgpcx{border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--surface);min-height:40px}
.lgpcx canvas{display:block;width:100%;height:auto}.lgpcx iframe{display:block;border:0;transform-origin:0 0;pointer-events:none}.lgpesp{display:block;padding:12px;font-size:12.5px;color:var(--muted)}`;
  document.head.appendChild(st);
})();
