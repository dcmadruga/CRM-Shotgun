// Radar: postos recém-autorizados na ANP (anp/novos.json, montado todo dia pelo robô da base da ANP com a data da
// autorização "at" ou o dia em que o CNPJ apareceu na base "v"). É a confirmação de que o posto vai abrir: chega mais
// tarde que a licença ambiental, mas é 100% confiável e vale para todos os Estados do Radar.
import { readFile } from 'node:fs/promises';
import { carregarANP } from './anp.mjs';

export const info = { id: 'anp-novos', nome: 'ANP: postos recém-autorizados', url: 'https://revendedoresapi.anp.gov.br/v1/combustivel', tipo: 'cadastro' };

export const paraUF = uf => ({ info: { ...info, id: 'anp-novos-' + uf.toLowerCase(), uf, nome: `ANP: postos recém-autorizados (${uf})` }, coletar: (de, ate, log, ctx) => coletar(uf, de, ate, log, ctx) });

async function coletar(uf, de, ate, log, ctx = {}) {
  const j = JSON.parse(await readFile(new URL('../../../anp/novos.json', import.meta.url), 'utf8'));
  const A = await carregarANP(uf), registros = [];
  for (const p of (j.postos || []).filter(x => x.uf === uf)) {
    const data = p.at || p.v; if (!data || data < de) continue;
    const full = A.cnpj(p.c) || {}, m = ctx.mun && p.m ? ctx.mun.achar(`${p.m} ${uf}`) : null;
    registros.push({
      id: `${p.c}-${data}`, data, url: info.url, local: 'Base de postos revendedores da ANP',
      razao: p.r || full.r || '', cnpj: p.c, municipio: m ? m.nome : (p.m || ''), ibge: m ? m.ibge : '',
      endereco: [full.e, full.ba, full.cep ? 'CEP ' + full.cep : ''].filter(Boolean).join(' · '),
      ...(p.la && p.lo ? { coord: [p.la, p.lo] } : {}),
      evento: 'autorizado_anp', situacao: 'autorizado_anp', categoria: 'novo', confianca: 'confirmado', tipoDoc: 'anp', orgao: 'ANP', esfera: 'federal',
      trecho: `Posto autorizado pela ANP em ${data.split('-').reverse().join('/')}${p.b ? ' · bandeira ' + p.b : ''}${full.a ? ' · autorização ' + full.a : ''}.`
    });
  }
  log(`ANP (${uf}): ${registros.length} postos autorizados desde ${de}`);
  return { consultas: 1, docs: [], registros };
}
