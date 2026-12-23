// Administração › Manutenção do app › aba E-mails (só ADM).
// Configura o e-mail que envia os avisos do Shotgun (hoje: base liberada no TASK). Tudo passa pela função emailConfig do servidor
// (functions/index.js): ela envia um teste antes de guardar, e a senha fica cifrada no cofre, sem voltar para o app.
// Capturas e testes sem Firebase: window.sgMailServidor = async (nome, dados) => ({ ligado, host, port, user, nome, por, em, teste }).
(function () {
  const $ = id => document.getElementById(id);
  if (!$('logPainelMail')) return;
  let admin = false, carregado = false, ocupado = false, atual = { ligado: false }, fns = null;
  const msg = (t, erro) => { $('mailMsg').textContent = t || ''; $('mailMsg').classList.toggle('erro', !!erro); };

  async function chamar(dados) {
    if (window.sgMailServidor) return window.sgMailServidor('emailConfig', dados);
    if (!fns) fns = (async () => {
      const b = 'https://www.gstatic.com/firebasejs/10.12.2/';
      const [{ getApp }, Fx] = await Promise.all([import(b + 'firebase-app.js'), import(b + 'firebase-functions.js')]);
      return { Fx, f: Fx.getFunctions(getApp(), 'us-central1') };
    })().catch(e => { fns = null; throw new Error('Sem conexão com o servidor. Confira a internet e tente de novo.'); });
    const { Fx, f } = await fns;
    try { return (await Fx.httpsCallable(f, 'emailConfig', { timeout: 60000 })(dados)).data; }
    catch (e) {
      const c = String(e && e.code || '');
      if (c === 'functions/not-found' || (c === 'functions/internal' && /internal/i.test(e.message))) throw new Error('O servidor de e-mails ainda não respondeu. Se o app acabou de ser atualizado, tente de novo em alguns minutos.');
      throw new Error(e && e.message ? e.message : 'Não foi possível concluir.');
    }
  }

  function mostrar(c) {
    atual = c || { ligado: false };
    const em = atual.em ? new Date(atual.em).toLocaleDateString('pt-BR') : '';
    $('mailSit').textContent = atual.ligado ? `Ligado: os avisos saem de ${atual.user}${em ? `, desde ${em}` : ''}${atual.por ? `, por ${atual.por}` : ''}.` : 'Desligado: os avisos chegam só no sino.';
    $('mailUser').value = atual.user || ''; $('mailNome').value = atual.nome || 'Shotgun'; $('mailHost').value = atual.host || 'smtp.gmail.com'; $('mailPort').value = String(atual.port || 465);
    $('mailSenha').value = ''; $('mailSenha').placeholder = atual.ligado ? 'Guardada. Preencha só para trocar' : '16 letras geradas pelo Google';
    $('mailDesligar').hidden = !atual.ligado; $('mailDesligar').textContent = 'Desligar os e-mails'; delete $('mailDesligar').dataset.ok;
  }
  async function fazer(dados, espera, pronto) {
    if (ocupado) return; ocupado = true; $('mailSalvar').disabled = $('mailDesligar').disabled = true; msg(espera);
    try { const r = await chamar(dados); mostrar(r); carregado = true; msg(pronto ? pronto(r) : ''); }
    catch (e) { msg(e.message, true); }
    finally { ocupado = false; $('mailSalvar').disabled = $('mailDesligar').disabled = false; }
  }
  const carregar = () => { if (admin && !carregado) { $('mailSit').textContent = ''; fazer({ acao: 'ver' }, 'Carregando…'); } };

  $('mailForm').addEventListener('submit', e => {
    e.preventDefault();
    fazer({ acao: 'salvar', user: $('mailUser').value, senha: $('mailSenha').value, nome: $('mailNome').value, host: $('mailHost').value, port: Number($('mailPort').value) }, 'Enviando o teste…', r => `Salvo. Mandei um e-mail de teste para ${r.teste}. Se não chegar, olhe o spam.`);
  });
  $('mailDesligar').addEventListener('click', e => {
    const b = e.currentTarget; if (!b.dataset.ok) { b.dataset.ok = '1'; b.textContent = 'Confirmar: desligar'; return; }
    fazer({ acao: 'desligar' }, 'Desligando…', () => 'Desligado. A senha guardada foi apagada.');
  });
  const naAba = () => !$('viewLog').hidden && !$('logPainelMail').hidden;
  window.addEventListener('argo-perfil', e => { admin = !!e.detail.admin; carregado = false; if (naAba()) carregar(); });
  window.addEventListener('argo-sair', () => { admin = false; carregado = false; mostrar(null); msg(''); });
  window.addEventListener('sg-log-aba', e => { if (e.detail === 'mail') carregar(); });
})();
