// Anexa os PDFs dos contratos assinados no sistema antigo (Argo Sistemas) aos contratos legado já importados no Shotgun.
// O nome de cada PDF termina com o começo do id do contrato antigo (Contrato_<título>_<8 hex>.pdf); o contrato aponta
// a proposta (quote_id), que no Shotgun é propostas/argo-q-<quote_id>.
// O PDF fica em propostas/{id}/arquivo/legado ({nome, tamanho, partes}) e em pedaços base64 de até 700 mil caracteres
// em arquivo/legado-000, legado-001… (o Firestore aceita no máximo 1 MB por documento). A proposta ganha o campo legadoPdf,
// e a tela Contratos mostra o botão "Ver contrato assinado (PDF)".
//
// Uso:
//   node scripts/importar-argo/anexar-pdfs.mjs --backup <pasta com contracts.csv> --pdfs <pasta dos PDFs>                     só o casamento, sem Firestore
//   node scripts/importar-argo/anexar-pdfs.mjs --backup ... --pdfs ... --chave conta-servico.json                             simulação comparando com o Firestore (só leitura)
//   node scripts/importar-argo/anexar-pdfs.mjs --backup ... --pdfs ... --chave conta-servico.json --gravar                    grava (depois de aprovar a simulação)
//   node scripts/importar-argo/anexar-pdfs.mjs --chave conta-servico.json --desfazer                                          apaga os PDFs anexados por este script
// O resultado da conferência sai em <saida>/conferencia-pdfs.csv (padrão: importacao-argo-saida/).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const GRAVAR = !!opt('gravar'), DESFAZER = !!opt('desfazer');
const BACKUP = opt('backup', ''), PDFS = opt('pdfs', ''), SAIDA = opt('saida', 'importacao-argo-saida'), CHAVE = opt('chave', '');
const MARCA = 'argo-sistemas', PEDACO = 700000;
const log = (...a) => console.log(...a);

if (CHAVE) process.env.FIREBASE_SERVICE_ACCOUNT = fs.readFileSync(CHAVE, 'utf8');
const { firestore } = await import(path.join(path.dirname(fileURLToPath(import.meta.url)), '../radar/firestore.mjs'));
const db = process.env.FIREBASE_SERVICE_ACCOUNT ? firestore() : null;
if ((GRAVAR || DESFAZER) && !db) { log('Para gravar ou desfazer, passe a chave da conta de serviço: --chave arquivo.json'); process.exit(1); }

/* ---------- Desfazer ---------- */
if (DESFAZER) {
  const props = await db.consulta('propostas', 'legado', MARCA);
  const com = props.filter(p => p.legadoPdf);
  log(`Apagando o PDF de ${com.length} contratos legado…`);
  for (const p of com) {
    const n = Number(p.legadoPdf.partes) || 0;
    await db.apagar([`propostas/${p.id}/arquivo/legado`, ...Array.from({ length: n }, (_, i) => `propostas/${p.id}/arquivo/legado-${String(i).padStart(3, '0')}`)]);
    await db.gravar([{ caminho: 'propostas/' + p.id, mesclar: true, dados: { legadoPdf: null } }]);
  }
  log('Pronto.'); process.exit(0);
}

if (!BACKUP || !PDFS) { log('Passe --backup <pasta do backup> e --pdfs <pasta dos PDFs>.'); process.exit(1); }

function lerCsv(nome) {
  const s = fs.readFileSync(path.join(BACKUP, nome), 'utf8').replace(/^﻿/, '');
  const linhas = []; let campo = '', linha = [], aspas = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (aspas) { if (c === '"') { if (s[i + 1] === '"') { campo += '"'; i++; } else aspas = false; } else campo += c; continue; }
    if (c === '"') aspas = true;
    else if (c === ',') { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; linha.push(campo); linhas.push(linha); linha = []; campo = ''; }
    else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  const [cab, ...resto] = linhas.filter(l => l.length > 1 || l[0]);
  return resto.map(l => Object.fromEntries(cab.map((k, j) => [k, l[j] ?? ''])));
}

