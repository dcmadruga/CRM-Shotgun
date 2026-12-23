// Radar de Clientes: menu que reúne a busca de postos e a rota de visitas em três abas.
//   Postos novos ANP (telemetria-anp.js) e Em construção (telemetria.js + radar.js) ficam em viewTele; Roteiro (roteiro.js), em viewRot.
// tabTele e tabRot continuam existindo, escondidos no menu: são eles que abrem as telas (auth.js › abrirAba), então os atalhos do sino
// e da Busca por CNPJ e as permissões de Perfis de acesso (acessos.js) seguem valendo para cada tela.
// Tocar no menu abre a última tela usada neste aparelho (rcTela); na primeira vez, Postos novos ANP.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const menu = $('tabRadar'), topo = $('rcTopo'), rot = $('rcRot'), postos = [...document.querySelectorAll('#teleAbas [data-tele]')];
  if (!menu || !topo) return;
  const oculto = id => !!(window.sgAcessoOculto && window.sgAcessoOculto(id));

  function sync() {
    const emRot = !$('viewRot').hidden, emTele = !$('viewTele').hidden;
    topo.hidden = !(emRot || emTele);
    topo.classList.toggle('rot', emRot);
    rot.hidden = oculto('tabRot'); postos.forEach(b => { b.hidden = oculto('tabTele'); });
    rot.setAttribute('aria-selected', String(emRot));
    const aba = window.sgTeleAba ? window.sgTeleAba() : 'anp';
    postos.forEach(b => b.setAttribute('aria-selected', String(emTele && b.dataset.tele === aba)));
    if (emRot || emTele) try { localStorage.setItem('rcTela', emRot ? 'tabRot' : 'tabTele'); } catch { /* sem armazenamento */ }
  }

  menu.addEventListener('click', () => {
    if (!topo.hidden) return; // já está no Radar: fica na aba aberta
    let t = 'tabTele'; try { if (localStorage.getItem('rcTela') === 'tabRot') t = 'tabRot'; } catch { /* sem armazenamento */ }
    if (oculto(t)) t = t === 'tabRot' ? 'tabTele' : 'tabRot';
    $(t).click();
  });
  rot.addEventListener('click', () => { if ($('viewRot').hidden) $('tabRot').click(); });
  window.sgRadarClientes = { sync };
  sync();
})();
