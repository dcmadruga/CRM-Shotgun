// Radar de Clientes › Mapa: o Brasil com os clientes (Argo e Shotgun) e os postos para prospectar, um ponto por CNPJ.
//   Brasil inteiro: divisas dos Estados e os pontos; tocar num Estado (ou escolher na lista) aproxima.
//   Estado aberto: mapa livre (zoom, ruas de perto), filtros de cidade e bandeira, camada "Outros postos da ANP" e a ficha do ponto,
//   com Adicionar ao roteiro (window.sgRoteiroAdicionar, roteiro.js) e Ver lead.
// Camadas, em ordem de prioridade (o mesmo CNPJ aparece uma vez só):
//   cli   clientes: redesArgo (base do financeiro, só unidades ativas) + contratos aceitos do CRM que a pessoa vê (window.crmClientes)
//   novo  postos novos: anp/novos.json (60 dias)
//   obra  em construção: radar_empreendimentos com categoria "novo", ainda sem autorização da ANP
//   anp   outros postos da ANP: anp/uf/UF.json, só com um Estado aberto (são 46 mil no país)
// Posição: coordenada da ANP pelo CNPJ (ou o local confirmado no "Cheguei" do Roteiro, com o Estado aberto); sem ela, o centro da
//   cidade (lib/cidades-geo.json), espalhado alguns metros e desenhado vazado. Sem cidade reconhecida, fica fora do mapa e é contado.
// Quem não é administrador vê só os Estados de atuação da revenda (perfil.estados), como nas outras abas do Radar.
// Economia de leituras: clientes Argo e em construção são lidos uma vez por dia em cada aparelho (localStorage sgMapa:*, apagado ao sair);
//   o botão Atualizar lê de novo.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const vista = $('viewMapa'), corpo = $('mpCorpo'); if (!vista || !corpo) return;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dig = v => String(v ?? '').replace(/\D/g, '');
  const tit = s => window.anpTitulo ? window.anpTitulo(s) : String(s || '');
  const chave = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const nf = n => (Number(n) || 0).toLocaleString('pt-BR');
  const hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const NOMES = { AC: 'Acre', AL: 'Alagoas', AM: 'Amazonas', AP: 'Amapá', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MG: 'Minas Gerais', MS: 'Mato Grosso do Sul', MT: 'Mato Grosso', PA: 'Pará', PB: 'Paraíba', PE: 'Pernambuco', PI: 'Piauí', PR: 'Paraná', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RO: 'Rondônia', RR: 'Roraima', RS: 'Rio Grande do Sul', SC: 'Santa Catarina', SE: 'Sergipe', SP: 'São Paulo', TO: 'Tocantins' };
  const UFS = Object.keys(NOMES);
  const CAM = {
    cli: { nome: 'Clientes', sub: 'Argo e Shotgun', ficha: 'Cliente', cor: '--ok-text' },
    novo: { nome: 'Postos novos ANP', sub: 'últimos 60 dias', ficha: 'Posto novo', cor: '--accent-text' },
    obra: { nome: 'Em construção', sub: 'local quase sempre aproximado', ficha: 'Em construção', cor: '--warn-text' },
    anp: { nome: 'Outros postos da ANP', sub: '', ficha: 'Posto da ANP', cor: '--muted' }
  };
  const ZOOM_RUA = 9; // daqui para cima aparece o mapa de ruas

  let F = null, db = null, perfil = null;
  let meus = null;                                  // null = todos os Estados
  let geo = null, cidades = null;                   // divisas e centros das cidades
  let dados = { cli: null, novo: null, obra: null, anp: null }, erro = {}, crm = [];
  let uf = '', cid = '', band = '', ligada = { cli: true, novo: true, obra: true, anp: false };
  let mapa = null, tela = null, camUf = null, camPts = null, rot = null, ctlZoom = null, vez = 0, ger = 0, montado = false, lendo = null;

  const aberta = () => !vista.hidden;
  const ufs = () => meus ? UFS.filter(u => meus.includes(u)) : UFS;
  const cor = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const bandTxt = b => !b ? '' : /branc/i.test(b) ? 'Bandeira branca' : tit(b);
  const oculto = id => !!(window.sgAcessoOculto && window.sgAcessoOculto(id));

  /* ---------- Posição ---------- */
  // Espalha quem está no centro da cidade (até uns 2 km), sempre no mesmo lugar para o mesmo ponto
  function espalha(k) { let h = 2166136261; for (const c of String(k)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; const a = (h % 3600) / 3600 * 2 * Math.PI, r = .004 + ((h >>> 12) % 100) / 100 * .016; return [Math.sin(a) * r, Math.cos(a) * r]; }
  function noCentro(p) {
    const c = cidades && cidades[p.uf] && cidades[p.uf][chave(p.cidade)]; if (!c) return p;
    const [a, b] = espalha(p.cnpj || p.id || p.nome); p.lat = c[0] + a; p.lng = c[1] + b; p.aprox = true; return p;
  }
  const noBrasil = (la, lo) => typeof la === 'number' && typeof lo === 'number' && la > -34 && la < 6 && lo > -74.5 && lo < -28;

  /* ---------- Cópia do dia no aparelho ---------- */
  const PRE = 'sgMapa:', K = n => PRE + n + ':' + (perfil ? perfil.uid : '');
  // A chave leva os Estados da pessoa: se a revenda mudar de Estados, lê de novo
  function guardado(n) { try { const j = JSON.parse(localStorage.getItem(K(n)) || 'null'); return j && j.dia === hoje() && j.ufs === ufs().join() ? j.l : null; } catch (e) { return null; } }
  function guardar(n, l) { try { localStorage.setItem(K(n), JSON.stringify({ dia: hoje(), ufs: ufs().join(), l })); } catch (e) { /* sem espaço: lê de novo na próxima vez */ } }
  function esquecer() { try { Object.keys(localStorage).filter(k => k.startsWith(PRE)).forEach(k => localStorage.removeItem(k)); } catch (e) { /* sem armazenamento */ } }

  /* ---------- Leitura das camadas ---------- */
  const json = u => fetch(u).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  async function lerClientes() {
    const g = guardado('cli'); if (g) return g;
    const vis = new Set(ufs()), por = new Map();
    const qs = await F.getDocs(F.collection(db, 'redesArgo'));
    qs.docs.forEach(d => {
      const r = d.data(); if (r.ativa === false) return;
      (r.unidades || []).forEach(u => {
        const c = dig(u.cnpj), e = String(u.uf || '').toUpperCase();
        // unidade 100 = Central Administrativa da rede: não é posto (quem não tem rede usa 100 como o próprio cliente)
        if (!c || u.ativo === false || (+u.unidade === 100 && !r.semRede) || por.has(c) || (meus && !vis.has(e))) return;
        por.set(c, { cnpj: c, nome: tit(u.fantasia || u.razao || r.nome), cidade: tit(u.cidade), uf: e, band: u.bandeira || '', rede: r.semRede ? '' : tit(r.nome) });
      });
    });
    const l = [...por.values()];
    let falhou = false;
    await Promise.all([...new Set(l.map(p => p.uf))].filter(e => NOMES[e]).map(async e => {
      try { (await window.anpUf(e)).forEach(x => { const p = por.get(x[0]); if (!p) return; if (x[3]) p.band = x[3]; if (noBrasil(x[4], x[5])) { p.lat = x[4]; p.lng = x[5]; } }); }
      catch (err) { falhou = true; }
    }));
    l.forEach(p => { if (p.lat == null) noCentro(p); });
    if (!falhou) guardar('cli', l); // sem a base da ANP as posições saíram aproximadas: tenta de novo na próxima vez
    return l;
  }
  async function lerNovos() {
    const j = await json('anp/novos.json');
    return (j.postos || []).filter(x => !meus || meus.includes(x.uf)).map(x => {
      const p = { cnpj: x.c, nome: tit(x.r), cidade: tit(x.m), uf: x.uf, band: x.b || '', desde: [x.v || '', x.at || ''].sort().pop() };
      if (noBrasil(x.la, x.lo)) { p.lat = x.la; p.lng = x.lo; } else noCentro(p);
      return p;
    });
  }
  async function lerObras() {
    const g = guardado('obra'); if (g) return g;
    const col = F.collection(db, 'radar_empreendimentos'), novo = F.where('categoria', '==', 'novo');
    const qs = meus ? await Promise.all(ufs().map(u => F.getDocs(F.query(col, F.where('uf', '==', u), novo)))) : [await F.getDocs(F.query(col, novo))];
    const l = qs.flatMap(q => q.docs.map(d => ({ id: d.id, ...d.data() })))
      .filter(e => !(e.revisao && e.revisao.status === 'descartado') && !['autorizado_anp', 'indeferido'].includes(e.situacao) && !(e.eventos || []).includes('autorizado_anp'))
      .map(e => {
        const p = { id: e.id, cnpj: dig(e.cnpj), nome: tit(e.razao || e.fantasia || 'Empresa não identificada'), cidade: tit(e.municipio || ''), uf: e.uf || 'MT', band: '', desde: String(e.ultimaData || '').slice(0, 10) };
        // coordFonte "municipio" já é o centro da cidade: recalcula para espalhar
        if (noBrasil(e.lat, e.lng) && e.coordFonte && e.coordFonte !== 'municipio') { p.lat = e.lat; p.lng = e.lng; }
        else { noCentro(p); if (p.lat == null && noBrasil(e.lat, e.lng)) { const [a, b] = espalha(p.id); p.lat = e.lat + a; p.lng = e.lng + b; p.aprox = true; } }
        return p;
      });
    guardar('obra', l); return l;
  }
  async function lerAnp(u) {
    const l = (await window.anpUf(u)).map(x => { const p = { cnpj: x[0], nome: tit(x[1]), cidade: tit(x[2]), uf: u, band: x[3] || '' }; if (noBrasil(x[4], x[5])) { p.lat = x[4]; p.lng = x[5]; } else noCentro(p); return p; });
    return { uf: u, l };
  }
  // Contratos do Shotgun que a pessoa vê e que ainda não estão na base Argo
  async function lerCrm() {
    const l = window.crmClientes ? window.crmClientes() : [], out = [];
    await Promise.all(l.map(async c => {
      const p = { cnpj: c.cnpj, nome: tit(c.nome), cidade: tit(c.cidade), uf: c.uf, band: '', leadId: c.leadId || '' };
      let a = null; try { a = window.anpPosto && await window.anpPosto(c.cnpj); } catch (e) { /* sem internet */ }
      if (a) { p.uf = a.uf || p.uf; p.cidade = a.municipio || p.cidade; p.band = a.bandeira || ''; if (noBrasil(a.lat, a.lng)) { p.lat = a.lat; p.lng = a.lng; } }
      if (p.lat == null) noCentro(p);
      if (!meus || meus.includes(p.uf)) out.push(p);
    }));
    crm = out;
  }
  // Locais confirmados no posto pelo "Cheguei" do Roteiro: valem antes da coordenada da ANP
  const confirmados = new Map(), ufConf = new Set();
  async function lerConfirmados(u) {
    if (ufConf.has(u)) return; ufConf.add(u);
    try { (await F.getDocs(F.query(F.collection(db, 'anpCoords'), F.where('uf', '==', u)))).docs.forEach(d => { const c = d.data(); if (noBrasil(c.lat, c.lng)) confirmados.set(d.id, c); }); }
    catch (e) { ufConf.delete(u); }
  }

  function carregar() {
    if (lendo || !F || !db || !perfil) return lendo;
    const g = ger, ainda = () => perfil && g === ger; // saiu ou trocou de pessoa no meio: descarta
    erro = {};
    const um = (k, fn) => fn().then(l => { if (ainda()) dados[k] = l; }).catch(e => { if (ainda()) erro[k] = e && e.code === 'permission-denied' ? 'sem permissão para ler' : 'não carregou'; }).then(() => { if (ainda()) pintar(); });
    lendo = (async () => {
      try {
        if (!cidades || !geo) [geo, cidades] = await Promise.all([json('lib/mapa-brasil.json'), json('lib/cidades-geo.json')]);
      } catch (e) { if (ainda()) { aviso('Não consegui carregar o mapa do Brasil (sem internet?).'); lendo = null; } return; }
      if (!ainda()) return;
      desenharUfs();
      await Promise.all([dados.cli ? 0 : um('cli', lerClientes), dados.novo ? 0 : um('novo', lerNovos), dados.obra ? 0 : um('obra', lerObras), lerCrm()]);
      if (ainda()) { lendo = null; pintar(); }
    })();
    return lendo;
  }

  /* ---------- O que aparece ---------- */
  function camadas() {
    const vistos = new Set(), out = {};
    const junta = l => (l || []).filter(p => { if (!p.cnpj) return true; if (vistos.has(p.cnpj)) return false; vistos.add(p.cnpj); return true; });
    out.cli = junta([...(dados.cli || []), ...crm]);
    out.novo = junta(dados.novo); out.obra = junta(dados.obra);
    out.anp = uf && dados.anp && dados.anp.uf === uf ? junta(dados.anp.l) : [];
    Object.keys(out).forEach(k => { out[k].forEach(p => { const c = p.cnpj && confirmados.get(p.cnpj); if (c) { p.lat = c.lat; p.lng = c.lng; p.aprox = false; } }); });
    return out;
  }
  const passa = p => (!uf || p.uf === uf) && (!cid || chave(p.cidade) === cid) && (!band || bandTxt(p.band) === band);

  /* ---------- Tela ---------- */
  function montar() {
    if (montado) return; montado = true;
    corpo.innerHTML = `<div class="mpgrid">
      <section class="mpquadro"><div id="mpMapa" class="rtmapa mpmapa" role="region" aria-label="Mapa de clientes e postos"></div>
        <button type="button" id="mpVoltar" class="ghost mpvoltar" hidden>‹ Brasil</button>
        <p id="mpAviso" class="mpaviso" role="status" hidden></p></section>
      <div class="mplado">
        <section class="fincard"><div class="mpcab"><h3 id="mpTit"></h3><button type="button" class="linkbtn" id="mpAtual">Atualizar</button></div>
          <label class="mpcampo">Estado<select id="mpUf" aria-label="Estado"></select></label>
          <div class="mpfil" id="mpFil" hidden><label class="mpcampo">Cidade<select id="mpCid"></select></label><label class="mpcampo">Bandeira<select id="mpBand"></select></label></div>
          <div id="mpCam"></div>
          <p class="hint mpleg"><i aria-hidden="true"></i>Ponto vazado: local aproximado, no centro da cidade.</p>
          <div id="mpFora"></div></section>
        <section class="fincard" id="mpRank"></section>
      </div></div>`;
    $('mpUf').addEventListener('change', e => abrirUf(e.target.value));
    $('mpVoltar').addEventListener('click', () => { abrirUf(''); ($('mpUf')._sgBand?.querySelector('button') || $('mpUf')).focus({ preventScroll: true }); });
    $('mpCid').addEventListener('change', e => { cid = e.target.value; pintar(true); });
    $('mpBand').addEventListener('change', e => { band = e.target.value; pintar(true); });
    $('mpCam').addEventListener('change', e => { const k = e.target.dataset.cam; if (!k) return; ligada[k] = e.target.checked; if (k === 'anp' && ligada.anp) garantirAnp(); pintar(); });
    $('mpRank').addEventListener('click', e => { const b = e.target.closest('[data-uf]'); if (b) abrirUf(b.dataset.uf); });
    $('mpAtual').addEventListener('click', () => { if (lendo) return; esquecer(); dados.cli = dados.obra = dados.novo = null; ufConf.clear(); pintar(); carregar(); });
  }
  const aviso = t => { const a = $('mpAviso'); if (a) { a.textContent = t || ''; a.hidden = !t; } };

  function leaflet() { // o mesmo CDN do Roteiro e do Radar
    if (window.L) return Promise.resolve(window.L);
    return leaflet.p ||= new Promise((ok, falha) => {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(css);
      const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
      s.onload = () => ok(window.L); s.onerror = () => { leaflet.p = null; falha(new Error('mapa')); }; document.head.appendChild(s);
    });
  }
  const BR = [[-33.8, -74], [5.3, -34.7]];
  async function criarMapa() {
    if (mapa) { mapa.invalidateSize(); return; }
    let L; try { L = await leaflet(); } catch (e) { aviso('Não consegui carregar o mapa (sem internet?). Os números ao lado continuam valendo.'); return; }
    if (mapa || !aberta()) return;
    tela = L.canvas({ padding: .3 });
    mapa = L.map('mpMapa', { zoomSnap: .25, zoomControl: false, attributionControl: true, dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, minZoom: 2 }).fitBounds(BR);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { minZoom: ZOOM_RUA, maxZoom: 19, attribution: '© OpenStreetMap · postos: ANP' }).addTo(mapa);
    camUf = L.layerGroup().addTo(mapa); rot = L.layerGroup().addTo(mapa); camPts = L.layerGroup().addTo(mapa);
    ctlZoom = L.control.zoom({ position: 'bottomright', zoomInTitle: 'Aproximar', zoomOutTitle: 'Afastar' });
    mapa.on('zoomend', estiloUfs);
    mapa.on('popupopen', e => {
      const el = e.popup.getElement(), p = e.popup._source && e.popup._source.sgP; if (!el || !p) return;
      el.querySelector('[data-rota]')?.addEventListener('click', () => { mapa.closePopup(); window.sgRoteiroAdicionar({ cnpj: p.cnpj, nome: p.nome, cidade: p.cidade, uf: p.uf, bandeira: bandTxt(p.band), lat: p.lat, lng: p.lng, semLocal: !!p.aprox }); });
      el.querySelector('[data-lead]')?.addEventListener('click', ev => window.crmAbrirLead(ev.currentTarget.dataset.lead));
    });
    desenharUfs(); if (uf) enquadrar(); pintar();
  }
  function estiloUfs() {
    if (!camUf) return;
    const perto = mapa.getZoom() >= ZOOM_RUA, vis = ufs();
    camUf.eachLayer(g => g.eachLayer(l => {
      const u = l.sgUf, eu = u === uf, pode = vis.includes(u);
      l.setStyle({ color: eu ? cor('--accent') : cor('--muted'), weight: eu ? 2.5 : 1, opacity: eu ? 1 : .55, fill: true, fillColor: cor(uf && !eu || !pode ? '--bg' : '--surface'), fillOpacity: perto ? 0 : 1 });
    }));
  }
  function desenharUfs() {
    if (!mapa || !geo || !window.L) return;
    const L = window.L; camUf.clearLayers(); rot.clearLayers();
    L.geoJSON(geo, { renderer: tela, onEachFeature: (f, l) => {
      const u = l.sgUf = f.properties.uf;
      l.on('click', () => { if (!uf && ufs().includes(u)) abrirUf(u); }); // com um Estado aberto, toque fora dos pontos não troca de Estado
    } }).addTo(camUf);
    estiloUfs(); rotulos();
  }
  function rotulos() {
    if (!rot || !geo) return; rot.clearLayers(); if (uf) return;
    const L = window.L, vis = ufs();
    camUf.eachLayer(g => g.eachLayer(l => {
      const u = l.sgUf; if (!vis.includes(u) || ['DF', 'SE', 'AL'].includes(u)) return; // pequenos demais para a sigla
      L.marker(centro(l), { interactive: false, keyboard: false, icon: L.divIcon({ className: 'mpsigla', html: u, iconSize: [28, 16] }) }).addTo(rot);
    }));
  }
  // Centro de massa do maior pedaço do Estado
  function centro(l) {
    const c = l.feature.geometry, ps = c.type === 'Polygon' ? [c.coordinates] : c.coordinates, p = ps.map(x => x[0]).sort((a, b) => b.length - a.length)[0];
    let A = 0, X = 0, Y = 0; p.forEach(([a, b], i) => { const [d, e] = p[(i + 1) % p.length], k = a * e - d * b; A += k; X += (a + d) * k; Y += (b + e) * k; });
    return [Y / (3 * A), X / (3 * A)];
  }
  function enquadrar() {
    if (!mapa) return;
    const on = !!uf;
    ['dragging', 'touchZoom', 'scrollWheelZoom', 'doubleClickZoom', 'keyboard'].forEach(k => mapa[k] && mapa[k][on ? 'enable' : 'disable']());
    if (on) ctlZoom.addTo(mapa); else ctlZoom.remove();
    let b = BR; if (on) camUf.eachLayer(g => g.eachLayer(l => { if (l.sgUf === uf) b = l.getBounds(); }));
    mapa.fitBounds(b, { padding: on ? [16, 16] : [6, 6], animate: false });
    estiloUfs(); rotulos();
  }
  function garantirAnp() {
    if (!uf || (dados.anp && dados.anp.uf === uf)) return;
    const u = uf; delete erro.anp;
    lerAnp(u).then(r => { if (uf === u) { dados.anp = r; pintar(); } }).catch(() => { if (uf === u) { erro.anp = 'não carregou'; pintar(); } });
  }
  function abrirUf(u) {
    if (u && !ufs().includes(u)) return;
    uf = u; cid = band = ''; dados.anp = null; ligada.anp = false;
    if (mapa) mapa.closePopup();
    enquadrar(); pintar();
    if (u) { garantirAnp(); lerConfirmados(u).then(() => { if (uf === u) pintar(); }); }
  }

  function ficha(p, k) {
    const s = window.crmSituacoes && p.cnpj ? sits().get(p.cnpj) : null, leadId = p.leadId || (s && s.leadId) || '';
    const chips = [`<span class="mpc-${k}">${CAM[k].ficha}</span>`, k !== 'cli' && s ? `<span class="s-${s.sit}">${esc(s.etapa)}</span>` : k !== 'cli' ? '<span class="s-nunca">Nunca contatado</span>' : '', p.band ? `<span>${esc(bandTxt(p.band))}</span>` : ''].filter(Boolean).join('');
    const br = p.desde ? p.desde.split('-').reverse().join('/') : '';
    return `<div class="rtpop"><b>${esc(p.nome || '(sem nome)')}</b><small>${esc([p.cidade, p.uf].filter(Boolean).join(' - '))}${p.rede ? ' · ' + esc(p.rede) : ''}</small><span class="rtchips">${chips}</span>
      ${br ? `<small>${k === 'novo' ? 'Na ANP desde' : 'Última publicação em'} ${br}</small>` : ''}${p.aprox ? '<small>Local aproximado: centro da cidade.</small>' : ''}
      ${window.sgRoteiroAdicionar && !oculto('tabRot') ? '<button type="button" class="primary" data-rota>Adicionar ao roteiro</button>' : ''}${leadId && window.crmAbrirLead && !oculto('tabCrm') ? `<button type="button" class="ghost" data-lead="${esc(leadId)}">Ver lead</button>` : ''}</div>`;
  }
  let sitsC = null; const sits = () => sitsC || (sitsC = window.crmSituacoes());

  function pintar(enq) {
    if (!montado || !perfil || !aberta()) return;
    const c = camadas(), f = {}, fora = {};
    Object.keys(CAM).forEach(k => { f[k] = c[k].filter(passa); fora[k] = f[k].filter(p => p.lat == null); });
    painel(c, f, fora);
    if (!mapa || !window.L) return;
    const L = window.L, r = uf ? 5.5 : innerWidth < 720 ? 1.8 : 2.6, borda = cor('--surface');
    const id = ++vez; camPts.clearLayers();
    const pts = [];
    // de baixo para cima: os clientes e as oportunidades ficam por cima dos outros postos
    ['anp', 'cli', 'obra', 'novo'].forEach(k => {
      if (!ligada[k] || (k === 'anp' && !uf)) return;
      const x = cor(CAM[k].cor);
      f[k].forEach(p => {
        if (p.lat == null || id !== vez) return;
        const m = L.circleMarker([p.lat, p.lng], p.aprox ? { renderer: tela, interactive: !!uf, radius: r, color: x, weight: uf ? 2 : 1.2, fillColor: borda, fillOpacity: uf ? .85 : 0 }
          : { renderer: tela, interactive: !!uf, radius: k === 'anp' ? r - 1 : r, color: borda, weight: uf ? 1 : .5, fillColor: x, fillOpacity: k === 'anp' ? .7 : .95 });
        m.sgP = p; if (uf) m.bindPopup(() => ficha(p, k), { minWidth: 220, maxWidth: 260, autoPanPaddingTopLeft: [10, 68], autoPanPaddingBottomRight: [10, 10] });
        camPts.addLayer(m); pts.push([p.lat, p.lng]);
      });
    });
    if (enq) { if ((cid || band) && pts.length) mapa.fitBounds(pts, { padding: [30, 30], maxZoom: 13, animate: false }); else enquadrar(); }
  }

  const bandUf = u => window.sgBandeirasHtml ? window.sgBandeirasHtml([u]) || '<span class="sgbands"></span>' : '<span class="sgbands"></span>';
  function painel(c, f, fora) {
    const vis = ufs();
    $('mpTit').textContent = uf ? NOMES[uf] : 'Mostrar no mapa';
    $('mpVoltar').hidden = !uf; $('mpFil').hidden = !uf;
    // Lista com a bandeira de cada Estado (sel-bandeiras.js). Só remonta quando muda, para não perder o foco com a lista aberta
    const selUf = $('mpUf'), marcaUf = uf + '|' + vis;
    if (selUf.dataset.m !== marcaUf) {
      selUf.dataset.m = marcaUf;
      selUf.innerHTML = `<option value="">${meus ? 'Todos os meus Estados' : 'Brasil inteiro'}</option>` + vis.map(u => `<option value="${u}" data-ufs="${u}"${u === uf ? ' selected' : ''}>${NOMES[u]}</option>`).join('');
      if (window.sgSelBandeiras) { window.sgSelBandeiras(selUf); selUf._sgBand.querySelector('button').setAttribute('aria-label', 'Estado: ' + selUf.selectedOptions[0].textContent); }
    }
    if (uf) {
      const doUf = Object.values(c).flat().filter(p => p.uf === uf), cs = new Map(), bs = new Set();
      doUf.forEach(p => { if (p.cidade && !cs.has(chave(p.cidade))) cs.set(chave(p.cidade), p.cidade); const b = bandTxt(p.band); if (b) bs.add(b); });
      const ops = (l, v, t) => `<option value="">${t}</option>` + l.map(([k, n]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(n)}</option>`).join('');
      $('mpCid').innerHTML = ops([...cs].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')), cid, 'Todas as cidades');
      $('mpBand').innerHTML = ops([...bs].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(b => [b, b]), band, 'Todas as bandeiras');
    }
    const foco = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.cam : '';
    $('mpCam').innerHTML = Object.entries(CAM).map(([k, m]) => {
      const off = k === 'anp' && !uf, falta = k === 'anp' ? uf && !(dados.anp && dados.anp.uf === uf) : !dados[k];
      const n = erro[k] ? `<em>${esc(erro[k])}</em>` : off ? '' : falta ? '<em>carregando…</em>' : `<b>${nf(f[k].length - fora[k].length)}</b>`;
      const sub = k === 'anp' ? (uf ? '' : 'abra um Estado para ver') : m.sub;
      return `<label class="mpcam${off ? ' off' : ''}"><input type="checkbox" data-cam="${k}"${ligada[k] && !off ? ' checked' : ''}${off ? ' disabled' : ''}><i class="mpc-${k}" aria-hidden="true"></i><span>${m.nome}${sub ? `<small>${sub}</small>` : ''}</span>${n}</label>`;
    }).join('');
    if (foco) $('mpCam').querySelector(`[data-cam="${foco}"]`)?.focus({ preventScroll: true });
    const sem = ['cli', 'novo', 'obra', ...(uf && ligada.anp ? ['anp'] : [])].flatMap(k => fora[k].map(p => ({ ...p, k })));
    const abertoDet = $('mpFora').querySelector('details')?.open;
    $('mpFora').innerHTML = sem.length ? `<details class="mpfora"${abertoDet ? ' open' : ''}><summary>${nf(sem.length)} fora do mapa, sem cidade reconhecida</summary><ul>${sem.slice(0, 100).map(p => `<li><b>${esc(p.nome || '(sem nome)')}</b><small>${esc([CAM[p.k].ficha, p.cidade, p.uf].filter(Boolean).join(' · '))}</small></li>`).join('')}</ul>${sem.length > 100 ? `<p class="hint">e mais ${nf(sem.length - 100)}</p>` : ''}</details>` : '';
    // Clientes por Estado (Brasil) ou por cidade (Estado aberto)
    const cont = new Map(); (uf ? c.cli.filter(p => p.uf === uf) : c.cli).forEach(p => { const k = uf ? p.cidade : p.uf; if (k) cont.set(k, (cont.get(k) || 0) + 1); });
    const top = [...cont].sort((a, b) => b[1] - a[1]).slice(0, 8), mx = top.length ? top[0][1] : 1;
    $('mpRank').hidden = !top.length;
    $('mpRank').innerHTML = `<h3>Clientes por ${uf ? 'cidade' : 'Estado'}</h3>` + top.map(([k, n]) => uf ? `<div class="mprk cid"><span>${esc(k)}</span><b>${nf(n)}</b></div>`
      : `<button type="button" class="mprk" data-uf="${esc(k)}" aria-label="${esc(NOMES[k] || k)}: ${nf(n)} clientes. Abrir no mapa">${bandUf(k)}<span>${esc(k)}</span><i style="width:${Math.max(3, n / mx * 100)}%"></i><b>${nf(n)}</b></button>`).join('');
  }

  /* ---------- Entrada, saída e tema ---------- */
  function abrir() {
    if (!perfil) return;
    montar(); aviso('');
    if (meus && !meus.length) { aviso('Nenhum Estado de atuação na sua revenda. Peça ao administrador para marcar os Estados em Administração › Revendas.'); }
    else if (meus && meus.length === 1 && !uf) uf = meus[0];
    pintar(); criarMapa();
    Promise.resolve(carregar()).then(() => { if (uf) { garantirAnp(); lerConfirmados(uf).then(() => pintar()); } });
  }
  function limpar() {
    ger++;
    dados = { cli: null, novo: null, obra: null, anp: null }; erro = {}; crm = []; lendo = null; sitsC = null; confirmados.clear(); ufConf.clear(); uf = cid = band = '';
    ligada = { cli: true, novo: true, obra: true, anp: false };
    if (mapa) { mapa.remove(); mapa = null; } montado = false; corpo.innerHTML = '';
  }
  window.addEventListener('shotgun-crm', e => {
    const d = e.detail || {}; if (!d.perfil) return;
    const novos = d.admin ? null : (Array.isArray(d.perfil.estados) ? d.perfil.estados : []).map(u => String(u).toUpperCase());
    if (!perfil || perfil.uid !== d.perfil.uid || String(novos) !== String(meus)) limpar();
    ({ F, db, perfil } = d); meus = novos;
    if (aberta()) abrir();
  });
  window.addEventListener('argo-sair', () => { limpar(); esquecer(); perfil = null; });
  let tc = null;
  window.addEventListener('crm-dados', () => { sitsC = null; if (!aberta() || !perfil || !cidades) return; clearTimeout(tc); tc = setTimeout(() => lerCrm().then(() => pintar()), 400); });
  new MutationObserver(() => { if (aberta()) abrir(); }).observe(vista, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(() => { if (mapa && aberta()) { estiloUfs(); pintar(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  let tr = null, larg = 0;
  window.addEventListener('resize', () => { if (!mapa || !aberta() || innerWidth === larg) return; larg = innerWidth; clearTimeout(tr); tr = setTimeout(() => { mapa.invalidateSize(); if (!uf) enquadrar(); }, 200); });
})();
