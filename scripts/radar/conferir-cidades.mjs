// Conferência (só leitura) dos empreendimentos do Radar gravados com código de cidade provisório ("x-nome-da-cidade"),
// usado até 23/12/2026 quando o site do IBGE não respondia. Conta quantos são, quantos têm a cidade certa na lista do
// projeto e quantos têm outro registro da mesma empresa na mesma cidade. Não grava nada e só mostra números (o log é público).
// Uso: Actions > Radar de novos postos > Run workflow > "Códigos de cidade provisórios" > conferir.
import { firestore } from './firestore.mjs';
import { municipiosUF, UFS } from './municipios.mjs';
import { slug } from './classificar.mjs';

const db = firestore();
if (!db) { console.log('Sem o segredo FIREBASE_SERVICE_ACCOUNT: nada a conferir.'); process.exit(0); }
const emps = await db.lista('radar_empreendimentos');
const codigo = {}; // UF + código provisório -> código do IBGE
for (const uf of Object.keys(UFS)) for (const m of municipiosUF(uf).lista) codigo[`${uf}|x-${m.chave.replace(/ /g, '-')}`] = m.ibge;
const prov = e => String(e.ibge || '').startsWith('x-');
const certo = e => prov(e) ? codigo[`${e.uf || 'MT'}|${e.ibge}`] || '' : String(e.ibge || '');

const provisorios = emps.filter(prov), grupos = new Map();
for (const e of emps) if (e.razao && certo(e)) { const k = `${slug(e.razao)}|${certo(e)}`; grupos.set(k, [...(grupos.get(k) || []), e]); }
const outros = e => e.razao && certo(e) ? grupos.get(`${slug(e.razao)}|${certo(e)}`).filter(o => o !== e) : [];
// CNPJs diferentes são empresas diferentes (matriz e filial, por exemplo)
const mesmo = (a, b) => !a.cnpj || !b.cnpj || a.cnpj === b.cnpj;
const dups = provisorios.filter(e => outros(e).some(o => mesmo(e, o)));
const n = (l, f) => l.filter(f).length;
const porUF = l => Object.entries(l.reduce((s, e) => ({ ...s, [e.uf || '?']: (s[e.uf || '?'] || 0) + 1 }), {})).map(([u, q]) => `${u} ${q}`).join(', ') || 'nenhum';

console.log(`Empreendimentos: ${emps.length}`);
console.log(`Com código de cidade provisório: ${provisorios.length} (${porUF(provisorios)})`);
console.log(`  a lista do projeto tem o código certo: ${n(provisorios, certo)} · sem correspondência: ${n(provisorios, e => !certo(e))}`);
console.log(`  com CNPJ: ${n(provisorios, e => e.cnpj)} · sem coordenada: ${n(provisorios, e => !e.lat)} · código provisório também no identificador: ${n(provisorios, e => e.id.includes('-x-'))}`);
console.log(`  já revisados: ${n(provisorios, e => e.revisao?.status && e.revisao.status !== 'pendente')} · com lead: ${n(provisorios, e => e.leadId)}`);
console.log(`Possíveis duplicados (mesma empresa e cidade, sem CNPJs diferentes): ${dups.length} (${porUF(dups)})`);
console.log(`  o outro registro já tem o código certo: ${n(dups, e => outros(e).some(o => mesmo(e, o) && !prov(o)))} · revisados ou com lead: ${n(dups, e => e.leadId || (e.revisao?.status && e.revisao.status !== 'pendente'))}`);
for (const d of ['2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23']) {
  const l = emps.filter(e => e.identificado && new Date(e.identificado).toISOString().startsWith(d));
  console.log(`Identificados em ${d} (UTC): ${l.length} · com código provisório: ${n(l, prov)}`);
}
