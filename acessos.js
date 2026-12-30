/* Perfis de acesso (Administração › Perfis de acesso)
   O ADM escolhe, menu a menu, o que cada perfil vê. Fase 1: controla quais menus aparecem.
   - Nada muda até o ADM editar: o padrão de cada perfil é o acesso de hoje (o que o código já mostra para ele).
   - Só esconde: um menu que o perfil não usa hoje continua fora (aparece como "—" na tabela).
   - Perfis da casa: Vendedor, Gerente de revenda (no lugar do Vendedor para quem é gerente), TASK, Financeiro Argo e Diretoria
     (vê tudo como o ADM e não grava nada; a guarda de gravação fica em auth.js e nas regras).
     Quem tem mais de um vê a soma (um menu aparece se algum dos perfis dele mostra).
   - Perfis personalizados: nome + "baseado em" um perfil da casa + menus. Escolhido em Administração › Usuários (campo
     Perfil de acesso), substitui os perfis da casa daquela pessoa só no que diz respeito aos menus.
   - O ADM vê sempre tudo (não dá para se trancar fora). "Ver menu deste perfil" mostra ao ADM o menu do perfil até ele sair.
     "Entrar como" (Usuários) aplica o perfil da pessoa, com os dados dela.
   Dados: publico/acessos = { papeis: { vendedor: { ocultos: [] }, gerente, task, fin }, perfis: { id: { nome, base, ocultos } }, em, por }
          usuarios/{uid}.acesso = id do perfil personalizado ('' = padrão). Regras: publico é gravado só pelo ADM. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CACHE = 'sg-acessos';

  // Menus controlados e quem usa cada um hoje (v = Vendedor, g = Gerente de revenda, t = TASK, f = Financeiro Argo, d = Diretoria)
  const MENUS = [
    { id: 'tabHoje', nome: 'Hoje', usa: 'vgfd' },
    { id: 'tabAgenda', nome: 'Agenda', usa: 'vgfd' },
    { id: 'tabRot', nome: 'Radar de Clientes › Roteiro', usa: 'vgfd' },
    { id: 'tabCrm', nome: 'CRM', obs: 'inclui Nova proposta e Propostas', usa: 'vgfd', junto: ['tabProp', 'tabList'] },
    { id: 'tabTask', nome: 'TASK', obs: 'gerente: só consulta, clientes da revenda', usa: 'tgd' },
    { id: 'tabDesp', nome: 'Despesas', usa: 'vgtfd' },
    { id: 'tabTele', nome: 'Radar de Clientes › Postos', obs: 'abas Postos novos ANP, Em construção e Mapa', usa: 'vgfd', junto: ['tabMapa'] },
    { id: 'tabFin', nome: 'Painel', obs: 'inclui Painel de Leads', usa: 'vgfd', junto: ['tabLeadP'] },
    { id: 'tabCt', nome: 'Contratos', usa: 'vgfd' },
    { id: 'tabLib', nome: 'Liberações', usa: 'vgfd' },
    { id: 'tabRep', nome: 'Repasse', obs: 'vendedor e TASK: só a meta parcial publicada', usa: 'vgtfd', junto: ['lbMeta', 'lbMetaBox'] },
    { id: 'tabFR', nome: 'Fin. revenda / Minha comissão', usa: 'vg' },
    { id: 'tabEquipe', nome: 'Administração › Equipe da revenda', usa: 'g' },
    { id: 'tabRev', nome: 'Administração › Revendas', usa: 'g' },
    { id: 'tabCfg', nome: 'Administração › Parâmetros Proposta', usa: 'g' }
  ];
  const VIEW = { tabEquipe: 'viewEquipe', tabHoje: 'viewHoje', tabAgenda: 'viewAgenda', tabRot: 'viewRot', tabMapa: 'viewMapa', tabCrm: 'viewCrm', tabProp: 'viewProp', tabList: 'viewList', tabTask: 'viewTask', tabDesp: 'viewDesp', tabTele: 'viewTele', tabFin: 'viewFin', tabLeadP: 'viewLeadP', tabCt: 'viewCt', tabLib: 'viewLib', tabRep: 'viewRep', tabFR: 'viewFR', tabRev: 'viewRev', tabCfg: 'viewCfg' };
  const CASA = [['vendedor', 'Vendedor', 'v'], ['gerente', 'Gerente de revenda', 'g'], ['task', 'TASK', 't'], ['fin', 'Financeiro Argo', 'f'], ['dir', 'Diretoria', 'd']];
  const LETRA = Object.fromEntries(CASA.map(([k, , l]) => [k, l])), NOME_CASA = Object.fromEntries(CASA.map(([k, n]) => [k, n]));
  // TASK sem o menu TASK fica sem tela: essa célula não desliga
  const travado = (base, menu) => base === 'task' && menu === 'tabTask';

  let F = null, db = null, perfil = null, admin = false;
  let cfg = vazio(), carregado = false, rascunho = null, msg = '', vendo = ''; // vendo = coluna em "Ver menu deste perfil"

  function vazio() { return normal({}); }
  function normal(d) {
    const c = { papeis: {}, perfis: {} }; d = d || {};
    Object.keys(NOME_CASA).forEach(k => { const o = d.papeis && d.papeis[k]; c.papeis[k] = { ocultos: Array.isArray(o && o.ocultos) ? o.ocultos.filter(x => typeof x === 'string') : [] }; });
    Object.entries(d.perfis || {}).forEach(([id, p]) => { if (p && typeof p === 'object') c.perfis[id] = { nome: String(p.nome || 'Perfil'), base: NOME_CASA[p.base] ? p.base : 'vendedor', ocultos: Array.isArray(p.ocultos) ? p.ocultos.filter(x => typeof x === 'string') : [] }; });
    return c;
  }
  const clone = o => JSON.parse(JSON.stringify(o));
  const usa = (base, m) => m.usa.includes(LETRA[base] || 'v');
  // Coluna: perfil da casa (k) ou personalizado (p:id)
  const colunas = c => [...CASA.map(([k, n]) => ({ k, nome: n, base: k, casa: true, ocultos: c.papeis[k].ocultos })),
    ...Object.entries(c.perfis).map(([id, p]) => ({ k: 'p:' + id, id, nome: p.nome, base: p.base, casa: false, ocultos: p.ocultos }))];

  /* ---------- Aplicar no menu ---------- */
  // Menus ocultos para a pessoa logada (ADM: nenhum, a não ser no "Ver menu deste perfil")
  function ocultosDaPessoa() {
    if (vendo) { const col = colunas(cfg).find(x => x.k === vendo); return col ? ocultosDaColuna(col) : []; }
    const dir = document.body.classList.contains('is-dir'); // Diretoria entra como ADM nos dados, mas segue a coluna dela
    if (!perfil || (admin && !dir)) return [];
    const pp = perfil.acesso && cfg.perfis[perfil.acesso];
    if (pp) return pp.ocultos.filter(id => !travado(pp.base, id));
    const papeis = Array.isArray(perfil.papeis) && perfil.papeis.length ? perfil.papeis : [perfil.papel || 'vendedor'];
    let bases = dir ? ['dir'] : papeis.filter(p => NOME_CASA[p]);
    if (document.body.classList.contains('is-gerente')) bases = bases.filter(p => p !== 'vendedor').concat('gerente');
    if (!bases.length) return [];
    // Um menu some só se todos os perfis da pessoa que usam esse menu o escondem
    return MENUS.filter(m => { const quem = bases.filter(b => usa(b, m)); return quem.length && quem.every(b => cfg.papeis[b].ocultos.includes(m.id) && !travado(b, m.id)); }).map(m => m.id);
  }
  // Prévia do ADM: o menu que o perfil teria (os menus que ele não usa hoje também somem)
  function ocultosDaColuna(col) {
    return MENUS.filter(m => !usa(col.base, m) || (col.ocultos.includes(m.id) && !travado(col.base, m.id))).map(m => m.id)
      .concat(['tabUsers', 'tabArgo', 'tabDel', 'tabLog', 'tabE2', 'tabE3', 'tabE4', 'tabMod', 'tabAcessos', 'tabNf']); // telas só do ADM
  }
  function aplicar() {
    const ocultos = ocultosDaPessoa(), ids = [];
    ocultos.forEach(id => { ids.push(id); const m = MENUS.find(x => x.id === id); if (m && m.junto) ids.push(...m.junto); });
    if (ids.includes('tabRot') && ids.includes('tabTele')) ids.push('tabRadar'); // sem nenhuma aba, o menu Radar de Clientes some
    let css = ids.map(id => `#${id}${VIEW[id] ? ',#' + VIEW[id] : ''}`).join(',');
    css = css ? css + '{display:none!important}' : '';
    // Administração sem nenhuma subaba visível: some também
    const subs = ['tabUsers', 'tabEquipe', 'tabRev', 'tabArgo', 'tabDel', 'tabLog', 'tabCfg', 'tabE2', 'tabE3', 'tabE4', 'tabMod', 'tabAcessos'];
    let st = $('sgAcessosCss'); if (!st) { st = document.createElement('style'); st.id = 'sgAcessosCss'; document.head.appendChild(st); }
    st.textContent = css;
    const adm = $('tabParam'); if (adm) { const algum = subs.some(id => { const b = $(id); return b && getComputedStyle(b).display !== 'none'; }); adm.classList.toggle('sgacoff', !algum); }
    window.sgAcessoOculto = id => !!id && ids.includes(id);
    if (window.sgRadarClientes) window.sgRadarClientes.sync();
    faixaVendo();
    // Se a tela aberta ficou escondida, vai para o primeiro menu que sobrou
    if (ids.some(id => { const b = $(id); return b && b.getAttribute('aria-selected') === 'true'; })) irParaPrimeiro();
  }
  function irParaPrimeiro() {
    const vis = [...document.querySelectorAll('.tabs .wrap > [role=tab]')].find(b => !b.hidden && getComputedStyle(b).display !== 'none' && b.id !== 'tabParam');
    if (vis) vis.click();
  }
  function faixaVendo() {
    let f = $('sgAcVendo');
    if (!vendo) { if (f) f.remove(); document.body.classList.remove('sgac-vendo'); return; }
    const col = colunas(cfg).find(x => x.k === vendo);
    if (!f) { f = document.createElement('div'); f.id = 'sgAcVendo'; f.className = 'sgacfaixa'; f.setAttribute('role', 'status'); document.body.prepend(f); }
    document.body.classList.add('sgac-vendo');
    f.innerHTML = `<span>Você está vendo o menu do perfil <b>${esc(col ? col.nome : '')}</b>. Os dados continuam os seus; para ver com os dados de uma pessoa, use Entrar como em Usuários.</span><button type="button" id="sgAcSair">Voltar ao meu menu</button>`;
  }
  // Atalhos (sino, busca, botões de outras telas) que tentam abrir um menu escondido: vai para o primeiro menu que sobrou
  document.addEventListener('click', e => {
    const t = e.target && e.target.closest && e.target.closest('[role=tab]');
    if (t && window.sgAcessoOculto && window.sgAcessoOculto(t.id)) { e.stopPropagation(); e.preventDefault(); irParaPrimeiro(); }
  }, true);
  document.addEventListener('click', e => {
    if (!e.target.closest) return;
    if (e.target.closest('#sgAcSair')) { vendo = ''; aplicar(); const t = $('tabAcessos'); if (t) t.click(); }
  });

  // Diretoria tentou gravar (auth.js): aviso curto, no máximo um a cada 4 s
  let avisoEm = 0;
  window.sgDirAviso = () => {
    if (Date.now() - avisoEm < 4000) return; avisoEm = Date.now();
    let t = $('sgDirToast'); if (!t) { t = document.createElement('div'); t.id = 'sgDirToast'; t.className = 'sgdirtoast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = document.body.classList.contains('is-dir') ? 'Perfil Diretoria: só consulta. Esta alteração não foi gravada.' : 'No TASK você só consulta. Esta alteração não foi gravada.'; t.hidden = false;
    clearTimeout(t._tm); t._tm = setTimeout(() => { t.hidden = true; }, 4000);
  };

  /* ---------- Leitura ---------- */
  function doCache() { try { const s = localStorage.getItem(CACHE); if (s) cfg = normal(JSON.parse(s)); } catch (e) { /* sem cache */ } }
  async function carregar() {
    if (!F || !db) return;
    try {
      const s = await F.getDoc(F.doc(db, 'publico', 'acessos'));
      cfg = normal(s.exists() ? s.data() : {}); carregado = true;
      try { localStorage.setItem(CACHE, JSON.stringify({ papeis: cfg.papeis, perfis: cfg.perfis })); } catch (e) { /* cheio */ }
    } catch (e) { carregado = true; /* sem rede: fica com o cache */ }
    aplicar(); window.dispatchEvent(new Event('sg-acessos'));
    if (admin && $('viewAcessos') && !$('viewAcessos').hidden) desenhar();
  }
  function entrou(d) {
    if (!d) return;
    ({ F, db, perfil } = d); admin = !!d.admin; vendo = ''; rascunho = null; msg = '';
    doCache(); aplicar(); carregar();
  }
  window.addEventListener('shotgun-crm', e => entrou(e.detail));
  window.addEventListener('argo-perfil', e => { if (document.body.classList.contains('is-task')) entrou(e.detail); });
  window.addEventListener('argo-sair', () => { F = db = perfil = null; admin = false; vendo = ''; rascunho = null; cfg = vazio(); aplicar(); });

  /* ---------- Usuários: campo Perfil de acesso ---------- */
  window.sgAcessos = {
    perfis: () => Object.entries(cfg.perfis).map(([id, p]) => ({ id, nome: p.nome, base: p.base })),
    selHtml(u) {
      const ps = Object.entries(cfg.perfis); if (!ps.length && !u.acesso) return '';
      const atual = u.acesso || '';
      return `<label class="ulab uacesso">Perfil de acesso<select data-acesso aria-label="Perfil de acesso">
        <option value="">Padrão dos perfis marcados</option>${ps.map(([id, p]) => `<option value="${esc(id)}"${id === atual ? ' selected' : ''}>${esc(p.nome)}</option>`).join('')}
        ${atual && !cfg.perfis[atual] ? `<option value="${esc(atual)}" selected>(perfil apagado)</option>` : ''}</select></label>`;
    }
  };

  /* ---------- Tela do ADM ---------- */
  const novoId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const mudou = () => rascunho && JSON.stringify(rascunho) !== JSON.stringify({ papeis: cfg.papeis, perfis: cfg.perfis });
  function desenhar() {
    const box = $('acBody'); if (!box) return;
    if (!admin) { box.innerHTML = '<p class="hint">Só o administrador vê esta tela.</p>'; return; }
    if (!rascunho) rascunho = clone({ papeis: cfg.papeis, perfis: cfg.perfis });
    const cols = colunas(rascunho);
    const cab = cols.map(c => `<th scope="col" class="accol${c.casa ? '' : ' acpers'}">
      ${c.casa ? `<b>${esc(c.nome)}</b>` : `<input data-acnome="${esc(c.id)}" value="${esc(c.nome)}" maxlength="40" aria-label="Nome do perfil">
        <select data-acbase="${esc(c.id)}" aria-label="Baseado em">${CASA.map(([k, n]) => `<option value="${k}"${k === c.base ? ' selected' : ''}>base: ${esc(n)}</option>`).join('')}</select>`}
      <span class="acacts"><button type="button" class="lnk" data-acver="${esc(c.k)}">Ver menu</button>${c.casa ? '' : `<button type="button" class="lnk acdel" data-acdel="${esc(c.id)}">Apagar</button>`}</span></th>`).join('');
    const linhas = MENUS.map(m => `<tr><th scope="row">${esc(m.nome)}${m.obs ? `<small>${esc(m.obs)}</small>` : ''}</th>${cols.map(c => {
      if (!usa(c.base, m)) return '<td class="acna" title="Este perfil não usa este menu hoje">—</td>';
      const on = !c.ocultos.includes(m.id), trav = travado(c.base, m.id);
      return `<td><label class="acchk" title="${trav ? 'O perfil TASK sempre vê o TASK' : on ? 'Vê o menu' : 'Não vê o menu'}"><input type="checkbox" data-acm="${m.id}" data-acc="${esc(c.k)}"${on || trav ? ' checked' : ''}${trav ? ' disabled' : ''}><span>${on || trav ? 'Vê' : 'Não vê'}</span></label></td>`;
    }).join('')}</tr>`).join('');
    const vazios = cols.filter(c => MENUS.every(m => !usa(c.base, m) || (c.ocultos.includes(m.id) && !travado(c.base, m.id)))).map(c => c.nome);
    box.innerHTML = `
      <p class="hint">Desmarque o que cada perfil não deve ver. O padrão é o acesso de hoje; "—" é um menu que o perfil não usa. O administrador vê sempre tudo.
        Quem tem mais de um perfil vê a soma. Para quem é gerente de uma revenda, vale a coluna Gerente de revenda no lugar de Vendedor.</p>
      <div class="acscroll"><table class="actab"><thead><tr><th scope="col" class="acmenu">Menu</th>${cab}</tr></thead><tbody>${linhas}</tbody></table></div>
      ${vazios.length ? `<p class="acaviso">Sem nenhum menu: ${esc(vazios.join(', '))}. Quem tiver esse perfil vai abrir o app numa tela vazia.</p>` : ''}
      <div class="tools"><button type="button" data-acnovo>+ Novo perfil personalizado</button>
        <button type="button" class="primary" data-acsalvar${mudou() ? '' : ' disabled'}>Salvar perfis</button>
        <button type="button" data-acdesfazer${mudou() ? '' : ' hidden'}>Desfazer alterações</button>
        <span class="hint" role="status">${esc(msg)}</span></div>
      <p class="hint">Perfil personalizado: escolha em Administração › Usuários, no campo Perfil de acesso da pessoa. Ele substitui os menus dos perfis marcados nela.
        Vale no próximo acesso da pessoa. Esta fase controla os menus; o que cada um pode ler e gravar continua pelas regras de cada perfil.</p>`;
  }
  function colDe(k) { if (k.startsWith('p:')) return rascunho.perfis[k.slice(2)]; return rascunho.papeis[k]; }
  function ligarTela() {
    const box = $('acBody'); if (!box || box._lig) return; box._lig = true;
    box.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.acm) { const c = colDe(t.dataset.acc); if (!c) return; const s = new Set(c.ocultos); t.checked ? s.delete(t.dataset.acm) : s.add(t.dataset.acm); c.ocultos = MENUS.map(m => m.id).filter(id => s.has(id)); msg = ''; desenhar(); }
      else if (t.dataset.acbase) { const p = rascunho.perfis[t.dataset.acbase]; if (p) { p.base = t.value; msg = ''; desenhar(); } }
    });
    box.addEventListener('input', e => { const t = e.target; if (t.dataset.acnome) { const p = rascunho.perfis[t.dataset.acnome]; if (p) { p.nome = t.value; const b = box.querySelector('[data-acsalvar]'); if (b) b.disabled = !mudou(); const d = box.querySelector('[data-acdesfazer]'); if (d) d.hidden = !mudou(); } } });
    box.addEventListener('click', async e => {
      const t = e.target.closest('button'); if (!t) return;
      if ('acnovo' in t.dataset) { rascunho.perfis[novoId()] = { nome: 'Novo perfil', base: 'vendedor', ocultos: [] }; msg = 'Perfil criado. Dê um nome, desmarque os menus e salve.'; desenhar(); return; }
      if (t.dataset.acdel) {
        if (!t.classList.contains('arm')) { t.classList.add('arm'); t.textContent = 'Toque de novo'; setTimeout(() => { if (t.isConnected) { t.classList.remove('arm'); t.textContent = 'Apagar'; } }, 3000); return; }
        delete rascunho.perfis[t.dataset.acdel]; msg = 'Perfil apagado. Quem estava nele volta ao padrão dos perfis marcados depois de salvar.'; desenhar(); return;
      }
      if ('acdesfazer' in t.dataset) { rascunho = null; msg = ''; desenhar(); return; }
      if (t.dataset.acver) {
        // Prévia com o que está na tela (mesmo sem salvar)
        cfg = normal({ ...cfg, ...rascunho }); vendo = t.dataset.acver; aplicar(); irParaPrimeiro(); return;
      }
      if ('acsalvar' in t.dataset) {
        Object.values(rascunho.perfis).forEach(p => { p.nome = String(p.nome || '').trim() || 'Perfil sem nome'; });
        t.disabled = true; msg = 'Salvando…'; desenhar();
        try {
          const dados = { papeis: rascunho.papeis, perfis: rascunho.perfis, em: new Date().toISOString(), por: (perfil && (perfil.nome || perfil.email)) || '' };
          await F.setDoc(F.doc(db, 'publico', 'acessos'), dados);
          window.sgLog?.('acao', 'Perfis de acesso alterados', { resumo: resumo(rascunho) });
          cfg = normal(dados); try { localStorage.setItem(CACHE, JSON.stringify({ papeis: cfg.papeis, perfis: cfg.perfis })); } catch (er) { /* cheio */ }
          rascunho = null; msg = 'Perfis salvos. Valem no próximo acesso de cada pessoa.'; window.dispatchEvent(new Event('sg-acessos'));
        } catch (er) { msg = 'Não foi possível salvar (' + (er.code || er.message) + ').'; }
        desenhar();
      }
    });
  }
  // Texto curto para o log: "Vendedor: sem Repasse; Júnior: sem Painel, Contratos"
  function resumo(c) {
    return colunas(normal(c)).filter(x => x.ocultos.length).map(x => `${x.nome}: sem ${x.ocultos.map(id => (MENUS.find(m => m.id === id) || {}).nome || id).join(', ')}`).join('; ') || 'tudo como o padrão';
  }
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#tabAcessos')) setTimeout(() => { ligarTela(); if (!rascunho) carregar(); desenhar(); }); });

  // Prévia sem Firebase: sgAcessosDemo({ cfg, perfil, admin, gerente, abrir })
  window.sgAcessosDemo = (o = {}) => {
    perfil = o.perfil || { uid: 'demo', nome: 'Demo', papeis: ['vendedor'] }; admin = !!o.admin; cfg = normal(o.cfg || {}); rascunho = null; vendo = o.vendo || '';
    document.body.classList.toggle('is-gerente', !!o.gerente);
    aplicar(); if (o.abrir) { ligarTela(); desenhar(); }
    return { ocultos: ocultosDaPessoa() };
  };
  window.sgAcessosTeste = { MENUS, normal, ocultosDaPessoa: () => ocultosDaPessoa() };
})();
