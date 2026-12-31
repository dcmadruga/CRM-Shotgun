// Consulta de CNPJ (BrasilAPI, CNPJ.ws ou minhareceita, o que responder primeiro), com os dados principais
window.cnpjInfo = async d => {
  d = String(d || '').replace(/\D/g, ''); if (d.length !== 14) return null;
  const js = u => fetch(u, AbortSignal.timeout ? { signal: AbortSignal.timeout(12000) } : {}).then(x => { if (!x.ok) throw 0; return x.json(); });
  const tel = (...v) => v.filter(Boolean).map(x => String(x).replace(/\D/g, '')).filter(x => x.length >= 8)[0] || '';
  const rf = j => j.razao_social ? { ibge: String(j.codigo_municipio_ibge || ''), simples: !!j.opcao_pelo_simples, mei: !!j.opcao_pelo_mei, regime: ((j.regime_tributario || []).slice(-1)[0] || {}).forma_de_tributacao || '', razao: j.razao_social, fantasia: j.nome_fantasia || '', situacao: j.descricao_situacao_cadastral || '', abertura: j.data_inicio_atividade || '', atividade: j.cnae_fiscal_descricao || '', endereco: [[j.descricao_tipo_de_logradouro, j.logradouro].filter(Boolean).join(' '), j.numero, j.complemento, j.bairro].filter(Boolean).join(', '), rua: [j.descricao_tipo_de_logradouro, j.logradouro].filter(Boolean).join(' '), numero: j.numero || '', complemento: j.complemento || '', bairro: j.bairro || '', municipio: j.municipio || '', uf: j.uf || '', cep: j.cep || '', telefone: tel(j.ddd_telefone_1, j.ddd_telefone_2), email: (j.email || '').toLowerCase(), socios: (j.qsa || []).map(x => ({ nome: x.nome_socio || x.nome || '', qual: x.qualificacao_socio || '' })) } : Promise.reject(0);
  const ws = j => { const e = j.estabelecimento || {}, sn = j.simples || {}; return j.razao_social ? { ibge: String((e.cidade || {}).ibge_id || ''), simples: sn.simples === 'Sim', mei: sn.mei === 'Sim', regime: '', razao: j.razao_social, fantasia: e.nome_fantasia || '', situacao: e.situacao_cadastral || '', abertura: e.data_inicio_atividade || '', atividade: (e.atividade_principal || {}).descricao || '', endereco: [[e.tipo_logradouro, e.logradouro].filter(Boolean).join(' '), e.numero, e.complemento, e.bairro].filter(Boolean).join(', '), rua: [e.tipo_logradouro, e.logradouro].filter(Boolean).join(' '), numero: e.numero || '', complemento: e.complemento || '', bairro: e.bairro || '', municipio: (e.cidade || {}).nome || '', uf: (e.estado || {}).sigla || '', cep: e.cep || '', telefone: tel((e.ddd1 || '') + (e.telefone1 || '')), email: (e.email || '').toLowerCase(), socios: (j.socios || []).map(x => ({ nome: x.nome || '', qual: (x.qualificacao_socio || {}).descricao || '' })) } : Promise.reject(0); };
  const r = await Promise.any([js('https://brasilapi.com.br/api/cnpj/v1/' + d).then(rf), js('https://publica.cnpj.ws/cnpj/' + d).then(ws), js('https://minhareceita.org/' + d).then(rf)]).catch(() => null);
  if (r) { r.cnpj = d; Object.keys(r).forEach(k => { if (typeof r[k] === 'string') r[k] = r[k].replace(/\s+/g, ' ').trim(); }); }
  if (r) r.socios = (r.socios || []).map(x => ({ nome: String(x.nome).replace(/\s+/g, ' ').trim(), qual: String(x.qual).replace(/\s+/g, ' ').trim() })).filter(x => x.nome);
  return r;
};
// Login, perfis e tela de usuários (Firebase). Só roda quando firebase-config.js tem apiKey.
const C = window.FIREBASE_CONFIG || {};
if (C.apiKey) iniciar().catch(e => { console.error(e); erroLogin('Não foi possível carregar o login. Verifique a internet e recarregue.'); });

function erroLogin(t) { const b = document.getElementById('loginBox'); if (b) { b.hidden = false; const m = document.getElementById('loginMsg'); m.textContent = t; m.classList.add('erro'); } }

async function iniciar() {
  const V = '10.12.2', base = `https://www.gstatic.com/firebasejs/${V}/`;
  const [{ initializeApp }, A, F0] = await Promise.all([
    import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
  // Log do sistema (log.js): as gravações feitas pelo app passam a ser anotadas no log. O F daqui é passado para todas as telas
  const F = Object.assign({}, window.sgLogEnvolverF ? window.sgLogEnvolverF(F0) : F0);
  /* Diretoria (1.12.21): só consulta. Toda gravação no Firestore é recusada aqui, com a mesma cara de erro das regras
     (code), menos o que é da própria pessoa e do funcionamento do app: presença, log, avisos lidos, tema e foto. */
  {
    // on: Diretoria (recusa tudo); tk: gerente que só consulta o TASK (recusa só os cards do TASK)
    const so = window.argoFbSoLeitura = { on: false, tk: false, uid: '' };
    const TK = /^(tasks|taskTemplates)(\/|$)/;
    const livre = r => { const p = String((r && r.path) || ''); if (!so.on) return !(so.tk && TK.test(p)); return /^(presenca|logs)\//.test(p) || (!!so.uid && ['usuarios/', 'fotos/', 'notifLidas/'].some(c => p === c + so.uid)); };
    const nao = r => { console.warn('[Shotgun] Só consulta: gravação recusada', (r && r.path) || ''); const e = new Error(so.on ? 'O perfil Diretoria só consulta: não grava alterações.' : 'O gerente só consulta o TASK.'); e.code = so.on ? 'Diretoria só consulta' : 'TASK só consulta'; window.sgDirAviso?.(); return e; };
    ['setDoc', 'updateDoc', 'deleteDoc'].forEach(k => { const f = F[k]; F[k] = (r, ...a) => (so.on || so.tk) && !livre(r) ? Promise.reject(nao(r)) : f(r, ...a); });
    { const f = F.addDoc; F.addDoc = (c, ...a) => (so.on && !/^(presenca|logs)$/.test(String((c && c.path) || ''))) || (so.tk && TK.test(String((c && c.path) || ''))) ? Promise.reject(nao(c)) : f(c, ...a); }
    { const f = F.writeBatch; F.writeBatch = (...a) => { const b = f(...a); if (!so.on) return b; const w = { set: () => w, update: () => w, delete: () => w, commit: () => Promise.reject(nao()) }; return w; }; }
    { const f = F.runTransaction; if (f) F.runTransaction = (...a) => so.on ? Promise.reject(nao()) : f(...a); }
  }
  // Manutenção do app: a versão desta aba vai junto da criação de proposta, lead e TASK (log.js). Espera a leitura do sw.js, no máximo 3 s
  try { await Promise.race([window.sgAppVersao && window.sgAppVersao.pronta, new Promise(r => setTimeout(r, 3000))]); } catch (e) { /* segue */ }
  const app = initializeApp(C);
  const auth = A.getAuth(app);
  auth.languageCode = 'pt-BR'; // e-mails do Firebase (nova senha, verificação) em português do Brasil
  // Cache local compartilhado entre as abas (v297): com o padrão de uma aba só, a 2ª aba ficava sem cache e lia tudo do servidor
  let db; try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); } catch (e) { db = F.getFirestore(app); }
  const $ = id => document.getElementById(id);
  const body = document.body;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const PARAM = F.doc(db, 'config', 'parametros');
  let perfil = null;

  const fb = window.argoFb = { admin: false, gerente: false, revenda: null, carregar, publicar };
  // Estados de atuação de uma revenda (siglas válidas, em ordem). É a única fonte dos estados de um usuário.
  const estadosDaRevenda = r => (r && Array.isArray(r.estados) ? r.estados : []).map(u => String(u).toUpperCase()).filter(u => /^[A-Z]{2}$/.test(u)).sort();
  window.sgEstadosDaRevenda = estadosDaRevenda;
  // Gerentes de uma revenda (uids). A revenda pode ter vários: revendas/{id}.gerentes (lista). O campo antigo "gerente" (um uid)
  // continua gravado com o primeiro da lista, para as regras e os aparelhos ainda na versão anterior; revenda sem "gerentes" usa ele.
  const gerentesDe = r => !r ? [] : Array.isArray(r.gerentes) ? [...new Set(r.gerentes.filter(Boolean))] : r.gerente ? [r.gerente] : [];
  const ehGerente = (r, uid) => !!uid && gerentesDe(r).includes(uid);
  const propEncerrada = p => p.status === 'substituida' || (!p.ctAceitoEm && !!p.crmPerdida); // versão antiga ou perdida (sem contrato)
  const camposGerentes = gs => ({ gerentes: gs, gerente: gs[0] || '' });
  window.sgGerentesDe = gerentesDe;
  // Parâmetros Proposta próprios de uma revenda (publicados pelo gerente dela)
  const paramRev = rid => F.doc(db, 'revendas', rid, 'parametros', 'proposta');
  // Valores de base (km, validade, portes, bases de deslocamento) ficam no cadastro da revenda; campo vazio = valor geral
  const BASE_REV = ['vkm', 'validDias', 'bases'];
  // Faixas de porte do posto (tancagem): sempre as gerais dos Parâmetros Proposta, para todas as revendas.
  // Valor antigo gravado na revenda (base.portePeq / base.porteMed) ou nos parâmetros dela é ignorado.
  const PORTE_GERAL = ['portePeq', 'porteMed'];
  // Logo da revenda (cabeçalho do PDF): vem só do cadastro da revenda; quem não tem revenda fica sem
  const LOGO_REV = ['logoRev', 'logoRevW', 'logoRevH'];
  // A revenda pode ter dois logos: base.logoRev (fundo escuro, o que vai no cabeçalho escuro do PDF) e base.logoRevClaro (fundo branco).
  // Onde o fundo é escuro usa o de fundo escuro; sem ele, o de fundo branco (e vice-versa). Marcada "sem logo", nenhum.
  const logoRevEf = b => { if (!b || b.semLogo) return null; if (b.logoRev) return { logoRev: b.logoRev, logoRevW: b.logoRevW, logoRevH: b.logoRevH }; if (b.logoRevClaro) return { logoRev: b.logoRevClaro, logoRevW: b.logoRevClaroW, logoRevH: b.logoRevClaroH }; if (b.logoRevTransp) return { logoRev: b.logoRevTransp, logoRevW: b.logoRevTranspW, logoRevH: b.logoRevTranspH }; return null; };
  const aplicarLogoRev = (c, b) => { const e = logoRevEf(b); LOGO_REV.forEach(k => { if (e && e[k] !== undefined) c[k] = e[k]; else delete c[k]; });
    // 1.12.10.021: o cabeçalho do PDF passou a ter fundo claro: leva também o logo de fundo branco, que tem preferência lá
    // 1.12.10.023: e o logo com fundo transparente (base.logoRevTransp), o primeiro da fila no cabeçalho claro
    ['logoRevClaro', 'logoRevTransp'].forEach(f => { const tem = b && !b.semLogo && b[f];
      [f, f + 'W', f + 'H'].forEach(k => { if (tem && b[k] !== undefined) c[k] = b[k]; else delete c[k]; }); }); };
  // Tipos de logo da revenda: claro (fundo branco), escuro (fundo escuro) e transp (fundo transparente). Botões: up/del, upc/delc, upt/delt
  const LOGO_TIPO = { claro: 'logoRevClaro', escuro: 'logoRev', transp: 'logoRevTransp' };
  const LOGO_NOME = { claro: 'fundo branco', escuro: 'fundo escuro', transp: 'fundo transparente' };
  const tipoLogo = t => t === true ? 'claro' : (t === 'claro' || t === 'transp') ? t : 'escuro';
  const tipoDoBotao = c => /c$/.test(c) ? 'claro' : /t$/.test(c) ? 'transp' : 'escuro';
  const ehBotaoUp = c => c === 'up' || c === 'upc' || c === 'upt', ehBotaoDel = c => c === 'del' || c === 'delc' || c === 'delt';
  // Logo no topo da tela (logo-topo.js). Sem conexão para ler a revenda, usa o que ficou guardado nos parâmetros deste aparelho.
  const pintarLogoTopo = () => window.sgLogoTopo.pintar(fb.revenda ? fb.revenda.base : perfil && perfil.revenda ? CFG : null).catch(e => console.warn('logo no topo', e));
  const comBaseRev = c => { fb.geral = BASE_REV.reduce((o, k) => (o[k] = c[k], o), {}); const b = (fb.revenda && fb.revenda.base) || {}; aplicarLogoRev(c, b); fb.tplSemRev = c.templates; fb.refsSemRev = c.refs; if (!fb.revenda) return c; if (Array.isArray(b.templates)) c.templates = JSON.parse(JSON.stringify(b.templates)); if (Array.isArray(b.refs)) c.refs = JSON.parse(JSON.stringify(b.refs)); BASE_REV.forEach(k => { if (b[k] !== undefined && b[k] !== null && String(b[k]).trim() !== '') c[k] = b[k]; }); return c; };

  /* ---------- Login ---------- */
  const box = $('loginBox'), lmsg = (t, erro) => { const m = $('loginMsg'); m.textContent = t; m.classList.toggle('erro', !!erro); };
  function mostrarLogin(t) { body.classList.add('locked'); box.hidden = false; if (t) lmsg(t); setTimeout(() => $('l-email').focus(), 50); }
  $('loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('l-email').value.trim(), senha = $('l-senha').value;
    if (!email || !senha) { lmsg('Informe e-mail e senha.', true); sgFalta(!email ? 'l-email' : 'l-senha'); return; }
    if (modoCad) {
      // Me cadastrar: cria a conta e segue para a tela de cadastro (nome, estado e selfie), que fica aguardando liberação
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { lmsg('Digite um e-mail válido.', true); return; }
      if (senha.length < 6) { lmsg('A senha precisa ter pelo menos 6 caracteres.', true); return; }
      if (senha !== $('l-conf').value) { lmsg('As duas senhas não são iguais. Digite de novo.', true); return; }
      $('btnLogin').disabled = true; lmsg('Criando sua conta…');
      try { await A.createUserWithEmailAndPassword(auth, email.toLowerCase(), senha); $('l-senha').value = ''; $('l-conf').value = ''; modoCadastro(false); }
      catch (err) {
        let c = err.code || '';
        if (/email-already-in-use/.test(c)) {
          // A conta já existe (ex.: um cadastro começado antes e não terminado): entra com a mesma senha e segue o fluxo
          try { senhaDigitada = senha; await A.signInWithEmailAndPassword(auth, email, senha); $('l-senha').value = ''; $('l-conf').value = ''; modoCadastro(false); return; }
          catch (e2) {
            c = e2.code || '';
            if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) { modoCadastro(false); lmsg('Esse e-mail já tem conta, mas a senha não confere. Digite a senha certa e toque em "Entrar", ou use "Esqueci minha senha" para criar uma nova.', true); return; }
          }
        }
        lmsg(/too-many-requests/.test(c) ? 'Muitas tentativas. Espere alguns minutos ou use "Esqueci minha senha".' :
          /invalid-email/.test(c) ? 'Digite um e-mail válido.' : /weak-password/.test(c) ? 'Senha fraca: use pelo menos 6 caracteres.' :
          /operation-not-allowed|admin-restricted/.test(c) ? 'O cadastro pelo app não está ativado. Fale com o administrador.' :
          /network/.test(c) ? 'Sem internet. Conecte-se para se cadastrar.' : 'Não foi possível criar a conta (' + c + ').', true);
      } finally { $('btnLogin').disabled = false; }
      return;
    }
    $('btnLogin').disabled = true; lmsg('Entrando…');
    try { senhaDigitada = senha; entrouComSenha = true; await A.signInWithEmailAndPassword(auth, email, senha); $('l-senha').value = ''; }
    catch (err) {
      const c = err.code || '';
      lmsg(/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c) ? 'E-mail ou senha incorretos.' :
        /too-many-requests/.test(c) ? 'Muitas tentativas. Espere alguns minutos ou use "Esqueci minha senha".' :
        /network/.test(c) ? 'Sem internet. Conecte-se para entrar.' : 'Não foi possível entrar (' + c + ').', true);
    } finally { $('btnLogin').disabled = false; }
  });
  let modoCad = false;
  function modoCadastro(on) {
    modoCad = on; $('l-confBox').hidden = !on; $('btnEsqueci').hidden = on;
    $('btnLogin').textContent = on ? 'Criar conta' : 'Entrar';
    $('l-senha').autocomplete = on ? 'new-password' : 'current-password';
    $('loginAltTxt').textContent = on ? 'Já tem acesso?' : 'Ainda não tem acesso?';
    $('btnCadastrar').textContent = on ? 'Entrar' : 'Me cadastrar';
    lmsg(on ? 'Crie sua conta com seu e-mail e uma senha. Depois você preenche nome, estado de atuação e uma selfie, e o administrador libera o acesso.' : 'Entre com o seu e-mail e a sua senha.');
    setTimeout(() => $('l-email').focus(), 50);
  }
  $('btnCadastrar').addEventListener('click', () => modoCadastro(!modoCad));
  // Esqueci minha senha (1.12.11): o cartão troca o login por um passo que mostra, em destaque, para qual e-mail vai o link.
  // Com e-mail válido digitado, envia direto e mostra "Confira o seu e-mail". Sem e-mail (ou inválido), pede o e-mail antes.
  const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
  let esqEspera = 0, esqTimer = null;
  function esqEtapa(et) { // '' (volta ao login) | 'pedir' | 'enviado'
    $('loginForm').classList.toggle('esq', !!et);
    $('esqPedir').hidden = et !== 'pedir'; $('esqEnviado').hidden = et !== 'enviado';
    if (et === 'pedir') setTimeout(() => $('esq-email').focus(), 50);
    if (!et) { clearInterval(esqTimer); lmsg('Entre com o seu e-mail e a sua senha.'); setTimeout(() => $('l-email').focus(), 50); }
  }
  const esqMsg = (t, erro) => { const m = $('esqMsg'); m.textContent = t || ''; m.classList.toggle('erro', !!erro); };
  function esqContagem() { // espera 60 s antes de reenviar, para não cair no limite de envios do servidor
    const b = $('btnEsqReenviar'); esqEspera = 60; clearInterval(esqTimer);
    const pinta = () => { b.disabled = esqEspera > 0; b.textContent = esqEspera > 0 ? `Reenviar em ${esqEspera} s` : 'Reenviar e-mail'; };
    pinta(); esqTimer = setInterval(() => { esqEspera--; pinta(); if (esqEspera <= 0) clearInterval(esqTimer); }, 1000);
  }
  async function esqEnviar(email) {
    email = String(email || '').trim().toLowerCase();
    if (!email) { esqEtapa('pedir'); esqMsg(''); sgFalta('esq-email'); return; }
    if (!emailOk(email)) { esqEtapa('pedir'); $('esq-email').value = email; esqMsg('Esse e-mail não parece certo. Confira e tente de novo.', true); sgFalta('esq-email'); return; }
    const b = $('btnEsqEnviar'); b.disabled = true; esqMsg('Enviando…');
    try {
      await A.sendPasswordResetEmail(auth, email);
      $('esqMailTxt').textContent = email; $('l-email').value = email; esqMsg(''); esqEtapa('enviado'); esqContagem();
    } catch (err) {
      const c = err.code || '';
      esqEtapa('pedir'); $('esq-email').value = email;
      esqMsg(/user-not-found/.test(c) ? 'Não achamos conta com esse e-mail. Confira se digitou certo.' :
        /invalid-email/.test(c) ? 'Esse e-mail não parece certo. Confira e tente de novo.' :
        /too-many-requests/.test(c) ? 'Muitos pedidos seguidos. Espere alguns minutos e tente de novo.' :
        /network/.test(c) ? 'Sem internet. Conecte-se e tente de novo.' : 'Não foi possível enviar (' + (c || 'erro') + ').', true);
    } finally { b.disabled = false; }
  }
  $('btnEsqueci').addEventListener('click', () => {
    const email = $('l-email').value.trim();
    if (!emailOk(email)) { $('esq-email').value = email; esqMsg(''); esqEtapa('pedir'); return; }
    esqEnviar(email);
  });
  $('btnEsqEnviar').addEventListener('click', () => esqEnviar($('esq-email').value));
  $('esq-email').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); esqEnviar($('esq-email').value); } });
  $('btnEsqReenviar').addEventListener('click', () => { if (esqEspera <= 0) esqEnviar($('esqMailTxt').textContent); });
  $('btnEsqCorrigir').addEventListener('click', () => { $('esq-email').value = $('esqMailTxt').textContent; esqMsg(''); esqEtapa('pedir'); });
  ['btnEsqVoltar1', 'btnEsqVoltar2'].forEach(id => $(id).addEventListener('click', () => esqEtapa('')));
  $('btnSair').addEventListener('click', () => { if (como) { window.sgComo.voltar().catch(err => { faixaComo(null); sair('botao'); }); return; } sair('botao'); });

  /* ---------- Sessão: descobre e mostra por que a pessoa foi deslogada ---------- */
  // Toda saída feita pelo app passa por sair(motivo), que anota o motivo no aparelho (as outras abas também leem).
  // Se a sessão cair sem essa anotação, o app testa o login guardado no servidor para saber se foi o servidor
  // (senha trocada, conta desativada ou apagada) ou o navegador (sessão apagada do aparelho, outra aba).
  const SAIDA_KEY = 'sg-saida', LOG_KEY = 'sg-sessao-log', ABA = Math.random().toString(36).slice(2, 10);
  async function sair(motivo) {
    try { localStorage.setItem(SAIDA_KEY, JSON.stringify({ motivo, t: Date.now(), aba: ABA })); } catch (e) { /* sem storage */ }
    // Log do sistema: anota a saída e envia a fila enquanto o login ainda vale (espera no máximo 1,5 s)
    try { window.sgLog?.('sessao', 'Saiu do app (' + (MOTIVO_TXT[motivo] || motivo) + ')', { motivo }, { uid: auth.currentUser?.uid || '' }); await window.sgLogEnviarJa?.(1500); } catch (e) { /* só log */ }
    return A.signOut(auth);
  }
  /* ---------- Entrar como outro usuário (só ADM) ---------- */
  // O ADM abre o app como um vendedor, gerente ou TASK, sem a senha. O servidor (functions/index.js: entrarComo, voltarAdm) gera um
  // login do usuário com a marca comoAdm no token: as regras do banco tratam a sessão como a dele e o que for gravado fica no nome dele.
  // A faixa roxa no topo mostra quem está vendo como quem e volta para o ADM sem senha. Passo a passo e limites: docs/entrar-como.md
  let como = null; // { adm, admNome, em } quando esta sessão veio do "Entrar como"
  let fnsComo = null;
  async function chamarComo(nome, dados) {
    if (window.sgComoServidor) return window.sgComoServidor(nome, dados); // capturas
    if (!fnsComo) fnsComo = import(base + 'firebase-functions.js').then(Fx => ({ Fx, f: Fx.getFunctions(app, 'us-central1') })).catch(e => { fnsComo = null; throw e; });
    let Fx, f; try { ({ Fx, f } = await fnsComo); } catch (e) { throw new Error('Sem conexão com o servidor. Confira a internet e tente de novo.'); }
    try { return (await Fx.httpsCallable(f, nome, { timeout: 30000 })(dados)).data; }
    catch (e) {
      const c = String(e && e.code || '');
      if (c === 'functions/not-found' || (c === 'functions/internal' && /internal/i.test(e.message))) throw new Error('O "Entrar como" ainda não está ativo no servidor. Ele é publicado sozinho logo depois do merge; tente de novo em alguns minutos.');
      throw new Error(e && e.message ? e.message : 'Não foi possível concluir.');
    }
  }
  async function trocarConta(token) {
    try { await window.sgLogEnviarJa?.(1500); } catch (e) { /* só log */ }
    await A.signInWithCustomToken(auth, token);
    location.reload(); // recomeça a tela do zero com o novo login (as outras abas recarregam sozinhas: ver onAuthStateChanged)
  }
  function faixaComo(info) {
    let f = $('comoFaixa');
    if (!info) { if (f) f.remove(); body.classList.remove('vendo-como'); return; }
    if (!f) {
      f = document.createElement('div'); f.id = 'comoFaixa'; f.className = 'comofaixa'; f.setAttribute('role', 'status');
      body.prepend(f);
      f.addEventListener('click', async e => {
        const b = e.target.closest('button'); if (!b) return;
        b.disabled = true; const m = f.querySelector('.comomsg'); if (m) m.textContent = 'Voltando para o ADM…';
        try { await window.sgComo.voltar(); }
        catch (err) { b.disabled = false; if (m) m.textContent = err.message || 'Não foi possível voltar.'; }
      });
    }
    f.innerHTML = `<div class="wrap"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`
      + `<p><b>Você está vendo como ${esc(info.nome)}</b><span class="comodet">${esc(info.det || '')}</span>`
      + `<span class="comomsg">O que você gravar aqui fica no nome de ${esc(info.primeiro || info.nome)}. Entrou pelo ADM ${esc(info.admNome || '')}.</span></p>`
      + `<button type="button">Voltar para o ADM</button></div>`;
    body.classList.add('vendo-como');
  }
  window.sgComo = {
    ativo: () => !!como,
    async entrar(uid) {
      if (!fb.admin || como) throw new Error('Só o administrador pode entrar como outro usuário.');
      const r = await chamarComo('entrarComo', { alvo: uid });
      await trocarConta(r.token);
    },
    async voltar() { const r = await chamarComo('voltarAdm', {}); await trocarConta(r.token); },
    faixa: faixaComo // capturas
  };
  let userAtual = null, entrouEm = 0, erroToken = null, restauradas = [], entrouComSenha = false;
  // Log do sistema: liga o envio com o login e anota a entrada (com e-mail e senha, ou o app aberto com o login guardado)
  function logEntrou(user) {
    try {
      // No Entrar como, tudo o que esta sessão registrar no log sai como "Jaime (ADM Diego)"
      window.sgLogEntrou?.({ F: F0, db, uid: user.uid, nome: (perfil?.nome || user.email || '') + (como ? ' (ADM ' + como.admNome + ')' : '') });
      window.sgVersaoEntrou?.({ F: F0, db, uid: user.uid, admin: !!fb.admin }); // versão mínima e Forçar atualização (versao-app.js)
      window.sgLog?.('sessao', como ? 'Aberto pelo ADM ' + como.admNome + ' (Entrar como)' : entrouComSenha ? 'Entrou com e-mail e senha' : 'Abriu o app (login guardado)', { perfis: (Array.isArray(perfil?.papeis) && perfil.papeis.length ? perfil.papeis : [perfil?.papel || '']).join(', ') });
      entrouComSenha = false;
    } catch (e) { /* só log */ }
  }
  // Abas do Shotgun abertas neste navegador (só as da versão 282 em diante respondem): entra no registro da queda
  let canal = null; try { canal = new BroadcastChannel('sg-abas'); } catch (e) { /* navegador antigo */ }
  const versaoAba = () => ((document.getElementById('versaoApp') || {}).textContent || '').replace(/\D*(\d+(?:\.\d+)*).*/, '$1');
  if (canal) canal.onmessage = ev => { if (ev.data?.q === 'quem' && ev.data.de !== ABA) canal.postMessage({ r: 'eu', de: ABA, para: ev.data.de, versao: versaoAba(), uid: auth.currentUser?.uid || '', visivel: document.visibilityState }); };
  function contarAbas() {
    if (!canal) return Promise.resolve([]);
    const abas = [], ouvir = ev => { if (ev.data?.r === 'eu' && ev.data.para === ABA) abas.push({ versao: ev.data.versao, logada: !!ev.data.uid, visivel: ev.data.visivel }); };
    canal.addEventListener('message', ouvir); canal.postMessage({ q: 'quem', de: ABA });
    return new Promise(r => setTimeout(() => { canal.removeEventListener('message', ouvir); r(abas); }, 400));
  }
  const MOTIVO_TXT = { botao: 'alguém tocou em Sair', senha: 'saída na troca de senha', foto: 'saída na tela da selfie', cadastro: 'cadastro enviado para liberação', inativo: 'acesso bloqueado ou aguardando liberação' };
  const ERRO_TXT = c => /user-token-expired|token-expired|credential/.test(c) ? 'a senha da conta foi trocada (ou o acesso foi renovado pelo administrador). Entre com a senha atual.'
    : /user-disabled/.test(c) ? 'a conta foi desativada no Firebase.' : /user-not-found/.test(c) ? 'a conta não existe mais no Firebase.'
    : /invalid-refresh-token|invalid-user-token/.test(c) ? 'o login guardado no aparelho deixou de valer.' : 'o servidor recusou o login guardado (' + c + ').';
  const hora = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  // Confere o login de tempos em tempos e quando a tela volta a aparecer: guarda o erro, se o servidor recusar
  async function conferirToken() { const u = auth.currentUser; if (!u) return; try { await u.getIdToken(); } catch (e) { erroToken = { code: e.code || String(e.message || e), t: Date.now() }; } }
  setInterval(conferirToken, 5 * 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') conferirToken(); });
  async function motivoQueda(u) {
    let saida = null; try { saida = JSON.parse(localStorage.getItem(SAIDA_KEY) || 'null'); } catch (e) { /* sem storage */ }
    if (saida && Date.now() - saida.t < 30000) {
      if (saida.aba === ABA) return { tipo: 'app', motivo: saida.motivo, msg: saida.motivo === 'botao' ? '' : null };
      return { tipo: 'outra-aba', motivo: saida.motivo, msg: 'Sua sessão foi encerrada em outra aba ou janela do Shotgun aberta neste navegador (' + (MOTIVO_TXT[saida.motivo] || saida.motivo) + '). Entre de novo.' };
    }
    if (erroToken && Date.now() - erroToken.t < 10 * 60000) return { tipo: 'servidor', motivo: erroToken.code, msg: 'Sua sessão foi encerrada porque ' + ERRO_TXT(erroToken.code) };
    // Sem anotação: pergunta ao servidor se o login que estava na tela ainda vale
    let code = '';
    try { await Promise.race([u.getIdToken(true), new Promise((_, r) => setTimeout(() => r({ code: 'tempo' }), 8000))]); code = 'valido'; }
    catch (e) { code = e.code || 'erro'; }
    if (code === 'valido') {
      // O login ainda vale: devolve a sessão ao navegador sozinho, sem mandar a pessoa para a tela de login.
      // Limite de 3 vezes em 10 min, para não brigar com algo que esteja apagando a sessão em loop.
      restauradas = restauradas.filter(t => Date.now() - t < 10 * 60000);
      if (restauradas.length < 3 && !auth.currentUser) {
        try { await A.updateCurrentUser(auth, u); restauradas.push(Date.now()); return { tipo: 'restaurada', motivo: 'sessao-apagada', abas: await contarAbas(), msg: null }; }
        catch (e) { console.warn('[Shotgun] não deu para restaurar a sessão', e); }
      }
      return { tipo: 'navegador', motivo: 'sessao-apagada', msg: 'Sua sessão foi apagada deste navegador às ' + hora(Date.now()) + ', mas o login continuava valendo no servidor. Isso acontece quando outra aba do Shotgun entra com outra conta, ou quando o navegador ou uma extensão limpa os dados do site. Entre de novo.' };
    }
    if (/network|tempo/.test(code) || !navigator.onLine) return { tipo: 'desconhecido', motivo: code, msg: 'Sua sessão foi encerrada às ' + hora(Date.now()) + ' e não deu para confirmar o motivo (sem internet). Entre de novo.' };
    return { tipo: 'servidor', motivo: code, msg: 'Sua sessão foi encerrada porque ' + ERRO_TXT(code) };
  }
  function anotarQueda(q) {
    try {
      const log = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
      log.unshift({ quando: new Date().toISOString(), tipo: q.tipo, motivo: q.motivo, outrasAbas: q.abas || [], minutosLogado: Math.round((Date.now() - entrouEm) / 60000), visivel: document.visibilityState, online: navigator.onLine, versao: (document.getElementById('versaoApp') || {}).textContent || '' });
      localStorage.setItem(LOG_KEY, JSON.stringify(log.slice(0, 20)));
    } catch (e) { /* sem storage */ }
    console.warn('[Shotgun] sessão encerrada', q);
    // Log do sistema: a queda vai para o servidor quando a pessoa entrar de novo (a fila fica no aparelho até lá)
    const QTXT = { restaurada: 'Sessão apagada do navegador e restaurada sozinha', navegador: 'Sessão apagada do navegador', 'outra-aba': 'Sessão encerrada em outra aba', servidor: 'Sessão encerrada pelo servidor', desconhecido: 'Sessão encerrada sem motivo confirmado (sem internet)' };
    if (q.tipo !== 'app') try { window.sgLog?.('sessao', (QTXT[q.tipo] || 'Sessão encerrada') + (q.motivo ? ' (' + q.motivo + ')' : ''), { tipo: q.tipo, motivo: q.motivo || '', outrasAbas: (q.abas || []).length, minutosLogado: Math.round((Date.now() - entrouEm) / 60000), visivel: document.visibilityState, online: navigator.onLine, trilha: window.sgLog.trilha() }, { uid: q.uid || '' }); } catch (e) { /* só log */ }
  }
  window.shotgunSessaoLog = () => { try { return JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); } catch (e) { return []; } };

  /* ---------- Troca de senha obrigatória no primeiro acesso ---------- */
  let senhaDigitada = '', trocaOk = null;
  const sbox = $('senhaBox'), smsg = t => { $('senhaMsg').textContent = t };
  function exigirTroca() {
    box.hidden = true; body.classList.add('locked'); sbox.hidden = false;
    $('s-nova').value = ''; $('s-conf').value = '';
    setTimeout(() => $('s-nova').focus(), 50);
    return new Promise(res => { trocaOk = res; });
  }
  $('btnSenhaSair').addEventListener('click', () => { sbox.hidden = true; trocaOk = null; sair('senha'); });
  $('senhaForm').addEventListener('submit', async e => {
    e.preventDefault();
    const nova = $('s-nova').value, conf = $('s-conf').value;
    if (nova.length < 6) { smsg('A nova senha precisa ter pelo menos 6 caracteres.'); return; }
    if (nova !== conf) { smsg('As duas senhas não são iguais. Digite de novo.'); return; }
    if (senhaDigitada && nova === senhaDigitada) { smsg('A nova senha tem que ser diferente da senha inicial.'); return; }
    const u = auth.currentUser; if (!u) return;
    $('btnSenha').disabled = true; smsg('Salvando…');
    try {
      await A.updatePassword(u, nova);
      await F.updateDoc(F.doc(db, 'usuarios', u.uid), { trocarSenha: false, senhaTrocadaEm: F.serverTimestamp() });
      senhaDigitada = ''; sbox.hidden = true;
      const r = trocaOk; trocaOk = null; if (r) r();
    } catch (err) {
      const c = err.code || '';
      smsg(/requires-recent-login/.test(c) ? 'Por segurança, saia e entre de novo com a senha inicial para trocar.' :
        /weak-password/.test(c) ? 'Senha fraca: use pelo menos 6 caracteres.' :
        /network|unavailable/.test(c) ? 'Sem internet. Conecte-se e tente de novo.' : 'Não foi possível trocar a senha (' + c + ').');
    } finally { $('btnSenha').disabled = false; }
  });

  /* ---------- Cadastro no primeiro acesso: nome completo e foto do rosto ---------- */
  // Os Estados de atuação não são mais da pessoa: vêm da revenda dela (Administração → Revendas).
  const fbox = $('fotoBox'), fmsg = (t, ok) => { const m = $('fotoMsg'); m.textContent = t || ''; m.classList.toggle('ok', !!ok); };
  const nomeCompleto = n => String(n || '').trim().split(/\s+/).filter(p => p.length >= 2).length >= 2;
  const limpaNome = n => String(n || '').replace(/\s+/g, ' ').trim();
  // Telefone / WhatsApp: máscara (00) 00000-0000; se colarem com +55, tira o 55
  const foneDig = v => { let d = String(v || '').replace(/\D/g, ''); if (d.length > 11 && d.startsWith('55')) d = d.slice(2); if (d.length > 11 && d.startsWith('0')) d = d.replace(/^0+/, ''); return d.slice(0, 11); };
  const foneFmt = v => { const d = foneDig(v); if (!d) return ''; if (d.length <= 2) return '(' + d; const n = d.slice(2), corte = d.length === 11 ? 5 : 4; return '(' + d.slice(0, 2) + ') ' + n.slice(0, corte) + (n.length > corte ? '-' + n.slice(corte) : ''); };
  const foneOk = v => { const d = foneDig(v); return (d.length === 10 || d.length === 11) && +d.slice(0, 2) >= 11 && (d.length === 10 || d[2] === '9'); };
  $('cadFone').addEventListener('input', e => { const el = e.target, f = foneFmt(el.value); if (el.value !== f) el.value = f; });
  let fotoOk = null, fotoStream = null, fotoDado = '', fotoVerif = null, cadCtx = null, vigia = null, camVez = 0, fotoRelogio = 0;
  // Verificação do rosto (rosto.js): tira a foto sozinho com um rosto só, centralizado, de frente e parado
  const rosto = () => import('./rosto.js');
  const guia = (t, fase) => { $('fotoGuia').textContent = t || ''; const a = $('fotoArea'); a.classList.toggle('is-pronto', fase === 'pronto'); };
  const pararCam = () => { camVez++; clearTimeout(fotoRelogio); $('btnFotoTirar').hidden = true; if (vigia) vigia.parar(); vigia = null; if (fotoStream) fotoStream.getTracks().forEach(t => t.stop()); fotoStream = null; };
  function modoFoto(tirada) { $('fotoVideo').hidden = tirada; $('fotoPrev').hidden = !tirada; $('btnFotoRefazer').hidden = !tirada; $('fotoArea').classList.remove('is-tirada'); if (tirada) { guia(''); $('fotoCx').querySelector('.anelNum')?.remove(); $('fotoOval').textContent = ''; } }
  async function ligarCam() {
    pararCam(); const vez = camVez;
    modoFoto(false); fotoDado = ''; fotoVerif = null; fmsg(''); $('fotoArqBox').hidden = true;
    guia('Abrindo a câmera…');
    try { fotoStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } }, audio: false }); }
    catch (e) { if (vez !== camVez) return; guia(''); $('fotoArqBox').hidden = false; fmsg('Não foi possível abrir a câmera. Libere a câmera no navegador ou use "Enviar uma foto".'); return; }
    if (vez !== camVez) { fotoStream.getTracks().forEach(t => t.stop()); return; }
    $('fotoVideo').srcObject = fotoStream; guia('Preparando a verificação do rosto…');
    // Se a foto não sair sozinha (aparelho em que a detecção do rosto não funciona), a pessoa pode tirar no botão
    fotoRelogio = setTimeout(() => { if (vez !== camVez) return; $('btnFotoTirar').hidden = false; if (!$('fotoMsg').textContent) fmsg('A foto não saiu sozinha? Enquadre o rosto e toque em Tirar foto.', true); }, 10000);
    try {
      const r = await rosto(), v = await r.vigiar($('fotoVideo'), e => guia(e.txt, e.fase), () => tirarFoto(true), r.anel($('fotoOval'), $('fotoCx')));
      if (vez !== camVez) v.parar(); else vigia = v;
    } catch (e) { if (vez !== camVez) return; console.error(e); guia(''); fmsg('Não foi possível carregar a verificação do rosto. Confira a internet e toque em "Tentar de novo".'); $('btnFotoRefazer').hidden = false; $('btnFotoRefazer').textContent = 'Tentar de novo'; }
  }
  // Recorta o centro em quadrado e reduz para 360 px em JPEG
  function reduzir(src, w, h, espelhar) {
    const lado = Math.min(w, h), c = document.createElement('canvas'); c.width = c.height = 360; const g = c.getContext('2d');
    if (espelhar) { g.translate(360, 0); g.scale(-1, 1); }
    g.drawImage(src, (w - lado) / 2, (h - lado) / 2, lado, lado, 0, 0, 360, 360);
    return c.toDataURL('image/jpeg', 0.82);
  }
  // ctx: { user, perfil (null = ainda não tem cadastro), foto (b64 já salvo ou '') }
  function exigirCadastro(ctx) {
    cadCtx = ctx; const p = ctx.perfil || {};
    box.hidden = true; body.classList.add('locked'); fbox.hidden = false; fmsg('');
    const novo = !ctx.perfil;
    $('cadTitulo').textContent = novo ? 'Crie seu cadastro' : 'Complete seu cadastro';
    $('cadIntro').textContent = novo ? `Primeiro acesso com ${ctx.user.email}. Preencha seus dados e envie: o administrador confere e libera o seu acesso.` : 'Antes de entrar, confirme seus dados. É rápido e só acontece uma vez.';
    $('btnFotoSalvar').textContent = novo ? 'Enviar cadastro' : 'Salvar e entrar';
    $('cadNome').value = nomeCompleto(p.nome) ? p.nome : '';
    // Telefone só no cadastro novo (quem já tem cadastro tem o telefone ajustado pelo administrador em Usuários)
    $('cadFoneBloco').hidden = !novo; $('cadFone').value = foneFmt(p.fone);
    $('fotoAceite').checked = !!ctx.foto;
    if (ctx.foto) { pararCam(); fotoDado = ctx.foto; $('fotoPrev').src = ctx.foto; modoFoto(true); } else ligarCam();
    setTimeout(() => { if (!$('cadNome').value) $('cadNome').focus(); }, 50);
    return new Promise(res => { fotoOk = res; });
  }
  // Chamada pelo rosto.js quando o rosto está enquadrado e parado
  function tirarFoto(conferida) {
    const v = $('fotoVideo'); if (!v.videoWidth) return;
    fotoDado = reduzir(v, v.videoWidth, v.videoHeight, true); fotoVerif = { origem: 'camera', rosto: conferida, vivacidade: false };
    $('fotoPrev').src = fotoDado; pararCam(); modoFoto(true); $('fotoArea').classList.add('is-tirada'); guia('Foto tirada. Se não gostou, tire outra.'); fmsg('');
  }
  $('btnFotoTirar').addEventListener('click', () => tirarFoto(false));
  $('btnFotoRefazer').addEventListener('click', () => { $('btnFotoRefazer').textContent = 'Tirar outra'; ligarCam(); });
  // Sem câmera: a foto enviada também precisa ter um rosto só, inteiro e de frente (só aparece quando a câmera não abre)
  $('fotoArq').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return; const img = new Image(); e.target.value = '';
    img.onload = async () => {
      fmsg('Conferindo o rosto na foto…', true);
      let r; try { r = await (await rosto()).conferirFoto(img); } catch (err) { console.error(err); r = { ok: false, txt: 'Não foi possível conferir a foto. Confira a internet e tente de novo.' }; }
      if (!r.ok) { URL.revokeObjectURL(img.src); fmsg(r.txt + ' A foto precisa mostrar o seu rosto, de frente.'); return; }
      fotoDado = reduzir(img, img.naturalWidth, img.naturalHeight, false); fotoVerif = { origem: 'arquivo', rosto: true, vivacidade: false };
      URL.revokeObjectURL(img.src); $('fotoPrev').src = fotoDado; pararCam(); modoFoto(true); fmsg('');
    };
    img.onerror = () => fmsg('Esse arquivo não é uma imagem válida.'); img.src = URL.createObjectURL(f);
  });
  $('btnFotoSair').addEventListener('click', () => { pararCam(); fbox.hidden = true; fotoOk = null; cadCtx = null; sair('foto'); });
  $('btnFotoSalvar').addEventListener('click', async () => {
    const ctx = cadCtx, u = auth.currentUser; if (!ctx || !u) return;
    const nome = limpaNome($('cadNome').value);
    if (!nomeCompleto(nome)) { fmsg('Digite seu nome completo (nome e sobrenome).'); sgFalta('cadNome', { msg: 'Digite o nome completo (nome e sobrenome).' }); return; }
    const fone = foneFmt($('cadFone').value);
    if (!ctx.perfil && !foneOk(fone)) { fmsg('Digite seu celular com DDD, o número do WhatsApp. Ex.: (51) 99999-9999.'); sgFalta('cadFone', { msg: 'Digite o celular com DDD. Ex.: (51) 99999-9999.' }); return; }
    if (!fotoDado) { fmsg('Tire uma foto do rosto (ou envie uma) para continuar.'); return; }
    if (!$('fotoAceite').checked) { fmsg('Marque a autorização da foto para continuar.'); return; }
    $('btnFotoSalvar').disabled = true; fmsg('Salvando…', true);
    try {
      if (!ctx.perfil && !ctx.criado) {
        // Sem cadastro: cria como vendedor, bloqueado e aguardando o administrador liberar
        await F.setDoc(F.doc(db, 'usuarios', u.uid), { nome, email: (u.email || '').toLowerCase(), fone, papel: 'vendedor', papeis: ['vendedor'], estados: [], ativo: false, pendente: true, criado: F.serverTimestamp(), cadastroEm: F.serverTimestamp() });
        ctx.criado = true;
      }
      if (fotoDado !== ctx.foto) await F.setDoc(F.doc(db, 'fotos', u.uid), { b64: fotoDado, em: F.serverTimestamp(), aceite: true, verificacao: fotoVerif || { origem: 'desconhecida', rosto: false, vivacidade: false } });
      // estados: [] só para o cadastro novo passar nas regras do Firestore (o campo não é mais usado); quem já tem o campo não perde nada
      if (ctx.perfil) await F.updateDoc(F.doc(db, 'usuarios', u.uid), { nome, ...(Array.isArray(ctx.perfil.estados) ? {} : { estados: [] }), cadastroEm: F.serverTimestamp() });
      pararCam(); fbox.hidden = true; const r = fotoOk; fotoOk = null; cadCtx = null; if (r) r({ nome });
    } catch (err) {
      const c = err.code || 'erro';
      fmsg(/permission/.test(c) ? (ctx.perfil ? 'O sistema ainda não permite salvar seus dados. Avise o administrador.' : 'O sistema ainda não aceita cadastros novos. Fale com o administrador.') + ' (' + c + ')' :
        /network|unavailable/.test(c) ? 'Sem internet. Conecte-se e tente de novo.' : 'Não foi possível salvar (' + c + '). Tente de novo.');
    } finally { $('btnFotoSalvar').disabled = false; }
  });
  // Foto já salva: '' se não tem; null se não deu para conferir (sem permissão ou sem internet)
  async function fotoSalva(uid) {
    try { const sn = await F.getDoc(F.doc(db, 'fotos', uid)); return sn.exists() ? (sn.data().b64 || '') : ''; }
    catch (e) { return null; }
  }
  // Pede o cadastro quando falta nome completo ou foto
  const cadastroIncompleto = (p, foto) => foto === '' || !nomeCompleto(p.nome);

  // Rodapé do menu: nome e, logo abaixo, o e-mail de quem está logado
  function mostrarUsuario() {
    const tu = $('tabUser'); tu.textContent = ''; const nm = document.createElement('span'); nm.className = 'tabnome'; nm.textContent = perfil.nome || perfil.email || ''; tu.append(nm);
    if (perfil.nome && perfil.email) { const m = document.createElement('small'); m.className = 'tabmail'; m.textContent = perfil.email; tu.append(m); }
    tu.title = [perfil.nome, perfil.email].filter(Boolean).join(' · ');
    // Bandeiras dos estados que a revenda da pessoa atende (Administração → Revendas). ADM não vê.
    const es = fb.admin ? [] : estadosDaRevenda(fb.revenda);
    if (es.length) {
      const d = document.createElement('span'); d.className = 'tabufs'; d.title = 'Estados atendidos pela ' + (fb.revenda.nome || 'revenda') + ': ' + es.join(', ');
      d.innerHTML = es.map(uf => `<span class="tabuf"><img src="icons/uf/${uf.toLowerCase()}.png" alt="">${uf}</span>`).join('');
      tu.append(d);
    }
    // 1.12.55: setores do TASK da pessoa (Usuários → Setor no TASK), com o nome do módulo publicado. ADM não vê
    const st = !fb.admin && Array.isArray(perfil.setores) ? perfil.setores : [];
    if (st.length) {
      const secs = ((window.TK_MODS || window.MODULOS_PADRAO || {}).secoes || []), nomes = st.map(id => (secs.find(m => m.id === id) || {}).titulo || id);
      const d = document.createElement('span'); d.className = 'tabufs tabsets'; d.title = 'Setores no TASK: ' + nomes.join(', ');
      d.innerHTML = nomes.map(n => `<span class="tabuf tabset">${esc(n)}</span>`).join('');
      tu.append(d);
    }
  }
  window.addEventListener('tk-modulos', () => { if (perfil && !fb.admin && Array.isArray(perfil.setores) && perfil.setores.length) mostrarUsuario(); });
  A.onAuthStateChanged(auth, async user => {
    perfil = null; fb.admin = false; fb.task = false; fb.temTask = false; fb.gerente = false; fb.revenda = null; fb.dir = false; fb.tkLeitura = false; Object.assign(window.argoFbSoLeitura, { on: false, tk: false, uid: '' }); body.classList.remove('is-admin', 'is-task', 'tem-task', 'is-gerente', 'is-dir', 'tk-leitura'); window.dispatchEvent(new Event('argo-sair'));
    if (!user) { sbox.hidden = true; trocaOk = null; fbox.hidden = true; fotoOk = null; cadCtx = null; pararCam(); }
    if (!user) {
      const caiu = userAtual; userAtual = null;
      if (!caiu) { mostrarLogin('Entre com o seu e-mail e a sua senha.'); return; }
      // Sessão caiu com o app em uso: primeiro descobre o motivo (e restaura, se o login ainda vale), depois mostra o login
      window.sgLogSaiu?.();
      const q = await motivoQueda(caiu); q.uid = caiu.uid;
      if (q.tipo === 'app') { anotarQueda(q); if (box.hidden && !auth.currentUser) mostrarLogin('Entre com o seu e-mail e a sua senha.'); return; } // saída pelo próprio app: a tela já tem a mensagem certa
      if (!q.abas) q.abas = await contarAbas(); anotarQueda(q);
      if (q.tipo === 'restaurada' || auth.currentUser) return;
      mostrarLogin('Entre com o seu e-mail e a sua senha.'); if (q.msg) lmsg(q.msg, true);
      return;
    }
    // Troca direta de um login para outro sem passar pelo "saiu" (Entrar como / Voltar para o ADM, inclusive feita em outra aba):
    // recarrega para nenhuma tela ficar com os dados e as escutas do login anterior
    if (userAtual && userAtual.uid !== user.uid) { location.reload(); return; }
    if (userAtual?.uid !== user.uid) entrouEm = Date.now();
    userAtual = user; erroToken = null;
    como = null; faixaComo(null);
    try { const c = (await user.getIdTokenResult()).claims || {}; if (c.comoAdm) como = { adm: String(c.comoAdm), admNome: String(c.comoAdmNome || 'ADM'), em: Number(c.comoEm) || 0 }; }
    catch (e) { /* sem internet: segue como sessão normal */ }
    if (auth.currentUser?.uid !== user.uid) return;
    try {
      const ref = F.doc(db, 'usuarios', user.uid);
      let snap = await F.getDoc(ref);
      if (!snap.exists()) {
        // Primeiro acesso do administrador: as regras só permitem para o e-mail do dono.
        try { await F.setDoc(ref, { nome: user.email.split('@')[0], email: user.email, fone: '', papel: 'adm', ativo: true, criado: F.serverTimestamp() }); snap = await F.getDoc(ref); }
        catch (e) { /* não é o dono */ }
      }
      if (!snap.exists()) {
        // Primeiro login de quem ainda não tem cadastro: pede os dados e deixa aguardando a liberação
        await exigirCadastro({ user, perfil: null, foto: (await fotoSalva(user.uid)) || '' });
        if (auth.currentUser?.uid !== user.uid) return;
        await sair('cadastro'); mostrarLogin('Cadastro enviado. O administrador vai conferir seus dados e liberar o seu acesso. Depois é só entrar de novo.'); return;
      }
      if (snap.data().ativo !== true) { await sair('inativo'); mostrarLogin(snap.data().pendente ? 'Seu cadastro está aguardando a liberação do administrador.' : 'Seu acesso não está liberado. Fale com o administrador.'); return; }
      perfil = { uid: user.uid, ...snap.data() };
      // Tema claro/escuro da pessoa: aplica o do cadastro e grava lá quando ela trocar
      try { window.sgTemaEntrou?.(user.uid, perfil.tema, t => como ? Promise.resolve() : F.updateDoc(ref, { tema: t })); } catch (e) { /* só aparência */ }
    } catch (e) {
      mostrarLogin(e.code === 'unavailable' ? 'Sem internet. Conecte-se para entrar.' : 'Não foi possível verificar seu acesso (' + (e.code || 'erro') + ').'); return;
    }
    if (perfil.trocarSenha === true && !como) { await exigirTroca(); if (auth.currentUser?.uid !== user.uid) return; perfil.trocarSenha = false; }
    { const foto = await fotoSalva(user.uid); if (!como && cadastroIncompleto(perfil, foto)) { const d = await exigirCadastro({ user, perfil, foto: foto || '' }); if (auth.currentUser?.uid !== user.uid) return; Object.assign(perfil, d); } }
    // Perfis: a pessoa pode ter mais de um (papeis); "papel" guarda o principal
    const papeis = Array.isArray(perfil.papeis) && perfil.papeis.length ? perfil.papeis : [perfil.papel || 'vendedor'];
    fb.admin = perfil.papel === 'adm' || papeis.includes('adm');
    // Diretoria (1.12.21): vê tudo como o ADM e não grava nada (guarda de gravação abaixo + regras do Firestore)
    fb.dir = !fb.admin && papeis.includes('dir'); body.classList.toggle('is-dir', fb.dir);
    Object.assign(window.argoFbSoLeitura, { on: fb.dir, uid: user.uid });
    if (fb.dir) fb.admin = true;
    fb.temTask = !fb.admin && papeis.includes('task');
    fb.task = fb.temTask && !papeis.includes('vendedor'); // só TASK
    body.classList.toggle('is-task', fb.task); body.classList.toggle('tem-task', fb.temTask);
    // Revenda da pessoa: quem é o gerente dela ajusta e publica os Parâmetros Proposta da revenda
    if (perfil.revenda) {
      try { const rs = await F.getDoc(F.doc(db, 'revendas', perfil.revenda)); if (rs.exists()) fb.revenda = { id: rs.id, ...rs.data() }; }
      catch (e) { /* regras ainda não publicadas: segue com os parâmetros gerais */ }
      if (auth.currentUser?.uid !== user.uid) return;
    }
    pintarLogoTopo();
    // Estados de atuação: vêm só da revenda (Administração → Revendas). Sobrescreve em memória o antigo usuarios/{uid}.estados
    // (que fica no Firestore, sem uso), então tudo que lê perfil.estados (TASK, Telemetria, ANP, sino, mensagens) já usa os da revenda.
    // Quem não tem revenda fica sem estado; o ADM não é limitado por estado.
    perfil.estados = estadosDaRevenda(fb.revenda);
    fb.gerente = !fb.admin && !fb.task && !!fb.revenda && ehGerente(fb.revenda, user.uid);
    body.classList.toggle('is-gerente', fb.gerente);
    // 1.12.21.004: gerente sem perfil TASK consulta o TASK dos clientes da revenda (task.js, evento tk-leitura)
    fb.tkLeitura = fb.gerente && !fb.temTask; body.classList.toggle('tk-leitura', fb.tkLeitura); window.argoFbSoLeitura.tk = fb.tkLeitura;
    { const n = $('cfgRevNome'); if (n) n.textContent = fb.revenda?.nome || ''; const b = $('btnPublish'); if (b) b.textContent = fb.gerente ? 'Publicar para a revenda' : 'Publicar para a equipe'; }
    if (como) {
      const nomes = { vendedor: 'Vendedor', task: 'TASK', fin: 'Financeiro Argo', dir: 'Diretoria' }, pp = papeis.map(p => nomes[p] || p).concat(fb.gerente ? ['Gerente'] : []);
      faixaComo({ nome: perfil.nome || perfil.email || '', primeiro: String(perfil.nome || perfil.email || '').trim().split(/\s+/)[0], admNome: como.admNome,
        det: [pp.join(', '), fb.revenda?.nome].filter(Boolean).join(' · ') });
    }
    logEntrou(user);
    if (fb.task) {
      box.hidden = true; body.classList.remove('locked');
      mostrarUsuario();
      aplicarModo(); abrirAba('tabTask');
      window.dispatchEvent(new CustomEvent('shotgun-entrou', { detail: { uid: user.uid } }));
      window.dispatchEvent(new CustomEvent('argo-perfil', { detail: { F, db, perfil, admin: false } })); return;
    }
    if (fb.admin || fb.temTask) window.dispatchEvent(new CustomEvent('argo-perfil', { detail: { F, db, perfil, admin: fb.admin } }));
    else if (fb.tkLeitura) window.dispatchEvent(new CustomEvent('tk-leitura', { detail: { F, db, perfil } }));
    box.hidden = true; body.classList.remove('locked');
    mostrarUsuario();
    aplicarPerfil();
    window.dispatchEvent(new CustomEvent('shotgun-entrou', { detail: { uid: user.uid } })); // abre as Novidades se a versão é nova
    aplicarModo();
    await carregar(false);
    if (fb.admin) { ouvirUsuarios(); ouvirRevendas(); carregarE2(); carregarE3(); } else if (fb.gerente) ouvirRevendaGerente();
    carregarE4(); if (fb.admin) { carregarMod(); carregarBand(); }
    ouvirPropostas(); if (fb.gerente) ouvirEquipe(); ouvirEstados();
    window.dispatchEvent(new CustomEvent('shotgun-crm', { detail: { F, db, perfil, admin: fb.admin, temTask: fb.temTask } }));
    abrirAba('tabHoje');
    if (!fb.admin) F.getDoc(F.doc(db, 'publico', 'etapa2')).then(s => { if (s.exists() && s.data().json) E2PUB = (window.sgCnpjContabOpc || (x => x))(JSON.parse(s.data().json)); }).catch(() => {});
    if (!fb.admin) F.getDoc(F.doc(db, 'publico', 'etapa3')).then(s => { if (s.exists() && s.data().json) E3PUB = JSON.parse(s.data().json); }).catch(() => {});
  });

  function aplicarPerfil() {
    const v = { vNome: perfil.nome || '', vFone: perfil.fone || '', vEmail: perfil.email || '' };
    lsSet(VEND_KEY, v); Object.assign(CFG, v); lsSet(CFG_KEY, CFG);
    VEND.forEach(id => { const el = $('c-' + id); el.value = v[id]; el.readOnly = true; el.title = 'Alterado pelo administrador na tela Usuários'; });
    $('firstRun').hidden = true;
  }

  /* ---------- Parâmetros da equipe ---------- */
  async function carregar(forcar) {
    if (!perfil) return;
    if ((fb.admin || fb.gerente) && lsGet(PEND_KEY) && !forcar) { teamStatus('Você tem alterações ainda não publicadas neste aparelho.'); return; }
    try {
      // Quem é de uma revenda com parâmetros próprios usa os dela; os outros (e o ADM) usam os gerais
      let rsnap = null;
      if (!fb.admin && fb.revenda) try { rsnap = await F.getDoc(paramRev(fb.revenda.id)); } catch (e) { rsnap = null; }
      if (rsnap && rsnap.exists()) {
        const j = rsnap.data();
        CFG = comBaseRev({ ...cfgModelo(), ...semVend(semLogoArgo(j)), ...soLogoArgo(CFG), ...vendData() });
        try { const gs = await F.getDoc(PARAM), g = gs.exists() ? gs.data() : {}; [...PORTE_GERAL, ...LOGO_ARGO].forEach(k => { if (g[k] !== undefined) CFG[k] = g[k]; else delete CFG[k]; }); } catch (e) { /* sem conexão: fica o que veio */ }
        lsSet(CFG_KEY, CFG); if (forcar) lsSet(PEND_KEY, false); cfgDirty = false;
        renderCfg(); aplicarValidade(); totals(); aplicarPerfil(); mostrarBaseRev();
        teamStatus('Parâmetros da revenda ' + fb.revenda.nome + (j._publicado ? ' (publicados em ' + fmtQuando(j._publicado) + (j._por ? ' por ' + j._por : '') + ').' : '.'));
        return;
      }
      const snap = await F.getDoc(PARAM);
      if (!snap.exists()) { teamStatus(fb.admin ? 'Ainda não há parâmetros publicados. Revise abaixo e clique em Publicar para a equipe.' : 'O administrador ainda não publicou os parâmetros.'); return; }
      const j = snap.data();
      if (fb.admin) sincMarca(j);
      CFG = fb.admin ? semLogoRev({ ...cfgModelo(), ...semVend(j), ...vendData() }) : comBaseRev({ ...cfgModelo(), ...semVend(j), ...vendData() });
      lsSet(CFG_KEY, CFG); if (forcar) lsSet(PEND_KEY, false); cfgDirty = false;
      renderCfg(); aplicarValidade(); totals(); aplicarPerfil(); mostrarBaseRev();
      teamStatus(fb.gerente ? 'Sua revenda ainda usa os parâmetros gerais. Ajuste o que precisar e clique em Publicar para a revenda: daí em diante só a sua equipe recebe os seus valores.' : j._publicado ? 'Parâmetros da equipe atualizados (publicados em ' + fmtQuando(j._publicado) + (j._por ? ' por ' + j._por : '') + ').' : 'Parâmetros da equipe carregados.');
    } catch (e) {
      teamStatus('Sem conexão: usando os últimos parâmetros baixados neste aparelho.');
    }
  }
  // Logo do PDF (logo da Argo): só o ADM altera, em config/parametros. Nos parâmetros da revenda ele é ignorado e não é gravado.
  const LOGO_ARGO = ['logo', 'logoW', 'logoH'];
  const semLogoArgo = o => { const c = { ...o }; LOGO_ARGO.forEach(k => delete c[k]); return c; };
  const soLogoArgo = o => { const c = {}; LOGO_ARGO.forEach(k => { if (o && o[k] !== undefined) c[k] = o[k]; }); return c; };
  const semLogoRev = c => { const b = (fb.revenda && fb.revenda.base) || {}; aplicarLogoRev(c, b); return c; };
  // Lê uma imagem de logo, reduz para no máximo 256 px e devolve { url, w, h } (mesmo limite do logo principal)
  const lerImagemLogo = f => new Promise((ok, falha) => {
    if (!f || !/^image\/(png|jpeg|webp)$/.test(f.type)) return falha(new Error('Use uma imagem PNG ou JPG.'));
    const rd = new FileReader();
    rd.onload = () => { const img = new Image(); img.onload = () => {
      const k = Math.min(1, 256 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); const url = c.toDataURL('image/png');
      if (url.length > 180000) return falha(new Error('Essa imagem ficou grande demais. Use um logo mais simples ou menor.'));
      let transp = false; try { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) n++; transp = n > c.width * c.height * 0.02; } catch (e) {}
      ok({ url, w: c.width, h: c.height, transp }); }; img.onerror = () => falha(new Error('Não consegui ler essa imagem. Tente outro arquivo PNG ou JPG.')); img.src = rd.result; };
    rd.readAsDataURL(f);
  });
  // O quadro "Fundo transparente" só aceita imagem que tenha mesmo fundo transparente (PNG ou WebP com transparência)
  const conferirTransp = (dados, tipo) => { if (tipo === 'transp' && dados && !dados.transp) throw new Error('Esse arquivo não tem fundo transparente: o fundo dele é sólido. Use um PNG com fundo transparente, ou carregue esse em "Fundo branco".'); return dados; };
  // Dois envios, um para cada fundo. Quadro vazio mostra, apagado, o outro logo (que é o que vai aparecer ali) com "usa o outro".
  const blocoLogoRev = (b, attr) => {
    const slot = (t, f, up, del) => { const meu = b[f], outro = t === 'escuro' ? (b.logoRevClaro || b.logoRevTransp) : t === 'claro' ? (b.logoRevTransp || b.logoRev) : '', img = meu || outro;
      const nome = LOGO_NOME[t], acc = t === 'transp' ? 'image/png,image/webp' : 'image/png,image/jpeg,image/webp';
      return `<figure class="rvprev ${t}"><div class="logoprev${!meu && outro ? ' emprestado' : ''}">${img ? `<img src="${esc(img)}" alt="Logo da revenda para ${nome}">` : '<span>sem logo</span>'}</div>
        <figcaption>${nome[0].toUpperCase() + nome.slice(1)}${!meu && outro ? ' <small>usa outro</small>' : ''}</figcaption>
        <span class="rvprevbt"><label class="btn up">${meu ? 'Trocar' : 'Carregar'}<input type="file" ${attr}="${up}" accept="${acc}" hidden></label>${meu ? `<button type="button" ${attr}="${del}" aria-label="Remover logo para ${nome}">Remover</button>` : ''}</span></figure>`; };
    return `<div class="rvlogo${b.semLogo ? ' off' : ''}"><div class="rvprevs">${slot('transp', 'logoRevTransp', 'upt', 'delt')}${slot('claro', 'logoRevClaro', 'upc', 'delc')}${slot('escuro', 'logoRev', 'up', 'del')}</div>
    <div><b>Logo da revenda</b> <span class="hint">O cabeçalho do PDF da proposta é claro e usa primeiro o de fundo transparente, depois o de fundo branco. As telas escuras usam o de fundo escuro. Se faltar um, vale outro.</span>
    <label class="chk rvsemlogo"><input type="checkbox" ${attr}="off"${b.semLogo ? ' checked' : ''}> Não vincular logo da revenda nas propostas</label>${b.semLogo ? '<span class="hint">Os PDFs desta revenda saem só com o logo principal.</span>' : ''}
    <button type="button" class="rvprevia" data-rprevia="1"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.1 12.3a1 1 0 0 1 0-.7 10.8 10.8 0 0 1 19.8 0 1 1 0 0 1 0 .7 10.8 10.8 0 0 1-19.8 0"/><circle cx="12" cy="12" r="3"/></svg>Visualizar prévia</button></div></div>`;
  };
  // Templates de proposta da revenda: base.templates (lista própria). Sem a lista, a equipe usa os templates gerais.
  const blocoTplRev = (b, attr, semRefs) => `<div class="rvtpl"><b>Templates de proposta</b><span class="hint">${Array.isArray(b.templates) ? `${b.templates.length} template(s) próprio(s) da revenda: ${esc(b.templates.map(t => t.nome).join(', ') || 'nenhum')}` : 'usa os templates gerais'}</span><button type="button" ${attr}="tpl">Editar templates</button></div>
    ${semRefs ? '' : `<div class="rvtpl"><b>Referências</b><span class="hint">${Array.isArray(b.refs) ? `${b.refs.length} referência(s) própria(s) da revenda, na página 2 do PDF` : 'usa as referências gerais'}</span><button type="button" ${attr}="ref">Editar referências</button></div>`}`;
  // Referências da revenda abertas no cartão (ADM → Revendas): a mesma tabela dos Parâmetros Proposta, salva campo a campo em base.refs.
  // Sem lista própria, a revenda usa as referências gerais.
  const REFS_COLS = [['nome', 'Rede / posto'], ['postos', 'Nº de postos'], ['regiao', 'Região'], ['contato', 'Contato'], ['fone', 'Telefone']];
  const refsGerais = () => { const g = typeof fb === 'object' && fb && fb.refsSemRev !== undefined ? fb.refsSemRev : ((typeof CFG === 'object' && CFG) || {}).refs; return (typeof parseRefs === 'function' ? parseRefs(g) : (Array.isArray(g) ? g : [])).filter(x => x && REFS_COLS.some(([k]) => String(x[k] || '').trim())); };
  const blocoRefsRev = b => {
    const proprio = Array.isArray(b.refs), refs = proprio ? b.refs : [], ng = refsGerais().length;
    const linhas = refs.map((x, i) => `<tr data-i="${i}">${REFS_COLS.map(([k, t]) => `<td${k === 'postos' ? ' class="n"' : ''}><input data-rref="${k}" aria-label="${t}" value="${esc(x[k] ?? '')}"${k === 'postos' ? ' inputmode="numeric"' : ''}></td>`).join('')}<td><button type="button" class="del" data-rrefdel="${i}" aria-label="Remover referência">×</button></td></tr>`).join('');
    return `<div class="rvrefs"><div class="rvrefst"><b>Referências</b><span class="hint">página 2 do PDF das propostas desta revenda</span></div>
      ${proprio ? `<div class="tablewrap"><table class="refs"><thead><tr>${REFS_COLS.map(([k, t]) => `<th${k === 'postos' ? ' class="n"' : ''}>${t}</th>`).join('')}<th><span class="sr">Remover</span></th></tr></thead><tbody>${linhas || '<tr><td colspan="6" class="hint">Nenhuma referência. O PDF sai sem a lista de referências.</td></tr>'}</tbody></table></div>`
        : `<p class="rvaviso">Esta revenda ainda não tem referências próprias e usa as ${ng} referência(s) gerais dos Parâmetros Proposta.</p>`}
      <div class="rvrefsbt"><button type="button" data-rrefa="add">+ Referência</button>${proprio ? '<button type="button" class="lnk" data-rrefa="geral">Usar as referências gerais</button>' : (ng ? '<button type="button" data-rrefa="copiar">Começar com as gerais</button>' : '')}</div></div>`;
  };
  const gravarTplRev = (rid, arr) => F.updateDoc(F.doc(db, 'revendas', rid), { 'base.templates': arr ? JSON.parse(JSON.stringify(arr)) : F.deleteField(), atualizado: F.serverTimestamp() });
  const gravarRefsRev = (rid, arr) => F.updateDoc(F.doc(db, 'revendas', rid), { 'base.refs': arr ? JSON.parse(JSON.stringify(arr)) : F.deleteField(), atualizado: F.serverTimestamp() });
  const gravarSemLogo = (rid, sim) => F.updateDoc(F.doc(db, 'revendas', rid), { 'base.semLogo': sim ? true : F.deleteField(), atualizado: F.serverTimestamp() });
  // claro = true grava o logo para fundo branco (base.logoRevClaro...); senão, o de fundo escuro (base.logoRev...)
  async function gravarLogoRev(rid, dados, tipo) {
    const k = LOGO_TIPO[tipoLogo(tipo)];
    const up = dados ? { ['base.' + k]: dados.url, ['base.' + k + 'W']: dados.w, ['base.' + k + 'H']: dados.h } : { ['base.' + k]: F.deleteField(), ['base.' + k + 'W']: F.deleteField(), ['base.' + k + 'H']: F.deleteField() };
    await F.updateDoc(F.doc(db, 'revendas', rid), { ...up, atualizado: F.serverTimestamp() });
  }
  // Gerente: o logo, os templates, as referências e os valores de base da revenda dele ficam só em Administração → Revendas
  // (cartão "Sua revenda"). Aqui, nos Parâmetros Proposta, fica só um aviso com o atalho para lá.
  function mostrarBaseRev() {
    const el = $('baseRevInfo'); if (!el) return;
    if (!fb.gerente) { el.innerHTML = ''; return; }
    const nome = (fb.revenda && fb.revenda.nome) || 'sua revenda';
    el.innerHTML = `<p class="hint">O logo, os templates, as referências e os valores de base (R$ por km, validade e bases de deslocamento) de <b>${esc(nome)}</b> ficam no cadastro da revenda, em Administração → Revendas. Lá eles são salvos na hora e já valem para a sua equipe.</p>
    <div class="tools"><button type="button" data-girrev="1">Abrir Sua revenda</button></div>`;
  }
  $('baseRevInfo')?.addEventListener('click', e => {
    if (!e.target.closest('[data-girrev]')) return;
    $('tabRev')?.click(); setTimeout(() => { const c = document.querySelector('#revBody [data-rid]'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 150);
  });
  // Logo das telas do cliente (Pré-Contrato, Aprovar, Contrato): espelha o "Logo do PDF" publicado em publico/marca,
  // que essas telas leem sem login (marca-cliente.js). Grava só quando mudou; roda quando o ADM abre o app e quando publica.
  const MARCADOC = F.doc(db, 'publico', 'marca');
  async function sincMarca(src) {
    try {
      const m = { logo: String((src && src.logo) || ''), logoW: Number(src && src.logoW) || 0, logoH: Number(src && src.logoH) || 0 };
      const snap = await F.getDoc(MARCADOC), a = snap.exists() ? snap.data() : null;
      if (a && a.logo === m.logo && Number(a.logoW) === m.logoW && Number(a.logoH) === m.logoH) return;
      await F.setDoc(MARCADOC, { ...m, em: new Date().toISOString(), por: perfil.nome || perfil.email || '' });
    } catch (e) { console.warn('Logo das telas do cliente não sincronizado:', e.code || e.message); }
  }
  async function publicar() {
    if (!fb.admin && !fb.gerente) return false;
    const btn = $('btnPublish'); btn.disabled = true; pubStatus('Publicando…');
    try {
      const dados = JSON.parse(JSON.stringify(cfgParaPublicar()));
      if (fb.gerente) { dados._porUid = perfil.uid; if (fb.geral) BASE_REV.forEach(k => { if (fb.geral[k] !== undefined) dados[k] = fb.geral[k]; }); PORTE_GERAL.forEach(k => delete dados[k]); LOGO_ARGO.forEach(k => delete dados[k]); } // valores de base da revenda ficam no cadastro dela
      await F.setDoc(fb.admin ? PARAM : paramRev(fb.revenda.id), dados);
      if (fb.admin) sincMarca(dados);
      lsSet(PEND_KEY, false); cfgDirty = false; status('');
      pubStatus('Publicado em ' + fmtQuando(dados._publicado) + (fb.admin ? '. A equipe recebe na próxima vez que abrir o app.' : '. Os usuários da revenda recebem na próxima vez que abrirem o app.'));
      teamStatus(fb.admin ? 'Parâmetros da equipe publicados por você.' : 'Parâmetros da revenda ' + fb.revenda.nome + ' publicados por você.');
      return true;
    } catch (e) { pubStatus('Não foi possível publicar (' + (e.code || e.message) + ').'); return false; }
    finally { btn.disabled = false; }
  }
  // Reajuste anual (reajuste.js, só ADM): lê cada revenda com os parâmetros próprios e grava os preços reajustados
  fb.reajRevendas = async () => {
    if (!fb.admin) return [];
    const qs = await F.getDocs(F.collection(db, 'revendas'));
    return Promise.all(qs.docs.map(async d => {
      let par = null; try { const s = await F.getDoc(paramRev(d.id)); par = s.exists() ? s.data() : null; } catch (e) { par = null; }
      return { id: d.id, nome: d.data().nome || '', base: d.data().base || {}, par };
    }));
  };
  fb.reajGravarRev = async (rid, par, base) => {
    if (!fb.admin) throw new Error('só o administrador');
    if (par) { await F.updateDoc(paramRev(rid), JSON.parse(JSON.stringify(par))); if (revPar[rid]) Object.assign(revPar[rid], par); }
    if (base) { const u = { atualizado: F.serverTimestamp() }; Object.entries(base).forEach(([k, v]) => { u['base.' + k] = JSON.parse(JSON.stringify(v)); }); await F.updateDoc(F.doc(db, 'revendas', rid), u); }
  };

  /* ---------- Abas ---------- */
  const EXTRA = { tabLog: 'viewLog', tabHoje: 'viewHoje', tabTask: 'viewTask', tabUsers: 'viewUsers', tabAcessos: 'viewAcessos', tabEquipe: 'viewEquipe', tabRev: 'viewRev', tabArgo: 'viewArgo', tabDel: 'viewDel', tabList: 'viewList', tabCrm: 'viewCrm', tabAgenda: 'viewAgenda', tabRot: 'viewRot', tabMapa: 'viewMapa', tabDesp: 'viewDesp', tabTele: 'viewTele', tabFin: 'viewFin', tabCt: 'viewCt', tabLib: 'viewLib', tabRep: 'viewRep', tabFR: 'viewFR', tabNf: 'viewNf', tabLeadP: 'viewLeadP', tabE2: 'viewE2', tabE3: 'viewE3', tabE4: 'viewE4', tabMod: 'viewMod' };
  function abrirAba(tab) {
    Object.entries(EXTRA).forEach(([t, v]) => { const on = t === tab; $(v).hidden = !on; $(t).setAttribute('aria-selected', String(on)); });
    document.body.classList.toggle('semBarra', !!EXTRA[tab]);
    if (EXTRA[tab]) { $('viewProp').hidden = true; $('viewCfg').hidden = true; $('tabProp').setAttribute('aria-selected', 'false'); $('tabCfg').setAttribute('aria-selected', 'false'); }
    // Nova proposta fica dentro do CRM: enquanto ela estiver aberta, a aba CRM continua marcada
    if (tab === 'tabProp') $('tabCrm').setAttribute('aria-selected', 'true');
    // O Painel de Leads é a aba Leads do Painel Financeiro: enquanto ele estiver aberto, o Painel Financeiro continua marcado no menu
    if (tab === 'tabLeadP') $('tabFin').setAttribute('aria-selected', 'true');
    // Radar de Clientes reúne Telemetria, Roteiro e Mapa: marca o menu e mostra as abas (radar-clientes.js)
    $('tabRadar').setAttribute('aria-selected', String(tab === 'tabTele' || tab === 'tabRot' || tab === 'tabMapa'));
    if (window.sgRadarClientes) window.sgRadarClientes.sync();
  }
  Object.keys(EXTRA).forEach(t => $(t).addEventListener('click', () => abrirAba(t)));
  ['tabProp', 'tabCfg'].forEach(t => $(t).addEventListener('click', () => abrirAba(t)));
  $('btnPdf').addEventListener('click', () => abrirAba('tabProp'), true);

  /* ---------- Propostas: envio para aprovação ---------- */
  const dig = v => String(v || '').replace(/\D/g, '');
  const waNum = v => { const d = dig(v); return d.length >= 10 && d.length <= 11 ? '55' + d : d; };
  const aprovMsg = t => { $('aprovMsg').textContent = t; };
  const pMsg = t => { $('pMsg').textContent = t; };
  const baseUrl = p => new URL(p, location.href).href.split('#')[0].split('?')[0];
  const linkAprov = id => baseUrl('aprovar.html') + '#' + id;
  const hojeIso = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
  function abrirWa(num, texto, janela) {
    window.sgWa.abrir(num, texto, janela); // computador: WhatsApp Web na aba fixa; celular: app (whats.js)
  }
  const textoAprov = p => `Olá${p.contato ? ' ' + p.contato : ''}! Segue a proposta comercial da Argo Sistemas nº ${p.numero} para ${p.cliente}.\n\nPara ver o PDF e aprovar, acesse:\n${linkAprov(p.id)}\n\n${vendAssin(p.vendedor, p)} - Argo Sistemas`;

  // Salva a proposta uma vez; se nada mudou desde o último envio, reaproveita o mesmo link.
  let ultimo = null;
  // Atualizar / Refazer: a nova versão substitui a proposta anterior (que fica guardada como "substituida")
  let refazer = null;
  function mostrarRefazer() { if (window.sgTravaValores) window.sgTravaValores(); const el = $('refazInfo'); if (!el) return; el.hidden = !refazer; if (refazer) el.innerHTML = refazer.pend ? `<b>Proposta nº ${esc(refazer.numero)}, pendente de envio.</b> Se mudar algo antes de enviar ou salvar, a nova versão entra no lugar dela. <button type="button" class="lnk" id="refazCancel">Salvar como proposta nova</button>` : `<b>Atualizando a proposta nº ${esc(refazer.numero)}.</b> Ao enviar, a nova versão entra no lugar dela e o link antigo leva o cliente para a nova. <button type="button" class="lnk" id="refazCancel">Cancelar</button>`; }
  function limparRefazer() { refazer = null; mostrarRefazer(); limparAjuste(); }
  /* 1.12.15.003: Alterar valores (só ADM). Abre uma proposta já aprovada no editor e grava na MESMA proposta: mesmo número, mesmo
     link e os passos feitos (Pré-Contrato, contrato, Pré TASK, TASK) continuam. O PDF da proposta é gerado de novo (o anterior fica
     em arquivo/pdfAnt) e cada alteração entra em valoresAlt (quem, quando, antes e depois). Contrato gerado e ainda sem aceite:
     é gerado de novo com os valores novos, no mesmo link. Contrato já aceito: fica como foi aceito; o card avisa da alteração. */
  let ajuste = null;
  function mostrarAjuste() {
    document.body.classList.toggle('ajustando', !!ajuste);
    const txt = ajuste ? `<b>Alterando os valores da proposta nº ${esc(ajuste.numero)}</b> (${esc(ajuste.situacao)}). Mude itens, quantidades, preços, descontos ou o deslocamento e toque em <b>Salvar alterações</b>, no fim da página. Fica a mesma proposta, com o mesmo número e o mesmo link, e os passos já feitos continuam. ${ajuste.ctAceito ? 'O contrato aceito não muda: ele fica com os valores de quando foi aceito.' : ajuste.ctGerado ? 'O contrato, ainda sem aceite, é gerado de novo com os valores novos, no mesmo link.' : ''}` : '';
    ['ajusteTopo', 'ajusteFim'].forEach(id => { const el = $(id); if (!el) return; el.hidden = !ajuste; el.querySelector('.ajtxt').innerHTML = txt; });
  }
  function limparAjuste() { if (!ajuste) return; ajuste = null; mostrarAjuste(); }
  const valoresDe = p => ({ lic: Number(p.totLic) || 0, men: Number(p.totMen) || 0, des: Number(p.totDes) || 0, imp: p.implantacao || 'Presencial' });
  async function salvarAjuste() {
    const aj = ajuste; if (!aj || !fb.admin) return;
    const p = propsTodas.find(x => x.id === aj.id); if (!p) throw new Error('a proposta não está mais na lista (foi excluída?)');
    if (!String(S.cliente || '').trim()) { sgFalta('cliente'); throw new Error('preencha o cliente'); }
    if (dig(S.cnpj) !== dig(p.cnpj)) throw new Error(`o CNPJ não muda ao alterar os valores (era ${p.cnpj || 'vazio'}). Volte o CNPJ ou faça uma proposta nova`);
    if (!window.jspdf) throw new Error('o gerador de PDF não carregou. Recarregue a página');
    const dados = JSON.parse(JSON.stringify(S));
    const depois = { lic: sumRows(S.lic), men: sumRows(S.men), des: deslocamento(), imp: typeof impGeral === 'function' ? impGeral() : (S.implantacao === 'Remota' || S.implantacao === 'Combustível' ? S.implantacao : 'Presencial') };
    if (JSON.stringify(dados) === JSON.stringify(p.dados || {})) throw new Error('nada mudou na proposta');
    if (dados.pagamento && typeof dados.pagamento === 'object') { // parte cobrada pela revenda, como no salvarProposta
      const pg = dados.pagamento, rv = Math.round(sumRows((S.lic || []).filter(r => r && r.cobRev)) * 100) / 100;
      delete pg.revTot; delete pg.revNome;
      if (rv > 0) pg.revTot = rv;
      if (rv > 0 || pg.impRev) { let nm = ''; try { nm = await revendaNomePara(p.owner); } catch (e) {} if (nm) pg.revNome = nm; }
    }
    if (window.sgLogosPdf) await window.sgLogosPdf();
    const b64 = buildPdf().output('datauristring').split(',')[1];
    if (b64.length > 950000) throw new Error('o PDF ficou grande demais (troque o logo por uma imagem menor)');
    const quem = perfil.nome || perfil.email || 'ADM', antes = valoresDe(p);
    const ct = p.ctAceitoEm ? 'aceito' : p.ctEm ? 'regerado' : '';
    const reg = { em: new Date().toISOString(), por: quem, uid: perfil.uid || '', antes, depois, ct };
    const campos = { totLic: depois.lic, totMen: depois.men, totDes: depois.des, implantacao: depois.imp, dados, arquivo: fileName(),
      cliente: String(S.cliente || '').trim(), contato: String(S.contato || '').trim(), cidade: S.cidade || '', tipoCli: S.tipoCli || p.tipoCli || '', validade: S.validade || '',
      valoresAlt: F.arrayUnion(reg), valoresAltEm: F.serverTimestamp(), valoresAltPor: quem };
    // Modalidade trocada junto com os valores: vale também para o Pré TASK, o card e os pontos (modalidade.js)
    if (window.sgModalidade) {
      const M = window.sgModalidade, o0 = M.daProposta(p), o1 = M.daProposta({ implantacao: depois.imp, dados });
      if (!M.igual(o0, o1) && !M.igual(M.atual(p), o1)) Object.assign(campos, M.campos(F, perfil, M.atual(p), o1).proposta);
    }
    const ant = await F.getDoc(F.doc(db, 'propostas', p.id, 'arquivo', 'pdf'));
    const lote = F.writeBatch(db);
    if (ant.exists()) lote.set(F.doc(db, 'propostas', p.id, 'arquivo', 'pdfAnt'), { ...ant.data(), ate: F.serverTimestamp() });
    lote.set(F.doc(db, 'propostas', p.id, 'arquivo', 'pdf'), { b64, nome: fileName() });
    lote.update(F.doc(db, 'propostas', p.id), campos);
    await lote.commit();
    const novo = { ...p, ...campos, valoresAlt: (p.valoresAlt || []).concat(reg) };
    let ctMsg = '';
    if (ct === 'regerado') {
      try { await gerarContrato(novo); ctMsg = ' O contrato foi gerado de novo com os valores novos, no mesmo link. Reenvie ao cliente pelo passo 3 se ele já tinha aberto.'; }
      catch (e) { ctMsg = ' Atenção: não consegui gerar o contrato de novo (' + (e.code || e.message) + '). No passo 3, toque em "Gerar de novo e enviar pelo WhatsApp".'; }
    } else if (ct === 'aceito') ctMsg = ' O contrato aceito continua com os valores de quando foi aceito.';
    ajuste = null; mostrarAjuste(); ultimo = null; travaSync(); mostrarDireto();
    return { p: novo, antes, depois, ctMsg };
  }
  // Logo da revenda que vai junto da proposta: o do vendedor logado (CFG, já com o da revenda dele) ou, quando o ADM atualiza a
  // proposta de outro vendedor, o da revenda do dono (ou o que já estava na versão anterior)
  // 1.12.13.011: nome da revenda do dono da proposta (vendedor da Equipe interna Argo: vazio)
  window.sgRevendaNome = () => (fb.revenda && fb.revenda.nome) || '';
  async function revendaNomePara(owner) {
    if (!owner || owner === perfil.uid) return (fb.revenda && fb.revenda.nome) || '';
    const u = await F.getDoc(F.doc(db, 'usuarios', owner)), rid = u.exists() ? u.data().revenda : ''; if (!rid) return '';
    const r = await F.getDoc(F.doc(db, 'revendas', rid)); return r.exists() ? String(r.data().nome || '') : '';
  }
  async function marcaRevPara(owner, rf) {
    const ok = (l, w, h) => /^data:image\/(png|jpeg|webp);base64,/.test(String(l || '')) ? { logo: l, w: Number(w) || 0, h: Number(h) || 0 } : null;
    if (!owner || owner === perfil.uid) return ok(CFG.logoRev, CFG.logoRevW, CFG.logoRevH);
    if (rf && rf.id) { try { const s = await F.getDoc(F.doc(db, 'propostas', rf.id, 'arquivo', 'marca')); if (s.exists()) { const d = s.data(); const m = ok(d.logo, d.w, d.h); if (m) return m; } } catch (e) {} }
    const u = await F.getDoc(F.doc(db, 'usuarios', owner)), rid = u.exists() ? u.data().revenda : ''; if (!rid) return null;
    const r = await F.getDoc(F.doc(db, 'revendas', rid)), b = r.exists() ? (r.data().base || {}) : {};
    { const e = logoRevEf(b); return e ? ok(e.logoRev, e.logoRevW, e.logoRevH) : null; }
  }
  // 1.12.68: quem é só vendedor não mexe nos valores (quantidade, preço, desconto, isenção, itens) de um orçamento depois de criado
  // ou enviado (proposta salva aberta: refazer ou ultimo). Só o ADM e o gerente da revenda. A tela trava e o index.html confere de novo
  // 1.12.07.011: a trava saiu, o vendedor volta a mudar valores e itens do orçamento já criado (o limite de desconto continua valendo).
  // Para religar, volte a linha: () => !!(refazer || ultimo) && !!perfil && !fb.admin && !fb.gerente && !fb.temTask
  window.sgValTravado = () => false;
  const travaSync = () => { if (window.sgTravaValores) window.sgTravaValores(); };
  $('btnNova').addEventListener('click', limparRefazer);
  document.addEventListener('click', e => { if (e.target.id === 'refazCancel') { limparRefazer(); msg('Atualização cancelada. Se enviar agora, sai como uma proposta nova.'); } });
  // Pendente de envio: a proposta nasce como as outras (status 'enviada', que as regras do Firestore aceitam)
  // e ganha a marca pendenteEnvio, que sai quando o vendedor envia pelo WhatsApp ou pelo link
  const ehPend = p => !!p && p.pendenteEnvio === true && p.status !== 'aprovada';
  // 1.12.11.016: uma proposta ativa por CNPJ. Ativa = qualquer uma que não foi substituída nem perdida sem contrato
  // (aguardando, pendente de envio, aprovada ou com contrato aceito). Com uma ativa, o app não cria outra para o mesmo CNPJ:
  // só deixa Atualizar / Refazer a existente. A trava fica também no Firestore: cnpj_propostas/{CNPJ só números} aponta para
  // a proposta ativa do CNPJ e é gravado junto com a proposta nova; as regras recusam se já houver outra ativa (dois vendedores
  // ao mesmo tempo, ou o colega cuja proposta o vendedor não enxerga).
  const propAtivaCnpj = p => !!p && p.status !== 'substituida' && !(p.crmPerdida && !p.ctAceitoEm);
  const travaCnpjRef = d => F.doc(db, 'cnpj_propostas', d);
  const ST_ATIVA = p => p.ctAceitoEm ? 'com contrato aceito' : p.status === 'aprovada' ? 'aprovada' : ehPend(p) ? 'pendente de envio' : 'aguardando aprovação';
  async function propostaAtivaDoCnpj(cnpj, ignorar = '') {
    const d = dig(cnpj); if (d.length !== 14) return null;
    const loc = propsTodas.find(p => p.id !== ignorar && dig(p.cnpj) === d && propAtivaCnpj(p));
    if (loc) return loc;
    try {
      const t = await F.getDoc(travaCnpjRef(d)); if (!t.exists()) return null;
      const pid = t.data().propId; if (!pid || pid === ignorar) return null;
      const s = await F.getDoc(F.doc(db, 'propostas', pid));
      return s.exists() && propAtivaCnpj(s.data()) && dig(s.data().cnpj) === d ? { id: s.id, ...s.data() } : null;
    } catch (e) { console.warn('trava do CNPJ', e.code || e); return null; }
  }
  window.sgPropostaAtivaDoCnpj = propostaAtivaDoCnpj; // aviso logo abaixo do CNPJ na Nova proposta (index.html)
  const erroCnpjJa = p => new Error(`este CNPJ já tem a proposta nº ${p.numero} (${ST_ATIVA(p)}${p.vendedor ? ', de ' + p.vendedor : ''}). Não é permitido criar outra proposta para o mesmo CNPJ. ${p.status === 'aprovada' || p.ctAceitoEm ? 'Siga pela proposta existente no quadro de Propostas' : 'Abra a proposta existente no quadro de Propostas e use Atualizar / Refazer'}`);
  // enviar = false: "Salvar proposta" guarda como pendente de envio (o vendedor envia depois)
  async function salvarProposta(n, enviar = true) {
    const assin = JSON.stringify(S);
    if (ultimo && ultimo.assin === assin) {
      if (n && n !== ultimo.meta.waCli) { ultimo.meta.waCli = n; F.updateDoc(F.doc(db, 'propostas', ultimo.id), { waCli: n }).catch(() => {}); }
      if (enviar && ehPend(ultimo.meta)) await marcarEnviada(ultimo.id).then(() => { ultimo.meta.pendenteEnvio = false; });
      return ultimo;
    }
    if (window.sgLogosPdf) await window.sgLogosPdf();
    const b64 = buildPdf().output('datauristring').split(',')[1];
    if (b64.length > 950000) throw new Error('o PDF ficou grande demais (troque o logo por uma imagem menor)');
    // Proposta igual já existe para este cliente (mesmo cliente e mesmos valores): não cria uma segunda via.
    // Se a outra ainda não foi aprovada, a nova entra no lugar dela (como Atualizar / Refazer) e o link antigo leva à nova.
    if (!refazer) {
      const cliK = x => String(x.cnpj || '').replace(/\D/g, '') || String(x.cliente || '').trim().toUpperCase();
      const k = cliK(S), lic = sumRows(S.lic), men = sumRows(S.men);
      const iguais = k ? propsTodas.filter(p => p.owner === perfil.uid && (!p.crmPerdida || p.ctAceitoEm || p.status === 'aprovada') && cliK(p) === k && (Number(p.totLic) || 0) === lic && (Number(p.totMen) || 0) === men) : [];
      const apr = iguais.find(p => p.status === 'aprovada');
      if (apr) throw new Error(`o cliente já aprovou a proposta nº ${apr.numero} com os mesmos valores. Siga por ela no quadro de Propostas (se for outra proposta, mude os valores)`);
      const ab = iguais.find(p => p.status === 'enviada');
      if (ab) { refazer = { id: ab.id, numero: ab.numero, owner: ab.owner, vendedor: ab.vendedor, vendedorFone: ab.vendedorFone, leadId: ab.leadId || '', versao: ab.versao || 1, pend: ehPend(ab) }; mostrarRefazer(); }
    }
    // Sem refazer: o CNPJ não pode ter outra proposta ativa
    if (!refazer) { const ja = await propostaAtivaDoCnpj(S.cnpj); if (ja) throw erroCnpjJa(ja); }
    // 1.12.73: refazer a proposta de outro vendedor grava a nova versão no nome dele, e o Firestore só deixa o dono (ou o ADM) gravar.
    // Avisa antes, em vez de dar permission-denied
    if (refazer && refazer.owner && refazer.owner !== perfil.uid && !fb.admin) throw new Error(`a proposta nº ${refazer.numero} é de ${refazer.vendedor || 'outro vendedor'}. Só ele ou um ADM atualiza (não é permitido ter duas propostas para o mesmo CNPJ)`);
    const ref = F.doc(F.collection(db, 'propostas'));
    const rf = refazer, versao = rf ? rf.versao + 1 : 1;
    const numero = rf ? String(rf.numero || '').replace(/-R\d+$/, '') + '-R' + versao : hojeIso().replace(/-/g, '').slice(2) + '-' + ref.id.slice(0, 4).toUpperCase();
    const meta = {
      numero, status: 'enviada', owner: perfil.uid, vendedor: perfil.nome || '', vendedorFone: dig(perfil.fone),
      cliente: String(S.cliente || '').trim(), cnpj: S.cnpj || '', contato: String(S.contato || '').trim(), cidade: S.cidade || '', tipoCli: S.tipoCli,
      waCli: n, data: S.data || hojeIso(), validade: S.validade || '',
      totLic: sumRows(S.lic), totMen: sumRows(S.men), totDes: deslocamento(), implantacao: typeof impGeral === 'function' ? impGeral() : (S.implantacao === 'Remota' || S.implantacao === 'Combustível' ? S.implantacao : 'Presencial'), arquivo: fileName(),
      dados: JSON.parse(assin), criado: F.serverTimestamp(),
      ...(window.crmLeadId ? { leadId: window.crmLeadId } : {}),
      ...(rf ? { owner: rf.owner || perfil.uid, vendedor: rf.vendedor || perfil.nome || '', vendedorFone: rf.vendedorFone || dig(perfil.fone), substitui: rf.id, substituiNumero: rf.numero || '', versao, ...(rf.leadId ? { leadId: rf.leadId } : {}) } : {})
    };
    // 1.12.13.011: parte cobrada pela revenda (licenças "Cobrado por: Revenda" e, se marcado, o deslocamento). As páginas do cliente
    // e o Pré TASK não recalculam os itens: o total e o nome da revenda (do dono da proposta) ficam gravados na forma de pagamento
    if (meta.dados && meta.dados.pagamento && typeof meta.dados.pagamento === 'object') {
      const pg = meta.dados.pagamento, rv = Math.round(sumRows((S.lic || []).filter(r => r && r.cobRev)) * 100) / 100;
      delete pg.revTot; delete pg.revNome;
      if (rv > 0) pg.revTot = rv;
      if (rv > 0 || pg.impRev) { let nm = ''; try { nm = await revendaNomePara(meta.owner); } catch (e) {} if (nm) pg.revNome = nm; }
    }
    // 1.12.74: cópia do logo da revenda do dono da proposta, para as páginas do cliente (aprovar, contrato, complementar), que abrem sem login
    let mr = null; try { mr = await marcaRevPara(meta.owner, rf); } catch (e) { console.warn('logo da revenda na proposta', e.code || e); }
    const cnpjD = dig(meta.cnpj), comTrava = cnpjD.length === 14;
    // completo = com a trava do CNPJ e, no Refazer, a versão anterior marcada como substituída no mesmo lote (não sobra duas ativas)
    const montarLote = completo => {
      const lote = F.writeBatch(db);
      lote.set(ref, meta);
      lote.set(F.doc(db, 'propostas', ref.id, 'arquivo', 'pdf'), { b64, nome: fileName() });
      if (mr) lote.set(F.doc(db, 'propostas', ref.id, 'arquivo', 'marca'), mr);
      if (completo && comTrava) lote.set(travaCnpjRef(cnpjD), { propId: ref.id, numero, owner: meta.owner, vendedor: meta.vendedor, em: F.serverTimestamp() });
      if (completo && rf) lote.update(F.doc(db, 'propostas', rf.id), { status: 'substituida', substituidaPor: ref.id, substituidaEm: F.serverTimestamp() });
      return lote;
    };
    let marcouAnt = !!rf;
    try {
      try { await montarLote(true).commit(); }
      catch (e) {
        if (e.code !== 'permission-denied' || !(comTrava || rf)) throw e;
        // Recusado: outra proposta ativa ficou com o CNPJ (dois salvando ao mesmo tempo) ou as regras publicadas ainda são as
        // antigas. Confere: se outra tem o CNPJ, avisa; se não, grava só a proposta, como antes, e marca a anterior depois
        const ja = await propostaAtivaDoCnpj(meta.cnpj, rf ? rf.id : '');
        if (ja && ja.id !== ref.id) throw erroCnpjJa(ja);
        // 1.12.11.023: com CNPJ completo as regras exigem a trava; sem ela não adianta tentar de novo
        if (comTrava) throw new Error('o servidor não aceitou a trava do CNPJ desta proposta. Atualize o app (toque na versão, no topo) e tente de novo. Se continuar, avise o ADM');
        marcouAnt = false;
        await montarLote(false).commit();
      }
    } catch (e) {
      if (e.code === 'permission-denied' && rf && rf.owner && rf.owner !== perfil.uid) throw new Error(`o Firestore não deixou gravar a nova versão no nome de ${rf.vendedor || 'outro vendedor'} (dono da proposta nº ${rf.numero}). Peça a ele ou a um ADM`);
      throw e;
    }
    // UF do cliente num campo próprio (leitura por Estado de atuação na tela Hoje). Gravado à parte, como o pendenteEnvio:
    // se as regras ainda não aceitarem o campo, a proposta fica salva do mesmo jeito e o ADM completa depois.
    { const uf = window.sgUfDe ? window.sgUfDe({ cidade: S.cidade }) : ''; if (uf) F.updateDoc(ref, { uf }).catch(e => console.warn('uf da proposta', e.code || e)); }
    // Nome fantasia (quadro de Propostas): o da consulta do CNPJ feita na proposta. Sem ele, o app completa depois pelo CNPJ
    { const fa = String(S.fantasia || '').trim(); if (fa) F.updateDoc(ref, { fantasia: fa }).then(() => { meta.fantasia = fa; }).catch(e => console.warn('nome fantasia da proposta', e.code || e)); }
    if (!enviar) {
      try { await F.updateDoc(ref, { pendenteEnvio: true }); meta.pendenteEnvio = true; }
      catch (e) { meta.erroPend = e.code || 'erro'; }
    }
    if (rf) {
      if (!marcouAnt) try { await F.updateDoc(F.doc(db, 'propostas', rf.id), { status: 'substituida', substituidaPor: ref.id, substituidaEm: F.serverTimestamp() }); }
      catch (e) { pMsg('A nova versão foi salva, mas não consegui marcar a nº ' + rf.numero + ' como substituída (' + (e.code || 'erro') + ').'); }
      limparRefazer();
    }
    ultimo = { id: ref.id, meta, assin }; travaSync();
    return ultimo;
  }
  // Proposta salva como pendente: ao sair pelo WhatsApp ou pelo link, passa a "enviada" (aguardando aprovação)
  // Pré-Contrato, Solicitação simplificada: texto fixo e cordial pedindo o Contrato Social e o telefone/WhatsApp do estabelecimento
  // Símbolo do WhatsApp (só nos botões que enviam pelo WhatsApp)
  const ICO_WA = '<svg class="icowa" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.9-4.45 9.9-9.91C21.95 6.45 17.5 2 12.04 2Zm0 18.15h-.01a8.23 8.23 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24a8.24 8.24 0 0 1 8.24 8.25c0 4.54-3.7 8.23-8.24 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.17.24-.64.8-.78.97-.14.17-.29.18-.54.06a6.77 6.77 0 0 1-1.99-1.23 7.47 7.47 0 0 1-1.38-1.72c-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.16.04-.31-.02-.43-.06-.12-.56-1.35-.76-1.85-.2-.48-.41-.42-.56-.42h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.24 3.74.59.26 1.05.41 1.41.52.6.19 1.14.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.06-.1-.23-.16-.48-.29Z"/></svg>';
  const ICO_EDIT = '<svg class="icoedit" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
  const ICO_CLIPE = '<svg class="icoclipe" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M21 11.5 12.5 20a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L10.2 17.7a1.7 1.7 0 0 1-2.4-2.4L15.5 7.6"/></svg>';
  const ICO_OK = '<svg class="icook" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M20 6 9 17l-5-5"/></svg>';
  const foneBr = n => { const d = dig(n).replace(/^55(?=\d{10,11}$)/, ''); return d.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3'); };
  // Nome do vendedor que assina as mensagens ao cliente, com a sigla do estado dele em "Argo Sistemas XX" (cidade-uf.js).
  // Os estados de atuação (os da revenda) só são conhecidos para quem está logado; nome de outra pessoa sai como está.
  const vendAssin = (nome, x) => {
    const n = String(nome || '').replace(/\s+/g, ' ').trim(), meu = perfil && n === String(perfil.nome || '').replace(/\s+/g, ' ').trim();
    return window.sgNomeVendUf ? window.sgNomeVendUf(n, meu ? (Array.isArray(perfil.estados) ? perfil.estados : []) : null, x) : n;
  };
  window.sgVendAssin = vendAssin; // usado também pela Agenda e pelo convite dos dados complementares
  const msgSimplificada = p => {
    const nome = String(p.contato || (p.dados && p.dados.contato) || '').replace(/\s+/g, ' ').trim(), vend = vendAssin(perfil.nome || p.vendedor || '', p);
    return `Olá${nome ? ', ' + nome : ''}! Tudo bem?\n\n` +
      `Aqui é ${vend || 'a equipe'}, da Argo Sistemas. Muito obrigado pela confiança em aprovar a proposta nº ${p.numero}${p.cliente ? ' para ' + p.cliente : ''}!\n\n` +
      (aceiteFormaDe(p) === 'simples'
        // Aceite simples: o contrato social não é pedido
        ? `Para seguirmos com o contrato, poderia, por gentileza, nos informar por aqui mesmo o número de telefone/WhatsApp do estabelecimento?\n\n`
        : `Para seguirmos com o contrato, poderia, por gentileza, nos encaminhar por aqui mesmo:\n` +
          `1. Uma cópia do Contrato Social da empresa;\n` +
          `2. O número de telefone/WhatsApp do estabelecimento.\n\n`) +
      `Assim que recebermos, já damos sequência aos próximos passos. Qualquer dúvida, fico à disposição.\n\n` +
      `Um abraço,\n${vend ? vend + ' - ' : ''}Argo`;
  };
  // Pré TASK, Solicitação de informações complementares: link do formulário complementar.html, que o cliente preenche
  // (certificado com senha, logo, cobrança, regime, contabilidade e dados bancários). As respostas entram no Pré TASK.
  const linkComplementar = id => baseUrl('complementar.html') + '#' + id;
  const msgComplementar = p => {
    const nome = String(p.contato || (p.dados && p.dados.contato) || '').replace(/\s+/g, ' ').trim(), vend = vendAssin(perfil.nome || p.vendedor || '', p);
    return `Olá${nome ? ', ' + nome : ''}! Tudo bem?\n\n` +
      `Aqui é ${vend || 'a equipe'}, da Argo Sistemas. Já estamos preparando a implantação do sistema${p.cliente ? ' para ' + p.cliente : ''} (proposta nº ${p.numero}).\n\n` +
      `Para deixarmos tudo pronto, poderia, por gentileza, preencher as informações complementares neste link? Leva poucos minutos:\n${linkComplementar(p.id)}\n\n` +
      `Lá pedimos o certificado digital (com a senha), o logo, os dados de cobrança, o regime tributário, os dados da contabilidade e a conta para a homologação dos boletos.\n\n` +
      `Qualquer dúvida, fico à disposição.\n\nUm abraço,\n${vend ? vend + ' - ' : ''}Argo`;
  };
  const marcarEnviada = id => F.updateDoc(F.doc(db, 'propostas', id), { pendenteEnvio: false, enviadaEm: F.serverTimestamp() });
  function validarEnvio(semWa) { // semWa: Enviar Link da Proposta salva e gera o link mesmo sem o WhatsApp do contato (se tiver, confere e guarda)
    if (!perfil) return null;
    if (!String(S.cliente || '').trim()) { sgFalta('cliente'); aprovMsg('Preencha o cliente antes de enviar.'); return null; }
    if (!String(S.contato || '').trim()) { sgFalta('contato', { nome: 'A/C (contato)' }); aprovMsg('Preencha o A/C (contato): o nome da pessoa que vai receber a proposta.'); return null; }
    if (!TIPOS_CLI.includes(S.tipoCli)) { const bx = $('tipoCliBox'); bx.classList.add('falta'); sgFalta(bx, { nome: 'Tipo de cliente' }); aprovMsg('Escolha o Tipo de cliente (Posto, Central, UN nova de Central, Loja ou Empresa) no começo da proposta.'); return null; }
    if (S.tipoCli === 'Central' && !String((S.central && S.central.nome) || '').trim()) { sgFalta('cenNome', { nome: 'Nome da Central' }); aprovMsg('Preencha o Nome da Central no bloco Central da proposta.'); return null; }
    if (!window.jspdf) { aprovMsg('O gerador de PDF não carregou. Recarregue a página.'); return null; }
    const n = waNum($('waAprov').value);
    if (semWa && !n) return { n: '' };
    if (!n || n.length < 12) { sgFalta('waAprov', n ? { msg: 'Confira o WhatsApp: DDD e número.' } : { nome: 'WhatsApp do contato do cliente' }); aprovMsg(n ? 'Confira o WhatsApp do contato do cliente: DDD e número.' : 'Preencha o WhatsApp do contato do cliente (com DDD).'); return null; }
    return { n };
  }
  $('btnAprov').addEventListener('click', async () => {
    const v = validarEnvio(); if (!v) return;
    const janela = window.sgWa.preabrir();
    const btn = $('btnAprov'); btn.disabled = true; aprovMsg('Salvando a proposta…');
    try {
      const r = await salvarProposta(v.n);
      abrirWa(v.n, textoAprov({ ...r.meta, id: r.id }), janela);
      // o link da proposta (o mesmo que vai na mensagem) já fica gerado aqui embaixo, como no Enviar Link da Proposta
      $('aprovLink').value = linkAprov(r.id); $('aprovLinkRow').hidden = false;
      aprovMsg(`Proposta nº ${r.meta.numero} salva e enviada pelo WhatsApp com o link. O link também está aqui embaixo, se quiser copiar. Acompanhe no CRM, no bloco Propostas.`);
      // e já leva para o bloco Propostas do CRM, com essa proposta aberta no Passo 1 · Proposta
      abrirJornada(r.id, 0);
      pMsg(`Proposta nº ${r.meta.numero} salva e enviada pelo WhatsApp com o link.`);
    } catch (e) {
      window.sgWa.fechar(janela);
      aprovMsg('Não foi possível enviar: ' + (e.code || e.message) + '.');
    } finally { btn.disabled = false; mostrarDireto(); }
  });
  $('btnAprovCopy').addEventListener('click', async () => {
    const v = validarEnvio(true); if (!v) return;
    const btn = $('btnAprovCopy'); btn.disabled = true; aprovMsg('Salvando a proposta…');
    try {
      const r = await salvarProposta(v.n);
      const link = linkAprov(r.id);
      $('aprovLink').value = link; $('aprovLinkRow').hidden = false;
      try { await navigator.clipboard.writeText(link); aprovMsg(`Proposta nº ${r.meta.numero} salva. Link copiado: cole no WhatsApp, e-mail ou onde preferir.`); }
      catch (_) { $('aprovLink').select(); aprovMsg(`Proposta nº ${r.meta.numero} salva. Toque em Copiar ao lado do link.`); }
    } catch (e) { aprovMsg('Não foi possível salvar: ' + (e.code || e.message) + '.'); }
    finally { btn.disabled = false; mostrarDireto(); }
  });
  $('btnAprovSalvar')?.addEventListener('click', async () => { // ?. : se o aparelho ainda tiver o index.html antigo (sem o botão), o resto do app não pode parar
    const v = validarEnvio(); if (!v) return;
    const btn = $('btnAprovSalvar'); btn.disabled = true; aprovMsg('Salvando a proposta…');
    try {
      const r = await salvarProposta(v.n, false);
      aprovMsg(r.meta.erroPend ? `Proposta nº ${r.meta.numero} salva, mas não consegui marcá-la como pendente de envio (${r.meta.erroPend}). Ela aparece como Aguardando aprovação.` : ehPend(r.meta) ? `Proposta nº ${r.meta.numero} salva como pendente de envio. Ela fica no CRM, no bloco Propostas: envie quando quiser, por aqui ou por lá. O cliente já fechou com você? Use Enviar proposta + Contrato para ir direto ao Pré-Contrato.` : `A proposta nº ${r.meta.numero} já foi salva e enviada sem mudanças desde então.`);
    } catch (e) { aprovMsg('Não foi possível salvar: ' + (e.code || e.message) + '.'); }
    finally { btn.disabled = false; mostrarDireto(); }
  });
  /* 26.12.06: Enviar proposta + Contrato. Só aparece com a proposta salva como pendente de envio e sem mudanças desde então
     (depois de Salvar proposta, ou ao abrir uma pendente). Pula a aprovação do cliente pelo link: a proposta passa a "aprovada"
     com a marca envioDireto (quem liberou e quando) e abre o Passo 2 · Pré-Contrato. Ao enviar o contrato, a mensagem avisa
     e o contrato.html mostra primeiro o resumo da proposta (itens e valores), já que o cliente não passou pela página de aprovação.
     As regras do Firestore precisam aceitar a mudança feita pelo dono: docs/envio-direto-firestore.rules */
  const diretoVale = () => !!ultimo && ultimo.assin === JSON.stringify(S) && ehPend(ultimo.meta) && !ultimo.meta.erroPend;
  function mostrarDireto() {
    // Visualizar proposta: com a proposta salva ou enviada e sem mudanças desde então
    const bv = $('btnAprovVer'); if (bv) bv.hidden = !(ultimo && ultimo.assin === JSON.stringify(S));
    const b = $('btnDireto'), c = $('diretoConf'); if (!b) return; // index.html antigo, sem o botão
    const ok = diretoVale(); b.hidden = !ok; if (!ok && c) c.hidden = true;
  }
  // Visualizar proposta: abre na tela o PDF que foi salvo (o mesmo que o cliente vê pelo link), com Baixar
  $('btnAprovVer')?.addEventListener('click', () => {
    if (!(ultimo && ultimo.assin === JSON.stringify(S))) { mostrarDireto(); aprovMsg('A proposta mudou depois de salva. Salve ou envie de novo para visualizar.'); return; }
    const r = ultimo, nome = r.meta.arquivo || 'Proposta Argo.pdf';
    const carregar = async () => {
      const snap = await F.getDoc(F.doc(db, 'propostas', r.id, 'arquivo', 'pdf'));
      if (!snap.exists()) throw new Error('PDF não encontrado');
      const bin = atob(snap.data().b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return { blob: new Blob([u8], { type: 'application/pdf' }), nome };
    };
    const rot = `Proposta nº ${r.meta.numero} · ${r.meta.cliente || ''}`;
    if (window.sgVerArquivo) return window.sgVerArquivo('Proposta nº ' + r.meta.numero, rot, carregar, { direto: true });
    carregar().then(({ blob }) => { const url = URL.createObjectURL(blob); window.open(url, '_blank'); setTimeout(() => URL.revokeObjectURL(url), 120000); })
      .catch(e => aprovMsg('Não foi possível abrir o PDF (' + (e.code || e.message) + ').'));
  });
  $('btnDireto')?.addEventListener('click', () => {
    if (!diretoVale()) { mostrarDireto(); return; }
    const p = ultimo.meta;
    $('diretoTxt').textContent = `Proposta nº ${p.numero} · ${p.cliente}${p.contato ? ' · A/C ' + p.contato : ''}. Use quando o cliente já fechou com você e não precisa aprovar pelo link.`;
    $('diretoConf').hidden = false; $('btnDiretoOk').focus();
  });
  $('btnDiretoCanc')?.addEventListener('click', () => { $('diretoConf').hidden = true; $('btnDireto').focus(); });
  $('btnDiretoOk')?.addEventListener('click', async () => {
    if (!diretoVale()) { mostrarDireto(); aprovMsg('A proposta mudou depois de salva. Toque em Salvar proposta de novo.'); return; }
    const v = validarEnvio(); if (!v) return;
    const btn = $('btnDiretoOk'); btn.disabled = true; aprovMsg('Liberando a proposta para o Pré-Contrato…');
    const r = ultimo;
    try {
      if (v.n && v.n !== r.meta.waCli) { r.meta.waCli = v.n; F.updateDoc(F.doc(db, 'propostas', r.id), { waCli: v.n }).catch(() => {}); }
      const quem = perfil.nome || perfil.email || '';
      await F.updateDoc(F.doc(db, 'propostas', r.id), { status: 'aprovada', aprovadoEm: F.serverTimestamp(), pendenteEnvio: false, enviadaEm: F.serverTimestamp(), envioDireto: true, envioDiretoPor: quem, envioDiretoUid: perfil.uid });
      Object.assign(r.meta, { status: 'aprovada', pendenteEnvio: false, envioDireto: true, envioDiretoPor: quem });
      $('diretoConf').hidden = true; mostrarDireto(); travaSync();
      aprovMsg(`Proposta nº ${r.meta.numero} liberada para o Pré-Contrato. Ao enviar o contrato, o cliente vê junto o resumo da proposta.`);
      abrirJornada(r.id, 1);
      pMsg(`Proposta nº ${r.meta.numero} liberada sem a aprovação pelo link. Próximo passo: Pré-Contrato. Quando o contrato for enviado, o cliente recebe junto o resumo da proposta.`);
    } catch (e) {
      aprovMsg(e.code === 'permission-denied' ? 'O servidor ainda não deixa liberar a proposta sem a aprovação do cliente. Peça ao administrador para publicar a regra nova do Firestore (Enviar proposta + Contrato). Enquanto isso, envie pelo WhatsApp ou pelo link.' : 'Não foi possível liberar: ' + (e.code || e.message) + '.');
    } finally { btn.disabled = false; }
  });
  // O link só vale para a proposta como foi salva e com os obrigatórios preenchidos: se algo mudou depois, some e pede salvar de novo
  const linkVale = () => !!ultimo && ultimo.assin === JSON.stringify(S) && !!validarEnvio(true);
  $('viewProp').addEventListener('input', e => { if (e.target.id !== 'aprovLink' && !$('aprovLinkRow').hidden && !(ultimo && ultimo.assin === JSON.stringify(S))) $('aprovLinkRow').hidden = true; if (e.target.id !== 'aprovLink') mostrarDireto(); });
  $('viewProp').addEventListener('change', () => mostrarDireto()); // itens e opções que só disparam change (selects, caixas)
  $('btnAprovLinkCopy').addEventListener('click', async () => {
    if (!linkVale()) { $('aprovLinkRow').hidden = true; if (ultimo && ultimo.assin !== JSON.stringify(S)) aprovMsg('A proposta mudou depois de salva. Toque em "Enviar Link da Proposta" para salvar e gerar o link de novo.'); return; }
    const i = $('aprovLink'); i.select();
    let ok = false;
    try { await navigator.clipboard.writeText(i.value); ok = true; } catch (_) { try { ok = document.execCommand('copy'); } catch (__) {} }
    if (!ok) { aprovMsg('Selecione o link e copie.'); return; }
    aprovMsg('Link copiado.');
    // 1.12.49: copiado o link, leva para o bloco Propostas do CRM com essa proposta aberta no Passo 1 · Proposta (como no Enviar pelo WhatsApp)
    abrirJornada(ultimo.id, 0);
    pMsg(`Proposta nº ${ultimo.meta.numero} salva. Link copiado: cole no WhatsApp, e-mail ou onde preferir.`);
  });
  $('btnNova').addEventListener('click', () => { $('waAprov').value = ''; $('aprovLinkRow').hidden = true; ultimo = null; travaSync(); mostrarDireto(); });
  $('btnAjSalvar')?.addEventListener('click', async () => {
    const btn = $('btnAjSalvar'); btn.disabled = true; aprovMsg('Salvando as alterações…');
    try {
      const r = await salvarAjuste();
      if (!r) return;
      const m = `Valores da proposta nº ${r.p.numero} alterados.${r.ctMsg}`;
      aprovMsg(m); abrirJornada(r.p.id, 0); pMsg(m);
    } catch (e) { aprovMsg('Não foi possível salvar: ' + (e.code || e.message) + '.'); }
    finally { btn.disabled = false; }
  });
  document.addEventListener('click', e => { if (!e.target.closest('[data-ajcancel]') || !ajuste) return; const id = ajuste.id; limparAjuste(); msg('Alteração cancelada. Nada foi gravado.'); abrirJornada(id, 0); });

  // Abrir / Atualizar-Refazer uma proposta salva (cards do quadro e aviso de CNPJ já com proposta na Nova proposta)
  // a === 'base': usa os itens da proposta como ponto de partida de uma proposta nova (não substitui a anterior)
  function abrirProposta(p, a) {
    if (a === 'ajustar') {
      if (!fb.admin) return;
      propAberta = p.id;
      S = { ...JSON.parse(JSON.stringify(p.dados || {})) }; save(); renderProp(); aplicarValidade(); totals();
      $('waAprov').value = p.waCli ? String(p.waCli).replace(/^55/, '') : '';
      ultimo = null; limparRefazer(); window.crmLeadId = p.leadId || '';
      ajuste = { id: p.id, numero: p.numero, ctAceito: !!p.ctAceitoEm, ctGerado: !!p.ctEm && !p.ctAceitoEm,
        situacao: p.ctAceitoEm ? 'com contrato aceito' : p.ctEm ? 'contrato aguardando aceite' : 'aprovada' };
      mostrarAjuste(); travaSync(); mostrarDireto();
      showTab(false); abrirAba('tabProp');
      msg(`Proposta nº ${p.numero} aberta para alterar os valores. Salve no fim da página.`);
      aprovMsg('Salvar alterações atualiza esta mesma proposta. Nada é enviado ao cliente.');
      setTimeout(() => { const t = $('ajusteTopo'); if (t) t.scrollIntoView({ block: 'center' }); }, 60);
      return;
    }
    if (a === 'base') {
      S = { ...JSON.parse(JSON.stringify(p.dados || {})), data: hojeIso() }; save(); renderProp(); aplicarValidade(); totals();
      ultimo = null; limparRefazer(); mostrarDireto(); propAberta = p.id; window.crmLeadId = p.leadId || window.crmLeadId || '';
      showTab(false); abrirAba('tabProp');
      msg(`Itens da proposta nº ${p.numero} carregados como ponto de partida. Esta será uma proposta nova: a nº ${p.numero} continua como está.`); return;
    }
    propAberta = p.id;
    S = { ...JSON.parse(JSON.stringify(p.dados || {})) }; save(); renderProp(); aplicarValidade(); totals();
    $('waAprov').value = p.waCli ? String(p.waCli).replace(/^55/, '') : '';
    ultimo = null;
    // Pendente de envio: abrir e enviar sem mudanças usa a mesma proposta; se mudar algo, a nova versão entra no lugar dela
    if (a === 'refazer' || ehPend(p)) { refazer = { id: p.id, numero: p.numero, owner: p.owner, vendedor: p.vendedor, vendedorFone: p.vendedorFone, leadId: p.leadId || '', versao: p.versao || 1, pend: a !== 'refazer' }; mostrarRefazer(); }
    else limparRefazer();
    if (ehPend(p)) ultimo = { id: p.id, meta: { ...p }, assin: JSON.stringify(S) };
    travaSync(); mostrarDireto();
    showTab(false); abrirAba('tabProp');
    if (ehPend(p)) { msg(`Proposta nº ${p.numero} (pendente de envio) carregada. Envie pelo WhatsApp, copie o link ou use Enviar proposta + Contrato no fim da página.`); return; }
    msg(a === 'refazer' ? `Proposta nº ${p.numero} aberta para atualizar. Ajuste o que precisar e envie: a nova versão substitui esta.` : `Proposta nº ${p.numero} carregada. Se mudar algo, envie de novo para aprovação.`);
  }
  /* 1.12.78: ADM muda o vendedor da proposta com o botão direito no card (quadro ou detalhe). Troca o dono (owner, vendedor,
     vendedorFone) da proposta e do lead do CRM vinculado (leadId), e anota no lead. Só vendedores ativos */
  let vendCache = null;
  async function vendedoresAtivos() {
    if (vendCache) return vendCache;
    const qs = await F.getDocs(F.collection(db, 'usuarios'));
    vendCache = qs.docs.map(d => ({ uid: d.id, ...d.data() })).filter(u => u.ativo && !u.excluido && (u.papel === 'vendedor' || u.papel === 'adm' || (Array.isArray(u.papeis) && u.papeis.some(x => x === 'vendedor' || x === 'adm'))))
      .sort((a, b) => String(a.nome || a.email).localeCompare(String(b.nome || b.email), 'pt-BR'));
    setTimeout(() => { vendCache = null; }, 120000); return vendCache;
  }
  const fecharMenuVend = () => { const m = $('pVendMenu'); if (m) m.remove(); };
  async function menuVendedor(p, x, y) {
    fecharMenuVend();
    const m = document.createElement('div'); m.id = 'pVendMenu'; m.className = 'pvendmenu'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Mudar vendedor');
    m.innerHTML = `<b>Mudar vendedor</b><small>Proposta nº ${esc(p.numero || '')} · ${esc(p.cliente || '')}</small><small>Hoje: ${esc(p.vendedor || '—')}</small><select aria-label="Novo vendedor"><option value="">Carregando…</option></select><div class="pvbt"><button type="button" class="primary" data-pv="ok">Mudar</button><button type="button" data-pv="canc">Cancelar</button></div><small class="pvmsg" role="status"></small>`;
    document.body.appendChild(m);
    const w = 300; m.style.left = Math.max(8, Math.min(x, window.innerWidth - w - 8)) + 'px'; m.style.top = Math.max(8, Math.min(y, window.innerHeight - 220)) + 'px';
    const sel = m.querySelector('select'), msgV = t => { m.querySelector('.pvmsg').textContent = t; };
    try { const vs = await vendedoresAtivos(); sel.innerHTML = '<option value="">Escolha o vendedor</option>' + vs.filter(u => u.uid !== p.owner).map(u => `<option value="${esc(u.uid)}">${esc(u.nome || u.email)}</option>`).join(''); sel.focus(); }
    catch (e) { msgV('Não foi possível carregar os vendedores (' + (e.code || e.message) + ').'); }
    m.addEventListener('click', async e => {
      const a = e.target.dataset.pv; if (!a) return;
      if (a === 'canc') return fecharMenuVend();
      const u = (vendCache || []).find(x => x.uid === sel.value); if (!u) { msgV('Escolha o vendedor.'); sel.focus(); return; }
      e.target.disabled = true; msgV('Mudando…');
      const novo = { owner: u.uid, vendedor: u.nome || u.email || '', vendedorFone: dig(u.fone) };
      try {
        await F.updateDoc(F.doc(db, 'propostas', p.id), { ...novo, vendedorAntes: p.vendedor || '', vendedorMudadoEm: F.serverTimestamp(), vendedorMudadoPor: perfil.nome || perfil.email || '' });
        let lead = '';
        if (p.leadId) {
          try { await F.updateDoc(F.doc(db, 'crm', p.leadId), { owner: u.uid, vendedor: novo.vendedor, notas: F.arrayUnion({ tipo: 'Anotação', texto: `Vendedor alterado de ${p.vendedor || '—'} para ${novo.vendedor} (proposta nº ${p.numero || ''}).`, em: new Date().toISOString(), por: perfil.nome || perfil.email || '' }), alterado: F.serverTimestamp() }); lead = ' O lead do CRM também passou para ele.'; }
          catch (er) { lead = ' O lead do CRM não foi alterado (' + (er.code || 'erro') + ').'; }
        }
        Object.assign(p, novo); fecharMenuVend();
        pMsg(`Proposta nº ${p.numero} agora é de ${novo.vendedor}.${lead}`);
      } catch (er) { e.target.disabled = false; msgV('Não foi possível mudar (' + (er.code || er.message) + ').'); }
    });
  }
  /* Botão direito (ou toque longo no celular) nos cards de Propostas: Editar nome fantasia (dono ou ADM) e Mudar vendedor (só ADM).
     O menu e a caixa de edição são os mesmos do funil de Leads (crm.js usa window.sgMenuCard e window.sgEditarFantasia). */
  window.sgMenuCard = (itens, x, y) => {
    fecharMenuVend(); itens = itens.filter(Boolean); if (!itens.length) return;
    const m = document.createElement('div'); m.id = 'pVendMenu'; m.className = 'pvendmenu sgmenu'; m.setAttribute('role', 'menu');
    m.innerHTML = itens.map((it, i) => `<button type="button" role="menuitem" data-mi="${i}">${esc(it.t)}</button>`).join('');
    document.body.appendChild(m);
    m.style.left = Math.max(8, Math.min(x, window.innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = Math.max(8, Math.min(y, window.innerHeight - m.offsetHeight - 8)) + 'px';
    m.querySelector('button').focus();
    m.addEventListener('click', e => { const b = e.target.closest('[data-mi]'); if (!b) return; const it = itens[+b.dataset.mi]; fecharMenuVend(); it.f(); });
  };
  window.sgEditarFantasia = ({ razao, atual, onde, x, y, salvar }) => {
    fecharMenuVend();
    const m = document.createElement('div'); m.id = 'pVendMenu'; m.className = 'pvendmenu'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Editar nome fantasia');
    m.innerHTML = `<b>Editar nome fantasia</b><small>${esc(onde || '')}</small><small>Razão social: ${esc(razao || '—')}</small><input type="text" maxlength="80" aria-label="Nome fantasia" placeholder="Como o cliente é conhecido" value="${esc(atual || '')}"><div class="pvbt"><button type="button" class="primary" data-pv="ok">Salvar</button><button type="button" data-pv="canc">Cancelar</button></div><small class="pvmsg" role="status">Vazio: o card mostra só a razão social.</small>`;
    document.body.appendChild(m);
    m.style.left = Math.max(8, Math.min(x, window.innerWidth - 300 - 8)) + 'px'; m.style.top = Math.max(8, Math.min(y, window.innerHeight - m.offsetHeight - 8)) + 'px';
    const inp = m.querySelector('input'), msgV = t => { m.querySelector('.pvmsg').textContent = t; };
    inp.focus(); inp.select();
    const ok = async () => {
      const v = inp.value.replace(/\s+/g, ' ').trim(), bt = m.querySelector('[data-pv=ok]');
      bt.disabled = true; msgV('Salvando…');
      try { await salvar(v); fecharMenuVend(); } catch (er) { bt.disabled = false; msgV('Não foi possível salvar (' + (er.code || er.message) + ').'); }
    };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
    m.addEventListener('click', e => { const a = e.target.dataset.pv; if (a === 'canc') fecharMenuVend(); else if (a === 'ok') ok(); });
  };
  // Toque longo (celular): abre o mesmo menu do botão direito e evita o clique que viria depois
  window.sgToqueLongo = (sel, abrir) => {
    let t = null, ini = null, abriu = false;
    document.addEventListener('touchstart', e => { const c = e.target.closest(sel); if (!c || e.touches.length !== 1) return; abriu = false; const tc = e.touches[0]; ini = { x: tc.clientX, y: tc.clientY }; clearTimeout(t); t = setTimeout(() => { abriu = true; if (navigator.vibrate) navigator.vibrate(15); abrir(c, ini.x, ini.y); }, 550); }, { passive: true });
    document.addEventListener('touchmove', e => { if (!t || !ini) return; const tc = e.touches[0]; if (Math.abs(tc.clientX - ini.x) > 10 || Math.abs(tc.clientY - ini.y) > 10) { clearTimeout(t); t = null; } }, { passive: true });
    document.addEventListener('touchend', e => { clearTimeout(t); t = null; if (abriu && e.target.closest(sel)) { e.preventDefault(); abriu = false; } });
  };
  const SEL_PCARD = '#pBoard .pmini[data-foco], #pList .pcard[data-id], #pList .pmini[data-foco]';
  function menuProposta(c, x, y) {
    const p = propsTodas.find(q => q.id === (c.dataset.foco || c.dataset.id)); if (!p) return false;
    const pode = fb.admin || p.owner === perfil?.uid;
    window.sgMenuCard([
      pode && { t: 'Editar nome fantasia', f: () => window.sgEditarFantasia({ razao: p.cliente, atual: p.fantasia, onde: `Proposta nº ${p.numero || ''}`, x, y, salvar: async v => {
        await F.updateDoc(F.doc(db, 'propostas', p.id), { fantasia: v });
        if (p.leadId) F.updateDoc(F.doc(db, 'crm', p.leadId), { fantasia: v }).catch(er => console.warn('nome fantasia do lead', er.code || er));
        pMsg(v ? `Nome fantasia salvo: ${v}.` : 'Nome fantasia apagado: o card mostra a razão social.');
      } }) },
      fb.admin && { t: 'Mudar vendedor', f: () => menuVendedor(p, x, y) }
    ], x, y);
    return pode || fb.admin;
  }
  document.addEventListener('contextmenu', e => {
    const c = e.target.closest(SEL_PCARD); if (!c) return;
    if (menuProposta(c, e.clientX, e.clientY)) e.preventDefault();
  });
  window.sgToqueLongo(SEL_PCARD, (c, x, y) => menuProposta(c, x, y));
  document.addEventListener('mousedown', e => { if ($('pVendMenu') && !e.target.closest('#pVendMenu')) fecharMenuVend(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') fecharMenuVend(); });
  window.sgAbrirProposta = (id, a) => { const p = propsTodas.find(x => x.id === id); if (p) abrirProposta(p, a); };
  // Aviso de CNPJ já com proposta (index.html): quem pode refazer (o dono ou o ADM, como o botão do card) e abrir a proposta no quadro
  window.sgPodeRefazer = p => !!p && (!p.owner || p.owner === perfil.uid || !!fb.admin);
  window.sgAbrirJornada = id => abrirJornada(id, 0);
  // Propostas já salvas com este CNPJ (para o aviso na Nova proposta). A proposta aberta agora não entra.
  let propAberta = '';
  $('btnNova').addEventListener('click', () => { propAberta = ''; });
  window.sgPropAberta = () => propAberta || (refazer && refazer.id) || '';
  window.sgPropostasDoCnpj = cnpj => { const d = dig(cnpj); return d.length === 14 ? propsTodas.filter(p => dig(p.cnpj) === d) : []; };

  /* ---------- Aba Propostas ---------- */
  let unsubP = null, props = [], propsTodas = [];
  function ouvirPropostas() {
    if (unsubP) unsubP();
    const col = F.collection(db, 'propostas');
    const q = fb.admin ? F.query(col, F.orderBy('criado', 'desc'), F.limit(500)) : F.query(col, F.where('owner', '==', perfil.uid)); // ADM: mesma consulta do CRM (crm.js), o Firestore lê uma vez só para as duas telas
    unsubP = F.onSnapshot(q, qs => {
      propsTodas = qs.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => p.status !== 'substituida') // versões antigas ficam guardadas, mas saem do quadro
        .sort((a, b) => (b.criado?.seconds || 9e9) - (a.criado?.seconds || 9e9));
      props = window.sgViaUnica ? window.sgViaUnica(propsTodas) : propsTodas; // vias iguais aprovadas viram um card só (vias.js)
      completarUf(qs.docs); completarFantasia(qs.docs);
      desenharPropostas(); gravarFimTask();
      ouvirComp();
    }, e => pMsg('Não foi possível carregar as propostas (' + (e.code || 'erro') + ').'));
  }
  A.onAuthStateChanged(auth, u => { if (!u && unsubP) { unsubP(); unsubP = null; props = []; propsTodas = []; } });
  /* Campo uf da proposta (sigla do estado do cliente): é por ele que o vendedor lê as propostas dos Estados de atuação da revenda
     (tela Hoje e regra do Firestore em docs/estados-firestore.rules). As propostas novas já saem com ele; as antigas o ADM completa
     ao abrir o app (uma vez por proposta, só as que têm UF na cidade). Falhou a gravação: fica para a próxima. */
  const ufFeito = new Set();
  function completarUf(docs) {
    if (!fb.admin || !window.sgUfDe) return;
    docs.forEach(d => {
      const p = d.data(); if (p.uf !== undefined || ufFeito.has(d.id)) return;
      const uf = window.sgUfDe(p); if (!uf) return;
      ufFeito.add(d.id); F.updateDoc(d.ref, { uf }).catch(e => console.warn('uf da proposta', d.id, e.code || e));
    });
  }
  /* Nome fantasia do cliente (campo propostas/{id}.fantasia), mostrado no quadro e na lista de Propostas acima da razão social.
     As propostas novas já saem com ele (consulta do CNPJ). As antigas o dono ou o ADM completam ao abrir o app: uma consulta
     do CNPJ por proposta, uma de cada vez. Sem nome fantasia na Receita grava vazio, para não consultar de novo. */
  const normNome = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  const fantasiaDe = p => { const f = String(p.fantasia || '').trim(); return f && normNome(f) !== normNome(p.cliente) ? f : ''; };
  const fantFeito = new Set(), fantFila = [];
  let fantRodando = false;
  function completarFantasia(docs) {
    if (!window.cnpjInfo || !perfil) return;
    docs.forEach(d => {
      const p = d.data(); if (p.fantasia !== undefined || fantFeito.has(d.id) || dig(p.cnpj).length !== 14) return;
      if (!fb.admin && p.owner !== perfil.uid) return;
      fantFeito.add(d.id); fantFila.push(d);
    });
    if (fantRodando) return; fantRodando = true;
    (async () => {
      while (fantFila.length) {
        const d = fantFila.shift();
        try { const r = await window.cnpjInfo(dig(d.data().cnpj)); if (r) await F.updateDoc(d.ref, { fantasia: r.fantasia || '' }); }
        catch (e) { console.warn('nome fantasia da proposta', d.id, e.code || e); }
        await new Promise(ok => setTimeout(ok, 700));
      }
      fantRodando = false;
    })();
  }
  /* Informações complementares: andamento do cliente no formulário (complementar.html), lido de etapa2/resposta.valores.compStatus.
     Só para as propostas do próprio vendedor (ou todas, no ADM) com o formulário já enviado e o Pré TASK ainda não salvo. */
  const COMP = {}, compUnsub = {};
  let compT = null;
  const compDe = p => COMP[p.id] || null;
  const compRespondido = p => { const c = compDe(p); return !!((c && (c.respondidoEm || c.compEm)) || p.compEm); };
  function ouvirComp() {
    const quer = new Set(props.filter(p => libE4(p) && !p.e4Em && (Array.isArray(p.e4Envios) && p.e4Envios.length || p.compEm)).map(p => p.id));
    Object.keys(compUnsub).forEach(id => { if (!quer.has(id)) { try { compUnsub[id](); } catch (e) {} delete compUnsub[id]; delete COMP[id]; } });
    quer.forEach(id => {
      if (compUnsub[id]) return;
      compUnsub[id] = F.onSnapshot(F.doc(db, 'propostas', id, 'etapa2', 'resposta'), sn => {
        const v = (sn.exists() && sn.data().valores) || {}, novo = { ...(v.compStatus || {}), compEm: v.compEm || '' };
        if (JSON.stringify(novo) === JSON.stringify(COMP[id] || null)) return;
        COMP[id] = novo; clearTimeout(compT); compT = setTimeout(() => { desenharPropostas(); avisosComp(); }, 150);
      }, e => console.warn('andamento das informações complementares', e.code || e));
    });
    avisosComp();
  }
  A.onAuthStateChanged(auth, u => { if (!u) { Object.values(compUnsub).forEach(f => { try { f(); } catch (e) {} }); Object.keys(compUnsub).forEach(k => delete compUnsub[k]); Object.keys(COMP).forEach(k => delete COMP[k]); } });
  // Sino: o cliente respondeu e o Pré TASK ainda não foi salvo (um aviso por resposta; tocar abre o Passo 4 do card)
  function avisosComp() {
    if (!window.shotgunAvisos) return;
    const out = [];
    props.forEach(p => {
      if (p.e4Em || !compRespondido(p)) return;
      const c = compDe(p) || {}, em = c.respondidoEm || c.compEm || '', t = em ? Date.parse(em) : (p.compEm && p.compEm.toMillis ? p.compEm.toMillis() : Date.now());
      out.push({ id: 'comp:' + p.id + ':' + (em || 'x'), titulo: 'Cliente respondeu as informações complementares: ' + (p.cliente || p.numero || ''), texto: `Proposta nº ${p.numero}. Toque para preencher o Pré TASK com as respostas.${(c.depois || []).length ? '\nVai enviar depois: ' + c.depois.join(', ') + '.' : ''}`, setor: 'propostas', t, abrir: () => abrirJornada(p.id, 3) });
    });
    window.shotgunAvisos('comp', out);
  }
  // 1.13.3: resumo curto do andamento, para o quadro de Propostas e o título do Passo 4 (null quando o formulário não foi enviado)
  function compResumo(p) {
    if (p.e4Em) return null;
    const env = Array.isArray(p.e4Envios) && p.e4Envios.length, c = compDe(p) || {};
    if (compRespondido(p)) return { cls: 'ok', txt: 'cliente respondeu', longo: 'Formulário respondido pelo cliente' };
    if (!env) return null;
    const tot = Number(c.total) || 0, n = Math.min(Number(c.preenchidos) || 0, tot);
    if (c.abertoEm && tot) return { cls: 'wait', txt: `cliente preenchendo ${n}/${tot}`, longo: `Cliente preenchendo o formulário · ${n} de ${tot} itens` };
    if (c.abertoEm) return { cls: 'wait', txt: 'cliente abriu o formulário', longo: 'Cliente abriu o formulário' };
    return { cls: 'wait', txt: 'formulário enviado', longo: 'Formulário enviado · o cliente ainda não abriu' };
  }
  const fmtIso = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); };
  // Linha do tempo no Passo 4: enviado → aberto → preenchendo → respondido
  function compHtml(p) {
    const env = Array.isArray(p.e4Envios) ? p.e4Envios : [], c = compDe(p) || {}, resp = c.respondidoEm || c.compEm || (p.compEm && p.compEm.toDate ? p.compEm.toDate().toISOString() : '');
    if (!env.length && !resp) return '';
    const ult = env.reduce((a, b) => !a || String(b.em) > String(a.em) ? b : a, null);
    const tot = Number(c.total) || 0, n = Math.min(Number(c.preenchidos) || 0, tot), pct = tot ? Math.round(n / tot * 100) : 0;
    const passos = [
      { ok: !!ult || !!resp, t: 'Enviado', d: ult ? fmtIso(ult.em) : '' },
      { ok: !!c.abertoEm || !!resp, t: 'Aberto pelo cliente', d: c.abertoEm ? (Number(c.aberturas) > 1 ? c.aberturas + ' vezes · última em ' : '') + fmtIso(c.abertoEm) : '' },
      { ok: !!resp || (tot && n >= tot), atual: !resp && !!c.abertoEm, t: resp ? 'Preenchido' : 'Preenchendo', d: tot ? `${n} de ${tot} itens` : '' },
      { ok: !!resp, t: 'Respondido', d: resp ? fmtIso(resp) : '' }
    ];
    const atual = resp ? -1 : passos.findIndex(x => !x.ok);
    return `<div class="compst${resp ? ' fim' : ''}"><div class="cstit">Informações complementares · preenchimento pelo cliente${resp ? '' : ' <span class="pill wait">ao vivo</span>'}</div>
      <ol class="cslinha">${passos.map((x, i) => `<li class="${x.ok ? 'ok' : i === atual ? 'atual' : ''}"><span class="b" aria-hidden="true">${x.ok ? '✓' : i + 1}</span><span class="tx"><b>${x.t}</b>${x.d ? `<small>${esc(x.d)}</small>` : ''}</span></li>`).join('')}</ol>
      ${tot && !resp ? `<div class="csbar" role="progressbar" aria-valuemin="0" aria-valuemax="${tot}" aria-valuenow="${n}" aria-label="Itens preenchidos pelo cliente"><span style="width:${pct}%"></span></div>` : ''}
      ${resp ? `<div class="meta">${(c.depois || []).length ? 'Vai enviar depois: <b>' + esc(c.depois.join(', ')) + '</b>. ' : ''}As respostas já estão no Pré TASK. Toque em <b>Preencher Pré TASK Vendedor</b> para conferir e salvar.</div>` : !c.abertoEm && ult ? '<div class="meta">O cliente ainda não abriu o link. Se demorar, envie de novo.</div>' : ''}</div>`;
  }
  // Gerente da revenda: a tela Hoje também traz as propostas dos outros usuários da revenda (só leitura)
  let unsubEq = [], propsEq = [], equipe = {};
  const pararEquipe = () => { unsubEq.forEach(f => { try { f(); } catch (e) {} }); unsubEq = []; propsEq = []; equipe = {}; };
  async function ouvirEquipe() {
    pararEquipe(); if (!fb.gerente || !fb.revenda) return;
    try {
      const qs = await F.getDocs(F.query(F.collection(db, 'usuarios'), F.where('revenda', '==', fb.revenda.id)));
      qs.forEach(d => { if (d.id !== perfil.uid && !d.data().excluido) equipe[d.id] = d.data().nome || d.data().email || 'Usuário'; });
    } catch (e) { desenharHoje(); return; } // regras ainda não publicadas: o Hoje fica só com as propostas do próprio gerente
    const uids = Object.keys(equipe), partes = {};
    for (let i = 0; i < uids.length; i += 30) {
      const k = i;
      unsubEq.push(F.onSnapshot(F.query(F.collection(db, 'propostas'), F.where('owner', 'in', uids.slice(i, i + 30))), qs => {
        partes[k] = qs.docs.map(d => ({ id: d.id, ...d.data(), _equipe: true })).filter(p => p.status !== 'substituida' && (!window.sgNaAtuacao || window.sgNaAtuacao(p, perfil.estados))); // só clientes nos Estados de atuação da revenda
        propsEq = Object.values(partes).flat(); if (window.sgViaUnica) propsEq = window.sgViaUnica(propsEq); desenharPropostas(); // desenha o quadro (com as da equipe) e o Hoje
      }, () => {}));
    }
    desenharHoje();
  }
  A.onAuthStateChanged(auth, u => { if (!u) pararEquipe(); });
  // Vendedor: a tela Hoje também traz as propostas de outros vendedores com cliente nos Estados de atuação da revenda (só leitura).
  // Lê pelo campo uf (regra em docs/estados-firestore.rules). Sem a regra publicada, o Hoje fica só com as propostas da pessoa.
  let unsubEst = null, propsEst = [];
  const pararEstados = () => { if (unsubEst) { try { unsubEst(); } catch (e) {} } unsubEst = null; propsEst = []; };
  function ouvirEstados() {
    pararEstados();
    const ufs = (Array.isArray(perfil.estados) ? perfil.estados : []).slice(0, 30);
    if (fb.admin || fb.task || !ufs.length) return;
    unsubEst = F.onSnapshot(F.query(F.collection(db, 'propostas'), F.where('uf', 'in', ufs)), qs => {
      propsEst = qs.docs.map(d => ({ id: d.id, ...d.data(), _estado: true })).filter(p => p.status !== 'substituida' && p.owner !== perfil.uid);
      if (window.sgViaUnica) propsEst = window.sgViaUnica(propsEst);
      desenharHoje();
    }, e => { console.warn('Hoje: propostas dos estados', e.code || e); propsEst = []; desenharHoje(); });
  }
  A.onAuthStateChanged(auth, u => { if (!u) pararEstados(); });

  const fmtD = iso => { if (!iso) return ''; const [y, m, d] = String(iso).split('-'); return `${d}/${m}/${y}`; };
  const fmtTs = ts => ts && ts.toDate ? ts.toDate().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
  /* Passos 2, 3 e 4: registro dos envios pelos botões do WhatsApp (último de cada tipo e quantas vezes).
     Passo 2 grava em e2Envios (form, simples); Passo 3 em ctEnvios (contrato); Passo 4 em e4Envios (comp). */
  const ENVIO_TXT = { form: 'Formulário enviado pelo WhatsApp', simples: 'Solicitação simplificada enviada pelo WhatsApp', contrato: 'Contrato enviado pelo WhatsApp', comp: 'Formulário de informações complementares enviado pelo WhatsApp' };
  function enviosHtml(lista, tipos) {
    lista = Array.isArray(lista) ? lista : []; if (!lista.length) return '';
    const linhas = tipos.map(t => {
      const doTipo = lista.filter(x => x && x.tipo === t); if (!doTipo.length) return '';
      const u = doTipo.reduce((a, b) => String(b.em) > String(a.em) ? b : a), d = new Date(u.em);
      const quando = isNaN(d) ? '' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
      const para = [u.para, u.fone ? foneBr(u.fone) : ''].filter(Boolean).join(' · ');
      return `<div class="e2envio"><span class="ok" aria-hidden="true">✓</span><div><b>${ENVIO_TXT[t]}</b>${doTipo.length > 1 ? ` <span class="pill exp">${doTipo.length} envios</span>` : ''}<div class="meta">${doTipo.length > 1 ? 'Último em ' : 'Em '}${esc(quando)}${u.por ? ' · por ' + esc(u.por) : ''}${para ? ' · para ' + esc(para) : ''}</div></div></div>`;
    }).join('');
    return `<div class="e2envios">${linhas}</div>`;
  }
  async function registrarEnvio(p, campo, tipo, fone) {
    const reg = { tipo, em: new Date().toISOString(), por: perfil.nome || perfil.email || '', porUid: perfil.uid || '', para: String(p.contato || (p.dados && p.dados.contato) || '').trim(), fone: fone || '' };
    try { await F.updateDoc(F.doc(db, 'propostas', p.id), { [campo]: F.arrayUnion(reg) }); }
    catch (err) { console.warn('Registro do envio não salvo', err); }
  }
  /* 26.12.06: forma de aceite do contrato definida pelo vendedor no Passo 2 · Pré-Contrato (campo aceiteForma da proposta).
     O cliente não escolhe mais: o contrato.html vai direto para o aceite definido. Sem o campo, vale o aceite completo. */
  const aceiteFormaDe = p => p && p.aceiteForma === 'simples' ? 'simples' : 'completo';
  /* 1.12.14.005: Refazer aceite. O ADM pede o aceite completo de um contrato aceito no modo simples (pelo cliente ou pelo vendedor).
     O aceite simples segue valendo (funil, Pré TASK e TASK não mudam) até o cliente concluir o completo pelo mesmo link;
     o anterior fica em ctAceitesAnteriores. Pedido em aberto: ctRefazer = { em, por, uid }. */
  const aceiteSimplesDe = p => !!(p && p.ctAceitoEm && p.ctAceite && p.ctAceite.simples);
  const fmtQuando = v => v && v.toDate ? fmtTs(v) : v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
  // 1.12.15.003: última alteração de valores feita pelo ADM (valoresAlt), com o antes e o depois, no card da proposta
  function valAltHtml(p) {
    const l = Array.isArray(p.valoresAlt) ? p.valoresAlt : []; if (!l.length) return '';
    const r = l[l.length - 1], a = r.antes || {}, d = r.depois || {};
    const des = v => v.imp === 'Remota' ? 'remota' : v.imp === 'Combustível' ? 'só combustível' : brl(v.des);
    const dif = [a.lic !== d.lic && `Licenças ${brl(a.lic)} → ${brl(d.lic)}`, a.men !== d.men && `Mensalidade ${brl(a.men)} → ${brl(d.men)}`,
      (a.des !== d.des || a.imp !== d.imp) && `Deslocamento ${des(a)} → ${des(d)}`].filter(Boolean);
    return `<span class="valalt"><b>Valores alterados por ${esc(r.por || 'ADM')} em ${esc(fmtQuando(r.em))}</b>${l.length > 1 ? ` (${l.length}ª alteração)` : ''}: ${esc(dif.length ? dif.join(' · ') : 'itens mudaram, totais iguais')}.${r.ct === 'aceito' ? ' O contrato aceito continua com os valores de antes.' : r.ct === 'regerado' ? ' O contrato foi gerado de novo com os valores novos.' : ''} <button type="button" class="lnk" data-a="pdfajant">ver PDF anterior</button></span>`;
  }
  function refazHtml(p) {
    if (!p.ctAceitoEm) return '';
    if (p.ctRefazer) return `<div class="ctrefaz"><span class="pill wait">AGUARDANDO ACEITE COMPLETO</span> <span>Novo aceite completo pedido${p.ctRefazer.por ? ' por ' + esc(p.ctRefazer.por) : ''}${p.ctRefazer.em ? ' em ' + esc(fmtQuando(p.ctRefazer.em)) : ''}. O cliente faz pelo mesmo link do contrato, com documento, selfie e assinatura. Até lá, o aceite simples continua valendo.</span></div>`;
    const ant = (p.ctAceitesAnteriores || []).filter(a => a && a.aceite && a.aceite.simples);
    if (!ant.length || aceiteSimplesDe(p)) return '';
    const a = ant[ant.length - 1];
    return `<div class="meta ctrefant">Aceite refeito como completo. Substitui o aceite simples de ${esc(a.nome || '')} em ${esc(fmtQuando(a.em))}${a.aceite.porVendedor ? ' (registrado pelo vendedor)' : ''}, pedido por ${esc(a.refeitoPor || 'ADM')}.</div>`;
  }
  /* 1.12.14.011: o aceite simples é só do ADM. Só o ADM vê a escolha da forma de aceite e o botão Aceitar pelo vendedor.
     Os outros perfis ficam com o aceite completo; se o ADM definiu o simples na proposta, eles veem só o aviso. */
  function aceiteFormaHtml(p) {
    if (!fb.admin) return aceiteFormaDe(p) === 'simples' ? `<div class="aceitef afinfo"><div class="aft">Forma de aceite do contrato: aceite simples<small>Definida pelo ADM. O cliente faz só o nome e a confirmação.</small></div></div>` : '';
    const f = aceiteFormaDe(p), b = (v, t, d) => `<button type="button" role="radio" data-a="aceiteforma" data-v="${v}" aria-checked="${f === v}"><b>${t}</b><small>${d}</small></button>`;
    return `<div class="aceitef"><div class="aft">Forma de aceite do contrato<small>Só o ADM define. O cliente vai direto para o aceite escolhido aqui.</small></div>
      <div class="afseg" role="radiogroup" aria-label="Forma de aceite do contrato">${b('completo', 'Aceite completo', 'dados, documento, selfie e assinatura')}${b('simples', 'Aceite simples', 'só o nome e a confirmação')}</div></div>`;
  }
  // 1.12.29: só o ADM vê o botão, nos passos 2 e 3, enquanto o contrato não foi aceito
  const vincAproveiHtml = p => !fb.admin || !window.sgAprovei || p.status !== 'aprovada' || p.ctAceitoEm ? '' : `<div class="aceitef aprv"><div class="aft">Contrato já assinado na Aprovei (sistema antigo)?<small>Só o ADM vincula. Vale como contrato aceito e libera o Pré TASK, sem novo aceite do cliente.</small></div>
      <button type="button" data-a="aprovei">${ICO_CLIPE}Vincular contrato da Aprovei</button></div>`;
  function aproveiInfo(p) {
    const a = aprovei(p), l = a.legado;
    return `<div class="ctinfo">Assinado na Aprovei (sistema antigo)${p.ctAceitoNome ? ' por ' + esc(p.ctAceitoNome) : ''} em ${esc(window.sgAprovei.dataBr(a.assinadoEm))}</div>
      <div class="meta">${l ? 'Contrato nº ' + esc(l.numero) + '. ' : ''}Vinculado por ${esc(a.porAdm?.nome || 'ADM')} em ${esc(fmtQuando(a.vinculadoEm))}. O aceite não foi feito pelo Shotgun.${window.sgAprovei.temPdf(a) ? '' : ' Sem PDF guardado.'}</div>`;
  }
  const aproveiBts = p => (window.sgAprovei.temPdf(aprovei(p)) ? '<button type="button" class="primary" data-a="ctpdf">Ver contrato assinado (PDF)</button>' : '') + (fb.admin ? '<button type="button" data-a="aprovei">Corrigir vínculo</button>' : '');
  function statusDe(p) {
    if (p.status === 'aprovada') return { cls: 'ok', txt: p.envioDireto && !p.aprovadoNome ? 'APROVADA · ENVIO COM CONTRATO' : 'APROVADA' };
    if (ehPend(p)) return { cls: 'salva', txt: 'Pendente de envio' };
    if (p.validade && p.validade < hojeIso()) return { cls: 'exp', txt: 'Vencida' };
    return { cls: 'wait', txt: 'Aguardando aprovação' };
  }
  /* Jornada: 5 passos da proposta até o TASK */
  const PASSOS = ['Proposta', 'Pré-Contrato', 'Contrato', 'Pré TASK', 'TASK'];
  // 1.12.07.012: o Pré TASK libera antes do aceite. O card só entra no TASK depois do aceite do contrato (task.js continua exigindo ctAceitoEm).
  // 1.12.14.006: libera quando o contrato já foi gerado e está aguardando aceite (ctEm). Até o aceite, o vendedor adianta os dados
  // com o salvar parcial; o salvar final (que conclui o passo 4) fica travado em pretask.js. Pré TASK já salvo continua aberto.
  // Proposta legado (contrato importado do sistema antigo, Argo Sistemas): só registro, sem Pré-Contrato, Pré TASK nem TASK
  const libE4 = p => !p.legado && !!(p.ctAceitoEm || (p.e2Em && p.ctEm) || p.e4Em);
  const noTask = p => !!(p.e4Em && p.ctAceitoEm);
  const feitosDe = p => p.legado ? (p.ctAceitoEm ? [true, true, true, true, true] : [false, false, false, false, false]) : [p.status === 'aprovada', !!(p.e2Em || aprovei(p)), !!p.ctAceitoEm, !!p.e4Em, noTask(p)];
  // 1.12.29: contrato assinado na Aprovei e vinculado pelo ADM (aprovei.js). Vale como contrato aceito, mesmo sem o Pré-Contrato
  const aprovei = p => window.sgAprovei ? window.sgAprovei.de(p) : null;
  const passoAtual = p => { const i = feitosDe(p).indexOf(false); return i < 0 ? 4 : i; };
  const passoSel = {};
  // 1.12.50: passo em aberto da última vez que o card foi desenhado. Se a proposta avança (ex.: dados do Pré-Contrato chegam depois de
  // Preencher pelo vendedor) e a tela estava no passo que acabou de ser concluído, passa sozinha para o próximo (ex.: Contrato)
  const atualVisto = {};
  function passosHtml(p, sel) {
    const f = feitosDe(p), cur = passoAtual(p), adi = i => i === 3 && !p.ctAceitoEm && libE4(p); // Pré TASK adiantado com o contrato aguardando aceite
    return `<div class="jsteps" role="group" aria-label="Passos da proposta">${PASSOS.map((t, i) => `<button type="button" class="jst ${f[i] ? 'done' : i === cur ? 'cur' : adi(i) ? 'adi' : 'lock'}" data-a="passo" data-i="${i}" aria-current="${i === sel ? 'step' : 'false'}" title="${t}${i === 4 && f[i] && (fb.admin || fb.temTask) ? ': abrir o card no TASK' : f[i] ? ': concluído' : i === cur ? ': próximo passo' : adi(i) ? ': já dá para adiantar os dados (finaliza depois do aceite do contrato)' : ': ainda bloqueado'}"><span class="bar"></span><span class="lbl"><span class="dot">${f[i] ? '✓' : i + 1}</span><em>${t}</em></span></button>`).join('')}</div>`;
  }
  function irTask(p) {
    if (window.TK_abrirProposta) return window.TK_abrirProposta(p.id);
    abrirAba('tabTask');
  }
  function mostrarPasso(card, i) {
    passoSel[card.dataset.id] = i;
    card.querySelectorAll('[data-passo]').forEach(el => { el.hidden = +el.dataset.passo !== i; });
    card.querySelectorAll('.jst').forEach(b => b.setAttribute('aria-current', +b.dataset.i === i ? 'step' : 'false'));
  }
  /* Finalizado no TASK: sai da coluna No TASK do quadro (continua na Lista e em Contratos). Quem lê o TASK usa o card; o vendedor não lê
     tasks e usa propostas/{id}.taskFim, que o app do ADM mantém igual ao card (grava só quando muda).
     Contrato do sistema antigo (legado) nunca vai para o TASK: também fica fora da coluna. */
  const fimTask = p => { const r = window.TK_finalizado ? window.TK_finalizado(p) : null; return r === null ? !!p.taskFim : r; };
  const fimGravando = new Set();
  function gravarFimTask() {
    if (!fb.admin || fb.dir || !window.TK_finalizado) return;
    props.forEach(p => {
      if (!p.ctAceitoEm || p.legado) return;
      const r = window.TK_finalizado(p, true), k = p.id + ':' + r; if (r === null || r === !!p.taskFim || fimGravando.has(k)) return;
      fimGravando.add(k);
      F.updateDoc(F.doc(db, 'propostas', p.id), { taskFim: r }).catch(e => console.warn('finalizado no TASK', p.id, e.code || e)).finally(() => setTimeout(() => fimGravando.delete(k), 60000));
    });
  }
  let fimVisto = '';
  window.addEventListener('tk-tasks', () => {
    if (!perfil) return;
    const v = propsQuadro().filter(fimTask).map(p => p.id).join(); if (v !== fimVisto) { fimVisto = v; desenharPropostas(); }
    gravarFimTask();
  });
  /* Quadro por etapa */
  let modoQuadro = true, foco = null;
  try { modoQuadro = localStorage.getItem('argo-pmodo') !== 'lista'; } catch (_) {}
  const COLS = ['Proposta', 'Pré-Contrato', 'Contrato', 'Pré TASK', 'No TASK'];
  function miniStatus(p) {
    if (p.legado) return p.ctAceitoEm ? ['', 'sistema antigo'] : ['exp', 'sistema antigo'];
    const c = passoAtual(p), ven = p.status !== 'aprovada' && p.validade && p.validade < hojeIso();
    return [ehPend(p) ? ['salva', 'pendente de envio'] : ven ? ['exp', 'vencida'] : ['wait', 'aguardando aprovação'], ['wait', 'aguardando dados'], p.ctEm ? ['wait', 'aguardando aceite'] : ['', 'gerar contrato'], (cr => cr ? [cr.cls, cr.txt] : ['', 'com o vendedor'])(compResumo(p)), ['ok', 'no TASK']][c];
  }
  // Cada coluna mostra ~10 cards (altura medida) com rolagem própria; com muitas propostas monta P_LOTE por vez ao rolar
  const P_LOTE = 30, P_VISIVEIS = 10;
  let pQtd = {}, pCols = [];
  // ADM: proposta em conta bloqueada, desativada ou excluída ganha uma etiqueta (a equipe não vê essas propostas)
  const inatDe = p => fb.admin && window.sgContaInativa ? window.sgContaInativa(p.owner) : '';
  const tagInat = p => { const s = inatDe(p); return s ? `<span class="tagin" title="Transfira em Usuários ou com o botão direito › Mudar vendedor"><span aria-hidden="true">●</span> ${esc(window.sgContaInativaNome(s))}</span>` : ''; };
  // Selo "Aqui tem Argo": cliente que já está na base do sistema financeiro Argo (Administração › Clientes Argo)
  // 1.12.14.009: cabeçalho do card com Fantasia:/Razão: e o CNPJ do cliente junto da razão social
  const fmtCnpjCard = c => { const d = dig(c); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : String(c || '').trim(); };
  const cabCli = p => { const fa = fantasiaDe(p), cn = fmtCnpjCard(p.cnpj), tc = cn ? `<span class="pcnpj">CNPJ ${esc(cn)}</span>` : '', rz = `<span class="plbl">Razão:</span> ${esc(p.cliente)}`; return fa ? `<b><span class="plbl">Fantasia:</span> ${esc(fa)}</b><div class="meta prazao">${rz}${tc ? ' · ' + tc : ''}</div>` : `<b>${rz}</b>${tc ? `<div class="meta prazao">${tc}</div>` : ''}`; };
  const seloArgo = p => window.sgArgo && p.cnpj ? window.sgArgo.tag(p.cnpj, 'selo') : '';
  function miniHtml(p, ci) { const ms = miniStatus(p); return `<button type="button" class="pmini${inatDe(p) ? ' inat' : ''}" data-foco="${esc(p.id)}" aria-pressed="${p.id === foco}">${(fa => fa ? `<b title="${esc(fa)}">${esc(fa)}</b><small class="prazao" title="${esc(p.cliente)}">${esc(p.cliente)}</small>` : `<b title="${esc(p.cliente)}">${esc(p.cliente)}</b>`)(fantasiaDe(p))}<small>Nº ${esc(p.numero)}${p.tipoCli ? ' · ' + esc(p.tipoCli) : ''}</small>${seloArgo(p)}${fb.admin && p.vendedor ? `<small class="pvend">${esc(p.vendedor)}</small>` : p._equipe ? `<small class="pvend">${esc(nomeEq(p))}</small>` : ''}${ci === 3 && compResumo(p) ? (cr => `<small class="pcomp ${cr.cls}" title="${esc(cr.longo)}"><span aria-hidden="true">●</span> ${esc(cr.txt)}</small>`)(compResumo(p)) : ''}${tagInat(p)}${ms[1] ? `<span class="pill ${ms[0]}">${esc(ms[1])}</span>` : ''}</button>`; }
  const pMais = (n, tot) => n < tot ? `<p class="pmais">Mostrando ${n} de ${tot}. Role para ver mais.</p>` : '';
  function desenharQuadro(vis) {
    const rol = [...$('pBoard').querySelectorAll('.pcol')].map(c => { const l = c.querySelector('.plista'); return l ? l.scrollTop : 0; });
    const foraTask = p => p.legado || fimTask(p), fora = vis.filter(p => passoAtual(p) === 4 && foraTask(p)), ants = fora.filter(p => p.legado).length, fins = fora.length - ants;
    const notaFora = [fins ? `${fins} finalizado${fins === 1 ? '' : 's'} no TASK` : '', ants ? `${ants} do sistema antigo` : ''].filter(Boolean).join(' e ');
    pCols = COLS.map((t, ci) => vis.filter(p => passoAtual(p) === ci && !(ci === 4 && foraTask(p))));
    $('pBoard').innerHTML = COLS.map((t, ci) => {
      const cs = pCols[ci], fi = foco ? cs.findIndex(p => p.id === foco) + 1 : 0; // card selecionado sempre montado
      const n = Math.min(cs.length, Math.max(P_LOTE, pQtd[ci] || 0, fi));
      return `<div class="pcol"><h4>${t}<span>${cs.length}</span></h4>${cs.length ? `<div class="plista">${cs.slice(0, n).map(p => miniHtml(p, ci)).join('')}${pMais(n, cs.length)}</div>` : `<span class="vazio">${$('pPer').value ? 'Nenhuma neste período' : 'Nenhuma'}</span>`}${ci === 4 && notaFora ? `<p class="pmais">Fora do quadro: ${notaFora}. Veja na Lista.</p>` : ''}</div>`;
    }).join('');
    $('pBoard').querySelectorAll('.pcol').forEach((c, ci) => {
      const l = c.querySelector('.plista'); if (!l) return;
      alturaPCol(l); if (rol[ci]) l.scrollTop = rol[ci];
      l.addEventListener('scroll', () => maisPCol(l, ci), { passive: true });
    });
  }
  function alturaPCol(l) {
    const cs = l.querySelectorAll('.pmini');
    if (cs.length <= P_VISIVEIS) { l.style.maxHeight = ''; return; }
    const alt = cs[P_VISIVEIS].offsetTop + 28;
    if (alt > 40) l.style.maxHeight = alt + 'px';
  }
  function maisPCol(l, ci) {
    const cs = pCols[ci] || [], ja = l.querySelectorAll('.pmini').length;
    if (ja >= cs.length || l.scrollTop + l.clientHeight < l.scrollHeight - 300) return;
    const n = Math.min(cs.length, ja + P_LOTE); pQtd[ci] = n;
    const av = l.querySelector('.pmais'); if (av) av.remove();
    l.insertAdjacentHTML('beforeend', cs.slice(ja, n).map(p => miniHtml(p, ci)).join('') + pMais(n, cs.length));
  }
  let pLarg = 0;
  if (window.ResizeObserver) new ResizeObserver(es => { const w = Math.round(es[0].contentRect.width); if (!w || w === pLarg) return; pLarg = w; $('pBoard').querySelectorAll('.plista').forEach(alturaPCol); alturaPLista(); }).observe($('pBoard').parentElement);
  function alturaPLista() {
    const pl = $('pList'), cs = pl.querySelectorAll(':scope > .pcard');
    if (!pl.classList.contains('prol') || cs.length <= P_VISIVEIS) { pl.style.maxHeight = ''; return; }
    const alt = cs[P_VISIVEIS].offsetTop + 40;
    if (alt > 60) pl.style.maxHeight = alt + 'px';
  }
  // Período: pela data de criação da proposta. '5'/'10'/'15' = últimos N dias contando hoje, 'mes' = mês corrente, '' = todo o período. Abre sempre em 5 dias (também ao sair e entrar de novo).
  function noPeriodo(p) {
    const v = $('pPer').value; if (!v) return true;
    const s = p.criado?.seconds ?? (p.criado ? Date.parse(p.criado) / 1000 : NaN); if (!(s >= 0)) return true; // sem data (gravando agora): conta como hoje
    const d = new Date(); d.setHours(0, 0, 0, 0); if (v === 'mes') d.setDate(1); else d.setDate(d.getDate() - (+v - 1));
    return s >= d.getTime() / 1000;
  }
  function aplicarModo2() { $('pModoQuadro').setAttribute('aria-pressed', String(modoQuadro)); $('pModoLista').setAttribute('aria-pressed', String(!modoQuadro)); $('pBoard').hidden = !modoQuadro; }
  $('pModoQuadro').addEventListener('click', () => { modoQuadro = true; try { localStorage.setItem('argo-pmodo', 'quadro'); } catch (_) {} desenharPropostas(); });
  $('pModoLista').addEventListener('click', () => { modoQuadro = false; foco = null; try { localStorage.setItem('argo-pmodo', 'lista'); } catch (_) {} desenharPropostas(); });
  $('pBoard').addEventListener('click', e => { const b = e.target.closest('[data-foco]'); if (!b) return; foco = foco === b.dataset.foco ? null : b.dataset.foco; desenharPropostas(); if (foco) setTimeout(() => $('pList').scrollIntoView({ block: 'start', behavior: 'smooth' }), 0); });
  // Propostas fica no CRM, num bloco abaixo do funil. Se o aparelho ainda tiver o index.html antigo (sem o bloco no CRM), usa a aba antiga.
  function abrirPropostas() { const noCrm = $('viewCrm') && $('viewCrm').contains($('pBoard')); abrirAba(noCrm ? 'tabCrm' : 'tabList'); return noCrm; }
  window.shotgunAbrirPropostas = () => { if (abrirPropostas()) setTimeout(() => { const s = $('secPropostas'); if (s) s.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 0); };
  function abrirJornada(id, passo) {
    if (!props.some(p => p.id === id)) { const v = props.find(p => (p._viasIds || []).includes(id)); if (v) id = v.id; } // via repetida: abre a que ficou
    passoSel[id] = passo; foco = id; $('pBusca').value = ''; $('pFiltro').value = ''; $('pPer').value = '';
    abrirPropostas(); desenharPropostas();
    setTimeout(() => { const c = $('pList').querySelector(`.pcard[data-id="${CSS.escape(id)}"]`); if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 0);
  }
  // O sino de notificações (notificacoes.js) abre a proposta aceita no quadro de Propostas
  window.addEventListener('shotgun-abrir-proposta', e => { const id = e.detail && e.detail.id; if (id) abrirJornada(id, null); });
  /* Hoje: o próximo passo de cada proposta */
  // Dúvida enviada pelo cliente na página da proposta e ainda não lida
  const duvNova = p => !!p.duvidaEm && (!p.duvidaLidaEm || (p.duvidaLidaEm.seconds || 0) < (p.duvidaEm.seconds || 0));
  function pendencia(p) {
    if (p.legado) return null;
    if (duvNova(p)) return { t: 'Cliente enviou uma dúvida', d: `Recebida em ${fmtTs(p.duvidaEm)}. Leia e responda o cliente.`, passo: 0, b: 'Ver dúvida' };
    const ven = p.validade && p.validade < hojeIso();
    if (ehPend(p)) return { t: 'Enviar a proposta ao cliente', d: `Salva em ${fmtTs(p.criado) || fmtD(p.data)} e ainda não enviada.${ven ? ' A validade já passou: revise antes de enviar.' : ''}`, passo: 0, b: 'Enviar proposta' };
    if (p.status !== 'aprovada') return ven ? { t: 'Proposta vencida', d: `Válida até ${fmtD(p.validade)}. Revise e reenvie ao cliente.`, passo: 0, b: 'Abrir proposta' }
      : { t: 'Aguardando o cliente aprovar', d: `Enviada em ${fmtTs(p.criado) || fmtD(p.data)}. Se demorar, reenvie o link.`, passo: 0, b: 'Ver proposta', cli: true };
    if (!p.e2Em && !p.ctAceitoEm) return { t: 'Enviar o formulário do Pré-Contrato', d: `${p.envioDireto && !p.aprovadoNome ? 'Enviada com o contrato' : 'Aprovada'} em ${fmtTs(p.aprovadoEm)}. Envie o link ao cliente ou preencha por ele.`, passo: 1, b: 'Enviar dados' };
    if (!p.ctEm && !p.ctAceitoEm) return { t: 'Gerar e enviar o contrato', d: `Dados recebidos em ${fmtTs(p.e2Em)}.`, passo: 2, b: 'Gerar contrato' };
    if (!p.ctAceitoEm) return { t: 'Aguardando o aceite do contrato', d: `Contrato gerado em ${fmtTs(p.ctEm)}. Se demorar, reenvie o link.`, passo: 2, b: 'Ver contrato', cli: true };
    if (!p.e4Em && compRespondido(p)) { const c = compDe(p) || {}; return { t: 'Cliente respondeu: preencher o Pré TASK', d: `Informações complementares recebidas${c.respondidoEm || c.compEm ? ' em ' + fmtIso(c.respondidoEm || c.compEm) : ''}. Confira no Pré TASK e salve: o card vai para o TASK.`, passo: 3, b: 'Preencher Pré TASK Vendedor' }; }
    if (!p.e4Em && Array.isArray(p.e4Envios) && p.e4Envios.length) { const c = compDe(p) || {}, tot = Number(c.total) || 0; return { t: 'Aguardando o cliente: informações complementares', d: c.abertoEm ? `Aberto pelo cliente em ${fmtIso(c.abertoEm)}${tot ? ' · ' + Math.min(Number(c.preenchidos) || 0, tot) + ' de ' + tot + ' itens preenchidos' : ''}. Você também pode preencher o Pré TASK agora.` : 'Formulário enviado; o cliente ainda não abriu o link. Se demorar, envie de novo.', passo: 3, b: 'Ver andamento', cli: true }; }
    if (!p.e4Em) return { t: 'Preencher o Pré TASK', d: `Contrato ${aprovei(p) ? 'assinado na Aprovei em ' + window.sgAprovei.dataBr(aprovei(p).assinadoEm) : 'aceito em ' + fmtTs(p.ctAceitoEm)}. Ao salvar, o card vai para o TASK.`, passo: 3, b: 'Preencher agora' };
    return null;
  }
  async function verDuvidas(p, card) {
    const box = card.querySelector('.duvbox'); if (!box.hidden) { box.hidden = true; return; }
    box.hidden = false; box.innerHTML = '<p class="hint">Carregando…</p>';
    try {
      const qs = await F.getDocs(F.collection(db, 'propostas', p.id, 'duvidas'));
      const ds = qs.docs.map(d => d.data()).sort((a, b) => (b.em?.seconds || 0) - (a.em?.seconds || 0));
      box.innerHTML = ds.length ? ds.map(d => `<div class="duvitem"><div class="duvtop"><b>${esc(d.nome || 'Cliente')}</b><span class="meta">${esc(fmtTs(d.em))}</span></div><p>${esc(d.texto)}</p><button type="button" data-a="duvresp" data-nome="${esc(d.nome || '')}">Responder pelo WhatsApp</button></div>`).join('') : '<p class="hint">Nenhuma dúvida registrada.</p>';
      if (duvNova(p)) await F.updateDoc(F.doc(db, 'propostas', p.id), { duvidaLidaEm: F.serverTimestamp() });
    } catch (err) { box.innerHTML = `<p class="hint">Não foi possível carregar as dúvidas (${esc(err.code || err.message)}).</p>`; }
  }
  // ADM: seletor de vendedor no Hoje (no lugar de "Só as minhas"). Lista os vendedores/ADM ativos e os donos das propostas
  let hUsuarios = {};
  window.addEventListener('crm-dados', e => { hUsuarios = e.detail.usuarios || {}; montarHVend(); });
  window.addEventListener('argo-sair', () => { hUsuarios = {}; if ($('hVend')) { $('hVend').value = ''; $('hVend').classList.remove('on'); } });
  function montarHVend() {
    const sel = $('hVend'); if (!sel || !fb.admin || !perfil) return;
    const us = new Map();
    Object.entries(hUsuarios).forEach(([uid, u]) => { if (u && u.ativo && !u.excluido && (u.papel === 'vendedor' || u.papel === 'adm' || (u.papeis || []).some(x => x === 'vendedor' || x === 'adm'))) us.set(uid, u.nome || u.email || 'Sem nome'); });
    props.forEach(p => { if (p.owner && !us.has(p.owner)) us.set(p.owner, hUsuarios[p.owner]?.nome || p.vendedor || 'Sem nome'); });
    us.delete(perfil.uid);
    const lista = [...us.entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'pt-BR'));
    const atual = sel.value;
    sel.innerHTML = `<option value="">Todos os vendedores</option><option value="${esc(perfil.uid)}">Só as minhas</option>` + lista.map(([uid, n]) => `<option value="${esc(uid)}">${esc(n)}</option>`).join('');
    sel.value = atual && [...sel.options].some(o => o.value === atual) ? atual : '';
    sel.classList.toggle('on', !!sel.value);
  }
  // Agrupar por vendedor: a escolha fica gravada no aparelho; blocos recolhidos só valem enquanto o app está aberto
  const hFechados = new Set();
  const iniciais = n => String(n || '?').trim().split(/\s+/).filter(Boolean).map(w => w[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase() || '?';
  if ($('hAgr')) { try { $('hAgr').checked = localStorage.getItem('sg-hoje-agrupar') === '1'; } catch (_) {} }
  window.sgHojeVend = () => (fb.admin && $('hVend') ? $('hVend').value : '');
  function desenharHoje() {
    if (!$('hList')) return;
    if (fb.admin) montarHVend();
    const vend = window.sgHojeVend(), nomeVend = vend && vend !== perfil?.uid ? ($('hVend').selectedOptions[0]?.textContent || 'o vendedor') : '';
    const alvo = vend || (!fb.admin && $('hMinhas').checked ? perfil?.uid : ''), minhas = !!alvo && alvo === perfil?.uid;
    // Sem filtro: as da pessoa + as da equipe (gerente) + as dos Estados de atuação da revenda (vendedor), sem repetir.
    // ADM com vendedor escolhido: só as propostas daquele vendedor (o ADM já lê todas em props)
    const base = alvo ? props : [props, fb.gerente ? propsEq : [], propsEst].reduce((acc, l) => acc.concat(l.filter(p => !acc.some(q => q.id === p.id))), []);
    const itens = base.filter(p => !alvo || p.owner === alvo).map(p => ({ p, x: pendencia(p) })).filter(o => o.x)
      .map(o => { if (o.p._vias > 1) o.x = { ...o.x, d: o.x.d + ` O cliente aprovou ${o.p._vias} vias iguais desta proposta (nº ${o.p._viasNums.join(', ')}); aparece só esta.` }; return o; })
      .sort((a, b) => (a.x.cli === b.x.cli ? 0 : a.x.cli ? 1 : -1));
    const outro = p => p._equipe || p._estado;
    const meus = itens.filter(o => !o.x.cli && !outro(o.p)).length, daEq = itens.filter(o => !o.x.cli && o.p._equipe).length, daEst = itens.filter(o => !o.x.cli && o.p._estado && !o.p._equipe).length;
    $('hCount').textContent = itens.length ? `${meus} com ${nomeVend ? nomeVend : 'você'}${daEq ? ` · ${daEq} com a equipe` : ''}${daEst ? ` · ${daEst} com outros vendedores dos seus estados` : ''} · ${itens.length - meus - daEq - daEst} aguardando cliente` : '';
    // Nome do vendedor de cada item (o mesmo que aparece no fim da linha)
    const nomeV = o => (o.p._equipe ? (equipe[o.p.owner] || o.p.vendedor) : o.p.vendedor) || hUsuarios[o.p.owner]?.nome || 'Sem vendedor';
    const chaveV = o => o.p.owner || 'n:' + nomeV(o);
    // Agrupar por vendedor: aparece para o ADM e para quem vê propostas de outros (equipe/estados); com um vendedor escolhido no filtro, fica desligado
    const nVend = new Set(itens.map(chaveV)).size, agrBox = $('hAgr');
    if (agrBox) { agrBox.closest('label').hidden = !(fb.admin || nVend > 1); agrBox.disabled = !!alvo; agrBox.closest('label').title = alvo ? 'Com um vendedor escolhido no filtro, a lista já é de um vendedor só' : 'Mostra as pendências em blocos, um por vendedor'; }
    const agrupar = !!agrBox && agrBox.checked && !alvo && nVend > 0;
    const linha = (o, semVend) => `<div class="hitem${o.x.cli ? ' cli' : ''}"><span class="n">${o.x.passo + 1}</span><div><b>${esc(o.x.t)} · ${esc(o.p.cliente)}${window.sgCidadeUf && window.sgCidadeUf(o.p) ? ` <span class="hcid">· ${esc(window.sgCidadeUf(o.p))}</span>` : ''}</b><small>${esc(o.x.d)}${!semVend && (fb.admin || outro(o.p)) && o.p.vendedor ? ' · ' + esc(o.p._equipe ? (equipe[o.p.owner] || o.p.vendedor) : o.p.vendedor) : ''}</small></div>${outro(o.p) && o.x.passo === 3 && !o.p.e4Em && libE4(o.p) ? `<button type="button" class="primary" data-eqe4="${esc(o.p.id)}">Preencher Pré TASK</button>` : outro(o.p) ? `<button type="button" data-ver="${esc(linkAprov(o.p.id))}" title="Abre a proposta como o cliente vê">Ver proposta</button>` : `<button type="button"${o.x.cli ? '' : ' class="primary"'} data-hoje="${esc(o.p.id)}" data-passo="${o.x.passo}">${esc(o.x.b)}</button>`}</div>`;
    let html = '';
    if (itens.length && agrupar) {
      const grupos = new Map();
      itens.forEach(o => { const k = chaveV(o); if (!grupos.has(k)) grupos.set(k, { k, nome: nomeV(o), eu: o.p.owner && o.p.owner === perfil?.uid, l: [] }); grupos.get(k).l.push(o); });
      // A pessoa primeiro, depois os outros em ordem alfabética
      const gs = [...grupos.values()].sort((a, b) => (a.eu === b.eu ? String(a.nome).localeCompare(String(b.nome), 'pt-BR') : a.eu ? -1 : 1));
      html = gs.map(g => { const cli = g.l.filter(o => o.x.cli).length, com = g.l.length - cli, fech = hFechados.has(g.k);
        return `<div class="hgrp${fech ? ' fech' : ''}"><button type="button" class="hgrph" data-hgrp="${esc(g.k)}" aria-expanded="${!fech}"><span class="hgav" aria-hidden="true">${esc(iniciais(g.nome))}</span><span class="hgnome">${esc(g.nome)}${g.eu ? ' <em>(você)</em>' : ''}</span><span class="hgcont">${com ? `<b>${com}</b> com ${g.eu ? 'você' : 'o vendedor'}` : ''}${com && cli ? ' · ' : ''}${cli ? `${cli} aguardando cliente` : ''}</span><span class="hgseta" aria-hidden="true"></span></button><div class="hglist"${fech ? ' hidden' : ''}>${g.l.map(o => linha(o, true)).join('')}</div></div>`; }).join('');
    } else if (itens.length) html = itens.map(o => linha(o, false)).join('');
    $('hList').classList.toggle('hagr', agrupar && !!itens.length);
    $('hList').innerHTML = itens.length ? html
      : `<p class="hint">${nomeVend ? `Nenhuma pendência nas propostas de ${esc(nomeVend)}.` : base.length ? (minhas ? 'Nenhuma pendência nas suas propostas.' : 'Nenhuma pendência. Todas as propostas já estão no TASK.') : minhas ? 'Você ainda não tem propostas.' : 'Nenhuma proposta ainda.'} Clique em <b>+ Nova proposta</b> para começar outra.</p>`;
  }
  // Pré TASK da proposta de um colega (Hoje e quadro). As regras só deixam quem é da mesma revenda do dono: confere antes de abrir,
  // porque no Hoje do vendedor também aparecem propostas de outras revendas com cliente no mesmo Estado
  async function preTaskDaRevenda(id, bt) {
    const p = propsEq.find(x => x.id === id) || propsEst.find(x => x.id === id); if (!p) return;
    try { await F.getDoc(F.doc(db, 'propostas', id, 'etapa4', 'dados')); }
    catch (e) { if (e.code === 'permission-denied') { const m = 'A proposta nº ' + (p.numero || '') + ' é de outra revenda: o Pré TASK fica com o vendedor dela, o gerente dela ou um ADM.'; pMsg(m); if (bt) { bt.disabled = true; bt.textContent = 'Pré TASK com a outra revenda'; bt.title = m; } return; } }
    abrirPreTask(p, true);
  }
  $('hList').addEventListener('click', e => { { const b = e.target.closest('[data-eqe4]'); if (b) { preTaskDaRevenda(b.dataset.eqe4, b); return; } } const v = e.target.closest('[data-ver]'); if (v) { window.open(v.dataset.ver, '_blank', 'noopener'); return; } const b = e.target.closest('[data-hoje]'); if (b) abrirJornada(b.dataset.hoje, +b.dataset.passo); });
  $('hList').addEventListener('click', e => { const g = e.target.closest('[data-hgrp]'); if (!g) return; const k = g.dataset.hgrp; hFechados.has(k) ? hFechados.delete(k) : hFechados.add(k); desenharHoje(); });
  $('hMinhas').addEventListener('change', desenharHoje);
  // Buscar CNPJ (tela Hoje, busca-cnpj.js): propostas e contratos que a pessoa vê (as dela; gerente: da equipe; vendedor: também as
  // dos Estados de atuação, como no Hoje; ADM: as mesmas 500 mais recentes do quadro). Central: confere também as filiais.
  (window.sgCnpjFontes = window.sgCnpjFontes || {}).propostas = casa => {
    if (!perfil) return null;
    const cnpjs = p => window.sgArgo && window.sgArgo.cnpjsDoContrato ? window.sgArgo.cnpjsDoContrato(p) : [p.cnpj];
    const todas = [props, fb.gerente ? propsEq : [], propsEst].reduce((acc, l) => acc.concat(l.filter(p => !acc.some(q => q.id === p.id))), []);
    return todas.filter(p => !p.excluida && !p.removido && (casa(p.cnpj) || cnpjs(p).some(casa))).map(p => {
      const outro = p._equipe || p._estado, vend = (p._equipe ? equipe[p.owner] : '') || p.vendedor || '';
      const sit = p.ctAceitoEm ? { t: 'Contrato aceito', k: 'ok' } : p.ctEm ? { t: 'Aguardando aceite', k: 'warn' } : p.status === 'aprovada' ? { t: 'Proposta aprovada', k: 'acc' }
        : p.crmPerdida ? { t: 'Perdida', k: 'erro' } : ehPend(p) ? { t: 'Pendente de envio', k: 'mut' } : { t: 'Proposta enviada', k: 'warn' };
      const quando = p.ctAceitoEm || p.aprovadoEm || p.criado;
      const abrir = p.ctAceitoEm && !p._estado && window.sgCtAbrir ? () => window.sgCtAbrir(p.id)
        : p._estado ? () => window.open(linkAprov(p.id), '_blank', 'noopener') : () => abrirJornada(p.id, null);
      return { grupo: p.ctAceitoEm ? 'contratos' : 'propostas', nome: p.cliente, cidade: p.cidade, titulo: (p.ctAceitoEm ? 'Contrato' : 'Proposta') + ' nº ' + (p.numero || '') + (p.fantasia ? ' · ' + p.fantasia : ''), pill: sit,
        sub: [p.ctAceitoEm ? 'aceito em ' + fmtTs(p.ctAceitoEm) : p.aprovadoEm ? 'aprovada em ' + fmtTs(p.aprovadoEm) : fmtTs(p.criado) || fmtD(p.data), vend + (outro && vend ? (p._equipe ? ' (equipe)' : ' (outro vendedor)') : ''), p.e4Em ? 'Pré TASK salvo' : ''].filter(Boolean).join(' · '),
        valor: 'Mensal ' + brl(p.totMen), quando: (quando && quando.seconds ? quando.seconds * 1000 : 0), botao: p.ctAceitoEm && !p._estado ? 'Abrir contrato' : outro && p._estado ? 'Ver proposta' : 'Abrir proposta', abrir };
    });
  };
  if ($('hAgr')) $('hAgr').addEventListener('change', () => { try { localStorage.setItem('sg-hoje-agrupar', $('hAgr').checked ? '1' : '0'); } catch (_) {} desenharHoje(); });
  if ($('hVend')) $('hVend').addEventListener('change', () => { $('hVend').classList.toggle('on', !!$('hVend').value); desenharHoje(); });
  // Gerente: o quadro também traz as propostas da equipe da revenda (propsEq, ouvidas em ouvirEquipe), só para leitura.
  // As ações do card procuram a proposta em props (só as da pessoa), então nada se aplica às da equipe por engano.
  const propsQuadro = () => fb.gerente && propsEq.length ? props.concat(propsEq.filter(q => !props.some(p => p.id === q.id))) : props;
  const nomeEq = p => equipe[p.owner] || p.vendedor || 'outro usuário';
  function cardEquipe(p) {
    const st = statusDe(p);
    return `<div class="pcard peq" data-id="${esc(p.id)}">
        <div class="top"><div>${cabCli(p)}<div class="meta">Nº ${esc(p.numero)}${p.tipoCli ? ' · ' + esc(p.tipoCli) : ''} · ${esc(p.cidade || '')} · ${esc(nomeEq(p))}</div>${seloArgo(p)}</div></div>
        <div class="vals">Licenças ${brl(p.totLic)} · Mensalidade ${brl(p.totMen)}</div>
        <div class="meta">${ehPend(p) ? 'Salva em' : 'Enviada em'} ${esc(fmtTs(p.enviadaEm) && !ehPend(p) ? fmtTs(p.enviadaEm) : fmtTs(p.criado) || fmtD(p.data))}${p.validade ? ' · válida até ' + esc(fmtD(p.validade)) : ''}</div>
        <p class="meta peqaviso">Proposta de ${esc(nomeEq(p))}. Como gerente da revenda, você vê a proposta e pode preencher o Pré TASK (qualquer pessoa da revenda pode); os outros passos são do vendedor ou do ADM.</p>
        <div class="acts"><button type="button" data-ver="${esc(linkAprov(p.id))}" title="Abre a proposta como o cliente vê">Ver proposta</button>${libE4(p) ? `<button type="button"${p.e4Em ? '' : ' class="primary"'} data-eqe4="${esc(p.id)}">${p.e4Em ? 'Ver Pré TASK' : 'Preencher Pré TASK'}</button>` : ''}<span class="pill ${st.cls}">${st.txt}</span></div>
      </div>`;
  }
  // Contrato importado do sistema antigo (Argo Sistemas): mostra os dados e nada mais (sem PDF, link do cliente, Pré TASK ou TASK)
  function cardLegado(p) {
    return `<div class="pcard peq" data-id="${esc(p.id)}">
        <div class="top"><div>${cabCli(p)}<div class="meta">Nº ${esc(p.numero)} · ${esc(p.cidade || '')}${fb.admin || p.owner !== perfil?.uid ? ' · ' + esc(p.vendedor || '') : ''}</div></div>
          ${fb.admin && !p._equipe ? '<button type="button" class="danger" data-a="excluirp">Excluir proposta</button>' : ''}</div>
        <div class="vals">Licenças ${brl(p.totLic)} · Mensalidade ${brl(p.totMen)}</div>
        ${p.ctAceitoEm ? `<div class="meta">Contrato aceito em ${esc(fmtTs(p.ctAceitoEm) || '')}</div>
        <p class="meta peqaviso">Contrato do sistema antigo (Argo Sistemas), trazido para o Shotgun como histórico. O PDF e o aceite do cliente ficam no backup do sistema antigo.</p>`
        : `<div class="meta">Enviada em ${esc(fmtTs(p.enviadaEm) || fmtD(p.data))}${p.validade ? ' · válida até ' + esc(fmtD(p.validade)) : ''}</div>
        <p class="meta peqaviso">Proposta em aberto no sistema antigo (Argo Sistemas), trazida só para consulta: o link de aprovação não vale aqui. Para seguir com o cliente, gere uma proposta nova no Shotgun pelo lead dele no CRM.</p>`}
      </div>`;
  }
  if ($('pInat')) $('pInat').addEventListener('click', e => { if (e.target.dataset.a !== 'irusuarios') return; $('tabUsers').click(); setTimeout(() => { const b = $('uInat'); if (b && !b.hidden) b.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 150); });
  function desenharPropostas() {
    const props = window.sgPropFiltro ? window.sgPropFiltro(propsQuadro()) : propsQuadro(); // usuário e estado (crm.js): os contadores do topo seguem os filtros
    const busca = $('pBusca').value.trim().toLowerCase(), filtro = $('pFiltro').value;
    const passa = p => !filtro || (filtro === 'ctok' ? !!p.ctAceitoEm : filtro === 'ctenv' ? (!!p.ctEm && !p.ctAceitoEm) : filtro === 'pendente' ? ehPend(p) : filtro === 'enviada' ? p.status === 'enviada' && !ehPend(p) : p.status === filtro);
    const vis = props.filter(p => passa(p) && noPeriodo(p) &&
      (!busca || [p.cliente, p.fantasia, p.cnpj, p.numero, p.cidade, p.vendedor].join(' ').toLowerCase().includes(busca)));
    const ap = props.filter(p => p.status === 'aprovada').length, pe = props.filter(p => ehPend(p)).length;
    $('pCount').textContent = `${props.length} no total · ${ap} aprovada${ap === 1 ? '' : 's'}${pe ? ` · ${pe} pendente${pe === 1 ? '' : 's'} de envio` : ''}`;
    const ni = fb.admin ? props.filter(p => inatDe(p)).length : 0, pi = $('pInat');
    if (pi) { pi.hidden = !ni; pi.innerHTML = ni ? `<p><b>${ni === 1 ? '1 proposta está numa conta bloqueada, desativada ou excluída' : ni + ' propostas estão em contas bloqueadas, desativadas ou excluídas'}</b> e não aparece${ni === 1 ? '' : 'm'} para a equipe. Elas estão marcadas no quadro. <button type="button" class="lnk" data-a="irusuarios">Transferir em Usuários</button></p>` : ''; }
    desenharHoje(); aplicarModo2();
    if (modoQuadro) desenharQuadro(vis);
    const lista = modoQuadro ? vis.filter(p => p.id === foco) : vis;
    $('pList').classList.toggle('prol', !modoQuadro); if (modoQuadro) $('pList').style.maxHeight = '';
    if (modoQuadro && !lista.length) { $('pList').innerHTML = vis.length ? '<p class="hint">Clique em um card do quadro para abrir os passos da proposta.</p>' : `<p class="hint">${props.length ? ($('pPer').value ? 'Nenhuma proposta neste período.' : 'Nenhuma proposta encontrada com esse filtro.') : 'Nenhuma proposta enviada ainda. Use "+ Nova proposta".'}</p>`; return; }
    $('pList').innerHTML = lista.length ? lista.map(p => {
      if (p.legado) return cardLegado(p);
      if (p._equipe) return cardEquipe(p);
      // contrato a gerar: já busca o endereço da sede pelo CNPJ, para o botão Gerar responder na hora
      if (p.e2Em && !p.ctAceitoEm && dig(p.cnpj).length === 14) setTimeout(() => { try { sedeCnpj(dig(p.cnpj)); } catch (_) {} }, 0);
      const st = statusDe(p), ok = p.status === 'aprovada', pend = ehPend(p);
      const at = passoAtual(p);
      if (atualVisto[p.id] != null && at > atualVisto[p.id] && passoSel[p.id] === atualVisto[p.id]) {
        passoSel[p.id] = null;
        if (p.id === foco) setTimeout(() => pMsg(`${PASSOS[at - 1]} concluído. Próximo passo: ${PASSOS[at]}.`), 0);
      }
      atualVisto[p.id] = at;
      const sel = passoSel[p.id] != null ? passoSel[p.id] : at, oc = i => i === sel ? '' : ' hidden';
      return `<div class="pcard" data-id="${esc(p.id)}">
        <div class="top"><div>${cabCli(p)}<div class="meta">Nº ${esc(p.numero)}${p.tipoCli ? ' · ' + esc(p.tipoCli) : ''} · ${esc(p.cidade || '')}${fb.admin ? ' · ' + esc(p.vendedor) : ''} ${tagInat(p)}</div>${seloArgo(p)}</div>
          ${fb.admin ? '<button type="button" class="danger" data-a="excluirp">Excluir proposta</button>' : ''}</div>
        <div class="vals">Licenças ${brl(p.totLic)} · Mensalidade ${brl(p.totMen)} · ${p.implantacao === 'Remota' ? 'Implantação remota (sem custo)' : p.implantacao === 'Combustível' ? 'Deslocamento só combustível' + (p.dados && p.dados.km ? ' (' + Number(p.dados.km).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' km)' : '') : 'Deslocamento ' + brl(p.totDes)}</div>
        <div class="meta">${pend ? 'Salva em' : 'Enviada em'} ${esc(fmtTs(p.enviadaEm) && !pend ? fmtTs(p.enviadaEm) : fmtTs(p.criado) || fmtD(p.data))}${p.validade ? ' · válida até ' + esc(fmtD(p.validade)) : ''}${p.substitui ? `<br>Versão ${p.versao || 2} · atualiza a nº ${esc(p.substituiNumero || '')} <button type="button" class="lnk" data-a="pdfant">ver PDF anterior</button>` : ''}${ok && p.envioDireto && !p.aprovadoNome ? `<br><b style="color:#1f7a46">Enviada com o contrato por ${esc(p.envioDiretoPor || p.vendedor || 'vendedor')} em ${esc(fmtTs(p.aprovadoEm))}</b> · sem aprovação pelo link; o cliente vê o resumo da proposta junto com o contrato` : ok ? `<br><b style="color:#1f7a46">Aprovada por ${esc(p.aprovadoNome)}${p.aprovadoCargo ? ' (' + esc(p.aprovadoCargo) + ')' : ''} em ${esc(fmtTs(p.aprovadoEm))}</b>` : ''}${valAltHtml(p)}${p._vias > 1 ? `<br>O cliente também aprovou ${p._vias - 1 === 1 ? 'a via igual' : 'as vias iguais'} nº ${esc(p._viasNums.join(', '))}. Siga por esta; ${p._vias - 1 === 1 ? 'a outra fica guardada' : 'as outras ficam guardadas'}.` : ''}</div>
        ${passosHtml(p, sel)}
        <div class="etapa" data-passo="0"${oc(0)}><div class="etit">Passo 1 · Proposta</div>
          <div class="acts">
            <button type="button" data-a="pdf">Ver PDF</button>
            ${pend ? `<button type="button" class="primary wa" data-a="reenviar">${ICO_WA}Enviar pelo WhatsApp</button>` : ''}
            ${ok || (p.owner && p.owner !== perfil.uid && !fb.admin) ? '' : `<button type="button"${pend ? '' : ' class="primary"'} data-a="refazer" title="Edita esta proposta e envia uma nova versão no lugar dela">Atualizar / Refazer proposta</button>`}
            ${ok || pend ? '' : `<button type="button" class="wa" data-a="reenviar">${ICO_WA}Reenviar pelo WhatsApp</button>`}
            <button type="button" data-a="copiar">Enviar Link da Proposta</button>
            ${ok && fb.admin ? `<button type="button" class="altval" data-a="ajustar" title="Só ADM: muda itens e valores nesta mesma proposta, sem perder os passos já feitos">${ICO_EDIT}Alterar valores</button>` : ''}
            ${p.duvidaEm ? `<button type="button" data-a="duvidas"${duvNova(p) ? ' class="primary"' : ''}>Dúvidas do cliente${p.duvidaN ? ' (' + p.duvidaN + ')' : ''}${duvNova(p) ? ' · nova' : ''}</button>` : ''}
            <span class="pill ${st.cls}">${st.txt}</span>
          </div><div class="duvbox" hidden></div></div>
        <div class="etapa${ok ? '' : ' bloq'}" data-passo="1"${oc(1)}><div class="etit">Passo 2 · Pré-Contrato ${p.e2Em ? `<span class="pill ok">DADOS RECEBIDOS</span> <span class="meta">em ${esc(fmtTs(p.e2Em))}${p.e2Anexos ? ' · ' + p.e2Anexos + ' anexo' + (p.e2Anexos > 1 ? 's' : '') : ''}</span>` : ''}${p.e2Em && (p.e2Pendentes || []).length ? ' <span class="pill wait">DOCUMENTO PENDENTE</span>' : ''}${!p.e2Em && aprovei(p) ? '<span class="pill">OPCIONAL</span>' : ''}</div>
          ${!p.e2Em && aprovei(p) ? '<div class="meta">O contrato já foi assinado na Aprovei. Se ainda precisar dos dados do cliente, dá para enviar o formulário mesmo assim.</div>' : ''}
          ${p.e2Em && (p.e2Pendentes || []).length ? `<div class="meta e2pend">Falta o cliente enviar: <b>${esc(p.e2Pendentes.join(', '))}</b>. Ele envia pelo mesmo link do Pré-Contrato.</div>` : ''}
          <div class="acts e2acts">
            ${p.e2Em ? '<button type="button" class="primary" data-a="e2ver">Ver dados e anexos</button>' : ''}
            ${p.e2Em && (p.e2Pendentes || []).length ? `<button type="button" class="wa" data-a="e2cobrar">${ICO_WA}Cobrar documento pelo WhatsApp</button>` : ''}
            ${ok ? `<button type="button" class="wa${p.e2Em ? '' : ' primary'}" data-a="etapa2">${ICO_WA}Enviar Formulário no WhatsApp</button><button type="button" class="wa" data-a="e2simples" title="Abre o WhatsApp de ${esc(p.contato || 'o contato da proposta')}${p.waCli ? ' (' + esc(foneBr(p.waCli)) + ')' : ''} pedindo ${aceiteFormaDe(p) === 'simples' ? 'o' : 'o Contrato Social e o'} telefone/WhatsApp do estabelecimento">${ICO_WA}<span class="btxt">Enviar Solicitação de Informação simplificada<small>só para elaboração do contrato</small></span></button><span class="e2quebra" aria-hidden="true"></span><button type="button" data-a="etapa2copy">Copiar link do Pré-Contrato</button><button type="button" data-a="etapa2vend">Preencher pelo vendedor</button>`
                 : '<button type="button" disabled>Enviar Formulário no WhatsApp</button><button type="button" disabled>Copiar link do Pré-Contrato</button><span class="hint">Libera quando o cliente aprovar a proposta.</span>'}
          </div>
          ${ok && !p.ctAceitoEm ? aceiteFormaHtml(p) : ''}
          ${vincAproveiHtml(p)}
          ${ok ? enviosHtml(p.e2Envios, ['form', 'simples']) : ''}
          <div class="e2dados" hidden></div></div>
        <div class="etapa${p.e2Em || aprovei(p) ? '' : ' bloq'}" data-passo="2"${oc(2)}><div class="etit">Passo 3 · Contrato ${aprovei(p) ? '<span class="pill ok">ASSINADO NA APROVEI</span>' : p.ctAceitoEm ? '<span class="pill ok">CONTRATO ACEITO</span>' : p.ctEm ? '<span class="pill wait">Aguardando aceite</span>' : ''}</div>
          ${aprovei(p) ? aproveiInfo(p) : p.ctAceitoEm ? `<div class="ctinfo">Aceito por ${esc(p.ctAceitoNome)}${p.ctAceitoCargo ? ' (' + esc(p.ctAceitoCargo) + ')' : ''}${p.ctAceitoCpf || !p.ctAceite?.porVendedor ? ', CPF ' + esc(p.ctAceitoCpf || '') : ''}, em ${esc(fmtTs(p.ctAceitoEm))}${p.ctAceite?.porVendedor ? `<br>Aceite simples registrado pelo vendedor${p.ctAceite.responsavelCliente ? `, combinado com ${esc(p.ctAceite.responsavelCliente)}` : ''}. O cliente não precisou abrir o link.` : p.ctAceite?.simples ? '<br>Aceite simples (provisório): sem documento, selfie e assinatura' + (p.ctAceite.ip ? ` · IP ${esc(p.ctAceite.ip)}` : '') + '.' /* PROVISÓRIO aceite simples */ : p.ctAceite ? `<br>Com ${esc(p.ctAceite.documento?.tipo || 'documento')}, selfie${p.ctAceite.selfie?.provaDeVida ? ' (prova de vida)' : ''} e assinatura digital${p.ctAceite.ip ? ` · IP ${esc(p.ctAceite.ip)}` : ''}${p.ctAceite.local ? ` · ${esc(p.ctAceite.local)}` : ''}. Arquivos em "Ver dados e anexos".` : ''}</div>` : p.ctEm ? `<div class="meta">Contrato gerado em ${esc(fmtTs(p.ctEm))} · ${aceiteFormaDe(p) === 'simples' ? 'aceite simples' : 'aceite completo'} (definido no Pré-Contrato)</div>` : ''}
          ${refazHtml(p)}
          <div class="acts e2acts">
            ${aprovei(p) ? aproveiBts(p) : !p.e2Em ? '<button type="button" disabled>Gerar e enviar pelo WhatsApp</button><button type="button" disabled>Copiar link do contrato</button><span class="hint">Libera quando o cliente enviar o Pré-Contrato.</span>'
              : p.ctAceitoEm && p.ctRefazer ? `<button type="button" class="wa primary" data-a="ctenviar">${ICO_WA}Enviar link do novo aceite pelo WhatsApp</button><button type="button" data-a="ctcopy">Copiar link do contrato</button><button type="button" data-a="ctpdf">Ver contrato aceito (PDF)</button>${fb.admin ? '<button type="button" data-a="ctrefazcanc">Cancelar novo aceite</button>' : ''}`
              : p.ctAceitoEm ? '<button type="button" class="primary" data-a="ctpdf">Ver contrato aceito (PDF)</button><button type="button" data-a="ctcopy">Copiar link do contrato</button>' + (fb.admin && aceiteSimplesDe(p) ? `<button type="button" class="ctrefazbt" data-a="ctrefazer" title="Só ADM: o cliente faz um novo aceite, completo, pelo mesmo link">${ICO_OK}<span class="btxt">Refazer aceite completo<small>com documento, selfie e assinatura</small></span></button>` : '')
              : `<button type="button" class="wa primary" data-a="ctenviar">${ICO_WA}${p.ctEm ? 'Gerar de novo e enviar pelo WhatsApp' : 'Gerar e enviar pelo WhatsApp'}</button><button type="button" data-a="ctcopy">Copiar link do contrato</button>${p.ctEm ? '<button type="button" data-a="ctpdf">Ver contrato (PDF)</button>' : ''}${fb.admin && aceiteFormaDe(p) === 'simples' ? `<button type="button" class="ctvend" data-a="ctvend" title="Registra o aceite simples em seu nome e libera o próximo passo, sem esperar o cliente abrir o link">${ICO_OK}<span class="btxt">Aceitar pelo vendedor<small>e seguir para o Pré TASK</small></span></button>` : ''}`}
          </div>
          ${vincAproveiHtml(p)}
          ${p.e2Em ? enviosHtml(p.ctEnvios, ['contrato']) : ''}</div>
        <div class="etapa${libE4(p) ? '' : ' bloq'}" data-passo="3"${oc(3)}><div class="etit">Passo 4 · Pré TASK ${p.e4Em ? `<span class="pill ok">PREENCHIDO</span> <span class="meta">em ${esc(fmtTs(p.e4Em))}${p.e4Por ? ' por ' + esc(p.e4Por) : ''}</span>` : libE4(p) && compResumo(p) ? (cr => `<span class="pill ${cr.cls}">${esc(cr.longo)}</span>`)(compResumo(p)) : ''}</div>
          <div class="acts e2acts">
            ${!libE4(p) ? '<button type="button" disabled>Preencher dados</button><button type="button" disabled>Enviar Solicitação de informações complementares</button><span class="hint">' + (p.e2Em ? 'Libera quando o contrato for gerado e estiver aguardando o aceite.' : 'Libera quando o cliente enviar o Pré-Contrato e o contrato for gerado.') + ' Responsabilidade do vendedor.</span>'
              : (p.e4Em ? '<button type="button" data-a="e4ver">Ver dados</button><button type="button" data-a="e4">Editar dados</button>'
              : compRespondido(p) ? '<button type="button" class="primary" data-a="e4" title="Abre o Pré TASK com as respostas do cliente já preenchidas">Preencher Pré TASK Vendedor</button>'
              : `<button type="button" class="primary" data-a="e4"${p.ctAceitoEm ? '' : ' title="Contrato aguardando aceite: lance os dados e use Salvar parcial. O salvar final libera depois do aceite."'}>${p.ctAceitoEm ? 'Preencher dados' : 'Adiantar dados'}</button>`) +
                (!p.e4Em && compRespondido(p) ? '<button type="button" class="wa" disabled title="O cliente já respondeu o formulário">' + ICO_WA + '<span class="btxt">Enviar Solicitação de informações complementares<small>o cliente já respondeu</small></span></button><button type="button" disabled title="O cliente já respondeu o formulário">Copiar link das informações complementares</button>' :
                `<button type="button" class="wa" data-a="e4comp" title="Abre o WhatsApp de ${esc(p.contato || 'o contato da proposta')}${p.waCli ? ' (' + esc(foneBr(p.waCli)) + ')' : ''} com o link do formulário de informações complementares do Pré TASK">${ICO_WA}<span class="btxt">Enviar Solicitação de informações complementares<small>formulário para o cliente preencher</small></span></button>` +
                '<button type="button" data-a="e4compcopy">Copiar link das informações complementares</button>') +
                (p.e4Em ? '' : `<span class="hint">${p.ctAceitoEm ? '' : 'Contrato aguardando aceite: dá para adiantar os dados e salvar parcial; o salvar final libera depois do aceite. '}Responsabilidade do vendedor.</span>`)}
          </div>
          ${libE4(p) && !p.e4Em ? compHtml(p) : libE4(p) && p.compEm ? `<div class="meta">Informações complementares recebidas do cliente em ${esc(fmtTs(p.compEm))}.</div>` : ''}
          ${libE4(p) ? enviosHtml(p.e4Envios, ['comp']) : ''}
          <div class="e4box" hidden></div></div>
        <div class="etapa${noTask(p) ? '' : ' bloq'}" data-passo="4"${oc(4)}><div class="etit">Passo 5 · TASK ${noTask(p) ? '<span class="pill ok">NO TASK</span>' : ''}</div>
          <div class="acts">${noTask(p) ? `<span class="hint">O card desta proposta foi para o quadro do TASK, onde a equipe de implantação acompanha os checklists.</span>${fb.admin || fb.temTask ? '<button type="button" data-a="irtask">Abrir o TASK</button>' : ''}` : `<span class="hint">${p.e4Em ? 'Pré TASK salvo. O card entra sozinho no TASK quando o cliente aceitar o contrato.' : p.ctAceitoEm ? 'O card entra sozinho no TASK quando o passo 4 for salvo.' : 'O card entra sozinho no TASK quando o contrato estiver aceito e o passo 4 salvo.'}</span>`}</div></div>
        </div>`;
    }).join('') : `<p class="hint">${props.length ? ($('pPer').value ? 'Nenhuma proposta neste período.' : 'Nenhuma proposta encontrada com esse filtro.') : 'Nenhuma proposta enviada ainda. Clique em "+ Nova proposta" para criar a primeira.'}</p>`;
    // Modo Lista: ~10 propostas à vista e rolagem própria (no Quadro a lista mostra só o card escolhido)
    if (!modoQuadro) alturaPLista();
  }
  /* ---------- Etapa 4: dados de referência para a implantação (vendedor) ---------- */
  const e4Visiveis = () => (cfgE4().secoes || []).map(sc => ({ ...sc, campos: (sc.campos || []).filter(c => c.show !== false && c.tipo !== 'arquivo') })).filter(sc => sc.campos.length);
  const ehOutro4 = v => /^outr[oa]s?(\b|$)/i.test(String(v || '').trim());
  // Seção que tem o bloco de filiais (fica fora das abas por filial)
  const e4TemFil = sc => sc.campos.some(c => String(c.filiaisOp || '').trim() || (c.tipo === 'multicond' && Object.values(c.cond || {}).some(l => (l || []).some(x => x.tipo === 'filiais'))));
  // Campo com a chave prefixada (f0__, f1__…) para valer só para uma filial
  const e4Pref = pref => c => ({ ...c, k: pref + c.k, cond: c.cond ? Object.fromEntries(Object.entries(c.cond).map(([o, l]) => [o, (l || []).map(x => ({ ...x, k: pref + x.k }))])) : c.cond });
  async function etapa4(p, card, editar) {
    const box = card.querySelector('.e4box');
    if (!box.hidden && box.dataset.modo === (editar ? 'e' : 'v')) { box.hidden = true; return; }
    box.hidden = false; box.dataset.modo = editar ? 'e' : 'v'; box.textContent = 'Carregando…';
    let d = {};
    try { const r = await F.getDoc(F.doc(db, 'propostas', p.id, 'etapa4', 'dados')); if (r.exists()) d = r.data(); }
    catch (err) { box.textContent = 'Não foi possível carregar (' + (err.code || err.message) + ').'; return; }
    const v = d.valores || {}; if (window.pretaskJuntarValores) window.pretaskJuntarValores(cfgE4(), v); // Cartões Frota juntado (1.12.33)
    if (!editar) {
      box.innerHTML = `<div class="refwrap"><table class="refs e2resp"><tbody>${Object.entries(d.campos || {}).map(([k, x]) => `<tr><td>${esc(k)}</td><td style="white-space:pre-wrap">${esc(x)}</td></tr>`).join('') || '<tr><td>Nada preenchido.</td></tr>'}</tbody></table></div>`;
      return;
    }
    // Bloco de filiais: quantidade + uma linha por filial (F1, F2…) com Posto/Loja e CNPJ
    const filBloco = (k, op, label) => `<div class="full e4fil" data-fil="${esc(k)}"${op ? ` data-op="${esc(op)}"` : ''} hidden><label class="e4filq"><span>${esc(label || 'Quantidade de filiais')} <b style="color:var(--danger)">*</b></span><input type="number" min="1" max="50" data-filq="${esc(k)}" value="${(v[k + '__fil'] || []).length || ''}"></label><div class="e4filrows"></div></div>`;
    const campo = c => {
      if (c.tipo === 'multicond') {
        const ops = String(c.opcoes || '').split(/[,;\n]/).map(o => o.trim()).filter(Boolean), val = v[c.k] || '';
        const lab = `<span>${esc(c.label)}${c.req ? ' <b style="color:var(--danger)">*</b>' : ''}</span>`;
        const blocos = ops.map(op => { const xs = (c.cond || {})[op] || []; if (!xs.length) return ''; return `<div class="full e4cond" data-cond="${esc(c.k)}" data-op="${esc(op)}" hidden><div class="grid e4grid">${xs.map(x => x.tipo === 'filiais' ? filBloco(x.k, '', x.label) : campo(x)).join('')}</div></div>`; }).join('');
        return `<label>${lab}<select data-k="${esc(c.k)}"${c.req ? ' required' : ''}><option value="">Escolha</option>${ops.map(o => `<option${o === val ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>${blocos}`;
      }
      if (c.tipo === 'anexo') return `<div class="full e4anexo" data-anx="${esc(c.k)}"><span class="e4anxlab">${esc(c.label)}${c.req ? ' <b style="color:var(--danger)">*</b>' : ''}</span><div class="e4anxbts"><label class="e4anxbt">📎 Escolher arquivos<input type="file" multiple data-anxin="${esc(c.k)}" hidden></label>${window.colarNoCampo && window.colarNoCampo(c.label) ? window.colarBotao('e4anxbt') : ''}</div><div class="e4anxlista"></div><label class="e4pfx" hidden><span>Senha do certificado (.pfx)</span>${(window.olhoSenha || (h => h))(`<input type="password" data-pfx="${esc(c.k)}" value="${esc(v[c.k + '__senha'] || '')}" autocomplete="off">`)}</label></div>`;
      const req = c.req ? ' required' : '', lab = `<span>${esc(c.label)}${c.req ? ' <b style="color:var(--danger)">*</b>' : ''}</span>`, ph = c.ph ? ` placeholder="${esc(c.ph)}"` : '';
      let val = v[c.k] || '';
      const full = c.tipo === 'textolongo' || c.full ? ' class="full"' : '';
      if (c.tipo === 'textolongo') return `<label class="full">${lab}<textarea data-k="${esc(c.k)}" rows="3"${req}${ph}>${esc(val)}</textarea></label>`;
      if (c.tipo === 'simnao') return `<label${full}>${lab}<span class="tools">${['Sim', 'Não'].map(o => `<label class="chk"><input type="radio" name="e4_${esc(c.k)}" data-k="${esc(c.k)}" value="${o}"${val === o ? ' checked' : ''}${req}> ${o}</label>`).join('')}</span></label>`;
      if (c.tipo === 'opcoes') {
        const ops = String(c.opcoes || '').split(/[,;\n]/).map(o => o.trim()).filter(Boolean); if (c.outros && !ops.some(ehOutro4)) ops.push('Outros');
        // Adquirente digitada quando o campo era texto livre (1.12.32): já aparece na opção da lista, ou em Outros
        if (val && /adquirente|integrador\s+pix/i.test(c.label || '') && !ops.includes(val) && !ehOutro4(val.split(':')[0])) { const m = window.casarAdquirente ? window.casarAdquirente(ops, val) : '', ou = ops.find(ehOutro4); if (m || ou) val = m || ou + ': ' + val; }
        const base = ops.find(o => o === val) || (ehOutro4(val.split(':')[0]) ? ops.find(ehOutro4) : '');
        const det = String(c.detalhe || '').trim() ? `<label class="full" data-det="${esc(c.k)}" hidden><span>${esc(c.detalhe)}</span><textarea data-detk="${esc(c.k)}" rows="4">${esc(v[c.k + '__det'] || '')}</textarea></label>` : '';
        const fil = String(c.filiaisOp || '').trim() ? filBloco(c.k, c.filiaisOp.trim(), 'Quantidade de filiais') : '';
        return `<label${full}>${lab}<select data-k="${esc(c.k)}"${req}><option value="">Escolha</option>${ops.map(o => `<option${o === base ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select><input data-outro="${esc(c.k)}" placeholder="Qual?" value="${esc(base && ehOutro4(base) ? val.replace(/^[^:]*:\s*/, '') : '')}"${base && ehOutro4(base) ? '' : ' hidden'}></label>${det}${fil}`;
      }
      const t = { data: 'type="date"', numero: 'type="number" min="0"', email: 'type="email"', telefone: 'inputmode="tel"', cpf: 'inputmode="numeric"', cnpj: 'inputmode="numeric"', cep: 'inputmode="numeric"' }[c.tipo] || '';
      return `<label${full}>${lab}<input data-k="${esc(c.k)}" ${t} value="${esc(val)}"${req}${ph}></label>`;
    };
    const secHtml = sc => `<div class="etit" style="margin:4px 0">${esc(sc.titulo)}</div><div class="grid e4grid">${(() => {
      // Cada Sim/Não que abre vira uma linha: a pergunta à esquerda e os campos dela ao lado
      const out = []; let g = null, deps = [];
      const fecha = () => { if (g) { out.push(`<div class="linha">${g}<div class="deps">${deps.join('')}</div></div>`); g = null; deps = []; } };
      sc.campos.forEach((c, i) => {
        const abre = c.tipo === 'simnao' && (c.abre != null ? c.abre : i === 0) && i < sc.campos.length - 1;
        const h = campo(c);
        if (abre) { fecha(); g = h.replace(/^<label/, `<label data-abre="${esc(c.k)}"`); return; }
        if (c.solto) fecha();
        (g ? deps : out).push(h);
      });
      fecha(); return out.join('');
    })()}</div>`;
    // Central com filiais: as seções seguintes são preenchidas filial por filial (uma aba para cada)
    const secs = e4Visiveis(), globais = secs.filter(e4TemFil), porFil = globais.length ? secs.filter(sc => !e4TemFil(sc)) : secs;
    box.innerHTML = globais.map(secHtml).join('') + '<div class="e4area"></div>' + `<div class="acts" style="margin-top:8px"><button type="button" class="primary" data-a="e4salvar">Salvar dados</button><button type="button" data-a="e4cancelar">Cancelar</button><span class="hint e4msg"></span></div>`;
    const area = box.querySelector('.e4area'); let ativa = 0;
    // Anexos: os já salvos ficam em v[k] (lista) e os novos em box._pend[k] até salvar
    box._v = v; box._pend = {};
    const kb = n => (n / 1024).toFixed(0) + ' KB';
    const ehPfx = n => /\.(pfx|p12)$/i.test(n || '');
    function desenharAnx(el) {
      const k = el.dataset.anx, salvos = Array.isArray(v[k]) ? v[k] : [], novos = box._pend[k] || [];
      el.querySelector('.e4anxlista').innerHTML = salvos.map((a, i) => `<span class="e4anxit">📄 ${esc(a.nome)} <small>${kb(a.tamanho || 0)}</small><button type="button" data-anxrm="s${i}" aria-label="Remover ${esc(a.nome)}">×</button></span>`).join('') + novos.map((f, i) => `<span class="e4anxit novo">📄 ${esc(f.name)} <small>${kb(f.size)} · novo</small><button type="button" data-anxrm="n${i}" aria-label="Remover ${esc(f.name)}">×</button></span>`).join('') || '<span class="hint">Nenhum arquivo.</span>';
      const pfx = salvos.some(a => ehPfx(a.nome)) || novos.some(f => ehPfx(f.name)), l = el.querySelector('.e4pfx'); l.hidden = !pfx; l.querySelector('input').disabled = !pfx;
    }
    box._desAnx = desenharAnx;
    if (!box._anxLigado) {
      box._anxLigado = true; // o quadro é reaproveitado: liga só uma vez e usa o estado atual guardado no box
      box.addEventListener('change', ev => { const inp = ev.target.closest('[data-anxin]'); if (!inp) return; const k = inp.dataset.anxin, fs = [...inp.files], pf = n => /\.(pfx|p12)$/i.test(n || ''); let ok = fs.filter(f => f.size <= 10485760); const avisos = ok.length < fs.length ? ['Arquivos acima de 10 MB não são aceitos: ' + fs.filter(f => f.size > 10485760).map(f => f.name).join(', ') + '.'] : [];
        // Apenas um certificado digital por CNPJ: o novo substitui o anterior
        const certs = ok.filter(f => pf(f.name));
        if (certs.length) { const novo = certs[certs.length - 1]; ok = ok.filter(f => !pf(f.name) || f === novo); const tinha = (box._v[k] || []).some(a => pf(a.nome)) || (box._pend[k] || []).some(f => pf(f.name)); box._v[k] = (box._v[k] || []).filter(a => !pf(a.nome)); box._pend[k] = (box._pend[k] || []).filter(f => !pf(f.name)); if (tinha || certs.length > 1) avisos.push('Só é permitido um certificado digital por CNPJ. Ficou o ' + novo.name + '.'); }
        box._pend[k] = (box._pend[k] || []).concat(ok); const m = box.querySelector('.e4msg'); if (m) m.textContent = avisos.join(' '); inp.value = ''; const el = inp.closest('[data-anx]'); el.style.outline = ''; box._desAnx(el); });
      box.addEventListener('click', ev => { const b = ev.target.closest('[data-anxrm]'); if (!b) return; const el = b.closest('[data-anx]'), k = el.dataset.anx, i = +b.dataset.anxrm.slice(1); if (b.dataset.anxrm[0] === 's') box._v[k] = (box._v[k] || []).filter((_, j) => j !== i); else box._pend[k].splice(i, 1); box._desAnx(el); });
    }
    const ligar = root => {
      // Sim/Não que abre os campos seguintes da seção
      root.querySelectorAll('[data-abre]').forEach(lab => {
        const deps = [...(lab.parentElement.querySelector(':scope > .deps')?.children || [])];
        const sync = () => { const sim = lab.querySelector('input:checked')?.value === 'Sim'; deps.forEach(x => { x.hidden = !sim; x.querySelectorAll('[data-k],[data-outro]').forEach(i => i.disabled = !sim); }); };
        lab.querySelectorAll('input[type=radio]').forEach(r => r.addEventListener('change', sync)); sync();
      });
      root.querySelectorAll('[data-anx]').forEach(desenharAnx);
      root.querySelectorAll('select[data-k]').forEach(sel => { const o = root.querySelector(`[data-outro="${CSS.escape(sel.dataset.k)}"]`); if (o) sel.addEventListener('change', () => { o.hidden = !ehOutro4(sel.value); if (!o.hidden) o.focus(); }); });
    };
    // Guarda o que já foi digitado na área antes de redesenhar
    const colher = () => {
      area.querySelectorAll('[data-k]').forEach(x => { const k = x.dataset.k; if (x.type === 'radio') { if (x.checked) v[k] = x.value; else if (!area.querySelector(`[data-k="${CSS.escape(k)}"]:checked`)) v[k] = ''; return; } const o = area.querySelector(`[data-outro="${CSS.escape(k)}"]`); v[k] = x.value + (o && !o.hidden && o.value.trim() ? ': ' + o.value.trim() : ''); });
      area.querySelectorAll('textarea[data-detk]').forEach(x => { v[x.dataset.detk + '__det'] = x.value; });
      area.querySelectorAll('[data-pfx]').forEach(x => { v[x.dataset.pfx + '__senha'] = x.value; });
    };
    const filiaisAtivas = () => { const bl = [...box.querySelectorAll('[data-fil]')].find(b => !b.hidden); return bl ? [...bl.querySelectorAll('.e4filrow')].map((r, i) => ({ cod: r.querySelector('[data-filn]').value.trim() || 'F' + (i + 1), tipo: r.querySelector('[data-filt]').value })) : []; };
    let assinatura = null;
    const desenharArea = () => {
      const fils = globais.length ? filiaisAtivas() : [], sig = JSON.stringify(fils);
      if (sig === assinatura) return; // só redesenha quando a lista de filiais muda
      assinatura = sig; colher();
      if (!fils.length) { area.dataset.modo = ''; area.innerHTML = porFil.map(secHtml).join(''); ligar(area); syncDet(); syncCond(); syncFil(); return; }
      if (ativa >= fils.length) ativa = 0;
      const ks = []; porFil.forEach(sc => sc.campos.forEach(c => { ks.push(c.k, c.k + '__det'); Object.values(c.cond || {}).forEach(l => (l || []).forEach(x => ks.push(x.k))); }));
      area.dataset.modo = 'fil';
      area.innerHTML = `<div class="etit e4pfh">Dados por filial</div><p class="hint">Preencha as informações de cada filial. Use as abas para trocar de filial.</p><div class="e4tabs" role="tablist">${fils.map((f, i) => `<button type="button" role="tab" data-fi="${i}" aria-selected="${i === ativa}">${esc([f.cod, f.tipo].filter(Boolean).join(' - '))}</button>`).join('')}</div>` +
        fils.map((f, i) => { const pref = 'f' + i + '__'; ks.forEach(k => { if (v[pref + k] === undefined && v[k] !== undefined) v[pref + k] = v[k]; }); return `<div class="e4pf" data-fi="${i}" data-cod="${esc(f.cod)}"${i === ativa ? '' : ' hidden'}>${i ? `<button type="button" class="e4copiar" data-copiar="${i}">Copiar dados da ${esc(fils[0].cod)}</button>` : ''}${porFil.map(sc => secHtml({ ...sc, campos: sc.campos.map(e4Pref(pref)) })).join('')}</div>`; }).join('');
      ligar(area); syncDet(); syncCond(); syncFil();
    };
    area.addEventListener('click', ev => {
      const tb = ev.target.closest('[data-fi][role=tab]'); if (tb) { ativa = +tb.dataset.fi; area.querySelectorAll('[role=tab]').forEach(b => b.setAttribute('aria-selected', b === tb)); area.querySelectorAll('.e4pf').forEach(pf => pf.hidden = pf.dataset.fi !== tb.dataset.fi); return; }
      const cp = ev.target.closest('[data-copiar]'); if (cp) { colher(); const i = cp.dataset.copiar; Object.keys(v).filter(k => k.startsWith('f0__') && !Array.isArray(v[k]) && !/__senha$/.test(k)).forEach(k => { v['f' + i + '__' + k.slice(4)] = v[k]; }); area.innerHTML = ''; assinatura = null; desenharArea(); }
    });
    box.addEventListener('input', ev => { if (ev.target.dataset && ev.target.dataset.k) ev.target.style.borderColor = ''; });
    // Texto longo que abre depois de escolher uma opção (descrição configurada nos Parâmetros)
    const syncDet = () => box.querySelectorAll('[data-det]').forEach(l => { const sel = box.querySelector(`select[data-k="${CSS.escape(l.dataset.det)}"]`); const on = !!sel && !sel.disabled && !!sel.value; l.hidden = !on; l.querySelector('textarea').disabled = !on; });
    // Filiais: ao escolher a opção configurada (ex.: Central), pede a quantidade e abre uma linha por filial
    const filLinha = (k, i, f) => `<div class="e4filrow"${f.info ? ` data-info="${esc(JSON.stringify(f.info))}"` : ''}><input data-filn aria-label="Número da filial ${i + 1}" value="${esc(f.cod || 'F' + (i + 1))}"><select data-filt aria-label="F${i + 1} tipo"><option value="">Posto ou Loja</option>${['Posto', 'Loja'].map(o => `<option${f.tipo === o ? ' selected' : ''}>${o}</option>`).join('')}</select><input data-filc inputmode="numeric" placeholder="CNPJ" aria-label="F${i + 1} CNPJ" value="${esc(f.cnpj || '')}"><input data-filr placeholder="Razão social" aria-label="F${i + 1} razão social" value="${esc(f.razao || '')}"></div>`;
    // Razão social da filial pelo CNPJ; os demais dados da consulta ficam guardados para o card do TASK
    const razaoFil = async (inp, d) => {
      const row = inp.parentElement, r = row.querySelector('[data-filr]'); if (!r) return;
      if (inp.dataset.busca === d) return; inp.dataset.busca = d; const ph = r.placeholder; r.placeholder = 'Buscando…';
      const info = await window.cnpjInfo(d);
      if (inp.value.replace(/\D/g, '') !== d) return;
      row.dataset.info = info ? JSON.stringify(info) : '';
      r.placeholder = info ? 'Razão social' : (r.value.trim() ? ph : 'Razão social (não encontrada, digite)');
      if (info && info.razao && (!r.value.trim() || r.dataset.auto === '1')) { r.value = info.razao; r.dataset.auto = '1'; r.style.borderColor = ''; }
    };
    const desenharFil = (bl, lista) => { const k = bl.dataset.fil, n = Math.min(50, Math.max(0, parseInt(bl.querySelector('[data-filq]').value, 10) || 0)), rows = bl.querySelector('.e4filrows'); const atual = lista || [...rows.children].map(r => ({ cod: r.querySelector('[data-filn]').value, tipo: r.querySelector('[data-filt]').value, cnpj: r.querySelector('[data-filc]').value, razao: r.querySelector('[data-filr]').value, info: r.dataset.info ? JSON.parse(r.dataset.info) : null })); rows.innerHTML = Array.from({ length: n }, (_, i) => filLinha(k, i, atual[i] || {})).join(''); };
    box.querySelectorAll('[data-fil]').forEach(bl => { desenharFil(bl, v[bl.dataset.fil + '__fil'] || []); bl.querySelectorAll('.e4filrow').forEach(r => { const c = r.querySelector('[data-filc]'), d = c.value.replace(/\D/g, ''); if (d.length === 14 && (!r.querySelector('[data-filr]').value.trim() || !r.dataset.info)) razaoFil(c, d); }); bl.querySelector('[data-filq]').addEventListener('input', () => desenharFil(bl)); });
    box.addEventListener('input', ev => { if (ev.target.matches('[data-filc]')) { const d = ev.target.value.replace(/\D/g, '').slice(0, 14); ev.target.value = d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d; ev.target.style.borderColor = ''; if (d.length === 14) razaoFil(ev.target, d); } if (ev.target.matches('[data-filr]')) delete ev.target.dataset.auto; if (ev.target.matches('[data-filt],[data-filq],[data-filn]')) ev.target.style.borderColor = ''; });
    // Multi condicional: cada opção mostra os seus campos adicionais
    const syncCond = () => box.querySelectorAll('[data-cond]').forEach(bl => { const sel = box.querySelector(`select[data-k="${CSS.escape(bl.dataset.cond)}"]`); const on = !!sel && !sel.disabled && sel.value === bl.dataset.op; bl.hidden = !on; bl.querySelectorAll('input,select,textarea').forEach(x => x.disabled = !on); });
    const syncFil = () => box.querySelectorAll('[data-fil]').forEach(bl => { let on; if (bl.dataset.op) { const sel = box.querySelector(`select[data-k="${CSS.escape(bl.dataset.fil)}"]`); on = !!sel && !sel.disabled && sel.value.toLowerCase() === bl.dataset.op.toLowerCase(); } else on = !bl.parentElement.closest('[hidden]'); bl.hidden = !on; bl.querySelectorAll('input,select').forEach(x => x.disabled = !on); });
    box.addEventListener('change', ev => { syncDet(); syncCond(); syncFil(); if (!area.contains(ev.target)) desenharArea(); });
    box.addEventListener('input', ev => { if (ev.target.matches('[data-filq]')) desenharArea(); });
    ligar(box); syncDet(); syncCond(); syncFil(); desenharArea();
  }
  async function salvarE4(p, card, bt) {
    const box = card.querySelector('.e4box'), valores = {}, campos = {}; let falta = null;
    const rotulo = (sc, l) => campos[l] != null ? sc.titulo + ' - ' + l : l;
    const pegaFil = (sc, k, label) => {
      const bl = box.querySelector(`[data-fil="${CSS.escape(k)}"]`); if (!bl || bl.hidden) return;
      const q = bl.querySelector('[data-filq]'), rows = [...bl.querySelectorAll('.e4filrow')];
      if (!rows.length) { falta = falta || q; q.style.borderColor = 'var(--danger)'; }
      const fil = rows.map((r, i) => { const t = r.querySelector('[data-filt]'), cn = r.querySelector('[data-filc]'), nn = r.querySelector('[data-filn]'), rz = r.querySelector('[data-filr]'); if (!nn.value.trim()) { falta = falta || nn; nn.style.borderColor = 'var(--danger)'; } if (!t.value) { falta = falta || t; t.style.borderColor = 'var(--danger)'; } if (cn.value.replace(/\D/g, '').length !== 14) { falta = falta || cn; cn.style.borderColor = 'var(--danger)'; } let info = null; try { info = r.dataset.info ? JSON.parse(r.dataset.info) : null; } catch (e) {} if (info && String(info.cnpj || '').replace(/\D/g, '') !== cn.value.replace(/\D/g, '')) info = null; return { cod: nn.value.trim(), tipo: t.value, cnpj: cn.value, razao: rz.value.trim(), info }; });
      if (fil.length) { valores[k + '__fil'] = fil; campos[rotulo(sc, label)] = fil.map(f => [f.cod, f.tipo, f.cnpj, f.razao].filter(Boolean).join(' - ')).join('\n'); }
    };
    const subir = []; // anexos novos para enviar depois da validação
    // Nome padrão dos anexos: F1_CNPJ_RAZÃO_(Senha).pfx (certificado) ou F1_CNPJ_RAZÃO_nome-original (demais)
    let filAtual = null; const cnpjProp = String(p.cnpj || '').replace(/\D/g, '');
    const limpa = x => String(x || '').replace(/[\\/:*?"<>|]+/g, '-').trim();
    const nomePad = (orig, senha) => { const m = String(orig).match(/^(.*?)(\.[^.]+)?$/), ext = m[2] || '', pfx = /^\.(pfx|p12)$/i.test(ext), ctx = filAtual || { cod: '', cnpj: cnpjProp, razao: p.cliente || '' }; return [ctx.cod, String(ctx.cnpj || '').replace(/\D/g, ''), ctx.razao, pfx ? (limpa(senha) ? '(' + senha + ')' : '') : m[1]].map(limpa).filter(Boolean).join('_') + ext; };
    const pega = (sc, c) => {
      if (c.tipo === 'anexo') {
        const el = box.querySelector(`[data-anx="${CSS.escape(c.k)}"]`); if (!el) return '';
        for (let x = el; x && x !== box; x = x.parentElement) if (x.hidden && !x.classList.contains('e4pf')) return '';
        const salvos = Array.isArray(box._v[c.k]) ? box._v[c.k] : [], novos = (box._pend || {})[c.k] || [];
        if (c.req && !salvos.length && !novos.length) { falta = falta || el.querySelector('.e4anxbt'); el.style.outline = '2px solid var(--danger)'; return ''; }
        if (!salvos.length && !novos.length) return '';
        const sn = el.querySelector('[data-pfx]'), senha = sn && !sn.disabled ? sn.value.trim() : '';
        const lista = salvos.map(a => ({ ...a, orig: a.orig || a.nome, nome: nomePad(a.orig || a.nome, senha) })); valores[c.k] = lista; box._v[c.k] = lista;
        novos.forEach(f => subir.push({ f, lista, campo: c.label, nome: nomePad(f.name, senha) }));
        const nomes = lista.map(a => a.nome).concat(subir.filter(u => u.lista === lista).map(u => u.nome)).join('\n'); campos[rotulo(sc, c.label)] = nomes;
        if (senha) { valores[c.k + '__senha'] = senha; campos[rotulo(sc, c.label + ' - Senha do certificado')] = senha; }
        return nomes;
      }
      const els = [...box.querySelectorAll(`[data-k="${CSS.escape(c.k)}"]`)].filter(x => !x.disabled); if (!els.length) return '';
      let val = els[0].type === 'radio' ? (els.find(x => x.checked)?.value || '') : els[0].value.trim();
      const o = box.querySelector(`[data-outro="${CSS.escape(c.k)}"]`); if (o && !o.hidden && val && o.value.trim()) val += ': ' + o.value.trim();
      els.forEach(x => x.style.borderColor = '');
      if (c.req && !val) { falta = falta || els[0]; els.forEach(x => x.style.borderColor = 'var(--danger)'); }
      if (val) { valores[c.k] = val; campos[rotulo(sc, c.label)] = c.tipo === 'data' ? fmtD(val) : val; }
      return val;
    };
    const proc = sc => c => {
      const val = pega(sc, c);
      if (val && c.tipo === 'multicond') ((c.cond || {})[val] || []).forEach(x => x.tipo === 'filiais' ? pegaFil(sc, x.k, x.label) : pega(sc, x));
      if (val && c.filiaisOp) pegaFil(sc, c.k, c.label + ' - Filiais');
      const dt = box.querySelector(`textarea[data-detk="${CSS.escape(c.k)}"]`);
      if (val && dt && !dt.disabled && dt.value.trim()) { valores[c.k + '__det'] = dt.value.trim(); campos[rotulo(sc, c.label + ' - ' + c.detalhe)] = dt.value.trim(); }
    };
    const secs = e4Visiveis(), globais = secs.filter(e4TemFil), area = box.querySelector('.e4area');
    if (area && area.dataset.modo === 'fil') {
      // Central: primeiro as seções gerais, depois cada filial com as suas respostas
      globais.forEach(sc => sc.campos.forEach(proc(sc)));
      const lista = Object.keys(valores).filter(k => /__fil$/.test(k)).map(k => valores[k])[0] || [];
      area.querySelectorAll('.e4pf').forEach(pf => {
        const i = +pf.dataset.fi, cod = (lista[i] && lista[i].cod) || pf.dataset.cod, pref = 'f' + i + '__', antes = new Set(Object.keys(campos)), dados = {};
        filAtual = { cod, cnpj: (lista[i] && lista[i].cnpj) || '', razao: (lista[i] && lista[i].razao) || '' };
        const lab = c => ({ ...c, label: cod + ' - ' + c.label, cond: c.cond ? Object.fromEntries(Object.entries(c.cond).map(([o, l]) => [o, (l || []).map(x => ({ ...x, label: cod + ' - ' + x.label }))])) : c.cond });
        secs.filter(sc => !e4TemFil(sc)).forEach(sc => sc.campos.map(e4Pref(pref)).map(lab).forEach(proc(sc)));
        Object.keys(campos).filter(k => !antes.has(k)).forEach(k => { dados[k.replace(cod + ' - ', '')] = campos[k]; });
        if (lista[i]) lista[i].dados = dados;
      });
      filAtual = null;
    } else secs.forEach(sc => sc.campos.forEach(proc(sc)));
    if (falta) { const pf = falta.closest('.e4pf'); if (pf && pf.hidden) box.querySelector(`.e4tabs [data-fi="${pf.dataset.fi}"]`)?.click(); }
    if (falta) { box.querySelector('.e4msg').textContent = 'Preencha os campos obrigatórios (CNPJ das filiais com 14 dígitos).'; setTimeout(() => sgFalta(falta), 30); return; }
    bt.disabled = true; box.querySelector('.e4msg').textContent = 'Salvando…';
    try {
      const por = perfil.nome || perfil.email;
      // Envia os anexos novos em partes (mesmo formato dos anexos do Pré-Contrato)
      let n = 0;
      for (const u of subir) {
        n++; box.querySelector('.e4msg').textContent = `Enviando anexo ${n} de ${subir.length}…`;
        const b64 = await new Promise((ok, err) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = err; r.readAsDataURL(u.f); });
        const ref = F.doc(F.collection(db, 'propostas', p.id, 'anexos')), PART = 700000, partes = Math.max(1, Math.ceil(b64.length / PART));
        for (let i = 0; i < partes; i++) await F.setDoc(F.doc(db, 'propostas', p.id, 'anexos', ref.id, 'partes', String(i).padStart(3, '0')), { d: b64.slice(i * PART, (i + 1) * PART) });
        const meta = { nome: u.nome, orig: u.f.name, tipo: u.f.type || 'application/octet-stream', tamanho: u.f.size, campo: u.campo, partes, etapa: 4, em: F.serverTimestamp() };
        await F.setDoc(ref, meta); u.lista.push({ id: ref.id, nome: u.nome, orig: u.f.name, tipo: meta.tipo, tamanho: u.f.size });
      }
      box._pend = {};
      const secoes = e4Visiveis().map(sc => ({ titulo: sc.titulo, labels: sc.campos.flatMap(c => [c.label, ...Object.values(c.cond || {}).flatMap(l => (l || []).map(x => x.label))]) })); // para o TASK agrupar os dados
      await F.setDoc(F.doc(db, 'propostas', p.id, 'etapa4', 'dados'), { valores, campos, secoes, em: F.serverTimestamp(), por, porUid: perfil.uid });
      await F.updateDoc(F.doc(db, 'propostas', p.id), { e4Em: F.serverTimestamp(), e4Por: por, e4PorUid: perfil.uid });
      box.hidden = true; pMsg(`Dados de referência da proposta nº ${p.numero} salvos.`);
    } catch (err) { box.querySelector('.e4msg').textContent = 'Não foi possível salvar (' + (err.code || err.message) + ').'; }
    finally { bt.disabled = false; }
  }
  /* 1.12.82: dados do aceite para as páginas finais do contrato aceito (assinaturas, certificado e QR de verificação).
     A selfie vem dos anexos da proposta (partes em base64); o QR aponta para verificar.html#<32 primeiros do hash>,
     publicada pelo robô (GitHub Actions) em verificacoes/{código}. */
  async function anexoDataUrl(pid, aid) {
    const meta = (await F.getDoc(F.doc(db, 'propostas', pid, 'anexos', aid))).data(); if (!meta) return '';
    const n = Math.max(1, Number(meta.partes) || 1);
    const ps = await Promise.all([...Array(n)].map((_, i) => F.getDoc(F.doc(db, 'propostas', pid, 'anexos', aid, 'partes', String(i).padStart(3, '0')))));
    const b64 = ps.map(x => x.exists() ? x.data().d : '').join('').replace(/\s/g, '');
    return b64 ? 'data:' + (meta.tipo || 'image/jpeg') + ';base64,' + b64 : '';
  }
  // selfie menor no PDF (quadrada, 480 px, JPEG): o arquivo fica leve e a foto não deforma
  const reduzirFoto = src => new Promise(ok => {
    if (!src) return ok(''); const im = new Image();
    im.onload = () => { try { const L = 480, s = Math.min(im.naturalWidth, im.naturalHeight), c = document.createElement('canvas'); c.width = c.height = L;
      c.getContext('2d').drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, 0, 0, L, L); ok(c.toDataURL('image/jpeg', 0.82)); } catch (e) { ok(src); } };
    im.onerror = () => ok(src); im.src = src;
  });
  async function aceitePdf(p, d) {
    if (window.contratoPdfPreparar) await window.contratoPdfPreparar(marcaContrato());
    if (!p.ctAceitoEm) return null;
    const r = p.ctAceite || null, ar = (cfgE3() || {}).argo || {};
    const a = { nome: p.ctAceitoNome, cpf: p.ctAceitoCpf, cargo: p.ctAceitoCargo, em: fmtTs(p.ctAceitoEm), cliente: p.cliente, cnpj: p.cnpj, reg: r,
      ctEm: p.ctEm && p.ctEm.toDate ? p.ctEm.toDate() : null, argo: ar, cidadeForo: String(ar.foro || '').split('/')[0].trim() || '' };
    const t = String(d && d.texto || ''), lic = t.match(/Total:\s*R\$\s*([\d.]+,\d{2})/i), men = t.match(/Total mensal:\s*R\$\s*([\d.]+,\d{2})/i);
    a.valores = { lic: lic ? lic[1] : '', men: men ? men[1] : '' };
    if (r && r.hash) {
      a.verifUrl = new URL('verificar.html', location.href).href.split('#')[0] + '#' + r.hash.slice(0, 32);
      if (!window.qrcode) await new Promise(ok => { const s = document.createElement('script'); s.src = 'lib/qrcode.js'; s.onload = s.onerror = ok; document.head.appendChild(s); });
      if (!r.simples && r.selfie && r.selfie.aid) try { a.selfie = await reduzirFoto(await anexoDataUrl(p.id, r.selfie.aid)); } catch (e) {}
    }
    return a;
  }
  window.sgAceitePdf = aceitePdf; // usado também pelo TASK (task.js)
  // PDF do contrato (com o aceite, quando aceito): botão do passo 3 nas Propostas e tela Contratos (contratos.js)
  async function contratoPdfAbrir(p) {
    if (aprovei(p)) return aproveiAbrir(p);
    const { blob, nome } = await contratoPdfBlob(p), url = URL.createObjectURL(blob);
    const l = document.createElement('a'); l.href = url; l.download = nome; l.target = '_blank'; l.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  // O contrato da proposta em { blob, nome }: o gerado no Shotgun (com o aceite), o PDF da Aprovei ou o importado do sistema antigo
  async function contratoPdfBlob(p) {
    if (aprovei(p)) return window.sgAprovei.ler(F, db, p.id, p);
    if (p.legado) {
      if (!p.legadoPdf) throw new Error('contrato do sistema antigo sem PDF guardado');
      return { blob: await window.sgAprovei.lerLegado(F, db, p), nome: `Contrato Argo ${p.numero || ''} - assinado.pdf` };
    }
    const d = (await F.getDoc(F.doc(db, 'propostas', p.id, 'arquivo', 'contrato'))).data();
    if (!d) throw new Error('contrato não encontrado');
    await window.contratoPdfLogo(logoAtual());
    const doc = window.contratoPdf({ titulo: d.titulo, texto: d.texto, numero: p.numero, logo: logoAtual(), logoW: CFG.logoW, logoH: CFG.logoH, marca: marcaContrato(),
      aceite: await aceitePdf(p, d) });
    return { blob: doc.output('blob'), nome: 'Contrato Argo ' + p.numero + (p.ctAceitoEm ? ' - aceito' : '') + '.pdf' };
  }
  window.sgContratoPdf = p => contratoPdfAbrir(p);
  window.sgContratoBlob = contratoPdfBlob; // Liberações: Ver contrato na própria tela
  // Contrato da Aprovei: o PDF original, sem nada do Shotgun
  async function aproveiAbrir(p) {
    const r = await window.sgAprovei.ler(F, db, p.id, p), url = URL.createObjectURL(r.blob);
    const el = document.createElement('a'); el.href = url; el.download = r.nome; el.target = '_blank'; el.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  let E2PUB = null; // formulário publicado (para a mensagem de envio)
  // Pré TASK: a mesma tela de validação final usada no card do TASK
  // equipe: proposta de outro usuário da mesma revenda (gerente ou vendedor): preenche o Pré TASK como o dono, até o lançamento
  function abrirPreTask(p, equipe) {
    if (!window.PreTask) { pMsg('Recarregue a página (Ctrl+Shift+R) para abrir o Pré TASK.'); return; }
    window.PreTask.abrir({ F, db, perfil, pid: p.id, origem: 'proposta', podeTask: fb.admin || fb.temTask, daRevenda: !!equipe,
      verContrato: async (pid, bt) => {
        bt.disabled = true;
        try {
          if (aprovei(p)) { await aproveiAbrir(p); return; }
          const d = (await F.getDoc(F.doc(db, 'propostas', pid, 'arquivo', 'contrato'))).data();
          await window.contratoPdfLogo(logoAtual());
          const doc = window.contratoPdf({ titulo: d.titulo, texto: d.texto, numero: p.numero, logo: logoAtual(), logoW: CFG.logoW, logoH: CFG.logoH, marca: marcaContrato(),
            aceite: await aceitePdf(p, d) });
          const url = URL.createObjectURL(doc.output('blob')); window.open(url, '_blank'); setTimeout(() => URL.revokeObjectURL(url), 120000);
        } catch (err) { pMsg('Não foi possível abrir o contrato (' + (err.code || err.message) + ').'); }
        finally { bt.disabled = false; }
      },
      aoSalvar: (pre, txt) => pMsg(`Proposta nº ${p.numero}: ${txt || 'Pré TASK salvo.'}`) });
  }
  function msgEtapa2(p, link) {
    const cfg = E2 || E2PUB || window.ETAPA2_PADRAO;
    let t = String(cfg.msgEnvio || window.ETAPA2_PADRAO.msgEnvio);
    if (!t.includes('{link}')) t += '\n{link}';
    const v = { contato: p.contato || '', cliente: p.cliente || '', numero: p.numero || '', link, vendedor: vendAssin(perfil.nome || p.vendedor || '', p) };
    return t.replace(/\{(contato|cliente|numero|link|vendedor)\}/g, (_, k) => v[k]).replace(/ +([,!.?])/g, '$1').replace(/ +\n/g, '\n').replace(/ - Argo(?! Sistemas)\s*$/, ' - Argo Sistemas'); // 1.12.79: assinatura Argo Sistemas (vale também para o texto já salvo nos parâmetros)
  }
  // Exclusão pelo ADM, em qualquer etapa: apaga a proposta, os dados das etapas, anexos, arquivos e o card do TASK
  let excluirPArm = null;
  async function excluirProposta(p, bt) {
    if (!fb.admin) return;
    if (excluirPArm !== p.id) { excluirPArm = p.id; bt.textContent = 'Confirmar exclusão'; pMsg(`Clique de novo em "Confirmar exclusão" para apagar de vez a proposta nº ${p.numero} (${p.cliente}), com os dados das etapas, anexos, contrato e o card do TASK.`); setTimeout(() => { if (excluirPArm === p.id) { excluirPArm = null; bt.textContent = 'Excluir proposta'; } }, 6000); return; }
    excluirPArm = null; bt.disabled = true; bt.textContent = 'Excluindo…';
    // Mesma exclusão total da tela Administração > Excluir propostas (excluir.js), que também apaga as dúvidas
    if (window.sgExcluirPropostaTotal) {
      try { await window.sgExcluirPropostaTotal(p.id); pMsg(`Proposta nº ${p.numero} (${p.cliente}) excluída.`); }
      catch (err) { bt.disabled = false; bt.textContent = 'Excluir proposta'; pMsg('Não foi possível excluir (' + (err.code || 'erro') + ').'); }
      return;
    }
    const base = ['propostas', p.id], del = (...c) => F.deleteDoc(F.doc(db, ...base, ...c)).catch(() => {});
    try {
      const an = await F.getDocs(F.collection(db, ...base, 'anexos')).catch(() => ({ docs: [] }));
      for (const a of an.docs) {
        const pt = await F.getDocs(F.collection(db, ...base, 'anexos', a.id, 'partes')).catch(() => ({ docs: [] }));
        await Promise.all(pt.docs.map(x => del('anexos', a.id, 'partes', x.id)));
        await del('anexos', a.id);
      }
      await Promise.all([del('etapa2', 'resposta'), del('etapa4', 'dados'), del('arquivo', 'pdf'), del('arquivo', 'contrato'), ...(window.sgAprovei ? window.sgAprovei.ids(p) : []).map(i => del('arquivo', i))]);
      await F.deleteDoc(F.doc(db, ...base));
      await F.deleteDoc(F.doc(db, 'tasks', p.id)).catch(() => {});
      pMsg(`Proposta nº ${p.numero} (${p.cliente}) excluída.`);
    } catch (err) { bt.disabled = false; bt.textContent = 'Excluir proposta'; pMsg('Não foi possível excluir (' + (err.code || 'erro') + ').'); }
  }
  function linkEtapa2(p) {
    const sc = splitCidade(p.cidade);
    const dados = { c: p.cnpj, r: p.cliente, cid: sc.cidade, uf: sc.uf, v: vendAssin(perfil.nome || p.vendedor || '', p), w: dig(perfil.fone) || p.vendedorFone, n: p.numero, p: p.id };
    // Contatos com telefone (da proposta e do CRM): se o responsável legal tiver o mesmo nome, o telefone já vem preenchido
    const ct = [{ nome: p.contato, fone: dig(p.waCli), prop: true }];
    try { if (window.crmContatosDe) ct.push(...window.crmContatosDe(p.cnpj, p.cliente)); } catch (_) {}
    const vistos = new Set();
    dados.ct = ct.filter(x => String(x.nome || '').trim() && dig(x.fone).length >= 10).map(x => x.prop ? [String(x.nome).trim(), dig(x.fone), 'p'] : [String(x.nome).trim(), dig(x.fone)])
      .filter(([n, f]) => { const k = n.toLowerCase() + f; if (vistos.has(k)) return false; vistos.add(k); return true; }).slice(0, 12);
    if (!dados.ct.length) delete dados.ct;
    const b = btoa(unescape(encodeURIComponent(JSON.stringify(dados)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return baseUrl('dados.html') + '#d=' + b;
  }
  $('pBusca').addEventListener('input', desenharPropostas);
  $('pFiltro').addEventListener('change', desenharPropostas);
  $('pPer').addEventListener('change', () => { pQtd = {}; desenharPropostas(); });
  window.sgDesenharPropostas = () => { pQtd = {}; desenharPropostas(); };
  window.addEventListener('argo-sair', () => { $('pPer').value = '5'; pQtd = {}; });
  $('pList').addEventListener('click', async e => {
    { const v = e.target.closest('.peq [data-ver]'); if (v) { window.open(v.dataset.ver, '_blank', 'noopener'); return; } }
    { const b = e.target.closest('.peq [data-eqe4]'); if (b) { preTaskDaRevenda(b.dataset.eqe4, b); return; } }
    const bt = e.target.closest('[data-a]'), a = bt && bt.dataset.a, card = e.target.closest('.pcard'); if (!a || !card) return;
    const p = props.find(x => x.id === card.dataset.id); if (!p) return;
    if (p.legado && a !== 'excluirp') return;
    // 26.12.05.003: proposta já no TASK: clicar na etapa TASK abre direto o card dela no quadro do TASK (quem tem acesso ao TASK)
    if (a === 'passo' && +bt.dataset.i === 4 && p.e4Em && (fb.admin || fb.temTask)) return irTask(p);
    if (a === 'passo') return mostrarPasso(card, +bt.dataset.i);
    if (a === 'aceiteforma') {
      if (!fb.admin) return; // 1.12.14.011: só o ADM escolhe a forma de aceite
      const v = bt.dataset.v === 'simples' ? 'simples' : 'completo'; if (aceiteFormaDe(p) === v && p.aceiteForma) return;
      const antes = p.aceiteForma; p.aceiteForma = v;
      bt.parentElement.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-checked', String(x.dataset.v === v)));
      try { await F.updateDoc(F.doc(db, 'propostas', p.id), { aceiteForma: v }); pMsg(`Proposta nº ${p.numero}: o cliente vai fazer o ${v === 'simples' ? 'aceite simples (só o nome e a confirmação)' : 'aceite completo (dados, documento, selfie e assinatura)'}.`); }
      catch (err) { p.aceiteForma = antes; bt.parentElement.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-checked', String(x.dataset.v === aceiteFormaDe(p)))); pMsg('Não foi possível gravar a forma de aceite (' + (err.code || err.message) + ').'); }
      return;
    }
    if (a === 'duvidas') return verDuvidas(p, card);
    if (a === 'duvresp') { abrirWa(p.waCli, `Olá ${bt.dataset.nome || p.contato || ''}! Sobre a sua dúvida na proposta nº ${p.numero}:\n`); return; }
    if (a === 'irtask') return irTask(p);
    if (a === 'excluirp') return excluirProposta(p, bt);
    if (a === 'e4') return abrirPreTask(p);
    if (a === 'e4ver') return etapa4(p, card, false);
    if (a === 'e4salvar') return salvarE4(p, card, bt);
    if (a === 'e4cancelar') { card.querySelector('.e4box').hidden = true; return; }
    if (a === 'reenviar' || a === 'copiar') {
      // Proposta salva antes do A/C e do WhatsApp serem obrigatórios: o link só sai depois de completar
      // (Enviar Link da Proposta não precisa do WhatsApp: só o Enviar pelo WhatsApp)
      if (p.status !== 'aprovada' && (!String(p.contato || '').trim() || (a === 'reenviar' && dig(p.waCli).length < 12))) { pMsg(`A proposta nº ${p.numero} está sem ${!String(p.contato || '').trim() ? 'A/C (contato)' : 'WhatsApp do contato'}. Toque em "Atualizar / Refazer proposta", preencha e envie de novo.`); return; }
      const era = ehPend(p);
      if (a === 'reenviar') { abrirWa(p.waCli, textoAprov(p)); pMsg(era ? `WhatsApp aberto com o link. A proposta nº ${p.numero} passa para Aguardando aprovação.` : 'WhatsApp aberto com o link da proposta.'); }
      else { try { await navigator.clipboard.writeText(linkAprov(p.id)); pMsg('Link da proposta nº ' + p.numero + ' copiado.' + (era ? ' Ela passa para Aguardando aprovação.' : '')); } catch (_) { pMsg('Link: ' + linkAprov(p.id)); } }
      if (era) marcarEnviada(p.id).catch(err => pMsg('O link saiu, mas não consegui marcar a proposta como enviada (' + (err.code || 'erro') + ').'));
    }
    if (a === 'abrir' || a === 'refazer' || a === 'ajustar') abrirProposta(p, a);
    if (a === 'pdf' || a === 'pdfant' || a === 'pdfajant') {
      pMsg('Abrindo o PDF…');
      try {
        const snap = await F.getDoc(F.doc(db, 'propostas', a === 'pdfant' ? p.substitui : p.id, 'arquivo', a === 'pdfajant' ? 'pdfAnt' : 'pdf'));
        if (!snap.exists()) throw new Error('PDF anterior não encontrado');
        const bin = atob(snap.data().b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([u8], { type: 'application/pdf' }));
        const l = document.createElement('a'); l.href = url; l.download = p.arquivo || 'Proposta Argo.pdf'; l.target = '_blank'; l.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000); pMsg('');
      } catch (err) { pMsg('Não foi possível abrir o PDF (' + (err.code || err.message) + ').'); }
    }
    if (a === 'e2ver') {
      const box = card.querySelector('.e2dados');
      if (!box.hidden) { box.hidden = true; return; }
      box.hidden = false; box.textContent = 'Carregando…';
      try {
        const [r, an] = await Promise.all([F.getDoc(F.doc(db, 'propostas', p.id, 'etapa2', 'resposta')), F.getDocs(F.collection(db, 'propostas', p.id, 'anexos'))]);
        const d = r.exists() ? r.data() : { campos: {} };
        const linhas = Object.entries(d.campos || {}).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('');
        const arqs = an.docs.map(x => ({ id: x.id, ...x.data() })), pend = p.e2Pendentes || d.pendentes || [];
        box.innerHTML = `${pend.length ? `<p class="meta e2pend">Pendente: <b>${esc(pend.join(', '))}</b>. O cliente marcou que manda mais tarde.</p>` : ''}<div class="refwrap"><table class="refs e2resp"><tbody>${linhas || '<tr><td>Sem respostas salvas.</td></tr>'}</tbody></table></div>
          ${arqs.length ? `<div class="etit" style="margin-top:6px">Anexos</div><div class="acts">${arqs.map(x => `<button type="button" data-a="anexo" data-aid="${esc(x.id)}">⬇ ${esc(x.nome)} <span class="meta">(${esc(x.campo || '')}, ${(Number(x.tamanho || 0) / 1048576).toFixed(1)} MB)</span></button>`).join('')}</div>` : ''}
          <div class="acts" style="margin-top:6px"><button type="button" data-a="e2copiar">Copiar dados</button></div>`;
        box.dataset.texto = d.texto || '';
      } catch (err) { box.textContent = 'Não foi possível carregar (' + (err.code || err.message) + ').'; }
      return;
    }
    if (a === 'e2copiar') { try { await navigator.clipboard.writeText(card.querySelector('.e2dados').dataset.texto || ''); pMsg('Dados copiados.'); } catch (_) { pMsg('Não foi possível copiar.'); } return; }
    if (a === 'anexo') {
      const aid = e.target.closest('[data-aid]').dataset.aid; const b = e.target.closest('button'); b.disabled = true;
      try {
        const meta = (await F.getDoc(F.doc(db, 'propostas', p.id, 'anexos', aid))).data();
        const ps = await F.getDocs(F.collection(db, 'propostas', p.id, 'anexos', aid, 'partes'));
        const b64 = ps.docs.sort((x, y) => x.id.localeCompare(y.id)).map(x => x.data().d).join('');
        const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([u8], { type: meta.tipo || 'application/octet-stream' }));
        const l = document.createElement('a'); l.href = url; l.download = meta.nome || 'anexo'; l.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } catch (err) { pMsg('Não foi possível baixar o anexo (' + (err.code || err.message) + ').'); }
      finally { b.disabled = false; }
      return;
    }
    if (a === 'e2simples') {
      // Destinatário e nome: o contato informado na proposta (A/C e WhatsApp do contato do cliente)
      const wa = waNum(p.waCli), nome = String(p.contato || (p.dados && p.dados.contato) || '').trim();
      const aviso = t => { let m = bt.parentElement.querySelector('.simpmsg'); if (!m) { m = document.createElement('div'); m.className = 'meta simpmsg'; bt.parentElement.after(m); } m.textContent = t; pMsg(t); };
      if (wa.length < 12) { aviso(`A proposta nº ${p.numero} está sem o WhatsApp do contato. Toque em "Atualizar / Refazer proposta", preencha o A/C e o WhatsApp e envie de novo.`); return; }
      abrirWa(wa, msgSimplificada(p));
      pMsg(`WhatsApp aberto para ${nome || 'o contato'} · ${foneBr(wa)} (contato informado na proposta), com a solicitação simplificada.`);
      registrarEnvio(p, 'e2Envios', 'simples', wa); return;
    }
    if (a === 'e4compcopy') {
      const link = linkComplementar(p.id);
      try { await navigator.clipboard.writeText(link); pMsg('Link das informações complementares (proposta nº ' + p.numero + ') copiado. Cole no WhatsApp ou e-mail do cliente.'); }
      catch (_) { pMsg('Link das informações complementares: ' + link); }
      return;
    }
    if (a === 'e4comp') {
      // Mesmo destinatário da solicitação simplificada: o contato informado na proposta
      const wa = waNum(p.waCli), nome = String(p.contato || (p.dados && p.dados.contato) || '').trim();
      const aviso = t => { let m = bt.parentElement.parentElement.querySelector('.simpmsg'); if (!m) { m = document.createElement('div'); m.className = 'meta simpmsg'; bt.parentElement.after(m); } m.textContent = t; pMsg(t); };
      if (wa.length < 12) { aviso(`A proposta nº ${p.numero} está sem o WhatsApp do contato. Use "Copiar link das informações complementares" e envie ao cliente, ou atualize a proposta com o A/C e o WhatsApp.`); return; }
      abrirWa(wa, msgComplementar(p));
      aviso(`WhatsApp aberto para ${nome || 'o contato'} · ${foneBr(wa)} (contato informado na proposta), com o link das informações complementares.`);
      registrarEnvio(p, 'e4Envios', 'comp', wa); return;
    }
    if (a === 'e2cobrar') {
      const pend = p.e2Pendentes || []; if (!pend.length) return;
      abrirWa(p.waCli, `Olá${p.contato ? ' ' + p.contato : ''}! Recebemos os dados da proposta nº ${p.numero}. Ficou faltando enviar: ${pend.join(', ')}.\n\nQuando tiver em mãos, é só abrir o mesmo link e anexar:\n${linkEtapa2(p)}\n\n${vendAssin(perfil.nome || p.vendedor || '', p)} - Argo Sistemas`);
      pMsg('WhatsApp aberto com a cobrança do documento pendente.'); return;
    }
    if (a === 'etapa2vend') { window.open(linkEtapa2(p) + '&vend=1', '_blank'); pMsg('Formulário do Pré-Contrato aberto em outra aba para você preencher.'); return; }
    if (a === 'etapa2' || a === 'etapa2copy') {
      const link = linkEtapa2(p);
      if (a === 'etapa2copy') {
        try { await navigator.clipboard.writeText(link); pMsg('Link do Pré-Contrato (proposta nº ' + p.numero + ') copiado. Cole no WhatsApp ou e-mail do cliente.'); }
        catch (_) { pMsg('Link do Pré-Contrato: ' + link); }
        return;
      }
      abrirWa(p.waCli, msgEtapa2(p, link));
      pMsg('WhatsApp aberto com o formulário do Pré-Contrato.');
      registrarEnvio(p, 'e2Envios', 'form', waNum(p.waCli));
    }
    if (a === 'ctenviar' || a === 'ctcopy') {
      if (!p.e2Em) return;
      const janela = a === 'ctenviar' ? window.sgWa.preabrir() : null;
      bt.disabled = true;
      try {
        if (!p.ctEm || (a === 'ctenviar' && !p.ctAceitoEm)) { pMsg('Gerando o contrato…'); await gerarContrato(p); }
        const link = linkContrato(p.id);
        if (a === 'ctcopy') {
          try { await navigator.clipboard.writeText(link); pMsg('Link do contrato (proposta nº ' + p.numero + ') copiado.'); }
          catch (_) { pMsg('Link do contrato: ' + link); }
        } else { abrirWa(p.waCli, msgEtapa3(p, link), janela); pMsg(p.ctRefazer ? 'WhatsApp aberto com o link do novo aceite (completo).' : 'Contrato gerado e WhatsApp aberto com o link.'); registrarEnvio(p, 'ctEnvios', 'contrato', waNum(p.waCli)); }
      } catch (err) {
        window.sgWa.fechar(janela);
        pMsg('Não foi possível gerar o contrato: ' + (err.code || err.message) + '.');
      } finally { bt.disabled = false; }
      return;
    }
    if (a === 'ctvend') return aceiteVendedor(p);
    if (a === 'aprovei') return vincularAprovei(p);
    if (a === 'ctrefazer') return refazerAceite(p);
    if (a === 'ctrefazcanc') {
      if (!fb.admin || !p.ctRefazer) return;
      if (!confirm('Cancelar o pedido de novo aceite? O aceite simples continua valendo e o link volta a mostrar o contrato aceito.')) return;
      bt.disabled = true;
      try {
        const ant = (p.ctAceitesAnteriores || []).slice(0, -1); // o último é o aceite simples guardado no pedido (o atual)
        await F.updateDoc(F.doc(db, 'propostas', p.id), { ctRefazer: F.deleteField(), ctAceitesAnteriores: ant.length ? ant : F.deleteField() });
        pMsg('Pedido de novo aceite cancelado. O aceite simples continua valendo.');
      } catch (err) { pMsg('Não foi possível cancelar (' + (err.code || err.message) + ').'); }
      finally { bt.disabled = false; }
      return;
    }
    if (a === 'ctpdf') {
      bt.disabled = true; pMsg('Abrindo o contrato…');
      try { await contratoPdfAbrir(p); pMsg(''); } catch (err) { pMsg('Não foi possível abrir o contrato (' + (err.code || err.message) + ').'); }
      finally { bt.disabled = false; }
      return;
    }
  });

  /* ---------- Etapa 3: contrato ---------- */
  let E3PUB = null;
  const cfgE3 = () => E3 || E3PUB || window.ETAPA3_PADRAO;
  const marcaContrato = () => { const m = cfgE3().marca || null; if (m && window.contratoPdfPreparar) window.contratoPdfPreparar(m); return m; }; // marca d'água publicada em Parâmetros Contrato (1.12.84: já deixa a versão reduzida pronta)
  window.marcaContrato = marcaContrato; // usado também pelo TASK (task.js)
  const linkContrato = id => baseUrl('contrato.html') + '#' + id;
  function msgEtapa3(p, link) {
    let t = String(cfgE3().msgEnvio || window.ETAPA3_PADRAO.msgEnvio);
    if (!t.includes('{link}')) t += '\n{link}';
    // 26.12.06: proposta enviada com o contrato (sem aprovação pelo link): avisa que o link mostra antes o resumo da proposta
    if (p.envioDireto && !p.aprovadoNome) t = t.replace('{link}', '{link}\n\nAo abrir o link, você vê primeiro o resumo da proposta nº {numero} (itens e valores) e, em seguida, o contrato para o aceite.');
    const v = { contato: p.contato || '', cliente: p.cliente || '', numero: p.numero || '', link, vendedor: vendAssin(perfil.nome || p.vendedor || '', p) };
    return t.replace(/\{(contato|cliente|numero|link|vendedor)\}/g, (_, k) => v[k]).replace(/ +([,!.?])/g, '$1').replace(/ +\n/g, '\n').replace(/ - Argo(?! Sistemas)\s*$/, ' - Argo Sistemas'); // 1.12.79: assinatura Argo Sistemas (vale também para o texto já salvo nos parâmetros)
  }
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function itensTexto(rows) {
    const ls = (rows || []).filter(r => !r.oculto && !r.semContrato && String(r.desc || '').trim()).map(r => {
      const qt = qtyNum(r.qty), qi = isentosDe(r), q = qtyCobr(r), pr = num(r.price), temp = isentoTemp(r);
      // 1.12.71: no contrato vai só o valor final (com o desconto já aplicado); o desconto concedido aparece só na proposta
      const dsc = typeof descontoDe === 'function' ? descontoDe(r) : 0, tot = q === null ? 0 : q * pr - dsc, un = dsc > 0 && q > 0 ? tot / q : pr;
      let v = r.isento && !temp ? 'isento' : q === null ? brl(pr) + ' por unidade' : (q === 1 ? brl(un) : q + ' x ' + brl(un) + ' = ' + brl(tot));
      // 1.12.29: aparelhos isentos do PDV Móvel, por tempo indeterminado; q já é só o que se cobra
      if (qi && !(r.isento && !temp)) v = qt === null ? v + ', com ' + isentosTxt(r) : isentosTxt(r) + (q > 0 ? '; cobrança de ' + dec0(q) + ' x ' + brl(un) + ' = ' + brl(tot) : ', sem cobrança');
      if (temp) v += ` (isento por ${Math.round(num(r.diasIsento))} dias a contar da emissão do primeiro cupom ou nota pelo sistema; depois, ${dsc > 0 ? 'o valor acima' : 'valor integral'})`;
      return '- ' + String(r.desc).trim() + (Array.isArray(r.fil) && r.fil.length ? ' (' + r.fil.join(', ') + ')' : '') + (String(r.sub || '').trim() ? ' (' + String(r.sub).trim().replace(/\s*\n+\s*/g, '; ') + ')' : '') + ': ' + v;
    });
    return ls.length ? ls.join('\n') : '- (nenhum item)';
  }
  // 1.12.13.011: licenças "Cobrado por: Revenda" (cobRev) ficam fora do contrato. Entram no contrato só como nota, depois da lista,
  // sem valor e fora do total, para o cliente saber que não fazem parte do contrato
  function revTexto(dd) {
    const ls = (dd.lic || []).filter(r => r && r.cobRev && !r.oculto && String(r.desc || '').trim()).map(r => String(r.desc).trim() + (qtyNum(r.qty) > 1 ? ' (' + String(r.qty).trim() + ')' : ''));
    if (!ls.length) return '';
    const nm = String((dd.pagamento || {}).revNome || '').trim();
    return '\n(Não fazem parte deste contrato e não somam no total abaixo, por serem cobrados diretamente pela revenda' + (nm ? ' ' + nm : '') + ': ' + ls.join(', ') + '.)';
  }
  // Central com valores por CNPJ (1.12.10.034): entra no contrato logo depois da lista de mensalidades, com o que cada unidade paga
  // (sem os itens "Não constar em contrato") e como a mensalidade é cobrada
  function unidadesTexto(dd) {
    const c = dd && dd.central, vs = c && c.porCnpj && Array.isArray(c.valores) ? c.valores.filter(v => v && v.cod) : [];
    if (!vs.length) return '';
    const tot = (v, k) => (v.itens || []).filter(x => x.k === k && !x.semContrato).reduce((a, x) => a + num(x.total), 0);
    const ls = vs.map(v => '- ' + v.cod + ' (' + [v.tipo, v.cnpj ? 'CNPJ ' + v.cnpj : '', v.razao].filter(Boolean).join(', ') + '): licenças ' + brl(tot(v, 'lic')) + '; mensalidade ' + brl(tot(v, 'men')) + ' por mês' + (v.imp ? '; implantação ' + (v.imp.mesma ? 'na mesma viagem da ' + v.imp.mesma : v.imp.mod === 'Remota' ? 'remota, sem custo' : v.imp.mod === 'Combustível' ? 'só combustível' : brl(v.imp.valor)) : ''));
    return '\n\nValores por unidade (CNPJ), já somados nos totais:\n' + ls.join('\n') + '\nCobrança da mensalidade: ' + (c.cobranca === 'f1' ? 'tudo no CNPJ da F1, com a mensalidade total da Central.' : 'um boleto e uma nota fiscal por CNPJ, cada um com a mensalidade da sua unidade.');
  }
  // Endereço da sede pelo CNPJ (1.12.16). Antes era só a BrasilAPI, sem limite de tempo: quando ela demorava,
  // a tela ficava minutos em "Gerando o contrato…". Agora consulta BrasilAPI, CNPJ.ws e minhareceita ao mesmo tempo,
  // usa a primeira que responder, desiste em 7 s (o contrato sai com a cidade da proposta) e guarda o resultado no aparelho.
  const SEDE = {};
  function sedeCnpj(d) {
    const k = 'sg-sede-' + d;
    try { const c = JSON.parse(localStorage.getItem(k) || 'null'); if (c && c.log) return Promise.resolve(c); } catch (_) {}
    if (SEDE[d]) return SEDE[d];
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const js = u => fetch(u, ctl ? { signal: ctl.signal } : {}).then(x => { if (!x.ok) throw 0; return x.json(); });
    const cep = v => v ? String(v).replace(/\D/g, '').padStart(8, '0').replace(/^(\d{5})(\d{3})$/, '$1-$2') : '';
    const rf = j => { if (!j || !j.logradouro) throw 0; return { log: [j.descricao_tipo_de_logradouro, j.logradouro].filter(Boolean).join(' '), num: j.numero, comp: j.complemento, bai: j.bairro, cid: j.municipio, uf: j.uf, cep: cep(j.cep) }; };
    const ws = j => { const e = (j && j.estabelecimento) || {}; if (!e.logradouro) throw 0; return { log: [e.tipo_logradouro, e.logradouro].filter(Boolean).join(' '), num: e.numero, comp: e.complemento, bai: e.bairro, cid: e.cidade && e.cidade.nome, uf: e.estado && e.estado.sigla, cep: cep(e.cep) }; };
    const limite = new Promise(r => setTimeout(() => r(null), 7000));
    SEDE[d] = Promise.race([Promise.any([js('https://brasilapi.com.br/api/cnpj/v1/' + d).then(rf), js('https://publica.cnpj.ws/cnpj/' + d).then(ws), js('https://minhareceita.org/' + d).then(rf)]).catch(() => null), limite])
      .then(r => {
        if (ctl) try { ctl.abort(); } catch (_) {}
        if (!r) { delete SEDE[d]; return null; }
        Object.keys(r).forEach(x => { r[x] = String(r[x] == null ? '' : r[x]).replace(/\s+/g, ' ').trim(); });
        try { localStorage.setItem(k, JSON.stringify(r)); } catch (_) {}
        return r;
      });
    return SEDE[d];
  }
  window.sedeCnpj = sedeCnpj;
  // Dados disponíveis como marcadores: proposta + Pré-Contrato + dados da Argo.
  async function valoresContrato(p) {
    const cfg2 = E2 || E2PUB || window.ETAPA2_PADRAO;
    const campos = (cfg2.secoes || []).flatMap(s => s.campos || []);
    const r = await prazoCt(F.getDoc(F.doc(db, 'propostas', p.id, 'etapa2', 'resposta')), 20000, 'ler o Pré-Contrato');
    const d = r.exists() ? r.data() : {};
    const V = {};
    if (d.valores) Object.assign(V, d.valores);
    else Object.entries(d.campos || {}).forEach(([lab, v]) => { const c = campos.find(x => x.label === lab); if (c) V[c.k] = v; });
    campos.forEach(c => { if (c.tipo === 'data' && /^\d{4}-\d{2}-\d{2}$/.test(V[c.k] || '')) V[c.k] = fmtD(V[c.k]); });
    if (V.uf) V.uf = String(V.uf).toUpperCase();
    const ar = cfgE3().argo || {}, t = new Date(), sc = splitCidade(p.cidade);
    // Sede: campos do Pré-Contrato; se o formulário não pede endereço, busca pelo CNPJ (Receita, via BrasilAPI).
    const E = { log: V.logradouro, num: V.numero, comp: V.complemento, bai: V.bairro, cid: V.cidade, uf: V.uf, cep: V.cep };
    const cnpjD = dig(V.cnpj || p.cnpj);
    if (!E.log && cnpjD.length === 14) { const sd = await sedeCnpj(cnpjD); if (sd) Object.assign(E, sd); }
    const cid = E.cid ? E.cid + (E.uf ? '/' + String(E.uf).toUpperCase() : '') : (sc.cidade + (sc.uf ? '/' + sc.uf : ''));
    const end = [[E.log, E.num].filter(Boolean).join(', nº ') + (E.comp ? ' - ' + E.comp : ''), E.bai ? 'bairro ' + E.bai : '', cid, E.cep ? 'CEP ' + E.cep : ''].filter(Boolean).join(', ');
    // Responsável legal: RG e endereço pelos campos da seção do responsável (achados pelo nome do campo).
    const secR = (cfg2.secoes || []).find(s => /respons/i.test(s.titulo || '') || s.id === 'responsavel') || { campos: [] };
    const porNome = re => { const c = (secR.campos || []).find(x => re.test(String(x.label || '').trim())); return c ? String(V[c.k] || '').trim() : ''; };
    const rgC = campos.find(c => c.tipo === 'rg');
    const rCid = porNome(/^cidade/i), rUf = porNome(/^(estado|uf)/i);
    const endResp = [[porNome(/^endere/i), porNome(/^n[uú]mero/i)].filter(Boolean).join(', nº ') + (porNome(/^complemento/i) ? ' - ' + porNome(/^complemento/i) : ''),
      porNome(/^bairro/i) ? 'bairro ' + porNome(/^bairro/i) : '', rCid ? rCid + (rUf ? '/' + rUf.toUpperCase() : '') : ''].filter(Boolean).join(', ');
    const dd = p.dados || {};
    // 1.12.12.004: forma de pagamento da proposta (pagamento.js). Sem ela (propostas antigas) sai boleto em parcela única
    const totLicCt = (dd.lic || []).some(r => r.semContrato) ? sumRows(dd.lic.filter(r => !r.semContrato)) : p.totLic;
    const PG = window.sgPagamento, chavePix = String(ar.pix || ar.cnpj || '').trim();
    return {
      ...V,
      razao: V.razao || p.cliente || '', cnpj: V.cnpj || p.cnpj || '', cliente: p.cliente || '', contato: p.contato || '',
      numero: p.numero || '', vendedor: p.vendedor || '', endereco_cliente: end, cidade_cliente: cid,
      rg_responsavel: rgC ? (V[rgC.k] || '') : '', endereco_responsavel: endResp,
      email_responsavel: porNome(/e-?mail/i), fone_responsavel: porNome(/telefone|celular|whats/i),
      data: fmtD(hojeIso()), data_extenso: `${t.getDate()} de ${MESES[t.getMonth()]} de ${t.getFullYear()}`,
      data_proposta: fmtD(p.data), aprovado_por: p.aprovadoNome || '', aprovado_cargo: p.aprovadoCargo || '',
      // Itens marcados "Não constar em contrato" ficam fora da lista e do total do contrato
      total_licencas: brl((dd.lic || []).some(r => r.semContrato) ? sumRows(dd.lic.filter(r => !r.semContrato)) : p.totLic), total_mensalidade: brl((dd.men || []).some(r => r.semContrato) ? sumRows(dd.men.filter(r => !r.semContrato)) : p.totMen), total_deslocamento: brl(p.totDes),
      itens_licencas: itensTexto(dd.lic) + revTexto(dd), itens_mensalidades: itensTexto(dd.men) + unidadesTexto(dd),
      pagamento_licencas: PG ? PG.contratoLic(dd.pagamento, totLicCt, chavePix) : 'boleto bancário emitido pela CONTRATADA',
      pagamento_implantacao: PG ? PG.contratoImp(dd.pagamento, chavePix) : 'boleto bancário emitido pela CONTRATADA, à vista',
      __socios: [...(d.socios || []), ...(d.sociosCnpj || [])],
      // contrato social enviado no Pré-Contrato: a página de aceite mostra a miniatura em vez de pedir de novo
      __csAnexo: (d.anexos || []).find(x => /contrato social/i.test(x.campo || '')) || null,
      argo_razao: ar.razao || '', argo_cnpj: ar.cnpj || '', argo_endereco: ar.endereco || '', argo_representante: ar.representante || '', argo_foro: ar.foro || '', argo_pix: chavePix
    };
  }
  // Sem a data desejada (o cliente não informa mais), a frase do contrato fala em data combinada entre as partes
  const semDataImpl = (modelo, V) => V.dataImpl ? String(modelo || '') : String(modelo || '').replace(/na data prevista de \{dataImpl\}/gi, 'em data a ser combinada entre as partes').replace(/\{dataImpl\}/g, 'a combinar');
  const preencherModelo = (modelo, V) => semDataImpl(window.sgPagamento ? window.sgPagamento.adaptarModelo(modelo) : modelo, V).replace(/\{([A-Za-z0-9_]+)\}/g, (_, k) => V[k] == null ? '' : String(V[k]));
  // Aceite do contrato: nome, CPF e cargo já lançados (responsável legal do Pré-Contrato ou quem aprovou a proposta) vêm como sugestão na página do cliente
  function sugestaoAceite(p, V) {
    const nz = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
    const nome = String(V.respNome || p.aprovadoNome || '').trim();
    const mesmo = n => n && nz(n) === nz(nome);
    const socio = (V.__socios || []).find(x => mesmo(x.nome));
    const cargo = String(V.respCargo || (mesmo(p.aprovadoNome) ? p.aprovadoCargo : '') || (socio ? (socio.administrador ? 'Sócio administrador' : 'Sócio') : '') || '').trim();
    const cpf = V.respNome ? String(V.respCpf || '').trim() : '';
    // e-mail e telefone do responsável (campos da seção do responsável), para a Identificação do aceite
    const email = V.respNome ? String(V.email_responsavel || '').trim() : '';
    const fone = V.respNome ? String(V.fone_responsavel || '').trim() : '';
    return { nome, cpf, cargo, email, fone };
  }
  // Nada no Gerar contrato fica esperando para sempre (1.12.16): passou do prazo, mostra o erro e o botão volta
  const prazoCt = (pr, ms, oque) => Promise.race([pr, new Promise((_, rej) => setTimeout(() => rej(new Error('demorou demais para ' + oque + '. Verifique a internet e tente de novo')), ms))]);
  /* 1.12.07.017: no aceite simples (definido no Pré-Contrato) o próprio vendedor registra o aceite e segue para o Pré TASK,
     sem esperar o cliente abrir o link. Grava os mesmos campos do aceite do cliente (ctAceitoNome/Cpf/Cargo/Em) e um ctAceite
     com simples:true, caminho 'vendedor' e porVendedor (quem aceitou), então funil, Pré TASK e TASK andam como no aceite do cliente.
     No aceite completo o botão não aparece. */
  let ctvP = null, ctvOcupado = false;
  function aceiteVendedor(p) {
    if (!fb.admin || !p.e2Em || p.ctAceitoEm || aceiteFormaDe(p) !== 'simples') return; // 1.12.14.011: só ADM
    ctvP = p; const nome = perfil.nome || p.vendedor || perfil.email || '';
    $('ctvResumo').innerHTML = `<b>Proposta nº ${esc(p.numero)}</b> · ${esc(p.cliente || '')}${p.ctEm ? '' : '<br><small>O contrato ainda não foi gerado: ele é gerado agora, junto com o aceite.</small>'}`;
    $('ctvQuem').textContent = nome;
    $('ctvResp').value = String(p.contato || '').trim();
    $('ctvCiente').checked = false; $('ctvOk').disabled = true; $('ctvMsg').textContent = ''; $('ctvMsg').classList.remove('erro');
    $('ctvDlg').showModal();
  }
  const ctvFechar = () => { if (!ctvOcupado) $('ctvDlg').close(); };
  $('ctvFecharX').addEventListener('click', ctvFechar);
  $('ctvCancelar').addEventListener('click', ctvFechar);
  $('ctvDlg').addEventListener('cancel', e => { if (ctvOcupado) e.preventDefault(); });
  $('ctvCiente').addEventListener('change', () => { $('ctvOk').disabled = ctvOcupado || !$('ctvCiente').checked; });
  $('ctvOk').addEventListener('click', async () => {
    const p = ctvP; if (!p || !$('ctvCiente').checked || ctvOcupado) return;
    const m = $('ctvMsg'), b = $('ctvOk'); ctvOcupado = true; b.disabled = true; $('ctvCancelar').disabled = true; m.classList.remove('erro');
    try {
      if (!p.ctEm) { m.textContent = 'Gerando o contrato…'; await gerarContrato(p); }
      m.textContent = 'Registrando o aceite…';
      const d = (await F.getDoc(F.doc(db, 'propostas', p.id, 'arquivo', 'contrato'))).data() || {};
      let hashCt = ''; try { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(d.texto || ''))); hashCt = [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join(''); } catch (_) {}
      const nome = perfil.nome || p.vendedor || perfil.email || 'Vendedor', resp = $('ctvResp').value.replace(/\s+/g, ' ').trim();
      const reg = { v: 2, simples: true, caminho: 'vendedor', proposta: p.id, numero: p.numero || '', contrato: d.titulo || '', contratoSha256: hashCt,
        contratante: { nome: p.cliente || '', doc: p.cnpj || '' }, porVendedor: { uid: perfil.uid || '', nome, email: perfil.email || '' }, responsavelCliente: resp,
        declaracao: 'O vendedor registrou o aceite simples do contrato em nome do cliente, confirmando que o cliente leu e concordou com o contrato.',
        documento: null, contratoSocial: null, selfie: null, assinatura: '', ip: '', local: '', geo: null,
        emCliente: new Date().toISOString(), fuso: Intl.DateTimeFormat().resolvedOptions().timeZone || '', navegador: navigator.userAgent.slice(0, 300) };
      await F.updateDoc(F.doc(db, 'propostas', p.id), { ctAceitoNome: nome, ctAceitoCpf: '', ctAceitoCargo: 'Vendedor', ctAceitoEm: F.serverTimestamp(), ctAceite: reg });
      // Pré TASK já salvo: o card nasce no TASK agora (quem pode mexer no TASK), sem esperar alguém abrir o quadro
      let noTaskJa = false;
      if (p.e4Em && (fb.admin || fb.temTask) && window.TK_criarDaProposta) { try { noTaskJa = !!(await window.TK_criarDaProposta(p.id)); } catch (e) { console.warn('aceite pelo vendedor: card do TASK', e); } }
      ctvOcupado = false; $('ctvCancelar').disabled = false; $('ctvDlg').close();
      pMsg(`Contrato da proposta nº ${p.numero} aceito por você (aceite simples). ` + (p.e4Em ? (noTaskJa ? 'O card foi criado no quadro do TASK.' : 'O card entra no TASK com o Pré TASK já salvo.') : 'Próximo passo: preencher o Pré TASK.'));
    } catch (err) {
      ctvOcupado = false; $('ctvCancelar').disabled = false; b.disabled = !$('ctvCiente').checked;
      m.classList.add('erro'); m.textContent = 'Não foi possível registrar o aceite (' + (err.code || err.message || 'erro') + '). Tente de novo.';
    }
  });
  /* 1.12.29: Vincular contrato da Aprovei, o sistema antigo (só ADM; regras em aprovei.js). Escolhe um contrato importado
     (procura pelo CNPJ da proposta; busca por nome, CNPJ ou número) ou, se ele não veio na importação, anexa o PDF.
     Depois de vincular dá para corrigir; o registro anterior fica em ctAceitesAnteriores. */
  let apvP = null, apvOcupado = false, apvSel = '', apvPdf = false;
  const apvHoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const apvData = p => { const d = p.ctAceitoEm && p.ctAceitoEm.toDate ? p.ctAceitoEm.toDate() : null; return d ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d) : ''; };
  const apvNz = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // o contrato já vinculado a esta proposta está como substituído e não vem em propsTodas: é lido ao abrir (apvAtual)
  let apvAtual = null;
  const apvTodos = () => [...(apvAtual ? [apvAtual] : []), ...propsTodas.filter(x => x.legado && x.ctAceitoEm && !x.excluida && !x.removido && (!apvAtual || x.id !== apvAtual.id))];
  function apvLista() {
    const p = apvP, q = apvNz($('apvBusca').value.trim()), qd = dig(q), c = dig(p.cnpj), todos = apvTodos();
    const mesmo = x => c.length === 14 && dig(x.cnpj) === c, rede = x => c.length === 14 && dig(x.cnpj).slice(0, 8) === c.slice(0, 8);
    let l = q ? todos.filter(x => apvNz([x.cliente, x.fantasia, x.numero, x.legadoTitulo, x.cidade].join(' ')).includes(q) || (qd.length >= 4 && dig(x.cnpj).includes(qd)))
      : todos.filter(x => rede(x) || x.id === apvSel);
    l.sort((x, y) => mesmo(y) - mesmo(x) || rede(y) - rede(x) || (y.ctAceitoEm.seconds || 0) - (x.ctAceitoEm.seconds || 0));
    const n = l.length; l = l.slice(0, 30);
    $('apvDica').textContent = n ? (q ? `${n} contrato${n > 1 ? 's' : ''} encontrado${n > 1 ? 's' : ''}${n > 30 ? ' (mostrando 30, detalhe mais a busca)' : ''}.` : l.some(mesmo) ? 'Encontrado pelo CNPJ da proposta.' : 'Da mesma rede (mesma raiz de CNPJ). Confira a filial.')
      : q ? 'Nenhum contrato encontrado. Tente outro nome, CNPJ ou número.' : 'Nenhum contrato do sistema antigo com este CNPJ. Busque pelo nome ou número, ou anexe o PDF.';
    $('apvRes').innerHTML = l.map(x => `<label class="apvit"><input type="radio" name="apvCt" value="${esc(x.id)}"${x.id === apvSel ? ' checked' : ''}><span><b>${esc(x.cliente || '(sem nome)')}</b><small>Nº ${esc(x.numero || '')} · ${esc(x.cnpj || 'sem CNPJ')}${x.cidade ? ' · ' + esc(x.cidade) : ''}</small><small>Assinado em ${esc(window.sgAprovei.dataBr(apvData(x)))} · mensalidade ${brl(x.totMen)} · ${x.legadoPdf ? 'com PDF' : 'sem PDF'}</small></span></label>`).join('');
  }
  function apvEstado() {
    const p = apvP, x = apvPdf ? null : apvTodos().find(o => o.id === apvSel), av = [];
    $('apvBloLista').hidden = apvPdf; $('apvBloPdf').hidden = !apvPdf && !(x && !x.legadoPdf); $('apvBloDados').hidden = !apvPdf;
    $('apvTroca').textContent = apvPdf ? 'Voltar para a lista do sistema antigo' : 'Não achou? Anexar o PDF do contrato';
    $('apvArqRot').innerHTML = apvPdf ? 'PDF do contrato assinado' : 'PDF do contrato assinado <i>(opcional: este contrato está sem PDF)</i>';
    if (x) {
      if (dig(x.cnpj) !== dig(p.cnpj)) av.push('O CNPJ deste contrato é diferente do CNPJ da proposta.');
      if (Math.abs((Number(x.totMen) || 0) - (Number(p.totMen) || 0)) > 0.009) av.push(`Mensalidade no contrato antigo: ${brl(x.totMen)}. Na proposta: ${brl(p.totMen)}. No Shotgun passa a valer a da proposta.`);
    }
    $('apvAlerta').hidden = !av.length; $('apvAlerta').innerHTML = av.map(esc).join('<br>');
    $('apvConta').textContent = apvPdf ? 'Entra em Liberações como contrato novo, como qualquer contrato aceito.' : 'O contrato antigo sai das listas e esta proposta fica no lugar dele, para não contar duas vezes. No repasse e na meta ele segue como carteira, sem gerar aumento.';
    $('apvOk').disabled = apvOcupado || !$('apvCiente').checked || (!apvPdf && !x);
    // o contrato já guardado (do sistema antigo ou anexado antes) abre pelo botão; o PDF escolhido agora abre sozinho
    $('apvVerBt').hidden = !$('apvVer').hidden || apvEscolhido() || !apvGuardado(x);
  }
  // Visualizador e leitura do PDF (1.12.29): mostra o contrato na janela e sugere a data e quem assinou.
  // Nunca troca o que a pessoa digitou: se o campo já tem outro valor, oferece a data do PDF num botão.
  let apvVez = 0, apvAuto = { data: '', nome: '' }, apvCS = null;
  const apvEscolhido = () => !$('apvBloPdf').hidden && $('apvArq').files.length > 0;
  const apvGuardado = x => { const a = aprovei(apvP); if (x) return x.legadoPdf ? () => window.sgAprovei.lerLegado(F, db, x) : a && a.arquivo && a.legado && a.legado.id === x.id ? async () => (await window.sgAprovei.ler(F, db, apvP.id, apvP)).blob : null;
    return apvPdf && a && !a.legado && a.arquivo ? async () => (await window.sgAprovei.ler(F, db, apvP.id, apvP)).blob : null; };
  const apvLeitor = () => window.ContratoSocial ? Promise.resolve(window.ContratoSocial) : (apvCS = apvCS || new Promise((ok, err) => { const s = document.createElement('script'); s.src = 'contrato-social.js'; s.onload = () => ok(window.ContratoSocial); s.onerror = () => { apvCS = null; s.remove(); err(new Error('leitor de PDF')); }; document.head.appendChild(s); }));
  function apvFechaVer() {
    apvVez++; $('apvVer').hidden = true; $('apvPags').innerHTML = ''; $('apvDlg').classList.remove('comver'); $('apvLeu').hidden = true; $('apvLeu').innerHTML = ''; $('apvNomes').innerHTML = '';
    for (const [k, id] of [['data', 'apvData'], ['nome', 'apvNome']]) { if (apvAuto[k] && $(id).value === apvAuto[k]) $(id).value = ''; apvAuto[k] = ''; } // o que veio do PDF anterior sai junto
  }
  async function apvMostrar(blob, vez) {
    const box = $('apvPags'), tx = $('apvVerTx'); $('apvVer').hidden = false; $('apvDlg').classList.add('comver'); $('apvVerBt').hidden = true;
    box.classList.remove('zoom'); box.innerHTML = ''; box.scrollTop = 0; $('apvZoom').hidden = true; $('apvZoom').textContent = 'Ampliar'; $('apvZoom').setAttribute('aria-pressed', 'false'); tx.textContent = 'Abrindo o contrato…';
    try {
      const arq = typeof blob === 'function' ? await blob() : blob; if (vez !== apvVez) return;
      await (await apvLeitor()).paginas(arq, 1200, (src, i, n) => {
        if (vez !== apvVez) return false;
        const im = document.createElement('img'); im.src = src; im.alt = `Página ${i} de ${n}`; im.dataset.pag = i; box.appendChild(im);
        tx.textContent = i < n ? `Abrindo a página ${i + 1} de ${n}…` : `Contrato · ${n} página${n > 1 ? 's' : ''}`; $('apvZoom').hidden = false;
      });
    } catch (e) { if (vez === apvVez) { console.warn('contrato da Aprovei: visualizador', e); tx.textContent = box.children.length ? 'Não foi possível abrir todas as páginas.' : 'Não foi possível mostrar este contrato na tela.'; } }
  }
  function apvPoe(k, id, v) { // preenche só campo vazio (ou que veio do PDF)
    const el = $(id); if (!v || (el.value && el.value !== apvAuto[k])) return el.value === v; el.value = v; apvAuto[k] = v; $('apvCiente').checked = false; apvEstado(); return true;
  }
  async function apvLer(file, vez) {
    const el = $('apvLeu'), A = window.sgAprovei, br = A.dataBr, vivo = () => vez === apvVez && !apvOcupado;
    const mostra = (h, duvida) => { el.hidden = !h.length; el.classList.toggle('duvida', !!duvida); el.innerHTML = h.map(x => `<p>${x}</p>`).join(''); };
    mostra(['Lendo a data da assinatura no PDF…']);
    let r, pags = [], ocr = false;
    try {
      const cs = await apvLeitor(), op = { hoje: apvHoje(), selo: A.seloPdf(await file.arrayBuffer()) };
      pags = await cs.textoPaginas(file); r = A.lerAssinatura(pags, op);
      // sem data de assinatura no texto: tenta as últimas páginas escaneadas (as assinaturas costumam ficar no fim)
      const esc3 = pags.map((t, i) => t.replace(/[^A-Za-zÀ-ú]/g, '').length < 60 ? i + 1 : 0).filter(Boolean).slice(-3);
      if (r.de !== 'texto' && esc3.length && vivo()) {
        mostra(['As páginas são escaneadas. Lendo a imagem, pode levar um minuto…']);
        try { const ts = await cs.ocrPaginas(file, esc3); esc3.forEach((n, i) => { pags[n - 1] = ts[i]; }); const r2 = A.lerAssinatura(pags, op); if (r2.data) { r = r2; ocr = true; } } catch (e) { console.warn('contrato da Aprovei: OCR', e); }
      }
    } catch (e) { console.warn('contrato da Aprovei: leitura', e); if (vivo()) mostra(['Não foi possível ler este PDF. Preencha a data da assinatura olhando o contrato.'], true); return; }
    if (!vivo()) return;
    const h = [], certa = r.certa && !ocr, onde = r.pagina ? `<button type="button" data-apvpag="${r.pagina}">página ${r.pagina}</button>` : '';
    if (!r.data) h.push('Não achei a data da assinatura no PDF. Preencha olhando o contrato.');
    else {
      const posta = apvPoe('data', 'apvData', r.data), de = r.trecho ? `, ${onde}: <q>${esc(r.trecho)}</q>` : '';
      h.push(!posta ? `O PDF indica outra data, <b>${br(r.data)}</b>${de}. <button type="button" data-apvusar="${r.data}">Usar esta data</button>`
        : certa ? `Data lida do PDF${de}`
        : r.datas.length > 1 ? `<b>Confira a data.</b> O PDF tem mais de uma data de assinatura (${r.datas.map(br).join(', ')}). Usei a última${de}`
        : r.de === 'selo' ? '<b>Confira a data.</b> Ela veio da assinatura digital do arquivo, não do texto do contrato.'
        : r.de === 'fecho' ? `<b>Confira a data.</b> Não achei a data da assinatura, só a data no fim do contrato${de}`
        : `<b>Confira a data.</b> Ela foi lida da imagem do contrato${de}`);
    }
    if (r.nomes.length === 1) apvPoe('nome', 'apvNome', r.nomes[0]);
    else if (r.nomes.length > 1) { $('apvNomes').innerHTML = r.nomes.map(n => `<option value="${esc(n)}">`).join(''); h.push(`O PDF tem ${r.nomes.length} assinaturas. Quem assinou pelo cliente? ${r.nomes.slice(0, 6).map(n => `<button type="button" data-apvnome="${esc(n)}">${esc(n)}</button>`).join(', ')}`); }
    // o mesmo contrato já veio na importação: vincular pela lista evita contar duas vezes
    const id8 = String(r.id || '').slice(0, 8).toLowerCase(), leg = id8 && apvTodos().find(x => x.legadoPdf && (String(x.legadoPdf.legadoId || '').toLowerCase() === r.id.toLowerCase() || String(x.legadoPdf.nome || '').toLowerCase().endsWith('_' + id8 + '.pdf')));
    if (leg) h.unshift(`<b>Este contrato já está na lista do sistema antigo</b> (nº ${esc(leg.numero || '')}). Vincule por lá, para ele não contar como contrato novo. <button type="button" data-apvleg="${esc(leg.id)}">Usar o da lista</button>`);
    const c = dig(apvP.cnpj), semCnpj = c.length === 14 && pags.join('').replace(/[^A-Za-zÀ-ú]/g, '').length > 400 && !dig(pags.join(' ').replace(/(\d)[\s./-]+(?=\d)/g, '$1')).includes(c);
    if (semCnpj) h.push('<b>Não achei o CNPJ desta proposta no PDF.</b> Confira se é o contrato certo.');
    mostra(h, !certa || semCnpj || leg);
  }
  async function vincularAprovei(p) {
    const a = aprovei(p);
    if (!fb.admin || !window.sgAprovei || p.status !== 'aprovada' || (p.ctAceitoEm && !a)) return;
    apvP = p; apvAtual = null; apvSel = a && a.legado ? a.legado.id : ''; apvPdf = !!(a && !a.legado);
    if (apvSel) { try { const s = await F.getDoc(F.doc(db, 'propostas', apvSel)); if (s.exists()) apvAtual = { id: s.id, ...s.data() }; } catch (_) {} if (!apvAtual) apvSel = ''; }
    $('apvTit').textContent = a ? 'Corrigir o contrato da Aprovei' : 'Vincular contrato da Aprovei';
    $('apvResumo').innerHTML = `<b>Proposta nº ${esc(p.numero)}</b> · ${esc(p.cliente || '')}${p.cnpj ? '<br><small>CNPJ ' + esc(p.cnpj) + '</small>' : ''}`;
    $('apvBusca').value = ''; $('apvArq').value = ''; apvFechaVer();
    $('apvArqAtual').textContent = a && a.arquivo ? `Guardado: ${a.arquivo.nome}. Escolha outro só se quiser trocar.` : 'Até 10 MB. É guardado como veio da Aprovei.';
    $('apvNome').value = a && !a.legado ? p.ctAceitoNome || '' : ''; $('apvData').max = apvHoje(); $('apvData').value = a && !a.legado ? a.assinadoEm || '' : '';
    $('apvOk').textContent = a ? 'Salvar correção' : 'Vincular contrato'; $('apvCiente').checked = false; $('apvMsg').textContent = ''; $('apvMsg').classList.remove('erro');
    if (!apvSel) { const c = dig(p.cnpj), iguais = c.length === 14 ? apvTodos().filter(x => dig(x.cnpj) === c) : []; if (iguais.length === 1) apvSel = iguais[0].id; } // um só com o CNPJ: já vem marcado
    apvLista(); apvEstado(); $('apvDlg').showModal();
  }
  const apvFechar = () => { if (!apvOcupado) $('apvDlg').close(); };
  $('apvDlg').addEventListener('close', () => { apvVez++; $('apvPags').innerHTML = ''; }); // para a leitura e solta as páginas da memória
  function apvArquivo() { // o PDF escolhido em "anexar"
    apvFechaVer(); $('apvCiente').checked = false; const f = apvEscolhido() ? $('apvArq').files[0] : null, m = $('apvMsg'); m.textContent = ''; m.classList.remove('erro');
    if (f && f.size > window.sgAprovei.MAX) { m.classList.add('erro'); m.textContent = 'Este PDF passa de 10 MB. Escolha um arquivo menor.'; }
    else if (f) { const vez = apvVez; apvMostrar(f, vez); if (apvPdf) apvLer(f, vez); } // no contrato do sistema antigo a data já é conhecida
    apvEstado();
  }
  $('apvArq').addEventListener('change', apvArquivo);
  $('apvVerBt').addEventListener('click', () => { const g = apvGuardado(apvPdf ? null : apvTodos().find(o => o.id === apvSel)); if (g) apvMostrar(g, ++apvVez); });
  $('apvZoom').addEventListener('click', () => { const bx = $('apvPags'), y = bx.scrollTop / bx.scrollHeight, z = bx.classList.toggle('zoom'); bx.scrollTop = y * bx.scrollHeight; /* fica no mesmo trecho */ $('apvZoom').textContent = z ? 'Reduzir' : 'Ampliar'; $('apvZoom').setAttribute('aria-pressed', String(z)); });
  $('apvLeu').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || apvOcupado) return;
    if (b.dataset.apvpag) { const im = $('apvPags').querySelector(`[data-pag="${b.dataset.apvpag}"]`); if (im) { $('apvVer').scrollIntoView({ block: 'nearest' }); $('apvPags').scrollTop = im.offsetTop - $('apvPags').offsetTop; } }
    if (b.dataset.apvusar) { $('apvData').value = apvAuto.data = b.dataset.apvusar; $('apvCiente').checked = false; apvEstado(); }
    if (b.dataset.apvleg) { apvSel = b.dataset.apvleg; $('apvBusca').value = ''; $('apvTroca').click(); apvLista(); apvEstado(); }
    if (b.dataset.apvnome) { $('apvNome').value = apvAuto.nome = b.dataset.apvnome; }
  });
  $('apvFecharX').addEventListener('click', apvFechar);
  $('apvCancelar').addEventListener('click', apvFechar);
  $('apvDlg').addEventListener('cancel', e => { if (apvOcupado) e.preventDefault(); });
  $('apvCiente').addEventListener('change', apvEstado);
  $('apvBusca').addEventListener('input', apvLista);
  $('apvRes').addEventListener('change', e => { if (e.target.name !== 'apvCt') return; apvSel = e.target.value; $('apvArq').value = ''; apvFechaVer(); $('apvCiente').checked = false; apvEstado(); });
  $('apvTroca').addEventListener('click', () => { if (apvOcupado) return; apvPdf = !apvPdf; apvEstado(); apvArquivo(); });
  $('apvOk').addEventListener('click', async () => {
    const p = apvP; if (!p || apvOcupado || !$('apvCiente').checked) return;
    const m = $('apvMsg'), b = $('apvOk'), ant = aprovei(p), x = apvPdf ? null : apvTodos().find(o => o.id === apvSel), arq = $('apvBloPdf').hidden ? null : $('apvArq').files[0] || null;
    const erro = (t, el) => { m.classList.add('erro'); m.textContent = t; if (el) $(el).focus(); };
    const nome = x ? '' : $('apvNome').value.replace(/\s+/g, ' ').trim(), data = x ? apvData(x) : $('apvData').value;
    const guardado = ant && ant.arquivo && (x ? ant.legado && ant.legado.id === x.id : !ant.legado) ? ant.arquivo : null;
    if (!apvPdf && !x) return erro('Escolha o contrato na lista ou anexe o PDF.');
    if (!x && !arq && !guardado) return erro('Escolha o PDF do contrato assinado.', 'apvArq');
    if (!x && (!data || data > apvHoje())) return erro(data ? 'A data da assinatura não pode ser no futuro.' : 'Informe a data da assinatura.', 'apvData');
    apvOcupado = true; b.disabled = true; $('apvCancelar').disabled = true; m.classList.remove('erro'); m.textContent = 'Vinculando o contrato…';
    try {
      const doc = i => F.doc(db, 'propostas', i), agora = (await F.getDoc(doc(p.id))).data() || {};
      if (agora.status !== 'aprovada') throw new Error('a proposta não está mais aprovada');
      if (agora.ctAceitoEm && !aprovei(agora)) throw new Error('o cliente já aceitou o contrato pelo Shotgun');
      const leg0 = agora.ctAceite && agora.ctAceite.externo === 'aprovei' && agora.ctAceite.legado ? agora.ctAceite.legado.id : '';
      if (x) {
        const L = (await F.getDoc(doc(x.id))).data();
        if (!L || (L.status === 'substituida' && L.vinculadaA !== p.id)) throw new Error('este contrato já foi vinculado a outra proposta');
        // proposta que já virou contrato novo em Liberações (PDF anexado antes): os dois contariam
        const ls = await F.getDocs(F.query(F.collection(db, 'liberacoes'), F.where('proposta', '==', p.id)));
        if (ls.docs.some(d => d.data().st !== 'can')) throw new Error('esta proposta já tem itens em Liberações. Cancele esses itens lá antes de trocar para um contrato do sistema antigo');
      }
      const arquivo = arq ? await window.sgAprovei.gravar(F, db, p.id, arq, (i, n) => { m.textContent = n > 1 ? `Enviando o PDF, parte ${i} de ${n}…` : 'Enviando o PDF…'; }) : guardado;
      const quem = { uid: perfil.uid || '', nome: perfil.nome || perfil.email || 'ADM' };
      const reg = { v: 2, externo: 'aprovei', caminho: 'aprovei', proposta: p.id, numero: p.numero || '', contratante: { nome: p.cliente || '', doc: p.cnpj || '' }, assinadoEm: data,
        legado: x ? { id: x.id, numero: x.numero || '', titulo: x.legadoTitulo || '', partes: Number(x.legadoPdf && x.legadoPdf.partes) || 0, mensal: Number(x.totMen) || 0 } : null,
        arquivo, porAdm: quem, vinculadoEm: new Date().toISOString() };
      const up = { ctAceitoNome: nome, ctAceitoCpf: '', ctAceitoCargo: '', ctAceite: reg };
      if (x) up.ctAceitoEm = x.ctAceitoEm; // a mesma data do contrato antigo: continua no mês em que foi assinado
      else if (!ant || ant.legado || ant.assinadoEm !== data) up.ctAceitoEm = data === apvHoje() ? F.serverTimestamp() : F.Timestamp.fromDate(new Date(data + 'T12:00:00'));
      if (ant) up.ctAceitesAnteriores = F.arrayUnion({ nome: agora.ctAceitoNome || '', em: agora.ctAceitoEm || null, aceite: agora.ctAceite || null, corrigidoPor: quem.nome, corrigidoEm: reg.vinculadoEm });
      m.textContent = 'Registrando…';
      const lote = F.writeBatch(db); lote.update(doc(p.id), up); // tudo junto: nunca fica contando os dois, nem nenhum
      if (x) lote.update(doc(x.id), { status: 'substituida', substituidaPor: p.id, substituidaEm: F.serverTimestamp(), vinculadaA: p.id });
      if (leg0 && (!x || leg0 !== x.id)) lote.update(doc(leg0), { status: 'aprovada', substituidaPor: F.deleteField(), substituidaEm: F.deleteField(), vinculadaA: F.deleteField() });
      await prazoCt(lote.commit(), 40000, 'registrar o contrato');
      if (!ant && p.e4Em && window.TK_criarDaProposta) { try { await window.TK_criarDaProposta(p.id); } catch (e) { console.warn('contrato da Aprovei: card do TASK', e); } }
      apvOcupado = false; $('apvCancelar').disabled = false; $('apvDlg').close();
      if (!ant) passoSel[p.id] = null; // vai para o próximo passo
      pMsg(ant ? `Vínculo da proposta nº ${p.numero} corrigido.` : `Contrato da Aprovei vinculado à proposta nº ${p.numero}. ${p.e4Em ? 'O Pré TASK já estava salvo.' : 'Próximo passo: preencher o Pré TASK.'}`);
    } catch (err) {
      apvOcupado = false; $('apvCancelar').disabled = false; apvEstado();
      erro('Não foi possível vincular: ' + (err.code || err.message || 'erro') + '.');
    }
  });
  /* 1.12.14.005: Refazer aceite completo (só ADM) */
  let ctrP = null, ctrOcupado = false;
  function refazerAceite(p) {
    if (!fb.admin || !aceiteSimplesDe(p) || p.ctRefazer) return;
    ctrP = p;
    $('ctrResumo').innerHTML = `<b>Proposta nº ${esc(p.numero)}</b> · ${esc(p.cliente || '')}<br><small>Aceite atual: simples${p.ctAceite.porVendedor ? ', registrado pelo vendedor' : ''}, por ${esc(p.ctAceitoNome || '')} em ${esc(fmtTs(p.ctAceitoEm))}.</small>`;
    $('ctrMsg').textContent = ''; $('ctrMsg').classList.remove('erro'); $('ctrOk').disabled = false;
    $('ctrDlg').showModal();
  }
  const ctrFechar = () => { if (!ctrOcupado) $('ctrDlg').close(); };
  $('ctrFecharX').addEventListener('click', ctrFechar);
  $('ctrCancelar').addEventListener('click', ctrFechar);
  $('ctrDlg').addEventListener('cancel', e => { if (ctrOcupado) e.preventDefault(); });
  $('ctrOk').addEventListener('click', async () => {
    const p = ctrP; if (!p || ctrOcupado) return;
    const m = $('ctrMsg'), b = $('ctrOk'), enviar = $('ctrWa').checked;
    const janela = enviar ? window.sgWa.preabrir() : null;
    ctrOcupado = true; b.disabled = true; $('ctrCancelar').disabled = true; m.classList.remove('erro'); m.textContent = 'Registrando o pedido…';
    try {
      const nome = perfil.nome || perfil.email || 'ADM';
      const anterior = { nome: p.ctAceitoNome || '', cpf: p.ctAceitoCpf || '', cargo: p.ctAceitoCargo || '', em: p.ctAceitoEm || null, aceite: p.ctAceite || null, refeitoPor: nome, refeitoEm: new Date().toISOString() };
      await F.updateDoc(F.doc(db, 'propostas', p.id), { ctRefazer: { em: F.serverTimestamp(), por: nome, uid: perfil.uid || '' }, ctAceitesAnteriores: F.arrayUnion(anterior) });
      p.ctRefazer = { por: nome };
      if (enviar) { abrirWa(p.waCli, msgEtapa3(p, linkContrato(p.id)), janela); registrarEnvio(p, 'ctEnvios', 'contrato', waNum(p.waCli)); }
      ctrOcupado = false; $('ctrCancelar').disabled = false; $('ctrDlg').close();
      pMsg(`Novo aceite completo pedido para a proposta nº ${p.numero}. ` + (enviar ? 'WhatsApp aberto com o link do contrato.' : 'Envie o link ao cliente pelo passo 3.') + ' Até o cliente concluir, o aceite simples continua valendo.');
    } catch (err) {
      window.sgWa.fechar(janela);
      ctrOcupado = false; $('ctrCancelar').disabled = false; b.disabled = false;
      m.classList.add('erro'); m.textContent = 'Não foi possível registrar o pedido (' + (err.code || err.message || 'erro') + '). Tente de novo.';
    }
  });
  async function gerarContrato(p) {
    const cfg = cfgE3();
    const VC = await valoresContrato(p);
    const texto = preencherModelo(cfg.modelo, VC);
    const titulo = cfg.titulo || window.ETAPA3_PADRAO.titulo;
    await window.contratoPdfLogo(logoAtual());
    const b64 = window.contratoPdf({ titulo, texto, numero: p.numero, logo: logoAtual(), logoW: CFG.logoW, logoH: CFG.logoH, marca: marcaContrato() }).output('datauristring').split(',')[1];
    if (b64.length + texto.length > 950000) throw new Error('o contrato ficou grande demais (troque o logo ou a marca d\'água por uma imagem menor)');
    const lote = F.writeBatch(db);
    lote.set(F.doc(db, 'propostas', p.id, 'arquivo', 'contrato'), { b64, texto, titulo, sugestao: sugestaoAceite(p, VC), csAnexo: VC.__csAnexo ? { id: VC.__csAnexo.id, nome: VC.__csAnexo.nome || '' } : null, aceiteTxt: cfg.textoAceite || window.ETAPA3_PADRAO.textoAceite, final: cfg.final || window.ETAPA3_PADRAO.final });
    lote.update(F.doc(db, 'propostas', p.id), { ctEm: F.serverTimestamp() });
    pMsg('Gravando o contrato…');
    await prazoCt(lote.commit(), 40000, 'gravar o contrato');
  }


  /* ---------- Parâmetros do Pré-Contrato (ADM) ---------- */
  const E2DOC = F.doc(db, 'publico', 'etapa2');
  const TIPOS = window.ETAPA2_TIPOS || {};
  let E2 = null, e2Sujo = false;
  const e2Status = t => { $('e2Status').textContent = t; };
  const copia = o => JSON.parse(JSON.stringify(o));
  async function carregarE2() {
    try {
      const snap = await F.getDoc(E2DOC);
      E2 = snap.exists() && snap.data().json ? JSON.parse(snap.data().json) : copia(window.ETAPA2_PADRAO);
      if (window.sgCnpjContabOpc) window.sgCnpjContabOpc(E2); // CNPJ da contabilidade nunca é obrigatório (1.12.11)
      e2Status(snap.exists() ? (snap.data().por ? 'Publicado por ' + snap.data().por + (snap.data().em ? ' em ' + fmtQuando(snap.data().em) : '') + '.' : '') : 'Usando o formulário padrão. Ajuste e publique.');
    } catch (e) { E2 = copia(window.ETAPA2_PADRAO); e2Status('Não foi possível carregar o formulário publicado; mostrando o padrão.'); }
    // o modelo do contrato publicado decide o que precisa ficar com o cliente
    if (E2 && !E2.divisaoPretask && !E3) try { const s3 = await F.getDoc(F.doc(db, 'publico', 'etapa3')); if (s3.exists() && s3.data().json && !E3) E3PUB = JSON.parse(s3.data().json); } catch (e) {}
    if (dividirE2(E2)) { marcarE2(); e2Status('Divisão nova aplicada: os campos que não entram no contrato passaram para a Pré TASK (coluna "Pré TASK"). Confira e toque em Publicar para valer no link do cliente.'); }
    // a data desejada para a implantação saiu do Pré-Contrato (o link do cliente já a ignora); some do editor e sai do formulário no próximo Publicar
    (E2.secoes || []).forEach(s => { s.campos = (s.campos || []).filter(c => !(c.k === 'dataImpl' || /data desejada.*implanta/i.test(c.label || ''))); });
    desenharE2();
  }
  function marcarE2() { e2Sujo = true; e2Status('Alterações ainda não publicadas.'); }
  // Pré-Contrato só com o que o contrato usa: o resto passa para a Pré TASK (aplicado uma vez no formulário publicado)
  // pretask = o vendedor completa na Pré TASK; oculto = a Pré TASK já tem campo próprio (bandeira, sistema atual, certificado, logo)
  const MARCADORES_CT = () => new Set((String(cfgE3().modelo || '').match(/\{([A-Za-z0-9_]+)\}/g) || []).map(x => x.slice(1, -1)));
  function dividirE2(cfg) {
    if (!cfg || cfg.divisaoPretask) return false;
    const usados = MARCADORES_CT(), lab = c => String(c.label || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const oculto = c => /^bandeira$|sistema atual|certificad|^logo/.test(lab(c));
    // seção do responsável legal: a mesma que o contrato usa para montar o endereço do responsável
    const secR = (cfg.secoes || []).find(s => /respons/i.test(s.titulo || '') || s.id === 'responsavel');
    const doContrato = (s, c) => c.fixo || usados.has(c.k) || c.tipo === 'rg' || /contrato social/.test(lab(c)) || (s === secR && /^(nome|cpf|rg|endere|n[u]mero|complemento|bairro|cidade|estado|uf)/.test(lab(c)));
    (cfg.secoes || []).forEach(s => (s.campos || []).forEach(c => {
      if (doContrato(s, c)) { delete c.pretask; return; }
      if (oculto(c)) { c.show = false; delete c.pretask; return; }
      c.pretask = true;
    }));
    // textos do link ainda no padrão antigo ("dados complementares para a implantação") passam a falar do contrato
    if (cfg.titulo === 'Dados complementares obrigatórios') cfg.titulo = 'Dados para o contrato';
    if (cfg.intro === 'Obrigado por aprovar a proposta! Preencha os dados abaixo para darmos início à implantação. Ao terminar, toque em Enviar pelo WhatsApp.') cfg.intro = 'Obrigado por aprovar a proposta! Preencha os dados abaixo para elaborarmos o seu contrato. Ao terminar, toque em Enviar pelo WhatsApp.';
    if (typeof cfg.msgEnvio === 'string') cfg.msgEnvio = cfg.msgEnvio.replace('Para iniciarmos a implantação, preencha os dados complementares obrigatórios neste link:', 'Para elaborarmos o seu contrato, preencha os dados neste link:');
    cfg.divisaoPretask = 1;
    return true;
  }
  // padrão: um Sim/Não no topo da seção controla os campos de baixo
  function abreSim(s, ci) { const c = s.campos[ci]; return c.abre != null ? c.abre : ci === 0; }
  function desenharE2() {
    if (!E2) return;
    if (E2.msgEnvio == null) E2.msgEnvio = window.ETAPA2_PADRAO.msgEnvio;
    $('e2Msg').value = E2.msgEnvio; previewMsg();
    $('e2Titulo').value = E2.titulo || ''; $('e2Intro').value = E2.intro || ''; $('e2Final').value = E2.final || ''; $('e2Contrato').checked = E2.contratoSocial !== false;
    $('e2Secoes').innerHTML = htmlSecoes(E2, TIPOS, 'o cliente');
    // seções com campos Pré TASK escolhem em qual tela do Pré TASK aparecem
    $('e2Secoes').querySelectorAll('.sec[data-si]').forEach(sec => { const s = E2.secoes[+sec.dataset.si]; if ((s.campos || []).some(c => c.pretask && !c.fixo && c.show !== false)) sec.querySelector('.body').prepend(setorHtml(s, -1, true)); });
  }
  // Editor de seções/campos (usado no Pré-Contrato e na Etapa 4)
  // Editor do Multi condicional: para cada opção, a lista de campos adicionais
  const TIPOSCOND = { texto: 'Texto', textolongo: 'Texto longo', numero: 'Número', data: 'Data', cnpj: 'CNPJ', telefone: 'Telefone', email: 'E-mail', filiais: 'Filiais (quantidade + F1, F2… com Posto/Loja e CNPJ)' };
  function condEditor(c, ci) {
    const ops = String(c.opcoes || '').split(/[,;\n]/).map(o => o.trim()).filter(Boolean);
    return `<tr data-ci="${ci}" class="condrow"><td colspan="7">${ops.length ? ops.map(op => `<div class="condop" data-op="${esc(op)}"><b>Ao escolher “${esc(op)}”:</b>${((c.cond || {})[op] || []).map((x, xi) => `<div class="condx" data-xi="${xi}"><input data-cf="label" value="${esc(x.label)}" placeholder="Descrição do campo" aria-label="Descrição do campo"><select data-cf="tipo" aria-label="Tipo">${Object.entries(TIPOSCOND).map(([k, t]) => `<option value="${k}"${x.tipo === k ? ' selected' : ''}>${t}</option>`).join('')}</select><label class="chk"><input type="checkbox" data-cf="req"${x.req ? ' checked' : ''}> Obrigatório</label><button type="button" data-cx="del" aria-label="Excluir campo">✕</button></div>`).join('') || '<span class="hint">Nenhum campo adicional.</span>'}<button type="button" data-cx="add">+ Campo</button></div>`).join('') : '<span class="hint">Digite as opções acima para configurar os campos de cada uma.</span>'}</td></tr>`;
  }
  function htmlSecoes(CFGX, TIP, quem) {
    const E2 = CFGX, ctUsa = quem === 'o cliente' ? MARCADORES_CT() : new Set();
    return E2.secoes.map((s, si) => `
      <section class="sec" data-si="${si}"><h2>Seção ${si + 1} <span>${s.campos.filter(c => c.show !== false || c.fixo).length} campos visíveis${quem === 'o cliente' && s.campos.some(c => c.pretask && !c.fixo && c.show !== false) ? ` · ${s.campos.filter(c => c.pretask && !c.fixo && c.show !== false).length} na Pré TASK` : ''}</span></h2><div class="body">
        <div class="e2head"><input data-s="titulo" value="${esc(s.titulo)}" aria-label="Título da seção">
          <button type="button" data-sa="up" ${si === 0 ? 'disabled' : ''} aria-label="Subir seção">↑</button>
          <button type="button" data-sa="down" ${si === E2.secoes.length - 1 ? 'disabled' : ''} aria-label="Descer seção">↓</button>
          ${s.campos.some(c => c.fixo) ? '' : '<button type="button" data-sa="del">Remover seção</button>'}</div>
        <div class="refwrap"><table class="e2tab"><thead><tr><th>Campo (como ${quem} vê)</th><th>Tipo</th><th class="c">Mostrar</th><th class="c">Obrigatório</th>${quem === 'o cliente' ? '<th class="c" title="O cliente não vê o campo: o vendedor completa na Pré TASK">Pré TASK</th>' : ''}${quem === 'o vendedor' ? '<th title="Setores do TASK que recebem este dado e quem altera depois do lançamento">Setores no TASK</th>' : ''}${quem === 'a equipe' ? '<th title="O processo deste módulo que só finaliza com este campo preenchido">Exigido para</th>' : ''}<th>Opções / exemplo</th><th><span class="sr">Ações</span></th></tr></thead><tbody>
        ${s.campos.map((c, ci) => `<tr data-ci="${ci}" class="${c.show === false && !c.fixo ? 'off' : ''}">
          <td><input data-f="label" value="${esc(c.label)}" aria-label="Nome do campo"></td>
          <td class="t"><select data-f="tipo" ${c.custom ? '' : 'disabled'} aria-label="Tipo">${Object.entries(TIP).map(([k, v]) => `<option value="${k}"${c.tipo === k ? ' selected' : ''}>${v}</option>`).join('')}</select></td>
          <td class="c"><input type="checkbox" data-f="show" ${c.show !== false || c.fixo ? 'checked' : ''} ${c.fixo ? 'disabled' : ''} aria-label="Mostrar"></td>
          <td class="c"><input type="checkbox" data-f="req" ${c.req ? 'checked' : ''} ${c.fixo || (window.sgEhCnpjContab && window.sgEhCnpjContab(c, s)) ? 'disabled' : ''} aria-label="Obrigatório"${window.sgEhCnpjContab && window.sgEhCnpjContab(c, s) ? ' title="O CNPJ e o Nome da contabilidade nunca são obrigatórios"' : ''}></td>
          ${quem === 'o vendedor' ? `<td class="st">${setoresCelula(c)}</td>` : ''}
          ${quem === 'a equipe' ? `<td class="ex">${exigeCelula(s, c)}</td>` : ''}
          ${quem === 'o cliente' ? `<td class="c"><input type="checkbox" data-f="pretask" ${c.pretask && !c.fixo ? 'checked' : ''} ${c.fixo ? 'disabled' : ''} aria-label="Pedir na Pré TASK" title="O cliente não vê o campo: o vendedor completa na Pré TASK">${c.pretask && !c.fixo && ctUsa.has(c.k) ? '<span class="hint" style="display:block;color:var(--danger)">usado no contrato</span>' : ''}</td>` : ''}
          <td class="o">${c.tipo === 'simnao' ? `<label class="chk"><input type="checkbox" data-f="abre" ${abreSim(s, ci) ? 'checked' : ''}> Só mostrar os campos abaixo desta seção se responder Sim</label>${quem === 'o vendedor' ? `<label class="chk"><input type="checkbox" data-f="lista" ${c.lista ? 'checked' : ''}> Com Sim, permitir vários itens (os campos logo abaixo viram linhas, com "+ Adicionar")</label>` : ''}` : c.tipo === 'multicond' ? `<input data-f="opcoes" value="${esc(c.opcoes || '')}" placeholder="Separe por vírgula" aria-label="Opções"><span class="hint">Configure abaixo os campos de cada opção.</span>` : c.tipo === 'opcoes' ? `<input data-f="opcoes" value="${esc(c.opcoes || '')}" placeholder="Separe por vírgula" aria-label="Opções"><label class="chk"><input type="checkbox" data-f="outros" ${c.outros ? 'checked' : ''}> Incluir "Outros" com campo "Qual?"</label>${quem === 'o vendedor' ? `<input data-f="detalhe" value="${esc(c.detalhe || '')}" placeholder="Ao escolher, abrir texto longo com esta descrição (vazio = não abre)" aria-label="Descrição do texto longo">${c.filiaisOp ? `<input data-f="filiaisOp" value="${esc(c.filiaisOp)}" placeholder="Opção que pede filiais" aria-label="Opção que pede filiais">` : ''}` : ''}` : `<input data-f="ph" value="${esc(c.ph || '')}" placeholder="Texto de exemplo" aria-label="Exemplo">`}${c.tipo !== 'simnao' && s.campos.slice(0, ci).some((x, xi) => x.tipo === 'simnao' && abreSim(s, xi)) ? `<label class="chk"><input type="checkbox" data-f="solto" ${c.solto ? 'checked' : ''}> Fora do Sim/Não acima (sempre visível)</label>` : ''}</td>
          <td class="a"><button type="button" data-ca="up" ${ci === 0 ? 'disabled' : ''} aria-label="Subir">↑</button><button type="button" data-ca="down" ${ci === s.campos.length - 1 ? 'disabled' : ''} aria-label="Descer">↓</button>${c.fixo ? '' : '<button type="button" data-ca="del" aria-label="Excluir campo" title="Excluir campo">✕</button>'}</td>
        </tr>${c.tipo === 'multicond' ? condEditor(c, ci) : ''}`).join('')}
        </tbody></table></div>
        <div class="tools"><button type="button" data-sa="add">+ Campo nesta seção</button></div>
      </div></section>`).join('');
  }
  /* ---------- Exigido para (Parâmetros Módulos TASK), Etapa 4 do fluxo "um dado só" ----------
     c.exige = id do processo deste módulo (ou '*' = todos) que só finaliza com o campo preenchido. Campo que repete um campo do
     Pré TASK ligado ao setor (mesmo nome) some do card: o dado vem da ficha do cliente (task.js, camposModVis). */
  let exCache = {}; // campos do Pré TASK de cada setor, refeito a cada desenho da tela
  function exigeCelula(s, c) {
    if (['nota', 'titulo'].includes(c.tipo)) return '';
    const P = s.processos || [], cur = c.exige === '*' || P.some(p => p.id === c.exige) ? c.exige : '';
    const mid = s.pai || s.id, L = exCache[mid] || (exCache[mid] = window.sgSetoresPre ? window.sgSetoresPre.camposDoSetor(E4 || window.ETAPA4_PADRAO, MOD, mid) : []), r = L.length && window.sgSetoresPre.repete(c, L);
    return `<select data-f="exige" aria-label="Exigido para finalizar"><option value=""${cur ? '' : ' selected'}>Não trava</option><option value="*"${cur === '*' ? ' selected' : ''}>Todos os processos</option>${P.map(p => `<option value="${esc(p.id)}"${cur === p.id ? ' selected' : ''}>${esc(p.t || 'Processo')}</option>`).join('')}</select>${r ? `<span class="hint exrep" title="No card o campo some e vale o dado do Pré TASK (ficha do cliente)">Repete o Pré TASK (${esc(r.s.titulo || '')}): no card vale a ficha</span>` : ''}`;
  }
  /* ---------- Setores no TASK (Parâmetros Pré TASK): para quais módulos vai cada campo e quem altera depois do lançamento ----------
     Etapa 1 do fluxo "um dado só" (setores-pretask.js). Usa os módulos publicados em Parâmetros Módulos TASK (não o rascunho). */
  const SP = () => window.sgSetoresPre;
  const modsE4 = () => modPub;
  function setoresCelula(c) {
    const L = SP() ? SP().topos(modsE4()) : [];
    if (!L.length) return '<span class="hint">Carregando os módulos…</span>';
    const sel = SP().validos(c, modsE4()), nome = id => (L.find(m => m.id === id) || {}).titulo || id;
    const alt = c.altera === 'adm' || sel.includes(c.altera) ? c.altera : (sel[0] || 'adm');
    return `<details class="setsel"><summary><span class="setchips">${sel.length ? sel.map(id => `<span class="setchip">${esc(nome(id))}</span>`).join('') : '<span class="hint">Nenhum setor</span>'}</span>
      <span class="setalt">Altera: <b>${esc(alt === 'adm' ? 'só ADM' : nome(alt))}</b>${c.setoresAuto ? ' · <em class="setauto" title="Sugerido pelo app a partir dos nomes. Confira e publique.">sugerido</em>' : ''}</span></summary>
      <div class="setpop"><span class="setlbl">Vai para os setores</span>${L.map(m => `<label class="chk"><input type="checkbox" data-setm="${esc(m.id)}"${sel.includes(m.id) ? ' checked' : ''}> ${esc(m.titulo)}</label>`).join('')}
      <label class="setlbl">Quem altera depois do lançamento<select data-setalt aria-label="Quem altera depois do lançamento"><option value="adm"${alt === 'adm' ? ' selected' : ''}>Só o Administrador</option>${sel.map(id => `<option value="${esc(id)}"${alt === id ? ' selected' : ''}>${esc(nome(id))}</option>`).join('')}</select></label></div></details>`;
  }
  // Campos sem ligação ganham a sugestão (pelo bloco em que aparecem e pelos nomes dos campos dos módulos)
  function ligarSetoresE4(todos) {
    if (!E4 || !fb.admin || !SP() || !modsE4()) return 0;
    const n = SP().completar(E4, modsE4(), todos);
    if (n) { marcarE4(); e4Status(`Setores no TASK: ${n} ${n > 1 ? 'campos receberam' : 'campo recebeu'} uma sugestão de setor (marcados "sugerido"). Confira a coluna Setores no TASK e publique.`); }
    return n;
  }
  $('e4Secoes').addEventListener('change', e => {
    const box = e.target.closest('.setsel'); if (!box || !E4) return;
    const sec = e.target.closest('[data-si]'), tr = e.target.closest('tr[data-ci]'); if (!sec || !tr) return;
    const c = E4.secoes[+sec.dataset.si].campos[+tr.dataset.ci]; if (!c) return;
    if (e.target.matches('[data-setm]')) {
      const marcados = new Set([...box.querySelectorAll('[data-setm]:checked')].map(x => x.dataset.setm));
      c.setores = SP().topos(modsE4()).map(m => m.id).filter(id => marcados.has(id));
      if (c.altera !== 'adm' && !c.setores.includes(c.altera)) c.altera = c.setores[0] || 'adm';
    } else if (e.target.matches('[data-setalt]')) c.altera = e.target.value;
    else return;
    delete c.setoresAuto; marcarE4();
    const td = box.parentElement; td.innerHTML = setoresCelula(c); td.querySelector('.setsel').open = true;
  });
  let e4SetT = 0;
  $('btnE4Setores').addEventListener('click', () => {
    if (!E4 || !fb.admin) return;
    if (!modsE4()) { e4Status('Os módulos ainda estão carregando. Tente de novo em instantes.'); return; }
    if (Date.now() - e4SetT > 4000) { e4SetT = Date.now(); e4Status('Clique de novo para confirmar: todos os campos voltam para a sugestão do app (o que você marcou à mão é trocado).'); return; }
    e4SetT = 0; ligarSetoresE4(true); desenharE4();
  });
  function previewMsg() {
    if (!perfil) return;
    $('e2MsgPrev').textContent = 'Exemplo: ' + msgEtapa2({ contato: 'Pedro', cliente: 'POSTO EXEMPLO LTDA', numero: '261118-AB12' }, baseUrl('dados.html') + '#d=…');
  }
  $('e2Msg').addEventListener('input', e => { if (!E2) return; E2.msgEnvio = e.target.value; marcarE2(); previewMsg(); });
  ['e2Titulo', 'e2Intro', 'e2Final'].forEach(id => $(id).addEventListener('input', e => { if (!E2) return; E2[{ e2Titulo: 'titulo', e2Intro: 'intro', e2Final: 'final' }[id]] = e.target.value; marcarE2(); }));
  $('e2Contrato').addEventListener('change', e => { if (!E2) return; E2.contratoSocial = e.target.checked; marcarE2(); });
  function ligarSecoes(el, get, marcar, redesenhar) {
  el.addEventListener('input', e => {
    const sec = e.target.closest('[data-si]'); if (!sec || !get()) return; const E2 = get(), s = E2.secoes[+sec.dataset.si];
    if (e.target.dataset.s) { s.titulo = e.target.value; marcar(); return; }
    if (e.target.dataset.cf) { const c = s.campos[+e.target.closest('[data-ci]').dataset.ci], op = e.target.closest('[data-op]').dataset.op, x = c.cond[op][+e.target.closest('[data-xi]').dataset.xi]; x[e.target.dataset.cf] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; marcar(); return; }
    const tr = e.target.closest('[data-ci]'); const f = e.target.dataset.f; if (!tr || !f) return;
    const c = s.campos[+tr.dataset.ci];
    if (e.target.type === 'checkbox') { c[f] = e.target.checked; tr.classList.toggle('off', c.show === false); }
    else c[f] = e.target.value;
    marcar();
    if (f === 'tipo') redesenhar();
  });
  el.addEventListener('change', e => { if (e.target.dataset.f === 'opcoes') { const sec = e.target.closest('[data-si]'), tr = e.target.closest('[data-ci]'); if (get().secoes[+sec.dataset.si].campos[+tr.dataset.ci].tipo === 'multicond') redesenhar(); return; } if (e.target.dataset.f === 'tipo') { const sec = e.target.closest('[data-si]'), tr = e.target.closest('[data-ci]'); get().secoes[+sec.dataset.si].campos[+tr.dataset.ci].tipo = e.target.value; marcar(); redesenhar(); } });
  el.addEventListener('click', e => {
    const sec = e.target.closest('[data-si]'); if (!sec || !get()) return; const E2 = get(), si = +sec.dataset.si, s = E2.secoes[si];
    const troca = (arr, i, j) => { [arr[i], arr[j]] = [arr[j], arr[i]]; };
    const sa = e.target.dataset.sa, ca = e.target.dataset.ca, cx = e.target.dataset.cx;
    if (cx) { const c = s.campos[+e.target.closest('[data-ci]').dataset.ci], op = e.target.closest('[data-op]').dataset.op; c.cond = c.cond || {}; const l = c.cond[op] = c.cond[op] || []; if (cx === 'add') l.push({ k: 'x' + Date.now().toString(36), label: 'Novo campo', tipo: 'texto', req: false }); else l.splice(+e.target.closest('[data-xi]').dataset.xi, 1); marcar(); redesenhar(); return; }
    if (sa === 'up' && si > 0) troca(E2.secoes, si, si - 1);
    else if (sa === 'down' && si < E2.secoes.length - 1) troca(E2.secoes, si, si + 1);
    else if (sa === 'del') E2.secoes.splice(si, 1);
    else if (sa === 'add') s.campos.push({ k: 'c' + Date.now().toString(36), label: 'Novo campo', tipo: 'texto', req: false, show: true, custom: true });
    else if (ca) {
      const ci = +e.target.closest('[data-ci]').dataset.ci;
      if (ca === 'up' && ci > 0) troca(s.campos, ci, ci - 1);
      else if (ca === 'down' && ci < s.campos.length - 1) troca(s.campos, ci, ci + 1);
      else if (ca === 'del') s.campos.splice(ci, 1);
      else return;
    } else return;
    marcar(); redesenhar();
  });
  }
  ligarSecoes($('e2Secoes'), () => E2, marcarE2, desenharE2);

  /* ---------- Parâmetros da Etapa 4 - Referência Implantação (ADM) ---------- */
  const E4DOC = F.doc(db, 'config', 'etapa4');
  const TIPOS4 = { ...Object.fromEntries(Object.entries(TIPOS).filter(([k]) => k !== 'arquivo')), multicond: 'Multi condicional', anexo: 'Anexo' };
  let E4 = null, e4Sujo = false, e4Pub = false, e4Ok = false, e4Ver = ''; // e4Ok/e4Ver: a tela carregou do servidor e qual versão (em)
  const e4Status = t => { $('e4Status').textContent = t; const b = $('pbStatus'); if (b) b.textContent = t; const m = $('manStatus'); if (m) m.textContent = t; };
  const cfgE4 = () => E4 || copia(window.ETAPA4_PADRAO);
  async function carregarE4() {
    try {
      // 1.12.15.001: lê do servidor. Com o cache do aparelho com problema, o getDoc comum dizia "não publicado" e o editor abria o
      // padrão: um Publicar ali apagaria o formulário de todos. Sem servidor, só usa a cópia do aparelho se ela tiver o formulário
      let snap; try { snap = await (F.getDocFromServer || F.getDoc)(E4DOC); } catch (e) { snap = await F.getDoc(E4DOC); if (!snap.exists() || !snap.data().json) throw e; }
      e4Pub = snap.exists() && !!snap.data().json; e4Ok = true; e4Ver = snap.exists() ? String(snap.data().em || '') : '';
      E4 = snap.exists() && snap.data().json ? JSON.parse(snap.data().json) : copia(window.ETAPA4_PADRAO);
      if (window.pretaskCompletar) window.pretaskCompletar(E4);
      if (fb.admin) e4Status(snap.exists() ? (snap.data().por ? 'Publicado por ' + snap.data().por + (snap.data().em ? ' em ' + fmtQuando(snap.data().em) : '') + '.' : '') : 'Usando o formulário padrão. Ajuste e publique.');
    } catch (e) { e4Ok = false; E4 = copia(window.ETAPA4_PADRAO); if (fb.admin) e4Status('Não foi possível carregar o formulário publicado; mostrando o padrão.'); }
    e4Sujo = false; desenharE4();
    if (E4 && E4.tefPixMudou) { delete E4.tefPixMudou; marcarE4(); e4Status('Seções novas no Pré TASK: PIX e Contato Cliente: TEF / PIX (dentro de TEF / PIX) e APP de terceiros (dentro de Integração), e o campo E-mail do Gerente ao lado do Telefone do Gerente. Confira e toque em Publicar para gravar.'); }
    else if (E4 && E4.bandPergMudou) { delete E4.bandPergMudou; marcarE4(); e4Status('Pré TASK: Perguntas por bandeira atualizadas (Ipiranga, Shell, Petrobras, Rodoil, Charrua e Petronas: avisos de ativação, subtítulos e os dados que cada integração pede), no fim desta página. Confira e toque em Publicar para gravar.'); }
    if (E4) delete E4.bandPergMudou;
    if (E4 && E4.imgLinhaMudou) { delete E4.imgLinhaMudou; marcarE4(); e4Status('Pré TASK: Cartões Frota e PDV Móvel ganharam o campo Imagem em cada linha de adquirente (escolher arquivo ou colar imagem). Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (E4 && E4.concAdqMudou) { delete E4.concAdqMudou; delete E4.imgLinhaMudou; marcarE4(); e4Status('Pré TASK: no bloco Conciliação de Cartões, com Sim, dá para lançar mais de um adquirente (+ Adicionar adquirente), e o Contato Cliente: Conciliação de Cartões é um bloco próprio no topo do item (como na TEF / PIX). Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (E4 && E4.concCartoesMudou) { delete E4.concCartoesMudou; marcarE4(); e4Status('Pré TASK: o bloco Conciliação de Cartões agora começa com "Vai ter Conciliação de Cartões?" (Sim / Não). A Adquirente Principal só aparece, e é obrigatória, com Sim. Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (E4 && E4.pixDadosOpcMudou) { delete E4.pixDadosOpcMudou; marcarE4(); e4Status('Pré TASK: no Pix TEF Fixo, Tipo de chave PIX, Chave PIX, Client ID e Client Secret deixaram de ser obrigatórios. Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (E4 && E4.tefPixTemMudou) { delete E4.tefPixTemMudou; marcarE4(); e4Status('Pré TASK: o item TEF / PIX agora começa com "Vai ter TEF / PIX?" (Sim / Não). Com Não, as perguntas de TEF e PIX não aparecem e o cliente sai da lista de pendências do setor TEF / PIX. Já vale para todos; toque em Publicar para gravar.'); }
    if (E4 && E4.argoLinkMudou) { delete E4.argoLinkMudou; marcarE4(); e4Status('Pré TASK: o bloco TEF ganhou "TEF Argo Link" (Sim / Não), logo depois do PDV Móvel, com as mesmas informações: com Sim, linhas com Quantos, Adquirente GPOS e Imagem (+ Adicionar). Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (E4 && E4.listaMudou) { delete E4.listaMudou; marcarE4(); e4Status('Pré TASK: PDV Móvel e Cartões Frota agora aceitam vários itens com Sim (ex.: várias adquirentes, cada uma com a sua quantidade). Cartões Frota ganhou Quantos e Administradora do cartão. Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (E4 && E4.adqMudou) { delete E4.adqMudou; marcarE4(); e4Status('Pré TASK: os campos Adquirente agora são uma lista (Cielo, Rede, Getnet, Stone, Safra, BIN (Caixa), BIN (Sicredi), Sipag (do Sicoob), Vero (Banrisul)), e no PDV Móvel o campo virou Adquirente GPOS, com a lista Cielo, Rede, Getnet, Stone, Caixa, PagBank, Sicredi, Sipag, Vero. Os Cartões Frota também ganharam a lista própria de adquirentes, num campo só por linha (Adquirente Cartões Frota). Todas têm Outros com "Qual?" e você edita as opções no campo de cada seção. Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (E4 && E4.app99Mudou) { delete E4.app99Mudou; marcarE4(); e4Status('Pré TASK: no bloco APP de terceiros, o App 99 e o Baratão ganharam aviso e campos próprios, que aparecem quando o app é escolhido (99: "A 99 já solicitou a ativação?"; Baratão: responsável, telefone e acesso à base do cliente). Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (E4 && E4.pixColMudou) { delete E4.pixColMudou; marcarE4(); e4Status('Pré TASK: o bloco PIX agora mostra cada pergunta numa linha com os seus campos (4 colunas), o Pix TEF Fixo com Sim pede Client ID e Client Secret, e o Integrador Pix do GPOS usa a lista de adquirentes GPOS. Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (E4 && E4.pixGposMudou) { delete E4.pixGposMudou; marcarE4(); e4Status('Pré TASK: o bloco PIX ganhou "PIX Integrado GPOS" (Sim / Não). Com Sim, pede Integrador Pix, Tipo de chave PIX e Chave PIX próprios. Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (E4 && E4.pixArgoMudou) { delete E4.pixArgoMudou; marcarE4(); e4Status('Pré TASK: o bloco PIX ganhou "Pix Argo (Verde Card)" (Sim / Não, obrigatório), numa linha própria depois do PIX Integrado GPOS. Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (E4 && E4.pixGposSemChaveMudou) { delete E4.pixGposSemChaveMudou; marcarE4(); e4Status('Pré TASK: o PIX Integrado GPOS não pede mais Tipo de chave PIX nem Chave PIX (fica o Integrador e o termo de adesão). Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (E4 && E4.pixClientCondMudou) { delete E4.pixClientCondMudou; marcarE4(); e4Status('Pré TASK: no Pix TEF Fixo, Client ID e Client Secret agora só aparecem (obrigatórios) quando o Integrador PIX (Software Express) pede; Caixa, Cresol, Itaú, PicPay e Stone pedem só a Chave PIX. Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (E4 && E4.pixIntSeMudou) { delete E4.pixIntSeMudou; marcarE4(); e4Status('Pré TASK: no bloco PIX, o Integrador Pix do Pix TEF Fixo agora se chama "Integrador PIX (Software Express)", com a lista nova de integradores. Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (E4 && E4.pixMudou) { delete E4.pixMudou; marcarE4(); e4Status('Pré TASK: no bloco PIX, "PIX integrado ao PDV" agora é "Pix TEF Fixo (software Express)". Com Sim, o campo Integrador Pix tem a lista de integradores aceitos (Banco do Brasil, Bradesco, GerenciaNet (Efí Bank), Itaú, Mercado Pago, Santander, Senff, Sicoob, Sicredi, Verdecard). Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (E4 && E4.legadoMudou) { delete E4.legadoMudou; marcarE4(); e4Status('Pré TASK: o campo Sistema Legado (Conversão de Dados) ganhou a lista nova de sistemas, em ordem alfabética. Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (ligarSetoresE4()) desenharE4();
    if (E4 && E4.integDistribMudou) { delete E4.integDistribMudou; marcarE4(); e4Status('Pré TASK: no item Integração, o bloco de perguntas passou a se chamar Integração Distribuidora e a pergunta do setor agora é "Vai ter Integração?". Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (E4 && E4.appTerceirosV2Mudou) { delete E4.appTerceirosV2Mudou; marcarE4(); e4Status('Pré TASK: o bloco APP de terceiros voltou a ter Sim / Não próprio, "Vai ter APP de terceiros?". A lista de apps só aparece, e só é obrigatória, com Sim. Já vale para todos; toque em Publicar para gravar aqui também.'); }
    if (E4 && E4.appTerceirosMudou) { delete E4.appTerceirosMudou; marcarE4(); e4Status('Pré TASK: o bloco APP de terceiros agora começa com "Vai ter integração de terceiros?" (Sim / Não). A lista de apps só aparece com Sim. Já vale para todos; toque em Publicar para gravar aqui também.'); }
    // 1.12.10.020: ajustes automáticos do formulário (as migrações acima, ex.: Integração Distribuidora) são gravados sozinhos
    // quando um ADM entra, sem precisar tocar em Publicar (pedido do Diego). Só grava se o formulário já estava publicado e nada
    // além dos ajustes automáticos mudou (acabou de carregar). Sugestões de setor continuam marcadas como sugestão (setoresAuto)
    if (fb.admin && e4Sujo && e4Pub && E4 && E4.secoes.every(s => String(s.titulo || '').trim() && (s.campos || []).every(c => String(c.label || '').trim()))) {
      try {
        const limpo = JSON.parse(JSON.stringify(E4)); Object.keys(limpo).forEach(k => { if (/Mudou$/.test(k)) delete limpo[k]; });
        const em = new Date().toISOString(), por = (perfil.nome || perfil.email || 'ADM') + ' (ajuste automático)';
        await F.setDoc(E4DOC, { json: JSON.stringify(limpo), em, por });
        e4Ver = em; e4Sujo = false; e4Status('Ajustes automáticos do formulário publicados em ' + fmtQuando(em) + '. Vale para todas as propostas.');
      } catch (err) { /* sem permissão ou sem internet: fica o aviso para publicar à mão */ }
    }
  }
  function marcarE4() { e4Sujo = true; e4Status('Alterações ainda não publicadas.'); }
  function desenharE4() {
    if (!E4 || !fb.admin) return;
    $('e4Secoes').innerHTML = htmlSecoes(E4, TIPOS4, 'o vendedor');
    // Central: cada seção pode ser preenchida filial por filial (padrão) ou uma vez só para a Central
    $('e4Secoes').querySelectorAll('.sec[data-si]').forEach(sec => { const s = E4.secoes[+sec.dataset.si]; const d = document.createElement('label'); d.className = 'chk secfil'; d.innerHTML = `<input type="checkbox" data-porfil${s.porFilial === false ? '' : ' checked'}> Em Central, preencher esta seção filial por filial`; sec.querySelector('.body').prepend(d); });
    $('e4Secoes').querySelectorAll('.sec[data-si]').forEach(sec => { const si = +sec.dataset.si; sec.querySelector('.body').prepend(setorHtml(E4.secoes[si], si)); });
    if (E2) desenharE2(); // as opções do Setor de Validação no Pré-Contrato usam as seções daqui
    desenharPb(); desenharMan();
  }
  /* ---------- Perguntas por bandeira (ADM): E4.perguntasBandeira, publicadas junto com o formulário do Pré TASK ---------- */
  // Cada grupo: nome da bandeira + perguntas. No Pré TASK aparecem logo abaixo de "Qual bandeira" quando ela é a do grupo.
  const PB_TIPOS = { simnao: 'Sim / Não', texto: 'Texto', textolongo: 'Texto longo', numero: 'Número', data: 'Data', telefone: 'Telefone', nota: 'Aviso (só texto)', titulo: 'Subtítulo' };
  const pbSe = c => [].concat(c.seSim || []), pbSn = c => [].concat(c.seNao || []);
  // "Quando mostrar": Sim (seSim) ou Não (seNao, 1.12.38) em uma pergunta acima, ou em qualquer uma de uma lista. Valor do select: "k1|k2" ou "n:k1|k2"
  const pbPoe = (x, ok) => { const se = pbSe(x).filter(ok), sn = pbSn(x).filter(ok); if (se.length) x.seSim = se.length > 1 ? se : se[0]; else delete x.seSim; if (sn.length) x.seNao = sn.length > 1 ? sn : sn[0]; else delete x.seNao; };
  const pbTira = (cs, k) => cs.forEach(x => pbPoe(x, y => y !== k)); // "Quando mostrar": Sim em uma pergunta acima, ou em qualquer uma de uma lista
  const pbChave = () => 'pb' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  function desenharPb() {
    const box = $('e4Band'); if (!box || !E4 || !fb.admin) return;
    const L = E4.perguntasBandeira = Array.isArray(E4.perguntasBandeira) ? E4.perguntasBandeira : [];
    let nomes = []; try { nomes = (BAND || BAND_PADRAO).map(b => String(b.nome || '').trim()).filter(Boolean); } catch (e) {}
    box.innerHTML = L.map((g, gi) => { const cs = g.campos = g.campos || []; return `<section class="sec pbgrp" data-gi="${gi}"><h2>${esc(g.bandeira || 'Nova bandeira')} <span>${cs.length} pergunta${cs.length === 1 ? '' : 's'}</span></h2><div class="body">
      <div class="e2head"><input data-pbn value="${esc(g.bandeira || '')}" list="pbNomes" placeholder="Nome da bandeira (como aparece em Qual bandeira)" aria-label="Nome da bandeira"><button type="button" data-pba="delg">Remover bandeira</button></div>
      <div class="refwrap"><table class="e2tab"><thead><tr><th>Pergunta</th><th>Tipo</th><th class="c">Obrigatório</th><th>Quando mostrar</th><th><span class="sr">Ações</span></th></tr></thead><tbody>
      ${cs.map((c, pi) => `<tr data-pi="${pi}"><td><input data-pf="label" value="${esc(c.label || '')}" aria-label="Pergunta"></td>
        <td class="t"><select data-pf="tipo" aria-label="Tipo">${Object.entries(PB_TIPOS).map(([k, t]) => `<option value="${k}"${(c.tipo || 'simnao') === k ? ' selected' : ''}>${t}</option>`).join('')}</select></td>
        <td class="c"><input type="checkbox" data-pf="req"${c.req ? ' checked' : ''} aria-label="Obrigatório"></td>
        <td class="o"><select data-pf="seSim" aria-label="Quando mostrar"><option value="">Sempre</option>${(() => { const ac = cs.slice(0, pi).filter(x => (x.tipo || 'simnao') === 'simnao' && x.k), se = pbSe(c), sn = pbSn(c), val = se.length ? se.join('|') : sn.length ? 'n:' + sn.join('|') : '', nome = k => '“' + esc((cs.find(y => y.k === k) || {}).label || '') + '”';
          return ac.map(x => `<option value="${esc(x.k)}"${val === x.k ? ' selected' : ''}>Só com Sim em “${esc(x.label || '')}”</option><option value="n:${esc(x.k)}"${val === 'n:' + x.k ? ' selected' : ''}>Só com Não em “${esc(x.label || '')}”</option>`).join('')
            + (se.length > 1 ? `<option value="${esc(val)}" selected>Só com Sim em ${se.map(nome).join(' ou ')}</option>` : '') + (sn.length > 1 ? `<option value="${esc(val)}" selected>Só com Não em ${sn.map(nome).join(' ou ')}</option>` : ''); })()}</select></td>
        <td class="a"><button type="button" data-pba="up"${pi === 0 ? ' disabled' : ''} aria-label="Subir">↑</button><button type="button" data-pba="down"${pi === cs.length - 1 ? ' disabled' : ''} aria-label="Descer">↓</button><button type="button" data-pba="del" aria-label="Excluir pergunta" title="Excluir pergunta">✕</button></td></tr>`).join('')}
      </tbody></table></div>
      <div class="tools"><button type="button" data-pba="add">+ Pergunta</button></div></div></section>`; }).join('') + `<datalist id="pbNomes">${nomes.map(n => `<option value="${esc(n)}">`).join('')}</datalist>` + (L.length ? '' : '<p class="hint">Nenhuma bandeira com perguntas extras.</p>');
  }
  $('e4Band').addEventListener('input', e => {
    const g = E4 && E4.perguntasBandeira && E4.perguntasBandeira[+(e.target.closest('[data-gi]') || {}).dataset?.gi]; if (!g) return;
    if (e.target.matches('[data-pbn]')) { g.bandeira = e.target.value; const h = e.target.closest('.sec').querySelector('h2'); if (h.firstChild) h.firstChild.textContent = (e.target.value.trim() || 'Nova bandeira') + ' '; marcarE4(); return; }
    if (e.target.dataset.pf === 'label') { g.campos[+e.target.closest('[data-pi]').dataset.pi].label = e.target.value; marcarE4(); }
  });
  $('e4Band').addEventListener('change', e => {
    const f = e.target.dataset.pf; if (!f || f === 'label' || !E4) return; const g = E4.perguntasBandeira[+e.target.closest('[data-gi]').dataset.gi], c = g.campos[+e.target.closest('[data-pi]').dataset.pi];
    if (f === 'req') c.req = e.target.checked; else if (f === 'seSim') { const v = e.target.value, nao = v.startsWith('n:'), ks = v.replace(/^n:/, '').split('|').filter(Boolean); delete c.seSim; delete c.seNao; if (ks.length) c[nao ? 'seNao' : 'seSim'] = ks.length > 1 ? ks : ks[0]; }
    else if (f === 'tipo') { c.tipo = e.target.value; if (c.tipo !== 'simnao') pbTira(g.campos, c.k); desenharPb(); }
    marcarE4();
  });
  $('e4Band').addEventListener('click', e => {
    const b = e.target.closest('[data-pba]'); if (!b || !E4) return; const L = E4.perguntasBandeira, gi = +b.closest('[data-gi]').dataset.gi, g = L[gi], a = b.dataset.pba;
    if (a === 'delg') L.splice(gi, 1);
    else if (a === 'add') g.campos.push({ k: pbChave(), label: 'Nova pergunta', tipo: 'simnao', req: false });
    else {
      const cs = g.campos, pi = +b.closest('[data-pi]').dataset.pi;
      if (a === 'up' && pi > 0) [cs[pi - 1], cs[pi]] = [cs[pi], cs[pi - 1]];
      else if (a === 'down' && pi < cs.length - 1) [cs[pi + 1], cs[pi]] = [cs[pi], cs[pi + 1]];
      else if (a === 'del') { const k = cs[pi].k; cs.splice(pi, 1); pbTira(cs, k); }
      else return;
      cs.forEach((x, j) => pbPoe(x, k => cs.slice(0, j).some(y => y.k === k))); // "Só com Sim / Não em" precisa vir de pergunta acima
    }
    marcarE4(); desenharPb();
    if (a === 'add') $('e4Band').querySelector(`[data-gi="${gi}"] tbody tr:last-child [data-pf=label]`)?.select();
  });
  $('btnPbNova').addEventListener('click', () => { if (!E4) return; (E4.perguntasBandeira = E4.perguntasBandeira || []).push({ bandeira: '', campos: [{ k: pbChave(), label: 'Nova pergunta', tipo: 'simnao', req: false }] }); marcarE4(); desenharPb(); $('e4Band').querySelector('.pbgrp:last-of-type [data-pbn]')?.focus(); });
  $('btnPbSalvar').addEventListener('click', () => $('btnE4Salvar').click());
  /* ---------- Manuais de extração do Sistema Legado (ADM): E4.manuaisLegado, publicados junto com o formulário do Pré TASK ---------- */
  // { 'Nome do sistema': { link: 'https://…' } ou { arq: { id, nome, tipo, tamanho } } }. O arquivo vai para manuais_legado/{id}
  // (em partes, como os anexos; regra em docs/manuais-legado-firestore.rules) assim que é escolhido; o vínculo grava ao Publicar.
  // No Pré TASK, o ícone de manual aparece ao lado do campo Sistema Legado quando o sistema escolhido tem manual.
  const MAN_MAX = 15 * 1024 * 1024;
  const manStatus = t => { const el = $('manStatus'); if (el) el.textContent = t; };
  const sistemasLegado = () => { const sec = (E4.secoes || []).find(x => /convers[aã]o/i.test(x.titulo || '')), c = sec && (sec.campos || []).find(x => x.tipo === 'opcoes' && /legado/i.test(x.label || ''));
    return c ? String(c.opcoes || '').split(/[,;\n]/).map(x => x.trim()).filter(x => x && !/^outr[oa]s?(\b|$)/i.test(x)) : []; };
  const tamTxt = n => n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  function desenharMan() {
    const box = $('manLista'); if (!box || !E4 || !fb.admin) return;
    const M = E4.manuaisLegado = E4.manuaisLegado && typeof E4.manuaisLegado === 'object' ? E4.manuaisLegado : {};
    const L = sistemasLegado(), sobra = Object.keys(M).filter(k => !L.includes(k) && (M[k].link || M[k].arq)); // manual de sistema que saiu da lista: continua guardado e aparece aqui para tirar
    box.innerHTML = L.concat(sobra).map(n => { const m = M[n] || {};
      return `<div class="manrow" data-mn="${esc(n)}"><span class="mnome">${esc(n)}${L.includes(n) ? '' : ' <small class="hint">(fora da lista)</small>'}</span>
        <span class="marq">${m.arq ? `📄 <a href="#" data-mver>${esc(m.arq.nome)}</a> · ${tamTxt(m.arq.tamanho || 0)}` : 'sem arquivo'}</span>
        <label class="btn">${m.arq ? 'Trocar arquivo' : 'Anexar manual'}<input type="file" accept=".pdf,application/pdf" hidden data-mf></label>
        <input data-ml type="url" value="${esc(m.link || '')}" placeholder="ou cole um link (https://…)" aria-label="Link do manual de ${esc(n)}">
        ${m.arq || m.link ? '<button type="button" data-mx>Tirar manual</button>' : ''}</div>`; }).join('') || '<p class="hint">O campo Sistema Legado não foi encontrado na seção Conversão de Dados, ou está sem opções.</p>';
  }
  async function subirManual(f) {
    const b64 = await new Promise((ok, err) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = err; r.readAsDataURL(f); });
    const ref = F.doc(F.collection(db, 'manuais_legado')), PART = 700000, partes = Math.max(1, Math.ceil(b64.length / PART));
    for (let i = 0; i < partes; i++) await F.setDoc(F.doc(db, 'manuais_legado', ref.id, 'partes', String(i).padStart(3, '0')), { d: b64.slice(i * PART, (i + 1) * PART) });
    const arq = { id: ref.id, nome: f.name, tipo: f.type || 'application/pdf', tamanho: f.size };
    await F.setDoc(ref, { ...arq, partes, em: F.serverTimestamp(), por: perfil.nome || perfil.email });
    return arq;
  }
  $('manLista').addEventListener('change', async e => {
    const r = e.target.closest('[data-mn]'); if (!r || !E4) return; const n = r.dataset.mn, M = E4.manuaisLegado;
    if (e.target.matches('[data-ml]')) { const v = e.target.value.trim(); if (v && !/^https?:\/\//i.test(v)) { manStatus('O link precisa começar com https://'); e.target.classList.add('erro'); return; } e.target.classList.remove('erro');
      M[n] = { ...(M[n] || {}), link: v }; if (!v) delete M[n].link; if (!M[n].link && !M[n].arq) delete M[n]; marcarE4(); desenharMan(); return; }
    if (!e.target.matches('[data-mf]') || !e.target.files[0]) return; const f = e.target.files[0];
    if (!/pdf/i.test(f.type || f.name)) { manStatus('Use um arquivo PDF.'); return; }
    if (f.size > MAN_MAX) { manStatus('O manual tem ' + tamTxt(f.size) + '. O limite é 15 MB; reduza o PDF ou use um link.'); return; }
    manStatus('Enviando o manual de ' + n + '…');
    try { M[n] = { ...(M[n] || {}), arq: await subirManual(f) }; marcarE4(); desenharMan(); manStatus('Manual de ' + n + ' anexado. Toque em Salvar e publicar para valer no Pré TASK.'); }
    catch (err) { manStatus('Não foi possível enviar o manual (' + (err.code || err.message) + '). Se aparecer "permission-denied", falta publicar a regra de docs/manuais-legado-firestore.rules no Firestore.'); }
  });
  $('manLista').addEventListener('click', async e => {
    const r = e.target.closest('[data-mn]'); if (!r || !E4) return; const n = r.dataset.mn, M = E4.manuaisLegado, m = M[n];
    if (e.target.closest('[data-mx]')) { delete M[n]; marcarE4(); desenharMan(); manStatus('Manual de ' + n + ' tirado. Toque em Salvar e publicar para valer.'); return; }
    if (e.target.closest('[data-mver]') && m && m.arq) { e.preventDefault(); const w = window.open('', '_blank');
      try { const ps = await F.getDocs(F.collection(db, 'manuais_legado', m.arq.id, 'partes')); const b64 = ps.docs.sort((x, y) => x.id.localeCompare(y.id)).map(x => x.data().d).join('');
        const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([u8], { type: m.arq.tipo || 'application/pdf' })); if (w) w.location.href = url; else window.open(url, '_blank'); }
      catch (err) { if (w) w.close(); manStatus('Não foi possível abrir o manual (' + (err.code || err.message) + ').'); } }
  });
  $('btnManSalvar').addEventListener('click', () => $('btnE4Salvar').click());
  $('e4Secoes').addEventListener('change', () => { if (E4) desenharMan(); }); // lista de opções do Sistema Legado editada acima
  // Setor de Validação: em qual tela do Pré TASK a seção aparece (item próprio no menu ou dentro de outra tela)
  const SETOR_ANX = s => /anexo/i.test(s.titulo || '') || (s.campos || []).some(c => c.tipo === 'anexo' && /certificad|pfx|logo/i.test(c.label || ''));
  const SETOR_CONV = s => /convers[aã]o/i.test(s.titulo || '');
  function setorHtml(s, eu, e2) {
    const box = document.createElement('div'); box.className = 'setorsel';
    if (!e2 && SETOR_CONV(s)) { box.innerHTML = '<span>Setor de Validação</span><span class="hint">Fica sempre em Implantação, logo abaixo da Base.</span>'; return box; }
    const secs = (cfgE4().secoes || []).map((x, k) => ({ x, k })).filter(({ x, k }) => (e2 || k !== eu) && !SETOR_CONV(x) && String(x.titulo || '').trim());
    const val = x => x.id || String(x.titulo || '').trim();
    let atual = s.setor;
    if (!atual) { if (e2) { const t = /boleto|banc[aá]ri/i.test(s.titulo || '') && secs.find(({ x }) => /tef|pix/i.test(x.titulo || '')); atual = t ? val(t.x) : 'proprio'; } else atual = SETOR_ANX(s) ? 'base' : 'proprio'; }
    { const al = atual && secs.find(({ x }) => x.antes && String(x.antes).trim() === String(atual).trim() && !secs.some(({ x: y }) => val(y) === atual)); if (al) atual = val(al.x); } // "TEF / PIX" virou TEF
    const ops = [['proprio', 'Item próprio no menu'], ['status', 'Status e datas'], ['base', 'Implantação']].concat(secs.map(({ x }) => [val(x), String(x.titulo).replace(/:\s*$/, '')]));
    box.innerHTML = `<span>Setor de Validação <small class="hint">onde esta seção aparece no Pré TASK</small></span><select data-setor${e2 ? '="e2"' : ''} aria-label="Setor de Validação">${ops.map(([v, t]) => `<option value="${esc(v)}"${v === atual ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    return box;
  }
  document.addEventListener('change', e => {
    const sel = e.target.closest('select[data-setor]'); if (!sel) return; const sec = sel.closest('[data-si]'); if (!sec) return;
    const cfg = sel.dataset.setor === 'e2' ? E2 : E4; if (!cfg) return; cfg.secoes[+sec.dataset.si].setor = sel.value;
    if (cfg === E2) marcarE2(); else marcarE4();
  });
  $('e4Secoes').addEventListener('change', e => { if (!e.target.matches('[data-porfil]') || !E4) return; E4.secoes[+e.target.closest('[data-si]').dataset.si].porFilial = e.target.checked; marcarE4(); });

  /* ---------- Logos das Bandeiras (ADM): publico/bandeiras, lido pelo Pré TASK e pelo Pré-Contrato ---------- */
  const BANDDOC = F.doc(db, 'publico', 'bandeiras');
  const BAND_PADRAO = [{ nome: 'Petrobras', img: 'icons/bandeiras/petrobras.svg' }, { nome: 'Ipiranga', img: 'icons/bandeiras/ipiranga.svg' }, { nome: 'ALE', img: 'icons/bandeiras/ale.svg' }, { nome: 'Shell', img: '' }, { nome: 'Bandeira Branca', img: '' }];
  let BAND = null;
  const bandStatus = t => { $('bandStatus').textContent = t; };
  async function carregarBand() {
    try { const snap = await F.getDoc(BANDDOC); BAND = snap.exists() && snap.data().json ? JSON.parse(snap.data().json) : copia(BAND_PADRAO); bandStatus(snap.exists() ? (snap.data().por ? 'Publicado por ' + snap.data().por + (snap.data().em ? ' em ' + fmtQuando(snap.data().em) : '') + '.' : '') : 'Usando a lista padrão. Ajuste e publique.'); }
    catch (e) { BAND = copia(BAND_PADRAO); }
    desenharBand();
  }
  function desenharBand() {
    if (!BAND || !fb.admin) return; if (E4) desenharPb();
    $('bandLista').innerHTML = BAND.map((b, i) => `<div class="bandrow" data-bi="${i}"><span class="bimg">${b.img ? `<img src="${esc(b.img)}" alt="">` : 'sem imagem'}</span><input data-bn value="${esc(b.nome)}" placeholder="Nome da bandeira" aria-label="Nome da bandeira"><label class="btn">${b.img ? 'Trocar imagem' : 'Escolher imagem'}<input type="file" accept="image/*,.svg" hidden data-bf></label>${b.img ? '<button type="button" data-bx>Tirar imagem</button>' : ''}<button type="button" data-bdel aria-label="Excluir bandeira">✕</button></div>`).join('') || '<p class="hint">Nenhuma bandeira cadastrada.</p>';
  }
  const marcarBand = () => bandStatus('Alterações ainda não publicadas.');
  // Imagem reduzida (até 400x160) para caber no cadastro; SVG pequeno entra como está
  function lerImagem(f) {
    return new Promise((ok, err) => {
      const rd = new FileReader(); rd.onerror = () => err(new Error('leitura'));
      rd.onload = () => { const url = rd.result; if (/svg/i.test(f.type || f.name) && url.length < 150000) return ok(url);
        const im = new Image(); im.onerror = () => err(new Error('imagem')); im.onload = () => { const k = Math.min(1, 400 / im.width, 160 / im.height), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL('image/png')); }; im.src = url; };
      rd.readAsDataURL(f);
    });
  }
  $('bandLista').addEventListener('input', e => { const r = e.target.closest('[data-bi]'); if (!r || !e.target.matches('[data-bn]')) return; BAND[+r.dataset.bi].nome = e.target.value; marcarBand(); });
  $('bandLista').addEventListener('change', async e => { const r = e.target.closest('[data-bi]'); if (!r || !e.target.matches('[data-bf]') || !e.target.files[0]) return; try { BAND[+r.dataset.bi].img = await lerImagem(e.target.files[0]); marcarBand(); desenharBand(); } catch (err) { bandStatus('Não foi possível ler esta imagem.'); } });
  $('bandLista').addEventListener('click', e => { const r = e.target.closest('[data-bi]'); if (!r) return; const i = +r.dataset.bi; if (e.target.closest('[data-bx]')) { BAND[i].img = ''; marcarBand(); desenharBand(); } else if (e.target.closest('[data-bdel]')) { BAND.splice(i, 1); marcarBand(); desenharBand(); } });
  $('btnBandNova').addEventListener('click', () => { if (!BAND) return; BAND.push({ nome: '', img: '' }); desenharBand(); $('bandLista').querySelector('.bandrow:last-child [data-bn]')?.focus(); });
  $('btnBandSalvar').addEventListener('click', async () => {
    if (!BAND || !fb.admin) return;
    const lista = BAND.map(b => ({ nome: String(b.nome || '').trim(), img: b.img || '' })).filter(b => b.nome || b.img);
    if (lista.some(b => !b.nome)) { bandStatus('Informe o nome de cada bandeira.'); const v = [...$('bandLista').querySelectorAll('[data-bn]')].find(i => !i.value.trim()); if (v) sgFalta(v, { msg: 'Falta preencher: nome da bandeira.' }); return; }
    const json = JSON.stringify(lista); if (json.length > 900000) { bandStatus('As imagens ficaram grandes demais. Use imagens menores.'); return; }
    const btn = $('btnBandSalvar'); btn.disabled = true; bandStatus('Publicando…');
    try { const em = new Date().toISOString(); await F.setDoc(BANDDOC, { json, em, por: perfil.nome || perfil.email }); BAND = lista; desenharBand(); bandStatus('Logos publicados em ' + fmtQuando(em) + '.'); }
    catch (err) { bandStatus('Não foi possível publicar (' + (err.code || err.message) + ').'); }
    finally { btn.disabled = false; }
  });

  /* ---------- Módulos do TASK (ADM) ---------- */
  const MODDOC = F.doc(db, 'config', 'modulos');
  const TIPOSM = Object.fromEntries(Object.entries(TIPOS).filter(([k]) => k !== 'arquivo'));
  let modPub = null; // módulos publicados (sem o rascunho), para a coluna Setores no TASK dos Parâmetros Pré TASK
  let MOD = null, modSujo = false, modFiltro = '', modRasc = null, modVer = '', modForcaT = 0; // modVer: data da publicação que esta tela carregou // modRasc: { por, em } quando há rascunho salvo (Salvar parcial) // modFiltro: id do módulo escolhido no filtro ('' = todos)
  // O aviso aparece no topo e também no rodapé de cada módulo (perto do Salvar parcial), para quem está rolado no fim da tela
  const modStatus = t => { $('modStatus').textContent = t; document.querySelectorAll('#modSecoes [data-mparcialst]').forEach(x => { x.textContent = t; }); };
  // Lê os módulos SEMPRE do servidor (1.12.15). Antes usava getDoc, que com o cache local do aparelho pode devolver uma
  // cópia antiga, ou "não existe", sem avisar: a tela abria com os módulos padrão ou com uma versão velha, e publicar dali
  // gravava por cima do que já estava publicado (as alterações "sumiam"). Sem conseguir ler do servidor, a tela não abre para editar.
  const lerModServidor = async () => { let erro; for (let i = 0; i < 3; i++) { try { return await (F.getDocFromServer || F.getDoc)(MODDOC); } catch (e) { erro = e; await new Promise(r => setTimeout(r, 800 * (i + 1))); } } throw erro; };
  function aplicarSnapMod(snap) {
    MOD = snap.exists() && snap.data().json ? JSON.parse(snap.data().json) : copia(window.MODULOS_PADRAO); if (window.modulosCompletar) window.modulosCompletar(MOD);
    modPub = copia(MOD); if (E4) { ligarSetoresE4(); desenharE4(); } // Setores no TASK (Parâmetros Pré TASK) usam os módulos publicados
    if (fb.admin) modStatus(snap.exists() ? (snap.data().por ? 'Publicado por ' + snap.data().por + (snap.data().em ? ' em ' + fmtQuando(snap.data().em) : '') + '.' : '') : 'Usando os módulos padrão. Ajuste e publique.');
    // Rascunho (Salvar parcial): fica no mesmo documento, no campo rascunho, e só vale para o ADM até publicar
    modVer = snap.exists() ? (snap.data().em || '') : '';
    modRasc = snap.exists() && snap.data().rascunho ? { por: snap.data().rascPor || '', em: snap.data().rascEm || '' } : null;
    if (modRasc && fb.admin) { try { MOD = JSON.parse(snap.data().rascunho); if (window.modulosCompletar) window.modulosCompletar(MOD); } catch (e) { modRasc = null; } }
    modSujo = !!modRasc; desenharMod(); if (modRasc) modStatus(rascTxt());
  }
  async function carregarMod() {
    try { aplicarSnapMod(await lerModServidor()); modErro = false; }
    catch (e) {
      MOD = null; modErro = true; $('modSecoes').innerHTML = '<div class="moderro"><p>Não foi possível ler os módulos publicados no servidor' + (e && e.code ? ' (' + esc(e.code) + ')' : '') + '. Para não gravar por cima do que já está publicado, a edição fica bloqueada até a leitura dar certo.</p><button type="button" class="primary" data-modrel="1">Tentar de novo</button></div>';
      modStatus('Sem conexão com o servidor. Os módulos não foram carregados.');
    }
    try { if (lista.length) desenharUsuarios(); } catch (e) {}
    ouvirMod();
  }
  // Acompanha as publicações (outro aparelho ou aba): sem alteração pendente nesta tela, atualiza sozinha
  let unsubModAdm = null, modErro = false;
  function ouvirMod() {
    if (unsubModAdm || !fb.admin || !F.onSnapshot) return;
    unsubModAdm = F.onSnapshot(MODDOC, { includeMetadataChanges: false }, snap => {
      if (!snap || (snap.metadata && snap.metadata.fromCache) || !snap.exists()) return;
      const em = snap.data().em || ''; if (!em || em === modVer) return;
      if (!modSujo && !modRasc && !modErro) { aplicarSnapMod(snap); modStatus('Atualizado com a publicação ' + (snap.data().por ? 'de ' + snap.data().por + ' ' : '') + 'em ' + fmtQuando(em) + '.'); }
      else if (MOD) modStatus('Atenção: os módulos foram publicados ' + (snap.data().por ? 'por ' + snap.data().por + ' ' : '') + 'em ' + fmtQuando(em) + ' em outra tela. Esta tela tem alterações suas ainda não publicadas.');
    }, () => {});
  }
  $('modSecoes').addEventListener('click', e => { if (e.target.closest('[data-modrel]')) { $('modSecoes').innerHTML = '<p class="hint">Carregando…</p>'; carregarMod(); } });
  const rascTxt = () => 'Rascunho salvo' + (modRasc.por ? ' por ' + modRasc.por : '') + (modRasc.em ? ' em ' + fmtQuando(modRasc.em) : '') + '. Ainda não publicado: a equipe continua vendo os módulos publicados.';
  function marcarMod() { modSujo = true; modStatus('Alterações ainda não salvas. Use "Salvar parcial" para guardar sem publicar.'); document.querySelectorAll('#modSecoes [data-mparcialst]').forEach(x => { x.textContent = ''; }); }
  // Salvar parcial: grava o rascunho de todos os módulos (sem publicar). Ao abrir de novo, o rascunho volta até publicar ou descartar.
  async function salvarParcialMod(bt) {
    if (!MOD || !fb.admin) return;
    const quem = perfil.nome || perfil.email, em = new Date().toISOString(), st = bt && bt.parentElement.querySelector('[data-mparcialst]');
    document.querySelectorAll('[data-mparcial],#btnModParcial').forEach(b => { b.disabled = true; }); modStatus('Salvando rascunho…');
    try { await F.setDoc(MODDOC, { rascunho: JSON.stringify(MOD), rascEm: em, rascPor: quem }, { merge: true }); modRasc = { por: quem, em }; modSujo = false; modStatus(rascTxt()); if (st) st.textContent = 'Salvo às ' + new Date(em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + '. Ainda não publicado.'; mostrarDescartar(); }
    catch (err) { modStatus('Não foi possível salvar o rascunho (' + (err.code || err.message) + ').'); }
    finally { document.querySelectorAll('[data-mparcial],#btnModParcial').forEach(b => { b.disabled = false; }); }
  }
  const mostrarDescartar = () => { const b = $('btnModDescartar'); if (b) b.hidden = !modRasc; };
  function desenharMod() {
    if (!MOD || !fb.admin) return;
    MOD.secoes.forEach(s => { s.processos = s.processos || []; s.campos = s.campos || []; });
    exCache = {};
    $('modSecoes').innerHTML = htmlSecoes(MOD, TIPOSM, 'a equipe').replace(/<h2>Seção (\d+) /g, '<h2>Módulo $1 ');
    $('modSecoes').querySelectorAll('.sec[data-si]').forEach(sec => {
      const si = +sec.dataset.si, s = MOD.secoes[si], body = sec.querySelector('.body');
      const pais = MOD.secoes.filter((x, i) => i !== si && !x.pai);
      const pai = document.createElement('div'); pai.className = 'modpai';
      pai.innerHTML = `<span>Este módulo é</span><select data-mpai aria-label="Etapa de outro módulo"><option value="">um módulo principal</option>${pais.map(x => `<option value="${esc(x.id)}"${s.pai === x.id ? ' selected' : ''}>etapa dentro de ${esc(x.titulo)}</option>`).join('')}</select>`;
      body.prepend(pai);
      // Quando o módulo é liberado para a equipe (as etapas seguem o módulo principal)
      if (!s.pai) {
        const lb = s.libera || { tipo: 'pronto' }, val = lb.tipo === 'proc' ? 'proc:' + lb.mid + ':' + lb.pid : lb.tipo;
        const ops = [['pronto', 'quando o TASK fica pronto (Pré TASK completo)'], ['livre', 'sempre liberado']].concat(MOD.secoes.filter((x, i) => i !== si).flatMap(x => (x.processos || []).map(pp => ['proc:' + x.id + ':' + pp.id, 'quando "' + pp.t + '" (' + x.titulo + ') for finalizado'])));
        const li = document.createElement('div'); li.className = 'modpai';
        li.innerHTML = `<span>Liberado para a equipe</span><select data-mlib aria-label="Quando o módulo é liberado">${ops.map(([v, t]) => `<option value="${esc(v)}"${v === val ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
        pai.after(li);
        // 1.13.6: o TASK finaliza sozinho quando todos os setores marcados aqui concluem
        const cf = document.createElement('label'); cf.className = 'modpai modfim';
        cf.innerHTML = `<input type="checkbox" data-mfim${(window.modContaFim ? window.modContaFim(s) : s.id !== 'posvenda') ? ' checked' : ''}><span>Conta para finalizar o TASK <small>o TASK finaliza sozinho quando todos os setores marcados concluem</small></span>`;
        li.after(cf);
      }
      const ds = document.createElement('label'); ds.className = 'moddesc';
      ds.innerHTML = `<span>Responsabilidades do setor <small>aparece no topo do módulo, no TASK</small></span><textarea data-mdesc rows="3" placeholder="Pelo que este setor é responsável e quais são as suas atribuições" aria-label="Responsabilidades do setor">${esc(s.desc != null ? s.desc : (window.MODULO_DESC ? window.MODULO_DESC(s.id) : '') || '')}</textarea>`;
      (body.querySelector('[data-mlib]') ? body.querySelector('[data-mlib]').parentElement : pai).after(ds);
      const pr = document.createElement('div'); pr.className = 'modproc';
      // Tópicos: os processos aparecem agrupados (na ordem dos tópicos; "Sem tópico" no fim). A lista é reordenada
      // na mesma ordem da tela, para as setas e o arrastar trabalharem dentro de cada tópico.
      s.topicos = (s.topicos || []).filter(x => x && x.id);
      const tem = s.topicos.length > 0, grupos = window.procGrupos ? window.procGrupos(s) : [{ id: '', t: '', procs: s.processos }];
      if (tem && !grupos.some(g => !g.id)) grupos.push({ id: '', t: 'Geral', procs: [] });
      s.processos = grupos.flatMap(g => g.procs);
      const ncol = tem ? 7 : 6, topOpts = cur => `<option value=""${cur ? '' : ' selected'}>Sem tópico</option>${s.topicos.map(x => `<option value="${esc(x.id)}"${cur === x.id ? ' selected' : ''}>${esc(x.t || 'Tópico')}</option>`).join('')}`;
      let pi = 0;
      const linhaProc = (x, ini, fim) => { const i = pi++; return `<tr data-pi="${i}"><td class="mdrag"><span class="mhandle" data-mdrag title="Arraste para mudar a ordem ou o tópico" aria-hidden="true">⠿</span></td><td><input data-mp="t" value="${esc(x.t)}" aria-label="Processo"></td><td><input data-mp="resp" value="${esc(x.resp || '')}" placeholder="Ex.: Implantação" aria-label="Responsável padrão"></td><td><input data-mp="prazo" type="number" min="0" value="${esc(x.prazo || '')}" aria-label="Prazo em dias" style="max-width:110px"></td><td class="mtfoto"><label class="chk" title="Exigir foto ao finalizar"><input type="checkbox" data-mpfoto${x.foto ? ' checked' : ''} aria-label="Exigir foto ao finalizar ${esc(x.t)}"><span>Exigir</span></label><button type="button" class="mtpergbt${x.perg ? ' tem' : ''}" data-mpqa title="Pergunta obrigatória (Sim / Não) ao finalizar">${x.perg ? 'Pergunta ✓' : '+ Pergunta'}</button></td>${tem ? `<td class="mtsel"><select data-mptop aria-label="Tópico do processo">${topOpts(x.top && s.topicos.some(y => y.id === x.top) ? x.top : '')}</select></td>` : ''}<td class="a"><button type="button" data-mpa="up" ${i === ini ? 'disabled' : ''} aria-label="Subir">↑</button><button type="button" data-mpa="down" ${i === fim ? 'disabled' : ''} aria-label="Descer">↓</button><button type="button" data-mpa="del" aria-label="Excluir processo">✕</button></td></tr>${x.perg ? pergLinha(x, i) : ''}`; };
      // 1.12.59: pergunta obrigatória ao finalizar (linha logo abaixo do processo)
      const DESC_OPS = [['nunca', 'Nunca'], ['sim', 'Só com Sim'], ['nao', 'Só com Não'], ['sempre', 'Sempre']];
      const pergLinha = (x, i) => `<tr class="mtperg" data-pq="${i}"><td></td><td colspan="${ncol - 1}"><div class="mtpergin"><label>Pergunta ao finalizar (Sim / Não)<input data-mpq="q" value="${esc(x.perg.q || '')}" placeholder="Ex.: Cliente usa certificado A1 ou A3?"></label><label>Pedir descrição quando<select data-mpq="desc">${DESC_OPS.map(([v, t]) => `<option value="${v}"${(x.perg.desc || 'nunca') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label><label>Texto do campo de descrição<input data-mpq="rotulo" value="${esc(x.perg.rotulo || '')}" placeholder="Ex.: Qual certificado e onde está instalado?"></label><button type="button" data-mpqdel title="Tirar a pergunta deste processo">Remover</button></div></td></tr>`;
      const corpo = grupos.map(g => {
        const ini = pi, fim = pi + g.procs.length - 1, ti = s.topicos.findIndex(x => x.id === g.id);
        const cab = !tem ? '' : g.id ? `<tr class="mtop" data-tg="${esc(g.id)}"><td colspan="${ncol}"><div class="mtopin"><span class="mtopico" aria-hidden="true"></span><input data-mtt="${ti}" value="${esc(g.t)}" aria-label="Nome do tópico" placeholder="Nome do tópico"><small>${g.procs.length} processo${g.procs.length === 1 ? '' : 's'}</small><span class="a"><button type="button" data-mta="addp" data-ti="${ti}" title="Novo processo neste tópico">+ Processo</button><button type="button" data-mta="up" data-ti="${ti}" ${ti === 0 ? 'disabled' : ''} aria-label="Subir tópico">↑</button><button type="button" data-mta="down" data-ti="${ti}" ${ti === s.topicos.length - 1 ? 'disabled' : ''} aria-label="Descer tópico">↓</button><button type="button" data-mta="del" data-ti="${ti}" aria-label="Excluir tópico" title="Excluir tópico (os processos ficam sem tópico)">✕</button></span></div></td></tr>`
          : `<tr class="mtop sem" data-tg=""><td colspan="${ncol}"><div class="mtopin"><span class="mtopico" aria-hidden="true"></span><b>Sem tópico</b><small>${g.procs.length ? g.procs.length + ' processo' + (g.procs.length === 1 ? '' : 's') + ' · ' : ''}no card aparece como Geral</small></div></td></tr>`;
        return cab + (g.procs.map(x => linhaProc(x, ini, fim)).join('') || (tem ? `<tr class="mtvazio"><td colspan="${ncol}" class="hint">${g.id ? 'Arraste processos para cá ou escolha este tópico na coluna Tópico.' : 'Todos os processos estão em tópicos.'}</td></tr>` : ''));
      }).join('');
      pr.innerHTML = `<h3>Processos (${s.processos.length})${tem ? `<small>${s.topicos.length} tópico${s.topicos.length === 1 ? '' : 's'}</small>` : ''}</h3><div class="refwrap"><table class="e2tab"><thead><tr><th><span class="sr">Ordem</span></th><th>Processo</th><th>Responsável padrão</th><th>Prazo (dias após a Data da Base)</th><th title="Exigir foto ao finalizar">Foto ao finalizar</th>${tem ? '<th>Tópico</th>' : ''}<th><span class="sr">Ações</span></th></tr></thead><tbody>${corpo || '<tr><td colspan="6" class="hint">Nenhum processo.</td></tr>'}</tbody></table></div><div class="tools"><button type="button" data-mpa="add">+ Processo</button><button type="button" data-mta="add">+ Tópico</button>${tem ? '' : '<span class="hint">Tópicos separam os processos em grupos no card do TASK (ex.: Infra Estrutura, Regra de Negócio).</span>'}</div>`;
      body.appendChild(pr);
      const pc = document.createElement('div'); pc.className = 'modparcial';
      pc.innerHTML = '<span class="hint" role="status" data-mparcialst></span><button type="button" data-mparcial="1" title="Guarda as alterações de todos os módulos sem publicar para a equipe">Salvar parcial</button>';
      body.appendChild(pc);
    });
    filtrarMod(); mostrarDescartar();
  }
  // Filtro por módulo: mostra só o módulo escolhido (pelo id, para seguir o módulo mesmo se ele mudar de nome ou de posição)
  const modNome = s => String(s.titulo || '').trim() || 'Sem nome';
  function modOpcao(s, i) { const pai = s.pai && MOD.secoes.find(x => x.id === s.pai); return `Módulo ${i + 1}: ${modNome(s)}${pai ? ' (etapa de ' + modNome(pai) + ')' : ''}`; }
  function filtrarMod() {
    const sel = $('modFiltro'); if (!sel || !MOD) return;
    if (modFiltro && !MOD.secoes.some(s => s.id === modFiltro)) modFiltro = '';
    sel.innerHTML = '<option value="">Todos os módulos</option>' + MOD.secoes.map((s, i) => `<option value="${esc(s.id)}">${esc(modOpcao(s, i))}</option>`).join('');
    sel.value = modFiltro;
    const mps = $('mpModulo'); if (mps) { mps.innerHTML = sel.innerHTML; mps.value = modFiltro; }
    const alvo = modFiltro && MOD.secoes.find(s => s.id === modFiltro), dica = $('mpDica');
    if (dica) dica.textContent = alvo ? `Exportar, importar e o modelo valem só para o módulo ${modNome(alvo)}. Na importação, linhas de outros módulos ficam de fora. Nada vai para a equipe antes de publicar.` : 'Escolha o módulo: exportar, importar e o modelo valem só para ele. Em Todos os módulos, a planilha traz todos. Nada vai para a equipe antes de publicar.';
    $('modSecoes').querySelectorAll('.sec[data-si]').forEach(sec => { sec.hidden = !!modFiltro && MOD.secoes[+sec.dataset.si].id !== modFiltro; });
    $('modFiltroInfo').textContent = modFiltro ? 'Mostrando 1 de ' + MOD.secoes.length + ' módulos.' : MOD.secoes.length + ' módulos.';
  }
  $('modFiltro').addEventListener('change', e => { modFiltro = e.target.value; filtrarMod(); });
  $('mpModulo').addEventListener('change', e => { modFiltro = e.target.value; filtrarMod(); $('mpStatus').textContent = ''; }); // a planilha segue o mesmo módulo do filtro da tela
  ligarSecoes($('modSecoes'), () => MOD, marcarMod, desenharMod);
  // Nome do módulo alterado: atualiza o texto no filtro sem redesenhar a tela
  $('modSecoes').addEventListener('input', e => { if (!MOD || e.target.dataset.s !== 'titulo') return; const si = +e.target.closest('[data-si]').dataset.si, op = $('modFiltro').querySelector(`option[value="${CSS.escape(MOD.secoes[si].id)}"]`); if (op) op.textContent = modOpcao(MOD.secoes[si], si); });
  $('modSecoes').addEventListener('input', e => { const t = e.target; if (MOD && t.matches('[data-mdesc]')) { MOD.secoes[+t.closest('[data-si]').dataset.si].desc = t.value; marcarMod(); return; } if (MOD && t.matches('[data-mtt]')) { const tp = MOD.secoes[+t.closest('[data-si]').dataset.si].topicos[+t.dataset.mtt]; if (tp) { tp.t = t.value; marcarMod(); const op = t.closest('table').querySelectorAll(`option[value="${CSS.escape(tp.id)}"]`); op.forEach(o => { o.textContent = t.value || 'Tópico'; }); } return; } if (!MOD || !t.dataset.mp) return; const s = MOD.secoes[+t.closest('[data-si]').dataset.si]; s.processos[+t.closest('[data-pi]').dataset.pi][t.dataset.mp] = t.value; marcarMod(); });
  // Pergunta ao finalizar: criar / remover e editar os campos
  $('modSecoes').addEventListener('click', e => {
    if (!MOD) return; const a = e.target.closest('[data-mpqa]'), d = e.target.closest('[data-mpqdel]'); if (!a && !d) return;
    const s = MOD.secoes[+e.target.closest('[data-si]').dataset.si], tr = e.target.closest('tr'), i = a ? +tr.dataset.pi : +tr.dataset.pq, p = s && s.processos[i]; if (!p) return;
    if (a) { if (!p.perg) p.perg = { q: '', desc: 'nunca', rotulo: '' }; } else delete p.perg;
    marcarMod(); desenharMod();
    if (a) { const si = MOD.secoes.indexOf(s), inp = $('modSecoes').querySelector(`.sec[data-si="${si}"] [data-pq="${i}"] [data-mpq="q"]`); if (inp) inp.focus(); }
  });
  const pergCampo = e => { const t = e.target; if (!MOD || !t.matches('[data-mpq]')) return; const s = MOD.secoes[+t.closest('[data-si]').dataset.si], p = s && s.processos[+t.closest('[data-pq]').dataset.pq]; if (!p || !p.perg) return; p.perg[t.dataset.mpq] = t.value; marcarMod(); };
  $('modSecoes').addEventListener('input', pergCampo); $('modSecoes').addEventListener('change', pergCampo);
  $('modSecoes').addEventListener('change', e => { if (MOD && e.target.matches('[data-mfim]')) { MOD.secoes[+e.target.closest('[data-si]').dataset.si].contaFim = e.target.checked; marcarMod(); return; } if (MOD && e.target.matches('[data-mpfoto]')) { const p = MOD.secoes[+e.target.closest('[data-si]').dataset.si].processos[+e.target.closest('[data-pi]').dataset.pi]; if (e.target.checked) p.foto = true; else delete p.foto; marcarMod(); return; } if (MOD && e.target.matches('[data-mptop]')) { const s = MOD.secoes[+e.target.closest('[data-si]').dataset.si], p = s.processos[+e.target.closest('[data-pi]').dataset.pi]; p.top = e.target.value; s.processos.splice(s.processos.indexOf(p), 1); s.processos.push(p); marcarMod(); desenharMod(); return; } if (MOD && e.target.matches('[data-mlib]')) { const s = MOD.secoes[+e.target.closest('[data-si]').dataset.si], [tipo, mid, pid] = e.target.value.split(':'); s.libera = tipo === 'proc' ? { tipo, mid, pid } : { tipo }; marcarMod(); return; } if (!MOD || !e.target.matches('[data-mpai]')) return; const s = MOD.secoes[+e.target.closest('[data-si]').dataset.si]; s.pai = e.target.value; if (s.pai) MOD.secoes.forEach(x => { if (x.pai === s.id) x.pai = ''; }); marcarMod(); desenharMod(); });
  $('modSecoes').addEventListener('click', e => {
    const bt = e.target.closest('[data-mta]');
    if (bt && MOD) {
      const s = MOD.secoes[+bt.closest('[data-si]').dataset.si], a = bt.dataset.mta, T = s.topicos = s.topicos || [], i = +bt.dataset.ti;
      if (a === 'add') { const nid = 't' + Date.now().toString(36); T.push({ id: nid, t: 'Novo tópico' }); marcarMod(); desenharMod(); const si = MOD.secoes.indexOf(s), inp = $('modSecoes').querySelector(`.sec[data-si="${si}"] [data-mtt="${T.length - 1}"]`); if (inp) { inp.focus(); inp.select(); } return; }
      if (!T[i]) return;
      if (a === 'addp') s.processos.push({ id: 'p' + Date.now().toString(36), t: 'Novo processo', resp: '', prazo: '', top: T[i].id });
      else if (a === 'del') { const tid = T[i].id; T.splice(i, 1); s.processos.forEach(p => { if (p.top === tid) p.top = ''; }); }
      else { const j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= T.length) return; [T[i], T[j]] = [T[j], T[i]]; }
      marcarMod(); desenharMod(); return;
    }
    const b = e.target.closest('[data-mpa]'); if (!b || !MOD) return; const s = MOD.secoes[+b.closest('[data-si]').dataset.si], a = b.dataset.mpa;
    if (a === 'add') s.processos.push({ id: 'p' + Date.now().toString(36), t: 'Novo processo', resp: '', prazo: '' });
    else { const i = +b.closest('[data-pi]').dataset.pi, L = s.processos; if (a === 'del') L.splice(i, 1); else { const j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]]; } }
    marcarMod(); desenharMod();
  });
  // Arrastar a linha pela alça ⠿ (mouse e toque); as setas continuam como alternativa
  $('modSecoes').addEventListener('pointerdown', e => {
    const h = e.target.closest('[data-mdrag]'); if (!h || !MOD) return; e.preventDefault();
    const tr = h.closest('tr'), tb = tr.parentElement, s = MOD.secoes[+tr.closest('[data-si]').dataset.si];
    tr.classList.add('arrastando');
    const mover = ev => { const rows = [...tb.children].filter(r => r !== tr && (r.dataset.pi != null || r.dataset.tg != null || r.classList.contains('mtvazio'))); const alvo = rows.find(r => { const b = r.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; }); if (alvo) { if (alvo !== tr.nextElementSibling) tb.insertBefore(tr, alvo); } else if (tb.lastElementChild !== tr) tb.appendChild(tr); };
    const soltar = () => { window.removeEventListener('pointermove', mover); window.removeEventListener('pointerup', soltar); window.removeEventListener('pointercancel', soltar); tr.classList.remove('arrastando');
      // A linha de tópico acima do processo diz em qual tópico ele ficou
      let cur = null, mudouTop = false; const ordem = [];
      [...tb.children].forEach(r => { if (r.dataset.tg != null) { cur = r.dataset.tg; return; } const n = +r.dataset.pi; if (isNaN(n) || r.dataset.pi == null) return; ordem.push(n); if (cur !== null && (s.processos[n].top || '') !== cur) { s.processos[n].top = cur; mudouTop = true; } });
      if (mudouTop || ordem.some((n, i) => n !== i)) { s.processos = ordem.map(i => s.processos[i]); marcarMod(); } desenharMod(); };
    window.addEventListener('pointermove', mover); window.addEventListener('pointerup', soltar); window.addEventListener('pointercancel', soltar);
  });
  $('btnModNovo').addEventListener('click', () => { if (!MOD) return; const nid = 'm' + Date.now().toString(36); if (modFiltro) modFiltro = nid; MOD.secoes.push({ id: nid, titulo: 'Novo módulo', pai: '', libera: { tipo: 'pronto' }, campos: [], processos: [{ id: 'p' + Date.now().toString(36), t: 'Novo processo', resp: '', prazo: '' }] }); marcarMod(); desenharMod(); });
  let modResetT = 0;
  $('btnModPadrao').addEventListener('click', () => { if (!fb.admin) return; // Restaurar padrão: só ADM
    if (Date.now() - modResetT > 4000) { modResetT = Date.now(); modStatus('Clique de novo para confirmar: os módulos voltam ao padrão (só vale depois de publicar).'); return; }
    modResetT = 0; MOD = copia(window.MODULOS_PADRAO); marcarMod(); desenharMod();
  });
  $('modSecoes').addEventListener('click', e => { const b = e.target.closest('[data-mparcial]'); if (b) salvarParcialMod(b); });
  $('btnModParcial').addEventListener('click', e => salvarParcialMod(null));
  let modDescT = 0;
  $('btnModDescartar').addEventListener('click', async () => {
    if (!fb.admin || !modRasc) return;
    if (Date.now() - modDescT > 4000) { modDescT = Date.now(); modStatus('Clique de novo para descartar o rascunho e voltar aos módulos publicados.'); return; }
    modDescT = 0;
    try { await F.updateDoc(MODDOC, { rascunho: F.deleteField(), rascEm: F.deleteField(), rascPor: F.deleteField() }); modRasc = null; await carregarMod(); modStatus('Rascunho descartado. Mostrando os módulos publicados.'); }
    catch (err) { modStatus('Não foi possível descartar o rascunho (' + (err.code || err.message) + ').'); }
  });
  $('btnModSalvar').addEventListener('click', async () => {
    if (!MOD || !fb.admin) return;
    if (MOD.secoes.some(s => !String(s.titulo || '').trim()) || MOD.secoes.some(s => (s.processos || []).some(x => !String(x.t || '').trim())) || MOD.secoes.some(s => (s.topicos || []).some(x => !String(x.t || '').trim())) || MOD.secoes.flatMap(s => s.campos).some(c => !String(c.label || '').trim())) {
      modStatus('Não publicado: todo módulo, tópico, campo e processo precisa de um nome.');
      // Leva até o primeiro nome vazio (mostra todos os módulos se o filtro estiver escondendo)
      const vazio = [...$('modSecoes').querySelectorAll('[data-s="titulo"],[data-mp="t"],[data-mtt],[data-f="label"]')].find(i => !i.value.trim());
      if (vazio) { const sec = vazio.closest('.sec'); if (sec && sec.hidden) { modFiltro = ''; filtrarMod(); } if (window.sgFalta) window.sgFalta(vazio, { msg: 'Falta o nome.' }); else vazio.focus(); }
      return;
    }
    MOD.secoes.forEach(s => { if (s.desc == null) s.desc = window.MODULO_DESC ? window.MODULO_DESC(s.id) : ''; s.desc = String(s.desc).trim(); }); const btn = $('btnModSalvar'); btn.disabled = true; modStatus('Publicando…');
    try {
      // Outra tela (outro aparelho ou aba aberta antes) publicou depois que esta carregou: publicar daqui apagaria aquela alteração
      const atual = await lerModServidor(), verAtual = atual.exists() ? (atual.data().em || '') : '';
      if (verAtual && verAtual !== modVer && Date.now() - modForcaT > 8000) { modForcaT = Date.now(); modStatus('Atenção: os módulos foram publicados ' + (atual.data().por ? 'por ' + atual.data().por + ' ' : '') + 'em ' + fmtQuando(verAtual) + ', depois que esta tela foi aberta. Publicar daqui apaga aquela alteração. Use "Salvar parcial" e recarregue o app para ver a versão nova, ou toque de novo em Publicar em até 8 segundos para substituir mesmo assim.'); return; }
      modForcaT = 0; const em = new Date().toISOString(); const js = JSON.stringify(MOD); await F.setDoc(MODDOC, { json: js, em, por: perfil.nome || perfil.email }); modVer = em;
      // Confere no servidor que ficou gravado
      const conf = await lerModServidor().catch(() => null);
      if (!conf || !conf.exists() || conf.data().json !== js) { modStatus('A publicação não foi confirmada pelo servidor. Verifique a internet e publique de novo.'); return; }
      modSujo = false; modRasc = null; mostrarDescartar(); modStatus('Módulos publicados em ' + fmtQuando(em) + '. Valem para todos os cards do TASK.'); }
    catch (err) { modStatus('Não foi possível publicar (' + (err.code || err.message) + ').'); }
    finally { btn.disabled = false; }
  });
  ligarSecoes($('e4Secoes'), () => E4, marcarE4, desenharE4);
  $('btnE4Secao').addEventListener('click', () => { if (!E4) return; E4.secoes.push({ id: 's' + Date.now().toString(36), titulo: 'Nova seção', campos: [{ k: 'c' + Date.now().toString(36), label: 'Novo campo', tipo: 'texto', req: false, show: true, custom: true }] }); marcarE4(); desenharE4(); });
  let e4ResetT = 0;
  $('btnE4Padrao').addEventListener('click', () => { if (!fb.admin) return; // Restaurar padrão: só ADM
    if (Date.now() - e4ResetT > 4000) { e4ResetT = Date.now(); e4Status('Clique de novo para confirmar: o formulário volta ao padrão (só vale depois de publicar).'); return; }
    e4ResetT = 0; E4 = copia(window.ETAPA4_PADRAO); marcarE4(); desenharE4();
  });
  $('btnE4Salvar').addEventListener('click', async () => {
    if (!E4 || !fb.admin) return;
    if (E4.secoes.flatMap(s => s.campos).some(c => !String(c.label || '').trim()) || E4.secoes.some(s => !String(s.titulo || '').trim())) { e4Status('Todo campo e toda seção precisam de um nome.'); return; }
    if ((E4.perguntasBandeira || []).some(g => (g.campos || []).length && !String(g.bandeira || '').trim())) { e4Status('Informe o nome da bandeira em Perguntas por bandeira.'); return; }
    if ((E4.perguntasBandeira || []).some(g => (g.campos || []).some(c => !String(c.label || '').trim()))) { e4Status('Toda pergunta da bandeira precisa de um texto.'); return; }
    delete E4.bandPergMudou; delete E4.appTerceirosMudou; delete E4.concCartoesMudou; delete E4.concAdqMudou; delete E4.imgLinhaMudou; delete E4.legadoMudou; delete E4.pixMudou; delete E4.pixGposMudou; delete E4.app99Mudou; delete E4.pixColMudou; delete E4.pixArgoMudou; delete E4.argoLinkMudou; delete E4.pixDadosOpcMudou;
    E4.secoes.forEach(s => (s.campos || []).forEach(c => { delete c.setoresAuto; })); // publicar = o ADM conferiu os setores sugeridos
    const btn = $('btnE4Salvar'); btn.disabled = true; e4Status('Publicando…');
    try {
      // 1.12.15.002: em 15/12 a tela abriu o modelo padrão por falha de conexão e um Publicar gravou o padrão por cima do formulário
      // de todos. Só publica se esta tela carregou a versão do servidor e se ninguém publicou outra depois
      if (!e4Ok) { e4Status('Esta tela não conseguiu carregar o formulário publicado, então não publica (apagaria o formulário de todos). Feche e abra o app e tente de novo.'); return; }
      let srv; try { srv = await (F.getDocFromServer || F.getDoc)(E4DOC); } catch (err) { e4Status('Sem conexão com o servidor para conferir o formulário publicado. Verifique a internet e publique de novo.'); return; }
      const verSrv = srv.exists() && srv.data().json ? String(srv.data().em || '') : '';
      if (verSrv !== e4Ver) { e4Status('O formulário publicado no servidor ' + (srv.exists() && srv.data().por ? '(por ' + srv.data().por + (srv.data().em ? ' em ' + fmtQuando(srv.data().em) : '') + ') ' : '') + 'não é o que esta tela abriu. Feche e abra o app para ver a versão atual antes de publicar.'); return; }
      const em = new Date().toISOString();
      await F.setDoc(E4DOC, { json: JSON.stringify(E4), em, por: perfil.nome || perfil.email });
      e4Ver = em; e4Sujo = false; e4Status('Formulário publicado em ' + fmtQuando(em) + '. Vale para todas as propostas.');
    } catch (err) { e4Status('Não foi possível publicar (' + (err.code || err.message) + ').'); }
    finally { btn.disabled = false; }
  });
  $('btnE2Secao').addEventListener('click', () => { if (!E2) return; E2.secoes.push({ id: 's' + Date.now().toString(36), titulo: 'Nova seção', campos: [{ k: 'c' + Date.now().toString(36), label: 'Novo campo', tipo: 'texto', req: false, show: true, custom: true }] }); marcarE2(); desenharE2(); });
  let e2ResetT = 0;
  $('btnE2Padrao').addEventListener('click', () => { if (!fb.admin) return; // Restaurar padrão: só ADM
    if (Date.now() - e2ResetT > 4000) { e2ResetT = Date.now(); e2Status('Clique de novo para confirmar: o formulário volta ao padrão (só vale depois de publicar).'); return; }
    e2ResetT = 0; E2 = copia(window.ETAPA2_PADRAO); marcarE2(); desenharE2();
  });
  $('btnE2Salvar').addEventListener('click', async () => {
    if (!E2 || !fb.admin) return;
    const vazio = E2.secoes.flatMap(s => s.campos).find(c => !String(c.label || '').trim());
    if (vazio || E2.secoes.some(s => !String(s.titulo || '').trim())) { e2Status('Todo campo e toda seção precisam de um nome.'); return; }
    const btn = $('btnE2Salvar'); btn.disabled = true; e2Status('Publicando…');
    try {
      const em = new Date().toISOString();
      await F.setDoc(E2DOC, { json: JSON.stringify(E2), em, por: perfil.nome || perfil.email });
      try { localStorage.setItem('argo-etapa2-cfg', JSON.stringify(E2)); } catch (_) {}
      e2Sujo = false; e2Status('Formulário publicado em ' + fmtQuando(em) + '. Vale para todos os links do Pré-Contrato.');
    } catch (err) { e2Status('Não foi possível publicar (' + (err.code || err.message) + ').'); }
    finally { btn.disabled = false; }
  });
  $('btnE2Ver').addEventListener('click', () => {
    const dados = { c: '', r: '', v: vendAssin(perfil.nome || '', null), w: dig(perfil.fone), n: 'EXEMPLO' };
    const b = btoa(unescape(encodeURIComponent(JSON.stringify(dados)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    if (e2Sujo) e2Status('Atenção: a visualização mostra a versão publicada. Publique para ver as alterações.');
    window.open(baseUrl('dados.html') + '#d=' + b, '_blank');
  });

  /* ---------- Parâmetros do contrato (ADM) ---------- */
  const E3DOC = F.doc(db, 'publico', 'etapa3');
  let E3 = null, e3Sujo = false;
  const e3Status = t => { $('e3Status').textContent = t; };
  const E3CAMPOS = { e3Msg: 'msgEnvio', e3Titulo: 'titulo', e3Aceite: 'textoAceite', e3Final: 'final', e3Modelo: 'modelo' };
  async function carregarE3() {
    try {
      const snap = await F.getDoc(E3DOC);
      E3 = snap.exists() && snap.data().json ? JSON.parse(snap.data().json) : copia(window.ETAPA3_PADRAO);
      e3Status(snap.exists() ? (snap.data().por ? 'Publicado por ' + snap.data().por + (snap.data().em ? ' em ' + fmtQuando(snap.data().em) : '') + '.' : '') : 'Usando o modelo provisório. Cole o seu contrato, preencha os dados da Argo e publique.');
    } catch (e) { E3 = copia(window.ETAPA3_PADRAO); e3Status('Não foi possível carregar o contrato publicado; mostrando o padrão.'); }
    desenharE3();
  }
  function marcarE3() { e3Sujo = true; e3Status('Alterações ainda não publicadas.'); }
  function desenharE3() {
    if (!E3) return;
    E3.argo = { ...window.ETAPA3_PADRAO.argo, ...(E3.argo || {}) };
    Object.entries(E3CAMPOS).forEach(([id, k]) => { $(id).value = E3[k] ?? window.ETAPA3_PADRAO[k] ?? ''; });
    document.querySelectorAll('[data-argo]').forEach(el => { el.value = E3.argo[el.dataset.argo] || ''; });
    previewMsgE3(); desenharMarcadores(); desenharMarcaE3(); desenharAssE3();
  }
  /* 1.12.10.031: assinatura do representante da Argo (E3.argo.assinatura, JPEG 900x135 em dataURL) para a página de
     assinaturas do contrato aceito. Sem imagem, o PDF escreve o nome do representante em letra cursiva. */
  const repArgoE3 = () => String((E3 && E3.argo && E3.argo.representante) || 'Rodrigo Grillo Policastro').split(/\s*[,(–—]|\s+-\s+/)[0].trim() || 'Argo Sistemas';
  function cursivaE3(nome) {
    const c = document.createElement('canvas'); c.width = 900; c.height = 135; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 135); g.scale(0.75, 0.75);
    g.fillStyle = '#1b2b4a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let t = 72; do { g.font = `600 ${t}px "Dancing Script", "Segoe Script", "Brush Script MT", cursive`; t -= 4; } while (g.measureText(nome).width > 1120 && t > 28);
    g.fillText(nome, 600, 90); return c.toDataURL('image/jpeg', 0.85);
  }
  function desenharAssE3() {
    const a = E3 && E3.argo && E3.argo.assinatura, img = $('e3AssImg');
    img.src = a || cursivaE3(repArgoE3()); img.title = a ? 'Imagem da assinatura' : 'Sem imagem: nome em letra cursiva';
    $('e3AssDel').hidden = !a; $('e3AssCarregar').textContent = a ? 'Trocar assinatura' : 'Carregar assinatura';
  }
  $('e3ArgoRep').addEventListener('input', () => { if (E3 && !E3.argo.assinatura) desenharAssE3(); });
  $('e3AssFile').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f || !E3) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { e3Status('Use uma imagem PNG ou JPG.'); return; }
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        // recorta as sobras (fundo branco ou transparente) e centraliza num retângulo 900x135 com fundo branco
        const k0 = Math.min(1, 1600 / Math.max(im.width, im.height)), c0 = document.createElement('canvas');
        c0.width = Math.max(1, Math.round(im.width * k0)); c0.height = Math.max(1, Math.round(im.height * k0));
        const g0 = c0.getContext('2d'); g0.fillStyle = '#fff'; g0.fillRect(0, 0, c0.width, c0.height); g0.drawImage(im, 0, 0, c0.width, c0.height);
        const px = g0.getImageData(0, 0, c0.width, c0.height).data; let x0 = c0.width, y0 = c0.height, x1 = -1, y1 = -1;
        for (let y = 0; y < c0.height; y++) for (let x = 0; x < c0.width; x++) { const i = (y * c0.width + x) * 4; if (px[i] + px[i + 1] + px[i + 2] < 600) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
        if (x1 < 0) { e3Status('Não encontrei a assinatura nessa imagem. Use uma foto com a assinatura escura em papel branco.'); return; }
        const bw = x1 - x0 + 1, bh = y1 - y0 + 1, c = document.createElement('canvas'); c.width = 900; c.height = 135;
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 135);
        const k = Math.min(860 / bw, 125 / bh); g.drawImage(c0, x0, y0, bw, bh, (900 - bw * k) / 2, (135 - bh * k) / 2, bw * k, bh * k);
        E3.argo.assinatura = c.toDataURL('image/jpeg', 0.88);
        marcarE3(); desenharAssE3(); e3Status('Assinatura carregada. Toque em Salvar e publicar contrato para valer nos contratos aceitos.');
      };
      im.onerror = () => e3Status('Não consegui ler essa imagem. Tente outro arquivo PNG ou JPG.');
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  });
  $('e3AssDel').addEventListener('click', () => { if (!E3) return; delete E3.argo.assinatura; marcarE3(); desenharAssE3(); e3Status('Imagem removida: o contrato volta a usar o nome do representante em letra cursiva. Toque em Salvar e publicar contrato para valer.'); });
  // Marca d'água (E3.marca = { img, w, h, opac, tam }): vai junto no contrato publicado
  function desenharMarcaE3() {
    const m = E3 && E3.marca && E3.marca.img ? E3.marca : null;
    const img = $('e3MdImg');
    img.hidden = !m; $('e3MdVazio').hidden = !!m; $('e3MdDel').hidden = !m; $('e3MdAjustes').hidden = !m;
    $('e3MdCarregar').textContent = m ? 'Trocar logo' : 'Carregar logo';
    if (!m) { img.removeAttribute('src'); return; }
    if (img.getAttribute('src') !== m.img) img.src = m.img;
    const op = Math.round((m.opac || 0.1) * 100), tam = Math.round((m.tam || 0.6) * 100);
    $('e3MdOpac').value = op; $('e3MdOpacV').textContent = op + '%';
    $('e3MdTam').value = tam; $('e3MdTamV').textContent = tam + '%';
    img.style.opacity = m.opac || 0.1; img.style.width = tam + '%';
  }
  $('e3MdFile').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f || !E3) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { e3Status('Use uma imagem PNG ou JPG.'); return; }
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        // reduz para caber no contrato publicado e no PDF (que tem limite de tamanho)
        let url = '', w = 0, h = 0;
        for (const max of [900, 640, 420]) {
          const k = Math.min(1, max / Math.max(im.width, im.height));
          const c = document.createElement('canvas'); c.width = w = Math.max(1, Math.round(im.width * k)); c.height = h = Math.max(1, Math.round(im.height * k));
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          url = c.toDataURL('image/png'); if (url.length <= 260000) break;
        }
        if (url.length > 260000) { e3Status('Essa imagem ficou grande demais. Use um logo mais simples ou menor.'); return; }
        const ant = E3.marca || {};
        E3.marca = { img: url, w, h, opac: ant.opac || 0.1, tam: ant.tam || 0.6 };
        marcarE3(); desenharMarcaE3(); e3Status('Marca d\'água carregada. Confira em Ver exemplo em PDF e toque em Salvar e publicar contrato.');
      };
      im.onerror = () => e3Status('Não consegui ler essa imagem. Tente outro arquivo PNG ou JPG.');
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  });
  $('e3MdDel').addEventListener('click', () => { if (!E3) return; delete E3.marca; marcarE3(); desenharMarcaE3(); e3Status('Marca d\'água removida. Toque em Salvar e publicar contrato para valer.'); });
  $('e3MdOpac').addEventListener('input', e => { if (!E3 || !E3.marca) return; E3.marca.opac = Number(e.target.value) / 100; marcarE3(); desenharMarcaE3(); });
  $('e3MdTam').addEventListener('input', e => { if (!E3 || !E3.marca) return; E3.marca.tam = Number(e.target.value) / 100; marcarE3(); desenharMarcaE3(); });
  function previewMsgE3() {
    if (!perfil) return;
    $('e3MsgPrev').textContent = 'Exemplo: ' + msgEtapa3({ contato: 'Pedro', cliente: 'POSTO EXEMPLO LTDA', numero: '261118-AB12' }, baseUrl('contrato.html') + '#…');
  }
  function desenharMarcadores() {
    const cfg2 = E2 || window.ETAPA2_PADRAO;
    const grupos = [
      ['Proposta', [['numero', 'Nº da proposta'], ['data_extenso', 'Data de hoje por extenso'], ['data', 'Data de hoje'], ['data_proposta', 'Data da proposta'], ['cliente', 'Cliente (proposta)'], ['contato', 'Contato'], ['vendedor', 'Vendedor'], ['aprovado_por', 'Quem aprovou'], ['aprovado_cargo', 'Cargo de quem aprovou'],
        ['total_licencas', 'Total licenças'], ['total_mensalidade', 'Total mensalidade'], ['total_deslocamento', 'Deslocamento'], ['itens_licencas', 'Lista de licenças'], ['itens_mensalidades', 'Lista de mensalidades'], ['pagamento_licencas', 'Pagamento das licenças'], ['pagamento_implantacao', 'Pagamento da implantação']]],
      ['Montados automaticamente', [['endereco_cliente', 'Endereço completo do cliente'], ['cidade_cliente', 'Cidade/UF do cliente'], ['rg_responsavel', 'RG do responsável'], ['endereco_responsavel', 'Endereço do responsável']]],
      ['Argo (contratada)', [['argo_razao', 'Razão social'], ['argo_cnpj', 'CNPJ'], ['argo_endereco', 'Endereço'], ['argo_representante', 'Representante'], ['argo_foro', 'Foro'], ['argo_pix', 'Chave PIX']]],
      ...(cfg2.secoes || []).map(s => ['Pré-Contrato · ' + s.titulo, (s.campos || []).filter(c => c.tipo !== 'arquivo').map(c => [c.k, c.label])])
    ];
    $('e3Marc').innerHTML = grupos.filter(g => g[1].length).map(([t, ms]) => `<div class="mg">${esc(t)}</div>` + ms.map(([k, l]) => `<button type="button" data-mk="${esc(k)}" title="{${esc(k)}}">${esc(l)}</button>`).join('')).join('');
  }
  $('tabE3').addEventListener('click', () => { if (E3) desenharMarcadores(); });
  Object.keys(E3CAMPOS).forEach(id => $(id).addEventListener('input', e => { if (!E3) return; E3[E3CAMPOS[id]] = e.target.value; marcarE3(); if (id === 'e3Msg') previewMsgE3(); }));
  document.querySelectorAll('[data-argo]').forEach(el => el.addEventListener('input', () => { if (!E3) return; E3.argo[el.dataset.argo] = el.value; marcarE3(); }));
  $('e3Marc').addEventListener('click', e => {
    const k = e.target.closest('[data-mk]')?.dataset.mk; if (!k || !E3) return;
    const ta = $('e3Modelo'), ins = '{' + k + '}', i = ta.selectionStart ?? ta.value.length, j = ta.selectionEnd ?? i;
    ta.value = ta.value.slice(0, i) + ins + ta.value.slice(j); ta.focus(); ta.selectionStart = ta.selectionEnd = i + ins.length;
    E3.modelo = ta.value; marcarE3();
  });
  let e3ResetT = 0;
  $('btnE3Padrao').addEventListener('click', () => { if (!fb.admin) return; // Restaurar padrão: só ADM
    if (Date.now() - e3ResetT > 4000) { e3ResetT = Date.now(); e3Status('Clique de novo para confirmar: o modelo volta ao provisório (só vale depois de publicar).'); return; }
    e3ResetT = 0; const argo = E3 && E3.argo, marca = E3 && E3.marca; E3 = copia(window.ETAPA3_PADRAO); if (argo) E3.argo = argo; if (marca) E3.marca = marca; marcarE3(); desenharE3();
  });
  $('btnE3Salvar').addEventListener('click', async () => {
    if (!E3 || !fb.admin) return;
    if (!String(E3.modelo || '').trim()) { e3Status('O modelo do contrato não pode ficar vazio.'); return; }
    const btn = $('btnE3Salvar'); btn.disabled = true; e3Status('Publicando…');
    try {
      const em = new Date().toISOString();
      await F.setDoc(E3DOC, { json: JSON.stringify(E3), em, por: perfil.nome || perfil.email });
      e3Sujo = false; e3Status('Contrato publicado em ' + fmtQuando(em) + '. Vale para os próximos contratos gerados.');
    } catch (err) { e3Status('Não foi possível publicar (' + (err.code || err.message) + ').'); }
    finally { btn.disabled = false; }
  });
  $('btnE3Ver').addEventListener('click', () => {
    if (!E3) return;
    const ex = props.find(p => p.e2Em) || null, janela = window.open('', '_blank');
    const gerar = async () => {
      let V;
      if (ex) V = await valoresContrato(ex);
      else V = { numero: 'EXEMPLO', razao: 'POSTO EXEMPLO LTDA', cnpj: '00.000.000/0001-00', data_extenso: 'data de hoje' };
      const texto = preencherModelo(E3.modelo, V);
      await window.contratoPdfLogo(logoAtual());
      const doc = window.contratoPdf({ titulo: E3.titulo, texto, numero: V.numero, logo: logoAtual(), logoW: CFG.logoW, logoH: CFG.logoH, marca: marcaContrato() });
      const url = URL.createObjectURL(doc.output('blob'));
      if (janela && !janela.closed) janela.location.href = url; else { const l = document.createElement('a'); l.href = url; l.download = 'Contrato exemplo.pdf'; l.click(); }
      e3Status(ex ? 'Exemplo gerado com os dados da proposta nº ' + ex.numero + ' (nada foi enviado).' : 'Exemplo gerado sem dados: nenhuma proposta com Pré-Contrato recebido ainda.');
    };
    gerar().catch(err => { if (janela) janela.close(); e3Status('Não foi possível gerar o exemplo (' + (err.code || err.message) + ').'); });
  });

  /* ---------- Usuários (ADM) ---------- */
  let unsub = null, lista = [];
  const uStatus = t => { $('uStatus').textContent = t };
  function ouvirUsuarios() {
    if (unsub) return;
    unsub = F.onSnapshot(F.collection(db, 'usuarios'), qs => {
      lista = qs.docs.map(d => ({ uid: d.id, ...d.data() })).filter(u => !u.excluido).sort((a, b) => (pend(b) - pend(a)) || String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
      todosUsr = Object.fromEntries(qs.docs.map(d => [d.id, { uid: d.id, ...d.data() }])); usrOk = true;
      desenharUsuarios(); desenharRevendas(); contarInativosLogo();
      try { desenharPropostas(); } catch (_) { /* o quadro ainda não abriu */ }
    }, () => uStatus('Não foi possível carregar a lista de usuários.'));
  }
  A.onAuthStateChanged(auth, u => { if (!u && unsub) { unsub(); unsub = null; } if (!u) { todosUsr = {}; usrOk = false; inatCont = {}; Object.keys(vinc).forEach(k => delete vinc[k]); trf = null; avisoExc = ''; } });

  /* 1.12.10.014: Desativar usuário (desligamento), exclusão só sem vínculos e transferência de registros para outra pessoa.
     Desativado = ativo false + desativado true: corta o acesso como o Bloquear, mas sai da lista do dia a dia (filtro Situação).
     Vínculos de uma pessoa: propostas e contratos (owner), leads do CRM (owner, com as demonstrações dentro), TASKs (responsável
     do cadastro, do Start ou vendedor do Start) e gerência de revenda. Despesas e roteiros são histórico pessoal: não bloqueiam a
     exclusão e não são transferidos. Com vínculos, Excluir fica bloqueado: o ADM desativa e transfere.
     Contas bloqueadas, desativadas ou excluídas com registros em aberto aparecem num aviso no alto de Usuários e, para o ADM,
     com uma etiqueta nos cards de Propostas (window.sgContaInativa). */
  let todosUsr = {}, usrOk = false, inatCont = {}, inatT = 0, inatChave = '';
  const vinc = {}, lendoV = new Set(); // uid -> vínculos lidos (lerVinculos), refeitos depois de transferir
  let trf = null, avisoExc = ''; // trf: { uid, onde: 'card' | 'aviso', dest, modo: 'abertos' | 'todos', sel: {prop, ct, lead, task, rev}, enviando }
  const situacaoU = u => !u ? 'excluida' : u.excluido ? 'excluida' : u.desativado ? 'desativada' : u.pendente === true && u.ativo !== true ? 'pend' : u.ativo ? 'ativa' : 'bloqueada';
  const SIT_NOME = { excluida: 'Conta excluída', desativada: 'Conta desativada', bloqueada: 'Conta bloqueada' };
  window.sgContaInativa = uid => { if (!usrOk || !uid || !fb.admin) return ''; const s = situacaoU(todosUsr[uid]); return SIT_NOME[s] ? s : ''; };
  window.sgContaInativaNome = s => SIT_NOME[s] || '';
  const nomeUsr = uid => { const u = todosUsr[uid]; return u ? (u.nome || u.email || 'Sem nome') : 'Usuário removido'; };
  const dtBr = ts => { const d = ts && ts.toDate ? ts.toDate() : ts && ts.seconds ? new Date(ts.seconds * 1000) : null; return d ? d.toLocaleDateString('pt-BR') : ''; };
  const demoAtiva = d => d && ['agendada', 'confirmada'].includes(d.status || 'agendada') && String(d.data || '') >= hojeIso();
  const vendsStartT = t => Array.isArray(t.startVends) ? t.startVends.filter(v => v && v.uid) : t.startVend && t.startVend.uid ? [t.startVend] : [];
  const taskDe = (t, uid) => (t.respCadastro && t.respCadastro.uid === uid) || (t.respStart && t.respStart.uid === uid) || vendsStartT(t).some(v => v.uid === uid);
  const taskAberta = t => !t.finManual && !t.suspenso && t.status !== 'fin';
  async function lerVinculos(uid) {
    const col = n => F.collection(db, n);
    const [ps, ls, ts, ds, rs] = await Promise.all([
      F.getDocs(F.query(col('propostas'), F.where('owner', '==', uid))),
      F.getDocs(F.query(col('crm'), F.where('owner', '==', uid))),
      F.getDocs(col('tasks')).catch(() => null),
      F.getDocs(F.query(col('despesas'), F.where('uid', '==', uid))).catch(() => null),
      F.getDocs(F.query(col('roteiros'), F.where('owner', '==', uid))).catch(() => null)
    ]);
    const v = {
      props: ps.docs.map(d => ({ id: d.id, ...d.data() })),
      leads: ls.docs.map(d => ({ id: d.id, ...d.data() })),
      tasks: ts ? ts.docs.map(d => ({ id: d.id, ...d.data() })).filter(t => taskDe(t, uid)) : [],
      hist: (ds ? ds.size : 0) + (rs ? rs.size : 0), em: Date.now()
    };
    vinc[uid] = v; return v;
  }
  // Registros de cada grupo, conforme o modo (só os em aberto ou todos)
  function gruposVinc(uid, modo) {
    const v = vinc[uid]; if (!v) return null;
    const todos = modo === 'todos';
    const leads = v.leads.filter(l => todos || l.etapa !== 'perdido');
    return {
      prop: v.props.filter(p => !p.ctAceitoEm && (todos || !propEncerrada(p))),
      ct: v.props.filter(p => !!p.ctAceitoEm),
      lead: leads, demos: leads.reduce((n, l) => n + (l.demos || []).filter(demoAtiva).length, 0),
      task: v.tasks.filter(t => todos || taskAberta(t)),
      rev: revendas.filter(r => ehGerente(r, uid)),
      hist: v.hist
    };
  }
  const totalBloqueio = uid => { const g = gruposVinc(uid, 'todos'); return g ? g.prop.length + g.ct.length + g.lead.length + g.task.length + g.rev.length : 0; };
  const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
  function resumoVinc(g, comHist) {
    if (!g) return '';
    const it = [g.prop.length && plural(g.prop.length, 'proposta', 'propostas'), g.ct.length && plural(g.ct.length, 'contrato', 'contratos'), g.lead.length && plural(g.lead.length, 'lead', 'leads'),
      g.demos && plural(g.demos, 'demonstração', 'demonstrações'), g.task.length && plural(g.task.length, 'TASK', 'TASKs'), g.rev.length && ('gerente de ' + g.rev.map(r => r.nome).join(', '))].filter(Boolean);
    if (comHist && g.hist) it.push(`<small>${plural(g.hist, 'despesa ou roteiro', 'despesas e roteiros')} (histórico)</small>`);
    return it.join(' · ');
  }
  // Aviso no alto de Usuários: contas bloqueadas, desativadas ou excluídas que ainda têm registros em aberto (propostas, contratos, leads, gerência)
  function contarInativosLogo() { clearTimeout(inatT); inatT = setTimeout(() => contarInativos().catch(e => console.warn('contas inativas', e.code || e)), 1200); }
  async function contarInativos(forcar) {
    const uids = Object.values(todosUsr).filter(u => ['excluida', 'desativada', 'bloqueada'].includes(situacaoU(u))).map(u => u.uid).sort();
    const chave = uids.join(',') + '|' + revendas.map(r => gerentesDe(r).join('+')).join(',');
    if (!forcar && chave === inatChave) { desenharAvisoInat(); return; }
    inatChave = chave;
    const cont = {};
    uids.forEach(uid => { cont[uid] = { prop: 0, ct: 0, lead: 0, demo: 0, rev: revendas.filter(r => ehGerente(r, uid)).map(r => r.nome) }; });
    for (let i = 0; i < uids.length; i += 30) {
      const pedaco = uids.slice(i, i + 30);
      const [ps, ls] = await Promise.all([F.getDocs(F.query(F.collection(db, 'propostas'), F.where('owner', 'in', pedaco))), F.getDocs(F.query(F.collection(db, 'crm'), F.where('owner', 'in', pedaco)))]);
      ps.forEach(d => { const p = d.data(), c = cont[p.owner]; if (!c) return; if (p.ctAceitoEm) c.ct++; else if (!propEncerrada(p)) c.prop++; });
      ls.forEach(d => { const l = d.data(), c = cont[l.owner]; if (!c || l.etapa === 'perdido') return; c.lead++; c.demo += (l.demos || []).filter(demoAtiva).length; });
    }
    inatCont = Object.fromEntries(Object.entries(cont).filter(([, c]) => c.prop + c.ct + c.lead + c.rev.length > 0));
    desenharAvisoInat();
  }
  function desenharAvisoInat() {
    const box = $('uInat'); if (!box) return;
    const ids = Object.keys(inatCont).filter(uid => todosUsr[uid] || inatCont[uid]).sort((a, b) => nomeUsr(a).localeCompare(nomeUsr(b), 'pt-BR'));
    if (!ids.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = `<p><b>Registros em contas bloqueadas, desativadas ou excluídas.</b> A equipe não vê estes registros enquanto estiverem nessas contas: transfira para quem vai cuidar deles.</p><ul>${ids.map(uid => {
      const c = inatCont[uid], u = todosUsr[uid], s = situacaoU(u);
      const quando = s === 'desativada' ? ' em ' + dtBr(u.desativadoEm) : s === 'excluida' && u && u.excluidoEm ? ' em ' + dtBr(u.excluidoEm) : '';
      const it = [c.prop && plural(c.prop, 'proposta', 'propostas'), c.ct && plural(c.ct, 'contrato', 'contratos'), c.lead && plural(c.lead, 'lead', 'leads'), c.demo && plural(c.demo, 'demonstração', 'demonstrações'), c.rev.length && 'gerente de ' + c.rev.join(', ')].filter(Boolean).join(' · ');
      const aberto = trf && trf.uid === uid && trf.onde === 'aviso';
      return `<li data-uid="${esc(uid)}"><span><b>${esc(nomeUsr(uid))}</b> <small>· ${esc((SIT_NOME[s] || 'conta ativa').replace('Conta ', '').toLowerCase())}${esc(quando)}</small></span><span>${it}</span><button type="button" class="primary" data-a="trfabrir" data-onde="aviso"${aberto ? ' aria-pressed="true"' : ''}>Transferir registros</button>${aberto ? trfHtml(uid) : ''}</li>`;
    }).join('')}</ul>`;
  }
  // Pessoas que podem receber os registros: liberadas e não desativadas
  const destinos = uid => lista.filter(u => u.uid !== uid && u.ativo === true && !u.desativado)
    .map(u => ({ uid: u.uid, nome: u.nome || u.email || 'Sem nome', rev: (revendas.find(r => r.id === u.revenda) || {}).nome || '' }));
  function trfHtml(uid) {
    if (!trf || trf.uid !== uid) return '';
    const nome = nomeUsr(uid);
    if (!vinc[uid]) return `<div class="utrf"><h4>Transferir registros de ${esc(nome)}</h4><p class="hint">Carregando os registros…</p></div>`;
    const g = gruposVinc(uid, trf.modo), ds = destinos(uid), dest = ds.find(d => d.uid === trf.dest), nd = dest ? dest.nome : 'a pessoa escolhida';
    const linhas = [
      ['prop', 'Propostas' + (trf.modo === 'todos' ? '' : ' em andamento'), trf.modo === 'todos' ? 'Inclusive as perdidas e as versões antigas' : 'Salvas, enviadas e aprovadas sem contrato', g.prop.length],
      ['ct', 'Contratos', 'O cliente continua com o mesmo contrato; muda só o vendedor responsável', g.ct.length],
      ['lead', 'Leads do CRM' + (trf.modo === 'todos' ? '' : ' em aberto'), (g.demos ? plural(g.demos, 'demonstração agendada', 'demonstrações agendadas') + ', ' : '') + 'com o histórico de contatos', g.lead.length],
      ['task', 'TASKs' + (trf.modo === 'todos' ? '' : ' em andamento'), 'Responsável do cadastro, do Start ou vendedor do Start', g.task.length],
      ['rev', 'Gerente da revenda' + (g.rev.length ? ' ' + g.rev.map(r => r.nome).join(', ') : ''), `${nd} passa a ser gerente no lugar`, g.rev.length]
    ];
    const n = linhas.reduce((s, l) => s + (trf.sel[l[0]] && l[3] ? l[3] : 0), 0);
    return `<div class="utrf" data-trf-uid="${esc(uid)}"><h4>Transferir registros de ${esc(nome)}</h4>
      <div class="lin"><label class="ulab">Passar para<select data-trf="dest"><option value="">Escolha a pessoa</option>${ds.map(d => `<option value="${esc(d.uid)}"${d.uid === trf.dest ? ' selected' : ''}>${esc(d.nome)}${d.rev ? ' · ' + esc(d.rev) : ''}</option>`).join('')}</select></label>
      <label class="ulab">Quais registros<select data-trf="modo"><option value="abertos"${trf.modo === 'abertos' ? ' selected' : ''}>Só os em aberto (recomendado)</option><option value="todos"${trf.modo === 'todos' ? ' selected' : ''}>Todos, inclusive encerrados</option></select></label></div>
      <ul class="utrfl">${linhas.map(([k, t, sub, q]) => `<li${q ? '' : ' class="fixo"'}><input type="checkbox" data-trf="sel" data-g="${k}"${q && trf.sel[k] ? ' checked' : ''}${q ? '' : ' disabled'} aria-label="${esc(t)}"><span>${esc(t)}<small>${esc(sub)}</small></span><b class="n">${q}</b></li>`).join('')}
        <li class="fixo"><input type="checkbox" disabled aria-label="Despesas e roteiros"><span>Despesas e roteiros<small>Ficam com ${esc(nome)}: são histórico pessoal (reembolso e quilometragem)</small></span><b class="n">${g.hist}</b></li></ul>
      <p class="hint">Cada proposta e lead recebe uma anotação "Transferido de ${esc(nome)} para ${esc(nd)}". A transferência fica no Log de eventos (Administração › Manutenção do app).</p>
      <div class="acts"><button type="button" class="primary" data-a="trfok"${n && dest && !trf.enviando ? '' : ' disabled'}>${trf.enviando ? 'Transferindo…' : n ? 'Transferir ' + plural(n, 'registro', 'registros') : 'Nada para transferir'}</button><button type="button" data-a="trfcanc">Cancelar</button></div></div>`;
  }
  function avisoExcHtml(u) {
    const g = gruposVinc(u.uid, 'todos'); if (!g) return '';
    const it = [['Propostas', g.prop.length], ['Contratos', g.ct.length], ['Leads do CRM', g.lead.length], ['Demonstrações agendadas', g.demos], ['TASKs', g.task.length]].filter(x => x[1]);
    return `<div class="uaviso"><p><b>Não dá para excluir ${esc(u.nome || u.email)}:</b> a pessoa tem registros no sistema. Excluir faria esses registros sumirem para a equipe.</p>
      <ul>${it.map(([t, n]) => `<li><span>${t}</span><b>${n}</b></li>`).join('')}${g.rev.map(r => `<li><span>Gerente da revenda</span><b>${esc(r.nome)}</b></li>`).join('')}</ul>
      <p>Em caso de desligamento, <b>desative</b> o usuário (corta o acesso e mantém tudo) e <b>transfira os registros</b> para outra pessoa. Depois de transferir, a exclusão fica liberada.</p>
      <div class="acts">${u.desativado ? '<button type="button" class="primary" data-a="trfabrir">Transferir registros</button>' : '<button type="button" class="primary" data-a="destrf">Desativar e transferir registros</button><button type="button" data-a="desativar">Só desativar</button>'}<button type="button" data-a="exccanc">Cancelar</button></div></div>`;
  }
  async function abrirTrf(uid, onde) {
    if (trf && trf.uid === uid && trf.onde === onde) { trf = null; redesenharTrf(); return; }
    trf = { uid, onde, dest: '', modo: 'abertos', sel: { prop: true, ct: true, lead: true, task: true, rev: true } };
    avisoExc = ''; redesenharTrf();
    try { await lerVinculos(uid); } catch (err) { uStatus('Não foi possível ler os registros (' + (err.code || 'erro') + ').'); trf = null; }
    redesenharTrf();
    const el = document.querySelector(`[data-trf-uid="${CSS.escape(uid)}"]`); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  const redesenharTrf = () => { desenharUsuarios(); desenharAvisoInat(); };
  async function transferir() {
    const uid = trf.uid, dest = todosUsr[trf.dest], g = gruposVinc(uid, trf.modo); if (!dest || !g) return;
    const de = nomeUsr(uid), para = dest.nome || dest.email || '', quem = perfil.nome || perfil.email || '', agora = new Date().toISOString();
    const nota = `Transferido de ${de} para ${para} em ${new Date().toLocaleDateString('pt-BR')} por ${quem}.`;
    const ops = [], cont = {};
    const pr = trf.sel.prop ? g.prop : [], ct = trf.sel.ct ? g.ct : [];
    pr.concat(ct).forEach(p => ops.push([F.doc(db, 'propostas', p.id), { owner: dest.uid, vendedor: para, vendedorFone: dig(dest.fone), vendedorAntes: p.vendedor || de, vendedorMudadoEm: F.serverTimestamp(), vendedorMudadoPor: quem, transferidoDe: uid }]));
    (trf.sel.lead ? g.lead : []).forEach(l => ops.push([F.doc(db, 'crm', l.id), { owner: dest.uid, vendedor: para, notas: F.arrayUnion({ tipo: 'Anotação', texto: nota, em: agora, por: quem }), alterado: F.serverTimestamp(), alteradoPor: quem }]));
    const troca = r => r && r.uid === uid ? { uid: dest.uid, nome: para } : r;
    (trf.sel.task ? g.task : []).forEach(t => {
      const d = {};
      if (t.respCadastro && t.respCadastro.uid === uid) d.respCadastro = troca(t.respCadastro);
      if (t.respStart && t.respStart.uid === uid) d.respStart = troca(t.respStart);
      if (Array.isArray(t.startVends) && t.startVends.some(v => v && v.uid === uid)) d.startVends = t.startVends.map(troca).filter((v, i, a) => !v || a.findIndex(x => x && x.uid === v.uid) === i);
      if (t.startVend && t.startVend.uid === uid) d.startVend = troca(t.startVend);
      if (Object.keys(d).length) ops.push([F.doc(db, 'tasks', t.id), d]);
    });
    (trf.sel.rev ? g.rev : []).forEach(r => ops.push([F.doc(db, 'revendas', r.id), { ...camposGerentes([...new Set(gerentesDe(r).map(x => x === uid ? dest.uid : x))]), atualizado: F.serverTimestamp() }]));
    cont.propostas = pr.length; cont.contratos = ct.length; cont.leads = trf.sel.lead ? g.lead.length : 0; cont.tasks = trf.sel.task ? g.task.length : 0; cont.revendas = trf.sel.rev ? g.rev.length : 0;
    trf.enviando = true; redesenharTrf();
    try {
      for (let i = 0; i < ops.length; i += 400) { const lote = F.writeBatch(db); ops.slice(i, i + 400).forEach(([ref, d]) => lote.update(ref, d)); await lote.commit(); }
      try { window.sgLog?.('acao', `Transferiu registros de ${de} para ${para}`, { de: uid, para: dest.uid, modo: trf.modo, ...cont }); } catch (_) { /* só log */ }
      const n = ops.length; trf = null; delete vinc[uid];
      await new Promise(r => setTimeout(r, 300)); // espera as revendas atualizadas chegarem pela escuta
      await lerVinculos(uid).catch(() => {});
      redesenharTrf(); contarInativos(true).catch(() => {});
      const resto = totalBloqueio(uid);
      uStatus(`${plural(n, 'registro transferido', 'registros transferidos')} de ${de} para ${para}.` + (vinc[uid] ? resto ? ` Ainda ${resto === 1 ? 'resta 1 registro' : 'restam ' + resto + ' registros'} com ${de} (encerrados ou não marcados).` : (todosUsr[uid] && !todosUsr[uid].excluido ? ` ${de} não tem mais registros vinculados: a exclusão está liberada.` : '') : ''));
    } catch (err) { trf.enviando = false; redesenharTrf(); uStatus('A transferência parou no meio (' + (err.code || err.message) + '). Abra de novo e transfira o que faltou.'); delete vinc[uid]; }
  }
  // Para outras telas (ex.: Log do sistema › Inconsistências): abre a transferência já com a pessoa de origem (e o destino, se vier)
  window.sgTransferirRegistros = async ({ deUid, paraUid } = {}) => {
    if (!fb.admin || !deUid) return false;
    $('tabUsers').click();
    const u = lista.find(x => x.uid === deUid);
    let onde = 'card';
    if (u) { ['ufBusca', 'ufRev', 'ufUf', 'ufPerfil'].forEach(id => { $(id).value = ''; }); $('ufSit').value = 'todos'; }
    else { onde = 'aviso'; if (!inatCont[deUid]) inatCont[deUid] = { prop: 0, ct: 0, lead: 0, demo: 0, rev: [] }; }
    trf = null; await abrirTrf(deUid, onde);
    if (paraUid && trf && destinos(deUid).some(d => d.uid === paraUid)) { trf.dest = paraUid; redesenharTrf(); }
    return true;
  };
  async function desativar(u) {
    await F.updateDoc(F.doc(db, 'usuarios', u.uid), { ativo: false, desativado: true, desativadoEm: F.serverTimestamp(), desativadoPor: perfil.nome || perfil.email || '' });
    if (stAberta === u.uid) stAberta = null;
  }

  const fotosU = {};
  const pend = u => u.pendente === true && u.ativo !== true ? 1 : 0;
  // Entrar como (só ADM): não aparece para outro ADM; o 1º toque arma, o 2º entra
  const ehAdmU = u => u.papel === 'adm' || (Array.isArray(u.papeis) && u.papeis.includes('adm'));
  const primeiroNome = u => String(u.nome || u.email || '').trim().split(/\s+/)[0];
  let comoArm = {};
  const UF_NOMES = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' }, UFS = Object.keys(UF_NOMES);
  // Filtros da lista: revenda, estado de atuação (o da revenda) e perfil (o gerente é quem está marcado como gerente de uma revenda)
  // Estados de atuação de um usuário = os da revenda dele (sem revenda, nenhum)
  const estadosU = u => estadosDaRevenda(u.revenda && revendas.find(r => r.id === u.revenda));
  const papeisDe = u => Array.isArray(u.papeis) && u.papeis.length ? u.papeis : [['adm', 'task', 'fin', 'dir'].includes(u.papel) ? u.papel : 'vendedor'];
  /* 1.12.10.016: a revenda é obrigatória só para quem é Vendedor (e não é Administrador). Quem é só TASK e/ou Administrador e não está
     numa revenda é da Equipe interna Argo: etiqueta própria e opção no filtro Revenda. "Sem revenda" mostra só os vendedores sem revenda
     (ou com revenda apagada), que são o problema de verdade (mesma regra da aba Inconsistências do Log). */
  const precisaRev = u => papeisDe(u).includes('vendedor') && !papeisDe(u).includes('adm');
  const revOk = u => !!u.revenda && revendas.some(r => r.id === u.revenda);
  /* 1.12.21.006 (pedido do Diego): quem está numa revenda pode ser também da Equipe interna Argo (usuarios/{uid}.equipeArgo = true).
     Continua na revenda (equipe, metas e vendas da revenda) e ganha o que a Equipe interna Argo tem no TASK. Mesma regra em firestore.rules (interno) e task.js. */
  const eqArgoU = u => u.equipeArgo === true && revOk(u);
  const internoU = u => (!precisaRev(u) && !revOk(u)) || eqArgoU(u);
  const semRevU = u => precisaRev(u) && !revOk(u);
  window.sgEquipeInterna = internoU;
  // Pesquisa por nome: sem diferença de acento ou maiúscula; cada palavra digitada precisa aparecer no nome, em qualquer ordem
  const nzU = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const filtroU = () => ({ q: nzU($('ufBusca').value), rev: $('ufRev').value, uf: $('ufUf').value, perfil: $('ufPerfil').value, sit: $('ufSit') ? $('ufSit').value : '' });
  function passaFiltro(u, f) {
    if (f.sit === 'des' ? !u.desativado : f.sit !== 'todos' && u.desativado) return false;
    if (f.q) { const n = nzU(u.nome); if (!f.q.split(/\s+/).every(p => n.includes(p))) return false; }
    if (f.rev === '-' ? !semRevU(u) : f.rev === 'int' ? !internoU(u) : f.rev && u.revenda !== f.rev) return false;
    if (f.uf && !estadosU(u).includes(f.uf)) return false;
    if (f.perfil === 'gerente') return revendas.some(r => ehGerente(r, u.uid));
    if (f.perfil && !papeisDe(u).includes(f.perfil)) return false;
    return true;
  }
  function opcoesFiltro() {
    const sel = $('ufRev'), v = sel.value;
    const f0 = filtroU(), base = lista.filter(u => passaFiltro(u, { ...f0, q: '', rev: '', uf: '', perfil: '' })); // contagens dentro da Situação escolhida
    const nSem = base.filter(semRevU).length, nInt = base.filter(internoU).length;
    // 1.12.13.004: cada revenda leva os Estados de atuação (data-ufs) para a lista mostrar bandeira + sigla na frente (sel-bandeiras.js)
    sel.innerHTML = `<option value="">Todas</option><option value="-" data-ico="sem">Vendedor sem revenda (${nSem})</option><option value="int" data-ico="argo">Equipe interna Argo (${nInt})</option>` + revendas.map(r => `<option value="${esc(r.id)}" data-ufs="${esc(estadosDaRevenda(r).join(','))}">${esc(r.nome)} (${base.filter(u => u.revenda === r.id).length})</option>`).join('');
    sel.value = [...sel.options].some(o => o.value === v) ? v : '';
    if (window.sgSelBandeiras) window.sgSelBandeiras(sel);
    const su = $('ufUf'); if (su.options.length < 2) su.innerHTML = '<option value="">Todos</option>' + UFS.map(uf => `<option value="${uf}">${uf} · ${UF_NOMES[uf]}</option>`).join('');
  }
  ['ufSit', 'ufRev', 'ufUf', 'ufPerfil'].forEach(id => $(id).addEventListener('change', () => desenharUsuarios()));
  $('ufBusca').addEventListener('input', () => desenharUsuarios());
  $('ufLimpar').addEventListener('click', () => { ['ufBusca', 'ufSit', 'ufRev', 'ufUf', 'ufPerfil'].forEach(id => { $(id).value = ''; }); desenharUsuarios(); });
  /* 1.12.60: senha temporária definida pelo ADM. Desde 1.12.14.003 o servidor aplica na hora (functions/index.js: senhaTemporaria).
     Reserva: sem o servidor, o app grava o pedido em senhasTemp/{uid} (só ADM lê e grava) e marca trocarSenha; o robô do GitHub Actions
     (scripts/contas/senhas-temporarias.mjs) aplica a senha no Firebase Authentication e apaga o pedido — o agendamento do GitHub atrasa horas. No próximo acesso, com a senha temporária, a pessoa cria a própria senha (tela Crie a sua senha). */
  let stAberta = null;
  const gerarSenha = () => { const L = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789', a = new Uint32Array(10); crypto.getRandomValues(a); return [...a].map(n => L[n % L.length]).join(''); };
  const senhaTempHtml = u => `<div class="usenhatemp"><b>Senha temporária para ${esc(u.nome || u.email || '')}</b>
    <div class="usenhalin">${window.olhoSenha ? window.olhoSenha(`<input type="password" data-stsenha value="${esc(gerarSenha())}" minlength="6" autocomplete="new-password" aria-label="Senha temporária">`) : `<input type="text" data-stsenha value="${esc(gerarSenha())}" minlength="6" aria-label="Senha temporária">`}<button type="button" data-a="stgerar">Gerar outra</button><button type="button" class="primary" data-a="stsalvar">Salvar senha temporária</button><button type="button" data-a="stcanc">Cancelar</button></div>
    <small class="hint">Passe esta senha para a pessoa. Ela vale assim que você salvar. No próximo acesso, com essa senha, a pessoa cria a própria senha.</small></div>`;
  function desenharUsuarios() {
    opcoesFiltro();
    const f = filtroU(), ativo = !!(f.q || f.rev || f.uf || f.perfil || f.sit);
    ['ufBusca', 'ufSit', 'ufRev', 'ufUf', 'ufPerfil'].forEach(id => $(id).classList.toggle('ativo', !!$(id).value.trim()));
    $('ufLimpar').hidden = !ativo;
    const vis = lista.filter(u => passaFiltro(u, f));
    const np = lista.filter(pend).length, nd = lista.filter(u => u.desativado).length;
    $('uCount').textContent = (ativo ? vis.length + ' de ' : '') + lista.length + (lista.length === 1 ? ' usuário' : ' usuários') + (np ? ` · ${np} aguardando liberação` : '') + (nd ? ` · ${nd} desativado${nd === 1 ? '' : 's'}` : '');
    // A pesquisa só achou gente desativada, que a Situação padrão esconde: avisa onde ver
    const nDes = !vis.length && f.q && !f.sit ? lista.filter(u => passaFiltro(u, { ...f, sit: 'des' })).length : 0;
    if (!vis.length) { $('usersBody').innerHTML = `<p class="uvazio">${lista.length ? f.sit === 'des' ? f.q ? 'Nenhum usuário desativado com esses filtros.' : 'Nenhum usuário desativado.' : nDes ? `Nenhum usuário ativo ou bloqueado com esse nome. ${nDes === 1 ? 'Há 1 desativado' : 'Há ' + nDes + ' desativados'}: veja em Situação › Desativados.` : 'Nenhum usuário com esses filtros.' : 'Nenhum usuário cadastrado.'}</p>`; return; }
    vis.filter(u => u.desativado && !vinc[u.uid] && !lendoV.has(u.uid)).forEach(u => { lendoV.add(u.uid); lerVinculos(u.uid).then(() => desenharUsuarios()).catch(() => {}).finally(() => lendoV.delete(u.uid)); });
    $('usersBody').innerHTML = vis.map(u => {
      const eu = perfil && u.uid === perfil.uid, des = !!u.desativado;
      return `<div class="ucard${pend(u) ? ' upend' : ''}" data-uid="${esc(u.uid)}">
        <div class="ucol0">${fotosU[u.uid] ? `<img class="ufoto" src="${fotosU[u.uid]}" alt="Foto de ${esc(u.nome)}">` : `<span class="ufoto" title="${fotosU[u.uid] === '' ? 'Ainda não enviou a foto' : 'Carregando'}"></span>`}</div>
        <div class="ucol1"><label class="ulab">Nome<input data-f="nome" value="${esc(u.nome)}" aria-label="Nome"></label><span class="umail">${esc(u.email)}</span></div>
        <label class="ulab ucol2">Telefone<input data-f="fone" value="${esc(u.fone)}" aria-label="Telefone" inputmode="tel"></label>
        <div class="ucol3"><span class="ulabt">Perfil</span>${(() => { const ps = Array.isArray(u.papeis) && u.papeis.length ? u.papeis : [['adm', 'task', 'fin', 'dir'].includes(u.papel) ? u.papel : 'vendedor']; return `<div class="upapeis">${[['vendedor', 'Vendedor'], ['task', 'TASK'], ['fin', 'Financeiro Argo'], ['dir', 'Diretoria'], ['adm', 'Administrador']].map(([k, l]) => `<label class="uchip"><input type="checkbox" data-papel="${k}"${ps.includes(k) ? ' checked' : ''}${eu ? ' disabled' : ''}> ${l}</label>`).join('')}</div>${!ehAdmU(u) && window.sgAcessos ? window.sgAcessos.selHtml(u) : ''}${cupomHtml(u)}`; })()}${(() => { const ss = Array.isArray(u.setores) ? u.setores : [], top = ((MOD || window.MODULOS_PADRAO || {}).secoes || []).filter(m => !m.pai); return top.length ? `<span class="ulabt" style="display:block;margin-top:8px">Setor no TASK</span><div class="upapeis">${top.map(m => `<label class="uchip"><input type="checkbox" data-setor="${esc(m.id)}"${ss.includes(m.id) ? ' checked' : ''}> ${esc(m.titulo)}</label>`).join('')}</div>` : ''; })()}${revendas.length ? `<label class="ulab urev${semRevU(u) ? ' falta' : ''}" style="margin-top:8px">Revenda${semRevU(u) ? ' <span class="urevfalta">obrigatória para vendedor</span>' : ''}<select data-rev aria-label="Revenda"><option value=""${precisaRev(u) ? '' : ' data-ico="argo"'}>${precisaRev(u) ? 'Escolha a revenda' : 'Equipe interna Argo'}</option>${revendas.map(r => `<option value="${esc(r.id)}" data-ufs="${esc(estadosDaRevenda(r).join(','))}"${u.revenda === r.id ? ' selected' : ''}>${esc(r.nome)}${ehGerente(r, u.uid) ? ' (gerente)' : ''}</option>`).join('')}</select></label>${revOk(u) ? `<label class="uchip ueqargo" title="Continua na revenda e também faz parte da Equipe interna Argo"><input type="checkbox" data-eqargo${u.equipeArgo === true ? ' checked' : ''}> Também é da Equipe interna Argo</label>` : ''}${(() => { if (!papeisDe(u).includes('vendedor') || papeisDe(u).includes('adm')) return ''; const es = estadosU(u); if (!es.length && !u.revenda) return ''; return `<p class="uufrev">${es.length ? `<span class="ulabt">Estados de atuação <small class="uufn">da revenda</small></span><span class="uufrevl">${es.map(uf => `<span class="tabuf" title="${UF_NOMES[uf] || uf}"><img src="icons/uf/${uf.toLowerCase()}.png" alt="">${uf}</span>`).join('')}</span>` : `<span class="hint">${u.revenda ? 'A revenda ainda não tem Estados de atuação.' : 'Sem revenda: fica sem Estado de atuação.'}</span>`}</p>`; })()}` : ''}</div>
        <div class="ucol4">${internoU(u) ? `<span class="pill int" title="${eqArgoU(u) ? 'Está numa revenda e também na Equipe interna Argo' : 'Só TASK e/ou Administrador: não precisa de revenda'}">Equipe interna Argo</span>` : ''}<span class="pill ${des ? 'des' : u.ativo ? '' : pend(u) ? 'pend' : 'off'}">${des ? 'Desativado' + (dtBr(u.desativadoEm) ? ' em ' + dtBr(u.desativadoEm) : '') : u.ativo ? 'Liberado' : pend(u) ? 'Aguardando liberação' : 'Bloqueado'}</span>${eu ? '<span class="hint">você</span>' : ''}</div>
        <div class="uacts">${eu ? '' : des
          ? `<button type="button" class="primary" data-a="trfabrir"${trf && trf.uid === u.uid && trf.onde === 'card' ? ' aria-pressed="true"' : ''}>Transferir registros</button><button type="button" data-a="reativar" title="Volta a liberar o acesso">Reativar</button><button type="button" data-a="excluir" class="danger${vinc[u.uid] && totalBloqueio(u.uid) ? ' udis' : ''}"${vinc[u.uid] && totalBloqueio(u.uid) ? ' title="Tem registros vinculados: transfira antes de excluir"' : ''}>Excluir</button>`
          : `<button type="button" data-a="toggle"${pend(u) ? ' class="primary"' : ''}>${u.ativo ? 'Bloquear' : 'Liberar'}</button>${pend(u) ? '' : '<button type="button" data-a="desativar" title="Para desligamento: corta o acesso, mantém os registros e tira a pessoa da lista do dia a dia">Desativar</button>'}<button type="button" data-a="excluir" class="danger"${avisoExc === u.uid ? ' aria-pressed="true"' : ''}>Excluir</button>`}${des ? '' : `${u.ativo && !ehAdmU(u) ? `<button type="button" data-a="como" class="ucomo"${comoArm.uid === u.uid ? ' aria-pressed="true"' : ''} title="Abre o app como ${esc(u.nome || u.email || '')} vê, sem precisar da senha. O que você gravar fica no nome dele.">${comoArm.uid === u.uid ? 'Confirmar: entrar como ' + esc(primeiroNome(u)) : 'Entrar como este usuário'}</button>` : ''}<button type="button" data-a="reset" title="Manda para ${esc(u.email || '')} um e-mail com o link para a pessoa criar a própria senha">Enviar link de nova senha</button>${eu ? '' : `<button type="button" data-a="senhatemp"${stAberta === u.uid ? ' aria-pressed="true"' : ''} title="Você define uma senha temporária; no próximo acesso a pessoa cria a própria senha">Definir senha temporária</button>`}${fotosU[u.uid] ? '<button type="button" data-a="novafoto">Pedir nova foto</button>' : ''}`}</div>${des ? `<div class="uvinc">${vinc[u.uid] ? (totalBloqueio(u.uid) ? 'Vinculados: ' + resumoVinc(gruposVinc(u.uid, 'todos'), true) : 'Sem registros vinculados: a exclusão está liberada.' + (vinc[u.uid].hist ? ` <small>(${plural(vinc[u.uid].hist, 'despesa ou roteiro fica', 'despesas e roteiros ficam')} como histórico)</small>` : '')) : 'Verificando registros vinculados…'}</div>` : ''}${stAberta === u.uid && !eu && !des ? senhaTempHtml(u) : ''}${avisoExc === u.uid ? avisoExcHtml(u) : ''}${trf && trf.uid === u.uid && trf.onde === 'card' ? trfHtml(u.uid) : ''}</div>`;
    }).join('');
    if (window.sgSelBandeiras) $('usersBody').querySelectorAll('select[data-rev]').forEach(window.sgSelBandeiras); // bandeira + UF da revenda (sel-bandeiras.js)
    lista.filter(u => !(u.uid in fotosU)).forEach(u => { fotosU[u.uid] = ''; F.getDoc(F.doc(db, 'fotos', u.uid)).then(sn => { if (sn.exists()) { fotosU[u.uid] = sn.data().b64 || ''; desenharUsuarios(); } }).catch(() => {}); });
  }
  // Permissão "Enviar foto do cupom" em Liberações (usuarios/{uid}.enviaCupom): o vendedor vê as liberações da revenda e envia o cupom delas.
  // Gerente da revenda, Financeiro Argo e ADM já enviam pelo perfil. As regras conferem (firestore.rules, bloco "Liberações").
  function cupomHtml(u) {
    const ps = papeisDe(u); if (!ps.includes('vendedor') || ps.includes('adm') || ps.includes('fin')) return '';
    const ger = revendas.some(r => r.id === u.revenda && ehGerente(r, u.uid));
    return `<span class="ulabt" style="display:block;margin-top:8px">Permissões em Liberações</span><div class="upapeis"><label class="uchip" title="${ger ? 'O gerente da revenda já envia o cupom de toda a revenda' : 'Vê as liberações da revenda e envia a foto do cupom delas'}"><input type="checkbox" data-cupom${ger || u.enviaCupom === true ? ' checked' : ''}${ger ? ' disabled' : ''}> Enviar foto do cupom${ger ? ' (gerente)' : ''}</label></div>`;
  }
  $('usersBody').addEventListener('change', async e => {
    if (mudouTrf(e)) return;
    if ('cupom' in e.target.dataset) {
      const tr = e.target.closest('[data-uid]'), u = lista.find(x => x.uid === tr.dataset.uid), sim = e.target.checked;
      try { await F.updateDoc(F.doc(db, 'usuarios', tr.dataset.uid), { enviaCupom: sim ? true : F.deleteField() }); if (u) { if (sim) u.enviaCupom = true; else delete u.enviaCupom; } uStatus((sim ? 'Agora vê as liberações da revenda e pode enviar a foto do cupom.' : 'Não envia mais a foto do cupom.') + ' Vale no próximo acesso da pessoa.'); window.sgLog?.('acao', `Enviar foto do cupom de ${u ? u.nome || u.email : tr.dataset.uid}: ${sim ? 'sim' : 'não'}`); }
      catch (err) { e.target.checked = !sim; uStatus('Não foi possível salvar (' + (err.code || 'erro') + ').'); }
      return;
    }
    if ('rev' in e.target.dataset) {
      const tr = e.target.closest('[data-uid]'), uR = lista.find(x => x.uid === tr.dataset.uid);
      if (!e.target.value && uR && precisaRev(uR)) { e.target.value = uR.revenda || ''; if (e.target._sgBand) window.sgSelBandeiras(e.target); uStatus('Vendedor precisa estar numa revenda. Para tirar da revenda, primeiro desmarque o perfil Vendedor (ou escolha outra revenda).'); return; }
      try { await vincularRevenda(tr.dataset.uid, e.target.value); const r = revendas.find(x => x.id === e.target.value); uStatus(r ? 'Agora faz parte da revenda ' + r.nome + '.' : 'Saiu da revenda.'); }
      catch (err) { uStatus('Não foi possível salvar (' + (err.code || 'erro') + ').'); desenharUsuarios(); }
      return;
    }
    if ('eqargo' in e.target.dataset) {
      const tr = e.target.closest('[data-uid]'), u = lista.find(x => x.uid === tr.dataset.uid), sim = e.target.checked;
      try { await F.updateDoc(F.doc(db, 'usuarios', tr.dataset.uid), { equipeArgo: sim ? true : F.deleteField() }); if (u) { if (sim) u.equipeArgo = true; else delete u.equipeArgo; desenharUsuarios(); } uStatus((sim ? 'Agora também é da Equipe interna Argo, sem sair da revenda.' : 'Saiu da Equipe interna Argo e continua na revenda.') + ' Vale no próximo acesso da pessoa.'); window.sgLog?.('acao', `Equipe interna Argo de ${u ? u.nome || u.email : tr.dataset.uid}: ${sim ? 'sim' : 'não'}`); }
      catch (err) { e.target.checked = !sim; uStatus('Não foi possível salvar (' + (err.code || 'erro') + ').'); }
      return;
    }
    if (e.target.dataset.setor) {
      const tr = e.target.closest('[data-uid]'), setores = [...tr.querySelectorAll('[data-setor]:checked')].map(x => x.dataset.setor);
      try { await F.updateDoc(F.doc(db, 'usuarios', tr.dataset.uid), { setores }); uStatus(setores.length ? 'Setor salvo. Vale no próximo acesso da pessoa.' : 'Sem setor: a pessoa pode alterar todos os módulos.'); }
      catch (err) { uStatus('Não foi possível salvar (' + (err.code || 'erro') + ').'); }
      return;
    }
    if ('acesso' in e.target.dataset) { // Perfil de acesso personalizado (acessos.js)
      const tr = e.target.closest('[data-uid]'), acesso = e.target.value, u = lista.find(x => x.uid === tr.dataset.uid);
      try { await F.updateDoc(F.doc(db, 'usuarios', tr.dataset.uid), { acesso }); if (u) u.acesso = acesso; uStatus((acesso ? 'Perfil de acesso salvo.' : 'Voltou ao padrão dos perfis marcados.') + ' Vale no próximo acesso da pessoa.'); window.sgLog?.('acao', `Perfil de acesso de ${u ? u.nome || u.email : tr.dataset.uid}: ${acesso ? (window.sgAcessos.perfis().find(p => p.id === acesso) || {}).nome || acesso : 'padrão'}`); }
      catch (err) { uStatus('Não foi possível salvar (' + (err.code || 'erro') + ').'); desenharUsuarios(); }
      return;
    }
    if (e.target.dataset.papel) {
      const tr = e.target.closest('[data-uid]'), papeis = [...tr.querySelectorAll('[data-papel]:checked')].map(x => x.dataset.papel);
      if (!papeis.length) { e.target.checked = true; uStatus('A pessoa precisa ter pelo menos um perfil.'); return; }
      const papel = papeis.includes('adm') ? 'adm' : papeis.includes('vendedor') ? 'vendedor' : papeis.includes('task') ? 'task' : papeis.includes('fin') ? 'fin' : 'dir';
      try { await F.updateDoc(F.doc(db, 'usuarios', tr.dataset.uid), { papeis, papel }); const u = lista.find(x => x.uid === tr.dataset.uid); if (u) { Object.assign(u, { papeis, papel }); desenharUsuarios(); } uStatus('Perfis salvos. Valem no próximo acesso da pessoa.'); }
      catch (err) { uStatus('Não foi possível salvar (' + (err.code || 'erro') + ').'); }
      return;
    }
    const tr = e.target.closest('[data-uid]'), f = e.target.dataset.f; if (!tr || !f) return;
    try { await F.updateDoc(F.doc(db, 'usuarios', tr.dataset.uid), { [f]: e.target.value.trim() }); uStatus('Alteração salva.'); }
    catch (err) { uStatus('Não foi possível salvar (' + (err.code || 'erro') + ').'); }
  });
  window.addEventListener('sg-acessos', () => { if (fb.admin && !$('viewUsers').hidden) desenharUsuarios(); });
  let excluirArm = {};
  // Transferência de registros: os mesmos botões no card do usuário e no aviso de contas inativas
  async function acaoTrf(a, uid, onde, e) {
    if (a === 'trfabrir') { await abrirTrf(uid, onde); return true; }
    if (a === 'trfcanc') { trf = null; redesenharTrf(); return true; }
    if (a === 'trfok') {
      if (!trf || trf.uid !== uid || trf.enviando) return true;
      if (!trf.dest) { uStatus('Escolha para quem passar os registros.'); return true; }
      e.target.disabled = true; await transferir(); return true;
    }
    return false;
  }
  function mudouTrf(e) {
    const k = e.target.dataset.trf; if (!k || !trf) return false;
    if (k === 'dest') trf.dest = e.target.value;
    if (k === 'modo') trf.modo = e.target.value === 'todos' ? 'todos' : 'abertos';
    if (k === 'sel') trf.sel[e.target.dataset.g] = e.target.checked;
    redesenharTrf(); return true;
  }
  $('uInat').addEventListener('change', e => { mudouTrf(e); });
  $('uInat').addEventListener('click', async e => {
    const a = e.target.dataset.a, li = e.target.closest('li[data-uid]'); if (!a || !li) return;
    try { await acaoTrf(a, li.dataset.uid, 'aviso', e); } catch (err) { uStatus('Não foi possível concluir (' + (err.code || 'erro') + ').'); }
  });
  $('usersBody').addEventListener('click', async e => {
    const a = e.target.dataset.a, tr = e.target.closest('[data-uid]'); if (!a || !tr) return;
    const u = lista.find(x => x.uid === tr.dataset.uid); if (!u) return;
    try {
      if (await acaoTrf(a, u.uid, 'card', e)) return;
      if (a === 'exccanc') { avisoExc = ''; desenharUsuarios(); return; }
      if (a === 'como') {
        if (comoArm.uid !== u.uid || Date.now() - comoArm.t > 8000) {
          comoArm = { uid: u.uid, t: Date.now() }; desenharUsuarios();
          uStatus(`Você vai ver o app exatamente como ${u.nome || u.email} vê, com o perfil, a revenda e as permissões dele. O que gravar nesse modo fica no nome dele. Toque em "Confirmar" para entrar; uma faixa roxa no topo leva de volta ao ADM.`);
          return;
        }
        comoArm = {}; e.target.disabled = true; uStatus(`Entrando como ${u.nome || u.email}…`);
        try { await window.sgComo.entrar(u.uid); }
        catch (err) { e.target.disabled = false; desenharUsuarios(); uStatus(err.message || 'Não foi possível entrar como este usuário.'); }
        return;
      }
      if (a === 'desativar' || a === 'destrf') {
        if (avisoExc === u.uid) avisoExc = '';
        await desativar(u);
        uStatus(`${u.nome} desativado: o acesso foi cortado e os registros continuam no sistema. Ele saiu da lista; para ver, use Situação › Desativados.`);
        if (a === 'destrf') { $('ufSit').value = $('ufSit').value || 'todos'; await abrirTrf(u.uid, 'card'); }
        return;
      }
      if (a === 'reativar') { await F.updateDoc(F.doc(db, 'usuarios', u.uid), { ativo: true, pendente: false, desativado: F.deleteField(), reativadoEm: F.serverTimestamp(), liberadoEm: F.serverTimestamp() }); if (trf && trf.uid === u.uid) trf = null; uStatus(`${u.nome} reativado: o acesso está liberado de novo.`); return; }
      if (a === 'toggle' && !u.ativo && precisaRev(u) && !revOk(u)) { uStatus(`Escolha a revenda de ${u.nome || u.email} antes de liberar: vendedor precisa estar numa revenda.`); const s = $('usersBody').querySelector(`[data-uid="${CSS.escape(u.uid)}"] [data-rev]`); if (s) s.focus(); return; }
      if (a === 'toggle') { await F.updateDoc(F.doc(db, 'usuarios', u.uid), u.ativo ? { ativo: false } : { ativo: true, pendente: false, liberadoEm: F.serverTimestamp() }); uStatus(u.ativo ? `${u.nome} bloqueado.` : `${u.nome} liberado.`); }
      if (a === 'excluir') {
        if (excluirArm.uid !== u.uid || Date.now() - excluirArm.t > 5000) {
          // Com vínculos não exclui: mostra o que a pessoa tem e oferece desativar e transferir
          e.target.disabled = true; uStatus(`Verificando os registros de ${u.nome}…`);
          try { await lerVinculos(u.uid); } finally { e.target.disabled = false; }
          if (totalBloqueio(u.uid)) { avisoExc = u.uid; trf = null; uStatus(''); desenharUsuarios(); return; }
          avisoExc = ''; desenharUsuarios();
          const bt = $('usersBody').querySelector(`[data-uid="${CSS.escape(u.uid)}"] [data-a="excluir"]`); if (bt) bt.textContent = 'Confirmar exclusão';
          excluirArm = { uid: u.uid, t: Date.now() }; e.target.textContent = 'Confirmar exclusão'; uStatus(`${u.nome} não tem registros vinculados. Clique de novo em "Confirmar exclusão" para excluir. O acesso é cortado na hora e a conta é apagada do Firebase em até 1 hora.`); return; }
        excluirArm = {};
        await F.updateDoc(F.doc(db, 'usuarios', u.uid), { ativo: false, excluido: true, excluidoEm: F.serverTimestamp() });
        uStatus(`${u.nome} excluído. O acesso foi cortado na hora e a conta será apagada do Firebase em até 1 hora, sem precisar abrir o console.`);
      }
      if (a === 'novafoto') { await F.deleteDoc(F.doc(db, 'fotos', u.uid)); delete fotosU[u.uid]; fotosU[u.uid] = ''; desenharUsuarios(); uStatus(`${u.nome} vai tirar uma foto nova no próximo acesso.`); }
      if (a === 'reset') { await A.sendPasswordResetEmail(auth, u.email); uStatus(`E-mail para criar nova senha enviado para ${u.email}.`); }
      if (a === 'senhatemp') { stAberta = stAberta === u.uid ? null : u.uid; desenharUsuarios(); const i = $('usersBody').querySelector(`[data-uid="${CSS.escape(u.uid)}"] [data-stsenha]`); if (i) i.focus(); return; }
      if (a === 'stcanc') { stAberta = null; desenharUsuarios(); return; }
      if (a === 'stgerar') { const i = tr.querySelector('[data-stsenha]'); if (i) { i.value = gerarSenha(); i.type = 'text'; } return; }
      if (a === 'stsalvar') {
        const i = tr.querySelector('[data-stsenha]'), senha = (i && i.value || '').trim();
        if (senha.length < 6) { uStatus('A senha temporária precisa ter pelo menos 6 caracteres.'); if (i) i.focus(); return; }
        e.target.disabled = true;
        // 1.12.14.003: aplica na hora pelo servidor (functions: senhaTemporaria). O robô agendado do GitHub atrasava horas.
        // Só se a função ainda não estiver publicada (ou sem servidor), cai no pedido antigo para o robô aplicar.
        let naHora = false;
        try { await chamarComo('senhaTemporaria', { alvo: u.uid, senha }); naHora = true; }
        catch (err) {
          if (!/ainda não está ativo|Sem conexão com o servidor/.test(err.message || '')) { e.target.disabled = false; uStatus(err.message || 'Não foi possível definir a senha temporária.'); return; }
        }
        if (naHora) { stAberta = null; desenharUsuarios(); uStatus(`Senha temporária de ${u.nome || u.email} já vale: ${senha} . Passe para a pessoa. No próximo acesso ela cria a própria senha.`); return; }
        try {
          await F.setDoc(F.doc(db, 'senhasTemp', u.uid), { senha, email: u.email || '', por: perfil.nome || perfil.email || '', porUid: perfil.uid || auth.currentUser.uid, em: F.serverTimestamp() });
          await F.updateDoc(F.doc(db, 'usuarios', u.uid), { trocarSenha: true, senhaTempEm: F.serverTimestamp() });
          stAberta = null; desenharUsuarios();
          uStatus(`Senha temporária de ${u.nome || u.email} salva: ${senha} . O servidor não respondeu agora, então ela só passa a valer quando o robô rodar (pode levar algumas horas). Se tiver pressa, use "Enviar link de nova senha".`);
        } catch (err) {
          e.target.disabled = false;
          uStatus(err.code === 'permission-denied' ? 'O Firestore recusou: falta publicar a regra de docs/senhas-temporarias-firestore.rules no console do Firebase (Firestore > Regras).' : 'Não foi possível salvar a senha temporária (' + (err.code || err.message) + ').');
        }
        return;
      }
    } catch (err) { uStatus('Não foi possível concluir (' + (err.code || 'erro') + ').'); }
  });


  /* ---------- Revendas (ADM) ----------
     revendas/{id}: nome, estados (UFs de atuação), gerentes (uids; "gerente" guarda o primeiro, por compatibilidade). O vínculo de cada pessoa fica no cadastro dela (usuarios/{uid}.revenda),
     então cada usuário pertence a uma revenda só. Cada gerente tem acesso aos Parâmetros Proposta e vê a própria revenda nesta tela (ouvirRevendaGerente), mexendo só no campo "base". */
  let unsubR = null, revendas = [], excluirRevArm = {}, geraisArm = {};
  const revPar = {}; // parâmetros próprios publicados por revenda (null = usa os gerais)
  const rStatus = t => { $('rStatus').textContent = t; if (rvAtual && rvEstado[rvAtual]) { rvEstado[rvAtual].msg = t; pintarRodapeRev(rvAtual); } };
  // Rodapé "Salvar revenda" de cada cartão: os campos continuam salvando ao sair deles; o botão confirma o que ainda está sendo digitado
  // e o rodapé mostra se há alteração não salva e quando foi o último salvamento.
  const rvEstado = {}; let rvAtual = '';
  const horaCurta = d => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const CAMPO_REV = '[data-rf],[data-rb],[data-nf],[data-rref]';
  function rodapeRev(rid) {
    const st = rvEstado[rid] || {}, ok = '<svg class="rvsic" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>', pend = '<svg class="rvsic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>';
    const txt = st.salvando ? '<span class="rvsst">Salvando…</span>'
      : st.erro ? `<span class="rvsst err">${pend} ${esc(st.msg || 'Não foi possível salvar.')}</span>`
        : st.sujo ? `<span class="rvsst pend">${pend} Alterações não salvas</span>`
          : st.quando ? `<span class="rvsst ok">${ok} Tudo salvo às ${horaCurta(st.quando)}</span>${st.msg ? `<small>${esc(st.msg)}</small>` : ''}`
            : `<span class="rvsst">${ok} Tudo salvo</span>`;
    return `<div class="rvsalvar" data-rvrodape><div class="rvsinfo" role="status">${txt}</div><button type="button" class="primary" data-ra="salvar">Salvar revenda</button></div>`;
  }
  // Troca só o texto (o botão fica no lugar: o clique que tirou o foco do campo ainda precisa chegar nele)
  function pintarRodapeRev(rid) { const c = document.querySelector(`#revBody .rvcard[data-rid="${CSS.escape(rid)}"] [data-rvrodape] .rvsinfo`); if (c) c.innerHTML = rodapeRev(rid).match(/<div class="rvsinfo" role="status">([\s\S]*)<\/div><button/)[1]; }
  window.sgRevMarca = (rid, fase, msg) => { // fase: 'salvando' | 'ok' | 'erro'
    const st = rvEstado[rid] = rvEstado[rid] || {};
    st.salvando = fase === 'salvando'; st.erro = fase === 'erro';
    if (fase === 'ok') { st.sujo = false; st.quando = new Date(); }
    if (msg !== undefined) st.msg = msg;
    if (fase !== 'salvando' && st.pedido) { st.pedido = false; if (fase === 'ok') st.msg = 'Revenda salva.'; }
    pintarRodapeRev(rid);
  };
  const ativos = () => lista.filter(u => u.ativo === true);
  const nomeU = uid => (lista.find(u => u.uid === uid) || {}).nome || 'Usuário';
  function ouvirRevendas() {
    if (unsubR) return;
    unsubR = F.onSnapshot(F.collection(db, 'revendas'), qs => {
      revendas = qs.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
      { const minha = fb.revenda && revendas.find(r => r.id === fb.revenda.id); if (minha) { fb.revenda = minha; pintarLogoTopo(); } } // o ADM trocou o logo da própria revenda
      desenharRevendas(); desenharUsuarios(); window.dispatchEvent(new Event("sg-revendas"));
      revendas.filter(r => !(r.id in revPar)).forEach(r => { revPar[r.id] = undefined; F.getDoc(paramRev(r.id)).then(sn => { revPar[r.id] = sn.exists() ? sn.data() : null; desenharRevendas(); }).catch(() => {}); });
    }, err => { revendas = []; desenharRevendas(); rStatus(err.code === 'permission-denied' ? 'As regras do Firestore ainda não liberam as revendas. Publique as regras de docs/revendas-firestore.rules.' : 'Não foi possível carregar as revendas.'); });
  }
  // Gerente da revenda: Administração → Revendas mostra só a revenda dele (o cadastro dela e a equipe, para os nomes).
  // As regras do Firestore só deixam o gerente ler a própria revenda e gravar o campo "base" (logo, templates, referências, valores de base).
  let unsubRU = null;
  function ouvirRevendaGerente() {
    if (unsubR || !fb.gerente || !fb.revenda) return;
    const rid = fb.revenda.id;
    unsubR = F.onSnapshot(F.doc(db, 'revendas', rid), sn => {
      revendas = sn.exists() ? [{ id: sn.id, ...sn.data() }] : [];
      if (revendas[0]) { fb.revenda = revendas[0]; try { comBaseRev(CFG); lsSet(CFG_KEY, CFG); aplicarLogo(); } catch (e) {} pintarLogoTopo(); try { mostrarBaseRev(); } catch (e) {} }
      desenharRevendas();
    }, () => { revendas = []; desenharRevendas(); });
    unsubRU = F.onSnapshot(F.query(F.collection(db, 'usuarios'), F.where('revenda', '==', rid)), qs => {
      lista = qs.docs.map(d => ({ uid: d.id, ...d.data() })).filter(u => !u.excluido); desenharRevendas();
    }, () => {});
    F.getDoc(paramRev(rid)).then(sn => { revPar[rid] = sn.exists() ? sn.data() : null; desenharRevendas(); }).catch(() => {});
  }
  A.onAuthStateChanged(auth, u => { if (!u && unsubR) { unsubR(); unsubR = null; revendas = []; } if (!u && unsubRU) { unsubRU(); unsubRU = null; lista = []; } });
  // Muda a revenda de uma pessoa; quem sai deixa de ser um dos gerentes da revenda antiga
  async function vincularRevenda(uid, rid) {
    const u = lista.find(x => x.uid === uid), antes = u && u.revenda || '';
    if (antes === rid) return;
    const lote = F.writeBatch(db);
    lote.update(F.doc(db, 'usuarios', uid), { revenda: rid || F.deleteField() });
    const velha = revendas.find(r => r.id === antes);
    if (ehGerente(velha, uid)) lote.update(F.doc(db, 'revendas', velha.id), { ...camposGerentes(gerentesDe(velha).filter(g => g !== uid)), atualizado: F.serverTimestamp() });
    await lote.commit();
    if (u) { if (rid) u.revenda = rid; else delete u.revenda; }
  }
  // Filtros da lista de revendas: estado de atuação e gerente ("-" = sem gerente)
  const RF = ['rfUf', 'rfGer'];
  function opcoesFiltroRev() {
    // Só os estados que têm alguma revenda vinculada (com a quantidade); "Sem estado" só se alguma revenda não tem estado
    const su = $('rfUf');
    if (su) {
      const vu = su.value, qt = {}; let sem = 0;
      revendas.forEach(r => { const es = Array.isArray(r.estados) ? r.estados : []; if (!es.length) sem++; es.forEach(uf => { qt[uf] = (qt[uf] || 0) + 1; }); });
      su.innerHTML = '<option value="">Todos</option>' + (sem ? `<option value="-">Sem estado (${sem})</option>` : '') + UFS.filter(uf => qt[uf]).map(uf => `<option value="${uf}">${uf} · ${UF_NOMES[uf]} (${qt[uf]})</option>`).join('');
      su.value = [...su.options].some(o => o.value === vu) ? vu : '';
    }
    const sg = $('rfGer'); if (!sg) return; const v = sg.value;
    const gs = [...new Set(revendas.flatMap(gerentesDe))].map(uid => ({ uid, nome: (lista.find(u => u.uid === uid) || {}).nome || 'Usuário removido' })).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
    sg.innerHTML = '<option value="">Todos</option><option value="-">Sem gerente</option>' + gs.map(g => `<option value="${esc(g.uid)}">${esc(g.nome)}</option>`).join('');
    sg.value = [...sg.options].some(o => o.value === v) ? v : '';
  }
  const passaRev = (r, uf, ger) => {
    const es = Array.isArray(r.estados) ? r.estados : [];
    if (uf === '-' ? es.length : uf && !es.includes(uf)) return false;
    if (ger === '-' ? gerentesDe(r).some(g => lista.some(u => u.uid === g)) : ger && !ehGerente(r, ger)) return false;
    return true;
  };
  RF.forEach(id => $(id)?.addEventListener('change', () => desenharRevendas()));
  $('rfLimpar')?.addEventListener('click', () => { RF.forEach(id => { $(id).value = ''; }); desenharRevendas(); });
  // Logo, templates, referências e valores de base: a parte do cadastro que o gerente também ajusta (campo "base")
  const blocoBaseRev = r => { const b = r.base || {}, v = k => b[k] === undefined || b[k] === null ? '' : esc(b[k]), ph = k => esc(String(((!fb.admin && fb.geral) || (typeof CFG === 'object' && CFG) || {})[k] ?? '')); /* o cinza é sempre o valor geral */ return `<div class="rvbase">${blocoLogoRev(b, 'data-rlogo')}${blocoTplRev(b, 'data-rtpl', true)}${blocoRefsRev(b)}<span class="ulabt" style="margin-top:8px">Valores de base <small class="uufn">usados no cálculo e nas observações da proposta</small></span>
          <div class="rvbasegrid">
            <label class="ulab">Deslocamento (R$ por km)<input data-rb="vkm" type="number" step="0.01" min="0" value="${v('vkm')}" placeholder="${ph('vkm')}"></label>
            <label class="ulab">Validade da condição (dias)<input data-rb="validDias" type="number" step="1" min="0" value="${v('validDias')}" placeholder="${ph('validDias')}"></label>
          </div>
          <label class="ulab">Bases de deslocamento (uma por linha)<textarea data-rb="bases" rows="2" placeholder="${ph('bases')}">${v('bases')}</textarea></label>
          <p class="rvaviso">Campo vazio usa o valor geral (o cinza dentro do campo). As faixas de porte do posto ficam só nos Parâmetros Proposta e valem para todas as revendas.</p></div>`; };
  function desenharRevendas() {
    const el = $('revBody'); if (!el) return;
    opcoesFiltroRev();
    const uf = $('rfUf') ? $('rfUf').value : '', ger = $('rfGer') ? $('rfGer').value : '', ativo = !!(uf || ger);
    RF.forEach(id => $(id) && $(id).classList.toggle('ativo', !!$(id).value)); if ($('rfLimpar')) $('rfLimpar').hidden = !ativo;
    const soGer = !fb.admin; // gerente: só a própria revenda, e só o que é dele mexer
    const vis = soGer ? revendas : revendas.filter(r => passaRev(r, uf, ger));
    if ($('rTit')) $('rTit').firstChild.textContent = soGer ? 'Sua revenda ' : 'Revendas cadastradas ';
    $('rCount').textContent = soGer ? '' : revendas.length ? (ativo ? vis.length + ' de ' : '') + revendas.length + (revendas.length === 1 ? ' revenda' : ' revendas') : '';
    if (!revendas.length) { el.innerHTML = soGer ? '<p class="rvvazio">Carregando a sua revenda…</p>' : '<p class="rvvazio">Nenhuma revenda cadastrada ainda. Comece pelo nome, logo acima.</p>'; return; }
    if (!vis.length) { el.innerHTML = '<p class="rvvazio">Nenhuma revenda com esses filtros.</p>'; return; }
    const xis = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
    // Redesenhar depois de salvar não pode tirar o foco de quem está digitando (ex.: Tab de uma célula das referências para a próxima)
    const fa = document.activeElement, fk = fa && el.contains(fa) && fa.matches('[data-rref],[data-rb],[data-rf]') ? (() => { const c = fa.closest('[data-rid]'), tr = fa.closest('tr[data-i]'), a = ['rref', 'rb', 'rf'].find(k => fa.dataset[k] !== undefined);
      return c && { rid: c.dataset.rid, sel: `[data-${a}="${fa.dataset[a]}"]`, i: tr ? tr.dataset.i : null, v: fa.value, s: fa.selectionStart, e: fa.selectionEnd }; })() : null;
    setTimeout(() => { if (!fk) return; const c = el.querySelector(`.rvcard[data-rid="${CSS.escape(fk.rid)}"]`); const i = c && c.querySelector((fk.i !== null ? `tr[data-i="${fk.i}"] ` : '') + fk.sel); if (!i || document.activeElement === i) return; if (i.value !== fk.v) i.value = fk.v; i.focus(); try { i.setSelectionRange(fk.s, fk.e); } catch (er) {} }, 0);
    el.innerHTML = vis.map(r => {
      const gs = gerentesDe(r), eG = u => gs.includes(u.uid);
      const membros = lista.filter(u => u.revenda === r.id).sort((a, b) => eG(b) - eG(a) || String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
      const es = Array.isArray(r.estados) ? r.estados : [];
      const outros = ativos().filter(u => u.revenda !== r.id);
      const podeGer = ativos().filter(u => !gs.includes(u.uid)).sort((a, b) => (b.revenda === r.id) - (a.revenda === r.id) || String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
      const nmSit = u => u.ativo === true ? '' : u.desativado ? ' <em>desativado</em>' : ' <em>bloqueado</em>';
      if (soGer) return `<div class="rvcard rvger" data-rid="${esc(r.id)}">
        <div class="rvtopo"><div class="ulab">Nome da revenda<b class="rvnome">${esc(r.nome)}</b></div>
          <span class="pill">${membros.length} ${membros.length === 1 ? 'usuário' : 'usuários'}</span></div>
        <p class="rvaviso rvsoadm">Você é gerente desta revenda: ajusta o logo, os templates, as referências e os valores de base. Nome, gerentes, usuários e Estados de atuação ficam com o administrador.</p>
        <div class="rvbloco"><span class="ulabt">Gerentes da revenda <small class="uufn">${gs.length} ${gs.length === 1 ? 'gerente' : 'gerentes'}</small></span>
          <div class="rvmembros rvgers">${gs.map(uid => { const u = lista.find(x => x.uid === uid); return `<span class="rvmembro ger">${esc(u ? u.nome : 'Usuário removido')}${u ? nmSit(u) : ''}</span>`; }).join('')}</div>
          <p class="rvaviso">${revPar[r.id] ? `Parâmetros próprios publicados${revPar[r.id]._publicado ? ' em ' + esc(fmtQuando(revPar[r.id]._publicado)) : ''}${revPar[r.id]._por ? ' por ' + esc(revPar[r.id]._por) : ''}.` : revPar[r.id] === null ? 'Usa os parâmetros gerais até ' + (gs.length > 1 ? 'um dos gerentes' : 'o gerente') + ' publicar os da revenda em Parâmetros Proposta.' : ''}</p>
          <span class="ulabt" style="margin-top:8px">Usuários da revenda</span>
          <div class="rvmembros">${membros.map(u => `<span class="rvmembro${eG(u) ? ' ger' : ''}">${esc(u.nome)}${eG(u) ? ' <em>Gerente</em>' : ''}${nmSit(u)}</span>`).join('') || '<span class="rvaviso">Nenhum usuário vinculado.</span>'}</div></div>
        <div class="rvbloco"><span class="ulabt">Estados de atuação <small class="uufn">${es.length ? es.length + (es.length === 1 ? ' estado' : ' estados') : 'nenhum marcado'}</small></span>
          <div class="uufrevl">${es.map(uf => `<span class="tabuf" title="${UF_NOMES[uf] || uf}"><img src="icons/uf/${uf.toLowerCase()}.png" alt="">${uf}</span>`).join('') || '<span class="rvaviso">O administrador ainda não marcou os Estados.</span>'}</div></div>
        ${blocoBaseRev(r)}
        ${rodapeRev(r.id)}
      </div>`;
      return `<div class="rvcard" data-rid="${esc(r.id)}">
        <div class="rvtopo"><label class="ulab">Nome da revenda<input data-rf="nome" value="${esc(r.nome)}" maxlength="80" aria-label="Nome da revenda"></label>
          <span class="pill">${membros.length} ${membros.length === 1 ? 'usuário' : 'usuários'}</span>
          <button type="button" class="danger" data-ra="excluir">Excluir revenda</button></div>
        <div class="rvbloco"><span class="ulabt">Gerentes da revenda <small class="uufn">${gs.length ? gs.length + (gs.length === 1 ? ' gerente' : ' gerentes') : 'nenhum'}</small></span>
          <div class="rvmembros rvgers">${gs.map(uid => { const u = lista.find(x => x.uid === uid); const nm = u ? u.nome : 'Usuário removido'; return `<span class="rvmembro ger">${esc(nm)}${u && u.ativo !== true ? (u.desativado ? ' <em>desativado</em>' : ' <em>bloqueado</em>') : ''}<button type="button" data-ra="tirarger" data-uid="${esc(uid)}" aria-label="Tirar ${esc(nm)} dos gerentes" title="Deixa de ser gerente (continua na revenda)">${xis}</button></span>`; }).join('')}</div>
          ${podeGer.length ? `<select data-ra="addger" aria-label="Adicionar gerente à revenda"><option value="">+ Adicionar gerente…</option>${podeGer.map(u => `<option value="${esc(u.uid)}">${esc(u.nome)}${u.revenda && u.revenda !== r.id ? ' · sai de ' + esc((revendas.find(x => x.id === u.revenda) || {}).nome || 'outra revenda') : ''}</option>`).join('')}</select>` : ''}
          <p class="rvaviso">${gs.length ? (gs.length === 1 ? 'Acessa' : 'Cada um acessa') + ' os Parâmetros Proposta da revenda e vê a equipe.' : 'Escolha quem vai ajustar os Parâmetros Proposta desta revenda. Pode ter mais de um gerente.'}</p>
          <p class="rvaviso">${revPar[r.id] ? `Parâmetros próprios publicados${revPar[r.id]._publicado ? ' em ' + esc(fmtQuando(revPar[r.id]._publicado)) : ''}${revPar[r.id]._por ? ' por ' + esc(revPar[r.id]._por) : ''}. <button type="button" class="lnk" data-ra="gerais">Voltar aos parâmetros gerais</button>` : revPar[r.id] === null ? 'Usa os parâmetros gerais até ' + (gs.length > 1 ? 'um dos gerentes' : 'o gerente') + ' publicar os da revenda.' : ''}</p>
          <span class="ulabt" style="margin-top:8px">Usuários da revenda</span>
          <div class="rvmembros">${membros.map(u => `<span class="rvmembro${eG(u) ? ' ger' : ''}">${esc(u.nome)}${eG(u) ? ' <em>Gerente</em>' : ''}${u.ativo === true ? '' : u.desativado ? ' <em>desativado</em>' : ' <em>bloqueado</em>'}<button type="button" data-ra="tirar" data-uid="${esc(u.uid)}" aria-label="Tirar ${esc(u.nome)} da revenda" title="Tirar da revenda">${xis}</button></span>`).join('') || '<span class="rvaviso">Nenhum usuário vinculado.</span>'}</div>
          ${outros.length ? `<select data-ra="add" aria-label="Adicionar usuário à revenda"><option value="">+ Adicionar usuário…</option>${outros.map(u => `<option value="${esc(u.uid)}">${esc(u.nome)}${u.revenda ? ' · sai de ' + esc((revendas.find(x => x.id === u.revenda) || {}).nome || 'outra revenda') : ''}</option>`).join('')}</select>` : ''}</div>
        <div class="rvbloco"><span class="ulabt">Estados de atuação <small class="uufn">${es.length ? es.length + (es.length === 1 ? ' estado' : ' estados') : 'nenhum marcado'}</small></span>
          <div class="uufs ufband">${UFS.map(uf => `<label class="uuf" title="${UF_NOMES[uf]}"><input type="checkbox" data-ruf="${uf}"${es.includes(uf) ? ' checked' : ''}><span><img src="icons/uf/${uf.toLowerCase()}.png" alt="" loading="lazy">${uf}</span></label>`).join('')}</div>
          <p class="rvaviso">Valem para todos os usuários desta revenda: TASK, Radar de Clientes, ANP, avisos do sino e mensagens ao cliente.</p></div>
        ${blocoBaseRev(r)}
        <p class="rvaviso">Notas fiscais: cada vendedor desta revenda emite do próprio CNPJ, com o próprio certificado. O cadastro fiscal de cada um fica na aba Notas fiscais.</p>
        ${rodapeRev(r.id)}
      </div>`;
    }).join('');
  }
  $('btnAddRev').addEventListener('click', async () => {
    const nome = $('r-nome').value.trim().replace(/\s+/g, ' ');
    if (!nome) { rStatus('Informe o nome da revenda.'); sgFalta('r-nome'); return; }
    if (revendas.some(r => String(r.nome).toLowerCase() === nome.toLowerCase())) { rStatus('Já existe uma revenda com esse nome.'); return; }
    const btn = $('btnAddRev'); btn.disabled = true;
    try { await F.addDoc(F.collection(db, 'revendas'), { nome, estados: [], gerentes: [], gerente: '', criado: F.serverTimestamp(), atualizado: F.serverTimestamp() }); $('r-nome').value = ''; rStatus(`Revenda ${nome} cadastrada. Agora escolha os gerentes, os usuários e os estados de atuação.`); }
    catch (err) { rStatus('Não foi possível cadastrar (' + (err.code || 'erro') + ').'); }
    finally { btn.disabled = false; }
  });
  $('r-nome').addEventListener('keydown', e => { if (e.key === 'Enter') $('btnAddRev').click(); });
  $('revBody').addEventListener('input', e => {
    const f = e.target.closest(CAMPO_REV), card = e.target.closest('[data-rid]'); if (!f || !card || f.tagName === 'SELECT') return;
    const st = rvEstado[card.dataset.rid] = rvEstado[card.dataset.rid] || {}; if (!st.sujo) { st.sujo = true; st.erro = false; pintarRodapeRev(card.dataset.rid); }
  });
  $('revBody').addEventListener('change', async e => {
    const card = e.target.closest('[data-rid]'); if (!card || e.target.closest('[data-nf]')) return; // os campos da nota fiscal salvam pelo nfse.js
    if (!(e.target.dataset.ruf || e.target.dataset.rref || e.target.dataset.rlogo || e.target.dataset.rb || e.target.dataset.rf || ((e.target.dataset.ra === 'add' || e.target.dataset.ra === 'addger') && e.target.value))) return;
    if (!fb.admin && !(e.target.dataset.rref || e.target.dataset.rlogo || e.target.dataset.rb)) return; // gerente: só o campo "base"
    rvAtual = card.dataset.rid; window.sgRevMarca(rvAtual, 'salvando');
    rvErroSalvar = false; await trocaRev(e, card);
    window.sgRevMarca(card.dataset.rid, rvErroSalvar ? 'erro' : 'ok');
  });
  let rvErroSalvar = false, refsArm = {};
  const refsDoCartao = card => [...card.querySelectorAll('.rvrefs tbody tr[data-i]')].map(tr => REFS_COLS.reduce((o, [k]) => { const i = tr.querySelector(`[data-rref="${k}"]`); o[k] = i ? i.value.trim() : ''; return o; }, {}));
  async function trocaRev(e, card) {
    const r = revendas.find(x => x.id === card.dataset.rid); if (!r) return;
    const ref = F.doc(db, 'revendas', r.id);
    try {
      if (e.target.dataset.ruf) {
        const estados = [...card.querySelectorAll('[data-ruf]:checked')].map(x => x.dataset.ruf);
        await F.updateDoc(ref, { estados, atualizado: F.serverTimestamp() });
        rStatus(estados.length ? `Estados de ${r.nome}: ${estados.join(', ')}.` : `${r.nome} ficou sem estado de atuação.`); return;
      }
      if (e.target.dataset.rlogo === 'off') {
        const sim = e.target.checked; await gravarSemLogo(r.id, sim);
        rStatus(sim ? 'Propostas de ' + r.nome + ' saem só com o logo principal.' : 'Logo de ' + r.nome + ' volta a sair nas propostas.'); return;
      }
      if (ehBotaoUp(e.target.dataset.rlogo)) {
        const tipo = tipoDoBotao(e.target.dataset.rlogo), f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
        try { await gravarLogoRev(r.id, conferirTransp(await lerImagemLogo(f), tipo), tipo); rStatus('Logo de ' + r.nome + ' para ' + LOGO_NOME[tipo] + ' salvo.'); } catch (err) { rStatus(err.message || 'Não foi possível salvar o logo.'); }
        return;
      }
      if (e.target.dataset.rref) {
        await gravarRefsRev(r.id, refsDoCartao(card));
        rStatus('Referências de ' + r.nome + ' salvas. Saem no PDF das propostas da equipe.'); return;
      }
      if (e.target.dataset.rb) {
        const k = e.target.dataset.rb, val = k === 'bases' ? e.target.value.split('\n').map(s => s.trim()).filter(Boolean).join('\n') : e.target.value.trim();
        if (!BASE_REV.includes(k)) return; // faixas de porte: só nos Parâmetros Proposta gerais
        await F.updateDoc(ref, { ['base.' + k]: val === '' ? F.deleteField() : (k === 'bases' ? val : Number(val)), atualizado: F.serverTimestamp() });
        rStatus(val === '' ? 'Esse valor volta a seguir o geral.' : 'Valor de base de ' + r.nome + ' salvo. Vale para a equipe no próximo acesso.'); return;
      }
      if (e.target.dataset.rf === 'nome') {
        const nome = e.target.value.trim().replace(/\s+/g, ' ');
        if (!nome) { e.target.value = r.nome; rStatus('A revenda precisa de um nome.'); return; }
        await F.updateDoc(ref, { nome, atualizado: F.serverTimestamp() }); rStatus('Nome salvo.'); return;
      }
      if (e.target.dataset.ra === 'addger' && e.target.value) {
        const uid = e.target.value, lote = F.writeBatch(db), gs = gerentesDe(r);
        if (gs.includes(uid)) return;
        lote.update(ref, { ...camposGerentes([...gs, uid]), atualizado: F.serverTimestamp() });
        // o gerente passa a fazer parte da revenda (e deixa de gerenciar a antiga)
        const u = lista.find(x => x.uid === uid);
        if (u && u.revenda !== r.id) {
          lote.update(F.doc(db, 'usuarios', uid), { revenda: r.id });
          const velha = revendas.find(x => x.id === u.revenda && ehGerente(x, uid));
          if (velha) lote.update(F.doc(db, 'revendas', velha.id), { ...camposGerentes(gerentesDe(velha).filter(g => g !== uid)), atualizado: F.serverTimestamp() });
        }
        await lote.commit(); if (u) u.revenda = r.id;
        rStatus(`${nomeU(uid)} agora é ${gs.length ? 'um dos gerentes' : 'o gerente'} de ${r.nome}. Vale no próximo acesso da pessoa.`); return;
      }
      if (e.target.dataset.ra === 'add' && e.target.value) {
        const uid = e.target.value; await vincularRevenda(uid, r.id); desenharRevendas();
        rStatus(`${nomeU(uid)} agora faz parte de ${r.nome}.`); return;
      }
    } catch (err) { rvErroSalvar = true; rStatus('Não foi possível salvar (' + (err.code || 'erro') + ').'); desenharRevendas(); }
  }
  $('revBody').addEventListener('click', async e => {
    const b = e.target.closest('button[data-ra],button[data-rlogo],button[data-rtpl],button[data-rrefa],button[data-rrefdel],button[data-rprevia]'), card = e.target.closest('[data-rid]'); if (!b || !card) return;
    if (b.dataset.rprevia) { // mostra o logo em todos os lugares onde ele aparece (logo-previa.js)
      const r = revendas.find(x => x.id === card.dataset.rid), cfg = {}; if (!r || !window.sgLogoPrevia) return;
      aplicarLogoRev(cfg, r.base || {}); window.sgLogoPrevia({ nome: r.nome, base: r.base || {}, cfg, marca: logoRevEf(r.base) }); return;
    }
    if (!fb.admin && b.dataset.ra && b.dataset.ra !== 'salvar') return; // gerente: excluir, gerentes, usuários e parâmetros gerais ficam com o ADM
    if (b.dataset.rrefa || b.dataset.rrefdel !== undefined) {
      const r = revendas.find(x => x.id === card.dataset.rid); if (!r) return;
      const proprio = Array.isArray((r.base || {}).refs); let arr = proprio ? refsDoCartao(card) : [], msg = '', foco = -1;
      if (b.dataset.rrefa === 'geral') {
        if (refsArm.id !== r.id || Date.now() - refsArm.t > 5000) { refsArm = { id: r.id, t: Date.now() }; b.textContent = 'Confirmar: apagar as referências da revenda'; rStatus('Clique de novo para apagar as referências próprias de ' + r.nome + '. A equipe volta a usar as referências gerais.'); return; }
        refsArm = {}; arr = null; msg = r.nome + ' volta a usar as referências gerais.';
      } else if (b.dataset.rrefa === 'copiar') { arr = JSON.parse(JSON.stringify(refsGerais())); msg = 'Referências gerais copiadas para ' + r.nome + '. Agora é só ajustar.'; }
      else if (b.dataset.rrefa === 'add') { arr.push({ nome: '', postos: '', regiao: '', contato: '', fone: '' }); foco = arr.length - 1; msg = 'Linha nova em ' + r.nome + '. Preencha e ela salva sozinha.'; }
      else { arr.splice(+b.dataset.rrefdel, 1); msg = 'Referência removida de ' + r.nome + '.'; }
      rvAtual = r.id; window.sgRevMarca(r.id, 'salvando');
      try {
        await gravarRefsRev(r.id, arr); rStatus(msg); window.sgRevMarca(r.id, 'ok');
        if (foco >= 0) setTimeout(() => { const i = document.querySelector(`#revBody .rvcard[data-rid="${CSS.escape(r.id)}"] .rvrefs tr[data-i="${foco}"] [data-rref="nome"]`); if (i) i.focus(); }, 300);
      } catch (err) { rStatus('Não foi possível salvar (' + (err.code || 'erro') + ').'); window.sgRevMarca(r.id, 'erro'); }
      return;
    }
    if (b.dataset.ra === 'salvar') {
      // Confirma o campo que ainda está sendo digitado (o "change" dele grava) e mostra o resultado no rodapé
      const rid = card.dataset.rid, st = rvEstado[rid] = rvEstado[rid] || {}, foco = document.activeElement;
      st.pedido = true;
      if (foco && card.contains(foco) && foco.matches(CAMPO_REV)) { foco.dispatchEvent(new Event('change', { bubbles: true })); return; }
      if (st.salvando) return; // o campo que perdeu o foco com este clique já está gravando; o rodapé avisa quando terminar
      { st.pedido = false; st.sujo = false; st.quando = st.quando || new Date(); st.msg = 'Revenda salva. Nada ficou pendente.'; pintarRodapeRev(rid); }
      return;
    }
    const r = revendas.find(x => x.id === card.dataset.rid); if (!r) return;
    try {
      if (b.dataset.ra === 'tirarger') {
        const uid = b.dataset.uid, gs = gerentesDe(r).filter(g => g !== uid);
        await F.updateDoc(F.doc(db, 'revendas', r.id), { ...camposGerentes(gs), atualizado: F.serverTimestamp() });
        rStatus(`${nomeU(uid)} deixou de ser gerente de ${r.nome} e continua na revenda.${gs.length ? '' : ' A revenda ficou sem gerente.'}`); return;
      }
      if (b.dataset.ra === 'tirar') { const uid = b.dataset.uid; await vincularRevenda(uid, ''); desenharRevendas(); rStatus(`${nomeU(uid)} saiu de ${r.nome}.`); return; }
      if (ehBotaoDel(b.dataset.rlogo)) { const tipo = tipoDoBotao(b.dataset.rlogo); await gravarLogoRev(r.id, null, tipo); rStatus('Logo de ' + r.nome + ' para ' + LOGO_NOME[tipo] + ' removido.'); return; }
      if (b.dataset.rtpl === 'ref') {
        let pr = null; try { const sn = await F.getDoc(paramRev(r.id)); if (sn.exists()) pr = sn.data(); } catch (er) {}
        const b0 = r.base || {}, proprio = Array.isArray(b0.refs);
        abrirTplDlg({ modo: 'ref', titulo: 'Referências · ' + r.nome, sub: 'Saem na página 2 do PDF das propostas da equipe de ' + r.nome + '. Quem não tem revenda continua com as referências gerais.',
          lista: proprio ? b0.refs : parseRefs(pr && pr.refs ? pr.refs : CFG.refs), podeGeral: proprio,
          salvar: async arr => { await gravarRefsRev(r.id, arr); rStatus(arr ? 'Referências de ' + r.nome + ' salvas. Valem para a equipe no próximo acesso.' : r.nome + ' volta a usar as referências gerais.'); } });
        return;
      }
      if (b.dataset.rtpl === 'tpl') {
        // catálogo da revenda: o dos Parâmetros Proposta dela, se o gerente publicou; senão o geral
        let pr = null; try { const sn = await F.getDoc(paramRev(r.id)); if (sn.exists()) pr = sn.data(); } catch (er) {}
        const temCat = pr && Array.isArray(pr.catLic) && Array.isArray(pr.catMen) && [...pr.catLic, ...pr.catMen].every(c => c && c.id);
        const cat = temCat ? (k => pr[k === 'lic' ? 'catLic' : 'catMen']) : tplCatDe, b0 = r.base || {}, proprio = Array.isArray(b0.templates);
        abrirTplDlg({ titulo: 'Templates de proposta · ' + r.nome, sub: 'Valem para as propostas da equipe de ' + r.nome + '. Itens e preços vêm do catálogo ' + (temCat ? 'dos Parâmetros Proposta da revenda.' : 'geral dos Parâmetros Proposta.'),
          lista: proprio ? b0.templates : (pr && Array.isArray(pr.templates) ? pr.templates : tplLista()), cat, podeGeral: proprio,
          salvar: async arr => { await gravarTplRev(r.id, arr); rStatus(arr ? 'Templates de ' + r.nome + ' salvos. Valem para a equipe no próximo acesso.' : r.nome + ' volta a usar os templates gerais.'); } });
        return;
      }
      if (b.dataset.ra === 'gerais') {
        if (geraisArm.id !== r.id || Date.now() - geraisArm.t > 5000) { geraisArm = { id: r.id, t: Date.now() }; b.textContent = 'Confirmar: apagar os parâmetros da revenda'; rStatus(`Clique de novo para apagar os parâmetros próprios de ${r.nome}. A equipe volta a usar os parâmetros gerais.`); return; }
        geraisArm = {}; await F.deleteDoc(paramRev(r.id)); revPar[r.id] = null; desenharRevendas(); rStatus(`${r.nome} voltou a usar os parâmetros gerais.`); return;
      }
      if (b.dataset.ra === 'excluir') {
        if (excluirRevArm.id !== r.id || Date.now() - excluirRevArm.t > 5000) { excluirRevArm = { id: r.id, t: Date.now() }; b.textContent = 'Confirmar exclusão'; rStatus(`Clique de novo em "Confirmar exclusão" para excluir ${r.nome}. Os usuários continuam cadastrados, só ficam sem revenda.`); return; }
        excluirRevArm = {};
        const lote = F.writeBatch(db);
        lista.filter(u => u.revenda === r.id).forEach(u => lote.update(F.doc(db, 'usuarios', u.uid), { revenda: F.deleteField() }));
        if (revPar[r.id]) lote.delete(paramRev(r.id));
        lote.delete(F.doc(db, 'revendas', r.id));
        await lote.commit(); rStatus(`Revenda ${r.nome} excluída.`);
      }
    } catch (err) { rStatus('Não foi possível concluir (' + (err.code || 'erro') + ').'); }
  });

  // Cadastro: usa uma segunda instância para não deslogar o administrador.
  let app2 = null;
  // 1.12.21.004: cria a conta no Firebase Authentication sem trocar quem está logado (Equipe da revenda, do gerente). Devolve o uid.
  window.sgCriarConta = async (email, senha) => {
    app2 = app2 || initializeApp(C, 'cadastro');
    const auth2 = A.getAuth(app2); auth2.languageCode = 'pt-BR';
    const cred = await A.createUserWithEmailAndPassword(auth2, email, senha);
    window.sgSairConta2 = () => A.signOut(auth2).catch(() => {});
    return cred.user.uid;
  };
  // Revenda no Novo usuário: obrigatória para Vendedor; TASK e Administrador podem ficar na Equipe interna Argo
  function revNovo() {
    const s = $('u-rev'); if (!s) return;
    const v = s.value, vend = $('u-papel').value === 'vendedor';
    s.innerHTML = `<option value=""${vend ? '' : ' data-ico="argo"'}>${vend ? 'Escolha a revenda' : 'Equipe interna Argo'}</option>` + revendas.map(r => `<option value="${esc(r.id)}" data-ufs="${esc(estadosDaRevenda(r).join(','))}">${esc(r.nome)}</option>`).join('');
    s.value = [...s.options].some(o => o.value === v) ? v : '';
    if (window.sgSelBandeiras) window.sgSelBandeiras(s);
    $('u-rev-lab').firstChild.textContent = vend ? 'Revenda (obrigatória)' : 'Revenda';
  }
  $('u-papel').addEventListener('change', revNovo);
  window.addEventListener('sg-revendas', revNovo);
  $('btnAddUser').addEventListener('click', async () => {
    const nome = $('u-nome').value.trim(), email = $('u-email').value.trim().toLowerCase(), fone = $('u-fone').value.trim(), senha = $('u-senha').value, papel = $('u-papel').value, rev = $('u-rev') ? $('u-rev').value : '';
    if (papel === 'vendedor' && revendas.length && !rev) { uStatus('Escolha a revenda: vendedor precisa estar numa revenda.'); sgFalta('u-rev', { msg: 'Falta escolher: revenda.' }); return; }
    if (!nome || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { uStatus('Informe nome e um e-mail válido.'); sgFalta(!nome ? 'u-nome' : 'u-email', !nome ? {} : { msg: email ? 'Confira o e-mail.' : 'Falta preencher: e-mail.' }); return; }
    if (senha.length < 6) { uStatus('A senha inicial precisa ter pelo menos 6 caracteres.'); sgFalta('u-senha', { msg: 'A senha precisa ter pelo menos 6 caracteres.' }); return; }
    const btn = $('btnAddUser'); btn.disabled = true; uStatus('Cadastrando…');
    try {
      app2 = app2 || initializeApp(C, 'cadastro');
      const auth2 = A.getAuth(app2); auth2.languageCode = 'pt-BR';
      const cred = await A.createUserWithEmailAndPassword(auth2, email, senha);
      await F.setDoc(F.doc(db, 'usuarios', cred.user.uid), { nome, email, fone, papel, papeis: [papel], ativo: true, trocarSenha: true, criado: F.serverTimestamp(), ...(rev ? { revenda: rev } : {}) });
      await A.signOut(auth2);
      ['u-nome', 'u-email', 'u-fone', 'u-senha'].forEach(id => $(id).value = ''); $('u-papel').value = 'vendedor'; if ($('u-rev')) $('u-rev').value = ''; revNovo();
      uStatus(`${nome} cadastrado. Passe para a pessoa o link do app, o e-mail e a senha inicial. No primeiro acesso o app pede para ela criar uma senha nova.`);
    } catch (err) {
      const c = err.code || '';
      if (/email-already-in-use/.test(c)) {
        // E-mail de alguém excluído antes: reativa o cadastro e manda e-mail para criar nova senha.
        try {
          const qs = await F.getDocs(F.query(F.collection(db, 'usuarios'), F.where('email', '==', email)));
          const ant = qs.docs[0];
          if (ant && ant.data().excluido) {
            await F.updateDoc(ant.ref, { nome, fone, papel, papeis: [papel], ativo: true, excluido: false, trocarSenha: false });
            await A.sendPasswordResetEmail(auth, email);
            ['u-nome', 'u-email', 'u-fone', 'u-senha'].forEach(id => $(id).value = ''); $('u-papel').value = 'vendedor';
            uStatus(`${nome} já tinha sido cadastrado antes e foi reativado. A senha inicial não vale para ele: chegou um e-mail em ${email} para criar uma nova.`);
            return;
          }
        } catch (_) {}
      }
      uStatus(/email-already-in-use/.test(c) ? 'Esse e-mail já tem conta. Se a pessoa estava bloqueada, libere na lista abaixo.' :
        /weak-password/.test(c) ? 'Senha fraca: use pelo menos 6 caracteres.' : 'Não foi possível cadastrar (' + c + ').');
    } finally { btn.disabled = false; }
  });
  /* ---------- Usuários: exportar e importar planilha Excel (só ADM) ----------
     Mesmo layout nos dois sentidos (e no modelo). A chave é o e-mail: e-mail que já está na lista altera o cadastro, e-mail novo
     cria a conta no Firebase Auth (como o "Cadastrar usuário", com senha inicial e troca de senha no primeiro acesso).
     Célula vazia mantém o valor atual. Senha nunca sai na exportação. "Gerente da revenda" e "Estados de atuação" só informam. */
  const PL_COLS = [
    { k: 'email', t: 'E-mail (login)', w: 32, d: 'Obrigatório. É o login e identifica a pessoa: e-mail que já está cadastrado altera o cadastro; e-mail novo cria o usuário.' },
    { k: 'nome', t: 'Nome', w: 30, d: 'Obrigatório para usuário novo. Vazio mantém o nome atual.' },
    { k: 'fone', t: 'Telefone / WhatsApp', w: 20, d: 'Opcional. Vazio mantém o atual.' },
    { k: 'perfil', t: 'Perfil', w: 24, d: 'Vendedor, TASK ou Administrador. Mais de um separado por vírgula (ex.: Vendedor, TASK). Vazio: novo entra como Vendedor; existente mantém.' },
    { k: 'setor', t: 'Setor no TASK', w: 30, d: 'Nomes dos setores do TASK separados por vírgula. "Todos" tira a restrição (a pessoa altera todos os módulos). Vazio mantém.' },
    { k: 'revenda', t: 'Revenda', w: 24, d: 'Nome da revenda, igual ao cadastrado em Revendas. "Sem revenda" tira a pessoa da revenda. Vazio mantém.' },
    { k: 'gerente', t: 'Gerente da revenda', w: 18, so: true, d: 'Só informa (Sim/Não). Para trocar o gerente, use a tela Revendas.' },
    { k: 'estados', t: 'Estados de atuação', w: 24, so: true, d: 'Só informa: são os Estados da revenda da pessoa. Mude em Revendas.' },
    { k: 'situacao', t: 'Situação', w: 20, d: 'Liberado ou Bloqueado. Vazio: novo entra Liberado; existente mantém.' },
    { k: 'senha', t: 'Senha inicial', w: 18, d: 'Obrigatória para usuário novo (mínimo 6 caracteres); no primeiro acesso o app pede para criar outra. Para quem já tem conta é ignorada. A exportação nunca traz senhas.' }
  ];
  const PL_PAPEL = { vendedor: 'Vendedor', task: 'TASK', fin: 'Financeiro Argo', dir: 'Diretoria', adm: 'Administrador' };
  const normPl = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const listaPl = s => String(s || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean);
  const modulosTop = () => ((MOD || window.MODULOS_PADRAO || {}).secoes || []).filter(m => !m.pai);
  let planP = null;
  const carregarPlanilha = () => window.Planilha ? Promise.resolve(window.Planilha) : (planP = planP || new Promise((ok, err) => { const sc = document.createElement('script'); sc.src = 'lib/planilha.js'; sc.onload = () => ok(window.Planilha); sc.onerror = () => { planP = null; err(new Error('planilha')); }; document.head.appendChild(sc); }));
  const hojePl = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  function baixarBlob(blob, nome) { const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }
  const situacaoTxt = u => u.ativo ? 'Liberado' : pend(u) ? 'Aguardando liberação' : 'Bloqueado';
  function linhaExport(u) {
    const r = u.revenda && revendas.find(x => x.id === u.revenda), mods = modulosTop();
    const v = {
      email: u.email || '', nome: u.nome || '', fone: u.fone || '', perfil: papeisDe(u).map(p => PL_PAPEL[p] || p).join(', '),
      setor: (Array.isArray(u.setores) ? u.setores : []).map(id => (mods.find(m => m.id === id) || {}).titulo || id).join(', '),
      revenda: r ? r.nome : '', gerente: r && ehGerente(r, u.uid) ? 'Sim' : 'Não', estados: estadosU(u).join(', '), situacao: situacaoTxt(u), senha: ''
    };
    return PL_COLS.map(c => v[c.k]);
  }
  function folhaInstrucoes() {
    const mods = modulosTop();
    return { nome: 'Instruções', congelar: true, colunas: [{ titulo: 'Coluna', largura: 24 }, { titulo: 'Como preencher', largura: 110 }], linhas: [
      ...PL_COLS.map(c => [c.t, c.d]), [], ['Regras gerais', 'Uma pessoa por linha. Não mude os títulos da 1ª linha da aba Usuários. Antes de gravar, o app mostra o que vai ser criado ou alterado e as linhas com erro (que ficam de fora).'],
      ['Revendas válidas', revendas.length ? revendas.map(r => r.nome).join(', ') : 'Nenhuma revenda cadastrada.'],
      ['Setores válidos', mods.length ? mods.map(m => m.titulo).join(', ') : 'Nenhum setor configurado.'],
      ['Exemplo', 'maria@empresa.com.br | Maria Souza | (65) 99999-0000 | Vendedor, TASK | ' + (mods[0] ? mods[0].titulo : '') + ' | ' + (revendas[0] ? revendas[0].nome : '') + ' | | | Liberado | senha123']
    ] };
  }
  const soAdm = () => { if (fb.admin) return true; uStatus('Só o administrador pode exportar ou importar usuários.'); return false; };
  $('uExportar').addEventListener('click', async () => {
    if (!soAdm()) return;
    const vis = lista.filter(u => passaFiltro(u, filtroU()));
    if (!vis.length) { uStatus('Nenhum usuário para exportar com esses filtros.'); return; }
    try {
      const P = await carregarPlanilha();
      baixarBlob(P.gerar([{ nome: 'Usuários', filtro: true, colunas: PL_COLS.map(c => ({ titulo: c.t, largura: c.w })), linhas: vis.map(linhaExport) }, folhaInstrucoes()]), `usuarios-shotgun-${hojePl()}.xlsx`);
      uStatus(`${vis.length} ${vis.length === 1 ? 'usuário exportado' : 'usuários exportados'}${vis.length < lista.length ? ' (com os filtros da lista)' : ''}. A planilha não traz senhas.`);
    } catch (err) { uStatus('Não foi possível gerar a planilha. Verifique a internet e tente de novo.'); }
  });
  $('uModelo').addEventListener('click', async () => {
    if (!soAdm()) return;
    try { const P = await carregarPlanilha(); baixarBlob(P.gerar([{ nome: 'Usuários', colunas: PL_COLS.map(c => ({ titulo: c.t, largura: c.w })), linhas: [] }, folhaInstrucoes()]), 'modelo-usuarios-shotgun.xlsx'); uStatus('Modelo baixado. Preencha uma pessoa por linha e use "Importar usuários". A aba Instruções explica cada coluna.'); }
    catch (err) { uStatus('Não foi possível gerar o modelo. Verifique a internet e tente de novo.'); }
  });
  $('uImportar').addEventListener('click', () => { if (soAdm()) { $('uArq').value = ''; $('uArq').click(); } });

  // Lê a planilha e monta o plano: uma entrada por linha com { linha, email, tipo: 'novo'|'alt'|'igual'|'err', erros, avisos, mudancas, dados }
  function planejarImport(folhas) {
    const titulos = {}; PL_COLS.forEach(c => { titulos[normPl(c.t)] = c.k; });
    const apelido = h => titulos[h] || (/e-?mail/.test(h) ? 'email' : /^nome/.test(h) ? 'nome' : /telefone|whats|celular|^fone/.test(h) ? 'fone' : /^perfi/.test(h) ? 'perfil' : /^setor/.test(h) ? 'setor' : /gerente/.test(h) ? 'gerente' : /^revenda/.test(h) ? 'revenda' : /estado/.test(h) ? 'estados' : /situa|status/.test(h) ? 'situacao' : /senha/.test(h) ? 'senha' : '');
    let folha = null, cab = -1, mapa = null;
    for (const f of folhas) {
      for (let r = 0; r < Math.min(6, f.linhas.length); r++) {
        const m = {}; (f.linhas[r] || []).forEach((h, i) => { const k = apelido(normPl(h)); if (k && !(k in m)) m[k] = i; });
        if ('email' in m) { folha = f; cab = r; mapa = m; break; }
      }
      if (folha) break;
    }
    if (!folha) throw new Error('cabecalho');
    const mods = modulosTop(), porEmail = new Map(lista.map(u => [String(u.email || '').toLowerCase(), u])), vistos = new Map(), plano = [];
    for (let r = cab + 1; r < folha.linhas.length; r++) {
      const l = folha.linhas[r] || [], cel = k => k in mapa ? String(l[mapa[k]] ?? '').trim() : '';
      if (!Object.keys(mapa).some(k => cel(k))) continue; // linha em branco
      const it = { linha: r + 1, email: cel('email').toLowerCase(), erros: [], avisos: [], mudancas: [], dados: {} }; plano.push(it);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(it.email)) { it.erros.push(it.email ? 'E-mail inválido.' : 'Falta o e-mail.'); it.tipo = 'err'; continue; }
      if (vistos.has(it.email)) { it.erros.push(`E-mail repetido na planilha (já está na linha ${vistos.get(it.email)}).`); it.tipo = 'err'; continue; }
      vistos.set(it.email, it.linha);
      const u = porEmail.get(it.email), eu = u && perfil && u.uid === perfil.uid; it.u = u;
      const nome = cel('nome').replace(/\s+/g, ' '), fone = cel('fone');
      // Perfil
      let papeis = null; const tp = cel('perfil');
      if (tp) { const ps = []; listaPl(tp).forEach(x => { const n = normPl(x), k = n === 'vendedor' || n === 'vendedora' ? 'vendedor' : n === 'task' ? 'task' : /^financeiro( argo)?$/.test(n) ? 'fin' : /^diretori[ao]s?$/.test(n) ? 'dir' : /^(adm|admin|administrador|administradora)$/.test(n) ? 'adm' : ''; if (!k) it.erros.push(`Perfil "${x}" não existe. Use Vendedor, TASK, Financeiro Argo ou Administrador.`); else if (!ps.includes(k)) ps.push(k); }); if (ps.length) papeis = ps; }
      // Setor no TASK
      let setores = null; const ts = cel('setor');
      if (ts) { if (/^(todos|nenhum|-)$/.test(normPl(ts))) setores = []; else { const ss = []; listaPl(ts).forEach(x => { const m = mods.find(mm => normPl(mm.titulo) === normPl(x) || mm.id === x); if (!m) it.erros.push(`Setor "${x}" não existe${mods.length ? ' (válidos: ' + mods.map(mm => mm.titulo).join(', ') + ')' : ''}.`); else if (!ss.includes(m.id)) ss.push(m.id); }); setores = ss; } }
      // Revenda
      let rev = null; const tr = cel('revenda');
      if (tr) { if (/^(sem revenda|nenhuma|-)$/.test(normPl(tr))) rev = ''; else { const rr = revendas.find(x => normPl(x.nome) === normPl(tr)); if (!rr) it.erros.push(`Revenda "${tr}" não está cadastrada.`); else rev = rr.id; } }
      // Situação
      let ativo = null; const tsit = normPl(cel('situacao'));
      if (tsit) { if (/^(liberad[oa]|ativ[oa]|sim)$/.test(tsit)) ativo = true; else if (/^(bloquead[oa]|inativ[oa]|nao)$/.test(tsit)) ativo = false; else if (/^aguardando/.test(tsit) && u && pend(u)) ativo = null; else it.erros.push(`Situação "${cel('situacao')}" não existe. Use Liberado ou Bloqueado.`); }
      const senha = cel('senha');
      if (!u) {
        if (!nome) it.erros.push('Falta o nome (obrigatório para usuário novo).');
        if (senha.length < 6) it.erros.push(senha ? 'A senha inicial precisa ter pelo menos 6 caracteres.' : 'Falta a senha inicial (obrigatória para usuário novo, mínimo 6 caracteres).');
        if (it.erros.length) { it.tipo = 'err'; continue; }
        const ps = papeis || ['vendedor'];
        it.tipo = 'novo'; it.dados = { nome, email: it.email, fone, papeis: ps, papel: ps.includes('adm') ? 'adm' : ps.includes('vendedor') ? 'vendedor' : 'task', setores: setores || [], revenda: rev || '', ativo: ativo !== false, senha };
        it.mudancas.push([ps.map(p => PL_PAPEL[p]).join(', '), rev ? (revendas.find(x => x.id === rev) || {}).nome : '', ativo === false ? 'Bloqueado' : 'Liberado'].filter(Boolean).join(' · '));
        continue;
      }
      if (it.erros.length) { it.tipo = 'err'; continue; }
      if (senha) it.avisos.push('Senha ignorada: a pessoa já tem conta (use "Nova senha" na lista, se precisar).');
      const up = {}, mud = it.mudancas;
      if (nome && nome !== (u.nome || '')) { up.nome = nome; mud.push(`Nome: ${u.nome || '(vazio)'} → ${nome}`); }
      if (fone && fone !== (u.fone || '')) { up.fone = fone; mud.push(`Telefone: ${u.fone || '(vazio)'} → ${fone}`); }
      if (papeis) {
        const atual = papeisDe(u), igual = atual.length === papeis.length && atual.every(p => papeis.includes(p));
        if (!igual && eu) it.avisos.push('Seu próprio perfil não muda pela planilha.');
        else if (!igual) { up.papeis = papeis; up.papel = papeis.includes('adm') ? 'adm' : papeis.includes('vendedor') ? 'vendedor' : papeis.includes('task') ? 'task' : papeis.includes('fin') ? 'fin' : 'dir'; mud.push(`Perfil: ${atual.map(p => PL_PAPEL[p] || p).join(', ')} → ${papeis.map(p => PL_PAPEL[p]).join(', ')}`); }
      }
      if (setores) {
        const atual = Array.isArray(u.setores) ? u.setores : [], igual = atual.length === setores.length && atual.every(s => setores.includes(s)), nm = ids => ids.length ? ids.map(id => (mods.find(m => m.id === id) || {}).titulo || id).join(', ') : 'Todos';
        if (!igual) { up.setores = setores; mud.push(`Setor no TASK: ${nm(atual)} → ${nm(setores)}`); }
      }
      if (ativo !== null && ativo !== (u.ativo === true)) {
        if (eu) it.avisos.push('Você não pode bloquear a si mesmo.');
        else { Object.assign(up, ativo ? { ativo: true, pendente: false, liberadoEm: F.serverTimestamp() } : { ativo: false }); mud.push(`Situação: ${situacaoTxt(u)} → ${ativo ? 'Liberado' : 'Bloqueado'}`); }
      }
      if (rev !== null && rev !== (u.revenda || '')) { it.revenda = rev; const nr = id => id ? (revendas.find(x => x.id === id) || {}).nome || 'revenda excluída' : 'Sem revenda'; mud.push(`Revenda: ${nr(u.revenda || '')} → ${nr(rev)}`); }
      it.dados = up; it.tipo = mud.length ? 'alt' : 'igual';
    }
    return plano;
  }

  let impPlano = null, impRodando = false;
  const impMsg = t => { $('uImpMsg').textContent = t || ''; };
  function desenharImport(fim) {
    const pl = impPlano, n = t => pl.filter(x => x.tipo === t).length, fazer = pl.filter(x => x.tipo === 'novo' || x.tipo === 'alt');
    const tag = it => it.res ? (it.res.ok ? '<span class="uimptag ok">Feito</span>' : '<span class="uimptag err">Falhou</span>') : ({ novo: '<span class="uimptag novo">Novo</span>', alt: '<span class="uimptag alt">Alterar</span>', igual: '<span class="uimptag">Sem alteração</span>', err: '<span class="uimptag err">Erro</span>' })[it.tipo];
    const row = it => `<div class="uimprow"><span class="uln">Linha ${it.linha}</span><span class="uid">${esc(it.u ? it.u.nome + ' · ' + it.email : it.dados.nome ? it.dados.nome + ' · ' + it.email : it.email || '(sem e-mail)')}${it.mudancas.map(m => `<small>${esc(m)}</small>`).join('')}${it.erros.map(m => `<span class="uerr">${esc(m)}</span>`).join('')}${it.avisos.map(m => `<small>${esc(m)}</small>`).join('')}${it.res ? `<span class="${it.res.ok ? 'uok' : 'uerr'}">${esc(it.res.msg)}</span>` : ''}</span>${tag(it)}</div>`;
    const grupo = (tit, xs) => xs.length ? `<p class="uimpgr">${tit} (${xs.length})</p>${xs.map(row).join('')}` : '';
    const iguais = pl.filter(x => x.tipo === 'igual');
    if (fim) { const fz = pl.filter(x => x.res); $('uImpLista').innerHTML = grupo('Não gravados', fz.filter(x => !x.res.ok)) + grupo('Gravados', fz.filter(x => x.res.ok)) + grupo('Com erro: ficaram de fora', pl.filter(x => x.tipo === 'err')); }
    else $('uImpLista').innerHTML = grupo('Com erro: ficam de fora', pl.filter(x => x.tipo === 'err')) + grupo('Usuários novos', pl.filter(x => x.tipo === 'novo')) + grupo('Cadastros que mudam', pl.filter(x => x.tipo === 'alt')) + grupo('Sem alteração', iguais.filter(x => x.avisos.length)) + (iguais.some(x => !x.avisos.length) ? `<p class="uimpgr">Sem alteração (${iguais.filter(x => !x.avisos.length).length})</p>` : '') || '<p class="uvazio" style="padding:12px">A planilha não tem nenhuma linha preenchida.</p>';
    if (fim) {
      const ok = fazer.filter(x => x.res && x.res.ok).length, falha = fazer.filter(x => x.res && !x.res.ok).length;
      $('uImpResumo').innerHTML = `<span class="ucnt">${ok}</span> ${ok === 1 ? 'usuário gravado' : 'usuários gravados'}${falha ? ` · <span class="ucnt">${falha}</span> com falha (veja abaixo)` : ''}.`;
      $('uImpOk').hidden = true; $('uImpCancelar').textContent = 'Fechar';
      return;
    }
    $('uImpResumo').innerHTML = `<span class="ucnt">${n('novo')}</span> ${n('novo') === 1 ? 'novo' : 'novos'} · <span class="ucnt">${n('alt')}</span> para alterar · <span class="ucnt">${n('igual')}</span> sem alteração · <span class="ucnt">${n('err')}</span> com erro`;
    if (impRodando) return;
    $('uImpOk').hidden = false; $('uImpOk').disabled = !fazer.length; $('uImpCancelar').textContent = 'Cancelar';
    $('uImpOk').textContent = fazer.length ? `Gravar ${fazer.length} ${fazer.length === 1 ? 'usuário' : 'usuários'}` : 'Nada para gravar';
    impMsg(n('err') ? 'As linhas com erro ficam de fora. Corrija na planilha e importe de novo, se quiser: quem já foi gravado aparece como "Sem alteração".' : n('novo') ? 'Cada usuário novo recebe a senha inicial da planilha e troca no primeiro acesso.' : '');
  }
  $('uArq').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f || !soAdm()) return;
    uStatus('Lendo a planilha…');
    try {
      const P = await carregarPlanilha();
      impPlano = planejarImport(await P.ler(f)); uStatus('');
      desenharImport(); $('uImpDlg').showModal();
    } catch (err) {
      const m = err && err.message;
      uStatus(m === 'xls' ? 'Esse arquivo é do Excel antigo (.xls). Abra no Excel e salve como "Pasta de Trabalho do Excel (.xlsx)".' :
        m === 'cabecalho' ? 'Não achei a coluna "E-mail (login)" na planilha. Use o modelo ("Baixar modelo") ou uma exportação desta tela.' :
        m === 'compressao' ? 'Este navegador não consegue abrir a planilha. Atualize o navegador ou use o Chrome.' : 'Não foi possível ler o arquivo. Confira se é uma planilha .xlsx.');
    }
  });
  const fecharImp = () => { if (impRodando) return; $('uImpDlg').close(); impPlano = null; };
  $('uImpFechar').addEventListener('click', fecharImp); $('uImpCancelar').addEventListener('click', fecharImp);
  $('uImpDlg').addEventListener('cancel', e => { if (impRodando) e.preventDefault(); else impPlano = null; });
  // Cria a conta no Firebase Auth (instância separada para não deslogar o ADM) e o cadastro; e-mail de alguém excluído é reativado
  async function criarUsuarioPl(d) {
    const doc0 = { nome: d.nome, email: d.email, fone: d.fone, papel: d.papel, papeis: d.papeis, ativo: d.ativo, trocarSenha: true, criado: F.serverTimestamp() };
    if (d.setores.length) doc0.setores = d.setores; if (d.revenda) doc0.revenda = d.revenda;
    try {
      app2 = app2 || initializeApp(C, 'cadastro');
      const auth2 = A.getAuth(app2); auth2.languageCode = 'pt-BR';
      const cred = await A.createUserWithEmailAndPassword(auth2, d.email, d.senha);
      await F.setDoc(F.doc(db, 'usuarios', cred.user.uid), doc0);
      await A.signOut(auth2);
      return 'Conta criada. Passe para a pessoa o link do app, o e-mail e a senha inicial.';
    } catch (err) {
      if (!/email-already-in-use/.test(err.code || '')) throw err;
      const qs = await F.getDocs(F.query(F.collection(db, 'usuarios'), F.where('email', '==', d.email))), ant = qs.docs[0];
      if (!ant || !ant.data().excluido) throw Object.assign(new Error('existe'), { code: 'ja-existe' });
      const up = { nome: d.nome, fone: d.fone, papel: d.papel, papeis: d.papeis, ativo: d.ativo, excluido: false, trocarSenha: false, setores: d.setores, revenda: d.revenda || F.deleteField() };
      await F.updateDoc(ant.ref, up);
      await A.sendPasswordResetEmail(auth, d.email);
      return `Já tinha sido cadastrado e foi reativado. A senha inicial não vale: chegou um e-mail em ${d.email} para criar uma nova.`;
    }
  }
  $('uImpOk').addEventListener('click', async () => {
    if (!impPlano || impRodando || !soAdm()) return;
    const fazer = impPlano.filter(x => x.tipo === 'novo' || x.tipo === 'alt');
    impRodando = true; $('uImpOk').disabled = true; $('uImpCancelar').disabled = true; $('uImpFechar').disabled = true;
    let parou = false;
    for (let i = 0; i < fazer.length; i++) {
      const it = fazer[i];
      impMsg(`Gravando ${i + 1} de ${fazer.length}…`);
      if (parou) { it.res = { ok: false, msg: 'Não gravado: o Firebase limitou os cadastros seguidos. Espere alguns minutos e importe a mesma planilha de novo.' }; continue; }
      try {
        if (it.tipo === 'novo') it.res = { ok: true, msg: await criarUsuarioPl(it.dados) };
        else {
          if (Object.keys(it.dados).length) await F.updateDoc(F.doc(db, 'usuarios', it.u.uid), it.dados);
          if ('revenda' in it) await vincularRevenda(it.u.uid, it.revenda);
          it.res = { ok: true, msg: 'Alterado.' };
        }
      } catch (err) {
        const c = err.code || '';
        if (/too-many-requests|quota/.test(c)) parou = true;
        it.res = { ok: false, msg: c === 'ja-existe' || /email-already-in-use/.test(c) ? 'Esse e-mail já tem conta no Firebase, mas não está na lista de usuários.' : parou ? 'Não gravado: o Firebase limitou os cadastros seguidos. Espere alguns minutos e importe a mesma planilha de novo.' : /permission/.test(c) ? 'Sem permissão para gravar (confira as regras do Firestore).' : 'Não foi possível gravar (' + (c || 'erro') + ').' };
      }
      desenharImport();
    }
    impRodando = false; $('uImpCancelar').disabled = false; $('uImpFechar').disabled = false;
    desenharImport(true);
    const ok = fazer.filter(x => x.res && x.res.ok).length; impMsg(''); uStatus(`Importação concluída: ${ok} de ${fazer.length} ${fazer.length === 1 ? 'usuário gravado' : 'usuários gravados'}.`);
  });

  /* ---------- Parâmetros Módulos TASK: exportar e importar processos em planilha Excel (só ADM) ----------
     Uma linha por processo, mesmo layout na exportação, no modelo e na importação. A importação NÃO publica: ela muda os
     módulos desta tela (o rascunho) e o ADM confere, usa "Salvar parcial" ou publica como sempre. Por isso a proteção contra
     gravar por cima de outra publicação (1.12.14/1.12.15) continua valendo: a tela precisa ter lido os módulos do servidor e
     o Publicar ainda confere se alguém publicou depois. A linha descreve o processo inteiro: célula vazia em Responsável,
     Prazo ou Tópico deixa o campo vazio (Sem tópico). Processo que não está na planilha fica como está (a importação não exclui).
     Chave: o Código (id do processo, vem na exportação); sem Código, o nome do processo dentro do módulo. */
  const PP_COLS = [
    { k: 'mod', t: 'Módulo', w: 30, d: 'Obrigatório. Nome do módulo, igual ao da tela Parâmetros Módulos TASK. A planilha não cria módulos: use "+ Novo módulo" na tela antes.' },
    { k: 'top', t: 'Tópico', w: 26, d: 'Nome do tópico dentro do módulo. Tópico que ainda não existe é criado. Vazio (ou "Sem tópico") deixa o processo sem tópico; no card ele aparece como Geral.' },
    { k: 'proc', t: 'Processo', w: 40, d: 'Obrigatório. Nome do processo. Com o mesmo nome (ou o mesmo Código) no módulo, altera o processo; nome novo cria um processo.' },
    { k: 'resp', t: 'Responsável padrão', w: 24, d: 'Opcional (ex.: Implantação). Vazio deixa sem responsável.' },
    { k: 'prazo', t: 'Prazo (dias após a Data da Base)', w: 18, d: 'Número inteiro de dias, 0 ou mais. Vazio deixa sem prazo.' },
    { k: 'foto', t: 'Foto ao finalizar', w: 16, d: 'Sim para o processo só ser finalizado com uma foto anexada. Não ou vazio: não exige.' },
    { k: 'ordem', t: 'Ordem', w: 10, d: 'Posição do processo dentro do módulo (1, 2, 3...). No card, os processos continuam agrupados por tópico. Vazio mantém a posição atual (processo novo vai para o fim).' },
    { k: 'cod', t: 'Código (não altere)', w: 18, d: 'Vem preenchido na exportação e identifica o processo, mesmo que você troque o nome. Deixe vazio nas linhas novas e não copie o código de uma linha para outra.' }
  ];
  const mpStatus = t => { $('mpStatus').textContent = t || ''; };
  const soAdmMp = () => { if (fb.admin) return true; mpStatus('Só o administrador pode exportar ou importar processos.'); return false; };
  const mpPronto = () => { if (MOD) return true; mpStatus('Os módulos ainda não foram lidos do servidor. Toque em "Tentar de novo" e depois use a planilha.'); return false; };
  const mpAlvo = () => (MOD && modFiltro && MOD.secoes.find(s => s.id === modFiltro)) || null; // módulo escolhido na planilha (null = todos)
  const arqMod = s => s ? '-' + (normPl(modNome(s)).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'modulo') : '';
  const simPl = v => /^(sim|s|x|true|1|verdadeiro|exigir|yes)$/.test(normPl(v));
  const naoPl = v => !normPl(v) || /^(nao|n|false|0|falso|no|-)$/.test(normPl(v));
  function linhasMp(secoes) {
    const out = [];
    secoes.forEach(s => {
      const g = window.procGrupos ? window.procGrupos(s) : [{ id: '', procs: s.processos || [] }]; let n = 0;
      g.forEach(gr => gr.procs.forEach(x => { n++; out.push([String(s.titulo || '').trim(), window.topicoDe ? window.topicoDe(s, x) : '', x.t || '', x.resp || '', String(x.prazo ?? '') === '' ? '' : (isFinite(+x.prazo) ? +x.prazo : String(x.prazo)), x.foto ? 'Sim' : 'Não', n, x.id || '']); }));
    });
    return out;
  }
  function folhaInstrMp(alvo) {
    const ss = alvo ? [alvo] : MOD ? MOD.secoes : [];
    return { nome: 'Instruções', colunas: [{ titulo: 'Coluna', largura: 30 }, { titulo: 'Como preencher', largura: 110 }], linhas: [
      ...PP_COLS.map(c => [c.t, c.d]), [],
      ['Regras gerais', 'Um processo por linha. Não mude os títulos da 1ª linha da aba Processos. A importação não exclui processos: para tirar um, use o ✕ na tela. Antes de aplicar, o app mostra o que vai ser criado ou alterado e as linhas com erro (que ficam de fora).'],
      ...(alvo ? [['Só o módulo ' + modNome(alvo), 'Esta planilha é do módulo ' + modNome(alvo) + '. A coluna Módulo pode ficar vazia (vale este módulo). Ao importar com este módulo escolhido, linhas de outros módulos ficam de fora.']] : []),
      ['Nada vai para a equipe', 'A importação muda só os módulos da tela (rascunho). Confira e use "Salvar parcial" para guardar ou "Salvar e publicar módulos" para valer nos cards do TASK.'],
      ...ss.map(s => ['Módulo: ' + (String(s.titulo || '').trim() || 'Sem nome'), ((s.topicos || []).filter(x => x && x.id).length ? 'Tópicos: ' + s.topicos.filter(x => x && x.id).map(x => x.t || 'Tópico').join(', ') : 'Sem tópicos') + ' · ' + (s.processos || []).length + ' processo' + ((s.processos || []).length === 1 ? '' : 's')]),
      ['Exemplo', (ss[0] ? String(ss[0].titulo || '').trim() : 'Implantação') + ' | Infra | Cadastro de produtos | Implantação | 5 | Sim | 1 | (vazio)']
    ] };
  }
  $('mpExportar').addEventListener('click', async () => {
    if (!soAdmMp() || !mpPronto()) return;
    const alvo = mpAlvo(), ss = alvo ? [alvo] : MOD.secoes, linhas = linhasMp(ss);
    if (!linhas.length) { mpStatus('Nenhum processo para exportar' + (alvo ? ' no módulo ' + modNome(alvo) + '.' : '.')); return; }
    try {
      const P = await carregarPlanilha();
      baixarBlob(P.gerar([{ nome: 'Processos', filtro: true, colunas: PP_COLS.map(c => ({ titulo: c.t, largura: c.w })), linhas }, folhaInstrMp(alvo)]), `processos-shotgun${arqMod(alvo)}-${hojePl()}.xlsx`);
      mpStatus(`${linhas.length} ${linhas.length === 1 ? 'processo exportado' : 'processos exportados'}${alvo ? ' do módulo ' + modNome(alvo) : ' de todos os módulos'}${modSujo || modRasc ? '. A planilha traz o que está na tela, inclusive alterações ainda não publicadas.' : '.'}`);
    } catch (err) { mpStatus('Não foi possível gerar a planilha. Verifique a internet e tente de novo.'); }
  });
  $('mpModelo').addEventListener('click', async () => {
    if (!soAdmMp()) return;
    const alvo = mpAlvo();
    try { const P = await carregarPlanilha(); baixarBlob(P.gerar([{ nome: 'Processos', colunas: PP_COLS.map(c => ({ titulo: c.t, largura: c.w })), linhas: [] }, folhaInstrMp(alvo)]), `modelo-processos-shotgun${arqMod(alvo)}.xlsx`); mpStatus(alvo ? `Modelo do módulo ${modNome(alvo)} baixado. Preencha um processo por linha (a coluna Módulo pode ficar vazia) e use "Importar processos" com este módulo escolhido.` : 'Modelo baixado. Preencha um processo por linha e use "Importar processos". A aba Instruções explica cada coluna e lista os módulos.'); }
    catch (err) { mpStatus('Não foi possível gerar o modelo. Verifique a internet e tente de novo.'); }
  });
  $('mpImportar').addEventListener('click', () => { if (soAdmMp() && mpPronto()) { $('mpArq').value = ''; $('mpArq').click(); } });

  // Monta o plano: uma entrada por linha { linha, s (módulo), p (processo existente), tipo: 'novo'|'alt'|'igual'|'err', erros, avisos, mudancas, v }
  function planejarMp(folhas, alvo) {
    const titulos = {}; PP_COLS.forEach(c => { titulos[normPl(c.t)] = c.k; });
    const apelido = h => titulos[h] || (/^modulo|^setor/.test(h) ? 'mod' : /^topico|^grupo/.test(h) ? 'top' : /^processo/.test(h) ? 'proc' : /respons/.test(h) ? 'resp' : /^prazo/.test(h) ? 'prazo' : /foto/.test(h) ? 'foto' : /^ordem|^posicao/.test(h) ? 'ordem' : /^codigo|^id$/.test(h) ? 'cod' : '');
    let folha = null, cab = -1, mapa = null;
    for (const f of folhas) {
      for (let r = 0; r < Math.min(6, f.linhas.length); r++) {
        const m = {}; (f.linhas[r] || []).forEach((h, i) => { const k = apelido(normPl(h)); if (k && !(k in m)) m[k] = i; });
        if (('mod' in m || alvo) && 'proc' in m) { folha = f; cab = r; mapa = m; break; }
      }
      if (folha) break;
    }
    if (!folha) throw new Error('cabecalho');
    const plano = [], usados = new Map(), novosNome = new Map(), topNovos = new Map();
    const pos = new Map(); MOD.secoes.forEach(s => (s.processos || []).forEach((x, i) => pos.set(x, i + 1)));
    for (let r = cab + 1; r < folha.linhas.length; r++) {
      const l = folha.linhas[r] || [], cel = k => k in mapa ? String(l[mapa[k]] ?? '').trim() : '';
      if (!Object.keys(mapa).some(k => cel(k))) continue; // linha em branco
      const it = { linha: r + 1, erros: [], avisos: [], mudancas: [], v: {} }; plano.push(it);
      const tm = cel('mod'), nome = cel('proc').replace(/\s+/g, ' ');
      it.nomeMod = tm; it.nome = nome;
      if (alvo && tm && normPl(tm) !== normPl(alvo.titulo)) { it.tipo = 'fora'; it.avisos.push(`É do módulo "${tm}": fica de fora porque a importação é só do módulo ${modNome(alvo)}.`); continue; }
      const s = alvo || (tm && MOD.secoes.find(x => normPl(x.titulo) === normPl(tm)));
      if (!s && !tm) it.erros.push('Falta o módulo.');
      else if (!s) it.erros.push(`Módulo "${tm}" não existe nesta tela. Crie com "+ Novo módulo" ou use um destes: ${MOD.secoes.map(x => String(x.titulo || '').trim()).filter(Boolean).join(', ')}.`);
      if (!nome) it.erros.push('Falta o nome do processo.');
      if (it.erros.length) { it.tipo = 'err'; continue; }
      it.s = s;
      // Tópico
      const tt = cel('top').replace(/\s+/g, ' '); let top = '', topNovo = '';
      if (tt && !/^(sem topico|geral|nenhum|-)$/.test(normPl(tt))) {
        const ex = (s.topicos || []).find(x => x && x.id && normPl(x.t) === normPl(tt));
        if (ex) top = ex.id; else { topNovo = tt; const ks = s.id + '|' + normPl(tt); if (!topNovos.has(ks)) topNovos.set(ks, tt); }
      }
      // Prazo, foto e ordem
      const tpz = cel('prazo').replace(/\s*dias?$/i, ''); let prazo = '';
      if (tpz) { if (/^\d+([.,]0+)?$/.test(tpz)) prazo = String(parseInt(tpz, 10)); else it.erros.push(`Prazo "${cel('prazo')}" inválido: use um número inteiro de dias (0 ou mais).`); }
      const tf = cel('foto'); let foto = false;
      if (simPl(tf)) foto = true; else if (!naoPl(tf)) it.erros.push(`Foto ao finalizar "${tf}" inválido: use Sim ou Não.`);
      const to = cel('ordem'); let ordem = null;
      if (to) { if (/^\d+([.,]0+)?$/.test(to) && parseInt(to, 10) > 0) ordem = parseInt(to, 10); else it.erros.push(`Ordem "${to}" inválida: use 1, 2, 3...`); }
      // Processo existente: pelo Código; sem código (ou código de outro módulo), pelo nome
      const cod = cel('cod'); let p = null;
      if (cod) { p = (s.processos || []).find(x => x.id === cod) || null; if (!p) it.avisos.push(MOD.secoes.some(x => x !== s && (x.processos || []).some(y => y.id === cod)) ? 'O Código é de um processo de outro módulo; a linha foi tratada pelo nome.' : 'Código não encontrado; a linha foi tratada pelo nome.'); }
      if (!p) p = (s.processos || []).find(x => normPl(x.t) === normPl(nome) && !usados.has(x)) || null;
      if (p && usados.has(p)) it.erros.push(`Este processo já está na linha ${usados.get(p)}.`);
      if (!p) { const kn = s.id + '|' + normPl(nome); if (novosNome.has(kn)) it.erros.push(`Processo repetido na planilha (já está na linha ${novosNome.get(kn)}).`); else if (!it.erros.length) novosNome.set(kn, it.linha); }
      if (it.erros.length) { it.tipo = 'err'; continue; }
      it.v = { t: nome, resp: cel('resp'), prazo, foto, top, topNovo, ordem };
      if (!p) { it.tipo = 'novo'; it.mudancas.push([topNovo ? 'Tópico novo: ' + topNovo : top ? 'Tópico: ' + window.topicoDe(s, { top }) : 'Sem tópico', it.v.resp && 'Responsável: ' + it.v.resp, prazo && 'Prazo: ' + prazo + (prazo === '1' ? ' dia' : ' dias'), foto && 'Exige foto', ordem && 'Ordem ' + ordem].filter(Boolean).join(' · ')); continue; }
      usados.set(p, it.linha); it.p = p;
      const mud = it.mudancas, vz = x => x === '' || x == null ? '(vazio)' : x;
      if (nome !== p.t) mud.push(`Nome: ${p.t || '(vazio)'} → ${nome}`);
      if (it.v.resp !== (p.resp || '')) mud.push(`Responsável: ${vz(p.resp || '')} → ${vz(it.v.resp)}`);
      if (prazo !== String(p.prazo ?? '')) mud.push(`Prazo: ${vz(String(p.prazo ?? ''))} → ${vz(prazo)}`);
      if (foto !== !!p.foto) mud.push(`Foto ao finalizar: ${p.foto ? 'Sim' : 'Não'} → ${foto ? 'Sim' : 'Não'}`);
      const topAtual = window.topicoDe(s, p);
      if (topNovo) mud.push(`Tópico: ${topAtual || 'Sem tópico'} → ${topNovo} (novo)`);
      else if (top !== ((p.top && (s.topicos || []).some(x => x.id === p.top)) ? p.top : '')) mud.push(`Tópico: ${topAtual || 'Sem tópico'} → ${top ? window.topicoDe(s, { top }) : 'Sem tópico'}`);
      if (ordem && ordem !== pos.get(p)) mud.push(`Ordem: ${pos.get(p)} → ${ordem}`);
      it.tipo = mud.length ? 'alt' : 'igual';
    }
    return { plano, topNovos, alvo };
  }

  let mpPlano = null;
  const mpMsg = t => { $('mpImpMsg').textContent = t || ''; };
  function desenharMp() {
    const pl = mpPlano.plano, n = t => pl.filter(x => x.tipo === t).length, fazer = pl.filter(x => x.tipo === 'novo' || x.tipo === 'alt');
    const tag = it => ({ fora: '<span class="uimptag">Outro módulo</span>', novo: '<span class="uimptag novo">Novo</span>', alt: '<span class="uimptag alt">Alterar</span>', igual: '<span class="uimptag">Sem alteração</span>', err: '<span class="uimptag err">Erro</span>' })[it.tipo];
    const onde = it => it.s ? String(it.s.titulo || '').trim() : it.nomeMod || '(sem módulo)';
    const row = it => `<div class="uimprow"><span class="uln">Linha ${it.linha}</span><span class="uid">${esc(it.nome || '(sem nome)')}<small>Módulo: ${esc(onde(it))}</small>${it.mudancas.map(m => `<small>${esc(m)}</small>`).join('')}${it.erros.map(m => `<span class="uerr">${esc(m)}</span>`).join('')}${it.avisos.map(m => `<small>${esc(m)}</small>`).join('')}</span>${tag(it)}</div>`;
    const grupo = (tit, xs) => xs.length ? `<p class="uimpgr">${tit} (${xs.length})</p>${xs.map(row).join('')}` : '';
    const iguais = pl.filter(x => x.tipo === 'igual');
    $('mpImpTit').textContent = mpPlano.alvo ? 'Importar processos: ' + modNome(mpPlano.alvo) : 'Importar processos: todos os módulos';
    $('mpImpLista').innerHTML = grupo('Com erro: ficam de fora', pl.filter(x => x.tipo === 'err')) + grupo('Processos novos', pl.filter(x => x.tipo === 'novo')) + grupo('Processos que mudam', pl.filter(x => x.tipo === 'alt')) + grupo('Sem alteração', iguais.filter(x => x.avisos.length)) + (iguais.some(x => !x.avisos.length) ? `<p class="uimpgr">Sem alteração (${iguais.filter(x => !x.avisos.length).length})</p>` : '') + grupo('De outros módulos: ficam de fora', pl.filter(x => x.tipo === 'fora')) || '<p class="uvazio" style="padding:12px">A planilha não tem nenhuma linha preenchida.</p>';
    const tn = [...new Set(fazer.filter(x => x.v.topNovo).map(x => x.s.id + '|' + normPl(x.v.topNovo)))].length;
    $('mpImpResumo').innerHTML = `<span class="ucnt">${n('novo')}</span> ${n('novo') === 1 ? 'novo' : 'novos'} · <span class="ucnt">${n('alt')}</span> para alterar · <span class="ucnt">${n('igual')}</span> sem alteração · <span class="ucnt">${n('err')}</span> com erro${n('fora') ? ` · <span class="ucnt">${n('fora')}</span> de outros módulos` : ''}${tn ? ` · <span class="ucnt">${tn}</span> ${tn === 1 ? 'tópico novo' : 'tópicos novos'}` : ''}`;
    $('mpImpOk').disabled = !fazer.length;
    $('mpImpOk').textContent = fazer.length ? `Aplicar ${fazer.length} ${fazer.length === 1 ? 'processo' : 'processos'} no rascunho` : 'Nada para aplicar';
    mpMsg((n('err') || n('fora') ? 'As linhas com erro ou de outros módulos ficam de fora. ' : '') + 'Nada vai para a equipe agora: depois de aplicar, confira a tela e use "Salvar parcial" ou "Salvar e publicar módulos".');
  }
  $('mpArq').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f || !soAdmMp() || !mpPronto()) return;
    mpStatus('Lendo a planilha…');
    try {
      const P = await carregarPlanilha();
      mpPlano = planejarMp(await P.ler(f), mpAlvo()); mpStatus('');
      desenharMp(); $('mpImpDlg').showModal();
    } catch (err) {
      const m = err && err.message;
      mpStatus(m === 'xls' ? 'Esse arquivo é do Excel antigo (.xls). Abra no Excel e salve como "Pasta de Trabalho do Excel (.xlsx)".' :
        m === 'cabecalho' ? 'Não achei as colunas "Módulo" e "Processo" na planilha. Use o modelo ("Baixar modelo") ou uma exportação desta tela.' :
        m === 'compressao' ? 'Este navegador não consegue abrir a planilha. Atualize o navegador ou use o Chrome.' : 'Não foi possível ler o arquivo. Confira se é uma planilha .xlsx.');
    }
  });
  const fecharMp = () => { $('mpImpDlg').close(); mpPlano = null; };
  $('mpImpFechar').addEventListener('click', fecharMp); $('mpImpCancelar').addEventListener('click', fecharMp);
  $('mpImpDlg').addEventListener('cancel', () => { mpPlano = null; });
  // Aplica nos módulos da tela (MOD). Não grava nada no servidor: o ADM publica ou salva o rascunho depois.
  $('mpImpOk').addEventListener('click', () => {
    if (!mpPlano || !soAdmMp() || !mpPronto()) return;
    const fazer = mpPlano.plano.filter(x => x.tipo === 'novo' || x.tipo === 'alt');
    if (fazer.some(x => !MOD.secoes.includes(x.s)) || (mpPlano.alvo || null) !== mpAlvo()) { fecharMp(); mpStatus('Os módulos da tela mudaram depois que a planilha foi lida. Importe de novo.'); return; }
    let seq = 0; const nid = pre => pre + Date.now().toString(36) + (seq++).toString(36);
    const topId = new Map(); // s.id|nome normalizado -> id do tópico criado
    const tocados = new Set();
    fazer.forEach(it => {
      const s = it.s, v = it.v; tocados.add(s);
      let top = v.top;
      if (v.topNovo) { const k = s.id + '|' + normPl(v.topNovo); if (!topId.has(k)) { const id = nid('t'); s.topicos = (s.topicos || []).filter(x => x && x.id); s.topicos.push({ id, t: v.topNovo }); topId.set(k, id); } top = topId.get(k); }
      const p = it.p || { id: nid('p') };
      p.t = v.t; p.resp = v.resp; p.prazo = v.prazo; p.top = top; if (v.foto) p.foto = true; else delete p.foto;
      if (!it.p) { s.processos = s.processos || []; s.processos.push(p); }
      it.alvo = p;
    });
    // Ordem: quem tem Ordem na planilha vai para essa posição; os outros mantêm a atual (novos sem Ordem vão para o fim)
    tocados.forEach(s => {
      const ord = new Map(fazer.filter(x => x.s === s && x.v.ordem).map(x => [x.alvo, x.v.ordem])); if (!ord.size) return;
      s.processos = s.processos.map((p, i) => ({ p, i, k: ord.has(p) ? ord.get(p) : fazer.some(x => x.alvo === p && !x.p) ? Infinity : i + 1, pl: ord.has(p) ? 0 : 1 }))
        .sort((a, b) => a.k - b.k || a.pl - b.pl || a.i - b.i).map(x => x.p);
    });
    const nn = fazer.filter(x => !x.p).length, na = fazer.length - nn;
    const alvoAp = mpPlano.alvo;
    fecharMp(); marcarMod(); desenharMod();
    const txt = `Planilha aplicada na tela${alvoAp ? ' (módulo ' + modNome(alvoAp) + ')' : ''}: ${nn} ${nn === 1 ? 'processo novo' : 'processos novos'} e ${na} ${na === 1 ? 'alterado' : 'alterados'}. Nada foi publicado: confira e use "Salvar parcial" ou "Salvar e publicar módulos".`;
    modStatus(txt); mpStatus(txt);
  });
}
