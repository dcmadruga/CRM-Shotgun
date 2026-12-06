// Funções do servidor do Shotgun.
// NFS-e: cada revenda emite todo mês a nota de serviço dela para a Argo (tomadora) pela API do Emissor Nacional.
// O app é estático (GitHub Pages) e o navegador não consegue fazer mTLS com o certificado, por isso a emissão passa por aqui.
// Passo a passo de ativação: docs/nfse.md
'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { cifrar, decifrar } = require('./nfse/cripto');
const { lerPfx } = require('./nfse/certificado');
const { montarDps, montarCancelamento } = require('./nfse/dps');
const { assinar, gzipB64, deGzipB64 } = require('./nfse/assinatura');
const api = require('./nfse/api');

initializeApp();
const db = getFirestore();
const CHAVE = defineSecret('NFSE_CHAVE_MESTRA');
// us-central1: região coberta pela cota gratuita do Firebase (o tempo de resposta não pesa numa nota por mês)
const OPC = { region: 'us-central1', secrets: [CHAVE], memory: '256MiB', timeoutSeconds: 120, maxInstances: 3 };

// Tomadora padrão: Argo Sistemas (dados da NFS-e de referência). O ADM pode trocar em config/nfse.tomador.
const TOMADOR_PADRAO = { cnpj: '24961335000134', nome: 'ARGO SISTEMAS LTDA', cMun: '4305108', cep: '95012320', xLgr: 'DOMINGOS OLIVA DOS SANTOS', nro: '90', xCpl: 'ANDAR OITAVO', xBairro: 'SANVITTO' };
const DESCRICAO_PADRAO = 'Suporte técnico em informática, inclusive instalação, configuração e manutenção de programas de computação e bancos de dados. Competência {mes}/{ano}.';
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const dig = v => String(v ?? '').replace(/\D/g, '');
const erro = (code, msg) => new HttpsError(code, msg);
const tag = (xml, t) => { const m = String(xml || '').match(new RegExp(`<(?:\\w+:)?${t}>([^<]*)</(?:\\w+:)?${t}>`)); return m ? m[1] : ''; };

/* ---------- Quem pode ---------- */
async function quem(req, rid) {
  if (!req.auth) throw erro('unauthenticated', 'Entre no Shotgun para continuar.');
  const uid = req.auth.uid, us = await db.doc('usuarios/' + uid).get(), u = us.exists ? us.data() : null;
  if (!u || u.ativo !== true) throw erro('permission-denied', 'Usuário sem acesso.');
  const adm = u.papel === 'adm' || (Array.isArray(u.papeis) && u.papeis.includes('adm'));
  if (!rid || typeof rid !== 'string' || rid.includes('/')) throw erro('invalid-argument', 'Revenda não informada.');
  const rs = await db.doc('revendas/' + rid).get(); if (!rs.exists) throw erro('not-found', 'Revenda não encontrada.');
  const rev = rs.data(), gerente = u.revenda === rid && rev.gerente === uid;
  if (!adm && !gerente) throw erro('permission-denied', 'Só o gerente da revenda ou o administrador emite a nota da revenda.');
  return { uid, nome: u.nome || u.email || '', adm, gerente, rev, rid };
}

