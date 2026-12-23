// Aviso de base liberada (TASK › Módulos › Implantação): sino e e-mail para o vendedor do cliente e os gerentes da revenda dele.
// Recebe o banco e a função de envio por parâmetro, para os testes (teste/email.teste.js) rodarem sem Firebase e sem servidor de e-mail.
'use strict';
const APP = 'https://dcmadruga.github.io/CRM-Shotgun/';
const dig = v => String(v ?? '').replace(/\D/g, '');
const idOk = id => typeof id === 'string' && id.length > 0 && id.length <= 128 && !id.includes('/');
const linha = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const emailOk = e => /^[^@\s<>,;"]+@[^@\s<>,;"]+\.[^@\s<>,;"]+$/.test(String(e || ''));
const temPapel = (u, p) => !!u && (u.papel === p || (Array.isArray(u.papeis) && u.papeis.includes(p)));
const ativo = u => !!u && u.ativo === true && u.excluido !== true;
const REPETE_MS = 60000; // o mesmo aviso (mesmo link) dentro deste tempo é clique repetido

// Só vale o link que está mesmo gravado no card (o app manda qual é o campo; aqui confere)
function linkDoCard(t, link) {
  link = String(link || '').trim(); if (!link || link.length > 1000) return '';
  return Object.values(t.mods || {}).some(m => Object.values((m && m.dados) || {}).some(v => typeof v === 'string' && v.trim() === link)) ? link : '';
}
const urlDe = v => { v = String(v || '').trim(); if (!v) return ''; if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = 'https://' + v; try { const u = new URL(v); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch (e) { return ''; } };

// Configuração do envio (Administração › Manutenção do app › E-mails). Devolve { cfg } ou { falta }
function lerConfig(d, antiga) {
  const host = linha(d.host, 120).toLowerCase() || 'smtp.gmail.com', port = Number(d.port) || 465, user = linha(d.user, 200), nome = linha(d.nome, 60).replace(/["<>]/g, '') || 'Shotgun';
  if (!emailOk(user)) return { falta: 'Informe o e-mail que vai enviar os avisos.' };
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(host)) return { falta: 'Servidor de e-mail inválido.' };
  if (![465, 587].includes(port)) return { falta: 'Use a porta 465 ou 587.' };
  let senha = String(d.senha || '').trim();
  if (/(^|\.)gmail\.com$/.test(host)) senha = senha.replace(/\s+/g, ''); // o Google mostra a senha de app em 4 blocos
  if (senha.length > 200) return { falta: 'Senha grande demais.' };
  // Sem senha nova, mantém a guardada só se o servidor e o e-mail forem os mesmos (a senha não vai para outro servidor)
  if (!senha && antiga && antiga.host === host && antiga.port === port && antiga.user === user) senha = antiga.senha;
  if (!senha) return { falta: 'Informe a senha de app desse e-mail.' };
  return { cfg: { host, port, user, nome, senha } };
}

function montarEmail({ para, cliente, cidade, link, por, vendedor, quando }) {
  const url = urlDe(link), data = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Cuiaba', dateStyle: 'short', timeStyle: 'short' }).format(quando);
  const dados = [['Cliente', cliente], ['Cidade', cidade], ['Vendedor', vendedor], ['Liberada por', por], ['Quando', data + ' (Cuiabá)']].filter(x => x[1]);
  const F = "font-family:Montserrat,'Segoe UI',Arial,sans-serif;";
  const botao = (href, txt, cheio) => `<a href="${esc(href)}" style="${F}display:inline-block;padding:13px 22px;border-radius:12px;font-size:15px;font-weight:600;text-decoration:none;${cheio ? 'background:#652C90;color:#FFFFFF;border:1px solid #652C90' : 'background:#FFFFFF;color:#652C90;border:1px solid #652C90'}">${esc(txt)}</a>`;
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#F5F5F5">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F5F5"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E2E2E2;border-radius:12px">
<tr><td style="padding:24px 24px 0"><img src="${APP}icons/shotgun-logo.png" width="160" alt="Shotgun" style="display:block;border:0;height:auto"></td></tr>
<tr><td style="${F}padding:20px 24px 0;color:#2E2E2E"><h1 style="margin:0 0 8px;font-size:20px;font-weight:600;line-height:1.3">Base liberada: ${esc(cliente)}</h1>
<p style="margin:0;font-size:15px;line-height:1.5">Olá${para ? ', ' + esc(para) : ''}. A Implantação liberou a base deste cliente.</p></td></tr>
<tr><td style="padding:16px 24px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${dados.map(([k, v]) => `<tr><td style="${F}padding:8px 12px 8px 0;border-bottom:1px solid #E2E2E2;font-size:13px;color:#5E5E5E;white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="${F}padding:8px 0;border-bottom:1px solid #E2E2E2;font-size:14px;color:#2E2E2E;width:100%">${esc(v)}</td></tr>`).join('')}</table></td></tr>
<tr><td style="padding:20px 24px 24px">${url ? botao(url, 'Abrir o link da base', true) + `<p style="${F}margin:12px 0 0;font-size:12.5px;line-height:1.5;color:#5E5E5E;word-break:break-all">${esc(url)}</p>` : `<p style="${F}margin:0 0 16px;font-size:14px;line-height:1.5;color:#5E5E5E">O link da base ainda não foi informado.</p>` + botao(APP, 'Abrir o Shotgun', false)}</td></tr>
</table><p style="${F}margin:16px 0 0;font-size:12px;color:#5E5E5E">Aviso automático do Shotgun.</p></td></tr></table></body></html>`;
  const text = [`Olá${para ? ', ' + para : ''}. A Implantação liberou a base deste cliente.`, '', ...dados.map(([k, v]) => `${k}: ${v}`), '', url ? 'Link da base: ' + url : 'O link da base ainda não foi informado.', '', 'Shotgun: ' + APP].join('\n');
  return { assunto: linha('Base liberada: ' + cliente, 150), html, text };
}

/* Avisa. enviar: null quando o e-mail ainda não foi configurado; senão async ({ to, assunto, html, text }).
   Devolve { avisados: [{ nome, papel, email }], email: 'ok' | 'parcial' | 'erro' | 'sem-config' | 'ninguem', repetido, motivo } */
async function avisarBase({ db, FieldValue, enviar, uid, eu, dados, agora = Date.now() }) {
  const tid = dados.id, ref = db.doc('tasks/' + tid);
  // Marca o card antes de avisar, numa transação: dois cliques (ou dois aparelhos) não geram dois avisos
  const t = await db.runTransaction(async tx => {
    const s = await tx.get(ref); if (!s.exists) return null;
    const x = s.data(), link = linkDoCard(x, dados.link), a = x.baseAviso;
    if (a && (a.link || '') === link && agora - (Number(a.em) || 0) < REPETE_MS) return { repetido: true };
    tx.update(ref, { baseAviso: { em: agora, por: linha(eu.nome || eu.email, 120), link } });
    return { ...x, _link: link };
  });
  if (!t) return { erro: 'not-found' };
  if (t.repetido) return { repetido: true, avisados: [], email: 'ok' };
  // A proposta do card: a guardada nele, ou a que o app achou pelo CNPJ (confere o CNPJ)
  const pid = idOk(dados.proposta) ? dados.proposta : '', doCard = [t.propostaId, t.propostaVinc, tid].filter(idOk);
  let p = null;
  for (const id of [...new Set([...(pid ? [pid] : []), ...doCard])]) {
    const s = await db.doc('propostas/' + id).get(); if (!s.exists) continue;
    const x = s.data(); if (doCard.includes(id) || (dig(t.cnpj).length === 14 && dig(x.cnpj) === dig(t.cnpj))) { p = x; break; }
  }
  const pessoa = async id => { if (!idOk(id)) return null; const s = await db.doc('usuarios/' + id).get(); return s.exists ? { uid: id, ...s.data() } : null; };
  const vend = p ? await pessoa(p.owner) : null, rid = (vend && vend.revenda) || t.revenda || '';
  const rs = idOk(rid) ? await db.doc('revendas/' + rid).get() : null, rev = rs && rs.exists ? rs.data() : null;
  const gers = rev ? (Array.isArray(rev.gerentes) ? rev.gerentes : [rev.gerente]).filter(Boolean) : [];
  const dest = new Map();
  if (ativo(vend)) dest.set(vend.uid, { ...vend, quem: 'vendedor' });
  for (const g of [...new Set(gers)]) if (!dest.has(g)) { const u = await pessoa(g); if (ativo(u)) dest.set(g, { ...u, quem: 'gerente' }); }
  const lista = [...dest.values()];
  if (!lista.length) return { avisados: [], email: 'ninguem', motivo: p ? 'sem-pessoa' : 'sem-proposta' };

  const cliente = linha(t.apelido || t.razao || 'cliente', 90), por = linha(eu.nome || eu.email, 120), cidade = linha([t.cidade, t.uf].filter(Boolean).join(' - '), 80);
  await Promise.all(lista.map(u => db.collection('notificacoes').add({ titulo: ('Base liberada: ' + cliente).slice(0, 120), texto: ['A Implantação liberou a base.', t._link ? 'Link: ' + t._link : 'O link da base ainda não foi informado.'].join('\n').slice(0, 500),
    setor: 'pessoal', para: u.uid, aba: 'tabTask', criado: FieldValue.serverTimestamp(), por, porUid: uid })));
  const avisados = lista.map(u => ({ nome: linha(u.nome || u.email, 80), papel: u.quem, email: false }));
  let email = 'sem-config';
  if (enviar) {
    const rs2 = await Promise.allSettled(lista.map(async u => {
      if (!emailOk(u.email)) throw new Error('sem e-mail no cadastro');
      await enviar({ to: u.email, ...montarEmail({ para: linha(u.nome, 80).split(' ')[0], cliente, cidade, link: t._link, por, vendedor: vend ? linha(vend.nome || vend.email, 80) : '', quando: new Date(agora) }) });
    }));
    rs2.forEach((r, i) => { avisados[i].email = r.status === 'fulfilled'; if (r.status === 'rejected') console.warn('avisarBase e-mail', tid, lista[i].uid, r.reason && (r.reason.code || r.reason.message)); });
    const n = avisados.filter(a => a.email).length; email = n === avisados.length ? 'ok' : n ? 'parcial' : 'erro';
  }
  return { avisados, email };
}

module.exports = { avisarBase, montarEmail, lerConfig, linkDoCard, emailOk, temPapel, ativo, idOk };
