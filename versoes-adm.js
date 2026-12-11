// Administração › Manutenção do app › aba Versões do app (só ADM).
// Mostra em qual versão cada pessoa está, por aparelho, e grava em publico/app (lido por versao-app.js em todos os aparelhos):
//   Versão mínima: minVersao, minV, minEm, minPor. Sempre a versão publicada agora (lida do sw.js), nunca acima dela.
//   Forçar atualização agora: forcarId, forcarVersao, forcarV, forcarEm, forcarPor.
// De onde vêm as versões: versoes/{uid_aparelho} (cada aparelho anota uma vez por dia, desde a 1.12.11.026) e, para quem ainda está
// numa versão antiga (que não anota), o Log de eventos dos últimos 7 dias. Pessoas ativas sem registro aparecem como "Sem registro".
// Lê só quando a aba abre ou em Recarregar. Prévia sem Firebase: window.sgVersoesDemo({ publicada, app, registros, usuarios, agora }).
(function () {
  const $ = id => document.getElementById(id);
  if (!$('logPainelVer')) return;
  let F = null, db = null, admin = false, perfil = null, demo = false;
  let pub = { txt: '', num: 0 }, app = {}, linhas = [], carregado = false, carregando = false, quando = null;
  const filtro = { sit: '', busca: '' };
  const confirmar = { a: '', t: 0 };
  const DIAS_LOG = 7, LIM_LOG = 1500;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const vNum = t => window.sgVersaoNum ? window.sgVersaoNum(t) : 0;
  const vTxt = t => window.sgVersaoTxt ? window.sgVersaoTxt(t) : '';
  const dt = ts => ts && ts.toDate ? ts.toDate() : ts instanceof Date ? ts : typeof ts === 'number' ? new Date(ts) : null;
  const hora = d => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const agora = () => quando || new Date();
  const dataHora = d => { if (!d) return '—'; const h = agora(); if (d.toDateString() === h.toDateString()) return 'hoje ' + hora(d); const o = new Date(h); o.setDate(o.getDate() - 1); if (d.toDateString() === o.toDateString()) return 'ontem ' + hora(d); return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + hora(d); };
  const msg = (id, t, erro) => { const el = $(id); el.textContent = t || ''; el.classList.toggle('erro', !!erro); };
  const SIT = { min: 'Abaixo da mínima', velha: 'Desatualizado', ok: 'Em dia', sem: 'Sem registro' };
  const ORD = { min: 0, velha: 1, sem: 2, ok: 3 };
  const ativoU = u => u && u.ativo !== false && !u.excluido && !u.desativado && !u.pendente;
  const apSemVer = a => String(a || '').replace(/ \d+$/, '');

  async function lerPublicada() {
    try { const t = await (await fetch('sw.js', { cache: 'no-store' })).text(); const l = t.match(/const VERSAO = '([^']+)'/); if (l && vNum(l[1])) return { txt: vTxt(l[1]), num: vNum(l[1]) }; } catch (e) { /* sem internet */ }
    return { txt: '', num: 0 };
  }

  /* ---------- Junta as fontes: uma linha por pessoa e aparelho ---------- */
  function montar({ registros = [], usuarios = {} }) {
    const m = new Map();
    registros.forEach(r => {
      if (!r.uid || !r.num) return;
      const k = r.uid + '|' + apSemVer(r.aparelho);
      const a = m.get(k);
      if (!a || (r.em && (!a.em || r.em > a.em))) m.set(k, { uid: r.uid, nome: r.nome || (a && a.nome) || '', aparelho: apSemVer(r.aparelho) || 'Aparelho', versao: r.versao, num: r.num, em: r.em || (a && a.em) || null, fonte: r.fonte });
    });
    const out = [...m.values()].map(l => ({ ...l, nome: (usuarios[l.uid] && (usuarios[l.uid].nome || usuarios[l.uid].email)) || l.nome || 'uid ' + l.uid.slice(0, 8) + '…', email: usuarios[l.uid] ? usuarios[l.uid].email || '' : '' }));
    const comReg = new Set(out.map(l => l.uid));
    Object.entries(usuarios).forEach(([uid, u]) => { if (ativoU(u) && !comReg.has(uid)) out.push({ uid, nome: u.nome || u.email || uid, email: u.email || '', aparelho: '', versao: '', num: 0, em: null }); });
    // Pessoas desativadas/excluídas só aparecem se usaram o app no período (já estão em out)
    return out;
  }
  const situacao = l => !l.num ? 'sem' : app.minV && l.num < app.minV ? 'min' : pub.num && l.num < pub.num ? 'velha' : 'ok';

  async function carregar() {
    if (!F || !db || !admin || carregando) return;
    carregando = true; msg('verMsg', 'Carregando as versões…'); $('verLista').innerHTML = '';
    try {
      const desde = new Date(Date.now() - DIAS_LOG * 864e5);
      const [p, sApp, sVer, sLog, sUsu] = await Promise.all([
        lerPublicada(),
        F.getDoc(F.doc(db, 'publico', 'app')).catch(() => null),
        F.getDocs(F.collection(db, 'versoes')).catch(e => { console.warn('[Shotgun] versões', e && e.code); return null; }),
        F.getDocs(F.query(F.collection(db, 'logs'), F.where('em', '>=', F.Timestamp.fromDate(desde)), F.orderBy('em', 'desc'), F.limit(LIM_LOG))).catch(() => null),
        F.getDocs(F.collection(db, 'usuarios')).catch(() => null)
      ]);
      pub = p; app = sApp && sApp.exists() ? sApp.data() : {};
      const registros = [];
      if (sVer) sVer.forEach(d => { const x = d.data(); registros.push({ uid: x.uid, nome: x.nome, aparelho: x.aparelho, versao: x.versao, num: x.versaoNum || vNum(x.versao), em: dt(x.em), fonte: 'app' }); });
      if (sLog) sLog.forEach(d => { const x = d.data(); const n = vNum(x.versao); if (n) registros.push({ uid: x.uid, nome: x.nome, aparelho: x.aparelho, versao: vTxt(x.versao), num: n, em: dt(x.quando) || dt(x.em), fonte: 'log' }); });
      const usuarios = {}; if (sUsu) sUsu.forEach(d => { usuarios[d.id] = d.data(); });
      linhas = montar({ registros, usuarios }); quando = null; carregado = true;
      msg('verMsg', sVer ? '' : 'Não consegui ler as versões gravadas pelos aparelhos (as regras do Firestore podem não ter sido publicadas ainda). Mostrando só o que veio do Log de eventos.', !sVer);
    } catch (e) { msg('verMsg', 'Não foi possível carregar (' + (e.code || e.message || 'erro') + ').', true); }
    carregando = false; desenhar();
  }

  /* ---------- Tela ---------- */
  function desenharCards() {
    const ePub = pub.txt ? `<b>${esc(pub.txt)}</b>` : 'não consegui ler';
    $('verMinTxt').innerHTML = app.minV
      ? `Exigindo a versão <b>${esc(app.minVersao)}</b>${app.minPor ? ` desde ${esc(dataHora(dt(app.minEm)))}, por ${esc(app.minPor)}` : ''}. Publicada agora: ${ePub}.`
      : `Nenhuma versão mínima exigida. Publicada agora: ${ePub}.`;
    const ex = $('verExigir'), jaExige = app.minV && app.minV >= pub.num;
    ex.disabled = !pub.num || jaExige || demo && !pub.num;
    ex.textContent = confirmar.a === 'exigir' ? `Confirmar: exigir a ${pub.txt}` : jaExige ? 'Já exige a versão publicada' : `Exigir a versão publicada${pub.txt ? ' (' + pub.txt + ')' : ''}`;
    ex.classList.toggle('verconf', confirmar.a === 'exigir');
    const ti = $('verTirar'); ti.hidden = !app.minV; ti.textContent = confirmar.a === 'tirar' ? 'Confirmar: tirar a exigência' : 'Tirar a exigência';
    ti.classList.toggle('loglimpar', confirmar.a === 'tirar');
    const fEm = dt(app.forcarEm);
    $('verForTxt').innerHTML = app.forcarId && fEm
      ? `Último pedido: ${esc(dataHora(fEm))}${app.forcarPor ? ', por ' + esc(app.forcarPor) : ''}, para a versão <b>${esc(app.forcarVersao)}</b>.`
      : 'Nenhum pedido feito ainda.';
    const fo = $('verForcar'); fo.disabled = !pub.num;
    fo.textContent = confirmar.a === 'forcar' ? `Confirmar: atualizar todos para a ${pub.txt}` : 'Forçar atualização agora';
    fo.classList.toggle('verconf', confirmar.a === 'forcar');
  }
  function visiveis() {
    return linhas.map(l => ({ ...l, sit: situacao(l) }))
      .filter(l => !filtro.busca || norm([l.nome, l.email, l.aparelho, l.versao].join(' ')).includes(filtro.busca))
      .sort((a, b) => ORD[a.sit] - ORD[b.sit] || a.num - b.num || norm(a.nome).localeCompare(norm(b.nome)) || (b.em || 0) - (a.em || 0));
  }
  function desenhar() {
    desenharCards();
    const todas = visiveis();
    const n = { min: 0, velha: 0, ok: 0, sem: 0 }; todas.forEach(l => n[l.sit]++);
    const pessoas = s => new Set(todas.filter(l => l.sit === s).map(l => l.uid)).size;
    const badge = $('verBadge'); const atr = new Set(linhas.filter(l => ['min', 'velha'].includes(situacao(l))).map(l => l.uid)).size;
    badge.hidden = !carregado || !atr; badge.textContent = String(atr);
    $('verResumo').innerHTML = !carregado ? '' : [
      ['vok', 'Em dia', n.ok, `${pessoas('ok')} pessoa(s) na ${esc(pub.txt || 'publicada')}`],
      ['vvelha', 'Desatualizados', n.velha, `aparelhos abaixo da ${esc(pub.txt || 'publicada')}`],
      ['vmin', 'Abaixo da mínima', n.min, app.minV ? `bloqueados até atualizar` : 'nenhuma mínima exigida'],
      ['', 'Sem registro', n.sem, `pessoas ativas sem uso em ${DIAS_LOG} dias`]
    ].map(([c, t, v, s]) => `<div class="logkpi ${c}"><small>${t}</small><b>${v}</b><span>${s}</span></div>`).join('');
    const chips = [['', 'Todos', todas.length], ['min', SIT.min, n.min], ['velha', SIT.velha, n.velha], ['ok', SIT.ok, n.ok], ['sem', SIT.sem, n.sem]];
    $('verChips').innerHTML = !carregado ? '' : chips.map(([k, t, c]) => `<button type="button" class="logchip${filtro.sit === k ? ' on' : ''}" data-s="${k}" aria-pressed="${filtro.sit === k}">${t}<span>${c}</span></button>`).join('');
    const lista = todas.filter(l => !filtro.sit || l.sit === filtro.sit);
    $('verCount').textContent = carregado ? `${lista.length} ${lista.length === 1 ? 'linha' : 'linhas'}` : '';
    if (!carregado) { $('verLista').innerHTML = ''; return; }
    $('verLista').innerHTML = lista.length ? lista.map(l => `<div class="verrow">
      <span class="logquem"><b>${esc(l.nome)}</b>${l.email && l.email !== l.nome ? `<small>${esc(l.email)}</small>` : ''}</span>
      <span class="verap">${esc(l.aparelho || '—')}</span>
      <span class="verpv"><em class="logpill ver-${l.sit}">${SIT[l.sit]}</em>${l.versao ? `<small>${esc(l.versao)}</small>` : ''}</span>
      <span class="loghora" title="Último uso registrado">${esc(dataHora(l.em))}</span></div>`).join('')
      : '<p class="hint logvazio">Nada com esses filtros.</p>';
  }

  /* ---------- Ações (pedem um segundo toque para confirmar) ---------- */
  function pedeConfirmar(a) {
    if (confirmar.a === a && Date.now() - confirmar.t < 8000) { confirmar.a = ''; return false; }
    confirmar.a = a; confirmar.t = Date.now(); desenharCards();
    setTimeout(() => { if (confirmar.a === a && Date.now() - confirmar.t >= 7900) { confirmar.a = ''; desenharCards(); } }, 8000);
    return true;
  }
  const quem = () => (perfil && (perfil.nome || perfil.email)) || 'ADM';
  async function gravar(dados, ok) {
    if (demo) { Object.assign(app, dados, { minEm: dados.minEm && new Date(), forcarEm: dados.forcarEm ? new Date() : app.forcarEm }); msg('verMsgAcao', ok); desenhar(); return; }
    try {
      pub = await lerPublicada(); if (!pub.num) throw new Error('não consegui ler a versão publicada');
      if (dados.minV && dados.minV > pub.num) throw new Error('a versão publicada mudou, toque de novo');
      await F.setDoc(F.doc(db, 'publico', 'app'), dados, { merge: true });
      const s = await F.getDoc(F.doc(db, 'publico', 'app')); app = s.exists() ? s.data() : {};
      msg('verMsgAcao', ok); desenhar();
    } catch (e) { msg('verMsgAcao', 'Não foi possível gravar (' + (e.code || e.message || 'erro') + ').', true); desenharCards(); }
  }
  $('verExigir').addEventListener('click', () => {
    if (!pub.num || pedeConfirmar('exigir')) return;
    gravar({ minVersao: pub.txt, minV: pub.num, minEm: demo ? 1 : F.serverTimestamp(), minPor: quem() },
      `Pronto: a partir de agora o app exige a versão ${pub.txt}. Quem estiver abaixo vê a tela "Atualize o app para continuar".`);
  });
  $('verTirar').addEventListener('click', () => {
    if (pedeConfirmar('tirar')) return;
    gravar({ minVersao: '', minV: 0, minEm: demo ? 1 : F.serverTimestamp(), minPor: quem() }, 'Pronto: nenhuma versão mínima é exigida.');
  });
  $('verForcar').addEventListener('click', () => {
    if (!pub.num || pedeConfirmar('forcar')) return;
    gravar({ forcarId: Math.random().toString(36).slice(2, 12), forcarVersao: pub.txt, forcarV: pub.num, forcarEm: demo ? 1 : F.serverTimestamp(), forcarPor: quem() },
      `Pedido enviado: os aparelhos abertos abaixo da ${pub.txt} recarregam em 30 segundos. Toque em Recarregar daqui a pouco para conferir.`);
  });

  $('verRecarregar').addEventListener('click', () => demo ? desenhar() : carregar());
  $('verBusca').addEventListener('input', e => { filtro.busca = norm(e.target.value); desenhar(); });
  $('verChips').addEventListener('click', e => { const b = e.target.closest('button[data-s]'); if (!b) return; filtro.sit = b.dataset.s; desenhar(); });
  $('verBaixar').addEventListener('click', async () => {
    const lista = visiveis().filter(l => !filtro.sit || l.sit === filtro.sit);
    if (!lista.length) { msg('verMsg', 'Nada para baixar.'); return; }
    try {
      const P = window.Planilha || await new Promise((ok, err) => { const sc = document.createElement('script'); sc.src = 'lib/planilha.js'; sc.onload = () => ok(window.Planilha); sc.onerror = err; document.head.appendChild(sc); });
      const blob = P.gerar([{ nome: 'Versões do app', filtro: true, colunas: [['Pessoa', 30], ['E-mail', 32], ['Aparelho', 26], ['Versão', 14], ['Situação', 18], ['Último uso', 18]].map(([titulo, largura]) => ({ titulo, largura })),
        linhas: lista.map(l => [l.nome, l.email || '', l.aparelho || '', l.versao || '', SIT[l.sit], l.em ? l.em.toLocaleString('pt-BR') : '']) }]);
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `versoes-shotgun-${new Date().toISOString().slice(0, 10)}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) { msg('verMsg', 'Não foi possível gerar a planilha.', true); }
  });

  const naAba = () => !$('viewLog').hidden && !$('logPainelVer').hidden;
  window.addEventListener('argo-perfil', e => { ({ F, db, admin, perfil } = e.detail); demo = false; carregado = false; linhas = []; if (naAba()) carregar(); else desenhar(); });
  window.addEventListener('argo-sair', () => { F = db = null; admin = false; perfil = null; carregado = false; linhas = []; app = {}; desenhar(); });
  $('tabLog').addEventListener('click', () => setTimeout(() => { if (!carregado && naAba()) carregar(); }, 0));
  window.addEventListener('sg-log-aba', e => { if (e.detail === 'ver' && !carregado && !demo) carregar(); });

  window.sgVersoesDemo = o => {
    demo = true; pub = o.publicada || { txt: '', num: 0 }; app = o.app || {}; quando = dt(o.agora) || null;
    const registros = (o.registros || []).map(r => ({ ...r, num: r.num || vNum(r.versao), em: r.em ? new Date(r.em) : null }));
    linhas = montar({ registros, usuarios: o.usuarios || {} }); carregado = true; desenhar();
  };
  desenhar();
})();
