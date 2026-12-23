// Fotos do TeamViewer do cliente (pedido do Diego): botão TeamViewer no topo do Pré TASK, no card do TASK e na tela Módulos.
// As fotos são as mesmas nos três lugares, uma por computador (caixa, servidor, escritório).
// Dados (coleção própria, porque o vendedor não lê os cards do TASK):
//   teamviewer/{chave}               chave = id da proposta ou, no cadastro direto, id do card (tasks)
//     fotos: { [aid]: { local, id, fil, por, uid, em } }   cada foto grava só a chave dela: duas pessoas podem lançar juntas
//   teamviewer/{chave}/fotos/{aid}   { b64, em, por }       a imagem (JPEG)
// Quem vê e lança: ADM, TASK, o vendedor da proposta e quem é da mesma revenda. No cadastro direto, o gerente da revenda só vê.
// Computador é obrigatório (1.12.23.006): a janela não fecha com foto recém-lançada sem ele. Foto antiga sem nome fica marcada, sem travar.
// A Diretoria só vê. A foto pode mostrar a senha: não entra em Anexos nem na mensagem do Publicar.
(function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const svg = p => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const MON = svg('<rect x="2.5" y="4" width="19" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'), CAM = svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'), COLAR = svg('<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>');
  const quando = ms => ms ? new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
  const lista = d => Object.entries((d && d.fotos) || {}).map(([aid, x]) => ({ aid, ...x })).sort((a, b) => (a.em || 0) - (b.em || 0));
  const LIMITE = 900000; // base64 por foto (o documento do Firestore aceita até 1 MB)
  const dados = new Map(), imagens = new Map(); // chave → doc; aid → data URL
  let C = null, unsubDoc = null, unsubCol = null, chaveOuvida = '', armado = null;

  /* ---------- Botão com o número de fotos ---------- */
  const n = k => lista(dados.get(k)).length;
  const rotulo = (k, tx) => { const q = n(k); return `${MON}<span>${esc(tx)}</span><b class="tvn"${q ? '' : ' hidden'}>${q || ''}</b>`; };
  const botaoHtml = (k, tx, attrs) => `<button type="button" class="tvbtn" data-tvkey="${esc(k)}" ${attrs || ''}>${rotulo(k, tx)}</button>`;
  function contar(k) { document.querySelectorAll('[data-tvkey]').forEach(b => { if (k != null && b.dataset.tvkey !== k) return; const q = n(b.dataset.tvkey), el = b.querySelector('.tvn'); if (el) { el.textContent = q || ''; el.hidden = !q; } }); }
  // Botão no cabeçalho de uma janela, antes do Fechar. ctx = função que devolve o contexto na hora do toque. Sem ctx, tira o botão
  function noTopo(fechar, chave, ctx) {
    estilos(); const pai = fechar && fechar.parentElement; if (!pai) return;
    let b = pai.querySelector(':scope > .tvbtn');
    if (!chave || !ctx) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'tvbtn tvtopo'; b.addEventListener('click', () => { const c = b._ctx && b._ctx(); if (c) abrir(c); }); fechar.before(b); }
    b._ctx = ctx; b.dataset.tvkey = chave; b.setAttribute('aria-label', 'Fotos do TeamViewer'); b.innerHTML = rotulo(chave, 'TeamViewer');
    const c = ctx(); if (c) ouvir(c.F, c.db, chave);
  }

  /* ---------- Ouvintes ---------- */
  function ouvir(F, db, k, falha) {
    if (chaveOuvida === k && unsubDoc) return;
    if (unsubDoc) unsubDoc(); chaveOuvida = k;
    unsubDoc = F.onSnapshot(F.doc(db, 'teamviewer', k), s => { if (s.exists()) dados.set(k, s.data()); else dados.delete(k); contar(k); if (C && C.chave === k) acertar(); },
      e => { console.warn('TeamViewer', e); unsubDoc = null; if (C && C.chave === k) msg('Não foi possível carregar as fotos (' + (e.code || 'erro') + ').'); });
  }
  // Quadro do TASK (ADM, TASK e Diretoria): número de fotos em todos os cards
  function ouvirTodos(F, db) {
    if (unsubCol) unsubCol();
    unsubCol = F.onSnapshot(F.collection(db, 'teamviewer'), qs => { const ids = new Set(); qs.docs.forEach(d => { ids.add(d.id); dados.set(d.id, d.data()); }); [...dados.keys()].forEach(k => { if (!ids.has(k)) dados.delete(k); }); contar(); if (C) acertar(); },
      e => { console.warn('TeamViewer: quadro', e); unsubCol = null; });
  }
  window.addEventListener('argo-sair', () => { if (unsubDoc) unsubDoc(); if (unsubCol) unsubCol(); unsubDoc = unsubCol = null; chaveOuvida = ''; dados.clear(); imagens.clear(); const d = document.getElementById('tvDlg'); if (d && d.open) d.close(); });

  /* ---------- Janela das fotos ---------- */
  const msg = t => { const m = document.getElementById('tvMsg'); if (m) m.textContent = t || ''; };
  const quem = () => (C.perfil && (C.perfil.nome || C.perfil.email)) || '';
  function dlg() {
    let d = document.getElementById('tvDlg'); if (window.PtCampos) window.PtCampos.estilos(); if (d) return d; // visual das seções (.ptsec), o mesmo do Pré TASK
    estilos();
    d = document.createElement('dialog'); d.id = 'tvDlg'; d.className = 'tkdlg cheia tvdlg'; d.setAttribute('aria-labelledby', 'tvTit');
    d.innerHTML = '<div class="tkdlghead"><h3 id="tvTit"></h3><button type="button" id="tvFechar" aria-label="Fechar">✕</button></div><p id="tvMsg" class="hint" role="status"></p><div id="tvBody"></div>';
    document.body.appendChild(d);
    d.querySelector('#tvFechar').addEventListener('click', () => { if (!faltaNome()) d.close(); });
    d.addEventListener('close', () => { C = null; armado = null; d.querySelector('.tvver')?.remove(); });
    d.addEventListener('cancel', e => { const v = d.querySelector('.tvver'); if (v) { e.preventDefault(); v.remove(); } else if (faltaNome()) e.preventDefault(); }); // Esc fecha primeiro a foto ampliada
    d.addEventListener('input', e => { if (e.target.matches('[data-tvc="local"]')) marcar(e.target); });
    d.addEventListener('change', e => {
      if (e.target.matches('[data-tvin]')) { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) enviar(fs); }
      else if (e.target.matches('[data-tvc]')) mudar(e.target);
    });
    d.addEventListener('click', clique);
    // Ctrl+V em qualquer ponto da janela. Na captura, para a imagem não cair também na tela de trás. Texto colado segue normal
    document.addEventListener('paste', e => {
      if (!C || !d.open) return; const it = [...((e.clipboardData && e.clipboardData.items) || [])].find(x => x.kind === 'file' && /^image\//.test(x.type)), f = it && it.getAsFile();
      if (!f) return; e.preventDefault(); e.stopPropagation(); if (C.pode) enviar([f]);
    }, true);
    return d;
  }
  // Computador em branco: campo em vermelho com o aviso embaixo
  function marcar(el) { const f = !el.value.trim(), av = el.parentElement.querySelector('.tvfalta'); el.classList.toggle('falta', f); el.setAttribute('aria-invalid', String(f)); if (av) av.hidden = !f; }
  // Foto lançada agora e ainda sem o computador: segura o fechar e leva até o campo
  function faltaNome() {
    if (!C || !C.pode || !C.novas) return false;
    const L = [...document.querySelectorAll('#tvDlg [data-tvl] .tvit')].filter(li => C.novas.has(li.dataset.aid)).map(li => li.querySelector('[data-tvc="local"]')).filter(el => el && !el.value.trim());
    if (!L.length) return false;
    msg(L.length > 1 ? `Informe o computador das ${L.length} fotos lançadas (ou exclua a foto) para fechar.` : 'Informe o computador da foto lançada (ou exclua a foto) para fechar.');
    L[0].focus(); L[0].scrollIntoView({ block: 'center' }); return true;
  }
  const mini = (aid, leg) => `<button type="button" class="tvmini" data-tvver="${esc(aid)}" aria-label="Ampliar a foto: ${esc(leg)}"><img data-tvimg="${esc(aid)}" alt=""></button>`;
  const rodape = x => [x.por, quando(x.em)].filter(Boolean).join(' · ');
  function cartao(x) {
    const ed = C.pode, fs = [...new Set((C.filiais || []).concat(x.fil || []).filter(Boolean))];
    const fil = fs.length > 1 ? (ed ? `<label>Filial<select data-tvc="fil"><option value="">Escolha</option>${fs.map(c => `<option${c === x.fil ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>` : x.fil ? `<span>${esc(x.fil)}</span>` : '') : '';
    return `<li class="tvit" data-aid="${esc(x.aid)}">${mini(x.aid, x.local || rodape(x))}<div class="tvcp">
      ${ed ? `<label><span>Computador <b class="tvobr" aria-hidden="true">*</b></span><input data-tvc="local" value="${esc(x.local || '')}" maxlength="60" autocomplete="off" required aria-invalid="${!x.local}"${x.local ? '' : ' class="falta"'} placeholder="Ex.: FX - PDV/Servidor - Posto/Rede"><em class="tvfalta"${x.local ? ' hidden' : ''}>Obrigatório: informe o computador.</em></label>` : `<b>${esc(x.local || 'Computador não informado')}</b>`}${fil}
      ${ed ? `<label>ID TeamViewer<input data-tvc="id" value="${esc(x.id || '')}" inputmode="numeric" autocomplete="off" placeholder="Ex.: 1 234 567 890"></label>` : x.id ? `<span class="tvid">${esc(x.id)}</span>` : ''}
      <small data-tvinfo>${esc(rodape(x))}</small>
      <div class="tvbt"><button type="button" data-tvcopiar${x.id ? '' : ' hidden'}>Copiar ID</button>${ed ? '<button type="button" class="tvdel" data-tvdel>Excluir</button>' : ''}</div></div></li>`;
  }
  // ctx: { F, db, perfil, chave, nome, filiais: [códigos], pode, procs: [{ aid, titulo, sub, id, carregar }] }
  function abrir(ctx) {
    const d = dlg(); C = ctx; C.novas = new Set(); msg('');
    d.querySelector('#tvTit').textContent = 'TeamViewer · ' + (ctx.nome || 'Cliente');
    const bt = (rot, extra, prim) => `<label class="tvenv${prim ? ' primary' : ''}">${CAM}<span>${rot}</span><input type="file" accept="image/*" ${extra} data-tvin></label>`, P = ctx.procs || [];
    d.querySelector('#tvBody').innerHTML = `${ctx.pode ? `<div class="ptsec"><h5>Lançar fotos</h5><div class="tvadd">${bt('Enviar fotos', 'multiple', true)}${bt('Tirar foto', 'capture="environment"')}<button type="button" class="tvenv" data-tvcolar>${COLAR}<span>Colar print</span></button>
        <small>Pode escolher várias fotos de uma vez ou colar o print com Ctrl+V. O app lê o ID de cada foto: confira e diga de qual computador é.</small>
        <small>As fotos ficam visíveis para o ADM, o TASK e a revenda deste cliente. Se aparecer uma senha fixa, cubra antes de enviar.</small></div></div>` : ''}
      <div class="ptsec"><h5>Computadores do cliente</h5><ul class="tvl" data-tvl></ul><p class="hint tvvazio" data-tvvazio>Nenhuma foto lançada ainda.</p></div>
      ${P.length ? `<div class="ptsec"><h5>Fotos anexadas nos processos<small>só consulta · altera-se no processo do setor</small></h5><ul class="tvl">${P.map(p => `<li class="tvit">${mini(p.aid, p.titulo)}<div class="tvcp"><b>${esc(p.titulo)}</b>${p.id ? `<span class="tvid">${esc(p.id)}</span>` : ''}<small>${esc(p.sub)}</small>${p.id ? `<div class="tvbt"><button type="button" data-tvcopiar="${esc(p.id)}">Copiar ID</button></div>` : ''}</div></li>`).join('')}</ul></div>` : ''}`;
    acertar(); if (!d.open) d.showModal(); ouvir(ctx.F, ctx.db, ctx.chave); carregarImgs();
  }
  // Acerta a lista com o banco sem redesenhar tudo: não perde o que está sendo digitado em outra foto
  function acertar() {
    const ul = document.querySelector('#tvDlg [data-tvl]'); if (!ul || !C) return;
    const L = lista(dados.get(C.chave)), ids = new Set(L.map(x => x.aid));
    ul.querySelectorAll('.tvit').forEach(li => { if (!ids.has(li.dataset.aid)) li.remove(); });
    L.forEach(x => {
      const li = ul.querySelector(`[data-aid="${CSS.escape(x.aid)}"]`); if (!li) { ul.insertAdjacentHTML('beforeend', cartao(x)); return; }
      if (!C.pode) { li.outerHTML = cartao(x); return; }
      li.querySelectorAll('[data-tvc]').forEach(el => { const v = x[el.dataset.tvc] || ''; if (el !== document.activeElement && !el.classList.contains('erro') && el.value !== v) el.value = v; if (el.dataset.tvc === 'local') marcar(el); });
      li.querySelector('[data-tvcopiar]').hidden = !x.id;
    });
    document.querySelector('#tvDlg [data-tvvazio]').hidden = !!L.length; carregarImgs();
  }
  async function imagem(c, aid) {
    if (imagens.has(aid)) return imagens.get(aid);
    const p = (c.procs || []).find(x => x.aid === aid); let u = '';
    if (p) u = await p.carregar(); else { const s = await c.F.getDoc(c.F.doc(c.db, 'teamviewer', c.chave, 'fotos', aid)); u = s.exists() ? 'data:image/jpeg;base64,' + s.data().b64 : ''; }
    if (u) imagens.set(aid, u); return u;
  }
  function carregarImgs() { const c = C; if (!c) return; document.querySelectorAll('#tvDlg img[data-tvimg]:not([src]):not([data-lendo])').forEach(im => { im.dataset.lendo = '1'; imagem(c, im.dataset.tvimg).then(u => { if (u) im.src = u; else throw new Error('sem imagem'); }).catch(() => { im.closest('.tvmini').classList.add('erro'); }).finally(() => { delete im.dataset.lendo; if (!im.src) im.dataset.lendo = 'erro'; }); }); }
  async function ampliar(aid) {
    const u = await imagem(C, aid).catch(() => ''), d = dlg(); if (!u) { msg('Não foi possível abrir a foto.'); return; }
    d.querySelector('.tvver')?.remove(); const v = document.createElement('div'); v.className = 'mdfotover tvver'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', 'Foto ampliada');
    v.innerHTML = '<div class="mdfotobar"><span></span><button type="button" data-tvfecha aria-label="Fechar foto">✕</button></div><img alt="Foto do TeamViewer">'; v.querySelector('img').src = u; d.appendChild(v); v.querySelector('button').focus();
  }

  /* ---------- Gravação ---------- */
  const grava = (c, aid, muda) => c.F.setDoc(c.F.doc(c.db, 'teamviewer', c.chave), { fotos: { [aid]: muda } }, { merge: true }).then(() => {
    const d = dados.get(c.chave) || {}; dados.set(c.chave, { ...d, fotos: { ...(d.fotos || {}), [aid]: { ...((d.fotos || {})[aid] || {}), ...muda } } }); contar(c.chave); if (C && C.chave === c.chave) acertar(); });
  function reduzir(file) {
    return new Promise((ok, err) => {
      const url = URL.createObjectURL(file), img = new Image(), fim = () => URL.revokeObjectURL(url);
      img.onload = () => {
        let b64 = '';
        for (const [lado, q] of [[1600, .8], [1600, .6], [1200, .6], [900, .5]]) {
          const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
          const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
          b64 = c.toDataURL('image/jpeg', q).split(',')[1] || ''; if (b64 && b64.length <= LIMITE) break;
        }
        fim(); if (b64 && b64.length <= LIMITE) ok(b64); else err(new Error('imagem'));
      };
      img.onerror = () => { fim(); err(new Error('imagem')); }; img.src = url;
    });
  }
  async function enviar(files) {
    const c = C; if (!c || !c.pode) return; const por = quem(), falhas = [], novas = [];
    for (const [i, file] of files.entries()) {
      msg(files.length > 1 ? `Enviando foto ${i + 1} de ${files.length}…` : 'Enviando a foto…');
      let b64; try { b64 = await reduzir(file); } catch (e) { falhas.push((file.name || 'imagem') + ' (o app não conseguiu abrir; use JPG ou PNG)'); continue; }
      const ref = c.F.doc(c.F.collection(c.db, 'teamviewer', c.chave, 'fotos')), aid = ref.id, em = Date.now();
      try {
        await c.F.setDoc(ref, { b64, em, por }); imagens.set(aid, 'data:image/jpeg;base64,' + b64);
        try { await grava(c, aid, { local: '', id: '', fil: '', por, uid: (c.perfil && c.perfil.uid) || '', em }); } catch (e) { c.F.deleteDoc(ref).catch(() => {}); throw e; }
        novas.push(aid); c.novas.add(aid);
      } catch (e) { falhas.push((file.name || 'foto') + ' (' + (e.code || e.message || 'erro') + ')'); }
    }
    const aqui = () => C && C.chave === c.chave, q = novas.length;
    const res = [q ? (q > 1 ? q + ' fotos lançadas.' : 'Foto lançada.') : '', falhas.length ? 'Não foi possível enviar: ' + falhas.join('; ') + '.' : ''].filter(Boolean).join(' ');
    if (aqui()) msg(res + (q ? ' Lendo o ID…' : '')); let lidos = 0;
    for (const aid of novas) if (await lerId(c, aid)) lidos++;
    if (q && aqui()) msg(res + (lidos === q ? ' Confira o ID lido e informe o computador.' : ` ID lido em ${lidos} de ${q}: preencha à mão o que faltou.`));
  }
  // Lê o ID no próprio navegador (o mesmo leitor dos processos do TASK). O que a pessoa já digitou não é trocado
  async function lerId(c, aid) {
    const campo = () => document.querySelector(`#tvDlg [data-aid="${CSS.escape(aid)}"] [data-tvc="id"]`);
    try {
      const id = window.sgLerIdAcesso ? await window.sgLerIdAcesso(imagens.get(aid)) : '', x = ((dados.get(c.chave) || {}).fotos || {})[aid], el = campo();
      if (!x || !id) return false; if (x.id || (el && el.value.trim())) return true;
      await grava(c, aid, { id }); return true;
    } catch (e) { return false; }
  }
  const fmtId = d => d.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  async function mudar(el) {
    const c = C, aid = el.closest('.tvit').dataset.aid, k = el.dataset.tvc; if (!c || !c.pode) return; let v = el.value.trim(); el.classList.remove('erro');
    if (k === 'local') { marcar(el); if (!v) { msg('O campo Computador é obrigatório. Ainda não foi salvo.'); return; } }
    if (k === 'id') { const d = v.replace(/\D/g, ''); if (v && (d.length < 9 || d.length > 10)) { el.classList.add('erro'); msg('O ID do TeamViewer tem 9 ou 10 números. Ainda não foi salvo.'); return; } v = fmtId(d); el.value = v; }
    try { await grava(c, aid, { [k]: v }); msg('Salvo.'); } catch (e) { msg('Não foi possível salvar (' + (e.code || 'erro') + ').'); }
  }
  async function excluir(b) {
    const c = C, aid = b.closest('.tvit').dataset.aid; if (!c.pode) return;
    if (armado !== aid) { armado = aid; b.textContent = 'Confirmar exclusão'; setTimeout(() => { if (armado === aid) { armado = null; b.textContent = 'Excluir'; } }, 5000); return; }
    armado = null; b.disabled = true;
    try {
      await c.F.deleteDoc(c.F.doc(c.db, 'teamviewer', c.chave, 'fotos', aid));
      await c.F.setDoc(c.F.doc(c.db, 'teamviewer', c.chave), { fotos: { [aid]: c.F.deleteField() } }, { merge: true });
      const d = dados.get(c.chave); if (d && d.fotos) { const fotos = { ...d.fotos }; delete fotos[aid]; dados.set(c.chave, { ...d, fotos }); } imagens.delete(aid); contar(c.chave); acertar(); msg('Foto excluída.');
    } catch (e) { b.disabled = false; b.textContent = 'Excluir'; msg('Não foi possível excluir (' + (e.code || 'erro') + ').'); }
  }
  async function clique(e) {
    if (!C) return; const v = e.target.closest('.tvver');
    if (v) { if (e.target === v || e.target.closest('[data-tvfecha]')) v.remove(); return; }
    const m = e.target.closest('[data-tvver]'); if (m) return ampliar(m.dataset.tvver);
    const del = e.target.closest('[data-tvdel]'); if (del) return excluir(del);
    const cp = e.target.closest('[data-tvcopiar]');
    if (cp) { const id = cp.dataset.tvcopiar || (((dados.get(C.chave) || {}).fotos || {})[cp.closest('.tvit').dataset.aid] || {}).id || ''; try { await navigator.clipboard.writeText(id.replace(/\D/g, '')); msg('ID copiado.'); } catch (er) { msg('Não foi possível copiar. Selecione o ID e copie.'); } return; }
    if (!e.target.closest('[data-tvcolar]')) return;
    if (!navigator.clipboard || !navigator.clipboard.read) { msg('Este navegador não deixa ler a imagem copiada pelo botão. Use Ctrl+V.'); return; }
    try { for (const it of await navigator.clipboard.read()) { const tp = it.types.find(x => /^image\//.test(x)); if (tp) return enviar([await it.getType(tp)]); } msg('Não há imagem copiada. Tire o print e toque em Colar print de novo.'); }
    catch (er) { msg('Não foi possível ler a imagem copiada. Use Ctrl+V.'); }
  }

  const css = `
.tvbtn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:40px;padding:6px 16px;border-radius:999px;border:1px solid var(--accent);background:var(--surface);color:var(--accent-text);font-weight:600;font-size:13.5px;cursor:pointer;white-space:nowrap}
.tvbtn:hover{background:var(--field)}.tvbtn:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.tvbtn svg{flex:none}
.tvn{background:var(--accent);color:var(--accent-fg);border-radius:999px;padding:1px 8px;font-size:12px;font-weight:600}.tvn[hidden]{display:none}
.tvtopo{margin-left:auto}.tkcard .tvbtn{width:100%}
.tvdlg #tvMsg{min-height:20px;margin:0;padding:8px 16px 0}.tvdlg #tvBody{padding:8px 16px 24px;display:flex;flex-direction:column;gap:16px}.tvdlg .ptsec{margin:0}
.tvadd{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:12px}.tvadd small{flex-basis:100%;color:var(--muted);font-size:12.5px;line-height:1.45}
.tvenv{position:relative;display:inline-flex;flex-direction:row;align-items:center;gap:8px;width:auto;margin:0;min-height:40px;padding:6px 16px;border:1px solid var(--line);border-radius:999px;background:var(--field);color:var(--fg);font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.tvenv.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}.tvenv input{position:absolute;inset:0;width:100%;height:100%;min-height:0;opacity:0;cursor:pointer;font-size:0}.tvenv:focus-within{outline:2px solid var(--accent);outline-offset:2px}
.tvl{list-style:none;margin:0;padding:12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr));gap:12px}.tvl:empty{display:none}.tvvazio{padding:12px;margin:0}
.tvit{display:flex;gap:12px;align-items:flex-start;padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--field);min-width:0}
.tvmini{flex:none;width:112px;height:112px;min-height:0;padding:0;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--surface);cursor:zoom-in}.tvmini img{width:100%;height:100%;object-fit:contain;display:block}.tvmini img:not([src]){visibility:hidden}.tvmini.erro{border-color:var(--danger)}
.tvcp{display:flex;flex-direction:column;gap:8px;flex:1;min-width:0;font-size:13px}.tvcp label{display:flex;flex-direction:column;gap:3px;margin:0;font-size:12px;font-weight:600}.tvcp :is(input,select){width:100%;box-sizing:border-box;min-width:0}@media(max-width:600px){.tvit{flex-direction:column}.tvcp{width:100%}.tvcp input::placeholder{font-size:13px;letter-spacing:0;font-weight:500}.tvcp input[data-tvc="local"]{padding-left:8px;padding-right:8px}}.tvobr,.tvfalta{color:var(--danger)}.tvfalta{font-style:normal;font-size:12px;font-weight:500}.tvfalta[hidden]{display:none}.tvcp input:is(.erro,.falta){border-color:var(--danger)}.tvcp small{color:var(--muted);font-size:12px}.tvid{font-size:14px;letter-spacing:.04em}
.tvbt{display:flex;flex-wrap:wrap;gap:8px}.tvbt button{min-height:36px;padding:4px 12px;font-size:12.5px}.tvbt button[hidden]{display:none}.tvbt .tvdel{color:var(--danger)}
@media (max-width:480px){.tvtopo{padding:6px 12px}.tvmini{width:84px;height:84px}}`;
  function estilos() { if (document.getElementById('tvCss')) return; const s = document.createElement('style'); s.id = 'tvCss'; s.textContent = css; document.head.appendChild(s); }
  estilos();

  window.sgTeamViewer = { abrir, botaoHtml, noTopo, ouvirTodos };
})();
