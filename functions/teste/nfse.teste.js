// Teste local (sem rede): certificado de teste, DPS, assinatura, cifra. Rode com: npm run teste
// Valida a DPS e o evento contra os XSD oficiais se a pasta XSD_NFSE (esquemas v1.01) for informada e o python3 com lxml existir.
'use strict';
const assert = require('assert');
const forge = require('node-forge');
const crypto = require('crypto');
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const { SignedXml } = require('xml-crypto');
const { DOMParser } = require('@xmldom/xmldom');
const { lerPfx } = require('../nfse/certificado');
const { cifrar, decifrar } = require('../nfse/cripto');
const { montarDps, montarCancelamento, dataCompetencia, idDps } = require('../nfse/dps');
const { assinar, gzipB64, deGzipB64 } = require('../nfse/assinatura');

// 1) Certificado A1 de teste, no formato ICP-Brasil (CN "NOME:CNPJ" e otherName 2.16.76.1.3.3 com o CNPJ)
const CNPJ = '11222333000181';
const keys = forge.pki.rsa.generateKeyPair(2048);
const cert = forge.pki.createCertificate();
cert.publicKey = keys.publicKey; cert.serialNumber = '01';
cert.validity.notBefore = new Date(Date.now() - 864e5); cert.validity.notAfter = new Date(Date.now() + 365 * 864e5);
const nome = [{ name: 'commonName', value: 'REVENDA TESTE LTDA:' + CNPJ }];
cert.setSubject(nome); cert.setIssuer([{ name: 'commonName', value: 'AC TESTE' }]);
const A = forge.asn1;
const otherName = A.create(A.Class.CONTEXT_SPECIFIC, 0, true, [
  A.create(A.Class.UNIVERSAL, A.Type.OID, false, A.oidToDer('2.16.76.1.3.3').getBytes()),
  A.create(A.Class.CONTEXT_SPECIFIC, 0, true, [A.create(A.Class.UNIVERSAL, A.Type.OCTETSTRING, false, CNPJ)])
]);
cert.setExtensions([{ name: 'subjectAltName', altNames: [] }]);
cert.extensions[0].value = A.toDer(A.create(A.Class.UNIVERSAL, A.Type.SEQUENCE, true, [otherName])).getBytes();
cert.extensions[0].critical = false;
cert.sign(keys.privateKey, forge.md.sha256.create());
const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], 'senha123', { algorithm: '3des' });
const pfxB64 = forge.util.encode64(A.toDer(p12).getBytes());

const c = lerPfx(pfxB64, 'senha123');
assert.strictEqual(c.cnpj, CNPJ, 'CNPJ do certificado');
assert.strictEqual(c.titular, 'REVENDA TESTE LTDA');
assert.throws(() => lerPfx(pfxB64, 'errada'), /senha/);
console.log('ok  certificado: titular, CNPJ e senha errada');

// 2) Cifra do cofre
const k = crypto.randomBytes(32).toString('base64');
const env = cifrar({ pfxB64, senha: 'senha123' }, k);
assert.deepStrictEqual(decifrar(env, k), { pfxB64, senha: 'senha123' });
assert.throws(() => decifrar(env, crypto.randomBytes(32).toString('base64')));
console.log('ok  cifra AES-256-GCM (e chave errada não abre)');

// 3) Competência
const ag = new Date('2026-12-06T15:00:00Z');
assert.strictEqual(dataCompetencia('2026-12', ag), '2026-12-06');
assert.strictEqual(dataCompetencia('2026-11', ag), '2026-11-30');
assert.strictEqual(dataCompetencia('2026-02', ag), '2026-02-28');
assert.throws(() => dataCompetencia('2027-01', ag));
assert.strictEqual(idDps({ cMun: '5106224', cnpj: CNPJ, serie: '900', nDPS: 7 }).length, 45);
console.log('ok  competência e Id da DPS');

// 4) DPS da nota mensal (dados da NFS-e de referência de Nova Mutum/MT)
const { xml, id } = montarDps({
  ambiente: 'restrita', agora: ag, competencia: '2026-12', serie: '900', nDPS: 1,
  prest: { cnpj: CNPJ, im: '', fone: '54981475191', email: 'revenda@exemplo.com', cMun: '5106224', opSimpNac: '1', regEspTrib: '0' },
  toma: { cnpj: '24961335000134', nome: 'ARGO SISTEMAS LTDA', cMun: '4305108', cep: '95012320', xLgr: 'DOMINGOS OLIVA DOS SANTOS', nro: '90', xCpl: 'ANDAR OITAVO', xBairro: 'SANVITTO' },
  serv: { cTribNac: '010701', cNBS: '115011000', descricao: 'Suporte técnico em informática & bancos de dados <dez/2026>' }, valor: 20000
});
const assinado = assinar(xml, c);
// leiaute: nt004 = 1.01, sem finNFSe/indDest e xDescServ antes do cNBS; nt009 = 1.02, com finNFSe, indDest e cNBS antes
assert.ok(assinado.includes('versao="1.01"') && !assinado.includes('<finNFSe>') && !assinado.includes('<indDest>') && /<xDescServ>.*<\/xDescServ><cNBS>/.test(assinado), 'leiaute nt004');
const dps009 = assinar(montarDps({ ambiente: 'restrita', leiaute: 'nt009', agora: ag, competencia: '2026-12', serie: '900', nDPS: 1,
  prest: { cnpj: CNPJ, cMun: '5106224', opSimpNac: '1' }, toma: { cnpj: '24961335000134', nome: 'ARGO SISTEMAS LTDA' },
  serv: { cTribNac: '010701', cNBS: '115011000', descricao: 'Suporte' }, valor: 20000 }).xml, c);
