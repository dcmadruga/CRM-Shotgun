// Correção dos empreendimentos do Radar gravados com código de cidade provisório ("x-nome-da-cidade"), usado até
// 23/12/2026 quando o site do IBGE não respondia (veja conferir-cidades.mjs). Aprovada pelo Diego em 23/12/2026.
//   1) troca o código provisório pelo do IBGE e, em quem está sem posição, põe o centro da cidade;
//   2) junta os repetidos (mesma empresa e cidade): fica um registro só, com os documentos e processos dos dois.
// Antes de mudar, copia cada registro original para radar_backup/{coleção}__{id}. Pode rodar de novo sem estragar nada.
// Sem CORRIGIR_APLICAR=true só mostra o plano. O log é público: só números.
import { firestore } from './firestore.mjs';
import { municipiosUF, UFS } from './municipios.mjs';
import { slug } from './classificar.mjs';

const aplicar = process.env.CORRIGIR_APLICAR === 'true', agora = new Date();
const db = firestore();
if (!db) { console.log('Sem o segredo FIREBASE_SERVICE_ACCOUNT: nada a corrigir.'); process.exit(0); }
const emps = await db.lista('radar_empreendimentos');
const cidade = {};
for (const uf of Object.keys(UFS)) for (const m of municipiosUF(uf).lista) cidade[`${uf}|x-${m.chave.replace(/ /g, '-')}`] = m;
const prov = e => String(e.ibge || '').startsWith('x-');
const certa = e => prov(e) ? cidade[`${e.uf || 'MT'}|${e.ibge}`] : null;
const codigo = e => prov(e) ? certa(e)?.ibge || '' : String(e.ibge || '');
const vazio = v => v === undefined || v === null || v === '';
const revisado = e => !!(e.leadId || (e.revisao?.status && e.revisao.status !== 'pendente'));

const grupos = new Map();
for (const e of emps) if (e.razao && codigo(e)) { const k = `${slug(e.razao)}|${codigo(e)}`; grupos.set(k, [...(grupos.get(k) || []), e]); }

const copia = new Map(), gravar = new Map(), apagar = [];
const guarda = (col, d) => { const { id, ...dados } = d; copia.set(`${col}__${id}`, { colecao: col, idOriginal: id, dados, motivo: 'cidade provisória', em: agora }); };
const muda = (caminho, dados) => gravar.set(caminho, { ...(gravar.get(caminho) || {}), ...dados });

// ---------- 1) código e posição ----------
const provisorios = emps.filter(prov); let semCidade = 0, posicoes = 0;
for (const e of provisorios) {
  const m = certa(e); if (!m) { semCidade++; continue; }
  guarda('radar_empreendimentos', e);
  const novo = { ibge: m.ibge };
  if (!e.lat && m.centro) { [novo.lat, novo.lng] = m.centro; novo.coordFonte = 'municipio'; posicoes++; }
  muda(`radar_empreendimentos/${e.id}`, novo);
}

