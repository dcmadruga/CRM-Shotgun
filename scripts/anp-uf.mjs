// Índice por Estado da base ANP: anp/uf/UF.json, uma linha por posto:
//   [cnpj, razão social, município, bandeira, latitude, longitude, tancagem em m³, bicos]
// As 4 primeiras posições são a Pesquisa na ANP (anp.js) e a Telemetria ANP; as 4 últimas desenham o mapa do Roteiro (roteiro.js).
// Latitude/longitude ficam null quando a ANP não tem coordenada; tancagem 0 quando falta ou parece errada (acima de 1.000 m³).
// Chamado por scripts/anp-postos.mjs. Rodando sozinho (node scripts/anp-uf.mjs) regrava o índice a partir de anp/postos/*.json.
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ANP = new URL('../anp/', import.meta.url);
const TANC_MAX = 1000; // acima disso a ANP registrou em litros ou errado (mesma regra de anp.js)
const coord = v => typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1e5) / 1e5 : null;

export function linhaUf(cnpj, o) {
  const ps = o.p || [];
  const tanc = Math.round(ps.reduce((s, [, t, , un]) => s + (Number(t) || 0) / (un && /^l/i.test(un) ? 1000 : 1), 0));
  const bicos = ps.reduce((s, p) => s + (Number(p[2]) || 0), 0);
  return [cnpj, o.r || '', o.m || '', o.b || '', coord(o.la), coord(o.lo), tanc > 0 && tanc <= TANC_MAX ? tanc : 0, bicos];
}

// postos: Map cnpj -> objeto compacto (o mesmo de anp/postos)
export async function gravarUf(postos) {
  const porUf = new Map();
  for (const [cnpj, o] of postos) {
    const uf = o.uf || 'XX';
    if (!porUf.has(uf)) porUf.set(uf, []);
    porUf.get(uf).push(linhaUf(cnpj, o));
  }
  await rm(new URL('uf/', ANP), { recursive: true, force: true });
  await mkdir(new URL('uf/', ANP), { recursive: true });
  for (const [uf, lista] of [...porUf].sort()) {
    lista.sort((a, b) => a[2].localeCompare(b[2]) || a[1].localeCompare(b[1]));
    await writeFile(new URL(`uf/${uf}.json`, ANP), '[\n' + lista.map(x => JSON.stringify(x)).join(',\n') + '\n]\n');
  }
  return porUf.size;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = new URL('postos/', ANP), todos = new Map();
  for (const f of (await readdir(dir)).filter(f => f.endsWith('.json'))) for (const [c, o] of Object.entries(JSON.parse(await readFile(new URL(f, dir), 'utf8')))) todos.set(c, o);
  console.log(`Índice por Estado: ${todos.size} postos em ${await gravarUf(todos)} arquivos.`);
}
