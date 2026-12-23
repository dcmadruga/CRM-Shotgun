// Roteiro (fase 1): o vendedor monta o dia de visitas com os postos da base ANP.
// - Mapa (Leaflet + OpenStreetMap, o mesmo do Radar) com os postos do Estado; filtros por cidade, bandeira, porte e situação no CRM.
//   A cor do pino é a situação do CNPJ no CRM (window.crmSituacoes, crm.js): nunca contatado, lead aberto, cliente ou perdido.
// - Paradas em ordem, com hora prevista e km de cada trecho. "Ordenar pelo menor caminho": matriz de tempos de carro do OSRM
//   (o mesmo serviço do km da proposta) + vizinho mais próximo e 2-opt, aqui no aparelho. Sem o OSRM, linha reta x 1,3 (estimativa).
// - Demonstrações presenciais da Agenda no dia entram como parada de horário fixo.
// - Navegar: abre o Google Maps (rota inteira, em trechos de até 9 paradas) ou o Waze (uma parada).
// Fase 2 (na rua): no dia do roteiro, "Iniciar roteiro" mostra uma parada por vez. Cheguei grava hora e GPS (só nesse toque, sem
//   rastrear); o resultado da visita sai em 3 toques e vai para o CRM: lead novo com os dados da ANP (origem Roteiro) quando falou
//   com alguém num posto sem lead, ou anotação "Visita" no histórico do lead, com etapa, motivo da perda e próximo contato.
//   Agendar demonstração abre a Agenda já no lead. Finalizar mostra o resumo e lança o km em Despesas (window.sgDespNovaKm).
//   Sem sinal, tudo fica no aparelho (cache do Firestore) e sobe quando a conexão volta.
// Dados: roteiros/{id} (owner, vendedor, revenda, data, saida, partida, voltar, durVisita, paradas, km, min, criado, alterado,
//   status 'andamento' | 'concluido', iniciado, concluido, kmLancado). Cada parada guarda a visita em paradas[i].visita
//   ({ chegou, lat, lng, dist, saiu, com, res, voltarEm, motivo, obs, leadId }) ou o pulo em paradas[i].pulada ({ motivo, em }).
// Fase 3: Sugerir paradas (postos perto do caminho: próximo contato, novos na ANP, Radar, mesma rede, sem visita há 60 dias,
//   grandes nunca contatados); local do posto confirmado no "Cheguei" (anpCoords/{cnpj}, vale para todas as revendas);
//   postos sem coordenada na ANP entram pela busca, no centro da cidade; o gerente monta roteiro para um vendedor da revenda;
//   viagem de vários dias (até 60 paradas, Dividir em dias: um roteiro por dia com viagem { id, dia, de }).
// Regras: docs/roteiros-firestore.rules. Índice dos postos: anp/uf/UF.json (scripts/anp-uf.mjs).
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dig = v => String(v ?? '').replace(/\D/g, '');
  const tit = s => window.anpTitulo ? window.anpTitulo(s) : String(s || '');
  const norm = s => window.anpNorm ? window.anpNorm(s) : String(s || '').toLowerCase();
  const hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const amanha = () => { const d = new Date(Date.now() + 864e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const diaTxt = iso => { if (!iso) return ''; const [y, m, d] = iso.split('-').map(Number); return `${SEM[new Date(y, m - 1, d, 12).getDay()]}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`; };
  const km1 = n => (Number(n) || 0).toLocaleString('pt-BR', { maximumFractionDigits: n < 10 ? 1 : 0 });
  const hm = min => { min = Math.round(min); const h = Math.floor(min / 60), m = min % 60; return h ? `${h}h${String(m).padStart(2, '0')}` : `${m} min`; };
  const paraMin = t => { const [h, m] = String(t || '').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const deMin = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  const UFS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO'];
  const MAX_PARADAS = 25, MAX_VIAGEM = 60; // 25 por dia (regras do banco); na montagem de uma viagem cabem até 60, divididas em dias antes de salvar
  const FIM_DIA = '18:00';
  const FATOR_ESTRADA = 1.3, VEL_ESTIMADA = 45; // sem o OSRM: linha reta x 1,3 a 45 km/h
  const SIT = { nunca: 'Nunca contatado', lead: 'Lead aberto', cliente: 'Cliente', perdido: 'Perdido' };
  const IC = {
    nav: '<path d="M3 11l19-9-9 19-2-8-8-2z"/>', cima: '<path d="m18 15-6-6-6 6"/>', baixo: '<path d="m6 9 6 6 6-6"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', mira: '<circle cx="12" cy="12" r="10"/><path d="M22 12h-4M6 12H2M12 6V2M12 22v-4"/>',
    rota: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
    relogio: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    estrela: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>'
  };
  const ic = (n, c) => `<svg class="rtic${c ? ' ' + c : ''}" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;

  let F, db, perfil, admin = false, gerente = false, ligado = false, ligadoUid = '';
  let lista = [], carregou = false, erroLista = '', unsub = null, leads = [], usuarios = {}, fUser = '';
  let tela = 'lista', R = null, somenteLer = false, sujo = false;
  let atual = 0, etapaDia = 'parada', V = null, pulando = false; // modo do dia: parada aberta, passo e formulário do resultado
  let postos = [], ufAtual = '', sits = new Map();
  const fil = { cid: '', band: '', porte: '', sit: '', argo: '', q: '' };
  let mapa = null, camadaPostos = null, camadaRota = null, renderer = null, linhaRota = null, rotaInfo = null, calcSeq = 0;

  /* ---------- Leaflet (mesmo CDN do Radar) ---------- */
  function leaflet() {
    if (window.L) return Promise.resolve(window.L);
    return leaflet.p ||= new Promise((ok, falha) => {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(css);
      const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
      s.onload = () => ok(window.L); s.onerror = () => { leaflet.p = null; falha(new Error('mapa')); }; document.head.appendChild(s);
    });
  }
  const cor = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const CORES = () => ({ nunca: cor('--muted') || '#9E9E9E', lead: cor('--accent-text') || '#C29BE0', cliente: cor('--ok-text') || '#22C55E', perdido: cor('--danger') || '#EF4444' });

  /* ---------- Postos do Estado (anp/uf/UF.json) ---------- */
  const portes = () => { const c = typeof CFG !== 'undefined' ? CFG : {}; const p = Number(c.portePeq) > 0 ? Number(c.portePeq) : 60; const m = Number(c.porteMed) > p ? Number(c.porteMed) : Math.max(120, p + 1); return { p, m }; };
  const porteDe = t => { if (!(t > 0)) return ''; const f = portes(); return t <= f.p ? 'Pequeno' : t <= f.m ? 'Médio' : 'Grande'; };
  const bandTxt = b => /bandeira branca/i.test(b || '') ? 'Bandeira branca' : tit(b);
  const meusEstados = () => admin ? UFS : UFS.filter(u => (perfil?.estados || []).map(x => String(x).toUpperCase()).includes(u));
  async function carregarUf(uf) {
    if (!uf || uf === ufAtual) return;
    ufAtual = uf; postos = [];
    desenharFiltros(); pintarPostos();
    try {
      const l = await window.anpUf(uf);
      if (ufAtual !== uf) return;
      postos = l.map(x => ({ cnpj: x[0], nome: tit(x[1]), cidade: tit(x[2]), cidN: norm(x[2]), band: x[3] || '', uf, lat: x[4] ?? null, lng: x[5] ?? null, tanc: x[6] || 0, bicos: x[7] || 0, porte: porteDe(x[6] || 0) }));
      await aplicarPinos(uf);
      if (!postos.some(p => p.lat != null)) msg('O índice da ANP deste Estado ainda não tem coordenadas. Ele é atualizado todo dia às 5h.');
    } catch (e) { msg('Não consegui baixar os postos da ANP deste Estado (sem internet?).'); }
    desenharFiltros(); pintarPostos(true);
  }
  // Pinos confirmados no posto (anpCoords/{cnpj}, gravados no "Cheguei"): valem antes da coordenada da ANP, para todas as revendas
  async function aplicarPinos(uf) {
    try {
      const qs = await Promise.race([F.getDocs(F.query(F.collection(db, 'anpCoords'), F.where('uf', '==', uf))), new Promise((_, n) => setTimeout(() => n(new Error('tempo')), 6000))]);
      const m = new Map(qs.docs.map(d => [d.id, d.data()]));
      postos.forEach(p => { const c = m.get(p.cnpj); if (c && typeof c.lat === 'number') { p.lat = c.lat; p.lng = c.lng; p.conf = true; } });
    } catch (e) { /* sem as regras ou sem rede: fica a coordenada da ANP */ }
  }
  const sitDe = cnpj => (sits.get(cnpj) || {}).sit || 'nunca';
  // Clientes Argo (Administração › Clientes Argo): selo "Aqui tem Argo" e filtro na situação
  const ehArgo = cnpj => !!(window.sgArgo && window.sgArgo.de(cnpj));
  const seloArgo = (cnpj, modo) => window.sgArgo ? window.sgArgo.tag(cnpj, modo) : '';
  const ARGO_OPS = [['', 'Aqui tem Argo: todos'], ['argo', 'Aqui tem Argo'], ['semargo', 'Não tem Argo']];
  const argoSel = id => `<select id="${id}" aria-label="Aqui tem Argo">${ARGO_OPS.map(([k, v]) => `<option value="${k}"${k === fil.argo ? ' selected' : ''}>${v}</option>`).join('')}</select>`;
  const passaSit = cnpj => (!fil.sit || sitDe(cnpj) === fil.sit) && (!fil.argo || (fil.argo === 'argo') === ehArgo(cnpj));
  function filtrados() {
    const q = norm(fil.q), cid = norm(fil.cid);
    return postos.filter(p => p.lat != null && (!cid || p.cidN === cid) && (!fil.band || p.band === fil.band) && (!fil.porte || p.porte === fil.porte)
      && passaSit(p.cnpj) && (!q || norm(p.nome).includes(q) || p.cnpj.startsWith(dig(fil.q) || '#')));
  }

  /* ---------- Firestore ---------- */
  function ouvir() {
    if (unsub) unsub(); carregou = false; erroLista = '';
    const col = F.collection(db, 'roteiros');
    const q = admin ? F.query(col, F.orderBy('data', 'desc'), F.limit(500))
      : gerente && perfil.revenda ? F.query(col, F.where('revenda', '==', perfil.revenda))
        : F.query(col, F.where('owner', '==', perfil.uid));
    unsub = F.onSnapshot(q, qs => {
      lista = qs.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));
      carregou = true; if (tela === 'lista') desenhar();
    }, e => {
      carregou = true;
      erroLista = e.code === 'permission-denied' ? 'As regras do banco ainda não liberam os roteiros (docs/roteiros-firestore.rules).' : 'Não foi possível carregar os roteiros (' + (e.code || 'erro') + ').';
      if (tela === 'lista') desenhar();
    });
  }
  function entrou(det) {
    if (!det || !det.perfil) return;
    F = det.F; db = det.db; perfil = det.perfil; admin = !!det.admin;
    gerente = !admin && !!(window.argoFb && window.argoFb.gerente);
    if (!$('viewRot')) return;
    if (ligadoUid === perfil.uid && unsub) return;
    ligadoUid = perfil.uid; tela = 'lista'; R = null; fUser = '';
    if (!ligado) ligar();
    ouvir(); desenhar();
  }
  window.addEventListener('shotgun-crm', e => entrou(e.detail));
  // Buscar CNPJ (tela Hoje, busca-cnpj.js): paradas dos roteiros que a pessoa vê (dela; gerente: da revenda; ADM: todos)
  (window.sgCnpjFontes = window.sgCnpjFontes || {}).roteiros = casa => {
    if (!carregou || !perfil) return null;
    const out = [], hj = hoje(), C = { dono: 'Dono', gerente: 'Gerente', func: 'Funcionário', naoestava: 'Não estava', fechado: 'Fechado' }, Rs = { interessado: 'Interessado', proposta: 'Pediu proposta', demo: 'Agendar demonstração', voltar: 'Voltar em…', sem: 'Sem interesse' };
    lista.forEach(r => (r.paradas || []).forEach(p => {
      if (!casa(p.cnpj) || p.demoId) return; // demonstração no roteiro já aparece pela Agenda
      const v = p.visita, pl = p.pulada, prev = !v && !pl && r.data >= hj;
      const [y, m, d] = String(r.data || '').split('-');
      out.push({ grupo: 'visitas', nome: p.nome, cidade: p.cidade, titulo: 'Visita no roteiro de ' + (d ? `${d}/${m}/${y}` : ''),
        pill: v ? { t: 'Visitado', k: 'ok' } : pl ? { t: 'Pulado', k: 'erro' } : prev ? { t: 'Previsto', k: 'warn' } : { t: 'Não visitado', k: 'mut' },
        sub: [r.vendedor, v && v.com ? 'falou com ' + (C[v.com] || v.com).toLowerCase() : '', v && v.res ? Rs[v.res] || v.res : '', pl && pl.motivo ? pl.motivo : '', v && v.obs ? v.obs : ''].filter(Boolean).join(' · '),
        quando: Date.parse((r.data || '') + 'T12:00') || 0, botao: 'Abrir roteiro', abrir: () => { const t = $('tabRot'); if (t) t.click(); abrir(r.id); } });
    }));
    return out;
  };
  window.addEventListener('crm-dados', e => {
    leads = e.detail.leads || []; usuarios = e.detail.usuarios || {};
    if (window.crmSituacoes) sits = window.crmSituacoes();
    if (tela === 'editor') { pintarPostos(); desenharDemos(); desenharParadas(); }
  });
  window.addEventListener('sg-argo-indice', () => { if (tela === 'editor') { pintarPostos(); desenharAnp(); } });
  window.addEventListener('argo-sair', () => {
    if (unsub) unsub(); unsub = null; lista = []; leads = []; ligadoUid = ''; perfil = null; R = null; tela = 'lista';
    if (mapa) { mapa.remove(); mapa = null; }
  });

  // equipe para o gerente (mesma revenda) e para o ADM (todos os ativos); usuarios vem do crm.js
  const equipe = () => {
    const l = Object.entries(usuarios).filter(([uid, u]) => u.ativo !== false && (admin || (u.revenda && u.revenda === perfil.revenda))).map(([uid, u]) => ({ uid, nome: u.nome || uid }));
    if (!l.some(u => u.uid === perfil.uid)) l.push({ uid: perfil.uid, nome: perfil.nome || '' });
    return l.sort((a, b) => (a.uid === perfil.uid ? -1 : b.uid === perfil.uid ? 1 : a.nome.localeCompare(b.nome, 'pt-BR')));
  };
  const msg = t => { const el = $('rtMsg'); if (!el) return; el.textContent = t || ''; el.hidden = !t; clearTimeout(msg.t); if (t) msg.t = setTimeout(() => { el.hidden = true; }, 7000); };
  const nomeDe = uid => usuarios[uid]?.nome || lista.find(r => r.owner === uid)?.vendedor || '';

  /* ---------- Lista de roteiros ---------- */
  function desenharLista() {
    const area = $('rtArea'); if (!area) return;
    const sel = $('rtUsuario');
    if (sel) {
      sel.hidden = !(admin || gerente);
      const donos = [...new Set([...lista.map(r => r.owner), ...((admin || gerente) ? equipe().map(u => u.uid) : [])])].filter(u => u && u !== perfil.uid);
      sel.innerHTML = `<option value="">Meus roteiros</option><option value="*"${fUser === '*' ? ' selected' : ''}>Toda a equipe</option>` + donos.map(u => `<option value="${esc(u)}"${fUser === u ? ' selected' : ''}>${esc(nomeDe(u) || u)}</option>`).join('');
    }
    $('rtNovo').hidden = false;
    $('rtSub').textContent = 'Monte o dia de visitas com os postos da ANP e saia com a rota pronta.';
    const vis = lista.filter(r => fUser === '*' ? true : fUser ? r.owner === fUser : r.owner === perfil.uid);
    const h = hoje();
    const linha = r => {
      const ps = r.paradas || [], cids = [...new Set(ps.map(p => p.cidade).filter(Boolean))];
      const outro = r.owner !== perfil.uid;
      return `<button type="button" class="rtitem${r.data === h ? ' hoje' : ''}" data-abrir="${esc(r.id)}">
        <span class="rtdata"><b>${esc(diaTxt(r.data))}</b><small>${r.viagem ? `Viagem · dia ${r.viagem.dia} de ${r.viagem.de} · ` : ''}${r.status === 'concluido' ? 'Concluído' : r.status === 'andamento' ? 'Em andamento' : r.data === h ? 'Hoje' : r.data < h ? 'Passado' : 'Planejado'}</small></span>
        <span class="rtinfo"><b>${esc(cids.slice(0, 3).join(', ') || 'Sem paradas')}${cids.length > 3 ? ` +${cids.length - 3}` : ''}</b><small>${ps.length} ${ps.length === 1 ? 'parada' : 'paradas'}${r.km ? ' · ' + km1(r.km) + ' km' : ''}${r.min ? ' · ' + hm(r.min) + ' dirigindo' : ''}${outro ? ' · ' + esc(r.vendedor || nomeDe(r.owner)) : ''}</small></span>
        ${ic('rota')}</button>`;
    };
    const deHoje = lista.filter(r => r.owner === perfil.uid && r.data === h && r.status !== 'concluido' && (r.paradas || []).length);
    const cardHoje = deHoje.map(r => { const ps = r.paradas || [], feitas = ps.filter(p => p.visita?.saiu || p.pulada).length; return `<section class="fincard rthoje"><div><small>ROTEIRO DE HOJE</small><b>${ps.length} ${ps.length === 1 ? 'parada' : 'paradas'}${r.km ? ' · ' + km1(r.km) + ' km' : ''}</b>${feitas ? `<small>${feitas} de ${ps.length} feitas</small>` : ''}</div><button type="button" class="primary" data-dia="${esc(r.id)}">${r.status === 'andamento' ? 'Continuar roteiro' : 'Iniciar roteiro'}</button></section>`; }).join('');
    const futuros = vis.filter(r => r.data >= h).sort((a, b) => a.data.localeCompare(b.data)), passados = vis.filter(r => r.data < h);
    area.innerHTML = erroLista ? `<p class="crmmsg">${esc(erroLista)}</p>` : !carregou ? '<p class="hint">Carregando os roteiros…</p>'
      : !vis.length ? `<div class="fincard rtvazio">${ic('rota', 'grande')}<h3>Nenhum roteiro ainda</h3><p class="hint">Escolha os postos no mapa, deixe o app ordenar pelo menor caminho e abra a rota no Google Maps ou no Waze.</p><button type="button" class="primary" data-a="novo">+ Novo roteiro</button></div>`
        : `${cardHoje}${futuros.length ? `<section class="fincard"><h3>Próximos<small>${futuros.length}</small></h3><div class="rtlista">${futuros.map(linha).join('')}</div></section>` : ''}
           ${passados.length ? `<section class="fincard"><h3>Anteriores<small>${passados.length}</small></h3><div class="rtlista">${passados.slice(0, 60).map(linha).join('')}</div></section>` : ''}`;
  }

  /* ---------- Editor ---------- */
  function novo(p) {
    const bases = window.sgCfgKm ? (window.sgCfgKm().bases || []) : [];
    R = { id: '', owner: (admin || gerente) && fUser && fUser !== '*' ? fUser : perfil.uid, data: amanha(), saida: '08:00', partida: { txt: bases[0] || '', lat: null, lng: null }, voltar: true, durVisita: 30, paradas: [], km: 0, min: 0 };
    R.vendedor = R.owner === perfil.uid ? (perfil.nome || '') : nomeDe(R.owner);
    somenteLer = false; sujo = false; rotaInfo = null; sug = null;
    if (p && p.uf) { R.paradas.push(paradaDoMapa(p)); sujo = true; }
    abrirEditor();
  }
  // Mapa do Radar de Clientes (mapa-clientes.js): põe o posto no roteiro que está sendo montado ou começa um novo
  window.sgRoteiroAdicionar = p => {
    if (!perfil || !$('viewRot')) return;
    const montando = tela === 'editor' && R && !somenteLer;
    if (!montando) novo(p); else if (R.paradas.length >= MAX_VIAGEM) { $('tabRot').click(); msg(`Uma viagem tem no máximo ${MAX_VIAGEM} paradas.`); return; }
    else if (p.cnpj ? naRota(p.cnpj) < 0 : !R.paradas.some(x => !x.cnpj && x.nome === p.nome && x.cidade === p.cidade)) { R.paradas.push(paradaDoMapa(p)); mudou(); autoOrdenar(); }
    else { $('tabRot').click(); msg('Este posto já está no roteiro.'); return; }
    $('tabRot').click(); msg(`${p.nome} entrou no roteiro. Falta salvar.`);
  };
  const paradaDoMapa = p => ({ cnpj: p.cnpj || '', nome: p.nome || '', cidade: p.cidade || '', uf: p.uf || '', bandeira: p.bandeira || '', porte: '', lat: p.lat, lng: p.lng, dur: R.durVisita, fixo: '', leadId: sits.get(p.cnpj)?.leadId || '', demoId: '', ...(p.semLocal ? { semLocal: true } : {}) });
  function abrir(id) {
    const r = lista.find(x => x.id === id); if (!r) return;
    R = JSON.parse(JSON.stringify({ id: r.id, owner: r.owner, vendedor: r.vendedor, revenda: r.revenda || '', criadoPor: r.criadoPor || '', data: r.data, saida: r.saida || '08:00', partida: r.partida || { txt: '' }, voltar: r.voltar !== false, durVisita: r.durVisita || 30, paradas: r.paradas || [], km: r.km || 0, min: r.min || 0, status: r.status || '', kmLancado: !!r.kmLancado, ...(r.viagem ? { viagem: r.viagem } : {}), autoOrdem: r.autoOrdem !== false }));
    somenteLer = r.owner !== perfil.uid && !admin && !(gerente && r.revenda && r.revenda === perfil.revenda && !r.status); sujo = false; rotaInfo = null; sug = null; abrirEditor(); // o gerente não mexe em roteiro já iniciado
  }
  function abrirEditor() {
    tela = 'editor';
    const uf0 = R.paradas[0]?.uf || (meusEstados().includes('MT') ? 'MT' : meusEstados()[0] || '');
    if (uf0 !== ufAtual) { ufAtual = ''; fil.cid = R.paradas[0]?.cidade || ''; }
    desenhar();
    if (uf0) carregarUf(uf0);
    calcular(false);
  }
  function desenharEditor() {
    const area = $('rtArea'); if (!area) return;
    $('rtUsuario').hidden = true; $('rtNovo').hidden = true;
    $('rtSub').textContent = somenteLer ? `Roteiro de ${R.vendedor || 'outro usuário'} (só leitura)` : R.owner && R.owner !== perfil.uid ? `Montando o roteiro de ${R.vendedor || nomeDe(R.owner) || 'outro vendedor'}. Ele vê o roteiro no celular dele.` : 'Escolha os postos no mapa e toque em Adicionar. O app calcula os horários.';
    const bases = window.sgCfgKm ? (window.sgCfgKm().bases || []) : [];
    const ro = somenteLer ? ' disabled' : '';
    area.innerHTML = `<div class="rtbarra"><button type="button" class="linkbtn" data-a="voltar">‹ Meus roteiros</button>
        <span class="rtacoes">${R.id && !somenteLer && (admin || R.owner === perfil.uid || R.criadoPor === perfil.uid) ? '<button type="button" class="ghost rtdel" data-a="excluir">Excluir</button>' : ''}${R.id && !somenteLer && R.owner === perfil.uid && R.data === hoje() && R.paradas.length ? `<button type="button" class="ghost" data-a="iniciar">${R.status === 'andamento' ? 'Continuar roteiro' : 'Iniciar roteiro'}</button>` : ''}${somenteLer ? '' : '<button type="button" class="primary" data-a="salvar">Salvar roteiro</button>'}</span></div>
      <div class="rtgrid">
        <section class="fincard rtlado">
          <div class="rtcfg">
            <label>Dia<input type="date" id="rtData" value="${esc(R.data)}"${ro}></label>
            <label>Saída<input type="time" id="rtSaida" value="${esc(R.saida)}"${ro}></label>
            <label>Visita<select id="rtDur"${ro}>${[15, 20, 30, 45, 60, 90].map(m => `<option value="${m}"${R.durVisita === m ? ' selected' : ''}>${m} min</option>`).join('')}</select></label>
            <label class="rtpart">Ponto de partida<span class="rtpartl"><input id="rtPartida" list="rtBases" value="${esc(R.partida.txt || '')}" placeholder="Cidade, endereço ou hotel" autocomplete="off"${ro}>
              ${somenteLer ? '' : `<button type="button" class="ghost rtgps" data-a="gps" title="Usar minha localização" aria-label="Usar minha localização">${ic('mira')}</button>`}</span>
              <datalist id="rtBases">${bases.map(b => `<option value="${esc(b)}">`).join('')}</datalist></label>
            ${(admin || gerente) && !R.id ? `<label class="rtpart">Vendedor<select id="rtDono">${equipe().map(u => `<option value="${esc(u.uid)}"${u.uid === R.owner ? ' selected' : ''}>${esc(u.uid === perfil.uid ? 'Eu (' + (u.nome || 'meu roteiro') + ')' : u.nome)}</option>`).join('')}</select></label>`
              : R.owner && R.owner !== perfil.uid ? `<p class="rtpara rtpart">Roteiro de <b>${esc(R.vendedor || nomeDe(R.owner) || 'outro usuário')}</b>${R.criadoPor === perfil.uid ? ', montado por você' : ''}</p>` : ''}
            <label class="rtchk"><input type="checkbox" id="rtVoltar"${R.voltar ? ' checked' : ''}${ro}> Voltar ao ponto de partida no fim</label>
            <label class="rtchk"><input type="checkbox" id="rtAuto"${R.autoOrdem !== false ? ' checked' : ''}${ro}> Manter as paradas no menor caminho (reordena ao adicionar)</label>
          </div>
          <div class="rtresumo" id="rtResumo"></div>
          ${somenteLer ? '' : `<div class="rtbtns"><button type="button" class="primary" data-a="otimizar">Ordenar pelo menor caminho</button><button type="button" class="ghost rtsugbtn" data-a="sugerir">${ic('estrela')}Sugerir paradas</button></div><div id="rtDividir"></div>`}
          <div id="rtSug"></div>
          <div id="rtDemos"></div>
          <ol class="rtparadas" id="rtParadas"></ol>
          <div class="rtnav" id="rtNav"></div>
          <section class="rtanp" id="rtAnp" aria-label="Postos da ANP"></section>
        </section>
        <section class="rtmapawrap">
          <div class="rtfil" id="rtFil"></div>
          <div id="rtSemCoord"></div>
          <div id="rtMapa" class="rtmapa" role="region" aria-label="Mapa dos postos"></div>
          <div class="rtleg" aria-hidden="true"><span><i class="s-nunca"></i>Nunca contatado</span><span><i class="s-lead"></i>Lead aberto</span><span><i class="s-cliente"></i>Cliente</span><span><i class="s-perdido"></i>Perdido</span><span><i class="s-parada">1</i>No roteiro</span></div>
        </section>
      </div>`;
    filUf = null; camadaSug = null; desenharFiltros(); desenharSug(); desenharDemos(); desenharParadas(); montarMapa();
  }
  // Filtros: a caixa é montada uma vez por Estado; depois só trocam as bandeiras e a contagem (sem perder o foco de quem digita)
  let filUf = null;
  function desenharFiltros() {
    const box = $('rtFil'); if (!box || tela !== 'editor') return;
    const cq = norm(fil.cid);
    const naCid = postos.filter(p => p.lat != null && (!cq || p.cidN === cq));
    const cBand = {}; naCid.forEach(p => { if (p.band) cBand[p.band] = (cBand[p.band] || 0) + 1; });
    if (fil.band && !cBand[fil.band]) fil.band = '';
    const bandHtml = `<option value="">Todas as bandeiras</option>${Object.keys(cBand).sort((a, b) => bandTxt(a).localeCompare(bandTxt(b), 'pt-BR')).map(b => `<option value="${esc(b)}"${b === fil.band ? ' selected' : ''}>${esc(bandTxt(b))} (${cBand[b]})</option>`).join('')}`;
    const n = filtrados().length, semCoord = postos.filter(p => p.lat == null && (!cq || p.cidN === cq)).length;
    const cont = !ufAtual ? '' : !postos.length ? 'Carregando postos…' : `${n} ${n === 1 ? 'posto' : 'postos'} no mapa${semCoord ? ` · ${semCoord} sem coordenada na ANP` : ''}`;
    const chave = ufAtual + ':' + postos.length;
    desenharSemCoord(); desenharAnp();
    if (box.querySelector('#rtQ') && filUf === chave) { $('rtBand').innerHTML = bandHtml; box.querySelector('.rtcont').textContent = cont; return; }
    filUf = chave;
    const ufs = meusEstados();
    const cids = [...new Set(postos.map(p => p.cidade))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    box.innerHTML = `<select id="rtUf" aria-label="Estado"${ufs.length ? '' : ' disabled'}>${ufs.length ? '' : '<option>Sem Estado de atuação</option>'}${ufs.map(u => `<option${u === ufAtual ? ' selected' : ''}>${u}</option>`).join('')}</select>
      <input id="rtCid" list="rtCids" type="search" placeholder="Cidade" aria-label="Cidade" value="${esc(fil.cid)}" autocomplete="off"><datalist id="rtCids">${cids.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
      <select id="rtBand" aria-label="Bandeira">${bandHtml}</select>
      <select id="rtPorte" aria-label="Porte"><option value="">Todos os portes</option>${['Pequeno', 'Médio', 'Grande'].map(p => `<option${p === fil.porte ? ' selected' : ''}>${p}</option>`).join('')}</select>
      <select id="rtSit" aria-label="Situação no CRM"><option value="">Toda situação no CRM</option>${Object.entries(SIT).map(([k, v]) => `<option value="${k}"${k === fil.sit ? ' selected' : ''}>${v}</option>`).join('')}</select>
      ${argoSel('rtArgo')}
      <input id="rtQ" type="search" placeholder="Nome ou CNPJ" aria-label="Buscar posto" value="${esc(fil.q)}" autocomplete="off">
      <span class="rtcont" role="status">${cont}</span>`;
  }

  function desenharSemCoord() {
    const box = $('rtSemCoord'); if (!box) return;
    const q = norm(fil.q), cid = norm(fil.cid);
    const l = (q.length >= 3 || dig(fil.q).length >= 4) ? postos.filter(p => p.lat == null && (!cid || p.cidN === cid) && (norm(p.nome).includes(q) || p.cnpj.startsWith(dig(fil.q) || '#'))).slice(0, 5) : [];
    box.innerHTML = l.length && !somenteLer ? `<div class="rtsemc"><small>Sem localização na ANP: entra no centro da cidade e você confirma o local no "Cheguei".</small>${l.map(p => `<div><span><b>${esc(p.nome)}</b><small>${esc(p.cidade)} · ${esc(bandTxt(p.band) || 'Sem bandeira')}</small></span>${naRota(p.cnpj) >= 0 ? '<small class="s-cliente">No roteiro</small>' : `<button type="button" class="ghost" data-semc="${p.cnpj}">Adicionar</button>`}</div>`).join('')}</div>` : '';
  }
  async function addSemCoord(cnpj, btn) {
    const p = postos.find(x => x.cnpj === cnpj); if (!p || naRota(cnpj) >= 0) return;
    if (R.paradas.length >= MAX_VIAGEM) { msg(`Uma viagem tem no máximo ${MAX_VIAGEM} paradas.`); return; }
    btn.disabled = true;
    const pos = await geocodificar(`${p.cidade} - ${p.uf}`).catch(() => null);
    if (!pos) { btn.disabled = false; msg('Não achei a cidade deste posto no mapa.'); return; }
    const s = sits.get(cnpj);
    R.paradas.push({ cnpj, nome: p.nome, cidade: p.cidade, uf: p.uf, bandeira: bandTxt(p.band), porte: p.porte, lat: pos.lat, lng: pos.lng, dur: R.durVisita, fixo: '', leadId: s?.leadId || '', demoId: '', semLocal: true });
    mudou(); autoOrdenar(); desenharSemCoord();
  }

  /* ---------- Lista dos postos da ANP (ao lado do mapa) ----------
     Mostra os mesmos postos do mapa, com os mesmos filtros (Estado, cidade, bandeira): mudar aqui muda o mapa e vice-versa.
     Tocar no nome centraliza o posto no mapa; Adicionar põe no roteiro. Sem cidade escolhida, a lista vem em páginas. */
  let anpLim = 40, anpOrd = 'nome';
  function desenharAnp() {
    const box = $('rtAnp'); if (!box || tela !== 'editor') return;
    const ufs = meusEstados(), cq = norm(fil.cid);
    const cids = [...new Set(postos.map(p => p.cidade))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const cBand = {}; postos.filter(p => p.lat != null && (!cq || p.cidN === cq)).forEach(p => { if (p.band) cBand[p.band] = (cBand[p.band] || 0) + 1; });
    const l0 = anpOrd === 'rota' && R ? (rotaInfo?.geo || pontos().map(p => [p.lat, p.lng])) : [], passo = Math.max(1, Math.floor(l0.length / 300));
    const linhaR = l0.filter((_, i) => i % passo === 0 || i === l0.length - 1), dRota = new Map();
    if (linhaR.length) filtrados().forEach(p => dRota.set(p.cnpj, distLinha(p, linhaR)));
    const fs = filtrados().sort(anpOrd === 'tanc' ? (a, b) => (b.tanc || 0) - (a.tanc || 0) || a.nome.localeCompare(b.nome, 'pt-BR')
      : dRota.size ? (a, b) => dRota.get(a.cnpj) - dRota.get(b.cnpj) : (a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const vis = fs.slice(0, anpLim), c = CORES();
    const linha = p => {
      const s = sits.get(p.cnpj), sit = s ? s.sit : 'nunca', i = naRota(p.cnpj);
      return `<li><span class="rtadot s-${sit}" style="background:${sit === 'perdido' ? 'transparent' : c[sit]};border-color:${sit === 'perdido' ? c.perdido : 'transparent'}" aria-hidden="true"></span>
        <button type="button" class="rtaver" data-aver="${p.cnpj}" title="Ver no mapa"><b>${esc(p.nome)}</b>${seloArgo(p.cnpj, 'selo')}<small>${esc([p.cidade, bandTxt(p.band) || 'Sem bandeira', p.porte && p.porte + (p.tanc ? ' · ' + km1(p.tanc) + ' m³' : ''), p.bicos ? p.bicos + ' bicos' : ''].filter(Boolean).join(' · '))}</small><small class="s-${sit}">${esc(s ? s.etapa : SIT.nunca)}${p.conf ? ' · local confirmado' : ''}${dRota.has(p.cnpj) && i < 0 ? ` · <span class="rtadist">a ${dRota.get(p.cnpj) < 1 ? Math.round(dRota.get(p.cnpj) * 1000) + ' m' : km1(dRota.get(p.cnpj)) + ' km'} do caminho</span>` : ''}</small></button>
        ${somenteLer ? '' : i >= 0 ? `<button type="button" class="ghost rtano" data-pop2="${p.cnpj}" title="Tirar do roteiro">Parada ${i + 1}</button>` : `<button type="button" class="ghost" data-pop2="${p.cnpj}">Adicionar</button>`}</li>`;
    };
    box.innerHTML = `<h4>Postos da ANP</h4>
      <div class="rtafil">
        <select id="rtAUf" aria-label="Estado"${ufs.length ? '' : ' disabled'}>${ufs.map(u => `<option${u === ufAtual ? ' selected' : ''}>${u}</option>`).join('')}</select>
        <input id="rtACid" list="rtACids" type="search" placeholder="Todas as cidades" aria-label="Cidade" value="${esc(fil.cid)}" autocomplete="off"><datalist id="rtACids">${cids.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
        <select id="rtABand" aria-label="Bandeira"><option value="">Todas as bandeiras</option>${Object.keys(cBand).sort((a, b) => bandTxt(a).localeCompare(bandTxt(b), 'pt-BR')).map(b => `<option value="${esc(b)}"${b === fil.band ? ' selected' : ''}>${esc(bandTxt(b))} (${cBand[b]})</option>`).join('')}</select>
        <select id="rtAOrd" aria-label="Ordem"><option value="nome"${anpOrd === 'nome' ? ' selected' : ''}>Por nome</option><option value="tanc"${anpOrd === 'tanc' ? ' selected' : ''}>Maior porte</option><option value="rota"${anpOrd === 'rota' ? ' selected' : ''}>Perto do caminho</option></select>
        ${argoSel('rtAArgo')}
      </div>
      ${!ufAtual ? '<p class="hint">Escolha o Estado.</p>' : !postos.length ? '<p class="hint">Carregando os postos da ANP…</p>'
        : !fs.length ? '<p class="hint">Nenhum posto com esses filtros.</p>'
        : `<p class="rtacont">${fs.length} ${fs.length === 1 ? 'posto' : 'postos'}${fil.porte || fil.sit || fil.q ? ' (com os filtros do mapa)' : ''}${vis.length < fs.length ? `, mostrando ${vis.length}` : ''}</p>
          <ul class="rtalista">${vis.map(linha).join('')}</ul>
          ${vis.length < fs.length ? `<button type="button" class="linkbtn rtamais" data-a="anpmais">Mostrar mais ${Math.min(40, fs.length - vis.length)}</button>` : ''}`}`;
  }
  function verNoMapa(cnpj) {
    const p = postos.find(x => x.cnpj === cnpj); if (!p || p.lat == null || !mapa) return;
    mapa.setView([p.lat, p.lng], Math.max(mapa.getZoom(), 15));
    window.L.popup({ minWidth: 220 }).setLatLng([p.lat, p.lng]).setContent(popup(p)).openOn(mapa);
    if (innerWidth < 720) $('rtMapa')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  /* ---------- Mapa ---------- */
  function montarMapa() {
    leaflet().then(L => {
      if (tela !== 'editor' || !$('rtMapa')) return;
      if (mapa) { mapa.remove(); mapa = null; }
      renderer = L.canvas({ padding: 0.3 });
      mapa = L.map('rtMapa', { scrollWheelZoom: true }).setView([-13.5, -55.5], 6);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap · postos: ANP' }).addTo(mapa);
      camadaPostos = L.layerGroup().addTo(mapa); camadaRota = L.layerGroup().addTo(mapa);
      pintarPostos(true); pintarRota(true); pintarSug();
      mapa.on('popupopen', e => { const b = e.popup.getElement()?.querySelector('[data-pop]'); if (b) b.addEventListener('click', () => { alternar(b.dataset.pop); mapa.closePopup(); }); }); // [data-sug] do popup cai no clique da área (o mapa fica dentro de #rtArea)
    }).catch(() => { const m = $('rtMapa'); if (m) m.innerHTML = '<p class="hint rtsemmapa">Não consegui carregar o mapa (sem internet?). A lista de paradas continua funcionando.</p>'; });
  }
  const naRota = cnpj => R && R.paradas.findIndex(p => p.cnpj === cnpj);
  function popup(p) {
    const s = sits.get(p.cnpj), i = naRota(p.cnpj);
    return `<div class="rtpop"><b>${esc(p.nome)}</b><small>${esc(p.cidade)} - ${esc(p.uf)}</small>${seloArgo(p.cnpj, 'pop')}
      <span class="rtchips"><span>${esc(bandTxt(p.band) || 'Sem bandeira')}</span>${p.porte ? `<span>${p.porte}${p.bicos ? ' · ' + p.bicos + ' bicos' : ''}</span>` : p.bicos ? `<span>${p.bicos} bicos</span>` : ''}<span class="s-${s ? s.sit : 'nunca'}">${esc(s ? s.etapa : SIT.nunca)}</span>${p.conf ? '<span class="s-cliente">Local confirmado</span>' : ''}</span>
      ${somenteLer ? '' : `<button type="button" class="${i >= 0 ? 'ghost' : 'primary'}" data-pop="${p.cnpj}">${i >= 0 ? 'Tirar do roteiro' : 'Adicionar ao roteiro'}</button>`}</div>`;
  }
  function pintarPostos(enquadrar) {
    if (!mapa || !window.L || !camadaPostos) return;
    camadaPostos.clearLayers();
    const c = CORES(), fs = filtrados();
    fs.forEach(p => {
      if (naRota(p.cnpj) >= 0) return;
      const s = sitDe(p.cnpj);
      window.L.circleMarker([p.lat, p.lng], { renderer, radius: 7, color: s === 'perdido' ? c.perdido : '#101010', weight: s === 'perdido' ? 2.5 : 1.5, fillColor: s === 'perdido' ? '#141414' : c[s], fillOpacity: s === 'perdido' ? .6 : .95 })
        .bindPopup(() => popup(p), { minWidth: 220 }).addTo(camadaPostos);
    });
    if (enquadrar) {
      const pts = (fs.length ? fs : R?.paradas || []).map(p => [p.lat, p.lng]);
      if (pts.length) mapa.fitBounds(pts, { padding: [30, 30], maxZoom: 14 });
    }
    desenharFiltros();
  }
  function pintarRota(enquadrar) {
    if (!mapa || !window.L || !camadaRota) return;
    const L = window.L;
    camadaRota.clearLayers();
    if (R.partida.lat != null) L.marker([R.partida.lat, R.partida.lng], { icon: L.divIcon({ className: 'rtpin rtpin-ini', html: '<span></span>', iconSize: [20, 20] }), title: 'Partida', keyboard: false }).addTo(camadaRota);
    const linha = rotaInfo?.geo || pontos().map(p => [p.lat, p.lng]);
    if (linha.length > 1) L.polyline(linha, { renderer, interactive: false, color: cor('--accent') || '#8B55B8', weight: 4, opacity: .9, dashArray: rotaInfo?.geo ? null : '6 8' }).addTo(camadaRota);
    R.paradas.forEach((p, i) => {
      L.marker([p.lat, p.lng], { icon: L.divIcon({ className: 'rtpin' + (p.fixo ? ' fixo' : ''), html: `<span>${i + 1}</span>`, iconSize: [28, 28] }), title: p.nome, zIndexOffset: 500 })
        .bindPopup(() => { const s = postos.find(x => x.cnpj === p.cnpj); return s ? popup(s) : `<div class="rtpop"><b>${esc(p.nome)}</b><small>${esc(p.cidade)}</small></div>`; }).addTo(camadaRota);
    });
    if (enquadrar && R.paradas.length) mapa.fitBounds(R.paradas.map(p => [p.lat, p.lng]), { padding: [40, 40], maxZoom: 14 });
  }

  /* ---------- Paradas ---------- */
  function alternar(cnpj) {
    if (somenteLer) return;
    const i = naRota(cnpj);
    if (i >= 0) R.paradas.splice(i, 1);
    else {
      if (R.paradas.length >= MAX_VIAGEM) { msg(`Uma viagem tem no máximo ${MAX_VIAGEM} paradas.`); return; }
      const p = postos.find(x => x.cnpj === cnpj); if (!p) return;
      const s = sits.get(cnpj);
      R.paradas.push({ cnpj, nome: p.nome, cidade: p.cidade, uf: p.uf, bandeira: bandTxt(p.band), porte: p.porte, lat: p.lat, lng: p.lng, dur: R.durVisita, fixo: '', leadId: s?.leadId || '', demoId: '' });
      autoOrdenar();
    }
    mudou();
  }
  let tCalc = null;
  function mudou() { sujo = true; rotaInfo = null; calcSeq++; pintarPostos(); pintarRota(); desenharParadas(); desenharDemos(); desenharAnp(); clearTimeout(tCalc); tCalc = setTimeout(() => calcular(false), 500); }
  function pontos() {
    const ps = R.paradas.map(p => ({ lat: p.lat, lng: p.lng }));
    if (R.partida.lat != null) { ps.unshift({ lat: R.partida.lat, lng: R.partida.lng }); if (R.voltar) ps.push({ lat: R.partida.lat, lng: R.partida.lng }); }
    return ps;
  }
  // Horários: saída + trechos + tempo de visita. Parada de horário fixo espera até a hora marcada; chegar depois vira aviso.
  function agenda() {
    const legs = rotaInfo?.legs || estimarLegs();
    const temIni = R.partida.lat != null;
    let t = paraMin(R.saida), km = 0, dir = 0;
    const out = R.paradas.map((p, i) => {
      const leg = temIni ? legs[i] : i ? legs[i - 1] : { km: 0, min: 0 };
      if (leg) { t += leg.min; km += leg.km; dir += leg.min; }
      let espera = 0, atraso = 0;
      if (p.fixo) { const f = paraMin(p.fixo); if (t < f) { espera = f - t; t = f; } else if (t > f + 5) atraso = t - f; }
      const chega = t; t += Number(p.dur) || R.durVisita;
      return { chega, sai: t, leg, espera, atraso };
    });
    if (temIni && R.voltar && R.paradas.length) { const leg = legs[R.paradas.length]; if (leg) { t += leg.min; km += leg.km; dir += leg.min; } }
    return { paradas: out, fim: t, km, dir };
  }
  function estimarLegs() {
    const ps = pontos(), out = [];
    for (let i = 1; i < ps.length; i++) { const k = linhaReta(ps[i - 1], ps[i]) * FATOR_ESTRADA; out.push({ km: k, min: k / VEL_ESTIMADA * 60 }); }
    return out;
  }
  function linhaReta(a, b) {
    const r = x => x * Math.PI / 180, dLa = r(b.lat - a.lat), dLo = r(b.lng - a.lng);
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  }
  function desenharParadas() {
    const ol = $('rtParadas'); if (!ol || tela !== 'editor') return;
    const ag = agenda(), est = !rotaInfo;
    R.km = Math.round(ag.km * 10) / 10; R.min = Math.round(ag.dir);
    const atrasos = ag.paradas.filter(x => x.atraso).length;
    $('rtResumo').innerHTML = `<div><b>${R.paradas.length}</b><small>${R.paradas.length === 1 ? 'parada' : 'paradas'}</small></div><div><b>${km1(ag.km)} km</b><small>${est && R.paradas.length > 1 ? 'estimado' : 'no total'}</small></div><div><b>${hm(ag.dir)}</b><small>dirigindo</small></div><div><b>${R.paradas.length ? deMin(ag.fim) : '–'}</b><small>fim previsto</small></div>
      ${R.partida.lat == null && R.paradas.length ? '<p class="rtaviso">Sem ponto de partida localizado: os horários começam na primeira parada.</p>' : ''}
      ${atrasos ? `<p class="rtaviso">${atrasos === 1 ? 'Uma parada de horário fixo fica' : atrasos + ' paradas de horário fixo ficam'} atrasada${atrasos === 1 ? '' : 's'}. Mude a ordem ou a hora de saída.</p>` : ''}
      ${R.paradas.length > MAX_PARADAS ? `<p class="rtaviso">${R.paradas.length} paradas não cabem em um dia (máximo ${MAX_PARADAS}). Toque em Dividir em dias.</p>` : ag.fim > paraMin(FIM_DIA) && R.paradas.length ? `<p class="rtaviso">O roteiro passa das ${FIM_DIA.slice(0, 2)}h. Toque em Dividir em dias para virar uma viagem de vários dias.</p>` : ''}`;
    const dv = $('rtDividir'); if (dv) dv.innerHTML = !somenteLer && !R.status && R.paradas.length > 1 && (R.paradas.length > MAX_PARADAS || ag.fim > paraMin(FIM_DIA)) ? `<button type="button" class="ghost rtdividir" data-a="dividir">${ic('relogio')}Dividir em dias</button>` : '';
    if (!R.paradas.length) { ol.innerHTML = `<li class="rtvaziop">${ic('rota')}<span>Toque num posto no mapa ou na lista <b>Postos da ANP</b> abaixo e em <b>Adicionar</b>. Filtre por Estado, cidade e bandeira.</span></li>`; desenharNav(); return; }
    ol.innerHTML = R.paradas.map((p, i) => {
      const a = ag.paradas[i], s = sits.get(p.cnpj), sit = s ? s.sit : 'nunca';
      return `<li class="rtp${p.fixo ? ' fixo' : ''}">
        <span class="rtnum">${i + 1}</span>
        <span class="rttxt"><b>${esc(p.nome)}</b><small>${esc([p.bandeira, p.cidade].filter(Boolean).join(' · '))}${p.semLocal ? ' · <span class="rtfixo">local a confirmar no posto</span>' : ''}${p.fixo ? '' : ` · <span class="s-${sit}">${esc(s ? s.etapa : SIT.nunca)}</span>`}</small>
          ${p.fixo ? `<small class="rtfixo">${ic('relogio')}Demonstração às ${esc(p.fixo)}${a.atraso ? ` · chega ${hm(a.atraso)} atrasado` : a.espera > 10 ? ` · espera ${hm(a.espera)}` : ''}</small>` : ''}</span>
        <span class="rthora"><b>${deMin(a.chega)}</b><small>${a.leg && a.leg.km ? km1(a.leg.km) + ' km' : ''}</small></span>
        <span class="rtpbtns">
          <a class="ghost" href="${gmaps(p)}" target="_blank" rel="noopener" title="Navegar até aqui (Google Maps)" aria-label="Navegar até ${esc(p.nome)} pelo Google Maps">${ic('nav')}</a>
          <a class="ghost rtwaze" href="https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes" target="_blank" rel="noopener" title="Abrir no Waze">Waze</a>
          ${somenteLer ? '' : `<button type="button" class="ghost" data-sobe="${i}" aria-label="Subir"${i ? '' : ' disabled'}>${ic('cima')}</button><button type="button" class="ghost" data-desce="${i}" aria-label="Descer"${i < R.paradas.length - 1 ? '' : ' disabled'}>${ic('baixo')}</button><button type="button" class="ghost" data-tira="${i}" aria-label="Tirar do roteiro">${ic('x')}</button>`}
          ${s?.leadId && window.crmAbrirLead ? `<button type="button" class="linkbtn" data-lead="${esc(s.leadId)}">Lead</button>` : !p.fixo && !somenteLer && window.crmLeadDoPosto ? `<button type="button" class="linkbtn" data-novolead="${esc(p.cnpj)}">Criar lead</button>` : ''}
        </span></li>`;
    }).join('');
    desenharNav();
  }
  const gmaps = p => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving`;
  // Rota inteira no Google Maps: o link aceita até 9 paradas no meio, então rotas maiores vão em trechos
  function desenharNav() {
    const box = $('rtNav'); if (!box) return;
    if (!R.paradas.length) { box.innerHTML = ''; return; }
    const ini = R.partida.lat != null ? `${R.partida.lat},${R.partida.lng}` : '';
    const pts = R.paradas.map(p => `${p.lat},${p.lng}`);
    if (ini && R.voltar) pts.push(ini);
    const trechos = []; let de = ini, i = 0;
    while (i < pts.length) { const pedaco = pts.slice(i, i + 10); trechos.push({ de, ate: pedaco[pedaco.length - 1], meio: pedaco.slice(0, -1), n0: i + 1, n1: Math.min(i + pedaco.length, R.paradas.length) }); de = pedaco[pedaco.length - 1]; i += pedaco.length; }
    const url = t => `https://www.google.com/maps/dir/?api=1${t.de ? '&origin=' + t.de : ''}&destination=${t.ate}${t.meio.length ? '&waypoints=' + encodeURIComponent(t.meio.join('|')) : ''}&travelmode=driving`;
    box.innerHTML = `<h4>Abrir a rota no Google Maps</h4><div class="rtnavb">${trechos.map((t, k) => `<a class="ghost" href="${url(t)}" target="_blank" rel="noopener">${ic('nav')}${trechos.length === 1 ? 'Rota inteira' : `Trecho ${k + 1} (paradas ${t.n0}–${t.n1})`}</a>`).join('')}</div>`;
  }

  /* ---------- Demonstrações do dia (Agenda) ---------- */
  function demosDoDia() {
    const out = [];
    leads.forEach(l => (Array.isArray(l.demos) ? l.demos : []).forEach(d => {
      if (d.data !== R.data || d.formato !== 'presencial' || ['cancelada', 'remarcada', 'naocompareceu', 'realizada'].includes(d.status)) return;
      if (!admin && l.owner && l.owner !== perfil.uid && (R.owner || perfil.uid) !== l.owner) return;
      out.push({ l, d });
    }));
    return out.sort((a, b) => String(a.d.hora).localeCompare(String(b.d.hora)));
  }
  function desenharDemos() {
    const box = $('rtDemos'); if (!box || tela !== 'editor') return;
    const ds = demosDoDia();
    if (!ds.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="rtdemos"><h4>${ic('relogio')}Demonstrações presenciais neste dia</h4>${ds.map(({ l, d }) => {
      const dentro = R.paradas.some(p => p.demoId === d.id);
      return `<div class="rtdemo"><span><b>${esc(d.hora)} · ${esc(l.fantasia || l.empresa || '(sem nome)')}</b><small>${esc(d.local || window.sgCidadeUf?.(l) || '')}</small></span>
        ${dentro ? '<small class="s-cliente">No roteiro</small>' : somenteLer ? '' : `<button type="button" class="ghost" data-demo="${esc(d.id)}" data-dlead="${esc(l.id)}">Incluir</button>`}</div>`;
    }).join('')}</div>`;
  }
  async function incluirDemo(leadId, demoId, btn) {
    const l = leads.find(x => x.id === leadId), d = l && (l.demos || []).find(x => x.id === demoId); if (!d) return;
    if (R.paradas.length >= MAX_PARADAS) { msg(`Um roteiro tem no máximo ${MAX_PARADAS} paradas.`); return; }
    btn.disabled = true;
    let pos = null;
    try { const a = dig(l.cnpj).length === 14 && window.anpPosto ? await window.anpPosto(l.cnpj) : null; if (a && a.lat != null) pos = { lat: a.lat, lng: a.lng, cidade: a.municipio, uf: a.uf, bandeira: a.bandeira }; } catch (e) { /* sem ANP */ }
    if (!pos && d.local) pos = await geocodificar(d.local + (window.sgCidadeUf?.(l) ? ', ' + window.sgCidadeUf(l) : '')).catch(() => null);
    if (!pos && window.sgCidadeUf?.(l)) pos = await geocodificar(window.sgCidadeUf(l)).catch(() => null);
    if (!pos) { btn.disabled = false; msg('Não achei onde fica essa demonstração: o lead não tem CNPJ na ANP nem endereço que o mapa reconheça.'); return; }
    R.paradas.push({ cnpj: dig(l.cnpj), nome: 'Demonstração · ' + (l.fantasia || l.empresa || ''), cidade: pos.cidade || '', uf: pos.uf || '', bandeira: pos.bandeira || '', lat: pos.lat, lng: pos.lng, dur: Number(d.dur) || 60, fixo: d.hora || '', leadId: l.id, demoId: d.id });
    mudou(); autoOrdenar();
  }

  /* ---------- Sugerir paradas (fase 3) ----------
     Postos a até RAIO_SUG km do caminho (traçado do OSRM ou linha entre as paradas), por ordem de prioridade:
     próximo contato do lead vencido ou na semana, novo na ANP (anp/novos.json, 15 dias), em construção no Radar
     (radar_empreendimentos do Estado), filial da mesma rede (raiz do CNPJ) de uma parada, lead/cliente sem visita
     há 60 dias e, por último, postos grandes nunca contatados. A última visita vem dos roteiros (visita.saiu)
     e das notas "Visita" do lead. */
  const RAIO_SUG = 5, DIAS_SEM_VISITA = 60, DIAS_NOVO = 15;
  const GRUPOS = { prox: 'Próximo contato do lead', novo: 'Novos na ANP', radar: 'Em construção (Radar)', rede: 'Mesma rede de uma parada', semvisita: 'Sem visita há 60 dias ou mais', nunca: 'Grandes, nunca contatados' };
  let sug = null, sugCarregando = false, camadaSug = null;
  const isoMais = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); const t = new Date(y, m - 1, d + n, 12); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
  const diasEntre = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a.slice(0, 10) + 'T12:00:00')) / 864e5);
  const dm = iso => { const [, m, d] = String(iso || '').split('-'); return d ? `${d.slice(0, 2)}/${m}` : ''; };
  // distância (km) de um ponto até a linha, numa projeção plana local (boa para alguns km)
  function distLinha(p, linha) {
    const kx = 111.32 * Math.cos(p.lat * Math.PI / 180), ky = 110.57;
    if (linha.length === 1) return Math.hypot((linha[0][1] - p.lng) * kx, (linha[0][0] - p.lat) * ky);
    let min = Infinity;
    for (let i = 0; i < linha.length - 1; i++) {
      const ax = (linha[i][1] - p.lng) * kx, ay = (linha[i][0] - p.lat) * ky;
      const bx = (linha[i + 1][1] - p.lng) * kx, by = (linha[i + 1][0] - p.lat) * ky, dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
      min = Math.min(min, Math.hypot(ax + t * dx, ay + t * dy));
    }
    return min;
  }
  function visitasPorCnpj() {
    const m = new Map(), marca = (c, iso) => { c = dig(c); if (c.length !== 14 || !iso) return; const d = String(iso).slice(0, 10); if (!m.has(c) || m.get(c) < d) m.set(c, d); };
    lista.forEach(r => (r.paradas || []).forEach(p => { if (p.visita?.saiu) marca(p.cnpj, p.visita.saiu); }));
    leads.forEach(l => (l.notas || []).forEach(n => { if (n.tipo === 'Visita') marca(l.cnpj, n.em); }));
    return m;
  }
  async function extrasSug(uf) {
    const out = { novos: [], radar: [] };
    try {
      const j = await fetch('anp/novos.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : { postos: [] });
      const lim = isoMais(hoje(), -DIAS_NOVO);
      out.novos = (j.postos || []).filter(x => x.uf === uf && x.la != null && [x.v || '', x.at || ''].sort().pop() >= lim)
        .map(x => ({ cnpj: x.c, nome: tit(x.r), cidade: tit(x.m), uf, band: x.b || '', lat: x.la, lng: x.lo, desde: [x.v || '', x.at || ''].sort().pop() }));
    } catch (e) { /* sem a lista de novos */ }
    try {
      const qs = await Promise.race([F.getDocs(F.query(F.collection(db, 'radar_empreendimentos'), F.where('uf', '==', uf))), new Promise((_, n) => setTimeout(() => n(new Error('tempo')), 6000))]);
      out.radar = qs.docs.map(d => ({ id: d.id, ...d.data() })).filter(e => e.lat && e.lng && e.revisao?.status !== 'descartado')
        .map(e => ({ cnpj: dig(e.cnpj), nome: tit(e.razao || e.fantasia || e.nome || 'Empreendimento do Radar'), cidade: tit(e.municipio || ''), uf, band: '', lat: e.lat, lng: e.lng, radar: e.id }));
    } catch (e) { /* Radar sem permissão ou sem rede */ }
    return out;
  }
  async function sugerir(btn) {
    const linha0 = rotaInfo?.geo || pontos().map(p => [p.lat, p.lng]);
    if (!linha0.length) { msg('Adicione uma parada ou o ponto de partida para o app sugerir postos no caminho.'); return; }
    if (!postos.length) { msg('Espere os postos do Estado carregarem.'); return; }
    if (btn) btn.disabled = true;
    sugCarregando = true; desenharSug();
    // traçado longo: no máximo ~800 pontos bastam para medir a distância
    const passo = Math.max(1, Math.floor(linha0.length / 800)), linha = linha0.filter((_, i) => i % passo === 0 || i === linha0.length - 1);
    const lat = linha.map(x => x[0]), lng = linha.map(x => x[1]), mg = RAIO_SUG / 100;
    const caixa = { la0: Math.min(...lat) - mg, la1: Math.max(...lat) + mg, lo0: Math.min(...lng) - mg, lo1: Math.max(...lng) + mg };
    const perto = p => p.lat != null && p.lat >= caixa.la0 && p.lat <= caixa.la1 && p.lng >= caixa.lo0 && p.lng <= caixa.lo1 && (!p.cnpj || naRota(p.cnpj) < 0);
    const ext = await extrasSug(ufAtual);
    const vis = visitasPorCnpj(), dia = R.data || hoje(), fimSemana = isoMais(dia, 6 - new Date(dia + 'T12:00:00').getDay());
    const leadPor = new Map(); leads.forEach(l => { const c = dig(l.cnpj); if (c.length === 14 && (!l.owner || l.owner === R.owner)) leadPor.set(c, l); });
    const raizes = new Set(R.paradas.map(p => dig(p.cnpj).slice(0, 8)).filter(r => r.length === 8));
    const usados = new Set(), out = [];
    const por = (g, p, motivo) => {
      const k = p.cnpj || p.radar; if (!k || usados.has(k)) return;
      const d = distLinha(p, linha); if (d > RAIO_SUG) return;
      usados.add(k); out.push({ g, p, motivo, d });
    };
    const cand = postos.filter(perto);
    cand.forEach(p => { const l = leadPor.get(p.cnpj); if (l && l.prox && l.prox <= fimSemana && l.etapa !== 'perdido' && sitDe(p.cnpj) !== 'cliente') por('prox', p, l.prox < dia ? `Próximo contato venceu em ${dm(l.prox)}` : `Próximo contato em ${dm(l.prox)}`); });
    ext.novos.filter(perto).forEach(n => { const p = postos.find(x => x.cnpj === n.cnpj) || { ...n, tanc: 0, bicos: 0, porte: '' }; por('novo', p, `Novo na ANP desde ${dm(n.desde)}`); });
    ext.radar.filter(perto).forEach(e => por('radar', e, 'Posto em construção encontrado pelo Radar'));
    if (raizes.size) cand.filter(p => raizes.has(p.cnpj.slice(0, 8))).forEach(p => { const irm = R.paradas.find(x => dig(x.cnpj).slice(0, 8) === p.cnpj.slice(0, 8)); por('rede', p, `Mesma rede de ${irm ? irm.nome : 'uma parada'}`); });
    cand.forEach(p => { const s = sits.get(p.cnpj); if (!s || s.sit === 'perdido') return; const u = vis.get(p.cnpj); if (u && diasEntre(u, dia) < DIAS_SEM_VISITA) return; por('semvisita', p, `${s.sit === 'cliente' ? 'Cliente' : 'Lead'} ${u ? 'sem visita desde ' + dm(u) : 'sem visita registrada'}`); });
    cand.filter(p => !sits.get(p.cnpj) && p.porte === 'Grande').sort((a, b) => b.tanc - a.tanc).slice(0, 12).forEach(p => por('nunca', p, `Nunca contatado · ${km1(p.tanc)} m³ de tancagem${p.bicos ? ', ' + p.bicos + ' bicos' : ''}`));
    const ordem = Object.keys(GRUPOS), n = {};
    sug = out.sort((a, b) => ordem.indexOf(a.g) - ordem.indexOf(b.g) || a.d - b.d).filter(x => (n[x.g] = (n[x.g] || 0) + 1) <= 8);
    sugCarregando = false; if (btn) btn.disabled = false;
    desenharSug(); pintarSug(true);
  }
  function desenharSug() {
    const box = $('rtSug'); if (!box || tela !== 'editor') return;
    if (!sug && !sugCarregando) { box.innerHTML = ''; return; }
    if (sugCarregando) { box.innerHTML = '<div class="rtsug"><p class="hint">Procurando postos perto do caminho…</p></div>'; return; }
    const grupos = Object.keys(GRUPOS).filter(g => sug.some(x => x.g === g)), cheio = R.paradas.length >= MAX_VIAGEM;
    box.innerHTML = `<div class="rtsug"><div class="rtsugtopo"><h4>${ic('estrela')}Sugestões no caminho</h4><button type="button" class="linkbtn" data-a="fecharsug">Fechar</button></div>
      ${!sug.length ? `<p class="hint">Nenhum posto para sugerir a até ${RAIO_SUG} km do caminho. Tente com mais paradas ou outra cidade.</p>`
        : `<p class="hint">${sug.length} ${sug.length === 1 ? 'posto' : 'postos'} a até ${RAIO_SUG} km do caminho.${cheio ? ` O roteiro já tem ${MAX_VIAGEM} paradas.` : ''}</p>
        ${grupos.map(g => `<h5>${GRUPOS[g]}</h5><ul class="rtsuglista">${sug.map((x, i) => x.g !== g ? '' : `<li><button type="button" class="rtsugver" data-sugver="${i}" title="Ver no mapa"><b>${esc(x.p.nome)}</b><small>${esc(x.motivo)}</small><small>${esc(x.p.cidade)} · a ${x.d < 1 ? Math.round(x.d * 1000) + ' m' : km1(x.d) + ' km'} da rota</small></button>
          ${somenteLer ? '' : `<button type="button" class="ghost" data-sug="${i}"${cheio ? ' disabled' : ''}>Adicionar</button>`}</li>`).join('')}</ul>`).join('')}`}</div>`;
  }
  function pintarSug(enquadrar) {
    if (!mapa || !window.L) return;
    if (!camadaSug) camadaSug = window.L.layerGroup().addTo(mapa);
    camadaSug.clearLayers();
    (sug || []).forEach((x, i) => {
      window.L.marker([x.p.lat, x.p.lng], { icon: window.L.divIcon({ className: 'rtpin rtpin-sug', html: `<span><svg viewBox="0 0 24 24" aria-hidden="true">${IC.estrela}</svg></span>`, iconSize: [26, 26] }), title: x.p.nome, zIndexOffset: 300 })
        .bindPopup(() => `<div class="rtpop"><b>${esc(x.p.nome)}</b><small>${esc(x.p.cidade)}${x.p.uf ? ' - ' + esc(x.p.uf) : ''}</small><small>${esc(x.motivo)}</small>${somenteLer ? '' : `<button type="button" class="primary" data-sug="${i}">Adicionar ao roteiro</button>`}</div>`, { minWidth: 220 }).addTo(camadaSug);
    });
    if (enquadrar && sug?.length) mapa.fitBounds([...sug.map(x => [x.p.lat, x.p.lng]), ...R.paradas.map(p => [p.lat, p.lng])], { padding: [30, 30], maxZoom: 13 });
  }
  function addSug(i) {
    const x = sug?.[i]; if (!x || somenteLer) return;
    if (R.paradas.length >= MAX_VIAGEM) { msg(`Uma viagem tem no máximo ${MAX_VIAGEM} paradas.`); return; }
    const p = x.p, s = sits.get(p.cnpj);
    R.paradas.push({ cnpj: p.cnpj || '', nome: p.nome, cidade: p.cidade, uf: p.uf, bandeira: bandTxt(p.band), porte: p.porte || '', lat: p.lat, lng: p.lng, dur: R.durVisita, fixo: '', leadId: s?.leadId || '', demoId: '', sugestao: x.g });
    sug.splice(i, 1);
    if (mapa) mapa.closePopup();
    mudou(); autoOrdenar(); desenharSug(); pintarSug();
  }

  /* ---------- Partida: endereço (OpenStreetMap) ou GPS ---------- */
  let ultGeo = 0;
  async function geocodificar(txt) {
    const espera = 1100 - (Date.now() - ultGeo); if (espera > 0) await new Promise(r => setTimeout(r, espera));
    ultGeo = Date.now();
    const a = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&addressdetails=1&q=${encodeURIComponent(txt)}`).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
    if (!a.length) return null;
    const ad = a[0].address || {};
    return { lat: +a[0].lat, lng: +a[0].lon, cidade: ad.city || ad.town || ad.village || '', uf: '' };
  }
  async function localizarPartida() {
    const txt = ($('rtPartida')?.value || '').trim();
    R.partida.txt = txt;
    if (!txt) { R.partida.lat = R.partida.lng = null; mudou(); return; }
    try {
      const g = await geocodificar(/\b[A-Z]{2}$/.test(txt) || /,/.test(txt) ? txt : txt + (ufAtual ? ', ' + ufAtual : ''));
      if (!g) { msg('Não achei esse ponto de partida no mapa. Tente "Cidade - UF" ou use a sua localização.'); R.partida.lat = R.partida.lng = null; }
      else { R.partida.lat = Math.round(g.lat * 1e5) / 1e5; R.partida.lng = Math.round(g.lng * 1e5) / 1e5; }
    } catch (e) { msg('O serviço de endereços não respondeu. Tente de novo ou use a sua localização.'); }
    mudou(); autoOrdenar(); if (mapa && R.partida.lat != null && !R.paradas.length) mapa.setView([R.partida.lat, R.partida.lng], 13);
  }
  function usarGps(btn) {
    if (!navigator.geolocation) { msg('Este aparelho não informa a localização.'); return; }
    btn.disabled = true;
    navigator.geolocation.getCurrentPosition(p => {
      btn.disabled = false;
      R.partida = { txt: 'Minha localização', lat: Math.round(p.coords.latitude * 1e5) / 1e5, lng: Math.round(p.coords.longitude * 1e5) / 1e5 };
      const i = $('rtPartida'); if (i) i.value = R.partida.txt;
      mudou(); autoOrdenar(); if (mapa && !R.paradas.length) mapa.setView([R.partida.lat, R.partida.lng], 13);
    }, () => { btn.disabled = false; msg('Não consegui a sua localização. Libere o acesso à localização no navegador ou digite a cidade.'); }, { enableHighAccuracy: true, timeout: 15000 });
  }

  /* ---------- Rota: OSRM (rota de carro) ---------- */
  const OSRM = 'https://router.project-osrm.org';
  const coords = ps => ps.map(p => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
  // Traçado e trechos (km e minutos) na ordem atual
  async function calcular(enquadrar) {
    const ps = pontos(), seq = ++calcSeq;
    if (ps.length < 2) { rotaInfo = null; desenharParadas(); pintarRota(enquadrar); return; }
    try {
      const r = await fetch(`${OSRM}/route/v1/driving/${coords(ps)}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(15000) }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
      if (seq !== calcSeq) return;
      if (r.code !== 'Ok' || !r.routes?.[0]) throw new Error(r.code);
      const rt = r.routes[0];
      rotaInfo = { geo: rt.geometry.coordinates.map(([lo, la]) => [la, lo]), legs: rt.legs.map(l => ({ km: l.distance / 1000, min: l.duration / 60 })) };
    } catch (e) { if (seq !== calcSeq) return; rotaInfo = null; }
    desenharParadas(); pintarRota(enquadrar); if (anpOrd === 'rota') desenharAnp();
  }
  async function matriz(ps) {
    try {
      const r = await fetch(`${OSRM}/table/v1/driving/${coords(ps)}?annotations=duration`, { signal: AbortSignal.timeout(20000) }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
      if (r.code !== 'Ok' || !Array.isArray(r.durations)) throw new Error(r.code);
      return { m: r.durations.map(l => l.map(v => v == null ? 1e9 : v)), est: false };
    } catch (e) {
      return { m: ps.map(a => ps.map(b => linhaReta(a, b) * FATOR_ESTRADA / VEL_ESTIMADA * 3600)), est: true };
    }
  }
  // Ordem: vizinho mais próximo a partir do início e depois melhorias locais (2-opt: inverte um trecho; mover: tira uma parada e põe
  // em outro lugar) enquanto o dia terminar mais cedo. O custo simula o dia: tempo dirigindo, visitas, espera pela hora marcada das
  // demonstrações e uma multa alta por chegar atrasado nelas. Nós: 0 = partida (quando há), depois as paradas.
  function ordenar(m, temIni, volta, ps) {
    const n = m.length, off = temIni ? 1 : 0, livres = [...Array(n).keys()].slice(off);
    const ini = paraMin(R.saida) * 60;
    const custo = seq => {
      let t = ini, multa = 0, prev = temIni ? 0 : -1;
      for (const j of seq) {
        if (prev >= 0) t += m[prev][j];
        const p = ps[j - off];
        if (p.fixo) { const f = paraMin(p.fixo) * 60; if (t < f) t = f; else multa += (t - f) * 20; }
        t += (Number(p.dur) || R.durVisita) * 60; prev = j;
      }
      if (temIni && volta && seq.length) t += m[prev][0];
      return t + multa;
    };
    const melhora = s => {
      let c = custo(s), achou = true, voltas = 0;
      while (achou && voltas++ < 100) {
        achou = false;
        for (let i = 0; i < s.length - 1; i++) for (let k = i + 1; k < s.length; k++) {
          const t = s.slice(0, i).concat(s.slice(i, k + 1).reverse(), s.slice(k + 1)), ct = custo(t);
          if (ct < c - 1) { s = t; c = ct; achou = true; }
        }
        for (let i = 0; i < s.length; i++) for (let k = 0; k < s.length; k++) {
          if (i === k) continue;
          const t = s.slice(); const [x] = t.splice(i, 1); t.splice(k, 0, x); const ct = custo(t);
          if (ct < c - 1) { s = t; c = ct; achou = true; }
        }
      }
      return { s, c };
    };
    let melhor = null;
    for (const comeco of temIni ? [0] : livres) { // sem partida, testa começar por cada parada
      const resto = new Set(livres), seq = [];
      let atual = comeco;
      if (!temIni) { seq.push(comeco); resto.delete(comeco); }
      while (resto.size) { let b = null; for (const j of resto) if (b == null || m[atual][j] < m[atual][b]) b = j; seq.push(b); resto.delete(b); atual = b; }
      const r = melhora(seq);
      if (!melhor || r.c < melhor.c) melhor = r;
    }
    return melhor.s.map(j => j - off);
  }
  async function otimizar(btn) {
    if (R.paradas.length < 2) { msg('Adicione ao menos 2 paradas para ordenar.'); return; }
    btn.disabled = true; const txt = btn.textContent; btn.textContent = 'Calculando…';
    const temIni = R.partida.lat != null;
    const ps = (temIni ? [{ lat: R.partida.lat, lng: R.partida.lng }] : []).concat(R.paradas.map(p => ({ lat: p.lat, lng: p.lng })));
    const { m, est } = await matriz(ps);
    const ordem = ordenar(m, temIni, R.voltar, R.paradas);
    R.paradas = ordem.map(i => R.paradas[i]);
    btn.disabled = false; btn.textContent = txt;
    sujo = true; rotaInfo = null; pintarRota(); desenharParadas(); await calcular(true);
    msg((est ? 'Ordem calculada pela distância em linha reta: o serviço de rotas não respondeu.' : 'Paradas em ordem pelo menor tempo de carro.') + (R.paradas.some(p => p.fixo) ? ' As demonstrações ficam no horário marcado.' : ''));
  }

  /* ---------- Viagem de vários dias (fase 3) ----------
     Ordena todas as paradas pelo menor caminho e corta em dias: cada dia sai na hora de saída, do ponto de partida (dia 1)
     ou do pernoite (última parada do dia anterior), e termina quando a próxima visita passaria das 18h ou chegaria a 25 paradas.
     Só o último dia volta ao ponto de partida. Os dias seguem no calendário pulando os domingos. Demonstrações de hora marcada
     ficam no dia 1 (a data delas). Cada dia vira um roteiro com viagem { id, dia, de }. */
  const proxDia = iso => { let d = isoSoma(iso, 1); while (new Date(d + 'T12:00:00').getDay() === 0) d = isoSoma(d, 1); return d; };
  const isoSoma = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); const t = new Date(y, m - 1, d + n, 12); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
  const minEntre = (a, b) => linhaReta(a, b) * FATOR_ESTRADA / VEL_ESTIMADA * 60;
  function cortarDias(ps) {
    const dias = [], fim = paraMin(FIM_DIA), ini0 = R.partida.lat != null ? { lat: R.partida.lat, lng: R.partida.lng } : null;
    let dia = [], t = paraMin(R.saida), ant = ini0;
    ps.forEach(p => {
      const ida = ant ? minEntre(ant, p) : 0, sai = t + ida + (Number(p.dur) || R.durVisita);
      if (dia.length && (sai > fim || dia.length >= MAX_PARADAS) && !p.fixo) { dias.push(dia); dia = []; t = paraMin(R.saida); const ida2 = minEntre(ant, p); t += ida2 + (Number(p.dur) || R.durVisita); }
      else t = sai;
      dia.push(p); ant = p;
    });
    if (dia.length) dias.push(dia);
    return dias;
  }
  async function dividir(btn) {
    if (R.paradas.length < 2) return;
    btn.disabled = true; btn.textContent = 'Dividindo…';
    // fixas primeiro (ficam no dia 1, na data delas), depois o resto pelo menor caminho
    const temIni = R.partida.lat != null, fixas = R.paradas.filter(p => p.fixo), soltas = R.paradas.filter(p => !p.fixo);
    if (soltas.length > 1) {
      const ps = (temIni ? [{ lat: R.partida.lat, lng: R.partida.lng }] : []).concat(soltas.map(p => ({ lat: p.lat, lng: p.lng })));
      const { m } = await matriz(ps);
      const ordem = ordenar(m, temIni, false, soltas);
      soltas.splice(0, soltas.length, ...ordem.map(i => soltas[i]));
    }
    const dias = cortarDias(soltas);
    if (fixas.length) dias[0] = [...fixas, ...(dias[0] || [])];
    btn.disabled = false;
    if (dias.length < 2) { btn.textContent = 'Dividir em dias'; R.paradas = dias[0] || R.paradas; mudou(); msg('Coube em um dia só depois de ordenar.'); return; }
    const base = { ...R }, vid = R.id || 'v' + Date.now().toString(36), n = dias.length;
    let data = R.data;
    const planos = dias.map((ps, i) => {
      if (i) data = proxDia(data);
      const antes = i ? dias[i - 1][dias[i - 1].length - 1] : null;
      return { data, partida: i ? { txt: 'Pernoite em ' + [antes.cidade, antes.uf].filter(Boolean).join(' - '), lat: antes.lat, lng: antes.lng } : base.partida, voltar: i === n - 1 ? !!base.voltar : false, paradas: ps, viagem: { id: vid, dia: i + 1, de: n } };
    });
    // dia 1 fica neste roteiro; os outros são roteiros novos do mesmo vendedor
    Object.assign(R, planos[0]); rotaInfo = null;
    if ($('rtVoltar')) $('rtVoltar').checked = R.voltar;
    desenharParadas(); // km e tempo do dia 1 (estimados até o OSRM responder)
    const est = ps => { let km = 0, min = 0; ps.reduce((a, p) => { if (a) { const k = linhaReta(a, p) * FATOR_ESTRADA; km += k; min += k / VEL_ESTIMADA * 60; } return p; }, null); return { km: Math.round(km * 10) / 10, min: Math.round(min) }; };
    const fake = { disabled: false };
    await salvar(fake);
    if (!R.id) return; // salvar já mostrou o erro
    const dono = R.owner || perfil.uid, u = usuarios[dono] || {};
    try {
      for (const pl of planos.slice(1)) {
        const pts = (pl.partida.lat != null ? [pl.partida] : []).concat(pl.paradas, pl.voltar && base.partida.lat != null ? [base.partida] : []), e = est(pts);
        await F.addDoc(F.collection(db, 'roteiros'), { data: pl.data, saida: base.saida, partida: { txt: pl.partida.txt, lat: pl.partida.lat ?? null, lng: pl.partida.lng ?? null }, voltar: pl.voltar, durVisita: base.durVisita, paradas: pl.paradas.map(limparP), km: e.km, min: e.min, viagem: pl.viagem,
          owner: dono, vendedor: dono === perfil.uid ? (perfil.nome || perfil.email || '') : (u.nome || base.vendedor || ''), revenda: dono === perfil.uid ? (perfil.revenda || '') : (u.revenda || R.revenda || ''), criado: F.serverTimestamp(), criadoPor: perfil.uid, alterado: F.serverTimestamp() });
      }
      msg(`Viagem dividida em ${n} dias: ${planos.map(p => fmtDC(p.data) + ' (' + p.paradas.length + ')').join(', ')}. Cada dia está em Meus roteiros.`);
    } catch (e) { msg('O dia 1 foi salvo, mas não consegui criar os outros dias (' + (e.code || e.message) + ').'); }
    desenharEditor(); calcular(false);
  }

  /* ---------- Ordem automática pelo menor caminho ----------
     Ao adicionar uma parada (ou mudar o ponto de partida / a volta), o app reordena tudo pelo menor tempo de carro
     (matriz do OSRM + ordenar), sem precisar tocar em "Ordenar". Mexer na ordem com as setas desliga isso (R.autoOrdem). */
  let tAuto = null, seqAuto = 0;
  function autoOrdenar() {
    if (somenteLer || !R || R.autoOrdem === false) return;
    const temIni = R.partida.lat != null;
    if (R.paradas.length < (temIni ? 2 : 3)) return;
    clearTimeout(tAuto);
    tAuto = setTimeout(async () => {
      const seq = ++seqAuto, antes = R.paradas.slice();
      const ps = (temIni ? [{ lat: R.partida.lat, lng: R.partida.lng }] : []).concat(antes.map(p => ({ lat: p.lat, lng: p.lng })));
      const { m } = await matriz(ps);
      if (seq !== seqAuto || tela !== 'editor' || R.paradas.length !== antes.length || R.paradas.some((p, i) => p !== antes[i])) return; // mudou no meio
      const ordem = ordenar(m, temIni, R.voltar, antes);
      if (ordem.every((x, i) => x === i)) return;
      R.paradas = ordem.map(i => antes[i]);
      sujo = true; rotaInfo = null; calcSeq++; pintarRota(); desenharParadas(); desenharAnp(); calcular(false);
    }, 700);
  }
  function ordemManual() {
    if (R.autoOrdem === false) return;
    R.autoOrdem = false; const c = $('rtAuto'); if (c) c.checked = false;
    msg('Ordem manual: o app não reordena mais sozinho. Marque "Manter as paradas no menor caminho" para voltar.');
  }

  /* ---------- Salvar / excluir ---------- */
  const limparP = p => ({ cnpj: p.cnpj || '', nome: String(p.nome || '').slice(0, 120), cidade: p.cidade || '', uf: p.uf || '', bandeira: p.bandeira || '', porte: p.porte || '', lat: Number(p.lat), lng: Number(p.lng), dur: Number(p.dur) || R.durVisita, fixo: p.fixo || '', leadId: p.leadId || '', demoId: p.demoId || '', ...(p.visita ? { visita: limpaParada(p.visita) } : {}), ...(p.pulada ? { pulada: limpaParada(p.pulada) } : {}), ...(p.sugestao ? { sugestao: p.sugestao } : {}), ...(p.semLocal ? { semLocal: true } : {}) });
  async function salvar(btn) {
    lerCampos();
    if (!R.data) { msg('Escolha o dia do roteiro.'); return; }
    if (!R.paradas.length) { msg('Adicione ao menos uma parada.'); return; }
    btn.disabled = true;
    const limpa = limparP;
    if (R.paradas.length > MAX_PARADAS) { btn.disabled = false; msg(`Um dia tem no máximo ${MAX_PARADAS} paradas. Toque em Dividir em dias.`); return; }
    const d = { data: R.data, saida: R.saida, partida: { txt: R.partida.txt || '', lat: R.partida.lat ?? null, lng: R.partida.lng ?? null }, voltar: !!R.voltar, durVisita: R.durVisita, paradas: R.paradas.map(limpa), km: R.km || 0, min: R.min || 0, ...(R.viagem ? { viagem: R.viagem } : {}), autoOrdem: R.autoOrdem !== false, alterado: F.serverTimestamp() };
    try {
      if (R.id) await F.updateDoc(F.doc(db, 'roteiros', R.id), d);
      else { const dono = R.owner || perfil.uid, u = usuarios[dono] || {}; const ref = await F.addDoc(F.collection(db, 'roteiros'), { ...d, owner: dono, vendedor: dono === perfil.uid ? (perfil.nome || perfil.email || '') : (u.nome || R.vendedor || ''), revenda: dono === perfil.uid ? (perfil.revenda || '') : (u.revenda || ''), criado: F.serverTimestamp(), criadoPor: perfil.uid }); R.id = ref.id; R.owner = dono; R.revenda = dono === perfil.uid ? (perfil.revenda || '') : (u.revenda || ''); R.criadoPor = perfil.uid; }
      sujo = false; msg('Roteiro salvo.'); desenharEditor();
    } catch (e) { btn.disabled = false; msg(e.code === 'permission-denied' ? 'O banco ainda não libera os roteiros: publique as regras de docs/roteiros-firestore.rules.' : 'Não consegui salvar (' + (e.code || e.message) + ').'); }
  }
  async function excluir(btn) {
    if (btn.dataset.conf !== '1') { btn.dataset.conf = '1'; btn.textContent = 'Confirmar exclusão'; btn.classList.add('perigo'); setTimeout(() => { if (btn.isConnected) { btn.dataset.conf = ''; btn.textContent = 'Excluir'; btn.classList.remove('perigo'); } }, 5000); return; }
    btn.disabled = true;
    try { await F.deleteDoc(F.doc(db, 'roteiros', R.id)); voltar(true); msg('Roteiro excluído.'); }
    catch (e) { btn.disabled = false; msg('Não consegui excluir (' + (e.code || e.message) + ').'); }
  }
  function lerCampos() {
    if (somenteLer || !$('rtData')) return;
    R.data = $('rtData').value; R.saida = $('rtSaida').value || '08:00'; R.voltar = $('rtVoltar').checked;
    const dur = Number($('rtDur').value) || 30;
    if (dur !== R.durVisita) { R.paradas.forEach(p => { if (!p.fixo && (!p.dur || p.dur === R.durVisita)) p.dur = dur; }); R.durVisita = dur; }
  }
  function voltar(forcar) {
    if (sujo && !forcar && !somenteLer) {
      const b = document.querySelector('#rtArea [data-a=voltar]');
      if (b && b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = '‹ Sair sem salvar?'; setTimeout(() => { if (b.isConnected) { b.dataset.conf = ''; b.textContent = '‹ Meus roteiros'; } }, 5000); return; }
    }
    tela = 'lista'; R = null; sujo = false; if (mapa) { mapa.remove(); mapa = null; } desenhar();
  }


  /* ---------- Fase 2: modo do dia (na rua) ---------- */
  const COM = { dono: 'Dono', gerente: 'Gerente', func: 'Funcionário', naoestava: 'Não estava', fechado: 'Fechado' };
  const RES = { interessado: 'Interessado', proposta: 'Pediu proposta', demo: 'Agendar demonstração', voltar: 'Voltar em…', sem: 'Sem interesse' };
  const MOTIVOS = ['Preço', 'Escolheu concorrente', 'Sem interesse no momento', 'Sem retorno', 'Fora do perfil', 'Outro'];
  const PULOS = ['Fechado', 'Sem tempo', 'Mudança de plano', 'Outro'];
  const falou = com => ['dono', 'gerente', 'func'].includes(com);
  const feita = p => !!(p.visita && p.visita.saiu) || !!p.pulada;
  const horaDe = iso => { const d = new Date(iso); return isNaN(d) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const fmtDC = iso => { const [, m, d] = String(iso || '').split('-'); return d ? `${d}/${m}` : ''; };
  const daqui = n => { const d = new Date(Date.now() + n * 864e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  // Grava sem travar a tela: com o cache do Firestore a gravação vale na hora no aparelho e sobe quando houver sinal
  function gravar(pr, oque) {
    pr.catch(e => msg(`Não consegui gravar ${oque} (${e.code || e.message}).` + (e.code === 'permission-denied' ? ' Confira as regras do banco.' : '')));
    return Promise.race([pr.then(() => true), new Promise(r => setTimeout(() => r(false), 2500))]);
  }
  const limpaParada = p => JSON.parse(JSON.stringify(p));
  function salvarDia(extra) {
    const d = { paradas: R.paradas.map(limpaParada), status: R.status || 'andamento', alterado: F.serverTimestamp(), ...(extra || {}) };
    return gravar(F.updateDoc(F.doc(db, 'roteiros', R.id), d), 'o roteiro').then(ok => { if (!ok && navigator.onLine === false) msg('Sem sinal: a visita ficou guardada no aparelho e sobe quando a conexão voltar.'); return ok; });
  }
  function iniciarDia(id) {
    if (id) { const r = lista.find(x => x.id === id); if (!r) return; abrir(id); }
    if (!R || !R.id) return;
    if (mapa) { mapa.remove(); mapa = null; }
    tela = 'dia'; pulando = false;
    const i = R.paradas.findIndex(p => !feita(p));
    atual = i < 0 ? R.paradas.length : i;
    etapaDia = i < 0 ? 'fim' : R.paradas[i].visita?.chegou ? 'resultado' : 'parada';
    V = etapaDia === 'resultado' ? { com: '', res: '', voltarEm: daqui(7), motivo: '', obs: '' } : null;
    if (R.status !== 'andamento' && R.status !== 'concluido') { R.status = 'andamento'; salvarDia({ iniciado: F.serverTimestamp() }); }
    desenhar(); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function ultimoContato(p) {
    const s = sits.get(p.cnpj), l = leads.find(x => x.id === (p.leadId || s?.leadId));
    const n = (l?.notas || []).slice(-1)[0];
    if (!n) return '';
    const d = new Date(n.em);
    return `Último contato${isNaN(d) ? '' : ' em ' + d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}: ${n.texto}`;
  }
  function crmTexto(p, v) {
    if (!falou(v.com)) return (p.leadId || sits.get(p.cnpj)?.leadId) ? 'Vai para o histórico do lead como visita sem conversa.' : 'Fica só no roteiro (sem conversa, não cria lead).';
    const tem = !!(p.leadId || sits.get(p.cnpj)?.leadId);
    const et = v.res === 'proposta' ? ', etapa Qualificado' : v.res === 'sem' ? ', etapa Perdido' : '';
    const pr = v.res === 'voltar' && v.voltarEm ? `, próximo contato em ${fmtDC(v.voltarEm)}` : '';
    return (tem ? 'Vai para o histórico do lead' : 'Cria o lead com os dados da ANP') + et + pr + (v.res === 'demo' ? '. Depois abre a Agenda para marcar a demonstração.' : '.');
  }
  function desenharDia() {
    const area = $('rtArea'); if (!area) return;
    $('rtUsuario').hidden = true; $('rtNovo').hidden = true;
    $('rtSub').textContent = `Roteiro de ${diaTxt(R.data)}`;
    const ag = agenda(), n = R.paradas.length, feitas = R.paradas.filter(feita).length;
    let card = '';
    if (etapaDia === 'fim') card = cardFim();
    else {
      const p = R.paradas[atual], a = ag.paradas[atual] || {}, s = sits.get(p.cnpj), sit = s ? s.sit : 'nunca', uc = ultimoContato(p);
      const topo = `<div class="rtdtopo"><span class="rtdlbl">${etapaDia === 'resultado' ? 'VISITA' : 'PRÓXIMA'} · PARADA ${atual + 1}</span>${p.fixo ? `<span class="rtdhora fixo">${esc(p.fixo)} · horário fixo</span>` : a.chega != null ? `<span class="rtdhora">prevista ${deMin(a.chega)}</span>` : ''}</div>
        <div><h3 class="rtdnome">${esc(p.nome)}</h3><small class="rtdsub">${esc([p.bandeira, p.cidade && p.cidade + (p.uf ? ' - ' + p.uf : '')].filter(Boolean).join(' · '))}</small></div>
        <span class="rtchips"><span class="s-${sit}">${esc(s ? s.etapa : SIT.nunca)}</span>${p.porte ? `<span>${esc(p.porte)}</span>` : ''}</span>
        ${uc ? `<p class="rtdult">${esc(uc)}</p>` : ''}`;
      if (etapaDia === 'parada') card = `<section class="fincard rtdcard">${topo}
        <div class="rtdbtns"><a class="ghost" href="${gmaps(p)}" target="_blank" rel="noopener">${ic('nav')}Navegar</a><a class="ghost" href="https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes" target="_blank" rel="noopener">Waze</a>
          <button type="button" class="primary rtcheguei" data-a="cheguei">Cheguei</button></div>
        ${pulando ? `<div class="rtpulo"><small>Por que pular?</small><div class="rtpills">${PULOS.map(m => `<button type="button" data-pulo="${esc(m)}">${esc(m)}</button>`).join('')}</div><button type="button" class="linkbtn" data-a="naopular">Cancelar</button></div>`
          : `<button type="button" class="linkbtn rtpular" data-a="pular">Pular esta parada</button>`}</section>`;
      else {
        const v = V, vis = p.visita || {};
        const pills = (grupo, obj, val) => `<div class="rtpills" role="group">${Object.entries(obj).map(([k, t]) => `<button type="button" data-${grupo}="${k}" aria-pressed="${val === k}">${t}</button>`).join('')}</div>`;
        const ultima = R.paradas.every((x, j) => j === atual || feita(x));
        card = `<section class="fincard rtdcard">${topo}
          <p class="rtdok">${ic('relogio')}Chegou às ${esc(horaDe(vis.chegou))}${vis.pino ? ' · local do posto confirmado' : p.semLocal && vis.lat != null ? '' : vis.dist != null ? (vis.dist > 300 ? ` · a ${vis.dist >= 1000 ? km1(vis.dist / 1000) + ' km' : vis.dist + ' m'} do ponto da ANP` : ' · GPS confere com o posto') : ' · sem GPS'}</p>
          ${vis.lat != null && !vis.pino && dig(p.cnpj).length === 14 && (p.semLocal || vis.dist > 300) ? `<div class="rtpino"><span>${p.semLocal ? 'Este posto não tem localização na ANP.' : 'O pino do mapa está longe de você.'} Está no posto agora?</span><button type="button" class="ghost" data-a="pino">${ic('mira')}Usar minha posição para este posto</button></div>` : ''}
          <fieldset class="rtdfs"><legend>1 · Com quem falou?</legend>${pills('com', COM, v.com)}</fieldset>
          ${falou(v.com) ? `<fieldset class="rtdfs"><legend>2 · Como foi?</legend>${pills('res', RES, v.res)}
            ${v.res === 'voltar' ? `<label class="rtdcampo">Voltar em<input type="date" id="rtVoltarEm" value="${esc(v.voltarEm)}" min="${daqui(1)}"></label>` : ''}
            ${v.res === 'sem' ? `<label class="rtdcampo">Motivo<select id="rtMotivo"><option value="">Escolha…</option>${MOTIVOS.map(m => `<option${m === v.motivo ? ' selected' : ''}>${m}</option>`).join('')}</select></label>` : ''}</fieldset>` : ''}
          <label class="rtdcampo">${falou(v.com) ? '3 · ' : ''}Observação<textarea id="rtObs" rows="2" maxlength="1000" placeholder="O que conversaram, próximos passos…">${esc(v.obs)}</textarea></label>
          <p class="rtdcrm">${esc(v.com ? crmTexto(p, v) : 'Escolha com quem falou.')}</p>
          <button type="button" class="primary rtcheguei" data-a="registrar">${ultima ? 'Salvar e finalizar' : 'Salvar e ir para a próxima'}</button></section>`;
      }
    }
    const linhas = R.paradas.map((p, i) => {
      const v = p.visita, st = p.pulada ? 'pulada' : v?.saiu ? 'feita' : i === atual && etapaDia !== 'fim' ? 'agora' : 'pend';
      const sub = p.pulada ? `Pulada · ${p.pulada.motivo}` : v?.saiu ? [COM[v.com], falou(v.com) && RES[v.res] ? RES[v.res].replace('…', ' ' + fmtDC(v.voltarEm)) : ''].filter(Boolean).join(' · ') : st === 'agora' ? (etapaDia === 'resultado' ? 'No posto agora' : 'Próxima') : (ag.paradas[i] ? 'prevista ' + deMin(ag.paradas[i].chega) : '');
      return `<li class="rtdl ${st}"><span class="rtnum">${st === 'feita' ? '✓' : i + 1}</span><span class="rttxt"><b>${esc(p.nome)}</b><small>${esc(sub)}</small></span>${st === 'pend' || st === 'pulada' ? `<button type="button" class="linkbtn" data-ir="${i}">Ir agora</button>` : ''}</li>`;
    }).join('');
    area.innerHTML = `<div class="rtbarra"><button type="button" class="linkbtn" data-a="sairdia">‹ Ver o roteiro</button><span class="rtdprog"><b>${feitas} de ${n}</b> feitas</span></div>
      <div class="rtdia"><div class="rtdbar" aria-hidden="true"><i style="width:${n ? Math.round(feitas / n * 100) : 0}%"></i></div>${card}
        <section class="fincard"><h3>Paradas<small>${n}</small></h3><ol class="rtdlista">${linhas}</ol></section></div>`;
  }
  function cardFim() {
    const ps = R.paradas, vis = ps.filter(p => p.visita?.saiu), conv = vis.filter(p => falou(p.visita.com));
    const c = k => conv.filter(p => p.visita.res === k).length, novos = vis.filter(p => p.visita.leadNovo).length;
    const podeKm = R.km > 0 && R.data <= hoje() && window.sgDespNovaKm, pul = ps.filter(p => p.pulada).length;
    return `<section class="fincard rtdcard rtfim"><h3>${R.status === 'concluido' ? 'Roteiro concluído' : 'Todas as paradas feitas'}</h3>
      <div class="rtresumo"><div><b>${vis.length}</b><small>visitas</small></div><div><b>${conv.length}</b><small>conversas</small></div><div><b>${novos}</b><small>leads novos</small></div><div><b>${km1(R.km)} km</b><small>no roteiro</small></div></div>
      <ul class="rtfimlista">${c('proposta') ? `<li>${c('proposta')} ${c('proposta') === 1 ? 'pediu' : 'pediram'} proposta</li>` : ''}${c('demo') ? `<li>${c('demo')} para agendar demonstração</li>` : ''}${c('voltar') ? `<li>${c('voltar')} para voltar depois</li>` : ''}${c('sem') ? `<li>${c('sem')} sem interesse</li>` : ''}${pul ? `<li>${pul} ${pul === 1 ? 'parada pulada' : 'paradas puladas'}</li>` : ''}</ul>
      <div class="rtdbtns">${podeKm ? (R.kmLancado ? '<span class="s-cliente">Km já lançado em Despesas</span>' : `<button type="button" class="ghost" data-a="lancarkm">${ic('nav')}Lançar ${km1(R.km)} km em Despesas</button>`) : ''}
        ${R.status === 'concluido' ? '' : '<button type="button" class="primary" data-a="concluir">Concluir roteiro</button>'}</div></section>`;
  }
  function cheguei(btn) {
    const p = R.paradas[atual]; btn.disabled = true; btn.textContent = 'Pegando a localização…';
    const marcar = pos => {
      p.visita = { chegou: new Date().toISOString(), ...(pos ? { lat: Math.round(pos.coords.latitude * 1e5) / 1e5, lng: Math.round(pos.coords.longitude * 1e5) / 1e5, dist: Math.round(linhaReta({ lat: pos.coords.latitude, lng: pos.coords.longitude }, p) * 1000) } : {}) };
      delete p.pulada;
      etapaDia = 'resultado'; V = { com: '', res: '', voltarEm: daqui(7), motivo: '', obs: '' };
      salvarDia(); desenhar();
    };
    if (!navigator.geolocation) { marcar(null); return; }
    navigator.geolocation.getCurrentPosition(marcar, () => { msg('Sem localização: a chegada foi registrada sem GPS.'); marcar(null); }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  }
  function corrigirPino() {
    const p = R.paradas[atual], v = p.visita; if (!v || v.lat == null) return;
    const antes = p.semLocal ? null : { lat: p.lat, lng: p.lng };
    gravar(F.setDoc(F.doc(db, 'anpCoords', dig(p.cnpj)), { lat: v.lat, lng: v.lng, uf: p.uf || '', uid: perfil.uid, nome: perfil.nome || '', em: F.serverTimestamp(), antes, roteiro: R.id }), 'o local do posto');
    p.lat = v.lat; p.lng = v.lng; v.pino = true; v.dist = 0; delete p.semLocal;
    const q = postos.find(x => x.cnpj === p.cnpj); if (q) { q.lat = v.lat; q.lng = v.lng; q.conf = true; }
    salvarDia(); msg('Local do posto corrigido. O mapa passa a usar a sua posição para ele.'); desenhar();
  }
  function proxima() {
    const depois = R.paradas.findIndex((p, j) => j > atual && !feita(p)), antes = R.paradas.findIndex(p => !feita(p));
    const i = depois >= 0 ? depois : antes;
    pulando = false;
    if (i < 0) { etapaDia = 'fim'; atual = R.paradas.length; } else { atual = i; etapaDia = R.paradas[i].visita?.chegou ? 'resultado' : 'parada'; V = etapaDia === 'resultado' ? { com: '', res: '', voltarEm: daqui(7), motivo: '', obs: '' } : null; }
    desenhar(); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function lerV() { if (!V) return; const o = $('rtObs'); if (o) V.obs = o.value; const ve = $('rtVoltarEm'); if (ve) V.voltarEm = ve.value; const mo = $('rtMotivo'); if (mo) V.motivo = mo.value; }
  async function registrar(btn) {
    lerV();
    const p = R.paradas[atual], v = V;
    if (!v.com) { msg('Escolha com quem falou.'); return; }
    if (falou(v.com) && !v.res) { msg('Escolha como foi a visita.'); return; }
    if (v.res === 'voltar' && !v.voltarEm) { msg('Escolha o dia para voltar.'); return; }
    btn.disabled = true;
    let leadId = '', novo = false;
    try { ({ leadId, novo } = await registrarCrm(p, v)); } catch (e) { msg('A visita ficou no roteiro, mas não consegui gravar no CRM (' + (e.code || e.message) + ').'); }
    Object.assign(p.visita, { saiu: new Date().toISOString(), com: v.com, res: falou(v.com) ? v.res : '', voltarEm: v.res === 'voltar' ? v.voltarEm : '', motivo: v.res === 'sem' ? v.motivo : '', obs: v.obs.trim().slice(0, 1000), leadId, leadNovo: novo });
    if (leadId && !p.leadId) p.leadId = leadId;
    salvarDia();
    msg(novo ? 'Visita salva. Lead criado no CRM.' : leadId ? 'Visita salva no histórico do lead.' : 'Visita salva no roteiro.');
    if (v.res === 'demo' && leadId && window.agendaNova) setTimeout(() => window.agendaNova(leadId), 700);
    proxima();
  }
  // CRM: anotação "Visita" no lead (ou lead novo com os dados da ANP quando falou com alguém num posto sem lead)
  async function registrarCrm(p, v) {
    const s = sits.get(p.cnpj), leadId = p.leadId || s?.leadId || '', lead = leads.find(l => l.id === leadId);
    const conversa = falou(v.com);
    if (!lead && !conversa) return { leadId: '', novo: false };
    const det = conversa ? `. ${v.res === 'voltar' ? 'Voltar em ' + fmtDC(v.voltarEm) : RES[v.res]}${v.res === 'sem' && v.motivo ? ' (' + v.motivo + ')' : ''}` : '';
    const nota = { tipo: 'Visita', texto: `Visita presencial (roteiro de ${fmtDC(R.data)}): ${conversa ? 'falou com ' + COM[v.com].toLowerCase() : COM[v.com].toLowerCase()}${det}${v.obs.trim() ? '. ' + v.obs.trim() : ''}`.slice(0, 1000), ...(conversa && v.com !== 'func' ? { contato: COM[v.com] } : {}), em: new Date().toISOString(), por: perfil.nome || perfil.email || '' };
    const mud = {};
    if (conversa && v.res === 'proposta' && (!lead || ['lead', ''].includes(lead.etapa || 'lead'))) mud.etapa = 'qualificado';
    if (conversa && v.res === 'sem') { mud.etapa = 'perdido'; mud.motivo = v.motivo || 'Sem interesse no momento'; }
    if (conversa && v.res === 'voltar' && v.voltarEm) mud.prox = v.voltarEm;
    if (lead) {
      gravar(F.updateDoc(F.doc(db, 'crm', lead.id), { notas: F.arrayUnion(nota), ...mud, alterado: F.serverTimestamp(), alteradoPor: perfil.nome || perfil.email || '' }), 'no CRM');
      return { leadId: lead.id, novo: false };
    }
    let anp = null; try { const a = p.cnpj && window.anpPosto ? await window.anpPosto(p.cnpj) : null; anp = a && window.anpResumo ? window.anpResumo(a) : null; } catch (e) { /* sem ANP */ }
    const ref = F.doc(F.collection(db, 'crm'));
    const d = { tipo: 'lead', empresa: (anp && anp.razao) || p.nome, cnpj: p.cnpj || '', cidade: p.cidade ? p.cidade + (p.uf ? ' - ' + p.uf : '') : '', origem: 'Roteiro', etapa: mud.etapa || 'lead', motivo: mud.motivo || '', prox: mud.prox || '',
      contato: '', fone: '', email: '', contatos: [], obs: '', ...(anp ? { anp } : {}), notas: [nota], owner: perfil.uid, vendedor: perfil.nome || perfil.email || '', criado: F.serverTimestamp(), criadoPor: 'Roteiro' };
    gravar(F.setDoc(ref, d), 'o lead no CRM');
    return { leadId: ref.id, novo: true };
  }
  function pular(motivo) {
    const p = R.paradas[atual];
    p.pulada = { motivo, em: new Date().toISOString() }; delete p.visita;
    salvarDia(); msg('Parada pulada.'); proxima();
  }
  function irPara(i) {
    const p = R.paradas[i]; if (!p) return;
    delete p.pulada; if (p.visita && !p.visita.saiu) { /* continua a visita aberta */ } else delete p.visita;
    atual = i; etapaDia = p.visita?.chegou ? 'resultado' : 'parada'; V = etapaDia === 'resultado' ? { com: '', res: '', voltarEm: daqui(7), motivo: '', obs: '' } : null; pulando = false;
    salvarDia(); desenhar(); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function lancarKm() {
    const ini = R.partida.txt && R.partida.txt !== 'Minha localização' ? R.partida.txt : (R.paradas[0]?.cidade || '');
    const cids = [...new Set(R.paradas.map(p => p.cidade ? p.cidade + (p.uf ? ' - ' + p.uf : '') : '').filter(Boolean))];
    window.sgDespNovaKm({ km: R.km, data: R.data, origem: ini, destino: cids.join(', ').slice(0, 120), obs: `Roteiro de ${fmtDC(R.data)}: ${R.paradas.length} paradas` }, () => { R.kmLancado = true; salvarDia({ kmLancado: true }); if (tela === 'dia') desenhar(); });
  }
  function concluir() { R.status = 'concluido'; salvarDia({ status: 'concluido', concluido: F.serverTimestamp() }); msg('Roteiro concluído.'); desenhar(); }

  function desenhar() { if (!perfil || !$('rtArea')) return; document.body.classList.toggle('rt-aberto', !!R && tela !== 'lista'); if (tela === 'dia' && R) desenharDia(); else if (tela === 'editor' && R) desenharEditor(); else desenharLista(); }

  /* ---------- Eventos ---------- */
  function ligar() {
    ligado = true;
    $('rtNovo').addEventListener('click', () => novo());
    $('rtUsuario').addEventListener('change', e => { fUser = e.target.value; desenharLista(); });
    const area = $('rtArea');
    area.addEventListener('click', e => {
      const ab = e.target.closest('[data-abrir]'); if (ab) { abrir(ab.dataset.abrir); return; }
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.dia) { iniciarDia(b.dataset.dia); return; }
      if (tela === 'dia') {
        const a = b.dataset.a;
        if (a === 'cheguei') cheguei(b);
        else if (a === 'registrar') registrar(b);
        else if (a === 'pular') { pulando = true; desenhar(); }
        else if (a === 'naopular') { pulando = false; desenhar(); }
        else if (b.dataset.pulo) pular(b.dataset.pulo);
        else if (b.dataset.ir) irPara(+b.dataset.ir);
        else if (b.dataset.com) { lerV(); V.com = b.dataset.com; if (!falou(V.com)) V.res = ''; desenhar(); }
        else if (b.dataset.res) { lerV(); V.res = b.dataset.res; desenhar(); }
        else if (a === 'lancarkm') lancarKm();
        else if (a === 'pino') { lerV(); corrigirPino(); }
        else if (a === 'concluir') concluir();
        else if (a === 'sairdia') { tela = 'editor'; desenhar(); calcular(false); }
        return;
      }
      if (b.dataset.a === 'iniciar') { iniciarDia(); return; }
      if (b.dataset.a === 'novo') novo();
      else if (b.dataset.a === 'voltar') voltar();
      else if (b.dataset.a === 'salvar') salvar(b);
      else if (b.dataset.a === 'excluir') excluir(b);
      else if (b.dataset.a === 'otimizar') { lerCampos(); otimizar(b); }
      else if (b.dataset.a === 'gps') usarGps(b);
      else if (b.dataset.sobe) { const i = +b.dataset.sobe; [R.paradas[i - 1], R.paradas[i]] = [R.paradas[i], R.paradas[i - 1]]; ordemManual(); mudou(); }
      else if (b.dataset.desce) { const i = +b.dataset.desce; [R.paradas[i + 1], R.paradas[i]] = [R.paradas[i], R.paradas[i + 1]]; ordemManual(); mudou(); }
      else if (b.dataset.tira) { R.paradas.splice(+b.dataset.tira, 1); mudou(); }
      else if (b.dataset.lead) window.crmAbrirLead(b.dataset.lead);
      else if (b.dataset.novolead) window.crmLeadDoPosto(b.dataset.novolead);
      else if (b.dataset.demo) incluirDemo(b.dataset.dlead, b.dataset.demo, b);
      else if (b.dataset.a === 'sugerir') { lerCampos(); sugerir(b); }
      else if (b.dataset.a === 'dividir') { lerCampos(); dividir(b); }
      else if (b.dataset.a === 'fecharsug') { sug = null; desenharSug(); pintarSug(); }
      else if (b.dataset.sug) addSug(+b.dataset.sug);
      else if (b.dataset.semc) addSemCoord(b.dataset.semc, b);
      else if (b.dataset.aver) verNoMapa(b.dataset.aver);
      else if (b.dataset.pop2) alternar(b.dataset.pop2);
      else if (b.dataset.a === 'anpmais') { anpLim += 40; desenharAnp(); }
      else if (b.dataset.sugver) { const x = sug?.[+b.dataset.sugver]; if (x && mapa) { mapa.setView([x.p.lat, x.p.lng], Math.max(mapa.getZoom(), 14)); camadaSug?.eachLayer(m => { const ll = m.getLatLng(); if (ll.lat === x.p.lat && ll.lng === x.p.lng) m.openPopup(); }); if (innerWidth < 720) $('rtMapa')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }
    });
    area.addEventListener('change', e => {
      const id = e.target.id;
      if (id === 'rtUf') { fil.cid = ''; fil.band = ''; carregarUf(e.target.value); }
      else if (id === 'rtCid') { fil.cid = e.target.value; pintarPostos(true); }
      else if (id === 'rtAUf') { fil.cid = ''; fil.band = ''; anpLim = 40; const u = $('rtUf'); if (u) u.value = e.target.value; carregarUf(e.target.value); }
      else if (id === 'rtACid') { fil.cid = e.target.value; anpLim = 40; const ci = $('rtCid'); if (ci) ci.value = fil.cid; pintarPostos(true); desenharAnp(); }
      else if (id === 'rtABand') { fil.band = e.target.value; anpLim = 40; const ba = $('rtBand'); if (ba) ba.value = fil.band; pintarPostos(true); desenharAnp(); }
      else if (id === 'rtAOrd') { anpOrd = e.target.value; anpLim = 40; desenharAnp(); }
      else if (id === 'rtBand') { fil.band = e.target.value; pintarPostos(true); }
      else if (id === 'rtPorte') { fil.porte = e.target.value; pintarPostos(true); }
      else if (id === 'rtSit') { fil.sit = e.target.value; pintarPostos(true); }
      else if (id === 'rtArgo' || id === 'rtAArgo') { fil.argo = e.target.value; anpLim = 40; ['rtArgo', 'rtAArgo'].forEach(x => { const el = $(x); if (el) el.value = fil.argo; }); pintarPostos(true); desenharAnp(); }
      else if (id === 'rtPartida') localizarPartida();
      else if (id === 'rtDono') { R.owner = e.target.value; R.vendedor = R.owner === perfil.uid ? (perfil.nome || '') : nomeDe(R.owner); sujo = true; $('rtSub').textContent = R.owner !== perfil.uid ? `Montando o roteiro de ${R.vendedor}. Ele vê o roteiro no celular dele.` : 'Escolha os postos no mapa e toque em Adicionar. O app calcula os horários.'; }
      else if (id === 'rtData') { lerCampos(); sujo = true; desenharDemos(); }
      else if (['rtSaida', 'rtDur', 'rtVoltar'].includes(id)) { lerCampos(); sujo = true; if (id === 'rtVoltar') { rotaInfo = null; calcular(false); autoOrdenar(); } else desenharParadas(); }
      else if (id === 'rtAuto') { R.autoOrdem = e.target.checked; sujo = true; if (R.autoOrdem) autoOrdenar(); }
    });
    let tq = null;
    area.addEventListener('input', e => {
      if (e.target.id === 'rtQ') { clearTimeout(tq); tq = setTimeout(() => { fil.q = e.target.value; pintarPostos(!!fil.q.trim()); }, 300); }
      if (e.target.id === 'rtCid' && postos.some(p => p.cidade === e.target.value)) { fil.cid = e.target.value; pintarPostos(true); }
    });
    // O mapa precisa recalcular o tamanho quando a tela aparece
    new MutationObserver(() => { if (!$('viewRot').hidden && mapa) setTimeout(() => mapa.invalidateSize(), 50); }).observe($('viewRot'), { attributes: true, attributeFilter: ['hidden'] });
  }
})();
