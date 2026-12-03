// Robô que publica a verificação pública dos contratos aceitos (QR Code do contrato aceito → verificar.html#<código>).
// Para cada proposta com aceite registrado (ctAceite.hash) desde a última rodada, grava verificacoes/{32 primeiros do hash}
// só com o necessário para conferir: número, contratante, CNPJ, quem aceitou (CPF mascarado), quando, forma e o hash.
// A página de verificação lê esse documento sem login (regra: allow get). O id da proposta (link do cliente) não é publicado.
// Guarda até onde já publicou em config/verificacoes.ate. Com CONTAS_TESTE=true só lista.
import { firestore } from '../radar/firestore.mjs';

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const teste = process.env.CONTAS_TESTE === 'true';
const db = firestore();
if (!db) { log('Sem o segredo FIREBASE_SERVICE_ACCOUNT: nada a fazer.'); process.exit(0); }

const estado = (await db.get('config/verificacoes')) || {};
const desde = estado.ate instanceof Date ? estado.ate : new Date('2020-01-01T00:00:00Z');
const props = await db.consultaDepois('propostas', 'ctAceitoEm', desde, 300);
if (!props.length) { log('Nenhum aceite novo para publicar.'); process.exit(0); }

const dig = v => String(v || '').replace(/\D/g, '');
const cpfMasc = v => { const d = dig(v); return d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : ''; };
const cnpjFmt = v => { const d = dig(v); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : String(v || ''); };
const itens = []; let ate = desde;
for (const p of props) {
  if (p.ctAceitoEm instanceof Date && p.ctAceitoEm > ate) ate = p.ctAceitoEm;
  const r = p.ctAceite; if (!r || !/^[0-9a-f]{64}$/.test(r.hash || '')) continue;
  const rep = r.representante || {};
  itens.push({ caminho: `verificacoes/${r.hash.slice(0, 32)}`, dados: {
    numero: String(p.numero || r.numero || ''), cliente: String(r.contratante?.nome || p.cliente || ''), cnpj: cnpjFmt(r.contratante?.doc || p.cnpj),
    representante: String(rep.nome || p.ctAceitoNome || ''), cargo: String(rep.cargo || p.ctAceitoCargo || ''), cpf: cpfMasc(rep.cpf || p.ctAceitoCpf),
    em: r.emCliente ? new Date(r.emCliente) : (p.ctAceitoEm || null), fuso: String(r.fuso || ''), local: String(r.local || ''),
    forma: r.simples ? 'simples' : 'completo', hash: r.hash, contratoSha256: String(r.contratoSha256 || ''), publicadoEm: new Date() } });
}
log(`${props.length} aceite(s) desde ${desde.toISOString()}; ${itens.length} com registro para publicar: ${itens.map(i => i.dados.numero).join(', ')}`);
if (teste) { log('Modo de teste: nada foi gravado.'); process.exit(0); }
if (itens.length) await db.gravar(itens);
await db.gravar([{ caminho: 'config/verificacoes', dados: { ate, atualizado: new Date() }, mesclar: true }]);
log(`${itens.length} verificação(ões) publicada(s). Próxima rodada a partir de ${ate.toISOString()}.`);
