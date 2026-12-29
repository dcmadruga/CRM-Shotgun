// Financeiro da revenda (menu Fin. revenda): o mundo da revenda na gestão financeira. A Argo não entra aqui (nem o ADM):
// só os gerentes da revenda mexem, e cada vendedor vê a própria comissão. É opcional: cada revenda liga se quiser.
//
// Abas do gerente:
//   - Faturamento direto: as licenças "Cobrado por: Revenda" (lic[].cobRev) dos contratos aceitos da equipe, que a revenda
//     cobra direto do cliente final. Quadro A faturar → Faturado (com a competência e o número da nota).
//   - Comissões: quanto cada vendedor ganha no mês, pelo plano da equipe:
//       clientes novos: % do acréscimo que cada cliente novo trouxe ao repasse da Argo (aumento mensal aprovado),
//         durante N meses a partir de quando passou a valer (0 = enquanto durar);
//       faturamento direto: % do que a revenda faturou no mês;
//       meta nacional: o que o gerente repartiu na aba Comissão por meta;
//       ajustes manuais. Fechar o mês grava o extrato de cada vendedor; depois, Marcar pago.
//   - Comissão por meta: o prêmio da revenda na meta nacional (argoMetas) e quanto cada vendedor recebe (pode ser ninguém).
//   - Plano da equipe: os percentuais e meses, com um padrão e exceções por vendedor.
// Vendedor: Minha comissão (os meses fechados pelo gerente).
// Dados: revendas/{rid}/fin/cfg (ligado), revendas/{rid}/fin/plano, revendas/{rid}/liberacoes/{propostaId}_L{i},
//   revendas/{rid}/metas/{AAAA-MM}, revendas/{rid}/pagamentos/{AAAA-MM}, revendas/{rid}/comissoes/{AAAA-MM}_{uid}.
//   Lê do mundo Argo só o que a revenda já vê: argoTrimestres aprovados da revenda, argoMetas e argoFechamentos da revenda.
//   Notas divididas (1.12.28): o vendedor que emite a própria nota para a Argo (argoFechamentos.partes) tem o valor descontado
//   da comissão do mês. Se a comissão não cobrir, o total fica negativo e passa para o mês seguinte como "Saldo do mês anterior".
//   O vendedor vê a parte dele (argoFechamentos com vendPartes contendo o uid) e informa a NFS-e aqui.
// Prévia sem Firebase: window.sgFrDemo({ ... }).
(function () {
  const $ = id => document.getElementById(id);
  if (!$('viewFR')) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const nr = v => { const n = Number(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };
  const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const pctTxt = p => (Math.round((Number(p) || 0) * 100) / 100).toLocaleString('pt-BR') + '%';
  const dig = v => String(v || '').replace(/\D/g, '');
  const dt = ts => ts && ts.toDate ? ts.toDate() : ts && ts.seconds ? new Date(ts.seconds * 1000) : ts instanceof Date ? ts : typeof ts === 'string' && ts ? new Date(ts) : null;
  const fmtD = d => d ? d.toLocaleDateString('pt-BR') : '';
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const MESL = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const pad = n => String(n).padStart(2, '0');
  const compDe = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  const compAdd = (c, n) => { const [a, m] = c.split('-').map(Number); return compDe(new Date(a, m - 1 + n, 1)); };
  const compTxt = c => { const [a, m] = String(c || '').split('-'); return m ? `${MES[+m - 1]}/${a}` : ''; };
  const compLongo = c => { const [a, m] = String(c || '').split('-'); return m ? `${MESL[+m - 1]} de ${a}` : ''; };
  const mesesEntre = (a, b) => { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); };
  const PLANO_PADRAO = { pctNovo: 0, meses: 0, pctFat: 0 };

  let F = null, db = null, perfil = null, gerente = false, membro = false, demo = false;
  let ligado = false, cfgOk = false, plano = { padrao: { ...PLANO_PADRAO }, vend: {} }, equipe = {}, libs = [], tris = [], metasArgo = {}, metasRev = {}, pags = {}, minhas = [], fechsArgo = [];
  let unsubs = [], carregado = false, carregando = false, gerando = false, falha = '', msg = '';
  let aba = 'fat', comp = compDe(new Date()), aberto = '', verCanc = false;
  const rid = () => perfil?.revenda || '';
  const quem = () => perfil?.nome || perfil?.email || '';
  const evento = txt => ({ em: new Date(), por: quem(), txt });
  const agora = () => (demo ? new Date() : F.serverTimestamp());
  const nomeVend = uid => equipe[uid]?.nome || 'Vendedor';
  const regra = uid => ({ ...PLANO_PADRAO, ...(plano.padrao || {}), ...((plano.vend || {})[uid] || {}) });

  /* ---------- Cálculo da comissão do mês ---------- */
  function calcular(c) {
    const pg = pags[c] || {}, L = {};
    const lin = uid => L[uid] = L[uid] || { uid, nome: nomeVend(uid), novo: 0, fat: 0, meta: 0, ajuste: 0, itens: [] };
    // clientes novos do repasse (aumentos mensais aprovados pela Argo)
    tris.forEach(t => (t.novos || []).forEach(x => {
      if (!x.vendedor || !t.aPartir || c < t.aPartir) return;
      const r = regra(x.vendedor); if (!(nr(r.pctNovo) > 0)) return;
      if (nr(r.meses) > 0 && mesesEntre(t.aPartir, c) >= nr(r.meses)) return;
      const v = r2(nr(x.acrescimo) * nr(r.pctNovo) / 100); if (!v) return;
      const l = lin(x.vendedor); l.novo = r2(l.novo + v); l.itens.push({ tipo: 'novo', txt: `${x.cliente} · ${pctTxt(r.pctNovo)} de ${brl(x.acrescimo)} do repasse (desde ${compTxt(t.aPartir)})`, valor: v });
    }));
    // faturamento direto da revenda no mês
    libs.forEach(x => {
      if (x.st !== 'fat' || x.faturado?.comp !== c || !x.vendedor) return;
      const r = regra(x.vendedor); if (!(nr(r.pctFat) > 0)) return;
      const v = r2(nr(x.valor) * nr(r.pctFat) / 100); if (!v) return;
      const l = lin(x.vendedor); l.fat = r2(l.fat + v); l.itens.push({ tipo: 'fat', txt: `${x.fantasia || x.cliente} · ${x.desc} · ${pctTxt(r.pctFat)} de ${brl(x.valor)}`, valor: v });
    });
    // comissão por meta, repartida pelo gerente
    Object.entries(metasRev[c]?.vend || {}).forEach(([uid, v]) => { if (nr(v) > 0) { const l = lin(uid); l.meta = r2(nr(v)); l.itens.push({ tipo: 'meta', txt: 'Comissão por meta nacional', valor: r2(nr(v)) }); } });
    // nota que o vendedor emitiu direto para a Argo no repasse do mês: desconta da comissão
    fechsArgo.forEach(f => { if (f.comp !== c) return; Object.entries(f.partes || {}).forEach(([uid, p]) => { const v = r2(nr(p.valor)); if (!v) return; const l = lin(uid); l.nota = r2((l.nota || 0) - v); l.itens.push({ tipo: 'nota', txt: `Nota direto para a Argo (repasse de ${compTxt(c)})`, valor: -v }); }); });
    // comissão negativa no mês anterior fechado: o que faltou desconta agora
    Object.values(pags[compAdd(c, -1)]?.linhas || {}).forEach(a => { if (!(['fechado', 'pago'].includes(pags[compAdd(c, -1)]?.st)) || !(nr(a.total) < 0)) return; const l = lin(a.uid); l.saldo = r2(nr(a.total)); l.itens.push({ tipo: 'saldo', txt: `Saldo do mês anterior (${compTxt(compAdd(c, -1))}): a nota passou da comissão`, valor: r2(nr(a.total)) }); });
    Object.entries(pg.ajustes || {}).forEach(([uid, a]) => (a || []).forEach(x => { const l = lin(uid); l.ajuste = r2(l.ajuste + nr(x.valor)); l.itens.push({ tipo: 'aj', txt: x.desc, valor: r2(nr(x.valor)) }); }));
    Object.values(L).forEach(l => { l.nota = l.nota || 0; l.saldo = l.saldo || 0; l.total = r2(l.novo + l.fat + l.meta + l.ajuste + l.nota + l.saldo); });
    return Object.values(L).sort((a, b) => b.total - a.total);
  }
  const premioRev = c => { const m = metasArgo[c]; if (!m) return null; const r = (m.porRevenda || {})[rid()] || {}; return { pontos: nr(r.pontos), valor: m.batida ? r2(nr(r.valor)) : 0, batida: !!m.batida, meta: nr(m.meta), pontosPais: nr(m.pontos), fechada: m.st === 'fechada' }; };

  /* ---------- Desenho ---------- */
  const seta = (dir, data) => `<button type="button" class="rpnav" data-fr="${data}" aria-label="${dir < 0 ? 'Mês anterior' : 'Mês seguinte'}">${dir < 0 ? '‹' : '›'}</button>`;
  const selo = (cls, t) => `<span class="lbselo ${cls}">${esc(t)}</span>`;
  const kpi = (rot, val, sub, hero) => `<div class="finkpi${hero ? ' hero' : ''}"><small>${esc(rot)}</small><b class="ctnum">${val}</b>${sub ? `<span class="rpksub">${sub}</span>` : ''}</div>`;
  function desenhar() {
    const v = $('viewFR'); if (!v || (v.hidden && !demo)) return;
    $('frSub').textContent = gerente ? 'O financeiro da sua revenda: o que vocês cobram direto do cliente e a comissão da equipe. A Argo não vê esta tela.' : 'A sua comissão, como o gerente da revenda fechou.';
    const abas = gerente && ligado ? [['fat', 'Faturamento direto'], ['com', 'Comissões'], ['meta', 'Comissão por meta'], ['plano', 'Plano da equipe']] : [];
    $('frAbas').innerHTML = abas.map(([k, n]) => `<button type="button" data-aba="${k}" aria-pressed="${aba === k}">${n}</button>`).join('');
    $('frMsg').textContent = falha || msg;
    if (!carregado && !demo) { $('frBody').innerHTML = '<p class="lbvazio">Carregando…</p>'; return; }
    if (!gerente) { $('frBody').innerHTML = telaMinha(); return; }
    if (!ligado) { $('frBody').innerHTML = `<div class="lbdet"><h3>Ligar o financeiro da revenda</h3><p class="lbdp">É opcional. Ligado, os gerentes da revenda controlam aqui o que a revenda cobra direto dos clientes (as licenças "Cobrado por: Revenda") e a comissão de cada vendedor: dos clientes novos do repasse da Argo, do faturamento direto e da meta nacional. A Argo não vê nada desta tela.</p><div class="lbdacts"><button type="button" class="primary" data-fr="ligar">Ligar o financeiro da revenda</button></div></div>`; return; }
    $('frBody').innerHTML = (aba === 'fat' ? minhasNotas() : '') + (aba === 'fat' ? telaFat() : aba === 'com' ? telaCom() : aba === 'meta' ? telaMeta() : telaPlano());
  }

  /* Faturamento direto */
  const COLS = [['af', 'A faturar'], ['fat', 'Faturado']];
  function telaFat() {
    const L = libs.filter(x => verCanc ? x.st === 'can' : x.st !== 'can');
    const card = x => `<article class="lbcard${aberto === x.id ? ' sel' : ''}" data-id="${esc(x.id)}" tabindex="0"><div class="lbt"><b>${esc(x.fantasia || x.cliente || '(sem nome)')}</b></div>
      <div class="lbd">${esc(x.desc)}${nr(x.qty) > 1 ? ' · ' + nr(x.qty) + ' un.' : ''}</div><div class="lbv">${brl(x.valor)}</div><div class="lbr">${esc(x.vendNome || '')}</div>
      <div class="lba">${x.st === 'af' ? '<button type="button" class="primary" data-fr="faturar">Marcar faturado</button>' : x.st === 'fat' ? `<span class="lbokl">Faturado em ${esc(compTxt(x.faturado?.comp))}${x.faturado?.nf ? ' · NF ' + esc(x.faturado.nf) : ''}</span>` : `<span class="lbesp">Cancelado${x.cancel?.motivo ? ': ' + esc(x.cancel.motivo) : ''}</span>`}</div></article>`;
    const det = libs.find(x => x.id === aberto);
    return `<div class="lbbar"><p class="lbmsg rpgrow">As licenças "Cobrado por: Revenda" dos contratos aceitos da equipe. As mensalidades e o que a Argo cobra ficam em Liberações.</p><label class="lbchk"><input type="checkbox" data-fr="canc"${verCanc ? ' checked' : ''}> Ver canceladas</label><button type="button" data-fr="gerar"${gerando ? ' disabled' : ''}>Buscar contratos novos</button></div>
      ${verCanc ? `<div class="lbcols frcols"><section class="lbcol lbcanc"><div class="lbch"><b>Cancelados</b><span>${L.length}</span></div>${L.map(card).join('') || '<p class="lbsum">Nada aqui.</p>'}</section></div>`
        : `<div class="lbcols frcols">${COLS.map(([k, n]) => { const ls = L.filter(x => x.st === k).sort((a, b) => (dt(b.aceiteEm) || 0) - (dt(a.aceiteEm) || 0)); return `<section class="lbcol c-${k === 'fat' ? 'ok' : 'ag'}"><div class="lbch"><b>${n}</b><span>${ls.length}</span></div><p class="lbsum">${brl(ls.reduce((a, x) => a + nr(x.valor), 0))}</p>${ls.slice(0, 80).map(card).join('') || '<p class="lbsum">Nada aqui.</p>'}</section>`; }).join('')}</div>`}
      ${det ? `<div class="lbdet"><div class="lbdh"><div><h3>${esc(det.fantasia || det.cliente)}</h3><p>${esc([det.numero ? 'Contrato ' + det.numero : '', det.cidade, det.vendNome].filter(Boolean).join(' · '))}</p></div><button type="button" class="lbx" data-fr="fechar" aria-label="Fechar">✕</button></div>
        <p class="lbdl"><b>${esc(det.desc)}</b> · ${brl(det.valor)}${det.parcelas ? ' · ' + esc(det.parcelas) : ''} · aceite ${esc(fmtD(dt(det.aceiteEm)))}</p>
        <div class="lbdacts">${det.st === 'fat' ? '<button type="button" data-fr="voltarAf">Voltar para A faturar</button>' : ''}${det.st !== 'can' ? '<button type="button" class="danger" data-fr="cancelar">Cancelar</button>' : '<button type="button" data-fr="reabrir">Reabrir</button>'}</div>
        ${(det.hist || []).length ? `<ul class="lbhist">${det.hist.slice().reverse().slice(0, 20).map(e => `<li><time>${esc(fmtD(dt(e.em)))}</time><span>${e.por ? '<b>' + esc(e.por) + '</b> ' : ''}${esc(e.txt)}</span></li>`).join('')}</ul>` : ''}</div>` : ''}`;
  }

  /* Comissões do mês */
  function telaCom() {
    const pg = pags[comp], fechado = pg && ['fechado', 'pago'].includes(pg.st), L = fechado ? Object.values(pg.linhas || {}).sort((a, b) => b.total - a.total) : calcular(comp);
    const tot = L.reduce((a, x) => a + Math.max(0, nr(x.total)), 0);
    let h = `<div class="rpbar">${seta(-1, 'comp-')}<b class="rpper">${esc(compLongo(comp))}</b>${seta(1, 'comp+')}
      ${pg?.st === 'pago' ? selo('ok', 'Pago') : fechado ? selo('aten', 'Fechado: a pagar') : selo('neutro', 'Aberto (prévia)')}
      ${!fechado ? `<button type="button" class="primary" data-fr="fecharMes"${L.length ? '' : ' disabled'}>Fechar o mês</button><button type="button" data-fr="ajuste">Ajuste manual</button>` : ''}
      ${pg?.st === 'fechado' ? '<button type="button" class="primary" data-fr="pagar">Marcar pago</button><button type="button" data-fr="reabrirMes">Reabrir</button>' : ''}</div>
      <div class="finkpis rpkpis">${kpi('Comissões do mês', brl(tot), `${L.length} vendedor${L.length === 1 ? '' : 'es'}`, true)}${kpi('Clientes novos', brl(L.reduce((a, x) => a + nr(x.novo), 0)))}${kpi('Faturamento direto', brl(L.reduce((a, x) => a + nr(x.fat), 0)))}${kpi('Meta nacional', brl(L.reduce((a, x) => a + nr(x.meta), 0)))}${kpi('Ajustes', brl(L.reduce((a, x) => a + nr(x.ajuste), 0)))}</div>`;
    if (!L.length) return h + '<p class="lbvazio">Nenhuma comissão neste mês. Confira o Plano da equipe: sem percentual, ninguém ganha comissão.</p>';
    h += `<div class="cttab"><table><thead><tr><th>Vendedor</th><th class="r">Clientes novos</th><th class="r">Faturamento direto</th><th class="r">Meta</th><th class="r">Ajustes</th><th class="r">Nota para a Argo</th><th class="r">Total</th></tr></thead><tbody>${L.map(l => `<tr data-abre="${esc(l.uid)}" tabindex="0"${aberto === l.uid ? ' class="sel"' : ''}><td>${esc(l.nome)}</td><td class="r ctnum">${brl(l.novo)}</td><td class="r ctnum">${brl(l.fat)}</td><td class="r ctnum">${brl(l.meta)}</td><td class="r ctnum">${brl(l.ajuste)}</td><td class="r ctnum">${nr(l.nota) + nr(l.saldo) ? brl(r2(nr(l.nota) + nr(l.saldo))) : '—'}</td><td class="r ctnum"><b${l.total < 0 ? ' class="lberro"' : ''}>${brl(l.total)}</b>${l.total < 0 ? '<small class="rpobs">desconta no mês seguinte</small>' : ''}</td></tr>`).join('')}</tbody></table></div>`;
    const sel = L.find(l => l.uid === aberto);
    if (sel) h += `<div class="lbdet"><div class="lbdh"><div><h3>${esc(sel.nome)} · ${esc(compTxt(comp))}</h3><p>${brl(sel.total)}</p></div><button type="button" class="lbx" data-fr="fechar" aria-label="Fechar">✕</button></div><ul class="rplst">${(sel.itens || []).map(i => `<li><span>${esc(i.txt)}</span><span class="ctnum">${brl(i.valor)}</span></li>`).join('')}</ul></div>`;
    return h;
  }

  /* Comissão por meta */
  function telaMeta() {
    const p = premioRev(comp), mr = metasRev[comp] || {}, vend = mr.vend || {}, uids = Object.keys(equipe).sort((a, b) => nomeVend(a).localeCompare(nomeVend(b), 'pt-BR'));
    const rep = uids.reduce((a, u) => a + nr(vend[u]), 0), fechado = ['fechado', 'pago'].includes(pags[comp]?.st);
    let h = `<div class="rpbar">${seta(-1, 'comp-')}<b class="rpper">${esc(compLongo(comp))}</b>${seta(1, 'comp+')}</div>`;
    h += `<div class="finkpis rpkpis">${kpi('Prêmio da revenda', p ? brl(p.valor) : '—', p ? (p.batida ? `${p.pontos} pts × valor do ponto` : `Meta nacional não batida (${p.pontosPais} de ${p.meta} pts)`) : 'A Argo ainda não publicou a meta do mês', true)}${kpi('Pontos da revenda', p ? String(p.pontos) : '—')}${kpi('Repartido', brl(rep))}${kpi('Sobra', p ? brl(r2(p.valor - rep)) : '—')}</div>
      <p class="lbmsg">Marque quem participa e quanto recebe. Pode ser ninguém. O valor entra na comissão do mês.${p && !p.fechada ? ' A meta do mês ainda pode mudar até a Argo fechar.' : ''}</p>
      <div class="cttab"><table><thead><tr><th>Vendedor</th><th>Participa</th><th class="r">Recebe (R$)</th></tr></thead><tbody id="frMetaRows">${uids.map(u => `<tr><td>${esc(nomeVend(u))}</td><td><label class="lbchk"><input type="checkbox" data-mv="on" data-uid="${esc(u)}"${nr(vend[u]) > 0 ? ' checked' : ''}${fechado ? ' disabled' : ''}> participa</label></td><td class="r"><input type="number" min="0" step="0.01" class="rpnum" data-mv="valor" data-uid="${esc(u)}" value="${nr(vend[u]) > 0 ? esc(vend[u]) : ''}" aria-label="Quanto ${esc(nomeVend(u))} recebe"${fechado ? ' disabled' : ''}></td></tr>`).join('')}</tbody></table></div>
      ${fechado ? '<p class="lbmsg">O mês já foi fechado nas Comissões: reabra lá para mudar.</p>' : `<div class="lbdacts"><button type="button" data-fr="dividir"${p && p.valor ? '' : ' disabled'}>Dividir igual entre os marcados</button><button type="button" class="primary" data-fr="salvarMeta">Salvar</button></div>`}`;
    return h;
  }

  /* Plano da equipe */
  function telaPlano() {
    const uids = Object.keys(equipe).sort((a, b) => nomeVend(a).localeCompare(nomeVend(b), 'pt-BR')), p = plano.padrao || PLANO_PADRAO, V = plano.vend || {};
    const linha = (id, nome, r, ph) => `<tr data-plano="${esc(id)}"><td>${esc(nome)}</td><td class="r"><input type="number" min="0" step="0.1" class="rpnum" data-pf="pctNovo" value="${esc(r.pctNovo ?? '')}" placeholder="${esc(ph ? ph.pctNovo : '0')}" aria-label="% dos clientes novos"></td><td class="r"><input type="number" min="0" step="1" class="rpnum" data-pf="meses" value="${esc(r.meses ?? '')}" placeholder="${esc(ph ? ph.meses : '0')}" aria-label="Meses"></td><td class="r"><input type="number" min="0" step="0.1" class="rpnum" data-pf="pctFat" value="${esc(r.pctFat ?? '')}" placeholder="${esc(ph ? ph.pctFat : '0')}" aria-label="% do faturamento direto"></td></tr>`;
    return `<p class="lbmsg">Clientes novos: percentual sobre o que cada cliente novo soma ao repasse da Argo, por N meses a partir de quando passa a valer (0 = enquanto durar). Faturamento direto: percentual sobre o que a revenda faturou do contrato do vendedor. Em branco, vale o padrão.</p>
      <div class="cttab"><table><thead><tr><th>Quem</th><th class="r">% clientes novos</th><th class="r">Meses</th><th class="r">% faturamento direto</th></tr></thead><tbody>${linha('_padrao', 'Padrão da equipe', p)}${uids.map(u => linha(u, nomeVend(u), V[u] || {}, p)).join('')}</tbody></table></div>
      <div class="lbdacts"><button type="button" class="primary" data-fr="salvarPlano">Salvar o plano</button><button type="button" class="danger" data-fr="desligar">Desligar o financeiro da revenda</button></div>`;
  }

  // Minhas notas para a Argo: a parte do repasse que eu emito direto (vendedor ou gerente marcado em Quem emite a nota)
  const ST_NOTA = { conferencia: 'A revenda ainda vai dar o de acordo', contestado: 'Repasse contestado pela revenda', aprovado: 'Emita a NFS-e e informe o número', nf: 'Emita a NFS-e e informe o número', pago: 'Pago' };
  function minhasNotas() {
    const uid = perfil?.uid, L = fechsArgo.filter(f => f.partes && f.partes[uid]).sort((a, b) => String(b.comp).localeCompare(String(a.comp))).slice(0, 6);
    if (!L.length) return '';
    return `<section class="lbdet"><div class="lbdh"><div><h3>Minhas notas para a Argo</h3><p>Você emite uma parte do repasse da Argo à revenda. O valor desconta da sua comissão do mês.</p></div></div>
      <div class="cttab"><table><thead><tr><th>Mês</th><th class="r">Valor da nota</th><th>Situação</th><th></th></tr></thead><tbody>${L.map(f => { const p = f.partes[uid], pode = ['aprovado', 'nf'].includes(f.st) && !p.nf?.numero && !p.pago;
        return `<tr><td>${esc(compLongo(f.comp))}</td><td class="r ctnum">${brl(p.valor)}</td><td>${p.pago ? selo('ok', 'Pago pela Argo') : p.nf?.numero ? selo('ok', 'NFS-e nº ' + p.nf.numero) : selo(['aprovado', 'nf'].includes(f.st) ? 'aten' : 'neutro', ST_NOTA[f.st] || f.st)}</td><td>${pode ? `<button type="button" class="primary" data-fr="minhaNf" data-fid="${esc(f.id)}">Informar a NFS-e</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div></section>`;
  }

  /* Minha comissão (vendedor) */
  function telaMinha() {
    if (!membro) return '<p class="lbvazio">Esta tela é dos vendedores e gerentes de uma revenda.</p>';
    return minhasNotas() + telaMinhaCom();
  }
  function telaMinhaCom() {
    const L = minhas.slice().sort((a, b) => String(b.comp).localeCompare(String(a.comp)));
    if (!L.length) return '<p class="lbvazio">Nenhuma comissão fechada ainda. Quando o gerente da revenda fechar o mês, ela aparece aqui.</p>';
    const ab = L.filter(x => x.st !== 'pago').reduce((a, x) => a + Math.max(0, nr(x.total)), 0);
    return `<div class="finkpis rpkpis">${kpi('A receber', brl(ab), 'meses fechados ainda não pagos', true)}${kpi('Último mês', brl(L[0].total), compLongo(L[0].comp))}</div>
      ${L.map(x => `<section class="lbdet"><div class="lbdh"><div><h3>${esc(compLongo(x.comp))}</h3><p>${x.st === 'pago' ? selo('ok', 'Pago') : selo('aten', 'A receber')}</p></div><div class="rptot"><small>Total</small><b class="ctnum">${brl(x.total)}</b></div></div><ul class="rplst">${(x.itens || []).map(i => `<li><span>${esc(i.txt)}</span><span class="ctnum">${brl(i.valor)}</span></li>`).join('')}</ul></section>`).join('')}`;
  }

  /* ---------- Gravação ---------- */
  const sub = (col, id) => F.doc(db, 'revendas', rid(), col, id);
  async function gravar(col, id, d, merge = true) {
    if (demo) { demoSet(col, id, d, merge); return; }
    await F.setDoc(sub(col, id), { ...d, atualizado: F.serverTimestamp() }, { merge });
  }
  function demoSet(col, id, d, merge) {
    if (col === 'fin' && id === 'cfg') ligado = !!d.on;
    else if (col === 'fin' && id === 'plano') plano = { ...plano, ...d };
    else if (col === 'metas') metasRev[id] = { ...(merge ? metasRev[id] : {}), ...d };
    else if (col === 'pagamentos') pags[id] = { ...(merge ? pags[id] : {}), ...d };
    else if (col === 'liberacoes') { const x = libs.find(l => l.id === id); if (x) { Object.entries(d).forEach(([k, v]) => { if (v && v.__hist) x.hist = [...(x.hist || []), v.e]; else x[k] = v; }); } else libs.push({ id, ...d }); }
  }
  const hist = txt => demo ? { __hist: 1, e: evento(txt) } : F.arrayUnion(evento(txt));
  const mudarLib = (x, d, txt) => gravar('liberacoes', x.id, { ...d, hist: hist(txt) });

  // Cria as liberações do faturamento direto que faltam: uma por licença "Cobrado por: Revenda" de cada contrato aceito da equipe
  const totalItem = r => { try { if (typeof rowTotal === 'function') return rowTotal(r); } catch (e) {} return r.isento ? 0 : nr(r.qty || 1) * nr(r.price); };
  async function gerar(avisar) {
    if (!gerente || gerando || demo) return;
    gerando = true; if (avisar) { msg = 'Procurando contratos aceitos da equipe…'; desenhar(); }
    try {
      const tem = new Set(libs.map(x => x.id)), uids = Object.keys(equipe), novos = [];
      for (let i = 0; i < uids.length; i += 30) {
        const s = await F.getDocs(F.query(F.collection(db, 'propostas'), F.where('owner', 'in', uids.slice(i, i + 30))));
        s.forEach(d => {
          const p = d.data(); if (!p.ctAceitoEm || p.status === 'substituida' || p.excluida || p.legado || (p.ctAceite && p.ctAceite.externo === 'aprovei' && p.ctAceite.legado)) return; // vinculado ao sistema antigo: mesma regra do legado
          const pg = (p.dados || {}).pagamento || {};
          ((p.dados || {}).lic || []).forEach((r, k) => {
            if (!r || !r.cobRev || r.oculto || !String(r.desc || '').trim()) return;
            const id = `${d.id}_L${k}`; if (tem.has(id)) return;
            const valor = r2(totalItem(r)); if (!(valor > 0)) return;
            novos.push([id, { proposta: d.id, numero: String(p.numero || ''), cliente: p.cliente || '', fantasia: p.fantasia || '', cnpj: dig(p.cnpj), cidade: p.cidade || '', vendedor: p.owner || '', vendNome: nomeVend(p.owner), item: k, desc: String(r.desc).trim(), qty: nr(r.qty) || 1, valor, parcelas: pg.rev && nr(pg.rev.parcelas) > 1 ? `${nr(pg.rev.parcelas)} parcelas` : '', aceiteEm: p.ctAceitoEm, st: 'af', criado: F.serverTimestamp(), hist: [{ em: new Date(), por: '', txt: 'Criada a partir do contrato aceito.' }] }]);
          });
        });
      }
      for (let i = 0; i < novos.length; i += 400) { const b = F.writeBatch(db); novos.slice(i, i + 400).forEach(([id, o]) => b.set(sub('liberacoes', id), o)); await b.commit(); }
      msg = novos.length ? `${novos.length} item${novos.length === 1 ? '' : 's'} novo${novos.length === 1 ? '' : 's'} para faturar.` : avisar ? 'Todos os contratos aceitos já estão no quadro.' : '';
    } catch (e) { msg = 'Não foi possível buscar os contratos (' + (e.code || e.message) + ').'; }
    gerando = false; desenhar();
  }

  function dlg(html) {
    let d = $('frDlg');
    if (!d) { d = document.createElement('dialog'); d.id = 'frDlg'; d.className = 'lbdlg'; document.body.appendChild(d); d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-frd="fechar"]')) d.close(); }); }
    d.innerHTML = html + '<p class="lbdp" id="frDlgMsg" role="status"></p>'; if (!d.open) d.showModal();
    const f = d.querySelector('input,textarea,select'); if (f) setTimeout(() => f.focus());
    return d;
  }
  function formulario(tit, subt, campos, rotOk, fn) {
    const d = dlg(`<h3>${esc(tit)}</h3>${subt ? `<p class="lbdp">${subt}</p>` : ''}${campos.map(c => `<label class="rpcampo">${esc(c.rot)}${c.opts ? `<select id="frF_${c.id}">${c.opts.map(([v, n]) => `<option value="${esc(v)}"${v === c.val ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>` : c.area ? `<textarea id="frF_${c.id}" rows="3"></textarea>` : `<input id="frF_${c.id}" type="${c.tipo || 'text'}"${c.tipo === 'number' ? ' step="0.01" inputmode="decimal"' : ''} value="${esc(c.val ?? '')}">`}</label>`).join('')}
      <div class="lbdacts"><button type="button" data-frd="fechar">Voltar</button><button type="button" class="primary" data-frd="ok">${esc(rotOk)}</button></div>`);
    d.querySelector('[data-frd="ok"]').onclick = async e => {
      const v = {}; campos.forEach(c => { v[c.id] = $('frF_' + c.id).value.trim(); });
      const er = campos.find(c => c.obrig && !v[c.id]); if (er) { $('frDlgMsg').textContent = `Preencha: ${er.rot}.`; return; }
      e.target.disabled = true;
      try { await fn(v); d.close(); desenhar(); } catch (err) { e.target.disabled = false; $('frDlgMsg').textContent = 'Não foi possível salvar (' + (err.code || err.message) + ').'; }
    };
  }

  async function acao(a, el) {
    const x = libs.find(l => l.id === (el.closest('[data-id]')?.dataset.id || aberto));
    switch (a) {
      case 'minhaNf': {
        const f = fechsArgo.find(x => x.id === el.dataset.fid), uid = perfil.uid; if (!f || !f.partes?.[uid]) return;
        return formulario('Informar a NFS-e', `Sua nota para a Argo, repasse de ${esc(compLongo(f.comp))}: <b>${brl(f.partes[uid].valor)}</b>`, [{ id: 'numero', rot: 'Número da NFS-e', obrig: true }], 'Salvar',
          async v => {
            const nf = { numero: v.numero.slice(0, 40), em: new Date().toISOString(), por: quem() }, partes = { ...f.partes, [uid]: { ...f.partes[uid], nf } };
            if (demo) { f.partes = partes; return; }
            await F.updateDoc(F.doc(db, 'argoFechamentos', f.id), { partes, hist: F.arrayUnion(evento(`NFS-e nº ${nf.numero} de ${quem()} informada (${brl(f.partes[uid].valor)}).`)), atualizado: F.serverTimestamp() });
            msg = 'NFS-e informada. A Argo marca como pago.';
          }); }
      case 'ligar': await gravar('fin', 'cfg', { on: true, ligadoPor: quem() }); ligado = true; aba = 'fat'; if (!demo) gerar(false); break;
      case 'desligar': if (!confirmar(el, 'Toque de novo para desligar')) return; await gravar('fin', 'cfg', { on: false }); ligado = false; break;
      case 'comp-': comp = compAdd(comp, -1); aberto = ''; break;
      case 'comp+': comp = compAdd(comp, 1); aberto = ''; break;
      case 'fechar': aberto = ''; break;
      case 'canc': verCanc = el.checked; break;
      case 'gerar': await gerar(true); return;
      case 'faturar': if (!x) return; return formulario('Marcar faturado', `${esc(x.fantasia || x.cliente)} · ${esc(x.desc)} · ${brl(x.valor)}`, [{ id: 'comp', rot: 'Competência (mês da comissão)', val: compDe(new Date()), opts: [-2, -1, 0, 1].map(n => compAdd(compDe(new Date()), n)).map(c => [c, compLongo(c)]) }, { id: 'nf', rot: 'Número da nota (opcional)' }], 'Faturado',
        v => mudarLib(x, { st: 'fat', faturado: { comp: v.comp, nf: v.nf.slice(0, 40), em: agora(), por: quem() } }, `Faturado em ${compTxt(v.comp)}${v.nf ? ', nota ' + v.nf.slice(0, 40) : ''}.`));
      case 'voltarAf': await mudarLib(x, { st: 'af', faturado: null }, 'Voltou para A faturar.'); break;
      case 'cancelar': return formulario('Cancelar o item', `${esc(x.fantasia || x.cliente)} · ${esc(x.desc)}`, [{ id: 'm', rot: 'Motivo', area: true, obrig: true }], 'Cancelar item',
        v => mudarLib(x, { st: 'can', cancel: { motivo: v.m.slice(0, 300), em: agora(), por: quem() } }, 'Cancelado: ' + v.m.slice(0, 300)));
      case 'reabrir': await mudarLib(x, { st: 'af', cancel: null }, 'Reaberto.'); break;
      case 'ajuste': { const uids = Object.keys(equipe); return formulario('Ajuste manual', esc(compLongo(comp)) + '. Use valor negativo para descontar.', [{ id: 'uid', rot: 'Vendedor', opts: uids.map(u => [u, nomeVend(u)]), val: uids[0] }, { id: 'desc', rot: 'Descrição', obrig: true }, { id: 'valor', rot: 'Valor (R$)', tipo: 'number', obrig: true }], 'Lançar',
        async v => { const aj = { ...(pags[comp]?.ajustes || {}) }; aj[v.uid] = [...(aj[v.uid] || []), { desc: v.desc.slice(0, 200), valor: r2(nr(v.valor)) }]; await gravar('pagamentos', comp, { comp, st: 'aberto', ajustes: aj }); }); }
      case 'fecharMes': {
        const L = calcular(comp), linhas = {}; L.forEach(l => { linhas[l.uid] = l; });
        await gravar('pagamentos', comp, { comp, st: 'fechado', linhas, total: r2(L.reduce((s, l) => s + l.total, 0)), fechado: { em: agora(), por: quem() } });
        if (!demo) { const b = F.writeBatch(db); L.forEach(l => b.set(sub('comissoes', `${comp}_${l.uid}`), { comp, vendedor: l.uid, nome: l.nome, novo: l.novo, fat: l.fat, meta: l.meta, ajuste: l.ajuste, nota: l.nota || 0, saldo: l.saldo || 0, total: l.total, itens: l.itens, st: 'fechado', atualizado: F.serverTimestamp() })); await b.commit(); }
        msg = 'Mês fechado: cada vendedor já vê a comissão em Minha comissão.'; break;
      }
      case 'pagar': {
        await gravar('pagamentos', comp, { st: 'pago', pago: { em: agora(), por: quem() } });
        if (!demo) { const b = F.writeBatch(db); Object.keys(pags[comp]?.linhas || {}).forEach(u => b.update(sub('comissoes', `${comp}_${u}`), { st: 'pago', atualizado: F.serverTimestamp() })); await b.commit(); }
        break;
      }
      case 'reabrirMes': {
        if (!demo) { const b = F.writeBatch(db); Object.keys(pags[comp]?.linhas || {}).forEach(u => b.delete(sub('comissoes', `${comp}_${u}`))); await b.commit(); }
        await gravar('pagamentos', comp, { st: 'aberto', linhas: {} }); break;
      }
      case 'dividir': {
        const p = premioRev(comp), on = [...document.querySelectorAll('#frMetaRows [data-mv="on"]:checked')];
        if (!p || !on.length) { msg = 'Marque quem participa.'; break; }
        const v = Math.floor(p.valor / on.length * 100) / 100;
        document.querySelectorAll('#frMetaRows [data-mv="valor"]').forEach(i => { i.value = on.some(o => o.dataset.uid === i.dataset.uid) ? v : ''; });
        return;
      }
      case 'salvarMeta': {
        const vend = {}; document.querySelectorAll('#frMetaRows [data-mv="valor"]').forEach(i => { const on = document.querySelector(`#frMetaRows [data-mv="on"][data-uid="${CSS.escape(i.dataset.uid)}"]`); if (on?.checked && nr(i.value) > 0) vend[i.dataset.uid] = r2(nr(i.value)); });
        await gravar('metas', comp, { comp, vend, total: r2(Object.values(vend).reduce((a, b) => a + b, 0)), por: quem() }, false);
        msg = 'Comissão por meta salva.'; break;
      }
      case 'salvarPlano': {
        const ler = tr => { const o = {}; tr.querySelectorAll('[data-pf]').forEach(i => { if (i.value !== '') o[i.dataset.pf] = nr(i.value); }); return o; };
        const novo = { padrao: { ...PLANO_PADRAO }, vend: {} };
        document.querySelectorAll('#frBody [data-plano]').forEach(tr => { const o = ler(tr); if (tr.dataset.plano === '_padrao') novo.padrao = { ...PLANO_PADRAO, ...o }; else if (Object.keys(o).length) novo.vend[tr.dataset.plano] = o; });
        await gravar('fin', 'plano', { ...novo, por: quem() }, false); plano = novo; msg = 'Plano salvo.'; break;
      }
      default: return;
    }
    desenhar();
  }
  function confirmar(el, txt) {
    if (el.dataset.arm && Date.now() - el.dataset.arm < 5000) return true;
    el.dataset.arm = Date.now(); el.dataset.txt = el.textContent; el.textContent = txt;
    setTimeout(() => { if (el.isConnected) { el.textContent = el.dataset.txt; delete el.dataset.arm; } }, 5000); return false;
  }

  /* ---------- Leitura ---------- */
  const parar = () => { unsubs.forEach(u => { try { u(); } catch (e) {} }); unsubs = []; };
  function erro(e) { falha = 'Não foi possível ler o financeiro da revenda (' + (e.code || e.message) + ').' + (e.code === 'permission-denied' ? ' As regras novas do Firestore ainda não foram publicadas.' : ''); carregado = true; desenhar(); }
  async function carregar() {
    if (carregado || carregando || !F || !perfil || demo || !membro) { if (!membro) { carregado = true; desenhar(); } return; }
    carregando = true; parar(); falha = '';
    const r = rid(), col = c => F.collection(db, 'revendas', r, c);
    if (!gerente) {
      unsubs.push(F.onSnapshot(F.query(col('comissoes'), F.where('vendedor', '==', perfil.uid)), s => { minhas = s.docs.map(d => ({ id: d.id, ...d.data() })); carregado = true; desenhar(); }, erro));
      unsubs.push(F.onSnapshot(F.query(F.collection(db, 'argoFechamentos'), F.where('vendPartes', 'array-contains', perfil.uid)), s => { fechsArgo = s.docs.map(d => ({ id: d.id, ...d.data() })); desenhar(); }, e => console.warn('fin. revenda: notas', e.code || e)));
      carregando = false; return;
    }
    try {
      const qs = await F.getDocs(F.query(F.collection(db, 'usuarios'), F.where('revenda', '==', r)));
      equipe = {}; qs.forEach(d => { if (!d.data().excluido) equipe[d.id] = { nome: d.data().nome || d.data().email || '' }; });
    } catch (e) { equipe = { [perfil.uid]: { nome: quem() } }; }
    const pend = new Set(['cfg', 'plano', 'libs', 'tris', 'metasArgo', 'metas', 'pags']), pronto = k => { if (pend.delete(k) && !pend.size) { carregado = true; if (ligado && !gerar.feito) { gerar.feito = true; gerar(false); } } desenhar(); };
    const ouvir = (k, q, fn, opcional) => unsubs.push(F.onSnapshot(q, s => { fn(s); pronto(k); }, e => { if (opcional) pronto(k); else erro(e); }));
    const porId = (alvo, s) => { Object.keys(alvo).forEach(k => delete alvo[k]); s.docs.forEach(d => { alvo[d.id] = { id: d.id, ...d.data() }; }); };
    ouvir('cfg', sub('fin', 'cfg'), s => { ligado = s.exists() && !!s.data().on; cfgOk = true; });
    ouvir('plano', sub('fin', 'plano'), s => { plano = s.exists() ? { padrao: { ...PLANO_PADRAO }, vend: {}, ...s.data() } : { padrao: { ...PLANO_PADRAO }, vend: {} }; });
    ouvir('libs', col('liberacoes'), s => { libs = s.docs.map(d => ({ id: d.id, ...d.data() })); });
    ouvir('metas', col('metas'), s => porId(metasRev, s));
    ouvir('pags', col('pagamentos'), s => porId(pags, s));
    ouvir('tris', F.query(F.collection(db, 'argoTrimestres'), F.where('revenda', '==', r), F.where('st', '==', 'aprovado')), s => { tris = s.docs.map(d => d.data()); }, true);
    ouvir('metasArgo', F.collection(db, 'argoMetas'), s => porId(metasArgo, s), true);
    unsubs.push(F.onSnapshot(F.query(F.collection(db, 'argoFechamentos'), F.where('revenda', '==', r)), s => { fechsArgo = s.docs.map(d => ({ id: d.id, ...d.data() })); desenhar(); }, e => console.warn('fin. revenda: fechamentos', e.code || e)));
    carregando = false;
  }

  /* ---------- Ligação com a tela ---------- */
  function ligarTela() {
    const v = $('viewFR'); if (v.dataset.ok) return; v.dataset.ok = '1';
    $('frAbas').addEventListener('click', e => { const b = e.target.closest('[data-aba]'); if (!b) return; aba = b.dataset.aba; aberto = ''; msg = ''; desenhar(); });
    $('frBody').addEventListener('click', async e => {
      const b = e.target.closest('[data-fr]');
      if (b) { if (b.dataset.fr === 'canc') return; msg = ''; try { await acao(b.dataset.fr, b); } catch (err) { msg = 'Não foi possível salvar (' + (err.code || err.message) + ').'; desenhar(); } return; }
      const c = e.target.closest('[data-id]'); if (c) { aberto = aberto === c.dataset.id ? '' : c.dataset.id; desenhar(); return; }
      const tr = e.target.closest('[data-abre]'); if (tr) { aberto = aberto === tr.dataset.abre ? '' : tr.dataset.abre; desenhar(); }
    });
    $('frBody').addEventListener('change', e => {
      if (e.target.matches('[data-fr="canc"]')) acao('canc', e.target);
      if (e.target.matches('[data-mv="valor"]')) { const on = document.querySelector(`#frMetaRows [data-mv="on"][data-uid="${CSS.escape(e.target.dataset.uid)}"]`); if (on) on.checked = nr(e.target.value) > 0; }
    });
    $('frBody').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-id],[data-abre]')) e.target.click(); });
  }
  function mostrarAba() {
    const t = $('tabFR'); if (!t) return;
    t.hidden = !(membro || demo); t.style.display = membro || demo ? '' : 'none';
    t.textContent = gerente ? 'Fin. revenda' : 'Minha comissão';
  }
  window.addEventListener('shotgun-crm', e => {
    ({ F, db, perfil } = e.detail || {});
    const admin = !!e.detail?.admin, ps = Array.isArray(perfil?.papeis) ? perfil.papeis : [perfil?.papel];
    // mundo da revenda: quem é de uma revenda (o ADM e o Financeiro Argo não entram, a não ser que também sejam de uma revenda)
    membro = !!perfil?.revenda && !ps.includes('task') && !(admin && !document.body.classList.contains('is-gerente'));
    gerente = membro && document.body.classList.contains('is-gerente');
    parar(); libs = []; tris = []; minhas = []; fechsArgo = []; equipe = {}; ligado = cfgOk = false; gerar.feito = false;
    [metasArgo, metasRev, pags].forEach(o => Object.keys(o).forEach(k => delete o[k]));
    carregado = carregando = false; msg = falha = aberto = ''; demo = false; aba = 'fat';
    ligarTela(); mostrarAba(); if (!$('viewFR').hidden) carregar();
  });
  window.addEventListener('argo-sair', () => { parar(); F = db = perfil = null; carregado = carregando = false; });
  document.addEventListener('click', e => { if (e.target.closest('#tabFR')) setTimeout(() => { ligarTela(); carregar(); desenhar(); }); });
  window.sgFrDemo = (o = {}) => {
    demo = true; ligarTela(); perfil = o.perfil || { uid: 'u1', nome: 'Gerente Demo', revenda: 'r1' }; gerente = !!o.gerente; membro = true;
    ligado = o.ligado !== false; plano = o.plano || { padrao: { ...PLANO_PADRAO }, vend: {} }; equipe = o.equipe || {}; libs = (o.libs || []).map(x => ({ ...x })); tris = o.tris || [];
    [[metasArgo, o.metasArgo], [metasRev, o.metasRev], [pags, o.pags]].forEach(([a, b]) => { Object.keys(a).forEach(k => delete a[k]); Object.assign(a, b || {}); });
    minhas = o.minhas || []; fechsArgo = o.fechsArgo || []; aba = o.aba || 'fat'; if (o.comp) comp = o.comp; aberto = o.aberto || ''; verCanc = false;
    carregado = true; mostrarAba(); desenhar();
  };
})();
