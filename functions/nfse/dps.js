// Montagem da DPS (Declaração de Prestação de Serviço) e do pedido de cancelamento, no leiaute do Sistema Nacional NFS-e.
// Referências: manual dos contribuintes (Emissor Público e API, v1.2) e esquemas XSD v1.01 e v1.02 (gov.br/nfse > Documentação técnica).
// Nota de serviço da revenda (prestador, CNPJ) para a Argo (nota mensal) ou para um cliente (CNPJ ou CPF), com um serviço.
'use strict';

const NS = 'http://www.sped.fazenda.gov.br/nfse';
const VER_APLIC = 'Shotgun-NFSe-1.0';
// Atributo versao de cada leiaute: a NT 009 é a versão 1.02 (o endereço dela recusa 1.01, e o antigo recusa 1.02)
const VERSAO = { nt004: '1.01', nt009: '1.02' };
const versaoDe = leiaute => VERSAO[leiaute] || VERSAO.nt004;
const dig = v => String(v ?? '').replace(/\D/g, '');
// Chave de acesso: 50 posições. Desde a NT 009 (item 2.17) o código aleatório pode ter letras: não dá para deixar só os números.
const chaveLimpa = v => String(v ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
const x = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
const el = (tag, v) => (v === undefined || v === null || v === '' ? '' : `<${tag}>${x(v)}</${tag}>`);
const dinheiro = n => (Math.round(Number(n) * 100) / 100).toFixed(2);

// Data e hora de Brasília (UTC-3, sem horário de verão desde 2019), no formato AAAA-MM-DDThh:mm:ss-03:00
function horaBrasilia(d) {
  const b = new Date(d.getTime() - 3 * 3600e3);
  return b.toISOString().slice(0, 19) + '-03:00';
}

// Competência "AAAA-MM": no mês corrente, a data de hoje; num mês passado, o último dia daquele mês
function dataCompetencia(comp, agora) {
  const [a, m] = String(comp).split('-').map(Number);
  const hoje = horaBrasilia(agora).slice(0, 10);
  const mesAtual = hoje.slice(0, 7);
  if (comp === mesAtual) return hoje;
  if (comp > mesAtual) throw Object.assign(new Error('A competência não pode ser de um mês futuro.'), { codigo: 'competencia' });
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${a}-${String(m).padStart(2, '0')}-${String(ultimo).padStart(2, '0')}`;
}

function idDps({ cMun, cnpj, serie, nDPS }) {
  return 'DPS' + dig(cMun).padStart(7, '0') + '2' + dig(cnpj).padStart(14, '0') + dig(serie).padStart(5, '0') + String(nDPS).padStart(15, '0');
}

/**
 * @param {object} p
 *  ambiente: 'producao' | 'restrita'
 *  agora: Date
 *  competencia: 'AAAA-MM'
 *  serie, nDPS
 *  prest: { cnpj, im, fone, email, cMun, opSimpNac ('1' não optante, '2' MEI, '3' ME/EPP), regApTribSN, regEspTrib, pTotTribSN }
 *  toma:  { cnpj | cpf, nome, im, cMun, cep, xLgr, nro, xCpl, xBairro, fone, email } (endereço só vai completo: cMun, CEP, logradouro e bairro)
 *  tpRetISSQN: '1' não retido (padrão), '2' retido pelo tomador
 *  pisCofins: { cst: '00'..'99', tpRet: '0'..'9' } — só vai <tribFed> quando difere do padrão (CST 00 e retenção 0)
 *  serv:  { cTribNac, cTribMun, cNBS, descricao }
 *  valor
 *  leiaute: 'nt009' (versão 1.02: finNFSe, indDest e cNBS antes do xDescServ) ou 'nt004' (versão 1.01, endereço antigo da Produção). Padrão nt004.
 */
// Códigos de situação tributária do PIS/COFINS aceitos pelo leiaute (TSTipoCST)
const CST_PISCOFINS = ['00', '01', '02', '03', '04', '05', '06', '07', '08', '09', '49', '50', '51', '52', '53', '54', '55', '56',
  '60', '61', '62', '63', '64', '65', '66', '67', '70', '71', '72', '73', '74', '75', '98', '99'];
function montarDps(p) {
  const pr = p.prest, to = p.toma, sv = p.serv;
  const id = idDps({ cMun: pr.cMun, cnpj: pr.cnpj, serie: p.serie, nDPS: p.nDPS });
  const dhEmi = horaBrasilia(new Date(p.agora.getTime() - 60e3)); // 1 min antes: a API recusa DPS "do futuro" por diferença de relógio
  const op = String(pr.opSimpNac || '1');
  const im = dig(pr.im);
  const totTrib = op === '3'
    ? `<pTotTribSN>${dinheiro(pr.pTotTribSN || 0)}</pTotTribSN>`
    : '<indTotTrib>0</indTotTrib>';
  const cst = CST_PISCOFINS.includes(String((p.pisCofins || {}).cst)) ? String(p.pisCofins.cst) : '00';
  const tpRetPc = /^[0-9]$/.test(String((p.pisCofins || {}).tpRet)) ? String(p.pisCofins.tpRet) : '0';
  const tribFed = cst === '00' && tpRetPc === '0' ? '' : `<tribFed><piscofins><CST>${cst}</CST><tpRetPisCofins>${tpRetPc}</tpRetPisCofins></piscofins></tribFed>`;
  const endToma = dig(to.cMun).length === 7 && dig(to.cep).length === 8 && to.xLgr && to.xBairro ? `<end><endNac>${el('cMun', dig(to.cMun))}${el('CEP', dig(to.cep))}</endNac>${el('xLgr', to.xLgr)}${el('nro', to.nro || 'S/N')}${el('xCpl', to.xCpl)}${el('xBairro', to.xBairro)}</end>` : '';
  const nt009 = p.leiaute === 'nt009';
  const descServ = el('xDescServ', String(sv.descricao || '').slice(0, 2000)), nbs = el('cNBS', dig(sv.cNBS));
  const xml =
    `<DPS xmlns="${NS}" versao="${versaoDe(p.leiaute)}"><infDPS Id="${id}">` +
    `<tpAmb>${p.ambiente === 'producao' ? 1 : 2}</tpAmb>` +
    `<dhEmi>${dhEmi}</dhEmi>` +
    `<verAplic>${VER_APLIC}</verAplic>` +
    `<serie>${dig(p.serie)}</serie>` +
    `<nDPS>${p.nDPS}</nDPS>` +
    `<dCompet>${dataCompetencia(p.competencia, p.agora)}</dCompet>` +
    `<tpEmit>1</tpEmit>` +
    (nt009 ? `<finNFSe>0</finNFSe>` : '') +
    `<cLocEmi>${dig(pr.cMun)}</cLocEmi>` +
    `<prest>${el('CNPJ', dig(pr.cnpj))}${im ? el('IM', im) : ''}${el('fone', dig(pr.fone))}${el('email', pr.email)}` +
      `<regTrib><opSimpNac>${op}</opSimpNac>${op === '3' ? el('regApTribSN', pr.regApTribSN || '1') : ''}<regEspTrib>${dig(pr.regEspTrib) || '0'}</regEspTrib></regTrib></prest>` +
    `<toma>${dig(to.cpf).length === 11 ? el('CPF', dig(to.cpf)) : el('CNPJ', dig(to.cnpj))}${dig(to.im) ? el('IM', dig(to.im)) : ''}${el('xNome', to.nome)}${endToma}${el('fone', dig(to.fone))}${el('email', to.email)}</toma>` +
    (nt009 ? `<indDest>0</indDest>` : '') +
    `<serv><locPrest><cLocPrestacao>${dig(pr.cMun)}</cLocPrestacao></locPrest>` +
      `<cServ><cTribNac>${dig(sv.cTribNac).padStart(6, '0')}</cTribNac>${el('cTribMun', dig(sv.cTribMun))}${nt009 ? nbs + descServ : descServ + nbs}</cServ></serv>` +
    `<valores><vServPrest><vServ>${dinheiro(p.valor)}</vServ></vServPrest>` +
      `<trib><tribMun><tribISSQN>1</tribISSQN><tpRetISSQN>${String(p.tpRetISSQN) === '2' ? 2 : 1}</tpRetISSQN></tribMun>${tribFed}<totTrib>${totTrib}</totTrib></trib></valores>` +
    `</infDPS></DPS>`;
  return { xml, id, dhEmi };
}

// Pedido de registro do evento de cancelamento (e101101). cMotivo: 1 erro na emissão, 2 serviço não prestado, 9 outros
function montarCancelamento({ ambiente, leiaute, chave, cnpj, cMotivo, motivo, agora }) {
  const id = 'PRE' + chaveLimpa(chave) + '101101';
  const xml =
    `<pedRegEvento xmlns="${NS}" versao="${versaoDe(leiaute)}"><infPedReg Id="${id}">` +
    `<tpAmb>${ambiente === 'producao' ? 1 : 2}</tpAmb><verAplic>${VER_APLIC}</verAplic><dhEvento>${horaBrasilia(new Date(agora.getTime() - 60e3))}</dhEvento>` +
    `<CNPJAutor>${dig(cnpj)}</CNPJAutor><chNFSe>${chaveLimpa(chave)}</chNFSe>` +
    `<e101101><xDesc>Cancelamento de NFS-e</xDesc><cMotivo>${dig(cMotivo) || '1'}</cMotivo><xMotivo>${x(String(motivo || '').slice(0, 255))}</xMotivo></e101101>` +
    `</infPedReg></pedRegEvento>`;
  return { xml, id };
}

module.exports = { montarDps, montarCancelamento, idDps, dataCompetencia, horaBrasilia, NS };
