// Funções do servidor do Shotgun.
// NFS-e: cada vendedor emite, do próprio CNPJ, pela API do Emissor Nacional a nota mensal de serviço para a Argo e as notas dos seus clientes.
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

// Único usuário que acessa as notas fiscais
const DONO_NF = 'dcmadrug@gmail.com';
// Tomadora padrão: Argo Sistemas (dados da NFS-e de referência). O ADM pode trocar em config/nfse.tomador.
const TOMADOR_PADRAO = { cnpj: '24961335000134', nome: 'ARGO SISTEMAS LTDA', cMun: '4305108', cep: '95012320', xLgr: 'DOMINGOS OLIVA DOS SANTOS', nro: '90', xCpl: 'ANDAR OITAVO', xBairro: 'SANVITTO' };
const DESCRICAO_PADRAO = 'Suporte técnico em informática, inclusive instalação, configuração e manutenção de programas de computação e bancos de dados. Competência {mes}/{ano}.';
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const dig = v => String(v ?? '').replace(/\D/g, '');
const erro = (code, msg) => new HttpsError(code, msg);
const tag = (xml, t) => { const m = String(xml || '').match(new RegExp(`<(?:\\w+:)?${t}>([^<]*)</(?:\\w+:)?${t}>`)); return m ? m[1] : ''; };

/* ---------- Quem pode ---------- */
// Cada vendedor é o emissor das próprias notas (CNPJ pessoal, certificado próprio): cadastro em nfseEmissores/{uid},
// certificado e numeração em nfseCofre/u_{uid}. O vendedor só mexe nas notas dele; o ADM vê e opera todas.
// Notas antigas, emitidas pela revenda (sem o campo emissor), continuam no cofre nfseCofre/{rid} e só o ADM opera.
async function quem(req, alvo) {
  if (!req.auth) throw erro('unauthenticated', 'Entre no Shotgun para continuar.');
  const uid = req.auth.uid, us = await db.doc('usuarios/' + uid).get(), u = us.exists ? us.data() : null;
  if (!u || u.ativo !== true) throw erro('permission-denied', 'Usuário sem acesso.');
  // Notas fiscais: só o dono da conta (o mesmo e-mail das regras do banco e da tela) emite e gerencia
  if (String((req.auth.token || {}).email || '').toLowerCase() !== DONO_NF) throw erro('permission-denied', 'As notas fiscais são acessíveis só para o dono da conta.');
  const adm = u.papel === 'adm' || (Array.isArray(u.papeis) && u.papeis.includes('adm'));
  const nome = u.nome || u.email || '', ok = id => id && typeof id === 'string' && !id.includes('/') && id.length <= 128;
  const { emissor, rid } = alvo || {};
  if (emissor) {
    if (!ok(emissor)) throw erro('invalid-argument', 'Vendedor não informado.');
    if (!adm && emissor !== uid) throw erro('permission-denied', 'Você só emite e gerencia as suas próprias notas.');
    const [es, ue] = await Promise.all([db.doc('nfseEmissores/' + emissor).get(), emissor === uid ? us : db.doc('usuarios/' + emissor).get()]);
    if (!ue.exists) throw erro('not-found', 'Vendedor não encontrado.');
    const ud = ue.data(), cad = es.exists ? es.data() : {}, r = String(ud.revenda || cad.revenda || '');
    let revNome = ''; if (ok(r)) { const rs = await db.doc('revendas/' + r).get(); if (rs.exists) revNome = rs.data().nome || ''; }
    return { uid, nome, adm, eid: emissor, emissorNome: ud.nome || ud.email || cad.nome || '', rid: r, revNome, n: cad.nfse || {},
      cadRef: db.doc('nfseEmissores/' + emissor), cofreId: 'u_' + emissor, quemCad: 'do vendedor' };
  }
  if (!ok(rid)) throw erro('invalid-argument', 'Vendedor não informado.');
  if (!adm) throw erro('permission-denied', 'Esta nota foi emitida pela revenda. Só o administrador gerencia.');
  const rs = await db.doc('revendas/' + rid).get(); if (!rs.exists) throw erro('not-found', 'Revenda não encontrada.');
  const rev = rs.data();
  return { uid, nome, adm, eid: '', emissorNome: '', rid, revNome: rev.nome || '', n: rev.nfse || {}, cadRef: rs.ref, cofreId: rid, quemCad: 'da revenda' };
}
// Notas novas: pelo emissor. Notas antigas (sem emissor): pela revenda.
const alvoDaNota = nota => (nota.emissor ? { emissor: nota.emissor } : { rid: nota.rid });

