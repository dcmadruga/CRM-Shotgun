// Importação da base do sistema antigo (Argo Sistemas) para o Shotgun.
// Roda no computador do ADM, com o backup em .csv numa pasta local. Os arquivos não saem do computador.
//
//   node scripts/importar-argo/importar.mjs --backup "D:\...\backup-argo-sistemas"                 simulação, sem Firebase
//   node scripts/importar-argo/importar.mjs --backup ... --chave conta-servico.json                 simulação comparando com o Firestore (só leitura)
//   node scripts/importar-argo/importar.mjs --backup ... --chave conta-servico.json --gravar        grava (depois de aprovar a simulação)
//   node scripts/importar-argo/importar.mjs --chave conta-servico.json --desfazer                   apaga tudo o que o import criou
//
// Opções: --config de-para.json (dono dos leads e das propostas; modelo em de-para.exemplo.json), --saida pasta (padrão importacao-argo-saida).
// Tudo o que o import cria leva legado: 'argo-sistemas'. Os ids são fixos (argo-l-..., argo-q-...): rodar de novo não duplica.
// O que fica de fora (selfies, documentos, CPF/RG, IP, logs, anexos): ver o plano de importação.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const GRAVAR = !!opt('gravar'), DESFAZER = !!opt('desfazer');
const BACKUP = opt('backup', ''), SAIDA = opt('saida', 'importacao-argo-saida'), CONFIG = opt('config', '');
const CHAVE = opt('chave', '');
// --abertas-desde AAAA-MM-DD: propostas enviadas no antigo a partir dessa data viram proposta legado em aberto (status enviada, só consulta)
// --so-propostas: não grava leads (já importados); só cria as propostas legado que ainda não existem
const ABERTAS = typeof opt('abertas-desde', '') === 'string' ? opt('abertas-desde', '') : '', SO_PROPS = !!opt('so-propostas');
const MARCA = 'argo-sistemas';
const HOJE = new Date().toISOString().slice(0, 10);
const log = (...a) => console.log(...a);

if (CHAVE) process.env.FIREBASE_SERVICE_ACCOUNT = fs.readFileSync(CHAVE, 'utf8');
const { firestore } = await import(path.join(path.dirname(fileURLToPath(import.meta.url)), '../radar/firestore.mjs'));
const db = process.env.FIREBASE_SERVICE_ACCOUNT ? firestore() : null;
if ((GRAVAR || DESFAZER) && !db) { log('Para gravar ou desfazer, passe a chave da conta de serviço: --chave arquivo.json'); process.exit(1); }

/* ---------- Desfazer ---------- */
if (DESFAZER) {
  const props = await db.consulta('propostas', 'legado', MARCA);
  const leads = await db.consulta('crm', 'legado', MARCA);
  log(`Apagando ${props.length} propostas legado e ${leads.length} leads criados pelo import.`);
  await db.apagar([...props.map(p => 'propostas/' + p.id), ...leads.map(l => 'crm/' + l.id)]);
  // Leads que já existiam: tira só as notas e as marcas que o import acrescentou
  const junt = await db.consulta('crm', 'legadoJuntado', MARCA);
  for (const l of junt) await db.gravar([{ caminho: 'crm/' + l.id, mesclar: true, dados: { notas: (l.notas || []).filter(n => !n || n.legado !== MARCA), legadoJuntado: null, legadoIds: null } }]);
  log(`${junt.length} leads que já existiam voltaram como estavam (sem as notas do sistema antigo).`);
  process.exit(0);
}

if (!BACKUP || !fs.existsSync(BACKUP)) { log('Informe a pasta do backup: --backup "caminho"'); process.exit(1); }

/* ---------- Leitura dos .csv (RFC 4180: aspas, vírgulas e quebras de linha dentro do campo) ---------- */
function lerCsv(nome) {
  const f = path.join(BACKUP, nome); if (!fs.existsSync(f)) return [];
  const s = fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '');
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

