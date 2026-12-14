// Testes das regras do "Entrar como" (functions/como/regras.js). Rode: npm run teste (na pasta functions)
'use strict';
const assert = require('node:assert/strict');
const { podeEntrar, podeVoltar, podeSenhaTemp, papelTxt, VOLTA_HORAS } = require('../como/regras');

const adm = { ativo: true, papel: 'adm' }, vend = { ativo: true, papel: 'vendedor' };
let n = 0; const t = (nome, fn) => { fn(); n++; console.log('ok -', nome); };

t('ADM entra como vendedor ativo', () => assert.equal(podeEntrar({ token: {}, uid: 'a', eu: adm, alvoId: 'j', alvo: vend }), ''));
t('sem login não entra', () => assert.match(podeEntrar({ uid: '', eu: adm, alvoId: 'j', alvo: vend }), /Entre/));
t('quem não é ADM não entra', () => assert.match(podeEntrar({ token: {}, uid: 'v', eu: vend, alvoId: 'j', alvo: vend }), /Só o administrador/));
t('ADM inativo não entra', () => assert.match(podeEntrar({ token: {}, uid: 'a', eu: { ...adm, ativo: false }, alvoId: 'j', alvo: vend }), /Só o administrador/));
t('não encadeia: já vendo como outro', () => assert.match(podeEntrar({ token: { comoAdm: 'a' }, uid: 'j', eu: adm, alvoId: 'k', alvo: vend }), /já está vendo/));
t('não entra como outro ADM', () => assert.match(podeEntrar({ token: {}, uid: 'a', eu: adm, alvoId: 'b', alvo: { ativo: true, papeis: ['vendedor', 'adm'] } }), /outro administrador/));
t('não entra como bloqueado ou excluído', () => {
  assert.match(podeEntrar({ token: {}, uid: 'a', eu: adm, alvoId: 'j', alvo: { ...vend, ativo: false } }), /bloqueado/);
  assert.match(podeEntrar({ token: {}, uid: 'a', eu: adm, alvoId: 'j', alvo: { ...vend, excluido: true } }), /excluído/);
});
t('id inválido e a si mesmo', () => {
  assert.match(podeEntrar({ token: {}, uid: 'a', eu: adm, alvoId: 'x/y', alvo: vend }), /não informado/);
  assert.match(podeEntrar({ token: {}, uid: 'a', eu: adm, alvoId: 'a', alvo: vend }), /é você/);
});
t('volta para o ADM dentro do prazo', () => assert.equal(podeVoltar({ token: { comoAdm: 'a', comoEm: 1000 }, adm, agoraSeg: 1000 + 3600 }), ''));
t('não volta sem a marca do Entrar como', () => assert.match(podeVoltar({ token: {}, adm, agoraSeg: 1 }), /não foi aberta/));
t('não volta depois do prazo', () => assert.match(podeVoltar({ token: { comoAdm: 'a', comoEm: 1000 }, adm, agoraSeg: 1000 + VOLTA_HORAS * 3600 + 1 }), /expirou/));
t('não volta se o ADM perdeu o acesso', () => assert.match(podeVoltar({ token: { comoAdm: 'a', comoEm: 1000 }, adm: { ...adm, papel: 'vendedor' }, agoraSeg: 1001 }), /não tem mais acesso/));
t('texto do perfil', () => { assert.equal(papelTxt({ papeis: ['vendedor', 'task'] }), 'Vendedor, TASK'); assert.equal(papelTxt({}), 'Vendedor'); });
const st = o => podeSenhaTemp({ token: {}, uid: 'a', eu: adm, alvoId: 'j', alvo: vend, senha: 'abc123', ...o });
t('ADM define senha temporária', () => assert.equal(st({}), ''));
t('senha temporária: só ADM ativo', () => { assert.match(st({ eu: vend }), /Só o administrador/); assert.match(st({ eu: { ...adm, ativo: false } }), /Só o administrador/); });
t('senha temporária: não na sessão "vendo como"', () => assert.match(st({ token: { comoAdm: 'a' } }), /Volte para o ADM/));
t('senha temporária: não para si mesmo nem excluído', () => { assert.match(st({ alvoId: 'a' }), /Esqueci/); assert.match(st({ alvo: { ...vend, excluido: true } }), /excluído/); assert.match(st({ alvo: null }), /não encontrado/); });
t('senha temporária: tamanho', () => { assert.match(st({ senha: '12345' }), /6 caracteres/); assert.match(st({ senha: 'x'.repeat(129) }), /128/); assert.match(st({ senha: 7 }), /6 caracteres/); });
console.log(`\n${n} testes do Entrar como passaram.`);
