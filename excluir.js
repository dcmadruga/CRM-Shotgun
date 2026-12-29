// Exclusão total de propostas (Administração > Excluir propostas, só ADM).
// Apaga de vez a proposta e tudo o que depende dela: PDF, contrato, anexos (com as partes), respostas do Pré‑Contrato,
// Pré TASK, dúvidas do cliente e o card do TASK criado da proposta. As versões anteriores (substituídas) da mesma proposta saem junto,
// se marcado. O lead do CRM fica: ele é do cliente, não da proposta.
// Serve para tirar do caminho propostas que travam uma nova (ex.: "o cliente já aprovou a proposta nº ... com os mesmos valores").
(function () {
  const $ = id => document.getElementById(id);
  if (!$('viewDel')) return;
  let F = null, db = null, perfil = null, admin = false;
  let todas = [], carregado = false, carregando = false, sel = new Set(), excluindo = false;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dig = v => String(v || '').replace(/\D/g, '');
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const brl = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const fmtCnpj = v => { const d = dig(v); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : (v || ''); };
  const fmtData = p => { const t = p.criado && p.criado.toDate ? p.criado.toDate() : null; if (t) return t.toLocaleDateString('pt-BR'); const d = String(p.data || ''); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split('-').reverse().join('/') : d; };
  const msg = (t, erro) => { const el = $('delMsg'); el.textContent = t || ''; el.classList.toggle('erro', !!erro); };

  // Situação da proposta, do jeito que aparece para a equipe
  function situacao(p) {
    if (p.status === 'substituida') return { k: 'subst', t: 'Substituída' };
    if (p.ctAceitoEm) return { k: 'ok', t: 'Contrato aceito' };
    if (p.status === 'aprovada') return { k: 'ok', t: 'Aprovada' };
    if (p.crmPerdida) return { k: 'perd', t: 'Perdida' };
    if (p.pendenteEnvio === true) return { k: 'pend', t: 'Pendente de envio' };
    return { k: 'env', t: 'Enviada' };
  }
  const SIT_FILTRO = { aprovada: p => p.status === 'aprovada' || !!p.ctAceitoEm, enviada: p => situacao(p).k === 'env', pend: p => situacao(p).k === 'pend', perd: p => situacao(p).k === 'perd', subst: p => p.status === 'substituida' };

  window.addEventListener('argo-perfil', e => { ({ F, db, perfil, admin } = e.detail); carregado = false; todas = []; sel.clear(); if (!$('viewDel').hidden) carregar(); });
  window.addEventListener('argo-sair', () => { F = db = perfil = null; admin = false; carregado = false; todas = []; sel.clear(); desenhar(); });
  $('tabDel').addEventListener('click', () => { if (!carregado) carregar(); });
  $('delRecarregar').addEventListener('click', carregar);

  async function carregar() {
    if (!F || !admin || carregando) { if (F && !admin) msg('Só o administrador pode usar esta tela.', true); return; }
    carregando = true; msg('Carregando as propostas…');
    try {
      const qs = await F.getDocs(F.query(F.collection(db, 'propostas'), F.orderBy('criado', 'desc')));
      todas = qs.docs.map(d => { const x = d.data(); return { id: d.id, numero: x.numero || '', cliente: x.cliente || '', cnpj: x.cnpj || '', vendedor: x.vendedor || '', owner: x.owner || '', status: x.status || '', pendenteEnvio: x.pendenteEnvio, crmPerdida: x.crmPerdida, ctAceitoEm: x.ctAceitoEm || null, criado: x.criado || null, data: x.data || '', totLic: x.totLic, totMen: x.totMen, substitui: x.substitui || '', substituidaPor: x.vinculadaA ? '' : x.substituidaPor || '', /* contrato antigo vinculado (aprovei.js) não é versão: não vai junto na exclusão */ cidade: x.cidade || '' }; });
      const ids = new Set(todas.map(p => p.id)); sel.forEach(id => { if (!ids.has(id)) sel.delete(id); });
      carregado = true; msg('');
      const vs = $('delVend'), atual = vs.value, nomes = [...new Set(todas.map(p => p.vendedor).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
      vs.innerHTML = '<option value="">Todos</option>' + nomes.map(n => `<option${n === atual ? ' selected' : ''}>${esc(n)}</option>`).join('');
    } catch (e) { msg('Não foi possível carregar as propostas (' + (e.code || e.message || 'erro') + ').', true); }
    finally { carregando = false; desenhar(); }
  }

  function filtradas() {
    const q = norm($('delBusca').value).trim(), qd = dig($('delBusca').value), st = $('delSit').value, vd = $('delVend').value;
    return todas.filter(p => (!st || (SIT_FILTRO[st] && SIT_FILTRO[st](p))) && (!vd || p.vendedor === vd) &&
      (!q || norm(p.numero).includes(q) || norm(p.cliente).includes(q) || norm(p.vendedor).includes(q) || (qd.length >= 3 && dig(p.cnpj).includes(qd))));
  }

  function desenhar() {
    const box = $('delLista'); if (!box) return;
    const lista = carregado ? filtradas() : [];
    $('delCount').textContent = carregado ? `${lista.length} de ${todas.length}` : '';
    $('delLimpar').hidden = !($('delBusca').value || $('delSit').value || $('delVend').value);
    if (!carregado) box.innerHTML = '';
    else if (!lista.length) box.innerHTML = `<p class="hint delvazio">${todas.length ? 'Nenhuma proposta com esses filtros.' : 'Nenhuma proposta cadastrada.'}</p>`;
    else box.innerHTML = lista.slice(0, 300).map(p => {
      const s = situacao(p), on = sel.has(p.id);
      return `<label class="delrow${on ? ' on' : ''}" data-id="${esc(p.id)}">
        <input type="checkbox" data-sel="${esc(p.id)}"${on ? ' checked' : ''} aria-label="Selecionar a proposta nº ${esc(p.numero)}">
        <span class="delinfo"><b>${esc(p.cliente || 'Sem cliente')}</b><small>Nº ${esc(p.numero)}${p.cnpj ? ' · ' + esc(fmtCnpj(p.cnpj)) : ''}${p.cidade ? ' · ' + esc(p.cidade) : ''}</small><small>${esc(p.vendedor || 'Sem vendedor')} · ${esc(fmtData(p))}</small></span>
        <span class="delval"><small>Licenças</small><b>${brl(p.totLic)}</b><small>Mensalidade</small><b>${brl(p.totMen)}</b></span>
        <span class="delsit ${s.k}">${esc(s.t)}</span>
      </label>`;
    }).join('') + (lista.length > 300 ? `<p class="hint delvazio">Mostrando as 300 mais recentes. Use a busca para achar as outras.</p>` : '');
    const n = sel.size, bt = $('delExcluir');
    bt.disabled = !n || excluindo; bt.textContent = n ? `Excluir ${n} proposta${n > 1 ? 's' : ''}` : 'Excluir selecionadas';
    $('delSelInfo').textContent = n ? `${n} selecionada${n > 1 ? 's' : ''}` : 'Marque as propostas que quer apagar de vez.';
    $('delDesmarcar').hidden = !n;
    const vis = lista.slice(0, 300), todasMarcadas = vis.length > 0 && vis.every(p => sel.has(p.id));
    $('delTodas').textContent = todasMarcadas ? 'Desmarcar as da lista' : 'Marcar as da lista'; $('delTodas').hidden = !vis.length;
  }
  ['delBusca', 'delSit', 'delVend'].forEach(id => $(id).addEventListener(id === 'delBusca' ? 'input' : 'change', desenhar));
  $('delLimpar').addEventListener('click', () => { $('delBusca').value = ''; $('delSit').value = ''; $('delVend').value = ''; desenhar(); });
  $('delLista').addEventListener('change', e => { const id = e.target.dataset && e.target.dataset.sel; if (!id) return; e.target.checked ? sel.add(id) : sel.delete(id); desenhar(); });
  $('delDesmarcar').addEventListener('click', () => { sel.clear(); desenhar(); });
  $('delTodas').addEventListener('click', () => { const vis = filtradas().slice(0, 300), todasMarcadas = vis.every(p => sel.has(p.id)); vis.forEach(p => todasMarcadas ? sel.delete(p.id) : sel.add(p.id)); desenhar(); });

  // Versões da mesma proposta (Atualizar / Refazer): segue os vínculos substitui / substituidaPor nos dois sentidos
  function versoes(id) {
    const porId = new Map(todas.map(p => [p.id, p])), out = new Set(), fila = [id];
    while (fila.length) {
      const x = fila.pop(); if (!x || out.has(x)) continue; out.add(x);
      const p = porId.get(x); if (p) { fila.push(p.substitui, p.substituidaPor); }
      todas.forEach(o => { if (o.substitui === x || o.substituidaPor === x) fila.push(o.id); });
    }
    out.delete(id); return [...out].filter(x => porId.has(x));
  }
  function alvo() {
    const comVersoes = $('delVersoes').checked, ids = new Set(sel);
    if (comVersoes) [...sel].forEach(id => versoes(id).forEach(v => ids.add(v)));
    const porId = new Map(todas.map(p => [p.id, p]));
    return [...ids].map(id => porId.get(id)).filter(Boolean);
  }

  /* ---------- Confirmação ---------- */
  const dlg = $('delDlg');
  function abrirConfirmacao() {
    if (!sel.size || excluindo) return;
    $('delConf').value = ''; $('delDlgMsg').textContent = ''; $('delConfirmar').disabled = true;
    desenharConfirmacao();
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    setTimeout(() => $('delConf').focus(), 50);
  }
  function desenharConfirmacao() {
    const lista = alvo(), extras = lista.filter(p => !sel.has(p.id)).length, aprov = lista.filter(p => p.status === 'aprovada' || p.ctAceitoEm).length;
    $('delDlgResumo').innerHTML = `Você vai apagar <b>${lista.length} proposta${lista.length > 1 ? 's' : ''}</b>${extras ? ` (${extras} versão${extras > 1 ? 'ões' : ''} anterior${extras > 1 ? 'es' : ''} junto)` : ''}${aprov ? `, sendo <b>${aprov} aprovada${aprov > 1 ? 's' : ''}</b> pelo cliente` : ''}. Não dá para desfazer.`;
    $('delDlgLista').innerHTML = lista.map(p => `<li><span><b>Nº ${esc(p.numero)}</b> · ${esc(p.cliente || 'Sem cliente')}</span><small>${esc(situacao(p).t)}${sel.has(p.id) ? '' : ' · versão anterior'} · ${esc(p.vendedor || 'Sem vendedor')}</small></li>`).join('');
  }
  $('delExcluir').addEventListener('click', abrirConfirmacao);
  $('delVersoes').addEventListener('change', () => { if (dlg.open) desenharConfirmacao(); });
  $('delConf').addEventListener('input', () => { $('delConfirmar').disabled = excluindo || $('delConf').value.trim().toUpperCase() !== 'EXCLUIR'; });
  const fechar = () => { if (excluindo) return; if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); };
  $('delDlgFechar').addEventListener('click', fechar);
  $('delCancelar').addEventListener('click', fechar);
  dlg.addEventListener('cancel', e => { if (excluindo) e.preventDefault(); });
  $('delConfirmar').addEventListener('click', async () => {
    if ($('delConf').value.trim().toUpperCase() !== 'EXCLUIR' || excluindo) return;
    const lista = alvo(); if (!lista.length) return;
    excluindo = true; $('delConfirmar').disabled = true; $('delCancelar').disabled = true; $('delConf').disabled = true;
    const ok = [], falhou = [];
    for (let i = 0; i < lista.length; i++) {
      const p = lista[i];
      $('delDlgMsg').textContent = `Excluindo ${i + 1} de ${lista.length}: nº ${p.numero}…`;
      try { await excluirTotal(p.id); ok.push(p); } catch (e) { falhou.push({ p, erro: e.code || e.message || 'erro' }); }
    }
    excluindo = false; $('delCancelar').disabled = false; $('delConf').disabled = false;
    const apagados = new Set(ok.map(p => p.id));
    todas = todas.filter(p => !apagados.has(p.id)); apagados.forEach(id => sel.delete(id));
    if (falhou.length) {
      $('delDlgMsg').textContent = `${ok.length ? ok.length + ' excluída' + (ok.length > 1 ? 's' : '') + '. ' : ''}Não consegui excluir: ${falhou.map(f => 'nº ' + f.p.numero + ' (' + f.erro + ')').join(', ')}.`;
      $('delConf').value = ''; desenharConfirmacao();
    } else {
      fechar();
      msg(ok.length === 1 ? `Proposta nº ${ok[0].numero} (${ok[0].cliente}) excluída de vez.` : `${ok.length} propostas excluídas de vez.`);
    }
    desenhar();
  });

  /* ---------- Exclusão ---------- */
  // Apaga a proposta e tudo o que depende dela. Partes que as regras do banco não deixarem apagar não travam o resto;
  // só um erro na própria proposta conta como falha.
  async function excluirTotal(pid) {
    if (!F || !admin) throw new Error('só o administrador');
    const base = ['propostas', pid];
    const del = (...c) => F.deleteDoc(F.doc(db, ...c)).catch(() => {});
    const lista = (...c) => F.getDocs(F.collection(db, ...c)).then(s => s.docs).catch(() => []);
    const prop = await F.getDoc(F.doc(db, ...base)).then(s => s.data()).catch(() => null);
    if (window.sgAprovei) await Promise.all(window.sgAprovei.ids(prop).map(i => del(...base, 'arquivo', i))); // PDF da Aprovei
    for (const a of await lista(...base, 'anexos')) {
      const partes = await lista(...base, 'anexos', a.id, 'partes');
      await Promise.all(partes.map(x => del(...base, 'anexos', a.id, 'partes', x.id)));
      await del(...base, 'anexos', a.id);
    }
    const duvidas = await lista(...base, 'duvidas');
    await Promise.all([...duvidas.map(d => del(...base, 'duvidas', d.id)),
      del(...base, 'etapa2', 'resposta'), del(...base, 'etapa4', 'dados'), del(...base, 'arquivo', 'pdf'), del(...base, 'arquivo', 'contrato')]);
    await F.deleteDoc(F.doc(db, ...base));
    // Contrato do sistema antigo que estava vinculado a esta proposta (aprovei.js) volta a contar sozinho
    const leg = prop && prop.ctAceite && prop.ctAceite.externo === 'aprovei' && prop.ctAceite.legado;
    if (leg) await F.updateDoc(F.doc(db, 'propostas', leg.id), { status: 'aprovada', substituidaPor: F.deleteField(), substituidaEm: F.deleteField(), vinculadaA: F.deleteField() }).catch(() => {});
    // Cards do TASK desta proposta: o de id igual ao da proposta e os importados dela (propostaId) saem.
    // Card de cadastro direto só vinculado a ela (propostaVinc) fica, sem o vínculo: o trabalho dele é do card.
    const tids = new Set([pid]);
    try { (await F.getDocs(F.query(F.collection(db, 'tasks'), F.where('propostaId', '==', pid)))).forEach(d => tids.add(d.id)); } catch (e) {}
    try { (await F.getDocs(F.query(F.collection(db, 'tasks'), F.where('propostaVinc', '==', pid)))).forEach(d => { if (!tids.has(d.id)) F.updateDoc(d.ref, { propostaVinc: F.deleteField() }).catch(() => {}); }); } catch (e) {}
    for (const tid of tids) { // fotos do TeamViewer
      const fotos = await lista('teamviewer', tid, 'fotos'); await Promise.all(fotos.map(x => del('teamviewer', tid, 'fotos', x.id))); await del('teamviewer', tid);
    }
    for (const tid of tids) {
      for (const a of await lista('tasks', tid, 'anexos')) {
        const partes = await lista('tasks', tid, 'anexos', a.id, 'partes');
        await Promise.all(partes.map(x => del('tasks', tid, 'anexos', a.id, 'partes', x.id)));
        await del('tasks', tid, 'anexos', a.id);
      }
      await del('tasks', tid);
    }
  }
  window.sgExcluirPropostaTotal = excluirTotal;

  desenhar();
})();