const dig = s => String(s || '').replace(/\D/g, '');
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const chave = (cnpj, nome) => dig(cnpj).length === 14 ? dig(cnpj) : 'n' + norm(nome);
const data = s => { if (!s) return null; const d = new Date(String(s).replace(' ', 'T').replace(/\+00$/, 'Z')); return isNaN(d) ? null : d; };
const num = s => { const n = parseFloat(String(s || '').replace(',', '.')); return isNaN(n) ? 0 : n; };
const id = (pre, k) => pre + crypto.createHash('sha1').update(k).digest('hex').slice(0, 20);
const RE_CNPJ = /(?<!\d)\d{2}\.?\d{3}\.?\d{3}\s?\/?\s?\d{4}\s?-?\s?\d{2}(?!\d)/g;
const cnpjsDe = s => [...new Set((String(s || '').match(RE_CNPJ) || []).map(dig).filter(c => c.length === 14))];
// Descrição do Trello: tira os links colados (Google, Econodata) e deixa só o texto
const limpar = s => String(s || '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, '').replace(/\u200c/g, '').replace(/\n{3,}/g, '\n\n').trim();

const T = n => lerCsv(n + '.csv');
const perfis = T('profiles'), quadros = T('crm_boards'), listas = T('crm_lists'), cards = T('crm_cards');
const campos = T('crm_board_custom_fields'), valores = T('crm_card_custom_field_values'), etiquetas = T('crm_labels'), cardEtq = T('crm_card_labels');
const comentarios = T('crm_card_comments'), membros = T('crm_card_members');
const clientes = T('clients'), propostas = T('quotes'), itens = T('quote_items'), contratos = T('contracts'), aceites = T('quote_acceptances');
log(`Backup: ${cards.length} cards, ${clientes.length} clientes, ${propostas.length} propostas, ${contratos.length} contratos.`);

/* ---------- De-para de pessoas ---------- */
const nomePerfil = Object.fromEntries(perfis.map(p => [p.user_id, p.full_name]));
const cfg = CONFIG ? JSON.parse(fs.readFileSync(CONFIG, 'utf8')) : { usuarios: {}, quadros: {}, padrao: '' };
let usuariosSg = [];
if (db) usuariosSg = (await db.lista('usuarios')).filter(u => !u.excluido);
const porEmail = Object.fromEntries(usuariosSg.filter(u => u.email).map(u => [String(u.email).toLowerCase(), u]));
const porNome = Object.fromEntries(usuariosSg.filter(u => u.nome).map(u => [norm(u.nome), u]));
// Valor do de-para: e-mail ou uid do Shotgun. Sem de-para, tenta o mesmo nome no Shotgun.
function pessoa(v, nomeAntigo) {
  const s = String(v || '').trim();
  const u = (s && (porEmail[s.toLowerCase()] || usuariosSg.find(x => x.id === s))) || (nomeAntigo && porNome[norm(nomeAntigo)]);
  if (u) return { uid: u.id, nome: u.nome || u.email };
  if (s) return { uid: s, nome: nomeAntigo || s, semConfirmar: !db };
  return !db && nomeAntigo ? { uid: '(antigo) ' + nomeAntigo, nome: '(antigo) ' + nomeAntigo, semConfirmar: true } : null;
}
const PADRAO = pessoa(cfg.padrao) || { uid: '(ADM a definir)', nome: '(ADM a definir)', semConfirmar: true };
const donoUsuario = uid => { const n = nomePerfil[uid]; return n ? pessoa(cfg.usuarios?.[n], n) : null; };

/* ---------- Etapa e origem pela lista do card ---------- */
const nomeQuadro = Object.fromEntries(quadros.map(b => [b.id, b.name]));
const nomeLista = Object.fromEntries(listas.map(l => [l.id, l.name]));
function etapaDe(lista) {
  const l = norm(lista);
  if (/perdid|estagnad/.test(l)) return { etapa: 'perdido', motivo: /estagnad/.test(l) ? 'Sem retorno' : 'Outro' };
  if (/fechad|corcel|mensalidadebaixa|contratoassinado/.test(l)) return { etapa: 'qualificado', fechado: true };
  if (/trilha|hot|demo|negocia|followup|negociando/.test(l)) return { etapa: 'qualificado' };
  return { etapa: 'lead' };
}
const origemDe = lista => /feira|expo|convencao|ipiranga20|mt20/.test(norm(lista)) ? 'Evento' : 'Prospecção ativa';
const FORA_QUADRO = new Set(['Teste']), FORA_LISTA = /template/i;

/* ---------- Estado (UF) do cliente: base ANP pelo CNPJ, "Cidade - UF" no texto ou nome de município ---------- */
const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const anpCache = {};
function anp(cnpj) {
  if (dig(cnpj).length !== 14) return null; const f = dig(cnpj).slice(0, 3);
  if (!(f in anpCache)) { try { anpCache[f] = JSON.parse(fs.readFileSync(path.join(RAIZ, 'anp/postos', f + '.json'), 'utf8')); } catch (e) { anpCache[f] = {}; } }
  return anpCache[f][dig(cnpj)] || null;
}
const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
const municipios = {}; // nome normalizado -> Set de UFs
try {
  const m = JSON.parse(fs.readFileSync(path.join(RAIZ, 'lib/municipios.js'), 'utf8').replace(/^[\s\S]*?=\s*/, '').replace(/;\s*$/, ''));
  Object.entries(m).forEach(([uf, nomes]) => nomes.split('|').forEach(n => { const k = norm(n); (municipios[k] ||= new Set()).add(uf); }));
} catch (e) { log('Aviso: não li lib/municipios.js', e.message); }
const NOME_UF = { 'santacatarina': 'SC', 'parana': 'PR', 'riograndedosul': 'RS', 'saopaulo': 'SP', 'matogrosso': 'MT', 'matogrossodosul': 'MS', 'goias': 'GO', 'sergipe': 'SE', 'bahia': 'BA', 'minasgerais': 'MG', 'piaui': 'PI', 'maranhao': 'MA', 'para': 'PA', 'pernambuco': 'PE', 'tocantins': 'TO', 'rondonia': 'RO' };
function ufDoTexto(...textos) {
  for (const t of textos) {
    const s = String(t || '');
    const m = s.match(/(?:[-–\/,]\s*|\(|\s)(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)(?:\)|\s*$|\s*[-–,.\n])/);
    if (m) return { uf: m[1], como: 'sigla no texto' };
  }
  for (const t of textos) {
    // pedaços separados por " - " (padrão "Posto X - Cidade"): nome de município que só existe num Estado
    const partes = String(t || '').split(/\s[-–]\s|\n|,/).map(p => p.replace(/^\s*(cidade|endereco|endereço)\s*:\s*/i, '').trim());
    for (const p of partes.reverse()) {
      const k = norm(p); if (k.length < 4) continue;
      if (NOME_UF[k]) return { uf: NOME_UF[k], como: 'Estado no texto' };
      const ufs = municipios[k]; if (ufs && ufs.size === 1) return { uf: [...ufs][0], cidade: p, como: 'cidade no texto' };
    }
  }
  return null;
}

/* ---------- Leads a partir dos cards ---------- */
const nomeCampo = Object.fromEntries(campos.map(c => [c.id, c.name]));
const cfv = {}; valores.forEach(v => { (cfv[v.card_id] ||= {})[nomeCampo[v.field_id]] = v.value; });
const nomeEtq = Object.fromEntries(etiquetas.map(e => [e.id, e.name]));
const etqDe = {}; cardEtq.forEach(x => (etqDe[x.card_id] ||= []).push(nomeEtq[x.label_id]));
const comDe = {}; comentarios.forEach(c => (comDe[c.card_id] ||= []).push(c));
const membroDe = {}; membros.forEach(m => (membroDe[m.card_id] ||= []).push(m.user_id));
const valCampo = v => { const s = String(v ?? '').trim(); if (!s || s === 'null') return ''; try { const j = JSON.parse(s); return typeof j === 'object' ? '' : String(j); } catch (e) { return s; } };

const leads = new Map(); // chave -> lead
const ignorados = [];
function lead(k) { return leads.get(k); }
function addNota(l, n) { if (n && n.texto && !l.notas.some(x => x.legadoId === n.legadoId)) l.notas.push(n); }

for (const c of cards) {
  const quadro = nomeQuadro[c.board_id] || '', lista = nomeLista[c.list_id] || '';
  if (FORA_QUADRO.has(quadro) || FORA_LISTA.test(lista)) { ignorados.push({ tipo: 'card', id: c.id, nome: c.title, motivo: `quadro ${quadro} / lista ${lista}` }); continue; }
  const cf = Object.fromEntries(Object.entries(cfv[c.id] || {}).map(([k, v]) => [k, valCampo(v)]));
  const cnpj = cnpjsDe(cf.CNPJ)[0] || cnpjsDe(c.title)[0] || cnpjsDe(c.description)[0] || '';
  const empresa = String(c.title || '').replace(RE_CNPJ, '').replace(/\s*-\s*$/, '').trim() || cf.Nome || '(sem nome)';
  const k = chave(cnpj, empresa);
  const et = etapaDe(lista);
  const posto = anp(cnpj);
  const local = posto ? { uf: posto.uf, cidade: posto.m, como: 'base ANP' } : ufDoTexto(c.title, cf.Endereço, c.description.slice(0, 400));
  const porEstado = (cfg.quadrosPorEstado || []).includes(quadro) && local && cfg.estados?.[local.uf];
  const dono = (membroDe[c.id] || []).map(donoUsuario).find(Boolean) || (porEstado ? pessoa(cfg.estados[local.uf]) : null) || pessoa(cfg.quadros?.[quadro]) || (db ? PADRAO : { uid: '(dono do quadro ' + quadro + ')', nome: '(dono do quadro ' + quadro + ')' });
  const coms = (comDe[c.id] || []).slice().sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const criado = data(coms[0]?.created_at) && data(coms[0].created_at) < data(c.created_at) ? data(coms[0].created_at) : data(c.created_at);
  const obs = [limpar(c.description), ['Sistema atual', 'Automação', 'Bandeira', 'Número de Postos', 'Endereço'].filter(x => cf[x]).map(x => `${x}: ${cf[x]}`).join('\n')].filter(Boolean).join('\n\n');
  let l = lead(k);
  if (!l) {
    const fone = dig(cf.Telefone), contato = cf.Proprietário || '';
    const nomeCid = s => String(s || '').toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/\s(Da|De|Do|Das|Dos|E)\s/g, m => m.toLowerCase());
    l = { id: id('argo-l-', k), k, tipo: 'lead', empresa, fantasia: '', cnpj, cidade: local?.cidade ? nomeCid(local.cidade) + ' - ' + local.uf : '', contato, fone, email: '', _uf: local?.uf || '', _ufComo: local?.como || '',
      contatos: contato || fone ? [{ nome: contato, fone, email: '', cargo: contato ? 'Proprietário' : '' }] : [],
      origem: origemDe(lista), etapa: et.etapa, motivo: et.motivo || '', prox: c.due_date && c.due_date.slice(0, 10) > HOJE ? c.due_date.slice(0, 10) : '',
      obs, notas: [], owner: dono.uid, vendedor: dono.nome, criado, criadoPor: 'Importado do sistema antigo (Argo Sistemas)',
      legado: MARCA, legadoIds: [], legadoQuadro: quadro, legadoLista: lista, legadoCriado: data(c.created_at), _fechado: !!et.fechado, _cards: 0 };
    leads.set(k, l);
  } else if (obs && !l.obs.includes(obs)) l.obs = (l.obs + '\n\n' + obs).trim();
  l._cards++; l.legadoIds.push(c.id);
  if (et.fechado) l._fechado = true;
  coms.forEach(m => addNota(l, { tipo: 'Anotação', texto: limpar(m.message), em: data(m.created_at)?.toISOString() || '', por: m.author_name || 'Sistema antigo', legado: MARCA, legadoId: 'c-' + m.id }));
  const etq = (etqDe[c.id] || []).filter(Boolean);
  addNota(l, { tipo: 'Anotação', texto: `No sistema antigo: quadro ${quadro}, lista ${lista}${etq.length ? '. Etiquetas: ' + etq.join(', ') : ''}${c.is_completed === 't' ? '. Card concluído' : ''}.`, em: data(c.updated_at)?.toISOString() || '', por: 'Sistema antigo', legado: MARCA, legadoId: 'k-' + c.id });
}

