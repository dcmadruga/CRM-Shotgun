// Administração › Log do sistema (só ADM). Lê a coleção logs (gravada pelo log.js) e mostra os eventos do período,
// com resumo, filtros, detalhe de cada evento (trilha de ações antes de um erro ou fechamento) e exportação em Excel.
// Lê só quando a tela abre ou em Recarregar (sem escuta contínua, para não gastar leituras). Filtros de tipo, usuário e busca
// são feitos no aparelho, sobre o que veio do período (até 1.000 eventos), para não precisar de índices compostos.
// Limpar logs apaga de vez só os eventos que os filtros mostram (período, usuário, tipo e busca), com confirmação; as regras só deixam o ADM apagar.
(function () {
  const $ = id => document.getElementById(id);
  if (!$('viewLog')) return;
  let F = null, db = null, admin = false;
  let todos = [], carregado = false, carregando = false, selId = '';
  const filtro = { tipo: '', dias: 1, uid: '', busca: '' };
  const LIMITE = 1000;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const TIPOS = { fechamento: 'Fechamento', erro: 'Erro', atualizacao: 'Atualização', sessao: 'Sessão', acao: 'Ação' };
  const quando = e => (e.quando && e.quando.toDate ? e.quando.toDate() : e.em && e.em.toDate ? e.em.toDate() : new Date(0));
  const hora = d => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const dataHora = d => { const hoje = new Date(); const mesmo = d.toDateString() === hoje.toDateString(); return mesmo ? 'hoje ' + hora(d) : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + hora(d); };
  const rotTipo = e => e.tipo === 'fechamento' ? (e.det && e.det.naTela ? 'Fechou na tela' : e.det && e.det.descartada ? 'Aba descartada' : 'Fechou em 2º plano') : TIPOS[e.tipo] || e.tipo;
  const clsTipo = e => e.tipo === 'fechamento' ? (e.det && e.det.naTela ? 'fech' : 'fech2') : e.tipo;
  const msg = (t, erro) => { const el = $('logMsg'); el.textContent = t || ''; el.classList.toggle('erro', !!erro); };

  const naAba = () => !$('viewLog').hidden && !$('logPainelEventos').hidden; // Manutenção do app: só lê o log com a aba Log de eventos aberta
  window.addEventListener('argo-perfil', e => { ({ F, db, admin } = e.detail); carregado = false; todos = []; if (naAba()) carregar(); });
  window.addEventListener('argo-sair', () => { F = null; db = null; admin = false; carregado = false; todos = []; selId = ''; desenhar(); });
  $('tabLog').addEventListener('click', () => setTimeout(() => { if (!carregado && naAba()) carregar(); }, 0));
  window.addEventListener('sg-log-aba', e => { if (e.detail === 'eventos' && !carregado) carregar(); });
  $('logRecarregar').addEventListener('click', () => carregar());
  $('logPeriodo').addEventListener('change', e => { filtro.dias = +e.target.value; carregar(); });
  $('logUsuario').addEventListener('change', e => { filtro.uid = e.target.value; desenhar(); });
  $('logBusca').addEventListener('input', e => { filtro.busca = norm(e.target.value); desenhar(); });
  $('logChips').addEventListener('click', e => { const b = e.target.closest('button[data-t]'); if (!b) return; filtro.tipo = b.dataset.t; desenhar(); });
  $('logLista').addEventListener('click', e => { const r = e.target.closest('[data-id]'); if (!r) return; selId = r.dataset.id; desenhar(); if (matchMedia('(max-width: 980px)').matches) $('logDet').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('logBaixar').addEventListener('click', baixar);
  $('logLimpar').addEventListener('click', abrirLimpar);

  async function carregar() {
    if (!F || !db || !admin || carregando) return;
    carregando = true; msg('Carregando o log…'); $('logLista').innerHTML = '';
    try {
      const q = F.query(F.collection(db, 'logs'), F.where('em', '>=', F.Timestamp.fromDate(inicioPeriodo())), F.orderBy('em', 'desc'), F.limit(LIMITE));
      const s = await F.getDocs(q);
      todos = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => quando(b) - quando(a));
      carregado = true;
      msg(todos.length >= LIMITE ? `Mostrando os ${LIMITE} eventos mais recentes do período. Escolha um período menor para ver o resto.` : '');
    } catch (e) {
      console.warn('[Shotgun] log', e);
      msg(e.code === 'permission-denied' ? 'O Firestore não deixou ler o log. As regras novas são publicadas sozinhas depois do merge; se acabou de publicar, espere um minuto e toque em Recarregar.' : 'Não foi possível carregar o log (' + (e.code || e.message || 'erro') + ').', true);
    } finally { carregando = false; desenhar(); }
  }

  function inicioPeriodo() { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (filtro.dias - 1)); return d; }
  const doUsuario = e => !filtro.uid || e.uid === filtro.uid;
  const daBusca = e => !filtro.busca || norm([e.acao, e.nome, e.tela, e.aparelho, e.versao, e.det && e.det.caminho].join(' ')).includes(filtro.busca);
  const doTipo = e => !filtro.tipo || (filtro.tipo === 'fechamento' ? e.tipo === 'fechamento' : e.tipo === filtro.tipo);

  function desenhar() {
    const base = todos.filter(e => doUsuario(e) && daBusca(e));
    const lista = base.filter(doTipo);
    // Resumo
    const fech = base.filter(e => e.tipo === 'fechamento'), naTela = fech.filter(e => e.det && e.det.naTela);
    const erros = base.filter(e => e.tipo === 'erro'), nErros = erros.reduce((s, e) => s + (e.n || 1), 0);
    const atual = base.filter(e => e.tipo === 'atualizacao'), acoes = base.filter(e => e.tipo === 'acao');
    const pessoas = new Set(base.map(e => e.uid)).size;
    const topErro = (() => { const c = {}; erros.forEach(e => { const k = e.acao; c[k] = (c[k] || 0) + (e.n || 1); }); const m = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return m && m[1] > 1 ? `${m[1]}× o mesmo erro` : ''; })();
    const topFech = (() => { const c = {}; fech.forEach(e => { c[e.nome] = (c[e.nome] || 0) + 1; }); const m = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return m && m[1] > 1 ? `${m[1]} de ${esc(m[0])}` : ''; })();
    $('logResumo').innerHTML = [
      ['fech', 'Fechamentos inesperados', fech.length, naTela.length ? `${naTela.length} com a tela aberta` + (topFech ? ' · ' + topFech : '') : fech.length ? 'todos em segundo plano' : 'nenhum no período'],
      ['erro', 'Erros do app', nErros, topErro || (nErros ? `${erros.length} tipo(s) de erro` : 'nenhum no período')],
      ['', 'Atualizações do app', atual.length, atual.length ? 'versões novas e recargas' : 'nenhuma no período'],
      ['', 'Ações dos usuários', acoes.reduce((s, e) => s + (e.n || 1), 0), `${pessoas} usuário(s) no período`]
    ].map(([c, t, n, s]) => `<div class="logkpi ${c}"><small>${t}</small><b>${n}</b><span>${s}</span></div>`).join('');
    // Chips com contagem
    const cont = t => base.filter(e => !t || e.tipo === t).length;
    $('logChips').innerHTML = [['', 'Tudo'], ['fechamento', 'Fechamentos'], ['erro', 'Erros'], ['atualizacao', 'Atualizações'], ['sessao', 'Sessão'], ['acao', 'Ações']]
      .map(([t, n]) => `<button type="button" class="logchip${filtro.tipo === t ? ' on' : ''}" data-t="${t}" aria-pressed="${filtro.tipo === t}">${n} <span>${cont(t)}</span></button>`).join('');
    // Usuários do período
    const us = [...new Map(todos.map(e => [e.uid, e.nome || e.uid])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'pt-BR'));
    $('logUsuario').innerHTML = '<option value="">Todos</option>' + us.map(([u, n]) => `<option value="${esc(u)}"${u === filtro.uid ? ' selected' : ''}>${esc(n)}</option>`).join('');
    // Lista
    $('logCount').textContent = carregado ? `${lista.length} evento(s)` : '';
    $('logLimpar').disabled = !admin || !carregado || !lista.length || limpando;
    $('logLista').innerHTML = !carregado ? '' : lista.length ? lista.slice(0, 600).map(e => {
      const d = quando(e);
      return `<button type="button" class="logrow${e.id === selId ? ' on' : ''}" data-id="${esc(e.id)}">
        <span class="loghora">${esc(dataHora(d))}</span>
        <span class="logquem"><b>${esc(e.nome || 'Sem login')}</b><small>${esc(e.aparelho || '')}</small></span>
        <span class="logtipo"><i class="logpill ${clsTipo(e)}">${esc(rotTipo(e))}</i></span>
        <span class="logtxt">${esc(e.acao)}${(e.n || 1) > 1 ? ` <i class="logn">${e.n}×</i>` : ''}<small>${esc(e.tela || '')}</small></span>
        <span class="logver">${esc(e.versao || '')}</span></button>`;
    }).join('') + (lista.length > 600 ? '<p class="hint logvazio">Mostrando os 600 primeiros. Use os filtros para achar o resto.</p>' : '')
      : '<p class="hint logvazio">Nenhum evento com esses filtros.</p>';
    detalhe(lista.find(e => e.id === selId) || null);
  }

  function detalhe(e) {
    const box = $('logDet');
    if (!e) { box.innerHTML = '<p class="hint">Toque num evento para ver os detalhes. Nos erros e fechamentos aparecem as últimas ações da pessoa antes do problema.</p>'; return; }
    const d = e.det || {}, linhas = [];
    const add = (k, v) => { if (v !== undefined && v !== null && v !== '') linhas.push(`<dt>${k}</dt><dd>${v}</dd>`); };
    add('Quem', esc(e.nome || 'Sem login'));
    add('Quando', esc(quando(e).toLocaleString('pt-BR')));
    add('Aparelho', esc([e.aparelho, d.navegador].filter(Boolean).join(' · ')));
    add('Versão', esc(e.versao));
    add('Tela', esc(e.tela));
    if ((e.n || 1) > 1) add('Repetições', `<b class="lognum">${e.n}</b>`);
    if (d.mem) add('Memória do app', `<b class="lognum">${d.mem.usadaMB} MB</b> de ${d.mem.limiteMB} MB` + (d.mem.usadaMB / d.mem.limiteMB > 0.7 ? ' <span class="logalto">perto do limite</span>' : ''));
    if (d.ramGB) add('Memória do aparelho', `${String(d.ramGB).replace('.', ',')} GB ou mais`);
    if (e.tipo === 'fechamento') {
      add('Ficou aberto', `<b class="lognum">${d.abertoMin ?? '?'}</b> min`);
      add('Reabriu', `${d.reabriuMin ?? '?'} min depois`);
      add('Internet', d.online === false ? 'Sem internet' : 'Conectada');
    }
    if (d.caminho) add('Documento', `<code>${esc(d.caminho)}</code>`);
    if (d.campos && d.campos.length) add('Campos', esc(d.campos.join(', ')));
    if (d.codigo) add('Código', `<code>${esc(d.codigo)}</code>`);
    if (d.arquivo) add('Arquivo', `<code>${esc(d.arquivo)}${d.linha ? ':' + d.linha : ''}</code>`);
    if (d.motivo && e.tipo === 'sessao') add('Motivo', esc(d.motivo));
    if (d.antes) add('Antes', esc(d.antes));
    const pista = e.tipo !== 'fechamento' ? '' : d.descartada ? 'O navegador tirou a aba da memória (economia de memória) e ela recarregou quando a pessoa voltou.'
      : d.naTela ? (d.reabriuMin > 30 && !(/Celular|iPhone|iPad/.test(e.aparelho || '')) ? 'O app estava na tela e parou de dar sinal. Como só reabriu bem depois, pode ter sido o computador desligado ou o navegador fechado à força.' : 'O app estava na tela e parou de dar sinal sem passar pela saída normal. É o que acontece quando o navegador ou o celular derruba o app (por exemplo, por falta de memória).')
      : 'O app estava em segundo plano. Normalmente é o celular liberando memória ou a pessoa fechando o app pela lista de apps abertos.';
    const trilha = Array.isArray(d.trilha) && d.trilha.length ? `<h4>Últimas ações antes</h4><ol class="logtrilha">${d.trilha.map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : '';
    const pilha = d.pilha ? `<details class="logpilha"><summary>Detalhe técnico do erro</summary><pre>${esc(d.pilha)}</pre></details>` : '';
    box.innerHTML = `<div class="logdethead"><i class="logpill ${clsTipo(e)}">${esc(rotTipo(e))}</i></div>
      <h3>${esc(e.acao)}</h3>${pista ? `<p class="logpista">${esc(pista)}</p>` : ''}<dl>${linhas.join('')}</dl>${trilha}${pilha}`;
  }

  async function baixar() {
    const lista = todos.filter(e => doUsuario(e) && daBusca(e) && doTipo(e));
    if (!lista.length) { msg('Nada para baixar com esses filtros.'); return; }
    try {
      const P = window.Planilha || await new Promise((ok, err) => { const sc = document.createElement('script'); sc.src = 'lib/planilha.js'; sc.onload = () => ok(window.Planilha); sc.onerror = err; document.head.appendChild(sc); });
      const linhas = lista.map(e => { const d = e.det || {}; return [quando(e).toLocaleString('pt-BR'), e.nome || '', rotTipo(e), e.acao || '', e.n || 1, e.tela || '', e.aparelho || '', e.versao || '', d.caminho || d.arquivo || '', d.mem ? d.mem.usadaMB + ' MB' : '', Array.isArray(d.trilha) ? d.trilha.join(' | ') : '']; });
      const blob = P.gerar([{ nome: 'Log', filtro: true, colunas: [['Quando', 18], ['Usuário', 22], ['Tipo', 16], ['Evento', 60], ['Vezes', 7], ['Tela', 24], ['Aparelho', 22], ['Versão', 12], ['Documento / arquivo', 32], ['Memória', 10], ['Últimas ações', 80]].map(([titulo, largura]) => ({ titulo, largura })), linhas }]);
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `log-shotgun-${new Date().toISOString().slice(0, 10)}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) { msg('Não foi possível gerar a planilha.', true); }
  }
  /* ---------- Limpar logs: apaga de vez os eventos que os filtros mostram ---------- */
  const dlgL = $('logLimparDlg');
  let limpando = false;
  const PERIODOS = { 1: 'Hoje', 2: 'Ontem e hoje', 7: '7 dias', 30: '30 dias', 90: '90 dias' };
  const CHIPS = { '': 'Tudo', fechamento: 'Fechamentos', erro: 'Erros', atualizacao: 'Atualizações', sessao: 'Sessão', acao: 'Ações' };
  const vale = e => doUsuario(e) && daBusca(e) && doTipo(e);
  const plural = (n, s, p) => n === 1 ? s : p;
  const nomeUsuario = () => filtro.uid ? ((todos.find(e => e.uid === filtro.uid) || {}).nome || filtro.uid) : 'Todos';
  const descFiltro = () => [PERIODOS[filtro.dias] || filtro.dias + ' dias', 'usuário ' + nomeUsuario(), CHIPS[filtro.tipo] || filtro.tipo, filtro.busca ? 'busca "' + $('logBusca').value.trim() + '"' : ''].filter(Boolean).join(' · ');
  const limparMsg = t => { $('logLimparMsg').textContent = t || ''; };

  function abrirLimpar() {
    if (!admin || limpando || !todos.some(vale)) return;
    $('logLimparConf').value = ''; $('logLimparConf').disabled = false; $('logLimparOk').disabled = true; $('logLimparCancelar').disabled = false; limparMsg('');
    resumoLimpar();
    if (dlgL.showModal) dlgL.showModal(); else dlgL.setAttribute('open', '');
    setTimeout(() => $('logLimparConf').focus(), 50);
  }
  function resumoLimpar() {
    const l = todos.filter(vale), n = l.length, mais = todos.length >= LIMITE;
    $('logLimparResumo').innerHTML = `Você vai apagar <b>${mais ? 'pelo menos ' : ''}${n} ${plural(n, 'evento', 'eventos')}</b> do log: só ${plural(n, 'o que aparece', 'os que aparecem')} com os filtros abaixo. Não dá para desfazer.`
      + (mais ? ' O período tem mais de 1.000 eventos, então o app procura e apaga também os que não couberam na tela.' : '');
    const porTipo = {}; l.forEach(e => { porTipo[e.tipo] = (porTipo[e.tipo] || 0) + 1; });
    const linhas = [['Período', PERIODOS[filtro.dias] || filtro.dias + ' dias'], ['Usuário', nomeUsuario()], ['Tipo', CHIPS[filtro.tipo] || filtro.tipo]];
    if (filtro.busca) linhas.push(['Busca', $('logBusca').value.trim()]);
    Object.keys(CHIPS).filter(t => t && porTipo[t]).forEach(t => linhas.push([CHIPS[t], porTipo[t]]));
    $('logLimparLista').innerHTML = linhas.map(([k, v]) => `<li class="logl"><span>${esc(k)}</span><b>${esc(v)}</b></li>`).join('');
  }
  $('logLimparConf').addEventListener('input', () => { $('logLimparOk').disabled = limpando || $('logLimparConf').value.trim().toUpperCase() !== 'LIMPAR'; });
  const fecharLimpar = () => { if (limpando) return; if (dlgL.close) dlgL.close(); else dlgL.removeAttribute('open'); };
  $('logLimparFechar').addEventListener('click', fecharLimpar);
  $('logLimparCancelar').addEventListener('click', fecharLimpar);
  dlgL.addEventListener('cancel', e => { if (limpando) e.preventDefault(); });

  // Apaga em lotes de 400 (o Firestore aceita até 500 gravações por lote). A coleção logs não entra no log de ações.
  async function apagarIds(ids, feitos, total) {
    for (let i = 0; i < ids.length; i += 400) {
      const b = F.writeBatch(db);
      ids.slice(i, i + 400).forEach(id => b.delete(F.doc(db, 'logs', id)));
      await b.commit();
      feitos += Math.min(400, ids.length - i);
      limparMsg(`Apagando… ${feitos}${total ? ' de ' + total : ''}`);
    }
    return feitos;
  }
  $('logLimparOk').addEventListener('click', async () => {
    if (!F || !db || !admin || limpando || $('logLimparConf').value.trim().toUpperCase() !== 'LIMPAR') return;
    limpando = true; $('logLimparOk').disabled = true; $('logLimparCancelar').disabled = true; $('logLimparConf').disabled = true;
    const desc = descFiltro(), mais = todos.length >= LIMITE;
    let feitos = 0, erro = null;
    try {
      const naTela = todos.filter(vale).map(e => e.id);
      feitos = await apagarIds(naTela, 0, mais ? 0 : naTela.length);
      if (mais) {
        // Período com mais de 1.000 eventos: percorre o período de 500 em 500 (até a hora em que tocou em Apagar) e apaga o que passa nos filtros
        const ate = F.Timestamp.now(), desde = F.Timestamp.fromDate(inicioPeriodo());
        let ultimo = null;
        for (let pag = 0; pag < 2000; pag++) {
          const partes = [F.collection(db, 'logs'), F.where('em', '>=', desde), F.where('em', '<=', ate), F.orderBy('em', 'desc')];
          if (ultimo) partes.push(F.startAfter(ultimo));
          partes.push(F.limit(500));
          const s = await F.getDocs(F.query(...partes));
          if (!s.docs.length) break;
          ultimo = s.docs[s.docs.length - 1];
          feitos = await apagarIds(s.docs.filter(d => vale({ id: d.id, ...d.data() })).map(d => d.id), feitos, 0);
          if (s.docs.length < 500) break;
        }
      }
    } catch (e) { console.warn('[Shotgun] limpar log', e); erro = e; }
    limpando = false; $('logLimparCancelar').disabled = false; $('logLimparConf').disabled = false;
    if (feitos) try { window.sgLog?.('acao', `Limpou ${feitos} ${plural(feitos, 'evento', 'eventos')} do log (${desc})`, { apagados: feitos, dias: filtro.dias, uid: filtro.uid, tipo: filtro.tipo, busca: filtro.busca }); } catch (_) { /* só log */ }
    if (erro) {
      limparMsg((feitos ? `${feitos} ${plural(feitos, 'evento apagado', 'eventos apagados')}. ` : '') + (erro.code === 'permission-denied'
        ? 'O Firestore não deixou apagar. As regras novas são publicadas sozinhas depois do merge; se acabou de publicar, espere um minuto e tente de novo.'
        : 'Não foi possível apagar (' + (erro.code || erro.message || 'erro') + ').'));
      $('logLimparConf').value = ''; $('logLimparOk').disabled = true;
      if (feitos) { carregado = false; await carregar(); resumoLimpar(); }
      return;
    }
    fecharLimpar(); selId = '';
    await carregar();
    msg(`${feitos} ${plural(feitos, 'evento apagado', 'eventos apagados')} do log (${desc}).`);
  });

  desenhar();
})();
