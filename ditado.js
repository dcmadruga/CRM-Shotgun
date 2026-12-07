/* Ditado por voz (1.12.63): botão "Ditar" logo abaixo de cada campo de texto grande (textarea) do app.
   Usa o reconhecimento de voz do próprio navegador (Web Speech API, em português do Brasil): Chrome e Edge no computador,
   Chrome no Android e Safari no iPhone. Onde o navegador não oferece, o botão não aparece.
   O texto falado entra no ponto do cursor (ou no fim) e dispara "input", como se a pessoa tivesse digitado.
   Para um campo não ter o botão: data-noditado. Campo de uma linha (input) que deve ter o botão: data-ditar (1.12.06.040). */
(function () {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;
  const css = document.createElement('style');
  css.textContent = `.ditbar{display:flex;justify-content:flex-end;margin-top:4px}
.ditbt{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line,#ccc);border-radius:999px;background:var(--field,#fff);color:var(--fg,#222);font:inherit;font-size:12px;font-weight:600;padding:4px 12px;min-height:0;cursor:pointer}
.ditbt svg{flex:none}
.ditbt.on{border-color:#c53030;color:#c53030;background:color-mix(in srgb,#c53030 10%,var(--field,#fff))}
.ditbt.on .ditdot{width:8px;height:8px;border-radius:50%;background:#c53030;animation:ditpis 1s infinite}
@keyframes ditpis{50%{opacity:.25}}
.ditbar[hidden]{display:none}`;
  document.head.appendChild(css);
  const MIC = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg>';
  let rec = null, alvo = null, botao = null;

  function parar() { if (rec) { try { rec.stop(); } catch (e) {} } }
  function pintar(b, on) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.innerHTML = on ? '<span class="ditdot" aria-hidden="true"></span>Ouvindo… toque para parar' : MIC + 'Ditar'; }
  function inserir(ta, txt) {
    txt = txt.trim(); if (!txt) return;
    const v = ta.value, ini = document.activeElement === ta && ta.selectionStart != null ? ta.selectionStart : v.length, fim = document.activeElement === ta && ta.selectionEnd != null ? ta.selectionEnd : v.length;
    const antes = v.slice(0, ini), depois = v.slice(fim), sep = antes && !/[\s\n]$/.test(antes) ? ' ' : '';
    if (/[.!?]\s*$|^\s*$/.test(antes)) txt = txt.charAt(0).toUpperCase() + txt.slice(1);
    ta.value = antes + sep + txt + (depois && !/^\s/.test(depois) ? ' ' : '') + depois;
    const pos = (antes + sep + txt).length; try { ta.setSelectionRange(pos, pos); } catch (e) {}
    ta.dispatchEvent(new Event('input', { bubbles: true })); ta.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function comecar(ta, b) {
    if (rec) { const mesmo = alvo === ta; parar(); if (mesmo) return; }
    rec = new SR(); rec.lang = 'pt-BR'; rec.continuous = true; rec.interimResults = false;
    alvo = ta; botao = b; pintar(b, true); ta.focus();
    rec.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) inserir(ta, e.results[i][0].transcript); };
    rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') alert('O navegador não deixou usar o microfone. Libere o microfone para este site e tente de novo.'); };
    rec.onend = () => { if (botao) pintar(botao, false); rec = null; alvo = null; botao = null; };
    try { rec.start(); } catch (e) { pintar(b, false); rec = null; }
  }
  function ligar(ta) {
    if (ta.dataset.ditado || ta.hasAttribute('data-noditado') || !ta.parentNode) return;
    ta.dataset.ditado = '1';
    const bar = document.createElement('div'); bar.className = 'ditbar';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ditbt'; b.title = 'Falar em vez de digitar (o texto entra neste campo)'; pintar(b, false);
    b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); comecar(ta, b); });
    bar.appendChild(b); ta.insertAdjacentElement('afterend', bar);
    const vis = () => { bar.hidden = ta.disabled || ta.readOnly || ta.hidden; };
    vis(); new MutationObserver(vis).observe(ta, { attributes: true, attributeFilter: ['disabled', 'readonly', 'hidden'] });
  }
  const SEL = 'textarea, input[data-ditar]';
  const varrer = raiz => { if (raiz.matches && raiz.matches(SEL)) ligar(raiz); if (raiz.querySelectorAll) raiz.querySelectorAll(SEL).forEach(ligar); };
  const iniciar = () => { varrer(document.body); new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) varrer(n); }))).observe(document.body, { childList: true, subtree: true }); };
  if (document.body) iniciar(); else document.addEventListener('DOMContentLoaded', iniciar);
  document.addEventListener('visibilitychange', () => { if (document.hidden) parar(); });
  window.addEventListener('close', parar, true);
})();
