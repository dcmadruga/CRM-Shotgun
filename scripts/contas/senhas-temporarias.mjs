// Robô que aplica as senhas temporárias que um administrador definiu na tela de Usuários (botão "Definir senha temporária").
// O app grava o pedido em senhasTemp/{uid} ({ senha, email, por, porUid, em }) e marca usuarios/{uid}.trocarSenha = true;
// trocar a senha de outra pessoa exige a chave de administrador, que fica no segredo FIREBASE_SERVICE_ACCOUNT do GitHub Actions.
// Aqui a senha é aplicada no Firebase Authentication e o pedido é apagado (a senha não fica guardada no Firestore).
// Sem o segredo, ou com CONTAS_TESTE=true, só lista os pedidos, sem aplicar nada.
import { createSign } from 'node:crypto';
import { firestore } from '../radar/firestore.mjs';

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const teste = process.env.CONTAS_TESTE === 'true';

const db = firestore();
if (!db) { log('Sem o segredo FIREBASE_SERVICE_ACCOUNT: nada a fazer.'); process.exit(0); }

const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
const projeto = process.env.FIREBASE_PROJECT || sa.project_id;

async function tokenAuth() {
  const agora = Math.floor(Date.now() / 1000);
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const corpo = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/cloud-platform', aud: 'https://oauth2.googleapis.com/token', iat: agora, exp: agora + 3600 });
  const ass = createSign('RSA-SHA256').update(corpo).sign(sa.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${corpo}.${ass}` });
  const j = await r.json();
  if (!j.access_token) throw new Error('A chave de serviço foi recusada (' + (j.error_description || j.error || r.status) + ')');
  return j.access_token;
}

const pedidos = await db.lista('senhasTemp');
if (!pedidos.length) { log('Nenhuma senha temporária para aplicar.'); process.exit(0); }
log(`${pedidos.length} senha(s) temporária(s) pedida(s): ${pedidos.map(p => p.email || p.id).join(', ')}`);
if (teste) { log('Modo de teste: nada foi aplicado.'); process.exit(0); }

// Só pedidos feitos por um ADM ativo (a regra do Firestore já exige; aqui confere de novo)
const ehAdm = u => !!u && u.ativo === true && (u.papel === 'adm' || (Array.isArray(u.papeis) && u.papeis.includes('adm')));
const token = await tokenAuth();
const feitos = [], apagar = [];
for (const p of pedidos) {
  const senha = String(p.senha || '');
  const quem = p.porUid ? await db.get(`usuarios/${p.porUid}`) : null;
  if (!ehAdm(quem)) { log(`Ignorado ${p.email || p.id}: pedido sem um ADM ativo.`); apagar.push(`senhasTemp/${p.id}`); continue; }
  if (senha.length < 6) { log(`Ignorado ${p.email || p.id}: senha com menos de 6 caracteres.`); apagar.push(`senhasTemp/${p.id}`); continue; }
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${projeto}/accounts:update`, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify({ localId: p.id, password: senha }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (/USER_NOT_FOUND/.test(j.error?.message || '')) { log(`Conta de ${p.email || p.id} não existe mais: pedido apagado.`); apagar.push(`senhasTemp/${p.id}`); continue; }
    log(`Não aplicou ${p.email || p.id}: ${r.status} ${j.error?.message || ''}. A chave precisa do papel "Administrador do Firebase Authentication".`); continue;
  }
  feitos.push(p); apagar.push(`senhasTemp/${p.id}`);
}
const em = new Date();
if (feitos.length) await db.gravar(feitos.map(p => ({ caminho: `usuarios/${p.id}`, dados: { trocarSenha: true, senhaTempAplicadaEm: em, senhaTempPor: p.por || '' }, mesclar: true })));
if (apagar.length) await db.apagar(apagar);
log(`${feitos.length} senha(s) temporária(s) aplicada(s): ${feitos.map(p => p.email || p.id).join(', ')}`);
if (apagar.length < pedidos.length) process.exit(1); // algum pedido ficou para a próxima rodada (erro ao aplicar)
