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

// Lista de erros da resposta. A API usa vários formatos ({erros:[...]}, {erro:[...]}, {erro:{...}}, lista solta,
// ProblemDetails {title, detail, errors}); procura em qualquer nível e, se não achar nada, devolve o status HTTP e o corpo.
function errosDe(r) {
  const j = r && r.json, achados = [];
  const visitar = (v, prof) => {
    if (!v || typeof v !== 'object' || prof > 5 || achados.length >= 10) return;
    if (Array.isArray(v)) { v.forEach(x => visitar(x, prof + 1)); return; }
    const cod = v.Codigo ?? v.codigo ?? v.code, desc = v.Descricao ?? v.descricao ?? v.mensagem ?? v.Mensagem ?? v.message;
    if (cod != null || desc != null) {
      achados.push({ codigo: String(cod ?? ''), descricao: String(desc ?? '').slice(0, 500), complemento: String(v.Complemento ?? v.complemento ?? '').slice(0, 500) });
      return;
    }
    Object.values(v).forEach(x => visitar(x, prof + 1));
  };
  visitar(j, 0);
  if (!achados.length && j && (j.title || j.detail)) {
    const extra = j.errors && typeof j.errors === 'object' ? Object.entries(j.errors).map(([k, v]) => k + ': ' + [].concat(v).join(' ')).join(' · ') : '';
    achados.push({ codigo: String(j.status || r.status || ''), descricao: String(j.title || j.detail).slice(0, 500), complemento: [j.title ? j.detail : '', extra].filter(Boolean).join(' · ').slice(0, 500) });
  }
  if (!achados.length && r) achados.push({ codigo: 'HTTP ' + r.status, descricao: r.txt ? r.txt.slice(0, 500) : 'O Emissor Nacional respondeu sem corpo.', complemento: '' });
  return achados;
}

const enviarDps = (amb, dpsXmlGZipB64, cert) => chamar(amb, 'POST', '/nfse', { dpsXmlGZipB64 }, cert);
const consultarDps = (amb, idDps, cert) => chamar(amb, 'GET', '/dps/' + encodeURIComponent(idDps), null, cert);
const consultarNfse = (amb, chave, cert) => chamar(amb, 'GET', '/nfse/' + encodeURIComponent(chave), null, cert);
const registrarEvento = (amb, chave, pedidoRegistroEventoXmlGZipB64, cert) => chamar(amb, 'POST', '/nfse/' + encodeURIComponent(chave) + '/eventos', { pedidoRegistroEventoXmlGZipB64 }, cert);

module.exports = { BASE, chamar, errosDe, enviarDps, consultarDps, consultarNfse, registrarEvento };
