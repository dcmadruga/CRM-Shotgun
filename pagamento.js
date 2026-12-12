// Forma de pagamento da proposta (1.12.12.004): Boleto ou PIX para licenças, mensalidade e deslocamento da implantação.
// O vendedor escolhe na Nova proposta (S.pagamento, gravado em propostas/{id}.dados.pagamento). O cliente só vê e aceita.
// Só as licenças parcelam, e só no boleto: até CFG.parcMax parcelas (padrão 6), cada uma de pelo menos CFG.parcMin (padrão R$ 300).
// Proposta sem o campo (as antigas) vale como boleto em parcela única, igual ao que o contrato sempre disse.
// Usado por index.html (seção e PDF), auth.js (marcadores do contrato), aprovar.html, contrato.html e pretask.js.
//   pag = { lic: { forma: 'boleto' | 'pix', parcelas: 1..N }, men: { forma }, imp: { forma } }
(function () {
  'use strict';
  const FORMAS = ['boleto', 'pix'];
  const PARC_MAX = 6, PARC_MIN = 300;
  const EXT = ['zero', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze'];
  const brl = v => 'R$ ' + (Math.round((Number(v) || 0) * 100) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const forma = f => FORMAS.includes(f) ? f : 'boleto';
  const nome = f => forma(f) === 'pix' ? 'PIX' : 'Boleto';

  // Sempre devolve as três partes preenchidas. Proposta antiga (sem pagamento) = boleto, parcela única.
  function normalizar(p) {
    p = p && typeof p === 'object' ? p : {};
    const lic = p.lic || {}, f = forma(lic.forma);
    const n = f === 'pix' ? 1 : Math.max(1, Math.min(48, Math.round(Number(lic.parcelas) || 1)));
    return { lic: { forma: f, parcelas: n }, men: { forma: forma((p.men || {}).forma) }, imp: { forma: forma((p.imp || {}).forma) } };
  }
  const tem = p => !!(p && typeof p === 'object' && (p.lic || p.men || p.imp));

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
  const curtoMen = pag => (normalizar(pag).men.forma === 'pix' ? 'PIX' : 'Boleto') + ' todo mês';
  const curtoImp = pag => (normalizar(pag).imp.forma === 'pix' ? 'PIX' : 'Boleto') + ' à vista';
  // Cronograma das parcelas do boleto, relativo ao aceite
  function cronograma(pag) {
    const P = normalizar(pag).lic; if (P.forma === 'pix' || P.parcelas <= 1) return [];
    return Array.from({ length: P.parcelas }, (_, i) => i === 0 ? '1ª até 3 dias após o aceite' : `${i + 1}ª +${i * 30} dias`);
  }

  // Frases do contrato (entram nos marcadores {pagamento_licencas}, {pagamento_mensalidade}, {pagamento_implantacao})
  const pixTxt = chave => 'PIX' + (String(chave || '').trim() ? `, na chave ${String(chave).trim()} da CONTRATADA` : '');
  function contratoLic(pag, total, chave) {
    const P = normalizar(pag).lic;
    if (P.forma === 'pix') return pixTxt(chave) + ', à vista, em até 3 (três) dias após o aceite on-line';
    if (P.parcelas <= 1) return 'boleto bancário emitido pela CONTRATADA, em parcela única, com vencimento em até 3 (três) dias após o aceite on-line';
    const x = parcelas(total, P.parcelas), n = P.parcelas;
    return `boleto bancário emitido pela CONTRATADA, em ${n} (${EXT[n] || n}) parcelas mensais de ${brl(x.valor)}` + (x.iguais ? '' : `, sendo a última de ${brl(x.ultima)}`)
      + ', vencendo a primeira em até 3 (três) dias após o aceite on-line e as demais a cada 30 (trinta) dias';
  }
  const contratoMen = (pag, chave) => normalizar(pag).men.forma === 'pix' ? pixTxt(chave) : 'boleto bancário emitido pela CONTRATADA';
  const contratoImp = (pag, chave) => (normalizar(pag).imp.forma === 'pix' ? pixTxt(chave) : 'boleto bancário emitido pela CONTRATADA') + ', à vista';

  // Modelo de contrato publicado antes dos marcadores: troca as frases fixas de boleto do modelo padrão pelas da proposta.
  // Só mexe no que o modelo não marcou. Modelo sem essas frases fica como está.
  function adaptarModelo(modelo) {
    let m = String(modelo || '');
    if (!/\{pagamento_licencas\}/.test(m)) m = m.replace(/(a t[ií]tulo de licenciamento os seguintes valores a serem cobrados )atrav[eé]s de boleto banc[aá]rio a ser emitido pela CONTRATADA:/i, '$1por {pagamento_licencas}:')
      .replace(/(\{total_licencas\}), a serem pagos uma [uú]nica vez durante a validade do contrato\./i, '$1.');
    if (!/\{pagamento_mensalidade\}/.test(m)) m = m.replace(/a ser realizado at[eé] o dia 5 de cada m[eê]s vencendo, atrav[eé]s de boleto banc[aá]rio e apresenta[cç][aã]o de nota fiscal via e-mail, a ser emitido pela CONTRATADA:/i, 'a ser realizado até o dia {dia_vencimento} de cada mês, por {pagamento_mensalidade}, com apresentação de nota fiscal via e-mail:');
    if (!/\{pagamento_implantacao\}/.test(m)) m = m.replace(/e dever[aá] ser efetuado em dep[oó]sito banc[aá]rio, ap[oó]s a finaliza[cç][aã]o das instala[cç][oõ]es\./i, 'e deverá ser pago por {pagamento_implantacao}, após a finalização das instalações.');
    return m;
  }

  // Linhas do bloco "Forma de pagamento" das páginas do cliente (aprovar.html e contrato.html).
  // t = { totLic, totMen, totDes, implantacao }. Devolve o <li> de cada parte, no mesmo formato dos itens (.d / .v).
  function linhasHtml(pag, t, esc) {
    const P = normalizar(pag), x = parcelas(t.totLic, P.lic.parcelas), parc = P.lic.forma === 'boleto' && P.lic.parcelas > 1;
    const li = (rot, det, extra, sv, v) => `<li><div class="d">${esc(rot)}<small>${esc(det)}</small>${extra ? `<em>${esc(extra)}</em>` : ''}</div><div class="v"><small>${esc(sv)}</small><strong>${esc(v)}</strong></div></li>`;
    const r = [li('Licenças', P.lic.forma === 'pix' ? 'PIX, à vista, em até 3 dias após o aceite' : parc ? `Boleto bancário em ${P.lic.parcelas} parcelas mensais` : 'Boleto bancário, à vista, em até 3 dias após o aceite',
      parc ? cronograma(P).join(' · ') : '', parc ? `${P.lic.parcelas}x de` : 'à vista', brl(parc ? x.valor : t.totLic)),
    li('Mensalidade', `${P.men.forma === 'pix' ? 'PIX' : 'Boleto bancário'}, todo mês, no dia de vencimento escolhido no Pré-Contrato`, '', 'por mês', brl(t.totMen))];
    if (t.implantacao !== 'Remota') r.push(li('Deslocamento da implantação', `${P.imp.forma === 'pix' ? 'PIX' : 'Boleto bancário'}, à vista, depois que a implantação termina`, '', 'à vista', t.implantacao === 'Combustível' ? 'Só combustível' : brl(t.totDes)));
    return `<div class="grp pgpag"><header><h3>Forma de pagamento</h3><span>combinada com o consultor</span></header><ul>${r.join('')}</ul></div>`;
  }

  window.sgPagamento = { linhasHtml, FORMAS, normalizar, tem, limites, opcoes, parcelas, nome, curtoLic, curtoMen, curtoImp, cronograma, contratoLic, contratoMen, contratoImp, adaptarModelo, brl };
})();
