// Painel Financeiro: rankings de vendedores e revendas, propostas enviadas e aceitas, receita recorrente nova e tendência.
// Quem vê o quê:
//   ADM: tudo, com filtro por revenda (ranking de vendedores e de revendas).
//   Gerente da revenda: a própria equipe (ranking dos vendedores da revenda, sem o ranking de revendas).
//   Vendedor: só os próprios números (sem rankings, porque as regras do banco não deixam ler as propostas dos outros).
// Definições (as mesmas do funil do CRM):
//   Enviada: proposta que saiu para o cliente (não está pendente de envio), na data enviadaEm ou, sem ela, criado.
//   Aceita: contrato aceito (ctAceitoEm). Receita recorrente nova = soma da mensalidade (totMen) dos contratos aceitos no período.
//   Convertidos em Negócio efetivo (conversão): das propostas enviadas no período, quantas já viraram contrato aceito.
// Os dados só são lidos quando a tela abre pela primeira vez. ADM lê as propostas criadas nos últimos 24 meses.
// Aba Projeção (todos): fechamento previsto do mês e próximos 3 meses, pela média dos meses anteriores (veja "Aba Projeção").
// Aba Metas (ADM e gerente): realizado x meta de cada revenda, com ritmo e projeção. Só o ADM define as metas (veja "Metas por revenda").
(function () {
  // Foto do perfil de cada usuário (fotos/{uid}, a selfie do cadastro), lida uma vez só e usada pelos dois painéis.
  // Devolve a imagem em data URL, ou '' quando não tem foto ou a regra do banco não deixa ler.
  if (!window.sgFotoVendedor) {
    const cache = new Map();
    window.sgFotoVendedor = (F, db, uid) => {
      if (!cache.has(uid)) cache.set(uid, F.getDoc(F.doc(db, 'fotos', uid)).then(s => { const b = s.exists() ? String(s.data().b64 || '') : ''; return b ? (/^data:/.test(b) ? b : 'data:image/jpeg;base64,' + b) : ''; }).catch(() => ''));
      return cache.get(uid);
    };
    window.addEventListener('argo-sair', () => cache.clear());
  }
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const brl = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const brlCurto = n => { n = Number(n) || 0; return Math.abs(n) >= 1e6 ? 'R$ ' + (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi' : Math.abs(n) >= 1e4 ? 'R$ ' + (n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : brl(n); };
  const pct = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'percent', maximumFractionDigits: 0 });
  const num = n => (Number(n) || 0).toLocaleString('pt-BR');
  const dt = ts => ts && ts.toDate ? ts.toDate() : ts && ts.seconds ? new Date(ts.seconds * 1000) : ts instanceof Date ? ts : typeof ts === 'string' && ts ? new Date(ts) : null;
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const PERIODOS = [{ id: 'mes', nome: 'Este mês' }, { id: 'ant', nome: 'Mês passado' }, { id: 'tri', nome: 'Trimestre' }, { id: 'ano', nome: 'Este ano' }, { id: '12m', nome: '12 meses' }];
  const METRICAS = [{ id: 'mrr', nome: 'Receita/mês' }, { id: 'aceitas', nome: 'Aceitas' }, { id: 'enviadas', nome: 'Enviadas' }, { id: 'conv', nome: 'Convertidos em Negócio efetivo' }];

  let F = null, db = null, perfil = null, admin = false, gerente = false, soLer = false;
  let props = [], usuarios = {}, revendas = {}, fotos = {}, unsubs = [], carregado = false, carregando = false;
  let periodo = 'mes', metrica = 'mrr', fRev = '', agora = () => new Date();

  /* ---------- Períodos ---------- */
  function intervalo(id, ref) {
    const y = ref.getFullYear(), m = ref.getMonth();
    if (id === 'mes') return [new Date(y, m, 1), new Date(y, m + 1, 1)];
    if (id === 'ant') return [new Date(y, m - 1, 1), new Date(y, m, 1)];
    if (id === 'tri') { const t = Math.floor(m / 3) * 3; return [new Date(y, t, 1), new Date(y, t + 3, 1)]; }
    if (id === 'ano') return [new Date(y, 0, 1), new Date(y + 1, 0, 1)];
    return [new Date(y, m - 11, 1), new Date(y, m + 1, 1)];
  }
  // Período anterior do mesmo tamanho, para a comparação ("vs. mês anterior")
  function anterior(id, ref) {
    const [a, b] = intervalo(id, ref), meses = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
    const ini = new Date(a.getFullYear(), a.getMonth() - meses, 1);
    // Período em andamento: compara com o mesmo pedaço do período anterior (até o mesmo dia), para não punir o mês que mal começou
    if (ref >= a && ref < b) { const fim = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + Math.floor((ref - a) / 864e5) + 1); return [ini, fim < a ? fim : a]; }
    return [ini, a];
  }
  const emAndamento = (id, ref) => { const [a, b] = intervalo(id, ref); return ref >= a && ref < b && id !== '12m'; };
  const nomeAnterior = { mes: 'mês anterior', ant: 'mês anterior', tri: 'trimestre anterior', ano: 'ano anterior', '12m': '12 meses anteriores' };

  /* ---------- Eventos de cada proposta ---------- */
  const enviadaEm = p => p.pendenteEnvio === true && p.status !== 'aprovada' ? null : dt(p.enviadaEm) || dt(p.criado);
  const aprovadaEm = p => p.status === 'aprovada' || p.ctAceitoEm ? dt(p.aprovadoEm) || dt(p.ctAceitoEm) || enviadaEm(p) : null;
  const aceitaEm = p => dt(p.ctAceitoEm);
  // iv é [início, fim) ou uma lista de intervalos (aba Metas, quando só alguns meses do período têm meta)
  const dentro = (d, iv) => !!d && (Array.isArray(iv[0]) ? iv.some(([a, b]) => d >= a && d < b) : d >= iv[0] && d < iv[1]);
  const revDe = uid => usuarios[uid]?.revenda || '';
  const nomeDe = (uid, p) => usuarios[uid]?.nome || p?.vendedor || 'Sem nome';
  // Logo da revenda (Administração > Revendas): revendas/{id}.base.logoRev, a menos que esteja marcada "sem logo"
  // A revenda pode ter dois: base.logoRev (para fundo escuro) e base.logoRevClaro (para fundo branco)
  const imgOk = u => /^data:image\/(png|jpeg|webp);base64,/.test(String(u || '')) ? u : '';
  const logoDe = r => { const b = (r && r.base) || {}; return b.semLogo ? '' : imgOk(b.logoRev); };
  const logoClaroDe = r => { const b = (r && r.base) || {}; return b.semLogo ? '' : imgOk(b.logoRevClaro); };
  // Mesmo quadro do cadastro em Administração > Revendas: logo inteiro (contain). No tema claro usa o logo de fundo branco
  // (sobre branco); no escuro, o de fundo escuro (sobre chumbo). Sem a versão do tema, usa a outra com o fundo dela.
  const avatarRev = (rid, nome) => {
    const r = revendas[rid] || {}, claroTema = document.documentElement.getAttribute('data-theme') === 'light';
    const usaClaro = r.logoClaro && (claroTema || !r.logo), src = usaClaro ? r.logoClaro : r.logo;
    return src ? `<span class="finav rev logo${usaClaro ? ' claro' : ''}" title="${esc(nome)}"><img src="${esc(src)}" alt=""></span>` : `<span class="finav rev" aria-hidden="true">${esc(iniciais(nome))}</span>`;
  };
  const nomeRev = rid => rid ? revendas[rid]?.nome || 'Revenda' : 'Sem revenda';
  const fantasia = p => { const f = String(p.fantasia || '').trim(); return f && f.toUpperCase() !== String(p.cliente || '').trim().toUpperCase() ? f : ''; };
  const visiveis = () => props.filter(p => !fRev || revDe(p.owner) === fRev);

  function resumo(lista, iv) {
    const env = lista.filter(p => dentro(enviadaEm(p), iv));
    const ace = lista.filter(p => dentro(aceitaEm(p), iv));
    const mrr = ace.reduce((s, p) => s + (Number(p.totMen) || 0), 0);
    const lic = ace.reduce((s, p) => s + (Number(p.totLic) || 0), 0);
    const envAprov = env.filter(p => aprovadaEm(p)).length, envContr = env.filter(p => aceitaEm(p)).length;
    return { enviadas: env.length, aceitas: ace.length, mrr, lic, ticket: ace.length ? mrr / ace.length : 0, conv: env.length ? envContr / env.length : 0, envAprov, envContr, ace };
  }
  function porVendedor(lista, iv) {
    const g = new Map();
    lista.forEach(p => { if (!p.owner) return; if (!g.has(p.owner)) g.set(p.owner, []); g.get(p.owner).push(p); });
    return [...g.entries()].map(([uid, ps]) => ({ uid, nome: nomeDe(uid, ps[0]), rev: revDe(uid), ...resumo(ps, iv) })).filter(v => v.enviadas || v.aceitas);
  }
  function porRevenda(vends) {
    const g = new Map();
    vends.forEach(v => {
      if (!g.has(v.rev)) g.set(v.rev, { rid: v.rev, nome: nomeRev(v.rev), enviadas: 0, aceitas: 0, mrr: 0, lic: 0, envContr: 0, vendedores: 0 });
      const r = g.get(v.rev); r.enviadas += v.enviadas; r.aceitas += v.aceitas; r.mrr += v.mrr; r.lic += v.lic; r.envContr += v.envContr; r.vendedores++;
    });
    return [...g.values()].map(r => ({ ...r, conv: r.enviadas ? r.envContr / r.enviadas : 0 }));
  }
  const valor = (x, m) => m === 'conv' ? x.conv : x[m];
  const fmtMetrica = (x, m) => m === 'mrr' ? brl(x.mrr) + '/mês' : m === 'conv' ? pct(x.conv) : num(x[m]);
  const ordenar = (l, m) => l.slice().filter(x => m !== 'conv' || x.enviadas > 0).sort((a, b) => valor(b, m) - valor(a, m) || b.mrr - a.mrr || b.aceitas - a.aceitas || String(a.nome).localeCompare(String(b.nome), 'pt-BR'));

  /* ---------- Desenho ---------- */
  const iniciais = n => String(n || '?').trim().split(/\s+/).filter(Boolean).map(s => s[0]).slice(0, 2).join('').toUpperCase() || '?';
  const avatar = (uid, nome, cls = '') => fotos[uid] ? `<span class="finav ${cls}"><img src="${esc(fotos[uid])}" alt=""></span>` : `<span class="finav ${cls}" aria-hidden="true">${esc(iniciais(nome))}</span>`;
  function delta(atual, antes, tipo) {
    if (!antes && !atual) return '<small class="findelta neutro">sem movimento</small>';
    if (!antes) return '<small class="findelta sobe">novo no período</small>';
    const d = tipo === 'pp' ? (atual - antes) * 100 : (atual - antes) / antes * 100;
    const txt = tipo === 'pp' ? `${d > 0 ? '+' : ''}${Math.round(d)} p.p.` : `${d > 0 ? '+' : ''}${Math.round(d)}%`;
    const cls = Math.round(d) > 0 ? 'sobe' : Math.round(d) < 0 ? 'desce' : 'neutro';
    const seta = cls === 'sobe' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 7-7 7 7M12 19V5"/></svg>' : cls === 'desce' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14m7-7-7 7-7-7"/></svg>' : '';
    return `<small class="findelta ${cls}">${seta}${txt} <span>vs. ${nomeAnterior[periodo]}${emAndamento(periodo, agora()) ? ' (até o mesmo dia)' : ''}</span></small>`;
  }
  const IC = {
    mrr: '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    env: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
    ace: '<path d="M21.801 10A10 10 0 1 1 17 3.335"/><path d="m9 11 3 3L22 4"/>',
    conv: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2M13 17v2M13 11v2"/>',
    trofeu: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>'
  };
  const ic = d => `<svg class="finic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

  function kpis(r, a) {
    const tile = (cls, icone, rot, val, sub, dl, tip) => `<div class="finkpi ${cls}" title="${esc(tip)}"><span class="finkpirot">${ic(icone)}${rot}</span><b>${val}</b>${sub ? `<small class="finkpisub">${sub}</small>` : ''}${dl}</div>`;
    return tile('hero', IC.mrr, 'Receita recorrente nova', brl(r.mrr) + '<em>/mês</em>', `+ ${brl(r.lic)} em licenças`, delta(r.mrr, a.mrr), 'Soma das mensalidades dos contratos aceitos no período')
      + tile('', IC.env, 'Propostas enviadas', num(r.enviadas), '', delta(r.enviadas, a.enviadas), 'Propostas que saíram para o cliente no período')
      + tile('', IC.ace, 'Contratos aceitos', num(r.aceitas), '', delta(r.aceitas, a.aceitas), 'Contratos aceitos pelo cliente no período')
      + tile('', IC.conv, 'Convertidos em Negócio efetivo', pct(r.conv), `${num(r.envContr)} de ${num(r.enviadas)} enviadas`, delta(r.conv, a.conv, 'pp'), 'Das propostas enviadas no período, quantas já viraram contrato aceito')
      + tile('', IC.ticket, 'Ticket médio', brl(r.ticket) + '<em>/mês</em>', 'por contrato aceito', delta(r.ticket, a.ticket), 'Receita recorrente nova ÷ contratos aceitos');
  }

  function podio(vends) {
    const top = ordenar(vends, 'mrr').filter(v => v.mrr > 0).slice(0, 3);
    if (!top.length) return '<p class="finvazio">Nenhum contrato aceito no período ainda. O pódio aparece com o primeiro.</p>';
    const ordem = [top[1], top[0], top[2]];
    return `<div class="finpodio">${ordem.map((v, i) => {
      if (!v) return '<div class="finpos vazio"></div>';
      const lugar = i === 1 ? 1 : i === 0 ? 2 : 3;
      return `<div class="finpos p${lugar}">
        ${avatar(v.uid, v.nome, 'grande')}
        <b class="finposnome" title="${esc(v.nome)}">${esc(v.nome.split(' ').slice(0, 2).join(' '))}</b>
        ${admin && !fRev ? `<small class="finposrev">${esc(nomeRev(v.rev))}</small>` : ''}
        <span class="finposval">${brlCurto(v.mrr)}<em>/mês</em></span>
        <small class="finposmeta">${num(v.aceitas)} contrato${v.aceitas === 1 ? '' : 's'}</small>
        <div class="finbloco"><span>${lugar}º</span></div>
      </div>`;
    }).join('')}</div>`;
  }

  function ranking(lista, m, tipo) {
    const l = ordenar(lista, m);
    if (!l.length) return `<p class="finvazio">${m === 'conv' ? 'Ninguém enviou proposta no período.' : 'Sem movimento no período.'}</p>`;
    const max = Math.max(...l.map(x => valor(x, m)), m === 'conv' ? 1 : 0) || 1;
    return `<ol class="finrank ${tipo}">${l.map((x, i) => `<li class="${i < 3 ? 'top' : ''}">
      <span class="finpos-n">${i + 1}</span>
      ${tipo === 'vend' ? avatar(x.uid, x.nome) : avatarRev(x.rid, x.nome)}
      <span class="finrnome"><b title="${esc(x.nome)}">${tipo === 'rev' && window.sgBandeirasHtml ? window.sgBandeirasHtml(revendas[x.rid]?.estados, 3) : ''}${esc(x.nome)}</b><small>${tipo === 'vend' ? (admin && !fRev ? esc(nomeRev(x.rev)) + ' · ' : '') : `${num(x.vendedores)} vendedor${x.vendedores === 1 ? '' : 'es'} · `}${num(x.enviadas)} env · ${num(x.aceitas)} aceit · ${pct(x.conv)}</small></span>
      <span class="finbar" aria-hidden="true"><i style="width:${Math.max(2, valor(x, m) / max * 100).toFixed(1)}%"></i></span>
      <b class="finrval">${fmtMetrica(x, m)}</b>
    </li>`).join('')}</ol>`;
  }

  function tendencia(lista) {
    const ref = agora(), iv = intervalo(periodo, ref), meses = [];
    for (let i = 11; i >= 0; i--) { const a = new Date(ref.getFullYear(), ref.getMonth() - i, 1); meses.push([a, new Date(a.getFullYear(), a.getMonth() + 1, 1)]); }
    const dados = meses.map(mm => ({ mm, ...resumo(lista, mm) }));
    const max = Math.max(...dados.map(d => d.mrr)) || 1;
    const passo = max <= 1000 ? 250 : Math.pow(10, Math.floor(Math.log10(max))) * (max / Math.pow(10, Math.floor(Math.log10(max))) > 5 ? 2 : 1);
    const topo = Math.ceil(max / passo) * passo || 1;
    const grade = [topo, topo / 2, 0].map(v => `<span style="bottom:${v / topo * 100}%"><small>${brlCurto(v)}</small></span>`).join('');
    return `<div class="fintend" role="img" aria-label="Receita recorrente nova por mês, últimos 12 meses">
      <div class="fingrade">${grade}</div>
      <div class="fincols">${dados.map(d => {
        const sel = d.mm[0] >= iv[0] && d.mm[0] < iv[1];
        const tip = `${MESES[d.mm[0].getMonth()]}/${String(d.mm[0].getFullYear()).slice(2)}|${brl(d.mrr)}/mês|${num(d.aceitas)} aceito${d.aceitas === 1 ? '' : 's'} · ${num(d.enviadas)} enviada${d.enviadas === 1 ? '' : 's'}`;
        return `<div class="fincol${sel ? ' sel' : ''}" data-tip="${esc(tip)}" tabindex="0"><span class="fincolbar" style="height:${(d.mrr / topo * 100).toFixed(1)}%"></span><small>${MESES[d.mm[0].getMonth()]}</small></div>`;
      }).join('')}</div>
    </div>
    <table class="sr"><caption>Receita recorrente nova por mês</caption><tr><th>Mês</th><th>Receita/mês</th><th>Aceitos</th><th>Enviadas</th></tr>${dados.map(d => `<tr><td>${MESES[d.mm[0].getMonth()]}/${d.mm[0].getFullYear()}</td><td>${brl(d.mrr)}</td><td>${d.aceitas}</td><td>${d.enviadas}</td></tr>`).join('')}</table>`;
  }

  function funil(r) {
    const et = [{ n: 'Enviadas', v: r.enviadas }, { n: 'Aprovadas', v: r.envAprov }, { n: 'Contrato aceito', v: r.envContr }];
    const max = r.enviadas || 1;
    return `<div class="finfunil">${et.map((e, i) => `<div class="finfet">
      <span class="finfnome">${e.n}</span>
      <span class="finfbar"><i style="width:${Math.max(e.v ? 6 : 0, e.v / max * 100).toFixed(1)}%"></i></span>
      <b>${num(e.v)}</b>
      <small>${i === 0 ? '100%' : pct(e.v / max)}</small>
    </div>`).join('')}</div>
    <p class="finnota">Das propostas enviadas no período: ${r.enviadas ? `${pct(r.envAprov / r.enviadas)} foram aprovadas e ${pct(r.conv)} já viraram contrato.` : 'nenhuma ainda.'}</p>`;
  }

  function maiores(ace) {
    const l = ace.slice().sort((a, b) => (Number(b.totMen) || 0) - (Number(a.totMen) || 0)).slice(0, 5);
    if (!l.length) return '<p class="finvazio">Nenhum contrato aceito no período.</p>';
    return `<ul class="finmaior">${l.map(p => { const fa = fantasia(p), d = aceitaEm(p); return `<li>
      <span><b title="${esc(fa || p.cliente)}">${esc(fa || p.cliente || '(sem nome)')}</b><small>${esc([fa ? p.cliente : '', (admin || gerente) ? nomeDe(p.owner, p) : '', d ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : ''].filter(Boolean).join(' · '))}</small></span>
      <b class="finrval">${brl(p.totMen)}<em>/mês</em></b>
    </li>`; }).join('')}</ul>`;
  }

  function desenhar() {
    const v = $('viewFin'); if (!v || v.hidden || !perfil) return;
    const ref = agora(), iv = intervalo(periodo, ref), ivA = anterior(periodo, ref), lista = visiveis();
    const r = resumo(lista, iv), a = resumo(lista, ivA);
    const vends = (admin || gerente) ? porVendedor(lista, iv) : [];
    document.querySelectorAll('#finPer button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.per === periodo)));
    const mesTxt = d => `${MESES[d.getMonth()]}/${d.getFullYear()}`;
    const fimIv = new Date(iv[1] - 1);
    $('finSub').textContent = `${admin ? (fRev ? nomeRev(fRev) : 'Todas as revendas') : gerente ? 'Equipe ' + (nomeRev(perfil.revenda) || '') : 'Seus números'} · ${mesTxt(iv[0]) === mesTxt(fimIv) ? mesTxt(iv[0]) : mesTxt(iv[0]) + ' a ' + mesTxt(fimIv)}`;
    // Abas Resultados e Metas (ADM e gerente). O vendedor fica só com os resultados.
    const podeMetas = admin || gerente || !!perfil.revenda;
    if (!podeMetas) { if (aba === 'metas') aba = 'res'; definindo = false; distribuindo = ''; }
    // A aba Leads (o Painel de Leads) aparece para todos; a de Metas só para quem tem revenda ou é ADM
    $('finAbas').hidden = false;
    document.querySelectorAll('#finAbas [data-aba="metas"], #plAbas [data-aba="metas"]').forEach(b => { b.hidden = !podeMetas; });
    document.querySelectorAll('#finAbas button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.aba === aba)));
    v.classList.toggle('fin-metas', aba === 'metas'); v.classList.toggle('fin-definindo', aba === 'metas' && ((definindo && admin) || !!distribuindo));
    $('finDefMetas').hidden = !(admin && !soLer && aba === 'metas' && !definindo && !distribuindo);
    v.classList.toggle('fin-proj', aba === 'proj');
    if (aba === 'proj') { $('finSub').textContent = $('finSub').textContent.split(' · ')[0] + ` · projeção de ${MESES[ref.getMonth()]}/${ref.getFullYear()} e dos próximos 3 meses`; desenharProj(); return; }
    if (aba === 'metas') { desenharMetas(); return; }
    $('finKpis').innerHTML = carregado ? kpis(r, a) : '<p class="finvazio">Carregando os números…</p>';
    if (!carregado) return;
    $('finCardPodio').hidden = $('finCardRank').hidden = !(admin || gerente);
    $('finCardRev').hidden = !admin || !!fRev;
    if (admin || gerente) {
      $('finPodio').innerHTML = podio(vends);
      document.querySelectorAll('#finMet button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.met === metrica)));
      $('finRank').innerHTML = ranking(vends, metrica, 'vend');
      if (admin && !fRev) $('finRev').innerHTML = ranking(porRevenda(vends), metrica, 'rev');
    }
    $('finTend').innerHTML = tendencia(lista);
    $('finFunil').innerHTML = funil(r);
    $('finMaiores').innerHTML = maiores(r.ace);
  }

  /* ---------- Metas por revenda (aba Metas) ----------
     metas/{AAAA-MM}_{rid}: { mes, revenda, mrr, aceitas, enviadas, conv (em %), atualizado, por }. Só o ADM grava;
     o ADM lê todas, cada pessoa lê as da própria revenda (docs/metas-firestore.rules).
     Meta de um período com vários meses = soma das metas mensais (conversão: média). Campo vazio = sem meta.
     Ritmo: fração dos dias úteis (seg. a sex., sem os feriados nacionais fixos) já passados no período, contando hoje.
     Projeção = realizado ÷ ritmo. Sugestão de meta = média dos 3 meses fechados anteriores + 10% (conversão: média). */
  const CAMPOS_META = [
    { id: 'mrr', nome: 'Receita recorrente nova', curto: 'Receita/mês', ic: 'mrr' },
    { id: 'aceitas', nome: 'Contratos aceitos', curto: 'Aceitos', ic: 'ace' },
    { id: 'enviadas', nome: 'Propostas enviadas', curto: 'Enviadas', ic: 'env' },
    { id: 'conv', nome: 'Convertidos em Negócio efetivo', curto: 'Conversão mínima', ic: 'conv' }
  ];
  let aba = 'res', metas = {}, metasOk = false, definindo = false, mesDef = '', rascunho = {}, salvandoMetas = false, msgMetas = '';
  let distribuindo = '', mesDist = '', rascDist = {}; // distribuição da meta da revenda entre os vendedores (rid sendo distribuído)
  const mesId = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const mesDe = id => { const [y, m] = String(id).split('-').map(Number); return new Date(y, m - 1, 1); };
  const mesNome = id => { const d = mesDe(id); return `${MESES[d.getMonth()]}/${d.getFullYear()}`; };
  const mesesDo = iv => { if (Array.isArray(iv[0])) return iv.flatMap(mesesDo); const [a, b] = iv, l = []; for (let d = new Date(a.getFullYear(), a.getMonth(), 1); d < b; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) l.push(mesId(d)); return l; };
  const FERIADOS = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];
  const util = d => d.getDay() > 0 && d.getDay() < 6 && !FERIADOS.includes(`${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  const uteis = (a, b) => { let n = 0; for (let d = new Date(a); d < b; d.setDate(d.getDate() + 1)) if (util(d)) n++; return n; };
  // [fração do período já passada (0 a 1), dias úteis passados, dias úteis do período]
  function ritmo(iv, ref) {
    if (Array.isArray(iv[0])) { const l = iv.map(x => ritmo(x, ref)), f = l.reduce((s, x) => s + x[1], 0), t = l.reduce((s, x) => s + x[2], 0) || 1; return [ref >= iv[iv.length - 1][1] ? 1 : Math.min(1, Math.max(f, 0.5) / t), f, t]; }
    const [a, b] = iv, tot = uteis(a, b) || 1;
    if (ref < a) return [0, 0, tot];
    if (ref >= b) return [1, tot, tot];
    const ate = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + 1), feitos = uteis(a, ate);
    return [Math.max(feitos, 0.5) / tot, feitos, tot];
  }
  const numMeta = v => v === null || v === undefined || v === '' || !isFinite(Number(v)) ? null : Number(v);
  // Meta de uma revenda (ou de várias somadas) no período. Devolve { mrr, aceitas, enviadas, conv } com null onde não há meta, e quantos meses têm meta.
  function metaDe(rids, iv) {
    const r = { mrr: null, aceitas: null, enviadas: null, conv: null, meses: 0, total: mesesDo(iv).length, lista: [] }, convs = [];
    mesesDo(iv).forEach(m => {
      let tem = false;
      rids.forEach(rid => {
        const x = metas[`${m}_${rid}`]; if (!x) return;
        ['mrr', 'aceitas', 'enviadas'].forEach(k => { const v = numMeta(x[k]); if (v !== null) { r[k] = (r[k] || 0) + v; tem = true; } });
        const c = numMeta(x.conv); if (c !== null) { convs.push(c / 100); tem = true; }
      });
      if (tem) { r.meses++; r.lista.push(m); }
    });
    if (convs.length) r.conv = convs.reduce((s, v) => s + v, 0) / convs.length;
    return r;
  }
  const temMeta = m => m && (m.mrr || m.aceitas || m.enviadas || m.conv) ? true : false;
  // Situação de um indicador: cls (ok, ritmo, aten, ruim, neutro) e texto
  function situacao(real, meta, fr, conv) {
    if (!meta) return { cls: 'neutro', txt: 'Sem meta' };
    if (conv) return real >= meta ? { cls: 'ok', txt: 'Na meta' } : { cls: 'ruim', txt: 'Abaixo da meta' };
    const p = real / meta;
    if (fr >= 1) return p >= 1 ? { cls: 'ok', txt: 'Bateu a meta' } : p >= .8 ? { cls: 'aten', txt: 'Quase: ' + pct(p) } : { cls: 'ruim', txt: 'Não bateu' };
    if (p >= 1) return { cls: 'ok', txt: 'Meta batida' };
    const proj = real / fr / meta;
    return proj >= 1.1 ? { cls: 'ok', txt: 'Acima do ritmo' } : proj >= 1 ? { cls: 'ritmo', txt: 'No ritmo' } : proj >= .8 ? { cls: 'aten', txt: 'Atenção ao ritmo' } : { cls: 'ruim', txt: 'Abaixo do ritmo' };
  }
  const IC_SIT = { ok: '<path d="M22 7 13.5 15.5 8.5 10.5 2 17"/><path d="M16 7h6v6"/>', aten: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>', ruim: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>' };
  const pill = s => `<span class="mtpill ${s.cls}">${IC_SIT[s.cls] ? ic(IC_SIT[s.cls]) : ''}${esc(s.txt)}</span>`;
  // Barra de progresso: realizado, projeção (listrada) e o traço de onde deveria estar hoje
  function barra(real, meta, fr, s, proj = true) {
    if (!meta) return '<span class="mtbar vazia" aria-hidden="true"></span>';
    const p = Math.min(1, real / meta), pj = fr > 0 && fr < 1 && proj ? Math.min(1, real / fr / meta) : 0;
    return `<span class="mtbar ${s.cls}" aria-hidden="true">${pj > p ? `<i class="proj" style="width:${(pj * 100).toFixed(1)}%"></i>` : ''}<i style="width:${Math.max(real > 0 ? 2 : 0, p * 100).toFixed(1)}%"></i>${fr > 0 && fr < 1 ? `<b style="left:${(fr * 100).toFixed(1)}%"></b>` : ''}</span>`;
  }
  const fmtCampo = (k, v) => k === 'mrr' ? brl(v) : k === 'conv' ? pct(v) : num(v);
  function kpisMeta(r, m, fr, campos = CAMPOS_META) {
    return campos.map(c => {
      const real = c.id === 'conv' ? r.conv : r[c.id], meta = m[c.id], s = situacao(real, meta, fr, c.id === 'conv');
      const proj = c.id !== 'conv' && meta && fr > 0 && fr < 1 ? real / fr : null;
      const val = c.id === 'mrr' ? brl(real) : c.id === 'conv' ? pct(real) : num(real);
      const de = meta ? (c.id === 'conv' ? `meta ${pct(meta)}` : `de ${fmtCampo(c.id, meta)}${c.id === 'mrr' ? '/mês' : ''}`) : 'sem meta';
      const lin = !meta ? '' : c.id === 'conv' ? `<span>${num(r.envContr)} de ${num(r.enviadas)} enviadas</span>` : `<span>${pct(real / meta)} da meta</span>${proj !== null ? `<span>projeção ${c.id === 'mrr' ? brl(proj) : num(Math.round(proj))}</span>` : ''}`;
      return `<div class="finkpi mtkpi${c.id === 'mrr' ? ' hero' : ''}"><span class="finkpirot">${ic(IC[c.ic])}${c.nome}</span><b>${val}</b><small class="mtde">${de}</small>${c.id === 'conv' ? barra(real, meta, 1, s, false) : barra(real, meta, fr, s)}${lin ? `<small class="mtlin">${lin}</small>` : ''}${pill(s)}</div>`;
    }).join('');
  }
  function rankingMeta(vends, iv, fr) {
    const revs = porRevenda(vends), vistos = new Set(revs.map(x => x.rid));
    Object.keys(revendas).forEach(rid => { if (!vistos.has(rid)) revs.push({ rid, nome: nomeRev(rid), enviadas: 0, aceitas: 0, mrr: 0, envContr: 0, vendedores: 0, conv: 0 }); });
    const l = revs.filter(x => x.rid).map(x => { const m = metaDe([x.rid], iv); return { ...x, meta: m, p: m.mrr ? x.mrr / m.mrr : -1, s: situacao(x.mrr, m.mrr, fr) }; })
      .sort((a, b) => b.p - a.p || b.mrr - a.mrr || a.nome.localeCompare(b.nome, 'pt-BR'));
    if (!l.length) return '<p class="finvazio">Nenhuma revenda cadastrada.</p>';
    return `<ol class="mtrank">${l.map((x, i) => `<li><button type="button" class="mtrev" data-rev="${esc(x.rid)}" title="Ver a revenda ${esc(x.nome)}">
      <span class="finpos-n">${x.meta.mrr ? i + 1 : '–'}</span>${avatarRev(x.rid, x.nome)}
      <span class="finrnome"><b>${window.sgBandeirasHtml ? window.sgBandeirasHtml(revendas[x.rid]?.estados, 3) : ''}${esc(x.nome)}</b><small>${num(x.vendedores)} vendedor${x.vendedores === 1 ? '' : 'es'} · ${num(x.aceitas)} contrato${x.aceitas === 1 ? '' : 's'} · ${num(x.enviadas)} env</small></span>
      <span class="mtbarbox">${barra(x.mrr, x.meta.mrr, fr, x.s)}<small>${x.meta.mrr ? `${brl(x.mrr)} de ${brl(x.meta.mrr)}/mês` : `${brl(x.mrr)}/mês · sem meta no período`}</small></span>
      <b class="mtpct">${x.meta.mrr ? pct(x.p) : ''}</b>${pill(x.s)}</button></li>`).join('')}</ol>`;
  }
  function alertasMeta(vends, iv, fr, dias) {
    const l = [], restam = Math.max(0, dias[2] - dias[1]);
    if (admin && !fRev) {
      const revs = porRevenda(vends), rids = Object.keys(revendas);
      const semDist = rids.filter(rid => temMeta(metaDe([rid], iv)) && !temMetaVend(rid, iv));
      if (semDist.length) l.push({ cls: 'aten', txt: `Meta ainda não distribuída entre os vendedores: ${semDist.map(rid => `<b>${esc(nomeRev(rid))}</b>`).join(', ')}.` });
      rids.forEach(rid => {
        const m = metaDe([rid], iv), x = revs.find(r => r.rid === rid) || { mrr: 0, aceitas: 0 };
        if (!m.mrr) { l.push({ cls: 'aten', txt: `<b>${esc(nomeRev(rid))}</b> está sem meta de receita neste período.` }); return; }
        const s = situacao(x.mrr, m.mrr, fr);
        if (s.cls === 'ruim' && fr < 1) l.push({ cls: 'ruim', txt: `<b>${esc(nomeRev(rid))}</b> está abaixo do ritmo: faltam ${brl(m.mrr - x.mrr)}/mês${restam ? ` em ${num(restam)} dia${restam === 1 ? '' : 's'} út${restam === 1 ? 'il' : 'eis'}` : ''}.` });
        if (s.cls === 'ok' && x.mrr >= m.mrr) l.push({ cls: 'ok', txt: `<b>${esc(nomeRev(rid))}</b> já bateu a meta de receita (${pct(x.mrr / m.mrr)}).` });
      });
    } else {
      const rid = fRev || perfil?.revenda, m = metaDe([rid], iv), r = resumo(visiveis(), iv);
      if (!temMeta(m)) l.push({ cls: 'aten', txt: admin ? 'Esta revenda está sem meta neste período. Use Definir metas.' : 'A revenda ainda não tem meta neste período. Quem define é o administrador.' });
      else {
        if (m.mrr && r.mrr < m.mrr && fr < 1) l.push({ cls: situacao(r.mrr, m.mrr, fr).cls === 'ruim' ? 'ruim' : 'aten', txt: `Faltam <b>${brl(m.mrr - r.mrr)}/mês</b> de receita${m.aceitas && r.aceitas < m.aceitas ? ` e <b>${num(m.aceitas - r.aceitas)} contrato${m.aceitas - r.aceitas === 1 ? '' : 's'}</b>` : ''}${restam ? ` em ${num(restam)} dia${restam === 1 ? '' : 's'} út${restam === 1 ? 'il' : 'eis'}` : ''}.` });
        if (m.mrr && r.mrr >= m.mrr) l.push({ cls: 'ok', txt: `Meta de receita batida: ${pct(r.mrr / m.mrr)}.` });
        if (!temMetaVend(rid, iv)) l.push({ cls: 'aten', txt: `A meta ainda não foi distribuída entre os vendedores.${podeDistribuir(rid) ? ' Use Distribuir meta.' : ''}` });
        else { const sem = daRevenda(rid).filter(u => !temVend(metaVend(u, rid, iv))).length; if (sem) l.push({ cls: 'aten', txt: `${num(sem)} pessoa${sem === 1 ? '' : 's'} da revenda sem meta individual.` }); }
        // Em aberto: enviada ou aprovada nos últimos 90 dias, sem contrato aceito e não marcada como perdida (mesma etapa do funil do CRM)
        const desde = new Date(agora() - 90 * 864e5), rua = visiveis().filter(p => { const d = enviadaEm(p); return d && d >= desde && !aceitaEm(p) && !p.crmPerdida; });
        if (rua.length && m.mrr && r.mrr < m.mrr) l.push({ cls: 'ritmo', txt: `${num(rua.length)} proposta${rua.length === 1 ? '' : 's'} em aberto (enviadas nos últimos 90 dias, sem contrato), somando ${brl(rua.reduce((s, p) => s + (Number(p.totMen) || 0), 0))}/mês.` });
      }
    }
    if (!l.length) return '<p class="finvazio">Nada fora do esperado.</p>';
    const ord = { ruim: 0, aten: 1, ritmo: 2, ok: 3 };
    return `<ul class="mtalertas">${l.sort((a, b) => ord[a.cls] - ord[b.cls]).slice(0, 8).map(a => `<li class="${a.cls}">${ic(IC_SIT[a.cls] || IC_SIT.ok)}<span>${a.txt}</span></li>`).join('')}</ul>`;
  }
  // % da meta de receita atingido nos últimos 6 meses (o atual incluído)
  function historicoMeta(rids, lista) {
    const ref = agora(), meses = [];
    for (let i = 5; i >= 0; i--) { const a = new Date(ref.getFullYear(), ref.getMonth() - i, 1); meses.push([a, new Date(a.getFullYear(), a.getMonth() + 1, 1)]); }
    const d = meses.map(iv => { const m = metaDe(rids, iv), r = resumo(lista, iv); return { iv, meta: m.mrr, real: r.mrr, p: m.mrr ? r.mrr / m.mrr : null, atual: ref >= iv[0] && ref < iv[1] }; });
    if (!d.some(x => x.meta)) return '<p class="finvazio">Ainda não há metas de receita nos últimos 6 meses.</p>';
    const topo = Math.max(1.2, ...d.map(x => x.p || 0));
    const fech = d.filter(x => x.meta && !x.atual), bateu = fech.filter(x => x.p >= 1).length;
    const linha = (1 / topo * 100).toFixed(1);
    return `<div class="mthist" role="img" aria-label="Porcentagem da meta de receita atingida por mês">
      <div class="mthistarea"><span class="mthist100" style="bottom:${linha}%"><small>100%</small></span>
      ${d.map(x => `<div title="${esc(`${MESES[x.iv[0].getMonth()]}/${x.iv[0].getFullYear()}: ${brl(x.real)} de ${x.meta ? brl(x.meta) + '/mês' : 'sem meta'}`)}"><span class="${x.atual ? 'cur' : x.p >= 1 ? 'ok' : ''}" style="height:${x.p === null ? 0 : Math.max(1, x.p / topo * 100).toFixed(1)}%"><b>${x.p === null ? '–' : pct(x.p)}</b></span></div>`).join('')}</div>
      <div class="mthistrot">${d.map(x => `<small>${MESES[x.iv[0].getMonth()]}</small>`).join('')}</div>
    </div><p class="finnota">${fech.length ? `Bateu a meta em ${num(bateu)} de ${num(fech.length)} ${fech.length === 1 ? 'mês fechado' : 'meses fechados'}. Média: ${pct(fech.reduce((s, x) => s + x.p, 0) / fech.length)}.` : 'Primeiro mês com meta.'}</p>`;
  }
  /* Metas individuais: metas/{AAAA-MM}_{rid}.vendedores[uid] = { mrr, aceitas, enviadas }.
     O gerente da revenda (ou o ADM) distribui a meta da revenda entre as pessoas dela. Período com vários meses soma os meses. */
  const CAMPOS_VEND = CAMPOS_META.filter(c => c.id !== 'conv');
  function metaVend(uid, rid, iv) {
    const r = { mrr: null, aceitas: null, enviadas: null, conv: null };
    mesesDo(iv).forEach(m => { const x = metas[`${m}_${rid}`]?.vendedores?.[uid]; if (!x) return; CAMPOS_VEND.forEach(c => { const v = numMeta(x[c.id]); if (v !== null) r[c.id] = (r[c.id] || 0) + v; }); });
    return r;
  }
  const temVend = mv => !!(mv && (mv.mrr || mv.aceitas || mv.enviadas));
  const temMetaVend = (rid, iv) => mesesDo(iv).some(m => { const v = metas[`${m}_${rid}`]?.vendedores; return v && Object.keys(v).length > 0; });
  const daRevenda = rid => Object.entries(usuarios).filter(([, u]) => u.revenda === rid).map(([uid]) => uid);
  const podeDistribuir = rid => !!rid && !soLer && (admin || (gerente && rid === perfil?.revenda));
  // Linha de vendedor com meta individual: posição, foto, nome, barra, % e situação
  const linhaVend = (x, i, sub) => `<li class="mtvrow">
      <span class="finpos-n${i < 3 && x.p > 0 ? ' top' : ''}">${x.mv && x.mv.mrr ? i + 1 : '–'}</span>${avatar(x.uid, x.nome)}
      <span class="finrnome"><b title="${esc(x.nome)}">${esc(x.nome)}</b><small>${sub}</small></span>
      <span class="mtbarbox">${barra(x.mrr, x.mv.mrr, x.fr, x.s)}<small>${x.mv.mrr ? `${brl(x.mrr)} de ${brl(x.mv.mrr)}/mês` : `${brl(x.mrr)}/mês · sem meta`}</small></span>
      <b class="mtpct">${x.mv.mrr ? pct(x.mrr / x.mv.mrr) : ''}</b>${pill(x.s)}</li>`;
  function linhasVend(rid, vends, iv, fr) {
    const uids = new Set([...daRevenda(rid), ...vends.map(v => v.uid)]);
    return [...uids].map(uid => {
      const v = vends.find(x => x.uid === uid) || { uid, nome: nomeDe(uid), mrr: 0, aceitas: 0, enviadas: 0, conv: 0 }, mv = metaVend(uid, rid, iv);
      return { ...v, mv, fr, p: mv.mrr ? v.mrr / mv.mrr : -1, s: situacao(v.mrr, mv.mrr, fr) };
    }).sort((a, b) => b.p - a.p || b.mrr - a.mrr || String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  }
  // Vendedores da revenda: com metas individuais, o realizado de cada um x a própria meta; sem elas, quanto cada um trouxe da meta da revenda
  function vendedoresMeta(vends, m, rid, iv, fr) {
    if (temMetaVend(rid, iv)) {
      const l = linhasVend(rid, vends, iv, fr), soma = l.reduce((t, x) => t + (x.mv.mrr || 0), 0), sem = l.filter(x => !temVend(x.mv)).length;
      return `<ol class="mtvlista">${l.map((x, i) => linhaVend(x, i, `${num(x.aceitas)}${x.mv.aceitas ? ' de ' + num(x.mv.aceitas) : ''} contrato${(x.mv.aceitas || x.aceitas) === 1 ? '' : 's'} · ${num(x.enviadas)}${x.mv.enviadas ? ' de ' + num(x.mv.enviadas) : ''} env`)).join('')}</ol>
        <p class="finnota">Soma das metas individuais: ${brl(soma)} de ${m.mrr ? brl(m.mrr) : '—'}/mês da revenda${m.mrr && Math.round(soma) !== Math.round(m.mrr) ? ` (${soma < m.mrr ? 'faltam ' + brl(m.mrr - soma) : 'passou ' + brl(soma - m.mrr)})` : ''}.${sem ? ` ${num(sem)} pessoa${sem === 1 ? '' : 's'} sem meta.` : ''}</p>`;
    }
    const uids = new Set([...daRevenda(rid), ...vends.map(v => v.uid)]);
    const l = ordenar([...uids].map(uid => vends.find(x => x.uid === uid) || { uid, nome: nomeDe(uid), mrr: 0, aceitas: 0, enviadas: 0, conv: 0, envContr: 0 }), 'mrr');
    if (!l.length) return '<p class="finvazio">Ninguém nesta revenda ainda.</p>';
    return `<ol class="finrank vend mtvend">${l.map((x, i) => `<li class="${i < 3 && x.mrr > 0 ? 'top' : ''}">
      <span class="finpos-n">${i + 1}</span>${avatar(x.uid, x.nome)}
      <span class="finrnome"><b title="${esc(x.nome)}">${esc(x.nome)}</b><small>${num(x.enviadas)} env · ${num(x.aceitas)} aceit · ${pct(x.conv)}</small></span>
      <span class="finbar" aria-hidden="true"><i style="width:${m.mrr ? Math.max(x.mrr ? 2 : 0, Math.min(1, x.mrr / m.mrr) * 100).toFixed(1) : 0}%"></i></span>
      <b class="finrval"><span>${brl(x.mrr)}<em>/mês</em></span>${m.mrr ? `<small class="mtpart">${pct(x.mrr / m.mrr)} da meta</small>` : ''}</b>
    </li>`).join('')}</ol><p class="finnota">${temMeta(m) ? 'A meta da revenda ainda não foi distribuída entre os vendedores. A barra mostra quanto cada um já trouxe da meta da revenda.' : 'A revenda ainda não tem meta neste período.'}</p>`;
  }
  // Pódio da meta (ADM, todas as revendas): quem está mais perto de bater a meta individual de receita
  function podioMeta(vends, iv, fr) {
    const l = [];
    Object.keys(revendas).forEach(rid => { if (temMetaVend(rid, iv)) linhasVend(rid, vends.filter(v => v.rev === rid), iv, fr).filter(x => x.mv.mrr).forEach(x => l.push({ ...x, rid })); });
    if (!l.length) return '';
    const top = l.sort((a, b) => b.p - a.p || b.mrr - a.mrr).slice(0, 5);
    return `<section class="fincard"><h3>Pódio da meta <small>% da meta individual de receita</small></h3><ol class="mtvlista">${top.map((x, i) => linhaVend(x, i, esc(nomeRev(x.rid)))).join('')}</ol></section>`;
  }
  // Minha meta (vendedor): anel com a receita, o que falta e os indicadores da própria meta
  function minhaMeta() {
    const ref = agora(), iv = intervalo(periodo, ref), rid = perfil.revenda, mv = metaVend(perfil.uid, rid, iv), mr = metaDe([rid], iv);
    if (!rid) return '<p class="finvazio">Você ainda não está numa revenda. As metas são definidas por revenda.</p>';
    if (!temVend(mv)) return `<section class="fincard mtvazia"><h3>Minha meta</h3><p class="finvazio">${temMeta(mr) ? 'Sua revenda já tem meta neste período, mas o gerente ainda não distribuiu entre os vendedores.' : 'Sua revenda ainda não tem meta neste período.'}</p></section>`;
    const r = resumo(visiveis(), iv), rt = ritmo(iv, ref), fr = rt[0], s = situacao(r.mrr, mv.mrr, fr);
    const p = mv.mrr ? Math.min(1, r.mrr / mv.mrr) : 0, C = 2 * Math.PI * 52;
    const proj = mv.mrr && fr > 0 && fr < 1 ? r.mrr / fr : null, restam = Math.max(0, rt[2] - rt[1]);
    const falta = CAMPOS_VEND.filter(c => mv[c.id] && r[c.id] < mv[c.id]).map(c => `<div><b>${c.id === 'mrr' ? brl(mv.mrr - r.mrr) : num(mv[c.id] - r[c.id])}</b><small>${c.id === 'mrr' ? 'por mês' : c.id === 'aceitas' ? (mv.aceitas - r.aceitas === 1 ? 'contrato' : 'contratos') : (mv.enviadas - r.enviadas === 1 ? 'proposta' : 'propostas')}</small></div>`);
    const desde = new Date(ref - 90 * 864e5), rua = visiveis().filter(x => { const d = enviadaEm(x); return d && d >= desde && !aceitaEm(x) && !x.crmPerdida; });
    return `${fr > 0 && fr < 1 ? `<p class="mtritmo">Dia útil ${num(rt[1])} de ${num(rt[2])}${restam ? ` · faltam ${num(restam)} dia${restam === 1 ? '' : 's'} út${restam === 1 ? 'il' : 'eis'}` : ''}.</p>` : ''}
      <div class="mtminha">
        <section class="fincard mtanelcard"><h3>Minha meta <small>receita recorrente nova</small></h3>
          ${mv.mrr ? `<div class="mtanel" role="img" aria-label="${pct(r.mrr / mv.mrr)} da meta de receita"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="fundo"/><circle cx="60" cy="60" r="52" class="valor ${s.cls}" style="stroke-dasharray:${(p * C).toFixed(1)} ${C.toFixed(1)}"/></svg>
            <span><b>${pct(r.mrr / mv.mrr)}</b><small>${brl(r.mrr)}<br>de ${brl(mv.mrr)}/mês</small></span></div>` : '<p class="finvazio">Sem meta de receita neste período.</p>'}
          <p class="mtanelsit">${pill(s)}${proj !== null ? `<small>projeção ${brl(proj)}/mês</small>` : ''}</p>
        </section>
        <section class="fincard"><h3>${falta.length ? 'Para bater a meta faltam' : 'Meta batida'}</h3>
          ${falta.length ? `<div class="mtfaltam">${falta.join('')}</div>` : '<p class="mtmsg">Você já bateu todas as metas do período.</p>'}
          ${rua.length && falta.length ? `<p class="finnota">Você tem ${num(rua.length)} proposta${rua.length === 1 ? '' : 's'} em aberto (enviadas nos últimos 90 dias, sem contrato), somando ${brl(rua.reduce((t, x) => t + (Number(x.totMen) || 0), 0))}/mês.</p>` : ''}
        </section>
      </div>
      <div class="finkpis mtkpis mtkpis3">${kpisMeta(r, mv, fr, CAMPOS_VEND)}</div>`;
  }
  function desenharMetas() {
    const box = $('finMetas'); if (!box) return;
    if (definindo && admin) { box.innerHTML = telaDefinir(); return; }
    if (distribuindo && podeDistribuir(distribuindo)) { box.innerHTML = telaDistribuir(); return; }
    if (!carregado || !metasOk) { box.innerHTML = '<p class="finvazio">Carregando as metas…</p>'; return; }
    if (metasErro) { box.innerHTML = `<p class="finvazio">Não foi possível ler as metas (${esc(metasErro)}). ${admin ? 'Confira se as regras de docs/metas-firestore.rules estão publicadas no Firestore.' : 'Avise o administrador.'}</p>`; return; }
    if (!admin && !gerente) { box.innerHTML = minhaMeta(); return; }
    const ref = agora(), ivP = intervalo(periodo, ref), lista = visiveis();
    const rids = admin ? (fRev ? [fRev] : Object.keys(revendas)) : [perfil.revenda];
    const m = metaDe(rids, ivP);
    // Período com meta só em alguns meses: o realizado e o ritmo contam só esses meses, para comparar o mesmo pedaço
    const iv = m.meses && m.meses < m.total ? m.lista.map(id => { const a = mesDe(id); return [a, new Date(a.getFullYear(), a.getMonth() + 1, 1)]; }) : ivP;
    const r = resumo(lista, iv), rt = ritmo(iv, ref), fr = rt[0], vends = porVendedor(lista, iv);
    const visao = admin && !fRev ? 'todas' : 'revenda', podio = visao === 'todas' ? podioMeta(vends, iv, fr) : '';
    const aviso = m.meses && m.meses < m.total ? `<p class="mtaviso">${ic(IC_SIT.aten)}Só ${num(m.meses)} de ${num(m.total)} meses do período têm meta. Meta e realizado mostrados somam apenas esses meses.</p>` : '';
    box.innerHTML = `${fr > 0 && fr < 1 ? `<p class="mtritmo">Dia útil ${num(rt[1])} de ${num(rt[2])} · o traço nas barras marca onde a meta deveria estar hoje e a parte listrada é a projeção no ritmo atual.</p>` : ''}${aviso}
      <div class="finkpis mtkpis">${kpisMeta(r, m, fr)}</div>
      <div class="fingrid">
        ${visao === 'todas'
          ? `<section class="fincard mtlargo"><h3>Revendas: realizado x meta <small>receita recorrente nova · ordenado por % da meta · toque para ver a revenda</small></h3>${rankingMeta(vends, iv, fr)}</section>`
          : `<section class="fincard"><h3>Vendedores da revenda ${podeDistribuir(rids[0]) ? `<button type="button" class="findefbtn mini" id="mtDistribuir">${ic(IC.conv)}Distribuir meta</button>` : '<small>receita recorrente nova no período</small>'}</h3>${vendedoresMeta(vends, m, rids[0], iv, fr)}</section>
             <section class="fincard"><h3>Histórico da meta <small>% da meta de receita atingido por mês</small></h3>${historicoMeta(rids, lista)}</section>`}
        ${visao === 'todas' && podio ? podio : ''}<section class="fincard${visao === 'todas' && podio ? '' : ' mtlargo'}"><h3>Alertas da meta</h3>${alertasMeta(vends, iv, fr, rt)}</section>
      </div>`;
    carregarFotos(visao === 'revenda' ? [...new Set([...daRevenda(rids[0]), ...vends.map(v => v.uid)])] : vends.map(v => v.uid));
  }

  /* ---------- Aba Projeção: fechamento previsto do mês e próximos 3 meses ----------
     Base (escolha na tela): mês anterior, média dos últimos 3 ou dos últimos 6 meses fechados.
     Fechamento previsto = o que já entrou no mês + base × parte dos dias úteis que ainda falta (mesmo ritmo das Metas).
     Faixa provável: ± o desvio dos últimos 6 meses, proporcional ao que falta do mês.
     Próximos 3 meses: a base mais metade da tendência dos últimos 6 meses (para não exagerar uma alta ou queda).
     Propostas em aberto: enviadas nos últimos 90 dias, sem contrato e não perdidas. A chance de cada uma vem do próprio histórico:
     das propostas de 1 a 12 meses atrás que ainda estavam sem contrato na mesma idade, quantas fecharam depois. */
  let baseProj = (() => { try { return localStorage.getItem('sgProjBase') || '3m'; } catch (e) { return '3m'; } })();
  const BASES = [{ id: 'ant', nome: 'Mês anterior', n: 1, txt: 'o mês anterior' }, { id: '3m', nome: 'Últimos 3 meses', n: 3, txt: 'a média dos últimos 3 meses' }, { id: '6m', nome: 'Últimos 6 meses', n: 6, txt: 'a média dos últimos 6 meses' }];
  const MESES_L = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const ivMes = (ref, i) => [new Date(ref.getFullYear(), ref.getMonth() + i, 1), new Date(ref.getFullYear(), ref.getMonth() + i + 1, 1)];
  const IDADES = [[0, 7], [8, 15], [16, 30], [31, 60], [61, 90]];
  const diasEntre = (a, b) => Math.floor((b - a) / 864e5);
  const abertaProj = (p, ref) => { const e = enviadaEm(p); return !!e && !aceitaEm(p) && !p.crmPerdida && diasEntre(e, ref) <= 90 && e <= ref; };
  // Chance de fechar por idade da proposta, calculada no histórico da lista
  function chances(lista, ref) {
    const hist = lista.filter(p => { const e = enviadaEm(p); return e && diasEntre(e, ref) > 30 && diasEntre(e, ref) <= 365; });
    const geral = hist.length ? hist.filter(p => aceitaEm(p)).length / hist.length : 0;
    return IDADES.map(([ini]) => {
      // ainda sem contrato quando tinha essa idade (as perdidas entram: não se sabe em que dia foram perdidas)
      const vivas = hist.filter(p => { const a = aceitaEm(p), e = enviadaEm(p); return diasEntre(e, ref) > ini && (!a || diasEntre(e, a) >= ini); });
      const ok = vivas.filter(p => aceitaEm(p)).length;
      return vivas.length >= 10 ? ok / vivas.length : geral * (ini > 30 ? .5 : 1);
    });
  }
  function projecao(lista, ref, base) {
    const n = (BASES.find(b => b.id === base) || BASES[1]).n;
    const meses = [-6, -5, -4, -3, -2, -1].map(i => resumo(lista, ivMes(ref, i)));
    const med = k => meses.slice(-n).reduce((s, x) => s + x[k], 0) / n;
    const dp = k => { const v = meses.map(x => x[k]), m = v.reduce((a, b) => a + b, 0) / 6; return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / 6); };
    const incl = k => { const v = meses.map(x => x[k]), ym = v.reduce((a, b) => a + b, 0) / 6; let a = 0, b = 0; v.forEach((y, i) => { a += (i - 2.5) * (y - ym); b += (i - 2.5) ** 2; }); return a / b; };
    const atual = resumo(lista, ivMes(ref, 0)), rt = ritmo(ivMes(ref, 0), ref), falta = 1 - rt[0];
    const prev = k => atual[k] + med(k) * falta;
    const mrr = prev('mrr'), sd = dp('mrr') * falta * 1.2;
    const passo = incl('mrr') / 2, centro = (n - 1) / 2 + 1;
    const fut = [1, 2, 3].map(i => { const v = Math.max(0, med('mrr') + passo * (centro + i)); return { iv: ivMes(ref, i), v, lo: Math.max(0, v - dp('mrr')), hi: v + dp('mrr') }; });
    return { n, meses, atual, rt, falta, med: med('mrr'), mrr, lo: Math.max(atual.mrr, mrr - sd), hi: mrr + sd, aceitas: prev('aceitas'), enviadas: prev('enviadas'), fut, passo, ant: meses[5] };
  }
  const dlt = (a, b, txt) => { if (!b) return `<small class="findelta neutro">sem base em ${esc(txt)}</small>`; const p = Math.round((a - b) / b * 100); return `<small class="findelta ${p > 0 ? 'sobe' : p < 0 ? 'desce' : 'neutro'}">${p > 0 ? '+' : ''}${p}% <span>vs. ${esc(txt)}</span></small>`; };
  function graficoProj(pj, ref) {
    const cols = [...pj.meses.map((x, i) => ({ d: ivMes(ref, i - 6)[0], real: x.mrr })), { d: ivMes(ref, 0)[0], real: pj.atual.mrr, prev: Math.max(0, pj.mrr - pj.atual.mrr), lo: pj.lo, hi: pj.hi, atual: true }, ...pj.fut.map(f => ({ d: f.iv[0], prev: f.v, lo: f.lo, hi: f.hi }))];
    const max = Math.max(1, ...cols.map(c => Math.max((c.real || 0) + (c.prev || 0), c.hi || 0))) * 1.12;
    const H0 = 220, W = 760, cw = W / cols.length, y = v => H0 - v / max * H0, k = v => v >= 1e3 ? (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : num(Math.round(v));
    const barras = cols.map((c, i) => {
      const x = i * cw + cw * .2, w = cw * .6, tot = (c.real || 0) + (c.prev || 0), cx = x + w / 2; let s = '';
      if (c.real) s += `<rect x="${x}" y="${y(c.real)}" width="${w}" height="${H0 - y(c.real)}" rx="4" fill="var(--accent)"/>`;
      if (c.prev) s += `<rect x="${x}" y="${y(tot)}" width="${w}" height="${H0 - y(c.prev)}" rx="4" fill="url(#pjListra)" stroke="var(--accent)" stroke-dasharray="4 3"/>`;
      if (c.hi) s += `<path d="M${cx} ${y(c.hi)}V${y(c.lo)}M${cx - 6} ${y(c.hi)}h12M${cx - 6} ${y(c.lo)}h12" stroke="var(--fg)" stroke-opacity=".55" fill="none"/>`;
      s += `<text x="${cx}" y="${y(Math.max(tot, c.hi || 0)) - 8}" text-anchor="middle" font-size="11" fill="var(--muted)">${k(tot)}</text>`;
      s += `<text x="${cx}" y="${H0 + 18}" text-anchor="middle" font-size="12" font-weight="${c.atual ? 700 : 400}" fill="${c.atual ? 'var(--fg)' : 'var(--muted)'}">${MESES[c.d.getMonth()]}</text>`;
      return `<g><title>${MESES_L[c.d.getMonth()]}: ${c.real !== undefined && !c.prev ? 'realizado ' + brl(c.real) : c.real ? `já entrou ${brl(c.real)}, previsto ${brl(tot)}` : 'projeção ' + brl(tot)}</title>${s}</g>`;
    }).join('');
    const sep = 6 * cw;
    return `<svg class="pjgraf" viewBox="-4 -26 ${W + 8} ${H0 + 50}" role="img" aria-label="Receita recorrente nova: 6 meses realizados, o mês atual e a projeção dos próximos 3 meses">
      <defs><pattern id="pjListra" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="var(--accent-soft)"/><rect width="3" height="8" fill="var(--accent)" fill-opacity=".45"/></pattern></defs>
      <line x1="0" x2="${W}" y1="${H0}" y2="${H0}" stroke="var(--line)"/><line x1="${sep}" x2="${sep}" y1="-22" y2="${H0}" stroke="var(--line)" stroke-dasharray="3 3"/><text x="${sep + 6}" y="-12" font-size="11" fill="var(--muted)">daqui pra frente, projeção</text>${barras}</svg>
      <p class="pjleg"><span><i></i>realizado</span><span><i class="lst"></i>projeção</span><span><i class="fx"></i>faixa provável</span></p>`;
  }
  function desenharProj() {
    const box = $('finProj'); if (!box) return;
    if (!carregado) { box.innerHTML = '<p class="finvazio">Carregando os números…</p>'; return; }
    const ref = agora(), lista = visiveis(), b = BASES.find(x => x.id === baseProj) || BASES[1], pj = projecao(lista, ref, b.id);
    const nm = MESES_L[ref.getMonth()], nmA = MESES_L[(ref.getMonth() + 11) % 12], mes = mesId(ref);
    // Meta do mês: revendas (ADM e gerente) ou a meta individual (vendedor)
    const rids = admin ? (fRev ? [fRev] : Object.keys(revendas)) : perfil.revenda ? [perfil.revenda] : [];
    const metaInd = uid => numMeta(metas[`${mes}_${revDe(uid)}`]?.vendedores?.[uid]?.mrr);
    const meta = admin || gerente ? metaDe(rids, ivMes(ref, 0)).mrr : metaInd(perfil.uid);
    const ch = chances(lista, ref), abertas = lista.filter(p => abertaProj(p, ref)).map(p => { const d = diasEntre(enviadaEm(p), ref), i = IDADES.findIndex(([a, z]) => d >= a && d <= z); return { p, d, ch: ch[i < 0 ? 4 : i] || 0, v: Number(p.totMen) || 0 }; }).sort((a, z) => z.ch * z.v - a.ch * a.v || z.v - a.v);
    const pipe = abertas.reduce((s, x) => s + x.ch * x.v, 0), falta = Math.max(0, pj.mrr - pj.atual.mrr);
    const soma3 = pj.fut.reduce((s, f) => s + f.v, 0);
    const tile = (cls, icone, rot, val, sub, dl) => `<div class="finkpi ${cls}"><span class="finkpirot">${ic(icone)}${rot}</span><b>${val}</b>${sub ? `<small class="finkpisub">${sub}</small>` : ''}${dl}</div>`;
    const kp = tile('hero', IC.conv, 'Fechamento previsto de ' + nm, brl(pj.mrr) + '<em>/mês</em>', `entre ${brl(pj.lo)} e ${brl(pj.hi)} · já entrou ${brl(pj.atual.mrr)}`, dlt(pj.mrr, pj.ant.mrr, `${nmA} (${brl(pj.ant.mrr)})`))
      + tile('', IC.ace, 'Contratos previstos', num(Math.round(pj.aceitas)), `${num(pj.atual.aceitas)} já aceito${pj.atual.aceitas === 1 ? '' : 's'}`, dlt(pj.aceitas, pj.ant.aceitas, nmA))
      + tile('', IC.env, 'Propostas previstas', num(Math.round(pj.enviadas)), `${num(pj.atual.enviadas)} já enviada${pj.atual.enviadas === 1 ? '' : 's'}`, dlt(pj.enviadas, pj.ant.enviadas, nmA))
      + (meta ? tile('', IC.conv, admin || gerente ? 'Meta do mês' : 'Sua meta do mês', pct(pj.mrr / meta), `previsto ÷ meta de ${brl(meta)}`, `<small class="findelta ${pj.mrr >= meta ? 'sobe' : 'desce'}">${pj.mrr >= meta ? 'deve bater a meta' : 'faltam ' + brl(meta - pj.mrr) + ' no previsto'}</small>`)
        : tile('', IC.conv, 'Meta do mês', '—', 'sem meta de receita neste mês', '<small class="findelta neutro">defina na aba Metas</small>'))
      + tile('', IC.mrr, 'Próximos 3 meses', brl(soma3), `receita nova somada, ${MESES[pj.fut[0].iv[0].getMonth()]} a ${MESES[pj.fut[2].iv[0].getMonth()]}`, `<small class="findelta ${pj.passo > 0 ? 'sobe' : pj.passo < 0 ? 'desce' : 'neutro'}">${pj.passo > 0 ? 'tendência de alta' : pj.passo < 0 ? 'tendência de queda' : 'estável'}</small>`);
    const parte = (rot, sub, v, cls = '') => `<div class="pjpart"><span>${rot}<small>${sub}</small></span><b class="${cls}">${v}</b></div>`;
    const como = `<div class="pjcomo">${parte('Já entrou em ' + nm, `${num(pj.atual.aceitas)} contrato${pj.atual.aceitas === 1 ? '' : 's'} aceito${pj.atual.aceitas === 1 ? '' : 's'} até hoje`, brl(pj.atual.mrr))}
      ${parte('+ O que deve entrar até o fim do mês', `${pct(pj.falta)} dos dias úteis ainda faltam × ${b.txt} (${brl(pj.med)})`, brl(falta))}
      ${parte('= Fechamento previsto', `faixa provável ${brl(pj.lo)} a ${brl(pj.hi)}`, brl(pj.mrr), 'pjtot')}
      ${abertas.length ? `<div class="pjcob"><div><span style="width:${falta ? Math.min(100, pipe / falta * 100).toFixed(1) : 100}%"></span></div><small>As ${num(abertas.length)} propostas em aberto valem <b>${brl(pipe)}</b> pela chance de fechar${!falta ? '.' : pipe >= falta ? ` e já cobrem <b>todo</b> o que falta entrar, com folga de ${brl(pipe - falta)}.` : ` e cobrem <b>${pct(pipe / falta)}</b> do que falta entrar.`}</small></div>` : ''}</div>`;
    const lst = abertas.filter(x => x.ch >= .05).slice(0, 6);
    const props6 = lst.length ? `<ul class="finmaior">${lst.map(x => { const fa = fantasia(x.p); return `<li><span><b title="${esc(fa || x.p.cliente)}">${esc(fa || x.p.cliente || '(sem nome)')}</b><small>${esc([(admin || gerente) ? nomeDe(x.p.owner, x.p) : '', x.d ? `enviada há ${num(x.d)} dia${x.d === 1 ? '' : 's'}` : 'enviada hoje'].filter(Boolean).join(' · '))}</small></span><span class="pjch"><span class="mtpill ${x.ch >= .5 ? 'ok' : 'ritmo'}">${pct(x.ch)} de chance</span><b class="finrval">${brl(x.v)}<em>/mês</em></b></span></li>`; }).join('')}</ul><p class="finnota">Chance calculada no histórico: das propostas com a mesma idade que ainda estavam sem contrato, quantas fecharam depois.</p>`
      : `<p class="finvazio">${abertas.length ? 'As propostas em aberto estão paradas há tempo demais: pelo histórico, a chance de fechar é muito baixa.' : 'Nenhuma proposta em aberto nos últimos 90 dias.'}</p>`;
    // Tabela: revendas (ADM sem filtro) ou vendedores (ADM com revenda escolhida e gerente). O vendedor não vê tabela.
    let tab = '';
    const linhaTab = (nome, l, mt) => { const p = projecao(l, ref, b.id), s = !mt ? { cls: 'neutro', txt: 'sem meta' } : p.mrr >= mt ? { cls: 'ok', txt: 'deve bater' } : p.mrr >= mt * .85 ? { cls: 'ritmo', txt: 'perto' } : { cls: 'ruim', txt: 'abaixo' }; return { nome, p, mt, s }; };
    if (admin && !fRev) tab = Object.keys(revendas).map(rid => linhaTab(nomeRev(rid), lista.filter(p => revDe(p.owner) === rid), metaDe([rid], ivMes(ref, 0)).mrr));
    else if (admin || gerente) { const rid = fRev || perfil.revenda, uids = [...new Set([...Object.keys(usuarios).filter(u => usuarios[u].revenda === rid), ...lista.map(p => p.owner).filter(Boolean)])]; tab = uids.map(u => linhaTab(nomeDe(u), lista.filter(p => p.owner === u), metaInd(u))).filter(x => x.p.mrr || x.p.ant.mrr || x.mt); }
    const tabela = Array.isArray(tab) && tab.length ? `<table class="pjtab"><thead><tr><th>${admin && !fRev ? 'Revenda' : 'Vendedor'}</th><th class="r">${MESES_L[(ref.getMonth() + 11) % 12].replace(/^./, c => c.toUpperCase())}</th><th class="r">Já entrou</th><th class="r">Previsto</th><th class="r">Meta</th><th></th></tr></thead><tbody>${tab.sort((a, z) => z.p.mrr - a.p.mrr).map(x => `<tr><td><b>${esc(x.nome)}</b></td><td class="r">${brl(x.p.ant.mrr)}</td><td class="r" data-rot="já entrou">${brl(x.p.atual.mrr)}</td><td class="r"><b>${brl(x.p.mrr)}</b> ${x.p.ant.mrr ? dlt(x.p.mrr, x.p.ant.mrr, '').replace(/ <span>.*<\/span>/, '') : ''}</td><td class="r">${x.mt ? brl(x.mt) : '—'}</td><td>${pill(x.s)}</td></tr>`).join('')}</tbody></table>` : '';
    box.innerHTML = `<div class="pjbase"><span>Base da projeção</span><span class="finseg" id="pjBase" role="group" aria-label="Base da projeção">${BASES.map(x => `<button type="button" data-base="${x.id}" aria-pressed="${x.id === b.id}">${x.nome}</button>`).join('')}</span></div>
      <div class="finkpis">${kp}</div>
      <div class="pjgrid">
        <section class="fincard"><h3>Realizado e projeção <small>receita recorrente nova por mês</small></h3>${graficoProj(pj, ref)}</section>
        <section class="fincard"><h3>Como chegamos no número <small>fechamento de ${nm}</small></h3>${como}</section>
        ${tabela ? `<section class="fincard"><h3>Projeção por ${admin && !fRev ? 'revenda' : 'vendedor'} <small>fechamento previsto x meta</small></h3>${tabela}</section>` : ''}
        <section class="fincard${tabela ? '' : ' pjlargo'}"><h3>Propostas que podem fechar <small>em aberto, maior valor provável primeiro</small></h3>${props6}</section>
      </div>`;
  }

  /* Definir metas (só ADM): tabela de revendas x indicadores do mês escolhido */
  function sugestao(rid, mes) {
    const ini = mesDe(mes), lista = props.filter(p => revDe(p.owner) === rid), ms = [];
    for (let i = 3; i >= 1; i--) { const a = new Date(ini.getFullYear(), ini.getMonth() - i, 1); ms.push(resumo(lista, [a, new Date(a.getFullYear(), a.getMonth() + 1, 1)])); }
    const med = k => ms.reduce((s, x) => s + x[k], 0) / ms.length;
    const env = ms.reduce((s, x) => s + x.enviadas, 0), contr = ms.reduce((s, x) => s + x.envContr, 0);
    return { mrr: Math.ceil(med('mrr') * 1.1 / 10) * 10, aceitas: Math.ceil(med('aceitas') * 1.1), enviadas: Math.ceil(med('enviadas') * 1.1), conv: env ? Math.round(contr / env * 100) : 0 };
  }
  const mesesDef = () => { const r = agora(); return [-1, 0, 1, 2].map(i => mesId(new Date(r.getFullYear(), r.getMonth() + i, 1))); };
  function carregarRascunho() {
    rascunho = {};
    Object.keys(revendas).forEach(rid => { const x = metas[`${mesDef}_${rid}`] || {}; rascunho[rid] = {}; CAMPOS_META.forEach(c => { const v = numMeta(x[c.id]); rascunho[rid][c.id] = v === null ? '' : String(v); }); });
  }
  // Conversão mínima = contratos aceitos ÷ propostas enviadas da própria meta (calculada, não é digitada)
  const convAuto = x => { const a = valCampo(x?.aceitas ?? ''), e = valCampo(x?.enviadas ?? ''); return a !== null && e ? Math.round(a / e * 100) : null; };
  const convTotal = rids => { const a = rids.reduce((t, r) => t + (valCampo(rascunho[r]?.aceitas ?? '') || 0), 0), e = rids.reduce((t, r) => t + (valCampo(rascunho[r]?.enviadas ?? '') || 0), 0); return e ? Math.round(a / e * 100) + '%' : '—'; };
  const valCampo = v => { const n = Number(String(v).replace(/\./g, '').replace(',', '.')); return String(v).trim() === '' || !isFinite(n) || n < 0 ? null : n; };
  function telaDefinir() {
    const rids = Object.keys(revendas).sort((a, b) => nomeRev(a).localeCompare(nomeRev(b), 'pt-BR'));
    const nVend = rid => Object.values(usuarios).filter(u => u.revenda === rid).length;
    const tot = k => rids.reduce((s, rid) => s + (valCampo(rascunho[rid]?.[k]) || 0), 0);
    const ant = mesId(new Date(mesDe(mesDef).getFullYear(), mesDe(mesDef).getMonth() - 1, 1));
    const temAnt = rids.some(rid => metas[`${ant}_${rid}`]);
    return `<section class="fincard mtdef">
      <div class="mtdefhead"><div><h3>Definir metas <small>valores do mês, por revenda</small></h3><p class="finnota">Sugestão: média dos 3 meses anteriores + 10%. Campo vazio fica sem meta. A conversão mínima é calculada: contratos aceitos ÷ propostas enviadas.</p></div>
        <span class="finseg" id="mtMeses" role="group" aria-label="Mês das metas">${mesesDef().map(m => `<button type="button" data-mes="${m}" aria-pressed="${m === mesDef}">${mesNome(m)}</button>`).join('')}</span></div>
      ${rids.length ? `<div class="mttabwrap"><table class="mttab">
        <thead><tr><th>Revenda</th>${CAMPOS_META.map(c => `<th class="r">${c.id === 'conv' ? 'Conversão mínima <small class="mtthauto">automática</small>' : c.nome}</th>`).join('')}</tr></thead>
        <tbody>${rids.map(rid => { const s = sugestao(rid, mesDef); return `<tr><td><span class="mtdefrev">${avatarRev(rid, nomeRev(rid))}<span><b>${esc(nomeRev(rid))}</b><small>${num(nVend(rid))} pessoa${nVend(rid) === 1 ? '' : 's'}</small></span></span></td>
          ${CAMPOS_META.map(c => c.id === 'conv' ? `<td class="r" data-rot="Conversão mínima"><span class="mtauto" data-conv="${esc(rid)}" aria-live="polite">${convAuto(rascunho[rid]) === null ? '—' : convAuto(rascunho[rid]) + '%'}</span><small class="mtsug">contratos ÷ propostas${s.conv ? ` · histórico ${s.conv}%` : ''}</small></td>` : `<td class="r" data-rot="${esc(c.nome)}"><label class="mtcampo"><span>${c.id === 'mrr' ? 'R$' : ''}</span><input type="text" inputmode="numeric" data-rid="${esc(rid)}" data-k="${c.id}" value="${esc(rascunho[rid]?.[c.id] ?? '')}" aria-label="${esc(c.nome)} de ${esc(nomeRev(rid))}" placeholder="—"><span>${c.id === 'conv' ? '%' : ''}</span></label><small class="mtsug">${s[c.id] ? `sugestão ${c.id === 'mrr' ? brl(s[c.id]) : c.id === 'conv' ? s[c.id] + '%' : num(s[c.id])}` : 'sem histórico'}</small></td>`).join('')}</tr>`; }).join('')}</tbody>
        <tfoot><tr><td>Total</td><td class="r" data-rot="Receita">${brl(tot('mrr'))}</td><td class="r" data-rot="Contratos">${num(tot('aceitas'))}</td><td class="r" data-rot="Propostas">${num(tot('enviadas'))}</td><td class="r" data-rot="Conversão">${convTotal(rids)}</td></tr></tfoot>
      </table></div>` : '<p class="finvazio">Cadastre as revendas em Administração > Revendas.</p>'}
      ${msgMetas ? `<p class="mtmsg" role="status">${esc(msgMetas)}</p>` : ''}
      <div class="mtdefbot">
        <button type="button" id="mtVoltar">Voltar</button>
        <span class="mtdefacoes"><button type="button" id="mtCopiar"${temAnt ? '' : ' disabled title="O mês anterior não tem metas"'}>Copiar ${mesNome(ant)}</button><button type="button" id="mtSugerir">Aplicar sugestões</button><button type="button" class="primary" id="mtSalvar"${salvandoMetas ? ' disabled' : ''}>${salvandoMetas ? 'Salvando…' : 'Salvar metas'}</button></span>
      </div></section>`;
  }
  async function salvarMetas() {
    if (salvandoMetas) return;
    if (!F) { msgMetas = 'Prévia: as metas não são gravadas.'; desenharMetas(); return; }
    salvandoMetas = true; msgMetas = ''; desenharMetas();
    try {
      const b = F.writeBatch(db);
      Object.keys(revendas).forEach(rid => {
        const ref = F.doc(db, 'metas', `${mesDef}_${rid}`), vals = {};
        CAMPOS_META.forEach(c => { vals[c.id] = c.id === 'conv' ? convAuto(rascunho[rid]) : valCampo(rascunho[rid]?.[c.id] ?? ''); });
        if (Object.values(vals).every(v => v === null)) { if (metas[`${mesDef}_${rid}`]) b.delete(ref); return; }
        const d = { mes: mesDef, revenda: rid, atualizado: F.serverTimestamp(), por: perfil.uid };
        CAMPOS_META.forEach(c => { d[c.id] = vals[c.id] === null ? F.deleteField() : vals[c.id]; });
        b.set(ref, d, { merge: true });
      });
      await b.commit();
      msgMetas = `Metas de ${mesNome(mesDef)} salvas.`; avisosAgendar();
    } catch (e) { msgMetas = `Não foi possível salvar (${e && e.code || 'erro'}). Confira se as regras de docs/metas-firestore.rules estão publicadas.`; }
    salvandoMetas = false; desenharMetas();
  }
  /* Distribuir meta (gerente da revenda ou ADM): metas individuais do mês, que somam a meta da revenda */
  function carregarDist() {
    rascDist = {};
    const v = metas[`${mesDist}_${distribuindo}`]?.vendedores || {};
    daRevenda(distribuindo).forEach(uid => { rascDist[uid] = {}; CAMPOS_VEND.forEach(c => { const x = numMeta(v[uid]?.[c.id]); rascDist[uid][c.id] = x === null ? '' : String(x); }); });
  }
  function totaisDist() {
    const doc = metas[`${mesDist}_${distribuindo}`] || {}, uids = Object.keys(rascDist);
    return CAMPOS_VEND.map(c => { const t = uids.reduce((a, u) => a + (valCampo(rascDist[u]?.[c.id]) || 0), 0), m = numMeta(doc[c.id]); return { c, t, m }; });
  }
  const txtTotal = ({ c, t, m }) => `${c.id === 'mrr' ? brl(t) : num(t)}${m !== null ? `<small class="${Math.round(t) === Math.round(m) ? 'ok' : 'dif'}">de ${c.id === 'mrr' ? brl(m) : num(m)}${Math.round(t) === Math.round(m) ? '' : t < m ? ' · faltam ' + (c.id === 'mrr' ? brl(m - t) : num(m - t)) : ' · passou ' + (c.id === 'mrr' ? brl(t - m) : num(t - m))}</small>` : ''}`;
  function telaDistribuir() {
    const rid = distribuindo, doc = metas[`${mesDist}_${rid}`], uids = Object.keys(rascDist).sort((a, b) => nomeDe(a).localeCompare(nomeDe(b), 'pt-BR'));
    const a = mesDe(mesDist), ant = mesId(new Date(a.getFullYear(), a.getMonth() - 1, 1)), temAnt = !!metas[`${ant}_${rid}`]?.vendedores;
    const meses = (() => { const r = agora(); return [-1, 0, 1, 2].map(i => mesId(new Date(r.getFullYear(), r.getMonth() + i, 1))); })();
    const corpo = !doc || !temMeta({ mrr: numMeta(doc.mrr), aceitas: numMeta(doc.aceitas), enviadas: numMeta(doc.enviadas) })
      ? `<p class="finvazio">A revenda ainda não tem meta em ${mesNome(mesDist)}. ${admin ? 'Defina primeiro a meta da revenda em Definir metas.' : 'Quem define a meta da revenda é o administrador.'}</p>`
      : !uids.length ? '<p class="finvazio">Ninguém nesta revenda ainda.</p>'
      : `<p class="finnota">Meta da revenda em ${mesNome(mesDist)}: ${CAMPOS_VEND.filter(c => numMeta(doc[c.id]) !== null).map(c => `${c.curto.toLowerCase()} ${c.id === 'mrr' ? brl(doc.mrr) : num(doc[c.id])}`).join(' · ')}. Campo vazio fica sem meta.</p>
        <div class="mttabwrap"><table class="mttab mtdist">
        <thead><tr><th>Vendedor</th>${CAMPOS_VEND.map(c => `<th class="r">${c.nome}</th>`).join('')}</tr></thead>
        <tbody>${uids.map(uid => `<tr><td><span class="mtdefrev">${avatar(uid, nomeDe(uid))}<span><b>${esc(nomeDe(uid))}</b></span></span></td>
          ${CAMPOS_VEND.map(c => `<td class="r" data-rot="${esc(c.nome)}"><label class="mtcampo"><span>${c.id === 'mrr' ? 'R$' : ''}</span><input type="text" inputmode="numeric" data-uid="${esc(uid)}" data-k="${c.id}" value="${esc(rascDist[uid]?.[c.id] ?? '')}" aria-label="${esc(c.nome)} de ${esc(nomeDe(uid))}" placeholder="—"><span></span></label></td>`).join('')}</tr>`).join('')}</tbody>
        <tfoot><tr><td>Soma</td>${totaisDist().map(x => `<td class="r" data-rot="${esc(x.c.curto)}">${txtTotal(x)}</td>`).join('')}</tr></tfoot>
        </table></div>`;
    const podeSalvar = doc && uids.length;
    return `<section class="fincard mtdef">
      <div class="mtdefhead"><div><h3>Distribuir meta <small>${esc(nomeRev(rid))}</small></h3><p class="finnota">Divida a meta da revenda entre as pessoas da equipe. A soma aparece embaixo.</p></div>
        <span class="finseg" id="mtMesesDist" role="group" aria-label="Mês da distribuição">${meses.map(m => `<button type="button" data-mesd="${m}" aria-pressed="${m === mesDist}">${mesNome(m)}</button>`).join('')}</span></div>
      ${corpo}
      ${msgMetas ? `<p class="mtmsg" role="status">${esc(msgMetas)}</p>` : ''}
      <div class="mtdefbot">
        <button type="button" id="mtVoltar">Voltar</button>
        <span class="mtdefacoes">${podeSalvar ? `<button type="button" id="mtCopiarDist"${temAnt ? '' : ' disabled title="O mês anterior não tem distribuição"'}>Copiar ${mesNome(ant)}</button><button type="button" id="mtDividir">Dividir igualmente</button><button type="button" class="primary" id="mtSalvarDist"${salvandoMetas ? ' disabled' : ''}>${salvandoMetas ? 'Salvando…' : 'Salvar distribuição'}</button>` : ''}</span>
      </div></section>`;
  }
  // Divide a meta da revenda igualmente: receita em múltiplos de R$ 10, contagens inteiras (a sobra vai para os primeiros)
  function dividirIgual() {
    const doc = metas[`${mesDist}_${distribuindo}`] || {}, uids = Object.keys(rascDist).sort((a, b) => nomeDe(a).localeCompare(nomeDe(b), 'pt-BR')), n = uids.length; if (!n) return;
    CAMPOS_VEND.forEach(c => {
      const m = numMeta(doc[c.id]); if (m === null) return;
      const passo = c.id === 'mrr' ? 10 : 1, base = Math.floor(m / n / passo) * passo; let sobra = Math.round((m - base * n) / passo);
      uids.forEach(u => { const v = base + (sobra > 0 ? passo : 0); if (sobra > 0) sobra--; rascDist[u][c.id] = String(v); });
    });
  }
  async function salvarDist() {
    if (salvandoMetas) return;
    if (!F) { msgMetas = 'Prévia: a distribuição não é gravada.'; desenharMetas(); return; }
    salvandoMetas = true; msgMetas = ''; desenharMetas();
    try {
      const v = {};
      Object.entries(rascDist).forEach(([uid, x]) => { const o = {}; CAMPOS_VEND.forEach(c => { const n = valCampo(x[c.id]); if (n !== null) o[c.id] = n; }); if (Object.keys(o).length) v[uid] = o; });
      await F.updateDoc(F.doc(db, 'metas', `${mesDist}_${distribuindo}`), { vendedores: v, atualizadoVend: F.serverTimestamp(), porVend: perfil.uid });
      msgMetas = `Distribuição de ${mesNome(mesDist)} salva. Cada vendedor vê a própria meta na aba Metas.`; avisosAgendar();
    } catch (e) { msgMetas = `Não foi possível salvar (${e && e.code || 'erro'}). ${admin ? 'Confira se as regras de docs/metas-firestore.rules estão publicadas.' : 'Avise o administrador.'}`; }
    salvandoMetas = false; desenharMetas();
  }
  function abrirDistribuir(rid) { distribuindo = rid; definindo = false; msgMetas = ''; mesDist = mesId(agora()); carregarDist(); aba = 'metas'; desenhar(); }
  function ligarMetas() {
    const box = $('finMetas'); if (!box || box.dataset.ok) return; box.dataset.ok = '1';
    box.addEventListener('click', e => {
      const rv = e.target.closest('button[data-rev]'); if (rv) { fRev = rv.dataset.rev; guardaFiltro(); montarRevendas(); desenhar(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      const ms = e.target.closest('#mtMeses button[data-mes]'); if (ms) { mesDef = ms.dataset.mes; msgMetas = ''; carregarRascunho(); desenharMetas(); return; }
      if (e.target.closest('#mtVoltar')) { definindo = false; distribuindo = ''; msgMetas = ''; desenhar(); return; }
      if (e.target.closest('#mtDistribuir')) { abrirDistribuir(admin ? fRev : perfil.revenda); return; }
      const md = e.target.closest('#mtMesesDist button[data-mesd]'); if (md) { mesDist = md.dataset.mesd; msgMetas = ''; carregarDist(); desenharMetas(); return; }
      if (e.target.closest('#mtDividir')) { dividirIgual(); msgMetas = 'Meta dividida igualmente. Ajuste o que quiser e toque em Salvar distribuição.'; desenharMetas(); return; }
      if (e.target.closest('#mtSalvarDist')) { salvarDist(); return; }
      if (e.target.closest('#mtCopiarDist')) {
        const a = mesDe(mesDist), ant = mesId(new Date(a.getFullYear(), a.getMonth() - 1, 1)), v = metas[`${ant}_${distribuindo}`]?.vendedores || {};
        Object.keys(rascDist).forEach(uid => CAMPOS_VEND.forEach(c => { const x = numMeta(v[uid]?.[c.id]); rascDist[uid][c.id] = x === null ? '' : String(x); }));
        msgMetas = `Distribuição de ${mesNome(ant)} copiada. Toque em Salvar distribuição para gravar.`; desenharMetas(); return;
      }
      if (e.target.closest('#mtSalvar')) { salvarMetas(); return; }
      if (e.target.closest('#mtSugerir')) { Object.keys(revendas).forEach(rid => { const s = sugestao(rid, mesDef); CAMPOS_META.forEach(c => { if (s[c.id]) rascunho[rid][c.id] = String(s[c.id]); }); }); msgMetas = 'Sugestões aplicadas. Ajuste o que quiser e toque em Salvar metas.'; desenharMetas(); return; }
      if (e.target.closest('#mtCopiar')) {
        const a = mesDe(mesDef), ant = mesId(new Date(a.getFullYear(), a.getMonth() - 1, 1));
        Object.keys(revendas).forEach(rid => { const x = metas[`${ant}_${rid}`] || {}; CAMPOS_META.forEach(c => { const v = numMeta(x[c.id]); rascunho[rid][c.id] = v === null ? '' : String(v); }); });
        msgMetas = `Metas de ${mesNome(ant)} copiadas. Toque em Salvar metas para gravar.`; desenharMetas();
      }
    });
    box.addEventListener('input', e => {
      const i = e.target.closest('input[data-rid]'); if (i) { (rascunho[i.dataset.rid] ||= {})[i.dataset.k] = i.value; const cv = box.querySelector(`.mtauto[data-conv="${CSS.escape(i.dataset.rid)}"]`), x = convAuto(rascunho[i.dataset.rid]); if (cv) cv.textContent = x === null ? '—' : x + '%'; totaisDefinir(); return; }
      const d = e.target.closest('input[data-uid]'); if (d) { (rascDist[d.dataset.uid] ||= {})[d.dataset.k] = d.value; const td = box.querySelectorAll('.mtdist tfoot td'); totaisDist().forEach((x, k) => { if (td[k + 1]) td[k + 1].innerHTML = txtTotal(x); }); }
    });
  }
  // Atualiza só a linha de total (sem redesenhar a tabela, para não perder o foco do campo)
  function totaisDefinir() {
    const tf = document.querySelector('#finMetas .mttab tfoot'); if (!tf) return;
    const rids = Object.keys(revendas), tot = k => rids.reduce((s, rid) => s + (valCampo(rascunho[rid]?.[k]) || 0), 0);
    const td = tf.querySelectorAll('td');
    td[1].textContent = brl(tot('mrr')); td[2].textContent = num(tot('aceitas')); td[3].textContent = num(tot('enviadas'));
    td[4].textContent = convTotal(rids);
  }
  function abrirDefinir() { definindo = true; distribuindo = ''; msgMetas = ''; if (!mesDef) mesDef = mesId(agora()); carregarRascunho(); aba = 'metas'; desenhar(); }

  /* Avisos de metas no sino (notificacoes.js, window.shotgunAvisos), montados no login sem gravar nada:
     - meta do mês definida (vendedor: a própria; gerente: a da revenda, e o pedido para distribuir se ainda não distribuiu);
     - nos dias 10 e 20: quem está abaixo do ritmo (vendedor: ele; gerente: a revenda; ADM: as revendas, num aviso só);
     - meta de receita batida. Tocar abre o Painel Financeiro na aba Metas. */
  let avisosTimer = null;
  function avisosAgendar() { clearTimeout(avisosTimer); avisosTimer = setTimeout(() => avisosMeta().catch(e => console.warn('avisos de metas', e && e.code || e)), 4000); }
  function abrirMetasAviso() { aba = 'metas'; definindo = false; distribuindo = ''; pedeAba = true; const t = $('tabFin'); if (t) t.click(); setTimeout(desenhar, 50); }
  async function avisosMeta() {
    if (!F || !perfil || !window.shotgunAvisos) return;
    const ref = new Date(), mes = mesId(ref), ini = mesDe(mes), fim = new Date(ini.getFullYear(), ini.getMonth() + 1, 1), nm = MESES[ini.getMonth()];
    const col = F.collection(db, 'metas'), docs = [];
    if (admin) (await F.getDocs(F.query(col, F.where('mes', '==', mes)))).forEach(d => docs.push(d.data()));
    else if (perfil.revenda) { const d = await F.getDoc(F.doc(db, 'metas', `${mes}_${perfil.revenda}`)); if (d.exists()) docs.push(d.data()); }
    if (!docs.length) { window.shotgunAvisos('metas', []); return; }
    // Receita nova do mês (contratos aceitos) por pessoa
    const pc = F.collection(db, 'propostas'), rev = {}; let ps = [];
    if (admin) {
      (await F.getDocs(F.collection(db, 'usuarios'))).forEach(d => { rev[d.id] = d.data().revenda || ''; });
      ps = (await F.getDocs(F.query(pc, F.where('ctAceitoEm', '>=', ini)))).docs.map(d => ({ id: d.id, ...d.data() }));
    } else if (gerente) {
      const us = await F.getDocs(F.query(F.collection(db, 'usuarios'), F.where('revenda', '==', perfil.revenda)));
      const uids = us.docs.filter(d => !d.data().excluido).map(d => d.id); if (!uids.includes(perfil.uid)) uids.push(perfil.uid);
      uids.forEach(u => { rev[u] = perfil.revenda; });
      for (let i = 0; i < uids.length; i += 30) ps.push(...(await F.getDocs(F.query(pc, F.where('owner', 'in', uids.slice(i, i + 30))))).docs.map(d => ({ id: d.id, ...d.data() })));
    } else {
      rev[perfil.uid] = perfil.revenda;
      ps = (await F.getDocs(F.query(pc, F.where('owner', '==', perfil.uid)))).docs.map(d => ({ id: d.id, ...d.data() }));
    }
    ps = ps.filter(x => x.status !== 'substituida'); if (window.sgViaUnica) ps = window.sgViaUnica(ps);
    const porUid = {}, porRev = {};
    ps.forEach(x => { const d = aceitaEm(x); if (!d || d < ini || d >= fim) return; const v = Number(x.totMen) || 0; porUid[x.owner] = (porUid[x.owner] || 0) + v; const r = rev[x.owner] || ''; porRev[r] = (porRev[r] || 0) + v; });
    const fr = ritmo([ini, fim], ref)[0], marcos = [10, 20].filter(d => ref.getDate() >= d), marco = marcos[marcos.length - 1];
    const tMarco = marco ? new Date(ini.getFullYear(), ini.getMonth(), marco, 8).getTime() : 0, t0 = new Date(ini.getFullYear(), ini.getMonth(), 1, 8).getTime();
    const tsMs = x => x && x.toMillis ? x.toMillis() : x && x.seconds ? x.seconds * 1000 : 0;
    const l = [], base = { setor: 'metas', abrir: abrirMetasAviso };
    const ritmoTxt = (real, meta) => `${brl(real)} de ${brl(meta)}/mês (${pct(real / meta)}). Para bater, faltam ${brl(meta - real)}/mês.`;
    if (admin) {
      const abaixo = [], nomes = {};
      (await F.getDocs(F.collection(db, 'revendas'))).forEach(d => { nomes[d.id] = d.data().nome || 'Revenda'; });
      docs.forEach(d => {
        const m = numMeta(d.mrr), real = porRev[d.revenda] || 0; if (!m) return;
        if (real >= m) l.push({ ...base, id: `meta:${mes}:ok:${d.revenda}`, titulo: `Meta batida: ${nomes[d.revenda] || 'revenda'}`, texto: `Receita nova de ${nm}: ${brl(real)} de ${brl(m)}/mês (${pct(real / m)}).`, t: Date.now() });
        else if (marco && situacao(real, m, fr).cls === 'ruim') abaixo.push(d.revenda);
      });
      if (abaixo.length) {
        l.push({ ...base, id: `meta:${mes}:d${marco}:adm`, titulo: `${abaixo.length} revenda${abaixo.length === 1 ? '' : 's'} abaixo do ritmo da meta`, texto: abaixo.map(r => nomes[r] || 'Revenda').join(', '), t: tMarco });
      }
    } else {
      const d = docs[0], mr = numMeta(d.mrr), mv = numMeta(d.vendedores?.[perfil.uid]?.mrr), realEu = porUid[perfil.uid] || 0, realRev = porRev[perfil.revenda] || 0;
      if (gerente) {
        if (temMeta({ mrr: mr, aceitas: numMeta(d.aceitas), enviadas: numMeta(d.enviadas) })) l.push({ ...base, id: `meta:${mes}:def:${perfil.revenda}`, titulo: `Meta de ${nm} da revenda definida`, texto: mr ? `Receita nova: ${brl(mr)}/mês${numMeta(d.aceitas) ? ` · ${num(d.aceitas)} contratos` : ''}.` : '', t: tsMs(d.atualizado) || t0 });
        if (!d.vendedores || !Object.keys(d.vendedores).length) l.push({ ...base, id: `meta:${mes}:dist:${perfil.revenda}`, titulo: `Distribua a meta de ${nm} entre os vendedores`, texto: 'Na aba Metas do Painel, toque em Distribuir meta.', t: tsMs(d.atualizado) || t0 });
        if (mr && realRev >= mr) l.push({ ...base, id: `meta:${mes}:ok:${perfil.revenda}`, titulo: 'Meta da revenda batida', texto: `Receita nova de ${nm}: ${brl(realRev)} de ${brl(mr)}/mês (${pct(realRev / mr)}).`, t: Date.now() });
        else if (mr && marco && situacao(realRev, mr, fr).cls === 'ruim') l.push({ ...base, id: `meta:${mes}:d${marco}:${perfil.revenda}`, titulo: 'Revenda abaixo do ritmo da meta', texto: ritmoTxt(realRev, mr), t: tMarco });
      }
      if (mv) {
        l.push({ ...base, id: `meta:${mes}:eu:${perfil.uid}:${mv}`, titulo: `Sua meta de ${nm}: ${brl(mv)}/mês`, texto: [numMeta(d.vendedores[perfil.uid].aceitas) ? `${num(d.vendedores[perfil.uid].aceitas)} contratos` : '', numMeta(d.vendedores[perfil.uid].enviadas) ? `${num(d.vendedores[perfil.uid].enviadas)} propostas enviadas` : ''].filter(Boolean).join(' · '), t: tsMs(d.atualizadoVend) || t0 });
        if (realEu >= mv) l.push({ ...base, id: `meta:${mes}:ok:${perfil.uid}`, titulo: 'Você bateu sua meta', texto: `Receita nova de ${nm}: ${brl(realEu)} de ${brl(mv)}/mês (${pct(realEu / mv)}).`, t: Date.now() });
        else if (marco && situacao(realEu, mv, fr).cls === 'ruim') l.push({ ...base, id: `meta:${mes}:d${marco}:${perfil.uid}`, titulo: 'Você está abaixo do ritmo da sua meta', texto: ritmoTxt(realEu, mv), t: tMarco });
      }
    }
    window.shotgunAvisos('metas', l);
  }

  /* ---------- Dados ---------- */
  const parar = () => { unsubs.forEach(u => { try { u(); } catch (e) {} }); unsubs = []; };
  function aplicar(lista) {
    props = lista.filter(p => p.status !== 'substituida');
    if (window.sgViaUnica) props = window.sgViaUnica(props);
    carregado = true; desenhar();
  }
  // Metas: o ADM lê as dos últimos 14 meses (e as futuras); o gerente, as da própria revenda
  let metasErro = '';
  function carregarMetas() {
    if (!F || !(admin || perfil?.revenda)) return;
    const col = F.collection(db, 'metas'), r = agora();
    const q = admin ? F.query(col, F.where('mes', '>=', mesId(new Date(r.getFullYear(), r.getMonth() - 14, 1)))) : F.query(col, F.where('revenda', '==', perfil.revenda));
    unsubs.push(F.onSnapshot(q, qs => { metas = {}; qs.forEach(d => { metas[d.id] = d.data(); }); metasOk = true; metasErro = ''; if (aba === 'metas' && !definindo) desenhar(); },
      e => { metasOk = true; metasErro = e && e.code || 'erro'; if (aba === 'metas') desenhar(); }));
  }
  async function carregar() {
    if (carregado || carregando || !F || !perfil) return;
    carregando = true; parar(); carregarMetas();
    const col = F.collection(db, 'propostas');
    try {
      if (admin) {
        const [us, rs] = await Promise.all([F.getDocs(F.collection(db, 'usuarios')), F.getDocs(F.collection(db, 'revendas')).catch(() => null)]);
        us.forEach(d => { const u = d.data(); usuarios[d.id] = { nome: u.nome || u.email || '', revenda: u.revenda || '' }; });
        if (rs) rs.forEach(d => { revendas[d.id] = { nome: d.data().nome || '', logo: logoDe(d.data()), logoClaro: logoClaroDe(d.data()), estados: window.sgEstadosDaRevenda ? window.sgEstadosDaRevenda(d.data()) : [] }; });
        montarRevendas();
        const desde = new Date(); desde.setMonth(desde.getMonth() - 24, 1); desde.setHours(0, 0, 0, 0);
        unsubs.push(F.onSnapshot(F.query(col, F.where('criado', '>=', desde)), qs => aplicar(qs.docs.map(d => ({ id: d.id, ...d.data() }))), e => erro(e)));
      } else if (gerente) {
        usuarios[perfil.uid] = { nome: perfil.nome || perfil.email || '', revenda: perfil.revenda || '' };
        let rnome = '', rlogo = '', rclaro = ''; try { const s = await F.getDoc(F.doc(db, 'revendas', perfil.revenda)); if (s.exists()) { rnome = s.data().nome || ''; rlogo = logoDe(s.data()); rclaro = logoClaroDe(s.data()); } } catch (e) {}
        revendas[perfil.revenda] = { nome: rnome, logo: rlogo, logoClaro: rclaro };
        const qs = await F.getDocs(F.query(F.collection(db, 'usuarios'), F.where('revenda', '==', perfil.revenda)));
        qs.forEach(d => { if (!d.data().excluido) usuarios[d.id] = { nome: d.data().nome || d.data().email || '', revenda: perfil.revenda }; });
        const uids = Object.keys(usuarios), partes = {};
        for (let i = 0; i < uids.length; i += 30) {
          const k = i;
          unsubs.push(F.onSnapshot(F.query(col, F.where('owner', 'in', uids.slice(i, i + 30))), s => { partes[k] = s.docs.map(d => ({ id: d.id, ...d.data() })); aplicar(Object.values(partes).flat()); }, e => erro(e)));
        }
      } else {
        usuarios[perfil.uid] = { nome: perfil.nome || perfil.email || '', revenda: perfil.revenda || '' };
        unsubs.push(F.onSnapshot(F.query(col, F.where('owner', '==', perfil.uid)), s => aplicar(s.docs.map(d => ({ id: d.id, ...d.data() }))), e => erro(e)));
      }
    } catch (e) { erro(e); }
    carregando = false;
  }
  // Fotos (selfie do cadastro) dos vendedores do pódio e do ranking, quando a regra do banco deixa ler. Sem foto, ficam as iniciais.
  const pedidas = new Set();
  function carregarFotos(uids) {
    if (!F) return;
    uids.filter(u => u && !pedidas.has(u)).forEach(u => { pedidas.add(u); window.sgFotoVendedor(F, db, u).then(b => { if (b) { fotos[u] = b; desenhar(); } }); });
  }
  function erro(e) { carregando = false; const el = $('finKpis'); if (el) el.innerHTML = `<p class="finvazio">Não foi possível carregar os números (${esc(e && e.code || 'erro')}).</p>`; }
  function montarRevendas() {
    const sel = $('finRevSel'); if (!sel) return;
    sel.hidden = !admin;
    const l = Object.entries(revendas).sort((a, b) => a[1].nome.localeCompare(b[1].nome, 'pt-BR'));
    sel.innerHTML = '<option value="">Todas as revendas</option>' + l.map(([id, r]) => `<option value="${esc(id)}" data-ufs="${esc((r.estados || []).join(','))}">${esc(r.nome || id)}</option>`).join('');
    sel.value = fRev;
    if (window.sgSelBandeiras) window.sgSelBandeiras(sel); // bandeirinhas dos estados de cada revenda (sel-bandeiras.js)
  }

  /* ---------- Interação ---------- */
  function ligar() {
    const per = $('finPer'); if (!per || per.dataset.ok) return; per.dataset.ok = '1';
    per.innerHTML = PERIODOS.map(p => `<button type="button" data-per="${p.id}" aria-pressed="false">${p.nome}</button>`).join('');
    $('finMet').innerHTML = METRICAS.map(m => `<button type="button" data-met="${m.id}" aria-pressed="false">${m.nome}</button>`).join('');
    per.addEventListener('click', e => { const b = e.target.closest('button[data-per]'); if (b) { periodo = b.dataset.per; guardaFiltro(); desenhar(); } });
    $('finMet').addEventListener('click', e => { const b = e.target.closest('button[data-met]'); if (b) { metrica = b.dataset.met; desenhar(); } });
    $('finRevSel').addEventListener('change', e => { fRev = e.target.value; guardaFiltro(); desenhar(); });
    $('finAbas').addEventListener('click', e => { const b = e.target.closest('button[data-aba]'); if (!b) return; if (b.dataset.aba === 'leads') { irLeads(); return; } aba = b.dataset.aba; if (aba === 'res') { definindo = false; distribuindo = ''; } desenhar(); });
    $('finAbas').addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const bs = [...$('finAbas').querySelectorAll('button[data-aba]')].filter(b => !b.hidden), i = bs.findIndex(b => b.dataset.aba === aba);
      const prox = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]; if (!prox) return;
      if (prox.dataset.aba === 'leads') { irLeads(); setTimeout(() => $('plAbas')?.querySelector('[data-aba="leads"]')?.focus(), 30); return; }
      aba = prox.dataset.aba; desenhar(); prox.focus();
    });
    $('finDefMetas').addEventListener('click', abrirDefinir);
    $('finProj').addEventListener('click', e => { const b = e.target.closest('button[data-base]'); if (b) { baseProj = b.dataset.base; try { localStorage.setItem('sgProjBase', baseProj); } catch (er) {} desenhar(); } });
    ligarMetas();
    // Dica do gráfico de tendência
    const tip = $('finTip'), mostra = el => {
      const [t, v, s] = el.dataset.tip.split('|'); tip.innerHTML = `<small>${esc(t)}</small><b>${esc(v)}</b><small>${esc(s)}</small>`; tip.hidden = false;
      const r = el.getBoundingClientRect(), c = $('viewFin').getBoundingClientRect(), w = tip.offsetWidth;
      tip.style.left = Math.min(Math.max(r.left - c.left + r.width / 2 - w / 2, 4), c.width - w - 4) + 'px';
      tip.style.top = (r.top - c.top + Math.max(0, r.height - el.querySelector('.fincolbar').offsetHeight - 20) - tip.offsetHeight - 6) + 'px';
    };
    $('finTend').addEventListener('pointerover', e => { const c = e.target.closest('.fincol'); if (c) mostra(c); });
    $('finTend').addEventListener('focusin', e => { const c = e.target.closest('.fincol'); if (c) mostra(c); });
    $('finTend').addEventListener('pointerleave', () => { tip.hidden = true; });
    $('finTend').addEventListener('focusout', () => { tip.hidden = true; });
  }
  // Pódio e ranking: carrega as fotos dos vendedores depois de desenhar
  const desenharBase = desenhar;
  desenhar = function () {
    desenharBase();
    if ((admin || gerente) && carregado) carregarFotos(porVendedor(visiveis(), intervalo(periodo, agora())).map(v => v.uid));
  };

  window.addEventListener('shotgun-crm', e => {
    ({ F, db, perfil, admin } = e.detail || {}); admin = !!admin;
    { const ps = Array.isArray(perfil?.papeis) ? perfil.papeis : [perfil?.papel]; soLer = !admin && ps.includes('fin'); admin = admin || soLer; } // Financeiro Argo (1.12.21.003): vê todas as revendas, só leitura
    gerente = !admin && document.body.classList.contains('is-gerente') && !!perfil?.revenda;
    carregado = carregando = false; props = []; usuarios = {}; revendas = {}; fRev = ''; metas = {}; metasOk = false; aba = 'res'; definindo = false; distribuindo = ''; parar(); ligar(); avisosAgendar();
    if ($('viewFin') && !$('viewFin').hidden) carregar();
  });
  window.addEventListener('argo-sair', () => { parar(); F = db = perfil = null; props = []; usuarios = {}; revendas = {}; fotos = {}; metas = {}; metasOk = false; aba = 'res'; definindo = false; distribuindo = ''; clearTimeout(avisosTimer); pedidas.clear(); carregado = false; });
  document.addEventListener('DOMContentLoaded', ligar);
  new MutationObserver(() => desenhar()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  // Painel de Leads = aba Leads do Painel Financeiro (painel-leads.js). Período e revenda escolhidos valem nas três abas.
  function guardaFiltro() { window.sgPainelFiltro = { periodo, fRev }; }
  function pegaFiltro() { const f = window.sgPainelFiltro; if (!f) return; periodo = f.periodo || periodo; if (admin) fRev = f.fRev || ''; if ($('finRevSel')) montarRevendas(); }
  function irLeads() { guardaFiltro(); const t = $('tabLeadP'); if (t) t.click(); }
  // Abas na ordem Leads, Metas, Resultados: tocar em Painel no menu abre a aba Leads. Metas e Resultados abrem pelas abas
  // (sgFinAbrir) ou pelo aviso do sino (abrirMetasAviso), que marcam pedeAba antes de clicar no menu.
  let pedeAba = false;
  window.sgFinAbrir = a => { aba = ['metas', 'proj'].includes(a) ? a : 'res'; definindo = false; distribuindo = ''; pedeAba = true; const t = $('tabFin'); if (t) t.click(); };
  document.addEventListener('click', e => {
    if (!e.target.closest('#tabFin')) return;
    if (!pedeAba) { irLeads(); return; }
    pedeAba = false; setTimeout(() => { ligar(); pegaFiltro(); carregar(); desenhar(); });
  });

  // Prévia com dados de exemplo (capturas e testes, sem Firebase): window.sgFinanceiroDemo({ props, usuarios, revendas, admin, hoje, metas, aba, rev, definir })
  window.sgFinanceiroDemo = o => {
    ligar(); perfil = o.perfil || { uid: 'demo', nome: 'Demo' }; admin = o.admin !== false; gerente = !!o.gerente;
    usuarios = o.usuarios || {}; revendas = o.revendas || {}; fotos = o.fotos || {}; F = null;
    if (o.hoje) agora = () => new Date(o.hoje);
    metas = {}; (o.metas || []).forEach(m => { metas[`${m.mes}_${m.revenda}`] = m; }); metasOk = true; metasErro = '';
    aba = o.aba || 'res'; fRev = o.rev || ''; definindo = false; distribuindo = '';
    montarRevendas(); aplicar(o.props || []);
    if (o.definir) { if (o.mesDef) mesDef = o.mesDef; abrirDefinir(); }
    if (o.distribuir) abrirDistribuir(o.distribuir);
  };
})();
