// Notas fiscais (NFS-e): cada revenda emite todo mês a nota de serviço dela para a Argo, pelo Emissor Nacional.
// - Aba "Notas fiscais" (ADM e gerente de revenda): certificado A1, conferência, emissão, histórico, PDF, XML, cancelamento.
// - Administração > Revendas (só ADM): bloco "Nota fiscal mensal" em cada revenda, com o valor e os dados fiscais.
// A emissão roda nas funções do servidor (functions/index.js), porque o navegador não faz mTLS com o certificado.
// Dados: revendas/{rid}.nfse (cadastro, o ADM grava), revendas/{rid}.nfseCert (resumo do certificado, o servidor grava),
// notasFiscais/{id} (histórico, só o servidor grava). O certificado fica cifrado em nfseCofre/{rid}, que o app não lê.
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dig = v => String(v ?? '').replace(/\D/g, '');
  const brl = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const MES3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const compTxt = c => { const [a, m] = String(c || '').split('-'); return m ? `${MES3[+m - 1]}/${a}` : ''; };
  const compLongo = c => { const [a, m] = String(c || '').split('-'); return m ? `${MESES[+m - 1]} de ${a}` : ''; };
  const dt = ts => ts && ts.toDate ? ts.toDate() : ts && ts.seconds ? new Date(ts.seconds * 1000) : typeof ts === 'string' && ts ? new Date(ts) : null;
  const dataBr = d => d ? d.toLocaleDateString('pt-BR') : '';
  const fmtCnpj = v => dig(v).replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  const fmtTrib = v => dig(v).replace(/^(\d{2})(\d{2})(\d{2})$/, '$1.$2.$3');
  const fmtNbs = v => dig(v).replace(/^(\d)(\d{4})(\d{2})(\d{2})$/, '$1.$2.$3.$4');
  // Tomadora: a mesma das funções do servidor (TOMADOR_PADRAO). Só para mostrar na conferência.
  const TOMADOR = { cnpj: '24961335000134', nome: 'ARGO SISTEMAS LTDA', cidade: 'Caxias do Sul/RS' };
  const DESCRICAO_PADRAO = 'Suporte técnico em informática, inclusive instalação, configuração e manutenção de programas de computação e bancos de dados. Competência {mes}/{ano}.';
  const IC = {
    nota: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
    chave: '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
    pdf: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M12 18v-6"/><path d="m9 15 3 3 3-3"/>',
    xml: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="m10 13-2 2 2 2"/><path d="m14 17 2-2-2-2"/>',
    ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
    busca: '<path d="M21 12a9 9 0 1 1-6.2-8.6"/><path d="M21 3v6h-6"/>',
    link: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    varinha: '<path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72"/><path d="m14 7 3 3"/><path d="M5 6v4"/><path d="M19 14v4"/><path d="M10 2v2"/><path d="M7 8H3"/><path d="M21 16h-4"/><path d="M11 3H9"/>',
    alerta: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>'
  };
  const ic = k => `<svg class="nfic" viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
  const STATUS = { autorizada: ['ok', 'Autorizada'], rejeitada: ['err', 'Rejeitada'], cancelada: ['neu', 'Cancelada'], processando: ['warn', 'Emitindo…'], verificar: ['warn', 'Sem resposta'] };

  let F = null, db = null, perfil = null, admin = false, gerente = false;
  let revendas = [], notas = [], sel = '', unsubR = null, unsubN = null, ligado = false;

  /* ---------- Servidor (funções) ---------- */
  let fns = null;
  async function chamar(nome, dados) {
    if (!fns) fns = (async () => {
      const b = 'https://www.gstatic.com/firebasejs/10.12.2/';
      const [{ getApp }, Fx] = await Promise.all([import(b + 'firebase-app.js'), import(b + 'firebase-functions.js')]);
      return { Fx, f: Fx.getFunctions(getApp(), 'us-central1') };
    })();
    const { Fx, f } = await fns;
    try { return (await Fx.httpsCallable(f, nome, { timeout: 130000 })(dados)).data; }
    catch (e) {
      const c = String(e && e.code || '');
      if (c === 'functions/not-found' || c === 'functions/unavailable' || (c === 'functions/internal' && /internal/i.test(e.message)))
        throw new Error('A emissão de notas ainda não foi ativada no servidor. O administrador precisa concluir a ativação (docs/nfse.md).');
      throw new Error(e && e.message ? e.message : 'Não foi possível concluir.');
    }
  }

  /* ---------- Regras do cadastro (as mesmas do servidor) ---------- */
  function faltas(n) {
    n = n || {}; const f = [];
    if (!(Number(n.valor) > 0)) f.push('valor mensal da nota');
    if (dig(n.cnpj).length !== 14) f.push('CNPJ');
    if (dig(n.cMun).length !== 7) f.push('código IBGE do município');
    if (dig(n.cTribNac).length !== 6) f.push('código de tributação nacional');
    if (!['1', '2', '3'].includes(String(n.opSimpNac || ''))) f.push('situação no Simples Nacional');
    if (String(n.opSimpNac) === '3' && !(Number(n.pTotTribSN) > 0)) f.push('alíquota do Simples Nacional');
    return f;
  }
  const amb = n => (n && n.ambiente === 'producao' ? 'producao' : 'restrita');
  const ambPill = a => a === 'producao' ? '<span class="nfpill ok">Produção</span>' : '<span class="nfpill warn">Teste · sem valor fiscal</span>';
  function certInfo(c) {
    if (!c || !c.validoAte) return { ok: false, cls: 'err', txt: 'Não enviado' };
    const ate = new Date(c.validoAte), dias = Math.floor((ate - Date.now()) / 864e5);
    if (dias < 0) return { ok: false, cls: 'err', txt: 'Vencido em ' + dataBr(ate) };
    if (dias <= 30) return { ok: true, cls: 'warn', txt: `Vence em ${dias} ${dias === 1 ? 'dia' : 'dias'} (${dataBr(ate)})` };
    return { ok: true, cls: 'ok', txt: 'Válido até ' + dataBr(ate) };
  }
  const descricaoDe = (n, comp) => { const [a, m] = comp.split('-'); return String((n && n.descricao) || DESCRICAO_PADRAO).replace(/\{mes\}/g, m).replace(/\{mesNome\}/g, MESES[+m - 1]).replace(/\{ano\}/g, a).replace(/\{competencia\}/g, `${m}/${a}`); };
  // Competências oferecidas: o mês atual e os dois anteriores (horário de Brasília)
  function competencias() {
    const b = new Date(Date.now() - 3 * 3600e3), l = [];
    for (let i = 0; i < 3; i++) { const d = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() - i, 1)); l.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`); }
    return l;
  }
  const notaDaComp = (rid, a, comp) => notas.filter(x => x.rid === rid && x.ambiente === a && x.competencia === comp).sort((x, y) => (dt(y.criado) || 0) - (dt(x.criado) || 0))[0];

  /* ---------- Aba Notas fiscais ---------- */
  function desenhar() {
    const v = $('viewNf'); if (!v || !perfil) return;
    const s = $('nfRevSel');
    if (s) {
      const ops = (admin ? [`<option value="">Todas as revendas</option>`] : []).concat(revendas.slice().sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR')).map(r => `<option value="${esc(r.id)}">${esc(r.nome)}</option>`));
      s.innerHTML = ops.join(''); s.hidden = !admin;
      if (!admin) sel = perfil.revenda || '';
      if (sel && !revendas.some(r => r.id === sel)) sel = admin ? '' : sel;
      s.value = sel;
    }
    $('nfSub').textContent = admin ? 'Nota de serviço mensal de cada revenda para a Argo, emitida pelo Emissor Nacional.' : 'Nota de serviço mensal da sua revenda para a Argo, emitida pelo Emissor Nacional.';
    const r = revendas.find(x => x.id === sel);
    $('nfPainel').innerHTML = r ? painelRevenda(r) : admin ? painelTodas() : '<div class="fincard"><p class="nfvazio">Você não está em nenhuma revenda.</p></div>';
    desenharHist();
  }

  function painelTodas() {
    if (!revendas.length) return '<div class="fincard"><p class="nfvazio">Nenhuma revenda cadastrada.</p></div>';
    const comp = competencias()[0];
    const linhas = revendas.slice().sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR')).map(r => {
      const n = r.nfse || {}, a = amb(n), f = faltas(n), c = certInfo(r.nfseCert), nt = notaDaComp(r.id, a, comp), st = nt ? STATUS[nt.status] || ['neu', nt.status] : null;
      return `<tr data-nfabrir="${esc(r.id)}" tabindex="0"><td><b>${esc(r.nome)}</b></td><td class="nfnum">${n.valor ? brl(n.valor) : '<span class="nfmut">—</span>'}</td>
        <td>${f.length ? `<span class="nfpill err">Falta ${f.length === 1 ? '1 campo' : f.length + ' campos'}</span>` : '<span class="nfpill ok">Completo</span>'}</td>
        <td><span class="nfpill ${c.cls}">${esc(c.txt)}</span></td><td>${ambPill(a)}</td>
        <td>${st ? `<span class="nfpill ${st[0]}">${esc(st[1])}${nt.numero ? ' nº ' + esc(nt.numero) : ''}</span>` : '<span class="nfmut">Não emitida</span>'}</td></tr>`;
    }).join('');
    return `<section class="fincard"><h3>Revendas <small>nota de ${esc(compLongo(comp))}</small></h3><div class="nftabwrap"><table class="nftab"><thead><tr><th>Revenda</th><th>Valor mensal</th><th>Cadastro fiscal</th><th>Certificado A1</th><th>Ambiente</th><th>Nota do mês</th></tr></thead><tbody>${linhas}</tbody></table></div>
      <p class="hint">Toque numa revenda para emitir ou ver os detalhes. O valor e os dados fiscais ficam em Administração > Revendas.</p></section>`;
  }

  function painelRevenda(r) {
    const n = r.nfse || {}, a = amb(n), f = faltas(n), c = certInfo(r.nfseCert), cs = competencias();
    const compSel = $('nfComp') && cs.includes($('nfComp').value) ? $('nfComp').value : cs[0];
    const nt = notaDaComp(r.id, a, compSel), bloqueada = nt && ['autorizada', 'processando', 'verificar'].includes(nt.status);
    const pode = !f.length && c.ok && !bloqueada;
    const motivo = f.length ? 'Complete o cadastro fiscal da revenda para emitir.' : !c.ok ? 'Envie o certificado A1 da revenda para emitir.' : bloqueada ? (nt.status === 'autorizada' ? `A nota de ${compTxt(compSel)} já foi emitida (nº ${esc(nt.numero || '')}).` : 'Há uma emissão desta competência sem resposta. Use "Verificar" no histórico.') : '';
    const cert = r.nfseCert || {};
    return `<section class="fincard nfrev">
      <div class="nfrevtopo"><h3>${esc(r.nome)}</h3>${ambPill(a)}</div>
      <div class="nfgrid">
        <div class="nfbloco"><span class="nfrot">Valor mensal da nota</span><b class="nfvalor">${n.valor ? brl(n.valor) : '—'}</b><small>Definido no cadastro da revenda${admin ? '' : ' pelo administrador'}.</small></div>
        <div class="nfbloco"><span class="nfrot">${ic('chave')} Certificado A1</span><span class="nfpill ${c.cls}">${esc(c.txt)}</span>
          ${cert.titular ? `<small>${esc(titularLimpo(cert.titular))}${cert.cnpj ? ' · ' + esc(fmtCnpj(cert.cnpj)) : ''}</small>` : '<small>O arquivo .pfx ou .p12 do e-CNPJ da revenda.</small>'}
          <button type="button" data-nf-acao="cert">${cert.titular ? 'Trocar certificado' : 'Enviar certificado'}</button></div>
        <div class="nfbloco"><span class="nfrot">Cadastro fiscal</span>${f.length ? `<span class="nfpill err">Falta: ${esc(f.join(', '))}</span><small>${admin ? 'Complete em Administração > Revendas.' : 'O administrador completa em Administração > Revendas.'}</small>`
          : `<small>CNPJ ${esc(fmtCnpj(n.cnpj))}${n.municipio ? ' · ' + esc(n.municipio) : ''}</small><small>Serviço ${esc(fmtTrib(n.cTribNac))}${n.aliquota ? ' · ISS ' + esc(String(n.aliquota).replace('.', ',')) + '%' : ''}</small>`}</div>
      </div>
      <div class="nfemitir">
        <label class="ulab">Competência<select id="nfComp">${cs.map(x => `<option value="${x}"${x === compSel ? ' selected' : ''}>${esc(compLongo(x))}</option>`).join('')}</select></label>
        <button type="button" class="primary" data-nf-acao="conferir"${pode ? '' : ' disabled'}>${ic('nota')} Emitir NFS-e de ${esc(compTxt(compSel))}</button>
        ${motivo ? `<p class="hint">${motivo}</p>` : `<p class="hint">Você confere todos os dados antes de enviar.</p>`}
      </div>
    </section>`;
  }

  function desenharHist() {
    const el = $('nfHist'); if (!el) return;
    const lista = notas.filter(x => !sel || x.rid === sel).sort((a, b) => String(b.competencia).localeCompare(String(a.competencia)) || (dt(b.criado) || 0) - (dt(a.criado) || 0));
    $('nfHistSub').textContent = lista.length ? lista.length + (lista.length === 1 ? ' nota' : ' notas') : '';
    if (!lista.length) { el.innerHTML = '<p class="nfvazio">Nenhuma nota emitida ainda.</p>'; return; }
    el.innerHTML = `<div class="nftabwrap"><table class="nftab"><thead><tr><th>Competência</th>${sel ? '' : '<th>Revenda</th>'}<th>Número</th><th>Valor</th><th>Situação</th><th>Emitida por</th><th></th></tr></thead><tbody>${lista.map(x => {
      const st = STATUS[x.status] || ['neu', x.status], quando = dt(x.criado);
      const err = x.status === 'rejeitada' || x.status === 'verificar' ? (x.erros || []).map(e => `<li>${e.codigo ? '<b>' + esc(e.codigo) + '</b> ' : ''}${esc(e.descricao)}${e.complemento ? ' · ' + esc(e.complemento) : ''}</li>`).join('') : '';
      return `<tr data-nota="${esc(x.id)}"><td><b>${esc(compTxt(x.competencia))}</b>${x.ambiente !== 'producao' ? ' <span class="nfpill warn mini">Teste</span>' : ''}</td>${sel ? '' : `<td>${esc(x.revendaNome)}</td>`}
        <td class="nfnum">${esc(x.numero || '—')}</td><td class="nfnum">${brl(x.valor)}</td><td><span class="nfpill ${st[0]}">${esc(st[1])}</span></td>
        <td><small>${esc((x.emitidoPor || {}).nome || '')}${quando ? '<br>' + esc(quando.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })) : ''}</small></td>
        <td><div class="nfacts">${x.status === 'autorizada' || x.status === 'cancelada' ? `<button type="button" data-nf-acao="pdf" title="Baixar PDF" aria-label="Baixar PDF">${ic('pdf')}</button>${x.xml ? `<button type="button" data-nf-acao="xml" title="Baixar XML" aria-label="Baixar XML">${ic('xml')}</button>` : ''}${x.chave && x.ambiente === 'producao' ? `<a class="nfbtn" href="https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${esc(x.chave)}" target="_blank" rel="noopener" title="Consultar no portal da NFS-e" aria-label="Consultar no portal da NFS-e">${ic('link')}</a>` : ''}` : ''}
          ${x.status === 'autorizada' ? `<button type="button" data-nf-acao="cancelar" title="Cancelar nota" aria-label="Cancelar nota">${ic('ban')}</button>` : ''}
          ${x.status === 'verificar' ? `<button type="button" data-nf-acao="verificar">${ic('busca')} Verificar</button>` : ''}</div></td></tr>
        ${err ? `<tr class="nferros"><td colspan="${sel ? 6 : 7}"><ul>${err}</ul></td></tr>` : ''}`;
    }).join('')}</tbody></table></div>`;
  }

  /* ---------- Diálogo ---------- */
  function dlg(titulo, html) {
    const d = $('nfDlg'); $('nfDlgTit').textContent = titulo; $('nfDlgBody').innerHTML = html;
    if (!d.open) d.showModal(); return d;
  }
  const fechar = () => { const d = $('nfDlg'); if (d && d.open) d.close(); };

  function abrirCert(r) {
    dlg('Certificado A1 · ' + r.nome, `
      <p class="hint">Use o e-CNPJ A1 da revenda (arquivo .pfx ou .p12) e a senha dele. O certificado A3, em token ou cartão, não funciona aqui.</p>
      <label class="ulab">Arquivo do certificado<input type="file" id="nfPfx" accept=".pfx,.p12,application/x-pkcs12"></label>
      <label class="ulab">Senha do certificado${window.olhoSenha ? window.olhoSenha('<input type="password" id="nfSenha" autocomplete="off">') : '<input type="password" id="nfSenha" autocomplete="off">'}</label>
      <div class="nfaviso">${ic('chave')}<span>O arquivo e a senha são cifrados no servidor e ninguém consegue baixá-los de volta, nem o administrador. Servem só para assinar e enviar as notas da revenda.</span></div>
      <p class="hint" id="nfDlgMsg" role="status"></p>
      <div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" data-nf-dlg="fechar">Cancelar</button><button type="button" class="primary" data-nf-dlg="enviarCert" data-rid="${esc(r.id)}">Enviar certificado</button></div>`);
  }

  function abrirConferencia(r, comp) {
    const n = r.nfse || {}, a = amb(n), cert = r.nfseCert || {}, al = Number(n.aliquota) || 0;
    const sn = { 1: 'Não optante do Simples Nacional', 2: 'MEI', 3: 'Simples Nacional (ME/EPP)' }[String(n.opSimpNac)] || '';
    dlg('Conferir e emitir NFS-e', `
      <div class="nfconf">
        <div><span class="nfrot">Prestador (revenda)</span><b>${esc(n.razao || titularLimpo(cert.titular) || r.nome)}</b><small>${esc(fmtCnpj(n.cnpj))}${n.municipio ? ' · ' + esc(n.municipio) : ''}${sn ? ' · ' + esc(sn) : ''}</small></div>
        <div><span class="nfrot">Tomador</span><b>${esc(TOMADOR.nome)}</b><small>${esc(fmtCnpj(TOMADOR.cnpj))} · ${esc(TOMADOR.cidade)}</small></div>
        <div><span class="nfrot">Competência</span><b>${esc(compLongo(comp))}</b></div>
        <div><span class="nfrot">Serviço</span><b>${esc(fmtTrib(n.cTribNac))}</b><small>${n.cNBS ? 'NBS ' + esc(fmtNbs(n.cNBS)) : ''}</small></div>
        <div class="largo"><span class="nfrot">Descrição na nota</span><p>${esc(descricaoDe(n, comp))}</p></div>
      </div>
      <div class="nftotais"><div><small>Valor do serviço</small><b>${brl(n.valor)}</b></div><div><small>ISS ${al ? '(' + String(al).replace('.', ',') + '%, estimado)' : ''}</small><b>${al ? brl(n.valor * al / 100) : 'pela prefeitura'}</b></div><div><small>Retenção do ISS</small><b>Não retido</b></div></div>
      ${a === 'producao'
        ? `<div class="nfaviso forte">${ic('alerta')}<span><b>Nota real.</b> Ao confirmar, a NFS-e é emitida no Emissor Nacional e vale para a Receita e a prefeitura. Para corrigir depois, só cancelando.</span></div>`
        : `<div class="nfaviso">${ic('alerta')}<span><b>Teste (Produção Restrita).</b> A nota é emitida no ambiente de testes do Emissor Nacional e não tem valor fiscal.</span></div>`}
      <p class="hint" id="nfDlgMsg" role="status"></p>
      <div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" data-nf-dlg="fechar">Cancelar</button><button type="button" class="primary" data-nf-dlg="emitir" data-rid="${esc(r.id)}" data-comp="${comp}" data-valor="${Number(n.valor)}">${ic('nota')} ${a === 'producao' ? 'Emitir nota' : 'Emitir nota de teste'}</button></div>`);
  }

  function abrirCancelar(x) {
    dlg('Cancelar NFS-e nº ' + (x.numero || ''), `
      <p class="hint">${esc(x.revendaNome)} · ${esc(compLongo(x.competencia))} · ${brl(x.valor)}</p>
      <label class="ulab">Motivo<select id="nfCMot"><option value="1">Erro na emissão</option><option value="2">Serviço não prestado</option><option value="9">Outros</option></select></label>
      <label class="ulab">Explique o cancelamento<textarea id="nfMotivo" rows="3" maxlength="255" placeholder="Ex.: valor da nota emitido errado, será emitida outra"></textarea></label>
      <div class="nfaviso forte">${ic('alerta')}<span>O cancelamento é registrado no Emissor Nacional e não pode ser desfeito. Depois, a nota desta competência pode ser emitida de novo.</span></div>
      <p class="hint" id="nfDlgMsg" role="status"></p>
      <div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" data-nf-dlg="fechar">Voltar</button><button type="button" class="danger" data-nf-dlg="cancelar" data-nota="${esc(x.id)}">Cancelar a nota</button></div>`);
  }

  const lerArquivoB64 = f => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = () => rej(new Error('Não foi possível ler o arquivo.')); fr.readAsDataURL(f); });
  const dlgMsg = (t, cls) => { const m = $('nfDlgMsg'); if (m) { m.innerHTML = t; m.className = 'hint' + (cls ? ' ' + cls : ''); } };

  async function acaoDlg(b) {
    const k = b.dataset.nfDlg;
    if (k === 'fechar') { fechar(); return; }
    b.disabled = true;
    try {
      if (k === 'enviarCert') {
        const f = $('nfPfx').files && $('nfPfx').files[0];
        if (!f) { dlgMsg('Escolha o arquivo do certificado.', 'erro'); return; }
        if (f.size > 100000) { dlgMsg('Esse arquivo é grande demais para um certificado A1.', 'erro'); return; }
        dlgMsg('Conferindo o certificado…');
        const r = await chamar('nfseCertificado', { rid: b.dataset.rid, pfxB64: await lerArquivoB64(f), senha: $('nfSenha').value });
        const ok = `<div class="nfres ok">${ic('chave')}<div><b>Certificado guardado.</b><p>${esc(titularLimpo(r.titular))}${r.cnpj ? ' · ' + esc(fmtCnpj(r.cnpj)) : ''}<br>Válido até ${esc(dataBr(new Date(r.validoAte)))}.</p></div></div>`;
        if (admin && r.cnpj) { await mostrarSugestoes(b.dataset.rid, r, ok); return; }
        $('nfDlgBody').innerHTML = ok + `<div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" class="primary" data-nf-dlg="fechar">Fechar</button></div>`;
        return;
      }
      if (k === 'aplicarSug') {
        const rid = b.dataset.rid, upd = {}; let msg = '';
        $('nfDlgBody').querySelectorAll('tr[data-sug]').forEach(tr => {
          if (!tr.querySelector('input[type=checkbox]').checked) return;
          const kk = tr.dataset.sug, el = tr.querySelector('[data-sugval]'); let v = String(el.value || '').trim();
          if (LIMPA[kk]) v = LIMPA[kk](v);
          if (kk === 'cnpj' && v.length !== 14) msg = 'O CNPJ precisa ter 14 dígitos.';
          if (kk === 'cMun' && v && v.length !== 7) msg = 'O código IBGE do município tem 7 dígitos.';
          if (v !== '') upd['nfse.' + kk] = v;
        });
        if (msg) { dlgMsg(msg, 'erro'); return; }
        if (!Object.keys(upd).length) { fechar(); return; }
        upd.atualizado = F.serverTimestamp();
        await F.updateDoc(F.doc(db, 'revendas', rid), upd);
        $('nfDlgBody').innerHTML = `<div class="nfres ok">${ic('varinha')}<div><b>Cadastro atualizado.</b><p>${Object.keys(upd).length - 1} ${Object.keys(upd).length === 2 ? 'campo preenchido' : 'campos preenchidos'} com os dados do certificado. Falta conferir o valor mensal e o código do serviço, que não vêm do certificado.</p></div></div><div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" class="primary" data-nf-dlg="fechar">Fechar</button></div>`;
        return;
      }
      if (k === 'emitir') {
        dlgMsg('Assinando e enviando ao Emissor Nacional…');
        b.closest('.nfdlgacts').querySelectorAll('button').forEach(x => { x.disabled = true; });
        const r = await chamar('nfseEmitir', { rid: b.dataset.rid, competencia: b.dataset.comp, valorConferido: Number(b.dataset.valor) });
        const teste = r.ambiente !== 'producao' ? ' de teste' : '';
        $('nfDlgBody').innerHTML = (r.status === 'autorizada'
          ? `<div class="nfres ok">${ic('nota')}<div><b>Nota${teste} autorizada${r.numero ? ': nº ' + esc(r.numero) : ''}.</b><p>Chave de acesso: <code>${esc(r.chave)}</code></p><p>Ela já está no histórico, com o PDF e o XML.</p></div></div>`
          : r.status === 'rejeitada'
            ? `<div class="nfres err">${ic('alerta')}<div><b>O Emissor Nacional recusou a nota.</b><ul>${(r.erros || []).map(e => `<li>${e.codigo ? '<b>' + esc(e.codigo) + '</b> ' : ''}${esc(e.descricao)}</li>`).join('') || '<li>Sem detalhes.</li>'}</ul><p>Nada foi emitido. Corrija o cadastro e tente de novo.</p></div></div>`
            : `<div class="nfres warn">${ic('alerta')}<div><b>O Emissor Nacional não respondeu.</b><p>A nota pode ter sido emitida. Use "Verificar" no histórico daqui a alguns minutos, antes de tentar de novo.</p></div></div>`) +
          `<div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" class="primary" data-nf-dlg="fechar">Fechar</button></div>`;
        return;
      }
      if (k === 'cancelar') {
        const motivo = $('nfMotivo').value.trim();
        if (motivo.length < 15) { dlgMsg('Explique o motivo com pelo menos 15 caracteres.', 'erro'); return; }
        dlgMsg('Registrando o cancelamento no Emissor Nacional…');
        const r = await chamar('nfseCancelar', { notaId: b.dataset.nota, cMotivo: $('nfCMot').value, motivo });
        if (r.status === 'cancelada') { $('nfDlgBody').innerHTML = `<div class="nfres ok">${ic('ban')}<div><b>Nota cancelada.</b><p>A competência fica livre para emitir de novo.</p></div></div><div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" class="primary" data-nf-dlg="fechar">Fechar</button></div>`; return; }
        dlgMsg('O Emissor Nacional não aceitou o cancelamento: ' + esc((r.erros || []).map(e => (e.codigo ? e.codigo + ' ' : '') + e.descricao).join('; ') || 'sem detalhes') + '.', 'erro');
      }
    } catch (e) { dlgMsg(esc(e.message || 'Não foi possível concluir.'), 'erro'); b.closest('.nfdlgacts')?.querySelectorAll('button').forEach(x => { x.disabled = false; }); }
    finally { b.disabled = false; }
  }

  /* ---------- PDF (DANFSe simplificado) e XML ---------- */
  function baixar(nome, conteudo, tipo) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo })); a.download = nome;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function pdf(x) {
    if (!window.jspdf) { alertaHist('O gerador de PDF não carregou. Recarregue a página.'); return; }
    const { jsPDF } = window.jspdf, d = new jsPDF({ unit: 'mm', format: 'a4' }), r = x.resumo || {}, W = 210, M = 14;
    let y = 16;
    const linha = () => { d.setDrawColor(200); d.line(M, y, W - M, y); y += 5; };
    const campo = (rot, val, xx, w) => { d.setFont('helvetica', 'normal'); d.setFontSize(7); d.setTextColor(110); d.text(rot.toUpperCase(), xx, y); d.setFontSize(9.5); d.setTextColor(20); d.text(d.splitTextToSize(String(val || '-'), w), xx, y + 4.5); };
    d.setFont('helvetica', 'bold'); d.setFontSize(14); d.text('DANFSe', M, y); d.setFontSize(9); d.setFont('helvetica', 'normal'); d.text('Documento Auxiliar da NFS-e', M, y + 5);
    d.text(`${x.prestador?.municipio || r.xLocEmi || ''}${x.prestador?.uf ? ' - ' + x.prestador.uf : ''}`, W - M, y, { align: 'right' });
    y += 12;
    if (x.ambiente !== 'producao') { d.setTextColor(184, 74, 0); d.setFont('helvetica', 'bold'); d.text('PRODUÇÃO RESTRITA (TESTE) - SEM VALOR FISCAL', M, y); d.setTextColor(20); y += 6; }
    if (x.status === 'cancelada') { d.setTextColor(220, 38, 38); d.setFont('helvetica', 'bold'); d.text('NFS-e CANCELADA', M, y); d.setTextColor(20); y += 6; }
    linha();
    campo('Chave de acesso', x.chave, M, 180); y += 11;
    campo('Número da NFS-e', x.numero, M, 40); campo('Competência', compTxt(x.competencia), 64, 40); campo('Emissão', r.dhProc ? new Date(r.dhProc).toLocaleString('pt-BR') : '', 114, 60); y += 11;
    campo('Série / número da DPS', `${x.serie} / ${x.nDPS}`, M, 60); y += 11; linha();
    d.setFont('helvetica', 'bold'); d.setFontSize(10); d.text('Prestador', M, y); y += 5;
    campo('Nome / razão social', x.prestador?.nome || r.prestNome, M, 110); campo('CNPJ', fmtCnpj(x.prestador?.cnpj), 130, 60); y += 11; linha();
    d.setFont('helvetica', 'bold'); d.setFontSize(10); d.text('Tomador', M, y); y += 5;
    campo('Nome / razão social', x.tomador?.nome, M, 110); campo('CNPJ', fmtCnpj(x.tomador?.cnpj), 130, 60); y += 11; linha();
    d.setFont('helvetica', 'bold'); d.setFontSize(10); d.text('Serviço', M, y); y += 5;
    campo('Código de tributação nacional', `${fmtTrib(x.servico?.cTribNac)}${r.xTribNac ? ' - ' + r.xTribNac : ''}`, M, 180); y += 11 + (r.xTribNac && r.xTribNac.length > 90 ? 4 : 0);
    campo('Código NBS', fmtNbs(x.servico?.cNBS), M, 60); campo('Local da prestação', r.xLocPrestacao, 80, 110); y += 11;
    const desc = d.splitTextToSize(String(x.servico?.descricao || ''), 180); campo('Descrição do serviço', '', M, 180); d.setFontSize(9.5); d.text(desc, M, y + 4.5); y += 6 + desc.length * 4.2; linha();
    d.setFont('helvetica', 'bold'); d.setFontSize(10); d.text('Valores', M, y); y += 5;
    const num = v => v === '' || v === undefined ? '-' : brl(Number(v));
    campo('Valor do serviço', brl(x.valor), M, 40); campo('Base de cálculo ISSQN', num(r.vBC), 60, 40); campo('Alíquota', r.pAliqAplic ? r.pAliqAplic.replace('.', ',') + '%' : '-', 106, 30); campo('ISSQN apurado', num(r.vISSQN), 140, 40); y += 11;
    campo('Retenção do ISSQN', 'Não retido', M, 40); campo('Valor líquido', num(r.vLiq || x.valor), 60, 40); y += 13; linha();
    d.setFontSize(7.5); d.setTextColor(110);
    d.text(d.splitTextToSize('Representação simplificada gerada pelo Shotgun a partir do XML autorizado. A autenticidade pode ser conferida pela chave de acesso no portal nacional da NFS-e (www.nfse.gov.br/ConsultaPublica).', 182), M, y);
    d.save(`NFSe-${x.numero || x.nDPS}-${x.competencia}-${(x.revendaNome || '').replace(/[^\w]+/g, '-')}.pdf`);
  }
  const alertaHist = t => { const el = $('nfHistMsg'); if (el) el.textContent = t; };

  async function acaoHist(b) {
    const tr = b.closest('[data-nota]'), x = tr && notas.find(n => n.id === tr.dataset.nota); if (!x) return;
    const k = b.dataset.nfAcao;
    if (k === 'pdf') { pdf(x); return; }
    if (k === 'xml') { baixar(`NFSe-${x.numero || x.nDPS}-${x.competencia}.xml`, x.xml || '', 'application/xml'); return; }
    if (k === 'cancelar') { abrirCancelar(x); return; }
    if (k === 'verificar') {
      b.disabled = true; alertaHist('Consultando o Emissor Nacional…');
      try { const r = await chamar('nfseVerificar', { notaId: x.id }); alertaHist(r.status === 'autorizada' ? `A nota foi emitida: nº ${r.numero || ''}.` : r.status === 'rejeitada' ? 'A nota não chegou a ser emitida. Pode emitir de novo.' : 'Ainda sem resposta do Emissor Nacional. Tente de novo em alguns minutos.'); }
      catch (e) { alertaHist(e.message); } finally { b.disabled = false; }
    }
  }

  /* ---------- Administração > Revendas: bloco da nota fiscal (só ADM) ---------- */
  window.sgNfseBlocoRev = function (r) {
    const n = r.nfse || {}, v = k => n[k] === undefined || n[k] === null ? '' : esc(n[k]), c = certInfo(r.nfseCert), f = faltas(n), op = String(n.opSimpNac || '');
    const ce = r.nfseCert || {}, tem = !!ce.titular, difere = tem && ce.cnpj && dig(n.cnpj) && ce.cnpj.slice(0, 8) !== dig(n.cnpj).slice(0, 8);
    return `<div class="rvbase nfrvbloco"><span class="ulabt">Nota fiscal mensal para a Argo <small class="uufn">${f.length ? 'falta: ' + esc(f.join(', ')) : 'cadastro completo'}</small></span>
      <div class="nfcertrev">
        <span class="nfcertic">${ic('chave')}</span>
        <div class="nfcertinfo"><span class="nfrot">Certificado digital A1 da revenda <span class="nfpill ${c.cls}">${esc(c.txt)}</span></span>
          ${tem ? `<b>${esc(titularLimpo(ce.titular))}</b><small>${ce.cnpj ? 'CNPJ ' + esc(fmtCnpj(ce.cnpj)) + ' · ' : ''}${ce.emissor ? esc(ce.emissor) + ' · ' : ''}enviado por ${esc(ce.enviadoPor || '—')}</small>`
            : '<b>Nenhum certificado enviado</b><small>Envie o e-CNPJ A1 (.pfx ou .p12). O CNPJ, a razão social, o município e o Simples são sugeridos a partir dele.</small>'}
          ${difere ? `<small class="nferrtxt">${ic('alerta')} O certificado é de outro CNPJ. A nota não sai assim.</small>` : ''}</div>
        <div class="nfcertacts">${tem && ce.cnpj ? `<button type="button" data-nf-sug="${esc(r.id)}">${ic('varinha')} Preencher pelo certificado</button>` : ''}<button type="button" class="${tem ? '' : 'primary'}" data-nf-cert="${esc(r.id)}">${ic('chave')} ${tem ? 'Trocar certificado' : 'Enviar certificado'}</button></div>
      </div>
      <div class="rvbasegrid">
        <label class="ulab">CNPJ da revenda<input data-nf="cnpj" inputmode="numeric" maxlength="18" value="${esc(fmtCnpj(n.cnpj) || '')}" placeholder="00.000.000/0000-00"></label>
        <label class="ulab">Razão social<input data-nf="razao" maxlength="150" value="${v('razao')}" placeholder="${esc(tem ? titularLimpo(ce.titular) : 'Vem do certificado')}"></label>
        <label class="ulab">Município<input data-nf="municipio" maxlength="60" value="${v('municipio')}" placeholder="Cidade/UF"></label>
        <label class="ulab">Código IBGE do município<input data-nf="cMun" inputmode="numeric" maxlength="7" value="${v('cMun')}" placeholder="7 dígitos"></label>
        <label class="ulab">Simples Nacional<select data-nf="opSimpNac"><option value="">Escolha…</option><option value="1"${op === '1' ? ' selected' : ''}>Não optante</option><option value="2"${op === '2' ? ' selected' : ''}>MEI</option><option value="3"${op === '3' ? ' selected' : ''}>ME/EPP optante</option></select></label>
        ${op === '3' ? `<label class="ulab">Alíquota do Simples (%)<input data-nf="pTotTribSN" type="number" step="0.01" min="0" value="${v('pTotTribSN')}" placeholder="6,00"></label>` : ''}
        <label class="ulab">Inscrição municipal <small>(se tiver)</small><input data-nf="im" maxlength="15" value="${v('im')}"></label>
        <label class="ulab">Valor mensal da nota (R$)<input data-nf="valor" type="number" step="0.01" min="0" value="${v('valor')}" placeholder="20000,00"></label>
        <label class="ulab">Código de tributação nacional<input data-nf="cTribNac" inputmode="numeric" maxlength="8" value="${esc(fmtTrib(n.cTribNac) || '')}" placeholder="01.07.01"></label>
        <label class="ulab">Código NBS<input data-nf="cNBS" inputmode="numeric" maxlength="12" value="${esc(fmtNbs(n.cNBS) || '')}" placeholder="1.1501.10.00"></label>
        <label class="ulab">Alíquota do ISS (%) <small>(só para conferência)</small><input data-nf="aliquota" type="number" step="0.01" min="0" value="${v('aliquota')}" placeholder="2,00"></label>
        <label class="ulab">Ambiente<select data-nf="ambiente"><option value="restrita"${amb(n) === 'restrita' ? ' selected' : ''}>Teste (Produção Restrita)</option><option value="producao"${amb(n) === 'producao' ? ' selected' : ''}>Produção (nota com valor fiscal)</option></select></label>
      </div>
      <label class="ulab">Descrição na nota <small>({mes}, {mesNome} e {ano} viram o mês e o ano da competência)</small><textarea data-nf="descricao" rows="2" maxlength="2000" placeholder="${esc(DESCRICAO_PADRAO)}">${v('descricao')}</textarea></label>
      <p class="rvaviso">O gerente da revenda emite a nota na aba Notas fiscais. Use o ambiente de Teste até a primeira nota de teste sair autorizada; depois mude para Produção.</p></div>`;
  };
  const LIMPA = { cnpj: dig, cMun: dig, cTribNac: dig, cNBS: dig, im: v => String(v).trim() };

  /* ---------- Sugestões a partir do certificado (CNPJ do e-CNPJ + consulta pública do CNPJ) ---------- */
  // O titular do e-CNPJ vem como "RAZAO SOCIAL LTDA:12345678000199"
  function titularLimpo(t) { return String(t || '').replace(/:\d{11,14}\s*$/, '').trim(); }
  const MINUSC = ['de', 'da', 'do', 'das', 'dos', 'e', "d'"];
  const cidadeBonita = c => String(c || '').toLowerCase().split(/\s+/).filter(Boolean).map((w, i) => i && MINUSC.includes(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  async function ibgeDe(cidade, uf) {
    try {
      const r = await fetch('https://servicodados.ibge.gov.br/api/v1/localidades/estados/' + encodeURIComponent(uf) + '/municipios');
      if (!r.ok) return ''; const m = (await r.json()).find(x => semAcento(x.nome) === semAcento(cidade)); return m ? String(m.id) : '';
    } catch (_) { return ''; }
  }
  async function sugestoesDe(cert) {
    const cnpj = dig(cert.cnpj), info = window.cnpjInfo ? await window.cnpjInfo(cnpj).catch(() => null) : null;
    const s = { cnpj, razao: titularLimpo(cert.titular), fonte: info ? 'certificado e Receita' : 'certificado' };
    if (info) {
      if (info.razao) s.razao = info.razao;
      if (info.municipio && info.uf) s.municipio = cidadeBonita(info.municipio) + '/' + String(info.uf).toUpperCase();
      s.cMun = dig(info.ibge).length === 7 ? dig(info.ibge) : (info.municipio && info.uf ? await ibgeDe(info.municipio, info.uf) : '');
      s.opSimpNac = info.mei ? '2' : info.simples ? '3' : '1';
      if (info.situacao && !/ativa/i.test(info.situacao)) s.alerta = 'Situação na Receita: ' + info.situacao + '.';
    }
    return s;
  }
  const SUG_CAMPOS = [['cnpj', 'CNPJ', v => fmtCnpj(v)], ['razao', 'Razão social', v => v], ['municipio', 'Município', v => v], ['cMun', 'Código IBGE', v => v], ['opSimpNac', 'Simples Nacional', v => ({ 1: 'Não optante', 2: 'MEI', 3: 'ME/EPP optante' }[v] || '')]];
  async function mostrarSugestoes(rid, cert, topo) {
    const r = revendas.find(x => x.id === rid) || { nfse: {} }, n = r.nfse || {};
    $('nfDlgBody').innerHTML = (topo || '') + `<p class="hint">${ic('varinha')} Buscando os dados do CNPJ ${esc(fmtCnpj(cert.cnpj))}…</p>`;
    const s = await sugestoesDe(cert);
    const linhas = SUG_CAMPOS.filter(([k]) => s[k]).map(([k, rot, fmt]) => {
      const atual = n[k] === undefined || n[k] === null ? '' : String(n[k]), norm = v => k === 'cnpj' || k === 'cMun' ? dig(v) : semAcento(v), igual = !!atual && norm(atual) === norm(s[k]);
      const campo = k === 'opSimpNac'
        ? `<select data-sugval>${[['1', 'Não optante'], ['2', 'MEI'], ['3', 'ME/EPP optante']].map(([v, t]) => `<option value="${v}"${v === s[k] ? ' selected' : ''}>${t}</option>`).join('')}</select>`
        : `<input data-sugval value="${esc(fmt(s[k]))}"${k === 'cnpj' ? ' readonly' : ''}>`;
      return `<tr data-sug="${k}"><td><input type="checkbox" aria-label="Usar ${esc(rot)}"${igual ? '' : ' checked'}></td><th scope="row">${esc(rot)}</th><td class="nfsugatual">${atual ? esc(fmt(atual)) : '<span class="nfmut">vazio</span>'}</td><td>${campo}${igual ? '<small class="nfmut">igual ao cadastro</small>' : ''}</td></tr>`;
    }).join('');
    $('nfDlgBody').innerHTML = (topo || '') + `
      <div class="nfsug"><span class="nfrot">${ic('varinha')} Dados sugeridos pelo ${esc(s.fonte)}</span>
      <p class="hint">Marque o que vai para o cadastro da revenda. Dá para ajustar antes de aplicar.</p>
      <div class="nftabwrap"><table class="nftab nfsugtab"><thead><tr><th></th><th>Campo</th><th>No cadastro</th><th>Sugestão</th></tr></thead><tbody>${linhas}</tbody></table></div>
      ${s.alerta ? `<div class="nfaviso forte">${ic('alerta')}<span>${esc(s.alerta)}</span></div>` : ''}
      ${s.fonte === 'certificado' ? `<div class="nfaviso">${ic('alerta')}<span>A consulta do CNPJ não respondeu agora. Município, código IBGE e Simples ficam para preencher à mão.</span></div>` : ''}
      <p class="hint">Valor mensal, código de tributação, NBS e alíquota do ISS não vêm do certificado.</p></div>
      <p class="hint" id="nfDlgMsg" role="status"></p>
      <div class="tools nfdlgacts"><span style="flex:1"></span><button type="button" data-nf-dlg="fechar">Agora não</button><button type="button" class="primary" data-nf-dlg="aplicarSug" data-rid="${esc(rid)}">${ic('varinha')} Aplicar no cadastro</button></div>`;
  }
  function abrirSugestoes(r) { dlg('Preencher pelo certificado · ' + r.nome, ''); mostrarSugestoes(r.id, r.nfseCert || {}).catch(e => dlgMsg(esc(e.message), 'erro')); }
  async function salvarCampoRev(e) {
    const inp = e.target.closest('[data-nf]'); if (!inp || !admin || !F) return;
    const card = inp.closest('[data-rid]'); if (!card) return;
    const r = revendas.find(x => x.id === card.dataset.rid) || { id: card.dataset.rid, nome: '' };
    const k = inp.dataset.nf; let val = String(inp.value || '').trim();
    if (LIMPA[k]) val = LIMPA[k](val);
    if (['valor', 'aliquota', 'pTotTribSN'].includes(k)) val = val === '' ? '' : Number(String(val).replace(',', '.'));
    const marca = (f, t) => { if (window.sgRevMarca) window.sgRevMarca(card.dataset.rid, f, t); };
    const recusa = t => { msgRev(t); marca('erro', t); };
    if (k === 'cnpj' && val && val.length !== 14) { recusa('O CNPJ precisa ter 14 dígitos.'); return; }
    if (k === 'cMun' && val && val.length !== 7) { recusa('O código IBGE do município tem 7 dígitos (ex.: 5106224).'); return; }
    if (k === 'cTribNac' && val && val.length !== 6) { recusa('O código de tributação nacional tem 6 dígitos (ex.: 01.07.01).'); return; }
    marca('salvando');
    try {
      await F.updateDoc(F.doc(db, 'revendas', card.dataset.rid), { ['nfse.' + k]: val === '' ? F.deleteField() : val, atualizado: F.serverTimestamp() });
      const t = k === 'ambiente' ? (val === 'producao' ? `${r.nome || 'A revenda'} agora emite notas reais (Produção).` : `${r.nome || 'A revenda'} voltou para o ambiente de Teste.`) : 'Dado da nota fiscal salvo.';
      msgRev(t); marca('ok', t);
    } catch (err) { recusa('Não foi possível salvar (' + (err.code || 'erro') + ').'); }
  }
  const msgRev = t => { const s = $('rStatus'); if (s) s.textContent = t; };

  /* ---------- Dados ---------- */
  function parar() { if (unsubR) unsubR(); if (unsubN) unsubN(); unsubR = unsubN = null; }
  function assinar() {
    parar(); if (!F || !db || !perfil || (!admin && !gerente)) return;
    if (admin) unsubR = F.onSnapshot(F.collection(db, 'revendas'), qs => { revendas = qs.docs.map(d => ({ id: d.id, ...d.data() })); desenhar(); }, () => {});
    else unsubR = F.onSnapshot(F.doc(db, 'revendas', perfil.revenda), s => { revendas = s.exists() ? [{ id: s.id, ...s.data() }] : []; desenhar(); }, () => {});
    // ADM: as últimas 200 notas de todas as revendas; gerente: as da revenda dele (as regras do banco só liberam essas)
    const q = admin ? F.query(F.collection(db, 'notasFiscais'), F.orderBy('criado', 'desc'), F.limit(200)) : F.query(F.collection(db, 'notasFiscais'), F.where('rid', '==', perfil.revenda));
    unsubN = F.onSnapshot(q, qs => { notas = qs.docs.map(d => ({ id: d.id, ...d.data() })); desenhar(); }, e => { const el = $('nfHist'); if (el) el.innerHTML = `<p class="nfvazio">Não foi possível ler as notas (${esc(e.code || 'erro')}). Confira se as regras do banco da NFS-e foram publicadas.</p>`; });
  }

  function ligar() {
    if (ligado || !$('viewNf')) return; ligado = true;
    $('nfRevSel').addEventListener('change', e => { sel = e.target.value; desenhar(); });
    $('viewNf').addEventListener('change', e => { if (e.target.id === 'nfComp') desenhar(); });
    $('viewNf').addEventListener('click', e => {
      const ab = e.target.closest('[data-nfabrir]'); if (ab) { sel = ab.dataset.nfabrir; desenhar(); return; }
      const b = e.target.closest('button[data-nf-acao]'); if (!b) return;
      const r = revendas.find(x => x.id === sel);
      if (b.dataset.nfAcao === 'cert' && r) { abrirCert(r); return; }
      if (b.dataset.nfAcao === 'conferir' && r) { abrirConferencia(r, $('nfComp').value); return; }
      acaoHist(b);
    });
    $('viewNf').addEventListener('keydown', e => { const ab = e.target.closest('[data-nfabrir]'); if (ab && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sel = ab.dataset.nfabrir; desenhar(); } });
    $('nfDlg').addEventListener('click', e => { const b = e.target.closest('button[data-nf-dlg]'); if (b) acaoDlg(b); });
    $('nfDlgFechar').addEventListener('click', fechar);
    const rb = $('revBody');
    if (rb) {
      rb.addEventListener('change', salvarCampoRev);
      rb.addEventListener('click', e => {
        const s = e.target.closest('[data-nf-sug]'); if (s) { const r = revendas.find(x => x.id === s.dataset.nfSug); if (r) abrirSugestoes(r); return; }
        const b = e.target.closest('[data-nf-cert]'); if (!b) return; const r = revendas.find(x => x.id === b.dataset.nfCert); if (r) abrirCert(r);
      });
    }
  }

  window.addEventListener('shotgun-crm', e => {
    ({ F, db, perfil } = e.detail || {}); admin = !!(e.detail && e.detail.admin);
    gerente = !admin && document.body.classList.contains('is-gerente') && !!(perfil && perfil.revenda);
    sel = admin ? '' : (perfil && perfil.revenda) || ''; ligar(); assinar();
  });
  window.addEventListener('argo-sair', () => { parar(); F = db = perfil = null; revendas = []; notas = []; });
  document.addEventListener('DOMContentLoaded', ligar);

  // Prévia com dados de exemplo (capturas, sem Firebase): window.sgNfseDemo({ admin, revendas, notas, sel })
  window.sgNfseDemo = o => { ligar(); perfil = o.perfil || { uid: 'demo', nome: 'Demo', revenda: o.sel || '' }; admin = o.admin !== false; gerente = !admin; revendas = o.revendas || []; notas = o.notas || []; sel = o.sel || ''; desenhar(); };
  window.sgNfseDemoDlg = (tipo, rid, comp) => { const r = revendas.find(x => x.id === rid); if (tipo === 'conferir') abrirConferencia(r, comp); else if (tipo === 'cert') abrirCert(r); else if (tipo === 'sug') abrirSugestoes(r); else if (tipo === 'certok') { dlg('Certificado A1 · ' + r.nome, ''); mostrarSugestoes(r.id, r.nfseCert, `<div class="nfres ok">${ic('chave')}<div><b>Certificado guardado.</b><p>${esc(titularLimpo(r.nfseCert.titular))} · ${esc(fmtCnpj(r.nfseCert.cnpj))}<br>Válido até ${esc(dataBr(new Date(r.nfseCert.validoAte)))}.</p></div></div>`); } };
})();
