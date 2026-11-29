// Reajuste anual de preços (Administração > Parâmetros Proposta, só ADM).
// O ADM informa o percentual, simula (prévia antes → depois de cada preço) e confirma.
// Atualiza: catálogo de licenças e mensalidades, R$ por km do deslocamento, preços próprios dos templates
// e, se marcado, os parâmetros próprios de cada revenda (catálogo, templates e R$ por km do cadastro dela).
// Propostas já criadas não mudam: elas guardam os próprios preços.
// O histórico fica em CFG.reajustes (publicado junto com os parâmetros gerais).
(function(){
  const el = id => document.getElementById(id);
  if(!el('secReaj')) return;

  /* ---------- Cálculo (sem tocar em nada: devolve cópias e as linhas da prévia) ---------- */
  const arredonda = (v, modo) => modo==='real' ? Math.round(v) : Math.round(v*100)/100;
  const novoPreco = (p, o) => arredonda(num(p)*(1+o.pct/100), o.arred);
  const fmtR = v => 'R$ '+dec(v);
  // valores "R$ 72,00" escritos no texto de um item (ex.: "PDVs adicionais: R$ 72,00 cada")
  const RE_RS = /R\$\s?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/g;
  const lerRs = s => num(String(s).replace(/\./g,''));
  function trocarRs(txt, mapa){
    let mudou=false;
    const novo=String(txt||'').replace(RE_RS,(m,v)=>{ const k=lerRs(v).toFixed(2); if(!(k in mapa)) return m; mudou=true; return fmtR(mapa[k]) });
    return mudou ? novo : null;
  }

  // Reajusta um conjunto de parâmetros (gerais ou de uma revenda). cmpCat = catálogo usado nos templates (padrão: o próprio)
  function reajustarParams(c, o, cmpCatAntigo){
    const linhas=[], out={};
    const mapaRs={}; // preço antigo → novo, para atualizar valores citados nos textos
    ['catLic','catMen'].forEach(k=>{
      if(!Array.isArray(c[k])) return;
      const usa = k==='catLic' ? o.lic : o.men;
      out[k]=c[k].map(r=>{
        const n={...r};
        if(usa && !r.isento && num(r.price)>0){
          n.price=novoPreco(r.price,o);
          if(n.price!==num(r.price)){ linhas.push({grupo:k==='catLic'?'Licenças':'Mensalidades', item:r.desc||'(sem descrição)', antes:num(r.price), depois:n.price}); mapaRs[num(r.price).toFixed(2)]=n.price }
        }
        return n;
      });
    });
    // textos do catálogo que citam um preço reajustado (só o valor exato de um item reajustado)
    ['catLic','catMen'].forEach(k=>{ (out[k]||[]).forEach(r=>{ const t=trocarRs(r.desc,mapaRs); if(t){ linhas.push({grupo:k==='catLic'?'Licenças':'Mensalidades', item:r.desc, texto:t}); r.desc=t } }) });
    if(o.km && num(c.vkm)>0){
      out.vkm=novoPreco(c.vkm,{...o, arred:'cent'});
      if(out.vkm!==num(c.vkm)) linhas.push({grupo:'Deslocamento', item:'R$ por km rodado', antes:num(c.vkm), depois:out.vkm});
    }
    if(Array.isArray(c.templates)){
      const r=reajustarTemplates(c.templates, cmpCatAntigo||{catLic:c.catLic, catMen:c.catMen}, o, mapaRs);
      if(r.mudou){ out.templates=r.templates; linhas.push(...r.linhas) }
    }
    return {out, linhas};
  }
  // Preço próprio do template (x.price) sobe junto. Se x.price era igual ao do catálogo (seguia o catálogo), sai do template.
  function reajustarTemplates(ts, cat, o, mapaRs){
    const linhas=[]; let mudou=false;
    const templates=ts.map(t=>{
      const n={...t};
      ['lic','men'].forEach(k=>{
        if(!Array.isArray(t[k])) return;
        const usa = k==='lic' ? o.lic : o.men, c0=cat[k==='lic'?'catLic':'catMen']||[];
        n[k]=t[k].map(x=>{
          const y={...x}, c=c0.find(z=>z&&z.id===x.ref);
          if(!c) return y;
          if(usa && x.price!==undefined && x.price!==''){
            if(tplPrecoMudou(x,c)){
              if(!c.isento && num(x.price)>0){
                y.price=String(novoPreco(x.price,o));
                if(num(y.price)!==num(x.price)){ mudou=true; linhas.push({grupo:'Templates', item:(t.nome||'Template')+' · '+(tplTextoMudou(x,c)?x.desc:c.desc), antes:num(x.price), depois:num(y.price)}) }
              }
            }else{ delete y.price; mudou=true }
          }
          if(tplTextoMudou(x,c) && mapaRs){ const tx=trocarRs(x.desc,mapaRs); if(tx){ y.desc=tx; mudou=true; linhas.push({grupo:'Templates', item:(t.nome||'Template')+' · '+x.desc, texto:tx}) } }
          return y;
        });
      });
      return n;
    });
    return {templates, linhas, mudou};
  }
  // Revenda: parâmetros próprios publicados pelo gerente (par) e cadastro (base: R$ por km e templates próprios)
  function reajustarRevenda(rv, o, geralAntigo){
    const linhas=[]; let par=null, base=null;
    if(rv.par){
      const r=reajustarParams(rv.par,o);
      if(r.linhas.length || r.out.templates){ par=r.out; linhas.push(...r.linhas) }
    }
    const b=rv.base||{};
    if(o.km && b.vkm!==undefined && b.vkm!==null && String(b.vkm).trim()!=='' && num(b.vkm)>0){
      const v=novoPreco(b.vkm,{...o, arred:'cent'});
      if(v!==num(b.vkm)){ base={...(base||{}), vkm:v}; linhas.push({grupo:'Deslocamento', item:'R$ por km rodado (cadastro da revenda)', antes:num(b.vkm), depois:v}) }
    }
    if(Array.isArray(b.templates)){
      // mesmo catálogo usado pelo editor de templates da revenda: o dela, se o gerente publicou com ids; senão o geral
      const pr=rv.par, temCat=pr && Array.isArray(pr.catLic) && Array.isArray(pr.catMen) && [...pr.catLic,...pr.catMen].every(c=>c&&c.id);
      const r=reajustarTemplates(b.templates, temCat?pr:geralAntigo, o, null);
      if(r.mudou){ base={...(base||{}), templates:r.templates}; linhas.push(...r.linhas) }
    }
    return {id:rv.id, nome:rv.nome, par, base, linhas};
  }

  /* ---------- Tela ---------- */
  const st={ sim:null, arm:0, aplicando:false };
  const opcoes = () => ({
    pct: num(el('reajPct').value),
    arred: el('reajArred').value,
    lic: el('reajLic').checked, men: el('reajMen').checked, km: el('reajKm').checked,
    rev: !!(el('reajRev') && el('reajRev').checked && FB_ON && window.argoFb && argoFb.reajRevendas),
  });
  const pctTxt = p => (p>0?'+':'')+String(Math.round(p*100)/100).replace('.',',')+'%';
  const assinatura = () => JSON.stringify([CFG.catLic,CFG.catMen,CFG.vkm,CFG.templates]);
  const painel = () => el('reajPainel');
  const msg = (t, tipo) => { const m=el('reajMsg'); m.textContent=t||''; m.className='hint reajmsg'+(tipo?' '+tipo:'') };

  function ultimoTxt(){
    const h=Array.isArray(CFG.reajustes)?CFG.reajustes:[], u=h[h.length-1];
    el('reajUltimo').innerHTML = u ? `Último reajuste: <b>${esc(pctTxt(u.pct))}</b> em ${esc(fmtQuando(u.em))}${u.por?' por '+esc(u.por):''}, ${u.n} ${u.n===1?'preço':'preços'}.` : 'Nenhum reajuste aplicado por aqui ainda.';
  }
  function linhasHTML(ls){
    const grupos=[...new Set(ls.map(l=>l.grupo))];
    return grupos.map(g=>{
      const gs=ls.filter(l=>l.grupo===g);
      return `<div class="reajgrp"><h4>${esc(g)} <small>${gs.length}</small></h4><ul>${gs.map(l=> l.texto!==undefined
        ? `<li class="txt"><span class="ri">${esc(l.item)}</span><span class="rv"><small>texto passa a ser:</small> ${esc(l.texto)}</span></li>`
        : `<li><span class="ri">${esc(l.item)}</span><span class="rv"><s>${esc(fmtR(l.antes))}</s><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg><b>${esc(fmtR(l.depois))}</b><em>${l.depois>=l.antes?'+':'−'}${esc(dec(Math.abs(l.depois-l.antes)))}</em></span></li>`).join('')}</ul></div>`;
    }).join('');
  }
  const contaPrecos = ls => ls.filter(l=>l.texto===undefined).length;
  function blocoHTML(tit, sub, ls){
    return `<section class="reajbloco"><header><b>${esc(tit)}</b><span>${esc(sub)}</span></header>${ls.length?linhasHTML(ls):'<p class="hint">Nada para reajustar aqui.</p>'}</section>`;
  }

  async function simular(){
    const o=opcoes();
    if(!o.pct){ msg('Informe o percentual do reajuste (ex.: 4,5).','erro'); if(window.sgFalta) try{ sgFalta('reajPct') }catch(e){} else el('reajPct').focus(); return }
    if(o.pct<=-100 || o.pct>100){ msg('Use um percentual entre -99,99% e 100%.','erro'); el('reajPct').focus(); return }
    if(!o.lic && !o.men && !o.km){ msg('Marque o que reajustar: licenças, mensalidades ou deslocamento.','erro'); return }
    msg('Calculando a prévia…'); el('reajSim').disabled=true;
    try{
      const geralAntigo={catLic:clone(CFG.catLic||[]), catMen:clone(CFG.catMen||[])};
      const g=reajustarParams(CFG,o);
      let revs=[], revErro='';
      if(o.rev){
        try{ revs=(await argoFb.reajRevendas()).map(rv=>reajustarRevenda(rv,o,geralAntigo)).filter(r=>r.linhas.length||r.par||r.base) }
        catch(e){ revErro='Não foi possível ler as revendas ('+(e.code||e.message||'erro')+'). A prévia mostra só os parâmetros gerais.' }
      }
      st.sim={o, g, revs, revErro, ass:assinatura()}; st.arm=0;
      desenharPrevia(); msg('');
    }finally{ el('reajSim').disabled=false }
  }

  function desenharPrevia(){
    const {o,g,revs,revErro}=st.sim, p=painel();
    const nG=contaPrecos(g.linhas), nR=revs.reduce((a,r)=>a+contaPrecos(r.linhas),0), total=nG+nR;
    const h=Array.isArray(CFG.reajustes)?CFG.reajustes:[], u=h[h.length-1];
    const recente = u && (Date.now()-new Date(u.em).getTime()) < 300*864e5;
    const pend = (()=>{ try{ return !!lsGet(PEND_KEY) }catch(e){ return false } })();
    const oque=[o.lic&&'licenças',o.men&&'mensalidades',o.km&&'deslocamento'].filter(Boolean).join(', ');
    p.hidden=false; p.className='reajpainel';
    p.innerHTML=`<div class="reajtopo"><span class="pill">Prévia</span><h3>Se aplicar ${esc(pctTxt(o.pct))}</h3>
      <p>${total} ${total===1?'preço muda':'preços mudam'} (${esc(oque)}, ${o.arred==='real'?'arredondado para reais inteiros':'arredondado para centavos'}). Nada foi gravado ainda.</p>
      <div class="reajkpis"><span><b>${nG}</b> nos parâmetros gerais</span>${o.rev?`<span><b>${nR}</b> em ${revs.length} ${revs.length===1?'revenda':'revendas'}</span>`:''}</div></div>
      ${recente?`<p class="reajaviso">Já houve um reajuste de ${esc(pctTxt(u.pct))} em ${esc(fmtQuando(u.em))}. Confira se não é o mesmo reajuste de novo.</p>`:''}
      ${pend?'<p class="reajaviso">Há alterações nos Parâmetros Proposta ainda não publicadas neste aparelho. Elas serão publicadas junto com o reajuste.</p>':''}
      ${revErro?`<p class="reajaviso">${esc(revErro)}</p>`:''}
      ${blocoHTML('Parâmetros gerais','quem não tem revenda e revendas sem parâmetros próprios',g.linhas)}
      ${revs.map(r=>blocoHTML('Revenda '+(r.nome||'(sem nome)'),'parâmetros próprios da revenda',r.linhas)).join('')}
      <p class="hint reajnota">Propostas já criadas e enviadas não mudam: o reajuste vale para as próximas propostas e para quem aplicar um template depois.</p>
      <div class="tools reajacoes"><button type="button" class="primary" id="reajAplicar"${total?'':' disabled'}>Aplicar reajuste de ${esc(pctTxt(o.pct))}</button><button type="button" id="reajCancelar">Cancelar</button></div>`;
    p.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth', block:'start'});
  }

  async function aplicar(btn){
    if(st.aplicando || !st.sim) return;
    if(st.sim.ass!==assinatura()){ msg('Os preços mudaram depois da simulação. Refiz a prévia: confira e aplique de novo.','erro'); await simular(); return }
    if(Date.now()-st.arm>5000){ st.arm=Date.now(); btn.textContent='Toque de novo para confirmar'; msg('Confirme: os preços acima serão gravados e publicados para a equipe.'); setTimeout(()=>{ if(btn.isConnected && st.sim && Date.now()-st.arm>=5000) btn.textContent='Aplicar reajuste de '+pctTxt(st.sim.o.pct) },5100); return }
    st.arm=0; st.aplicando=true; btn.disabled=true; btn.textContent='Aplicando…'; msg('Gravando os novos preços…');
    const {o,g,revs}=st.sim, nG=contaPrecos(g.linhas);
    const reg={em:new Date().toISOString(), por:String(CFG.vNome||'').trim(), pct:o.pct, arred:o.arred, itens:[o.lic&&'lic',o.men&&'men',o.km&&'km'].filter(Boolean), n:nG, revendas:0};
    const res={geralOk:true, revOk:[], revFalha:[], gLinhas:g.linhas};
    try{
      // 1) revendas (cada uma no próprio documento)
      for(const r of revs){
        if(!r.par && !r.base) continue;
        try{ await argoFb.reajGravarRev(r.id, r.par, r.base); res.revOk.push(r) }
        catch(e){ res.revFalha.push({r, erro:e.code||e.message||'erro'}) }
      }
      reg.revendas=res.revOk.length; reg.nRev=res.revOk.reduce((a,r)=>a+contaPrecos(r.linhas),0);
      // 2) parâmetros gerais: aplica no editor e publica (o histórico vai junto)
      Object.assign(CFG, g.out);
      if(!Array.isArray(CFG.reajustes)) CFG.reajustes=[];
      CFG.reajustes.push(reg); CFG.reajustes=CFG.reajustes.slice(-20);
      markCfg(); renderCfg();
      if(FB_ON && window.argoFb){ res.geralOk = (await argoFb.publicar())!==false }
      else res.geralOk=null; // modo sem login: fica para o ADM publicar
      desenharResumo(res);
    }finally{ st.aplicando=false; st.sim=null; ultimoTxt() }
  }

  function desenharResumo(res){
    const p=painel(), reg=(CFG.reajustes||[]).slice(-1)[0]||{};
    const nRev=res.revOk.reduce((a,r)=>a+contaPrecos(r.linhas),0);
    const okGeral = res.geralOk!==false;
    p.className='reajpainel '+(okGeral && !res.revFalha.length ? 'ok' : 'alerta');
    p.innerHTML=`<div class="reajtopo"><span class="pill">${okGeral?'Aplicado':'Não publicado'}</span><h3>Reajuste de ${esc(pctTxt(reg.pct))} ${okGeral?'aplicado':'gravado só neste aparelho'}</h3>
      <p>${res.geralOk===null?'Os novos preços estão no editor. Clique em <b>Publicar para a equipe</b> para valer para todos.':okGeral?'Os novos preços já estão publicados: a equipe recebe na próxima vez que abrir o app.':'Os novos preços estão no editor, mas a publicação falhou. Clique em <b>Publicar para a equipe</b> para tentar de novo.'}</p>
      <div class="reajkpis"><span><b>${reg.n||0}</b> nos parâmetros gerais</span>${res.revOk.length||res.revFalha.length?`<span><b>${nRev}</b> em ${res.revOk.length} ${res.revOk.length===1?'revenda':'revendas'}</span>`:''}</div></div>
      ${res.revFalha.map(f=>`<p class="reajaviso">Revenda ${esc(f.r.nome)}: não foi possível gravar (${esc(f.erro)}). Os parâmetros dela ficaram como estavam.</p>`).join('')}
      <details class="reajdet"><summary>Ver os preços atualizados</summary>
        ${blocoHTML('Parâmetros gerais','',res.gLinhas||[])}
        ${res.revOk.map(r=>blocoHTML('Revenda '+(r.nome||'(sem nome)'),'',r.linhas)).join('')}
      </details>
      <p class="hint reajnota">Propostas já criadas não mudaram.</p>
      <div class="tools reajacoes"><button type="button" id="reajFechar">Fechar</button></div>`;
  }

  el('reajSim').addEventListener('click', simular);
  el('reajPct').addEventListener('keydown', e=>{ if(e.key==='Enter'){ e.preventDefault(); simular() } });
  ['reajPct','reajArred','reajLic','reajMen','reajKm','reajRev'].forEach(id=>{ const x=el(id); if(x) x.addEventListener('input',()=>{ if(st.sim && !st.aplicando){ st.sim=null; painel().hidden=true; msg('Mudou a configuração: simule de novo para ver a prévia.') } }) });
  el('reajPainel').addEventListener('click', e=>{
    const b=e.target.closest('button'); if(!b) return;
    if(b.id==='reajAplicar') aplicar(b);
    if(b.id==='reajCancelar'){ st.sim=null; painel().hidden=true; msg('Reajuste cancelado. Nada foi alterado.') }
    if(b.id==='reajFechar'){ painel().hidden=true; msg('') }
  });
  ultimoTxt();
  window.addEventListener('focus', ()=>{ if(!st.sim) ultimoTxt() });
  window.shotgunReajuste = { reajustarParams, reajustarRevenda, trocarRs, ultimoTxt }; // para testes e para atualizar o texto ao carregar
})();