/* ---------- Dados fiscais da revenda ---------- */
function conferirCadastro(n) {
  const falta = [];
  if (!(Number(n.valor) > 0)) falta.push('valor mensal da nota');
  if (dig(n.cnpj).length !== 14) falta.push('CNPJ');
  if (dig(n.cMun).length !== 7) falta.push('código IBGE do município');
  if (dig(n.cTribNac).length !== 6) falta.push('código de tributação nacional (6 dígitos)');
  if (!['1', '2', '3'].includes(String(n.opSimpNac || ''))) falta.push('situação no Simples Nacional');
  if (String(n.opSimpNac) === '3' && !(Number(n.pTotTribSN) > 0)) falta.push('alíquota do Simples Nacional');
  return falta;
}
const descricaoDe = (n, comp) => {
  const [a, m] = comp.split('-');
  return String(n.descricao || DESCRICAO_PADRAO).replace(/\{mes\}/g, m).replace(/\{mesNome\}/g, MESES[Number(m) - 1]).replace(/\{ano\}/g, a).replace(/\{competencia\}/g, `${m}/${a}`).slice(0, 2000);
};
// Versão do leiaute da DPS por ambiente: a Produção Restrita passou para a 1.02 em 01/12/2026 (NT 009) e a Produção segue na 1.01
// até a nova data. Quando a Produção mudar, basta gravar config/nfse.versaoDps = { producao: '1.02' } (sem novo deploy).
const VERSAO_PADRAO = { restrita: '1.02', producao: '1.01' };
async function configNfse() {
  let d = {}; try { const s = await db.doc('config/nfse').get(); if (s.exists) d = s.data() || {}; } catch (e) { /* usa o padrão */ }
  const t = d.tomador && dig(d.tomador.cnpj).length === 14 && d.tomador.nome ? { ...TOMADOR_PADRAO, ...d.tomador } : TOMADOR_PADRAO;
  return { tomador: t, versao: { ...VERSAO_PADRAO, ...(d.versaoDps || {}) } };
}
async function certDa(rid) {
  const s = await db.doc('nfseCofre/' + rid).get(), env = s.exists && s.data().cert;
  if (!env) throw erro('failed-precondition', 'A revenda ainda não enviou o certificado A1.');
  const { pfxB64, senha } = decifrar(env, CHAVE.value());
  const c = lerPfx(pfxB64, senha);
  if (new Date(c.validoAte) < new Date()) throw erro('failed-precondition', `O certificado A1 venceu em ${c.validoAte.slice(0, 10).split('-').reverse().join('/')}. Envie o certificado renovado.`);
  return c;
}
const ambienteDe = n => (n && n.ambiente === 'producao' ? 'producao' : 'restrita');

// Resumo da NFS-e autorizada para o histórico e o PDF (DANFSe), lido do XML devolvido pela API
function resumoNfse(xml) {
  return {
    nNFSe: tag(xml, 'nNFSe'), dhProc: tag(xml, 'dhProc'), xLocEmi: tag(xml, 'xLocEmi'), xLocPrestacao: tag(xml, 'xLocPrestacao'),
    xTribNac: tag(xml, 'xTribNac'), xNBS: tag(xml, 'xNBS'), vBC: tag(xml, 'vBC'), pAliqAplic: tag(xml, 'pAliqAplic'), vISSQN: tag(xml, 'vISSQN'),
    vLiq: tag(xml, 'vLiq'), prestNome: (String(xml).match(/<emit>[\s\S]*?<xNome>([^<]*)<\/xNome>/) || [])[1] || '', cStat: tag(xml, 'cStat')
  };
}

/* ---------- Certificado A1 ---------- */
exports.nfseCertificado = onCall(OPC, async req => {
  const { rid, pfxB64, senha } = req.data || {};
  const q = await quem(req, rid);
  if (!pfxB64 || String(pfxB64).length > 200000) throw erro('invalid-argument', 'Envie o arquivo do certificado (.pfx ou .p12).');
  let c; try { c = lerPfx(pfxB64, senha); } catch (e) { throw erro('invalid-argument', e.message); }
  if (new Date(c.validoAte) < new Date()) throw erro('invalid-argument', 'Este certificado já venceu. Envie o certificado renovado.');
  const cnpjCad = dig((q.rev.nfse || {}).cnpj);
  if (cnpjCad && c.cnpj && c.cnpj.slice(0, 8) !== cnpjCad.slice(0, 8))
    throw erro('invalid-argument', `O certificado é do CNPJ ${c.cnpj}, mas a revenda está cadastrada com o CNPJ ${cnpjCad}. Confira o cadastro ou o arquivo.`);
  const meta = { titular: c.titular, cnpj: c.cnpj, validoAte: c.validoAte, emissor: c.emissor, enviadoEm: FieldValue.serverTimestamp(), enviadoPor: q.nome };
  await db.doc('nfseCofre/' + rid).set({ cert: cifrar({ pfxB64: String(pfxB64), senha: String(senha || '') }, CHAVE.value()), atualizado: FieldValue.serverTimestamp() }, { merge: true });
  await db.doc('revendas/' + rid).update({ nfseCert: meta });
  return { titular: c.titular, cnpj: c.cnpj, validoAte: c.validoAte };
});

