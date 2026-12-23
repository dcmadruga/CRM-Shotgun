// Municípios de um Estado (IBGE) com o centro aproximado de cada um, para reconhecer a cidade no texto e
// pôr no mapa quem não tem coordenada exata. A lista fica no projeto (municipios-ibge.json: código, nome, latitude,
// longitude), porque o site do IBGE recusa alguns servidores do GitHub e sem os códigos o Querido Diário não funciona.
import { readFileSync } from 'node:fs';
const LISTA = JSON.parse(readFileSync(new URL('./municipios-ibge.json', import.meta.url), 'utf8'));
export const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const chaveMun = s => semAcento(s).replace(/[’'`´]/g, '').replace(/\bnossa\s+s(ra)?\.?\s/g, 'nossa senhora ').replace(/\bsto\.?\s/g, 'santo ').replace(/\bsta\.?\s/g, 'santa ').replace(/\bs\.\s?(?=jose|felix|pedro)/g, 'sao ').replace(/\bd\s?oeste\b/g, 'doeste').replace(/[^a-z0-9]+/g, ' ').trim();

export const UFS = { MT: { cod: 51, nome: 'mato grosso', min: 140 }, RS: { cod: 43, nome: 'rio grande do sul', min: 490 }, SC: { cod: 42, nome: 'santa catarina', min: 290 }, PR: { cod: 41, nome: 'parana', min: 390 }, SP: { cod: 35, nome: 'sao paulo', min: 640 },
  SE: { cod: 28, nome: 'sergipe', min: 70 }, PA: { cod: 15, nome: 'para', min: 138 }, TO: { cod: 17, nome: 'tocantins', min: 132 }, RO: { cod: 11, nome: 'rondonia', min: 49 }, GO: { cod: 52, nome: 'goias', min: 240 },
  MS: { cod: 50, nome: 'mato grosso do sul', min: 78 } };
export function municipiosUF(uf) {
  const U = UFS[uf]; if (!U) throw new Error('Estado não atendido: ' + uf);
  const sigla = uf.toLowerCase();
  const mun = (LISTA[uf] || []).map(([ibge, nome, lat, lng]) => ({ ibge, nome, chave: chaveMun(nome), centro: [lat, lng] }));
  if (mun.length < U.min) throw new Error(`municipios-ibge.json tem só ${mun.length} municípios de ${uf}`);
  // nomes mais longos primeiro: "Nova Mutum" antes de "Mutum", "São José do Rio Claro" antes de "Rio Claro"
  const ordenados = [...mun].sort((a, b) => b.chave.length - a.chave.length);
  return {
    uf,
    lista: mun,
    porChave: Object.fromEntries(mun.map(m => [m.chave, m])),
    // acha o município num trecho; prefere o que vem colado em "/UF", "- UF", "município de"
    achar(texto) {
      const t = ' ' + chaveMun(texto) + ' ';
      const fortes = [...t.matchAll(new RegExp(`(?:municipio de|municipio|cidade de|em) ([a-z ]{3,40}?) (?:${sigla}|estado d[oe] ${U.nome})\\b`, 'g'))].map(x => x[1]);
      for (const f of fortes) for (const m of ordenados) if ((' ' + f + ' ').includes(' ' + m.chave + ' ')) return m;
      const barras = [...t.matchAll(new RegExp(`([a-z ]{3,40}?) ${sigla}\\b`, 'g'))].map(x => x[1]);
      for (const f of barras) for (const m of ordenados) if ((' ' + f + ' ').endsWith(' ' + m.chave + ' ')) return m;
      // cidade com o nome do Estado (Goiás-GO): só com indicação forte, senão "Estado de Goiás" viraria a cidade
      for (const m of ordenados) if (m.chave.length > 4 && m.chave !== U.nome && t.includes(' ' + m.chave + ' ')) return m;
      return null;
    }
  };
}