/* ---------- Clientes e propostas ---------- */
const cliente = Object.fromEntries(clientes.map(c => [c.id, c]));
const itensDe = {}; itens.forEach(i => (itensDe[i.quote_id] ||= []).push(i));
const aceiteDe = {}; aceites.forEach(a => { if (!aceiteDe[a.quote_id] || a.accepted_at > aceiteDe[a.quote_id].accepted_at) aceiteDe[a.quote_id] = a; });
const contratoDe = {}; contratos.forEach(c => { if (!contratoDe[c.quote_id] || c.signed_at > contratoDe[c.quote_id].signed_at) contratoDe[c.quote_id] = c; });
const brl = n => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const STATUS = { draft: 'rascunho', sent: 'enviada', approved: 'aprovada sem contrato', rejected: 'recusada', contract_signed: 'contrato assinado' };

function leadDoCliente(cl, extra) {
  const cnpj = dig(cl.cnpj || extra.cnpj).length === 14 ? dig(cl.cnpj || extra.cnpj) : '';
  const nome = String(cl.name || extra.nome || '').trim(); if (!nome && !cnpj) return null;
  const k = chave(cnpj, nome);
  let l = lead(k);
  const cidade = (cl.cidade || extra.cidade) ? `${cl.cidade || extra.cidade}${(cl.estado || extra.uf) ? ' - ' + (cl.estado || extra.uf) : ''}` : '';
  if (!l) {
    const dono = extra.dono || PADRAO, fone = dig(cl.phone || extra.fone), email = String(cl.email || extra.email || '').trim();
    l = { id: id('argo-l-', k), k, tipo: 'lead', empresa: nome || '(sem nome)', fantasia: '', cnpj, cidade, contato: cl.representative_name || '', fone, email,
      contatos: [{ nome: cl.representative_name || '', fone, email, cargo: '' }].filter(x => x.nome || x.fone || x.email),
      origem: 'Cliente antigo', etapa: 'qualificado', motivo: '', prox: '', obs: limpar(cl.notes), notas: [], owner: dono.uid, vendedor: dono.nome,
      criado: data(cl.created_at || extra.criado), criadoPor: 'Importado do sistema antigo (Argo Sistemas)', legado: MARCA, legadoIds: [], legadoCriado: data(cl.created_at || extra.criado), _cards: 0 };
    leads.set(k, l);
  }
  if (!l.cidade && cidade) l.cidade = cidade;
  if (cl.id && !l.legadoIds.includes(cl.id)) l.legadoIds.push(cl.id);
  return l;
}