/* ---------- Emissão ---------- */
exports.nfseEmitir = onCall(OPC, async req => {
  const { rid, competencia, valorConferido } = req.data || {};
  const q = await quem(req, rid);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(competencia || ''))) throw erro('invalid-argument', 'Competência inválida.');
  const n = q.rev.nfse || {}, falta = conferirCadastro(n);
  if (falta.length) throw erro('failed-precondition', 'Falta no cadastro da revenda: ' + falta.join(', ') + '.');
  if (Number(valorConferido) !== Number(n.valor)) throw erro('failed-precondition', 'O valor da nota mudou no cadastro. Abra a conferência de novo.');
  const amb = ambienteDe(n), chaveComp = amb + '_' + competencia, agora = new Date();
  const cert = await certDa(rid);
  if (cert.cnpj && cert.cnpj.slice(0, 8) !== dig(n.cnpj).slice(0, 8)) throw erro('failed-precondition', 'O certificado enviado não é do CNPJ cadastrado na revenda.');
  const conf = await configNfse(), toma = conf.tomador;
  const cofre = db.doc('nfseCofre/' + rid), notaRef = db.collection('notasFiscais').doc();
  const serie = dig(n.serie) || (amb === 'producao' ? '1' : '900');
  const descricao = descricaoDe(n, competencia);

  // Reserva o número da DPS e trava a competência (uma nota por revenda, competência e ambiente)
  const nDPS = await db.runTransaction(async t => {
    const s = await t.get(cofre), d = s.exists ? s.data() : {};
    const st = (d.competencias || {})[chaveComp];
    if (st && ['autorizada', 'processando', 'verificar'].includes(st.status))
      throw erro('already-exists', st.status === 'autorizada' ? 'A nota desta competência já foi emitida.' : 'Já existe uma emissão desta competência em andamento. Use "Verificar" no histórico.');
    const num = Number(((d.nDPS || {})[amb + '_' + serie]) || 0) + 1;
    t.set(cofre, { nDPS: { [amb + '_' + serie]: num }, competencias: { [chaveComp]: { status: 'processando', notaId: notaRef.id } } }, { merge: true });
    t.set(notaRef, {
      rid, revendaNome: q.rev.nome || '', ambiente: amb, competencia, valor: Number(n.valor), status: 'processando',
      prestador: { cnpj: dig(n.cnpj), nome: cert.titular, cMun: dig(n.cMun), municipio: n.municipio || '', uf: n.uf || '' },
      tomador: { cnpj: toma.cnpj, nome: toma.nome }, servico: { cTribNac: dig(n.cTribNac), cNBS: dig(n.cNBS), descricao, aliquota: Number(n.aliquota) || null },
      serie, nDPS: num, emitidoPor: { uid: q.uid, nome: q.nome }, criado: FieldValue.serverTimestamp()
    });
    return num;
  });

  const marcar = async (status, extra) => {
    await notaRef.update({ status, ...extra, atualizado: FieldValue.serverTimestamp() });
    await cofre.set({ competencias: { [chaveComp]: { status, notaId: notaRef.id } } }, { merge: true });
  };

  let dps;
  try {
    dps = montarDps({ ambiente: amb, versao: conf.versao[amb], agora, competencia, serie, nDPS,
      prest: { cnpj: n.cnpj, im: n.im, fone: n.fone, email: n.email, cMun: n.cMun, opSimpNac: n.opSimpNac, regApTribSN: n.regApTribSN, regEspTrib: n.regEspTrib, pTotTribSN: n.pTotTribSN },
      toma, serv: { cTribNac: n.cTribNac, cTribMun: n.cTribMun, cNBS: n.cNBS, descricao }, valor: n.valor });
    const assinado = assinar(dps.xml, cert);
    await notaRef.update({ idDps: dps.id, dpsXml: assinado });
    const r = await api.enviarDps(amb, gzipB64(assinado), cert);
    if (r.status >= 200 && r.status < 300 && r.json && r.json.chaveAcesso) {
      const xml = r.json.nfseXmlGZipB64 ? deGzipB64(r.json.nfseXmlGZipB64) : '';
      const res = resumoNfse(xml);
      await marcar('autorizada', { chave: r.json.chaveAcesso, numero: res.nNFSe, resumo: res, xml, autorizadaEm: FieldValue.serverTimestamp(), erros: FieldValue.delete() });
      return { id: notaRef.id, status: 'autorizada', chave: r.json.chaveAcesso, numero: res.nNFSe, ambiente: amb };
    }
    if (r.status >= 400 && r.status < 500) {
      const erros = api.errosDe(r);
      await marcar('rejeitada', { erros, http: r.status });
      return { id: notaRef.id, status: 'rejeitada', erros, ambiente: amb };
    }
    await marcar('verificar', { erros: api.errosDe(r), http: r.status });
    return { id: notaRef.id, status: 'verificar', ambiente: amb };
  } catch (e) {
    // Sem resposta clara (rede, tempo esgotado): a nota pode ter saído. Fica "verificar" até consultar a API.
    const status = dps ? 'verificar' : 'rejeitada';
    await marcar(status, { erros: [{ codigo: e.codigo || 'erro', descricao: String(e.message || e).slice(0, 500) }] });
    return { id: notaRef.id, status, ambiente: amb, erros: [{ descricao: String(e.message || e).slice(0, 300) }] };
  }
});

