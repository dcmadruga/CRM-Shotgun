// Campo obrigatório faltando (ou com valor inválido): o mesmo destaque em todas as telas, do app e das páginas do cliente.
// O campo inteiro (rótulo + controle) ganha um painel vermelho claro com contorno, o rótulo fica vermelho e embaixo aparece
// um aviso com ícone ("Falta preencher" / "Escolha uma opção" / a mensagem dada). O destaque some quando a pessoa preenche.
//
// sgFalta(campo, opções): marca UM campo, rola até ele, põe o cursor nele e pisca o destaque (as telas do app usam este).
//   campo: o elemento ou o id dele. Pode ser um grupo de botões (o cursor vai no primeiro botão).
//   opções: { nome: 'Rótulo do campo', msg: 'Texto do aviso embaixo do campo', rolar: true }
//   Devolve false, para usar como `return sgFalta(el)` dentro de quem valida.
//
// sgFaltaMarcar(campo, opções): marca um campo sem rolar (para marcar TODOS os que faltam de uma vez).
//   opções: { nome, msg, caixa } — caixa: o bloco do campo que recebe o painel (padrão: o label/.f/.ptf em volta; null = só o controle).
//   Devolve { el, caixa, nome } (ou null).
// sgFaltaResumo(onde, marcados): mostra em `onde` o quadro "Faltam N campos obrigatórios" com um botão para cada campo,
//   que leva até ele. O quadro se atualiza sozinho conforme a pessoa preenche e some quando não falta mais nada.
// sgFaltaIr(marcado): rola até o campo, põe o cursor nele e pisca o destaque.
// sgFaltaLimpar(raiz): tira todos os destaques (e os quadros de resumo) de dentro de raiz.
(function () {
  if (window.sgFalta) return;
  // Cores: --danger da página (Shotgun: #EF4444 no escuro, #DC2626 no claro). O texto puxa um pouco para a cor do texto
  // da página, para ter contraste nos dois temas.
  const D = 'var(--danger,#DC2626)';
  const SOFT = `var(--danger-soft,color-mix(in srgb,${D} 10%,transparent))`;
  const TXT = `color-mix(in srgb,${D} 82%,var(--fg,currentColor))`;
  const CSS = `
.sg-falta{border-color:${D}!important;box-shadow:0 0 0 1px ${D}!important}
:not(.sg-faltou)>.sg-falta:is(input,select,textarea){background-color:color-mix(in srgb,${D} 7%,var(--field,transparent))}
.sg-faltou{background-color:${SOFT}!important;box-shadow:0 0 0 5px ${SOFT};outline:1px solid color-mix(in srgb,${D} 60%,transparent);outline-offset:5px;border-radius:4px;transition:background-color 180ms,box-shadow 180ms,outline-color 180ms}
.sg-faltou>:is(span,label):first-child,.sg-faltou>:is(span,label):first-child *{color:${TXT}!important}
.sg-faltamsg{display:flex;align-items:flex-start;gap:6px;color:${TXT};font-size:13px;font-weight:600;line-height:1.35;margin-top:2px;text-align:left;white-space:normal;letter-spacing:0;text-transform:none;font-style:normal}
.sg-faltaic{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.sg-faltamsg .sg-faltaic{margin-top:1px}
.sg-faltapisca{animation:sgFaltaPisca .6s ease-out 2}
@keyframes sgFaltaPisca{from{box-shadow:0 0 0 12px color-mix(in srgb,${D} 30%,transparent)}to{box-shadow:0 0 0 5px ${SOFT}}}
.sg-falta.sg-faltapisca{animation-name:sgFaltaPiscaC}
@keyframes sgFaltaPiscaC{from{box-shadow:0 0 0 5px color-mix(in srgb,${D} 45%,transparent)}to{box-shadow:0 0 0 1px ${D}}}
.sg-faltaresumo{display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-radius:12px;border:1px solid color-mix(in srgb,${D} 50%,transparent);background:${SOFT};text-align:left;font-style:normal}
.sg-faltaresumo>.sg-faltaic{width:22px;height:22px;color:${TXT};margin-top:1px}
.sg-faltaresumo>div{flex:1;min-width:0}
.sg-faltaresumo strong{display:block;font-size:15px;font-weight:600;line-height:1.35;color:${TXT}}
.sg-faltaresumo p{margin:2px 0 10px;font-size:13px;font-weight:400;line-height:1.4;color:var(--muted,inherit)}
.sg-faltalista{display:flex;flex-wrap:wrap;gap:8px}
.sg-faltalista button{font:inherit;font-size:13px;font-weight:600;line-height:1.25;min-height:44px;padding:8px 14px;border-radius:999px;border:1px solid color-mix(in srgb,${D} 55%,transparent);background:var(--surface,transparent);color:${TXT};cursor:pointer;text-align:left;transition:border-color 180ms,background-color 180ms}
.sg-faltalista button:hover{border-color:${D}}
.sg-faltalista button:focus-visible{outline:2px solid var(--accent,#652C90);outline-offset:2px}
@media (prefers-reduced-motion:reduce){.sg-faltapisca{animation:none}.sg-faltou,.sg-faltalista button{transition:none}}`;
  const ICO = '<svg class="sg-faltaic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>';
  const poeCss = () => { if (document.getElementById('sgFaltaCss')) return; const s = document.createElement('style'); s.id = 'sgFaltaCss'; s.textContent = CSS; document.head.appendChild(s); };
  const limpo = t => String(t || '').replace(/\*/g, '').replace(/\s+/g, ' ').replace(/[:\s]+$/, '').trim();
  // Nome do campo: o rótulo (label), senão aria-label, senão placeholder
  function nomeDe(el) {
    if (!el) return '';
    const lab = (el.labels && el.labels[0]) || el.closest('label');
    if (lab) {
      const sp = lab.querySelector(':scope > span');
      if (sp && limpo(sp.textContent)) return limpo(sp.textContent);
      const c = lab.cloneNode(true); c.querySelectorAll('input,select,textarea,button,small,datalist,.sg-faltamsg').forEach(x => x.remove());
      if (limpo(c.textContent)) return limpo(c.textContent);
    }
    const por = el.getAttribute('aria-labelledby'); const lb = por && document.getElementById(por);
    if (lb && limpo(lb.textContent)) return limpo(lb.textContent);
    return limpo(el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder') || '');
  }
  const ehGrupo = el => el.matches('[role=radiogroup],[data-seg],.seg,.ptseg') || (!el.matches('input,select,textarea') && !!el.querySelector(':scope > button'));
  const focavel = el => el.matches('input:not([type=hidden]),select,textarea,button,[tabindex]') ? el : el.querySelector('input:not([type=hidden]),select,textarea,button,[tabindex]');
  // Bloco do campo: o label / .f / .ptf em volta (sem pegar o label de uma opção Sim/Não, nem a página inteira)
  function caixaDe(el) {
    let c = el.closest('.ptf,.f,label');
    if (c && c.parentElement && c.parentElement.closest('.radios')) c = c.parentElement.closest('label,.ptf,.f') || c;
    if (!c || c === document.body || c.matches('form,main,section,dialog')) return null;
    return c;
  }
  function msgPadrao(el) {
    if (el.matches('input[type=checkbox]') || (el.matches('label') && el.querySelector(':scope > input[type=checkbox]'))) return 'Marque esta confirmação.';
    if (el.matches('input[type=file]') || el.querySelector('input[type=file]')) return 'Falta anexar o arquivo.';
    if (ehGrupo(el) || el.matches('input[type=radio]')) return 'Escolha uma opção.';
    if (el.matches('select')) return 'Escolha uma opção.';
    return 'Falta preencher este campo.';
  }
  const temValor = el => !!el.querySelector('[aria-checked=true],[aria-pressed=true],input:checked');
  const marcados = new Set(), resumos = new Set();
  function atualizaResumos() { resumos.forEach(r => r()); }
  window.sgFaltaMarcar = function (campo, o) {
    o = o || {};
    let el = typeof campo === 'string' ? document.getElementById(campo) : campo;
    if (!el) return null;
    poeCss();
    // já marcado: refaz (mensagem nova)
    marcados.forEach(r => { if (r.el === el) r.tira(); });
    const radio = el.matches('input[type=radio]') ? el : null;
    const marcar = el.matches('input[type=checkbox]') ? el : null;
    if (marcar && marcar.closest('label')) el = marcar.closest('label');
    const caixa = o.caixa !== undefined ? o.caixa : (radio ? caixaDe(radio) : (marcar ? el : caixaDe(el)));
    const grupo = radio ? null : ehGrupo(el);
    const msg = o.msg || msgPadrao(radio || marcar || el);
    const nome = o.nome || nomeDe(radio ? (caixa || radio) : (focavel(el) || el)) || nomeDe(el);
    if (!radio && caixa !== el) el.classList.add('sg-falta');
    let m = null;
    if (caixa) {
      caixa.classList.add('sg-faltou');
      caixa.querySelectorAll('.sg-faltamsg').forEach(x => x.remove());
      m = document.createElement('small'); m.className = 'sg-faltamsg'; m.setAttribute('role', 'alert');
      m.innerHTML = ICO; m.append(document.createTextNode(msg));
      caixa.appendChild(m);
    } else {
      m = document.createElement('small'); m.className = 'sg-faltamsg'; m.setAttribute('role', 'alert');
      m.innerHTML = ICO; m.append(document.createTextNode(nome && !o.msg ? 'Falta preencher: ' + nome + '.' : msg));
      el.after(m);
    }
    const ouvir = caixa || el;
    let obs = null;
    const reg = { el, caixa, nome, msg };
    const tira = () => {
      if (!marcados.has(reg)) return;
      marcados.delete(reg);
      if (m) m.remove();
      el.classList.remove('sg-falta', 'sg-faltapisca');
      if (caixa) caixa.classList.remove('sg-faltou', 'sg-faltapisca');
      ouvir.removeEventListener('input', tira); ouvir.removeEventListener('change', tira);
      if (obs) obs.disconnect();
      atualizaResumos();
    };
    reg.tira = tira;
    ouvir.addEventListener('input', tira); ouvir.addEventListener('change', tira);
    // grupo de botões (Sim/Não, regime...): some quando uma opção fica escolhida (mesmo que a escolha passe por uma confirmação)
    if (grupo) {
      obs = new MutationObserver(() => { if (temValor(el)) tira(); });
      obs.observe(el, { subtree: true, attributes: true, attributeFilter: ['aria-checked', 'aria-pressed', 'class'] });
    }
    marcados.add(reg);
    atualizaResumos();
    return reg;
  };
  window.sgFaltaIr = function (reg, o) {
    if (!reg || !reg.el) return;
    o = o || {};
    const alvo = reg.caixa || reg.el;
    if (o.rolar !== false) alvo.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const f = reg.el.matches('label') ? reg.el.querySelector('input') : focavel(reg.el);
    if (f && f.focus) f.focus({ preventScroll: true });
    alvo.classList.remove('sg-faltapisca'); void alvo.offsetWidth; alvo.classList.add('sg-faltapisca');
  };
  window.sgFaltaResumo = function (onde, lista, o) {
    if (typeof onde === 'string') onde = document.getElementById(onde);
    if (!onde) return;
    o = o || {};
    poeCss();
    const itens = (lista || []).filter(Boolean);
    let caixa = onde.querySelector(':scope > .sg-faltaresumo');
    if (caixa && caixa._sair) caixa._sair();
    if (caixa) caixa.remove();
    if (!itens.length) return;
    caixa = document.createElement('div'); caixa.className = 'sg-faltaresumo'; caixa.setAttribute('role', 'alert');
    caixa.innerHTML = ICO + '<div><strong></strong><p></p><div class="sg-faltalista"></div></div>';
    const ul = caixa.querySelector('.sg-faltalista');
    itens.forEach(reg => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = reg.nome || 'Campo sem nome';
      b.addEventListener('click', () => sgFaltaIr(reg));
      b._reg = reg; ul.appendChild(b);
    });
    const desenha = () => {
      [...ul.children].forEach(b => { if (!marcados.has(b._reg)) b.remove(); });
      const n = ul.children.length;
      if (!n) { caixa._sair(); caixa.remove(); if (o.aoTerminar) o.aoTerminar(); return; }
      caixa.querySelector('strong').textContent = n === 1 ? 'Falta 1 campo obrigatório' : 'Faltam ' + n + ' campos obrigatórios';
      caixa.querySelector('p').textContent = o.dica || (n === 1 ? 'Toque nele para ir até o campo.' : 'Toque em um deles para ir até o campo.');
    };
    caixa._sair = () => resumos.delete(desenha);
    resumos.add(desenha);
    onde.prepend(caixa);
    desenha();
    return caixa;
  };
  window.sgFalta = function (campo, o) {
    o = o || {};
    const el = typeof campo === 'string' ? document.getElementById(campo) : campo;
    if (!el) return false;
    // uma de cada vez nas telas do app
    marcados.forEach(r => r.tira());
    const nomeAntigo = o.nome;
    const reg = sgFaltaMarcar(el, { nome: nomeAntigo, msg: o.msg || (nomeAntigo ? 'Falta preencher: ' + nomeAntigo + '.' : ''), caixa: o.caixa });
    if (reg) sgFaltaIr(reg, o);
    return false;
  };
  window.sgFaltaLimpar = function (raiz) {
    raiz = raiz || document;
    [...marcados].forEach(r => { if (raiz === document || raiz.contains(r.el)) r.tira(); });
    raiz.querySelectorAll('.sg-faltaresumo').forEach(x => { if (x._sair) x._sair(); x.remove(); });
    raiz.querySelectorAll('.sg-faltamsg').forEach(x => x.remove());
    raiz.querySelectorAll('.sg-falta,.sg-faltou').forEach(x => x.classList.remove('sg-falta', 'sg-faltou', 'sg-faltapisca'));
  };
})();

