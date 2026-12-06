// Versão do Shotgun no formato A.MM.DD.NNN (ex.: 1.12.06.007)
//   A = ano do app (1 = 2026, 2 = 2027, 3 = 2028...), MM = mês, DD = dia, NNN = número da publicação naquele dia (001, 002, ...).
//   Em 05 e 06/12/2026 o ano saiu com 2 dígitos (26.12.06.006); a contagem do dia continua a partir dessa forma também.
//   A data é a de Cuiabá (America/Cuiaba). Num dia novo, NNN volta a 001.
//
// Uso (na raiz do repositório):
//   node scripts/versao.mjs            mostra a versão atual (sw.js) e a próxima
//   node scripts/versao.mjs --aplicar  grava a próxima versão no sw.js e mostra a linha para o topo de novidades.js
//   node scripts/versao.mjs --conferir confere se sw.js e a 1ª entrada de novidades.js têm a mesma versão, no formato certo
import { readFile, writeFile } from 'node:fs/promises';

const FUSO = 'America/Cuiaba';
const SW = new URL('../sw.js', import.meta.url), NOV = new URL('../novidades.js', import.meta.url);
const RE_SW = /const VERSAO = 'shotgun-([^']+)'/;
const RE_NOVA = /^(\d{1,2})\.(\d{2})\.(\d{2})\.(\d{3})$/;
const ANO_BASE = 2025; // A = ano - 2025 (2026 = 1)
const anoApp = a => +a < 26 ? +a : +a - (ANO_BASE - 2000); // '26' (2 dígitos, forma de 05 e 06/12/2026) = 1

const hoje = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: '2-digit', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { prefixo: `${2000 + +p.year - ANO_BASE}.${p.month}.${p.day}`, iso: `20${p.year}-${p.month}-${p.day}` };
};

export function proximaVersao(atual, prefixoHoje = hoje().prefixo) {
  const m = String(atual || '').match(RE_NOVA);
  const n = m && `${anoApp(m[1])}.${m[2]}.${m[3]}` === prefixoHoje ? +m[4] + 1 : 1;
  if (n > 999) throw new Error('Mais de 999 publicações no dia');
  return `${prefixoHoje}.${String(n).padStart(3, '0')}`;
}

const sw = await readFile(SW, 'utf8');
const atual = (sw.match(RE_SW) || [])[1];
if (!atual) { console.error('Não achei const VERSAO no sw.js'); process.exit(1); }
const arg = process.argv[2];

if (arg === '--conferir') {
  const nov = await readFile(NOV, 'utf8');
  const primeira = (nov.match(/^\s*\{ v: '([^']+)'/m) || [])[1];
  const erros = [];
  const ma = atual.match(RE_NOVA);
  if (!ma || +ma[1] >= 26) erros.push(`sw.js: ${atual} não está no formato A.MM.DD.NNN (A = ano do app, 1 = 2026)`);
  if (primeira && RE_NOVA.test(primeira) && primeira !== atual) erros.push(`novidades.js começa com ${primeira}, mas o sw.js está em ${atual}`);
  if (erros.length) { console.error(erros.join('\n')); process.exit(1); }
  console.log('Versão ok:', atual);
} else {
  const prox = proximaVersao(atual);
  if (arg === '--aplicar') {
    await writeFile(SW, sw.replace(RE_SW, `const VERSAO = 'shotgun-${prox}'`));
    console.log(`sw.js: ${atual} → ${prox}\nTopo de novidades.js:\n  { v: '${prox}', data: '${hoje().iso}', titulo: '...', itens: ['...'] },`);
  } else console.log(`Atual: ${atual}\nPróxima: ${prox}`);
}
