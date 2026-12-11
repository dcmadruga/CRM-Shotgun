// Administração › Manutenção do app › aba Quem está online (só ADM).
// Lê presenca/{uid_aparelho} (gravada pelo log.js: tela, app na frente ou não, início da sessão, gravações de hoje, versão) com escuta
// ao vivo só enquanto a aba está aberta. Mais usuarios (nomes, quem está ativo) e versoes (último acesso de quem ainda não tem presença).
//   Online agora: app na frente, com sinal nos últimos 5 min. Em 2º plano: app aberto mas escondido, sinal na última hora.
//   Ausentes: pessoas ativas sem acesso há 7 dias ou mais.
// Prévia sem Firebase: window.sgOnlineDemo({ presenca, usuarios, versoes, publicada, agora, fotos }).
(function () {
  const $ = id => document.getElementById(id);
  if (!$('logPainelOn')) return;
  let F = null, db = null, admin = false, demo = false;
  let pres = [], usuarios = {}, ultVer = {}, pubNum = 0, carregado = false, parar = null, tick = null, agoraFixo = null;
  const fotos = {};
  const filtro = { sit: '', busca: '' };
  const ONLINE = 5 * 60e3, FUNDO = 60 * 60e3, AUSENTE = 7;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const dt = ts => ts && ts.toDate ? ts.toDate() : ts instanceof Date ? ts : typeof ts === 'number' || typeof ts === 'string' ? new Date(ts) : null;
  const agora = () => agoraFixo || new Date();
  const hora = d => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const ativoU = u => u && u.ativo !== false && !u.excluido && !u.desativado && !u.pendente;
  const dur = ms => { const m = Math.max(0, Math.round(ms / 60e3)); if (m < 1) return 'menos de 1 min'; if (m < 60) return m + ' min'; const h = Math.floor(m / 60); return h + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''); };
  const diasEntre = (a, b) => { const x = new Date(a); x.setHours(0, 0, 0, 0); const y = new Date(b); y.setHours(0, 0, 0, 0); return Math.round((y - x) / 864e5); };
  function quandoTxt(d) {
    if (!d) return 'Nunca registrado';
    const ms = agora() - d, dias = diasEntre(d, agora());
    if (ms < 60e3) return 'agora há pouco';
    if (dias === 0) return ms < 3600e3 ? 'há ' + dur(ms) : 'hoje ' + hora(d);
    if (dias === 1) return 'ontem ' + hora(d);
    return 'há ' + dias + ' dias';
  }
  const iniciais = n => String(n || '?').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('') || '?';
  const msg = (t, erro) => { const el = $('onMsg'); el.textContent = t || ''; el.classList.toggle('erro', !!erro); };

  /* ---------- Situação de cada aparelho e de cada pessoa ---------- */
  function sitAparelho(p) {
    const em = dt(p.em); if (!em) return 'off';
    const ms = agora() - em;
    if (p.saiu) return 'off';
    if (p.visivel && ms < ONLINE) return 'on';
    if (!p.visivel && ms < FUNDO) return 'fundo';
    return 'off';
  }
  const PESO = { on: 0, fundo: 1, hoje: 2, off: 3, ausente: 4, nunca: 5 };
  function pessoas() {
    const m = new Map();
    const hoje = agora().toDateString();
    pres.forEach(p => {
      if (!p.uid) return;
      const x = m.get(p.uid) || { uid: p.uid, nome: p.nome, aparelhos: [], acoes: 0, ult: null };
      const s = sitAparelho(p), em = dt(p.em);
      x.aparelhos.push({ ...p, sit: s, emD: em });
      if (em && (!x.ult || em > x.ult)) x.ult = em;
      if (em && em.toDateString() === hoje) x.acoes += Number(p.acoes) || 0;
      m.set(p.uid, x);
    });
    Object.entries(usuarios).forEach(([uid, u]) => { if (ativoU(u) && !m.has(uid)) m.set(uid, { uid, nome: u.nome || u.email, aparelhos: [], acoes: 0, ult: null }); });
    return [...m.values()].map(x => {
      const u = usuarios[x.uid];
      if (u) { x.nome = u.nome || u.email || x.nome; x.email = u.email || ''; }
      const v = ultVer[x.uid]; if (v && (!x.ult || v > x.ult)) x.ult = v;
      x.aparelhos.sort((a, b) => PESO[a.sit] - PESO[b.sit] || (b.emD || 0) - (a.emD || 0));
      const melhor = x.aparelhos[0];
      x.sit = melhor && melhor.sit !== 'off' ? melhor.sit : !x.ult ? 'nunca' : x.ult.toDateString() === hoje ? 'hoje' : diasEntre(x.ult, agora()) >= AUSENTE ? 'ausente' : 'off';
      x.ativo = !u || ativoU(u);
      return x;
    }).filter(x => x.ativo || x.sit === 'on' || x.sit === 'fundo');
  }
  const ROT = { on: 'Online agora', fundo: 'Em 2º plano', hoje: 'Entrou hoje', off: 'Fora', ausente: 'Ausente', nunca: 'Sem registro' };

  /* ---------- Tela ---------- */
  function foto(x, cls) {
    const f = fotos[x.uid];
    return f ? `<img class="${cls}" src="${esc(f)}" alt="">` : `<span class="${cls} oniniciais" aria-hidden="true">${esc(iniciais(x.nome))}</span>`;
  }
  function pedirFotos(lista) {
    if (demo || !F || !window.sgFotoVendedor) return;
    lista.forEach(x => { if (x.uid in fotos) return; fotos[x.uid] = ''; window.sgFotoVendedor(F, db, x.uid).then(f => { if (f) { fotos[x.uid] = f; desenhar(); } }).catch(() => {}); });
  }
  function cartao(x) {
    const d = x.aparelhos.filter(a => a.sit === 'on' || a.sit === 'fundo');
    const a = d[0];
    const velha = a && pubNum && window.sgVersaoNum && window.sgVersaoNum(a.versao) < pubNum;
    return `<article class="oncard ${x.sit}">
      <div class="oncab">${foto(x, 'onfoto')}<span class="onponto ${x.sit}" aria-hidden="true"></span>
        <div class="onnome"><b>${esc(x.nome)}</b><small>${x.sit === 'on' ? 'Online' : 'Em 2º plano'} · sessão de ${esc(dur(agora() - (dt(a.inicio) || agora())))}</small></div></div>
      <dl class="ondl">
        <dt>Tela</dt><dd>${esc(a.tela || 'Início')}</dd>
        <dt>Aparelho</dt><dd>${esc(d.map(z => z.aparelho).join(' + '))}</dd>
        <dt>Versão</dt><dd>${esc(a.versao || '—')}${velha ? ' <em class="logpill ver-velha">desatualizada</em>' : ''}</dd>
        <dt>Hoje</dt><dd>${x.acoes ? x.acoes + (x.acoes === 1 ? ' gravação' : ' gravações') : 'nenhuma gravação ainda'}</dd>
      </dl></article>`;
  }
  function desenhar() {
    if (!carregado) { ['onResumo', 'onAgora', 'onChips', 'onLista'].forEach(id => { $(id).innerHTML = ''; }); $('onCount').textContent = ''; return; }
    const todas = pessoas();
    const n = s => todas.filter(x => x.sit === s).length;
    const hojeN = todas.filter(x => x.ult && x.ult.toDateString() === agora().toDateString()).length;
    const acoes = todas.reduce((t, x) => t + x.acoes, 0);
    const badge = $('onBadge'); badge.hidden = !n('on'); badge.textContent = String(n('on'));
    $('onResumo').innerHTML = [
      ['onk', 'Online agora', n('on'), 'com o app na frente'],
      ['fundok', 'Em 2º plano', n('fundo'), 'app aberto, escondido'],
      ['', 'Entraram hoje', hojeN, `de ${todas.length} pessoas`],
      ['', 'Gravações hoje', acoes, 'propostas, leads, TASK…'],
      ['vmin', 'Ausentes', n('ausente') + n('nunca'), `sem entrar há ${AUSENTE}+ dias`]
    ].map(([c, t, v, s]) => `<div class="logkpi ${c}"><small>${t}</small><b>${v}</b><span>${s}</span></div>`).join('');
    const agoraL = todas.filter(x => x.sit === 'on' || x.sit === 'fundo').sort((a, b) => PESO[a.sit] - PESO[b.sit] || norm(a.nome).localeCompare(norm(b.nome)));
    pedirFotos(agoraL);
    $('onAgora').innerHTML = agoraL.length ? agoraL.map(cartao).join('') : '<p class="hint logvazio">Ninguém com o app aberto agora.</p>';
    const chips = [['', 'Todos', todas.length], ['on', 'Online', n('on')], ['fundo', '2º plano', n('fundo')], ['hoje', 'Entraram hoje', n('hoje')], ['off', 'Fora', n('off')], ['ausente', 'Ausentes', n('ausente') + n('nunca')]];
    $('onChips').innerHTML = chips.map(([k, t, c]) => `<button type="button" class="logchip${filtro.sit === k ? ' on' : ''}" data-s="${k}" aria-pressed="${filtro.sit === k}">${t}<span>${c}</span></button>`).join('');
    const lista = todas.filter(x => !filtro.sit || x.sit === filtro.sit || (filtro.sit === 'ausente' && x.sit === 'nunca'))
      .filter(x => !filtro.busca || norm([x.nome, x.email, ...x.aparelhos.map(a => a.aparelho + ' ' + a.tela)].join(' ')).includes(filtro.busca))
      .sort((a, b) => PESO[a.sit] - PESO[b.sit] || (b.ult || 0) - (a.ult || 0) || norm(a.nome).localeCompare(norm(b.nome)));
    $('onCount').textContent = lista.length + (lista.length === 1 ? ' pessoa' : ' pessoas');
    $('onLista').innerHTML = lista.length ? lista.map(x => {
      const a = x.aparelhos[0];
      return `<div class="onrow">
        <span class="onquem">${foto(x, 'onmini')}<span class="logquem"><b>${esc(x.nome)}</b>${x.email && x.email !== x.nome ? `<small>${esc(x.email)}</small>` : ''}</span></span>
        <span class="onsit"><em class="logpill on-${x.sit}">${ROT[x.sit]}</em></span>
        <span class="onap">${a ? esc(a.aparelho) + (x.aparelhos.length > 1 ? ` <small>+${x.aparelhos.length - 1}</small>` : '') : '—'}</span>
        <span class="onac">${x.acoes ? x.acoes + ' hoje' : '—'}</span>
        <span class="loghora">${esc(quandoTxt(x.ult))}</span></div>`;
    }).join('') : '<p class="hint logvazio">Nada com esses filtros.</p>';
  }

  /* ---------- Escuta ao vivo só com a aba aberta ---------- */
  const naAba = () => !$('viewLog').hidden && !$('logPainelOn').hidden;
  async function ligar() {
    if (demo || !F || !db || !admin || parar) return;
    msg('Carregando quem está online…');
    try {
      const [sU, sV] = await Promise.all([F.getDocs(F.collection(db, 'usuarios')).catch(() => null), F.getDocs(F.collection(db, 'versoes')).catch(() => null)]);
      usuarios = {}; if (sU) sU.forEach(d => { usuarios[d.id] = d.data(); });
      ultVer = {}; if (sV) sV.forEach(d => { const x = d.data(), em = dt(x.em); if (x.uid && em && (!ultVer[x.uid] || em > ultVer[x.uid])) ultVer[x.uid] = em; });
      try { const t = await (await fetch('sw.js', { cache: 'no-store' })).text(); const l = t.match(/const VERSAO = '([^']+)'/); pubNum = l && window.sgVersaoNum ? window.sgVersaoNum(l[1]) : 0; } catch (e) { /* ok */ }
      if (!naAba()) { msg(''); return; }
      parar = F.onSnapshot(F.collection(db, 'presenca'), s => { pres = s.docs.map(d => ({ id: d.id, ...d.data() })); carregado = true; msg(''); desenhar(); },
        e => { msg('Não consegui ler quem está online (' + (e.code || 'erro') + '). As regras do Firestore podem não ter sido publicadas ainda.', true); parar = null; });
      clearInterval(tick); tick = setInterval(() => { if (!naAba()) desligar(); else desenhar(); }, 30000);
    } catch (e) { msg('Não foi possível carregar (' + (e.code || e.message || 'erro') + ').', true); }
  }
  function desligar() { if (parar) { try { parar(); } catch (e) { /* ok */ } parar = null; } clearInterval(tick); tick = null; }

  $('onBusca').addEventListener('input', e => { filtro.busca = norm(e.target.value); desenhar(); });
  $('onChips').addEventListener('click', e => { const b = e.target.closest('button[data-s]'); if (!b) return; filtro.sit = b.dataset.s; desenhar(); });
  window.addEventListener('argo-perfil', e => { ({ F, db, admin } = e.detail); demo = false; desligar(); carregado = false; pres = []; if (naAba()) ligar(); else desenhar(); });
  window.addEventListener('argo-sair', () => { desligar(); F = db = null; admin = false; carregado = false; pres = []; usuarios = {}; desenhar(); });
  $('tabLog').addEventListener('click', () => setTimeout(() => { if (naAba()) ligar(); }, 0));
  window.addEventListener('sg-log-aba', e => { if (e.detail === 'online') ligar(); else desligar(); });
  // Saiu da tela Manutenção do app (outra aba do menu): para a escuta
  document.addEventListener('click', e => { if (parar && e.target.closest('[role=tab]') && !e.target.closest('#logAbas')) setTimeout(() => { if (!naAba()) desligar(); }, 0); }, true);

  window.sgOnlineDemo = o => {
    desligar(); demo = true; agoraFixo = dt(o.agora) || null; pubNum = o.publicada && window.sgVersaoNum ? window.sgVersaoNum(o.publicada) : 0;
    pres = o.presenca || []; usuarios = o.usuarios || {}; ultVer = {}; Object.entries(o.versoes || {}).forEach(([k, v]) => { ultVer[k] = dt(v); });
    Object.assign(fotos, o.fotos || {}); carregado = true; desenhar();
  };
  desenhar();
})();