assert.ok(dps009.includes('versao="1.02"') && dps009.includes('<tpEmit>1</tpEmit><finNFSe>0</finNFSe><cLocEmi>') && dps009.includes('</toma><indDest>0</indDest><serv>') && dps009.includes('</cNBS><xDescServ>'), 'leiaute nt009');
assert.ok(assinado.includes(`<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">`), 'Signature sem prefixo');
assert.ok(/<\/infDPS><Signature/.test(assinado), 'Signature logo depois de infDPS');
assert.ok(assinado.includes('&amp;') && assinado.includes('&lt;dez/2026&gt;'), 'texto escapado');
assert.strictEqual(deGzipB64(gzipB64(assinado)), assinado);

// confere a assinatura com a chave pública
const doc = new DOMParser().parseFromString(assinado, 'text/xml');
const sigNode = doc.getElementsByTagNameNS('http://www.w3.org/2000/09/xmldsig#', 'Signature')[0];
const v = new SignedXml({ publicCert: c.certPem }); v.loadSignature(sigNode);
assert.ok(v.checkSignature(assinado), 'assinatura válida');
assert.ok(assinado.includes(`URI="#${id}"`));
console.log('ok  DPS assinada (RSA-SHA256, referência #' + id.slice(0, 12) + '…) e conferida');

const ev = assinar(montarCancelamento({ ambiente: 'restrita', chave: '51062242211222333000181000000000000126121950521993', cnpj: CNPJ, cMotivo: '1', motivo: 'Erro no valor da nota emitida', agora: ag }).xml, c);
{ const d = new DOMParser().parseFromString(ev, 'text/xml'); const sn = d.getElementsByTagNameNS('http://www.w3.org/2000/09/xmldsig#', 'Signature')[0];
  const ve = new SignedXml({ publicCert: c.certPem }); ve.loadSignature(sn);
  assert.ok(ve.checkSignature(ev), 'assinatura do evento válida');
  assert.ok(ev.includes('REC-xml-c14n-20010315') && !ev.includes('xml-exc-c14n'), 'evento com C14N inclusiva');
  assert.ok(/<\/infPedReg><Signature/.test(ev), 'Signature logo depois de infPedReg'); }
// Chave da NT 009: o código aleatório tem letras, que precisam chegar inteiras ao pedido de cancelamento
const CHAVE9 = '51062242211222333000181000000000000126120090' + '0AB7X9';
const ev9 = assinar(montarCancelamento({ ambiente: 'restrita', leiaute: 'nt009', chave: CHAVE9, cnpj: CNPJ, cMotivo: '1', motivo: 'Erro no valor da nota emitida', agora: ag }).xml, c);
assert.strictEqual(CHAVE9.length, 50);
assert.ok(ev9.includes('versao="1.02"') && ev9.includes(`Id="PRE${CHAVE9}101101"`) && ev9.includes(`<chNFSe>${CHAVE9}</chNFSe>`), 'cancelamento 1.02 com chave alfanumérica');
console.log('ok  evento de cancelamento assinado (C14N inclusiva) e conferido');

// 4b) Nota para cliente: tomador com CPF, sem endereço, ISS retido, prestador ME/EPP optante
const cli = assinar(montarDps({
  ambiente: 'restrita', leiaute: 'nt009', agora: ag, competencia: '2026-12', serie: '900', nDPS: 2,
  prest: { cnpj: CNPJ, cMun: '5106224', opSimpNac: '3', pTotTribSN: 6 },
  toma: { cpf: '52998224725', nome: 'JOAO DA SILVA', email: 'joao@exemplo.com' },
  serv: { cTribNac: '010701', cNBS: '115011000', descricao: 'Licença e suporte do sistema. Competência 12/2026.' }, valor: 1450.5, tpRetISSQN: '2',
  pisCofins: { cst: '01', tpRet: '2' }
}).xml, c);
assert.ok(cli.includes('<toma><CPF>52998224725</CPF><xNome>JOAO DA SILVA</xNome><email>'), 'tomador com CPF');
assert.ok(!/<toma>[\s\S]*<end>/.test(cli.split('</toma>')[0]), 'sem endereço incompleto');
assert.ok(cli.includes('<tpRetISSQN>2</tpRetISSQN>') && cli.includes('<pTotTribSN>6.00</pTotTribSN>') && cli.includes('<regApTribSN>1</regApTribSN>'));
assert.ok(cli.includes('<vServ>1450.50</vServ>'));
assert.ok(cli.includes('</tribMun><tribFed><piscofins><CST>01</CST><tpRetPisCofins>2</tpRetPisCofins></piscofins></tribFed><totTrib>'), 'PIS/COFINS fora do padrão vai em tribFed');
assert.ok(!assinado.includes('<tribFed>'), 'PIS/COFINS no padrão (00 e 0) não manda tribFed');
// endereço incompleto (sem bairro) não vai
const semBairro = montarDps({ ambiente: 'restrita', agora: ag, competencia: '2026-12', serie: '900', nDPS: 3, prest: { cnpj: CNPJ, cMun: '5106224', opSimpNac: '1' },
  toma: { cnpj: '45723174000110', nome: 'CLIENTE', cMun: '5107909', cep: '78890000', xLgr: 'Rua A' }, serv: { cTribNac: '010701', descricao: 'Serviço' }, valor: 10 }).xml;