/* ---------- Casamento PDF -> contrato -> proposta ---------- */
const contratos = lerCsv('contracts.csv');
const quotes = Object.fromEntries(lerCsv('quotes.csv').map(q => [q.id, q]));
const porPrefixo = {}; contratos.forEach(c => (porPrefixo[c.id.slice(0, 8)] ||= []).push(c));
const arquivos = fs.readdirSync(PDFS).filter(f => /\.pdf$/i.test(f)).sort();
const linhas = []; // {arquivo, tamanho, situacao, qid, contrato}
const porQuote = {};
for (const f of arquivos) {
  const tamanho = fs.statSync(path.join(PDFS, f)).size;
  const pref = (f.match(/_([0-9a-f]{8})\.pdf$/i) || [])[1]?.toLowerCase();
  const cs = (pref && porPrefixo[pref]) || [];
  if (cs.length !== 1) {
    const q = Object.values(quotes).find(q => q.title && f.replace(/_/g, ' ').toLowerCase().includes(q.title.replace(/[\/.]/g, '').slice(0, 30).toLowerCase()));
    linhas.push({ arquivo: f, tamanho, situacao: cs.length ? 'código repetido em mais de um contrato' : 'não é contrato assinado' + (q ? ` (proposta "${q.title}" está como ${q.status})` : '') });
    continue;
  }
  const c = cs[0], q = quotes[c.quote_id];
  if (c.status !== 'signed' || q?.status !== 'contract_signed') { linhas.push({ arquivo: f, tamanho, situacao: `contrato não assinado no antigo (${c.status})` }); continue; }
  const l = { arquivo: f, tamanho, qid: c.quote_id, contrato: c, titulo: q.title };
  linhas.push(l); (porQuote[c.quote_id] ||= []).push(l);
}
// mais de um PDF do mesmo contrato: fica o mais recente (signed_at, depois created_at)
for (const ls of Object.values(porQuote)) {
  ls.sort((a, b) => String(b.contrato.signed_at).localeCompare(String(a.contrato.signed_at)) || String(b.contrato.created_at).localeCompare(String(a.contrato.created_at)));
  ls.slice(1).forEach(l => { l.situacao = 'cópia repetida (fica ' + ls[0].arquivo + ')'; });
}

/* ---------- Comparação com o Shotgun (só leitura) ---------- */
const alvos = linhas.filter(l => l.qid && !l.situacao);
if (db) {
  const props = Object.fromEntries((await db.consulta('propostas', 'legado', MARCA)).map(p => [p.id, p]));
  for (const l of alvos) {
    const p = props['argo-q-' + l.qid];
    if (!p || !p.ctAceitoEm) l.situacao = 'contrato não está no Shotgun';
    else { l.prop = p; l.situacao = p.legadoPdf ? 'já anexado' : 'anexar'; }
  }
} else alvos.forEach(l => { l.situacao = 'casou (rode com --chave para conferir no Shotgun)'; });

fs.mkdirSync(SAIDA, { recursive: true });
const cel = v => /[",\n;]/.test(String(v ?? '')) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v ?? '');
fs.writeFileSync(path.join(SAIDA, 'conferencia-pdfs.csv'), '﻿' + [['Situação', 'Arquivo', 'Número', 'Cliente', 'Título no antigo', 'Assinado em', 'Tamanho (KB)'],
  ...linhas.map(l => [l.situacao, l.arquivo, l.prop?.numero || '', l.prop?.cliente || '', l.titulo || '', String(l.contrato?.signed_at || '').slice(0, 10), Math.round(l.tamanho / 1024)])].map(r => r.map(cel).join(',')).join('\r\n'));
const cont = {}; linhas.forEach(l => { const k = l.situacao.replace(/ \(.*$/, ''); cont[k] = (cont[k] || 0) + 1; });
log(`${arquivos.length} PDFs na pasta:`); Object.entries(cont).forEach(([k, n]) => log(`  ${n}  ${k}`));
log(`Conferência em ${path.join(SAIDA, 'conferencia-pdfs.csv')}`);

/* ---------- Gravar ---------- */
if (GRAVAR) {
  const fila = linhas.filter(l => l.situacao === 'anexar');
  log(`Anexando ${fila.length} PDFs…`);
  let feito = 0;
  for (const l of fila) {
    const b64 = fs.readFileSync(path.join(PDFS, l.arquivo)).toString('base64');
    const n = Math.ceil(b64.length / PEDACO), id = 'argo-q-' + l.qid, base = `propostas/${id}/arquivo/`;
    const info = { nome: l.arquivo, tamanho: l.tamanho, partes: n, midia: 'application/pdf', legado: MARCA, legadoId: l.contrato.id, assinadoEm: String(l.contrato.signed_at || '').slice(0, 10) };
    // pedaços primeiro, depois o índice e por fim o campo na proposta (o botão só aparece com tudo gravado)
    for (let i = 0; i < n; i++) await db.gravar([{ caminho: base + 'legado-' + String(i).padStart(3, '0'), dados: { d: b64.slice(i * PEDACO, (i + 1) * PEDACO), i } }]);
    await db.gravar([{ caminho: base + 'legado', dados: info }, { caminho: 'propostas/' + id, mesclar: true, dados: { legadoPdf: { nome: l.arquivo, tamanho: l.tamanho, partes: n } } }]);
    if (++feito % 20 === 0) log(`  ${feito}/${fila.length}`);
  }
  log(`Pronto: ${feito} PDFs anexados.`);
}
