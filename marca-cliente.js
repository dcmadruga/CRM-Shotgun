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
})();
