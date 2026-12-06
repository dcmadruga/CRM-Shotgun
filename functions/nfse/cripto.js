// Cifra do certificado A1 das revendas (AES-256-GCM).
// A chave mestra fica no Secret Manager (segredo NFSE_CHAVE_MESTRA: 32 bytes em base64). O banco guarda só o texto cifrado:
// sem a chave, o arquivo .pfx e a senha não podem ser lidos, nem por quem tiver acesso ao Firestore.
'use strict';
const crypto = require('crypto');

function chave(b64) {
  const k = Buffer.from(String(b64 || '').trim(), 'base64');
  if (k.length !== 32) throw new Error('NFSE_CHAVE_MESTRA precisa ter 32 bytes em base64 (veja docs/nfse.md).');
  return k;
}

function cifrar(obj, chaveB64) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', chave(chaveB64), iv);
  const dados = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return { v: 1, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), dados: dados.toString('base64') };
}

function decifrar(env, chaveB64) {
  if (!env || env.v !== 1) throw new Error('Certificado guardado em formato desconhecido.');
  const d = crypto.createDecipheriv('aes-256-gcm', chave(chaveB64), Buffer.from(env.iv, 'base64'));
  d.setAuthTag(Buffer.from(env.tag, 'base64'));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(env.dados, 'base64')), d.final()]).toString('utf8'));
}

module.exports = { cifrar, decifrar };
