// Painel Financeiro: rankings de vendedores e revendas, propostas enviadas e aceitas, receita recorrente nova e tendência.
// Quem vê o quê:
//   ADM: tudo, com filtro por revenda (ranking de vendedores e de revendas).
//   Gerente da revenda: a própria equipe (ranking dos vendedores da revenda, sem o ranking de revendas).
//   Vendedor: só os próprios números (sem rankings, porque as regras do banco não deixam ler as propostas dos outros).
// Definições (as mesmas do funil do CRM):
//   Enviada: proposta que saiu para o cliente (não está pendente de envio), na data enviadaEm ou, sem ela, criado.
//   Aceita: contrato aceito (ctAceitoEm). Receita recorrente nova = soma da mensalidade (totMen) dos contratos aceitos no período.
//   Conversão: das propostas enviadas no período, quantas já viraram contrato aceito.
// Os dados só são lidos quando a tela abre pela primeira vez. ADM lê as propostas criadas nos últimos 24 meses.
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const brl = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const brlCurto = n => { n = Number(n) || 0; return Math.abs(n) >= 1e6 ? 'R$ ' + (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi' : Math.abs(n) >= 1e4 ? 'R$ ' + (n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : brl(n); };
  const pct = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'percent', maximumFractionDigits: 0 });
  const num = n => (Number(n) || 0).toLocaleString('pt-BR');
  const dt = ts => ts && ts.toDate ? ts.toDate() : ts && ts.seconds ? new Date(ts.seconds * 1000) : ts instanceof Date ? ts : typeof ts === 'string' && ts ? new Date(ts) : null;
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const PERIODOS = [{ id: 'mes', nome: 'Este mês' }, { id: 'ant', nome: 'Mês passado' }, { id: 'tri', nome: 'Trimestre' }, { id: 'ano', nome: 'Este ano' }, { id: '12m', nome: '12 meses' }];
  const METRICAS = [{ id: 'mrr', nome: 'Receita/mês' }, { id: 'aceitas', nome: 'Aceitas' }, { id: 'enviadas', nome: 'Enviadas' }, { id: 'conv', nome: 'Conversão' }];

  let F = null, db = null, perfil = null, admin = false, gerente = false;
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
  const dentro = (d, [a, b]) => !!d && d >= a && d < b;
  const revDe = uid => usuarios[uid]?.revenda || '';
  const nomeDe = (uid, p) => usuarios[uid]?.nome || p?.vendedor || 'Sem nome';
  // Logo da revenda (Administração > Revendas): revendas/{id}.base.logoRev, a menos que esteja marcada "sem logo"
  const logoDe = r => { const b = (r && r.base) || {}; return !b.semLogo && /^data:image\/(png|jpeg|webp);base64,/.test(String(b.logoRev || '')) ? b.logoRev : ''; };
  // Logos chegam de todo jeito: com muita margem transparente, ou claros (letras brancas, feitos para fundo escuro).
  // Antes de mostrar, o logo é recortado na parte desenhada e ganha fundo escuro quando é claro; senão, fundo branco.
  const logoPronto = {};
  function prepararLogo(src) {
    if (logoPronto[src]) return logoPronto[src].pronto ? logoPronto[src] : null;
    logoPronto[src] = { pronto: false };
    const img = new Image();
    img.onload = () => {
      try {
        const W = img.naturalWidth, H = img.naturalHeight, k = Math.min(1, 600 / Math.max(W, H)), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, w, h);
        const d = cx.getImageData(0, 0, w, h).data;
        let transp = false; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { transp = true; break; }
        const c0 = [d[0], d[1], d[2]]; // logo sem transparência: o fundo é a cor do canto
        const tinta = i => transp ? d[i + 3] > 24 : Math.abs(d[i] - c0[0]) + Math.abs(d[i + 1] - c0[1]) + Math.abs(d[i + 2] - c0[2]) > 40;
        let x0 = w, y0 = h, x1 = -1, y1 = -1, lum = 0, peso = 0;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4; if (!tinta(i)) continue;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          const a = d[i + 3] / 255; lum += a * (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; peso += a;
        }
        if (x1 < 0) { logoPronto[src] = { pronto: true, src, escuro: false }; return desenhar(); }
        const m = Math.round(Math.max(x1 - x0, y1 - y0) * 0.04), cw = x1 - x0 + 1 + 2 * m, ch = y1 - y0 + 1 + 2 * m;
        const out = document.createElement('canvas'); out.width = cw; out.height = ch;
        out.getContext('2d').drawImage(cv, x0 - m, y0 - m, cw, ch, 0, 0, cw, ch);
        // Fundo escuro só para logo transparente e claro (média de luminância alta); logo com fundo próprio fica como veio
        logoPronto[src] = { pronto: true, src: out.toDataURL('image/png'), escuro: transp && peso > 0 && lum / peso > 0.62 };
      } catch (e) { logoPronto[src] = { pronto: true, src, escuro: false }; }
      desenhar();
    };
    img.onerror = () => { logoPronto[src] = { pronto: true, src: '', escuro: false }; desenhar(); };
    img.src = src;
    return null;
  }
  const avatarRev = (rid, nome) => {
    const lg = revendas[rid]?.logo, p = lg ? prepararLogo(lg) : null;
    if (lg && !(p && !p.src)) return `<span class="finav rev logo${p && p.escuro ? ' escuro' : ''}" title="${esc(nome)}"><img src="${esc(p ? p.src : lg)}" alt=""></span>`;
    return `<span class="finav rev" aria-hidden="true">${esc(iniciais(nome))}</span>`;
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
      + tile('', IC.conv, 'Conversão', pct(r.conv), `${num(r.envContr)} de ${num(r.enviadas)} enviadas`, delta(r.conv, a.conv, 'pp'), 'Das propostas enviadas no período, quantas já viraram contrato aceito')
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
      <span class="finrnome"><b title="${esc(x.nome)}">${esc(x.nome)}</b><small>${tipo === 'vend' ? (admin && !fRev ? esc(nomeRev(x.rev)) + ' · ' : '') : `${num(x.vendedores)} vendedor${x.vendedores === 1 ? '' : 'es'} · `}${num(x.enviadas)} env · ${num(x.aceitas)} aceit · ${pct(x.conv)}</small></span>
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

  /* ---------- Dados ---------- */
  const parar = () => { unsubs.forEach(u => { try { u(); } catch (e) {} }); unsubs = []; };
  function aplicar(lista) {
    props = lista.filter(p => p.status !== 'substituida');
    if (window.sgViaUnica) props = window.sgViaUnica(props);
    carregado = true; desenhar();
  }
  async function carregar() {
    if (carregado || carregando || !F || !perfil) return;
    carregando = true; parar();
    const col = F.collection(db, 'propostas');
    try {
      if (admin) {
        const [us, rs] = await Promise.all([F.getDocs(F.collection(db, 'usuarios')), F.getDocs(F.collection(db, 'revendas')).catch(() => null)]);
        us.forEach(d => { const u = d.data(); usuarios[d.id] = { nome: u.nome || u.email || '', revenda: u.revenda || '' }; });
        if (rs) rs.forEach(d => { revendas[d.id] = { nome: d.data().nome || '', logo: logoDe(d.data()) }; });
        montarRevendas();
        const desde = new Date(); desde.setMonth(desde.getMonth() - 24, 1); desde.setHours(0, 0, 0, 0);
        unsubs.push(F.onSnapshot(F.query(col, F.where('criado', '>=', desde)), qs => aplicar(qs.docs.map(d => ({ id: d.id, ...d.data() }))), e => erro(e)));
      } else if (gerente) {
        usuarios[perfil.uid] = { nome: perfil.nome || perfil.email || '', revenda: perfil.revenda || '' };
        let rnome = '', rlogo = ''; try { const s = await F.getDoc(F.doc(db, 'revendas', perfil.revenda)); if (s.exists()) { rnome = s.data().nome || ''; rlogo = logoDe(s.data()); } } catch (e) {}
        revendas[perfil.revenda] = { nome: rnome, logo: rlogo };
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
  // Fotos (selfies) dos três primeiros do pódio, quando a regra do banco deixa ler
  const pedidas = new Set();
  function carregarFotos(uids) {
    if (!F) return;
    uids.filter(u => !pedidas.has(u)).forEach(u => { pedidas.add(u); F.getDoc(F.doc(db, 'fotos', u)).then(s => { const b = s.exists() ? s.data().b64 : ''; if (b) { fotos[u] = /^data:/.test(b) ? b : 'data:image/jpeg;base64,' + b; desenhar(); } }).catch(() => {}); });
  }
  function erro(e) { carregando = false; const el = $('finKpis'); if (el) el.innerHTML = `<p class="finvazio">Não foi possível carregar os números (${esc(e && e.code || 'erro')}).</p>`; }
  function montarRevendas() {
    const sel = $('finRevSel'); if (!sel) return;
    sel.hidden = !admin;
    const l = Object.entries(revendas).sort((a, b) => a[1].nome.localeCompare(b[1].nome, 'pt-BR'));
    sel.innerHTML = '<option value="">Todas as revendas</option>' + l.map(([id, r]) => `<option value="${esc(id)}">${esc(r.nome || id)}</option>`).join('');
    sel.value = fRev;
  }

  /* ---------- Interação ---------- */
  function ligar() {
    const per = $('finPer'); if (!per || per.dataset.ok) return; per.dataset.ok = '1';
    per.innerHTML = PERIODOS.map(p => `<button type="button" data-per="${p.id}" aria-pressed="false">${p.nome}</button>`).join('');
    $('finMet').innerHTML = METRICAS.map(m => `<button type="button" data-met="${m.id}" aria-pressed="false">${m.nome}</button>`).join('');
    per.addEventListener('click', e => { const b = e.target.closest('button[data-per]'); if (b) { periodo = b.dataset.per; desenhar(); } });
    $('finMet').addEventListener('click', e => { const b = e.target.closest('button[data-met]'); if (b) { metrica = b.dataset.met; desenhar(); } });
    $('finRevSel').addEventListener('change', e => { fRev = e.target.value; desenhar(); });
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
  // Pódio: carrega as fotos dos três primeiros depois de desenhar
  const desenharBase = desenhar;
  desenhar = function () {
    desenharBase();
    if ((admin || gerente) && carregado) { const ref = agora(); carregarFotos(ordenar(porVendedor(visiveis(), intervalo(periodo, ref)), 'mrr').filter(v => v.mrr > 0).slice(0, 3).map(v => v.uid)); }
  };

  window.addEventListener('shotgun-crm', e => {
    ({ F, db, perfil, admin } = e.detail || {}); admin = !!admin;
    gerente = !admin && document.body.classList.contains('is-gerente') && !!perfil?.revenda;
    carregado = carregando = false; props = []; usuarios = {}; revendas = {}; fRev = ''; parar(); ligar();
    if ($('viewFin') && !$('viewFin').hidden) carregar();
  });
  window.addEventListener('argo-sair', () => { parar(); F = db = perfil = null; props = []; usuarios = {}; revendas = {}; fotos = {}; pedidas.clear(); carregado = false; });
  document.addEventListener('DOMContentLoaded', ligar);
  document.addEventListener('click', e => { if (e.target.closest('#tabFin')) setTimeout(() => { ligar(); carregar(); desenhar(); }); });

  // Prévia com dados de exemplo (capturas e testes, sem Firebase): window.sgFinanceiroDemo({ props, usuarios, revendas, admin, hoje })
  window.sgFinanceiroDemo = o => {
    ligar(); perfil = o.perfil || { uid: 'demo', nome: 'Demo' }; admin = o.admin !== false; gerente = !!o.gerente;
    usuarios = o.usuarios || {}; revendas = o.revendas || {}; fotos = o.fotos || {}; F = null;
    if (o.hoje) agora = () => new Date(o.hoje);
    montarRevendas(); aplicar(o.props || []);
  };
})();
