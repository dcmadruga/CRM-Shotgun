// Testes da leitura do comprovante (functions/despesas/ler.js), sem chamar a API: o cliente é falso.
// Rode: npm run teste (na pasta functions)
'use strict';
const assert = require('node:assert/strict');
const { lerComprovante, limpar, cnpjOk } = require('../despesas/ler');

const falso = (resposta, guardar) => ({ beta: { messages: { create: async p => { if (guardar) guardar.p = p; return resposta; } } } });
const txt = j => ({ stop_reason: 'end_turn', model: 'claude-opus-5-5', content: [{ type: 'text', text: JSON.stringify(j) }] });
const base = { comprovante: true, cnpj: '11.222.333/0001-81', estabelecimento: ' Auto  Posto Exemplo Ltda ', fantasia: '', valor: 246.744, data: '2026-12-04', hora: '13:21',
  cidade: 'Rio Verde', uf: 'go', tipo: 'Combustível', chave: '5212 1211 2223 3300 0181 6500 1000 0045 1210 0000 0012', pagamento: 'Cartão de crédito', resumo: 'Gasolina comum', confianca: 'alta' };

(async () => {
  let n = 0; const t = async (nome, fn) => { await fn(); n++; console.log('ok -', nome); };

  await t('CNPJ válido e inválido', () => { assert.equal(cnpjOk('11222333000181'), true); assert.equal(cnpjOk('11222333000180'), false); assert.equal(cnpjOk('00000000000000'), false); });

  await t('limpa e valida os campos', () => {
    const r = limpar(base);
    assert.equal(r.cnpj, '11222333000181'); assert.equal(r.estabelecimento, 'Auto Posto Exemplo Ltda'); assert.equal(r.valor, 246.74);
    assert.equal(r.uf, 'GO'); assert.equal(r.chave.length, 44); assert.equal(r.tipo, 'Combustível');
  });

  await t('campos fora do formato voltam vazios', () => {
    const r = limpar({ ...base, cnpj: '123', data: '04/12/2026', hora: '1pm', chave: '123', tipo: 'Bebida', valor: -3, confianca: 'talvez' });
    assert.equal(r.cnpj, ''); assert.equal(r.data, ''); assert.equal(r.hora, ''); assert.equal(r.chave, ''); assert.equal(r.tipo, 'Outros'); assert.equal(r.valor, 0); assert.equal(r.confianca, 'baixa');
  });

  await t('monta o pedido com imagem, esquema e fallback', async () => {
    const g = {}; const r = await lerComprovante(falso(txt(base), g), { b64: 'AAAA', midia: 'image/jpeg' });
    assert.equal(r.valor, 246.74); assert.equal(r.modelo, 'claude-opus-5-5');
    assert.equal(g.p.model, 'claude-opus-5-5'); assert.equal(g.p.fallbacks, 'default'); assert.deepEqual(g.p.betas, ['server-side-fallback-2026-07-01']);
    assert.equal(g.p.output_config.format.type, 'json_schema'); assert.equal(g.p.messages[0].content[0].type, 'image');
  });

  await t('PDF vai como documento', async () => {
    const g = {}; await lerComprovante(falso(txt(base), g), { b64: 'AAAA', midia: 'application/pdf' });
    assert.equal(g.p.messages[0].content[0].type, 'document');
  });

  await t('recusa e formato inválido viram erro', async () => {
    await assert.rejects(lerComprovante(falso({ stop_reason: 'refusal', content: [] }), { b64: 'A', midia: 'image/png' }), /recusa/);
    await assert.rejects(lerComprovante(falso(txt(base)), { b64: 'A', midia: 'text/html' }), /formato/);
    await assert.rejects(lerComprovante(falso({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'oi' }] }), { b64: 'A', midia: 'image/png' }), /resposta/);
  });

  console.log(`\n${n} testes passaram`);
})().catch(e => { console.error(e); process.exit(1); });