const propsLegado = [];
let numero = 0, numAb = 0;
for (const q of propostas.slice().sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))) {
  const cl = cliente[q.client_id] || {};
  const extra = { cnpj: q.manual_client_cnpj, nome: q.manual_client_name, cidade: q.manual_client_cidade, uf: q.manual_client_estado, fone: q.manual_client_phone, email: q.manual_client_email, criado: q.created_at, dono: donoUsuario(q.created_by) };
  if (q.deleted_at || q.status === 'rejected') { ignorados.push({ tipo: 'proposta', id: q.id, nome: q.title, motivo: q.deleted_at ? 'excluída' : 'recusada' }); continue; }
  const its = (itensDe[q.id] || []).sort((a, b) => num(a.sort_order) - num(b.sort_order));
  const rows = modo => its.filter(i => i.billing_mode === modo && num(i.total) > 0).map(i => { const qty = num(i.quantity) || 1; return { desc: i.description, qty: String(qty), price: String(Math.round(num(i.total) / qty * 100) / 100) }; });
  const men = rows('recurring'), lic = rows('one_time');
  const totMen = men.reduce((s, r) => s + num(r.qty) * num(r.price), 0), totLic = lic.reduce((s, r) => s + num(r.qty) * num(r.price), 0);
  const l = leadDoCliente(cl, extra); if (!l) continue;
  const dono = extra.dono || PADRAO;
  if (q.status === 'sent' && ABERTAS && String(q.created_at).slice(0, 10) >= ABERTAS) {
    numAb++;
    propsLegado.push({ id: 'argo-q-' + q.id, numero: 'ARGO-A' + String(numAb).padStart(3, '0'), cliente: l.empresa, fantasia: l.fantasia || '', cnpj: l.cnpj, cidade: l.cidade || '', uf: ((l.cidade || '').match(/ - ([A-Z]{2})$/) || [])[1] || '',
      contato: cl.representative_name || '', owner: dono.uid, vendedor: dono.nome, status: 'enviada', pendenteEnvio: false, data: String(q.created_at).slice(0, 10), validade: String(q.valid_until || '').slice(0, 10),
      criado: data(q.created_at), enviadaEm: data(q.created_at), totMen: Math.round(totMen * 100) / 100, totLic: Math.round(totLic * 100) / 100,
      dados: { cliente: l.empresa, cnpj: l.cnpj, cidade: l.cidade || '', men, lic }, leadId: l.id, legado: MARCA, legadoId: q.id, legadoTitulo: q.title, legadoAberta: true, _k: l.k });
  }
  if (q.status !== 'contract_signed') {
    if (l.etapa === 'lead') l.etapa = 'qualificado';
    addNota(l, { tipo: 'Anotação', texto: `Proposta no sistema antigo (${STATUS[q.status] || q.status}): "${q.title}", criada em ${String(q.created_at).slice(0, 10).split('-').reverse().join('/')} por ${nomePerfil[q.created_by] || 'vendedor'}. Mensalidade ${brl(totMen)}, licenças ${brl(totLic)}.`, em: data(q.updated_at)?.toISOString() || '', por: 'Sistema antigo', legado: MARCA, legadoId: 'q-' + q.id });
    continue;
  }
  const ac = aceiteDe[q.id], ct = contratoDe[q.id];
  const aceito = data(ac?.accepted_at) || data(ct?.signed_at) || data(q.updated_at);
  numero++;
  const cidade = l.cidade || '';
  propsLegado.push({ id: 'argo-q-' + q.id, numero: 'ARGO-' + String(numero).padStart(4, '0'), cliente: l.empresa, fantasia: l.fantasia || '', cnpj: l.cnpj, cidade, uf: (cidade.match(/ - ([A-Z]{2})$/) || [])[1] || '',
    contato: cl.representative_name || '', owner: dono.uid, vendedor: dono.nome, status: 'aprovada', data: String(q.created_at).slice(0, 10),
    criado: data(q.created_at), enviadaEm: data(q.created_at), aprovadoEm: aceito, ctEm: data(ct?.created_at) || aceito, ctAceitoEm: aceito,
    totMen: Math.round(totMen * 100) / 100, totLic: Math.round(totLic * 100) / 100, dados: { cliente: l.empresa, cnpj: l.cnpj, cidade, men, lic },
    leadId: l.id, legado: MARCA, legadoId: q.id, legadoTitulo: q.title, _k: l.k });
}

