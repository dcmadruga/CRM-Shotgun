/* Equipe da revenda (Administração › Equipe da revenda), 1.12.21.004
   O gerente da revenda cuida das pessoas da revenda dele, sem depender do ADM:
   - vê a lista (nome, e-mail, telefone, perfil e situação);
   - cadastra vendedor novo (conta no Firebase Authentication + usuarios/{uid} com papel vendedor e a revenda dele);
   - libera, bloqueia e corrige nome e telefone.
   Não muda perfil, revenda, senha nem exclui (isso continua com o ADM). Não mexe em si mesmo, em outro gerente nem em ADM.
   Regras: bloco "Equipe da revenda" do firestore.rules. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NOMES = { vendedor: 'Vendedor', task: 'TASK', fin: 'Financeiro Argo', dir: 'Diretoria', adm: 'Administrador' };
  let F = null, db = null, perfil = null, rev = null, lista = [], carregado = false, msg = '', unsub = null, enviando = false;

  const gerentes = () => (rev && (Array.isArray(rev.gerentes) ? rev.gerentes : rev.gerente ? [rev.gerente] : [])) || [];
  const papeis = u => Array.isArray(u.papeis) && u.papeis.length ? u.papeis : [u.papel || 'vendedor'];
  const ehAdm = u => papeis(u).includes('adm') || u.papel === 'adm';
  const mexe = u => !!perfil && u.uid !== perfil.uid && !ehAdm(u) && !gerentes().includes(u.uid) && !u.excluido;
  const fone = v => String(v || '').replace(/\D/g, '');

  function parar() { if (unsub) unsub(); unsub = null; }
  function ouvir() {
    parar(); if (!F || !perfil || !perfil.revenda) return;
    unsub = F.onSnapshot(F.query(F.collection(db, 'usuarios'), F.where('revenda', '==', perfil.revenda)), qs => {
      lista = qs.docs.map(d => ({ uid: d.id, ...d.data() })).filter(u => !u.excluido).sort((a, b) => String(a.nome || a.email).localeCompare(String(b.nome || b.email), 'pt-BR'));
      carregado = true; desenhar();
    }, e => { carregado = true; msg = 'Não foi possível carregar a equipe (' + (e.code || 'erro') + ').'; desenhar(); });
  }

  function desenhar() {
    const box = $('eqBody'); if (!box) return;
    if (!perfil || !rev) { box.innerHTML = '<p class="hint">Só o gerente de uma revenda vê esta tela.</p>'; return; }
    const linhas = lista.map(u => {
      const pode = mexe(u), ger = gerentes().includes(u.uid), eu = u.uid === perfil.uid;
      const sit = u.desativado ? 'Desativado' : u.ativo ? 'Liberado' : 'Bloqueado';
      return `<div class="eqcard" data-uid="${esc(u.uid)}">
        <label class="ulab">Nome<input data-eq="nome" value="${esc(u.nome || '')}" maxlength="80"${pode ? '' : ' disabled'} aria-label="Nome"></label>
        <label class="ulab">Telefone<input data-eq="fone" value="${esc(u.fone || '')}" inputmode="tel" maxlength="20"${pode ? '' : ' disabled'} aria-label="Telefone"></label>
        <div class="eqinfo"><span class="umail">${esc(u.email || '')}</span><small>${esc(papeis(u).map(p => NOMES[p] || p).join(', '))}${ger ? ' · Gerente' : ''}${eu ? ' · você' : ''}</small></div>
        <div class="eqacts"><span class="pill ${u.desativado ? 'des' : u.ativo ? '' : 'off'}">${sit}</span>${pode && !u.desativado ? `<button type="button" data-eqa="toggle"${u.ativo ? '' : ' class="primary"'}>${u.ativo ? 'Bloquear' : 'Liberar'}</button>` : ''}</div>
      </div>`;
    }).join('');
    box.innerHTML = `
      <p class="hint">Pessoas da revenda <b>${esc(rev.nome || '')}</b>. Você cadastra vendedores, libera, bloqueia e corrige nome e telefone. Mudar perfil, trocar de revenda, senha e excluir continuam com o administrador.</p>
      <div class="eqnovo" role="group" aria-label="Cadastrar vendedor">
        <label class="ulab">Nome<input id="eqNome" autocomplete="off" maxlength="80"></label>
        <label class="ulab">E-mail (login)<input id="eqEmail" type="email" autocomplete="off"></label>
        <label class="ulab">Telefone / WhatsApp<input id="eqFone" inputmode="tel" autocomplete="off"></label>
        <label class="ulab">Senha inicial (mín. 6)<input id="eqSenha" autocomplete="new-password"></label>
        <button type="button" class="primary" id="eqAdd"${enviando ? ' disabled' : ''}>Cadastrar vendedor</button>
      </div>
      <p class="hint" role="status" id="eqMsg">${esc(msg)}</p>
      <div class="eqlista">${carregado ? linhas || '<p class="hint">Ninguém na revenda ainda.</p>' : '<p class="hint">Carregando…</p>'}</div>`;
  }

  async function cadastrar() {
    const nome = $('eqNome').value.trim().replace(/\s+/g, ' '), email = $('eqEmail').value.trim().toLowerCase(), fn = $('eqFone').value.trim(), senha = $('eqSenha').value;
    if (!nome || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { aviso('Informe o nome e um e-mail válido.'); return; }
    if (fone(fn).length < 10) { aviso('Informe o celular com DDD. Ex.: (51) 99999-9999.'); return; }
    if (senha.length < 6) { aviso('A senha inicial precisa ter pelo menos 6 caracteres.'); return; }
    if (!window.sgCriarConta) { aviso('Atualize o app para cadastrar.'); return; }
    enviando = true; aviso('Cadastrando…');
    try {
      const uid = await window.sgCriarConta(email, senha);
      const novo = { nome, email, fone: fn, papel: 'vendedor', papeis: ['vendedor'], ativo: true, trocarSenha: true, revenda: perfil.revenda, criado: F.serverTimestamp(), criadoPor: perfil.uid };
      await F.setDoc(F.doc(db, 'usuarios', uid), novo);
      if (!lista.some(x => x.uid === uid)) lista.push({ uid, ...novo }); // o ouvinte também traz; aqui já aparece na hora
      window.sgLog?.('acao', `Gerente cadastrou ${nome} (${email}) na revenda ${rev.nome || ''}`);
      msg = `${nome} cadastrado. Passe para a pessoa o link do app, o e-mail e a senha inicial. No primeiro acesso o app pede uma senha nova.`;
      ['eqNome', 'eqEmail', 'eqFone', 'eqSenha'].forEach(id => { $(id).value = ''; });
    } catch (e) {
      const c = e.code || e.message || '';
      msg = /email-already-in-use/.test(c) ? 'Este e-mail já tem cadastro no app. Peça ao administrador para colocar a pessoa na sua revenda.'
        : /weak-password/.test(c) ? 'Senha fraca: use pelo menos 6 caracteres.'
          : /permission/.test(c) ? 'O sistema ainda não deixa o gerente cadastrar. Avise o administrador. (' + c + ')'
            : 'Não foi possível cadastrar (' + c + ').';
    } finally { enviando = false; if (window.sgSairConta2) window.sgSairConta2(); }
    desenhar();
  }
  function aviso(t) { msg = t; const m = $('eqMsg'); if (m) m.textContent = t; }

  function ligar() {
    const box = $('eqBody'); if (!box || box._lig) return; box._lig = true;
    box.addEventListener('click', async e => {
      if (e.target.closest('#eqAdd')) { cadastrar(); return; }
      const b = e.target.closest('[data-eqa]'); if (!b) return;
      const u = lista.find(x => x.uid === b.closest('[data-uid]').dataset.uid); if (!u || !mexe(u)) return;
      b.disabled = true;
      try {
        const up = u.ativo ? { ativo: false } : { ativo: true, pendente: false };
        await F.updateDoc(F.doc(db, 'usuarios', u.uid), up);
        window.sgLog?.('acao', `Gerente ${u.ativo ? 'bloqueou' : 'liberou'} ${u.nome || u.email}`);
        msg = u.ativo ? `${u.nome || u.email} bloqueado.` : `${u.nome || u.email} liberado.`; Object.assign(u, up);
      } catch (er) { msg = 'Não foi possível salvar (' + (er.code || 'erro') + ').'; }
      desenhar();
    });
    box.addEventListener('change', async e => {
      const k = e.target.dataset.eq; if (!k) return;
      const u = lista.find(x => x.uid === e.target.closest('[data-uid]').dataset.uid); if (!u || !mexe(u)) return;
      const v = e.target.value.trim().replace(/\s+/g, ' ');
      if (k === 'nome' && !v) { e.target.value = u.nome || ''; aviso('O nome não pode ficar vazio.'); return; }
      try { await F.updateDoc(F.doc(db, 'usuarios', u.uid), { [k]: v }); u[k] = v; aviso('Alteração salva.'); }
      catch (er) { aviso('Não foi possível salvar (' + (er.code || 'erro') + ').'); }
    });
  }

  window.addEventListener('shotgun-crm', e => {
    const d = e.detail || {}; F = d.F; db = d.db; perfil = d.perfil; parar(); lista = []; carregado = false; msg = '';
    const fb = window.argoFb || {};
    rev = fb.gerente && !d.admin ? fb.revenda : null;
    if (!$('viewEquipe') || $('viewEquipe').hidden) return; ligar(); ouvir(); desenhar();
  });
  window.addEventListener('argo-sair', () => { parar(); F = db = perfil = rev = null; lista = []; carregado = false; });
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#tabEquipe')) setTimeout(() => { ligar(); if (!unsub) ouvir(); desenhar(); }); });

  // Prévia sem Firebase: sgEquipeDemo({ perfil, rev, lista, msg })
  window.sgEquipeDemo = o => { perfil = o.perfil; rev = o.rev; lista = o.lista || []; carregado = true; msg = o.msg || ''; ligar(); desenhar(); };
})();
