// Contratos (menu lateral, abaixo de Painel): a carteira de contratos aceitos, do Shotgun e do sistema antigo (Argo Sistemas).
// Quem vê o quê (as mesmas regras do Painel):
//   ADM: todos, com filtro por revenda. Lê as propostas com contrato aceito (ctAceitoEm), de qualquer data.
//   Gerente da revenda: os contratos da equipe (propostas dos usuários da revenda).
//   Vendedor: só os próprios.
// Contrato = proposta com ctAceitoEm. As importadas do sistema antigo (legado) entram como "Só registro": sem Pré TASK ou TASK.
// O PDF assinado no sistema antigo, quando anexado (scripts/importar-argo/anexar-pdfs.mjs), fica em propostas/{id}/arquivo/legado (+ legado-000…).
// Implantação: Aguardando Pré TASK (sem e4Em), No TASK (card aberto ou Pré TASK salvo), Implantado (card do TASK finalizado),
// Suspenso (card suspenso). O card do TASK só é lido por quem tem acesso ao TASK (ADM e TASK); para os demais, Pré TASK salvo = No TASK.
// Os dados só são lidos quando a tela abre pela primeira vez.
(function () {
  const $ = id => document.getElementById(id);
  if (!$('viewCt')) return;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const brl = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const brl0 = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const num = n => (Number(n) || 0).toLocaleString('pt-BR');
  const nr = v => { const n = Number(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };
  const dig = v => String(v || '').replace(/\D/g, '');
  const dt = ts => ts && ts.toDate ? ts.toDate() : ts && ts.seconds ? new Date(ts.seconds * 1000) : ts instanceof Date ? ts : typeof ts === 'string' && ts ? new Date(ts) : null;
  const fmtD = d => d ? d.toLocaleDateString('pt-BR') : '';
  const fmtDH = d => d ? d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
  const fmtCnpj = v => { const d = dig(v); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : (v || ''); };
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const PERIODOS = [{ id: 'mes', nome: 'Este mês' }, { id: '3m', nome: '3 meses' }, { id: '12m', nome: '12 meses' }, { id: '', nome: 'Todos' }];
  const ORIGENS = [{ id: '', nome: 'Todos' }, { id: 'sg', nome: 'Shotgun' }, { id: 'leg', nome: 'Sistema antigo' }];
  const IMP = { pre: ['pre', 'Aguardando Pré TASK'], task: ['and', 'No TASK'], ok: ['ok', 'Implantado'], sus: ['sus', 'Suspenso'], leg: ['leg', 'Só registro'] };
  const POR_PAGINA = 50;

  let F = null, db = null, perfil = null, admin = false, gerente = false, comTask = false, soLer = false;
  let props = [], usuarios = {}, revendas = {}, tasks = new Map(), unsubs = [], carregado = false, carregando = false, falha = '';
  let fPer = 'mes', fRev = '', fBusca = '', fOrig = '', fImp = '', fVend = '', fUf = '', fRede = '', sel = '', limite = POR_PAGINA;
  let agora = () => new Date();
  // Agrupar por vendedor: vem marcado ao abrir o app (desmarcar vale enquanto o app está aberto);
  // os blocos começam fechados (resumo por vendedor) e os abertos valem enquanto o app está aberto
  let agrupar = true, abertos = new Set();
  const iniciais = n => String(n || '?').trim().split(/\s+/).filter(Boolean).map(w => w[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase() || '?';

  /* ---------- Dados de cada contrato ---------- */
  const aceiteEm = p => dt(p.ctAceitoEm);
  const aprovei = p => window.sgAprovei ? window.sgAprovei.de(p) : null; // contrato assinado na Aprovei (aprovei.js)
  const revDe = p => usuarios[p.owner]?.revenda || '';
  const nomeRev = rid => rid ? revendas[rid]?.nome || 'Revenda' : 'Sem revenda';
  const vendDe = p => usuarios[p.owner]?.nome || p.vendedor || 'Sem vendedor';
  const ufDe = p => String(p.uf || (String(p.cidade || '').match(/ - ([A-Z]{2})$/) || [])[1] || '').toUpperCase();
  const fantasia = p => { const f = String(p.fantasia || '').trim(); return f && norm(f) !== norm(p.cliente) ? f : ''; };
  const taskDe = p => tasks.get(p.id) || null;
  function impDe(p) {
    if (p.legado) return 'leg';
    const t = taskDe(p);
    if (t) return t.suspenso ? 'sus' : (t.finManual && t.finManual.em) || t.finalizado || t.finalizadoEm || t.status === 'fin' ? 'ok' : t.preOk === false && !p.e4Em ? 'pre' : 'task';
    return p.e4Em ? 'task' : 'pre';
  }
  // Rede do cliente na base Argo (Administração › Clientes Argo), pelo CNPJ do contrato ou, na Central, pelos CNPJs das filiais
  const argo = () => window.sgArgo && window.sgArgo.temBase() ? window.sgArgo : null;
  function redeDe(p) {
    const A = argo(); if (!A) return null;
    const cs = A.cnpjsDoContrato(p); let semRede = null;
    for (const c of cs) { const a = A.de(c); if (a && !a.semRede) return a; if (a && !semRede) semRede = a; }
    return semRede;
  }
  const tagRede = p => { const a = redeDe(p); return a ? `<span class="ctargo">${window.sgArgo.tag(a.cnpj)}</span>` : ''; };
  const pill = k => `<span class="ctpill ${IMP[k][0]}"><i></i>${IMP[k][1]}</span>`;

  function intervalo(id, ref) {
    const y = ref.getFullYear(), m = ref.getMonth();
    if (id === 'mes') return [new Date(y, m, 1), new Date(y, m + 1, 1)];
    if (id === '3m') return [new Date(y, m - 2, 1), new Date(y, m + 1, 1)];
    if (id === '12m') return [new Date(y, m - 11, 1), new Date(y, m + 1, 1)];
    return null;
  }
  const doMes = (p, ref) => { const d = aceiteEm(p); return !!d && d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth(); };

  // Base (revenda, vendedor, Estado, busca e origem) e, por cima, período e implantação
  function base() {
    const q = norm(fBusca).trim(), qd = dig(fBusca);
    return props.filter(p => (!fRev || revDe(p) === fRev) && (!fVend || p.owner === fVend) && (!fUf || ufDe(p) === fUf)
      && (!fOrig || (fOrig === 'leg' ? !!p.legado : !p.legado))
      && (!fRede || (r => fRede === '-' ? !r : !!r && r.redeId === fRede)(redeDe(p)))
      && (!q || norm([p.cliente, p.fantasia, p.cidade, p.numero, vendDe(p)].join(' ')).includes(q) || (qd.length >= 3 && dig(p.cnpj).includes(qd))));
  }
  function filtrados(b) {
    const iv = intervalo(fPer, agora());
    return b.filter(p => (!iv || (d => d && d >= iv[0] && d < iv[1])(aceiteEm(p))) && (!fImp || (fImp === 'impl' ? ['pre', 'task'].includes(impDe(p)) : impDe(p) === fImp)))
      .sort((a, b2) => (aceiteEm(b2) || 0) - (aceiteEm(a) || 0) || String(b2.numero).localeCompare(String(a.numero)));
  }

  /* ---------- Desenho ---------- */
  const ic = d => `<svg class="finic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const IC = {
    rec: '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    doc: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="m9 15 2 2 4-4"/>',
    novo: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    tick: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="m19 9-5 5-4-4-3 3"/>',
    imp: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>'
  };
  const tile = (cls, i, rot, val, sub, extra = '', acao = '') => `<${acao ? 'button type="button"' : 'div'} class="finkpi ${cls}"${acao ? ` data-kpi="${acao}"` : ''}><span class="finkpirot">${ic(IC[i])}${rot}</span><b>${val}</b>${sub ? `<small class="finkpisub">${sub}</small>` : ''}${extra}</${acao ? 'button' : 'div'}>`;

  function kpis(b, lista) {
    const ref = agora(), mrr = lista.reduce((s, p) => s + nr(p.totMen), 0);
    const leg = lista.filter(p => p.legado).length, sg = lista.length - leg;
    const novos = b.filter(p => doMes(p, ref)), mrrNovo = novos.reduce((s, p) => s + nr(p.totMen), 0), licNovo = novos.reduce((s, p) => s + nr(p.totLic), 0);
    const pre = b.filter(p => impDe(p) === 'pre').length, tk = b.filter(p => impDe(p) === 'task').length;
    const delta = mrrNovo ? `<small class="findelta sobe"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 7-7 7 7M12 19V5"/></svg>+ ${brl0(mrrNovo)} <span>em ${MESES[ref.getMonth()]}</span></small>` : `<small class="findelta neutro">nenhum contrato novo em ${MESES[ref.getMonth()]}</small>`;
    $('ctKpis').innerHTML =
      tile('hero', 'rec', 'Receita mensal da carteira', `${brl0(mrr)}<em>/mês</em>`, 'soma das mensalidades da lista', delta) +
      tile('', 'doc', 'Contratos', num(lista.length), `${num(sg)} Shotgun · ${num(leg)} sistema antigo`) +
      tile('', 'novo', 'Novos no mês', num(novos.length), novos.length ? `${brl0(licNovo)} em licenças` : 'aceitos em ' + MESES[ref.getMonth()], '', 'mes') +
      tile('', 'tick', 'Ticket médio', `${brl0(lista.length ? mrr / lista.length : 0)}<em>/mês</em>`, 'por contrato') +
      tile('', 'imp', 'Em implantação', num(pre + tk), `${num(pre)} aguardando Pré TASK · ${num(tk)} no TASK`, '', 'impl');
  }

  function linha(p) {
    const d = aceiteEm(p), por = p.legado ? 'Sistema antigo' : [p.ctAceitoNome, p.ctAceitoCargo ? `(${p.ctAceitoCargo})` : ''].filter(Boolean).join(' ');
    return `<tr data-id="${esc(p.id)}" tabindex="0"${p.id === sel ? ' class="sel"' : ''}>
      <td><span class="ctnum">${esc(p.numero || '')}</span><br><span class="cttag${p.legado ? '' : ' sg'}">${p.legado ? 'Sistema antigo' : aprovei(p) ? 'Shotgun · Aprovei' : 'Shotgun'}</span></td>
      <td class="ctcli"><b title="${esc(p.cliente)}">${esc(p.cliente || '(sem nome)')}</b><small>${esc([fmtCnpj(p.cnpj), p.cidade].filter(Boolean).join(' · '))}</small>${tagRede(p)}</td>
      <td class="ctv">${esc(vendDe(p))}<small>${esc(nomeRev(revDe(p)))}</small></td>
      <td class="ctac">${esc(fmtD(d))}<small>${esc(por)}</small></td>
      <td class="r ctval">${brl(p.totMen)}<small>/mês</small></td>
      <td class="r ctval">${nr(p.totLic) ? brl(p.totLic) : '<small>—</small>'}</td>
      <td>${pill(impDe(p))}</td></tr>`;
  }
  const card = p => `<button type="button" class="ctc${p.id === sel ? ' sel' : ''}" data-id="${esc(p.id)}"><span class="l1"><span><b>${esc(p.cliente || '(sem nome)')}</b><small>${esc([p.numero, p.cidade].filter(Boolean).join(' · '))}</small>${tagRede(p)}</span><span class="ctval">${brl(p.totMen)}<small>/mês</small></span></span><span class="l2"><span>${esc(vendDe(p))} · aceite ${esc(fmtD(aceiteEm(p)))}</span>${pill(impDe(p))}</span></button>`;

  const itensDe = (p, k) => (((p.dados || {})[k]) || []).filter(r => r && !r.oculto && String(r.desc || '').trim());
  const totalItem = r => { try { if (typeof rowTotal === 'function') return rowTotal(r); } catch (e) {} return (r.isento ? 0 : nr(r.qty || 1) * nr(r.price)); };
  const item = r => { const q = nr(r.qty) || 1, t = totalItem(r), qi = typeof isentosDe === 'function' ? isentosDe(r) : 0; return `<div class="ctit"><span>${esc(r.desc)}${q > 1 ? `<em>${qi ? `${num(q)} aparelhos, ${num(qi)} isento${qi > 1 ? 's' : ''}: ${num(q - qi)}` : num(q)} × ${brl(nr(r.price))}</em>` : ''}</span><b>${r.isento && !t ? '<small>isento</small>' : brl(t)}</b></div>`; };

  function detalhe(p) {
    const k = impDe(p), men = itensDe(p, 'men'), lic = itensDe(p, 'lic'), t = taskDe(p);
    const ini = String(p.cliente || '?').replace(/^(auto posto|posto|comercial de|rede|combust[ií]veis)\s+/i, '').trim().slice(0, 2).toUpperCase();
    const valores = `<div class="ctds"><h4>Valores do contrato</h4>${men.map(item).join('')}<div class="cttot"><span>Mensalidade</span><b>${brl(p.totMen)}</b></div>
      ${nr(p.totLic) || lic.length ? `<div class="ctesp"></div>${lic.map(item).join('')}<div class="cttot"><span>Licenças (uma vez)</span><b>${brl(p.totLic)}</b></div>` : ''}</div>`;
    const quem = `<div><dt>Vendedor</dt><dd>${esc(vendDe(p))}</dd></div><div><dt>Revenda</dt><dd>${esc(nomeRev(revDe(p)))}</dd></div>`;
    let meio;
    if (p.legado) {
      meio = `<div class="ctds"><h4>Origem</h4><div class="ctaviso"><b>Importado do sistema antigo (Argo Sistemas).</b>${p.legadoTitulo ? ` Contrato "${esc(p.legadoTitulo)}",` : ''} assinado em ${esc(fmtD(aceiteEm(p)))}. Fica como registro: ${p.legadoPdf ? 'o PDF assinado está aqui, mas sem' : 'sem PDF,'} Pré TASK ou TASK no Shotgun. Selfies e documentos continuam no backup.</div><dl class="ctgr ctgr-m">${quem}</dl></div>`;
    } else {
      const apv = aprovei(p), forma = apv ? 'Na Aprovei (sistema antigo)' + (apv.legado ? ', contrato nº ' + apv.legado.numero : '') : p.ctAceite?.porVendedor ? 'Pelo vendedor' : p.aceiteForma === 'simples' ? 'Aceite simples' : 'Aceite completo';
      const passos = [['Proposta enviada', dt(p.enviadaEm) || dt(p.criado)], ['Proposta aprovada', dt(p.aprovadoEm)], [apv ? 'Contrato assinado na Aprovei' : 'Contrato aceito', aceiteEm(p)], ['Pré TASK preenchido', dt(p.e4Em)]];
      const ult = k === 'ok' ? `<li><div>Implantado<small>${esc(fmtD(dt(t?.finalizadoEm) || dt(t?.finManual?.em)))}</small></div></li>`
        : k === 'sus' ? `<li class="and"><div>TASK suspenso</div></li>`
        : k === 'task' ? `<li class="and"><div>Implantação no TASK<small>em andamento</small></div></li><li class="fut"><div>Implantado</div></li>`
        : `<li class="fut"><div>Implantação no TASK</div></li>`;
      meio = `<div class="ctds"><h4>${apv ? 'Assinatura' : 'Aceite'}</h4><dl class="ctgr"><div><dt>${apv ? 'Assinado' : 'Aceito'} por</dt><dd>${esc(p.ctAceitoNome || '—')}</dd></div><div><dt>Cargo</dt><dd>${esc(p.ctAceitoCargo || '—')}</dd></div><div><dt>Data</dt><dd>${esc(apv ? fmtD(aceiteEm(p)) : fmtDH(aceiteEm(p)))}</dd></div><div><dt>Forma</dt><dd>${esc(forma)}</dd></div>${apv ? `<div><dt>Vinculado por</dt><dd>${esc(apv.porAdm?.nome || 'ADM')} em ${esc(fmtD(new Date(apv.vinculadoEm)))}</dd></div>` : ''}${quem}</dl></div>
        <div class="ctds"><h4>Linha do tempo</h4><ul class="ctline">${passos.map(([n, d]) => d ? `<li><div>${n}<small>${esc(fmtD(d))}</small></div></li>` : `<li class="fut"><div>${n}</div></li>`).join('')}${ult}</ul></div>`;
    }
    const temLead = !!(p.leadId || dig(p.cnpj).length === 14);
    const acts = p.legado
      ? `${p.legadoPdf ? '<button type="button" class="primary" data-ct="pdfleg">Ver contrato assinado (PDF)</button>' : ''}${temLead ? `<button type="button"${p.legadoPdf ? '' : ' class="primary"'} data-ct="lead">Abrir lead no CRM</button>` : ''}<button type="button" data-ct="prop">Ver nas Propostas</button>`
      : `${aprovei(p) && !window.sgAprovei.temPdf(aprovei(p)) ? '' : `<button type="button" class="primary" data-ct="pdf">${aprovei(p) ? 'Ver contrato assinado (PDF)' : 'Ver contrato aceito (PDF)'}</button>`}<button type="button" data-ct="prop">Ver nas Propostas</button>${t && window.TK_abrirProposta ? '<button type="button" data-ct="task">Card no TASK</button>' : ''}${temLead ? '<button type="button" data-ct="lead">Lead no CRM</button>' : ''}`;
    return `<div class="ctdh"><div class="av" aria-hidden="true">${esc(ini || '?')}</div><div class="ctdhn"><h3>${esc(p.cliente || '(sem nome)')}</h3>${fantasia(p) ? `<p class="ctfan">${esc(fantasia(p))}</p>` : ''}<p>${esc([p.numero, fmtCnpj(p.cnpj), p.cidade].filter(Boolean).join(' · '))}</p>${pill(k)}</div><button type="button" class="x" data-ct="fechar" aria-label="Fechar">✕</button></div>
      ${valores}${blocoRede(p)}${meio}<div class="ctds"><div class="ctacts">${acts}</div><p class="ctmsg" id="ctMsg" aria-live="polite"></p></div>`;
  }

  // Bloco "Rede (base Argo)" no painel do contrato: a Central da rede e quais postos da rede estão (ou não) neste contrato
  const redesLidas = new Map();
  function blocoRede(p) {
    const a = redeDe(p); if (!a) return '';
    if (a.semRede) return `<div class="ctds ctredebox"><h4>Base Argo</h4><p>Cliente sem rede na base do sistema financeiro · cód. ${esc(a.codigos.join(', '))}</p></div>`;
    if (!redesLidas.has(a.redeId)) { redesLidas.set(a.redeId, null); window.sgArgo.rede(a.redeId).then(r => { redesLidas.set(a.redeId, r || false); desenhar(); }); }
    const rd = redesLidas.get(a.redeId);
    const cab = `<div class="ctds ctredebox"><h4>Rede (base Argo)</h4><p><b>${esc(a.rede)}</b>${a.papel ? ' · este CNPJ é ' + esc(a.papel === 'Central' ? 'a Central' : a.papel.replace(/^Central e /, 'a Central e a ')) : ''}</p>`;
    if (!rd) return cab + (rd === false ? '' : '<p class="hint">Lendo a rede…</p>') + '</div>';
    const at = (rd.unidades || []).filter(u => u.ativo), cen = at.find(u => u.unidade === 100), postos = at.filter(u => u.unidade !== 100);
    const doCt = new Set(window.sgArgo.cnpjsDoContrato(p)), dentro = postos.filter(u => doCt.has(u.cnpj)), fora = postos.filter(u => !doCt.has(u.cnpj));
    const po = u => `<div class="agpo"><span class="agun">F${esc(u.unidade)}</span><span class="agpon"><b>${esc(u.fantasia || u.razao || '')}</b><small>${esc([fmtCnpj(u.cnpj), [u.cidade, u.uf].filter(Boolean).join(' - ')].filter(Boolean).join(' · '))}</small></span></div>`;
    return cab + `<div class="agmini"><div><b>${num(postos.length)}</b><small>postos na rede</small></div><div><b>${num(dentro.length)}</b><small>neste contrato</small></div><div><b>${num(fora.length)}</b><small>fora dele</small></div></div>
      ${cen ? `<p class="hint" style="margin-top:8px">Central: ${esc(cen.razao || '')} · ${esc(fmtCnpj(cen.cnpj))} · cód. ${esc(cen.codigo)}${doCt.has(cen.cnpj) ? ' · no contrato' : ''}</p>` : ''}
      ${fora.length ? `<details><summary>Postos da rede fora deste contrato (${num(fora.length)})</summary><div class="agpostos">${fora.map(po).join('')}</div></details>` : ''}</div>`;
  }

  function opcoes(id, todos, lista, val) {
    const s = $(id); if (!s) return;
    s.innerHTML = `<option value="">${todos}</option>` + lista.map(([v, n, ufs]) => `<option value="${esc(v)}"${ufs ? ` data-ufs="${esc(ufs.join(','))}"` : ''}>${esc(n)}</option>`).join('');
    s.value = lista.some(([v]) => v === val) ? val : '';
  }
  function montarFiltros() {
    $('ctRev').hidden = !admin;
    if (admin) { opcoes('ctRev', 'Todas as revendas', Object.entries(revendas).map(([id, r]) => [id, r.nome || id, r.estados || []]).sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')), fRev); if (window.sgSelBandeiras) window.sgSelBandeiras($('ctRev')); } // bandeira + UF de cada revenda (sel-bandeiras.js)
    const vs = new Map(); props.filter(p => !fRev || revDe(p) === fRev).forEach(p => { if (p.owner && !vs.has(p.owner)) vs.set(p.owner, vendDe(p)); });
    $('ctVend').hidden = !(admin || gerente);
    if ($('ctAgr')) { $('ctAgr').closest('label').hidden = !(admin || gerente); $('ctAgr').checked = agrupar; }
    opcoes('ctVend', 'Todos os vendedores', [...vs.entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')), fVend); fVend = $('ctVend').value;
    const ufs = [...new Set(props.map(ufDe).filter(Boolean))].sort();
    opcoes('ctUf', 'Todos os Estados', ufs.map(u => [u, u]), fUf); fUf = $('ctUf').value;
    // Rede: só aparece com a base Argo importada; lista as redes que têm contrato e "Fora da base Argo"
    const sr = $('ctRede');
    if (sr) {
      const rs = new Map(); if (argo()) props.forEach(p => { const a = redeDe(p); if (a && !a.semRede) rs.set(a.redeId, a.rede); });
      sr.hidden = !argo();
      opcoes('ctRede', 'Todas as redes', [...[...rs.entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')), ['-', 'Fora da base Argo']], fRede);
      if (fRede && !rs.has(fRede) && fRede !== '-' && argo()) { const n = window.sgArgo.nomeRede(fRede); sr.insertAdjacentHTML('beforeend', `<option value="${esc(fRede)}">${esc(n)}</option>`); sr.value = fRede; }
      else fRede = sr.value;
    }
    $('ctImp').value = fImp;
  }

  function desenhar() {
    const v = $('viewCt'); if (!v || v.hidden) return;
    $('ctPer').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.per === fPer)));
    $('ctOrig').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.orig === fOrig)));
    $('ctSub').textContent = `${admin ? (fRev ? nomeRev(fRev) : 'Todas as revendas') : gerente ? 'Equipe ' + nomeRev(perfil?.revenda) : 'Seus contratos'} · contratos aceitos, do Shotgun e do sistema antigo`;
    if (falha) { $('ctKpis').innerHTML = ''; $('ctLista').innerHTML = `<p class="finvazio">Não foi possível carregar os contratos (${esc(falha)}).</p>`; $('ctDet').hidden = true; return; }
    if (!carregado) { $('ctKpis').innerHTML = ''; $('ctLista').innerHTML = '<p class="finvazio">Carregando os contratos…</p>'; return; }
    const b = base(), lista = filtrados(b), mostra = lista.slice(0, limite);
    kpis(b, lista);
    const tot = lista.reduce((s, p) => s + nr(p.totMen), 0);
    const agr = agrupar && (admin || gerente) && !fVend;
    if ($('ctAgr')) { $('ctAgr').disabled = !!fVend; $('ctAgr').closest('label').title = fVend ? 'Com um vendedor escolhido no filtro, a lista já é de um vendedor só' : 'Mostra os contratos em blocos, um por vendedor, com o total de cada um'; }
    const cab = '<thead><tr><th>Contrato</th><th>Cliente</th><th>Vendedor</th><th>Aceite</th><th class="r">Mensal</th><th class="r">Licenças</th><th>Implantação</th></tr></thead>';
    if (lista.length && agr) {
      // Um bloco por vendedor, do que mais soma em mensalidade para o que menos soma
      const gm = new Map();
      lista.forEach(p => { const k = p.owner || 'n:' + vendDe(p); if (!gm.has(k)) gm.set(k, { k, nome: vendDe(p), rev: nomeRev(revDe(p)), l: [], men: 0, lic: 0 }); const g = gm.get(k); g.l.push(p); g.men += nr(p.totMen); g.lic += nr(p.totLic); });
      const gs = [...gm.values()].sort((a, b) => b.men - a.men || a.nome.localeCompare(b.nome, 'pt-BR'));
      const pct = g => tot ? Math.round(g.men / tot * 1000) / 10 : 0;
      const resumo = g => `${num(g.l.length)} contrato${g.l.length === 1 ? '' : 's'} · ticket ${brl0(g.men / g.l.length)}/mês`;
      const tab = gs.map(g => { const ab = abertos.has(g.k) || g.l.some(p => p.id === sel);
        return `<tbody class="ctgrp${ab ? ' ab' : ''}"><tr class="ctgh" data-ctg="${esc(g.k)}" tabindex="0" aria-expanded="${ab}"><td colspan="3"><span class="ctgn"><span class="ctgseta" aria-hidden="true"></span><span class="ctgav" aria-hidden="true">${esc(iniciais(g.nome))}</span><span><b>${esc(g.nome)}</b><small>${esc(g.rev)} · ${resumo(g)}</small></span></span></td><td class="r ctval">${brl(g.men)}<small>/mês</small></td><td class="r ctval">${g.lic ? brl(g.lic) : '<small>—</small>'}</td><td><span class="ctgpct" title="Parte da receita mensal da lista"><i style="width:${Math.min(100, pct(g))}%"></i></span><small class="ctgpctn">${String(pct(g)).replace('.', ',')}%</small></td></tr>${ab ? g.l.map(linha).join('') : ''}</tbody>`; }).join('');
      const cards = gs.map(g => { const ab = abertos.has(g.k) || g.l.some(p => p.id === sel);
        return `<div class="ctgc${ab ? ' ab' : ''}"><button type="button" class="ctgch" data-ctg="${esc(g.k)}" aria-expanded="${ab}"><span class="ctgav" aria-hidden="true">${esc(iniciais(g.nome))}</span><span class="ctgcn"><b>${esc(g.nome)}</b><small>${num(g.l.length)} contrato${g.l.length === 1 ? '' : 's'} · ${String(pct(g)).replace('.', ',')}% do total</small></span><span class="ctval">${brl0(g.men)}<small>/mês</small></span><span class="ctgseta" aria-hidden="true"></span></button>${ab ? g.l.map(card).join('') : ''}</div>`; }).join('');
      $('ctLista').innerHTML = `<div class="cttab ctagr"><table>${cab}${tab}</table></div><div class="ctcards ctagr">${cards}</div>
        <div class="ctrod"><span><b>${num(gs.length)}</b> vendedor${gs.length === 1 ? '' : 'es'} · <b>${num(lista.length)}</b> contratos · toque no vendedor para abrir os contratos dele</span><span>Total mensal: <b>${brl(tot)}</b></span></div>`;
    } else
    $('ctLista').innerHTML = !lista.length ? `<p class="finvazio">${props.length ? 'Nenhum contrato com estes filtros.' : 'Nenhum contrato aceito ainda.'}</p>`
      : `<div class="cttab"><table>${cab}<tbody>${mostra.map(linha).join('')}</tbody></table></div>
        <div class="ctcards">${mostra.map(card).join('')}</div>
        <div class="ctrod"><span>Mostrando ${num(mostra.length)} de <b>${num(lista.length)}</b> contratos${lista.length > mostra.length ? ' <button type="button" class="lnk" data-ct="mais">Mostrar mais</button>' : ''}</span><span>Total mensal: <b>${brl(tot)}</b></span></div>`;
    const p = sel && props.find(x => x.id === sel);
    const det = $('ctDet');
    if (p) { det.innerHTML = detalhe(p); det.hidden = false; } else { sel = ''; det.hidden = true; det.innerHTML = ''; }
    $('ctLay').classList.toggle('com', !!p);
    v.classList.toggle('ctdetaberto', !!p);
  }

  /* ---------- Carga ---------- */
  function parar() { unsubs.forEach(u => { try { u(); } catch (e) {} }); unsubs = []; }
  function aplicar(lista) {
    props = lista.filter(p => p.ctAceitoEm && !p.removido && !p.excluida && p.status !== 'substituida'); // substituída: inclui o contrato antigo vinculado a uma proposta (aprovei.js)
    carregado = true; falha = ''; montarFiltros(); desenhar();
  }
  function erro(e) { carregando = false; falha = e && e.code || 'erro'; desenhar(); }
  async function carregarTasks() {
    if (!comTask) return;
    try {
      const qs = await F.getDocs(F.collection(db, 'tasks'));
      const m = new Map();
      qs.forEach(d => { const t = { id: d.id, ...d.data() }; if (t.removido) return; [t.propostaId, t.propostaVinc, d.id].filter(Boolean).forEach(k => { if (!m.has(k)) m.set(k, t); }); });
      tasks = m; desenhar();
    } catch (e) { /* sem acesso ao TASK: fica pela marca do Pré TASK */ }
  }
  async function carregar() {
    if (carregado || carregando || !F || !perfil) return;
    carregando = true; parar(); falha = '';
    const col = F.collection(db, 'propostas');
    try {
      if (admin) {
        const [us, rs] = await Promise.all([F.getDocs(F.collection(db, 'usuarios')), F.getDocs(F.collection(db, 'revendas')).catch(() => null)]);
        us.forEach(d => { const u = d.data(); usuarios[d.id] = { nome: u.nome || u.email || '', revenda: u.revenda || '' }; });
        if (rs) rs.forEach(d => { revendas[d.id] = { nome: d.data().nome || '', estados: Array.isArray(d.data().estados) ? d.data().estados : [] }; });
        unsubs.push(F.onSnapshot(F.query(col, F.where('ctAceitoEm', '>=', new Date(2000, 0, 1))), qs => aplicar(qs.docs.map(d => ({ id: d.id, ...d.data() }))), erro));
      } else if (gerente) {
        usuarios[perfil.uid] = { nome: perfil.nome || perfil.email || '', revenda: perfil.revenda || '' };
        try { const s = await F.getDoc(F.doc(db, 'revendas', perfil.revenda)); if (s.exists()) revendas[perfil.revenda] = { nome: s.data().nome || '' }; } catch (e) {}
        const qs = await F.getDocs(F.query(F.collection(db, 'usuarios'), F.where('revenda', '==', perfil.revenda)));
        qs.forEach(d => { if (!d.data().excluido) usuarios[d.id] = { nome: d.data().nome || d.data().email || '', revenda: perfil.revenda }; });
        const uids = Object.keys(usuarios), partes = {};
        for (let i = 0; i < uids.length; i += 30) {
          const k = i;
          unsubs.push(F.onSnapshot(F.query(col, F.where('owner', 'in', uids.slice(i, i + 30))), s => { partes[k] = s.docs.map(d => ({ id: d.id, ...d.data() })); aplicar(Object.values(partes).flat()); }, erro));
        }
      } else {
        usuarios[perfil.uid] = { nome: perfil.nome || perfil.email || '', revenda: perfil.revenda || '' };
        if (perfil.revenda) try { const s = await F.getDoc(F.doc(db, 'revendas', perfil.revenda)); if (s.exists()) revendas[perfil.revenda] = { nome: s.data().nome || '' }; } catch (e) {}
        unsubs.push(F.onSnapshot(F.query(col, F.where('owner', '==', perfil.uid)), s => aplicar(s.docs.map(d => ({ id: d.id, ...d.data() }))), erro));
      }
      carregarTasks();
    } catch (e) { erro(e); }
    carregando = false;
  }

  /* ---------- Exportar ---------- */
  async function exportar() {
    const lista = filtrados(base()); if (!lista.length) return;
    try {
      const P = window.Planilha || await new Promise((ok, err) => { const s = document.createElement('script'); s.src = 'lib/planilha.js'; s.onload = () => ok(window.Planilha); s.onerror = err; document.head.appendChild(s); });
      const blob = P.gerar([{ nome: 'Contratos', colunas: [{ titulo: 'Contrato', largura: 14 }, { titulo: 'Origem', largura: 14 }, { titulo: 'Cliente', largura: 40 }, { titulo: 'Nome fantasia', largura: 28 }, { titulo: 'CNPJ', largura: 20 }, { titulo: 'Cidade', largura: 26 }, { titulo: 'UF', largura: 6 }, { titulo: 'Vendedor', largura: 24 }, { titulo: 'Revenda', largura: 24 }, { titulo: 'Aceite', largura: 12 }, { titulo: 'Aceito por', largura: 28 }, { titulo: 'Mensal (R$)', largura: 14 }, { titulo: 'Licenças (R$)', largura: 14 }, { titulo: 'Implantação', largura: 20 }, { titulo: 'Rede Argo', largura: 28 }],
        linhas: lista.map(p => [p.numero || '', p.legado ? 'Sistema antigo' : 'Shotgun', p.cliente || '', fantasia(p), fmtCnpj(p.cnpj), p.cidade || '', ufDe(p), vendDe(p), nomeRev(revDe(p)), fmtD(aceiteEm(p)), p.legado ? '' : [p.ctAceitoNome, p.ctAceitoCargo].filter(Boolean).join(' - '), nr(p.totMen), nr(p.totLic), IMP[impDe(p)][1], (a => a ? (a.semRede ? 'Sem rede' : a.rede) : '')(redeDe(p))]) }]);
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `Contratos Shotgun ${new Date().toISOString().slice(0, 10)}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch (e) { alertaMsg('Não foi possível gerar a planilha.'); }
  }
  function alertaMsg(t) { const m = $('ctMsg'); if (m) m.textContent = t; }

  /* ---------- Interação ---------- */
  async function acao(a, p, bt) {
    if (a === 'fechar') { sel = ''; desenhar(); return; }
    if (!p) return;
    if (a === 'prop') { window.dispatchEvent(new CustomEvent('shotgun-abrir-proposta', { detail: { id: p.id } })); return; }
    if (a === 'task') { window.TK_abrirProposta && window.TK_abrirProposta(p.id); $('tabTask')?.click(); return; }
    if (a === 'lead') {
      let id = p.leadId; const achou = id && window.crmAbrirLead;
      $('tabCrm')?.click();
      setTimeout(() => {
        if (!window.crmAbrirLead) return;
        const outros = window.crmLeadsDoCnpj ? window.crmLeadsDoCnpj(p.cnpj) : [];
        if (achou) window.crmAbrirLead(id);
        if (!document.getElementById('crmDlg')?.open && outros[0]) window.crmAbrirLead(outros[0].id);
      }, 50);
      return;
    }
    if (a === 'pdfleg') { // PDF assinado no sistema antigo: guardado em pedaços (arquivo/legado + arquivo/legado-000…)
      if (!F || !db) return;
      const janela = window.open('', '_blank'); bt.disabled = true; alertaMsg('Abrindo o contrato…');
      try {
        const m = await F.getDoc(F.doc(db, 'propostas', p.id, 'arquivo', 'legado'));
        if (!m.exists()) throw new Error('PDF não encontrado');
        const info = m.data(), n = Number(info.partes) || 0;
        const partes = await Promise.all(Array.from({ length: n }, (_, i) => F.getDoc(F.doc(db, 'propostas', p.id, 'arquivo', 'legado-' + String(i).padStart(3, '0')))));
        const b64 = partes.map(s => (s.exists() && s.data().d) || '').join('');
        const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([u8], { type: 'application/pdf' }));
        if (janela && !janela.closed) janela.location.href = url; else window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 120000); alertaMsg('');
      } catch (e) { if (janela) janela.close(); alertaMsg('Não foi possível abrir o contrato (' + (e.code || e.message) + ').'); }
      finally { bt.disabled = false; }
      return;
    }
    if (a === 'pdf') {
      if (!window.sgContratoPdf) { alertaMsg('Atualize o app para abrir o contrato por aqui.'); return; }
      bt.disabled = true; alertaMsg('Abrindo o contrato…');
      try { await window.sgContratoPdf(p); alertaMsg(''); } catch (e) { alertaMsg('Não foi possível abrir o contrato (' + (e.code || e.message) + ').'); }
      finally { bt.disabled = false; }
    }
  }
  function ligar() {
    const v = $('viewCt'); if (v.dataset.ok) return; v.dataset.ok = '1';
    $('ctPer').innerHTML = PERIODOS.map(p => `<button type="button" data-per="${p.id}" aria-pressed="false">${p.nome}</button>`).join('');
    $('ctOrig').innerHTML = ORIGENS.map(p => `<button type="button" data-orig="${p.id}" aria-pressed="false">${p.nome}</button>`).join('');
    $('ctPer').addEventListener('click', e => { const b = e.target.closest('button[data-per]'); if (b) { fPer = b.dataset.per; limite = POR_PAGINA; desenhar(); } });
    $('ctOrig').addEventListener('click', e => { const b = e.target.closest('button[data-orig]'); if (b) { fOrig = b.dataset.orig; limite = POR_PAGINA; desenhar(); } });
    $('ctRev').addEventListener('change', e => { fRev = e.target.value; fVend = ''; limite = POR_PAGINA; montarFiltros(); desenhar(); });
    $('ctVend').addEventListener('change', e => { fVend = e.target.value; limite = POR_PAGINA; desenhar(); });
    $('ctUf').addEventListener('change', e => { fUf = e.target.value; limite = POR_PAGINA; desenhar(); });
    if ($('ctRede')) $('ctRede').addEventListener('change', e => { fRede = e.target.value; limite = POR_PAGINA; desenhar(); });
    $('ctImp').addEventListener('change', e => { fImp = e.target.value; limite = POR_PAGINA; desenhar(); });
    let tm = null; $('ctBusca').addEventListener('input', e => { clearTimeout(tm); tm = setTimeout(() => { fBusca = e.target.value; limite = POR_PAGINA; desenhar(); }, 200); });
    $('ctExp').addEventListener('click', exportar);
    $('ctKpis').addEventListener('click', e => {
      const b = e.target.closest('[data-kpi]'); if (!b) return;
      if (b.dataset.kpi === 'mes') { fPer = fPer === 'mes' ? '' : 'mes'; fImp = ''; } else { fImp = fImp === 'impl' ? '' : 'impl'; fPer = ''; }
      limite = POR_PAGINA; $('ctImp').value = fImp === 'impl' ? 'impl' : fImp; desenhar();
    });
    const abrir = id => { sel = sel === id ? '' : id; desenhar(); if (sel && matchMedia('(max-width: 640px)').matches) setTimeout(() => $('ctDet').scrollIntoView({ block: 'start', behavior: 'smooth' }), 0); };
    $('ctLista').addEventListener('click', e => {
      if (e.target.closest('[data-ct="mais"]')) { limite += POR_PAGINA; desenhar(); return; }
      const g = e.target.closest('[data-ctg]'); if (g) { const k = g.dataset.ctg; if (abertos.has(k)) { abertos.delete(k); if (sel && props.some(p => p.id === sel && (p.owner || 'n:' + vendDe(p)) === k)) sel = ''; } else abertos.add(k); desenhar(); return; }
      const r = e.target.closest('[data-id]'); if (r) abrir(r.dataset.id);
    });
    if ($('ctAgr')) $('ctAgr').addEventListener('change', e => { agrupar = e.target.checked; desenhar(); });
    $('ctLista').addEventListener('keydown', e => { if (e.key !== 'Enter') return; const g = e.target.closest('tr[data-ctg]'); if (g) { g.click(); return; } const r = e.target.closest('tr[data-id]'); if (r) abrir(r.dataset.id); });
    $('ctDet').addEventListener('click', e => { const b = e.target.closest('[data-ct]'); if (b) acao(b.dataset.ct, props.find(x => x.id === sel), b); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && sel && !$('viewCt').hidden && !document.querySelector('dialog[open]')) { sel = ''; desenhar(); } });
  }

  window.addEventListener('shotgun-crm', e => {
    ({ F, db, perfil, admin } = e.detail || {}); admin = !!admin;
    { const ps = Array.isArray(perfil?.papeis) ? perfil.papeis : [perfil?.papel]; soLer = !admin && ps.includes('fin'); admin = admin || soLer; } // Financeiro Argo (1.12.21.003): vê todas as revendas, só leitura
    gerente = !admin && document.body.classList.contains('is-gerente') && !!perfil?.revenda;
    comTask = (admin && !soLer) || document.body.classList.contains('tem-task') || document.body.classList.contains('is-task');
    parar(); carregado = carregando = false; props = []; usuarios = {}; revendas = {}; tasks = new Map(); fRev = fVend = fUf = fImp = fOrig = fBusca = fRede = ''; fPer = 'mes'; agrupar = true; abertos = new Set(); sel = ''; limite = POR_PAGINA; falha = '';
    ligar(); if (!$('viewCt').hidden) carregar();
  });
  // Índice da base Argo chegou (ou mudou): mostra a rede nos contratos e o filtro de rede
  window.addEventListener('sg-argo-indice', () => { redesLidas.clear(); if (carregado && $('viewCt')) { montarFiltros(); desenhar(); } });
  // Clientes Argo › Ver contratos da rede
  window.sgCtFiltrarRede = id => { fRede = id || ''; fRev = fVend = fUf = fImp = fOrig = fPer = ''; fBusca = ''; if ($('ctBusca')) $('ctBusca').value = ''; sel = ''; limite = POR_PAGINA; if (carregado) montarFiltros(); desenhar(); };
  // Buscar CNPJ (tela Hoje): abre Contratos com o contrato aberto no painel, sem filtros (todo o período)
  window.sgCtAbrir = id => { fRede = fRev = fVend = fUf = fImp = fOrig = fPer = ''; fBusca = ''; if ($('ctBusca')) $('ctBusca').value = ''; sel = id || ''; limite = POR_PAGINA; const t = $('tabCt'); if (t) t.click(); if (carregado) { montarFiltros(); desenhar(); } };
  window.addEventListener('argo-sair', () => { parar(); F = db = perfil = null; props = []; usuarios = {}; revendas = {}; tasks = new Map(); carregado = carregando = false; sel = ''; });
  document.addEventListener('click', e => { if (e.target.closest('#tabCt')) setTimeout(() => { ligar(); carregar(); desenhar(); }); });
  document.addEventListener('DOMContentLoaded', ligar);
  new MutationObserver(() => desenhar()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // Prévia com dados de exemplo (capturas e testes, sem Firebase): window.sgContratosDemo({ props, usuarios, revendas, tasks, admin, gerente, hoje, sel })
  window.sgContratosDemo = o => {
    ligar(); perfil = o.perfil || { uid: 'demo', nome: 'Demo' }; admin = o.admin !== false; gerente = !!o.gerente; F = null;
    usuarios = o.usuarios || {}; revendas = o.revendas || {}; tasks = new Map(Object.entries(o.tasks || {}));
    if (o.hoje) agora = () => new Date(o.hoje);
    sel = o.sel || ''; fOrig = o.orig || ''; if ('agrupar' in o) agrupar = !!o.agrupar; if (o.abertos) abertos = new Set(o.abertos); aplicar(o.props || []);
  };
})();