/* ---------- Comparação com o Shotgun (só leitura) ---------- */
let leadsSg = [], propsSg = [];
if (db) {
  log('Lendo o CRM e as propostas do Shotgun (só leitura)…');
  leadsSg = (await db.lista('crm')).filter(d => d.tipo === 'lead');
  propsSg = await db.lista('propostas');
}
const sgPorChave = new Map(); leadsSg.filter(d => SO_PROPS || d.legado !== MARCA).forEach(d => { const k = chave(d.cnpj, d.empresa); if (!sgPorChave.has(k)) sgPorChave.set(k, d); });
const ctSg = new Set(propsSg.filter(p => p.legado !== MARCA && p.ctAceitoEm).map(p => chave(p.cnpj, p.cliente)));

const acoesLead = [...leads.values()].map(l => {
  const ja = sgPorChave.get(l.k);
  return { l, acao: ja ? 'juntar' : 'criar', ja };
});
for (const p of propsLegado) {
  p._acao = propsSg.some(x => x.id === p.id) ? 'já importada' : ctSg.has(p._k) ? 'ignorar (já tem contrato aceito no Shotgun)' : 'criar';
  const a = acoesLead.find(x => x.l.k === p._k); if (a?.ja) p.leadId = a.ja.id;
}
// Notas em ordem de data
leads.forEach(l => l.notas.sort((a, b) => String(a.em).localeCompare(String(b.em))));

