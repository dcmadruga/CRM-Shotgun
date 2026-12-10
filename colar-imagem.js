// Colar imagem nos campos de anexo (26.12.06.006): além de "Escolher arquivos", a imagem que está na área de transferência
// (Print Screen, "Copiar imagem" do navegador, recorte do Windows) entra pelo botão "Colar imagem" ou com Ctrl+V
// com o campo selecionado (clicar no quadro do campo). Arquivo copiado no Explorador também entra pelo Ctrl+V.
// Não tem tratamento próprio de arquivo: entrega os arquivos ao <input type=file data-anxin> do campo e dispara o "change",
// então valem as mesmas regras do Escolher arquivos (10 MB, tipos aceitos, um certificado por CNPJ, miniatura).
// Uso: colarBotao() devolve o HTML do botão; o campo precisa ser um [data-anx] com o input[data-anxin] dentro.
(function () {
  const css = '.colarbt{display:inline-flex;align-items:center;gap:6px;cursor:pointer;background:none;font:inherit}'
    + '.colarbt svg{width:15px;height:15px;flex:none}'
    + '.colarmsg{display:block;font-size:12.5px;font-weight:500;color:var(--muted)}.colarmsg.ok{color:var(--ok-text,#2f8f57)}.colarmsg.bad{color:var(--danger)}'
    + '[data-anx].colarfoco{outline:2px dashed var(--accent,#652C90);outline-offset:4px;border-radius:8px}'
    + '[data-anx]:focus{outline:none}[data-anx]:focus-visible{outline:2px dashed var(--accent,#652C90);outline-offset:4px;border-radius:8px}';
  function estilo() { if (document.getElementById('colarCss')) return; const s = document.createElement('style'); s.id = 'colarCss'; s.textContent = css; document.head.appendChild(s); }
  if (document.head) estilo(); else document.addEventListener('DOMContentLoaded', estilo);
  const ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>';
  window.colarBotao = (cls = '') => `<button type="button" class="colarbt ${cls}" data-colar title="Colar a imagem copiada (Ctrl+V)">${ICO}Colar imagem</button>`;
  // Campo de imagem: sem "accept" (aceita tudo) ou com imagem no accept
  window.colarAceita = accept => !accept || /image|\.png|\.jpe?g|\.gif|\.webp|\.bmp/i.test(accept);
  // Certificado digital (.pfx) não vem de imagem: o campo fica só com Escolher arquivos (1.12.09.012)
  window.colarCert = (label, accept) => /certificad/i.test(label || '') || /\.pfx|\.p12|pkcs12/i.test(accept || '');
  window.colarNoCampo = (label, accept) => !!window.colarBotao && window.colarAceita(accept) && !window.colarCert(label, accept);

  const p2 = n => String(n).padStart(2, '0');
  const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/bmp': 'bmp', 'image/svg+xml': 'svg' };
  function nomeColado(tipo, i) {
    const d = new Date();
    return `imagem-colada-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}${i ? '-' + (i + 1) : ''}.${EXT[tipo] || 'png'}`;
  }
  // Imagem da área de transferência chega como "image.png" (ou sem nome): ganha um nome com data e hora
  const nomear = (b, i) => b.name && !/^image\.(png|jpe?g|gif|bmp|webp)$/i.test(b.name) ? b : new File([b], nomeColado(b.type, i), { type: b.type || 'image/png', lastModified: Date.now() });
  const campoDe = el => el && el.closest && el.closest('[data-anx]');
  const inputDe = box => box && box.querySelector('input[type=file][data-anxin]');
  // Campo só leitura (Pré TASK em consulta) esconde o botão: aí também não cola
  const liberado = box => { const b = box.querySelector('[data-colar]'); return !!b && b.offsetParent !== null && !b.disabled; };
  function aviso(box, txt, tipo) {
    const b = box.querySelector('[data-colar]'); if (!b) return;
    let m = box.querySelector('.colarmsg'); if (!m) { m = document.createElement('small'); m.className = 'colarmsg'; m.setAttribute('role', 'status'); (b.parentElement.matches('label') ? b : b.parentElement).after(m); }
    m.className = 'colarmsg' + (tipo ? ' ' + tipo : ''); m.textContent = txt; clearTimeout(m._t); m._t = setTimeout(() => m.remove(), tipo === 'bad' ? 9000 : 5000);
  }
  function entregar(box, arqs) {
    const inp = inputDe(box); if (!inp || !arqs.length) return false;
    const dt = new DataTransfer(); arqs.map(nomear).forEach(f => dt.items.add(f));
    inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
    aviso(box, arqs.length > 1 ? `✓ ${arqs.length} arquivos colados.` : '✓ Imagem colada.', 'ok');
    return true;
  }

  // Clicar no quadro do campo (fora dos botões) seleciona o campo para o Ctrl+V
  document.addEventListener('pointerdown', e => {
    const box = campoDe(e.target); if (!box || !liberado(box) || e.target.closest('input,textarea,select,button,a,label')) return;
    if (!box.hasAttribute('tabindex')) box.tabIndex = -1;
    box.focus({ preventScroll: true });
  });
  document.addEventListener('focusin', e => { const box = campoDe(e.target); document.querySelectorAll('[data-anx].colarfoco').forEach(b => { if (b !== box) b.classList.remove('colarfoco'); }); if (box && liberado(box)) box.classList.add('colarfoco'); });
  document.addEventListener('focusout', e => { const box = campoDe(e.target); if (box && !box.contains(e.relatedTarget)) box.classList.remove('colarfoco'); });

  // Ctrl+V com o campo (ou um botão dele) selecionado. Texto colado na senha do certificado segue normal.
  document.addEventListener('paste', e => {
    const box = campoDe(e.target); if (e.defaultPrevented || !box || !liberado(box)) return;
    const arqs = [...((e.clipboardData && e.clipboardData.files) || [])];
    if (!arqs.length) { if (!e.target.matches('input:not([type=file]),textarea')) aviso(box, 'A área de transferência não tem imagem. Copie a imagem (Print Screen, Win+Shift+S ou "Copiar imagem") e cole de novo.', 'bad'); return; }
    if (e.target.matches('input:not([type=file]),textarea')) return;
    e.preventDefault(); entregar(box, arqs);
  });

  // Botão "Colar imagem": lê a área de transferência (o navegador pode pedir permissão na primeira vez)
  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('[data-colar]'); if (!b) return;
    e.preventDefault(); e.stopPropagation(); // dentro de um <label>, o clique não pode abrir o Escolher arquivos
    const box = campoDe(b); if (!box) return;
    if (!navigator.clipboard || !navigator.clipboard.read) { b.focus(); aviso(box, 'Aperte Ctrl+V agora para colar a imagem.'); return; }
    try {
      const itens = await navigator.clipboard.read(), arqs = [];
      for (const it of itens) { const t = it.types.find(x => /^image\//.test(x)); if (t) arqs.push(await it.getType(t)); }
      if (!entregar(box, arqs)) aviso(box, 'A área de transferência não tem imagem. Copie a imagem (Print Screen, Win+Shift+S ou "Copiar imagem") e toque em Colar de novo.', 'bad');
    } catch (err) {
      b.focus(); aviso(box, err && err.name === 'NotAllowedError' ? 'O navegador não liberou a área de transferência. Aperte Ctrl+V agora para colar.' : 'Não deu para ler a área de transferência. Aperte Ctrl+V agora para colar.', 'bad');
    }
  }, true);
})();
