// Forma de pagamento da proposta (1.12.12.004): Boleto ou PIX para licenças e deslocamento da implantação.
// 1.12.13.001: a mensalidade ficou fora (continua no boleto, com vencimento no dia 5, como sempre esteve no contrato).
// O vendedor escolhe na Nova proposta (S.pagamento, gravado em propostas/{id}.dados.pagamento). O cliente só vê e aceita.
// Só as licenças parcelam, e só no boleto: até CFG.parcMax parcelas (padrão 6), cada uma de pelo menos CFG.parcMin (padrão R$ 300).
// Proposta sem o campo (as antigas) vale como boleto em parcela única, igual ao que o contrato sempre disse.
// Usado por index.html (seção e PDF), auth.js (marcadores do contrato), aprovar.html, contrato.html e pretask.js.
//   pag = { lic: { forma: 'boleto' | 'pix', parcelas: 1..N }, imp: { forma } }  (men, se veio da 1.12.12.004, é ignorado)
// 1.12.13.011: cobrança dividida entre a Argo e a revenda. As licenças com "Cobrado por: Revenda" (lic[].cobRev, sempre com semContrato) são da revenda:
//   pag.rev = { forma: 'boleto' | 'pix' | 'combinar', parcelas }  forma da parte da revenda (só informa: não entra no contrato)
//   pag.impRev = true                    o deslocamento da implantação também é cobrado pela revenda (imp.forma pode ser 'combinar')
//   pag.revTot, pag.revNome              gravados ao salvar a proposta (auth.js): total das licenças da revenda e o nome da revenda,
//                                        para as páginas do cliente, que não recalculam os itens
//   A parte da Argo é o total das licenças menos revTot: é ela que parcela, vai para o contrato e para o Pré TASK.
(function () {
  'use strict';
  const FORMAS = ['boleto', 'pix'], FORMAS_REV = ['boleto', 'pix', 'combinar'];
  const PARC_MAX = 6, PARC_MIN = 300;
  const EXT = ['zero', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze'];
  const brl = v => 'R$ ' + (Math.round((Number(v) || 0) * 100) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const forma = f => FORMAS.includes(f) ? f : 'boleto';
  const nome = f => forma(f) === 'pix' ? 'PIX' : 'Boleto';
  const formaRev = f => FORMAS_REV.includes(f) ? f : 'boleto';
  const nomeRev = f => ({ boleto: 'Boleto', pix: 'PIX', combinar: 'A combinar' })[formaRev(f)];

  // Sempre devolve as três partes preenchidas. Proposta antiga (sem pagamento) = boleto, parcela única.
  function normalizar(p) {
    p = p && typeof p === 'object' ? p : {};
    const lic = p.lic || {}, f = forma(lic.forma);
    const n = f === 'pix' ? 1 : Math.max(1, Math.min(48, Math.round(Number(lic.parcelas) || 1)));
    const impRev = p.impRev === true, rv = p.rev || {}, fr = formaRev(rv.forma);
    const o = { lic: { forma: f, parcelas: n }, imp: { forma: impRev ? formaRev((p.imp || {}).forma) : forma((p.imp || {}).forma) },
      rev: { forma: fr, parcelas: fr === 'boleto' ? Math.max(1, Math.min(48, Math.round(Number(rv.parcelas) || 1))) : 1 }, impRev };
    if (Number(p.revTot) > 0) o.revTot = Math.round(Number(p.revTot) * 100) / 100;
    if (String(p.revNome || '').trim()) o.revNome = String(p.revNome).trim();
    return o;
  }
  const tem = p => !!(p && typeof p === 'object' && (p.lic || p.imp));

  // Divisão entre a Argo e a revenda. t = { totLic, totDes, implantacao, revTot? (na tela da proposta, o total ao vivo) }
  function partes(pag, t) {
    const P = normalizar(pag), tl = Number(t.totLic) || 0;
    const rev = Math.min(tl, Math.max(0, Number(t.revTot ?? P.revTot) || 0));
    const comDes = t.implantacao !== 'Remota';
    return { argo: Math.round((tl - rev) * 100) / 100, rev, temRev: rev > 0, impRev: comDes && P.impRev, comDes, nome: P.revNome || '' };
  }
  const quemRev = nome => 'revenda' + (nome ? ' ' + nome : '');

  // Limites dos Parâmetros Proposta (campo vazio = padrão)
  function limites(cfg) {
    cfg = cfg || {};
    const mx = Math.round(Number(cfg.parcMax)), mn = Number(cfg.parcMin);
    return { max: mx >= 1 ? Math.min(mx, 48) : PARC_MAX, min: String(cfg.parcMin ?? '').trim() === '' || !(mn >= 0) ? PARC_MIN : mn };
  }
  // Parcelas possíveis para o total: 1 sempre; as demais só com a parcela >= mínimo
  function opcoes(total, cfg) {
    const L = limites(cfg), t = Number(total) || 0, r = [1];
    for (let n = 2; n <= L.max; n++) if (t > 0 && t / n >= L.min) r.push(n);
    return r;
  }
  // Valores das parcelas em centavos exatos: as primeiras iguais, a última acerta a diferença
  function parcelas(total, n) {
    const c = Math.round((Number(total) || 0) * 100); n = Math.max(1, n | 0);
    const b = Math.floor(c / n), ult = c - b * (n - 1);
    return { valor: b / 100, ultima: ult / 100, iguais: ult === b };
  }

  // Textos curtos (tela, PDF, resumo do aceite)
  function curtoLic(pag, total) {
    const P = normalizar(pag).lic;
    if (P.forma === 'pix') return 'PIX à vista';
    if (P.parcelas <= 1) return 'Boleto à vista';
    const x = parcelas(total, P.parcelas);
    return `Boleto em ${P.parcelas}x de ${brl(x.valor)}`; // centavos de diferença ficam na última (o contrato detalha)
  }
  const curtoImp = pag => { const f = normalizar(pag).imp.forma; return f === 'combinar' ? 'A combinar com a revenda' : (f === 'pix' ? 'PIX' : 'Boleto') + ' à vista'; };
  function curtoRev(pag, total) {
    const R = normalizar(pag).rev;
    if (R.forma === 'combinar') return 'A combinar com a revenda';
    if (R.forma === 'pix') return 'PIX à vista';
    if (R.parcelas <= 1) return 'Boleto à vista';
    return `Boleto em ${R.parcelas}x de ${brl(parcelas(total, R.parcelas).valor)}`;
  }
  // Frase longa da parte da revenda (aceite, PDF)
  function longoRev(pag, total) {
    const R = normalizar(pag).rev;
    if (R.forma === 'combinar') return 'Forma de pagamento a combinar com a revenda';
    if (R.forma === 'pix') return 'PIX, à vista';
    return R.parcelas > 1 ? `Boleto bancário em ${R.parcelas} parcelas mensais` : 'Boleto bancário, à vista';
  }
  // Cronograma das parcelas do boleto, relativo ao aceite
  function cronograma(pag) {
    const P = normalizar(pag).lic; if (P.forma === 'pix' || P.parcelas <= 1) return [];
    return Array.from({ length: P.parcelas }, (_, i) => i === 0 ? '1ª até 3 dias após o aceite' : `${i + 1}ª +${i * 30} dias`);
  }

  // Frases do contrato (entram nos marcadores {pagamento_licencas}, {pagamento_implantacao})
  const pixTxt = chave => 'PIX' + (String(chave || '').trim() ? `, na chave ${String(chave).trim()} da CONTRATADA` : '');
  function contratoLic(pag, total, chave) {
    const P = normalizar(pag).lic;
    if (P.forma === 'pix') return pixTxt(chave) + ', à vista, conforme a execução das tarefas pela CONTRATADA';
    if (P.parcelas <= 1) return 'boleto bancário emitido pela CONTRATADA, em parcela única, à vista, conforme a execução das tarefas pela CONTRATADA';
    const x = parcelas(total, P.parcelas), n = P.parcelas;
    return `boleto bancário emitido pela CONTRATADA, em ${n} (${EXT[n] || n}) parcelas mensais de ${brl(x.valor)}` + (x.iguais ? '' : `, sendo a última de ${brl(x.ultima)}`)
      + ', vencendo a primeira em até 3 (três) dias após o aceite on-line e as demais a cada 30 (trinta) dias';
  }
  const contratoImp = (pag, chave) => normalizar(pag).impRev ? `cobrança feita diretamente pela ${quemRev(normalizar(pag).revNome || '')}, fora deste contrato`
    : (normalizar(pag).imp.forma === 'pix' ? pixTxt(chave) : 'boleto bancário emitido pela CONTRATADA') + ', à vista';

  // Modelo de contrato publicado antes dos marcadores: troca as frases fixas de boleto do modelo padrão pelas da proposta.
  // Só as das licenças (cláusula 8ª) e do deslocamento (cláusula 11ª). A cláusula da mensalidade (boleto, dia 5) não é tocada.
  // Só mexe no que o modelo não marcou. Modelo sem essas frases fica como está.
  function adaptarModelo(modelo) {
    let m = String(modelo || '');
    // Modelo publicado com a cláusula da mensalidade da 1.12.12.004 (marcadores que saíram): volta ao texto de sempre, boleto e dia 5
    m = m.replace(/a ser realizado at[eé] o dia \{dia_vencimento\} de cada m[eê]s, por \{pagamento_mensalidade\}, com apresenta[cç][aã]o de nota fiscal via e-mail:/i, 'a ser realizado até o dia 5 de cada mês vencendo, através de boleto bancário e apresentação de nota fiscal via e-mail, a ser emitido pela CONTRATADA:')
      .replace(/\{pagamento_mensalidade\}/g, 'boleto bancário').replace(/\{dia_vencimento\}/g, '5');
    if (!/\{pagamento_licencas\}/.test(m)) m = m.replace(/(a t[ií]tulo de licenciamento os seguintes valores a serem cobrados )atrav[eé]s de boleto banc[aá]rio a ser emitido pela CONTRATADA:/i, '$1por {pagamento_licencas}:')
      .replace(/(\{total_licencas\}), a serem pagos uma [uú]nica vez durante a validade do contrato\./i, '$1.');
    if (!/\{pagamento_implantacao\}/.test(m)) m = m.replace(/e dever[aá] ser efetuado em dep[oó]sito banc[aá]rio, ap[oó]s a finaliza[cç][aã]o das instala[cç][oõ]es\./i, 'e deverá ser pago por {pagamento_implantacao}, após a finalização das instalações.');
    return m;
  }

  // Linhas do bloco "Forma de pagamento" das páginas do cliente (aprovar.html e contrato.html).
  // t = { totLic, totDes, implantacao }. Devolve o <li> de cada parte, no mesmo formato dos itens (.d / .v).
  function linhasHtml(pag, t, esc) {
    const P = normalizar(pag), D = partes(P, t), tl = D.argo, x = parcelas(tl, P.lic.parcelas), parc = P.lic.forma === 'boleto' && P.lic.parcelas > 1;
    const li = (rot, det, extra, sv, v) => `<li><div class="d">${esc(rot)}<small>${esc(det)}</small>${extra ? `<em>${esc(extra)}</em>` : ''}</div><div class="v"><small>${esc(sv)}</small><strong>${esc(v)}</strong></div></li>`;
    const sub = (txt, nota, rev) => `<li class="pgsub" style="display:block;padding:10px 0 2px;border-bottom:0"><b class="${rev ? 'pgq-r' : 'pgq-a'}" style="display:inline-block;font-size:11.5px;letter-spacing:.04em;text-transform:uppercase;padding:3px 8px;border-radius:999px">${esc(txt)}</b> <small style="display:inline;font-style:normal;color:var(--muted);font-size:12px">${esc(nota)}</small></li>`;
    const desV = t.implantacao === 'Combustível' ? 'Só combustível' : brl(t.totDes);
    // O valor da implantação é só do km rodado e é aproximado
    const kmTxt = t.implantacao === 'Combustível' ? 'Só o combustível do deslocamento' : 'Valor aproximado, só do km rodado' + (Number(t.km) > 0 ? ` (${(Number(t.km) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km, ida e volta)` : '');
    const r = [], argo = [], rev = [];
    if (tl > 0 || !D.temRev) argo.push(li('Licenças', P.lic.forma === 'pix' ? 'PIX, à vista, conforme execução das tarefas pela Argo' : parc ? `Boleto bancário em ${P.lic.parcelas} parcelas mensais` : 'Boleto bancário, à vista, conforme execução das tarefas pela Argo',
      parc ? cronograma(P).join(' · ') : '', parc ? `${P.lic.parcelas}x de` : 'à vista', brl(parc ? x.valor : tl)));
    if (D.comDes && !D.impRev) argo.push(li('Deslocamento da implantação', `${P.imp.forma === 'pix' ? 'PIX' : 'Boleto bancário'}, à vista, depois que a implantação termina`, kmTxt, t.implantacao === 'Combustível' ? 'à vista' : 'aprox.', desV));
    if (D.temRev) {
      const xr = parcelas(D.rev, P.rev.parcelas), pr = P.rev.forma === 'boleto' && P.rev.parcelas > 1;
      const itens = (t.itensRev || []).join(', ');
      rev.push(li('Licenças', longoRev(P, D.rev) + ', cobrado direto pela revenda', itens, pr ? `${P.rev.parcelas}x de` : P.rev.forma === 'combinar' ? 'total' : 'à vista', brl(pr ? xr.valor : D.rev)));
    }
    if (D.impRev) rev.push(li('Deslocamento da implantação', P.imp.forma === 'combinar' ? 'Forma de pagamento a combinar com a revenda' : `${P.imp.forma === 'pix' ? 'PIX' : 'Boleto bancário'}, à vista, depois que a implantação termina`, kmTxt, t.implantacao === 'Combustível' ? (P.imp.forma === 'combinar' ? 'total' : 'à vista') : 'aprox.', desV));
    if (rev.length) {
      r.push(sub('Argo Sistemas', 'entra no contrato', false), ...argo, sub(quemRev(D.nome).replace(/^r/, 'R'), 'cobrado à parte', true), ...rev);
      r.push(`<li class="pgnota" style="display:block;border-bottom:0"><small style="display:block;color:var(--muted);font-size:12.5px">A cobrança do que está na parte da revenda é feita direto pela revenda.</small></li>`);
    } else r.push(...argo);
    // cores das etiquetas Argo/revenda no claro e no escuro (aprovar.html e contrato.html seguem data-theme ou o tema do aparelho)
    const css = rev.length ? '<style>.pgq-a{background:#F2EAF7;color:#652C90}.pgq-r{background:#DCFCE7;color:#15803D}'
      + ':root[data-theme=dark] .pgq-a{background:rgba(139,85,184,.18);color:#C29BE0}:root[data-theme=dark] .pgq-r{background:rgba(34,197,94,.14);color:#4ADE80}'
      + '@media (prefers-color-scheme:dark){:root:not([data-theme=light]) .pgq-a{background:rgba(139,85,184,.18);color:#C29BE0}:root:not([data-theme=light]) .pgq-r{background:rgba(34,197,94,.14);color:#4ADE80}}</style>' : '';
    return css + `<div class="grp pgpag"><header><h3>Forma de pagamento</h3><span>combinada com o consultor</span></header><ul>${r.join('')}</ul></div>`;
  }

  // Totais da proposta gravada (propostas/{id}) para linhasHtml e resumo: páginas do cliente e Pré TASK
  function tDe(p) {
    p = p || {}; const d = p.dados || {}, ir = d.central && d.central.impRes;
    const km = ir && Number(ir.km) > 0 ? Number(ir.km) : Number(d.km) || 0;
    const itensRev = (Array.isArray(d.lic) ? d.lic : []).filter(r => r && r.cobRev && !r.oculto && String(r.desc || '').trim())
      .map(r => String(r.desc).trim() + (Number(String(r.qty || '').replace(',', '.')) > 1 ? ` (${String(r.qty).trim()})` : ''));
    return { totLic: p.totLic, totDes: p.totDes, implantacao: p.implantacao, km, itensRev };
  }
  // Textos curtos do resumo (topo do aceite e do contrato, Pré TASK). lic e des já dizem quem cobra quando a cobrança é dividida
  function resumo(pag, p) {
    const t = tDe(p), D = partes(pag, t), P = normalizar(pag), quem = quemRev(D.nome).replace(/^r/, 'R');
    const lic = !D.temRev ? curtoLic(P, D.argo) : [D.argo > 0 ? `Argo: ${curtoLic(P, D.argo)}` : '', `${quem}: ${curtoRev(P, D.rev)} (${brl(D.rev)})`].filter(Boolean).join(' · ');
    const des = !D.comDes ? '' : D.impRev ? `Cobrado pela ${quemRev(D.nome)}: ${curtoImp(P)}` : curtoImp(P);
    return { lic, des, D };
  }
  window.sgPagamento = { tDe, resumo, linhasHtml, FORMAS, FORMAS_REV, partes, quemRev, curtoRev, longoRev, nomeRev, normalizar, tem, limites, opcoes, parcelas, nome, curtoLic, curtoImp, cronograma, contratoLic, contratoImp, adaptarModelo, brl };
})();