/* ---------- Planilhas de conferência ---------- */
fs.mkdirSync(SAIDA, { recursive: true });
const csvCel = v => { const s = v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? ''); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const escrever = (nome, cab, linhas) => fs.writeFileSync(path.join(SAIDA, nome), '\uFEFF' + [cab.join(','), ...linhas.map(r => r.map(csvCel).join(','))].join('\r\n'));
escrever('conferencia-leads.csv', ['Ação', 'Empresa', 'CNPJ', 'Cidade', 'Etapa', 'Fechado no antigo', 'Origem', 'Dono', 'Cards', 'Notas', 'Próximo contato', 'Criado', 'Quadro', 'Lista', 'UF', 'UF achada por', 'Lead que já existe no Shotgun'],
  acoesLead.map(({ l, acao, ja }) => [acao, l.empresa, l.cnpj, l.cidade, l.etapa, l._fechado ? 'sim' : '', l.origem, l.vendedor, l._cards, l.notas.length, l.prox, l.criado, l.legadoQuadro || '', l.legadoLista || '', l._uf || (l.cidade.match(/ - ([A-Z]{2})$/) || [])[1] || '', l._ufComo || '', ja ? `${ja.empresa} (${ja.vendedor || ''})` : '']));
escrever('conferencia-propostas.csv', ['Ação', 'Situação', 'Número', 'Cliente', 'CNPJ', 'Cidade', 'Vendedor', 'Contrato aceito em / enviada em', 'Mensalidade', 'Licenças', 'Título no antigo'],
  propsLegado.map(p => [p._acao, p.legadoAberta ? 'Em aberto' : 'Contrato', p.numero, p.cliente, p.cnpj, p.cidade, p.vendedor, p.ctAceitoEm || p.enviadaEm, p.totMen.toFixed(2).replace('.', ','), p.totLic.toFixed(2).replace('.', ','), p.legadoTitulo]));
