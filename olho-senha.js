// Campo de senha com botão de olho: a senha fica oculta e o olho mostra / esconde.
// Uso: olhoSenha('<input type="password" ...>') devolve o campo dentro da caixa com o botão.
// O clique é tratado aqui mesmo (delegado no documento), então serve para campos desenhados depois.
(function () {
  const ICO = {
    ver: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
    ocultar: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.9 4.2A10 10 0 0 1 12 4c6.5 0 10 8 10 8a17 17 0 0 1-2.2 3.2M6.6 6.6C3.9 8.4 2 12 2 12s3.5 8 10 8a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M2 2l20 20"/></svg>'
  };
  const css = '.olhow{position:relative;display:inline-block;width:100%;max-width:260px;vertical-align:middle}.olhow input{width:100%;box-sizing:border-box;padding-right:42px!important}'
    + '.olhow .olhobt{position:absolute;right:2px;top:50%;transform:translateY(-50%);width:38px;height:34px;display:grid;place-items:center;background:none;border:0;border-radius:6px;padding:0;min-height:0;color:var(--muted,#6b6475);cursor:pointer}'
    + '.olhow .olhobt:hover,.olhow .olhobt[aria-pressed=true]{color:var(--accent-text,var(--sg-laranja,#FF6A00))}.olhow .olhobt:focus-visible{outline:2px solid var(--sg-laranja,#FF6A00);outline-offset:1px}';
  function estilo() { if (document.getElementById('olhoCss')) return; const s = document.createElement('style'); s.id = 'olhoCss'; s.textContent = css; document.head.appendChild(s); }
  if (document.head) estilo(); else document.addEventListener('DOMContentLoaded', estilo);
  window.olhoSenha = inputHtml => `<span class="olhow">${inputHtml}<button type="button" class="olhobt" data-olho aria-label="Mostrar senha" aria-pressed="false" title="Mostrar senha">${ICO.ver}</button></span>`;
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-olho]'); if (!b || !b.closest('.olhow')) return;
    e.preventDefault(); e.stopPropagation(); // dentro de um <label>, o clique não pode abrir outra coisa
    const inp = b.parentNode.querySelector('input'); if (!inp) return;
    const ver = inp.type === 'password'; inp.type = ver ? 'text' : 'password';
    b.setAttribute('aria-pressed', String(ver)); b.setAttribute('aria-label', ver ? 'Ocultar senha' : 'Mostrar senha'); b.title = b.getAttribute('aria-label'); b.innerHTML = ver ? ICO.ocultar : ICO.ver;
    inp.focus();
  }, true);
})();
