// Logo da revenda no topo da tela principal, à direita, antes do botão do tema. Sem logo da revenda, entra o da Argo.
// Quem chama: auth.js, quando a revenda da pessoa carrega ou o logo dela muda. A prévia do cadastro (logo-previa.js) usa o mesmo html().
//   window.sgLogoTopo.pintar(base)  base = revendas/{id}.base (ou null: logo da Argo)
//   window.sgLogoTopo.html(base)    Promise com as duas imagens: .sg-pos no tema claro e .sg-neg no escuro (tema.css mostra uma)
//   window.sgLogoTopo.tipos(base)   Promise com { claro, escuro }: qual dos três logos entra em cada tema ('' = Argo)
(function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const imgOk = u => /^data:image\/(png|jpeg|webp);base64,/.test(String(u || '')) ? u : '';
  const CAMPO = { claro: 'logoRevClaro', escuro: 'logoRev', transp: 'logoRevTransp' };
  // Tema claro: fundo branco, transparente, fundo escuro. Tema escuro: fundo escuro, transparente, fundo branco.
  // O transparente só passa na frente quando o desenho aparece no fundo do tema: claro demais some no branco, e o resto some no escuro.
  async function tipos(base) {
    const b = base && !base.semLogo ? base : {}, tem = t => !!imgOk(b[CAMPO[t]]);
    let desenhoClaro = false;
    if (tem('transp')) { await window.sgPrepLogoPdf(b.logoRevTransp); desenhoClaro = !!window.sgLogoPdf(b.logoRevTransp).claro; }
    const escolher = (...ordem) => ordem.find(tem) || '';
    return {
      claro: desenhoClaro ? escolher('claro', 'escuro', 'transp') : escolher('claro', 'transp', 'escuro'),
      escuro: desenhoClaro ? escolher('escuro', 'transp', 'claro') : escolher('escuro', 'claro', 'transp'),
      desenhoClaro
    };
  }
  async function html(base) {
    const t = await tipos(base);
    const img = (tipo, tema) => {
      const cls = tema === 'claro' ? 'sg-pos' : 'sg-neg';
      if (!tipo) return `<img class="${cls}" src="icons/argo-logo${tema === 'claro' ? '' : '-negativo'}.png" alt="Argo Sistemas" width="480" height="188">`;
      // transparente que sumiria neste tema (só há ele): vai numa caixa do fundo contrário
      const caixa = tipo === 'transp' && t.desenhoClaro === (tema === 'claro') ? ' caixa' : '';
      return `<img class="${cls}${caixa}" src="${esc(tipo === 'transp' ? window.sgLogoPdf(base.logoRevTransp).src : base[CAMPO[tipo]])}" alt="Logo da revenda">`;
    };
    return img(t.claro, 'claro') + img(t.escuro, 'escuro');
  }
  let vez = 0, ultimo = null;
  async function pintar(base) {
    const eu = ++vez, el = document.getElementById('logoTopo'); if (!el) return;
    const h = await html(base); if (eu !== vez) return; // chegou um logo mais novo enquanto este era preparado
    if (h !== ultimo) { el.innerHTML = h; ultimo = h; }
    el.hidden = false;
  }
  // Saiu ou trocou de usuário: some até a revenda do próximo carregar
  window.addEventListener('argo-sair', () => { vez++; ultimo = null; const el = document.getElementById('logoTopo'); if (el) { el.hidden = true; el.replaceChildren(); } });
  window.sgLogoTopo = { pintar, html, tipos };
})();
