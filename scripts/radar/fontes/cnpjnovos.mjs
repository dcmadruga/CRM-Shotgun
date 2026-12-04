// Radar: CNPJs novos de posto de combustível (Receita Federal, anp/cnpj-novos.json, gerado uma vez por mês pelo robô
// scripts/cnpj-novos.mjs). CNPJ ativo, atividade principal 4731-8/00, aberto nos últimos 365 dias e que AINDA NÃO é posto
// autorizado na ANP = posto em implantação (o aviso mais cedo que existe para o Estado inteiro).
import { readFile } from 'node:fs/promises';
import { carregarANP } from './anp.mjs';

export const info = { id: 'cnpj-novos', nome: 'Receita Federal: CNPJs novos de posto', url: 'https://dados.gov.br/dados/conjuntos-dados/cadastro-nacional-da-pessoa-juridica---cnpj', tipo: 'cadastro' };

export const paraUF = uf => ({ info: { ...info, id: 'cnpj-novos-' + uf.toLowerCase(), uf, nome: `Receita Federal: CNPJs novos de posto (${uf})` }, coletar: (de, ate, log, ctx) => coletar(uf, de, ate, log, ctx) });

async function coletar(uf, de, ate, log, ctx = {}) {
  let j; try { j = JSON.parse(await readFile(new URL('../../../anp/cnpj-novos.json', import.meta.url), 'utf8')); }
  catch { log(`Receita (${uf}): a base de CNPJs novos ainda não foi gerada (robô "CNPJs novos de posto").`); return { consultas: 0, docs: [], registros: [] }; }
  const A = await carregarANP(uf), registros = [];
  let naANP = 0;
  for (const p of (j.postos || []).filter(x => x.uf === uf)) {
    if (A.cnpj(p.c)) { naANP++; continue; } // já é posto autorizado: não é implantação
    const m = ctx.mun && p.m ? ctx.mun.achar(`${p.m} ${uf}`) : null;
    registros.push({
      // id estável por CNPJ: o mesmo posto não vira documento novo a cada mês
      id: p.c, data: p.ini, url: `https://solucoes.receita.fazenda.gov.br/Servicos/cnpjreva/Cnpjreva_Solicitacao.asp?cnpj=${p.c}`, local: `Base de CNPJ da Receita Federal (${j.mes})`,
      razao: p.r || p.f || '', fantasia: p.f || '', cnpj: p.c, municipio: m ? m.nome : (p.m || ''), ibge: m ? m.ibge : '',
      endereco: [p.e, p.ba, p.cep ? 'CEP ' + p.cep : ''].filter(Boolean).join(' · '), telefone: p.tel || '', email: p.email || '',
      evento: 'cnpj_aberto', situacao: 'cnpj_aberto', categoria: 'novo', confianca: 'possivel', tipoDoc: 'cadastro', orgao: 'Receita Federal', esfera: 'federal',
      trecho: `CNPJ de posto de combustível (CNAE 4731-8/00) aberto em ${String(p.ini).split('-').reverse().join('/')} e ainda sem autorização da ANP${p.tel ? ' · telefone ' + p.tel : ''}${p.email ? ' · ' + p.email : ''}.`
    });
  }
  log(`Receita (${uf}): ${registros.length} CNPJs de posto sem autorização da ANP (${naANP} já autorizados), base ${j.mes}`);
  return { consultas: 1, docs: [], registros };
}