/* ---------- Dados fiscais do emissor ---------- */
function conferirCadastro(n, tipo) {
  const falta = [];
  if (tipo !== 'cliente' && !(Number(n.valor) > 0)) falta.push('valor mensal da nota');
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
// Leiaute da DPS por ambiente (define também o atributo versao e o endereço da API, em nfse/api.js).
//  nt009: NT 009, versão 1.02. A Produção Restrita só aceita este; em Produção vale desde 08/12/2026 em sefin.nfse.gov.br/v2.
//  nt004: versão 1.01, endereço antigo da Produção, que segue no ar sem data para sair.
// A Produção segue no 1.01 porque o 1.02 traz a regra E0855 (IBS/CBS obrigatórios desde a competência 10/2026), escrita sem ressalva
// para o Simples Nacional. Quando uma nota de teste do Simples sair autorizada no 1.02, dá para trocar sem novo deploy:
// config/nfse.leiauteDps = { producao: 'nt009' }.
const LEIAUTE_PADRAO = { restrita: 'nt009', producao: 'nt004' };
// Verificar e cancelar usam o leiaute com que a nota saiu. Notas sem o campo: as de Produção saíram no 1.01.
const leiauteDaNota = nota => (nota.ambiente !== 'producao' ? 'nt009' : nota.leiaute || 'nt004');
async function configNfse() {
  let d = {}; try { const s = await db.doc('config/nfse').get(); if (s.exists) d = s.data() || {}; } catch (e) { /* usa o padrão */ }
  const t = d.tomador && dig(d.tomador.cnpj).length === 14 && d.tomador.nome ? { ...TOMADOR_PADRAO, ...d.tomador } : TOMADOR_PADRAO;
  return { tomador: t, leiaute: { ...LEIAUTE_PADRAO, ...(d.leiauteDps || {}) } };
}
async function certDa(cofreId) {
  const s = await db.doc('nfseCofre/' + cofreId).get(), env = s.exists && s.data().cert;
  if (!env) throw erro('failed-precondition', 'O certificado A1 ainda não foi enviado.');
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

// CNPJ e CPF com dígitos verificadores
function cnpjOk(c) {
  c = dig(c); if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const dv = n => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += Number(c[i]) * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}
function cpfOk(c) {
  c = dig(c); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  const dv = n => { let s = 0; for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
}
const txt = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
// PIS/COFINS da nota: padrão CST 00 (nenhum) e retenção 0 (PIS/COFINS/CSLL não retidos)
const pisCofinsDe = (cst, tpRet) => ({ cst: /^\d{2}$/.test(String(cst || '')) ? String(cst) : '00', tpRet: /^\d$/.test(String(tpRet ?? '')) ? String(tpRet) : '0' });
// Tomador e serviço de uma nota para cliente, conferidos aqui (o app manda o que a pessoa conferiu na tela)
function notaCliente(d, n) {
  const t = d.tomador || {}, doc = dig(t.doc);
  if (doc.length === 14 ? !cnpjOk(doc) : doc.length === 11 ? !cpfOk(doc) : true) throw erro('invalid-argument', 'CNPJ ou CPF do cliente inválido.');
  const nome = txt(t.nome, 150); if (nome.length < 2) throw erro('invalid-argument', 'Informe a razão social ou o nome do cliente.');
  const email = txt(t.email, 80); if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw erro('invalid-argument', 'E-mail do cliente inválido.');
  const toma = { [doc.length === 11 ? 'cpf' : 'cnpj']: doc, nome, cMun: dig(t.cMun).length === 7 ? dig(t.cMun) : '', cep: dig(t.cep).length === 8 ? dig(t.cep) : '',
    xLgr: txt(t.xLgr, 255), nro: txt(t.nro, 60) || 'S/N', xCpl: txt(t.xCpl, 156), xBairro: txt(t.xBairro, 60), email };
  const valor = Math.round(Number(d.valor) * 100) / 100;
  if (!(valor > 0) || valor > 10000000) throw erro('invalid-argument', 'Valor do serviço inválido.');
  if (Number(d.valorConferido) !== valor) throw erro('failed-precondition', 'O valor mudou depois da conferência. Confira de novo.');
  const descricao = txt(d.descricao, 2000); if (descricao.length < 5) throw erro('invalid-argument', 'Escreva a descrição do serviço.');
  const cTribNac = dig(d.cTribNac) || dig(n.cTribNac); if (cTribNac.length !== 6) throw erro('invalid-argument', 'O código de tributação nacional tem 6 dígitos.');
  const cNBS = dig(d.cNBS) || dig(n.cNBS); if (cNBS && cNBS.length !== 9) throw erro('invalid-argument', 'O código NBS tem 9 dígitos.');
  const idem = String(d.idem || ''); if (!/^[A-Za-z0-9_-]{8,40}$/.test(idem)) throw erro('invalid-argument', 'Abra a conferência de novo.');
  const despesas = [...new Set((Array.isArray(d.despesas) ? d.despesas : []).map(String))];
  if (despesas.length > 30 || despesas.some(id => !/^[A-Za-z0-9_-]{1,80}$/.test(id))) throw erro('invalid-argument', 'Lista de despesas inválida.');
  return { toma, valor, descricao, cTribNac, cNBS, tpRetISSQN: String(d.tpRetISSQN) === '2' ? '2' : '1',
    pisCofins: pisCofinsDe(d.pisCofinsCst || n.pisCofinsCst, d.tpRetPisCofins ?? n.tpRetPisCofins), aliquota: Number(d.aliquota) || Number(n.aliquota) || null, idem, clienteId: txt(d.clienteId, 80), despesas };
}

/* ---------- Certificado A1 ---------- */
exports.nfseCertificado = onCall(OPC, async req => {
  const { emissor, pfxB64, senha } = req.data || {};
  const q = await quem(req, { emissor });
  if (!pfxB64 || String(pfxB64).length > 200000) throw erro('invalid-argument', 'Envie o arquivo do certificado (.pfx ou .p12).');
  let c; try { c = lerPfx(pfxB64, senha); } catch (e) { throw erro('invalid-argument', e.message); }
  if (new Date(c.validoAte) < new Date()) throw erro('invalid-argument', 'Este certificado já venceu. Envie o certificado renovado.');
  const cnpjCad = dig(q.n.cnpj);
  if (cnpjCad && c.cnpj && c.cnpj.slice(0, 8) !== cnpjCad.slice(0, 8))
    throw erro('invalid-argument', `O certificado é do CNPJ ${c.cnpj}, mas o cadastro fiscal está com o CNPJ ${cnpjCad}. Confira o cadastro ou o arquivo.`);
  const meta = { titular: c.titular, cnpj: c.cnpj, validoAte: c.validoAte, emissor: c.emissor, enviadoEm: FieldValue.serverTimestamp(), enviadoPor: q.nome };
  await db.doc('nfseCofre/' + q.cofreId).set({ cert: cifrar({ pfxB64: String(pfxB64), senha: String(senha || '') }, CHAVE.value()), atualizado: FieldValue.serverTimestamp() }, { merge: true });
  await q.cadRef.set({ nfseCert: meta, nome: q.emissorNome, revenda: q.rid }, { merge: true });
  return { titular: c.titular, cnpj: c.cnpj, validoAte: c.validoAte };
});

/* ---------- Emissão ---------- */
exports.nfseEmitir = onCall(OPC, async req => {
  const { emissor, competencia, valorConferido } = req.data || {};
  const tipo = req.data && req.data.tipo === 'cliente' ? 'cliente' : 'argo';
  const q = await quem(req, { emissor });
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(competencia || ''))) throw erro('invalid-argument', 'Competência inválida.');
  const n = q.n, falta = conferirCadastro(n, tipo);
  if (falta.length) throw erro('failed-precondition', 'Falta no cadastro fiscal: ' + falta.join(', ') + '.');
  if (tipo === 'argo' && Number(valorConferido) !== Number(n.valor)) throw erro('failed-precondition', 'O valor da nota mudou no cadastro. Abra a conferência de novo.');
  const cli = tipo === 'cliente' ? notaCliente(req.data, n) : null;
  const amb = ambienteDe(n), chaveComp = amb + '_' + competencia, agora = new Date();
  const cert = await certDa(q.cofreId);
  if (cert.cnpj && cert.cnpj.slice(0, 8) !== dig(n.cnpj).slice(0, 8)) throw erro('failed-precondition', 'O certificado enviado não é do CNPJ do cadastro fiscal.');
  const conf = await configNfse(), toma = cli ? cli.toma : conf.tomador;
  const cofre = db.doc('nfseCofre/' + q.cofreId), notaRef = db.collection('notasFiscais').doc();
  const serie = dig(n.serie) || (amb === 'producao' ? '1' : '900');
  const descricao = cli ? cli.descricao : descricaoDe(n, competencia);
  const valor = cli ? cli.valor : Number(n.valor);
  const pisCofins = cli ? cli.pisCofins : pisCofinsDe(n.pisCofinsCst, n.tpRetPisCofins);
  const serv = cli ? { cTribNac: cli.cTribNac, cTribMun: n.cTribMun, cNBS: cli.cNBS, descricao } : { cTribNac: n.cTribNac, cTribMun: n.cTribMun, cNBS: n.cNBS, descricao };

  // Reserva o número da DPS. Argo: trava a competência (uma nota por vendedor, competência e ambiente).
  // Cliente: várias por mês; a chave "idem" da conferência impede enviar a mesma nota duas vezes (clique duplo, tela reaberta).
  const nDPS = await db.runTransaction(async t => {
    const s = await t.get(cofre), d = s.exists ? s.data() : {};
    // Despesas "Repassar ao cliente" que entram nesta nota: confere e reserva (nfse.status processando) para não cobrar duas vezes
    const desps = cli && cli.despesas.length ? await Promise.all(cli.despesas.map(id => t.get(db.doc('despesas/' + id)))) : [];
    const despNota = desps.map(ds => {
      const x = ds.exists ? ds.data() : null;
      if (!x || x.quemPaga !== 'repasse') throw erro('failed-precondition', 'Uma das despesas marcadas não existe mais ou não é para repassar ao cliente. Abra a nota de novo.');
      if (x.nfse && x.nfse.notaId) throw erro('already-exists', 'Uma das despesas marcadas já entrou em outra nota. Abra a nota de novo.');
      return { id: ds.id, tipo: String(x.tipo || ''), estab: String(x.estab || '').slice(0, 80), data: String(x.data || ''), valor: Number(x.valor) || 0 };
    });
    if (cli) {
      if ((d.envios || {})[cli.idem]) throw erro('already-exists', 'Esta nota já foi enviada. Veja no histórico.');
    } else {
      const st = (d.competencias || {})[chaveComp];
      if (st && ['autorizada', 'processando', 'verificar'].includes(st.status))
        throw erro('already-exists', st.status === 'autorizada' ? 'A nota desta competência já foi emitida.' : 'Já existe uma emissão desta competência em andamento. Use "Verificar" no histórico.');
    }
    const num = Number(((d.nDPS || {})[amb + '_' + serie]) || 0) + 1;
    t.set(cofre, cli ? { nDPS: { [amb + '_' + serie]: num }, envios: { [cli.idem]: notaRef.id } }
      : { nDPS: { [amb + '_' + serie]: num }, competencias: { [chaveComp]: { status: 'processando', notaId: notaRef.id } } }, { merge: true });
    t.set(notaRef, {
      emissor: q.eid, emissorNome: q.emissorNome, rid: q.rid, revendaNome: q.revNome, tipo, ambiente: amb, competencia, valor, status: 'processando',
      prestador: { cnpj: dig(n.cnpj), nome: n.razao || cert.titular, cMun: dig(n.cMun), municipio: n.municipio || '', uf: n.uf || '' },
      tomador: cli ? { cnpj: toma.cnpj || toma.cpf, doc: toma.cnpj || toma.cpf, nome: toma.nome, cMun: toma.cMun, cep: toma.cep, endereco: [toma.xLgr, toma.nro, toma.xCpl, toma.xBairro].filter(Boolean).join(', '), municipio: String(req.data.tomador.municipio || '').slice(0, 80), email: toma.email, clienteId: cli.clienteId }
        : { cnpj: toma.cnpj, doc: toma.cnpj, nome: toma.nome },
      servico: { cTribNac: dig(serv.cTribNac), cNBS: dig(serv.cNBS), descricao, aliquota: cli ? cli.aliquota : Number(n.aliquota) || null, retido: cli ? cli.tpRetISSQN === '2' : false, pisCofins: pisCofins },
      serie, nDPS: num, leiaute: conf.leiaute[amb], emitidoPor: { uid: q.uid, nome: q.nome }, criado: FieldValue.serverTimestamp(),
      ...(despNota.length ? { despesas: despNota } : {})
    });
    despNota.forEach(x => t.update(db.doc('despesas/' + x.id), { nfse: { notaId: notaRef.id, status: 'processando' } }));
    return num;
  });

  const marcar = async (status, extra) => {
    await notaRef.update({ status, ...extra, atualizado: FieldValue.serverTimestamp() });
    if (cli && cli.despesas.length) await marcarDespesas(cli.despesas, notaRef.id, status, extra && extra.numero);
    if (!cli) await cofre.set({ competencias: { [chaveComp]: { status, notaId: notaRef.id } } }, { merge: true });
  };

  let dps;
  try {
    dps = montarDps({ ambiente: amb, leiaute: conf.leiaute[amb], agora, competencia, serie, nDPS,
      prest: { cnpj: n.cnpj, im: n.im, fone: n.fone, email: n.email, cMun: n.cMun, opSimpNac: n.opSimpNac, regApTribSN: n.regApTribSN, regEspTrib: n.regEspTrib, pTotTribSN: n.pTotTribSN },
      toma, serv, valor, tpRetISSQN: cli ? cli.tpRetISSQN : '1', pisCofins });
    const assinado = assinar(dps.xml, cert);
    await notaRef.update({ idDps: dps.id, dpsXml: assinado });
    const r = await api.enviarDps(amb, gzipB64(assinado), cert, conf.leiaute[amb]);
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

// Despesas da nota: autorizada → marcadas como cobradas (com o número); rejeitada ou cancelada → liberadas para outra nota;
// processando/verificar → continuam reservadas.
async function marcarDespesas(ids, notaId, status, numero) {
  if (!ids || !ids.length) return;
  const lote = db.batch();
  ids.forEach(id => {
    const ref = db.doc('despesas/' + id);
    if (status === 'rejeitada' || status === 'cancelada') lote.update(ref, { nfse: FieldValue.delete() });
    else lote.update(ref, { nfse: { notaId, status, ...(numero ? { numero: String(numero) } : {}), em: FieldValue.serverTimestamp() } });
  });
  try { await lote.commit(); } catch (e) { console.warn('marcarDespesas', notaId, e.message); }
}

/* ---------- Verificar uma emissão sem resposta ---------- */
exports.nfseVerificar = onCall(OPC, async req => {
  const { notaId } = req.data || {};
  const ns = await db.doc('notasFiscais/' + String(notaId || '').replace(/\//g, '')).get();
  if (!ns.exists) throw erro('not-found', 'Nota não encontrada.');
  const nota = ns.data(), q = await quem(req, alvoDaNota(nota));
  if (nota.status !== 'verificar' || !nota.idDps) return { status: nota.status };
  const cert = await certDa(q.cofreId), cofre = db.doc('nfseCofre/' + q.cofreId), chaveComp = nota.ambiente + '_' + nota.competencia;
  const r = await api.consultarDps(nota.ambiente, nota.idDps, cert, leiauteDaNota(nota));
  const chave = r.json && (r.json.chaveAcesso || r.json.chNFSe);
  if (r.status === 200 && chave) {
    const rn = await api.consultarNfse(nota.ambiente, chave, cert, leiauteDaNota(nota));
    const xml = rn.json && rn.json.nfseXmlGZipB64 ? deGzipB64(rn.json.nfseXmlGZipB64) : '';
    const res = resumoNfse(xml);
    await ns.ref.update({ status: 'autorizada', chave, numero: res.nNFSe, resumo: res, xml, autorizadaEm: FieldValue.serverTimestamp(), erros: FieldValue.delete() });
    await marcarDespesas((nota.despesas || []).map(x => x.id), ns.id, 'autorizada', res.nNFSe);
    if (nota.tipo !== 'cliente') await cofre.set({ competencias: { [chaveComp]: { status: 'autorizada', notaId: ns.id } } }, { merge: true });
    return { status: 'autorizada', chave, numero: res.nNFSe };
  }
  if (r.status === 404) {
    await ns.ref.update({ status: 'rejeitada', erros: [{ codigo: '404', descricao: 'A nota não chegou a ser emitida. Pode emitir de novo.' }] });
    await marcarDespesas((nota.despesas || []).map(x => x.id), ns.id, 'rejeitada');
    if (nota.tipo !== 'cliente') await cofre.set({ competencias: { [chaveComp]: { status: 'rejeitada', notaId: ns.id } } }, { merge: true });
    return { status: 'rejeitada' };
  }
  return { status: 'verificar', erros: api.errosDe(r) };
});

/* ---------- Cancelamento ---------- */
exports.nfseCancelar = onCall(OPC, async req => {
  const { notaId, cMotivo, motivo } = req.data || {};
  const ns = await db.doc('notasFiscais/' + String(notaId || '').replace(/\//g, '')).get();
  if (!ns.exists) throw erro('not-found', 'Nota não encontrada.');
  const nota = ns.data(), q = await quem(req, alvoDaNota(nota));
  if (nota.status !== 'autorizada' || !nota.chave) throw erro('failed-precondition', 'Só dá para cancelar uma nota autorizada.');
  if (String(motivo || '').trim().length < 15) throw erro('invalid-argument', 'Escreva o motivo do cancelamento (pelo menos 15 caracteres).');
  const cert = await certDa(q.cofreId);
  const ev = montarCancelamento({ ambiente: nota.ambiente, leiaute: leiauteDaNota(nota), chave: nota.chave, cnpj: nota.prestador.cnpj, cMotivo: ['1', '2', '9'].includes(String(cMotivo)) ? String(cMotivo) : '1', motivo, agora: new Date() });
  const r = await api.registrarEvento(nota.ambiente, nota.chave, gzipB64(assinar(ev.xml, cert)), cert, leiauteDaNota(nota));
  if (r.status >= 200 && r.status < 300) {
    await ns.ref.update({ status: 'cancelada', cancelamento: { motivo: String(motivo).slice(0, 255), em: FieldValue.serverTimestamp() }, atualizado: FieldValue.serverTimestamp() });
    await marcarDespesas((nota.despesas || []).map(x => x.id), ns.id, 'cancelada');
    if (nota.tipo !== 'cliente') await db.doc('nfseCofre/' + q.cofreId).set({ competencias: { [nota.ambiente + '_' + nota.competencia]: { status: 'cancelada', notaId: ns.id } } }, { merge: true });
    return { status: 'cancelada' };
  }
  const vazio = !(r.json && [].concat(r.json.erro || r.json.erros || []).length);
  const erros = r.status >= 500 && vazio
    ? [{ codigo: 'HTTP ' + r.status, descricao: 'O Emissor Nacional teve um erro interno e não informou o motivo. A nota continua autorizada. Tente cancelar de novo mais tarde.', complemento: '' }]
    : api.errosDe(r);
  // guarda a resposta crua para diagnóstico (sem dados do certificado)
  await ns.ref.update({ cancelamentoFalha: { http: r.status, erros, resposta: String(r.txt || '').slice(0, 2000), em: FieldValue.serverTimestamp() } });
  console.warn('nfseCancelar recusado', ns.id, r.status, String(r.txt || '').slice(0, 1000));
  return { status: 'autorizada', erros };
});


/* ---------- Despesas: leitura do comprovante (foto ou PDF) ---------- */
// Passo a passo de ativação: docs/despesas.md. A chave da API fica só no servidor (segredo ANTHROPIC_API_KEY).
const { lerComprovante, MIDIAS, motivo, textoErro } = require('./despesas/ler');
const CLAUDE_KEY = defineSecret('ANTHROPIC_API_KEY');
const OPC_DESP = { region: 'us-central1', secrets: [CLAUDE_KEY], memory: '256MiB', timeoutSeconds: 90, maxInstances: 5 };
const LIMITE_IA_DIA = 40; // leituras por pessoa por dia (config/despesas.limiteIaDia troca sem novo deploy)
let claude = null;

exports.despesaLer = onCall(OPC_DESP, async req => {
  if (!req.auth) throw erro('unauthenticated', 'Entre no Shotgun para continuar.');
  const uid = req.auth.uid, us = await db.doc('usuarios/' + uid).get(), u = us.exists ? us.data() : null;
  if (!u || u.ativo !== true) throw erro('permission-denied', 'Usuário sem acesso.');
  const { b64, midia } = req.data || {};
  if (!MIDIAS.includes(midia)) throw erro('invalid-argument', 'Envie uma foto (JPG, PNG) ou um PDF.');
  if (typeof b64 !== 'string' || b64.length < 1000 || b64.length > 7000000) throw erro('invalid-argument', 'Arquivo vazio ou grande demais (até 5 MB).');
  // Limite diário por pessoa (data de Cuiabá), contado antes de chamar a IA
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Cuiaba' }).format(new Date());
  const cfg = await db.doc('config/despesas').get().catch(() => null);
  const limite = Number(cfg && cfg.exists && cfg.data().limiteIaDia) || LIMITE_IA_DIA;
  const cont = db.doc(`despesasIa/${uid}_${dia}`);
  const n = await db.runTransaction(async tx => { const s = await tx.get(cont), v = (s.exists ? Number(s.data().n) || 0 : 0) + 1; tx.set(cont, { uid, dia, n: v, em: FieldValue.serverTimestamp() }, { merge: true }); return v; });
  if (n > limite) throw erro('resource-exhausted', `Você já usou as ${limite} leituras automáticas de hoje. Preencha os campos à mão ou tente amanhã.`);
  // A chave vai no cabeçalho x-api-key (o jeito clássico, aceito por toda chave sk-ant-api...). O SDK, por padrão, manda como
  // "Authorization: Bearer", e a API respondeu "401 Invalid bearer token". Espaço, quebra de linha (inclusive no meio) ou aspas coladas no segredo saem aqui.
  if (!claude) {
    const chave = String(CLAUDE_KEY.value() || '').replace(/[\s"']+/g, ''); // chave nunca tem espaço nem aspas: colagem com quebra de linha no meio também passa
    claude = new (require('@anthropic-ai/sdk'))({ apiKey: null, authToken: null, defaultHeaders: { 'x-api-key': chave }, maxRetries: 1, timeout: 75000 });
  }
  try { return await lerComprovante(claude, { b64, midia }); }
  catch (e) {
    console.warn('despesaLer', uid, JSON.stringify({ status: e && e.status, tentativas: e && e.tentativas, erro: textoErro(e), detalhe: e && e.detalhe, req: e && (e.requestID || e.request_id), midia, tam: b64.length }));
    if (e && e.message === 'recusa') throw erro('failed-precondition', 'Não consegui ler este arquivo. Preencha os campos à mão.');
    if (e && e.status === 429 && !/credit|balance|billing/i.test(textoErro(e))) throw erro('resource-exhausted', 'A leitura automática está ocupada agora. Tente de novo em alguns segundos.');
    throw erro('unavailable', `Não consegui ler o comprovante: ${motivo(e)}. Preencha os campos à mão ou tente de novo.`);
  }
});

/* ---------- Entrar como outro usuário (ADM) ---------- */
// O ADM abre o app como um vendedor, gerente ou TASK, sem saber a senha, para testar o que a pessoa vê.
// entrarComo gera um token de login do usuário escolhido, com a marca comoAdm (quem abriu) e comoEm (quando). O app entra com ele:
// as regras do banco tratam a sessão como a do usuário, e o que for gravado nela fica no nome dele. A marca aparece no app
// (faixa "Você está vendo como...") e no Log do sistema. voltarAdm só aceita sessões com essa marca e devolve o login do mesmo ADM.
// Assinar tokens exige a permissão "Criador de token da conta de serviço": por isso as duas funções rodam com a conta do Firebase Admin SDK,
// que já tem essa permissão no projeto (a conta padrão das funções não tem).
const { getAuth } = require('firebase-admin/auth');
const como = require('./como/regras');
const OPC_COMO = { region: 'us-central1', memory: '256MiB', timeoutSeconds: 30, maxInstances: 2, serviceAccount: 'firebase-adminsdk-fbsvc@propostas-argo.iam.gserviceaccount.com' };

async function logComo(uid, nome, acao, det) {
  const agora = Date.now();
  try {
    await db.collection('logs').add({ uid, nome: String(nome || '').slice(0, 120), tipo: 'sessao', acao: acao.slice(0, 300), det: det || {}, tela: 'Administração › Usuários', versao: '',
      aparelho: 'Servidor', so: '', app: false, aba: '', n: 1, quando: new Date(agora), em: FieldValue.serverTimestamp(), expiraEm: new Date(agora + 90 * 864e5) });
  } catch (e) { console.warn('logComo', e && e.message); }
}
async function tokenDe(uid, claims) {
  try { return await getAuth().createCustomToken(uid, claims); }
  catch (e) {
    console.error('createCustomToken', e && e.code, e && e.message);
    throw erro('failed-precondition', 'O servidor ainda não pode gerar o acesso (falta permissão para assinar tokens). Veja docs/entrar-como.md.');
  }
}

exports.entrarComo = onCall(OPC_COMO, async req => {
  if (!req.auth) throw erro('unauthenticated', 'Entre no Shotgun para continuar.');
  const uid = req.auth.uid, alvoId = (req.data || {}).alvo;
  const [es, as] = await Promise.all([db.doc('usuarios/' + uid).get(), como.idOk(alvoId) ? db.doc('usuarios/' + alvoId).get() : null]);
  const eu = es.exists ? es.data() : null, alvo = as && as.exists ? as.data() : null;
  const nao = como.podeEntrar({ token: req.auth.token, uid, eu, alvoId, alvo });
  if (nao) throw erro(/Entre no/.test(nao) ? 'unauthenticated' : /não encontrado|não informado/.test(nao) ? 'not-found' : 'permission-denied', nao);
  const admNome = eu.nome || eu.email || 'ADM', alvoNome = alvo.nome || alvo.email || alvoId;
  const token = await tokenDe(alvoId, { comoAdm: uid, comoAdmNome: String(admNome).slice(0, 80), comoEm: Math.floor(Date.now() / 1000) });
  await logComo(uid, admNome, `Entrou como ${alvoNome} (${como.papelTxt(alvo)})`, { alvo: alvoId, alvoNome, alvoEmail: alvo.email || '' });
  return { token, nome: alvoNome };
});

exports.voltarAdm = onCall(OPC_COMO, async req => {
  if (!req.auth) throw erro('unauthenticated', 'Entre no Shotgun para continuar.');
  const t = req.auth.token || {}, admId = t.comoAdm;
  const as = como.idOk(admId) ? await db.doc('usuarios/' + admId).get() : null, adm = as && as.exists ? as.data() : null;
  const nao = como.podeVoltar({ token: t, adm, agoraSeg: Math.floor(Date.now() / 1000) });
  if (nao) throw erro('permission-denied', nao);
  const token = await tokenDe(admId);
  const us = await db.doc('usuarios/' + req.auth.uid).get(), alvoNome = us.exists ? us.data().nome || us.data().email : req.auth.uid;
  await logComo(admId, adm.nome || adm.email, `Voltou para o ADM (estava vendo como ${alvoNome})`, { alvo: req.auth.uid, alvoNome });
  return { token };
});

/* ---------- Senha temporária (ADM) ---------- */
// O ADM define, em Usuários, uma senha temporária para outra pessoa. Antes, o app só gravava o pedido em senhasTemp/{uid} e o robô do
// GitHub Actions aplicava "a cada 5 minutos" — mas o GitHub atrasa muito os agendamentos (na prática rodava a cada 8 a 14 horas),
// e a pessoa recebia "E-mail ou senha incorretos". Agora a senha é aplicada na hora, aqui, com a conta do Firebase Admin SDK
// (a mesma do "Entrar como", que é administradora do Firebase Authentication). O robô continua como reserva para pedidos antigos.
exports.senhaTemporaria = onCall(OPC_COMO, async req => {
  if (!req.auth) throw erro('unauthenticated', 'Entre no Shotgun para continuar.');
  const uid = req.auth.uid, { alvo: alvoId, senha } = req.data || {};
  const [es, as] = await Promise.all([db.doc('usuarios/' + uid).get(), como.idOk(alvoId) ? db.doc('usuarios/' + alvoId).get() : null]);
  const eu = es.exists ? es.data() : null, alvo = as && as.exists ? as.data() : null;
  const nao = como.podeSenhaTemp({ token: req.auth.token, uid, eu, alvoId, alvo, senha });
  if (nao) throw erro(/Entre no/.test(nao) ? 'unauthenticated' : /não encontrado|não informado/.test(nao) ? 'not-found' : /caracteres/.test(nao) ? 'invalid-argument' : 'permission-denied', nao);
  const s = senha.trim();
  try { await getAuth().updateUser(alvoId, { password: s }); }
  catch (e) {
    console.error('senhaTemporaria', e && e.code, e && e.message);
    if (e && e.code === 'auth/user-not-found') throw erro('not-found', 'A conta dessa pessoa não existe no login do Shotgun.');
    if (e && e.code === 'auth/invalid-password') throw erro('invalid-argument', 'O login recusou essa senha. Use pelo menos 6 caracteres.');
    throw erro('internal', 'Não foi possível aplicar a senha no login (' + ((e && e.code) || 'erro') + ').');
  }
  const admNome = eu.nome || eu.email || 'ADM', alvoNome = alvo.nome || alvo.email || alvoId;
  await db.doc('usuarios/' + alvoId).set({ trocarSenha: true, senhaTempEm: FieldValue.serverTimestamp(), senhaTempAplicadaEm: FieldValue.serverTimestamp(), senhaTempPor: admNome }, { merge: true });
  await db.doc('senhasTemp/' + alvoId).delete().catch(() => {}); // pedido antigo, se houver: o robô não aplica outra senha por cima
  await logComo(uid, admNome, `Definiu senha temporária para ${alvoNome}`, { alvo: alvoId, alvoNome, alvoEmail: alvo.email || '' });
  return { ok: true, nome: alvoNome };
});

/* ---------- E-mails do Shotgun e aviso de base liberada ---------- */
// O ADM informa, em Administração › Manutenção do app › E-mails, o e-mail que envia os avisos e a senha de app dele. A senha fica cifrada
// no cofre (nfseCofre/_email, que ninguém lê pelo app), com a mesma chave mestra das notas fiscais. Passo a passo: docs/emails-avisos.md
const { avisarBase, montarEmail, lerConfig, temPapel, ativo: pessoaAtiva, idOk: idValido } = require('./email/aviso');
const OPC_MAIL = { region: 'us-central1', secrets: [CHAVE], memory: '256MiB', timeoutSeconds: 60, maxInstances: 3 };
const cofreEmail = () => db.doc('nfseCofre/_email');
async function configEmail() { const s = await cofreEmail().get(); return s.exists && s.data().cfg ? { ...decifrar(s.data().cfg, CHAVE.value()), por: s.data().por || '', em: s.data().em || 0 } : null; }
function carteiro(c) {
  const tr = require('nodemailer').createTransport({ host: c.host, port: c.port, secure: c.port === 465, requireTLS: c.port !== 465, auth: { user: c.user, pass: c.senha }, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 25000 });
  return ({ to, assunto, html, text }) => tr.sendMail({ from: { name: c.nome, address: c.user }, to: { name: '', address: to }, subject: assunto, html, text });
}
const erroEmail = e => e && e.code === 'EAUTH' ? 'O servidor recusou o e-mail ou a senha. No Gmail, use uma senha de app, não a senha normal.'
  : e && ['ESOCKET', 'ECONNECTION', 'ETIMEDOUT', 'EDNS', 'ENOTFOUND'].includes(e.code) ? 'Não consegui conectar no servidor de e-mail. Confira o servidor e a porta.' : 'O servidor de e-mail recusou o envio.';
async function euDe(req) {
  if (!req.auth) throw erro('unauthenticated', 'Entre no Shotgun para continuar.');
  const s = await db.doc('usuarios/' + req.auth.uid).get(), eu = s.exists ? s.data() : null;
  if (!pessoaAtiva(eu)) throw erro('permission-denied', 'Usuário sem acesso.');
  return eu;
}

// acao: 'ver' (sem a senha), 'salvar' (envia um teste para quem está salvando e só guarda se ele sair) ou 'desligar'
exports.emailConfig = onCall(OPC_MAIL, async req => {
  const eu = await euDe(req), d = req.data || {};
  if ((req.auth.token || {}).comoAdm || !temPapel(eu, 'adm')) throw erro('permission-denied', 'Só o administrador configura os e-mails.');
  const resumo = c => c ? { ligado: true, host: c.host, port: c.port, user: c.user, nome: c.nome, por: c.por, em: c.em } : { ligado: false };
  if (d.acao === 'ver') return resumo(await configEmail());
  if (d.acao === 'desligar') { await cofreEmail().delete(); return { ligado: false }; }
  if (d.acao !== 'salvar') throw erro('invalid-argument', 'Ação desconhecida.');
  const { cfg, falta } = lerConfig(d, await configEmail());
  if (falta) throw erro('invalid-argument', falta);
  const para = String((req.auth.token || {}).email || eu.email || ''), em = Date.now(), por = String(eu.nome || eu.email || '').slice(0, 120);
  const m = montarEmail({ para: String(eu.nome || '').split(' ')[0], cliente: 'Posto Exemplo (teste)', cidade: 'Cuiabá - MT', link: '', por, vendedor: por, quando: new Date(em) });
  try { await carteiro(cfg)({ to: para, ...m, assunto: 'Teste do Shotgun: ' + m.assunto }); }
  catch (e) { console.warn('emailConfig', e && e.code, e && e.responseCode); throw erro('failed-precondition', erroEmail(e) + ' Nada foi salvo.'); }
  await cofreEmail().set({ cfg: cifrar(cfg, CHAVE.value()), por, em });
  return { ...resumo({ ...cfg, por, em }), teste: para };
});

// Chamado pelo TASK logo depois de salvar a base como liberada (task.js, salvarMods)
exports.avisarBase = onCall(OPC_MAIL, async req => {
  const eu = await euDe(req), d = req.data || {};
  if (!temPapel(eu, 'adm') && !temPapel(eu, 'task')) throw erro('permission-denied', 'Só quem trabalha no TASK avisa a base liberada.');
  if (!idValido(d.id)) throw erro('invalid-argument', 'Card não informado.');
  let enviar = null, falhaCfg = false;
  try { const c = await configEmail(); if (c) enviar = carteiro(c); } catch (e) { falhaCfg = true; console.error('avisarBase config', e && e.message); }
  const r = await avisarBase({ db, FieldValue, enviar, uid: req.auth.uid, eu, dados: d });
  if (r.erro) throw erro(r.erro, 'Card não encontrado.');
  return falhaCfg && r.email === 'sem-config' ? { ...r, email: 'erro' } : r;
});
