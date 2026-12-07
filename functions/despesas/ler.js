// Leitura do comprovante de uma despesa (foto ou PDF) com o Claude.
// Devolve os campos que o app preenche sozinho: CNPJ, estabelecimento, valor, data, cidade, tipo e a chave da NFC-e.
// O app confere tudo na tela antes de gravar; nada aqui grava no banco.
'use strict';
const Anthropic = require('@anthropic-ai/sdk');

const MODELO = 'claude-opus-5-5';
const TIPOS = ['Combustível', 'Alimentação', 'Hospedagem', 'Pedágio', 'Estacionamento', 'Transporte', 'Material', 'Outros'];
const MIDIAS = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

const ESQUEMA = {
  type: 'object',
  properties: {
    comprovante: { type: 'boolean', description: 'true se a imagem é um comprovante de despesa (cupom, nota, recibo, fatura)' },
    cnpj: { type: 'string', description: 'CNPJ do estabelecimento emitente, só dígitos (14). Vazio se não aparece' },
    estabelecimento: { type: 'string', description: 'Razão social do emitente, como impressa' },
    fantasia: { type: 'string', description: 'Nome fantasia, se diferente da razão social. Vazio se não houver' },
    valor: { type: 'number', description: 'Valor total pago, em reais. 0 se não der para ler' },
    data: { type: 'string', description: 'Data da emissão no formato AAAA-MM-DD. Vazio se não der para ler' },
    hora: { type: 'string', description: 'Hora da emissão no formato HH:MM. Vazio se não aparece' },
    cidade: { type: 'string', description: 'Cidade do estabelecimento' },
    uf: { type: 'string', description: 'Sigla do estado do estabelecimento (2 letras)' },
    tipo: { type: 'string', enum: TIPOS, description: 'Tipo da despesa pelo que foi comprado' },
    chave: { type: 'string', description: 'Chave de acesso da NFC-e ou NF-e (44 dígitos, só números). Vazio se não aparece' },
    pagamento: { type: 'string', description: 'Forma de pagamento impressa (ex.: Cartão de crédito, Dinheiro, PIX). Vazio se não aparece' },
    resumo: { type: 'string', description: 'Resumo curto do que foi comprado (até 80 caracteres), ex.: "Gasolina comum 38,5 L"' },
    confianca: { type: 'string', enum: ['alta', 'media', 'baixa'], description: 'Quanto a leitura é confiável (foto nítida e campos legíveis = alta)' }
  },
  required: ['comprovante', 'cnpj', 'estabelecimento', 'fantasia', 'valor', 'data', 'hora', 'cidade', 'uf', 'tipo', 'chave', 'pagamento', 'resumo', 'confianca'],
  additionalProperties: false
};

const SISTEMA = 'Você lê comprovantes de despesas de viagem de vendedores e técnicos no Brasil (cupom fiscal, DANFE NFC-e, nota fiscal, recibo, ' +
  'comprovante de pedágio, fatura de hotel). Extraia só o que está escrito no comprovante; não invente. Campo que não aparece ou não dá para ler fica vazio ' +
  '(ou 0 no valor). O valor é o total pago, não o subtotal nem o troco. Datas brasileiras vêm como DD/MM/AAAA: converta para AAAA-MM-DD. ' +
  'Combustível de posto (gasolina, etanol, diesel, GNV) é Combustível; refeição, lanche e bebida são Alimentação; hotel e pousada são Hospedagem; ' +
  'Uber, táxi, ônibus e passagem são Transporte; peças, cabos e material de instalação são Material.';

const dig = v => String(v ?? '').replace(/\D/g, '');
function cnpjOk(c) {
  c = dig(c); if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const dv = n => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += +c[i] * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return dv(12) === +c[12] && dv(13) === +c[13];
}

// Limpa a resposta: campos fora do formato voltam vazios (o app só preenche o que veio certo)
function limpar(j) {
  const s = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const cnpj = dig(j.cnpj), chave = dig(j.chave), uf = s(j.uf, 2).toUpperCase();
  const valor = Math.round((Number(j.valor) || 0) * 100) / 100;
  return {
    comprovante: j.comprovante !== false,
    cnpj: cnpjOk(cnpj) ? cnpj : '',
    estabelecimento: s(j.estabelecimento, 120), fantasia: s(j.fantasia, 120),
    valor: valor > 0 && valor < 1e6 ? valor : 0,
    data: /^\d{4}-\d{2}-\d{2}$/.test(String(j.data || '')) ? j.data : '',
    hora: /^\d{2}:\d{2}$/.test(String(j.hora || '')) ? j.hora : '',
    cidade: s(j.cidade, 60), uf: /^[A-Z]{2}$/.test(uf) ? uf : '',
    tipo: TIPOS.includes(j.tipo) ? j.tipo : 'Outros',
    chave: chave.length === 44 ? chave : '',
    pagamento: s(j.pagamento, 40), resumo: s(j.resumo, 80),
    confianca: ['alta', 'media', 'baixa'].includes(j.confianca) ? j.confianca : 'baixa'
  };
}

// cliente: instância do SDK (os testes passam um falso)
async function lerComprovante(cliente, { b64, midia }) {
  if (!MIDIAS.includes(midia)) throw new Error('formato');
  const bloco = midia === 'application/pdf'
    ? { type: 'document', source: { type: 'base64', media_type: midia, data: b64 } }
    : { type: 'image', source: { type: 'base64', media_type: midia, data: b64 } };
  const r = await cliente.beta.messages.create({
    model: MODELO,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: ESQUEMA } },
    system: SISTEMA,
    messages: [{ role: 'user', content: [bloco, { type: 'text', text: 'Leia este comprovante e preencha os campos.' }] }]
  });
  if (r.stop_reason === 'refusal') throw new Error('recusa');
  const txt = (r.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  let j; try { j = JSON.parse(txt); } catch (e) { throw new Error('resposta'); }
  return { ...limpar(j), modelo: r.model || MODELO };
}

module.exports = { lerComprovante, limpar, cnpjOk, ESQUEMA, TIPOS, MIDIAS, Anthropic };
