// Logo das telas do cliente (Pré-Contrato, Aprovar proposta, Contrato/aceite).
// Sempre o logo atual: o "Logo do PDF" dos Parâmetros, que o app do ADM espelha em publico/marca.
// Mostra na hora o último logo visto neste aparelho e confere o atual no servidor; sem logo publicado, fica o padrão do app.
(function () {
  const CACHE = 'sg-marca-cliente', PADRAO = 'icons/argo-192.png';
  const imgs = () => document.querySelectorAll('img[data-marca]');
  // 1.13.4: prepara o logo antes de mostrar. (1) Corta a margem transparente: um logo de 239x256 com o desenho só numa faixa do meio
  // ficava minúsculo na caixa de 40px. (2) A proporção vem do desenho que sobrou (não do tamanho gravado, que pode faltar).
  // (3) Diz se o desenho é escuro sobre fundo transparente: só esse precisa de fundo branco no cabeçalho escuro.
  const prep = {};
  const preparar = src => prep[src] || (prep[src] = new Promise(ok => {
    const im = new Image();
    im.onload = () => {
      try {
        const W = im.naturalWidth, H = im.naturalHeight; if (!W || !H) return ok({ src, w: W, h: H });
        const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
        const d = g.getImageData(0, 0, W, H).data;
        let x0 = W, y0 = H, x1 = -1, y1 = -1, transp = 0, n = 0, lum = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4, a = d[i + 3];
          if (a < 250) transp++;
          if (a <= 16) continue;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          n += a; lum += a * (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
        }
        if (x1 < 0) return ok({ src, w: W, h: H });
        const temTransp = transp > W * H * 0.02, escuro = temTransp && n > 0 && lum / n < 0.45;
        const w = x1 - x0 + 1, h = y1 - y0 + 1;
        if (w === W && h === H) return ok({ src, w, h, escuro });
        const pad = Math.round(Math.max(w, h) * 0.04), o = document.createElement('canvas');
        o.width = w + pad * 2; o.height = h + pad * 2; o.getContext('2d').drawImage(c, x0, y0, w, h, pad, pad, w, h);
        ok({ src: o.toDataURL('image/png'), w: o.width, h: o.height, escuro });
      } catch (_) { ok({ src, w: im.naturalWidth, h: im.naturalHeight }); }
    };
    im.onerror = () => ok({ src });
    im.src = src;
  }));
  const larga = p => !!(p.w && p.h && p.w > p.h * 1.3);
  let vez = 0;
  const aplicar = async m => {
    const orig = (m && m.logo) || PADRAO, eu = ++vez, p = await preparar(orig);
    if (eu !== vez) return; // chegou um logo mais novo enquanto este era preparado
    imgs().forEach(img => {
      if (img.getAttribute('src') !== p.src) img.src = p.src;
      // logo largo ocupa mais espaço na horizontal, sem distorcer
      img.classList.toggle('marca-larga', larga(p));
      img.style.visibility = '';
    });
    limitarRev();
    const ic = document.querySelector('link[rel="icon"]');
    if (ic && ic.getAttribute('href') !== orig) ic.href = orig;
  };
  let cache = null;
  try { cache = JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch (_) { cache = null; }
  if (cache) aplicar(cache);
  const buscar = async () => {
    const C = window.FIREBASE_CONFIG || {};
    if (!C.apiKey || !C.projectId) return aplicar(cache);
    try {
      const ctl = typeof AbortController === 'function' ? new AbortController() : null, t = ctl && setTimeout(() => ctl.abort(), 8000);
      const r = await fetch(`https://firestore.googleapis.com/v1/projects/${C.projectId}/databases/(default)/documents/publico/marca?key=${C.apiKey}`, ctl ? { signal: ctl.signal } : {});
      if (t) clearTimeout(t);
      if (r.status === 404) { try { localStorage.removeItem(CACHE); } catch (_) {} return aplicar(null); }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const f = (await r.json()).fields || {}, val = k => f[k] ? (f[k].stringValue ?? f[k].integerValue ?? f[k].doubleValue ?? '') : '';
      const m = { logo: /^data:image\/(png|jpeg|webp);base64,/.test(val('logo')) ? val('logo') : '', logoW: Number(val('logoW')) || 0, logoH: Number(val('logoH')) || 0 };
      try { localStorage.setItem(CACHE, JSON.stringify(m)); } catch (_) {}
      aplicar(m);
    } catch (_) { aplicar(cache); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buscar); else buscar();

  // 1.12.74: logo da revenda ao lado do logo principal, separado por um fio. Vem da própria proposta (propostas/{id}/arquivo/marca,
  // gravado quando a proposta é salva). O id é o começo do endereço depois do # (aprovar, contrato, complementar)
  const revenda = async () => {
    const C = window.FIREBASE_CONFIG || {}, id = (decodeURIComponent(location.hash.slice(1)).split(/[\/?&]/)[0] || '').trim();
    const previa = window.sgMarcaPrevia; // prévia no cadastro da revenda (logo-previa.js): o logo vem pronto, sem proposta
    if (!previa && (!C.apiKey || !C.projectId || !/^[A-Za-z0-9]{15,40}$/.test(id))) return;
    try {
      let logo = previa ? previa.logo || '' : '';
      if (!previa) {
        const r = await fetch(`https://firestore.googleapis.com/v1/projects/${C.projectId}/databases/(default)/documents/propostas/${id}/arquivo/marca?key=${C.apiKey}`);
        if (!r.ok) return;
        const f = (await r.json()).fields || {}; logo = f.logo && f.logo.stringValue || '';
      }
      if (!/^data:image\/(png|jpeg|webp);base64,/.test(logo)) return;
      // 1.13.4: o fundo branco era fixo e apagava logos claros feitos para fundo escuro (ex.: letras brancas com detalhe laranja,
      // sobrava só o detalhe). Agora o logo fica direto no cabeçalho escuro, como no PDF; a caixa branca só entra quando o desenho é
      // escuro sobre fundo transparente (sumiria no escuro). Margem transparente cortada e proporção medida no próprio desenho.
      const p = await preparar(logo);
      if (!document.getElementById('sgMarcaCss')) { const st = document.createElement('style'); st.id = 'sgMarcaCss'; st.textContent = '.sgmarcasep{width:1px;align-self:stretch;min-height:30px;margin:4px 0;background:currentColor;opacity:.35;flex:none}header img.sgmarcarev{height:40px;width:auto;max-width:150px;object-fit:contain;flex:none;border-radius:6px;background:none;padding:0}header img.sgmarcarev.quad{width:40px}header img.sgmarcarev.fundo{background:#fff;padding:3px 6px;box-sizing:border-box}@media(max-width:520px){header img.sgmarcarev{height:32px;max-width:96px}header img.sgmarcarev.quad{width:32px}}'; document.head.appendChild(st); }
      imgs().forEach(img => { if (img.nextElementSibling && img.nextElementSibling.classList.contains('sgmarcasep')) return; const sep = document.createElement('span'); sep.className = 'sgmarcasep'; const ri = document.createElement('img'); ri.className = 'sgmarcarev'; ri.alt = 'Logo da revenda'; ri.src = p.src; ri.__p = p; if (p.w && p.h && p.w <= p.h * 1.3) ri.classList.add('quad'); if (p.escuro) ri.classList.add('fundo'); img.after(sep, ri); img.addEventListener('load', limitarRev); });
      limitarRev();
    } catch (_) {}
  };
  // 1.12.10.021: o logo da revenda nunca fica maior que o da Argo: cabe dentro da largura e da altura em que o logo da Argo aparece
  function limitarRev() {
    document.querySelectorAll('img.sgmarcarev').forEach(ri => {
      const a = ri.previousElementSibling && ri.previousElementSibling.previousElementSibling, p = ri.__p;
      if (!a || !p || !p.w || !p.h) return;
      ri.style.width = ri.style.height = ''; // mede o logo da Argo e o espaço da revenda sem o ajuste anterior
      const ra = a.getBoundingClientRect(), rr = ri.getBoundingClientRect();
      if (!ra.width || !ra.height || a.style.visibility === 'hidden') return;
      // tamanho do desenho da Argo dentro da caixa (object-fit: contain)
      const an = a.naturalWidth && a.naturalHeight ? Math.min(ra.width / a.naturalWidth, ra.height / a.naturalHeight) : 1;
      const aw = a.naturalWidth ? a.naturalWidth * an : ra.width, ah = a.naturalHeight ? a.naturalHeight * an : ra.height;
      const k = Math.min(aw / p.w, ah / p.h, (rr.height || ah) / p.h), w = Math.round(p.w * k), h = Math.round(p.h * k);
      ri.style.width = w + 'px'; ri.style.height = h + 'px';
    });
  }
  addEventListener('resize', limitarRev);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', revenda); else revenda();
})();
