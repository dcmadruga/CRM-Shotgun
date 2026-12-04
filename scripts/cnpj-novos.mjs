// Radar de Novos Postos: CNPJs novos de posto de combustível (Receita Federal, dados abertos do CNPJ).
// Uma vez por mês a Receita publica a base inteira. Este robô (GitHub Actions, .github/workflows/cnpj-novos.yml) confere todo
// dia se saiu um mês novo; se saiu, baixa os arquivos Estabelecimentos*.zip e Empresas*.zip, separa os estabelecimentos
// ATIVOS com atividade principal 4731-8/00 (comércio varejista de combustíveis) que começaram a funcionar nos últimos
// JANELA dias e grava anp/cnpj-novos.json. O Radar (scripts/radar/fontes/cnpjnovos.mjs) cruza com a base da ANP: CNPJ de
// posto que ainda não é autorizado na ANP = posto em implantação.
// Uso: node scripts/cnpj-novos.mjs [--forcar]   (CNPJ_MES=AAAA-MM força um mês)
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

// A Receita passou a publicar num compartilhamento público do Nextcloud (o endereço antigo /dados/cnpj/ responde 404).
// WebDAV público: usuário = token do compartilhamento, senha vazia. Uma pasta por mês (AAAA-MM).
const DAV = 'https://arquivos.receitafederal.gov.br/public.php/webdav/', TOKEN = 'YggdBLfdninEJX9';
const AUTH = 'Basic ' + Buffer.from(TOKEN + ':').toString('base64');
const SAIDA = new URL('../anp/cnpj-novos.json', import.meta.url);
const TMP = '/tmp/cnpj-rf/';
const JANELA = 365, CNAE = '4731800';
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const forcar = process.argv.includes('--forcar');

