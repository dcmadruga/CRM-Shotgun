/* Pesquisar nas configurações (Administração).
   Campo no topo das telas da Administração que procura uma palavra ou função em todas as subabas que a pessoa abre:
   títulos de seção, nomes de campos, botões, abas internas e textos de ajuda, e também os nomes de seções e campos
   que o ADM criou nos formulários (Pré-Contrato, Pré TASK, Módulos TASK).
   Só aparece o que o perfil vê: subaba escondida para o perfil fica fora, e dentro da tela, partes só do ADM
   (classes admin, soadm...) ficam fora para quem não é ADM. Tocar no resultado abre a subaba, abre a aba interna
   ou o bloco recolhido onde está, rola até lá e destaca por alguns segundos.
   Não grava nada e não lê o Firebase: procura no que já está na tela (mesmo escondido). */
(function () {
  const ABAS = ['tabUsers', 'tabRev', 'tabArgo', 'tabDel', 'tabLog', 'tabCfg', 'tabE2', 'tabE3', 'tabE4', 'tabMod'];
  const VIEW = { tabUsers: 'viewUsers', tabRev: 'viewRev', tabArgo: 'viewArgo', tabDel: 'viewDel', tabLog: 'viewLog', tabCfg: 'viewCfg', tabE2: 'viewE2', tabE3: 'viewE3', tabE4: 'viewE4', tabMod: 'viewMod' };
  // Classes que escondem partes da tela conforme o perfil: se o elemento está escondido por uma delas, não é da pessoa
  const PERFIL = ['admin', 'noadmin', 'soadm', 'sogerente', 'nofb', 'fbonly', 'cfgtab'];
  const MAX = 40;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const limpo = s => String(s || '').replace(/\s+/g, ' ').trim();
  const naAdm = () => ABAS.some(id => $(id) && $(id).getAttribute('aria-selected') === 'true');
  const abaPode = b => !!b && !b.hidden && getComputedStyle(b).display !== 'none';

  // Texto próprio do elemento (sem campos, listas, saídas e o subtítulo <span> dos títulos de seção)
  function texto(el, tirar) {
    const c = el.cloneNode(true);
    c.querySelectorAll('input,select,textarea,output,svg,.sr,dialog' + (tirar ? ',' + tirar : '')).forEach(x => x.remove());
    return limpo(c.textContent);
  }
  // Escondido por regra de perfil (até a tela)?
  function foraDoPerfil(el, view) {
    for (let e = el; e && e !== view.parentNode; e = e.parentElement) {
      if (e.tagName === 'DIALOG') return true;
      if (e.classList && PERFIL.some(k => e.classList.contains(k)) && getComputedStyle(e).display === 'none') return true;
    }
    return false;
  }
  // Título da seção onde o elemento está (seção criada pelo ADM usa o título digitado)
  function secaoDe(el, view) {
    const sec = el.closest('.sec');
    if (sec && view.contains(sec)) {
      const t = sec.querySelector('.e2head input[data-s="titulo"]');
      if (t && t.value.trim()) return limpo(t.value);
      const h = sec.querySelector(':scope > h2');
      if (h) return texto(h, 'span');
    }
    // Sem seção: o último título solto antes dele (ex.: "Perguntas por bandeira" no Pré TASK)
    let achado = '';
    view.querySelectorAll('h2.modtit, h3.onsec, .vercard > h3').forEach(h => { if (h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) achado = texto(h); });
    return achado;
  }

  // Lista tudo o que dá para achar nas subabas que a pessoa abre
  function indice() {
    const L = [];
    ABAS.forEach(tab => {
      const bt = $(tab), view = $(VIEW[tab]);
      if (!abaPode(bt) || !view) return;
      const aba = texto(bt);
      const add = (el, tipo, t, extra, alvo) => {
        t = limpo(t); if (!t || t.replace(/[^a-z0-9]/gi, '').length < 2) return;
        if (foraDoPerfil(el, view)) return;
        L.push({ tab, aba, el: alvo || el, tipo, t, n: norm(t + ' ' + (extra || '')), sec: secaoDe(el, view) });
      };
      view.querySelectorAll('.sec > h2').forEach(h => add(h, 'Seção', texto(h, 'span'), texto(h.querySelector('span') || document.createElement('i')), h.parentElement));
      view.querySelectorAll('h2.modtit, h3, h4, h5, summary, legend, .logoacts > b, .uplantx > b').forEach(h => { if (!h.closest('.sec > h2')) add(h, 'Título', texto(h)); });
      view.querySelectorAll('label').forEach(l => {
        if (l.matches('.btn')) return add(l, 'Botão', texto(l));
        const ctl = l.querySelector('input,select,textarea');
        add(l, 'Campo', texto(l, '.hint'), [l.title, ctl && ctl.placeholder, ctl && ctl.title].filter(Boolean).join(' '));
      });
      view.querySelectorAll('button').forEach(b => { if (b.closest('label') || b.matches('[role=tab]')) return; add(b, 'Botão', texto(b), b.title); });
      view.querySelectorAll('[role=tab]').forEach(b => add(b, 'Aba', texto(b, '.onbadge')));
      view.querySelectorAll('p.hint, .hint:not(label .hint):not(p), p.pcennote, .delaviso p').forEach(p => {
        if (p.id && /(Status|Msg|Count|Info|Prev|Resumo)$/i.test(p.id)) return; // mensagens que mudam (publicado por, contagens...)
        if (p.matches('[role=status],[aria-live]')) return;
        add(p, 'Ajuda', texto(p));
      });
      // Formulários montados pelo ADM: nome da seção e nome de cada campo (o que está digitado no campo)
      view.querySelectorAll('.e2head input[data-s="titulo"]').forEach(i => add(i, 'Seção', i.value, '', i.closest('.sec')));
      view.querySelectorAll('input[data-f="label"]').forEach(i => add(i, 'Campo', i.value, '', i.closest('tr') || i));
    });
    return L;
  }

  // Procura: todas as palavras têm de aparecer. Títulos, campos e botões vêm antes dos textos de ajuda.
  const PESO = { 'Seção': 0, 'Campo': 1, 'Aba': 1, 'Botão': 2, 'Título': 2, 'Ajuda': 4 };
  function procurar(q) {
    const ps = norm(q).split(/\s+/).filter(Boolean); if (!ps.length) return [];
    const vistos = new Set();
    return indice().filter(x => ps.every(p => x.n.includes(p))).map(x => {
      const t = norm(x.t), ini = ps.every(p => new RegExp('(^|[^a-z0-9])' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(t)), noTexto = ps.every(p => t.includes(p));
      return { ...x, nota: PESO[x.tipo] * 10 + (noTexto ? 0 : 5) + (ini ? 0 : 2) + (t === norm(q) ? -3 : 0) };
    }).filter(x => { const k = x.tab + '|' + x.tipo + '|' + norm(x.t) + '|' + x.sec; if (vistos.has(k)) return false; vistos.add(k); return true; })
      .sort((a, b) => a.nota - b.nota || ABAS.indexOf(a.tab) - ABAS.indexOf(b.tab))
      // Agrupa por subaba (a do melhor resultado primeiro), mantendo a ordem dentro de cada uma
      .map((x, i, L) => ({ x, g: L.findIndex(y => y.tab === x.tab), i })).sort((a, b) => a.g - b.g || a.i - b.i).map(o => o.x);
  }

  // Trecho do texto com as palavras marcadas (textos longos são cortados em volta da 1ª palavra achada)
  function marcar(t, q) {
    const ps = norm(q).split(/\s+/).filter(Boolean), n = norm(t);
    let ini = 0, fim = t.length;
    if (t.length > 110) { const i = Math.max(0, Math.min(...ps.map(p => { const k = n.indexOf(p); return k < 0 ? 1e9 : k; }))); ini = Math.max(0, i - 40); fim = Math.min(t.length, ini + 110); }
    const marcas = new Array(t.length).fill(false);
    ps.forEach(p => { let k = n.indexOf(p); while (k >= 0) { for (let j = k; j < k + p.length; j++) marcas[j] = true; k = n.indexOf(p, k + 1); } });
    let h = ini > 0 ? '…' : '', aberto = false;
    for (let i = ini; i < fim; i++) { if (marcas[i] !== aberto) { h += marcas[i] ? '<mark>' : '</mark>'; aberto = marcas[i]; } h += esc(t[i]); }
    if (aberto) h += '</mark>';
    return h + (fim < t.length ? '…' : '');
  }

  // Leva até o resultado: subaba, aba interna, bloco recolhido, rolagem e destaque
  const visivel = el => !!(el && el.getClientRects().length);
  function ir(r) {
    const bt = $(r.tab);
    if (bt.getAttribute('aria-selected') !== 'true') bt.click();
    setTimeout(() => {
      const view = $(VIEW[r.tab]), el = r.el;
      if (!el.isConnected) return;
      for (let e = el; e && e !== view; e = e.parentElement) if (e.tagName === 'DETAILS' && !e.open) e.open = true;
      // Dentro de uma aba interna (ex.: Manutenção do app › Versões do app): tenta as abas da tela até ele aparecer
      if (!visivel(el)) for (const t of view.querySelectorAll('[role=tablist] [role=tab]')) { t.click(); if (visivel(el)) break; }
      let alvo = el; while (alvo && alvo !== view && !visivel(alvo)) alvo = alvo.parentElement;
      if (!alvo || alvo === view) alvo = view;
      alvo.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
      alvo.classList.remove('admachado'); void alvo.offsetWidth; alvo.classList.add('admachado');
      setTimeout(() => alvo.classList.remove('admachado'), 2800);
      // No computador já deixa o cursor no campo achado
      if (r.tipo === 'Campo' && matchMedia('(pointer: fine)').matches) { const c = alvo.matches('input,select,textarea') ? alvo : alvo.querySelector('input:not([type=hidden]):not([type=checkbox]),select,textarea'); if (c && visivel(c)) c.focus({ preventScroll: true }); }
    }, 80);
  }

  // Campo e lista de resultados
  const box = document.createElement('div');
  box.id = 'admBusca'; box.className = 'admbusca'; box.hidden = true; box.setAttribute('role', 'search');
  box.innerHTML = `<div class="admbcampo"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
    <input id="admBuscaQ" type="search" autocomplete="off" spellcheck="false" placeholder="Pesquisar nas configurações (ex.: Chave PIX)" aria-label="Pesquisar nas configurações" role="combobox" aria-expanded="false" aria-controls="admBuscaRes" aria-autocomplete="list">
    <kbd class="admbtecla" aria-hidden="true">Ctrl K</kbd></div>
    <div id="admBuscaRes" class="admbres" role="listbox" aria-label="Resultados" hidden></div>`;
  const q = box.querySelector('input'), res = box.querySelector('#admBuscaRes');
  let lista = [], sel = -1;
  // No celular o exemplo não cabe: fica só "Pesquisar nas configurações"
  const curto = matchMedia('(max-width: 640px)'), ph = () => { q.placeholder = curto.matches ? 'Pesquisar nas configurações' : 'Pesquisar nas configurações (ex.: Chave PIX)'; };
  ph(); if (curto.addEventListener) curto.addEventListener('change', ph);

  function desenhar() {
    const v = q.value.trim();
    if (!v) { fechar(); return; }
    lista = procurar(v); sel = lista.length ? 0 : -1;
    const mostra = lista.slice(0, MAX);
    let h = '', ultima = '';
    mostra.forEach((r, i) => {
      if (r.tab !== ultima) { h += `<div class="admbgrupo" role="presentation">${esc(r.aba)}</div>`; ultima = r.tab; }
      h += `<button type="button" role="option" id="admbr${i}" data-i="${i}" aria-selected="${i === sel}"><span class="admbtipo">${esc(r.tipo)}</span><span class="admbtx"><b>${marcar(r.t, v)}</b>${r.sec && norm(r.sec) !== norm(r.t) ? `<small>${esc(r.aba)} › ${esc(r.sec)}</small>` : `<small>${esc(r.aba)}</small>`}</span></button>`;
    });
    if (!mostra.length) h = `<p class="admbnada">Nada encontrado para "${esc(v)}" nas configurações que você acessa. Tente outra palavra.</p>`;
    else if (lista.length > MAX) h += `<p class="admbnada">Mostrando ${MAX} de ${lista.length}. Digite mais uma palavra para afinar.</p>`;
    res.innerHTML = h; res.hidden = false; q.setAttribute('aria-expanded', 'true');
    q.setAttribute('aria-activedescendant', sel >= 0 ? 'admbr' + sel : '');
  }
  function fechar() { res.hidden = true; res.innerHTML = ''; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); }
  function marcarSel(i) {
    const n = Math.min(lista.length, MAX); if (!n) return;
    sel = (i + n) % n;
    res.querySelectorAll('[role=option]').forEach(b => b.setAttribute('aria-selected', String(+b.dataset.i === sel)));
    const b = $('admbr' + sel); if (b) { b.scrollIntoView({ block: 'nearest' }); q.setAttribute('aria-activedescendant', b.id); }
  }
  function escolher(i) { const r = lista[i]; if (!r) return; fechar(); q.blur(); ir(r); }

  let t0; q.addEventListener('input', () => { clearTimeout(t0); t0 = setTimeout(desenhar, 120); });
  q.addEventListener('focus', () => { if (q.value.trim()) desenhar(); });
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (res.hidden) desenhar(); else marcarSel(sel + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); marcarSel(sel - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (res.hidden) desenhar(); else escolher(sel); }
    else if (e.key === 'Escape') { if (!res.hidden) { e.preventDefault(); fechar(); } else if (q.value) { e.preventDefault(); q.value = ''; } }
  });
  res.addEventListener('mousedown', e => e.preventDefault()); // não tira o foco do campo antes do clique
  res.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) escolher(+b.dataset.i); });
  document.addEventListener('click', e => { if (!res.hidden && !box.contains(e.target)) fechar(); });
  // Ctrl K (ou ⌘ K) abre a pesquisa quando a Administração está na tela
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k' && naAdm()) { e.preventDefault(); q.focus(); q.select(); } });

  function montar() {
    const v = $('viewProp'); if (!v || !v.parentNode) return false;
    v.parentNode.insertBefore(box, v);
    const sync = () => { const on = naAdm(); if (box.hidden === on) { box.hidden = !on; if (!on) fechar(); } };
    const sub = $('subParam');
    if (sub) new MutationObserver(sync).observe(sub, { subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
    sync();
    return true;
  }
  if (!montar()) document.addEventListener('DOMContentLoaded', montar);

  // Para testes e prévias: window.sgBuscaAdm.procurar('pix')
  window.sgBuscaAdm = { procurar: v => procurar(v).map(r => ({ aba: r.aba, secao: r.sec, tipo: r.tipo, texto: r.t })), abrir: v => { q.value = v; q.focus(); desenhar(); } };
})();
