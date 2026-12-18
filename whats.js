/* WhatsApp da equipe: no computador abre no WhatsApp Web, no celular abre o app.
 *
 * Antes todos os botões abriam https://wa.me/..., que no computador passa por uma página intermediária
 * e faz o navegador pedir o aplicativo do WhatsApp. Agora:
 *   - Computador: https://web.whatsapp.com/send?phone=...&text=... numa aba com nome fixo ("sg-whatsapp"),
 *     então os próximos envios reaproveitam a mesma aba em vez de abrir uma nova a cada clique.
 *   - Celular e tablet: continua o https://wa.me/... (abre o app direto na conversa).
 * O WhatsApp Web não pode ser aberto dentro do Shotgun (ele bloqueia ser carregado em outro site), por isso é uma aba.
 *
 * Uso:
 *   sgWa.abrir(numero, texto[, janela])  abre a conversa (numero só com dígitos, com DDI; vazio = a pessoa escolhe o contato)
 *   sgWa.preabrir()                       abre a aba já no toque, antes de algo assíncrono (o navegador não bloqueia)
 *   sgWa.fechar(janela)                   fecha a aba preaberta se ela ainda estiver em branco (não fecha um WhatsApp Web já aberto)
 *   sgWa.url(numero, texto)               só o endereço
 * Links <a href="https://wa.me/..."> do app também passam a abrir assim no computador (o clique é interceptado aqui).
 * As telas que o cliente abre pelo link (dados, aprovar, contrato, complementar) não carregam este arquivo e continuam no wa.me.
 */
(function () {
  const NOME = 'sg-whatsapp';
  const celular = () => {
    const ua = navigator.userAgent || '';
    if (/Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua)) return true;
    return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1; // iPad que se apresenta como Mac
  };
  const dig = v => String(v || '').replace(/\D/g, '');

  function url(num, texto) {
    const n = dig(num), t = texto ? encodeURIComponent(texto) : '';
    if (celular()) return 'https://wa.me/' + n + (t ? '?text=' + t : '');
    const q = [];
    if (n) q.push('phone=' + n);
    if (t) q.push('text=' + t);
    return 'https://web.whatsapp.com/send' + (q.length ? '?' + q.join('&') : '');
  }

  function preabrir() {
    return celular() ? window.open('', '_blank') : window.open('', NOME);
  }

  function fechar(w) {
    if (!w || w.closed) return;
    try { if (w.location.href === 'about:blank') w.close(); } catch (e) { /* já está no WhatsApp Web: deixa aberta */ }
  }

  function abrir(num, texto, janela) {
    const u = url(num, texto);
    if (janela && !janela.closed) { janela.location.href = u; try { janela.focus(); } catch (e) {} return janela; }
    if (celular()) { const w = window.open(u, '_blank'); if (!w) location.href = u; return w; }
    const w = window.open(u, NOME);
    if (w) { try { w.focus(); } catch (e) {} return w; }
    // Janela bloqueada pelo navegador: tenta por um link (sem sair do Shotgun)
    const a = document.createElement('a'); a.href = u; a.target = NOME; a.rel = 'opener';
    document.body.appendChild(a); a.click(); a.remove();
    return null;
  }

  // Links wa.me já montados nas telas (contatos do CRM, TASK, pendências): no computador vão para o WhatsApp Web
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const a = e.target && e.target.closest ? e.target.closest('a[href^="https://wa.me/"]') : null;
    if (!a || celular()) return;
    let u; try { u = new URL(a.href); } catch (_) { return; }
    e.preventDefault();
    abrir(u.pathname.slice(1), u.searchParams.get('text') || '');
  });

  window.sgWa = { abrir, preabrir, fechar, url, celular };
})();
