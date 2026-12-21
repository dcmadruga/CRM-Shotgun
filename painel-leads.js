// Painel de Leads: entrada de leads, conversão em proposta e contrato, origem, região, perdas e o que está atrasado.
// Quem vê o quê (as mesmas regras do Painel Financeiro):
//   ADM: tudo, com filtro por revenda (ranking de vendedores e de revendas).
//   Gerente da revenda: a própria equipe (ranking dos vendedores da revenda, sem o ranking de revendas).
//   Vendedor: só os próprios leads (sem rankings, porque as regras do banco não deixam ler os leads dos outros).
// Definições:
//   Novo lead: lead do CRM (crm/{id}, tipo 'lead') criado no período. Lead automático (criado pelo app para uma proposta feita
//     direto, origem "Proposta direta") conta na data da proposta, não na data em que o app criou o lead.
//   Etapa do lead: a da proposta ligada a ele (mesma regra do funil do CRM), ou a do próprio lead (Lead, Qualificado, Perdido).
//   Virou proposta: dos novos leads do período, os que já têm proposta enviada ao cliente (ou aprovada, ou contrato).
//   Contrato enviado: dos novos leads do período, os que já têm contrato gerado e enviado ao cliente (ou aceito).
//   Virou contrato: dos novos leads do período, os que já têm contrato aceito.
//   Trabalhado: lead com alguma ação no período: criado, anotação no histórico ou demonstração realizada.
//   Trabalho de rua (Roteiro, roteiro.js): visitas registradas nos roteiros com data no período (paradas[i].visita.saiu).
//     Conversa = falou com dono, gerente ou funcionário. Leads das visitas = leads ligados às visitas (visita.leadId);
//     proposta e contrato contam esses leads pela etapa de hoje. Km = soma dos km dos roteiros com visita no período.
//   Atrasado: lead ainda aberto (sem proposta e não perdido) com próximo contato antes de hoje. Não depende do período.
// Os dados só são lidos quando a tela abre pela primeira vez.
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pct = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'percent', maximumFractionDigits: 0 });
  const num = n => (Number(n) || 0).toLocaleString('pt-BR');
  const dig = v => String(v || '').replace(/\D/g, '');
  const dt = ts => ts && ts.toDate ? ts.toDate() : ts && ts.seconds ? new Date(ts.seconds * 1000) : ts instanceof Date ? ts : typeof ts === 'string' && ts ? new Date(ts) : null;
  const iso = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const dIso = s => { const [y, m, d] = String(s || '').split('-').map(Number); return y ? new Date(y, m - 1, d) : null; };
  const fmtD = s => { const d = dIso(s); return d ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '') : ''; };
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const PERIODOS = [{ id: 'mes', nome: 'Este mês' }, { id: 'ant', nome: 'Mês passado' }, { id: 'tri', nome: 'Trimestre' }, { id: 'ano', nome: 'Este ano' }, { id: '12m', nome: '12 meses' }];
  const METRICAS = [{ id: 'trab', nome: 'Trabalhados' }, { id: 'novos', nome: 'Novos' }, { id: 'prop', nome: 'Propostas' }, { id: 'ctenv', nome: 'Contratos enviados' }, { id: 'contr', nome: 'Contratos aceitos' }, { id: 'conv', nome: '% Conversão' }];
  const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];

  let F = null, db = null, perfil = null, admin = false, gerente = false, soLer = false;
  let rots = [], rotErro = false, crm = [], props = [], usuarios = {}, revendas = {}, fotos = {}, unsubs = [], carregado = false, carregando = false, okC = false, okP = false;
  let leads = [], periodo = 'mes', metrica = 'trab', fRev = '', agora = () => new Date();

  /* ---------- Períodos (iguais aos do Painel Financeiro) ---------- */
  function intervalo(id, ref) {
    const y = ref.getFullYear(), m = ref.getMonth();
    if (id === 'mes') return [new Date(y, m, 1), new Date(y, m + 1, 1)];
    if (id === 'ant') return [new Date(y, m - 1, 1), new Date(y, m, 1)];
    if (id === 'tri') { const t = Math.floor(m / 3) * 3; return [new Date(y, t, 1), new Date(y, t + 3, 1)]; }
    if (id === 'ano') return [new Date(y, 0, 1), new Date(y + 1, 0, 1)];
    return [new Date(y, m - 11, 1), new Date(y, m + 1, 1)];
  }
  function anterior(id, ref) {
    const [a, b] = intervalo(id, ref), meses = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
    const ini = new Date(a.getFullYear(), a.getMonth() - meses, 1);
    if (ref >= a && ref < b) { const fim = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + Math.floor((ref - a) / 864e5) + 1); return [ini, fim < a ? fim : a]; }
    return [ini, a];
  }
  const emAndamento = (id, ref) => { const [a, b] = intervalo(id, ref); return ref >= a && ref < b && id !== '12m'; };
  const nomeAnterior = { mes: 'mês anterior', ant: 'mês anterior', tri: 'trimestre anterior', ano: 'ano anterior', '12m': '12 meses anteriores' };
  const dentro = (d, [a, b]) => !!d && d >= a && d < b;

  /* ---------- Lead + proposta ---------- */
  const normNome = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\b(ltda|me|epp|eireli|s\/?a)\b/g, '').replace(/[^a-z0-9]/g, '');
  const chave = (cnpj, nome) => dig(cnpj).length === 14 ? dig(cnpj) : 'n' + normNome(nome);
  const etapaProp = p => p.ctAceitoEm ? 'contrato' : p.status === 'aprovada' ? 'aprovada' : p.crmPerdida ? 'perdido' : p.pendenteEnvio === true ? 'salva' : 'enviada';
  const ORDEM = { perdido: 0, lead: 1, qualificado: 2, salva: 3, enviada: 4, aprovada: 5, contrato: 6 };
  const enviadaJa = p => !(p.pendenteEnvio === true && p.status !== 'aprovada' && !p.ctAceitoEm);
  const ufDe = x => { const m = String(x.cidade || '').trim().match(/[-\/,]\s*([A-Za-z]{2})$/); const uf = (m ? m[1] : x.anp?.uf || x.uf || '').toUpperCase(); return UFS.includes(uf) ? uf : ''; };
  const cidadeDe = x => String(x.cidade || x.anp?.cidade || '').replace(/\s*[-\/,]\s*[A-Za-z]{2}$/, '').trim();
  const fantasia = l => { const f = String(l.fantasia || '').trim(); return f && normNome(f) !== normNome(l.empresa) ? f : ''; };
  const revDe = uid => usuarios[uid]?.revenda || '';
  const nomeDe = (uid, x) => usuarios[uid]?.nome || x?.vendedor || 'Sem nome';
  const nomeRev = rid => rid ? revendas[rid]?.nome || 'Revenda' : 'Sem revenda';
  const aberta = d => !d.status || d.status === 'agendada' || d.status === 'confirmada';

  // Junta cada lead com a(s) proposta(s) dele e calcula a etapa e a data de entrada
  function montar() {
    const porLead = new Map(), porChave = new Map();
    props.forEach(p => {
      if (p.leadId) { if (!porLead.has(p.leadId)) porLead.set(p.leadId, []); porLead.get(p.leadId).push(p); }
      const k = chave(p.cnpj, p.cliente); if (!porChave.has(k)) porChave.set(k, []); porChave.get(k).push(p);
    });
    leads = crm.filter(d => d.tipo === 'lead').map(l => {
      const ps = [...(porLead.get(l.id) || []), ...(porChave.get(chave(l.cnpj, l.empresa)) || []), ...props.filter(p => p.id === l.propostaId)];
      const vistos = new Set(), lista = ps.filter(p => !vistos.has(p.id) && vistos.add(p.id));
      // Proposta mais avançada (uma perdida só vale se todas forem)
      const melhor = lista.slice().sort((a, b) => ORDEM[etapaProp(b)] - ORDEM[etapaProp(a)])[0];
      const etapa = melhor ? etapaProp(melhor) : ['lead', 'qualificado', 'perdido'].includes(l.etapa) ? l.etapa : 'lead';
      let criado = dt(l.criado) || agora();
      if (l.auto || l.origem === 'Proposta direta') { const dp = lista.map(p => dt(p.criado)).filter(Boolean).sort((a, b) => a - b)[0]; if (dp && dp < criado) criado = dp; }
      const motivo = etapa === 'perdido' ? (melhor ? melhor.crmMotivo : l.motivo) || 'Sem motivo' : '';
      return { l, id: l.id, owner: l.owner, criado, etapa, prop: melhor || null, enviada: !!melhor && enviadaJa(melhor) && etapa !== 'salva', motivo,
        aberto: !melhor && etapa !== 'perdido', origem: l.origem || 'Sem origem', uf: ufDe(l) || (melhor ? ufDe(melhor) : ''), cidade: cidadeDe(l) || (melhor ? cidadeDe(melhor) : ''),
        porte: l.anp?.porte || '', demos: (Array.isArray(l.demos) ? l.demos : []).filter(d => d && d.data), notas: Array.isArray(l.notas) ? l.notas : [] };
    });
  }
  const visiveis = () => leads.filter(x => !fRev || revDe(x.owner) === fRev);
  const trabalhado = (x, iv) => dentro(x.criado, iv) || x.notas.some(n => dentro(dt(n.em), iv)) || x.demos.some(d => d.status === 'realizada' && dentro(dIso(d.data), iv));

  function resumo(lista, iv) {
    const novos = lista.filter(x => dentro(x.criado, iv));
    const qual = novos.filter(x => ORDEM[x.etapa] >= ORDEM.qualificado || (x.etapa === 'perdido' && x.prop)).length;
    const prop = novos.filter(x => x.enviada).length, aprov = novos.filter(x => ['aprovada', 'contrato'].includes(x.etapa)).length;
    const ctenv = novos.filter(x => x.etapa === 'contrato' || !!x.prop?.ctEm).length;
    const contr = novos.filter(x => x.etapa === 'contrato').length, perd = novos.filter(x => x.etapa === 'perdido').length;
    const demosReal = lista.reduce((s, x) => s + x.demos.filter(d => d.status === 'realizada' && dentro(dIso(d.data), iv)).length, 0);
    const trab = lista.filter(x => trabalhado(x, iv)).length;
    return { novos: novos.length, qual, prop, aprov, ctenv, contr, perd, demosReal, trab, lista: novos,
      convProp: novos.length ? prop / novos.length : 0, conv: novos.length ? contr / novos.length : 0 };
  }
  function porVendedor(lista, iv) {
    const g = new Map();
    lista.forEach(x => { if (!x.owner) return; if (!g.has(x.owner)) g.set(x.owner, []); g.get(x.owner).push(x); });
    return [...g.entries()].map(([uid, xs]) => ({ uid, nome: nomeDe(uid, xs[0].l), rev: revDe(uid), ...resumo(xs, iv), atras: xs.filter(atrasado).length })).filter(v => v.novos || v.trab);
  }
  function porRevenda(vends) {
    const g = new Map();
    vends.forEach(v => {
      if (!g.has(v.rev)) g.set(v.rev, { rid: v.rev, nome: nomeRev(v.rev), novos: 0, prop: 0, ctenv: 0, contr: 0, trab: 0, vendedores: 0 });
      const r = g.get(v.rev); r.novos += v.novos; r.prop += v.prop; r.ctenv += v.ctenv; r.contr += v.contr; r.trab += v.trab; r.vendedores++;
    });
    return [...g.values()].map(r => ({ ...r, conv: r.novos ? r.contr / r.novos : 0 }));
  }
  const valor = (x, m) => x[m];
  const fmtMetrica = (x, m) => m === 'conv' ? pct(x.conv) : num(x[m]);
  const ordenar = (l, m) => l.slice().filter(x => m !== 'conv' || x.novos > 0).sort((a, b) => valor(b, m) - valor(a, m) || b.contr - a.contr || b.novos - a.novos || String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  const hojeIso = () => iso(agora());
  const atrasado = x => x.aberto && x.l.prox && x.l.prox < hojeIso();

  /* ---------- Trabalho de rua (Roteiro) ---------- */
  const FALOU = ['dono', 'gerente', 'func'];
  function rua(lista, iv) {
    const porId = new Map(lista.map(x => [x.id, x]));
    const g = new Map(), tot = { visitas: 0, conversas: 0, novos: 0, leads: new Set(), km: 0, roteiros: 0 };
    rots.filter(r => (!fRev || revDe(r.owner) === fRev) && dentro(dIso(r.data), iv)).forEach(r => {
      const vs = (r.paradas || []).filter(p => p.visita && p.visita.saiu);
      if (!vs.length) return;
      if (!g.has(r.owner)) g.set(r.owner, { uid: r.owner, nome: nomeDe(r.owner, r), visitas: 0, conversas: 0, novos: 0, leads: new Set(), km: 0, roteiros: 0 });
      [tot, g.get(r.owner)].forEach(o => {
        o.roteiros++; o.km += Number(r.km) || 0; o.visitas += vs.length;
        vs.forEach(p => { if (FALOU.includes(p.visita.com)) o.conversas++; if (p.visita.leadNovo) o.novos++; if (p.visita.leadId) o.leads.add(p.visita.leadId); });
      });
    });
    const fecha = o => { const xs = [...o.leads].map(id => porId.get(id)).filter(Boolean); return { ...o, nLeads: o.leads.size, prop: xs.filter(x => x.enviada || ['aprovada', 'contrato'].includes(x.etapa)).length, contr: xs.filter(x => x.etapa === 'contrato').length }; };
    return { tot: fecha(tot), vends: [...g.values()].map(fecha).sort((a, b) => b.visitas - a.visitas || String(a.nome).localeCompare(String(b.nome), 'pt-BR')) };
  }
  function ruaHtml(lista, iv) {
    if (rotErro) return '<p class="finvazio">Não foi possível ler os roteiros (as regras do Roteiro já foram publicadas?).</p>';
    const { tot: t, vends } = rua(lista, iv);
    if (!t.visitas) return '<p class="finvazio">Nenhuma visita registrada no Roteiro neste período.</p>';
    const fim = Math.min(Date.now(), iv[1]), semanas = Math.max(1, (fim - iv[0]) / (7 * 864e5));
    const et = [{ n: 'Visitas', v: t.visitas }, { n: 'Conversas', v: t.conversas }, { n: 'Leads das visitas', v: t.nLeads }, { n: 'Proposta enviada', v: t.prop }, { n: 'Contrato aceito', v: t.contr }], max = t.visitas || 1;
    const kmTxt = n => `${num(Math.round(n))} km`;
    return `<div class="plruak"><div><b>${(t.visitas / semanas).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</b><small>visitas por semana</small></div><div><b>${num(t.novos)}</b><small>leads novos na rua</small></div><div><b>${kmTxt(t.km)}</b><small>rodados em ${num(t.roteiros)} ${t.roteiros === 1 ? 'roteiro' : 'roteiros'}</small></div><div><b>${t.contr ? kmTxt(t.km / t.contr) : '–'}</b><small>por contrato fechado</small></div></div>
      <div class="finfunil plfunil">${et.map((e, i) => `<div class="finfet"><span class="finfnome">${e.n}</span><span class="finfbar"><i style="width:${Math.max(e.v ? 6 : 0, e.v / max * 100).toFixed(1)}%"></i></span><b>${num(e.v)}</b><small>${i === 0 ? '100%' : pct(e.v / max)}</small></div>`).join('')}</div>
      <p class="finnota">Das ${num(t.visitas)} visitas, ${pct(t.conversas / max)} tiveram conversa. ${t.nLeads === 1 ? 'O lead ligado às visitas' : `Dos ${num(t.nLeads)} leads ligados às visitas,`} ${num(t.prop)} já ${t.prop === 1 ? 'recebeu' : 'receberam'} proposta e ${num(t.contr)} ${t.contr === 1 ? 'fechou' : 'fecharam'} contrato.</p>
      ${(admin || gerente) && vends.length ? `<div class="plruat" role="table" aria-label="Trabalho de rua por vendedor"><div class="plruah" role="row"><span role="columnheader">Vendedor</span><span role="columnheader">Visitas</span><span role="columnheader">Conversas</span><span role="columnheader" title="Leads novos criados nas visitas">Novos</span><span role="columnheader" title="Leads das visitas com proposta enviada">Prop.</span><span role="columnheader" title="Leads das visitas com contrato aceito">Contr.</span><span role="columnheader">Km</span></div>${vends.map(v => `<div role="row"><span role="cell" title="${esc(v.nome)}">${avatar(v.uid, v.nome, 'mini')}${esc(v.nome)}</span><span role="cell">${num(v.visitas)}</span><span role="cell">${num(v.conversas)}</span><span role="cell">${num(v.novos)}</span><span role="cell">${num(v.prop)}</span><span role="cell">${num(v.contr)}</span><span role="cell">${num(Math.round(v.km))}</span></div>`).join('')}</div>` : ''}`;
  }

  /* ---------- Desenho ---------- */
  const iniciais = n => String(n || '?').trim().split(/\s+/).filter(Boolean).map(s => s[0]).slice(0, 2).join('').toUpperCase() || '?';
  const avatar = (uid, nome, cls = '') => fotos[uid] ? `<span class="finav ${cls}"><img src="${esc(fotos[uid])}" alt=""></span>` : `<span class="finav ${cls}" aria-hidden="true">${esc(iniciais(nome))}</span>`;
  const avatarRev = (rid, nome) => {
    const r = revendas[rid] || {}, claroTema = document.documentElement.getAttribute('data-theme') === 'light';
    const usaClaro = r.logoClaro && (claroTema || !r.logo), src = usaClaro ? r.logoClaro : r.logo;
    return src ? `<span class="finav rev logo${usaClaro ? ' claro' : ''}" title="${esc(nome)}"><img src="${esc(src)}" alt=""></span>` : `<span class="finav rev" aria-hidden="true">${esc(iniciais(nome))}</span>`;
  };
  // base: para as taxas (p.p.), quantos leads havia no período anterior; sem nenhum, não há com o que comparar
  function delta(atual, antes, tipo, base) {
    if (tipo === 'pp' && !base) return atual ? '<small class="findelta neutro">sem leads no período anterior</small>' : '<small class="findelta neutro">sem movimento</small>';
    if (!antes && !atual) return '<small class="findelta neutro">sem movimento</small>';
    if (!antes && tipo !== 'pp') return '<small class="findelta sobe">novo no período</small>';
    const d = tipo === 'pp' ? (atual - antes) * 100 : (atual - antes) / antes * 100;
    const txt = tipo === 'pp' ? `${d > 0 ? '+' : ''}${Math.round(d)} p.p.` : `${d > 0 ? '+' : ''}${Math.round(d)}%`;
    const cls = Math.round(d) > 0 ? 'sobe' : Math.round(d) < 0 ? 'desce' : 'neutro';
    const seta = cls === 'sobe' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 7-7 7 7M12 19V5"/></svg>' : cls === 'desce' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14m7-7-7 7-7-7"/></svg>' : '';
    return `<small class="findelta ${cls}">${seta}${txt} <span>vs. ${nomeAnterior[periodo]}${emAndamento(periodo, agora()) ? ' (até o mesmo dia)' : ''}</span></small>`;
  }
  const IC = {
    novo: '<path d="M2 21a8 8 0 0 1 13.292-6"/><circle cx="10" cy="8" r="5"/><path d="M19 16v6"/><path d="M22 19h-6"/>',
    env: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
    ace: '<path d="M21.801 10A10 10 0 1 1 17 3.335"/><path d="m9 11 3 3L22 4"/>',
    demo: '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
    atras: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/>'
  };
  const ic = d => `<svg class="finic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

  function kpis(r, a, lista) {
    const tile = (cls, icone, rot, val, sub, dl, tip) => `<div class="finkpi ${cls}" title="${esc(tip)}"><span class="finkpirot">${ic(icone)}${rot}</span><b>${val}</b>${sub ? `<small class="finkpisub">${sub}</small>` : ''}${dl}</div>`;
    const orig = contar(r.lista, x => x.origem)[0];
    const atras = lista.filter(atrasado), semana = iso(new Date(agora().getFullYear(), agora().getMonth(), agora().getDate() + 7));
    const vencem = lista.filter(x => x.aberto && x.l.prox && x.l.prox >= hojeIso() && x.l.prox < semana).length;
    const prox = lista.reduce((s, x) => s + x.demos.filter(d => aberta(d) && d.data >= hojeIso()).length, 0);
    return tile('hero', IC.novo, 'Novos leads', num(r.novos), orig ? `mais vindos de ${esc(orig.k)} (${num(orig.n)})` : 'nenhum lead novo ainda', delta(r.novos, a.novos), 'Leads cadastrados no CRM no período')
      + tile('', IC.env, 'Viraram proposta', pct(r.convProp), `${num(r.prop)} de ${num(r.novos)} novos leads`, delta(r.convProp, a.convProp, 'pp', a.novos), 'Dos leads novos do período, quantos já receberam proposta')
      + tile('', IC.ace, 'Viraram contrato', pct(r.conv), `${num(r.contr)} de ${num(r.novos)} novos leads`, delta(r.conv, a.conv, 'pp', a.novos), 'Dos leads novos do período, quantos já aceitaram o contrato')
      + tile('', IC.demo, 'Demonstrações feitas', num(r.demosReal), `${num(prox)} agendada${prox === 1 ? '' : 's'} pela frente`, delta(r.demosReal, a.demosReal), 'Demonstrações com resultado "realizada" no período')
      + tile(atras.length ? 'alerta' : '', IC.atras, 'Contatos atrasados', num(atras.length), `${num(vencem)} vence${vencem === 1 ? '' : 'm'} nos próximos 7 dias`, '<small class="findelta neutro">agora, independe do período</small>', 'Leads abertos com o próximo contato vencido');
  }

  function funil(r) {
    const et = [{ n: 'Novos leads', v: r.novos }, { n: 'Qualificados', v: r.qual }, { n: 'Proposta enviada', v: r.prop }, { n: 'Aprovada', v: r.aprov }, { n: 'Contrato aceito', v: r.contr }];
    const max = r.novos || 1;
    return `<div class="finfunil plfunil">${et.map((e, i) => `<div class="finfet">
      <span class="finfnome">${e.n}</span>
      <span class="finfbar"><i style="width:${Math.max(e.v ? 6 : 0, e.v / max * 100).toFixed(1)}%"></i></span>
      <b>${num(e.v)}</b>
      <small>${i === 0 ? '100%' : pct(e.v / max)}</small>
    </div>`).join('')}</div>
    <p class="finnota">${r.novos ? `Dos ${num(r.novos)} leads que entraram no período, ${pct(r.convProp)} já receberam proposta e ${pct(r.conv)} fecharam contrato.${r.perd ? ` <span class="plperd">${num(r.perd)} perdido${r.perd === 1 ? '' : 's'}.</span>` : ''}` : 'Nenhum lead entrou no período ainda.'}</p>`;
  }

  function tendencia(lista) {
    const ref = agora(), iv = intervalo(periodo, ref), meses = [];
    for (let i = 11; i >= 0; i--) { const a = new Date(ref.getFullYear(), ref.getMonth() - i, 1); meses.push([a, new Date(a.getFullYear(), a.getMonth() + 1, 1)]); }
    const dados = meses.map(mm => ({ mm, ...resumo(lista, mm) }));
    const max = Math.max(...dados.map(d => d.novos)) || 1, passo = max <= 10 ? 5 : max <= 50 ? 10 : max <= 100 ? 25 : Math.pow(10, Math.floor(Math.log10(max)));
    const topo = Math.ceil(max / passo) * passo || 1;
    const grade = [topo, topo / 2, 0].map(v => `<span style="bottom:${v / topo * 100}%"><small>${num(v)}</small></span>`).join('');
    return `<div class="fintend pltend" role="img" aria-label="Novos leads por mês, últimos 12 meses">
      <div class="fingrade">${grade}</div>
      <div class="fincols">${dados.map(d => {
        const sel = d.mm[0] >= iv[0] && d.mm[0] < iv[1];
        const tip = `${MESES[d.mm[0].getMonth()]}/${String(d.mm[0].getFullYear()).slice(2)}|${num(d.novos)} novo${d.novos === 1 ? '' : 's'}|${num(d.prop)} com proposta · ${num(d.contr)} contrato${d.contr === 1 ? '' : 's'}`;
        return `<div class="fincol${sel ? ' sel' : ''}" data-tip="${esc(tip)}" tabindex="0"><span class="fincolbar" style="height:${(d.novos / topo * 100).toFixed(1)}%"><i style="height:${d.novos ? (d.prop / d.novos * 100).toFixed(1) : 0}%"></i></span><small>${MESES[d.mm[0].getMonth()]}</small></div>`;
      }).join('')}</div>
    </div>
    <p class="finnota plleg"><span class="plq a"></span>novos leads <span class="plq b"></span>já com proposta</p>
    <table class="sr"><caption>Novos leads por mês</caption><tr><th>Mês</th><th>Novos</th><th>Com proposta</th><th>Contratos</th></tr>${dados.map(d => `<tr><td>${MESES[d.mm[0].getMonth()]}/${d.mm[0].getFullYear()}</td><td>${d.novos}</td><td>${d.prop}</td><td>${d.contr}</td></tr>`).join('')}</table>`;
  }

  function ranking(lista, m, tipo) {
    const l = ordenar(lista, m);
    if (!l.length) return `<p class="finvazio">${m === 'conv' ? 'Ninguém cadastrou lead no período.' : 'Sem movimento no período.'}</p>`;
    const max = Math.max(...l.map(x => valor(x, m)), m === 'conv' ? 1 : 0) || 1;
    return `<ol class="finrank plrank ${tipo}">${l.map((x, i) => `<li class="${i < 3 ? 'top' : ''}">
      <span class="finpos-n">${i + 1}</span>
      ${tipo === 'vend' ? avatar(x.uid, x.nome) : avatarRev(x.rid, x.nome)}
      <span class="finrnome"><b title="${esc(x.nome)}">${tipo === 'rev' && window.sgBandeirasHtml ? window.sgBandeirasHtml(revendas[x.rid]?.estados, 3) : ''}${esc(x.nome)}</b><small>${tipo === 'vend' ? (admin && !fRev ? esc(nomeRev(x.rev)) + ' · ' : '') : `${num(x.vendedores)} vendedor${x.vendedores === 1 ? '' : 'es'} · `}${num(x.novos)} novo${x.novos === 1 ? '' : 's'} · ${num(x.prop)} prop · ${num(x.contr)} contr${tipo === 'vend' && x.atras ? ` · <em class="platras">${num(x.atras)} atrasado${x.atras === 1 ? '' : 's'}</em>` : ''}</small></span>
      <span class="finbar" aria-hidden="true"><i style="width:${Math.max(2, valor(x, m) / max * 100).toFixed(1)}%"></i></span>
      <b class="finrval">${fmtMetrica(x, m)}</b>
    </li>`).join('')}</ol>`;
  }

  function contar(lista, fn) {
    const g = new Map();
    lista.forEach(x => { const k = fn(x); if (!k) return; if (!g.has(k)) g.set(k, { k, n: 0, contr: 0, prop: 0 }); const o = g.get(k); o.n++; if (x.etapa === 'contrato') o.contr++; if (x.enviada) o.prop++; });
    return [...g.values()].sort((a, b) => b.n - a.n || a.k.localeCompare(b.k, 'pt-BR'));
  }
  // Barras horizontais com valor e, opcionalmente, a conversão de cada linha
  function barras(l, vazio, conv, max) {
    if (!l.length) return `<p class="finvazio">${vazio}</p>`;
    const mx = max || Math.max(...l.map(o => o.n)) || 1;
    return `<ul class="plbar">${l.map(o => `<li>
      <span class="plbn" title="${esc(o.k)}">${esc(o.k)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>
      <span class="finbar"><i style="width:${Math.max(3, o.n / mx * 100).toFixed(1)}%"></i></span>
      <b>${num(o.n)}</b>${conv ? `<small class="plbc" title="viraram contrato">${o.n ? pct(o.contr / o.n) : '–'}</small>` : ''}
    </li>`).join('')}</ul>`;
  }
  function origens(r) {
    return `${barras(contar(r.lista, x => x.origem), 'Nenhum lead novo no período.', true)}${r.novos ? '<p class="finnota">À direita, quantos de cada origem já viraram contrato.</p>' : ''}`;
  }
  function regiao(r) {
    const ufs = contar(r.lista, x => x.uf || 'Sem estado').slice(0, 6);
    ufs.forEach(o => { const c = contar(r.lista.filter(x => (x.uf || 'Sem estado') === o.k), x => x.cidade).slice(0, 2).map(c => c.k); o.sub = c.join(', '); });
    const portes = contar(r.lista.filter(x => x.porte), x => x.porte), tot = portes.reduce((s, o) => s + o.n, 0);
    const porteHtml = tot ? `<div class="plporte"><small class="pltit">Porte (leads com posto na ANP)</small><div class="plstack">${portes.map((o, i) => `<i class="c${i % 4}" style="flex:${o.n}" title="${esc(o.k)}: ${num(o.n)}"></i>`).join('')}</div><div class="plstleg">${portes.map((o, i) => `<span><i class="c${i % 4}"></i>${esc(o.k)} <b>${num(o.n)}</b></span>`).join('')}</div></div>` : '';
    return barras(ufs, 'Nenhum lead novo no período.', false) + porteHtml;
  }
  function perdas(r) {
    const l = contar(r.lista.filter(x => x.etapa === 'perdido'), x => x.motivo);
    return l.length ? barras(l, '', false) + `<p class="finnota">${num(r.perd)} dos ${num(r.novos)} leads novos do período (${pct(r.perd / (r.novos || 1))}).</p>` : '<p class="finvazio">Nenhum lead perdido entre os novos do período.</p>';
  }
  function atencao(lista) {
    const h = hojeIso(), lim = iso(new Date(agora().getFullYear(), agora().getMonth(), agora().getDate() + 7));
    const nome = x => fantasia(x.l) || x.l.empresa || '(sem nome)';
    const dono = x => (admin || gerente) ? nomeDe(x.owner, x.l) : '';
    const dias = s => Math.round((dIso(h) - dIso(s)) / 864e5);
    const atr = lista.filter(atrasado).sort((a, b) => a.l.prox.localeCompare(b.l.prox));
    const dms = [];
    lista.forEach(x => x.demos.forEach(d => { if (aberta(d) && d.data >= h && d.data < lim) dms.push({ x, d }); }));
    dms.sort((a, b) => (a.d.data + a.d.hora).localeCompare(b.d.data + b.d.hora));
    const linha = (x, esq, dir, cls) => `<li><button type="button" class="plitem" data-lead="${esc(x.id)}"><span><b title="${esc(nome(x))}">${esc(nome(x))}</b><small>${esc([esq, dono(x)].filter(Boolean).join(' · '))}</small></span><span class="pltag ${cls}">${dir}</span></button></li>`;
    const mais = (n, l) => l > n ? `<li class="plmais">+ ${num(l - n)} na lista do CRM</li>` : '';
    return `<div class="platen">
      <div><small class="pltit">Próximo contato vencido <b>${num(atr.length)}</b></small>${atr.length ? `<ul class="pllista">${atr.slice(0, 5).map(x => linha(x, `${x.origem}${x.l.prox ? ' · era ' + fmtD(x.l.prox) : ''}`, `${dias(x.l.prox)} dia${dias(x.l.prox) === 1 ? '' : 's'}`, 'atr')).join('')}${mais(5, atr.length)}</ul>` : '<p class="finvazio">Nenhum contato atrasado. Bom trabalho.</p>'}</div>
      <div><small class="pltit">Demonstrações nos próximos 7 dias <b>${num(dms.length)}</b></small>${dms.length ? `<ul class="pllista">${dms.slice(0, 5).map(({ x, d }) => linha(x, d.formato === 'presencial' ? 'Presencial' : 'Online', `${d.data === h ? 'hoje' : DIAS[dIso(d.data).getDay()] + ' ' + d.data.slice(8, 10) + '/' + d.data.slice(5, 7)} · ${esc(d.hora || '')}`, 'demo')).join('')}${mais(5, dms.length)}</ul>` : '<p class="finvazio">Nenhuma demonstração marcada para a semana.</p>'}</div>
    </div>`;
  }

  function desenhar() {
    const v = $('viewLeadP'); if (!v || v.hidden || !perfil) return;
    const ref = agora(), iv = intervalo(periodo, ref), ivA = anterior(periodo, ref), lista = visiveis();
    const r = resumo(lista, iv), a = resumo(lista, ivA);
    document.querySelectorAll('#plPer button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.per === periodo)));
    const mesTxt = d => `${MESES[d.getMonth()]}/${d.getFullYear()}`, fimIv = new Date(iv[1] - 1);
    $('plSub').textContent = `${admin ? (fRev ? nomeRev(fRev) : 'Todas as revendas') : gerente ? 'Equipe ' + (nomeRev(perfil.revenda) || '') : 'Seus leads'} · ${mesTxt(iv[0]) === mesTxt(fimIv) ? mesTxt(iv[0]) : mesTxt(iv[0]) + ' a ' + mesTxt(fimIv)}`;
    $('plKpis').innerHTML = carregado ? kpis(r, a, lista) : '<p class="finvazio">Carregando os leads…</p>';
    v.querySelectorAll('.fincard').forEach(c => { c.style.visibility = carregado ? '' : 'hidden'; });
    if (!carregado) return;
    $('plCardRank').hidden = !(admin || gerente);
    $('plCardRev').hidden = !admin || !!fRev;
    if (admin || gerente) {
      const vends = porVendedor(lista, iv);
      document.querySelectorAll('#plMet button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.met === metrica)));
      $('plRank').innerHTML = ranking(vends, metrica, 'vend');
      carregarFotos(vends.map(v => v.uid));
      if (admin && !fRev) $('plRev').innerHTML = ranking(porRevenda(vends), metrica, 'rev');
    }
    $('plFunil').innerHTML = funil(r);
    if ($('plRua')) $('plRua').innerHTML = ruaHtml(lista, iv);
    $('plTend').innerHTML = tendencia(lista);
    $('plOrigem').innerHTML = origens(r);
    $('plUf').innerHTML = regiao(r);
    $('plPerda').innerHTML = perdas(r);
    $('plAtencao').innerHTML = atencao(lista);
  }

  /* ---------- Dados ---------- */
  const parar = () => { unsubs.forEach(u => { try { u(); } catch (e) {} }); unsubs = []; };
  function aplicar() {
    if (!okC || !okP) return;
    props = props.filter(p => p.status !== 'substituida');
    if (window.sgViaUnica) props = window.sgViaUnica(props);
    montar(); carregado = true; desenhar();
  }
  const ouvir = (q, fn) => unsubs.push(F.onSnapshot(q, s => fn(s.docs.map(d => ({ id: d.id, ...d.data() }))), e => erro(e)));
  async function carregar() {
    if (carregado || carregando || !F || !perfil) return;
    carregando = true; parar();
    const cc = F.collection(db, 'crm'), pc = F.collection(db, 'propostas');
    try {
      if (admin) {
        const [us, rs] = await Promise.all([F.getDocs(F.collection(db, 'usuarios')), F.getDocs(F.collection(db, 'revendas')).catch(() => null)]);
        us.forEach(d => { const u = d.data(); usuarios[d.id] = { nome: u.nome || u.email || '', revenda: u.revenda || '' }; });
        if (rs) rs.forEach(d => { const b = d.data().base || {}, img = u => /^data:image\/(png|jpeg|webp);base64,/.test(String(u || '')) ? u : ''; revendas[d.id] = { nome: d.data().nome || '', logo: b.semLogo ? '' : img(b.logoRev), logoClaro: b.semLogo ? '' : img(b.logoRevClaro), estados: window.sgEstadosDaRevenda ? window.sgEstadosDaRevenda(d.data()) : [] }; });
        montarRevendas();
        const desde = new Date(); desde.setMonth(desde.getMonth() - 24, 1); desde.setHours(0, 0, 0, 0);
        ouvir(cc, l => { crm = l; okC = true; aplicar(); });
        ouvir(F.query(pc, F.where('criado', '>=', desde)), l => { props = l; okP = true; aplicar(); });
      } else if (gerente) {
        usuarios[perfil.uid] = { nome: perfil.nome || perfil.email || '', revenda: perfil.revenda || '' };
        let rnome = ''; try { const s = await F.getDoc(F.doc(db, 'revendas', perfil.revenda)); if (s.exists()) rnome = s.data().nome || ''; } catch (e) {}
        revendas[perfil.revenda] = { nome: rnome };
        const qs = await F.getDocs(F.query(F.collection(db, 'usuarios'), F.where('revenda', '==', perfil.revenda)));
        qs.forEach(d => { if (!d.data().excluido) usuarios[d.id] = { nome: d.data().nome || d.data().email || '', revenda: perfil.revenda }; });
        const uids = Object.keys(usuarios), pc2 = {}, pp2 = {}, partes = Math.ceil(uids.length / 30);
        // Os da equipe só entram com cliente nos Estados de atuação da revenda (os do próprio gerente entram todos)
        const naArea = l => l.filter(x => x.owner === perfil.uid || !window.sgNaAtuacao || window.sgNaAtuacao(x, perfil.estados));
        for (let i = 0; i < uids.length; i += 30) {
          const k = i, grupo = uids.slice(i, i + 30);
          ouvir(F.query(cc, F.where('owner', 'in', grupo)), l => { pc2[k] = naArea(l); crm = Object.values(pc2).flat(); okC = Object.keys(pc2).length === partes; aplicar(); });
          ouvir(F.query(pc, F.where('owner', 'in', grupo)), l => { pp2[k] = naArea(l); props = Object.values(pp2).flat(); okP = Object.keys(pp2).length === partes; aplicar(); });
        }
      } else {
        usuarios[perfil.uid] = { nome: perfil.nome || perfil.email || '', revenda: perfil.revenda || '' };
        ouvir(F.query(cc, F.where('owner', '==', perfil.uid)), l => { crm = l; okC = true; aplicar(); });
        ouvir(F.query(pc, F.where('owner', '==', perfil.uid)), l => { props = l; okP = true; aplicar(); });
      }
      ouvirRoteiros();
    } catch (e) { erro(e); }
    carregando = false;
  }
  function ouvirRoteiros() {
    const rc = F.collection(db, 'roteiros'), desde = new Date(); desde.setMonth(desde.getMonth() - 24, 1);
    const q = admin ? F.query(rc, F.where('data', '>=', iso(desde))) : gerente && perfil.revenda ? F.query(rc, F.where('revenda', '==', perfil.revenda)) : F.query(rc, F.where('owner', '==', perfil.uid));
    unsubs.push(F.onSnapshot(q, s => { rots = s.docs.map(d => ({ id: d.id, ...d.data() })); rotErro = false; if (carregado) desenhar(); }, () => { rots = []; rotErro = true; if (carregado) desenhar(); }));
  }
  // Fotos (selfie do cadastro) dos vendedores do ranking, quando a regra do banco deixa ler. Sem foto, ficam as iniciais.
  const pedidas = new Set();
  function carregarFotos(uids) {
    if (!F || !window.sgFotoVendedor) return;
    uids.filter(u => u && !pedidas.has(u)).forEach(u => { pedidas.add(u); window.sgFotoVendedor(F, db, u).then(b => { if (b) { fotos[u] = b; desenhar(); } }); });
  }
  function erro(e) { carregando = false; const el = $('plKpis'); if (el) el.innerHTML = `<p class="finvazio">Não foi possível carregar os leads (${esc(e && e.code || 'erro')}).</p>`; }
  function montarRevendas() {
    const sel = $('plRevSel'); if (!sel) return;
    sel.hidden = !admin;
    const l = Object.entries(revendas).sort((a, b) => a[1].nome.localeCompare(b[1].nome, 'pt-BR'));
    sel.innerHTML = '<option value="">Todas as revendas</option>' + l.map(([id, r]) => `<option value="${esc(id)}" data-ufs="${esc((r.estados || []).join(','))}">${esc(r.nome || id)}</option>`).join('');
    sel.value = fRev;
    if (window.sgSelBandeiras) window.sgSelBandeiras(sel); // bandeirinhas dos estados de cada revenda (sel-bandeiras.js)
  }

  /* ---------- Interação ---------- */
  function ligar() {
    const per = $('plPer'); if (!per || per.dataset.ok) return; per.dataset.ok = '1';
    per.innerHTML = PERIODOS.map(p => `<button type="button" data-per="${p.id}" aria-pressed="false">${p.nome}</button>`).join('');
    $('plMet').innerHTML = METRICAS.map(m => `<button type="button" data-met="${m.id}" aria-pressed="false">${m.nome}</button>`).join('');
    per.addEventListener('click', e => { const b = e.target.closest('button[data-per]'); if (b) { periodo = b.dataset.per; guardaFiltro(); desenhar(); } });
    $('plMet').addEventListener('click', e => { const b = e.target.closest('button[data-met]'); if (b) { metrica = b.dataset.met; desenhar(); } });
    $('plRevSel').addEventListener('change', e => { fRev = e.target.value; guardaFiltro(); desenhar(); });
    // Abas do Painel Financeiro: Resultados e Metas voltam para o financeiro.js
    $('plAbas').addEventListener('click', e => { const b = e.target.closest('button[data-aba]'); if (b && b.dataset.aba !== 'leads') { guardaFiltro(); window.sgFinAbrir?.(b.dataset.aba); } });
    $('plAbas').addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const bs = [...$('plAbas').querySelectorAll('button[data-aba]')].filter(b => !b.hidden), i = bs.findIndex(b => b.dataset.aba === 'leads');
      const prox = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length];
      if (prox && prox.dataset.aba !== 'leads') { guardaFiltro(); window.sgFinAbrir?.(prox.dataset.aba); setTimeout(() => $('finAbas')?.querySelector(`[data-aba="${prox.dataset.aba}"]`)?.focus(), 30); }
    });
    // Toque num lead da lista "Atenção agora": abre o lead no CRM (quando ele está carregado lá)
    $('plAtencao').addEventListener('click', e => { const b = e.target.closest('[data-lead]'); if (b && window.crmAbrirLead) window.crmAbrirLead(b.dataset.lead); });
    const tip = $('plTip'), mostra = el => {
      const [t, v, s] = el.dataset.tip.split('|'); tip.innerHTML = `<small>${esc(t)}</small><b>${esc(v)}</b><small>${esc(s)}</small>`; tip.hidden = false;
      const r = el.getBoundingClientRect(), c = $('viewLeadP').getBoundingClientRect(), w = tip.offsetWidth;
      tip.style.left = Math.min(Math.max(r.left - c.left + r.width / 2 - w / 2, 4), c.width - w - 4) + 'px';
      tip.style.top = (r.top - c.top + Math.max(0, r.height - el.querySelector('.fincolbar').offsetHeight - 20) - tip.offsetHeight - 6) + 'px';
    };
    $('plTend').addEventListener('pointerover', e => { const c = e.target.closest('.fincol'); if (c) mostra(c); });
    $('plTend').addEventListener('focusin', e => { const c = e.target.closest('.fincol'); if (c) mostra(c); });
    $('plTend').addEventListener('pointerleave', () => { tip.hidden = true; });
    $('plTend').addEventListener('focusout', () => { tip.hidden = true; });
  }

  window.addEventListener('shotgun-crm', e => {
    ({ F, db, perfil, admin } = e.detail || {}); admin = !!admin;
    { const ps = Array.isArray(perfil?.papeis) ? perfil.papeis : [perfil?.papel]; soLer = !admin && ps.includes('fin'); admin = admin || soLer; } // Financeiro Argo (1.12.21.003): vê todas as revendas, só leitura
    gerente = !admin && document.body.classList.contains('is-gerente') && !!perfil?.revenda;
    carregado = carregando = okC = okP = false; crm = []; props = []; rots = []; rotErro = false; leads = []; usuarios = {}; revendas = {}; fRev = ''; parar(); ligar();
    if ($('viewLeadP') && !$('viewLeadP').hidden) carregar();
  });
  window.addEventListener('argo-sair', () => { parar(); F = db = perfil = null; crm = []; props = []; rots = []; leads = []; usuarios = {}; revendas = {}; fotos = {}; pedidas.clear(); carregado = okC = okP = false; });
  document.addEventListener('DOMContentLoaded', ligar);
  new MutationObserver(() => desenhar()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  // Período e revenda escolhidos no Painel Financeiro valem aqui também (e vice-versa)
  function guardaFiltro() { window.sgPainelFiltro = { periodo, fRev }; }
  function pegaFiltro() { const f = window.sgPainelFiltro; if (!f) return; periodo = f.periodo || periodo; if (admin) fRev = f.fRev || ''; montarRevendas(); }
  document.addEventListener('click', e => { if (e.target.closest('#tabLeadP')) setTimeout(() => { ligar(); pegaFiltro(); carregar(); desenhar(); }); });

  // Prévia com dados de exemplo (capturas e testes, sem Firebase): window.sgLeadsDemo({ crm, props, rots, usuarios, revendas, fotos, admin, gerente, hoje })
  window.sgLeadsDemo = o => {
    ligar(); perfil = o.perfil || { uid: 'demo', nome: 'Demo' }; admin = o.admin !== false; gerente = !!o.gerente;
    usuarios = o.usuarios || {}; revendas = o.revendas || {}; fotos = o.fotos || {}; F = null;
    if (o.hoje) agora = () => new Date(o.hoje);
    crm = o.crm || []; props = o.props || []; rots = o.rots || []; rotErro = false; okC = okP = true;
    montarRevendas(); aplicar();
  };
})();
