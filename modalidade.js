/* Modalidade de Implantação (1.12.28.002): Presencial ou Remoto e, no Remoto, quem implanta (Argo ou Revenda).
   Quem altera, no Pré TASK e no card do TASK, mesmo depois do lançamento: ADM, o vendedor da proposta e quem é da mesma revenda
   (gerente incluído), o TASK do setor Implantação (ou sem setor) e a Equipe interna Argo. Com o TASK Finalizado, só o ADM.
   As regras do Firestore conferem o mesmo (firestore.rules, bloco "Modalidade de Implantação"): mude os dois juntos.
   Dados:
   - propostas/{id}.implAj = { mod, quem, antes, por, uid, em }: a última alteração. Vale sobre a modalidade escolhida na proposta,
     que fica como o cliente aceitou (os valores não mudam aqui).
   - tasks/{id}: modalidade, modQuem e modAj { antes, por, uid, em }, gravados junto com a proposta.
   - A liberação do item (liberacoes.js) segue o implAj até o ADM fechar a meta do mês em que foi conferida. */
(function () {
  'use strict';
  const MODS = ['Presencial', 'Remoto'], QUEM = ['Argo', 'Revenda'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const ms = x => !x ? 0 : typeof x === 'number' ? x : x.toMillis ? x.toMillis() : x.seconds ? x.seconds * 1000 : +new Date(x) || 0;
  const papeis = pf => Array.isArray(pf && pf.papeis) && pf.papeis.length ? pf.papeis : [(pf && pf.papel) || 'vendedor'];
  const tem = (pf, x) => !!pf && (pf.papel === x || papeis(pf).includes(x));

  // Modalidade como a proposta foi feita. Só combustível também é presencial. Central: Remota só com todas as filiais remotas
  function daProposta(p) {
    const d = (p && p.dados) || {}, im = (p && p.implantacao) || d.implantacao || '';
    const it = d.central && d.central.impRes && Array.isArray(d.central.impRes.itens) ? d.central.impRes.itens : [];
    const remota = im === 'Remota' || (it.length > 0 && it.every(x => x && x.mod === 'Remota'));
    return { mod: remota ? 'Remoto' : im || it.length ? 'Presencial' : '', quem: remota && QUEM.includes(d.impQuem) ? d.impQuem : '' };
  }
  // A que vale hoje para a proposta: a última alteração ou, sem alteração, a da proposta
  function atual(p) {
    const a = p && p.implAj; if (a && MODS.includes(a.mod)) return { mod: a.mod, quem: a.mod === 'Remoto' && QUEM.includes(a.quem) ? a.quem : '', em: ms(a.em) };
    return { ...daProposta(p), em: 0 };
  }
  const igual = (a, b) => a.mod === b.mod && (a.quem || '') === (b.quem || '');
  const rotulo = (mod, quem) => mod === 'Remoto' && QUEM.includes(quem) ? 'Remoto ' + quem : mod || '';
  const finalizado = (p, t) => t ? !!(t.finalizado || (t.finManual && t.finManual.em)) : !!(p && p.taskFim);

  // x = { p: proposta, t: card, daRevenda: proposta de um colega da mesma revenda }
  function pode(pf, x) {
    if (!pf || document.body.classList.contains('is-dir')) return false;
    const { p, t } = x || {}; if (!p && !t) return false; if (t && t.removido) return false;
    if (p && p.status && p.status !== 'aprovada') return false;
    if (tem(pf, 'adm')) return true;
    if (finalizado(p, t) || (p && p.taskFim)) return false;
    if (tem(pf, 'task')) {
      const st = Array.isArray(pf.setores) ? pf.setores : [];
      if (!st.length || st.includes('impl')) return true;
      if (pf.revenda ? pf.equipeArgo === true : !papeis(pf).includes('vendedor')) return true; // Equipe interna Argo
    }
    if (p && p.owner && p.owner === pf.uid) return true;
    const gerente = !!(window.argoFb && window.argoFb.gerente);
    return !!x.daRevenda || (gerente && !!pf.revenda && !!t && t.revenda === pf.revenda);
  }

  // Só o que muda na proposta e no card. Também usado pelo Pré TASK e pela janela de datas do TASK
  function campos(F, pf, antes, novo) {
    const por = pf.nome || pf.email || '', quem = novo.mod === 'Remoto' ? novo.quem || '' : '', reg = { antes: rotulo(antes.mod, antes.quem), por, uid: pf.uid, em: F.serverTimestamp() };
    return { proposta: { implAj: { mod: novo.mod, quem, ...reg } }, card: { modalidade: novo.mod, modQuem: quem, modAj: reg } };
  }
  // Grava a proposta e o card no mesmo lote: ou muda nos dois, ou em nenhum
  async function gravar({ F, db, perfil, p, t, antes, novo, extra }) {
    const c = campos(F, perfil, antes, novo), pid = p && p.id, tid = (t && t.id) || pid;
    const lote = comCard => { const b = F.writeBatch(db); if (pid) b.update(F.doc(db, 'propostas', pid), c.proposta); if (comCard) b.update(F.doc(db, 'tasks', tid), { ...c.card, alteradoEm: F.serverTimestamp(), alteradoPor: perfil.nome || perfil.email || '', ...(extra || {}) }); return b.commit(); };
    try { await lote(true); }
    catch (e) {
      // O vendedor não lê o TASK: se o card ainda não existe, grava só a proposta e o card nasce com essa modalidade
      if (t || !pid || !['permission-denied', 'not-found'].includes(e && e.code)) throw e;
      await lote(false);
    }
    const em = Date.now(), pos = o => ({ ...o, em });
    if (p) p.implAj = pos(c.proposta.implAj);
    if (t) Object.assign(t, c.card, { modAj: pos(c.card.modAj) });
    avisar(perfil, p, t, antes, novo);
  }
  function avisar(pf, p, t, antes, novo) {
    if (!window.shotgunNotificar) return;
    const nome = (t && (t.apelido || t.razao)) || (p && p.cliente) || 'cliente';
    const texto = `${rotulo(antes.mod, antes.quem) || 'Sem modalidade'} → ${rotulo(novo.mod, novo.quem)}, por ${pf.nome || pf.email || ''}.`;
    const env = d => Promise.resolve(window.shotgunNotificar({ titulo: 'Modalidade de implantação alterada: ' + nome, texto, ...d })).catch(e => console.warn('aviso da modalidade', e));
    if (p && p.owner && p.owner !== pf.uid) env({ para: p.owner, aba: 'tabList' });
    if (!tem(pf, 'task') && (t || (p && p.e4Em))) env({ setor: 'impl', aba: 'tabTask' });
  }

  // Botões Presencial / Remoto e, no Remoto de um cliente com proposta, Argo / Revenda
  const seg = (k, ops, val, rot) => `<div class="ptseg" data-mdl="${k}" role="group" aria-label="${rot}">${ops.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${val === v}">${t}</button>`).join('')}</div>`;
  const OPS = MODS.map(v => [v, v]), OPQ = [['Argo', 'Remoto Argo'], ['Revenda', 'Remoto Revenda']];
  const camposHtml = (m, comQuem) => `<div class="mdlc" data-mdlc data-comquem="${comQuem ? 1 : ''}"><div class="mdlf"><span>Modalidade de Implantação</span>${seg('mod', OPS, m.mod, 'Modalidade de Implantação')}</div>
    ${comQuem ? `<div class="mdlf" data-mdquem${m.mod === 'Remoto' ? '' : ' hidden'}><span>Quem faz a implantação remota</span>${seg('quem', OPQ, m.quem, 'Quem faz a implantação remota')}</div>` : ''}<p class="mdln" data-mdnota hidden></p></div>`;
  const ler = box => { const v = k => { const b = box.querySelector(`[data-mdl="${k}"] [aria-pressed="true"]`); return b ? b.dataset.v : ''; }, mod = v('mod'); return { mod, quem: mod === 'Remoto' ? v('quem') : '' }; };
  function nota(p, mod) {
    if (!p || !mod) return ''; const o = daProposta(p); if (!o.mod || o.mod === mod) return '';
    return mod === 'Remoto' ? `A proposta foi feita com implantação presencial${Number(p.totDes) > 0 ? ` e deslocamento de ${brl(p.totDes)}` : ''}. Os valores da proposta e do contrato não mudam aqui.`
      : 'A proposta foi feita com implantação remota, sem deslocamento. Os valores da proposta e do contrato não mudam aqui.';
  }
  function ligar(box, p, aoMudar) {
    const ver = () => { const m = ler(box), q = box.querySelector('[data-mdquem]'), n = box.querySelector('[data-mdnota]'), t = nota(p, m.mod); if (q) q.hidden = m.mod !== 'Remoto'; n.textContent = t; n.hidden = !t; };
    box.addEventListener('click', e => { const b = e.target.closest('[data-mdl] button'); if (!b) return; b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); ver(); if (aoMudar) aoMudar(); });
    ver();
  }
  const falta = (m, comQuem) => !m.mod ? 'Escolha a modalidade: Presencial ou Remoto.' : comQuem && m.mod === 'Remoto' && !m.quem ? 'Escolha quem faz a implantação remota: Argo ou Revenda.' : '';
  const erroTxt = e => e && e.code === 'permission-denied' ? 'Não foi salvo: o seu perfil não altera a modalidade deste cliente, ou o TASK já foi finalizado.' : 'Não foi possível salvar (' + ((e && (e.code || e.message)) || 'erro') + ').';

  function estilos() {
    if (document.getElementById('mdlCss')) return;
    const s = document.createElement('style'); s.id = 'mdlCss';
    s.textContent = `.mdlc{display:grid;gap:14px}.mdlf{display:flex;flex-direction:column;gap:6px}.mdlf[hidden]{display:none}.mdlf>span{font-size:13px;font-weight:600;color:var(--muted)}
.mdln{margin:0;padding:9px 12px;border:1px solid var(--line);border-radius:8px;background:var(--field);font-size:13px;line-height:1.45;color:var(--fg)}
.mdlc .ptseg{display:inline-flex;flex-wrap:wrap;align-self:flex-start;border:1px solid var(--line);border-radius:999px;overflow:hidden;background:var(--field)}.mdlc .ptseg button{border:0;border-radius:0;background:none;font:inherit;font-size:13px;font-weight:500;padding:8px 16px;color:var(--fg);cursor:pointer;min-height:0}.mdlc .ptseg button+button{border-left:1px solid var(--line)}.mdlc .ptseg button[aria-pressed=true]{background:var(--accent);color:var(--accent-fg);font-weight:600}
#mdlDlg{width:min(480px,calc(100vw - 24px));padding:20px;border:1px solid var(--line);border-radius:14px;background:var(--surface);color:var(--fg)}#mdlDlg::backdrop{background:rgba(0,0,0,.55)}#mdlDlg h3{margin:0 0 4px;font-size:17px}#mdlDlg .mdlsub{margin:0 0 16px;font-size:13px;color:var(--muted)}#mdlDlg .mdlb{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}#mdlDlg .mdlmsg{margin:12px 0 0;font-size:13px;color:var(--danger)}#mdlDlg .mdlmsg:empty{display:none}#mdlDlg .mdlult{display:block;margin-top:12px;font-size:12px;color:var(--muted)}`;
    document.head.appendChild(s);
  }
  // Janela única (card do TASK e Pré TASK). x = { F, db, perfil, p, t, daRevenda, ini (escolha mostrada ao abrir), aoSalvar(novo) }
  function abrir(x) {
    if (!pode(x.perfil, x)) return;
    estilos();
    let d = document.getElementById('mdlDlg'); if (!d) { d = document.createElement('dialog'); d.id = 'mdlDlg'; d.setAttribute('aria-labelledby', 'mdlTit'); document.body.appendChild(d); }
    const { p, t } = x, antes = x.antes || (t ? { mod: t.modalidade || '', quem: t.modQuem || (p ? atual(p).quem : '') } : atual(p)), aj = (p && p.implAj) || (t && t.modAj);
    if (antes.mod !== 'Remoto') antes.quem = '';
    d.innerHTML = `<h3 id="mdlTit">Modalidade de Implantação</h3><p class="mdlsub">${esc((t && (t.apelido || t.razao)) || (p && p.cliente) || '')}</p>${camposHtml(x.ini || antes, !!p)}
      ${aj && aj.por ? `<small class="mdlult">Última alteração: ${esc(aj.por)}${ms(aj.em) ? ' em ' + new Date(ms(aj.em)).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''}${aj.antes ? ' (era ' + esc(aj.antes) + ')' : ''}</small>` : ''}
      <p class="mdlmsg" role="alert"></p><div class="mdlb"><button type="button" data-mdb="x">Cancelar</button><button type="button" class="primary" data-mdb="ok">Salvar modalidade</button></div>`;
    const box = d.querySelector('[data-mdlc]'), aviso = s => { d.querySelector('.mdlmsg').textContent = s || ''; };
    ligar(box, p, () => aviso(''));
    d.querySelector('[data-mdb="x"]').onclick = () => d.close();
    d.querySelector('[data-mdb="ok"]').onclick = async e => {
      const novo = ler(box), f = falta(novo, !!p), bt = e.currentTarget; if (f) { aviso(f); return; }
      if (igual(novo, antes) && (!p || igual(novo, atual(p)))) { aviso('Nada mudou.'); return; }
      bt.disabled = true; bt.textContent = 'Salvando…'; aviso('');
      try { await gravar({ ...x, antes, novo }); d.close(); if (x.aoSalvar) x.aoSalvar(novo, antes); }
      catch (er) { console.warn('modalidade', er); bt.disabled = false; bt.textContent = 'Salvar modalidade'; aviso(erroTxt(er)); }
    };
    d.showModal();
  }
  window.sgModalidade = { MODS, QUEM, ms, atual, daProposta, igual, rotulo, finalizado, pode, campos, gravar, avisar, camposHtml, ler, ligar, falta, erroTxt, estilos, nota, abrir };
})();