/* ---------- Verificar uma emissão sem resposta ---------- */
exports.nfseVerificar = onCall(OPC, async req => {
  const { notaId } = req.data || {};
  const ns = await db.doc('notasFiscais/' + String(notaId || '').replace(/\//g, '')).get();
  if (!ns.exists) throw erro('not-found', 'Nota não encontrada.');
  const nota = ns.data(); await quem(req, nota.rid);
  if (nota.status !== 'verificar' || !nota.idDps) return { status: nota.status };
  const cert = await certDa(nota.rid), cofre = db.doc('nfseCofre/' + nota.rid), chaveComp = nota.ambiente + '_' + nota.competencia;
  const r = await api.consultarDps(nota.ambiente, nota.idDps, cert);
  const chave = r.json && (r.json.chaveAcesso || r.json.chNFSe);
  if (r.status === 200 && chave) {
    const rn = await api.consultarNfse(nota.ambiente, chave, cert);
    const xml = rn.json && rn.json.nfseXmlGZipB64 ? deGzipB64(rn.json.nfseXmlGZipB64) : '';
    const res = resumoNfse(xml);
    await ns.ref.update({ status: 'autorizada', chave, numero: res.nNFSe, resumo: res, xml, autorizadaEm: FieldValue.serverTimestamp(), erros: FieldValue.delete() });
    await cofre.set({ competencias: { [chaveComp]: { status: 'autorizada', notaId: ns.id } } }, { merge: true });
    return { status: 'autorizada', chave, numero: res.nNFSe };
  }
  if (r.status === 404) {
    await ns.ref.update({ status: 'rejeitada', erros: [{ codigo: '404', descricao: 'A nota não chegou a ser emitida. Pode emitir de novo.' }] });
    await cofre.set({ competencias: { [chaveComp]: { status: 'rejeitada', notaId: ns.id } } }, { merge: true });
    return { status: 'rejeitada' };
  }
  return { status: 'verificar', erros: api.errosDe(r) };
});

/* ---------- Cancelamento ---------- */
exports.nfseCancelar = onCall(OPC, async req => {
  const { notaId, cMotivo, motivo } = req.data || {};
  const ns = await db.doc('notasFiscais/' + String(notaId || '').replace(/\//g, '')).get();
  if (!ns.exists) throw erro('not-found', 'Nota não encontrada.');
  const nota = ns.data(); await quem(req, nota.rid);
  if (nota.status !== 'autorizada' || !nota.chave) throw erro('failed-precondition', 'Só dá para cancelar uma nota autorizada.');
  if (String(motivo || '').trim().length < 15) throw erro('invalid-argument', 'Escreva o motivo do cancelamento (pelo menos 15 caracteres).');
  const cert = await certDa(nota.rid);
  const ev = montarCancelamento({ ambiente: nota.ambiente, chave: nota.chave, cnpj: nota.prestador.cnpj, cMotivo: ['1', '2', '9'].includes(String(cMotivo)) ? String(cMotivo) : '1', motivo, agora: new Date() });
  const r = await api.registrarEvento(nota.ambiente, nota.chave, gzipB64(assinar(ev.xml, cert)), cert);
  if (r.status >= 200 && r.status < 300) {
    await ns.ref.update({ status: 'cancelada', cancelamento: { motivo: String(motivo).slice(0, 255), em: FieldValue.serverTimestamp() }, atualizado: FieldValue.serverTimestamp() });
    await db.doc('nfseCofre/' + nota.rid).set({ competencias: { [nota.ambiente + '_' + nota.competencia]: { status: 'cancelada', notaId: ns.id } } }, { merge: true });
    return { status: 'cancelada' };
  }
  return { status: 'autorizada', erros: api.errosDe(r) };
});

