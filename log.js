// Log do sistema (Administração › Log do sistema, só o ADM vê).
// Carregado no <head>, antes de tudo, para pegar erros desde o primeiro instante. Grava na coleção logs do Firestore:
//   acao        o que a pessoa gravou (proposta, lead, TASK, usuários...): vem do envoltório do Firestore (sgLogEnvolverF, usado no auth.js)
//   erro        erro do app sem tratamento, promessa recusada sem tratamento, arquivo do app que não carregou, gravação recusada pelo servidor
//   sessao      entrou, abriu o app, saiu (com o motivo) e quedas de sessão (as que o auth.js já investigava e guardava só no aparelho)
//   atualizacao versão nova instalada, service worker novo assumindo a tela, toque em atualizar o app
//   fechamento  o app fechou sem passar pela saída normal (fechamento inesperado). Ninguém consegue gravar nada no instante em que o app cai:
//               enquanto o app está aberto, a cada 15 s ele anota no aparelho a tela, as últimas ações e a memória (sg-log-vivo:<aba>).
//               Ao fechar do jeito normal (pagehide), apaga a anotação. Se o app abrir e achar a anotação de uma aba que não responde,
//               registra o fechamento com o que estava anotado.
// Os eventos esperam numa fila no aparelho (sg-log-fila) e sobem em lote a cada 30 s, quando há login. Sem internet, o cache do Firestore
// guarda a gravação e envia depois. Cada evento leva expiraEm (+90 dias): a política TTL do Firestore apaga sozinha depois disso.
(function () {
  'use strict';
  if (window.sgLog) return;
  const FILA = 'sg-log-fila', VIVO = 'sg-log-vivo:', VER = 'sg-log-versao';
  const DIAS = 90, MAX_FILA = 300, MAX_EVENTOS_SESSAO = 1500, MAX_ERROS_SESSAO = 80, BATIDA = 15000, ENVIO = 30000;
  const ABA = Math.random().toString(36).slice(2, 10), T0 = Date.now();
  const ls = {
    get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* sem storage */ } },
    chaves() { try { return Object.keys(localStorage); } catch (e) { return []; } }
  };
  const cortar = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const limpaTxt = s => String(s ?? '').replace(/\s+/g, ' ').trim();

  let ctx = null;            // { F, db, uid, nome } depois do login (F é o módulo original, sem o envoltório)
  let fila = (ls.get(FILA) || []).filter(e => e && e.quando && Date.now() - e.quando < 7 * 864e5);
  let trilha = [];           // últimas ações na tela (toques, telas, câmera, arquivos): vão junto do erro e do fechamento
  let eventosSessao = 0, errosSessao = 0, enviando = false;
  const vistos = {};         // chave -> { t: último registro, extra: repetições não registradas }
  let ver = '';

  /* ---------- Contexto: aparelho, tela, memória, versão ---------- */
  const instalado = () => { try { return ['standalone', 'window-controls-overlay', 'minimal-ui'].some(m => matchMedia('(display-mode: ' + m + ')').matches); } catch (e) { return false; } };
  function aparelho() {
    const u = navigator.userAgent || '';
    const so = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad'
      : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS X/.test(u) ? 'Mac' : /Linux|CrOS/.test(u) ? 'Linux' : 'Outro';
    const nav = /Edg\//.test(u) ? 'Edge' : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /OPR\//.test(u) ? 'Opera' : /Firefox\//.test(u) ? 'Firefox'
      : /CriOS|Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Navegador';
    const vNav = (u.match(/(?:Edg|SamsungBrowser|OPR|Firefox|CriOS|Chrome|Version)\/(\d+)/) || [])[1] || '';
    const cel = /Android|iPhone|iPad|Mobi/.test(u);
    return { so, nav: nav + (vNav ? ' ' + vNav : ''), app: instalado(), cel, ram: navigator.deviceMemory || null };
  }
  const textoAparelho = a => (a.cel ? (a.so === 'iPhone' || a.so === 'iPad' ? a.so : 'Celular ' + a.so) : 'PC ' + a.so) + ' · ' + (a.app ? 'app' : a.nav);
  function memoria() {
    const m = performance && performance.memory;
    return m && m.jsHeapSizeLimit ? { usadaMB: Math.round(m.usedJSHeapSize / 1048576), limiteMB: Math.round(m.jsHeapSizeLimit / 1048576) } : null;
  }
  function telaAtual() {
    try {
      const abas = [...document.querySelectorAll('[role=tab][aria-selected=true]')];
      let t = abas.length ? limpaTxt(abas[abas.length - 1].textContent).replace(/\s*▾$/, '') : '';
      const dlg = [...document.querySelectorAll('dialog[open]')].pop();
      const td = dlg && dlg.querySelector('h1,h2,h3');
      if (td) t += (t ? ' › ' : '') + limpaTxt(td.textContent);
      return cortar(t, 80);
    } catch (e) { return ''; }
  }
  const navTipo = (() => { try { return (performance.getEntriesByType('navigation')[0] || {}).type || ''; } catch (e) { return ''; } })();
  // Versão instalada: o nome do cache do app (o mesmo que aparece no cabeçalho)
  const lerVersao = t => { const m = String(t || '').match(/shotgun-(\d{1,2})\.(\d{2})\.(\d{2})\.(\d{3})/); return m ? { k: ((+m[1] < 26 ? +m[1] : m[1] - 25) * 1e4 + m[2] * 100 + +m[3]) * 1e3 + +m[4], txt: (+m[1] < 26 ? +m[1] : m[1] - 25) + '.' + m[2] + '.' + m[3] + '.' + m[4] } : null; };

  // Versão do código que roda nesta aba (Manutenção do app › Versões do app). O app é "rede primeiro": ao abrir, o código vem do servidor,
  // então a versão é a do sw.js lido agora (sem internet, a do cache mais novo). Não muda enquanto a aba fica aberta, mesmo que saia
  // versão nova: é assim que se sabe que a tela continua rodando o código antigo. num = A*1e8 + MM*1e6 + DD*1e3 + NNN (1.12.11.024 = 112011024)
  const numVersao = t => { const m = String(t || '').match(/(\d{1,2})\.(\d{2})\.(\d{2})\.(\d{3})/); if (!m) return null; const a = +m[1] < 26 ? +m[1] : m[1] - 25; return { num: a * 1e8 + m[2] * 1e6 + m[3] * 1e3 + +m[4], txt: a + '.' + m[2] + '.' + m[3] + '.' + m[4] }; };
  const appVer = { txt: '', num: 0 };
  appVer.pronta = (async () => {
    try { const t = await (await fetch('sw.js', { cache: 'no-store' })).text(); const l = t.match(/const VERSAO = '([^']+)'/); const x = l && numVersao(l[1]); if (x) return Object.assign(appVer, x); } catch (e) { /* sem internet */ }
    try { let b = null; for (const c of await caches.keys()) { const x = /^shotgun-/.test(c) && numVersao(c); if (x && (!b || x.num > b.num)) b = x; } if (b) Object.assign(appVer, b); } catch (e) { /* sem cache */ }
    return appVer;
  })();
  window.sgAppVersao = appVer;
  window.sgVersaoNum = t => (numVersao(t) || { num: 0 }).num;
  window.sgVersaoTxt = t => (numVersao(t) || { txt: '' }).txt;

  /* ---------- Fila ---------- */
  const salvarFila = () => { if (!ls.set(FILA, fila)) { fila = fila.slice(-50); ls.set(FILA, fila); } };
  function migalha(txt) {
    try {
      txt = cortar(limpaTxt(txt), 90); if (!txt) return;
      trilha.push({ t: Date.now(), txt }); if (trilha.length > 15) trilha.shift();
      batida();
    } catch (e) { /* nunca atrapalha o app */ }
  }
  const trilhaTxt = (lista, n = 12) => (lista || trilha).slice(-n).map(m => new Date(m.t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' ' + m.txt);

  // op: { chave, janela (ms), uid, quando }. Com chave, o mesmo evento repetido dentro da janela só soma na contagem (n).
  function registrar(tipo, acao, det, op) {
    try {
      op = op || {};
      if (++eventosSessao > MAX_EVENTOS_SESSAO) return;
      const agora = op.quando || Date.now();
      if (op.chave) {
        const na = fila.find(e => e.chave === op.chave);
        if (na) { na.n = (na.n || 1) + 1; salvarFila(); return; }
        const v = vistos[op.chave];
        if (v && agora - v.t < (op.janela || 600000)) { v.extra++; return; }
      }
      const extra = op.chave && vistos[op.chave] ? vistos[op.chave].extra : 0;
      if (op.chave) vistos[op.chave] = { t: agora, extra: 0 };
      const a = aparelho();
      fila.push({
        tipo, acao: cortar(limpaTxt(acao), 300), det: det || null, tela: op.tela ?? telaAtual(), versao: op.versao || ver,
        aparelho: textoAparelho(a), so: a.so, app: a.app, aba: op.aba || ABA, quando: agora, uid: op.uid ?? (ctx ? ctx.uid : ''),
        nome: op.nome ?? (ctx ? ctx.nome : ''), n: 1 + extra, chave: op.chave || ''
      });
      if (fila.length > MAX_FILA) fila.splice(0, fila.length - MAX_FILA);
      salvarFila();
    } catch (e) { /* nunca atrapalha o app */ }
  }

  // Deixa o detalhe pequeno e só com tipos simples (o Firestore não aceita undefined nem funções)
  function enxugar(v, nivel = 0) {
    if (v == null) return null;
    if (typeof v === 'string') return cortar(v, 1500);
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (typeof v === 'boolean') return v;
    if (nivel > 3) return cortar(String(v), 200);
    if (Array.isArray(v)) return v.slice(0, 20).map(x => enxugar(x, nivel + 1));
    if (typeof v === 'object') { const o = {}; Object.keys(v).slice(0, 25).forEach(k => { const x = enxugar(v[k], nivel + 1); if (x !== null) o[k] = x; }); return o; }
    return cortar(String(v), 200);
  }

  function enviar() {
    if (!ctx || enviando) return Promise.resolve();
    const lote = fila.filter(e => !e.uid || e.uid === ctx.uid).slice(0, 200);
    if (!lote.length) return Promise.resolve();
    const { F, db, uid, nome } = ctx;
    let p;
    try {
      const b = F.writeBatch(db);
      lote.forEach(e => b.set(F.doc(F.collection(db, 'logs')), {
        uid, nome: cortar(e.uid ? e.nome || nome : nome, 120), tipo: e.tipo, acao: e.acao, det: enxugar(e.det) || {}, tela: cortar(e.tela, 120),
        versao: cortar(e.versao, 30), aparelho: cortar(e.aparelho, 80), so: cortar(e.so, 20), app: !!e.app, aba: cortar(e.aba, 20), n: e.n || 1,
        quando: F.Timestamp.fromMillis(e.quando), em: F.serverTimestamp(), expiraEm: F.Timestamp.fromMillis(Date.now() + DIAS * 864e5)
      }));
      fila = fila.filter(e => !lote.includes(e)); salvarFila();
      enviando = true;
      p = b.commit(); // sem internet, fica na fila do próprio Firestore (IndexedDB) e sobe quando a conexão voltar
    } catch (err) { enviando = false; console.warn('[Shotgun] log: não montou o lote', err); return Promise.resolve(); }
    enviando = false; // a próxima rodada já pode montar outro lote: este está guardado pelo Firestore
    return p.catch(err => {
      console.warn('[Shotgun] log: o servidor recusou o lote', err && err.code);
      // volta para a fila (ex.: login caiu no meio); desiste depois de 3 tentativas para não insistir num evento que a regra recusa
      lote.forEach(e => { e.tent = (e.tent || 0) + 1; }); fila = lote.filter(e => e.tent < 3).concat(fila).slice(-MAX_FILA); salvarFila();
    });
  }
  setInterval(() => { enviar(); }, ENVIO);

  /* ---------- Fechamento inesperado ---------- */
  function batida() {
    try {
      ls.set(VIVO + ABA, {
        aba: ABA, uid: ctx ? ctx.uid : '', nome: ctx ? ctx.nome : '', inicio: T0, ultima: Date.now(), tela: telaAtual(), visivel: document.visibilityState === 'visible',
        online: navigator.onLine, mem: memoria(), versao: ver, aparelho: aparelho(), trilha: trilha.slice(-12)
      });
    } catch (e) { /* sem storage */ }
  }
  let saiuLimpo = false;
  addEventListener('pagehide', e => { if (!e.persisted) { saiuLimpo = true; ls.del(VIVO + ABA); } else batida(); });
  addEventListener('pageshow', e => { if (e.persisted) { saiuLimpo = false; batida(); } });
  document.addEventListener('visibilitychange', () => {
    if (saiuLimpo) return;
    migalha(document.visibilityState === 'visible' ? 'Voltou para o app' : 'App foi para segundo plano');
    if (document.visibilityState === 'hidden') enviar();
  });
  document.addEventListener('freeze', () => migalha('O navegador congelou a aba'));
  document.addEventListener('resume', () => migalha('O navegador descongelou a aba'));
  setInterval(() => {
    if (saiuLimpo) return;
    // outra aba achou que esta tinha fechado (ex.: ficou congelada) e apagou a anotação: avisa que era alarme falso
    const minha = ls.get(VIVO + ABA);
    if (!minha && ctx && Date.now() - T0 > 60000) registrar('sessao', 'Esta aba voltou a responder depois de ficar parada (se apareceu um fechamento dela antes, foi alarme falso)', { trilha: trilhaTxt() }, { chave: 'volta', janela: 36e5 });
    batida();
  }, BATIDA);

  function conferirFechamentos() {
    const outras = ls.chaves().filter(k => k.startsWith(VIVO) && k !== VIVO + ABA);
    if (!outras.length) return;
    const vivas = new Set();
    let canal = null;
    try { canal = new BroadcastChannel('sg-log'); canal.onmessage = ev => { if (ev.data && ev.data.r) vivas.add(ev.data.r); }; canal.postMessage({ q: 'viva?' }); } catch (e) { /* navegador antigo */ }
    setTimeout(() => {
      try { if (canal) canal.close(); } catch (e) { /* ok */ }
      const mortas = outras.map(k => [k, ls.get(k)]).filter(([k, d]) => {
        if (!d || !d.ultima) { ls.del(k); return false; }
        if (vivas.has(d.aba)) return false;
        if (Date.now() - d.ultima < 3 * BATIDA && d.visivel) return false; // ainda batendo: outra aba aberta
        return true;
      }).sort((a, b) => b[1].ultima - a[1].ultima);
      let descartada = false; try { descartada = !!document.wasDiscarded; } catch (e) { /* só Chrome */ }
      mortas.forEach(([k, d], i) => {
        ls.del(k);
        const naTela = !!d.visivel, mem = d.mem || null;
        const desc = descartada && i === 0 ? 'O navegador descartou a aba para liberar memória e ela recarregou'
          : naTela ? 'O app fechou sozinho com a tela aberta' : 'O app foi encerrado em segundo plano';
        registrar('fechamento', desc, {
          naTela, descartada: descartada && i === 0, ultimoSinal: new Date(d.ultima).toISOString(), reabriuMin: Math.round((Date.now() - d.ultima) / 60000),
          abertoMin: Math.round((d.ultima - (d.inicio || d.ultima)) / 60000), online: d.online, mem, aparelho: d.aparelho ? textoAparelho(d.aparelho) : '',
          ramGB: d.aparelho ? d.aparelho.ram : null, navegador: d.aparelho ? d.aparelho.nav : '', recarga: navTipo, trilha: trilhaTxt(d.trilha || [])
        }, { uid: d.uid || '', nome: d.nome || '', quando: d.ultima, tela: d.tela || '', versao: d.versao || '', aba: d.aba });
      });
      if (mortas.length) enviar();
    }, 800);
  }
  try { const c = new BroadcastChannel('sg-log'); c.onmessage = ev => { if (ev.data && ev.data.q === 'viva?') c.postMessage({ r: ABA }); }; } catch (e) { /* navegador antigo */ }

  /* ---------- Erros ---------- */
  const arq = u => { try { const x = new URL(u, location.href); return x.origin === location.origin ? x.pathname.replace(/^.*\//, '') || 'index.html' : x.host + x.pathname; } catch (e) { return cortar(u, 80); } };
  const IGNORAR_ERRO = /ResizeObserver loop|Non-Error promise rejection captured with value: undefined|AbortError|The play\(\) request was interrupted/i;
  addEventListener('error', e => {
    try {
      const el = e.target;
      if (el && el !== window && el.tagName) {
        // arquivo que não carregou: só scripts e estilos (imagem quebrada é tratada pelas telas)
        const src = el.src || el.href || '';
        if (/^(SCRIPT|LINK)$/.test(el.tagName) && src) registrar('erro', 'Não carregou o arquivo ' + arq(src), { arquivo: src, online: navigator.onLine, trilha: trilhaTxt() }, { chave: 'rec:' + src });
        return;
      }
      const msg = limpaTxt(e.message || (e.error && e.error.message) || 'erro');
      if (IGNORAR_ERRO.test(msg) || ++errosSessao > MAX_ERROS_SESSAO) return;
      const onde = e.filename ? arq(e.filename) + (e.lineno ? ' linha ' + e.lineno : '') : '';
      registrar('erro', msg + (onde ? ' (' + onde + ')' : ''), { arquivo: e.filename ? arq(e.filename) : '', linha: e.lineno || null, coluna: e.colno || null, pilha: e.error && e.error.stack ? String(e.error.stack) : '', mem: memoria(), trilha: trilhaTxt() }, { chave: 'err:' + msg + onde });
    } catch (x) { /* nunca atrapalha o app */ }
  }, true);
  addEventListener('unhandledrejection', e => {
    try {
      const r = e.reason;
      const msg = limpaTxt((r && (r.message || r.code)) || (typeof r === 'string' ? r : '') || 'promessa recusada sem motivo');
      if (IGNORAR_ERRO.test(msg) || ++errosSessao > MAX_ERROS_SESSAO) return;
      registrar('erro', 'Erro sem tratamento: ' + msg, { codigo: r && r.code ? String(r.code) : '', pilha: r && r.stack ? String(r.stack) : '', mem: memoria(), trilha: trilhaTxt() }, { chave: 'rej:' + msg });
    } catch (x) { /* nunca atrapalha o app */ }
  });

  /* ---------- Trilha: toques, telas, câmera e arquivos (fica no aparelho; sobe junto do erro e do fechamento) ---------- */
  document.addEventListener('click', e => {
    try {
      const b = e.target && e.target.closest && e.target.closest('button, a, [role=button], [role=tab], summary');
      if (!b) return;
      const t = cortar(limpaTxt(b.getAttribute('aria-label') || b.textContent || b.title || ''), 60).replace(/\s*▾$/, '');
      if (!t) return;
      migalha(b.getAttribute('role') === 'tab' ? 'Abriu ' + t : 'Tocou em "' + t + '"');
    } catch (x) { /* ok */ }
  }, true);
  document.addEventListener('change', e => {
    try {
      const el = e.target;
      if (el && el.type === 'file' && el.files && el.files.length) {
        const mb = [...el.files].reduce((s, f) => s + f.size, 0) / 1048576;
        migalha('Escolheu ' + el.files.length + ' arquivo(s), ' + mb.toFixed(1).replace('.', ',') + ' MB');
      }
    } catch (x) { /* ok */ }
  }, true);
  try {
    const md = navigator.mediaDevices;
    if (md && md.getUserMedia) {
      const orig = md.getUserMedia.bind(md);
      md.getUserMedia = c => { migalha('Abriu a câmera'); return orig(c).catch(err => { migalha('A câmera não abriu (' + (err && err.name) + ')'); throw err; }); };
    }
  } catch (e) { /* ok */ }

  /* ---------- Atualizações do app ---------- */
  (async () => {
    let atual = null;
    try { for (const c of await caches.keys()) { const x = lerVersao(c); if (x && (!atual || x.k > atual.k)) atual = x; } } catch (e) { /* sem cache */ }
    if (atual) {
      ver = atual.txt;
      const antes = ls.get(VER);
      if (antes && antes !== ver) registrar('atualizacao', 'Versão ' + ver + ' instalada (antes ' + antes + ')', { antes, depois: ver, recarga: navTipo });
      ls.set(VER, ver);
      fila.forEach(e => { if (!e.versao) e.versao = ver; });
    }
    batida();
  })();
  try {
    const sw = navigator.serviceWorker;
    if (sw) {
      const tinha = !!sw.controller;
      sw.addEventListener('controllerchange', () => {
        migalha('Versão nova do app assumiu a tela');
        if (tinha) registrar('atualizacao', 'Uma versão nova do app passou a controlar esta tela (a tela não recarrega sozinha)', { trilha: trilhaTxt(null, 5) }, { chave: 'swnovo', janela: 60000 });
      });
    }
  } catch (e) { /* ok */ }

  /* ---------- Gravações no Firestore (o que a pessoa fez) ---------- */
  const COL = {
    propostas: 'Proposta', crm: 'Lead', tasks: 'TASK', taskTemplates: 'Modelo do TASK', usuarios: 'Usuário', fotos: 'Selfie', revendas: 'Revenda',
    config: 'Parâmetros', publico: 'Parâmetros públicos', notificacoes: 'Aviso', metas: 'Meta', despesas: 'Despesa', roteiros: 'Roteiro', centrais: 'Central',
    termosPix: 'Termo Pix', notasFiscais: 'Nota fiscal', nfseEmissores: 'Emissor de NFS-e', nfseCofre: 'Certificado de NFS-e', senhasTemp: 'Senha temporária',
    verificacoes: 'Verificação', anpCoords: 'Local de posto', manuais_legado: 'Manual', radar_empreendimentos: 'Radar', radar_documentos: 'Radar', radar_historico: 'Radar', radar_config: 'Radar'
  };
  const SUB = { etapa2: 'Pré-Contrato', etapa4: 'Pré TASK', anexos: 'anexo', partes: 'parte de anexo', duvidas: 'dúvida', arquivo: 'arquivo', parametros: 'parâmetros' };
  const IGNORAR_COL = /^(logs|notifLidas)(\/|$)/;
  const SEM_CAMPOS = /^(atualizado|alterado|criado|em|atualizadoEm|alteradoEm)$/;
  const nomes = new Map(); // caminho -> rótulo (nº, cliente), lembrado das leituras para dar nome às alterações
  function lembrar(d) {
    try {
      if (!d || !d.ref || !d.exists || !d.exists()) return;
      const n = d.get('numero'), c = d.get('cliente') || d.get('razao') || d.get('nome') || d.get('fantasia');
      if (n == null && !c) return;
      if (nomes.size > 4000) nomes.delete(nomes.keys().next().value);
      nomes.set(d.ref.path, rotulo(n, c));
    } catch (e) { /* ok */ }
  }
  const rotulo = (n, c) => [n != null && n !== '' ? 'nº ' + n : '', c ? cortar(limpaTxt(c), 60) : ''].filter(Boolean).join(' · ');
  function descrever(op, caminho, dados) {
    const seg = caminho.split('/'), col = seg[0];
    const doc = seg.length % 2 === 0 ? seg.slice(0, 2).join('/') : '';
    const sub = seg.length > 2 ? SUB[seg[seg.length - (seg.length % 2 === 0 ? 2 : 1)]] || seg[seg.length - (seg.length % 2 === 0 ? 2 : 1)] : '';
    const d = dados && typeof dados === 'object' && !Array.isArray(dados) ? dados : {};
    const campos = Object.keys(d).filter(k => !SEM_CAMPOS.test(k));
    const id = rotulo(d.numero, d.cliente || d.razao || d.nome || d.fantasia) || nomes.get(caminho) || (doc && nomes.get(doc)) || '';
    const verbo = { set: 'Gravou', add: 'Criou', update: 'Alterou', delete: 'Apagou' }[op] || op;
    const extra = ['status', 'etapa', 'situacao', 'papel', 'ativo'].filter(k => k in d && ['string', 'boolean', 'number'].includes(typeof d[k])).map(k => k + ' = ' + d[k]);
    const acao = verbo + ' ' + (COL[col] || col) + (id ? ' ' + id : '') + (sub ? ' › ' + sub : '') + (op === 'update' && campos.length && campos.length <= 4 ? ' (' + campos.join(', ') + ')' : '') + (extra.length ? ' [' + extra.join(', ') + ']' : '');
    return { acao, det: { caminho, campos: campos.slice(0, 20) } };
  }
  function anotar(op, caminho, dados, p) {
    try {
      if (!caminho || IGNORAR_COL.test(caminho)) return;
      if (dados && typeof dados === 'object' && Object.keys(dados).every(k => k === 'tema' || SEM_CAMPOS.test(k)) && op !== 'delete' && op !== 'add') return; // troca de tema
      const { acao, det } = descrever(op, caminho, dados);
      migalha(acao);
      acoesHoje(1);
      registrar('acao', acao, det, { chave: 'w:' + op + ':' + caminho + ':' + det.campos.join(','), janela: 120000 });
      if (p && p.catch) p.catch(err => registrar('erro', 'O servidor recusou: ' + acao + ' (' + ((err && err.code) || 'erro') + ')', { caminho, codigo: (err && err.code) || '', campos: det.campos, trilha: trilhaTxt() }, { chave: 'wf:' + caminho + ':' + (err && err.code), janela: 600000 }));
    } catch (e) { /* nunca atrapalha o app */ }
  }
  function anotarLote(ops, p) {
    try {
      const vale = ops.filter(o => o[1] && !IGNORAR_COL.test(o[1]));
      if (!vale.length) return;
      if (vale.length === 1) return anotar(vale[0][0], vale[0][1], vale[0][2], p);
      acoesHoje(1);
      const cols = [...new Set(vale.map(o => COL[o[1].split('/')[0]] || o[1].split('/')[0]))];
      const ids = [...new Set(vale.map(o => nomes.get(o[1]) || nomes.get(o[1].split('/').slice(0, 2).join('/'))).filter(Boolean))].slice(0, 3);
      const acao = 'Gravou ' + vale.length + ' itens de uma vez (' + cols.join(', ') + ')' + (ids.length ? ': ' + ids.join('; ') : '');
      const det = { caminhos: vale.slice(0, 20).map(o => o[0] + ' ' + o[1]) };
      migalha(acao);
      registrar('acao', acao, det);
      if (p && p.catch) p.catch(err => registrar('erro', 'O servidor recusou: ' + acao + ' (' + ((err && err.code) || 'erro') + ')', { ...det, codigo: (err && err.code) || '', trilha: trilhaTxt() }));
    } catch (e) { /* ok */ }
  }
  // Recebe o módulo do Firestore e devolve uma cópia com as gravações anotadas no log. Tudo o mais fica igual.
  function envolverF(F0) {
    const W = Object.assign({}, F0);
    const caminho = r => (r && r.path) || '';
    // Criação de proposta, lead e card do TASK leva appV (a versão do código desta aba): as regras recusam a criação vinda de versão
    // abaixo da mínima definida pelo ADM (publico/app.minV). Só no documento principal; subcoleções e outras coleções seguem como antes.
    const COM_VER = /^(propostas|crm|tasks)(\/[^/]+)?$/;
    const comVer = (alvo, d) => d && typeof d === 'object' && !Array.isArray(d) && appVer.num && COM_VER.test(caminho(alvo)) ? Object.assign({}, d, { appV: appVer.num }) : d;
    W.setDoc = function (ref, dados, ...r) { const p = F0.setDoc(ref, comVer(ref, dados), ...r); anotar('set', caminho(ref), dados, p); return p; };
    W.updateDoc = function (ref, a, ...r) { const p = F0.updateDoc(ref, a, ...r); anotar('update', caminho(ref), a && typeof a === 'object' && !a._internalPath ? a : { [String(a)]: 1 }, p); return p; };
    W.addDoc = function (col, dados) { const p = F0.addDoc(col, comVer(col, dados)); anotar('add', caminho(col), dados, p); return p; };
    W.deleteDoc = function (ref) { const p = F0.deleteDoc(ref); anotar('delete', caminho(ref), null, p); return p; };
    W.writeBatch = function (db) {
      const b = F0.writeBatch(db), ops = [];
      const w = {
        set(r, d, o) { ops.push(['set', caminho(r), d]); d = comVer(r, d); o === undefined ? b.set(r, d) : b.set(r, d, o); return w; },
        update(r, d, ...x) { ops.push(['update', caminho(r), d && typeof d === 'object' ? d : {}]); b.update(r, d, ...x); return w; },
        delete(r) { ops.push(['delete', caminho(r), null]); b.delete(r); return w; },
        commit() { const p = b.commit(); anotarLote(ops, p); return p; }
      };
      return w;
    };
    // Leituras: só para lembrar o nº e o cliente de cada documento (assim "Alterou Proposta" vira "Alterou Proposta nº 1234 · Posto X")
    W.getDoc = function (ref) { return F0.getDoc(ref).then(s => { lembrar(s); return s; }); };
    W.getDocs = function (q) { return F0.getDocs(q).then(s => { try { s.forEach(lembrar); } catch (e) { /* ok */ } return s; }); };
    W.onSnapshot = function (alvo, ...args) {
      const i = args.findIndex(a => typeof a === 'function');
      const ver1 = s => { try { if (s && s.docChanges) s.docChanges().forEach(c => lembrar(c.doc)); else lembrar(s); } catch (e) { /* ok */ } };
      if (i >= 0) { const fn = args[i]; args[i] = s => { ver1(s); return fn(s); }; }
      else if (args[0] && typeof args[0] === 'object' && typeof args[0].next === 'function') { const o = args[0], nx = o.next.bind(o); args[0] = { ...o, next: s => { ver1(s); return nx(s); } }; if (o.error) args[0].error = o.error.bind(o); if (o.complete) args[0].complete = o.complete.bind(o); }
      return F0.onSnapshot(alvo, ...args);
    };
    return W;
  }

  // Presença (Manutenção do app › Quem está online): cada aparelho anota em presenca/{uid_aparelho} a tela, se o app está na frente,
  // quando a sessão começou e quantas gravações a pessoa fez hoje. Grava ao entrar, ao trocar de tela (no máximo 1 vez por minuto),
  // a cada 3 min com o app na frente, uma vez ao ir para 2º plano e ao sair. Com o app escondido não grava nada.
  const PRES_BATIDA = 180000, PRES_MIN = 60000, ACOES = 'sg-acoes-hoje';
  let presUlt = 0, presTela = null, presVis = null, sessaoIni = Date.now();
  const hojeTxt = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  function acoesHoje(soma) {
    if (!ctx) return 0;
    let a = ls.get(ACOES); if (!a || a.uid !== ctx.uid || a.dia !== hojeTxt()) a = { uid: ctx.uid, dia: hojeTxt(), n: 0 };
    if (soma) { a.n += soma; ls.set(ACOES, a); }
    return a.n;
  }
  function presenca(motivo) {
    try {
      if (!ctx || !appVer.num) return;
      const vis = document.visibilityState === 'visible', tela = telaAtual(), agora = Date.now(), saiu = motivo === 'saiu';
      if (!motivo) {
        if (!vis) return;
        if (!(tela !== presTela && agora - presUlt >= PRES_MIN) && agora - presUlt < PRES_BATIDA) return;
      } else if (motivo === 'visib' && vis === presVis) return;
      presUlt = agora; presVis = vis; presTela = tela;
      const a = aparelho(), ap = textoAparelho(a).replace(/ \d+$/, ''), { F, db, uid, nome } = ctx;
      const id = (uid + '_' + ap).replace(/[^A-Za-z0-9]+/g, '-').slice(0, 140);
      F.setDoc(F.doc(db, 'presenca', id), {
        uid, nome: cortar(nome, 120), aparelho: cortar(ap, 80), so: cortar(a.so, 20), app: !!a.app, versao: appVer.txt, tela: cortar(tela, 120),
        visivel: vis && !saiu, saiu, inicio: F.Timestamp.fromMillis(sessaoIni), acoes: acoesHoje(0), dia: hojeTxt(), em: F.serverTimestamp()
      }).catch(e => console.warn('[Shotgun] presença: não gravou', e && e.code));
    } catch (e) { /* nunca atrapalha o app */ }
  }
  setInterval(() => presenca(''), 30000);
  document.addEventListener('visibilitychange', () => presenca('visib'));
  addEventListener('pagehide', e => { if (!e.persisted) presenca('saiu'); });

  /* ---------- Para o resto do app ---------- */
  const api = (tipo, acao, det, op) => registrar(tipo, acao, det, op);
  api.migalha = migalha;
  api.trilha = () => trilhaTxt();
  api.enviar = enviar;
  window.sgLog = api;
  window.sgLogEnvolverF = envolverF;
  // Depois do login: F é o módulo original do Firestore (sem o envoltório, para o próprio log não virar ação)
  window.sgLogEntrou = ({ F, db, uid, nome }) => {
    ctx = { F, db, uid, nome: cortar(nome || '', 120) };
    fila.forEach(e => { if (!e.uid) { e.uid = uid; e.nome = ctx.nome; } });
    salvarFila(); batida(); enviar(); gravarVersao();
    sessaoIni = Date.now(); presTela = null; presenca('entrou');
  };
  // Versões do app (Manutenção do app): cada aparelho anota, uma vez por dia e por versão, em qual versão está. Chave: pessoa + aparelho
  // (sem o número da versão do navegador, para o mesmo aparelho não virar outro a cada atualização do Chrome)
  function gravarVersao() {
    appVer.pronta.then(() => {
      if (!ctx || !appVer.num) return;
      const a = aparelho(), ap = textoAparelho(a).replace(/ \d+$/, ''), { F, db, uid, nome } = ctx;
      const marca = [uid, appVer.txt, ap, new Date().toDateString()].join('|');
      if (ls.get('sg-versao-gravada') === marca) return;
      const id = (uid + '_' + ap).replace(/[^A-Za-z0-9]+/g, '-').slice(0, 140);
      F.setDoc(F.doc(db, 'versoes', id), { uid, nome: cortar(nome, 120), aparelho: cortar(ap, 80), so: cortar(a.so, 20), app: !!a.app, versao: appVer.txt, versaoNum: appVer.num, em: F.serverTimestamp() })
        .then(() => ls.set('sg-versao-gravada', marca)).catch(e => console.warn('[Shotgun] versão: não gravou', e && e.code));
    }).catch(() => {});
  }
  window.sgLogSaiu = () => { presenca('saiu'); ctx = null; batida(); };
  // Envia o que estiver na fila e espera até ms (usado antes de sair, enquanto o login ainda vale)
  window.sgLogEnviarJa = (ms = 1500) => Promise.race([enviar(), new Promise(r => setTimeout(r, ms))]);

  batida();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conferirFechamentos); else conferirFechamentos();
})();