escrever('ignorados.csv', ['Tipo', 'Nome', 'Motivo', 'Id antigo'], ignorados.map(i => [i.tipo, i.nome, i.motivo, i.id]));
// De-para: quem do sistema antigo aparece e com quantos registros, para preencher o de-para.json
const uso = {}; cards.forEach(c => (membroDe[c.id] || []).forEach(u => { (uso[u] ||= { m: 0, q: 0 }).m++; })); propostas.forEach(q => { (uso[q.created_by] ||= { m: 0, q: 0 }).q++; });
escrever('de-para-usuarios.csv', ['Nome no sistema antigo', 'Cards como membro', 'Propostas criadas', 'Usuário no Shotgun (achado pelo nome)'],
  perfis.map(p => { const u = porNome[norm(p.full_name)]; return [p.full_name, uso[p.user_id]?.m || 0, uso[p.user_id]?.q || 0, u ? (u.email || u.id) : (db ? 'não achado' : '(rode com --chave para conferir)')]; }));

const cont = (arr, f) => arr.reduce((o, x) => { const k = f(x); o[k] = (o[k] || 0) + 1; return o; }, {});
const resumo = {
  leads: { total: acoesLead.length, porAcao: cont(acoesLead, x => x.acao), porEtapa: cont(acoesLead, x => x.l.etapa), fechadosNoAntigo: acoesLead.filter(x => x.l._fechado).length, comCnpj: acoesLead.filter(x => x.l.cnpj).length, comProximoContato: acoesLead.filter(x => x.l.prox).length, notas: acoesLead.reduce((s, x) => s + x.l.notas.length, 0), porDono: cont(acoesLead, x => x.l.vendedor), porOrigem: cont(acoesLead, x => x.l.origem) },
  propostasLegado: { total: propsLegado.length, porAcao: cont(propsLegado, p => p._acao), mensalidade: Math.round(propsLegado.reduce((s, p) => s + p.totMen, 0)), licencas: Math.round(propsLegado.reduce((s, p) => s + p.totLic, 0)), porVendedor: cont(propsLegado, p => p.vendedor) },
  ignorados: cont(ignorados, i => i.tipo + ': ' + i.motivo.split(' /')[0]),
  comparadoComFirestore: !!db
};
fs.writeFileSync(path.join(SAIDA, 'resumo.json'), JSON.stringify(resumo, null, 2));
log(JSON.stringify(resumo, null, 2));
log(`Planilhas em ${path.resolve(SAIDA)}`);

