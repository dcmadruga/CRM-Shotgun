// Liberações (menu Liberações): o quadro que acompanha cada item de mensalidade de um contrato aceito até ser liberado.
// Faz parte do mundo Argo da gestão financeira (projeto "Gestão financeira das revendas"). O faturamento dos clientes
// continua no sistema financeiro da Argo: o quadro termina na conferência da entrega.
//
// Colunas: Aguardando entrega (st 'ag') → A conferir ('conf') → Liberado ('ok'). Cancelado ('can') fica fora do quadro.
//   - O item só entra em Aguardando entrega depois que a implantação começa no TASK (o card sai de Aguardando início). Antes disso
//     fica fora da coluna e da soma, no rodapé dela ("aguardando início no TASK"). O st continua 'ag': quem decide é emEspera().
//     Quem lê o TASK (ADM, gerente) usa o card (window.TK_inicio); Financeiro e vendedor usam o campo taskIni, que o app do ADM
//     grava (gravarInicio), com qualquer tela aberta. Item devolvido (já teve entrega) não volta para a espera.
//   - Item da mensalidade do Sistema Argo (Posto ou Loja), pedeCupom: a revenda prova a entrega com a foto do primeiro cupom
//     (NFC-e) emitido no Sistema Argo. O app lê o QR Code (o mesmo leitor da tela Despesas, window.sgQrNfce) e confere o CNPJ
//     do emitente com o do contrato. Os demais itens têm só "Confirmar entrega".
//   - O Financeiro Argo (papel 'fin') ou o ADM confere e libera. Liberado depois da data de corte (dez/2026) = cliente novo:
//     entra no aumento do repasse a partir do mês seguinte.
//   - Contratos do sistema antigo (legado) já nascem Liberados, como carteira (dentro do valor fixo do repasse).
//     O Financeiro também pode marcar um contrato do Shotgun como carteira ("Já é carteira").
// Quem vê o quê: ADM e Financeiro Argo, tudo (e são eles que criam as liberações que faltam, ao abrir a tela);
//   gerente da revenda, as da revenda (envia o cupom); vendedor, as próprias (só acompanha;
//   com a permissão usuarios/{uid}.enviaCupom, marcada pelo ADM em Usuários, vê as da revenda e envia o cupom delas).
// Dados: liberacoes/{propostaId}_{índice do item em dados.men} e a foto do cupom em liberacoes/{id}/cupom/img.
// Regras: firestore.rules, bloco "Liberações" (explicado em docs/liberacoes-firestore.rules).
// Prévia sem Firebase: window.sgLibDemo({ lista, perfil, admin, fin, gerente }).
(function () {
  const $ = id => document.getElementById(id);
  if (!$('viewLib')) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const nr = v => { const n = Number(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };
  const dig = v => String(v || '').replace(/\D/g, '');
  const dt = ts => ts && ts.toDate ? ts.toDate() : ts && ts.seconds ? new Date(ts.seconds * 1000) : ts instanceof Date ? ts : typeof ts === 'string' && ts ? new Date(ts) : null;
  const fmtD = d => d ? d.toLocaleDateString('pt-BR') : '';
  const fmtDH = d => d ? fmtD(d) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
  const fmtCnpj = v => { const d = dig(v); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : (v || ''); };
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const CORTE = new Date(2027, 0, 1); // data de corte do repasse: quem já estava liberado em dez/2026 fica dentro do valor fixo
  const COLS = [['ag', 'Aguardando entrega'], ['conf', 'A conferir'], ['ok', 'Liberado']];
  const PARADO = 10; // dias parado que acendem o aviso no card
  const ic = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const IC = { ok: ic('<path d="M20 6 9 17l-5-5"/>'), cam: ic('<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>'), desf: ic('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'), lapis: ic('<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'), doc: ic('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>'), olho: ic('<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>') };

  let F = null, db = null, perfil = null, admin = false, fin = false, gerente = false;
  let lista = [], unsubs = [], carregado = false, carregando = false, gerando = false, falha = '', msg = '';
  let fRev = '', fVend = '', fUf = '', fBusca = '', verCanc = false, verPre = false, verNP = false, sel = '', demo = false;
  const argo = () => admin || fin;
  // Vendedor com a permissão "Enviar foto do cupom" (Administração › Usuários): vê as liberações da revenda e envia só o cupom
  const enviaCupom = () => !argo() && !gerente && perfil?.enviaCupom === true;
  const ufDe = x => (window.sgUfDe ? window.sgUfDe(x) : String(x.uf || '').toUpperCase()) || '-'; // '-' = sem Estado

  /* ---------- Regras de cada item ---------- */
  // Mensalidade do Sistema Argo pelo nome (reserva para o item sem de/para no catálogo): "Sistema Argo", "Sistema de Gestão Argo", "Sistema Gestão"
  const SIST_RE = /sistema\s+(de\s+)?(gest[aã]o\s+)?argo|sistema\s+(de\s+)?gest[aã]o/i;
  const pedeCupomDesc = d => SIST_RE.test(String(d || ''));
  // De/para do catálogo (Administração > Parâmetros Proposta, campo "Na meta e no repasse"): o item da proposta traz r.meta.
  // Sem ele, procura o produto de mesmo nome no catálogo geral; sem produto, vale o nome e o item fica "a conferir".
  // classe: posto / loja / light (Sistema Argo: pede cupom, entra no aumento mensal, pontua pelas faixas), 'p:<produto>' ou 'nao'
  const CLASSES = [['posto', 'Sistema Argo: Posto'], ['loja', 'Sistema Argo: Loja'], ['light', 'Sistema Argo: Argo Light'], ['nao', 'Não pontua']];
  const ehSistema = c => ['posto', 'loja', 'light'].includes(c);
  const classePeloNome = d => pedeCupomDesc(d) ? (/light/i.test(d) ? 'light' : /loja/i.test(d) ? 'loja' : 'posto') : '';
  function classificar(r) {
    if (r && r.meta) return { classe: r.meta, classeOrigem: 'catalogo', aConferir: false };
    const cat = (window.CFG && Array.isArray(CFG.catMen) ? CFG.catMen : []).find(c => c && norm(c.desc).trim() === norm(r.desc).trim());
    if (cat) return { classe: cat.meta || classePeloNome(r.desc), classeOrigem: 'catalogo', aConferir: false };
    return { classe: classePeloNome(r.desc), classeOrigem: 'nome', aConferir: true };
  }
  const classeTxt = c => c && c.startsWith('p:') ? c.slice(2) : (CLASSES.find(x => x[0] === c) || [, 'Pelo nome (tabela de pontos)'])[1];
  const diasDesde = d => d ? Math.max(0, Math.floor((Date.now() - d.getTime()) / 864e5)) : 0;
  // Liberado depois da data de corte: cliente novo no repasse a partir do mês seguinte (janeiro → fevereiro)
  function trimestral(d) {
    if (!d || d < CORTE) return '';
    const m = d.getMonth() + 1, a = d.getFullYear() + (m > 11 ? 1 : 0);
    return `${MES[m % 12]}/${a}`;
  }
  const msD = ts => { const d = dt(ts); return d ? d.getTime() : 0; };
  // Início da implantação no TASK, em ms (0 = não começou)
  const inicioDe = x => { const v = window.TK_inicio ? window.TK_inicio(x.proposta, x.cnpj, msD(x.aceiteEm)) : null; return v === null ? msD(x.taskIni) : v; };
  const emEspera = x => x.st === 'ag' && !x.entrega && !inicioDe(x);
  const podeEntregar = x => x.st === 'ag' && !emEspera(x) && (argo() || (gerente && x.revenda === perfil?.revenda) || (enviaCupom() && x.pedeCupom && (x.vendedor === perfil.uid || (!!perfil.revenda && x.revenda === perfil.revenda))));
  const desde = x => dt(x.st === 'ag' ? new Date(Math.max(msD(x.aceiteEm), inicioDe(x)) || msD(x.criado)) : x.st === 'conf' ? x.entrega?.em : x.conferencia?.em) || dt(x.criado);

  // Conta no repasse (Sistema Argo novo) ou soma pontos na meta. O resto (ex.: TEF, sem linha na Tabela de pontuação) fica fora do quadro,
  // em "Ver o que não pontua". Sem a tabela carregada (repasse.js), mostra tudo.
  // Carteira e legado ficam dentro do valor fixo: não somam na meta nem no repasse. Só o Sistema Argo cancelado conta (desconta no aumento mensal).
  const conta = x => {
    if (x.classe === 'nao') return false;
    const sist = ehSistema(x.classe) || (!x.classe && x.pedeCupom);
    if (x.carteira || x.legado) return x.st === 'can' && sist;
    if (sist) return true;
    return window.sgRepasse?.pontua ? window.sgRepasse.pontua(x) : true;
  };

  /* ---------- Desenho ---------- */
  const filtradas = () => {
    const b = norm(fBusca).trim(), bd = dig(fBusca);
    return lista.filter(x => (verCanc ? x.st === 'can' : x.st !== 'can')
      && (!fRev || x.revenda === fRev) && (!fVend || x.vendedor === fVend) && (!fUf || ufDe(x) === fUf)
      && (!b || norm([x.cliente, x.fantasia, x.desc, x.numero, x.cidade].join(' ')).includes(b) || (bd.length >= 4 && dig(x.cnpj).includes(bd))));
  };
  function selo(c) {
    if (!c) return '';
    const t = { cnpj: ['ok', 'CNPJ do cupom confere'], raiz: ['aten', 'Cupom de outra filial da mesma rede'], nao: ['erro', 'CNPJ do cupom é de outra empresa'], semqr: ['aten', 'QR Code não lido: confira a foto'] }[c.confere] || ['aten', 'Cupom enviado'];
    return `<span class="lbselo ${t[0]}">${esc(t[1])}</span>`;
  }
  // Quem abre a foto do cupom (as regras conferem): ADM, Financeiro Argo, Diretoria e o gerente da revenda
  const podeVerCupom = x => !!x.entrega?.cupom && (argo() || gerente);
  // Contrato na tela: quem já vê o contrato em Contratos (Argo, gerente da revenda e o vendedor dono). Quem só tem a permissão do cupom
  // vê os itens dos colegas, mas não o contrato deles (tem os dados do cliente e de quem assinou)
  const podeVerContrato = x => !!x.proposta && !!window.sgVerArquivo && (argo() || gerente || x.vendedor === perfil?.uid);
  // Só o ADM desfaz uma liberação já feita (as regras conferem). Contrato do sistema antigo já nasce Liberado: não há o que desfazer
  const podeDesfazer = x => x.st === 'ok' && !x.legado && admin && !document.body.classList.contains('is-dir');
  // Volta para A conferir; quem foi marcado como carteira antes da entrega volta para Aguardando entrega
  const voltaPara = x => x.entrega ? 'conf' : 'ag';
  function card(x) {
    const d = desde(x), dias = diasDesde(d), parado = x.st !== 'ok' && dias >= PARADO;
    let acao = '';
    if (emEspera(x)) acao = '<span class="lbesp">Aguardando início no TASK</span>';
    else if (x.st === 'ag') {
      if (podeEntregar(x)) acao = x.pedeCupom ? `<button type="button" class="primary" data-lb="cupom">${IC.cam} Enviar cupom</button>` : `<button type="button" data-lb="entregar">${IC.ok} Confirmar entrega</button>`;
      else acao = `<span class="lbesp">${x.pedeCupom ? 'Aguardando o cupom da revenda' : 'Aguardando a entrega'}</span>`;
    } else if (x.st === 'conf') {
      acao = argo() ? `<button type="button" class="primary" data-lb="conferir">${IC.ok} Conferir</button>` : '<span class="lbesp">A Argo está conferindo</span>';
    } else if (x.st === 'ok') {
      const tri = trimestral(dt(x.conferencia?.em));
      acao = `<span class="lbokl">${IC.ok} ${x.carteira ? 'Carteira (dentro do valor fixo)' : 'Liberado' + (tri && x.pedeCupom ? ' · cliente novo no repasse a partir de ' + tri : '')}</span>`;
    } else acao = `<span class="lbesp">Cancelado${x.cancel?.motivo ? ': ' + esc(x.cancel.motivo) : ''}</span>`;
    return `<article class="lbcard${x.id === sel ? ' sel' : ''}" data-id="${esc(x.id)}" tabindex="0">
      <div class="lbt"><b>${esc(x.fantasia || x.cliente || '(sem nome)')}</b>${x.st !== 'ok' && x.st !== 'can' ? `<span class="lbdias${parado ? ' parado' : ''}" title="${emEspera(x) ? 'Dias desde o aceite' : 'Dias nesta coluna'}">${dias} d</span>` : ''}</div>
      <div class="lbd">${esc(x.desc || '')}${nr(x.qty) > 1 ? ' · ' + nr(x.qty) + ' un.' : ''}</div>
      <div class="lbv">${brl(x.valor)}<small>/mês</small></div>
      <div class="lbr">${esc([argo() ? x.revNome : '', argo() || gerente || enviaCupom() ? x.vendNome : ''].filter(Boolean).join(' · '))}</div>
      ${x.st === 'conf' ? selo(x.entrega?.cupom) : ''}${argo() && x.aConferir && !x.carteira && x.st !== 'can' ? '<span class="lbselo aten" title="O item não foi achado no catálogo: confira como ele conta na meta e no repasse">Classificação a conferir</span>' : ''}
      <div class="lba">${acao}${podeVerCupom(x) ? `<button type="button" class="lbolho" data-lb="vercupom" title="Ver o cupom" aria-label="Ver o cupom de ${esc(x.fantasia || x.cliente || '')}">${IC.olho}</button>` : ''}${podeDesfazer(x) ? `<button type="button" class="lbolho" data-lb="desfazer" title="Desfazer a liberação" aria-label="Desfazer a liberação de ${esc(x.fantasia || x.cliente || '')}">${IC.desf}</button>` : ''}</div>
    </article>`;
  }
  /* ---------- Pontos do item na Meta nacional (conta de repasse.js; aqui só mostra e, para o ADM, ajusta) ---------- */
  const pts = n => nr(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 }), ptsTxt = n => `${pts(n)} ${nr(n) > 1 ? 'pontos' : 'ponto'}`;
  const mesTxt = em => { const m = mesDe(em); return m ? `${MES[+m.slice(5) - 1]}/${m.slice(0, 4)}` : ''; };
  const podePontos = x => admin && !document.body.classList.contains('is-dir') && !x.carteira && !x.legado && x.classe !== 'nao' && !!window.sgRepasse?.pontosItem;
  function pontosHtml(x) {
    if (!window.sgRepasse?.pontosItem) return '';
    const p = window.sgRepasse.pontosItem(x), tot = p.venda + p.impl, zero = p.sit === 'fixo' || p.sit === 'mesmo' || p.sit === 'fora' || p.sit === 'antes';
    const rot = p.sit === 'previsao' ? 'Previsão para a meta' : 'Pontos na meta';
    const val = zero ? 'Não soma' : p.sit === 'perda' ? (p.venda ? '−' : '') + ptsTxt(p.venda) : ptsTxt(tot);
    const onde = { fixo: 'Carteira, dentro do valor fixo do repasse.', fora: 'Cancelado antes de somar.', mesmo: `Liberado e cancelado em ${mesTxt(x.cancel?.em)}: não soma nem desconta.`, antes: 'Liberado antes de janeiro de 2027, quando a contagem começa.',
      perda: `Somou em ${mesTxt(x.conferencia?.em)}. Cancelado: desconta os pontos da venda em ${mesTxt(x.cancel?.em)}.`, soma: `Na meta de ${mesTxt(x.conferencia?.em)}.`, previsao: 'Só soma quando o item for liberado' + (p.cedo ? ', a partir de janeiro de 2027.' : '.') }[p.sit];
    const quem = p.direta ? 'Venda direta da Argo' : 'Venda', div = !zero && p.sit !== 'perda' && tot && (p.impl || p.direta) ? `${quem}: ${pts(p.venda)}${p.impl ? ` · Implantação Remota: ${pts(p.impl)}` : ''}` : '';
    const regra = zero ? '' : p.ajustado ? `Ajustado por ${x.ptsManual.por || 'ADM'}. Pela tabela seria ${ptsTxt(p.calc.venda + p.calc.impl)}.` : p.calc.regra && !p.direta ? 'Regra: ' + p.calc.regra + '.' : '';
    return `<div class="lbpts"><div><small>${rot}</small><b>${val}</b></div><p>${[div, onde, regra].filter(Boolean).map(esc).join('<br>')}</p>${podePontos(x) ? `<button type="button" data-lb="pontos">${IC.lapis} Editar pontos</button>` : ''}</div>`;
  }
  // Mês já fechado guarda o resultado (argoMetas) e não muda: vale para o mês em que o item somou e para o do cancelamento
  async function metaFechada(x) {
    if (demo) return '';
    for (const em of [x.conferencia?.em, x.st === 'can' ? x.cancel?.em : null]) {
      const m = mesDe(em); if (!m) continue;
      const s = await (F.getDocFromServer || F.getDoc)(F.doc(db, 'argoMetas', m));
      if (s.exists() && s.data().st === 'fechada') return `A meta de ${mesTxt(em)} já foi fechada com este item. Os pontos não mudam mais, a não ser que você reabra o mês em Repasse, Meta nacional.`;
    }
    return '';
  }
  async function editarPontos(x) {
    const f = await metaFechada(x); if (f) { avisar('Meta do mês fechada', f); return; }
    const p = window.sgRepasse.pontosItem(x), atual = p.venda + p.impl, calc = p.calc.venda + p.calc.impl, d = dlg();
    d.innerHTML = `<h3>Editar pontos</h3><p class="lbdp">${esc(x.fantasia || x.cliente)} · ${esc(x.desc)}</p>
      <label class="lbdp" for="lbPts">Pontos deste item na meta</label><input id="lbPts" inputmode="decimal" autocomplete="off" value="${esc(pts(atual))}">
      <p class="lbdp">Pela tabela: ${esc(ptsTxt(calc))}. Muda só este item. O repasse em reais continua igual.${p.calc.impl ? ` A Implantação Remota fica com ${esc(pts(p.calc.impl))} e o restante vai para a venda.` : ''}</p>
      <div class="lbdacts"><button type="button" data-lbd="fechar">Voltar</button>${p.ajustado ? '<button type="button" data-lbd="calc">Usar o valor da tabela</button>' : ''}<button type="button" class="primary" data-lbd="ok">Salvar pontos</button></div><p class="lbdp" id="lbDlgMsg" role="status"></p>`;
    if (!d.open) d.showModal(); setTimeout(() => $('lbPts')?.select());
    const gravar = async (bt, campo, txt) => {
      bt.disabled = true;
      try { await mudar(x, { ptsManual: campo }, txt); d.close(); }
      catch (err) { bt.disabled = false; $('lbDlgMsg').textContent = 'Não foi possível salvar (' + (err.code || err.message) + ').'; }
    };
    d.querySelector('[data-lbd="ok"]').onclick = e => {
      const s = $('lbPts').value.trim().replace(',', '.'), n = Math.round(Number(s) * 1000) / 1000;
      if (!/^\d+(\.\d+)?$/.test(s) || n > 100) { $('lbDlgMsg').textContent = 'Digite um número de 0 a 100, por exemplo 0,75.'; return; }
      if (n === Math.round(atual * 1000) / 1000) { d.close(); return; }
      gravar(e.target, { total: n, por: quemSou(), em: new Date() }, `Pontos na meta: de ${pts(atual)} para ${pts(n)}.`);
    };
    const c = d.querySelector('[data-lbd="calc"]'); if (c) c.onclick = e => gravar(e.target, null, `Pontos na meta: de ${pts(atual)} para ${pts(calc)}, de volta ao valor da tabela.`);
  }
  /* ---------- Miniaturas do cupom e do contrato (clique abre o completo) ---------- */
  // Guardadas enquanto a pessoa está no app, para o quadro não baixar o arquivo de novo a cada atualização. Foto nova (entrega.em) = chave nova
  const minis = new Map();
  const miniK = (x, t) => `${t}|${x.id}|${t === 'cupom' ? +(dt(x.entrega?.em) || 0) : x.proposta}`;
  const miniDentro = (m, t) => m?.url ? `<img src="${m.url}" alt="">` : `${t === 'cupom' ? IC.olho : IC.doc}<small>${m?.erro ? 'Sem prévia' : 'Carregando…'}</small>`;
  const miniHtml = (x, t) => { const n = t === 'cupom' ? 'cupom' : 'contrato'; return `<button type="button" class="lbmini" data-lb="ver${n}" data-mini="${t}" title="Abrir o ${n} completo" aria-label="Abrir o ${n} completo"><span class="lbminiq">${miniDentro(minis.get(miniK(x, t)), t)}</span><span class="lbminir">${t === 'cupom' ? 'Cupom' : 'Contrato'}</span></button>`; };
  function carregarMinis(x) {
    if (!x) return;
    $('lbDet').querySelectorAll('[data-mini]').forEach(b => {
      const t = b.dataset.mini, k = miniK(x, t), m = minis.get(k);
      if (m && !(m.erro && Date.now() - m.em > 30000)) return; // pronta, a caminho ou com erro recente
      const n = { em: Date.now() }; minis.set(k, n); if (minis.size > 40) minis.delete(minis.keys().next().value);
      (async () => {
        if (t === 'cupom') { const b64 = await lerCupom(x); if (!b64) throw new Error('sem foto'); n.url = 'data:image/jpeg;base64,' + b64; }
        else n.url = (await window.sgMiniaturaPdf((await lerContrato(x)).blob)).url;
      })().catch(e => { n.erro = e.code || e.message || 'erro'; }).then(() => {
        const q = sel === x.id && minis.get(k) === n && $('lbDet').querySelector(`[data-mini="${t}"] .lbminiq`); if (q) q.innerHTML = miniDentro(n, t);
      });
    });
  }
  function detalhe(x) {
    if (!x) return '';
    const h = (Array.isArray(x.hist) ? x.hist : []).slice().reverse();
    const c = x.entrega?.cupom;
    const extra = [];
    if (argo() && !x.carteira) extra.push(`<label class="lbcl">Na meta e no repasse <select data-lbcl="1" aria-label="Classificação do item">${[['', 'Pelo nome (tabela de pontos)'], ...CLASSES, ...(window.sgMetaProdutos ? window.sgMetaProdutos() : []).map(n => ['p:' + n, n])].map(([v, n]) => `<option value="${esc(v)}"${v === (x.classe || '') ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`);
    if (argo() && x.st === 'ag') extra.push('<button type="button" data-lb="carteira" title="Cliente que já estava ativo antes do corte: fica dentro do valor fixo do repasse">Já é carteira</button>');
    if (argo() && x.st === 'conf') extra.push('<button type="button" data-lb="devolver">Devolver para a revenda</button>');
    if (podeDesfazer(x)) extra.push(`<button type="button" data-lb="desfazer">${IC.desf} Desfazer liberação</button>`);
    if (argo() && x.st !== 'can') extra.push('<button type="button" class="danger" data-lb="cancelar">Cancelar</button>');
    if (argo() && x.st === 'can') extra.push('<button type="button" data-lb="reabrir">Reabrir</button>');
    const minis = [podeVerCupom(x) ? miniHtml(x, 'cupom') : '', podeVerContrato(x) ? miniHtml(x, 'contrato') : ''].join('');
    return `<div class="lbdet" role="region" aria-label="Liberação selecionada">
      <div class="lbdh"><div><h3>${esc(x.fantasia || x.cliente || '')}</h3><p>${esc([x.numero ? 'Contrato ' + x.numero : '', fmtCnpj(x.cnpj), x.cidade].filter(Boolean).join(' · '))}</p></div><button type="button" class="lbx" data-lb="fechar" aria-label="Fechar">✕</button></div>
      <p class="lbdl"><b>${esc(x.desc || '')}</b>${nr(x.qty) > 1 ? ` · ${nr(x.isentos) ? `${nr(x.qty)} aparelhos, ${nr(x.isentos)} isento${nr(x.isentos) > 1 ? 's' : ''}: ${nr(x.qty) - nr(x.isentos)}` : nr(x.qty)} × ${brl(x.price)}` : ''} · ${brl(x.valor)}/mês · aceite ${esc(fmtD(dt(x.aceiteEm)))}</p>
      ${c ? `<p class="lbdl">Cupom: ${selo(c)} ${c.cnpj ? 'emitente ' + esc(fmtCnpj(c.cnpj)) : ''}${c.data ? ' · emitido em ' + esc(fmtD(new Date(c.data + 'T12:00:00'))) : c.aamm ? ' · emitido em ' + esc(c.aamm.slice(2) + '/20' + c.aamm.slice(0, 2)) : ''}</p>` : ''}
      ${pontosHtml(x)}
      ${minis ? `<div class="lbminis">${minis}</div>` : ''}
      ${extra.length ? `<div class="lbdacts">${extra.join('')}</div>` : ''}
      ${h.length ? `<ul class="lbhist">${h.slice(0, 30).map(e => `<li><time>${esc(fmtDH(dt(e.em)))}</time><span>${e.por ? '<b>' + esc(e.por) + '</b> ' : ''}${esc(e.txt)}</span></li>`).join('')}</ul>` : ''}
    </div>`;
  }
  function desenhar() {
    const v = $('viewLib'); if (!v || v.hidden && !demo) return;
    const T = filtradas(), fora = T.filter(x => !conta(x)), L = verNP ? fora : T.filter(conta);
    const np = $('lbNP'); np.hidden = !fora.length && !verNP; np.lastChild.textContent = ` Ver o que não pontua (${fora.length})`;
    $('lbSub').textContent = argo() ? (verNP ? 'Itens que não contam no repasse nem somam pontos na meta, inclusive a carteira (dentro do valor fixo). Para mudar, abra o item e troque a classificação.' : 'Do contrato aceito até a entrega conferida, só com o que conta no repasse ou na meta. A cobrança dos clientes segue no sistema da Argo.') : gerente ? 'Os itens dos contratos da sua revenda. Envie o cupom para liberar.' : enviaCupom() ? 'Os itens dos contratos da sua revenda. Envie a foto do cupom para liberar.' : 'Os itens dos seus contratos, até a liberação.';
    $('lbMsg').textContent = falha || msg;
    if (!carregado && !demo) { $('lbCols').innerHTML = '<p class="lbvazio">Carregando as liberações…</p>'; $('lbDet').innerHTML = ''; return; }
    if (verCanc) {
      $('lbCols').innerHTML = L.length ? `<div class="lbcol lbcanc"><div class="lbch"><b>Cancelados</b><span>${L.length}</span></div>${L.map(card).join('')}</div>` : '<p class="lbvazio">Nenhuma liberação cancelada.</p>';
    } else $('lbCols').innerHTML = COLS.map(([k, n]) => {
      const ls = L.filter(x => x.st === k && !emEspera(x)).sort((a, b) => k === 'ok' ? (desde(b) || 0) - (desde(a) || 0) : (desde(a) || 0) - (desde(b) || 0));
      const vis = k === 'ok' ? ls.slice(0, 60) : ls;
      return `<section class="lbcol c-${k}" aria-label="${n}"><div class="lbch"><b>${n}</b><span>${ls.length}</span></div><p class="lbsum">${brl(ls.reduce((a, x) => a + nr(x.valor), 0))}/mês</p>${vis.map(card).join('') || '<p class="lbsum">Nada aqui.</p>'}${ls.length > vis.length ? `<p class="lbsum">Mostrando os ${vis.length} mais recentes de ${ls.length}.</p>` : ''}${k === 'ag' ? espera(L) : ''}</section>`;
    }).join('');
    const xs = lista.find(x => x.id === sel); $('lbDet').innerHTML = detalhe(xs); carregarMinis(xs);
  }
  // Rodapé da coluna Aguardando entrega: contratos aceitos cuja implantação ainda não começou no TASK
  function espera(L) {
    const ls = L.filter(emEspera).sort((a, b) => (desde(a) || 0) - (desde(b) || 0)); if (!ls.length) return '';
    return `<div class="lbpre"><button type="button" data-lb="verpre" aria-expanded="${verPre}"><span>${ls.length} ${ls.length === 1 ? 'item aguardando' : 'itens aguardando'} início no TASK<small>${brl(ls.reduce((a, x) => a + nr(x.valor), 0))}/mês, fora desta coluna</small></span><b>${verPre ? 'Ocultar' : 'Ver'}</b></button>${verPre ? ls.map(card).join('') : ''}</div>`;
  }
  function montarFiltros() {
    const revs = new Map(), vends = new Map(), ufs = new Map();
    lista.forEach(x => { if (x.revenda) revs.set(x.revenda, x.revNome || 'Revenda'); if (x.vendedor && (!fRev || x.revenda === fRev)) vends.set(x.vendedor, x.vendNome || 'Usuário'); const uf = ufDe(x); ufs.set(uf, uf === '-' ? 'Sem Estado' : uf); });
    const op = (m, cur, todos) => `<option value="">${todos}</option>` + [...m].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')).map(([k, n]) => `<option value="${esc(k)}"${k === cur ? ' selected' : ''}>${esc(n)}</option>`).join('');
    $('lbRev').hidden = !argo(); $('lbRev').innerHTML = op(revs, fRev, 'Todas as revendas');
    $('lbVend').hidden = !(argo() || gerente || enviaCupom()); $('lbVend').innerHTML = op(vends, fVend, 'Todos os usuários');
    $('lbUf').hidden = false; $('lbUf').innerHTML = op(ufs, fUf, 'Todos os Estados');
    $('lbGerar').hidden = !argo();
    $('lbMeta').hidden = !(argo() || gerente); // quem tem o menu Repasse; Perfis de acesso esconde junto (acessos.js)
  }

  /* ---------- Leitura ---------- */
  const parar = () => { unsubs.forEach(u => { try { u(); } catch (e) {} }); unsubs = []; };
  function aplicar(docs) { lista = docs; carregado = true; montarFiltros(); desenhar(); if (argo() && !document.body.classList.contains('is-dir') && !gerando && !aplicar.feito) { aplicar.feito = true; gerar(false); } }
  function erro(e) { falha = 'Não foi possível ler as liberações (' + (e.code || e.message) + ').' + (e.code === 'permission-denied' ? ' As regras novas do Firestore ainda não foram publicadas.' : ''); carregado = true; desenhar(); }
  function carregar() {
    if (carregado || carregando || !F || !perfil || demo) return;
    carregando = true; parar(); falha = ''; aplicar.feito = false;
    const col = F.collection(db, 'liberacoes'), snap = s => aplicar(s.docs.map(d => ({ id: d.id, ...d.data() })));
    if (argo()) unsubs.push(F.onSnapshot(col, snap, erro));
    else if (gerente) unsubs.push(F.onSnapshot(F.query(col, F.where('revenda', '==', perfil.revenda)), snap, erro));
    else if (enviaCupom() && perfil.revenda) { // as da revenda e as próprias (que podem ser de quando estava em outra revenda)
      const partes = {}, junta = k => s => { partes[k] = s.docs.map(d => ({ id: d.id, ...d.data() })); if (partes.rev && partes.meu) aplicar([...new Map([...partes.meu, ...partes.rev].map(x => [x.id, x])).values()]); };
      unsubs.push(F.onSnapshot(F.query(col, F.where('revenda', '==', perfil.revenda)), junta('rev'), erro), F.onSnapshot(F.query(col, F.where('vendedor', '==', perfil.uid)), junta('meu'), erro));
    }
    else unsubs.push(F.onSnapshot(F.query(col, F.where('vendedor', '==', perfil.uid)), snap, erro));
    carregando = false;
  }

  /* ---------- Início no TASK gravado na liberação (só o app do ADM, com qualquer tela aberta) ---------- */
  let agAdm = [], unsubAg = null, espVista = '';
  const iniGravando = new Set();
  function ouvirAg() {
    if (unsubAg) unsubAg(); unsubAg = null; agAdm = [];
    if (!admin || document.body.classList.contains('is-dir')) return;
    unsubAg = F.onSnapshot(F.query(F.collection(db, 'liberacoes'), F.where('st', '==', 'ag')), s => { agAdm = s.docs.map(d => ({ id: d.id, ...d.data() })); gravarInicio(); }, e => console.warn('liberações: início no TASK', e.code || e));
  }
  function gravarInicio() {
    if (!unsubAg || !window.TK_inicio) return;
    agAdm.forEach(x => {
      const v = window.TK_inicio(x.proposta, x.cnpj, msD(x.aceiteEm), true), k = x.id + ':' + !!v;
      if (v === null || !!v === !!msD(x.taskIni) || iniGravando.has(k)) return;
      iniGravando.add(k);
      F.updateDoc(F.doc(db, 'liberacoes', x.id), { taskIni: v ? new Date(v) : null }).catch(e => console.warn('liberações: início no TASK', x.id, e.code || e)).finally(() => setTimeout(() => iniGravando.delete(k), 60000));
    });
  }
  window.addEventListener('tk-tasks', () => {
    if (!perfil || demo) return;
    const v = lista.filter(emEspera).map(x => x.id).join(); if (v !== espVista) { espVista = v; desenhar(); }
    gravarInicio();
  });

  /* ---------- Criar as liberações que faltam (ADM e Financeiro Argo) ----------
     Uma por item de mensalidade (dados.men) de cada contrato aceito, com id fixo: nunca duplica. */
  const totalItem = r => { try { if (typeof rowTotal === 'function') return rowTotal(r); } catch (e) {} return r.isento ? 0 : nr(r.qty || 1) * nr(r.price); };
  // Dados que a meta nacional usa para pontuar o item (repasse.js, pontosDe): tipo de cliente, licença do Sistema Argo
  // (valor por unidade e se a Argo fatura a implantação) e a mensalidade por unidade.
  // Quem faz a implantação (proposta, bloco Implantação): 'Argo' (Remoto Argo), 'Revenda' (Remoto Revenda), 'nao' (Presencial
  // ou Só combustível: nada para a Implantação Remota) ou '?' (Remota sem a escolha: propostas antigas, vale a licença faturada pela Argo)
  // Modalidade alterada depois no Pré TASK ou no TASK (propostas/{id}.implAj, modalidade.js) vale no lugar da escolha da proposta
  function implQuem(d, p) {
    if (p && p.implAj && p.implAj.mod) return p.implAj.mod !== 'Remoto' ? 'nao' : ['Argo', 'Revenda'].includes(p.implAj.quem) ? p.implAj.quem : '?';
    const it = d.central && d.central.impRes && Array.isArray(d.central.impRes.itens) ? d.central.impRes.itens : [];
    const remota = d.implantacao === 'Remota' || (it.length > 0 && it.every(x => x && x.mod === 'Remota'));
    return !remota ? 'nao' : ['Argo', 'Revenda'].includes(d.impQuem) ? d.impQuem : '?';
  }
  function infoPontos(p, r) {
    const d = p.dados || {}, loja = /loja/i.test(String(r.desc || ''));
    const lics = (d.lic || []).filter(l => l && !l.oculto && /licen[çc]a\s+(e\s+implanta[çc][ãa]o\s+)?(do\s+)?sistema\s+argo/i.test(String(l.desc || '')));
    const lic = lics.find(l => /loja/i.test(String(l.desc || '')) === loja) || lics[0];
    const q = nr(lic && lic.qty) || 1, licTot = lic ? totalItem(lic) : 0;
    return { tipoCli: String(p.tipoCli || d.tipoCli || ''), licUnit: Math.round(licTot / q * 100) / 100, licArgo: !!(lic && licTot > 0 && !lic.cobRev),
      // cobrada pela revenda: cobRev, ou só "Não constar em contrato" nas propostas de antes do campo (licArgo fica como sempre foi: decide a Remota sem escolha)
      licRev: !!(lic && licTot > 0 && (lic.cobRev || lic.semContrato)),
      menUnit: Math.round(totalItem(r) / (nr(r.qty) || 1) * 100) / 100, light: /light/i.test(String(r.desc || '')), implQuem: implQuem(d, p) };
  }
  // O item acompanha a modalidade até o ADM fechar a meta do mês em que foi conferido (argoMetas/{AAAA-MM}.st 'fechada').
  // Cancelado, carteira e legado não mudam. fechados = Set com os meses fechados
  const mesDe = v => { const d = v && (v.toDate ? v.toDate() : v.seconds ? new Date(v.seconds * 1000) : new Date(v)); return d && !isNaN(d) ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : ''; };
  const lerFechados = async () => new Set((await (F.getDocsFromServer || F.getDocs)(F.collection(db, 'argoMetas'))).docs.filter(d => d.data().st === 'fechada').map(d => d.id));
  const QUEM_TXT = { Argo: 'Remoto Argo', Revenda: 'Remoto Revenda', nao: 'Presencial', '?': 'Remoto' };
  function modalNova(x, p, fechados) {
    if (!p || !p.implAj || !x || !x.pi || !x.pi.implQuem || x.carteira || x.legado || !['ag', 'conf', 'ok'].includes(x.st)) return null;
    if (x.st === 'ok') { const m = mesDe(x.conferencia && x.conferencia.em); if (!m || !fechados || fechados.has(m)) return null; }
    const q = implQuem(p.dados || {}, p); if (q === x.pi.implQuem) return null;
    return { campos: { pi: { ...x.pi, implQuem: q } }, txt: `Modalidade da implantação alterada: ${QUEM_TXT[x.pi.implQuem] || x.pi.implQuem} → ${QUEM_TXT[q]}.` };
  }
  // Repasse › Meta: acerta os pontos com as modalidades alteradas, ao abrir e antes de fechar o mês. Devolve { id: pi } do que mudou
  window.sgLibModalidade = async () => {
    if (!argo() || demo || !F || document.body.classList.contains('is-dir')) return {};
    const doServidor = F.getDocsFromServer || F.getDocs, muda = {};
    const [ps, ls, fechados] = await Promise.all([doServidor(F.query(F.collection(db, 'propostas'), F.where('implAj.em', '>=', new Date(2000, 0, 1)))), doServidor(F.collection(db, 'liberacoes')), lerFechados()]);
    const P = new Map(ps.docs.map(d => [d.id, d.data()])), L = [];
    ls.docs.forEach(d => { const x = d.data(), mn = modalNova(x, P.get(x.proposta), fechados); if (mn) { muda[d.id] = mn.campos.pi; L.push([d.id, mn]); } });
    for (let i = 0; i < L.length; i += 400) { const b = F.writeBatch(db); L.slice(i, i + 400).forEach(([id, mn]) => b.update(F.doc(db, 'liberacoes', id), { ...mn.campos, hist: F.arrayUnion(evento(mn.txt)) })); await b.commit(); }
    return muda;
  };
  async function gerar(avisar) {
    if (!argo() || gerando || demo) return;
    gerando = true; if (avisar) { msg = 'Procurando contratos aceitos sem liberação…'; desenhar(); }
    try {
      // O que já existe vem do servidor (não do cache do aparelho): assim nenhuma liberação é gravada de novo por cima
      const [ls, ps, us, rs, fechados] = await Promise.all([
        (F.getDocsFromServer || F.getDocs)(F.collection(db, 'liberacoes')),
        F.getDocs(F.query(F.collection(db, 'propostas'), F.where('ctAceitoEm', '>=', new Date(2000, 0, 1)))),
        F.getDocs(F.collection(db, 'usuarios')), F.getDocs(F.collection(db, 'revendas')), lerFechados()]);
      const U = {}, R = {}, tem = new Map(ls.docs.map(d => [d.id, d.data()])), semPi = new Set(ls.docs.filter(d => !d.data().pi || !d.data().pi.implQuem).map(d => d.id)), semCl = new Map(ls.docs.filter(d => !d.data().classeOrigem).map(d => [d.id, d.data()])), completar = [];
      us.forEach(d => { U[d.id] = { nome: d.data().nome || d.data().email || '', revenda: d.data().revenda || '' }; });
      rs.forEach(d => { R[d.id] = d.data().nome || ''; });
      const novos = [], quem = perfil.nome || perfil.email || 'Financeiro';
      ps.forEach(d => {
        const p = d.data(); if ((p.status === 'substituida' && !p.vinculadaA) || p.excluida) return;
        // Contrato da Aprovei vinculado a uma proposta (aprovei.js): quem conta é o contrato antigo, como carteira; a proposta não cria liberação
        if (p.ctAceite && p.ctAceite.externo === 'aprovei' && p.ctAceite.legado) return;
        const men = ((p.dados || {}).men || []);
        men.forEach((r, i) => {
          if (!r || r.oculto || !String(r.desc || '').trim()) return;
          const id = `${d.id}_${i}`;
          if (tem.has(id)) {
            const o = {}; if (semPi.has(id)) o.pi = infoPontos(p, r);
            else { const mn = modalNova(tem.get(id), p, fechados); if (mn) Object.assign(o, mn.campos, { hist: F.arrayUnion(evento(mn.txt)) }); }
            // Liberações de antes do licRev: a licença da revenda marcada só como fora do contrato. Mês fechado não muda
            const at = tem.get(id), mc = mesDe(at.conferencia && at.conferencia.em);
            if (!o.pi && at.pi && at.pi.licRev === undefined && at.pi.licArgo && at.st !== 'can' && !at.carteira && !at.legado && !(mc && fechados.has(mc)) && infoPontos(p, r).licRev) o.pi = { ...at.pi, licRev: true };
            const velho = semCl.get(id); if (velho && !velho.carteira) { const c = classificar(r); Object.assign(o, c, { pedeCupom: ehSistema(c.classe) }); }
            if (Object.keys(o).length) completar.push([id, o]); return;
          }
          const cl = classificar(r);
          const u = U[p.owner] || {}, rev = u.revenda || '', leg = !!p.legado, agora = new Date();
          novos.push([id, {
            proposta: d.id, numero: String(p.numero || ''), cliente: p.cliente || '', fantasia: p.fantasia || '', cnpj: dig(p.cnpj), cidade: p.cidade || '', uf: p.uf || '',
            revenda: rev, revNome: R[rev] || '', vendedor: p.owner || '', vendNome: u.nome || p.vendedor || '',
            item: i, desc: String(r.desc).trim(), qty: nr(r.qty) || 1, price: nr(r.price), ...(typeof isentosDe === 'function' && isentosDe(r) ? { isentos: isentosDe(r) } : {}), valor: Math.round(totalItem(r) * 100) / 100,
            ...cl, pedeCupom: ehSistema(cl.classe), pi: infoPontos(p, r), legado: leg, carteira: leg, st: leg ? 'ok' : 'ag', aceiteEm: p.ctAceitoEm || null,
            ...(leg ? { conferencia: { em: agora, por: 'Shotgun' } } : {}),
            criado: F.serverTimestamp(), criadoPor: quem,
            hist: [{ em: agora, por: '', txt: leg ? 'Contrato do sistema antigo: entra como carteira (dentro do valor fixo).' : 'Criada a partir do contrato aceito.' }]
          }]);
        });
      });
      for (let i = 0; i < novos.length; i += 400) {
        const b = F.writeBatch(db); novos.slice(i, i + 400).forEach(([id, o]) => b.set(F.doc(db, 'liberacoes', id), o)); await b.commit();
      }
      for (let i = 0; i < completar.length; i += 400) { // liberações antigas: grava os dados da meta e a classificação (sem mudar mais nada)
        const b = F.writeBatch(db); completar.slice(i, i + 400).forEach(([id, o]) => b.update(F.doc(db, 'liberacoes', id), o)); await b.commit();
      }
      msg = novos.length ? `${novos.length} liberaç${novos.length === 1 ? 'ão criada' : 'ões criadas'} a partir dos contratos aceitos.` : avisar ? 'Todos os contratos aceitos já têm liberação.' : '';
    } catch (e) { msg = 'Não foi possível criar as liberações (' + (e.code || e.message) + ').'; }
    gerando = false; desenhar();
  }

  /* ---------- Ações ---------- */
  const quemSou = () => perfil?.nome || perfil?.email || '';
  const evento = txt => ({ em: new Date(), por: quemSou(), txt });
  async function mudar(x, campos, txt) {
    if (demo) { Object.assign(x, campos); (x.hist = x.hist || []).push(evento(txt)); desenhar(); return; }
    await F.updateDoc(F.doc(db, 'liberacoes', x.id), { ...campos, hist: F.arrayUnion(evento(txt)), atualizado: F.serverTimestamp() });
  }
  async function acao(a, x, bt) {
    if (a === 'fechar') { sel = ''; desenhar(); return; }
    if (a === 'verpre') { verPre = !verPre; desenhar(); $('lbCols').querySelector('[data-lb="verpre"]')?.focus(); return; }
    if (!x) return;
    try {
      if (a === 'entregar') { bt.disabled = true; await mudar(x, { st: 'conf', entrega: { em: demo ? new Date() : F.serverTimestamp(), por: quemSou() } }, 'Entrega confirmada.'); return; }
      if (a === 'cupom') { escolherFoto(x); return; }
      if (a === 'conferir') { bt.disabled = true;
        // A modalidade pode ter mudado com a tela aberta: confere antes de liberar
        let mn = null; if (!demo && x.proposta) { const s = await F.getDoc(F.doc(db, 'propostas', x.proposta)); mn = s.exists() ? modalNova(x, s.data()) : null; if (mn) await mudar(x, mn.campos, mn.txt); }
        const tri = trimestral(new Date()); await mudar(x, { st: 'ok', conferencia: { em: demo ? new Date() : F.serverTimestamp(), por: quemSou() } }, 'Entrega conferida e liberada.' + (tri && x.pedeCupom ? ` Cliente novo no repasse a partir de ${tri}.` : '')); return; }
      if (a === 'carteira') { await mudar(x, { st: 'ok', carteira: true, conferencia: { em: demo ? new Date() : F.serverTimestamp(), por: quemSou() } }, 'Marcada como carteira (já estava ativo antes do corte, dentro do valor fixo).'); return; }
      if (a === 'devolver' || a === 'cancelar') { pedirMotivo(x, a); return; }
      if (a === 'desfazer') { if (!podeDesfazer(x)) return; const f = await mesFechado(x); if (f) avisar('Não dá para desfazer', f); else pedirMotivo(x, a); return; }
      if (a === 'reabrir') { await mudar(x, { st: 'ag', cancel: null }, 'Reaberta.'); return; }
      if (a === 'pontos') { await editarPontos(x); return; }
      if (a === 'vercontrato') { verContrato(x); return; }
      if (a === 'vercupom') { verCupom(x); return; }
    } catch (e) { msg = 'Não foi possível salvar (' + (e.code || e.message) + ').'; desenhar(); }
  }

  /* Diálogo único da tela: cupom (prévia + leitura do QR), motivo e foto do cupom */
  function dlg() {
    let d = $('lbDlg'); if (d) return d;
    d = document.createElement('dialog'); d.id = 'lbDlg'; d.className = 'lbdlg'; document.body.appendChild(d);
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-lbd="fechar"]')) d.close(); });
    return d;
  }
  async function escolherFoto(x) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.setAttribute('capture', 'environment');
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      const d = dlg(); d.innerHTML = '<h3>Foto do cupom</h3><p class="lbdp">Lendo o QR Code…</p>'; if (!d.open) d.showModal();
      try {
        const url = URL.createObjectURL(f), im = new Image(); im.src = url; await im.decode(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        let lado = 1600, q = 0.72, r = null;
        for (let i = 0; i < 6; i++) { // lado maior 1600 px, JPEG, até caber num documento do Firestore
          const k = Math.min(1, lado / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
          c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          r = { b64: c.toDataURL('image/jpeg', q).split(',')[1], w: c.width, h: c.height, canvas: c };
          if (r.b64.length < 850000) break; lado = Math.round(lado * 0.8); q = Math.max(0.5, q - 0.06);
        }
        const n = window.sgQrNfce ? await window.sgQrNfce(r.canvas) : null;
        const cupom = n ? { chave: n.chave, cnpj: n.cnpj, aamm: n.aamm, ...(n.data ? { data: n.data } : {}), confere: n.cnpj === dig(x.cnpj) ? 'cnpj' : n.cnpj.slice(0, 8) === dig(x.cnpj).slice(0, 8) ? 'raiz' : 'nao' } : { confere: 'semqr' };
        d.innerHTML = `<h3>Enviar o cupom</h3><p class="lbdp">${esc(x.fantasia || x.cliente)} · ${esc(x.desc)}</p>
          <img class="lbprev" src="data:image/jpeg;base64,${r.b64}" alt="Foto do cupom">
          <p class="lbdp">${selo(cupom)}${n ? ` Emitente ${esc(fmtCnpj(n.cnpj))}; contrato ${esc(fmtCnpj(x.cnpj))}.` : ' Tire a foto com o QR Code inteiro e nítido, ou envie assim para a Argo conferir pela imagem.'}</p>
          ${cupom.confere === 'nao' ? '<p class="lbdp lberro">O cupom é de outra empresa. Confira se é o cupom certo antes de enviar.</p>' : ''}
          <div class="lbdacts"><button type="button" data-lbd="fechar">Cancelar</button><button type="button" data-lbd="outra">Outra foto</button><button type="button" class="primary" data-lbd="enviar">Enviar cupom</button></div><p class="lbdp" id="lbDlgMsg" role="status"></p>`;
        d.querySelector('[data-lbd="outra"]').onclick = () => { d.close(); escolherFoto(x); };
        d.querySelector('[data-lbd="enviar"]').onclick = async e => {
          e.target.disabled = true; $('lbDlgMsg').textContent = 'Enviando…';
          try {
            if (!demo) await F.setDoc(F.doc(db, 'liberacoes', x.id, 'cupom', 'img'), { b64: r.b64, w: r.w, h: r.h, em: F.serverTimestamp(), por: quemSou() });
            else x._img = r.b64;
            await mudar(x, { st: 'conf', entrega: { em: demo ? new Date() : F.serverTimestamp(), por: quemSou(), cupom } }, 'Cupom enviado.');
            if (!demo && window.shotgunNotificar) window.shotgunNotificar({ titulo: `Cupom para conferir: ${x.fantasia || x.cliente}`, texto: `${x.desc} · ${x.revNome || ''}`, setor: 'fin', aba: 'tabLib' }).catch(() => {});
            d.close();
          } catch (err) { e.target.disabled = false; $('lbDlgMsg').textContent = 'Não foi possível enviar (' + (err.code || err.message) + ').'; }
        };
      } catch (e) { d.innerHTML = `<h3>Foto do cupom</h3><p class="lbdp">Não foi possível abrir a imagem (${esc(e.message)}).</p><div class="lbdacts"><button type="button" data-lbd="fechar">Fechar</button></div>`; }
    };
    inp.click();
  }
  // O mesmo visualizador do TASK (sgVerArquivo), com o contrato lido na hora
  function verContrato(x) {
    window.sgVerArquivo('Contrato' + (x.numero ? ' ' + x.numero : ''), x.fantasia || x.cliente || 'Contrato do cliente', () => lerContrato(x), { direto: true });
  }
  async function lerContrato(x) {
    const ler = id => F.getDoc(F.doc(db, 'propostas', id));
    let s = await ler(x.proposta); if (!s.exists()) throw new Error('a proposta deste contrato foi excluída');
    // contrato importado sem PDF, mas vinculado a uma proposta: vale o PDF anexado nela
    const v = s.data(); if (v.legado && !v.legadoPdf && v.substituidaPor) { const n = await ler(v.substituidaPor); if (n.exists()) s = n; }
    return window.sgContratoBlob({ id: s.id, ...s.data() });
  }
  async function lerCupom(x) {
    if (demo) return x._img || '';
    const s = await F.getDoc(F.doc(db, 'liberacoes', x.id, 'cupom', 'img')); return s.exists() ? s.data().b64 || '' : '';
  }
  async function verCupom(x) {
    const d = dlg(); d.innerHTML = '<h3>Cupom</h3><p class="lbdp">Carregando…</p>'; if (!d.open) d.showModal();
    try {
      const b64 = await lerCupom(x);
      d.innerHTML = `<h3>Cupom · ${esc(x.fantasia || x.cliente)}</h3><p class="lbdp">${selo(x.entrega?.cupom)}</p>${b64 ? `<div class="lbfoto"><button type="button" aria-pressed="false" title="Ampliar ou reduzir"><img src="data:image/jpeg;base64,${b64}" alt="Foto do cupom"></button></div><p class="lbdp">Toque na foto para ampliar.</p>` : '<p class="lbdp">A foto não foi encontrada.</p>'}<div class="lbdacts"><button type="button" data-lbd="fechar">Fechar</button></div>`;
      const z = d.querySelector('.lbfoto button');
      if (z) z.onclick = e => { // amplia mantendo no meio o ponto tocado
        const b = z.parentNode, r = z.firstChild.getBoundingClientRect(), px = e.detail ? (e.clientX - r.left) / r.width : .5, py = e.detail ? (e.clientY - r.top) / r.height : .5;
        const on = z.getAttribute('aria-pressed') !== 'true'; z.setAttribute('aria-pressed', on); b.classList.toggle('zoom', on);
        if (on) { b.scrollLeft = px * z.offsetWidth - b.clientWidth / 2; b.scrollTop = py * z.offsetHeight - b.clientHeight / 2; }
      };
    } catch (e) { d.innerHTML = `<h3>Cupom</h3><p class="lbdp">Não foi possível abrir (${esc(e.code || e.message)}).</p><div class="lbdacts"><button type="button" data-lbd="fechar">Fechar</button></div>`; }
  }
  // A liberação já entrou numa conta fechada? A meta do mês (argoMetas) e o aumento da revenda (argoTrimestres) guardam o resultado
  // e não mudam sozinhos: desfazer deixaria o quadro diferente do que foi pago. Devolve o aviso, ou '' se pode desfazer
  async function mesFechado(x) {
    const m = mesDe(x.conferencia?.em); if (x.carteira || !m || demo) return '';
    const ler = F.getDocFromServer || F.getDoc, [me, au] = await Promise.all([ler(F.doc(db, 'argoMetas', m)), ler(F.doc(db, 'argoTrimestres', `${m}_${x.revenda || '-'}`))]);
    const quais = [me.exists() && me.data().st === 'fechada' ? 'a meta do mês' : '', au.exists() ? 'o aumento mensal da revenda' : ''].filter(Boolean); if (!quais.length) return '';
    return `Este item foi liberado em ${MES[+m.slice(5) - 1]}/${m.slice(0, 4)}, e já entrou em conta fechada: ${quais.join(' e ')}. Para desfazer, reabra primeiro em Repasse. Se o cliente saiu, abra o item e use Cancelar: o desconto entra no mês do cancelamento.`;
  }
  function avisar(tit, txt) {
    const d = dlg(); d.innerHTML = `<h3>${esc(tit)}</h3><p class="lbdp">${esc(txt)}</p><div class="lbdacts"><button type="button" data-lbd="fechar">Fechar</button></div>`; if (!d.open) d.showModal();
  }
  function pedirMotivo(x, a) {
    const d = dlg(), canc = a === 'cancelar', desf = a === 'desfazer';
    d.innerHTML = `<h3>${desf ? 'Desfazer a liberação' : canc ? 'Cancelar a liberação' : 'Devolver para a revenda'}</h3><p class="lbdp">${esc(x.fantasia || x.cliente)} · ${esc(x.desc)}</p>${desf ? `<p class="lbdp">O item volta para ${voltaPara(x) === 'conf' ? 'A conferir' : 'Aguardando entrega'}${x.entrega?.cupom ? ', com o cupom guardado' : ''}, e deixa de contar no repasse e na meta até ser liberado de novo.</p>` : ''}
      <label class="lbdp" for="lbMot">${desf ? 'Motivo' : canc ? 'Motivo do cancelamento' : 'O que a revenda precisa corrigir'}</label><textarea id="lbMot" rows="3"></textarea>
      <div class="lbdacts"><button type="button" data-lbd="fechar">Voltar</button><button type="button" class="${canc ? 'danger' : 'primary'}" data-lbd="ok">${desf ? 'Desfazer liberação' : canc ? 'Cancelar liberação' : 'Devolver'}</button></div><p class="lbdp" id="lbDlgMsg" role="status"></p>`;
    if (!d.open) d.showModal(); setTimeout(() => $('lbMot').focus());
    d.querySelector('[data-lbd="ok"]').onclick = async e => {
      const m = $('lbMot').value.trim(); if (!m) { $('lbDlgMsg').textContent = 'Escreva o motivo.'; return; }
      e.target.disabled = true;
      try {
        if (desf) await mudar(x, { st: voltaPara(x), conferencia: null, ...(x.carteira ? { carteira: false } : {}) }, 'Liberação desfeita: ' + m.slice(0, 300));
        else if (canc) await mudar(x, { st: 'can', cancel: { em: demo ? new Date() : F.serverTimestamp(), por: quemSou(), motivo: m.slice(0, 300) } }, 'Cancelada: ' + m.slice(0, 300));
        else await mudar(x, { st: 'ag' }, 'Devolvida para a revenda: ' + m.slice(0, 300));
        d.close();
      } catch (err) { e.target.disabled = false; $('lbDlgMsg').textContent = 'Não foi possível salvar (' + (err.code || err.message) + ').'; }
    };
  }

  /* ---------- Ligação com a tela ---------- */
  function ligar() {
    const v = $('viewLib'); if (v.dataset.ok) return; v.dataset.ok = '1';
    $('lbRev').addEventListener('change', e => { fRev = e.target.value; fVend = ''; montarFiltros(); desenhar(); });
    $('lbVend').addEventListener('change', e => { fVend = e.target.value; desenhar(); });
    $('lbUf').addEventListener('change', e => { fUf = e.target.value; desenhar(); });
    let tm = null; $('lbBusca').addEventListener('input', e => { clearTimeout(tm); tm = setTimeout(() => { fBusca = e.target.value; desenhar(); }, 200); });
    $('lbCanc').addEventListener('change', e => { verCanc = e.target.checked; desenhar(); });
    $('lbNP').firstChild.addEventListener('change', e => { verNP = e.target.checked; desenhar(); });
    $('lbGerar').addEventListener('click', () => gerar(true));
    $('lbMeta').addEventListener('click', () => window.sgRepasse?.abrirMeta());
    const clique = e => {
      const b = e.target.closest('[data-lb]'), c = e.target.closest('[data-id]');
      if (b) { const id = c ? c.dataset.id : sel; acao(b.dataset.lb, lista.find(x => x.id === id), b); return; }
      if (c) { sel = sel === c.dataset.id ? '' : c.dataset.id; desenhar(); if (sel && matchMedia('(max-width: 720px)').matches) setTimeout(() => $('lbDet').scrollIntoView({ block: 'start', behavior: 'smooth' })); }
    };
    $('lbCols').addEventListener('click', clique); $('lbDet').addEventListener('click', clique);
    $('lbDet').addEventListener('change', async e => {
      if (!e.target.matches('[data-lbcl]')) return; const x = lista.find(l => l.id === sel); if (!x) return;
      const c = e.target.value;
      try { await mudar(x, { classe: c, classeOrigem: 'manual', aConferir: false, pedeCupom: ehSistema(c) }, 'Classificação na meta e no repasse: ' + classeTxt(c) + '.'); }
      catch (err) { msg = 'Não foi possível salvar (' + (err.code || err.message) + ').'; desenhar(); }
    });
    $('lbCols').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.lbcard')) e.target.click(); });
  }
  window.addEventListener('shotgun-crm', e => {
    ({ F, db, perfil } = e.detail || {}); admin = !!e.detail?.admin;
    const ps = Array.isArray(perfil?.papeis) ? perfil.papeis : [perfil?.papel];
    fin = !admin && ps.includes('fin');
    gerente = !argo() && document.body.classList.contains('is-gerente') && !!perfil?.revenda;
    parar(); minis.clear(); lista = []; carregado = carregando = false; fRev = fVend = fUf = fBusca = sel = msg = falha = ''; verCanc = verPre = verNP = false; demo = false; const nc = $('lbNP')?.firstChild; if (nc) nc.checked = false;
    ligar(); ouvirAg(); if (!$('viewLib').hidden) carregar();
  });
  // a Tabela de pontuação chegou ou mudou: refaz o quadro (o que pontua)
  window.addEventListener('sg-pontuacao', () => { if (carregado) desenhar(); });
  window.addEventListener('argo-sair', () => { parar(); if (unsubAg) unsubAg(); unsubAg = null; agAdm = []; F = db = perfil = null; lista = []; carregado = carregando = false; sel = ''; });
  document.addEventListener('click', e => { if (e.target.closest('#tabLib')) setTimeout(() => { ligar(); carregar(); desenhar(); }); });
  window.sgLibDemo = (o = {}) => {
    demo = true; ligar(); perfil = o.perfil || { uid: 'demo', nome: 'Demo', revenda: 'r1' }; admin = !!o.admin; fin = !!o.fin; gerente = !!o.gerente;
    lista = (o.lista || []).map(x => ({ ...x })); carregado = true; sel = o.sel || ''; verCanc = !!o.canc; verPre = !!o.pre; montarFiltros(); desenhar();
  };
})();