// CNPJ e Nome da contabilidade nunca são obrigatórios (pedido do Diego, 1.12.11): nem no Pré-Contrato, nem no Pré TASK (Central
// ou por filial), nem nos setores do TASK. Vale para o formulário publicado pelo ADM (mesmo que ele marque "Obrigatório", ao
// carregar volta a ser opcional). Se o CNPJ for preenchido, a busca continua igual. Os outros campos do bloco (contador, CPF,
// CRC, e-mail...) não mudam.
// sgEhContabOpc(campo, seção): é o CNPJ ou o Nome da empresa contábil?
// sgCnpjContabOpc(cfg): tira o "Obrigatório" desses dois campos em todas as seções (e nas sub-perguntas) e devolve o cfg.
(function () {
  const CONTAB = /cont[aá]bil|contador|contabilidade/i;
  const daSec = s => CONTAB.test((s && (s.titulo || '') + ' ' + (s.bloco || '')) || '');
  const ehCnpj = c => !!c && (c.tipo === 'cnpj' || /\bcnpj\b/i.test(c.label || ''));
  const NOME = /(nome|raz[aã]o)\s*(social\s*)?(d[aoe]s?\s*)?(empresa|contabilidade|escrit[oó]rio)|^\s*(contabilidade|escrit[oó]rio)\s*$/i;
  const ehNome = c => !!c && !['cnpj', 'cpf', 'email', 'telefone'].includes(c.tipo) && NOME.test(c.label || '') && !/contador|respons/i.test(c.label || '');
  window.sgEhContabOpc = (c, s) => (ehCnpj(c) || ehNome(c)) && (daSec(s) || CONTAB.test(c.label || ''));
  window.sgEhCnpjContab = window.sgEhContabOpc;
  window.sgCnpjContabOpc = cfg => {
    const anda = (cs, s) => (Array.isArray(cs) ? cs : []).forEach(c => {
      if (!c) return;
      if (c.req && window.sgEhContabOpc(c, s)) c.req = false;
      Object.values(c.cond || {}).forEach(xs => anda(xs, s));
    });
    (cfg && Array.isArray(cfg.secoes) ? cfg.secoes : []).forEach(s => anda(s && s.campos, s));
    return cfg;
  };
})();
