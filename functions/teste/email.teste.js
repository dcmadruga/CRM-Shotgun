// Testes do aviso de base liberada (functions/email/aviso.js), com banco e carteiro de mentira. Rode: npm run teste (na pasta functions)
'use strict';
const assert = require('node:assert/strict');
const { avisarBase, montarEmail, lerConfig, linkDoCard } = require('../email/aviso');
const FieldValue = { serverTimestamp: () => 'agora' };
function banco(extra) {
  const D = { 'tasks/t1': { apelido: 'Posto Sul', cidade: 'Cuiabá', uf: 'MT', cnpj: '11.222.333/0001-81', propostaId: 'p1', mods: { impl: { dados: { linkBase: 'https://base.com/x', baseLiberada: 'Sim' } } } },
    'propostas/p1': { owner: 'v', cnpj: '11222333000181' }, 'usuarios/v': { nome: 'Vera Lima', email: 'v@x.com', ativo: true, revenda: 'r' },
    'usuarios/g1': { nome: 'Gil', email: 'g1@x.com', ativo: true }, 'usuarios/g2': { nome: 'Gui', email: 'g2@x.com', ativo: false }, 'revendas/r': { gerentes: ['g1', 'g2'] }, ...extra };
  const snap = k => ({ exists: !!D[k], data: () => D[k] }), sino = [];
  return { D, sino, db: { doc: k => ({ k, get: async () => snap(k) }), collection: () => ({ add: async x => { sino.push(x); } }),
    runTransaction: async f => f({ get: async r => snap(r.k), update: (r, u) => { D[r.k] = { ...D[r.k], ...u }; } }) } };
}
const roda = async (extra, o = {}) => { const b = banco(extra), cartas = []; const r = await avisarBase({ db: b.db, FieldValue, enviar: async m => { if (o.falha === m.to) throw new Error('x'); cartas.push(m); }, uid: 'u', eu: { nome: 'Ana' }, dados: { id: 't1', link: 'https://base.com/x' }, agora: 1e12, ...o.arg }); return { ...b, r, cartas }; };
let n = 0; const t = async (nome, fn) => { await fn(); n++; console.log('ok -', nome); };
(async () => {
  await t('vendedor e gerente ativo recebem sino e e-mail', async () => { const x = await roda(); assert.deepEqual(x.cartas.map(c => c.to), ['v@x.com', 'g1@x.com']); assert.deepEqual(x.sino.map(s => s.para), ['v', 'g1']); assert.equal(x.r.email, 'ok'); assert.match(x.cartas[0].html, /https:\/\/base\.com\/x/); assert.equal(x.D['tasks/t1'].baseAviso.link, 'https://base.com/x'); });
  await t('clique repetido não avisa de novo; depois do prazo, sim', async () => { const a = { baseAviso: { em: 1e12 - 5000, link: 'https://base.com/x' } }, base = banco().D['tasks/t1']; let x = await roda({ 'tasks/t1': { ...base, ...a } }); assert.equal(x.r.repetido, true); assert.equal(x.sino.length + x.cartas.length, 0); x = await roda({ 'tasks/t1': { ...base, baseAviso: { em: 1e12 - 90000, link: 'https://base.com/x' } } }); assert.equal(x.sino.length, 2); });
  await t('vendedor que também é gerente recebe um só', async () => { const x = await roda({ 'revendas/r': { gerentes: ['v'] } }); assert.equal(x.cartas.length, 1); assert.equal(x.sino.length, 1); });
  await t('revenda antiga, com um gerente só', async () => { const x = await roda({ 'revendas/r': { gerente: 'g1' } }); assert.equal(x.cartas.length, 2); });
  await t('sem e-mail configurado: só o sino', async () => { const x = await roda({}, { arg: { enviar: null } }); assert.equal(x.sino.length, 2); assert.equal(x.r.email, 'sem-config'); });
  await t('um e-mail falha, o outro sai', async () => { const x = await roda({}, { falha: 'v@x.com' }); assert.equal(x.r.email, 'parcial'); assert.deepEqual(x.r.avisados.map(a => a.email), [false, true]); });
  await t('cadastro direto, sem proposta', async () => { const x = await roda({ 'propostas/p1': undefined }); assert.equal(x.r.motivo, 'sem-proposta'); assert.equal(x.sino.length, 0); });
  await t('proposta indicada pelo app só vale com o mesmo CNPJ', async () => { const base = { ...banco().D['tasks/t1'], propostaId: '' }; const arg = { dados: { id: 't1', proposta: 'p1' } }; assert.equal((await roda({ 'tasks/t1': base }, { arg })).cartas.length, 2); assert.equal((await roda({ 'tasks/t1': { ...base, cnpj: '1' } }, { arg })).cartas.length, 0); });
  await t('link que não está no card é ignorado', async () => { assert.equal(linkDoCard(banco().D['tasks/t1'], 'https://golpe.com'), ''); });
  await t('e-mail escapa HTML, recusa javascript: e não quebra o assunto', async () => { const m = montarEmail({ para: 'A', cliente: '<b>X</b>\nBcc: z', link: 'javascript:alert(1)', por: 'P', quando: new Date() }); assert.ok(!/<b>X|javascript:/.test(m.html)); assert.ok(!/\n/.test(m.assunto)); });
  await t('configuração: Gmail sem espaços, porta, e senha não migra de servidor', async () => {
    const c = lerConfig({ user: 'a@gmail.com', senha: 'abcd efgh ijkl mnop' }).cfg; assert.equal(c.senha, 'abcdefghijklmnop'); assert.equal(c.port, 465);
    assert.equal(lerConfig({ user: 'a@gmail.com' }, c).cfg.senha, c.senha); assert.match(lerConfig({ user: 'a@gmail.com', host: 'smtp.outro.com' }, c).falta, /senha/); assert.match(lerConfig({ user: 'a@gmail.com', senha: 'x', port: 25 }).falta, /porta/); assert.match(lerConfig({ user: 'a' }).falta, /e-mail/); });
  console.log(`\n${n} testes do aviso de base passaram.`);
})().catch(e => { console.error(e); process.exit(1); });
