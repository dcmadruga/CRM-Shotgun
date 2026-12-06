// Chamadas à API do Sistema Nacional NFS-e (Sefin Nacional), autenticadas por mTLS com o certificado A1 da revenda.
// Produção Restrita (testes, sem valor fiscal) e Produção usam as mesmas rotas, em endereços diferentes.
'use strict';
const https = require('https');

const BASE = {
  restrita: 'https://sefin.producaorestrita.nfse.gov.br/SefinNacional',
  producao: 'https://sefin.nfse.gov.br/SefinNacional'
};

function chamar(ambiente, metodo, rota, corpo, { keyPem, certPem, cadeiaPem }) {
  const base = BASE[ambiente]; if (!base) throw new Error('Ambiente desconhecido: ' + ambiente);
  const url = new URL(base + rota);
  const dados = corpo ? Buffer.from(JSON.stringify(corpo), 'utf8') : null;
  return new Promise((resolve, reject) => {
    const req = https.request({
      method: metodo, hostname: url.hostname, path: url.pathname + url.search,
      key: keyPem, cert: [certPem, ...(cadeiaPem || [])].join('\n'),
      headers: { Accept: 'application/json', ...(dados ? { 'Content-Type': 'application/json', 'Content-Length': dados.length } : {}) },
      timeout: 45000
    }, res => {
      const partes = []; res.on('data', c => partes.push(c));
      res.on('end', () => {
        const txt = Buffer.concat(partes).toString('utf8'); let json = null;
        try { json = txt ? JSON.parse(txt) : null; } catch (e) { /* resposta não-JSON */ }
        resolve({ status: res.statusCode, json, txt: txt.slice(0, 4000) });
      });
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error('A API do Emissor Nacional não respondeu a tempo.'), { codigo: 'timeout' })));
    req.on('error', e => reject(Object.assign(e, { codigo: e.codigo || 'rede' })));
    if (dados) req.write(dados);
    req.end();
  });
}

// Lista de erros da resposta, em qualquer um dos formatos que a API usa ({erros:[...]}, {erro:[...]}, {erro:{...}})
function errosDe(r) {
  const j = r && r.json; if (!j) return r && r.txt ? [{ codigo: String(r.status), descricao: r.txt.slice(0, 500) }] : [];
  let l = j.erros || j.erro || j.Erros || [];
  if (!Array.isArray(l)) l = [l];
  return l.filter(Boolean).map(e => ({ codigo: String(e.Codigo || e.codigo || ''), descricao: String(e.Descricao || e.descricao || e.mensagem || ''), complemento: String(e.Complemento || e.complemento || '') }));
}

const enviarDps = (amb, dpsXmlGZipB64, cert) => chamar(amb, 'POST', '/nfse', { dpsXmlGZipB64 }, cert);
const consultarDps = (amb, idDps, cert) => chamar(amb, 'GET', '/dps/' + encodeURIComponent(idDps), null, cert);
const consultarNfse = (amb, chave, cert) => chamar(amb, 'GET', '/nfse/' + encodeURIComponent(chave), null, cert);
const registrarEvento = (amb, chave, pedidoRegistroEventoXmlGZipB64, cert) => chamar(amb, 'POST', '/nfse/' + encodeURIComponent(chave) + '/eventos', { pedidoRegistroEventoXmlGZipB64 }, cert);

module.exports = { BASE, chamar, errosDe, enviarDps, consultarDps, consultarNfse, registrarEvento };