// ---------- 2) repetidos ----------
let juntados = 0, deixados = 0, ligados = 0; const feitos = new Set();
for (const e of provisorios) {
  if (feitos.has(e.id) || !e.razao || !codigo(e)) continue;
  const outros = grupos.get(`${slug(e.razao)}|${codigo(e)}`).filter(o => o !== e);
  if (!outros.some(o => !e.cnpj || !o.cnpj || o.cnpj === e.cnpj)) continue; // CNPJs diferentes: empresas diferentes
  const o = outros[0];
  // só junta par simples, sem dúvida; grupo maior ou dois registros revisados ficam para conferir à mão
  if (outros.length > 1 || (revisado(e) && revisado(o))) { deixados++; continue; }
  // o robô procura pelo CNPJ, então fica o registro cujo identificador é o CNPJ; sem isso, o que já tinha o código certo
  const eCnpj = x => /^\d{14}$/.test(x.id);
  const [fica, sai] = eCnpj(e) && !eCnpj(o) ? [e, o] : [o, e];
  feitos.add(e.id); feitos.add(o.id); juntados++;
  guarda('radar_empreendimentos', fica); guarda('radar_empreendimentos', sai);
  const n = { ibge: codigo(e) };
  for (const k of ['razao', 'fantasia', 'municipio', 'cnpj', 'endereco', 'telefone', 'email', 'anp', 'categoria', 'revisao', 'leadId']) if (vazio(fica[k]) && !vazio(sai[k])) n[k] = sai[k];
  if (revisado(sai)) for (const k of ['revisao', 'leadId']) if (!vazio(sai[k])) n[k] = sai[k];
  if (sai.lat && (!fica.lat || (fica.coordFonte === 'municipio' && sai.coordFonte !== 'municipio'))) Object.assign(n, { lat: sai.lat, lng: sai.lng, coordFonte: sai.coordFonte });
  n.eventos = [...new Set([...(fica.eventos || []), ...(sai.eventos || [])])];
  const une = (a, b) => [...new Map([...(b || []), ...(a || [])].map(x => [x.id, x])).values()].sort((x, y) => String(y.data).localeCompare(String(x.data)));
  n.docs = une(fica.docs, sai.docs).slice(0, 30); n.processos = une(fica.processos, sai.processos).slice(0, 15);
  if (sai.ultimaData && (!fica.ultimaData || sai.ultimaData > fica.ultimaData)) Object.assign(n, { ultimaData: sai.ultimaData, ultimoEvento: sai.ultimoEvento, situacao: sai.situacao });
  if (sai.primeiraData && (!fica.primeiraData || sai.primeiraData < fica.primeiraData)) n.primeiraData = sai.primeiraData;
  if (sai.identificado && (!fica.identificado || sai.identificado < fica.identificado)) n.identificado = sai.identificado;
  n.pendentes = ['razao', 'cnpj', 'municipio', 'endereco'].filter(k => vazio(n[k] ?? fica[k]));
  muda(`radar_empreendimentos/${fica.id}`, n); gravar.delete(`radar_empreendimentos/${sai.id}`);
  for (const col of ['radar_processos', 'radar_documentos', 'radar_historico', 'radar_alertas']) for (const d of await db.consulta(col, 'eid', sai.id)) { guarda(col, d); muda(`${col}/${d.id}`, { eid: fica.id }); ligados++; }
  apagar.push(`radar_empreendimentos/${sai.id}`);
}

console.log(`Com código provisório: ${provisorios.length} · sem cidade na lista: ${semCidade} · ganham posição no mapa: ${posicoes}`);
console.log(`Repetidos a juntar: ${juntados} · deixados para conferir à mão: ${deixados} · registros religados: ${ligados}`);
console.log(`Cópias: ${copia.size} · alterações: ${gravar.size} · remoções: ${apagar.length}`);
if (!aplicar) { console.log('Só o plano: nada foi gravado.'); process.exit(0); }

// ---------- 3) cópia, alteração e só então a remoção ----------
// cópia que já existe é a original de uma rodada anterior: não é trocada
const caminhos = [...copia.keys()].map(k => `radar_backup/${k}`);
const jaTem = await db.lista('radar_backup').then(l => new Set(l.map(d => `radar_backup/${d.id}`)));
await db.gravar(caminhos.filter(c => !jaTem.has(c)).map(c => ({ caminho: c, dados: copia.get(c.slice('radar_backup/'.length)) })));
const guardados = new Set((await db.lista('radar_backup')).map(d => `radar_backup/${d.id}`));
if (!caminhos.every(c => guardados.has(c))) throw new Error('A cópia não ficou completa: nada foi alterado.');
await db.gravar([...gravar].map(([caminho, dados]) => ({ caminho, dados, mesclar: true })));
if (apagar.length) await db.apagar(apagar);
console.log('Correção gravada.');
