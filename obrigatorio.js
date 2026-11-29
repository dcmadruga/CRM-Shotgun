// Campo obrigatório faltando (ou com valor inválido): o mesmo comportamento em todas as telas.
// sgFalta(campo, opções) rola até o campo, põe o cursor nele, pisca um contorno vermelho e escreve embaixo
// "Falta preencher: <nome do campo>." (ou a mensagem dada). O destaque some quando a pessoa mexe no campo.
//   campo: o elemento ou o id dele. Pode ser um grupo de botões (o cursor vai no primeiro botão).
//   opções: { nome: 'Rótulo do campo', msg: 'Texto da nota embaixo do campo', rolar: true }
// Devolve false, para usar como `return sgFalta(el)` dentro de quem valida.
(function () {
  if (window.sgFalta) return;
  const CSS = `
.sg-falta{border-color:var(--danger,#DC2626)!important;box-shadow:0 0 0 1px var(--danger,#DC2626)!important;background-color:color-mix(in srgb,var(--danger,#DC2626) 7%,var(--field,transparent))}
.sg-faltamsg{display:block;color:var(--danger,#DC2626);font-size:12px;font-weight:600;line-height:1.35;margin-top:4px;text-align:left;white-space:normal;letter-spacing:0;text-transform:none}
.sg-faltapisca{animation:sgFaltaPisca 1.2s ease-out 2}
@keyframes sgFaltaPisca{from{box-shadow:0 0 0 5px color-mix(in srgb,var(--danger,#DC2626) 45%,transparent)}to{box-shadow:0 0 0 1px var(--danger,#DC2626)}}
@media (prefers-reduced-motion:reduce){.sg-faltapisca{animation:none}}`;
  const poeCss = () => { if (document.getElementById('sgFaltaCss')) return; const s = document.createElement('style'); s.id = 'sgFaltaCss'; s.textContent = CSS; document.head.appendChild(s); };
  const limpo = t => String(t || '').replace(/\*/g, '').replace(/\s+/g, ' ').replace(/[:\s]+$/, '').trim();
  // Nome do campo: o rótulo (label), senão aria-label, senão placeholder
  function nomeDe(el) {
    const lab = (el.labels && el.labels[0]) || el.closest('label');
    if (lab) {
      const sp = lab.querySelector(':scope > span');
      if (sp && limpo(sp.textContent)) return limpo(sp.textContent);
      const c = lab.cloneNode(true); c.querySelectorAll('input,select,textarea,button,small,datalist,.sg-faltamsg').forEach(x => x.remove());
      if (limpo(c.textContent)) return limpo(c.textContent);
    }
    return limpo(el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder') || '');
  }
  window.sgFalta = function (campo, o) {
    o = o || {};
    let el = typeof campo === 'string' ? document.getElementById(campo) : campo;
    if (!el) return false;
    // caixa de marcar: destaca a linha inteira (o label) e põe a nota embaixo dela
    const marcar = el.matches('input[type=checkbox],input[type=radio]') ? el : null;
    if (marcar && marcar.closest('label')) el = marcar.closest('label');
    poeCss();
    const foco = marcar || (el.matches('input,select,textarea,button,[tabindex]') ? el : el.querySelector('input:not([type=hidden]),select,textarea,button,[tabindex]'));
    // nota embaixo: dentro do label (no fim) ou logo depois do campo; uma de cada vez
    document.querySelectorAll('.sg-faltamsg').forEach(x => x.remove());
    const nome = o.nome || nomeDe(foco || el);
    const m = document.createElement('small'); m.className = 'sg-faltamsg'; m.setAttribute('role', 'alert');
    m.textContent = o.msg || (nome ? 'Falta preencher: ' + nome + '.' : 'Falta preencher este campo.');
    const lab = el.closest('label');
    if (lab && lab !== el) lab.appendChild(m); else el.after(m);
    el.classList.add('sg-falta');
    el.classList.remove('sg-faltapisca'); void el.offsetWidth; el.classList.add('sg-faltapisca');
    const tira = () => { m.remove(); el.classList.remove('sg-falta', 'sg-faltapisca'); el.removeEventListener('input', tira); el.removeEventListener('change', tira); el.removeEventListener('click', tiraClique); };
    const tiraClique = e => { if (e.target.closest('button')) tira(); };
    el.addEventListener('input', tira); el.addEventListener('change', tira);
    if (marcar) marcar.addEventListener('change', tira, { once: true });
    else if (el !== foco) el.addEventListener('click', tiraClique);
    if (o.rolar !== false) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (foco && foco.focus) foco.focus({ preventScroll: true });
    return false;
  };
  window.sgFaltaLimpar = function (raiz) { (raiz || document).querySelectorAll('.sg-faltamsg').forEach(x => x.remove()); (raiz || document).querySelectorAll('.sg-falta').forEach(x => x.classList.remove('sg-falta', 'sg-faltapisca')); };
})();
