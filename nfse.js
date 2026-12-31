// Notas fiscais (NFS-e) pelo Emissor Nacional, por vendedor: cada vendedor emite do próprio CNPJ, com o próprio certificado,
// a nota mensal de serviço para a Argo e as notas para os clientes dele.
// - Aba "Notas fiscais": o vendedor vê e emite só as dele; o ADM vê todos os vendedores e opera qualquer um.
//   Cadastro fiscal, certificado A1, conferência, emissão, histórico, PDF, XML, cancelamento.
// A emissão roda nas funções do servidor (functions/index.js), porque o navegador não faz mTLS com o certificado.
// Dados: nfseEmissores/{uid} = { nome, revenda, nfse (cadastro, o vendedor ou o ADM grava), nfseCert (resumo, o servidor grava) },
// notasFiscais/{id} (histórico, só o servidor grava; campo emissor = uid). O certificado fica cifrado em nfseCofre/u_{uid}, que o app não lê.
// Notas antigas, emitidas pela revenda, não têm o campo emissor e só aparecem para o ADM, em "Todos os vendedores".
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dig = v => String(v ?? '').replace(/\D/g, '');
  const brl = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const MES3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const compTxt = c => { const [a, m] = String(c || '').split('-'); return m ? `${MES3[+m - 1]}/${a}` : ''; };
  const compLongo = c => { const [a, m] = String(c || '').split('-'); return m ? `${MESES[+m - 1]} de ${a}` : ''; };
  const dt = ts => ts && ts.toDate ? ts.toDate() : ts && ts.seconds ? new Date(ts.seconds * 1000) : typeof ts === 'string' && ts ? new Date(ts) : null;
  const dataBr = d => d ? d.toLocaleDateString('pt-BR') : '';
  const fmtCnpj = v => dig(v).replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  const fmtDoc = v => dig(v).length === 11 ? dig(v).replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') : fmtCnpj(v);
  const fmtCep = v => dig(v).replace(/^(\d{5})(\d{3})$/, '$1-$2');
  const tipoDe = x => (x && x.tipo === 'cliente' ? 'cliente' : 'argo');
  const fmtTrib = v => dig(v).replace(/^(\d{2})(\d{2})(\d{2})$/, '$1.$2.$3');
  const fmtNbs = v => dig(v).replace(/^(\d)(\d{4})(\d{2})(\d{2})$/, '$1.$2.$3.$4');
  // Tomadora: a mesma das funções do servidor (TOMADOR_PADRAO). Só para mostrar na conferência.
  const TOMADOR = { cnpj: '24961335000134', nome: 'ARGO SISTEMAS LTDA', cidade: 'Caxias do Sul/RS' };
  // PIS/COFINS (leiaute da DPS): situação tributária e tipo de retenção. Padrão: 00 e 0.
  const CST_PC = [['00', 'Nenhum'], ['01', 'Operação tributável com alíquota básica'], ['02', 'Operação tributável com alíquota diferenciada'],
    ['03', 'Operação tributável com alíquota por unidade de medida de produto'], ['04', 'Operação tributável monofásica, revenda a alíquota zero'],
    ['05', 'Operação tributável por substituição tributária'], ['06', 'Operação tributável a alíquota zero'], ['07', 'Operação isenta da contribuição'],
    ['08', 'Operação sem incidência da contribuição'], ['09', 'Operação com suspensão da contribuição'], ['49', 'Outras operações de saída'], ['99', 'Outras operações']];
  const RET_PC = [['0', 'PIS/COFINS/CSLL Não Retidos'], ['1', 'PIS/COFINS Retidos'], ['2', 'PIS/COFINS Não Retidos'], ['3', 'PIS/COFINS/CSLL Retidos'],
    ['4', 'PIS/COFINS Retidos, CSLL Não Retido'], ['5', 'PIS Retido, COFINS/CSLL Não Retido'], ['6', 'COFINS Retido, PIS/CSLL Não Retido'],
    ['7', 'PIS Não Retido, COFINS/CSLL Retidos'], ['8', 'PIS/COFINS Não Retidos, CSLL Retido'], ['9', 'COFINS Não Retido, PIS/CSLL Retidos']];
  const cstDe = v => CST_PC.some(x => x[0] === String(v)) ? String(v) : '00';
  const retPcDe = v => RET_PC.some(x => x[0] === String(v)) ? String(v) : '0';
  const opcoes = (lista, sel) => lista.map(([c, t]) => `<option value="${c}"${c === sel ? ' selected' : ''}>${c} - ${esc(t)}</option>`).join('');
  const nomePc = (lista, c) => { const x = lista.find(y => y[0] === c); return x ? c + ' - ' + x[1] : c; };
  const DESCRICAO_PADRAO = 'Suporte técnico em informática, inclusive instalação, configuração e manutenção de programas de computação e bancos de dados. Competência {mes}/{ano}.';
  const IC = {
    nota: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
    chave: '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
    pdf: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M12 18v-6"/><path d="m9 15 3 3 3-3"/>',
    xml: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="m10 13-2 2 2 2"/><path d="m14 17 2-2-2-2"/>',
    ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
    busca: '<path d="M21 12a9 9 0 1 1-6.2-8.6"/><path d="M21 3v6h-6"/>',
    link: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    varinha: '<path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72"/><path d="m14 7 3 3"/><path d="M5 6v4"/><path d="M19 14v4"/><path d="M10 2v2"/><path d="M7 8H3"/><path d="M21 16h-4"/><path d="M11 3H9"/>',
    user: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    predio: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
    mais: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    lupa: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    alerta: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>'
  };
  const ic = k => `<svg class="nfic" viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
  const STATUS = { autorizada: ['ok', 'Autorizada'], rejeitada: ['err', 'Rejeitada'], cancelada: ['neu', 'Cancelada'], processando: ['warn', 'Emitindo…'], verificar: ['warn', 'Sem resposta'] };

  // Único usuário com acesso à aba Notas fiscais (as funções do servidor e as regras do banco conferem o mesmo e-mail)
  const DONO_NF = 'dcmadrug@gmail.com';
  let F = null, db = null, perfil = null, admin = false;
  let emis = [], docsEmis = [], notas = [], sel = '', unsubR = null, unsubN = null, ligado = false, revNome = '';
  let fTipo = '', fTom = '', fBusca = '', fPer = '3'; // filtros do histórico
  let FC = null; // formulário da nota para cliente

  /* ---------- Servidor (funções) ---------- */
  let fns = null;
  async function chamar(nome, dados) {
    if (!fns) fns = (async () => {
      const b = 'https://www.gstatic.com/firebasejs/10.12.2/';
      const [{ getApp }, Fx] = await Promise.all([import(b + 'firebase-app.js'), import(b + 'firebase-functions.js')]);
      return { Fx, f: Fx.getFunctions(getApp(), 'us-central1') };
    })();
    const { Fx, f } = await fns;
    try { return (await Fx.httpsCallable(f, nome, { timeout: 130000 })(dados)).data; }
    catch (e) {
      const c = String(e && e.code || '');
      if (c === 'functions/not-found' || c === 'functions/unavailable' || (c === 'functions/internal' && /internal/i.test(e.message)))
        throw new Error('A emissão de notas ainda não foi ativada no servidor. O administrador precisa concluir a ativação (docs/nfse.md).');
      throw new Error(e && e.message ? e.message : 'Não foi possível concluir.');
    }
  }

  /* ---------- Regras do cadastro (as mesmas do servidor) ---------- */
  function faltas(n) {
    n = n || {}; const f = [];
    if (!(Number(n.valor) > 0)) f.push('valor mensal da nota');
    if (dig(n.cnpj).length !== 14) f.push('CNPJ');
    if (dig(n.cMun).length !== 7) f.push('código IBGE do município');
    if (dig(n.cTribNac).length !== 6) f.push('código de tributação nacional');
    if (!['1', '2', '3'].includes(String(n.opSimpNac || ''))) f.push('situação no Simples Nacional');
    if (String(n.opSimpNac) === '3' && !(Number(n.pTotTribSN) > 0)) f.push('alíquota do Simples Nacional');
    return f;
  }
  // IBS e CBS na nota (Ato Conjunto RFB/CGIBS nº 4/2026, com os atos 7 e 27): o Simples, com IBS e CBS no DAS, começa em 01/03/2027;
  // quem não é optante já segue o cronograma geral. A DPS do Shotgun ainda não leva esse grupo (functions/nfse/dps.js).
  function avisoRegime(n) {
    const op = String((n && n.opSimpNac) || ''), hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
    const aviso = (forte, t) => `<div class="nfaviso${forte ? ' forte' : ''}">${ic('alerta')}<span>${t}</span></div>`;
    if (op === '1') return aviso(true, '<b>Não optante do Simples.</b> Esta nota precisa de IBS, CBS e do total aproximado de tributos, que o Shotgun ainda não envia. O Emissor Nacional pode recusar.');
    if (op !== '3') return '';
    return hoje >= '2027-03-01'
      ? aviso(true, '<b>IBS e CBS obrigatórios desde 01/03/2027.</b> O Shotgun ainda não envia esses campos do Simples Nacional. Confira com o contador antes de emitir.')
      : aviso(false, '<b>Simples Nacional.</b> A nota sai sem IBS e CBS, que passam a ser obrigatórios em 01/03/2027. Quem optou por recolher os dois fora do DAS segue outro prazo.');
  }
  const faltasCli = n => faltas(n).filter(x => x !== 'valor mensal da nota');
  const amb = n => (n && n.ambiente === 'producao' ? 'producao' : 'restrita');
  const ambPill = a => a === 'producao' ? '<span class="nfpill ok">Produção</span>' : '<span class="nfpill warn">Teste · sem valor fiscal</span>';
  function certInfo(c) {
    if (!c || !c.validoAte) return { ok: false, cls: 'err', txt: 'Não enviado' };
    const ate = new Date(c.validoAte), dias = Math.floor((ate - Date.now()) / 864e5);
    if (dias < 0) return { ok: false, cls: 'err', txt: 'Vencido em ' + dataBr(ate) };
    if (dias <= 30) return { ok: true, cls: 'warn', txt: `Vence em ${dias} ${dias === 1 ? 'dia' : 'dias'} (${dataBr(ate)})` };
    return { ok: true, cls: 'ok', txt: 'Válido até ' + dataBr(ate) };
  }
  const descricaoDe = (n, comp) => { const [a, m] = comp.split('-'); return String((n && n.descricao) || DESCRICAO_PADRAO).replace(/\{mes\}/g, m).replace(/\{mesNome\}/g, MESES[+m - 1]).replace(/\{ano\}/g, a).replace(/\{competencia\}/g, `${m}/${a}`); };
  // Competências oferecidas: o mês atual e os dois anteriores (horário de Brasília)
  function competencias() {
    const b = new Date(Date.now() - 3 * 3600e3), l = [];
    for (let i = 0; i < 3; i++) { const d = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() - i, 1)); l.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`); }
    return l;
  }
  const notaDaComp = (eid, a, comp) => notas.filter(x => x.emissor === eid && tipoDe(x) === 'argo' && x.ambiente === a && x.competencia === comp).sort((x, y) => (dt(y.criado) || 0) - (dt(x.criado) || 0))[0];

  /* ---------- Campos com lista pesquisável: código de tributação nacional e código NBS ---------- */
  // Botão que mostra o código e a descrição; abre uma lista com busca por código ou por palavras da descrição.
  // O valor fica num input escondido (o mesmo data-nf / data-fc de antes), que recebe "change" ao escolher.
  // NBS: no topo vêm os indicados para o código de tributação escolhido no mesmo formulário (Anexo VIII da NFS-e Nacional).
  const LISTA_TRIB = () => window.SG_CTRIBNAC || [];
  const descTrib = c => { const d = dig(c), x = LISTA_TRIB().find(r => r[0] === d); return x ? x[1] : ''; };
  const descNbs = c => { const d = dig(c), x = (window.SG_NBS || []).find(r => r[0] === d); return x ? x[1] : ''; };
  const nbsIndicados = trib => ((window.SG_NBS_POR_TRIB || {})[dig(trib)] || []);
  const LISTAS = {
    trib: { lista: LISTA_TRIB, fmt: v => fmtTrib(v), desc: descTrib, vazio: 'Escolha o serviço na lista', fora: 'código fora da lista nacional',
      ph: 'Buscar por código ou serviço (ex.: 01.07 ou suporte)', rot: 'Buscar serviço', fonte: 'Lista nacional de serviços da NFS-e' },
    nbs: { lista: () => window.SG_NBS || [], fmt: v => fmtNbs(v), desc: descNbs, vazio: 'Escolha o NBS na lista (opcional)', fora: 'código fora da tabela NBS da NFS-e',
      ph: 'Buscar por código NBS ou descrição (ex.: 1.1501 ou suporte)', rot: 'Buscar código NBS', fonte: 'NBS 2.0 da NFS-e Nacional (Anexo B e Anexo VIII)' }
  };
  const normT = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const CHEV = '<svg class="nfic" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  // Código de tributação do mesmo formulário (para os NBS indicados)
  const tribDoForm = el => { const f = el && el.closest('.nngrid, .rvbasegrid, .nnsec, .nfrvbloco'); const i = f && f.querySelector('[data-fc="cTribNac"], [data-nf="cTribNac"]'); return i ? dig(i.value) : ''; };
  function rotuloBtn(tipo, valor, trib) {
    const L = LISTAS[tipo], d = dig(valor);
    if (!d) return `<span class="nfmut">${L.vazio}</span>${CHEV}`;
    const ds = L.desc(d), ind = tipo === 'nbs' && trib && nbsIndicados(trib).length && !nbsIndicados(trib).includes(d);
    return `<b>${esc(L.fmt(d))}</b><span>${esc(ds || L.fora)}</span>${ind ? `<em class="nftribfora" title="Não está entre os NBS indicados para o serviço ${esc(fmtTrib(trib))}">${ic('alerta')}</em>` : ''}${CHEV}`;
  }
  function campoLista(tipo, attr, valor, trib) {
    return `<span class="nftrib" data-lista="${tipo}"><input type="hidden" ${attr} value="${esc(LISTAS[tipo].fmt(dig(valor)))}"><button type="button" class="nftribbtn" data-trib-abrir aria-haspopup="listbox" aria-expanded="false">${rotuloBtn(tipo, valor, trib)}</button></span>`;
  }
  const campoTrib = (attr, valor) => campoLista('trib', attr, valor);
  const campoNbs = (attr, valor, trib) => campoLista('nbs', attr, valor, trib);
  function filtrar(tipo, q) {
    const qd = dig(q), pal = normT(q).split(/\s+/).filter(w => w && !/^\d+$/.test(w.replace(/\./g, '')));
    return LISTAS[tipo].lista().filter(([c, ds]) => (!qd || c.includes(qd)) && pal.every(w => normT(ds).includes(w)));
  }
  const itemLi = (tipo, c, ds, atual, foco) => `<li role="option" data-cod="${c}" class="${c === dig(atual) ? 'on' : ''}${foco ? ' foco' : ''}" aria-selected="${c === dig(atual)}"><b>${esc(LISTAS[tipo].fmt(c))}</b><span>${esc(ds)}</span></li>`;
  function listaHtml(tipo, q, atual, trib) {
    const l = filtrar(tipo, q);
    let topo = '', resto = l, n = 0;
    if (tipo === 'nbs') {
      const ind = nbsIndicados(trib), si = new Set(ind);
      const lInd = ind.length ? l.filter(([c]) => si.has(c)).sort((a, b) => ind.indexOf(a[0]) - ind.indexOf(b[0])) : [];
      if (lInd.length) { topo = `<li class="nftribgrupo" aria-hidden="true">Indicados para o serviço ${esc(fmtTrib(trib))}</li>` + lInd.map(([c, ds]) => itemLi(tipo, c, ds, atual, n++ === 0)).join('') + `<li class="nftribgrupo" aria-hidden="true">Todos os códigos NBS</li>`; resto = l.filter(([c]) => !si.has(c)); }
      if (!q) topo = `<li role="option" data-cod="" class="nftribnenhum${dig(atual) ? '' : ' on'}${n++ === 0 ? ' foco' : ''}"><span>Sem código NBS</span></li>` + topo;
    }
    if (!l.length && !topo) return '<li class="nftribvazio">Nenhum código encontrado.</li>';
    return topo + resto.slice(0, 120).map(([c, ds]) => itemLi(tipo, c, ds, atual, n++ === 0)).join('') + (resto.length > 120 ? `<li class="nftribvazio">Mais ${resto.length - 120}: refine a busca.</li>` : '');
  }
  function fecharTrib(exceto) { document.querySelectorAll('.nftribpop').forEach(p => { if (p !== exceto) { p.previousElementSibling?.setAttribute('aria-expanded', 'false'); p.remove(); } }); }
  function abrirTrib(btn) {
    const w = btn.closest('.nftrib'), tipo = w.dataset.lista || 'trib', L = LISTAS[tipo], hid = w.querySelector('input[type=hidden]'); if (w.querySelector('.nftribpop')) { fecharTrib(); return; }
    fecharTrib();
    const pop = document.createElement('div'); pop.className = 'nftribpop';
    pop.innerHTML = `<input type="search" class="nftribq" placeholder="${esc(L.ph)}" aria-label="${esc(L.rot)}"><ul role="listbox">${listaHtml(tipo, '', hid.value, tribDoForm(w))}</ul><p class="nftribfonte">${esc(L.fonte)}</p>`;
    w.appendChild(pop); btn.setAttribute('aria-expanded', 'true');
    const q = pop.querySelector('.nftribq'); q.focus();
    const on = pop.querySelector('li.on'); if (on) on.scrollIntoView({ block: 'center' });
  }
  function escolherTrib(li) {
    const w = li.closest('.nftrib'), tipo = w.dataset.lista || 'trib', hid = w.querySelector('input[type=hidden]'), btn = w.querySelector('.nftribbtn'), c = li.dataset.cod;
    hid.value = c ? LISTAS[tipo].fmt(c) : '';
    btn.innerHTML = rotuloBtn(tipo, c, tribDoForm(w));
    fecharTrib(); btn.focus();
    hid.dispatchEvent(new Event('input', { bubbles: true })); hid.dispatchEvent(new Event('change', { bubbles: true }));
    // Trocou o serviço: atualiza o aviso do NBS do mesmo formulário
    if (tipo === 'trib') { const f = w.closest('.nngrid, .rvbasegrid'), nb = f && f.querySelector('.nftrib[data-lista="nbs"]'); if (nb) nb.querySelector('.nftribbtn').innerHTML = rotuloBtn('nbs', nb.querySelector('input[type=hidden]').value, dig(c)); }
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-trib-abrir]'); if (b) { abrirTrib(b); return; }
    const li = e.target.closest('.nftribpop li[data-cod]'); if (li) { escolherTrib(li); return; }
    if (!e.target.closest('.nftribpop')) fecharTrib();
  });
  document.addEventListener('input', e => { if (!e.target.matches('.nftribq')) return; const pop = e.target.closest('.nftribpop'), w = pop.parentElement, hid = w.querySelector('input[type=hidden]'); pop.querySelector('ul').innerHTML = listaHtml(w.dataset.lista || 'trib', e.target.value, hid.value, tribDoForm(w)); });
  document.addEventListener('keydown', e => {
    if (!e.target.matches('.nftribq')) return;
    const pop = e.target.closest('.nftribpop'), lis = [...pop.querySelectorAll('li[data-cod]')], i = lis.findIndex(l => l.classList.contains('foco'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = Math.max(0, Math.min(lis.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))); lis.forEach(l => l.classList.remove('foco')); if (lis[n]) { lis[n].classList.add('foco'); lis[n].scrollIntoView({ block: 'nearest' }); } }
    else if (e.key === 'Enter') { e.preventDefault(); if (lis[i]) escolherTrib(lis[i]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const btn = pop.parentElement.querySelector('.nftribbtn'); fecharTrib(); btn.focus(); }
  });

  /* ---------- Aba Notas fiscais ---------- */
  const revDe = r => r.revendaNome ? ' · ' + r.revendaNome : '';
  // Lista de emissores: os cadastros gravados e, para o ADM, os vendedores ativos de cada revenda (mesmo sem cadastro ainda)
  function montarEmis() {
    const m = new Map(docsEmis.map(d => [d.id, { ...d }]));
    const add = (id, nome, revenda, rn) => { const x = m.get(id) || { id, nfse: {} }; x.nome = x.nome || nome; x.revenda = x.revenda || revenda || ''; x.revendaNome = rn || x.revendaNome || ''; m.set(id, x); };
    if (admin && window.sgVendedoresNf) (window.sgVendedoresNf() || []).forEach(v => add(v.uid, v.nome, v.revenda, v.revendaNome));
    if (perfil && (!admin || perfil.revenda)) add(perfil.uid, perfil.nome || perfil.email || 'Você', perfil.revenda || '', admin ? '' : revNome);
    emis = [...m.values()].filter(x => admin || x.id === perfil.uid);
  }
  const ordem = l => l.slice().sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  function desenhar() {
    const v = $('viewNf'); if (!v || !perfil) return;
    montarEmis();
    if (!admin) sel = perfil.uid;
    if (sel && !emis.some(r => r.id === sel)) sel = admin ? '' : sel;
    const s = $('nfRevSel');
    if (s) {
      s.innerHTML = ['<option value="">Todos os vendedores</option>'].concat(ordem(emis).map(r => `<option value="${esc(r.id)}">${esc(r.nome)}${esc(revDe(r))}</option>`)).join('');
      s.hidden = !admin; s.value = sel;
    }
    $('nfSub').textContent = admin ? 'Cada vendedor emite do próprio CNPJ pelo Emissor Nacional: a mensal para a Argo e as dos clientes dele.' : 'Suas notas de serviço pelo Emissor Nacional, do seu CNPJ: a mensal para a Argo e as dos seus clientes.';
    const r = emis.find(x => x.id === sel);
    const nv = $('nfNova'); if (nv) { nv.hidden = !r; }
    $('nfPainel').innerHTML = r ? painelEmissor(r) : painelTodas();
    desenharHist();
  }

  function painelTodas() {
    if (!emis.length) return '<div class="fincard"><p class="nfvazio">Nenhum vendedor em revenda.</p></div>';
    const comp = competencias()[0];
    const linhas = ordem(emis).map(r => {
      const n = r.nfse || {}, a = amb(n), f = faltas(n), c = certInfo(r.nfseCert), nt = notaDaComp(r.id, a, comp), st = nt ? STATUS[nt.status] || ['neu', nt.status] : null;
      return `<tr data-nfabrir="${esc(r.id)}" tabindex="0"><td><b>${esc(r.nome)}</b>${r.revendaNome ? `<br><small class="nfmut">${esc(r.revendaNome)}</small>` : ''}</td><td class="nfnum">${n.valor ? brl(n.valor) : '<span class="nfmut">—</span>'}</td>
        <td>${f.length ? `<span class="nfpill err">Falta ${f.length === 1 ? '1 campo' : f.length + ' campos'}</span>` : '<span class="nfpill ok">Completo</span>'}</td>
        <td><span class="nfpill ${c.cls}">${esc(c.txt)}</span></td><td>${ambPill(a)}</td>
        <td>${st ? `<span class="nfpill ${st[0]}">${esc(st[1])}${nt.numero ? ' nº ' + esc(nt.numero) : ''}</span>` : '<span class="nfmut">Não emitida</span>'}</td></tr>`;
    }).join('');
    return `<section class="fincard"><h3>Vendedores <small>nota de ${esc(compLongo(comp))}</small></h3><div class="nftabwrap"><table class="nftab"><thead><tr><th>Vendedor</th><th>Valor mensal</th><th>Cadastro fiscal</th><th>Certificado A1</th><th>Ambiente</th><th>Nota do mês</th></tr></thead><tbody>${linhas}</tbody></table></div>
      <p class="hint">Toque num vendedor para ver o cadastro fiscal, o certificado e emitir. Cada um emite do próprio CNPJ.</p></section>`;
  }

  function painelEmissor(r) {
    const n = r.nfse || {}, a = amb(n), f = faltas(n), fc = faltasCli(n), c = certInfo(r.nfseCert), cs = competencias(), eu = r.id === perfil.uid;
    const compSel = $('nfComp') && cs.includes($('nfComp').value) ? $('nfComp').value : cs[0];
    const nt = notaDaComp(r.id, a, compSel), bloqueada = nt && ['autorizada', 'processando', 'verificar'].includes(nt.status);
    const pode = !f.length && c.ok && !bloqueada, st = nt ? STATUS[nt.status] || ['neu', nt.status] : null;
    const motivo = f.length ? 'Complete o cadastro fiscal.' : !c.ok ? 'Envie o certificado A1.' : bloqueada ? (nt.status === 'autorizada' ? `Já emitida (nº ${esc(nt.numero || '')}).` : 'Há uma emissão sem resposta. Use "Verificar" no histórico.') : 'Você confere todos os dados antes de enviar.';
    const mes = cs[0], cli = notas.filter(x => x.emissor === r.id && tipoDe(x) === 'cliente' && x.ambiente === a && x.competencia === mes && x.status !== 'rejeitada');
    const ok = cli.filter(x => x.status === 'autorizada'), pend = cli.filter(x => ['processando', 'verificar'].includes(x.status)).length;
    const podeCli = !fc.length && c.ok, cert = r.nfseCert || {};
    return `<section class="fincard nfrev">
      <div class="nfrevtopo"><h3>${esc(eu && !admin ? 'Suas notas' : r.nome)}${n.razao || n.cnpj ? ` <small>${esc(n.razao || '')}${n.cnpj ? ' · ' + esc(fmtCnpj(n.cnpj)) : ''}</small>` : ''}</h3>${ambPill(a)}</div>
      <div class="nfgrid">
        <div class="nfbloco"><span class="nfrot">${ic('predio')} Mensal para a Argo</span><b class="nfvalor">${n.valor ? brl(n.valor) : '—'}</b>
          ${st ? `<span class="nfpill ${st[0]}">${esc(compTxt(compSel))}: ${esc(st[1])}${nt.numero ? ' nº ' + esc(nt.numero) : ''}</span>` : `<span class="nfpill neu">${esc(compTxt(compSel))} não emitida</span>`}
          <div class="nfemitir"><label class="ulab">Competência<select id="nfComp">${cs.map(x => `<option value="${x}"${x === compSel ? ' selected' : ''}>${esc(compLongo(x))}</option>`).join('')}</select></label>
          <button type="button" data-nf-acao="conferir"${pode ? '' : ' disabled'}>${ic('nota')} Emitir nota de ${esc(compTxt(compSel))}</button></div>
          <small>${motivo}</small></div>
        <div class="nfbloco"><span class="nfrot">${ic('user')} Notas para clientes em ${esc(compTxt(mes))}</span><b class="nfvalor">${cli.length} ${cli.length === 1 ? 'nota' : 'notas'}</b>
          <small>${brl(ok.reduce((t, x) => t + (Number(x.valor) || 0), 0))} autorizado no mês${pend ? ` · ${pend} aguardando verificação` : ''}</small>
          <button type="button" class="primary" data-nf-acao="cliente"${podeCli ? '' : ' disabled'}>${ic('mais')} Nota para cliente</button>
          ${podeCli ? '' : `<small>${fc.length ? 'Complete o cadastro fiscal.' : 'Envie o certificado A1.'}</small>`}</div>
        <div class="nfbloco"><span class="nfrot">${ic('chave')} Certificado e cadastro fiscal</span><span class="nfpill ${c.cls}">${esc(c.txt)}</span>
          ${cert.titular ? `<small>${esc(titularLimpo(cert.titular))}${cert.cnpj ? ' · ' + esc(fmtCnpj(cert.cnpj)) : ''}</small>` : `<small>O arquivo .pfx ou .p12 do e-CNPJ ${eu ? 'do seu CNPJ' : 'do CNPJ do vendedor'}.</small>`}
          ${f.length ? `<span class="nfpill err">Falta: ${esc(f.join(', '))}</span>` : '<small>Cadastro fiscal completo.</small>'}
          <div class="nfcadacts"><button type="button" data-nf-acao="cad">${ic('predio')} Cadastro fiscal</button><button type="button" data-nf-acao="cert">${cert.titular ? 'Trocar certificado' : 'Enviar certificado'}</button></div></div>
      </div>
    </section>`;
  }

  function desenharHist() {
    const el = $('nfHist'); if (!el) return;
    const base = notas.filter(x => !sel || x.emissor === sel);
    // tomadores para o filtro
    const tm = $('nfFTom');
    if (tm) {
      const m = new Map(); base.forEach(x => { const d = dig(x.tomador?.doc || x.tomador?.cnpj); if (d && !m.has(d)) m.set(d, x.tomador?.nome || fmtDoc(d)); });
      const ops = [...m.entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'pt-BR'));
      tm.innerHTML = '<option value="">Todos os tomadores</option>' + ops.map(([d, nm]) => `<option value="${d}">${esc(nm)}</option>`).join('');
      if (!m.has(fTom)) fTom = ''; tm.value = fTom;
    }
    document.querySelectorAll('#nfTipoSeg [data-nftipo]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.nftipo === fTipo)));
    const corte = fPer === '0' ? '' : competencias().length && (() => { const b = new Date(Date.now() - 3 * 3600e3), d = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() - (Number(fPer) - 1), 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; })();
    const bq = fBusca.trim().toLowerCase(), bqd = dig(fBusca);
    const lista = base.filter(x => (!fTipo || tipoDe(x) === fTipo) && (!fTom || dig(x.tomador?.doc || x.tomador?.cnpj) === fTom) && (!corte || String(x.competencia) >= corte)
      && (!bq || String(x.tomador?.nome || '').toLowerCase().includes(bq) || String(x.emissorNome || x.revendaNome || '').toLowerCase().includes(bq) || (bqd && (dig(x.tomador?.doc || x.tomador?.cnpj).includes(bqd) || String(x.numero || '') === bqd))))
      .sort((a, b) => String(b.competencia).localeCompare(String(a.competencia)) || (dt(b.criado) || 0) - (dt(a.criado) || 0));
    $('nfHistSub').textContent = base.length ? (lista.length !== base.length ? lista.length + ' de ' : '') + base.length + (base.length === 1 ? ' nota' : ' notas') : '';
    if (!base.length) { el.innerHTML = '<p class="nfvazio">Nenhuma nota emitida ainda.</p>'; return; }
    if (!lista.length) { el.innerHTML = '<p class="nfvazio">Nenhuma nota com esses filtros.</p>'; return; }
    const cols = sel ? 6 : 7;
    el.innerHTML = `<div class="nftabwrap"><table class="nftab"><thead><tr><th>Competência</th>${sel ? '' : '<th>Vendedor</th>'}<th>Tomador</th><th>Número</th><th>Valor</th><th>Situação</th><th></th></tr></thead><tbody>${lista.map(x => {
      const st = STATUS[x.status] || ['neu', x.status], quando = dt(x.criado), cliente = tipoDe(x) === 'cliente';
      const err = x.status === 'rejeitada' || x.status === 'verificar' ? (x.erros || []).map(e => `<li>${e.codigo ? '<b>' + esc(e.codigo) + '</b> ' : ''}${esc(e.descricao)}${e.complemento ? ' · ' + esc(e.complemento) : ''}</li>`).join('') : '';
      return `<tr data-nota="${esc(x.id)}"><td><b>${esc(compTxt(x.competencia))}</b>${x.ambiente !== 'producao' ? ' <span class="nfpill warn mini">Teste</span>' : ''}</td>${sel ? '' : `<td>${esc(x.emissorNome || x.revendaNome)}${x.emissor ? '' : ' <span class="nfpill neu mini">Revenda</span>'}</td>`}
        <td><span class="nntag${cliente ? '' : ' argo'}">${cliente ? 'Cliente' : 'Argo mensal'}</span> <b>${esc(x.tomador?.nome || '')}</b><br><small class="nfmut">${esc(fmtDoc(x.tomador?.doc || x.tomador?.cnpj))}${(x.emitidoPor || {}).nome ? ' · por ' + esc(x.emitidoPor.nome) : ''}${quando ? ' em ' + esc(quando.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })) : ''}</small></td>
        <td class="nfnum">${esc(x.numero || '—')}</td><td class="nfnum">${brl(x.valor)}</td><td><span class="nfpill ${st[0]}">${esc(st[1])}</span></td>
        <td><div class="nfacts">${x.status === 'autorizada' || x.status === 'cancelada' ? `<button type="button" data-nf-acao="pdf" title="Baixar PDF" aria-label="Baixar PDF">${ic('pdf')}</button>${x.xml ? `<button type="button" data-nf-acao="xml" title="Baixar XML" aria-label="Baixar XML">${ic('xml')}</button>` : ''}${x.chave && x.ambiente === 'producao' ? `<a class="nfbtn" href="https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${esc(x.chave)}" target="_blank" rel="noopener" title="Consultar no portal da NFS-e" aria-label="Consultar no portal da NFS-e">${ic('link')}</a>` : ''}` : ''}
          ${x.status === 'autorizada' ? `<button type="button" data-nf-acao="cancelar" title="Cancelar nota" aria-label="Cancelar nota">${ic('ban')}</button>` : ''}
          ${x.status === 'verificar' ? `<button type="button" data-nf-acao="verificar">${ic('busca')} Verificar</button>` : ''}</div></td></tr>
        ${err ? `<tr class="nferros"><td colspan="${cols}"><ul>${err}</ul></td></tr>` : ''}`;
    }).join('')}</tbody></table></div>`;
  }

  /* ---------- Diálogo ---------- */
  function dlg(titulo, html, largo) {
    const d = $('nfDlg'); d.classList.toggle('largo', !!largo); $('nfDlgTit').textContent = titulo; $('nfDlgBody').innerHTML = html;
    if (!d.open) d.showModal(); return d;
  }
  const fechar = () => { const d = $('nfDlg'); if (d && d.open) d.close(); };

  function abrirCert(r) {
    const eu = r.id === perfil.uid;
    dlg('Certificado A1 · ' + r.nome, `
      <p class="hint">Use o e-CNPJ A1 ${eu ? 'do seu CNPJ' : 'do CNPJ de ' + esc(r.nome)} (arquivo .pfx ou .p12) e a senha dele. As notas saem desse CNPJ. O certificado A3, em token ou cartão, não funciona aqui.</p>
      <label class="ulab">Arquivo do certificado<input type="file" id="nfPfx" accept=".pfx,.p12,application/x-pkcs12"></label>
      <label class="ulab">Senha do certificado${window.olhoSenha ? window.olhoSenha('<input type="password" id="nfSenha" autocomplete="off">') : '<input type="password" id="nfSenha" autocomplete="off">'}</label>
      <div class="nfaviso">${ic('chave')}<span>O arquivo e a senha são cifrados no servidor e ninguém consegue baixá-los de volta, nem o administrador. Servem só para assinar e enviar as notas ${eu ? 'que você emitir' : 'deste vendedor'}.</span></div>
      <p class="hint" id="nfDlgMsg" role="status"></p>
      <div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" data-nf-dlg="fechar">Cancelar</button><button type="button" class="primary" data-nf-dlg="enviarCert" data-eid="${esc(r.id)}">Enviar certificado</button></div>`);
  }

  // Cadastro fiscal do vendedor (CNPJ pessoal, município, Simples, códigos do serviço, valor da mensal). Cada campo salva ao sair dele.
  function abrirCadastro(r) {
    dlg('Cadastro fiscal · ' + r.nome, blocoCadastro(r) + `<p class="hint" id="nfCadMsg" role="status"></p>
      <div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" class="primary" data-nf-dlg="fechar">Pronto</button></div>`, true);
  }

  function abrirConferencia(r, comp) {
    const n = r.nfse || {}, a = amb(n), cert = r.nfseCert || {}, al = Number(n.aliquota) || 0;
    const sn = { 1: 'Não optante do Simples Nacional', 2: 'MEI', 3: 'Simples Nacional (ME/EPP)' }[String(n.opSimpNac)] || '';
    dlg('Conferir e emitir NFS-e', `
      <div class="nfconf">
        <div><span class="nfrot">Prestador (vendedor)</span><b>${esc(n.razao || titularLimpo(cert.titular) || r.nome)}</b><small>${esc(fmtCnpj(n.cnpj))}${n.municipio ? ' · ' + esc(n.municipio) : ''}${sn ? ' · ' + esc(sn) : ''}</small></div>
        <div><span class="nfrot">Tomador</span><b>${esc(TOMADOR.nome)}</b><small>${esc(fmtCnpj(TOMADOR.cnpj))} · ${esc(TOMADOR.cidade)}</small></div>
        <div><span class="nfrot">Competência</span><b>${esc(compLongo(comp))}</b></div>
        <div><span class="nfrot">Serviço</span><b>${esc(fmtTrib(n.cTribNac))}</b>${descTrib(n.cTribNac) ? `<small>${esc(descTrib(n.cTribNac))}</small>` : ''}<small>${n.cNBS ? 'NBS ' + esc(fmtNbs(n.cNBS)) + (descNbs(n.cNBS) ? ' · ' + esc(descNbs(n.cNBS)) : '') : ''}</small></div>
        <div class="largo"><span class="nfrot">Descrição na nota</span><p>${esc(descricaoDe(n, comp))}</p></div>
      </div>
      <div class="nftotais"><div><small>Valor do serviço</small><b>${brl(n.valor)}</b></div><div><small>ISS ${al ? '(' + String(al).replace('.', ',') + '%, estimado)' : ''}</small><b>${al ? brl(n.valor * al / 100) : 'pela prefeitura'}</b></div><div><small>Retenção do ISS</small><b>Não retido</b></div></div>
      <div class="nfconf nfpc"><div><span class="nfrot">Situação tributária do PIS/COFINS</span><b>${esc(nomePc(CST_PC, cstDe(n.pisCofinsCst)))}</b></div><div><span class="nfrot">Retenção do PIS/COFINS/CSLL</span><b>${esc(nomePc(RET_PC, retPcDe(n.tpRetPisCofins)))}</b></div></div>
      ${a === 'producao'
        ? `<div class="nfaviso forte">${ic('alerta')}<span><b>Nota real.</b> Ao confirmar, a NFS-e é emitida no Emissor Nacional e vale para a Receita e a prefeitura. Para corrigir depois, só cancelando.</span></div>`
        : `<div class="nfaviso">${ic('alerta')}<span><b>Teste (Produção Restrita).</b> A nota é emitida no ambiente de testes do Emissor Nacional e não tem valor fiscal.</span></div>`}
      ${avisoRegime(n)}
      <p class="hint" id="nfDlgMsg" role="status"></p>
      <div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" data-nf-dlg="fechar">Cancelar</button><button type="button" class="primary" data-nf-dlg="emitir" data-eid="${esc(r.id)}" data-comp="${comp}" data-valor="${Number(n.valor)}">${ic('nota')} ${a === 'producao' ? 'Emitir nota' : 'Emitir nota de teste'}</button></div>`);
  }

  /* ---------- Nova nota e nota para cliente ---------- */
  function abrirNova(r) {
    const n = r.nfse || {};
    dlg('Nova nota fiscal · ' + r.nome, `
      <p class="hint">Escolha para quem é a nota. As duas saem do CNPJ ${r.id === perfil.uid ? 'seu' : 'de ' + esc(r.nome)}, com o certificado e o cadastro fiscal ${r.id === perfil.uid ? 'seus' : 'dele'}.</p>
      <div class="nntipo"><button type="button" data-nf-dlg="tipoArgo" data-eid="${esc(r.id)}"><span class="nnic">${ic('predio')}</span><b>Mensal para a Argo</b><small>A nota de serviço do mês, com o valor do cadastro fiscal. Uma por competência.</small></button>
      <button type="button" data-nf-dlg="tipoCli" data-eid="${esc(r.id)}"><span class="nnic">${ic('user')}</span><b>Para um cliente</b><small>Escolha um cliente do CRM ou informe outro CNPJ ou CPF. Valor e descrição livres.</small></button></div>
      ${amb(n) === 'producao' ? `<div class="nfaviso forte">${ic('alerta')}<span><b>Produção.</b> As notas têm valor fiscal.</span></div>` : `<div class="nfaviso">${ic('alerta')}<span><b>Teste (Produção Restrita).</b> Enquanto o cadastro estiver em Teste, as notas não têm valor fiscal.</span></div>`}
      <p class="hint" id="nfDlgMsg" role="status"></p>
      <div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" data-nf-dlg="fechar">Cancelar</button></div>`);
  }
  // Clientes do vendedor: as propostas aceitas que são dele
  const clientesCrm = eid => (window.sgClientesNf ? window.sgClientesNf({ owner: eid }) : []) || [];
  const descCli = comp => { const [a, m] = comp.split('-'); return `Licença de uso e suporte do sistema. Competência ${m}/${a}.`; };
  // Despesas "Repassar ao cliente" desse cliente (despesas.js), que podem entrar na nota somando ao valor
  // Só as despesas lançadas pelo próprio vendedor
  const despDoCliente = (cnpj, leadIds) => (window.sgDespRepasse ? window.sgDespRepasse({ cnpj, leadIds, uid: FC && FC.eid }) : []) || [];
  const fmtDataCurta = iso => { const [y, m, d] = String(iso || '').split('-'); return d ? `${d}/${m}/${y}` : ''; };
  // O que entra na nota: itens da proposta marcados "Não constar em contrato" e despesas "Repassar ao cliente".
  // Marcar ou desmarcar soma ou tira do valor do serviço (que continua editável).
  const fmtQtd = q => { const n = Number(String(q ?? '').replace(',', '.')); return n > 1 ? `${String(q).replace('.', ',')} × ` : ''; };
  function totCobrar() {
    const ti = (FC.itens || []).filter(x => FC.itensSel.has(x.id)).reduce((a, x) => a + x.valor, 0), td = (FC.desp || []).filter(d => FC.despSel.has(d.id)).reduce((a, d) => a + d.valor, 0);
    return { ti, td, t: Math.round((ti + td) * 100) / 100 };
  }
  const totTxt = () => { const { ti, td, t } = totCobrar(); return t ? `Marcado: ${brl(t)}${ti && td ? ` (${brl(ti)} da proposta + ${brl(td)} de despesas)` : ''}. Entra no valor do serviço.` : 'Nada marcado.'; };
  function despHtml() {
    const it = FC.itens || [], l = FC.desp || [], cli = FC.cli || dig(FC.t.doc).length >= 11;
    if (!it.length && !l.length) return cli ? `<p class="hint nndesp0">${FC.cli ? 'Nenhum item "Não constar em contrato" nas propostas aceitas e nenhuma despesa "Repassar ao cliente" pendente para este cliente.' : 'Nenhuma despesa "Repassar ao cliente" pendente para este cliente.'}</p>` : '';
    const itemHtml = x => `<label class="nndespl"><input type="checkbox" data-fc-item="${esc(x.id)}"${FC.itensSel.has(x.id) ? ' checked' : ''}><span><b>${esc(fmtQtd(x.qty))}${esc(x.desc)}</b><small>${esc(x.rot)}${x.tipo === 'men' ? ' (por mês)' : ''}${x.numero ? ' · proposta nº ' + esc(x.numero) : ''}</small></span><em>${brl(x.valor)}</em></label>`;
    const grupo = (tit, html) => `<span class="nndespg">${tit}</span>${html}`;
    return `<div class="nndesp"><span class="nfrot">${ic('nota')} O que entra nesta nota <small>(marque o que cobrar)</small></span>
      ${it.some(x => x.fora) ? grupo('Da proposta · Não constar em contrato', it.filter(x => x.fora).map(itemHtml).join('')) : it.length ? '<p class="hint">Nenhum item marcado "Não constar em contrato" nas propostas aceitas deste cliente.</p>' : ''}
      ${it.some(x => !x.fora) ? `<details class="nnoutros"${it.some(x => !x.fora && FC.itensSel.has(x.id)) ? ' open' : ''}><summary class="nndespg">Outros itens da proposta (já no contrato) · ${it.filter(x => !x.fora).length}</summary>${it.filter(x => !x.fora).map(itemHtml).join('')}</details>` : ''}
      ${l.length ? grupo('Despesas a repassar', l.map(d => `<label class="nndespl"><input type="checkbox" data-fc-desp="${esc(d.id)}"${FC.despSel.has(d.id) ? ' checked' : ''}><span><b>${esc(d.tipo)}${d.estab ? ' · ' + esc(d.estab) : ''}</b><small>${esc([fmtDataCurta(d.data), d.nome].filter(Boolean).join(' · '))}</small></span><em>${brl(d.valor)}</em></label>`).join('')) : ''}
      <p class="hint" id="nfDespTot">${totTxt()}</p></div>`;
  }
  function trocarCobrar(lista, sel, id, on) {
    const d = (lista || []).find(x => x.id === id); if (!d || on === sel.has(id)) return;
    if (on) sel.add(id); else sel.delete(id);
    const v = Math.max(0, Math.round(((valorFC() || 0) + (on ? d.valor : -d.valor)) * 100) / 100);
    FC.valor = v ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
    const i = $('nfDlgBody').querySelector('[data-fc="valor"]'); if (i) i.value = FC.valor;
    const t = $('nfDespTot'); if (t) t.textContent = totTxt();
  }
  const trocarDesp = (id, on) => trocarCobrar(FC.desp, FC.despSel, id, on);
  const trocarItem = (id, on) => trocarCobrar(FC.itens, FC.itensSel, id, on);
  function abrirCliente(r) {
    const n = r.nfse || {};
    FC = { eid: r.id, modo: 'crm', busca: '', cli: null, t: { doc: '', nome: '', municipio: '', cMun: '', cep: '', xLgr: '', nro: '', xCpl: '', xBairro: '', email: '' },
      comp: competencias()[0], valor: '', cTribNac: fmtTrib(n.cTribNac), cNBS: fmtNbs(n.cNBS), descricao: '', desp: [], despSel: new Set(), itens: [], itensSel: new Set(), ret: String(n.retPadrao) === '2' ? '2' : '1', cst: cstDe(n.pisCofinsCst), retPc: retPcDe(n.tpRetPisCofins), aliquota: n.aliquota || '' };
    desenharCliente();
  }
  function listaClientes() {
    const q = FC.busca.trim().toLowerCase(), qd = dig(FC.busca);
    const l = clientesCrm(FC.eid).filter(c => !q || String(c.nome).toLowerCase().includes(q) || String(c.fantasia || '').toLowerCase().includes(q) || (qd && dig(c.cnpj).includes(qd))).slice(0, 8);
    if (!clientesCrm(FC.eid).length) return '<p class="nfvazio">Nenhum cliente com contrato aceito nas propostas deste vendedor. Use "Outro CNPJ ou CPF".</p>';
    if (!l.length) return '<p class="nfvazio">Nenhum cliente encontrado.</p>';
    return l.map(c => { const on = FC.cli && FC.cli.k === c.k; return `<div class="nncli${on ? ' on' : ''}"><div><b>${esc(c.nome)}</b><small>${[c.cnpj ? fmtCnpj(c.cnpj) : 'sem CNPJ', c.cidade, (c.itens || []).filter(x => x.fora).length ? `${c.itens.filter(x => x.fora).length} ${c.itens.filter(x => x.fora).length === 1 ? 'item' : 'itens'} fora do contrato` : 'sem itens fora do contrato'].filter(Boolean).map(esc).join(' · ')}</small></div>${on ? '<span class="nfpill ok">Escolhido</span>' : `<button type="button" data-nf-dlg="escolher" data-k="${esc(c.k)}">Escolher</button>`}</div>`; }).join('');
  }
  function desenharCliente(foco) {
    const r = emis.find(x => x.id === FC.eid) || { nome: '' }, t = FC.t, outro = FC.modo === 'outro', cs = competencias();
    const inp = (k, rot, extra) => `<label class="ulab${extra && extra.largo ? ' largo' : ''}">${rot}<input data-fc="${k}" value="${esc(k.startsWith('t.') ? t[k.slice(2)] : FC[k])}"${extra && extra.ph ? ` placeholder="${esc(extra.ph)}"` : ''}${extra && extra.mode ? ` inputmode="${extra.mode}"` : ''}></label>`;
    dlg('Nota para cliente · ' + r.nome, `
      <div class="nnsec"><span class="nfrot">${ic('user')} Tomador</span>
        <div class="nnseg"><button type="button" data-nf-dlg="modoCrm" aria-pressed="${!outro}">Cliente do CRM</button><button type="button" data-nf-dlg="modoOutro" aria-pressed="${outro}">Outro CNPJ ou CPF</button></div>
        ${outro ? `<div class="nnbusca"><input data-fc="t.doc" value="${esc(t.doc)}" placeholder="CNPJ ou CPF" inputmode="numeric" aria-label="CNPJ ou CPF"><button type="button" data-nf-dlg="buscarDoc">${ic('lupa')} Buscar na Receita</button></div>`
          : `<div class="nnbusca"><input data-fc-busca value="${esc(FC.busca)}" placeholder="Buscar cliente por nome, fantasia ou CNPJ" aria-label="Buscar cliente"></div><div class="nnlista" id="nfCliLista">${listaClientes()}</div>`}
        <p class="hint" id="nfCliMsg" role="status">${FC.msgCli || ''}</p>
        <div class="nngrid">${outro ? '' : inp('t.doc', 'CNPJ / CPF', { mode: 'numeric' })}${inp('t.nome', 'Razão social / nome', outro ? { largo: 1 } : null)}
          ${inp('t.municipio', 'Município', { ph: 'Cidade/UF' })}${inp('t.cep', 'CEP', { mode: 'numeric' })}
          ${inp('t.xLgr', 'Logradouro', { largo: 1 })}${inp('t.nro', 'Número')}${inp('t.xCpl', 'Complemento')}${inp('t.xBairro', 'Bairro')}${inp('t.email', 'E-mail do cliente <small>(opcional)</small>')}</div>
        <p class="hint">O endereço só vai na nota se estiver completo (município, CEP, logradouro e bairro).</p></div>
      <div class="nnsec"><span class="nfrot">${ic('nota')} Serviço</span><div class="nngrid">
        <label class="ulab">Competência<select data-fc="comp">${cs.map(x => `<option value="${x}"${x === FC.comp ? ' selected' : ''}>${esc(compLongo(x))}</option>`).join('')}</select></label>
        ${inp('valor', 'Valor do serviço (R$)', { ph: '0,00', mode: 'decimal' })}<div class="ulab nftriblab">Código de tributação nacional${campoTrib('data-fc="cTribNac"', FC.cTribNac)}</div><div class="ulab nftriblab largo">Código NBS <small>(opcional)</small>${campoNbs('data-fc="cNBS"', FC.cNBS, FC.cTribNac)}</div>
        <label class="ulab largo">Descrição na nota<textarea data-fc="descricao" rows="2" maxlength="2000">${esc(FC.descricao)}</textarea></label>
        <label class="ulab">Retenção do ISSQN pelo tomador<select data-fc="ret"><option value="1"${FC.ret === '1' ? ' selected' : ''}>Não</option><option value="2"${FC.ret === '2' ? ' selected' : ''}>Sim, retido pelo tomador</option></select></label>
        ${inp('aliquota', 'Alíquota do ISS (%) <small>(conferência)</small>', { mode: 'decimal' })}
        <label class="ulab">Situação tributária do PIS/COFINS<select data-fc="cst">${opcoes(CST_PC, FC.cst)}</select></label>
        <label class="ulab">Tipo de retenção do PIS/COFINS/CSLL<select data-fc="retPc">${opcoes(RET_PC, FC.retPc)}</select></label></div>
        ${despHtml()}
        <p class="hint">${FC.cli ? ((FC.itens || []).some(x => x.fora) ? 'O valor começa com as mensalidades "Não constar em contrato" da proposta; marque ou desmarque acima e ajuste o valor se precisar. ' : 'Esse cliente não tem item marcado "Não constar em contrato" na proposta: informe o valor. ') : ''}Código do serviço, retenções e PIS/COFINS vêm do cadastro fiscal; dá para trocar só nesta nota.</p></div>
      <p class="hint" id="nfDlgMsg" role="status"></p>
      <div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" data-nf-dlg="fechar">Cancelar</button><button type="button" class="primary" data-nf-dlg="conferirCli">Conferir a nota</button></div>`, true);
    if (foco) { const f = $('nfDlgBody').querySelector(foco); if (f) { f.focus(); if (f.setSelectionRange) f.setSelectionRange(f.value.length, f.value.length); } }
  }
  // Preenche o tomador com a consulta do CNPJ (endereço, município, IBGE, e-mail)
  async function completarTomador(cnpj) {
    if (dig(cnpj).length !== 14 || !window.cnpjInfo) return false;
    const i = await window.cnpjInfo(dig(cnpj)).catch(() => null); if (!i || !FC) return false;
    const t = FC.t;
    t.nome = i.razao || t.nome; t.xLgr = i.rua || t.xLgr; t.nro = i.numero || t.nro; t.xCpl = i.complemento || t.xCpl; t.xBairro = i.bairro || t.xBairro;
    t.cep = fmtCep(i.cep) || t.cep; if (i.email && !t.email) t.email = i.email;
    if (i.municipio && i.uf) { t.municipio = cidadeBonita(i.municipio) + '/' + String(i.uf).toUpperCase(); t.cMun = dig(i.ibge).length === 7 ? dig(i.ibge) : await ibgeDe(i.municipio, i.uf); }
    return true;
  }
  function validarCliente() {
    const t = FC.t, d = dig(t.doc);
    if (d.length !== 11 && d.length !== 14) return 'Informe o CNPJ ou o CPF do cliente.';
    if (String(t.nome).trim().length < 2) return 'Informe a razão social ou o nome do cliente.';
    if (!(Number(String(FC.valor).replace(/\./g, '').replace(',', '.')) > 0)) return 'Informe o valor do serviço.';
    if (dig(FC.cTribNac).length !== 6) return 'O código de tributação nacional tem 6 dígitos (ex.: 01.07.01).';
    if (FC.cNBS && dig(FC.cNBS).length !== 9) return 'O código NBS tem 9 dígitos (ex.: 1.1501.10.00).';
    if (String(FC.descricao).trim().length < 5) return 'Escreva a descrição do serviço.';
    if (t.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t.email)) return 'Confira o e-mail do cliente.';
    return '';
  }
  const valorFC = () => Math.round(Number(String(FC.valor).replace(/\./g, '').replace(',', '.')) * 100) / 100;
  function abrirConferenciaCli() {
    const r = emis.find(x => x.id === FC.eid), n = r.nfse || {}, a = amb(n), t = FC.t, v = valorFC(), al = Number(String(FC.aliquota).replace(',', '.')) || 0;
    FC.idem = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    const end = [t.xLgr, t.nro, t.xCpl, t.xBairro].filter(Boolean).join(', ');
    dlg('Conferir e emitir NFS-e', `
      <div class="nfconf">
        <div><span class="nfrot">Prestador (vendedor)</span><b>${esc(n.razao || titularLimpo((r.nfseCert || {}).titular) || r.nome)}</b><small>${esc(fmtCnpj(n.cnpj))}${n.municipio ? ' · ' + esc(n.municipio) : ''}</small></div>
        <div><span class="nfrot">Tomador (cliente)</span><b>${esc(String(t.nome).toUpperCase())}</b><small>${esc(fmtDoc(t.doc))}${t.municipio ? ' · ' + esc(t.municipio) : ''}</small>${end ? `<small>${esc(end)}${t.cep ? ' · ' + esc(fmtCep(t.cep)) : ''}</small>` : ''}</div>
        <div><span class="nfrot">Competência</span><b>${esc(compLongo(FC.comp))}</b></div>
        <div><span class="nfrot">Serviço</span><b>${esc(fmtTrib(FC.cTribNac))}</b>${descTrib(FC.cTribNac) ? `<small>${esc(descTrib(FC.cTribNac))}</small>` : ''}<small>${FC.cNBS ? 'NBS ' + esc(fmtNbs(FC.cNBS)) + (descNbs(FC.cNBS) ? ' · ' + esc(descNbs(FC.cNBS)) : '') : ''}</small></div>
        <div class="largo"><span class="nfrot">Descrição na nota</span><p>${esc(FC.descricao)}</p></div>
      </div>
      <div class="nftotais"><div><small>Valor do serviço</small><b>${brl(v)}</b></div><div><small>ISS ${al ? '(' + String(al).replace('.', ',') + '%, estimado)' : ''}</small><b>${al ? brl(v * al / 100) : 'pela prefeitura'}</b></div><div><small>Retenção do ISS</small><b>${FC.ret === '2' ? 'Retido pelo tomador' : 'Não retido'}</b></div></div>
      ${FC.itensSel.size ? `<div class="nfconf nfpc"><div class="largo"><span class="nfrot">Itens da proposta nesta nota</span>${FC.itens.filter(x => FC.itensSel.has(x.id)).map(x => `<small>${esc(fmtQtd(x.qty))}${esc(x.desc)} · ${esc(x.rot)} · ${brl(x.valor)}</small>`).join('')}</div></div>` : ''}
      ${FC.despSel.size ? `<div class="nfconf nfpc"><div class="largo"><span class="nfrot">Despesas repassadas nesta nota</span>${FC.desp.filter(d => FC.despSel.has(d.id)).map(d => `<small>${esc(d.tipo)}${d.estab ? ' · ' + esc(d.estab) : ''} · ${esc(fmtDataCurta(d.data))} · ${brl(d.valor)}</small>`).join('')}<small>Depois de autorizada, essas despesas ficam marcadas como cobradas.</small></div></div>` : ''}
      <div class="nfconf nfpc"><div><span class="nfrot">Situação tributária do PIS/COFINS</span><b>${esc(nomePc(CST_PC, FC.cst))}</b></div><div><span class="nfrot">Retenção do PIS/COFINS/CSLL</span><b>${esc(nomePc(RET_PC, FC.retPc))}</b></div></div>
      ${a === 'producao'
        ? `<div class="nfaviso forte">${ic('alerta')}<span><b>Nota real.</b> Ao confirmar, a NFS-e é emitida no Emissor Nacional e vale para a Receita e a prefeitura. Para corrigir depois, só cancelando.</span></div>`
        : `<div class="nfaviso">${ic('alerta')}<span><b>Teste (Produção Restrita).</b> A nota é emitida no ambiente de testes do Emissor Nacional e não tem valor fiscal.</span></div>`}
      ${avisoRegime(n)}
      <p class="hint" id="nfDlgMsg" role="status"></p>
      <div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" data-nf-dlg="voltarCli">Voltar e editar</button><button type="button" class="primary" data-nf-dlg="emitirCli">${ic('nota')} ${a === 'producao' ? 'Emitir nota' : 'Emitir nota de teste'}</button></div>`);
  }
  function resultadoEmissao(r) {
    const teste = r.ambiente !== 'producao' ? ' de teste' : '';
    return (r.status === 'autorizada'
      ? `<div class="nfres ok">${ic('nota')}<div><b>Nota${teste} autorizada${r.numero ? ': nº ' + esc(r.numero) : ''}.</b><p>Chave de acesso: <code>${esc(r.chave)}</code></p><p>Ela já está no histórico, com o PDF e o XML.</p></div></div>`
      : r.status === 'rejeitada'
        ? `<div class="nfres err">${ic('alerta')}<div><b>O Emissor Nacional recusou a nota.</b><ul>${(r.erros || []).map(e => `<li>${e.codigo ? '<b>' + esc(e.codigo) + '</b> ' : ''}${esc(e.descricao)}</li>`).join('') || '<li>Sem detalhes.</li>'}</ul><p>Nada foi emitido. Corrija os dados e tente de novo.</p></div></div>`
        : `<div class="nfres warn">${ic('alerta')}<div><b>O Emissor Nacional não respondeu.</b><p>A nota pode ter sido emitida. Use "Verificar" no histórico daqui a alguns minutos, antes de tentar de novo.</p></div></div>`) +
      `<div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" class="primary" data-nf-dlg="fechar">Fechar</button></div>`;
  }

  function abrirCancelar(x) {
    dlg('Cancelar NFS-e nº ' + (x.numero || ''), `
      <p class="hint">${esc(x.emissorNome || x.revendaNome)} · ${esc(compLongo(x.competencia))} · ${brl(x.valor)}</p>
      <label class="ulab">Motivo<select id="nfCMot"><option value="1">Erro na emissão</option><option value="2">Serviço não prestado</option><option value="9">Outros</option></select></label>
      <label class="ulab">Explique o cancelamento<textarea id="nfMotivo" rows="3" maxlength="255" placeholder="Ex.: valor da nota emitido errado, será emitida outra"></textarea></label>
      <div class="nfaviso forte">${ic('alerta')}<span>O cancelamento é registrado no Emissor Nacional e não pode ser desfeito. Depois, a nota desta competência pode ser emitida de novo.</span></div>
      <p class="hint" id="nfDlgMsg" role="status"></p>
      <div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" data-nf-dlg="fechar">Voltar</button><button type="button" class="danger" data-nf-dlg="cancelar" data-nota="${esc(x.id)}">Cancelar a nota</button></div>`);
  }

  const lerArquivoB64 = f => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = () => rej(new Error('Não foi possível ler o arquivo.')); fr.readAsDataURL(f); });
  const dlgMsg = (t, cls) => { const m = $('nfDlgMsg'); if (m) { m.innerHTML = t; m.className = 'hint' + (cls ? ' ' + cls : ''); } };

  async function acaoDlg(b) {
    const k = b.dataset.nfDlg;
    if (k === 'fechar') { fechar(); return; }
    b.disabled = true;
    try {
      if (k === 'enviarCert') {
        const f = $('nfPfx').files && $('nfPfx').files[0];
        if (!f) { dlgMsg('Escolha o arquivo do certificado.', 'erro'); return; }
        if (f.size > 100000) { dlgMsg('Esse arquivo é grande demais para um certificado A1.', 'erro'); return; }
        dlgMsg('Conferindo o certificado…');
        const r = await chamar('nfseCertificado', { emissor: b.dataset.eid, pfxB64: await lerArquivoB64(f), senha: $('nfSenha').value });
        const ok = `<div class="nfres ok">${ic('chave')}<div><b>Certificado guardado.</b><p>${esc(titularLimpo(r.titular))}${r.cnpj ? ' · ' + esc(fmtCnpj(r.cnpj)) : ''}<br>Válido até ${esc(dataBr(new Date(r.validoAte)))}.</p></div></div>`;
        if (r.cnpj) { await mostrarSugestoes(b.dataset.eid, r, ok); return; }
        $('nfDlgBody').innerHTML = ok + `<div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" class="primary" data-nf-dlg="fechar">Fechar</button></div>`;
        return;
      }
      if (k === 'aplicarSug') {
        const eid = b.dataset.eid, upd = {}; let msg = '';
        $('nfDlgBody').querySelectorAll('tr[data-sug]').forEach(tr => {
          if (!tr.querySelector('input[type=checkbox]').checked) return;
          const kk = tr.dataset.sug, el = tr.querySelector('[data-sugval]'); let v = String(el.value || '').trim();
          if (LIMPA[kk]) v = LIMPA[kk](v);
          if (kk === 'cnpj' && v.length !== 14) msg = 'O CNPJ precisa ter 14 dígitos.';
          if (kk === 'cMun' && v && v.length !== 7) msg = 'O código IBGE do município tem 7 dígitos.';
          if (v !== '') upd[kk] = v;
        });
        if (msg) { dlgMsg(msg, 'erro'); return; }
        if (!Object.keys(upd).length) { fechar(); return; }
        await gravarCad(eid, upd);
        $('nfDlgBody').innerHTML = `<div class="nfres ok">${ic('varinha')}<div><b>Cadastro atualizado.</b><p>${Object.keys(upd).length} ${Object.keys(upd).length === 1 ? 'campo preenchido' : 'campos preenchidos'} com os dados do certificado. Falta conferir o valor mensal e o código do serviço, que não vêm do certificado.</p></div></div><div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" class="primary" data-nf-dlg="fechar">Fechar</button></div>`;
        return;
      }
      if (k === 'emitir') {
        dlgMsg('Assinando e enviando ao Emissor Nacional…');
        b.closest('.nfdlgacts').querySelectorAll('button').forEach(x => { x.disabled = true; });
        const r = await chamar('nfseEmitir', { emissor: b.dataset.eid, competencia: b.dataset.comp, valorConferido: Number(b.dataset.valor) });
        $('nfDlgBody').innerHTML = resultadoEmissao(r);
        return;
      }
      if (k === 'tipoArgo' || k === 'tipoCli') {
        const r = emis.find(x => x.id === b.dataset.eid); if (!r) return;
        if (k === 'tipoCli') {
          const fc = faltasCli(r.nfse), c = certInfo(r.nfseCert);
          if (fc.length || !c.ok) { dlgMsg(fc.length ? 'Complete o cadastro fiscal: ' + esc(fc.join(', ')) + '.' : 'Envie o certificado A1.', 'erro'); return; }
          abrirCliente(r); return;
        }
        const cs = competencias(), comp = $('nfComp') && cs.includes($('nfComp').value) ? $('nfComp').value : cs[0], f = faltas(r.nfse), c = certInfo(r.nfseCert), nt = notaDaComp(r.id, amb(r.nfse), comp);
        if (f.length) { dlgMsg('Complete o cadastro fiscal: ' + esc(f.join(', ')) + '.', 'erro'); return; }
        if (!c.ok) { dlgMsg('Envie o certificado A1.', 'erro'); return; }
        if (nt && ['autorizada', 'processando', 'verificar'].includes(nt.status)) { dlgMsg(`A nota de ${esc(compTxt(comp))} já foi emitida ou está aguardando verificação.`, 'erro'); return; }
        abrirConferencia(r, comp); return;
      }
      if (k === 'modoCrm' || k === 'modoOutro') { FC.modo = k === 'modoCrm' ? 'crm' : 'outro'; FC.msgCli = ''; FC.desp = []; FC.despSel = new Set(); FC.itens = []; FC.itensSel = new Set(); desenharCliente(FC.modo === 'outro' ? '[data-fc="t.doc"]' : '[data-fc-busca]'); return; }
      if (k === 'escolher') {
        const c = clientesCrm(FC.eid).find(x => x.k === b.dataset.k); if (!c) return;
        FC.cli = c; Object.assign(FC.t, { doc: c.cnpj ? fmtCnpj(c.cnpj) : '', nome: c.nome || '', municipio: c.cidade ? String(c.cidade).replace(/\s*-\s*([A-Za-z]{2})$/, '/$1') : '', cMun: '', cep: '', xLgr: '', nro: '', xCpl: '', xBairro: '' });
        FC.itens = c.itens || []; FC.itensSel = new Set(FC.itens.filter(x => x.fora && x.tipo === 'men').map(x => x.id)); FC.desp = despDoCliente(c.cnpj, c.leadIds); FC.despSel = new Set();
        const v0 = totCobrar().t; FC.valor = v0 ? v0.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''; if (!FC.descricao) FC.descricao = descCli(FC.comp);
        FC.msgCli = dig(c.cnpj).length === 14 ? `${ic('varinha')} Buscando o endereço pelo CNPJ…` : 'Cliente sem CNPJ no CRM: informe o CNPJ ou CPF.';
        desenharCliente();
        if (dig(c.cnpj).length === 14) { const ok = await completarTomador(c.cnpj); FC.msgCli = ok ? `${ic('varinha')} Endereço preenchido pela consulta do CNPJ. Confira e ajuste.` : 'A consulta do CNPJ não respondeu. Preencha o endereço, se quiser.'; desenharCliente(); }
        return;
      }
      if (k === 'buscarDoc') {
        const d = dig(FC.t.doc);
        if (d.length !== 14) { FC.msgCli = d.length === 11 ? 'CPF não tem consulta: preencha o nome e o endereço.' : 'Digite um CNPJ com 14 dígitos.'; desenharCliente('[data-fc="t.doc"]'); return; }
        FC.cli = null; FC.itens = []; FC.itensSel = new Set(); FC.desp = despDoCliente(d, []); FC.despSel = new Set(); FC.msgCli = `${ic('varinha')} Consultando o CNPJ…`; desenharCliente();
        const ok = await completarTomador(d); FC.t.doc = fmtCnpj(d); if (!FC.descricao) FC.descricao = descCli(FC.comp);
        FC.msgCli = ok ? `${ic('varinha')} Preenchido pela consulta do CNPJ. Confira e ajuste.` : 'CNPJ não encontrado ou consulta fora do ar. Preencha à mão.'; desenharCliente(); return;
      }
      if (k === 'conferirCli') {
        const m = validarCliente(); if (m) { dlgMsg(m, 'erro'); return; }
        if (FC.t.municipio && dig(FC.t.cMun).length !== 7) { const [cid, uf] = String(FC.t.municipio).split('/'); if (cid && uf) FC.t.cMun = await ibgeDe(cid.trim(), uf.trim()); }
        abrirConferenciaCli(); return;
      }
      if (k === 'voltarCli') { desenharCliente(); return; }
      if (k === 'emitirCli') {
        dlgMsg('Assinando e enviando ao Emissor Nacional…');
        b.closest('.nfdlgacts').querySelectorAll('button').forEach(x => { x.disabled = true; });
        const t = FC.t, v = valorFC();
        const r = await chamar('nfseEmitir', { emissor: FC.eid, tipo: 'cliente', competencia: FC.comp, valor: v, valorConferido: v, descricao: String(FC.descricao).trim(),
          cTribNac: dig(FC.cTribNac), cNBS: dig(FC.cNBS), despesas: [...FC.despSel], tpRetISSQN: FC.ret, pisCofinsCst: FC.cst, tpRetPisCofins: FC.retPc, aliquota: Number(String(FC.aliquota).replace(',', '.')) || null, idem: FC.idem, clienteId: FC.cli ? FC.cli.k : '',
          tomador: { doc: dig(t.doc), nome: String(t.nome).trim(), municipio: t.municipio, cMun: dig(t.cMun), cep: dig(t.cep), xLgr: t.xLgr, nro: t.nro, xCpl: t.xCpl, xBairro: t.xBairro, email: String(t.email).trim() } });
        $('nfDlgBody').innerHTML = resultadoEmissao(r);
        return;
      }
      if (k === 'cancelar') {
        const motivo = $('nfMotivo').value.trim();
        if (motivo.length < 15) { dlgMsg('Explique o motivo com pelo menos 15 caracteres.', 'erro'); return; }
        dlgMsg('Registrando o cancelamento no Emissor Nacional…');
        const r = await chamar('nfseCancelar', { notaId: b.dataset.nota, cMotivo: $('nfCMot').value, motivo });
        if (r.status === 'cancelada') { $('nfDlgBody').innerHTML = `<div class="nfres ok">${ic('ban')}<div><b>Nota cancelada.</b><p>A competência fica livre para emitir de novo.</p></div></div><div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" class="primary" data-nf-dlg="fechar">Fechar</button></div>`; return; }
        dlgMsg('O Emissor Nacional não aceitou o cancelamento: ' + esc((r.erros || []).map(e => (e.codigo ? e.codigo + ' ' : '') + e.descricao + (e.complemento ? ' (' + e.complemento + ')' : '')).join('; ') || 'sem detalhes') + '.', 'erro');
      }
    } catch (e) { dlgMsg(esc(e.message || 'Não foi possível concluir.'), 'erro'); b.closest('.nfdlgacts')?.querySelectorAll('button').forEach(x => { x.disabled = false; }); }
    finally { b.disabled = false; }
  }

  /* ---------- PDF (DANFSe simplificado) e XML ---------- */
  function baixar(nome, conteudo, tipo) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo })); a.download = nome;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function pdf(x) {
    if (!window.jspdf) { alertaHist('O gerador de PDF não carregou. Recarregue a página.'); return; }
    const { jsPDF } = window.jspdf, d = new jsPDF({ unit: 'mm', format: 'a4' }), r = x.resumo || {}, W = 210, M = 14;
    let y = 16;
    const linha = () => { d.setDrawColor(200); d.line(M, y, W - M, y); y += 5; };
    const campo = (rot, val, xx, w) => { d.setFont('helvetica', 'normal'); d.setFontSize(7); d.setTextColor(110); d.text(rot.toUpperCase(), xx, y); d.setFontSize(9.5); d.setTextColor(20); d.text(d.splitTextToSize(String(val || '-'), w), xx, y + 4.5); };
    d.setFont('helvetica', 'bold'); d.setFontSize(14); d.text('DANFSe', M, y); d.setFontSize(9); d.setFont('helvetica', 'normal'); d.text('Documento Auxiliar da NFS-e', M, y + 5);
    d.text(`${x.prestador?.municipio || r.xLocEmi || ''}${x.prestador?.uf ? ' - ' + x.prestador.uf : ''}`, W - M, y, { align: 'right' });
    y += 12;
    if (x.ambiente !== 'producao') { d.setTextColor(184, 74, 0); d.setFont('helvetica', 'bold'); d.text('PRODUÇÃO RESTRITA (TESTE) - SEM VALOR FISCAL', M, y); d.setTextColor(20); y += 6; }
    if (x.status === 'cancelada') { d.setTextColor(220, 38, 38); d.setFont('helvetica', 'bold'); d.text('NFS-e CANCELADA', M, y); d.setTextColor(20); y += 6; }
    linha();
    campo('Chave de acesso', x.chave, M, 180); y += 11;
    campo('Número da NFS-e', x.numero, M, 40); campo('Competência', compTxt(x.competencia), 64, 40); campo('Emissão', r.dhProc ? new Date(r.dhProc).toLocaleString('pt-BR') : '', 114, 60); y += 11;
    campo('Série / número da DPS', `${x.serie} / ${x.nDPS}`, M, 60); y += 11; linha();
    d.setFont('helvetica', 'bold'); d.setFontSize(10); d.text('Prestador', M, y); y += 5;
    campo('Nome / razão social', x.prestador?.nome || r.prestNome, M, 110); campo('CNPJ', fmtCnpj(x.prestador?.cnpj), 130, 60); y += 11; linha();
    d.setFont('helvetica', 'bold'); d.setFontSize(10); d.text('Tomador', M, y); y += 5;
    campo('Nome / razão social', x.tomador?.nome, M, 110); campo(dig(x.tomador?.doc || x.tomador?.cnpj).length === 11 ? 'CPF' : 'CNPJ', fmtDoc(x.tomador?.doc || x.tomador?.cnpj), 130, 60); y += 11;
    if (x.tomador?.endereco || x.tomador?.municipio) { campo('Endereço', [x.tomador.endereco, x.tomador.municipio, fmtCep(x.tomador.cep)].filter(Boolean).join(' · '), M, 180); y += 11; }
    linha();
    d.setFont('helvetica', 'bold'); d.setFontSize(10); d.text('Serviço', M, y); y += 5;
    campo('Código de tributação nacional', `${fmtTrib(x.servico?.cTribNac)}${r.xTribNac ? ' - ' + r.xTribNac : ''}`, M, 180); y += 11 + (r.xTribNac && r.xTribNac.length > 90 ? 4 : 0);
    campo('Código NBS', fmtNbs(x.servico?.cNBS), M, 60); campo('Local da prestação', r.xLocPrestacao, 80, 110); y += 11;
    const desc = d.splitTextToSize(String(x.servico?.descricao || ''), 180); campo('Descrição do serviço', '', M, 180); d.setFontSize(9.5); d.text(desc, M, y + 4.5); y += 6 + desc.length * 4.2; linha();
    d.setFont('helvetica', 'bold'); d.setFontSize(10); d.text('Valores', M, y); y += 5;
    const num = v => v === '' || v === undefined ? '-' : brl(Number(v));
    campo('Valor do serviço', brl(x.valor), M, 40); campo('Base de cálculo ISSQN', num(r.vBC), 60, 40); campo('Alíquota', r.pAliqAplic ? r.pAliqAplic.replace('.', ',') + '%' : '-', 106, 30); campo('ISSQN apurado', num(r.vISSQN), 140, 40); y += 11;
    campo('Retenção do ISSQN', x.servico?.retido ? 'Retido pelo tomador' : 'Não retido', M, 40); campo('Valor líquido', num(r.vLiq || x.valor), 60, 40); y += 13; linha();
    d.setFontSize(7.5); d.setTextColor(110);
    d.text(d.splitTextToSize('Representação simplificada gerada pelo Shotgun a partir do XML autorizado. A autenticidade pode ser conferida pela chave de acesso no portal nacional da NFS-e (www.nfse.gov.br/ConsultaPublica).', 182), M, y);
    d.save(`NFSe-${x.numero || x.nDPS}-${x.competencia}-${(x.emissorNome || x.revendaNome || '').replace(/[^\w]+/g, '-')}.pdf`);
  }
  const alertaHist = t => { const el = $('nfHistMsg'); if (el) el.textContent = t; };

  async function acaoHist(b) {
    const tr = b.closest('[data-nota]'), x = tr && notas.find(n => n.id === tr.dataset.nota); if (!x) return;
    const k = b.dataset.nfAcao;
    if (k === 'pdf') { pdf(x); return; }
    if (k === 'xml') { baixar(`NFSe-${x.numero || x.nDPS}-${x.competencia}.xml`, x.xml || '', 'application/xml'); return; }
    if (k === 'cancelar') { abrirCancelar(x); return; }
    if (k === 'verificar') {
      b.disabled = true; alertaHist('Consultando o Emissor Nacional…');
      try { const r = await chamar('nfseVerificar', { notaId: x.id }); alertaHist(r.status === 'autorizada' ? `A nota foi emitida: nº ${r.numero || ''}.` : r.status === 'rejeitada' ? 'A nota não chegou a ser emitida. Pode emitir de novo.' : 'Ainda sem resposta do Emissor Nacional. Tente de novo em alguns minutos.'); }
      catch (e) { alertaHist(e.message); } finally { b.disabled = false; }
    }
  }

  /* ---------- Cadastro fiscal do vendedor ---------- */
  function blocoCadastro(r) {
    const n = r.nfse || {}, v = k => n[k] === undefined || n[k] === null ? '' : esc(n[k]), c = certInfo(r.nfseCert), f = faltas(n), op = String(n.opSimpNac || '');
    const ce = r.nfseCert || {}, tem = !!ce.titular, difere = tem && ce.cnpj && dig(n.cnpj) && ce.cnpj.slice(0, 8) !== dig(n.cnpj).slice(0, 8);
    const eu = r.id === perfil.uid;
    return `<div class="rvbase nfrvbloco" data-eid="${esc(r.id)}"><span class="ulabt">${eu ? 'Seus dados fiscais' : 'Dados fiscais de ' + esc(r.nome)} <small class="uufn">${f.length ? 'falta: ' + esc(f.join(', ')) : 'cadastro completo'}</small></span>
      <div class="nfcertrev">
        <span class="nfcertic">${ic('chave')}</span>
        <div class="nfcertinfo"><span class="nfrot">Certificado digital A1 <span class="nfpill ${c.cls}">${esc(c.txt)}</span></span>
          ${tem ? `<b>${esc(titularLimpo(ce.titular))}</b><small>${ce.cnpj ? 'CNPJ ' + esc(fmtCnpj(ce.cnpj)) + ' · ' : ''}${ce.emissor ? esc(ce.emissor) + ' · ' : ''}enviado por ${esc(ce.enviadoPor || '—')}</small>`
            : `<b>Nenhum certificado enviado</b><small>Envie o e-CNPJ A1 (.pfx ou .p12) ${eu ? 'do seu CNPJ' : 'do CNPJ do vendedor'}. O CNPJ, a razão social, o município e o Simples são sugeridos a partir dele.</small>`}
          ${difere ? `<small class="nferrtxt">${ic('alerta')} O certificado é de outro CNPJ. A nota não sai assim.</small>` : ''}</div>
        <div class="nfcertacts">${tem && ce.cnpj ? `<button type="button" data-nf-sug="${esc(r.id)}">${ic('varinha')} Preencher pelo certificado</button>` : ''}<button type="button" class="${tem ? '' : 'primary'}" data-nf-cert="${esc(r.id)}">${ic('chave')} ${tem ? 'Trocar certificado' : 'Enviar certificado'}</button></div>
      </div>
      <div class="rvbasegrid">
        <label class="ulab">CNPJ ${eu ? '(o seu)' : 'do vendedor'}<input data-nf="cnpj" inputmode="numeric" maxlength="18" value="${esc(fmtCnpj(n.cnpj) || '')}" placeholder="00.000.000/0000-00"></label>
        <label class="ulab">Razão social<input data-nf="razao" maxlength="150" value="${v('razao')}" placeholder="${esc(tem ? titularLimpo(ce.titular) : 'Vem do certificado')}"></label>
        <label class="ulab">Município<input data-nf="municipio" maxlength="60" value="${v('municipio')}" placeholder="Cidade/UF"></label>
        <label class="ulab">Código IBGE do município<input data-nf="cMun" inputmode="numeric" maxlength="7" value="${v('cMun')}" placeholder="7 dígitos"></label>
        <label class="ulab">Simples Nacional<select data-nf="opSimpNac"><option value="">Escolha…</option><option value="1"${op === '1' ? ' selected' : ''}>Não optante</option><option value="2"${op === '2' ? ' selected' : ''}>MEI</option><option value="3"${op === '3' ? ' selected' : ''}>ME/EPP optante</option></select></label>
        ${op === '3' ? `<label class="ulab">Alíquota do Simples (%)<input data-nf="pTotTribSN" type="number" step="0.01" min="0" value="${v('pTotTribSN')}" placeholder="6,00"></label>` : ''}
        <label class="ulab">Inscrição municipal <small>(se tiver)</small><input data-nf="im" maxlength="15" value="${v('im')}"></label>
        <label class="ulab">Valor mensal da nota (R$)<input data-nf="valor" type="number" step="0.01" min="0" value="${v('valor')}" placeholder="20000,00"></label>
        <div class="ulab nftriblab">Código de tributação nacional${campoTrib('data-nf="cTribNac"', n.cTribNac)}</div>
        <div class="ulab nftriblab">Código NBS${campoNbs('data-nf="cNBS"', n.cNBS, n.cTribNac)}</div>
        <label class="ulab">Alíquota do ISS (%) <small>(só para conferência)</small><input data-nf="aliquota" type="number" step="0.01" min="0" value="${v('aliquota')}" placeholder="2,00"></label>
        <label class="ulab">Retenção do ISSQN pelo tomador <small>(padrão)</small><select data-nf="retPadrao"><option value="1"${String(n.retPadrao || '1') === '1' ? ' selected' : ''}>Não</option><option value="2"${String(n.retPadrao) === '2' ? ' selected' : ''}>Sim, retido pelo tomador</option></select></label>
        <label class="ulab">Situação tributária do PIS/COFINS <small>(padrão)</small><select data-nf="pisCofinsCst">${opcoes(CST_PC, cstDe(n.pisCofinsCst))}</select></label>
        <label class="ulab">Tipo de retenção do PIS/COFINS/CSLL <small>(padrão)</small><select data-nf="tpRetPisCofins">${opcoes(RET_PC, retPcDe(n.tpRetPisCofins))}</select></label>
        <label class="ulab">Ambiente${admin ? '' : ' <small>(o administrador muda)</small>'}<select data-nf="ambiente"${admin ? '' : ' disabled'}><option value="restrita"${amb(n) === 'restrita' ? ' selected' : ''}>Teste (Produção Restrita)</option><option value="producao"${amb(n) === 'producao' ? ' selected' : ''}>Produção (nota com valor fiscal)</option></select></label>
      </div>
      <label class="ulab">Descrição na nota <small>({mes}, {mesNome} e {ano} viram o mês e o ano da competência)</small><textarea data-nf="descricao" rows="2" maxlength="2000" placeholder="${esc(DESCRICAO_PADRAO)}">${v('descricao')}</textarea></label>
      <p class="rvaviso">Use o ambiente de Teste até a primeira nota de teste sair autorizada; depois o administrador muda para Produção.</p></div>`;
  }
  const LIMPA = { cnpj: dig, cMun: dig, cTribNac: dig, cNBS: dig, im: v => String(v).trim() };

  /* ---------- Sugestões a partir do certificado (CNPJ do e-CNPJ + consulta pública do CNPJ) ---------- */
  // O titular do e-CNPJ vem como "RAZAO SOCIAL LTDA:12345678000199"
  function titularLimpo(t) { return String(t || '').replace(/:\d{11,14}\s*$/, '').trim(); }
  const MINUSC = ['de', 'da', 'do', 'das', 'dos', 'e', "d'"];
  const cidadeBonita = c => String(c || '').toLowerCase().split(/\s+/).filter(Boolean).map((w, i) => i && MINUSC.includes(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  async function ibgeDe(cidade, uf) {
    try {
      const r = await fetch('https://servicodados.ibge.gov.br/api/v1/localidades/estados/' + encodeURIComponent(uf) + '/municipios');
      if (!r.ok) return ''; const m = (await r.json()).find(x => semAcento(x.nome) === semAcento(cidade)); return m ? String(m.id) : '';
    } catch (_) { return ''; }
  }
  async function sugestoesDe(cert) {
    const cnpj = dig(cert.cnpj), info = window.cnpjInfo ? await window.cnpjInfo(cnpj).catch(() => null) : null;
    const s = { cnpj, razao: titularLimpo(cert.titular), fonte: info ? 'certificado e Receita' : 'certificado' };
    if (info) {
      if (info.razao) s.razao = info.razao;
      if (info.municipio && info.uf) s.municipio = cidadeBonita(info.municipio) + '/' + String(info.uf).toUpperCase();
      s.cMun = dig(info.ibge).length === 7 ? dig(info.ibge) : (info.municipio && info.uf ? await ibgeDe(info.municipio, info.uf) : '');
      s.opSimpNac = info.mei ? '2' : info.simples ? '3' : '1';
      if (info.situacao && !/ativa/i.test(info.situacao)) s.alerta = 'Situação na Receita: ' + info.situacao + '.';
    }
    return s;
  }
  const SUG_CAMPOS = [['cnpj', 'CNPJ', v => fmtCnpj(v)], ['razao', 'Razão social', v => v], ['municipio', 'Município', v => v], ['cMun', 'Código IBGE', v => v], ['opSimpNac', 'Simples Nacional', v => ({ 1: 'Não optante', 2: 'MEI', 3: 'ME/EPP optante' }[v] || '')]];
  async function mostrarSugestoes(rid, cert, topo) {
    const r = emis.find(x => x.id === rid) || { nfse: {} }, n = r.nfse || {};
    $('nfDlgBody').innerHTML = (topo || '') + `<p class="hint">${ic('varinha')} Buscando os dados do CNPJ ${esc(fmtCnpj(cert.cnpj))}…</p>`;
    const s = await sugestoesDe(cert);
    const linhas = SUG_CAMPOS.filter(([k]) => s[k]).map(([k, rot, fmt]) => {
      const atual = n[k] === undefined || n[k] === null ? '' : String(n[k]), norm = v => k === 'cnpj' || k === 'cMun' ? dig(v) : semAcento(v), igual = !!atual && norm(atual) === norm(s[k]);
      const campo = k === 'opSimpNac'
        ? `<select data-sugval>${[['1', 'Não optante'], ['2', 'MEI'], ['3', 'ME/EPP optante']].map(([v, t]) => `<option value="${v}"${v === s[k] ? ' selected' : ''}>${t}</option>`).join('')}</select>`
        : `<input data-sugval value="${esc(fmt(s[k]))}"${k === 'cnpj' ? ' readonly' : ''}>`;
      return `<tr data-sug="${k}"><td><input type="checkbox" aria-label="Usar ${esc(rot)}"${igual ? '' : ' checked'}></td><th scope="row">${esc(rot)}</th><td class="nfsugatual">${atual ? esc(fmt(atual)) : '<span class="nfmut">vazio</span>'}</td><td>${campo}${igual ? '<small class="nfmut">igual ao cadastro</small>' : ''}</td></tr>`;
    }).join('');
    $('nfDlgBody').innerHTML = (topo || '') + `
      <div class="nfsug"><span class="nfrot">${ic('varinha')} Dados sugeridos pelo ${esc(s.fonte)}</span>
      <p class="hint">Marque o que vai para o cadastro fiscal. Dá para ajustar antes de aplicar.</p>
      <div class="nftabwrap"><table class="nftab nfsugtab"><thead><tr><th></th><th>Campo</th><th>No cadastro</th><th>Sugestão</th></tr></thead><tbody>${linhas}</tbody></table></div>
      ${s.alerta ? `<div class="nfaviso forte">${ic('alerta')}<span>${esc(s.alerta)}</span></div>` : ''}
      ${s.fonte === 'certificado' ? `<div class="nfaviso">${ic('alerta')}<span>A consulta do CNPJ não respondeu agora. Município, código IBGE e Simples ficam para preencher à mão.</span></div>` : ''}
      <p class="hint">Valor mensal, código de tributação, NBS e alíquota do ISS não vêm do certificado.</p></div>
      <p class="hint" id="nfDlgMsg" role="status"></p>
      <div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" data-nf-dlg="fechar">Agora não</button><button type="button" class="primary" data-nf-dlg="aplicarSug" data-eid="${esc(rid)}">${ic('varinha')} Aplicar no cadastro</button></div>`;
  }
  function abrirSugestoes(r) { dlg('Preencher pelo certificado · ' + r.nome, ''); mostrarSugestoes(r.id, r.nfseCert || {}).catch(e => dlgMsg(esc(e.message), 'erro')); }
  // Grava campos do cadastro (setDoc com merge cria o documento do vendedor na primeira vez)
  async function gravarCad(eid, campos) {
    const r = emis.find(x => x.id === eid) || { id: eid, nome: '', revenda: '' };
    await F.setDoc(F.doc(db, 'nfseEmissores', eid), { nome: r.nome || '', revenda: r.revenda || '', nfse: campos, atualizado: F.serverTimestamp() }, { merge: true });
  }
  async function salvarCampo(e) {
    const inp = e.target.closest('[data-nf]'); if (!inp || !F) return;
    const card = inp.closest('[data-eid]'); if (!card) return;
    const eid = card.dataset.eid; if (!admin && eid !== perfil.uid) return;
    const k = inp.dataset.nf; let val = String(inp.value || '').trim();
    if (k === 'ambiente' && !admin) return;
    if (LIMPA[k]) val = LIMPA[k](val);
    if (['valor', 'aliquota', 'pTotTribSN'].includes(k)) val = val === '' ? '' : Number(String(val).replace(',', '.'));
    const msg = (t, cls) => { const m = $('nfCadMsg'); if (m) { m.textContent = t; m.className = 'hint' + (cls ? ' ' + cls : ''); } };
    if (k === 'cnpj' && val && val.length !== 14) { msg('O CNPJ precisa ter 14 dígitos.', 'erro'); return; }
    if (k === 'cMun' && val && val.length !== 7) { msg('O código IBGE do município tem 7 dígitos (ex.: 5106224).', 'erro'); return; }
    if (k === 'cTribNac' && val && val.length !== 6) { msg('O código de tributação nacional tem 6 dígitos (ex.: 01.07.01).', 'erro'); return; }
    msg('Salvando…');
    try {
      await gravarCad(eid, { [k]: val === '' ? F.deleteField() : val });
      msg(k === 'ambiente' ? (val === 'producao' ? 'Agora as notas deste vendedor são reais (Produção).' : 'Voltou para o ambiente de Teste.') : 'Salvo.', 'ok');
      if (k === 'opSimpNac') { const r = emis.find(x => x.id === eid); if (r) { r.nfse = { ...(r.nfse || {}), opSimpNac: val }; abrirCadastro(r); msg('Salvo.', 'ok'); } }
    } catch (err) { msg('Não foi possível salvar (' + (err.code || 'erro') + ').', 'erro'); }
  }

  /* ---------- Dados ---------- */
  function parar() { if (unsubR) unsubR(); if (unsubN) unsubN(); unsubR = unsubN = null; }
  function assinar() {
    parar(); docsEmis = []; notas = []; if (!F || !db || !perfil || (!admin && !perfil.revenda)) return;
    // ADM: todos os cadastros fiscais; vendedor: só o dele (as regras do banco só liberam esse)
    if (admin) unsubR = F.onSnapshot(F.collection(db, 'nfseEmissores'), qs => { docsEmis = qs.docs.map(d => ({ id: d.id, ...d.data() })); desenhar(); }, () => desenhar());
    else {
      unsubR = F.onSnapshot(F.doc(db, 'nfseEmissores', perfil.uid), s => { docsEmis = s.exists() ? [{ id: s.id, ...s.data() }] : []; desenhar(); }, () => desenhar());
      F.getDoc(F.doc(db, 'revendas', perfil.revenda)).then(s => { revNome = s.exists() ? s.data().nome || '' : ''; desenhar(); }).catch(() => {});
    }
    // ADM: as últimas 200 notas de todos; vendedor: as que ele emitiu
    const q = admin ? F.query(F.collection(db, 'notasFiscais'), F.orderBy('criado', 'desc'), F.limit(200)) : F.query(F.collection(db, 'notasFiscais'), F.where('emissor', '==', perfil.uid));
    unsubN = F.onSnapshot(q, qs => { notas = qs.docs.map(d => ({ id: d.id, ...d.data() })); desenhar(); }, e => { const el = $('nfHist'); if (el) el.innerHTML = `<p class="nfvazio">Não foi possível ler as notas (${esc(e.code || 'erro')}). Confira se as regras do banco da NFS-e foram publicadas.</p>`; });
  }

  function ligar() {
    if (ligado || !$('viewNf')) return; ligado = true;
    $('nfRevSel').addEventListener('change', e => { sel = e.target.value; desenhar(); });
    $('viewNf').addEventListener('change', e => { if (e.target.id === 'nfComp') desenhar(); });
    $('viewNf').addEventListener('click', e => {
      const ab = e.target.closest('[data-nfabrir]'); if (ab) { sel = ab.dataset.nfabrir; desenhar(); return; }
      const b = e.target.closest('button[data-nf-acao]'); if (!b) return;
      const r = emis.find(x => x.id === sel);
      if (b.dataset.nfAcao === 'cert' && r) { abrirCert(r); return; }
      if (b.dataset.nfAcao === 'cad' && r) { abrirCadastro(r); return; }
      if (b.dataset.nfAcao === 'conferir' && r) { abrirConferencia(r, $('nfComp').value); return; }
      if (b.dataset.nfAcao === 'cliente' && r) { abrirCliente(r); return; }
      acaoHist(b);
    });
    $('viewNf').addEventListener('keydown', e => { const ab = e.target.closest('[data-nfabrir]'); if (ab && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sel = ab.dataset.nfabrir; desenhar(); } });
    $('nfDlg').addEventListener('click', e => {
      const b = e.target.closest('button[data-nf-dlg]'); if (b) { acaoDlg(b); return; }
      const sg = e.target.closest('[data-nf-sug]'); if (sg) { const r = emis.find(x => x.id === sg.dataset.nfSug); if (r) abrirSugestoes(r); return; }
      const ce = e.target.closest('[data-nf-cert]'); if (ce) { const r = emis.find(x => x.id === ce.dataset.nfCert); if (r) abrirCert(r); }
    });
    $('nfDlg').addEventListener('change', salvarCampo);
    // Formulário da nota para cliente: guarda o que é digitado (o diálogo é redesenhado ao escolher cliente ou consultar o CNPJ)
    const guardarFC = e => {
      if (!FC) return; const f = e.target;
      if (f.matches('[data-fc-desp]')) { trocarDesp(f.dataset.fcDesp, f.checked); return; }
      if (f.matches('[data-fc-item]')) { trocarItem(f.dataset.fcItem, f.checked); return; }
      if (f.matches('[data-fc-busca]')) { FC.busca = f.value; const l = $('nfCliLista'); if (l) l.innerHTML = listaClientes(); return; }
      const k = f.dataset.fc; if (!k) return;
      if (k === 'comp' && FC.descricao === descCli(FC.comp)) { FC.descricao = descCli(f.value); const d = $('nfDlgBody').querySelector('[data-fc="descricao"]'); if (d) d.value = FC.descricao; }
      if (k.startsWith('t.')) { FC.t[k.slice(2)] = f.value; if (k === 't.municipio') FC.t.cMun = ''; } else FC[k] = f.value;
    };
    $('nfDlg').addEventListener('input', guardarFC); $('nfDlg').addEventListener('change', guardarFC);
    $('nfNova')?.addEventListener('click', () => { const r = emis.find(x => x.id === sel); if (r) abrirNova(r); });
    $('nfTipoSeg')?.addEventListener('click', e => { const b = e.target.closest('[data-nftipo]'); if (!b) return; fTipo = b.dataset.nftipo; desenharHist(); });
    $('nfFTom')?.addEventListener('change', e => { fTom = e.target.value; desenharHist(); });
    $('nfFBusca')?.addEventListener('input', e => { fBusca = e.target.value; desenharHist(); });
    $('nfFPer')?.addEventListener('change', e => { fPer = e.target.value; desenharHist(); });
    $('nfDlgFechar').addEventListener('click', fechar);
  }

  window.addEventListener('shotgun-crm', e => {
    ({ F, db, perfil } = e.detail || {}); admin = !!(e.detail && e.detail.admin);
    // A aba Notas fiscais é só do dono da conta (DONO_NF); para os outros fica escondida e nada é lido
    const pode = !!(perfil && String(perfil.email || '').trim().toLowerCase() === DONO_NF);
    document.body.classList.toggle('nf-pode', pode);
    if (!pode) { parar(); docsEmis = []; notas = []; return; }
    sel = admin ? '' : (perfil && perfil.uid) || ''; revNome = ''; ligar(); assinar();
  });
  window.addEventListener('argo-sair', () => { parar(); F = db = perfil = null; emis = []; docsEmis = []; notas = []; document.body.classList.remove('nf-pode'); });
  document.addEventListener('DOMContentLoaded', ligar);
  window.addEventListener('sg-usuarios', () => { if (admin && perfil) desenhar(); });

  // Prévia com dados de exemplo (capturas, sem Firebase): window.sgNfseDemo({ admin, perfil, emissores, notas, sel })
  window.sgNfseDemo = o => { ligar(); perfil = o.perfil || { uid: 'demo', nome: 'Demo', revenda: 'r1' }; admin = o.admin !== false; docsEmis = o.emissores || []; notas = o.notas || []; revNome = o.revNome || ''; sel = o.sel || ''; desenhar(); };
  window.sgNfseDemoDlg = (tipo, rid, comp) => { const r = emis.find(x => x.id === rid); if (tipo === 'cad') abrirCadastro(r); else if (tipo === 'nova') abrirNova(r); else if (tipo === 'cliente') abrirCliente(r); else if (tipo === 'conferir') abrirConferencia(r, comp); else if (tipo === 'cert') abrirCert(r); else if (tipo === 'sug') abrirSugestoes(r); else if (tipo === 'certok') { dlg('Certificado A1 · ' + r.nome, ''); mostrarSugestoes(r.id, r.nfseCert, `<div class="nfres ok">${ic('chave')}<div><b>Certificado guardado.</b><p>${esc(titularLimpo(r.nfseCert.titular))} · ${esc(fmtCnpj(r.nfseCert.cnpj))}<br>Válido até ${esc(dataBr(new Date(r.nfseCert.validoAte)))}.</p></div></div>`); } };
})();
