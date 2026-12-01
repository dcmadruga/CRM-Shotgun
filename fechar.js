// Botão "Fechar" das telas finais do cliente (proposta aprovada, contrato aceito, informações enviadas, selfie enviada).
// O navegador só deixa uma página se fechar sozinha quando ela foi aberta por script. Quem chega pelo link do WhatsApp
// ou do e-mail abriu a página "na mão", então o window.close() costuma ser ignorado. Nesse caso a página troca o
// conteúdo por uma tela final avisando que o processo terminou e que já pode fechar a aba.
(function(){
  const ok='<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  function telaFinal(){
    document.querySelectorAll('dialog[open]').forEach(d=>{ try{ d.close() }catch(e){} });
    const main=document.querySelector('main')||document.body;
    main.innerHTML=`<section class="sg-encerrado" role="status" style="background:var(--surface,#fff);border:1px solid var(--line,#e3dfe8);border-radius:12px;padding:40px 24px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:12px">
      <div style="width:64px;height:64px;border-radius:50%;display:grid;place-items:center;background:var(--ok-soft,rgba(34,197,94,.14));color:var(--ok-text,#15803D)">${ok}</div>
      <h2 style="margin:0;font-size:20px;font-weight:600;text-wrap:balance">Tudo certo por aqui</h2>
      <p style="margin:0;color:var(--muted,#5E5E5E);font-size:14px;max-width:440px">O processo foi concluído. Já pode fechar esta aba ou voltar para o WhatsApp.</p>
    </section>`;
    window.scrollTo({top:0});
  }
  window.sgFechar=function(){
    try{ window.close() }catch(e){}
    // Se a aba fechou, nada abaixo roda. Se o navegador recusou, mostra a tela final.
    setTimeout(()=>{ if(!window.closed) telaFinal() },300);
  };
})();
