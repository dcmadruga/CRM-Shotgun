// Manutenção do app (versão mínima e Forçar atualização agora), para todos os usuários.
// Escuta publico/app no Firestore depois do login. Campos gravados pelo ADM em Administração › Manutenção do app › Versões do app:
//   minVersao / minV        versão mínima. Abaixo dela, a tela "Atualize o app para continuar" cobre o app até a pessoa atualizar.
//                           As regras do Firestore também recusam criar proposta, lead e card do TASK vindos de versão abaixo de minV (appV, log.js).
//   forcarId / forcarV ...  pedido de atualização imediata. Aba com versão abaixo de forcarV mostra um aviso e recarrega em 30 s.
//                           Quem já está na versão pedida não é interrompido. Depois de 2 tentativas na mesma aba, para de recarregar sozinho
//                           (ex.: o GitHub Pages ainda não entregou a versão nova) e deixa só o botão.
// A versão da aba vem de window.sgAppVersao (log.js): a do código que está rodando, não a do cache.
// Prévia sem Firebase: window.sgVersaoDemo({ bloqueio: { minVersao, sua } }) ou window.sgVersaoDemo({ forcar: { por, versao, sua, s } }).
(function () {
  'use strict';
  const SEG = 30, JANELA = 24 * 3600e3, TENT = 'sg-forcar-tent';
  const ver = () => window.sgAppVersao || { txt: '', num: 0 };
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let parar = null, bloqueio = null, aviso = null, timer = null, forcarAtual = '';

  const LOGO = '<img class="sg-neg" src="icons/shotgun-logo-negativo.png" alt="Shotgun" width="160" height="35"><img class="sg-pos" src="icons/shotgun-logo.png" alt="Shotgun" width="160" height="35">';
  const ICO = '<svg class="sgic" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>';

  function atualizar(btn) {
    try { window.sgLog && window.sgLog('atualizacao', 'Atualizou pela Manutenção do app', { de: ver().txt }); window.sgLog && window.sgLog.enviar && window.sgLog.enviar(); } catch (e) { /* só log */ }
    if (typeof window.atualizarApp === 'function') window.atualizarApp(btn); else location.reload();
  }

  /* ---------- Versão mínima: tela que cobre o app ---------- */
  function mostrarBloqueio(d, sua) {
    if (!bloqueio) {
      bloqueio = document.createElement('div');
      bloqueio.id = 'sgVerBloqueio'; bloqueio.className = 'sgver-fundo'; bloqueio.setAttribute('role', 'alertdialog'); bloqueio.setAttribute('aria-modal', 'true'); bloqueio.setAttribute('aria-labelledby', 'sgVerBlTit');
      document.body.appendChild(bloqueio);
    }
    bloqueio.innerHTML = `<div class="sgver-card"><div class="sgver-logo">${LOGO}</div>
      <span class="sgver-ico">${ICO}</span>
      <h2 id="sgVerBlTit">Atualize o app para continuar</h2>
      <p>O administrador passou a exigir a versão <b>${esc(d.minVersao)}</b> ou mais nova. Este aparelho está na <b>${esc(sua)}</b>.</p>
      <p class="sgver-dica">Leva poucos segundos. Seus dados ficam salvos no servidor.</p>
      <button type="button" class="primary sgver-btn" id="sgVerBlBtn">Atualizar agora</button></div>`;
    bloqueio.querySelector('#sgVerBlBtn').addEventListener('click', e => atualizar(e.currentTarget));
    document.body.classList.add('sgver-travado');
    try { document.querySelectorAll('dialog[open]').forEach(x => x.close()); } catch (e) { /* ok */ }
    bloqueio.querySelector('#sgVerBlBtn').focus();
  }
  function tirarBloqueio() { if (bloqueio) { bloqueio.remove(); bloqueio = null; } document.body.classList.remove('sgver-travado'); }

  /* ---------- Forçar atualização agora: aviso com contagem ---------- */
  function mostrarAviso(d, sua, s, auto) {
    if (!aviso) {
      aviso = document.createElement('div');
      aviso.id = 'sgVerAviso'; aviso.className = 'sgver-fundo'; aviso.setAttribute('role', 'alertdialog'); aviso.setAttribute('aria-modal', 'true'); aviso.setAttribute('aria-labelledby', 'sgVerAvTit');
      document.body.appendChild(aviso);
    }
    aviso.innerHTML = `<div class="sgver-card"><span class="sgver-ico">${ICO}</span>
      <h2 id="sgVerAvTit">O app vai atualizar</h2>
      <p>${d.forcarPor ? esc(d.forcarPor) + ' pediu' : 'O administrador pediu'} para todos atualizarem para a versão <b>${esc(d.forcarVersao)}</b>. Este aparelho está na <b>${esc(sua)}</b>.</p>
      ${auto ? `<p class="sgver-conta" aria-live="polite">Atualizando em <b id="sgVerSeg">${s}</b> s</p><p class="sgver-dica">Termine o que estiver digitando. Se for preciso, salve antes.</p>`
        : '<p class="sgver-dica">A atualização automática não pegou. Toque no botão para tentar de novo.</p>'}
      <button type="button" class="primary sgver-btn" id="sgVerAvBtn">Atualizar agora</button></div>`;
    aviso.querySelector('#sgVerAvBtn').addEventListener('click', e => { clearInterval(timer); atualizar(e.currentTarget); });
  }
  function contagem(d, sua) {
    clearInterval(timer);
    let t = {}; try { t = JSON.parse(localStorage.getItem(TENT) || '{}'); } catch (e) { /* ok */ }
    const n = t.id === d.forcarId ? t.n || 0 : 0;
    const auto = n < 2;
    let s = SEG; mostrarAviso(d, sua, s, auto);
    if (!auto) return;
    timer = setInterval(() => {
      s--; const el = document.getElementById('sgVerSeg'); if (el) el.textContent = String(Math.max(s, 0));
      if (s > 0) return;
      clearInterval(timer);
      try { localStorage.setItem(TENT, JSON.stringify({ id: d.forcarId, n: n + 1 })); } catch (e) { /* ok */ }
      atualizar(document.getElementById('sgVerAvBtn'));
    }, 1000);
  }
  function tirarAviso() { clearInterval(timer); if (aviso) { aviso.remove(); aviso = null; } }

  /* ---------- Decide o que mostrar ---------- */
  function avaliar(d) {
    const v = ver(); if (!v.num) return; // versão desconhecida: não trava ninguém por engano
    d = d || {};
    if (d.minV && v.num < d.minV) mostrarBloqueio(d, v.txt); else tirarBloqueio();
    const em = d.forcarEm && d.forcarEm.toMillis ? d.forcarEm.toMillis() : 0;
    const pede = d.forcarId && d.forcarV && v.num < d.forcarV && (!em || Date.now() - em < JANELA);
    if (pede && !bloqueio) { if (forcarAtual !== d.forcarId || !aviso) { forcarAtual = d.forcarId; contagem(d, v.txt); } }
    else { if (!pede) forcarAtual = ''; tirarAviso(); }
  }

  window.sgVersaoEntrou = ({ F, db }) => {
    if (parar) { try { parar(); } catch (e) { /* ok */ } parar = null; }
    const v = ver();
    Promise.resolve(v.pronta).then(() => {
      try { parar = F.onSnapshot(F.doc(db, 'publico', 'app'), s => avaliar(s.exists() ? s.data() : null), e => console.warn('[Shotgun] versão mínima: não li publico/app', e && e.code)); }
      catch (e) { console.warn('[Shotgun] versão mínima', e); }
    });
  };
  window.addEventListener('argo-sair', () => { if (parar) { try { parar(); } catch (e) { /* ok */ } parar = null; } tirarBloqueio(); tirarAviso(); });

  window.sgVersaoDemo = o => {
    o = o || {};
    if (o.bloqueio) { tirarAviso(); mostrarBloqueio({ minVersao: o.bloqueio.minVersao }, o.bloqueio.sua); }
    if (o.forcar) { tirarBloqueio(); mostrarAviso({ forcarPor: o.forcar.por, forcarVersao: o.forcar.versao }, o.forcar.sua, o.forcar.s ?? SEG, o.forcar.auto !== false); }
    if (o.limpar) { tirarBloqueio(); tirarAviso(); }
  };
})();