if (!GRAVAR) { log(db ? 'Simulação: nada foi gravado.' : 'Simulação sem Firestore: nada foi gravado e não deu para comparar com o que já existe.'); process.exit(0); }

/* ---------- Gravação ---------- */
const semDono = [...(SO_PROPS ? [] : acoesLead.map(x => x.l)), ...propsLegado.filter(p => p._acao === 'criar' && (!opt('so-abertas') || p.legadoAberta))].filter(x => !usuariosSg.some(u => u.id === x.owner));
if (semDono.length) { log(`${semDono.length} registros com dono que não existe no Shotgun (ex.: ${semDono[0].vendedor}). Ajuste o de-para.json e rode de novo.`); process.exit(1); }
const limpo = o => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('_') && k !== 'id' && k !== 'k'));
const novos = SO_PROPS ? [] : acoesLead.filter(x => x.acao === 'criar').map(x => ({ caminho: 'crm/' + x.l.id, dados: { ...limpo(x.l), alterado: new Date() } }));
log(`Gravando ${novos.length} leads novos…`); await db.gravar(novos);
const junt = SO_PROPS ? [] : acoesLead.filter(x => x.acao === 'juntar');
log(`Acrescentando o histórico antigo em ${junt.length} leads que já existiam (etapa, dono e próximo contato não mudam)…`);
for (let i = 0; i < junt.length; i += 200) await db.gravar(junt.slice(i, i + 200).map(({ l, ja }) => {
  const tem = new Set((ja.notas || []).map(n => n && n.legadoId).filter(Boolean));
  return { caminho: 'crm/' + ja.id, mesclar: true, dados: { notas: [...(ja.notas || []), ...l.notas.filter(n => !tem.has(n.legadoId))].sort((a, b) => String(a.em).localeCompare(String(b.em))), legadoJuntado: MARCA, legadoIds: l.legadoIds, ...(ja.fantasia === undefined ? { fantasia: '' } : {}) } };
}));
const ps = propsLegado.filter(p => p._acao === 'criar' && (!opt('so-abertas') || p.legadoAberta)).map(p => ({ caminho: 'propostas/' + p.id, dados: limpo(p) }));
log(`Gravando ${ps.length} propostas legado…`); await db.gravar(ps);
log('Pronto. Para desfazer: --desfazer');
