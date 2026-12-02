// Logo das telas do cliente (Pré-Contrato, Aprovar proposta, Contrato/aceite).
// Sempre o logo atual: o "Logo do PDF" dos Parâmetros, que o app do ADM espelha em publico/marca.
// Mostra na hora o último logo visto neste aparelho e confere o atual no servidor; sem logo publicado, fica o padrão do app.
(function () {
  const CACHE = 'sg-marca-cliente', PADRAO = 'icons/argo-192.png';
  const imgs = () => document.querySelectorAll('img[data-marca]');
  const aplicar = m => {
    const src = (m && m.logo) || PADRAO;
    imgs().forEach(img => {
      if (img.getAttribute('src') !== src) img.src = src;
      // proporção do logo cadastrado: logo largo ocupa mais espaço na horizontal, sem distorcer
      img.classList.toggle('marca-larga', !!(m && m.logo && Number(m.logoW) > Number(m.logoH) * 1.3));
      img.style.visibility = '';
    });
    const ic = document.querySelector('link[rel="icon"]');
    if (ic && ic.getAttribute('href') !== src) ic.href = src;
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
    if (!C.apiKey || !C.projectId || !/^[A-Za-z0-9]{15,40}$/.test(id)) return;
    try {
      const r = await fetch(`https://firestore.googleapis.com/v1/projects/${C.projectId}/databases/(default)/documents/propostas/${id}/arquivo/marca?key=${C.apiKey}`);
      if (!r.ok) return;
      const f = (await r.json()).fields || {}, logo = f.logo && f.logo.stringValue || '';
      if (!/^data:image\/(png|jpeg|webp);base64,/.test(logo)) return;
      const w = Number(f.w && (f.w.integerValue || f.w.doubleValue)) || 0, h = Number(f.h && (f.h.integerValue || f.h.doubleValue)) || 0;
      if (!document.getElementById('sgMarcaCss')) { const st = document.createElement('style'); st.id = 'sgMarcaCss'; st.textContent = '.sgmarcasep{width:1px;align-self:stretch;min-height:30px;margin:4px 0;background:currentColor;opacity:.35;flex:none}img.sgmarcarev{height:40px;width:auto;max-width:150px;object-fit:contain;flex:none;background:#fff;border-radius:6px;padding:2px 6px}@media(max-width:520px){img.sgmarcarev{height:32px;max-width:96px}}'; document.head.appendChild(st); }
      imgs().forEach(img => { if (img.nextElementSibling && img.nextElementSibling.classList.contains('sgmarcasep')) return; const sep = document.createElement('span'); sep.className = 'sgmarcasep'; const ri = document.createElement('img'); ri.className = 'sgmarcarev'; ri.alt = 'Logo da revenda'; ri.src = logo; if (w && h && w <= h * 1.3) ri.style.width = '40px'; img.after(sep, ri); });
    } catch (_) {}
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', revenda); else revenda();
})();