async function ultimoMes() {
  if (process.env.CNPJ_MES) return { base: DAV, mes: process.env.CNPJ_MES };
  const r = await fetch(DAV, { method: 'PROPFIND', headers: { Authorization: AUTH, Depth: '1', 'user-agent': 'Mozilla/5.0 (Shotgun Radar)' } });
  if (!r.ok && r.status !== 207) throw new Error(`HTTP ${r.status} ao listar ${DAV}`);
  const ms = [...(await r.text()).matchAll(/webdav\/(\d{4}-\d{2})\/?</g)].map(m => m[1]).sort();
  if (!ms.length) throw new Error('lista de meses vazia em ' + DAV);
  // o mês mais recente só conta quando já tem os arquivos (a Receita cria a pasta antes de terminar de subir)
  for (const mes of ms.reverse()) {
    const q = await fetch(DAV + mes + '/', { method: 'PROPFIND', headers: { Authorization: AUTH, Depth: '1' } });
    const t = await q.text(), n = (t.match(/Estabelecimentos\d\.zip/g) || []).length, e = (t.match(/Empresas\d\.zip/g) || []).length;
    if (n >= 10 && e >= 10 && /Municipios\.zip/.test(t)) return { base: DAV, mes };
    log(`Mês ${mes} ainda incompleto (${n} Estabelecimentos, ${e} Empresas): usando o anterior.`);
  }
  throw new Error('nenhum mês completo em ' + DAV);
}
const sh = (cmd, args) => new Promise((ok, no) => { const p = spawn(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'] }); p.on('close', c => c === 0 ? ok() : no(new Error(`${cmd} saiu com ${c}`))); });
const baixar = async (url, arq) => { for (let i = 1; i <= 3; i++) { try { await sh('curl', ['-fsSL', '--retry', '3', '--connect-timeout', '30', '-u', TOKEN + ':', '-o', arq, url]); return; } catch (e) { log(`Falha ao baixar ${url} (tentativa ${i}): ${e.message}`); if (i === 3) throw e; } } };
// Linhas do zip (latin1) que passam pelo filtro do grep; cada linha vira um array de campos
async function linhas(arq, grepArgs, cada) {
  const sub = spawn('bash', ['-c', `unzip -p "$1" | iconv -f latin1 -t utf-8 | grep ${grepArgs} || true`, '_', arq], { stdio: ['ignore', 'pipe', 'inherit'] });
  const rl = createInterface({ input: sub.stdout, crlfDelay: Infinity });
  for await (const l of rl) if (l) cada(l.replace(/^"|"$/g, '').split('";"'));
  await new Promise(ok => sub.on('close', ok));
}
// 3 downloads ao mesmo tempo: o servidor da Receita entrega ~5 MB/s por conexão (um por vez estourava 2 h)
async function emParalelo(n, itens, f) { const fila = [...itens]; await Promise.all(Array.from({ length: n }, async () => { while (fila.length) await f(fila.shift()); })); }
const iso = d => /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : '';

const anterior = await readFile(SAIDA, 'utf8').then(JSON.parse).catch(() => null);
const { base, mes } = await ultimoMes();
log(`Base mais recente da Receita: ${mes} (${base})`);
if (!forcar && anterior?.mes === mes) { log('Esse mês já foi processado. Nada a fazer.'); process.exit(0); }

await rm(TMP, { recursive: true, force: true }); await mkdir(TMP, { recursive: true });
const url = f => `${base}${mes}/${f}`;
// municípios da Receita (código próprio → nome)
await baixar(url('Municipios.zip'), TMP + 'mun.zip');
const munRF = new Map(); await linhas(TMP + 'mun.zip', "''", c => munRF.set(c[0], c[1]));
log(`Municípios da Receita: ${munRF.size}`);

const corte = new Date(Date.now() - JANELA * 864e5).toISOString().slice(0, 10).replace(/-/g, '');
const achados = new Map();
await emParalelo(3, [...Array(10).keys()], async i => {
  const arq = TMP + `est${i}.zip`; await baixar(url(`Estabelecimentos${i}.zip`), arq);
  let n = 0;
  await linhas(arq, `-F '"${CNAE}"'`, c => {
    // 0 basico 1 ordem 2 dv 3 matriz/filial 4 fantasia 5 situação 6 data situação 7 motivo 8 cidade ext 9 país 10 início
    // 11 cnae principal 12 secundárias 13 tipo logr 14 logradouro 15 número 16 complemento 17 bairro 18 cep 19 uf 20 município
    // 21 ddd1 22 tel1 23 ddd2 24 tel2 25 ddd fax 26 fax 27 e-mail
    if (c[11] !== CNAE || c[5] !== '02' || !(c[10] >= corte)) return;
    const cnpj = c[0] + c[1] + c[2]; n++;
    achados.set(cnpj, { c: cnpj, b: c[0], f: c[4] || '', ini: iso(c[10]), e: [[c[13], c[14]].filter(Boolean).join(' '), c[15]].filter(Boolean).join(', ') + (c[16] ? ' ' + c[16] : ''),
      ba: c[17] || '', cep: c[18] || '', uf: c[19], m: munRF.get(c[20]) || '', tel: c[22] ? `(${c[21]}) ${c[22]}` : '', email: (c[27] || '').toLowerCase() });
  });
  await rm(arq, { force: true }); log(`Estabelecimentos${i}: ${n} postos ativos abertos desde ${iso(corte)}`);
});
// razão social (Empresas*.zip), só dos CNPJs achados
const basicos = [...new Set([...achados.values()].map(x => x.b))]; const razao = new Map();
await writeFile(TMP + 'basicos.txt', basicos.map(b => `"${b}";"`).join('\n') + '\n');
await emParalelo(3, [...Array(10).keys()], async i => {
  const arq = TMP + `emp${i}.zip`; await baixar(url(`Empresas${i}.zip`), arq);
  await linhas(arq, `-F -f ${TMP}basicos.txt`, c => { if (basicos.length && c[0] && !razao.has(c[0])) razao.set(c[0], c[1]); });
  await rm(arq, { force: true }); log(`Empresas${i}: razão social de ${razao.size} de ${basicos.length}`);
});
const postos = [...achados.values()].map(({ b, ...x }) => ({ ...x, r: razao.get(b) || '' })).sort((a, b) => b.ini.localeCompare(a.ini));
const porUF = {}; postos.forEach(p => { porUF[p.uf] = (porUF[p.uf] || 0) + 1; });
await writeFile(SAIDA, JSON.stringify({ mes, janela: JANELA, gerado: new Date().toISOString(), total: postos.length, porUF, postos }) + '\n');
log(`Gravado anp/cnpj-novos.json: ${postos.length} postos (${Object.entries(porUF).sort((a, b) => b[1] - a[1]).map(([u, n]) => u + ' ' + n).join(', ')})`);
await rm(TMP, { recursive: true, force: true });
