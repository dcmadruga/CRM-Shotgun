// Repasse (menu Repasse): o dinheiro que a Argo paga a cada revenda e a meta nacional. Mundo Argo da gestão financeira,
// com a "ponte" do fechamento mensal (a revenda dá o de acordo e informa a NFS-e). Nada aqui lê o financeiro interno da revenda.
//
// Regras de negócio (decididas com a Argo):
//   - Valor fixo: cada revenda tem um valor mensal na data de corte (dez/2026), digitado pelo ADM. Os clientes ativos até o corte
//     ficam dentro dele ("carteira").
//   - Correção anual: o ADM aplica o mesmo percentual do Reajuste anual de preços (Administração › Parâmetros) a todas as revendas.
//   - Aumento mensal: os clientes novos (mensalidade do Sistema Argo, Posto ou Loja, com o cupom
//     conferido pela Argo no mês) somam ao valor mensal o percentual da revenda sobre a mensalidade de cada um. Quem saiu (liberação
//     cancelada depois de liberada) é descontado. Vale a partir do mês seguinte (cupom conferido em janeiro → fevereiro), sem retroativo.
//     A aprovação fica em argoTrimestres (o nome da coleção ficou), com id {AAAA-MM}_{rid}.
//   - Fechamento mensal: o Financeiro Argo fecha o mês com o valor em vigor (mais estornos ou ajustes), a revenda dá o de acordo
//     ou contesta, emite a NFS-e com esse valor e informa o número; a Argo marca pago.
//   - Meta nacional: uma só para o país, em pontos (hoje 35 por mês). Cada produto vale os pontos da tabela que o ADM configura.
//     Conta o item conferido pela Argo no mês (contratos novos e aditivos; a carteira não conta). Batida a meta, o valor do ponto é o
//     prêmio total ÷ os pontos feitos no país, e cada revenda recebe os pontos dela × esse valor. Quem da equipe recebe é o gerente
//     que decide, no Financeiro da revenda.
// Quem vê o quê: ADM e Financeiro Argo, tudo (o ADM é quem muda valor fixo, percentual, correção, tabela de pontos e prêmio);
//   gerente da revenda, só o da própria revenda (e a meta nacional); os demais usuários, só a meta parcial que o ADM publicou.
// Dados: argoRepasse/{rid}, argoTrimestres/{AAAA-MM}_{rid} (aumento mensal), argoFechamentos/{AAAA-MM}_{rid}, argoMetas/{AAAA-MM},
//   argoParam/pontuacao. Regras: firestore.rules, bloco "Repasse" (explicado em docs/financeiro-firestore.rules).
// Prévia sem Firebase: window.sgRepDemo({ ... }).
(function () {
  const $ = id => document.getElementById(id);
  if (!$('viewRep')) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const nr = v => { const n = Number(String(v ?? '').replace(/\./g, (m, i, s) => s.includes(',') ? '' : m).replace(',', '.')); return isFinite(n) ? n : 0; };
  const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const pctTxt = p => (Math.round((Number(p) || 0) * 100) / 100).toLocaleString('pt-BR') + '%';
  const num = n => (Number(n) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const dt = ts => ts && ts.toDate ? ts.toDate() : ts && ts.seconds ? new Date(ts.seconds * 1000) : ts instanceof Date ? ts : typeof ts === 'string' && ts ? new Date(ts) : null;
  const fmtD = d => d ? d.toLocaleDateString('pt-BR') : '';
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const MESL = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const pad = n => String(n).padStart(2, '0');
  const compDe = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  const compAdd = (c, n) => { const [a, m] = c.split('-').map(Number), d = new Date(a, m - 1 + n, 1); return compDe(d); };
  const compTxt = c => { const [a, m] = String(c || '').split('-'); return m ? `${MES[+m - 1]}/${a}` : ''; };
  const compLongo = c => { const [a, m] = String(c || '').split('-'); return m ? `${MESL[+m - 1]} de ${a}` : ''; };
  const compIni = c => { const [a, m] = c.split('-').map(Number); return new Date(a, m - 1, 1); };
  const CORTE_COMP = '2026-12', CORTE = new Date(2027, 0, 1); // dezembro de 2026: o valor fixo; quem foi liberado até lá é carteira
  const META_PADRAO = 33, PREMIO_PADRAO = 22000; // janeiro/2027
  // Período do aumento (o código ainda chama de "tri"): o mês, "2027-01", que começa a valer no mês seguinte ("2027-02")
  const triDe = d => compDe(d);
  const triAdd = (t, n) => compAdd(t, n);
  const triIni = t => compIni(t);
  const triFim = t => compIni(compAdd(t, 1));
  const triAPartir = t => compAdd(t, 1);
  const triTxt = t => { const s = String(t || ''); if (s.includes('-T')) { const [a, q] = s.split('-T'); return `${q}º trimestre de ${a}`; } const l = compLongo(s); return l.charAt(0).toUpperCase() + l.slice(1); };
  const ST_FECH = { conferencia: ['aten', 'Com a revenda para o de acordo'], contestado: ['erro', 'Contestado pela revenda'], aprovado: ['ok', 'De acordo: aguardando a NFS-e'], nf: ['ok', 'NFS-e recebida: a pagar'], pago: ['ok', 'Pago'] };

  let F = null, db = null, perfil = null, admin = false, fin = false, gerente = false, demo = false, demoSo = false;
  let revs = {}, reps = {}, tris = {}, fechs = {}, metas = {}, param = null, libs = [], users = {};
  let unsubs = [], carregado = false, carregando = false, falha = '', msg = '';
  let aba = 'mes', comp = compDe(new Date()), tri = triAdd(triDe(new Date()), -1), compMeta = compDe(new Date()), aberto = '', editPts = false, editDir = false;
  let verPts = 'cliente', buscaPts = '', quemPts = ''; const gruposPts = new Set(); // lista de pontos da Meta nacional
  const argo = () => admin || fin;
  const minhaRev = () => perfil?.revenda || '';
  const quem = () => perfil?.nome || perfil?.email || '';
  const agora = () => (demo ? new Date() : F.serverTimestamp());
  const evento = txt => ({ em: new Date(), por: quem(), txt });

  /* ---------- Cálculos ---------- */
  // Valor mensal do repasse de uma revenda numa competência: valor fixo do corte + correções e aumentos mensais que já valiam
  function eventosOrd(rep) {
    return (Array.isArray(rep?.eventos) ? rep.eventos : []).slice().sort((a, b) => String(a.aPartir).localeCompare(String(b.aPartir)) || (dt(a.em) || 0) - (dt(b.em) || 0));
  }
  function linhaDoTempo(rep) {
    let v = r2(rep?.valorCorte); const L = [{ aPartir: CORTE_COMP, txt: 'Valor fixo na data de corte', valor: v, delta: v }];
    eventosOrd(rep).forEach(e => {
      const antes = v;
      if (e.tipo === 'correcao') v = r2(v * (1 + nr(e.pct) / 100));
      else if (e.tipo === 'tri') v = r2(v + nr(e.delta));
      L.push({ ...e, txt: e.tipo === 'correcao' ? `Correção anual de ${pctTxt(e.pct)}` : (String(e.tri || '').includes('-T') ? 'Fechamento trimestral: ' : 'Aumento de ') + (String(e.tri || '').includes('-T') ? triTxt(e.tri) : compLongo(e.tri || '')), valor: v, delta: r2(v - antes) });
    });
    return L;
  }
  function valorEm(rep, c) { let v = 0; linhaDoTempo(rep).forEach(e => { if (String(e.aPartir) <= c) v = e.valor; }); return c < CORTE_COMP ? 0 : v; }
  const nomeRev = rid => revs[rid]?.nome || reps[rid]?.revNome || 'Revenda';
  // Revenda sem repasse (1.12.28, pedido do Diego para a Argo Matriz - RS): vendedores CLT, sem valor fixo, aumento, notas nem fechamento.
  // argoRepasse/{rid}.semRepasse = true (ADM). Na meta nacional cada funcionário pontua e recebe sozinho (chave 'v:<uid>').
  const semRepasse = rid => !!reps[rid]?.semRepasse;
  // Notas divididas (1.12.28): vendedores que emitem a própria nota para a Argo, com valor fixo; a revenda emite o restante.
  // argoRepasse/{rid}.emissores [{uid, nome, valor}] (ADM). No fechamento vira partes {uid: {nome, valor, nf, pago}} e vendPartes [uid].
  const emissoresDe = rid => (Array.isArray(reps[rid]?.emissores) ? reps[rid].emissores : []).filter(e => e && e.uid && nr(e.valor) > 0);
  const somaEmissores = rid => r2(emissoresDe(rid).reduce((a, e) => a + nr(e.valor), 0));
  const totalFech = f => r2(nr(f.valor) + (f.ajustes || []).reduce((a, x) => a + nr(x.valor), 0));
  const partesDe = f => Object.entries(f?.partes || {}).map(([uid, p]) => ({ uid, ...p })).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  const parteRev = f => r2(totalFech(f) - partesDe(f).reduce((a, p) => a + nr(p.valor), 0));

  // Clientes novos e saídas de um mês (só ADM e Financeiro Argo, que leem todas as liberações)
  // mensalidade do Sistema Argo (entra no aumento mensal): pela classificação do catálogo, ou pelo nome nas liberações antigas
  const sistema = x => x.classe ? ['posto', 'loja', 'light'].includes(x.classe) : !!x.pedeCupom;
  // Mínimo de clientes (1.12.29): a revenda só ganha aumento depois de ter o mínimo de clientes. Cada mensalidade do Sistema Argo é um cliente (chaves),
  // seja posto, loja ou filial, com quantos produtos tiver. argoRepasse/{rid}.carteiraIni (clientes em dez/2026, informado pelo ADM)
  // e .minimo (vazio = o geral, argoParam/pontuacao.minClientes). Sem mínimo, vale a regra de antes: todo cliente novo gera aumento.
  const cliK = x => String(x.cnpj || '').replace(/\D/g, '') || 'n:' + norm(x.fantasia || x.cliente || x.id);
  // Cada unidade de mensalidade do Sistema Argo é um cliente (um CNPJ): o posto e a loja têm CNPJs diferentes, mesmo vindo na
  // mesma proposta (a liberação guarda o CNPJ da proposta), e a Central com 3 filiais traz quantidade 3. Posto e Light são o mesmo posto.
  const tipoSis = x => ['posto', 'loja', 'light'].includes(x.classe) ? (x.classe === 'loja' ? 'loja' : 'posto') : /loja/i.test(x.desc || '') && !/light/i.test(x.desc || '') ? 'loja' : 'posto';
  const chaves = x => Array.from({ length: Math.max(1, Math.round(nr(x.qty) || 1)) }, (_, i) => `${cliK(x)}|${tipoSis(x)}|${i + 1}`);
  const minGeral = () => Math.max(0, Math.round(nr(param?.minClientes)));
  const temMinProprio = rid => reps[rid]?.minimo !== undefined && reps[rid]?.minimo !== null && reps[rid]?.minimo !== '';
  const minimoDe = rid => temMinProprio(rid) ? Math.max(0, Math.round(nr(reps[rid].minimo))) : minGeral();
  // clientes da revenda antes de uma data: carteira de dez/2026 + CNPJs novos ainda ativos − CNPJs da carteira que cancelaram
  function clientesAte(rid, fim) {
    const its = libs.filter(x => x.revenda === rid && sistema(x)), cart = its.filter(x => x.carteira || x.legado);
    const cartK = new Set(cart.flatMap(chaves)), can = x => x.st === 'can' && dt(x.cancel?.em) && dt(x.cancel.em) < fim;
    const novos = new Set(), saiu = new Set();
    its.filter(x => !x.carteira && !x.legado).forEach(x => { const c = dt(x.conferencia?.em); if (c && c >= CORTE && c < fim && !can(x)) chaves(x).forEach(k => { if (!cartK.has(k)) novos.add(k); }); });
    cart.filter(x => can(x) && dt(x.cancel.em) >= CORTE).forEach(x => chaves(x).forEach(k => saiu.add(k)));
    cart.filter(x => !can(x)).forEach(x => chaves(x).forEach(k => saiu.delete(k)));
    its.filter(x => !x.carteira && !x.legado && !can(x)).forEach(x => chaves(x).forEach(k => saiu.delete(k)));
    const base = Math.max(0, Math.round(nr(reps[rid]?.carteiraIni)));
    return { base, novos, saiu: saiu.size, total: Math.max(0, base + novos.size - saiu.size), cartK };
  }
  // Liberado e cancelado: o ganho fica no mês da liberação e a perda no mês do cancelamento, na meta e no repasse, com o mês da liberação
  // aberto ou fechado. No mesmo mês, não soma nem desconta. Carteira e legado estão no valor fixo: o cancelamento sempre desconta.
  const mesmoMes = x => { const a = dt(x.conferencia?.em), b = dt(x.cancel?.em); return x.st === 'can' && !!a && !!b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth(); };
  const somou = x => x.st === 'ok' || (x.st === 'can' && !!dt(x.cancel?.em) && !mesmoMes(x));
  const anulou = x => !x.carteira && !x.legado && mesmoMes(x);
  function movimentoTri(rid, t) {
    const ini = triIni(t), fim = triFim(t), pct = nr(reps[rid]?.pctNovo);
    const dentro = d => d && d >= ini && d < fim && d >= CORTE;
    const min = minimoDe(rid), antes = min ? clientesAte(rid, ini) : null, vistos = new Set(antes ? antes.novos : []);
    let rodando = antes ? antes.total : 0;
    const base = x => ({ lib: x.id, cliente: x.fantasia || x.cliente || '', cnpj: x.cnpj || '', desc: x.desc || '', vendedor: x.vendedor || '', vendNome: x.vendNome || '', valor: r2(x.valor) });
    const novosL = libs.filter(x => x.revenda === rid && somou(x) && sistema(x) && !x.carteira && !x.legado && dentro(dt(x.conferencia?.em))).map(x => ({ t: 'n', x, d: dt(x.conferencia.em) }));
    const saidasL = libs.filter(x => x.revenda === rid && x.st === 'can' && sistema(x) && x.conferencia && !anulou(x) && dentro(dt(x.cancel?.em))).map(x => ({ t: 's', x, d: dt(x.cancel.em) }));
    // o CNPJ continua cliente se tiver outra mensalidade do Sistema Argo ativa depois desta data
    const ativaEm = (y, d) => (y.carteira || y.legado || (dt(y.conferencia?.em) && dt(y.conferencia.em) <= d)) && !(y.st === 'can' && dt(y.cancel?.em) && dt(y.cancel.em) <= d);
    const outraAtiva = (x, k, d) => libs.some(y => y.id !== x.id && y.revenda === rid && sistema(y) && !anulou(y) && ativaEm(y, d) && chaves(y).includes(k));
    // valor de uma unidade da mensalidade (a Central com 3 filiais divide o valor por 3)
    const porUn = x => r2(nr(x.valor) / Math.max(1, Math.round(nr(x.qty) || 1)) * pct / 100);
    const novos = [], saidas = [];
    // Com mínimo, em ordem de data: o cliente novo só soma depois do mínimo, e o cancelamento só desconta enquanto a revenda está acima dele
    [...novosL, ...saidasL].sort((p, q) => p.d - q.d || (p.t === 'n' ? -1 : 1)).forEach(({ t: tp, x }) => {
      if (tp === 'n') {
        let acima = chaves(x).length, nums = [];
        if (min) { acima = 0; chaves(x).forEach(k => { if (!antes.cartK.has(k) && !vistos.has(k)) { vistos.add(k); rodando++; } nums.push(rodando); if (rodando > min) acima++; }); }
        const abaixo = !!min && acima === 0;
        novos.push({ ...base(x), acrescimo: acima === chaves(x).length ? r2(nr(x.valor) * pct / 100) : r2(porUn(x) * acima), ...(min ? { cliN: nums.length > 1 ? `${nums[0]} a ${nums[nums.length - 1]}` : rodando, abaixo, ...(acima && acima < nums.length ? { parcial: acima } : {}) } : {}), em: dt(x.conferencia.em).toISOString() });
      } else {
        let acima = chaves(x).length;
        if (min) { acima = 0; chaves(x).forEach(k => { if (rodando > min) acima++; if (!outraAtiva(x, k, dt(x.cancel.em))) rodando = Math.max(0, rodando - 1); }); }
        const abaixo = !!min && acima === 0;
        saidas.push({ ...base(x), desconto: acima === chaves(x).length ? r2(nr(x.valor) * pct / 100) : r2(porUn(x) * acima), motivo: x.cancel?.motivo || '', ...(min ? { cliN: rodando, abaixo, ...(acima && acima < chaves(x).length ? { parcial: acima } : {}) } : {}) });
      }
    });
    const delta = r2(novos.reduce((a, x) => a + x.acrescimo, 0) - saidas.reduce((a, x) => a + x.desconto, 0));
    return { novos, saidas, delta, pct, ...(min ? { minimo: min, clientes: clientesAte(rid, fim).total } : {}) };
  }

  // Pontos de um item pela tabela de produtos do ADM: a linha da tabela cujo nome aparece na descrição do item (a mais longa ganha)
  const chave = s => ' ' + norm(s).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  function pontosTabela(x, tab) {
    const d = chave(x.desc); let melhor = null;
    (tab || []).forEach(t => { const n = chave(t.desc); if (n.length < 3 || !d.includes(n)) return; if (!melhor || n.length > chave(melhor.desc).length) melhor = t; });
    if (!melhor) return 0;
    return nr(melhor.pts) * (melhor.porQtd ? Math.max(1, Math.round(nr(x.qty) || 1)) : 1);
  }
  const r3 = n => Math.round((Number(n) || 0) * 1000) / 1000;
  // Regras por faixa de valor da mensalidade do Sistema Argo (tabela de jan/2027). O ADM muda os números em Tabela de pontuação.
  const REGRAS = { menPadrao: 1037, lic1: 5000, pLic1: 3, lic2: 2000, pLic2: 2, pPadrao: 1, pAbaixo: 0.75, pLight: 0.5, pImpl: 0.5,
    pDiretaVenda: 0.25, pDiretaImpl: 0.25, lojaLim: 600, pLojaAcima: 0.5, pLojaAbaixo: 0.25, divLim: 599, pLojaDiv: 0.1, pEmpAcima: 0.25, pEmpAbaixo: 0.1 };
  const regras = () => ({ ...REGRAS, ...(param?.regras || {}) });
  // Pontos de um item: { venda, impl, regra }. A mensalidade do Sistema Argo (Posto ou Loja) conta por CNPJ (× quantidade), pela faixa:
  //   posto: só a licença cobrada pela Argo dá as faixas de 3 e 2 pontos; a cobrada pela revenda (licRev) não conta, e vale a mensalidade.
  //     licença ≥ R$ 5 mil = 3; ≥ R$ 2 mil = 2; senão mensalidade no padrão = 1, abaixo = 0,75, Argo Light = 0,5.
  //     Implantação Remota feita pela Argo (Remoto Argo, na proposta): a venda perde 0,5 e a Implantação Remota ganha 0,5.
  //     Remoto Revenda, Presencial ou Só combustível: a venda fica com tudo. Remota sem a escolha (propostas antigas): vale a regra
  //     anterior, pela licença de implantação faturada pela Argo (pi.licArgo).
  //   venda direta da Argo (sem revenda): 0,25 para a venda e 0,25 para a Implantação Remota.
  //   loja de posto ou de conveniência: mensalidade ≥ R$ 600 = 0,5, abaixo = 0,25.
  //   loja diversa = 0,1 abaixo de R$ 599 (acima, 0,25); empresa diversa e holding: acima de R$ 599 = 0,25, abaixo = 0,1.
  // Os demais produtos vêm da tabela de produtos.
  // x.classe (de/para do catálogo, gravado na liberação): 'nao' não pontua; 'p:<produto>' usa essa linha da tabela;
  // posto / loja / light seguem as faixas do Sistema Argo. Sem classe (liberações antigas), vale o nome (pedeCupom).
  // x.ptsManual = { total, por, em }: pontos daquele item trocados pelo ADM em Liberações (as regras só deixam o ADM gravar). Vale no lugar
  // do calculado; a Implantação Remota fica com a parte dela pela regra (até o total) e a diferença vai para a venda. 'Não pontua' prevalece.
  const ajustado = x => x.classe !== 'nao' && typeof x.ptsManual?.total === 'number' && x.ptsManual.total >= 0;
  function pontosDe(x, tab) {
    const c = pontosCalc(x, tab); if (!ajustado(x)) return c;
    const t = r3(x.ptsManual.total), impl = Math.min(c.impl, t);
    return { venda: r3(t - impl), impl: r3(impl), regra: 'Ajustado pelo ADM' };
  }
  function pontosCalc(x, tab) {
    const pi = x.pi || {}, cl = String(x.classe || '');
    if (cl === 'nao') return { venda: 0, impl: 0, regra: 'Não pontua' };
    if (cl.startsWith('p:')) { const t = (tab || []).find(r => norm(r.desc) === norm(cl.slice(2))); return { venda: t ? r3(nr(t.pts) * (t.porQtd ? Math.max(1, Math.round(nr(x.qty) || 1)) : 1)) : 0, impl: 0, regra: cl.slice(2) }; }
    const sist = ['posto', 'loja', 'light'].includes(cl) || (!cl && x.pedeCupom);
    if (!sist) return { venda: pontosTabela(x, tab), impl: 0, regra: '' };
    const R = regras(), q = Math.max(1, Math.round(nr(x.qty) || 1)), men = nr(pi.menUnit), licRev = nr(pi.licUnit) > 0 && (pi.licRev === true || pi.licArgo === false), lic = licRev ? 0 : nr(pi.licUnit), tc = pi.tipoCli || '';
    let p, regra, impl = 0;
    // venda direta da Argo (sem revenda: diretoria, Argo): o sistema vale 0,5, metade para a venda e metade para quem implanta
    if (direta(x)) return { venda: r3(R.pDiretaVenda * q), impl: r3(R.pDiretaImpl * q), regra: 'Venda direta da Argo' };
    if (tc === 'Loja diversa') { p = men < R.divLim ? R.pLojaDiv : R.pEmpAcima; regra = 'Loja diversa'; }
    else if (tc === 'Empresa diversa' || tc === 'Holding') { p = men >= R.divLim ? R.pEmpAcima : R.pEmpAbaixo; regra = tc; }
    else if (cl === 'loja' || (!cl && /loja/i.test(x.desc)) || tc === 'Loja de conveniência') { p = men >= R.lojaLim ? R.pLojaAcima : R.pLojaAbaixo; regra = 'Loja'; }
    else {
      if (lic >= R.lic1) { p = R.pLic1; regra = 'Posto, licença de ' + brl(R.lic1); }
      else if (lic >= R.lic2) { p = R.pLic2; regra = 'Posto, licença de ' + brl(R.lic2); }
      else if (cl === 'light' || pi.light) { p = R.pLight; regra = 'Posto Argo Light'; }
      else if (men >= R.menPadrao) { p = R.pPadrao; regra = 'Posto, mensalidade no padrão'; }
      else { p = R.pAbaixo; regra = 'Posto, mensalidade abaixo do padrão'; }
      const iq = pi.implQuem, argoImpl = iq ? iq === 'Argo' || (iq === '?' && pi.licArgo) : pi.licArgo;
      if (argoImpl) { impl = Math.min(p, R.pImpl); p = p - impl; regra += iq === 'Argo' ? ', Remoto Argo' : ', implantação faturada pela Argo'; }
    }
    return { venda: r3(p * q), impl: r3(impl * q), regra };
  }
  // Tabela de janeiro/2027 (enviada pela Argo). Vale enquanto o ADM não salvar outra.
  const ITENS_PADRAO = [['Aplicativo Argo 360', 2], ['Módulo adicional app', 0.5], ['Conversão de Central', 0.5], ['Nota de Serviço Nacional', 0.5], ['Conciliação Argo', 0.5],
    ['Portal do Cliente', 0.25], ['Espelho de vendas', 0.25, true], ['PIX Verdecard', 0.25, true], ['MDF-e e CT-e', 0.25], ['MDF-e', 0.125], ['CT-e', 0.125], ['CIOT', 0.125], ['Comandas', 0.25]]
    .map(([desc, pts, porQtd]) => ({ desc, pts, porQtd: !!porQtd }));
  // Venda direta da Argo: vendedor sem revenda ou marcado pelo ADM em Meta nacional › Venda direta da Argo (regra geral, todos os meses).
  // Prevalece sobre a revenda, também a sem repasse (CLT): a venda vai para '_argo' e vale pDiretaVenda + pDiretaImpl
  const diretos = () => Array.isArray(param?.diretos) ? param.diretos : [];
  const direta = x => !x.revenda || diretos().includes(x.vendedor);
  // nomes da Tabela de pontuação, para o de/para do catálogo (Parâmetros) e da tela Liberações
  window.sgMetaProdutos = () => tabela().map(t => String(t.desc || '').trim()).filter(Boolean);
  const tabela = () => Array.isArray(param?.itens) ? param.itens : ITENS_PADRAO;
  const metaPadrao = () => nr(param?.meta) || META_PADRAO;
  const PART = { _impl: 'Implantação Remota', _argo: 'Venda direta da Argo' };
  // Meta de um mês, calculada das liberações (Argo). Devolve o mesmo formato gravado em argoMetas/{AAAA-MM}.
  // Soma os itens conferidos no mês (fora carteira e legado) e desconta, no mês do cancelamento, os pontos de quem saiu.
  // Movimentos de pontos de um mês, um por item e por quem recebe: { x, k, nome, rev, tipo: 'venda' | 'impl' | 'perda', pts, em }.
  // A meta (calcMeta) e a lista por cliente (listaPontos) usam os mesmos, para nunca darem totais diferentes.
  function movimentos(c) {
    const ini = compIni(c), fim = compIni(compAdd(c, 1)); const L = [];
    const mov = (x, tipo, k, nome, pts, em, rev) => { if (pts) L.push({ x, tipo, k, nome, pts, em, rev: rev || '' }); };
    libs.forEach(x => {
      if (x.carteira || x.legado) return;
      const conf = dt(x.conferencia?.em); if (!conf || conf < CORTE) return;
      const clt = !direta(x) && semRepasse(x.revenda) && x.vendedor;
      const k = direta(x) ? '_argo' : clt ? 'v:' + x.vendedor : x.revenda, nome = k === '_argo' ? PART._argo : clt ? `${x.vendNome || 'Vendedor'} (${x.revNome || nomeRev(x.revenda)})` : (x.revNome || nomeRev(x.revenda));
      if (somou(x) && conf >= ini && conf < fim) { const p = pontosDe(x, tabela()); mov(x, 'venda', k, nome, p.venda, conf, clt ? x.revenda : ''); mov(x, 'impl', '_impl', PART._impl, p.impl, conf); }
      const can = x.st === 'can' && dt(x.cancel?.em);
      // liberado e cancelado no mesmo mês: não somou, então não desconta (fica zero)
      if (can && can >= ini && can < fim && !mesmoMes(x)) mov(x, 'perda', k, nome, -pontosDe(x, tabela()).venda, can, clt ? x.revenda : ''); // serviço perdido: perde o mesmo da venda
    });
    return L;
  }
  function calcMeta(c) {
    const salvo = metas[c] || {}, porRevenda = {}; let pontos = 0;
    const somar = (k, nome, v, perda, rev) => { if (!v) return; const r = porRevenda[k] = porRevenda[k] || { nome, pontos: 0, itens: 0, perdas: 0, ...(rev ? { rev } : {}) }; r.pontos = r3(r.pontos + v); if (perda) r.perdas++; else r.itens++; pontos = r3(pontos + v); };
    movimentos(c).forEach(m => somar(m.k, m.nome, m.pts, m.tipo === 'perda', m.rev));
    const meta = nr(salvo.meta) || metaPadrao(), premio = salvo.premio !== undefined ? nr(salvo.premio) : param?.premio !== undefined ? nr(param.premio) : PREMIO_PADRAO;
    return fecharConta({ comp: c, meta, premio, pontos, porRevenda });
  }
  function fecharConta(m) {
    const batida = m.pontos >= m.meta && m.meta > 0, vp = batida && m.pontos ? m.premio / m.pontos : 0;
    Object.values(m.porRevenda || {}).forEach(r => { r.valor = r2(Math.max(0, r.pontos) * vp); });
    return { ...m, batida, valorPonto: Math.round(vp * 10000) / 10000 };
  }
  /* Meta parcial (1.12.30, pedido do Diego): o ADM publica uma foto dos pontos do mês, por revenda, para todos os usuários e para o WhatsApp.
     Fica em argoMetas/{mês}.parcial = { em, por, pontos, meta, premio, linhas: [{ rev, nome, pontos }] } e só muda ao publicar de novo.
     Sem nome de cliente nem de vendedor: os vendedores CLT (chave 'v:<uid>') somam na revenda deles. */
  function parcialDe(c) {
    const m = calcMeta(c), G = {};
    Object.entries(m.porRevenda).forEach(([k, x]) => { const id = x.rev || k, g = G[id] = G[id] || { rev: id, nome: x.rev ? nomeRev(x.rev) : x.nome || nomeRev(k), pontos: 0 }; g.pontos = r3(g.pontos + x.pontos); });
    return { em: new Date(), por: quem(), pontos: m.pontos, meta: m.meta, premio: m.premio, linhas: Object.values(G).filter(g => g.pontos).sort((a, b) => b.pontos - a.pontos || a.nome.localeCompare(b.nome, 'pt-BR')) };
  }
  const podePublicar = () => admin && !document.body.classList.contains('is-dir'); // Diretoria só consulta
  const metaDoMes = c => argo() && !(metas[c]?.st === 'fechada') ? calcMeta(c) : metas[c] ? fecharConta(metas[c]) : null;

  /* ---------- Desenho ---------- */
  const seta = (dir, data) => `<button type="button" class="rpnav" data-rp="${data}" aria-label="${dir < 0 ? 'Anterior' : 'Seguinte'}">${dir < 0 ? '‹' : '›'}</button>`;
  const selo = (cls, t) => `<span class="lbselo ${cls}">${esc(t)}</span>`;
  const kpi = (rot, val, sub, hero) => `<div class="finkpi${hero ? ' hero' : ''}"><small>${esc(rot)}</small><b class="ctnum">${val}</b>${sub ? `<span class="rpksub">${sub}</span>` : ''}</div>`;
  function desenhar() {
    if (!naTela() && !demo) return;
    $('rpSub').textContent = argo() ? 'O que a Argo paga a cada revenda: valor fixo, correção anual, aumento mensal, fechamento do mês e a meta nacional.' : 'O repasse da Argo para a sua revenda e a meta nacional.';
    if (soMeta()) { aba = 'meta'; $('rpSub').textContent = 'A meta nacional do mês, publicada pela Argo.'; }
    const abas = soMeta() ? [['meta', 'Meta nacional']] : [['mes', 'Fechamento do mês'], ['tri', 'Aumento mensal'], ['rep', argo() ? 'Valores fixos' : 'Meu repasse'], ['meta', 'Meta nacional']];
    $('rpAbas').innerHTML = abas.map(([k, n]) => `<button type="button" data-aba="${k}" aria-pressed="${aba === k}">${n}</button>`).join('');
    $('rpMsg').textContent = falha || msg;
    if (!carregado && !demo) { $('rpBody').innerHTML = '<p class="lbvazio">Carregando…</p>'; return; }
    const at = document.activeElement, foco = at && at.id === 'rpBuscaPts' ? [at.selectionStart, at.selectionEnd] : null; // dado novo chegando não tira o cursor da busca
    $('rpBody').innerHTML = aba === 'mes' ? telaMes() : aba === 'tri' ? telaTri() : aba === 'rep' ? telaRep() : telaMeta();
    if (foco && $('rpBuscaPts')) { $('rpBuscaPts').focus(); $('rpBuscaPts').setSelectionRange(...foco); }
  }
  // Revendas que entram no repasse (as do contrato de repasse; o ADM vê também as que ainda não têm valor)
  const ridsArgo = () => [...new Set([...Object.keys(revs), ...Object.keys(reps)])].sort((a, b) => nomeRev(a).localeCompare(nomeRev(b), 'pt-BR'));
  const ridsVisiveis = () => argo() ? ridsArgo() : minhaRev() ? [minhaRev()] : [];

  /* Fechamento do mês */
  function telaMes() {
    const rows = ridsVisiveis().map(rid => ({ rid, f: fechs[`${comp}_${rid}`], v: valorEm(reps[rid], comp) })).filter(x => x.f || x.v > 0);
    const totalF = totalFech;
    const falta = rows.filter(x => !x.f && x.v > 0).length, fim = compIni(compAdd(comp, 1)) <= new Date();
    const soma = rows.reduce((a, x) => a + (x.f ? totalF(x.f) : x.v), 0);
    let h = `<div class="rpbar">${seta(-1, 'comp-')}<b class="rpper">${esc(compLongo(comp))}</b>${seta(1, 'comp+')}
      ${argo() && falta ? `<button type="button" class="primary" data-rp="fecharMes"${fim || comp <= compDe(new Date()) ? '' : ' disabled'}>Fechar o mês (${falta} revenda${falta === 1 ? '' : 's'})</button>` : ''}</div>`;
    // o aumento do mês anterior entra no valor deste mês: avisa se ainda não foi aprovado
    const ant = compAdd(comp, -1), semAum = argo() && ant >= triDe(CORTE) ? ridsArgo().filter(rid => reps[rid] && !semRepasse(rid) && !tris[`${ant}_${rid}`] && (() => { const m = movimentoTri(rid, ant); return m.novos.length || m.saidas.length; })()) : [];
    const curtos = argo() ? rows.filter(x => !x.f && x.v > 0 && x.v < somaEmissores(x.rid)) : [];
    if (curtos.length) h += `<p class="lbmsg lberro">O repasse não cobre as notas dos vendedores: ${curtos.map(x => esc(nomeRev(x.rid)) + ' (' + brl(x.v) + ' para ' + brl(somaEmissores(x.rid)) + ' em notas de vendedores)').join(', ')}. Ajuste em Valores fixos › Quem emite a nota: essa revenda não fecha até lá.</p>`;
    if (semAum.length) h += `<p class="lbmsg">Antes de fechar, aprove o aumento de ${esc(compLongo(ant))} na aba Aumento mensal (${semAum.map(nomeRev).map(esc).join(', ')}). Sem isso, o mês fecha com o valor antigo.</p>`;
    if (argo()) h += `<div class="finkpis rpkpis">${kpi('Repasse do mês', brl(soma), `${rows.length} revenda${rows.length === 1 ? '' : 's'}`, true)}${kpi('Com a revenda', String(rows.filter(x => x.f && ['conferencia', 'contestado'].includes(x.f.st)).length))}${kpi('Aguardando NFS-e', String(rows.filter(x => x.f?.st === 'aprovado').length))}${kpi('A pagar', String(rows.filter(x => x.f?.st === 'nf').length))}${kpi('Pago', String(rows.filter(x => x.f?.st === 'pago').length))}</div>`;
    if (!rows.length) return h + `<p class="lbvazio">${argo() ? 'Nenhuma revenda com valor de repasse neste mês. Cadastre o valor fixo em "Valores fixos".' : 'A Argo ainda não fechou o repasse deste mês.'}</p>`;
    if (argo()) h += `<div class="cttab"><table><thead><tr><th>Revenda</th><th class="r">Repasse</th><th class="r">Ajustes</th><th class="r">Total</th><th>Situação</th></tr></thead><tbody>${rows.map(({ rid, f, v }) => {
      const aj = f ? (f.ajustes || []).reduce((a, x) => a + nr(x.valor), 0) : 0, s = f ? ST_FECH[f.st] || ['aten', f.st] : ['neutro', 'Mês não fechado'];
      return `<tr data-abre="${esc(rid)}" tabindex="0"${aberto === rid ? ' class="sel"' : ''}><td>${esc(nomeRev(rid))}</td><td class="r ctnum">${brl(f ? f.valor : v)}</td><td class="r ctnum">${aj ? brl(aj) : '—'}</td><td class="r ctnum">${brl(f ? totalF(f) : v)}</td><td>${selo(s[0], s[1])}</td></tr>`;
    }).join('')}</tbody></table></div>`;
    const sel = rows.find(x => x.rid === aberto) || (!argo() ? rows[0] : null);
    if (sel) h += detalheMes(sel.rid, sel.f, sel.v, totalF);
    return h;
  }
  function detalheMes(rid, f, v, totalF) {
    const acts = [];
    if (!f) return `<div class="lbdet"><div class="lbdh"><div><h3>${esc(nomeRev(rid))} · ${esc(compTxt(comp))}</h3><p>Valor em vigor: ${brl(v)}. O mês ainda não foi fechado.</p></div></div></div>`;
    if (argo()) {
      if (['conferencia', 'contestado'].includes(f.st)) acts.push('<button type="button" data-rp="ajuste">Lançar estorno ou ajuste</button>');
      if (f.st === 'contestado') acts.push('<button type="button" class="primary" data-rp="reenviar">Reenviar para a revenda</button>');
      if (['aprovado', 'nf'].includes(f.st) && !partesDe(f).length) acts.push('<button type="button" class="primary" data-rp="pago">Marcar pago</button>');
      if (f.st !== 'conferencia') acts.push('<button type="button" data-rp="reabrirMes">Voltar para a revenda</button>');
    }
    if (gerente && rid === minhaRev()) {
      if (f.st === 'conferencia') acts.push('<button type="button" class="primary" data-rp="deacordo">De acordo</button>', '<button type="button" data-rp="contestar">Contestar</button>');
      if (f.st === 'aprovado') acts.push(`<button type="button" class="primary" data-rp="nf">Informar a NFS-e${partesDe(f).length ? ' da revenda' : ''}</button>`, '<button type="button" data-rp="abrirNf">Emitir em Notas fiscais</button>');
    }
    const h = (f.hist || []).slice().reverse();
    return `<div class="lbdet" role="region" aria-label="Fechamento selecionado"><div class="lbdh"><div><h3>${esc(nomeRev(rid))} · ${esc(compLongo(comp))}</h3><p>${selo(...(ST_FECH[f.st] || ['aten', f.st]))}</p></div>${argo() ? '<button type="button" class="lbx" data-rp="fechar" aria-label="Fechar">✕</button>' : ''}</div>
      <p class="lbdl">Repasse em vigor: <b>${brl(f.valor)}</b>${(f.ajustes || []).length ? '' : '. Sem ajustes.'}</p>
      ${(f.ajustes || []).length ? `<ul class="rplst">${f.ajustes.map((a, i) => `<li><span>${esc(a.desc)}</span><b class="ctnum">${brl(a.valor)}</b>${argo() && ['conferencia', 'contestado'].includes(f.st) ? `<button type="button" class="lbx" data-rp="tirarAj" data-i="${i}" aria-label="Tirar ajuste">✕</button>` : ''}</li>`).join('')}</ul>` : ''}
      ${partesDe(f).length ? tabelaPartes(rid, f) : `<p class="lbdl">Total para a NFS-e: <b class="ctnum">${brl(totalF(f))}</b></p>`}
      ${f.contestacao?.txt ? `<p class="lbdl lberro">Contestação: ${esc(f.contestacao.txt)}</p>` : ''}
      ${f.nf?.numero ? `<p class="lbdl">NFS-e nº <b>${esc(f.nf.numero)}</b>${f.nf.por ? ' · informada por ' + esc(f.nf.por) : ''}</p>` : ''}
      ${acts.length ? `<div class="lbdacts">${acts.join('')}</div>` : ''}
      ${h.length ? `<ul class="lbhist">${h.slice(0, 30).map(e => `<li><time>${esc(fmtD(dt(e.em)))}</time><span>${e.por ? '<b>' + esc(e.por) + '</b> ' : ''}${esc(e.txt)}</span></li>`).join('')}</ul>` : ''}
    </div>`;
  }

  // Notas do mês: uma linha por vendedor que emite a própria nota e a da revenda (o restante); a Argo marca cada uma paga
  function tabelaPartes(rid, f) {
    const P = partesDe(f), rev = parteRev(f), podePagar = argo() && ['aprovado', 'nf'].includes(f.st);
    const sit = (nf, pago) => pago ? selo('ok', 'Pago') : nf?.numero ? selo('ok', 'NFS-e nº ' + nf.numero) : selo('aten', 'Aguardando a NFS-e');
    const linha = (k, nome, valor, nf, pago, obs) => `<tr><td>${esc(nome)}${obs ? `<small class="rpobs">${esc(obs)}</small>` : ''}</td><td class="r ctnum">${brl(valor)}</td><td>${sit(nf, pago)}</td><td>${podePagar && !pago && nf?.numero ? `<button type="button" data-rp="pagoParte" data-parte="${esc(k)}">Marcar pago</button>` : ''}</td></tr>`;
    return `<h4 class="rph">Notas para a Argo</h4><div class="cttab"><table><thead><tr><th>Quem emite</th><th class="r">Valor</th><th>Situação</th><th></th></tr></thead><tbody>
      ${P.map(p => linha(p.uid, p.nome, p.valor, p.nf, p.pago, 'vendedor, desconta da comissão')).join('')}${linha('_rev', nomeRev(rid), rev, f.nf, f.pagoRev, 'restante do repasse')}
      <tr><td><b>Total do repasse</b></td><td class="r ctnum"><b>${brl(totalFech(f))}</b></td><td colspan="2"></td></tr></tbody></table></div>
      ${rev < 0 ? '<p class="lbdl lberro">As notas dos vendedores passam do total: lance um ajuste ou mude os valores em Valores fixos.</p>' : ''}`;
  }

  /* Aumento mensal (clientes novos e saídas do mês) */
  function telaTri() {
    const fimOk = triFim(tri) <= new Date();
    let h = `<div class="rpbar">${seta(-1, 'tri-')}<b class="rpper">${esc(triTxt(tri))} <small>(cupons conferidos no mês, vale a partir de ${esc(compLongo(triAPartir(tri)))})</small></b>${seta(1, 'tri+')}</div>`;
    if (tri < triDe(CORTE)) return h + '<p class="lbvazio">Antes da data de corte (dezembro de 2026) não há aumento: os clientes ativos estão dentro do valor fixo.</p>';
    if (!argo()) {
      const t = tris[`${tri}_${minhaRev()}`];
      if (!t) return h + `<p class="lbvazio">${fimOk ? 'A Argo ainda não aprovou o aumento deste mês.' : 'O mês ainda não terminou.'} Os clientes novos entram quando o cupom é conferido.</p>`;
      return h + cardTri(minhaRev(), t, true);
    }
    const rids = ridsArgo().filter(rid => (reps[rid] && !semRepasse(rid)) || tris[`${tri}_${rid}`]);
    if (!rids.length) return h + '<p class="lbvazio">Cadastre o valor fixo e o percentual de cada revenda em "Valores fixos".</p>';
    if (!fimOk) h += `<p class="lbmsg">O mês termina em ${esc(fmtD(new Date(triFim(tri) - 1)))}. Até lá é uma prévia: dá para aprovar depois do último dia.</p>`;
    return h + rids.map(rid => { const t = tris[`${tri}_${rid}`]; return cardTri(rid, t || { ...movimentoTri(rid, tri), ajustes: pendAj[`${tri}_${rid}`] || [], st: 'previa' }, !!t, fimOk); }).join('');
  }
  function cardTri(rid, t, gravado, fimOk) {
    const novos = t.novos || [], saidas = t.saidas || [], ajs = t.ajustes || [];
    const delta = gravado ? nr(t.delta) : r2(nr(t.delta) + ajs.reduce((a, x) => a + nr(x.valor), 0));
    const antes = valorEm(reps[rid], compAdd(triAPartir(tri), -1));
    const acts = [];
    if (argo() && !gravado) acts.push(`<button type="button" class="primary" data-rp="aprovarTri" data-rid="${esc(rid)}"${fimOk ? '' : ' disabled'}>Aprovar: ${delta >= 0 ? '+' : ''}${brl(delta)} a partir de ${esc(compTxt(triAPartir(tri)))}</button>`);
    if (admin && gravado) acts.push(`<button type="button" data-rp="desfazerTri" data-rid="${esc(rid)}">Desfazer a aprovação</button>`);
    const li = (x, k) => `<li${x.abaixo ? ' class="rpabaixo"' : ''}><span><b>${esc(x.cliente)}</b> · ${esc(x.desc)}${x.vendNome ? ' · ' + esc(x.vendNome) : ''}${x.motivo ? ' · ' + esc(x.motivo) : ''}${x.cliN !== undefined ? (k === 'n' ? ` · cliente ${x.cliN}` : ` · ficam ${x.cliN}`) : ''}</span><span class="ctnum">${brl(x.valor)}/mês → ${x.abaixo ? (k === 'n' ? 'sem aumento, até o mínimo' : 'sem desconto, abaixo do mínimo') : (k === 'n' ? '+' : '−') + brl(k === 'n' ? x.acrescimo : x.desconto)}${x.parcial ? ` (${x.parcial} acima do mínimo)` : ''}</span></li>`;
    const minTxt = t.minimo ? `<p class="lbmsg${nr(t.clientes) < t.minimo ? ' rpmin' : ''}">${esc(String(t.clientes))} clientes no fim do mês, mínimo de ${esc(String(t.minimo))}. ${nr(t.clientes) < t.minimo ? `Falta${t.minimo - nr(t.clientes) === 1 ? '' : 'm'} ${t.minimo - nr(t.clientes)}: até lá os clientes novos não geram aumento e os cancelamentos não descontam.` : 'Só os clientes acima do mínimo geram aumento ou desconto.'}</p>` : '';
    return `<section class="lbdet rptri"><div class="lbdh"><div><h3>${esc(nomeRev(rid))}</h3><p>${gravado ? selo('ok', 'Aprovado' + (t.aprovado?.por ? ' por ' + t.aprovado.por : '')) : selo('aten', 'Prévia')} · ${pctTxt(t.pct)} da mensalidade de cada cliente novo</p></div>
      <div class="rptot"><small>Valor mensal</small><b class="ctnum">${brl(antes)} → ${brl(r2(antes + delta))}</b></div></div>
      ${minTxt}<h4 class="rph">Clientes novos (${novos.length})</h4>${novos.length ? `<ul class="rplst">${novos.map(x => li(x, 'n')).join('')}</ul>` : '<p class="lbdp">Nenhum cupom conferido neste mês.</p>'}
      ${saidas.length ? `<h4 class="rph">Saíram (${saidas.length})</h4><ul class="rplst">${saidas.map(x => li(x, 's')).join('')}</ul>` : ''}
      ${ajs.length ? `<h4 class="rph">Ajustes</h4><ul class="rplst">${ajs.map(a => `<li><span>${esc(a.desc)}</span><span class="ctnum">${brl(a.valor)}</span></li>`).join('')}</ul>` : ''}
      ${acts.length ? `<div class="lbdacts">${acts.join('')}${argo() && !gravado ? `<button type="button" data-rp="ajTri" data-rid="${esc(rid)}">Ajuste manual</button>` : ''}</div>` : ''}
    </section>`;
  }

  /* Valores fixos (Argo) / Meu repasse (gerente) */
  function telaRep() {
    const hoje = compDe(new Date());
    if (!argo()) {
      const rep = reps[minhaRev()];
      if (rep?.semRepasse) return '<p class="lbvazio">A sua revenda não tem repasse da Argo: os vendedores são CLT. As vendas contam na meta nacional, e cada vendedor pontua e recebe sozinho.</p>';
      if (!rep) return '<p class="lbvazio">A Argo ainda não cadastrou o valor fixo do repasse da sua revenda.</p>';
      return `<div class="finkpis rpkpis">${kpi('Repasse em vigor', brl(valorEm(rep, hoje)), compLongo(hoje), true)}${kpi('Valor fixo (dez/2026)', brl(rep.valorCorte))}${kpi('Por cliente novo', pctTxt(rep.pctNovo), 'da mensalidade do Sistema Argo')}</div>${emissoresTxt(minhaRev())}${historico(rep)}`;
    }
    const rows = ridsArgo();
    const ult = (window.CFG && Array.isArray(CFG.reajustes) ? CFG.reajustes : []).slice(-1)[0];
    return `<div class="rpbar"><p class="lbmsg rpgrow">Valor fixo na data de corte (dezembro de 2026) e o percentual que cada cliente novo soma, sobre a mensalidade do Sistema Argo (Posto ou Loja).</p>
      ${admin ? `<button type="button" data-rp="minGeral">Mínimo de clientes: ${minGeral() || 'sem mínimo'}</button>` : ''}${admin ? `<button type="button" data-rp="correcao">Aplicar correção anual${ult ? ' (último reajuste: ' + pctTxt(ult.pct) + ')' : ''}</button>` : ''}</div>
      <div class="cttab"><table><thead><tr><th>Revenda</th><th class="r">Valor fixo (dez/2026)</th><th class="r">Por cliente novo</th><th class="r">Clientes</th><th class="r">Em vigor (${esc(compTxt(hoje))})</th><th class="r">Próximo mês</th></tr></thead><tbody>${rows.map(rid => {
        const r = reps[rid];
        if (semRepasse(rid)) return `<tr data-abre="${esc(rid)}" tabindex="0"${aberto === rid ? ' class="sel"' : ''}><td>${esc(nomeRev(rid))}</td><td colspan="5" class="r"><span class="lbselo neutro">Sem repasse · vendedores CLT, cada um pontua na meta</span></td></tr>`;
        return `<tr data-abre="${esc(rid)}" tabindex="0"${aberto === rid ? ' class="sel"' : ''}><td>${esc(nomeRev(rid))}</td><td class="r ctnum">${r ? brl(r.valorCorte) : '<span class="lbesp">não cadastrado</span>'}</td><td class="r ctnum">${r ? pctTxt(r.pctNovo) : '—'}</td><td class="r">${r ? cliCel(rid) : '—'}</td><td class="r ctnum">${r ? brl(valorEm(r, hoje)) : '—'}</td><td class="r ctnum">${r ? brl(valorEm(r, compAdd(hoje, 1))) : '—'}</td></tr>`;
      }).join('')}</tbody></table></div>
      ${aberto && rows.includes(aberto) ? `<div class="lbdet"><div class="lbdh"><div><h3>${esc(nomeRev(aberto))}</h3><p>${semRepasse(aberto) ? 'Sem repasse' : 'Linha do tempo do repasse'}</p></div><button type="button" class="lbx" data-rp="fechar" aria-label="Fechar">✕</button></div>
        ${semRepasse(aberto) ? `<p class="lbdl">Sem repasse: os vendedores são CLT. Não tem valor fixo, aumento mensal, notas nem fechamento do mês. As vendas contam na meta nacional, e cada vendedor aparece sozinho, com os pontos e o prêmio dele.</p>${admin ? '<div class="lbdacts"><button type="button" data-rp="semRep" data-v="0">Voltar a ter repasse</button></div>' : ''}</div>`
          : `${admin ? `<div class="lbdacts"><button type="button" class="primary" data-rp="editarRep">${reps[aberto] ? 'Mudar valor fixo ou percentual' : 'Cadastrar valor fixo'}</button>${reps[aberto] ? '<button type="button" data-rp="emissores">Quem emite a nota</button><button type="button" data-rp="clientes">Clientes e mínimo</button>' : ''}<button type="button" data-rp="semRep" data-v="1">Sem repasse (vendedores CLT)</button></div>` : ''}${reps[aberto] ? clientesTxt(aberto) + emissoresTxt(aberto) + historico(reps[aberto]) : ''}</div>`}` : ''}`;
  }
  const cliCel = rid => { const min = minimoDe(rid), c = clientesAte(rid, new Date()); if (!min) return `<span class="ctnum">${reps[rid]?.carteiraIni !== undefined ? c.total : '—'}</span>`;
    return c.total < min ? `<span class="lbselo aten">${c.total} de ${min} · falta${min - c.total === 1 ? '' : 'm'} ${min - c.total}</span>` : `<span class="lbselo ok">${c.total} · mínimo ${min}</span>`; };
  function clientesTxt(rid) {
    const min = minimoDe(rid), c = clientesAte(rid, new Date()), cad = reps[rid]?.carteiraIni !== undefined;
    const conta = cad ? `${c.total} clientes: ${c.base} na carteira em dez/2026, mais ${c.novos.size} novo${c.novos.size === 1 ? '' : 's'}, menos ${c.saiu} que ${c.saiu === 1 ? 'saiu' : 'saíram'}. Cada mensalidade do Sistema Argo (posto, loja ou filial) é um cliente.` : 'Carteira de dez/2026 não informada: a conta começa do zero.';
    const regra = min ? `Mínimo de ${min} clientes (${temMinProprio(rid) ? 'desta revenda' : 'o geral'}). ${c.total < min ? `Falta${min - c.total === 1 ? '' : 'm'} ${min - c.total}: até lá os clientes novos não geram aumento e os cancelamentos não descontam.` : 'Só os clientes acima do mínimo geram aumento, e os cancelamentos só descontam enquanto a revenda está acima dele.'}` : 'Sem mínimo: todo cliente novo gera aumento.';
    return `<h4 class="rph">Clientes</h4><p class="lbdl">${esc(conta)} ${esc(regra)}</p>`;
  }
  function emissoresTxt(rid) {
    const em = emissoresDe(rid); if (!em.length) return '<p class="lbdl">Notas para a Argo: só a revenda emite, com o total.</p>';
    const v = valorEm(reps[rid], compDe(new Date())), rest = r2(v - somaEmissores(rid));
    return `<h4 class="rph">Notas para a Argo (${esc(compTxt(compDe(new Date())))})</h4><ul class="rplst">${em.map(e => `<li><span><b>${esc(e.nome)}</b> · valor fixo, desconta da comissão</span><b class="ctnum">${brl(e.valor)}</b></li>`).join('')}<li><span><b>${esc(nomeRev(rid))}</b> · o restante</span><b class="ctnum${rest < 0 ? ' lberro' : ''}">${brl(rest)}</b></li></ul>`;
  }
  function historico(rep) {
    return `<ul class="rplst rptl">${linhaDoTempo(rep).map(e => `<li><span><b>${esc(compTxt(e.aPartir))}</b> · ${esc(e.txt)}${e.por ? ' · ' + esc(e.por) : ''}</span><span class="ctnum">${e.delta >= 0 ? '+' : ''}${brl(e.delta)} = <b>${brl(e.valor)}</b></span></li>`).join('')}</ul>`;
  }

  /* Meta nacional: lista dos pontos do mês (1.12.30, pedido do Diego; era uma planilha). Só a Argo, que lê todas as liberações.
     Por cliente (uma linha por cliente, com os pontos + e −), por vendedor (soma de cada pessoa) ou por revenda (a comissão por meta). */
  const ptsTxt = n => (Number(n) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
  const ptsSin = n => !n ? '<span class="rpnd">—</span>' : `<b class="${n > 0 ? 'rppos' : 'rpneg'}">${n > 0 ? '+' : '−'}${ptsTxt(Math.abs(n))}</b>`;
  const soma3 = (L, f = () => true) => r3(L.reduce((a, m) => a + (f(m) ? m.pts : 0), 0));
  const ddmm = d => d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}` : '';
  const cliDe = x => x.fantasia || x.cliente || 'Cliente sem nome';
  const itemDe = x => String(x.desc || '').replace(/^mensalidade\s+(d[oea]\s+)?/i, '') || 'Item sem nome';
  // Quem recebe os pontos do movimento: a pessoa que vendeu, ou a Implantação Remota (o app não guarda quem implantou)
  const pessoaDe = m => m.tipo === 'impl' ? ['_impl', PART._impl] : [m.x.vendedor || 'n:' + (m.x.vendNome || ''), m.x.vendNome || users[m.x.vendedor]?.nome || 'Sem vendedor'];
  const chaveCli = x => norm(cliDe(x)) + '|' + String(x.cnpj || '').replace(/\D/g, '');
  function kpisPontos(L) {
    const g = L.filter(m => m.pts > 0), p = L.filter(m => m.pts < 0), n = a => new Set(a.map(m => chaveCli(m.x))).size;
    const cli = q => `${q} cliente${q === 1 ? '' : 's'}`;
    return kpi('Pontos ganhos', g.length ? `<span class="rppos">+${ptsTxt(soma3(g))}</span>` : '0', cli(n(g))) + kpi('Pontos perdidos', p.length ? `<span class="rpneg">−${ptsTxt(-soma3(p))}</span>` : '0', p.length ? cli(n(p)) + ' com cancelamento' : 'nenhum cancelamento');
  }
  function porCliente(L) {
    const G = {};
    L.forEach(m => {
      const perda = m.tipo === 'perda', k = chaveCli(m.x) + (perda ? '|-' : ''), g = G[k] = G[k] || { nome: cliDe(m.x), perda, em: m.em, itens: [], v: {}, i: 0, pts: 0 };
      if (m.em > g.em) g.em = m.em;
      const it = itemDe(m.x); if (!g.itens.includes(it)) g.itens.push(it);
      if (m.tipo === 'impl') g.i = r3(g.i + m.pts); else { const [pk, pn] = pessoaDe(m), o = g.v[pk] = g.v[pk] || { nome: pn, pts: 0 }; o.pts = r3(o.pts + m.pts); }
      g.pts = r3(g.pts + m.pts);
    });
    const rows = Object.values(G).sort((a, b) => b.em - a.em || a.nome.localeCompare(b.nome, 'pt-BR'));
    const gan = soma3(L, m => m.pts > 0), per = soma3(L, m => m.pts < 0), nd = '<span class="rpnd">—</span>';
    const vend = g => Object.values(g.v).map(o => `${esc(o.nome)}${g.perda ? '' : ` <small>${ptsTxt(o.pts)}</small>`}`).join(', ');
    const oque = g => (g.perda ? '<span class="lbselo erro">Cancelamento</span> ' : '') + esc(g.itens.join(', '));
    return `<div class="cttab rpptab"><table><thead><tr><th>Data</th><th>Cliente</th><th>O que pontuou</th><th>Vendedor</th><th>Implantação</th><th class="r">Pontos +</th><th class="r">Pontos −</th></tr></thead>
      <tbody>${rows.map(g => `<tr${g.perda ? ' class="rpperda"' : ''}><td class="rpdt">${ddmm(g.em)}</td><td><b>${esc(g.nome)}</b></td><td>${oque(g)}</td><td>${vend(g) || nd}</td><td>${g.i ? `Remota <small>${ptsTxt(g.i)}</small>` : nd}</td><td class="r">${g.perda ? nd : ptsSin(g.pts)}</td><td class="r">${g.perda ? ptsSin(g.pts) : nd}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="5">Total · saldo de ${ptsTxt(r3(gan + per))}</td><td class="r">${ptsSin(gan)}</td><td class="r">${ptsSin(per)}</td></tr></tfoot></table></div>
      <ul class="rppcards">${rows.map(g => `<li${g.perda ? ' class="rpperda"' : ''}><div><b>${esc(g.nome)}</b><span>${oque(g)}</span><span>${ddmm(g.em)}${vend(g) ? ' · Vendedor: ' + vend(g) : ''}${g.i ? ` · Implantação Remota <small>${ptsTxt(g.i)}</small>` : ''}</span></div>${ptsSin(g.pts)}</li>`).join('')}
      <li class="rpptot"><div><b>Total</b><span>${ptsTxt(gan)} ganhos, ${ptsTxt(-per)} perdidos</span></div><b>${ptsTxt(r3(gan + per))}</b></li></ul>`;
  }
  function porVendedor(L) {
    const G = {};
    L.forEach(m => { const [k, nome] = pessoaDe(m), g = G[k] = G[k] || { k, nome, L: [], pts: 0 }; g.L.push(m); g.pts = r3(g.pts + m.pts); });
    const rows = Object.values(G).sort((a, b) => b.pts - a.pts || a.nome.localeCompare(b.nome, 'pt-BR')), mx = Math.max(...rows.map(g => Math.abs(g.pts)), 0.001);
    return `<div class="rppgs">${rows.map(g => `<details data-gp="${esc(g.k)}"${gruposPts.has(g.k) ? ' open' : ''}><summary><b>${esc(g.nome)}</b><span class="rppbar"><i${g.pts < 0 ? ' class="n"' : ''} style="width:${Math.round(Math.abs(g.pts) / mx * 100)}%"></i></span><span class="rppq">${g.L.length} ${g.L.length === 1 ? 'item' : 'itens'}</span>${g.pts ? ptsSin(g.pts) : '<b>0</b>'}</summary>
      <ul>${g.L.slice().sort((a, b) => b.em - a.em).map(m => `<li><span class="rpdt">${ddmm(m.em)}</span><span><b>${esc(cliDe(m.x))}</b><small>${m.tipo === 'perda' ? 'Cancelamento · ' : ''}${esc(itemDe(m.x))}</small></span>${ptsSin(m.pts)}</li>`).join('')}</ul></details>`).join('')}</div>`;
  }
  function porRev(m) {
    const rows = Object.entries(m.porRevenda || {}).sort((a, b) => b[1].pontos - a[1].pontos);
    return rows.length ? `<div class="cttab"><table><thead><tr><th>Quem pontuou</th><th class="r">Itens</th><th class="r">Perdas</th><th class="r">Pontos</th><th class="r">Comissão por meta</th></tr></thead><tbody>${rows.map(([rid, r]) => `<tr><td>${esc(r.nome || nomeRev(rid))}</td><td class="r">${num(r.itens)}</td><td class="r">${num(r.perdas || 0)}</td><td class="r ctnum">${ptsTxt(r.pontos)}</td><td class="r ctnum">${m.batida ? brl(r.valor) : '—'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="lbvazio">Nenhum item conferido neste mês pontuou. Confira a tabela de pontuação.</p>';
  }
  // Só a parte que muda com a busca e o filtro (o campo de busca não é redesenhado enquanto a pessoa digita)
  function corpoPontos(L) {
    const q = norm(buscaPts), dig = buscaPts.replace(/\D/g, '');
    const f = L.filter(m => (!quemPts || pessoaDe(m)[0] === quemPts) && (!q || norm(`${m.x.fantasia || ''} ${m.x.cliente || ''}`).includes(q) || (dig.length > 3 && String(m.x.cnpj || '').replace(/\D/g, '').includes(dig))));
    if (!f.length) return '<p class="lbvazio">Nenhum cliente com essa busca neste mês.</p>';
    return verPts === 'vendedor' ? porVendedor(f) : porCliente(f);
  }
  function listaPontos(L, m, fechada) {
    const temRev = Object.keys(m.porRevenda || {}).length;
    if (!L.length && !temRev) return porRev(m);
    const pess = [...new Map(L.map(pessoaDe))].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
    if (quemPts && !pess.some(p => p[0] === quemPts)) quemPts = '';
    const vis = [['cliente', 'Por cliente'], ['vendedor', 'Por vendedor'], ['revenda', 'Por revenda']], rev = verPts === 'revenda';
    // mês fechado guarda só os totais: se a tabela de pontuação ou um item mudou depois, avisa em vez de mostrar uma soma que não bate em silêncio
    const difere = fechada && r3(soma3(L) - nr(m.pontos)) !== 0;
    return `<div class="rppfil">${rev ? '' : `<input type="search" id="rpBuscaPts" placeholder="Buscar cliente ou CNPJ" aria-label="Buscar cliente ou CNPJ" value="${esc(buscaPts)}"><select id="rpQuemPts" aria-label="Filtrar por vendedor"><option value="">Todos os vendedores</option>${pess.map(([k, n]) => `<option value="${esc(k)}"${k === quemPts ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`}
      <div class="rpseg" role="group" aria-label="Como ver os pontos">${vis.map(([k, n]) => `<button type="button" data-rp="verPts" data-v="${k}" aria-pressed="${verPts === k}">${n}</button>`).join('')}</div></div>
      ${difere && !rev ? `<p class="lbmsg">O mês foi fechado com ${ptsTxt(m.pontos)} pontos, e vale esse total. A lista usa a tabela de pontuação de hoje e soma ${ptsTxt(soma3(L))}.</p>` : ''}
      ${rev ? porRev(m) : `<div id="rpListaPts">${L.length ? corpoPontos(L) : '<p class="lbvazio">Nenhum item pontuou neste mês.</p>'}</div>`}`;
  }

  /* Meta parcial publicada: o que todos veem */
  const diaHora = d => d ? `${ddmm(d)} às ${pad(d.getHours())}:${pad(d.getMinutes())}` : '';
  // Dias que faltam para acabar o mês, contados do dia dado: [valor, legenda]
  function resta(c, hoje) {
    const fim = new Date(compIni(compAdd(c, 1)) - 1), n = fim.getDate() - hoje.getDate();
    if (compDe(hoje) !== c) return [hoje > fim ? 'Encerrado' : '—', hoje > fim ? 'o mês acabou' : ''];
    return [n > 0 ? `${n} dia${n === 1 ? '' : 's'}` : 'Último dia', `até ${ddmm(fim)}`];
  }
  const faltaTxt = p => nr(p.pontos) >= nr(p.meta) ? 'Meta batida' : `Faltam ${ptsTxt(r3(p.meta - p.pontos))} pontos`;
  function tabelaParcial(p) {
    const eu = minhaRev();
    return p.linhas?.length ? `<div class="cttab rpparc"><table><thead><tr><th>Revenda</th><th class="r">Pontos</th></tr></thead><tbody>${p.linhas.map((l, i) => `<tr><td>${i + 1}º ${eu && l.rev === eu ? `<b>${esc(l.nome)}</b> <span class="lbselo neutro">Sua revenda</span>` : esc(l.nome)}</td><td class="r ctnum"><b>${ptsTxt(l.pontos)}</b></td></tr>`).join('')}</tbody></table></div>` : '<p class="lbvazio">Nenhuma revenda pontuou até a publicação.</p>';
  }
  function telaParcial() {
    const m = metas[compMeta], p = m?.parcial, nav = `<div class="rpbar">${seta(-1, 'meta-')}<b class="rpper">${esc(compLongo(compMeta))}</b>${seta(1, 'meta+')}`;
    if (!p) return nav + '</div><p class="lbvazio">A Argo ainda não publicou a parcial deste mês.</p>';
    const [dias, ate] = resta(compMeta, new Date()), minha = (p.linhas || []).find(l => l.rev === minhaRev());
    return `${nav}${selo('aten', 'Parcial de ' + diaHora(dt(p.em)))}</div>
      <div class="finkpis rpkpis rpkparc">${kpi('Pontos no país', `${ptsTxt(p.pontos)} <small>de ${num(p.meta)}</small>`, `<span class="rpbarra"><i style="width:${pctMeta(p)}%"></i></span>${faltaTxt(p)}`, true)}${minhaRev() ? kpi('Sua revenda', `${ptsTxt(minha?.pontos || 0)} pts`, minha ? esc(minha.nome) : 'ainda não pontuou') : ''}${kpi('Prêmio total', brl(p.premio), 'só se a meta for batida')}${kpi('Tempo que resta', dias, ate)}</div>
      ${tabelaParcial(p)}
      <p class="lbmsg">${m.st === 'fechada' ? 'O mês já foi fechado. Esta é a última parcial publicada.' : 'Resultado parcial: pode mudar até o fechamento do mês.'}</p>`;
  }
  const pctMeta = p => p.meta > 0 ? Math.round(Math.max(0, Math.min(1, p.pontos / p.meta)) * 100) : 0;
  // Imagem da parcial para o WhatsApp (PNG, 1080 px de largura, sempre no tema escuro da marca)
  async function imagemParcial(c, p) {
    const W = 1080, X = 64, L = p.linhas || [], RH = 72, H = 1022 + (L.length ? 146 + L.length * RH : 0), em = dt(p.em) || new Date();
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    const fam = 'Montserrat, system-ui, sans-serif', fo = (peso, tam) => { g.font = `${peso} ${tam}px ${fam}`; };
    if (document.fonts?.load) await Promise.all([400, 600, 700].map(w => document.fonts.load(`${w} 40px Montserrat`))).catch(() => {});
    const logo = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'icons/shotgun-logo-negativo.png'; });
    const txt = (t, x, y, peso, tam, cor, al = 'left', max) => {
      fo(peso, tam); g.fillStyle = cor; g.textAlign = al; t = String(t);
      if (max && g.measureText(t).width > max) { while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); t = t.trimEnd() + '…'; }
      g.fillText(t, x, y); return g.measureText(t).width;
    };
    const ret = (x, y, w, h, r, cor, borda) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.fillStyle = cor; g.fill(); if (borda) { g.strokeStyle = borda; g.lineWidth = 2; g.stroke(); } };
    const GELO = '#F5F5F5', CINZA = '#BDBDBD', ROXO = '#8B55B8', LILAS = '#C29BE0', CARD = '#1C1C1C', LINHA = '#333333';
    g.fillStyle = '#101010'; g.fillRect(0, 0, W, H);
    const gr = g.createLinearGradient(W, 0, W - 260, 260); gr.addColorStop(0, 'rgba(139,85,184,.65)'); gr.addColorStop(1, 'rgba(139,85,184,0)');
    g.strokeStyle = gr; g.lineWidth = 3; for (let x = 700; x < W + 160; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x - 140, 300); g.stroke(); }
    if (logo) g.drawImage(logo, X, 64, 76 * logo.width / logo.height, 76);
    txt('Meta nacional', X, 238, 600, 60, GELO); txt(`Parcial de ${compLongo(c)}, até ${ddmm(em)}`, X, 290, 400, 30, CINZA);
    ret(X, 334, W - 2 * X, 366, 24, CARD, LINHA);
    const w = txt(ptsTxt(p.pontos), 108, 500, 700, 150, GELO); txt(`de ${num(p.meta)} pontos`, 108 + w + 26, 500, 400, 48, CINZA);
    const pc = pctMeta(p); ret(108, 556, 864, 28, 14, LINHA); if (pc) ret(108, 556, Math.max(28, 864 * pc / 100), 28, 14, ROXO);
    txt(`${pc}% da meta`, 108, 642, 600, 34, GELO); txt(faltaTxt(p), 972, 642, 600, 34, LILAS, 'right');
    [['Prêmio se bater a meta', brl(p.premio)], ['Tempo que resta', resta(c, em)[0]]].forEach(([a, b], i) => { const x = X + i * 488; ret(x, 744, 464, 156, 24, CARD, LINHA); txt(a, x + 36, 800, 400, 26, CINZA); txt(b, x + 36, 862, 700, 46, GELO, 'left', 392); });
    if (L.length) {
      const mx = Math.max(...L.map(l => l.pontos), 0.001); ret(X, 944, W - 2 * X, 102 + L.length * RH, 24, CARD, LINHA); txt('Pontos por revenda', 108, 1006, 600, 32, GELO);
      L.forEach((l, i) => { const y = 1074 + i * RH; txt(`${i + 1}º`, 108, y, 700, 32, LILAS); txt(l.nome, 178, y, 400, 32, GELO, 'left', 390); if (l.pontos > 0) ret(590, y - 18, Math.max(14, 240 * l.pontos / mx), 14, 7, ROXO); txt(ptsTxt(l.pontos), 972, y, 700, 32, GELO, 'right'); });
    }
    txt(`Publicado em ${fmtD(em)} às ${pad(em.getHours())}:${pad(em.getMinutes())}.`, X, H - 72, 400, 24, CINZA); txt('Resultado parcial, pode mudar até o fechamento do mês.', X, H - 38, 400, 24, CINZA);
    return new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('imagem')), 'image/png'));
  }
  async function dlgParcial(c) {
    const p = parcialDe(c), nome = `meta-parcial-${c}.png`, blob = await imagemParcial(c, p), url = URL.createObjectURL(blob), arq = new File([blob], nome, { type: 'image/png' });
    const partilha = matchMedia('(pointer:coarse)').matches && !!navigator.canShare && navigator.canShare({ files: [arq] });
    const mes = compLongo(c), d = dlg(`<h3>Publicar meta parcial</h3><p class="lbdp">${esc(mes.charAt(0).toUpperCase() + mes.slice(1))}, com os pontos de agora: ${ptsTxt(p.pontos)} de ${num(p.meta)}.</p>
      <div class="rppub"><img src="${url}" alt="Imagem da meta parcial: ${ptsTxt(p.pontos)} de ${num(p.meta)} pontos"><div><b>Ao publicar, todos os usuários veem em Repasse, Meta nacional:</b><ul><li>Total de pontos, quanto falta e o prêmio</li><li>Pontos de cada revenda</li><li>Os nomes dos clientes não aparecem</li></ul>
      <div class="rppubbt"><button type="button" class="primary" data-pub="ok">Publicar para todos</button><button type="button" data-pub="zap">${partilha ? 'Enviar imagem no WhatsApp' : 'Copiar imagem para o WhatsApp'}</button><button type="button" data-pub="baixar">Baixar imagem</button><button type="button" data-rpd="fechar">Voltar</button></div></div></div>`);
    d.classList.add('rppubd'); d.addEventListener('close', () => { d.classList.remove('rppubd'); setTimeout(() => URL.revokeObjectURL(url), 60000); }, { once: true });
    const diz = t => { $('rpDlgMsg').textContent = t; }, baixar = () => { const a = document.createElement('a'); a.href = url; a.download = nome; document.body.append(a); a.click(); a.remove(); };
    d.querySelector('[data-pub="ok"]').onclick = async e => {
      e.target.disabled = true;
      try { await salvar('argoMetas', c, { comp: c, parcial: p }); e.target.textContent = 'Publicada'; diz('Parcial publicada para todos os usuários.'); desenhar(); }
      catch (err) { e.target.disabled = false; diz('Não foi possível publicar (' + (err.code || err.message) + ').'); }
    };
    d.querySelector('[data-pub="baixar"]').onclick = () => { baixar(); diz('Imagem baixada.'); };
    d.querySelector('[data-pub="zap"]').onclick = async () => {
      if (partilha) { try { await navigator.share({ files: [arq] }); } catch (err) { if (err.name !== 'AbortError') { baixar(); diz('Não deu para compartilhar. A imagem foi baixada.'); } } return; }
      try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); diz('Imagem copiada. Na conversa do WhatsApp, cole com Ctrl+V.'); }
      catch (err) { baixar(); diz('Não deu para copiar. A imagem foi baixada: anexe na conversa.'); }
    };
  }

  /* Meta nacional */
  function telaMeta() {
    if (soMeta()) return telaParcial();
    const m = metaDoMes(compMeta), fechada = metas[compMeta]?.st === 'fechada';
    let h = admin ? `<div class="rpbar rpgeral"><span class="rpgeralt">Valem para todos os meses:</span><button type="button" data-rp="tabPts" aria-expanded="${editPts}">Tabela de pontuação</button><button type="button" data-rp="tabDir" aria-expanded="${editDir}">Venda direta da Argo</button></div>` : '';
    if (admin && editPts) h += telaPontos();
    if (admin && editDir) h += telaDiretos();
    h += `<div class="rpbar">${seta(-1, 'meta-')}<b class="rpper">${esc(compLongo(compMeta))}</b>${seta(1, 'meta+')}
      ${admin && !fechada && compIni(compAdd(compMeta, 1)) <= new Date() ? '<button type="button" class="primary" data-rp="fecharMeta">Fechar a meta do mês</button>' : ''}
      ${admin && fechada ? '<button type="button" data-rp="reabrirMeta">Reabrir a meta</button>' : ''}
      ${admin ? `<button type="button" data-rp="premio">Prêmio${m ? ': ' + brl(m.premio) : ''}</button>` : ''}
      ${podePublicar() && !fechada && compMeta >= compDe(CORTE) ? `<button type="button" class="primary" data-rp="parcial"${compMeta > compDe(new Date()) ? ' disabled' : ''}>Publicar meta parcial</button>` : ''}</div>`;
    const parc = metas[compMeta]?.parcial;
    if (podePublicar() && !fechada && compMeta > compDe(new Date())) h += `<p class="lbmsg">A parcial deste mês pode ser publicada a partir de ${ddmm(compIni(compMeta))}.</p>`;
    else if (argo() && parc) h += `<p class="lbmsg">Última parcial publicada em ${diaHora(dt(parc.em))} por ${esc(parc.por)}, com ${ptsTxt(parc.pontos)} pontos.</p>`;
    if (!m) return h + '<p class="lbvazio">Ainda não há pontos registrados neste mês.</p>';
    const p = Math.min(1, m.meta ? m.pontos / m.meta : 0), minhas = Object.entries(m.porRevenda || {}).filter(([k, r]) => k === minhaRev() || r.rev === minhaRev()).map(([, r]) => r);
    const minha = minhas.length ? { pontos: r3(minhas.reduce((a, r) => a + nr(r.pontos), 0)), valor: r2(minhas.reduce((a, r) => a + nr(r.valor), 0)) } : null;
    const L = argo() ? movimentos(compMeta) : [];
    h += `<div class="finkpis rpkpis">${kpi('Pontos no país', `${ptsTxt(m.pontos)} <small>de ${num(m.meta)}</small>`, `<span class="rpbarra"><i style="width:${Math.round(p * 100)}%"></i></span>${m.batida ? 'Meta batida' : `Faltam ${ptsTxt(Math.max(0, m.meta - m.pontos))} pontos`}${fechada ? ' · mês fechado' : ''}`, true)}${argo() ? kpisPontos(L) : ''}
      ${kpi('Prêmio total', brl(m.premio))}${kpi('Valor do ponto', m.batida ? brl(m.valorPonto) : '—', m.batida ? 'prêmio ÷ pontos feitos' : 'só se a meta for batida')}
      ${!argo() ? kpi('Sua revenda', `${num(minha?.pontos || 0)} pts`, m.batida ? brl(minha?.valor || 0) : '') : ''}</div>`;
    if (argo()) {
      h += listaPontos(L, m, fechada);
      if (!tabela().length) h += '<p class="lbmsg">A tabela de pontuação está vazia: nenhum produto vale pontos ainda.</p>';
    } else h += `<p class="lbmsg">A meta é uma só para o país. Conta cada item conferido pela Argo no mês. ${m.atualizado ? 'Atualizado em ' + esc(fmtD(dt(m.atualizado))) + '.' : ''} Quem da equipe recebe a comissão por meta é você que decide, no Financeiro da revenda.</p>${parc ? `<h3 class="rph">Parcial publicada em ${diaHora(dt(parc.em))}: ${ptsTxt(parc.pontos)} pontos</h3>${tabelaParcial(parc)}` : ''}`;
    return h;
  }
  const REGRAS_UI = [['lic1', 'Licença maior, cobrada pela Argo (R$)'], ['pLic1', 'Posto com a licença maior: pontos'], ['lic2', 'Licença menor, cobrada pela Argo (R$)'], ['pLic2', 'Posto com a licença menor: pontos'],
    ['menPadrao', 'Mensalidade padrão do posto (R$)'], ['pPadrao', 'Posto isento, mensalidade no padrão'], ['pAbaixo', 'Posto, mensalidade abaixo do padrão'], ['pLight', 'Posto Argo Light abaixo do padrão'],
    ['pImpl', 'Remoto Argo: sai da venda e vai para a Implantação Remota'], ['pDiretaVenda', 'Venda direta da Argo: pontos da venda'], ['pDiretaImpl', 'Venda direta da Argo: pontos de quem implanta'], ['lojaLim', 'Loja: mensalidade de corte (R$)'], ['pLojaAcima', 'Loja a partir do corte'], ['pLojaAbaixo', 'Loja abaixo do corte'],
    ['divLim', 'Lojas e empresas diversas: corte (R$)'], ['pLojaDiv', 'Loja diversa abaixo do corte'], ['pEmpAcima', 'Empresa diversa, holding ou loja diversa acima do corte'], ['pEmpAbaixo', 'Empresa diversa ou holding abaixo do corte']];
  // Lista "Venda direta da Argo" (1.12.28.003, pedido do Diego): todos os usuários ativos com perfil Vendedor ou gerentes de revenda,
  // para dar para marcar antes da primeira venda; mais quem vendeu (liberações) e quem já está marcado, mesmo inativo ou sem esse perfil
  const papeisDe = u => Array.isArray(u.papeis) && u.papeis.length ? u.papeis : [['adm', 'task', 'fin', 'dir'].includes(u.papel) ? u.papel : 'vendedor'];
  function candidatosDiretos() {
    const gerentes = new Set(Object.values(revs).flatMap(r => r.gerentes || [])), m = new Map();
    const rotulo = (nome, rid, obs) => nome + (rid ? (revs[rid]?.nome ? ' (' + revs[rid].nome + ')' : '') : ' (sem revenda: já conta como direta)') + (obs ? ' · ' + obs : '');
    const deUser = (uid, obs) => { const u = users[uid]; return rotulo(u.nome || u.email || 'Sem nome', u.revenda || '', obs || (u.ativo === true && !u.excluido ? '' : 'inativo')); };
    Object.entries(users).forEach(([uid, u]) => { if (u.ativo === true && !u.excluido && (papeisDe(u).includes('vendedor') || gerentes.has(uid))) m.set(uid, deUser(uid)); });
    libs.forEach(x => { if (!x.vendedor || m.has(x.vendedor)) return; const u = users[x.vendedor]; if (u && (u.ativo !== true || u.excluido)) return; m.set(x.vendedor, u ? deUser(x.vendedor) : (x.vendNome || 'Vendedor') + (x.revNome ? ' (' + x.revNome + ')' : '')); });
    diretos().forEach(uid => { if (m.has(uid)) return; const l = libs.find(x => x.vendedor === uid); m.set(uid, users[uid] ? deUser(uid) : (l?.vendNome || 'Usuário removido') + (l?.revNome ? ' (' + l.revNome + ')' : '')); });
    return [...m].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  }
  // 1.12.29.002 (pedido do Diego): a lista é uma regra geral, não do mês. Fica num painel próprio, fora da barra do mês, e salva sozinha
  // (argoParam/pontuacao.diretos, o mesmo campo de antes). Mês fechado guarda o resultado em argoMetas e não muda.
  function telaDiretos() {
    return `<div class="lbdet rppts"><div class="lbdh"><div><h3>Venda direta da Argo</h3><p>Regra geral: vale para todos os meses que ainda não foram fechados. Os meses já fechados continuam como estão.</p></div></div>
      <p class="lbdp">Marque quem vende pela diretoria ou pela Argo. As vendas dessas pessoas (e de quem não tem revenda) contam como venda direta, mesmo que estejam ligadas a uma revenda, inclusive revenda sem repasse (vendedores CLT).</p>
      <div class="rpregras">${candidatosDiretos().map(([u, n]) => `<label class="lbchk"><input type="checkbox" data-dir="${esc(u)}"${diretos().includes(u) ? ' checked' : ''}> ${esc(n)}</label>`).join('') || '<p class="lbdp">Nenhum vendedor cadastrado ainda.</p>'}</div>
      <div class="lbdacts"><button type="button" class="primary" data-rp="salvarDir">Salvar venda direta</button></div></div>`;
  }
  function telaPontos() {
    const cat = window.CFG ? [...(CFG.catMen || []), ...(CFG.catLic || [])].map(c => String(c.desc || '').trim()).filter(d => d && !/sistema\s+argo/i.test(d)) : [];
    const ex = tabela(), todos = [...ex.map(x => x.desc), ...cat.filter(d => !ex.some(x => norm(x.desc) === norm(d)))];
    return `<div class="lbdet rppts"><div class="lbdh"><div><h3>Tabela de pontuação</h3><p>Pontos de cada produto na meta nacional. Vale para os itens conferidos depois de salvar.</p></div></div>
      <label class="rpcampo">Meta do mês (pontos) <input type="number" min="1" step="1" id="rpMetaPts" value="${esc(metaPadrao())}"></label>
      <h4 class="rph">Mensalidade do Sistema Argo, por CNPJ (vale a maior faixa)</h4>
      <div class="rpregras">${REGRAS_UI.map(([k, rot]) => `<label class="rpcampo">${esc(rot)}<input type="number" min="0" step="any" data-rg="${k}" value="${esc(regras()[k])}"></label>`).join('')}</div>
      <h4 class="rph">Outros produtos</h4><p class="lbdp">Vale a linha cujo nome aparece na descrição do item do contrato (a mais longa ganha). A mensalidade do Sistema Argo segue as faixas acima.</p>
      <div class="cttab"><table><thead><tr><th>Produto (como está no catálogo)</th><th class="r">Pontos</th><th>Vezes a quantidade</th></tr></thead><tbody id="rpPtsRows">${todos.map(d => { const x = ex.find(e => norm(e.desc) === norm(d)) || {}; return `<tr><td><input type="text" data-pt="desc" value="${esc(d)}" aria-label="Produto"></td><td class="r"><input type="number" min="0" step="0.5" data-pt="pts" value="${esc(x.pts ?? '')}" placeholder="0" aria-label="Pontos de ${esc(d)}" class="rpnum"></td><td><label class="lbchk"><input type="checkbox" data-pt="porQtd"${x.porQtd ? ' checked' : ''}> por unidade</label></td></tr>`; }).join('')}</tbody></table></div>
      <div class="lbdacts"><button type="button" data-rp="maisPts">+ Produto</button><button type="button" class="primary" data-rp="salvarPts">Salvar tabela</button></div></div>`;
  }

  /* ---------- Gravação ---------- */
  const salvar = async (col, id, dados, merge = true) => { if (demo) { demoSet(col, id, dados, merge); return; } await F.setDoc(F.doc(db, col, id), { ...dados, atualizado: F.serverTimestamp() }, { merge }); };
  const atualizar = async (col, id, dados) => { if (demo) { demoSet(col, id, dados, true); return; } await F.updateDoc(F.doc(db, col, id), { ...dados, atualizado: F.serverTimestamp() }); };
  const mapa = { argoRepasse: () => reps, argoTrimestres: () => tris, argoFechamentos: () => fechs, argoMetas: () => metas };
  function demoSet(col, id, d, merge) {
    if (col === 'argoParam') { param = { ...(merge ? param : {}), ...d }; desenhar(); return; }
    const m = mapa[col](), o = { ...(merge ? m[id] : {}) };
    Object.entries(d).forEach(([k, v]) => { if (v && v.__hist) o.hist = [...(o.hist || []), v.e]; else if (v && v.__add) o[k] = [...(o[k] || []), v.e]; else if (v === null) delete o[k]; else o[k] = v; });
    m[id] = { id, ...o }; desenhar();
  }
  const hist = txt => demo ? { __hist: 1, e: evento(txt) } : F.arrayUnion(evento(txt));
  const addArr = e => demo ? { __add: 1, e } : F.arrayUnion(e);

  async function fecharMes() {
    const todos = ridsArgo().filter(rid => !semRepasse(rid) && !fechs[`${comp}_${rid}`] && valorEm(reps[rid], comp) > 0);
    const curtos = todos.filter(rid => valorEm(reps[rid], comp) < somaEmissores(rid)), rids = todos.filter(rid => !curtos.includes(rid));
    for (const rid of rids) {
      const id = `${comp}_${rid}`, v = valorEm(reps[rid], comp), em = emissoresDe(rid), partes = {};
      em.forEach(e => { partes[e.uid] = { nome: e.nome || 'Vendedor', valor: r2(nr(e.valor)) }; });
      const txtP = em.length ? ` Notas: ${em.map(e => `${e.nome} ${brl(e.valor)}`).join(', ')} e a revenda ${brl(r2(v - somaEmissores(rid)))}.` : '';
      await salvar('argoFechamentos', id, { comp, revenda: rid, revNome: nomeRev(rid), valor: v, ajustes: [], ...(em.length ? { partes, vendPartes: em.map(e => e.uid) } : {}), st: 'conferencia', criado: agora(), criadoPor: quem(), hist: [evento(`Mês fechado: repasse de ${brl(v)}.${txtP} Enviado para o de acordo da revenda.`)] }, false);
    }
    if (curtos.length) msg = `Não fechei ${curtos.map(nomeRev).join(', ')}: o repasse não cobre as notas dos vendedores.`;
    if (!demo && window.shotgunNotificar && rids.length) rids.forEach(rid => (revs[rid]?.gerentes || []).forEach(g => window.shotgunNotificar({ titulo: `Repasse de ${compTxt(comp)} para o seu de acordo`, texto: `${nomeRev(rid)}: ${brl(valorEm(reps[rid], comp))}`, para: g, aba: 'tabRep' }).catch(() => {})));
    if (!curtos.length) msg = rids.length ? `Mês fechado para ${rids.length} revenda${rids.length === 1 ? '' : 's'}. Agora é com cada revenda dar o de acordo.` : 'Nada a fechar.';
  }
  async function aprovarTri(rid) {
    const m = movimentoTri(rid, tri), id = `${tri}_${rid}`, aj = (pendAj[id] || []);
    const delta = r2(m.delta + aj.reduce((a, x) => a + nr(x.valor), 0)), aPartir = triAPartir(tri);
    await salvar('argoTrimestres', id, { tri, revenda: rid, revNome: nomeRev(rid), aPartir, pct: m.pct, novos: m.novos, saidas: m.saidas, ajustes: aj, delta, ...(m.minimo ? { minimo: m.minimo, clientes: m.clientes } : {}), st: 'aprovado', aprovado: { em: agora(), por: quem() } }, false);
    await atualizar('argoRepasse', rid, { eventos: addArr({ tipo: 'tri', tri, aPartir, delta, ref: id, em: new Date(), por: quem() }) });
    delete pendAj[id];
    msg = `${nomeRev(rid)}: ${delta >= 0 ? '+' : ''}${brl(delta)} no repasse a partir de ${compTxt(aPartir)}.`;
  }
  const pendAj = {}; // ajustes manuais do aumento mensal, antes de aprovar
  async function desfazerTri(rid) {
    const id = `${tri}_${rid}`, rep = reps[rid];
    const evs = (rep?.eventos || []).filter(e => e.ref !== id);
    await atualizar('argoRepasse', rid, { eventos: evs });
    if (demo) { delete tris[id]; desenhar(); } else await F.deleteDoc(F.doc(db, 'argoTrimestres', id));
    msg = 'Aprovação desfeita: o aumento do mês voltou para a prévia.';
  }

  /* Diálogos */
  function dlg(html) {
    let d = $('rpDlg');
    if (!d) { d = document.createElement('dialog'); d.id = 'rpDlg'; d.className = 'lbdlg'; document.body.appendChild(d); d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-rpd="fechar"]')) d.close(); }); }
    d.innerHTML = html + '<p class="lbdp" id="rpDlgMsg" role="status"></p>'; if (!d.open) d.showModal();
    const f = d.querySelector('input,textarea'); if (f) setTimeout(() => f.focus());
    return d;
  }
  function formulario(tit, sub, campos, rotOk, fn) {
    const d = dlg(`<h3>${esc(tit)}</h3>${sub ? `<p class="lbdp">${sub}</p>` : ''}${campos.map(c => `<label class="rpcampo">${esc(c.rot)}${c.area ? `<textarea id="rpF_${c.id}" rows="3">${esc(c.val ?? '')}</textarea>` : `<input id="rpF_${c.id}" type="${c.tipo || 'text'}" ${c.tipo === 'number' ? 'step="0.01" inputmode="decimal"' : ''} value="${esc(c.val ?? '')}"${c.ph ? ` placeholder="${esc(c.ph)}"` : ''}>`}</label>`).join('')}
      <div class="lbdacts"><button type="button" data-rpd="fechar">Voltar</button><button type="button" class="primary" data-rpd="ok">${esc(rotOk)}</button></div>`);
    d.querySelector('[data-rpd="ok"]').onclick = async e => {
      const v = {}; campos.forEach(c => { v[c.id] = $('rpF_' + c.id).value.trim(); });
      const erro = campos.find(c => c.obrig && !v[c.id]); if (erro) { $('rpDlgMsg').textContent = `Preencha: ${erro.rot}.`; return; }
      e.target.disabled = true;
      try { await fn(v); d.close(); desenhar(); } catch (err) { e.target.disabled = false; $('rpDlgMsg').textContent = 'Não foi possível salvar (' + (err.code || err.message) + ').'; }
    };
  }

  async function acao(a, el) {
    const rid = el.dataset.rid || aberto || (!argo() ? minhaRev() : '');
    const fid = `${comp}_${rid}`, f = fechs[fid];
    switch (a) {
      case 'comp-': comp = compAdd(comp, -1); aberto = argo() ? '' : aberto; break;
      case 'comp+': comp = compAdd(comp, 1); aberto = argo() ? '' : aberto; break;
      case 'tri-': tri = triAdd(tri, -1); break;
      case 'tri+': tri = triAdd(tri, 1); break;
      case 'meta-': compMeta = compAdd(compMeta, -1); break;
      case 'meta+': compMeta = compAdd(compMeta, 1); break;
      case 'fechar': aberto = ''; break;
      case 'fecharMes': el.disabled = true; await fecharMes(); break;
      case 'ajuste': return formulario('Estorno ou ajuste', `${esc(nomeRev(rid))} · ${esc(compLongo(comp))}. Use valor negativo para descontar.`, [{ id: 'desc', rot: 'Descrição', obrig: true, ph: 'Ex.: estorno do posto que cancelou em março' }, { id: 'valor', rot: 'Valor (R$)', tipo: 'number', obrig: true, ph: '-500,00' }], 'Lançar',
        v => atualizar('argoFechamentos', fid, { ajustes: [...(f.ajustes || []), { desc: v.desc.slice(0, 200), valor: r2(nr(v.valor)), em: new Date().toISOString(), por: quem() }], hist: hist(`Ajuste: ${v.desc.slice(0, 200)} (${brl(nr(v.valor))}).`) }));
      case 'tirarAj': { const aj = (f.ajustes || []).filter((x, i) => i !== +el.dataset.i), t = (f.ajustes || [])[+el.dataset.i]; await atualizar('argoFechamentos', fid, { ajustes: aj, hist: hist(`Ajuste retirado: ${t?.desc || ''}.`) }); break; }
      case 'reenviar': await atualizar('argoFechamentos', fid, { st: 'conferencia', hist: hist('Reenviado para o de acordo da revenda.') }); break;
      case 'pagoParte': {
        const k = el.dataset.parte, P = partesDe(f), pagos = new Set(P.filter(p => p.pago).map(p => p.uid)); if (f.pagoRev) pagos.add('_rev'); pagos.add(k);
        const todos = P.every(p => pagos.has(p.uid)) && pagos.has('_rev'), nome = k === '_rev' ? nomeRev(rid) : (f.partes[k]?.nome || 'vendedor');
        const pg = { em: agora(), por: quem() }, d = k === '_rev' ? { pagoRev: pg } : { partes: { ...f.partes, [k]: { ...f.partes[k], pago: demo ? { em: new Date(), por: quem() } : { em: new Date().toISOString(), por: quem() } } } };
        await atualizar('argoFechamentos', fid, { ...d, ...(todos ? { st: 'pago', pago: pg } : {}), hist: hist(`Nota de ${nome} marcada como paga.${todos ? ' Todas as notas pagas.' : ''}`) }); break; }
      case 'emissores': return formEmissores(rid);
      case 'semRep': {
        const on = el.dataset.v === '1'; if (on && !confirmar(el, 'Toque de novo para tirar do repasse')) return;
        await salvar('argoRepasse', rid, { revenda: rid, revNome: nomeRev(rid), semRepasse: on, ...(reps[rid] ? {} : { valorCorte: 0, pctNovo: 0, eventos: [] }), hist: hist(on ? 'Sem repasse: vendedores CLT, cada um pontua sozinho na meta nacional.' : 'Voltou a ter repasse.') });
        msg = on ? `${nomeRev(rid)} saiu do repasse. Na meta, cada vendedor pontua sozinho.` : `${nomeRev(rid)} voltou ao repasse.`; break; }
      case 'pago': await atualizar('argoFechamentos', fid, { st: 'pago', pago: { em: agora(), por: quem() }, hist: hist('Marcado como pago.') }); break;
      case 'reabrirMes': await atualizar('argoFechamentos', fid, { st: 'conferencia', hist: hist('Voltou para o de acordo da revenda.') }); break;
      case 'deacordo': await atualizar('argoFechamentos', fid, { st: 'aprovado', deAcordo: { em: agora(), por: quem() }, hist: hist('De acordo da revenda.') }); msg = 'De acordo registrado. Agora emita a NFS-e com o total e informe o número.'; break;
      case 'contestar': return formulario('Contestar o repasse', `${esc(compLongo(comp))}: ${brl(f?.valor)}`, [{ id: 'txt', rot: 'O que está errado', area: true, obrig: true }], 'Enviar contestação',
        v => atualizar('argoFechamentos', fid, { st: 'contestado', contestacao: { em: agora(), por: quem(), txt: v.txt.slice(0, 500) }, hist: hist('Contestado: ' + v.txt.slice(0, 500)) }));
      case 'nf': return formulario(partesDe(f).length ? 'Informar a NFS-e da revenda' : 'Informar a NFS-e', partesDe(f).length ? `Nota da revenda (o restante): ${brl(parteRev(f))}. Os vendedores informam as notas deles no Fin. revenda.` : `Total do repasse: ${brl(totalFech(f))}`, [{ id: 'numero', rot: 'Número da NFS-e', obrig: true }], 'Salvar',
        v => atualizar('argoFechamentos', fid, { st: 'nf', nf: { numero: v.numero.slice(0, 40), em: agora(), por: quem() }, hist: hist(`NFS-e nº ${v.numero.slice(0, 40)} informada.`) }));
      case 'abrirNf': { const t = $('tabNf'); if (t) t.click(); return; }
      case 'aprovarTri': el.disabled = true; await aprovarTri(el.dataset.rid); break;
      case 'desfazerTri': if (!confirmar(el, 'Toque de novo para desfazer')) return; await desfazerTri(el.dataset.rid); break;
      case 'ajTri': { const id = `${tri}_${el.dataset.rid}`; return formulario('Ajuste manual no aumento do mês', 'Some ou desconte um valor no repasse mensal (negativo desconta). Entra na aprovação.', [{ id: 'desc', rot: 'Descrição', obrig: true }, { id: 'valor', rot: 'Valor por mês (R$)', tipo: 'number', obrig: true }], 'Incluir',
        async v => { (pendAj[id] = pendAj[id] || []).push({ desc: v.desc.slice(0, 200), valor: r2(nr(v.valor)) }); }); }
      case 'editarRep': { const r = reps[rid] || {}; return formulario(r.valorCorte !== undefined ? 'Valor fixo e percentual' : 'Cadastrar o repasse', esc(nomeRev(rid)), [{ id: 'valor', rot: 'Valor fixo mensal na data de corte, dez/2026 (R$)', tipo: 'number', val: r.valorCorte ?? '', obrig: true }, { id: 'pct', rot: 'Cada cliente novo soma (% da mensalidade do Sistema Argo)', tipo: 'number', val: r.pctNovo ?? '', obrig: true }], 'Salvar',
        v => salvar('argoRepasse', rid, { revenda: rid, revNome: nomeRev(rid), valorCorte: r2(nr(v.valor)), pctNovo: nr(v.pct), ...(reps[rid] ? {} : { eventos: [] }), hist: hist(`Valor fixo ${brl(nr(v.valor))}, ${pctTxt(nr(v.pct))} por cliente novo.`) })); }
      case 'minGeral': return formulario('Mínimo de clientes', 'Vale para todas as revendas que não têm um mínimo próprio. A revenda só ganha aumento pelos clientes depois do mínimo. Vazio ou 0: sem mínimo, todo cliente novo gera aumento.', [{ id: 'min', rot: 'Mínimo de clientes (cada CNPJ com Sistema Argo conta 1)', tipo: 'number', val: minGeral() || '' }], 'Salvar',
        v => salvar('argoParam', 'pontuacao', { minClientes: Math.max(0, Math.round(nr(v.min))), por: quem() }));
      case 'clientes': { const r = reps[rid] || {}; return formulario('Clientes e mínimo', esc(nomeRev(rid)) + '. Depois o app soma os clientes novos e tira os que saíram.', [{ id: 'cart', rot: 'Clientes na carteira em dez/2026 (cada CNPJ com Sistema Argo: posto, loja ou filial)', tipo: 'number', val: r.carteiraIni ?? '', obrig: true }, { id: 'min', rot: `Mínimo desta revenda (vazio = o geral, ${minGeral() || 'sem mínimo'})`, tipo: 'number', val: temMinProprio(rid) ? r.minimo : '' }], 'Salvar',
        v => salvar('argoRepasse', rid, { carteiraIni: Math.max(0, Math.round(nr(v.cart))), minimo: v.min === '' ? null : Math.max(0, Math.round(nr(v.min))), hist: hist(`Carteira de ${Math.round(nr(v.cart))} clientes em dez/2026${v.min === '' ? ', mínimo geral' : ', mínimo de ' + Math.round(nr(v.min))}.`) })); }
      case 'correcao': { const ult = (window.CFG && Array.isArray(CFG.reajustes) ? CFG.reajustes : []).slice(-1)[0], prox = `${new Date().getFullYear() + (new Date().getMonth() >= 0 ? 1 : 0)}-01`, n = Object.keys(reps).length;
        return formulario('Correção anual do repasse', `Aplica o percentual ao valor em vigor de ${n} revenda${n === 1 ? '' : 's'}. ${ult ? 'Último Reajuste anual de preços: <b>' + pctTxt(ult.pct) + '</b>.' : ''}`, [{ id: 'pct', rot: 'Percentual (%)', tipo: 'number', val: ult ? ult.pct : '', obrig: true }, { id: 'a', rot: 'A partir de (AAAA-MM)', val: prox, obrig: true }], 'Aplicar',
          async v => {
            if (!/^\d{4}-\d{2}$/.test(v.a)) throw new Error('mês no formato AAAA-MM');
            for (const rid2 of Object.keys(reps)) {
              if ((reps[rid2].eventos || []).some(e => e.tipo === 'correcao' && e.aPartir === v.a)) continue; // já aplicada
              await atualizar('argoRepasse', rid2, { eventos: addArr({ tipo: 'correcao', pct: nr(v.pct), aPartir: v.a, em: new Date(), por: quem() }) });
            }
            msg = `Correção de ${pctTxt(nr(v.pct))} aplicada a partir de ${compTxt(v.a)}.`;
          }); }
      case 'premio': { const m = metaDoMes(compMeta); return formulario('Prêmio da meta nacional', esc(compLongo(compMeta)), [{ id: 'premio', rot: 'Prêmio total do mês (R$)', tipo: 'number', val: m ? m.premio : nr(param?.premio), obrig: true }, { id: 'padrao', rot: 'Usar também como padrão dos próximos meses? (sim/não)', val: 'sim' }], 'Salvar',
        async v => { await salvar('argoMetas', compMeta, { comp: compMeta, premio: r2(nr(v.premio)) }); if (/^s/i.test(v.padrao)) await salvar('argoParam', 'pontuacao', { premio: r2(nr(v.premio)) }); }); }
      case 'tabPts': editPts = !editPts; break;
      case 'tabDir': editDir = !editDir; break;
      case 'salvarDir': {
        el.disabled = true; const dir = [...document.querySelectorAll('[data-dir]:checked')].map(i => i.dataset.dir);
        await salvar('argoParam', 'pontuacao', { diretos: dir, diretosPor: quem() }); editDir = false; msg = `Venda direta da Argo salva: ${dir.length} pessoa${dir.length === 1 ? '' : 's'} marcada${dir.length === 1 ? '' : 's'}.`; break;
      }
      case 'maisPts': { const tb = $('rpPtsRows'); if (tb) tb.insertAdjacentHTML('beforeend', '<tr><td><input type="text" data-pt="desc" aria-label="Produto"></td><td class="r"><input type="number" min="0" step="0.5" data-pt="pts" placeholder="0" class="rpnum" aria-label="Pontos"></td><td><label class="lbchk"><input type="checkbox" data-pt="porQtd"> por unidade</label></td></tr>'); return; }
      case 'salvarPts': {
        const itens = [...document.querySelectorAll('#rpPtsRows tr')].map(tr => ({ desc: tr.querySelector('[data-pt="desc"]').value.trim(), pts: nr(tr.querySelector('[data-pt="pts"]').value), porQtd: tr.querySelector('[data-pt="porQtd"]').checked })).filter(x => x.desc && x.pts > 0);
        el.disabled = true; const rg = {}; document.querySelectorAll('[data-rg]').forEach(i => { rg[i.dataset.rg] = nr(i.value); });
        await salvar('argoParam', 'pontuacao', { itens, regras: rg, meta: Math.max(1, Math.round(nr($('rpMetaPts').value)) || META_PADRAO), por: quem() }); editPts = false; msg = `Tabela salva: ${itens.length} produto${itens.length === 1 ? '' : 's'} com pontos.`; break;
      }
      case 'fecharMeta': {
        // Os pontos seguem a modalidade até aqui: acerta as últimas alterações antes de fechar. Se falhar, não fecha
        const mudou = window.sgLibModalidade ? await window.sgLibModalidade() : {}; libs.forEach(x => { if (mudou[x.id]) x.pi = mudou[x.id]; });
        const m = calcMeta(compMeta); await salvar('argoMetas', compMeta, { ...m, ...(metas[compMeta]?.parcial ? { parcial: metas[compMeta].parcial } : {}), st: 'fechada', fechada: { em: agora(), por: quem() } }, false); msg = 'Meta do mês fechada.'; break; }
      case 'parcial': el.disabled = true; try { await dlgParcial(compMeta); } finally { el.disabled = false; } return;
      case 'verPts': verPts = el.dataset.v; break;
      case 'reabrirMeta': await salvar('argoMetas', compMeta, { st: 'aberta' }); break;
      default: return;
    }
    desenhar();
  }
  // Quem emite a nota: os usuários ativos da revenda, cada um com um valor fixo (em branco = não emite). A revenda emite o restante.
  function formEmissores(rid) {
    const atual = Object.fromEntries(emissoresDe(rid).map(e => [e.uid, e.valor]));
    const time = Object.entries(users).filter(([uid, u]) => (u.revenda === rid && u.ativo === true && !u.excluido) || atual[uid] !== undefined).sort((a, b) => String(a[1].nome || '').localeCompare(String(b[1].nome || ''), 'pt-BR'));
    const v = valorEm(reps[rid], compDe(new Date()));
    const d = dlg(`<h3>Quem emite a nota</h3><p class="lbdp">${esc(nomeRev(rid))}: repasse de ${brl(v)} em ${esc(compTxt(compDe(new Date())))}. Cada vendedor marcado emite a própria NFS-e para a Argo com um valor fixo, que desconta da comissão dele. A revenda emite o restante, que muda quando o repasse muda.</p>
      ${time.length ? `<div class="rpemis">${time.map(([uid, u]) => `<label class="rpcampo">${esc(u.nome || u.email || 'Sem nome')}<input type="number" min="0" step="0.01" inputmode="decimal" data-emis="${esc(uid)}" value="${esc(atual[uid] ?? '')}" placeholder="não emite"></label>`).join('')}</div>` : '<p class="lbdp">Nenhum usuário ativo nesta revenda.</p>'}
      <p class="lbdl" id="rpEmisRest"></p><div class="lbdacts"><button type="button" data-rpd="fechar">Voltar</button><button type="button" class="primary" data-rpd="ok">Salvar</button></div>`);
    const ler = () => [...d.querySelectorAll('[data-emis]')].map(i => ({ uid: i.dataset.emis, nome: users[i.dataset.emis]?.nome || users[i.dataset.emis]?.email || 'Vendedor', valor: r2(nr(i.value)) })).filter(e => e.valor > 0);
    const conta = () => { const r = r2(v - ler().reduce((a, e) => a + e.valor, 0)); $('rpEmisRest').innerHTML = `A revenda emite: <b class="ctnum${r < 0 ? ' lberro' : ''}">${brl(r)}</b>${r < 0 ? ' · passa do repasse: o mês não fecha assim' : ''}`; };
    d.addEventListener('input', conta); conta();
    d.querySelector('[data-rpd="ok"]').onclick = async e => {
      const em = ler(); e.target.disabled = true;
      try { await atualizar('argoRepasse', rid, { emissores: em, hist: hist(em.length ? 'Notas: ' + em.map(x => `${x.nome} ${brl(x.valor)}`).join(', ') + ', a revenda o restante.' : 'Só a revenda emite a nota.') }); d.close(); desenhar(); }
      catch (err) { e.target.disabled = false; $('rpDlgMsg').textContent = 'Não foi possível salvar (' + (err.code || err.message) + ').'; }
    };
  }
  function confirmar(el, txt) {
    if (el.dataset.arm && Date.now() - el.dataset.arm < 5000) return true;
    el.dataset.arm = Date.now(); el.dataset.txt = el.textContent; el.textContent = txt;
    setTimeout(() => { if (el.isConnected) { el.textContent = el.dataset.txt; delete el.dataset.arm; } }, 5000); return false;
  }

  // Meta do mês corrente: a Argo mantém argoMetas/{mês} atualizado (a revenda não lê as liberações das outras)
  let ultMeta = '';
  async function publicarMeta() {
    if (!argo() || demo || !carregado || document.body.classList.contains('is-dir')) return; // Diretoria só consulta
    const c = compDe(new Date()); if (metas[c]?.st === 'fechada') return;
    const m = calcMeta(c), chave = JSON.stringify([m.pontos, m.meta, m.premio, m.porRevenda]);
    if (chave === ultMeta) return; ultMeta = chave;
    const s = metas[c] || {};
    if (JSON.stringify([s.pontos, s.meta, s.premio, s.porRevenda]) === JSON.stringify([m.pontos, m.meta, m.premio, Object.fromEntries(Object.entries(m.porRevenda).map(([k, v]) => [k, v]))])) return;
    try { await F.setDoc(F.doc(db, 'argoMetas', c), { comp: c, meta: m.meta, premio: m.premio, pontos: m.pontos, porRevenda: m.porRevenda, batida: m.batida, valorPonto: m.valorPonto, st: 'aberta', atualizado: F.serverTimestamp() }, { merge: true }); } catch (e) {}
  }

  /* ---------- Leitura ---------- */
  const parar = () => { unsubs.forEach(u => { try { u(); } catch (e) {} }); unsubs = []; };
  function erro(e) { falha = 'Não foi possível ler o repasse (' + (e.code || e.message) + ').' + (e.code === 'permission-denied' ? ' As regras novas do Firestore ainda não foram publicadas.' : ''); carregado = true; desenhar(); }
  function carregar() {
    if (carregado || carregando || !F || !perfil || demo) return;
    carregando = true; parar(); falha = '';
    const pend = new Set(), pronto = k => { pend.delete(k); if (!pend.size) { carregado = true; publicarMeta(); } desenhar(); };
    const ouvir = (k, q, fn) => { pend.add(k); unsubs.push(F.onSnapshot(q, s => { fn(s); pronto(k); }, e => { if (k === 'param' || k === 'users') return pronto(k); erro(e); })); };
    const porId = (alvo, s) => { Object.keys(alvo).forEach(k => delete alvo[k]); s.docs.forEach(d => { alvo[d.id] = { id: d.id, ...d.data() }; }); };
    ouvir('param', F.doc(db, 'argoParam', 'pontuacao'), s => { param = s.exists() ? s.data() : null; window.dispatchEvent(new Event('sg-pontuacao')); });
    ouvir('metas', F.collection(db, 'argoMetas'), s => porId(metas, s));
    if (argo()) {
      ouvir('revs', F.collection(db, 'revendas'), s => { revs = {}; s.docs.forEach(d => { if (!d.data().excluida) revs[d.id] = { nome: d.data().nome || '', gerentes: Array.isArray(d.data().gerentes) ? d.data().gerentes : [d.data().gerente].filter(Boolean) }; }); });
      ouvir('reps', F.collection(db, 'argoRepasse'), s => porId(reps, s));
      ouvir('tris', F.collection(db, 'argoTrimestres'), s => porId(tris, s));
      ouvir('fechs', F.collection(db, 'argoFechamentos'), s => porId(fechs, s));
      ouvir('libs', F.collection(db, 'liberacoes'), s => { libs = s.docs.map(d => ({ id: d.id, ...d.data() })); });
      ouvir('users', F.collection(db, 'usuarios'), s => { users = {}; s.docs.forEach(d => { users[d.id] = d.data(); }); }); // só para a lista Venda direta da Argo
    } else if (gerente) {
      const rid = minhaRev();
      revs = { [rid]: { nome: '' } }; F.getDoc(F.doc(db, 'revendas', rid)).then(s => { if (s.exists()) revs[rid].nome = s.data().nome || ''; desenhar(); }).catch(() => {});
      ouvir('reps', F.doc(db, 'argoRepasse', rid), s => { Object.keys(reps).forEach(k => delete reps[k]); if (s.exists()) reps[rid] = { id: rid, ...s.data() }; });
      ouvir('tris', F.query(F.collection(db, 'argoTrimestres'), F.where('revenda', '==', rid), F.where('st', '==', 'aprovado')), s => porId(tris, s));
      ouvir('fechs', F.query(F.collection(db, 'argoFechamentos'), F.where('revenda', '==', rid)), s => porId(fechs, s));
    }
    carregando = false;
  }

  /* ---------- Ligação com a tela ---------- */
  // Meta nacional dentro de Liberações: o botão abre ali mesmo a aba Meta nacional. É a mesma tela (#rpMsg e #rpBody mudam de lugar),
  // então tudo funciona igual. Fica aberta ou fechada como a pessoa deixou neste aparelho.
  const LS_META = 'sgLbMeta';
  let emLib = false, abaRep = 'mes', metaAberta = false; try { metaAberta = localStorage.getItem(LS_META) === '1'; } catch (e) {}
  const podeRep = () => demo || argo() || gerente; // telas inteiras e o atalho em Liberações
  const soMeta = () => !argo() && !gerente && (!demo || demoSo); // os demais usuários: só a parcial publicada
  const naTela = () => emLib ? !$('viewLib').hidden : !$('viewRep').hidden;
  function lugar(lib) {
    const abre = metaAberta && podeRep();
    $('lbMeta').hidden = !podeRep(); $('lbMeta').setAttribute('aria-expanded', String(abre)); $('lbMetaBox').hidden = !abre;
    lib = lib && abre; if (lib === emLib) return;
    if (lib) { abaRep = aba; aba = 'meta'; } else aba = abaRep;
    emLib = lib; aberto = ''; msg = ''; $(lib ? 'lbMetaBox' : 'viewRep').append($('rpMsg'), $('rpBody'));
  }
  function mostrar() {
    ligar(); lugar(!$('viewLib').hidden); if (!naTela()) return;
    carregar(); desenhar(); if (argo() && !demo && window.sgLibModalidade) window.sgLibModalidade().catch(er => console.warn('pontos: modalidade', er));
  }
  function ligar() {
    const v = $('viewRep'); if (v.dataset.ok) return; v.dataset.ok = '1';
    $('rpAbas').addEventListener('click', e => { const b = e.target.closest('[data-aba]'); if (!b) return; aba = b.dataset.aba; aberto = ''; msg = ''; desenhar(); });
    $('lbMeta').addEventListener('click', () => { metaAberta = !metaAberta; try { localStorage.setItem(LS_META, metaAberta ? '1' : '0'); } catch (e) {} mostrar(); });
    $('rpBody').addEventListener('click', async e => {
      const b = e.target.closest('[data-rp]');
      if (b) { msg = ''; try { await acao(b.dataset.rp, b); } catch (err) { msg = 'Não foi possível salvar (' + (err.code || err.message) + ').'; b.disabled = false; desenhar(); } return; }
      const tr = e.target.closest('[data-abre]'); if (tr && argo()) { aberto = aberto === tr.dataset.abre ? '' : tr.dataset.abre; desenhar(); }
    });
    const filtrar = e => { if (e.target.id === 'rpBuscaPts') buscaPts = e.target.value; else if (e.target.id === 'rpQuemPts') quemPts = e.target.value; else return; const l = $('rpListaPts'); if (l) l.innerHTML = corpoPontos(movimentos(compMeta)); };
    $('rpBody').addEventListener('input', filtrar);
    $('rpBody').addEventListener('toggle', e => { const k = e.target.dataset?.gp; if (k === undefined) return; if (e.target.open) gruposPts.add(k); else gruposPts.delete(k); }, true);
    $('rpBody').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-abre]')) e.target.click(); });
  }
  function mostrarAba() {
    const t = $('tabRep'); if (!t) return;
    const pode = podeRep() || !!perfil; // todos os usuários: a meta parcial (1.12.30)
    t.hidden = !pode; t.style.display = pode ? '' : 'none';
  }
  function entrou(e, soTask) {
    ({ F, db, perfil } = e.detail || {}); admin = !soTask && !!e.detail?.admin;
    const ps = Array.isArray(perfil?.papeis) ? perfil.papeis : [perfil?.papel];
    fin = !admin && !soTask && ps.includes('fin');
    gerente = !argo() && document.body.classList.contains('is-gerente') && !!perfil?.revenda;
    parar(); revs = {}; [reps, tris, fechs, metas].forEach(o => Object.keys(o).forEach(k => delete o[k])); libs = []; users = {}; param = null; ultMeta = '';
    carregado = carregando = false; msg = falha = aberto = ''; demo = false; aba = emLib || soMeta() ? 'meta' : 'mes'; abaRep = soMeta() ? 'meta' : 'mes'; verPts = 'cliente'; buscaPts = quemPts = ''; gruposPts.clear();
    ligar(); mostrarAba(); lugar(!$('viewLib').hidden); if (naTela()) carregar();
    if (F && perfil) F.getDoc(F.doc(db, 'argoParam', 'pontuacao')).then(s => { if (!param && s.exists()) { param = s.data(); window.dispatchEvent(new Event('sg-pontuacao')); } }).catch(() => {});
  }
  window.addEventListener('shotgun-crm', e => entrou(e));
  // Perfil só TASK não recebe o shotgun-crm: entra por aqui, só para ver a meta parcial
  window.addEventListener('argo-perfil', e => { if (document.body.classList.contains('is-task')) entrou(e, true); });
  window.addEventListener('argo-sair', () => { parar(); F = db = perfil = null; carregado = carregando = false; });
  document.addEventListener('click', e => { if (e.target.closest('#tabRep,#tabLib')) setTimeout(mostrar); });
  // Quando o Financeiro confere um cupom, a meta do mês se atualiza sozinha (a lista de liberações chega pelo onSnapshot)
  setInterval(() => { if (carregado && argo() && !demo) publicarMeta(); }, 60000);
  // pontua: o item soma pontos na meta (Liberações esconde o que não pontua e não entra no repasse)
  const pontua = x => { const p = pontosDe(x, tabela()); return p.venda + p.impl > 0; };
  // Para o detalhe do item em Liberações: os pontos que valem, os calculados pela tabela e onde entram, com os mesmos cortes de calcMeta
  const pontosItem = x => {
    const conf = dt(x.conferencia?.em), antes = !!conf && conf < CORTE;
    const sit = x.carteira || x.legado ? 'fixo' : x.st === 'can' ? (!conf || antes ? 'fora' : mesmoMes(x) ? 'mesmo' : 'perda') : x.st !== 'ok' ? 'previsao' : antes ? 'antes' : conf ? 'soma' : 'fora';
    return { ...pontosDe(x, tabela()), calc: pontosCalc(x, tabela()), ajustado: ajustado(x), direta: direta(x), sit, cedo: new Date() < CORTE };
  };
  window.sgRepasse = { valorEm, linhaDoTempo, triAPartir, compAdd, compDe, pontosDe, pontua, pontosItem }; // usado pelo Financeiro da revenda e por Liberações
  window.sgRepDemo = (o = {}) => {
    demo = true; demoSo = !!o.soMeta; ligar(); perfil = o.perfil || { uid: 'demo', nome: 'Demo', revenda: 'r1' }; admin = !!o.admin; fin = !!o.fin; gerente = !!o.gerente;
    revs = o.revs || {}; libs = o.libs || []; users = o.users || {}; param = o.param || null;
    [[reps, o.reps], [tris, o.tris], [fechs, o.fechs], [metas, o.metas]].forEach(([a, b]) => { Object.keys(a).forEach(k => delete a[k]); Object.assign(a, b || {}); });
    aba = o.aba || 'mes'; if (o.comp) comp = o.comp; if (o.tri) tri = o.tri; if (o.compMeta) compMeta = o.compMeta; aberto = o.aberto || ''; editPts = !!o.editPts; editDir = !!o.editDir;
    carregado = true; mostrarAba(); desenhar();
  };
})();