assert.ok(!semBairro.includes('<end>'));
console.log('ok  nota para cliente (CPF, ISS retido, Simples ME/EPP)');

// 5) XSD oficiais (opcional): XSD_NFSE = esquemas v1.01 (nt004), XSD_NFSE_NT009 = esquemas v1.02 (NT 009)
const dir = process.env.XSD_NFSE, dir9 = process.env.XSD_NFSE_NT009;
if (dir || dir9) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nfse-'));
  const casos = [];
  const add = (d, nome, xmlStr, xsd) => { if (!d) return; const f = path.join(tmp, nome); fs.writeFileSync(f, xmlStr); casos.push(d, f, xsd); };
  const sn4 = assinar(montarDps({ ambiente: 'producao', leiaute: 'nt004', agora: ag, competencia: '2026-12', serie: '1', nDPS: 1, prest: { cnpj: CNPJ, cMun: '5106224', opSimpNac: '3', pTotTribSN: 6 },
    toma: { cnpj: '24961335000134', nome: 'ARGO SISTEMAS LTDA', cMun: '4305108', cep: '95012320', xLgr: 'DOMINGOS OLIVA DOS SANTOS', nro: '90', xBairro: 'SANVITTO' }, serv: { cTribNac: '080201', cNBS: '122051900', descricao: 'Nota Competência 12/2026' }, valor: 20000 }).xml, c);
  add(dir, 'sn4.xml', sn4, 'DPS_v1.01.xsd');
  add(dir, 'dps.xml', assinado, 'DPS_v1.01.xsd'); add(dir, 'ev.xml', ev, 'pedRegEvento_v1.01.xsd');
  add(dir9, 'dps9.xml', dps009, 'DPS_v1.02.xsd'); add(dir9, 'cli9.xml', cli, 'DPS_v1.02.xsd'); add(dir9, 'ev9.xml', ev9, 'pedRegEvento_v1.02.xsd');
  const py = `import sys\nfrom lxml import etree\na=sys.argv[1:]\nfor i in range(0,len(a),3):\n  d,x,s=a[i],a[i+1],a[i+2]\n  sc=etree.XMLSchema(etree.parse(d+'/'+s)); doc=etree.parse(x)\n  if not sc.validate(doc): print(x, s, sc.error_log); sys.exit(1)\nprint('xsd ok')`;
  fs.writeFileSync(path.join(tmp, 'v.py'), py);
  execFileSync('python3', ['-I', path.join(tmp, 'v.py'), ...casos], { stdio: 'inherit' });
  console.log('ok  DPS e evento válidos nos XSD' + (dir ? ' v1.01' : '') + (dir9 ? ' v1.02 (NT 009)' : ''));
} else console.log('--  XSD não conferido (defina XSD_NFSE com a pasta dos esquemas v1.01)');
// 6) Endereços e consulta da DPS
(async () => {
  const api = require('../nfse/api');
  assert.strictEqual(api.baseDe('producao', 'nt009'), 'https://sefin.nfse.gov.br/v2');
  assert.strictEqual(api.baseDe('producao', 'nt004'), 'https://sefin.nfse.gov.br/SefinNacional');
  assert.strictEqual(api.baseDe('restrita', 'nt009'), 'https://sefin.producaorestrita.nfse.gov.br/SefinNacional');
  const st = async (curta, inteira) => { let n = 0; const r = await api.consultarDps('restrita', id, {}, 'nt009', async (a, m, rota) => { n++; return { status: rota.includes('DPS') ? inteira : curta }; }); return [r.status, n]; };
  assert.deepStrictEqual(await st(200, 400), [200, 1], 'achou pelos 42 números');
  assert.deepStrictEqual(await st(404, 400), [404, 2], 'não existe na Sefin atual');
  assert.deepStrictEqual(await st(400, 200), [200, 2], 'Sefin que só conhece o Id inteiro');
  assert.deepStrictEqual(await st(500, 404), [500, 1], 'erro da Sefin não vira "não existe"');
  assert.deepStrictEqual(await st(404, 500), [500, 2], 'dúvida na confirmação não vira "não existe"');
  console.log('ok  endereços por leiaute e consulta da DPS');
  console.log('\nTudo certo.');
})().catch(e => { console.error(e); process.exit(1); });
