// Clientes Argo: a base de clientes do sistema financeiro da Argo (redes, Central Administrativa de cada rede e postos),
// ligada ao Shotgun pelo CNPJ. Pensada para o Painel Financeiro: receita por rede, carteira por bandeira, Estado e vendedor.
//
// Administração › Clientes Argo (só ADM): o ADM escolhe o .csv exportado do sistema financeiro (separado por ; ou ,),
// vê a prévia (novos, alterados, saíram da base, com erro e sem alteração) e só grava quando tocar em Gravar importação.
// Chave de cada linha: o Código Argo Cliente. Unidade de negócio 100 = Central Administrativa da rede (repete o CNPJ de uma filial);
// as demais unidades (1, 2, 3...) são os postos, na ordem F1, F2, F3... Rede "-" ou vazia = clientes sem rede (avulsos).
//
// Firestore (regras em firestore.rules, bloco "Clientes Argo"):
//   redesArgo/{id}  { nome, semRede, ativa, unidades: [linha], saidas: [linha + saiuEm], cnpjs: [...], qtd: {postos, centrais, cnpjs}, ufs, bandeiras, atualizadoEm, por }
//   argo/indice     { c: { cnpj: 'redeId,unidade,código;...' }, r: { redeId: nome }, totais, em, por, arquivo } (um documento só, lido por todo o app)
//   argoImportacoes/{id}  resumo de cada importação (quem, quando, arquivo, contagens)
// O vínculo não grava nada em propostas nem em leads: window.sgArgo.de(cnpj) diz a rede, se é a Central e a filial, e
// window.sgArgo.tag(cnpj) devolve a etiqueta "Rede X · F3" usada no lead do CRM, em Contratos e no Pré TASK.
// Prévia sem Firebase (capturas e testes): window.sgArgoDemo({ csv, nomeArq, base: { redes, indice }, props, sel, abrirPrevia }).
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dig = v => String(v || '').replace(/\D/g, '');
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const num = n => (Number(n) || 0).toLocaleString('pt-BR');
  const brl0 = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const nr = v => { const n = Number(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };
  const fmtDoc = v => { const d = dig(v); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d.length === 11 ? d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') : (v || ''); };
  const dt = ts => ts && ts.toDate ? ts.toDate() : ts && ts.seconds ? new Date(ts.seconds * 1000) : ts instanceof Date ? ts : typeof ts === 'string' && ts ? new Date(ts) : null;
  const fmtDH = d => d ? d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
  const fmtD = d => d ? d.toLocaleDateString('pt-BR') : '';
  const hojeIso = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const CENTRAL = 100, SEM = 'sem-rede', NOME_SEM = 'Sem rede (clientes avulsos)';
  const titulo = s => String(s || '').toLowerCase().replace(/(^|[\s(/-])([a-zà-ú])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Da|De|Do|Das|Dos|E)\b/g, w => w.toLowerCase()).replace(/\b(Sr|Ltda|Mt|Ms|Rs|Sc|Pr|Sp|Go|Trr|Apc|Agm|Vip)\b/gi, w => w.toUpperCase());
  const rotUn = (u, sem) => +u === CENTRAL ? (sem ? '100' : 'Central') : 'F' + u; // sem rede: a unidade 100 não é Central de rede

  /* ---------- Validação de CNPJ e CPF ---------- */
  function cnpjOk(c) {
    if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
    const dv = (b, w) => { const r = b.split('').reduce((s, x, i) => s + +x * w[i], 0) % 11; return r < 2 ? 0 : 11 - r; };
    const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], w2 = [6, ...w1];
    return +c[12] === dv(c.slice(0, 12), w1) && +c[13] === dv(c.slice(0, 13), w2);
  }
  function cpfOk(c) {
    if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
    const dv = n => { const r = c.slice(0, n).split('').reduce((s, x, i) => s + +x * (n + 1 - i), 0) * 10 % 11; return r === 10 ? 0 : r; };
    return dv(9) === +c[9] && dv(10) === +c[10];
  }

  /* ---------- Leitura do .csv ---------- */
  function decodificar(buf) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, ''); }
    catch (e) { return new TextDecoder('windows-1252').decode(buf); } // exportação do sistema financeiro: ISO-8859-1 / Windows-1252
  }
  function tabela(txt) {
    const l1 = txt.slice(0, (txt.indexOf('\n') + 1 || txt.length + 1) - 1);
    const sep = (l1.match(/;/g) || []).length >= (l1.match(/,/g) || []).length ? ';' : ',';
    const linhas = []; let campo = '', linha = [], aspas = false;
    for (let i = 0; i < txt.length; i++) {
      const c = txt[i];
      if (aspas) { if (c === '"') { if (txt[i + 1] === '"') { campo += '"'; i++; } else aspas = false; } else campo += c; continue; }
      if (c === '"' && campo === '') aspas = true;
      else if (c === sep) { linha.push(campo); campo = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && txt[i + 1] === '\n') i++; linha.push(campo); linhas.push(linha); linha = []; campo = ''; }
      else campo += c;
    }
    if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
    return linhas.filter(l => l.some(x => String(x).trim()));
  }
  // Colunas do arquivo -> campos. O nome da coluna é comparado sem acento e sem maiúscula ("Unidade de Négócio" também vale)
  const COLS = [
    ['rede', /^rede$/], ['unidade', /^unidade/], ['codigo', /^cod.*(argo|cliente)|^codigo$/], ['cnpj', /^(cnpj|cpf|cnpj\/cpf|documento)$/],
    ['razao', /razao/], ['fantasia', /fantasia/], ['fones', /^telefone/], ['vendId', /^id vendedor/], ['vendedor', /^vendedor$/],
    ['cep', /^cep$/], ['logradouro', /^logradouro|^endereco$/], ['numero', /^numero$/], ['complemento', /^complemento/], ['bairro', /^bairro/],
    ['cidade', /^cidade|^municipio/], ['uf', /^(uf|estado)$/], ['ativo', /^ativo/], ['bandeira', /^bandeira/], ['email', /^e-?mails?$/]
  ];
  const OBRIG = { codigo: 'Código Argo Cliente', cnpj: 'CNPJ', rede: 'Rede', unidade: 'Unidade de Negócio' };
  const CAMPOS = ['rede', 'unidade', 'cnpj', 'razao', 'fantasia', 'fones', 'email', 'vendedor', 'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'bandeira', 'ativo'];
  const ROT = { rede: 'Rede', unidade: 'Unidade', cnpj: 'CNPJ', razao: 'Razão social', fantasia: 'Nome fantasia', fones: 'Telefones', email: 'E-mail', vendedor: 'Vendedor', cep: 'CEP', logradouro: 'Logradouro', numero: 'Número', complemento: 'Complemento', bairro: 'Bairro', cidade: 'Cidade', uf: 'UF', bandeira: 'Bandeira', ativo: 'Ativo' };

  const slug = s => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  const semRedeNome = n => !String(n || '').trim() || /^[-–—.\s]*$/.test(n) || /^sem rede/i.test(n);

  // Lê o arquivo e valida cada linha. Devolve { linhas: [ok], erros: [{n, codigo, msg, ...}], avisos: [...], colFalta, total }
  function analisarArquivo(txt) {
    const t = tabela(txt); if (!t.length) return { colFalta: ['todas'], linhas: [], erros: [], avisos: [], total: 0 };
    const cab = t[0].map(h => norm(h).trim()), idx = {};
    COLS.forEach(([k, re]) => { const i = cab.findIndex(h => re.test(h)); if (i >= 0) idx[k] = i; });
    const colFalta = Object.keys(OBRIG).filter(k => idx[k] === undefined).map(k => OBRIG[k]);
    if (colFalta.length) return { colFalta, linhas: [], erros: [], avisos: [], total: t.length - 1 };
    const linhas = [], erros = [], avisos = [], vistos = new Map(), redeIds = new Map();
    t.slice(1).forEach((l, j) => {
      const n = j + 2, v = k => idx[k] === undefined ? '' : String(l[idx[k]] ?? '').replace(/\s+/g, ' ').trim();
      const r = { n, codigo: v('codigo').replace(/^0+(?=\d)/, ''), rede: v('rede'), unidade: v('unidade'), cnpj: dig(v('cnpj')), razao: v('razao'), fantasia: v('fantasia'),
        fones: v('fones').split(/[,;/]/).map(x => x.trim()).filter(Boolean).join(', '), email: v('email').split(/[,;\s]+/).filter(Boolean).join(', '), vendId: v('vendId'), vendedor: v('vendedor'),
        cep: v('cep'), logradouro: v('logradouro'), numero: v('numero'), complemento: v('complemento'), bairro: v('bairro'), cidade: v('cidade'), uf: v('uf').toUpperCase().slice(0, 2),
        bandeira: v('bandeira'), ativo: !/^(n|nao|não|false|0|inativo)$/i.test(norm(v('ativo')) || 'sim') };
      const erro = msg => erros.push({ ...r, msg });
      if (!r.codigo) return erro('Sem Código Argo Cliente');
      if (vistos.has(r.codigo)) return erro(`Código ${r.codigo} repetido no arquivo (já está na linha ${vistos.get(r.codigo)})`);
      vistos.set(r.codigo, n);
      if (!/^\d+$/.test(r.unidade)) return erro(r.unidade ? `Unidade de negócio "${r.unidade}" não é número` : 'Sem unidade de negócio');
      r.unidade = +r.unidade;
      if (r.cnpj.length === 11) { if (!cpfOk(r.cnpj)) return erro('CPF com dígito verificador errado'); avisos.push({ ...r, msg: 'CPF no lugar do CNPJ (cliente pessoa física)' }); }
      else if (r.cnpj.length !== 14) return erro(r.cnpj ? `CNPJ com ${r.cnpj.length} dígitos` : 'Sem CNPJ');
      else if (!cnpjOk(r.cnpj)) return erro('CNPJ com dígito verificador errado');
      r.semRede = semRedeNome(r.rede);
      if (r.semRede) { r.redeId = SEM; r.redeNome = NOME_SEM; }
      else {
        let id = slug(r.rede) || 'rede'; const k = norm(r.rede).replace(/\s+/g, ' ');
        // Dois nomes diferentes que dão o mesmo id (ex.: "REDE AVENIDA (MT)" e "REDE AVENIDA MT"): o segundo ganha um sufixo
        while (redeIds.has(id) && redeIds.get(id) !== k) id = id.replace(/-\d+$/, '') + '-' + ((+(id.match(/-(\d+)$/) || [0, 1])[1]) + 1);
        redeIds.set(id, k); r.redeId = id; r.redeNome = r.rede;
      }
      if (!r.razao && !r.fantasia) avisos.push({ ...r, msg: 'Sem razão social e sem nome fantasia' });
      linhas.push(r);
    });
    // Rede com nome e sem Central, ou com mais de uma Central
    const cen = new Map(); linhas.forEach(r => { if (r.semRede) return; if (!cen.has(r.redeId)) cen.set(r.redeId, []); if (r.unidade === CENTRAL) cen.get(r.redeId).push(r); });
    cen.forEach((cs, id) => { const um = linhas.find(r => r.redeId === id); if (!cs.length) avisos.push({ ...um, msg: `A ${um.redeNome} não tem Central Administrativa (unidade 100)` }); else if (cs.length > 1) avisos.push({ ...cs[1], msg: `A ${um.redeNome} tem ${cs.length} Centrais Administrativas (unidade 100)` }); });
    return { colFalta: [], linhas, erros, avisos, total: t.length - 1 };
  }

  /* ---------- Estado ---------- */
  let F = null, db = null, admin = false, perfil = null;
  let indice = null, indiceP = null;           // argo/indice
  const redesCache = new Map();               // redesArgo/{id}, lidos sob demanda
  let base = null, baseCarregando = false, baseFalha = '';   // { redes: [{id,...}] } para a tela do ADM
  let contratos = null;                       // propostas com contrato aceito (só ADM), para o vínculo
  let prev = null;                            // prévia em andamento: { nomeArq, an, novos, alterados, saiu, iguais, ... }
  let fBusca = '', fUf = '', fCid = '', fBand = '', fVinc = '', sel = '', fPrev = 'novo', limPrev = 100, limRedes = 60, gravando = false, msgTela = '';

  function emitir() { window.dispatchEvent(new CustomEvent('sg-argo-indice')); preencherTags(); }

  /* ---------- Índice: CNPJ -> rede (todo o app) ---------- */
  function decodIndice(d) {
    const c = new Map(); Object.entries((d && d.c) || {}).forEach(([cnpj, s]) => c.set(cnpj, String(s).split(';').filter(Boolean).map(x => { const [redeId, u, codigo] = x.split(','); return { redeId, unidade: +u, codigo }; })));
    return { c, r: (d && d.r) || {}, totais: (d && d.totais) || {}, em: d && d.em, por: (d && d.por) || '', arquivo: (d && d.arquivo) || '' };
  }
  function carregarIndice(forcar) {
    if (!F || !db) return Promise.resolve(null);
    if (indiceP && !forcar) return indiceP;
    indiceP = F.getDoc(F.doc(db, 'argo', 'indice')).then(s => { indice = decodIndice(s.exists() ? s.data() : null); emitir(); return indice; })
      .catch(() => { indice = decodIndice(null); return indice; });
    return indiceP;
  }
  const nomeRede = id => id === SEM ? NOME_SEM : titulo((indice && indice.r[id]) || (base && (base.redes.find(r => r.id === id) || {}).nome) || id);
  // Situação de um CNPJ na base Argo: null (fora da base), undefined (índice ainda não carregado)
  function de(cnpj) {
    const c = dig(cnpj); if (c.length !== 14 && c.length !== 11) return null;
    if (!indice) { carregarIndice(); return undefined; }
    const it = indice.c.get(c); if (!it || !it.length) return null;
    const posto = it.find(x => x.unidade !== CENTRAL), principal = posto || it[0];
    const semRede = principal.redeId === SEM, central = !semRede && it.some(x => x.unidade === CENTRAL && x.redeId === principal.redeId);
    const filiais = it.filter(x => x.unidade !== CENTRAL && x.redeId === principal.redeId).map(x => 'F' + x.unidade);
    const papel = semRede ? 'Sem rede' : [central ? 'Central' : '', ...filiais].filter(Boolean).join(' e ');
    return { cnpj: c, redeId: principal.redeId, rede: nomeRede(principal.redeId), semRede, central, filiais, papel, codigos: it.map(x => x.codigo), itens: it };
  }
  function tagHtml(cnpj, modo) {
    const a = de(cnpj);
    if (a === null) return '';
    const attr = `data-argo-cnpj="${esc(dig(cnpj))}" data-argo-modo="${esc(modo || '')}"`;
    if (a === undefined) return `<span class="argotag vazio" ${attr}></span>`;
    const rede = a.semRede ? 'sem rede' : a.rede, cods = a.codigos.join(', ');
    const tit = `Cliente Argo · ${rede}${a.semRede ? '' : ' · ' + a.papel} · código${a.codigos.length > 1 ? 's' : ''} ${cods}`;
    const selo = '<span class="ata" role="img" aria-label="Aqui tem Argo"></span>';
    // selo sozinho, numa linha própria (cards do CRM, Propostas e TASK)
    if (modo === 'selo') return `<span class="ata linha" ${attr} role="img" aria-label="${esc(tit)}" title="${esc(tit)}"></span>`;
    // faixa no topo da ficha do lead
    if (modo === 'bloco') return `<div class="sgfaixa" ${attr} title="${esc(tit)}">${selo}<span>Cliente Argo · <b>${esc(rede)}</b>${a.semRede ? '' : ' · ' + esc(a.papel)} · cód. ${esc(cods)}<br><small>Já está na base de clientes do sistema financeiro Argo</small></span></div>`;
    // linha embaixo do CNPJ na nova proposta
    if (modo === 'cnpj') return `<span class="sgcnpj" ${attr} title="${esc(tit)}">${selo}<span>Cliente Argo · <b>${esc(rede)}</b>${a.semRede ? '' : ' · ' + esc(a.papel)} (cód. ${esc(cods)})</span></span>`;
    // selo pequeno + rede (Contratos, listas, cabeçalhos)
    return `<span class="ctata" ${attr} title="${esc(tit)}">${selo}<span>${esc(a.semRede ? 'Cliente Argo · sem rede' : `${a.rede} · ${a.papel}`)}</span></span>`;
  }
  function preencherTags() {
    document.querySelectorAll('[data-argo-cnpj]').forEach(el => {
      const h = tagHtml(el.dataset.argoCnpj, el.dataset.argoModo);
      if (!h) { el.remove(); return; }
      const t = document.createElement('div'); t.innerHTML = h; const n = t.firstElementChild;
      if (n && n.outerHTML !== el.outerHTML) el.replaceWith(n);
    });
  }
  async function redeDoc(id) {
    if (!id) return null;
    if (redesCache.has(id)) return redesCache.get(id);
    if (base) { const r = base.redes.find(x => x.id === id); if (r) return r; }
    if (!F || !db) return null;
    const p = F.getDoc(F.doc(db, 'redesArgo', id)).then(s => s.exists() ? { id, ...s.data() } : null).catch(() => null);
    redesCache.set(id, p); const r = await p; redesCache.set(id, r); return r;
  }
  // Nova proposta: linha com o selo embaixo do CNPJ quando o cliente já está na base Argo
  function cnpjNova() {
    const box = document.getElementById('cnpjArgo'), i = document.getElementById('cnpj'); if (!box || !i) return;
    const h = tagHtml(i.value, 'cnpj'); if (box.innerHTML !== h) box.innerHTML = h; box.hidden = !h;
  }
  document.addEventListener('input', e => { if (e.target && e.target.id === 'cnpj') cnpjNova(); });
  document.addEventListener('focusout', e => { if (e.target && e.target.id === 'cnpj') cnpjNova(); });
  window.addEventListener('sg-argo-indice', cnpjNova);
  window.sgArgo = { de, tag: tagHtml, cnpjNova, carregar: carregarIndice, rede: redeDoc, nomeRede, pronto: () => !!indice, temBase: () => !!(indice && indice.c.size) };

  /* ---------- Vínculo com o Shotgun (tela do ADM) ---------- */
  // CNPJs de um contrato: o do cliente e, na Central, os das filiais da proposta
  const cnpjsDoContrato = p => { const s = new Set([dig(p.cnpj)]); const fs = (((p.dados || {}).central || {}).filiais) || []; if (p.tipoCli === 'Central' || (p.dados || {}).tipoCli === 'Central') fs.forEach(f => s.add(dig(f && f.cnpj))); return [...s].filter(c => c.length === 14 || c.length === 11); };
  window.sgArgo.cnpjsDoContrato = cnpjsDoContrato;
  function mapaContratos() {
    const m = new Map();
    (contratos || []).forEach(p => cnpjsDoContrato(p).forEach(c => { if (!m.has(c)) m.set(c, []); m.get(c).push(p); }));
    return m;
  }
  const sitCrm = () => { try { return window.crmSituacoes ? window.crmSituacoes() : new Map(); } catch (e) { return new Map(); } };

  async function carregarContratos() {
    if (!admin || !F || contratos) return;
    try {
      const qs = await F.getDocs(F.query(F.collection(db, 'propostas'), F.where('ctAceitoEm', '>=', new Date(2000, 0, 1))));
      contratos = qs.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => !p.removido && !p.excluida && p.status !== 'substituida');
    } catch (e) { contratos = []; }
    desenhar();
  }
  async function carregarBase(forcar) {
    if (!admin || !F || baseCarregando || (base && !forcar)) return;
    baseCarregando = true; baseFalha = ''; desenhar();
    try {
      const [qs] = await Promise.all([F.getDocs(F.collection(db, 'redesArgo')), carregarIndice(true)]);
      base = { redes: qs.docs.map(d => ({ id: d.id, ...d.data() })) };
      redesCache.clear();
    } catch (e) { baseFalha = e && e.code || 'erro'; }
    baseCarregando = false; desenhar(); carregarContratos();
  }

  /* ---------- Prévia ---------- */
  function linhaBase(r) { const o = {}; ['codigo', 'unidade', 'cnpj', 'razao', 'fantasia', 'fones', 'email', 'vendId', 'vendedor', 'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'bandeira', 'ativo'].forEach(k => { o[k] = r[k] === undefined ? '' : r[k]; }); return o; }
  function montarPrevia(nomeArq, txt) {
    const an = analisarArquivo(txt);
    const atual = new Map(), saidas = new Map();
    ((base && base.redes) || []).forEach(rd => {
      (rd.unidades || []).forEach(u => atual.set(String(u.codigo), { ...u, rede: rd.semRede ? '-' : rd.nome, redeId: rd.id }));
      (rd.saidas || []).forEach(u => saidas.set(String(u.codigo), { ...u, redeId: rd.id }));
    });
    const novos = [], alterados = [], iguais = [], noArq = new Set();
    an.linhas.forEach(r => {
      noArq.add(r.codigo);
      const a = atual.get(r.codigo);
      if (!a) { novos.push({ ...r, voltou: saidas.has(r.codigo) }); return; }
      const mud = [];
      CAMPOS.forEach(k => {
        const de = k === 'rede' ? (semRedeNome(a.rede) ? '-' : a.rede) : a[k], para = k === 'rede' ? (r.semRede ? '-' : r.rede) : r[k];
        if (String(de ?? '') !== String(para ?? '')) mud.push({ k, de: k === 'ativo' ? (de ? 'Sim' : 'Não') : k === 'cnpj' ? fmtDoc(de) : de, para: k === 'ativo' ? (para ? 'Sim' : 'Não') : k === 'cnpj' ? fmtDoc(para) : para });
      });
      (mud.length ? alterados : iguais).push({ ...r, mud });
    });
    const saiu = [...atual.values()].filter(a => !noArq.has(String(a.codigo)) && !an.erros.some(e => e.codigo === String(a.codigo)));
    const redes = new Set(an.linhas.filter(r => !r.semRede).map(r => r.redeId));
    const ativos = an.linhas.filter(r => r.ativo);
    const centrais = ativos.filter(r => r.unidade === CENTRAL).length;
    const cnpjs = new Set(ativos.map(r => r.cnpj));
    prev = { nomeArq, an, novos, alterados, iguais, saiu, primeira: !(base && base.redes.length),
      tot: { redes: redes.size, centrais, postos: ativos.length - centrais, cnpjs: cnpjs.size, semRede: new Set(ativos.filter(r => r.semRede).map(r => r.cnpj)).size, inativos: an.linhas.length - ativos.length } };
    fPrev = an.colFalta.length ? 'erro' : novos.length ? 'novo' : alterados.length ? 'alt' : saiu.length ? 'saiu' : an.erros.length ? 'erro' : 'igual';
    limPrev = 100; msgTela = '';
  }

  async function gravar() {
    if (!prev || gravando || !admin || !F) return;
    gravando = true; msgTela = 'Gravando a importação…'; desenhar();
    try {
      const agora = hojeIso(), quem = (perfil && (perfil.nome || perfil.email)) || '';
      const novasRedes = new Map();
      prev.an.linhas.forEach(r => {
        if (!novasRedes.has(r.redeId)) novasRedes.set(r.redeId, { nome: r.semRede ? NOME_SEM : r.rede, semRede: !!r.semRede, unidades: [], saidas: [] });
        novasRedes.get(r.redeId).unidades.push(linhaBase(r));
      });
      // Quem saiu da base fica guardado na rede onde estava (para o painel mostrar quem deixou a carteira e quando)
      const voltaram = new Set(prev.an.linhas.map(r => r.codigo));
      (base ? base.redes : []).forEach(rd => {
        if (!novasRedes.has(rd.id)) novasRedes.set(rd.id, { nome: rd.nome, semRede: !!rd.semRede, unidades: [], saidas: [] });
        const alvo = novasRedes.get(rd.id);
        (rd.saidas || []).forEach(s => { if (!voltaram.has(String(s.codigo))) alvo.saidas.push(s); });
      });
      prev.saiu.forEach(s => { const alvo = novasRedes.get(s.redeId); if (alvo) alvo.saidas.push({ ...linhaBase(s), saiuEm: agora }); });
      const c = {}, r = {}, docs = [];
      novasRedes.forEach((rd, id) => {
        rd.unidades.sort((a, b) => (a.unidade === CENTRAL ? -1 : 0) - (b.unidade === CENTRAL ? -1 : 0) || a.unidade - b.unidade || String(a.codigo).localeCompare(String(b.codigo)));
        rd.saidas = rd.saidas.sort((a, b) => String(b.saiuEm).localeCompare(String(a.saiuEm))).slice(0, 400);
        const at = rd.unidades.filter(u => u.ativo), cen = at.filter(u => u.unidade === CENTRAL).length;
        at.forEach(u => { c[u.cnpj] = (c[u.cnpj] ? c[u.cnpj] + ';' : '') + [id, u.unidade, u.codigo].join(','); });
        if (at.length) r[id] = rd.nome;
        docs.push([id, { ...rd, ativa: at.length > 0, cnpjs: [...new Set(at.map(u => u.cnpj))], qtd: { postos: at.length - cen, centrais: cen, cnpjs: new Set(at.map(u => u.cnpj)).size },
          ufs: [...new Set(at.map(u => u.uf).filter(Boolean))].sort(), bandeiras: [...new Set(at.map(u => u.bandeira).filter(Boolean))].sort(), atualizadoEm: F.serverTimestamp(), por: quem }]);
      });
      const totais = { ...prev.tot, novos: prev.novos.length, alterados: prev.alterados.length, saiu: prev.saiu.length, erros: prev.an.erros.length };
      for (let i = 0; i < docs.length; i += 80) {
        const lote = F.writeBatch(db);
        docs.slice(i, i + 80).forEach(([id, d]) => lote.set(F.doc(db, 'redesArgo', id), d));
        await lote.commit();
        msgTela = `Gravando a importação… ${Math.min(i + 80, docs.length)} de ${docs.length} redes`; desenhar();
      }
      const lote = F.writeBatch(db);
      lote.set(F.doc(db, 'argo', 'indice'), { c, r, totais, em: F.serverTimestamp(), por: quem, arquivo: prev.nomeArq });
      lote.set(F.doc(F.collection(db, 'argoImportacoes')), { em: F.serverTimestamp(), por: quem, uid: (perfil && perfil.uid) || '', arquivo: prev.nomeArq, linhas: prev.an.total, totais });
      await lote.commit();
      const t = totais; prev = null; gravando = false;
      msgTela = `Importação gravada: ${num(t.novos)} novos, ${num(t.alterados)} alterados, ${num(t.saiu)} saíram da base${t.erros ? `, ${num(t.erros)} linhas com erro ficaram de fora` : ''}.`;
      base = null; indiceP = null; await carregarBase(true);
    } catch (e) {
      gravando = false; msgTela = 'Não foi possível gravar (' + (e.code || e.message) + '). Nada foi perdido: confira a internet e tente de novo.'; desenhar();
    }
  }

  /* ---------- Desenho ---------- */
  const ic = d => `<svg class="finic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const IC = {
    rede: '<rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/>',
    posto: '<path d="M3 22V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v17"/><path d="M2 22h14"/><path d="M15 9h2a2 2 0 0 1 2 2v5a2 2 0 0 0 4 0V8l-3-3"/><path d="M7 7h4"/>',
    cen: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
    ct: '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    imp: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    up: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    busca: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>'
  };
  const tile = (cls, i, rot, val, sub, acao) => `<${acao ? 'button type="button"' : 'div'} class="finkpi ${cls}"${acao ? ` data-ag="${acao}"` : ''}><span class="finkpirot">${ic(IC[i])}${rot}</span><b>${val}</b>${sub ? `<small class="finkpisub">${sub}</small>` : ''}</${acao ? 'button' : 'div'}>`;

  function resumoRede(rd, mc) {
    const at = (rd.unidades || []).filter(u => u.ativo), ps = new Map();
    let comCt = 0;
    at.forEach(u => { const l = mc.get(u.cnpj); if (l && l.length) { comCt += u.unidade === CENTRAL ? 0 : 1; l.forEach(p => ps.set(p.id, p)); } });
    const men = [...ps.values()].reduce((s, p) => s + nr(p.totMen), 0);
    return { comCt, contratos: ps.size, men };
  }

  function desenharKpis(mc) {
    const rs = (base ? base.redes : []).filter(r => r.ativa !== false);
    const nomeadas = rs.filter(r => !r.semRede), semR = rs.find(r => r.semRede);
    const postos = rs.reduce((s, r) => s + ((r.qtd || {}).postos || 0), 0), cen = rs.reduce((s, r) => s + ((r.qtd || {}).centrais || 0), 0);
    const cnpjs = indice ? indice.c.size : 0;
    let comCt = 0, men = 0; const ids = new Set();
    if (contratos) { indice && indice.c.forEach((_, c) => { const l = mc.get(c); if (l && l.length) { comCt++; l.forEach(p => { if (!ids.has(p.id)) { ids.add(p.id); men += nr(p.totMen); } }); } }); }
    const fora = contratos ? contratos.filter(p => !cnpjsDoContrato(p).some(c => indice && indice.c.has(c))).length : 0;
    const um = nomeadas.filter(r => ((r.qtd || {}).postos || 0) <= 1).length;
    const imp = indice && indice.em ? `${fmtDH(dt(indice.em))}${indice.por ? ' · ' + esc(indice.por) : ''}` : '';
    $('agKpis').innerHTML =
      tile('hero', 'ct', 'Receita mensal ligada à base', contratos ? `${brl0(men)}<em>/mês</em>` : '…', contratos ? `${num(ids.size)} contratos do Shotgun em ${num(comCt)} CNPJs da base` : 'lendo os contratos…', 'vcom') +
      tile('', 'rede', 'Redes', num(nomeadas.length), `${num(um)} com 1 posto só${semR ? ` · ${num((semR.qtd || {}).cnpjs || 0)} clientes sem rede` : ''}`, semR ? 'avulsos' : '') +
      tile('', 'posto', 'Postos', num(postos), `${num(cnpjs)} CNPJs na base`) +
      tile('', 'cen', 'Centrais administrativas', num(cen), 'unidade de negócio 100') +
      tile('', 'imp', 'Contratos fora da base', contratos ? num(fora) : '…', imp ? 'última importação ' + imp : 'nenhuma importação ainda', 'fora');
  }

  function desenharPrevia() {
    const box = $('agPrev'); if (!prev) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    const p = prev, an = p.an;
    if (an.colFalta.length) {
      box.innerHTML = `<div class="agprevcab"><div><h3>Prévia da importação</h3><p>${esc(p.nomeArq)}</p></div><button type="button" data-ag="cancelar">Fechar</button></div>
        <p class="agaviso erro">O arquivo não tem ${an.colFalta.length > 1 ? 'as colunas' : 'a coluna'} <b>${esc(an.colFalta.join(', '))}</b>. Exporte do sistema financeiro o relatório de clientes com as colunas Rede, Unidade de Negócio, Código Argo Cliente e CNPJ (separado por ponto e vírgula).</p>`;
      return;
    }
    const ch = [['novo', 'Novos', p.novos.length, 'ok'], ['alt', 'Alterados', p.alterados.length, 'and'], ['saiu', 'Saíram da base', p.saiu.length, 'pre'], ['erro', 'Com erro', an.erros.length, 'sus'], ['aviso', 'Avisos', an.avisos.length, 'leg'], ['igual', 'Sem alteração', p.iguais.length, 'leg']];
    const lista = { novo: p.novos, alt: p.alterados, saiu: p.saiu, erro: an.erros, aviso: an.avisos, igual: p.iguais }[fPrev] || [];
    const mostra = lista.slice(0, limPrev);
    const det = r => fPrev === 'alt' ? r.mud.map(m => `<span class="agmud"><b>${esc(ROT[m.k])}:</b> <s>${esc(m.de || 'vazio')}</s> → ${esc(m.para || 'vazio')}</span>`).join('')
      : fPrev === 'erro' || fPrev === 'aviso' ? `<span class="agmud ${fPrev === 'erro' ? 'erro' : ''}">${esc(r.msg)}${r.n ? ` <small>(linha ${r.n})</small>` : ''}</span>`
      : fPrev === 'novo' && r.voltou ? '<span class="agmud">Voltou para a base</span>' : fPrev === 'saiu' ? '<span class="agmud">Não está no arquivo: fica guardado como "saiu da base"</span>' : '';
    const redeTxt = r => semRedeNome(r.rede) ? 'Sem rede' : titulo(r.rede || r.redeNome);
    const linha = r => `<tr><td class="agcod">${esc(r.codigo)}</td><td>${esc(redeTxt(r))}<small>${esc(rotUn(r.unidade, semRedeNome(r.rede)))}</small></td><td class="agnome"><b>${esc(r.fantasia || r.razao || '(sem nome)')}</b><small>${esc([fmtDoc(r.cnpj), [r.cidade, r.uf].filter(Boolean).join(' - ')].filter(Boolean).join(' · '))}</small></td><td><div class="agdet">${det(r)}</div></td></tr>`;
    const card = r => `<div class="agpc"><div class="l1"><b>${esc(r.fantasia || r.razao || '(sem nome)')}</b><span class="agcod">${esc(r.codigo)}</span></div><small>${esc(redeTxt(r))} · ${esc(rotUn(r.unidade, semRedeNome(r.rede)))} · ${esc(fmtDoc(r.cnpj))}</small>${det(r) ? `<div class="agdet">${det(r)}</div>` : ''}</div>`;
    const grav = an.linhas.length;
    box.innerHTML = `<div class="agprevcab"><div><h3>Prévia da importação</h3><p>${esc(p.nomeArq)} · ${num(an.total)} linhas · nada foi gravado ainda</p></div>
        <div class="agprevbts"><button type="button" data-ag="baixarprev">Baixar prévia</button><button type="button" data-ag="cancelar">Cancelar</button><button type="button" class="primary" data-ag="gravar"${gravando || !grav ? ' disabled' : ''}>Gravar importação</button></div></div>
      <p class="agprevres">Depois de gravar, a base fica com <b>${num(p.tot.redes)}</b> redes, <b>${num(p.tot.centrais)}</b> Centrais administrativas, <b>${num(p.tot.postos)}</b> postos e <b>${num(p.tot.cnpjs)}</b> CNPJs${p.tot.semRede ? ` (${num(p.tot.semRede)} sem rede)` : ''}.${an.erros.length ? (an.erros.length === 1 ? ' A linha com erro fica de fora.' : ` As ${num(an.erros.length)} linhas com erro ficam de fora.`) : ''}${p.primeira ? ' É a primeira importação: todas as linhas entram como novas.' : ''}</p>
      <div class="agchips" role="tablist" aria-label="Tipo de linha">${ch.map(([id, n, q, cls]) => `<button type="button" role="tab" data-prev="${id}" aria-selected="${fPrev === id}" class="${cls}"${q ? '' : ' disabled'}><b>${num(q)}</b> ${n}</button>`).join('')}</div>
      ${lista.length ? `<div class="cttab agtab"><table><thead><tr><th>Código</th><th>Rede</th><th>Cliente</th><th>${fPrev === 'alt' ? 'O que mudou' : fPrev === 'erro' || fPrev === 'aviso' ? 'Motivo' : ''}</th></tr></thead><tbody>${mostra.map(linha).join('')}</tbody></table></div>
        <div class="agcards">${mostra.map(card).join('')}</div>
        <div class="ctrod"><span>Mostrando ${num(mostra.length)} de <b>${num(lista.length)}</b>${lista.length > mostra.length ? ' <button type="button" class="lnk" data-ag="maisprev">Mostrar mais</button>' : ''}</span></div>` : '<p class="finvazio">Nada aqui.</p>'}`;
  }

  // Cidade: a chave junta nome (sem acento nem maiúscula) e UF, para não misturar cidades de mesmo nome em Estados diferentes
  const chaveCid = u => { const c = norm(u.cidade).replace(/\s+/g, ' ').trim(); return c ? c + '|' + (u.uf || '') : ''; };
  const naCidade = u => !!u.ativo && chaveCid(u) === fCid;
  // Postos de uma rede: sem a Central; no "sem rede", a unidade 100 conta quando é a única linha daquele CNPJ
  const postosDe = rd => { const at = (rd.unidades || []).filter(u => u.ativo); return at.filter(u => u.unidade !== CENTRAL || rd.semRede && !at.some(x => x !== u && x.cnpj === u.cnpj)); };
  // Cidades da base (só as do Estado escolhido, se houver): [[chave, nome]]. Grafias diferentes da mesma cidade viram uma só, de preferência a com acento
  function cidadesDaBase() {
    const m = new Map();
    base.redes.forEach(r => (r.unidades || []).forEach(u => {
      if (!u.ativo || fUf && u.uf !== fUf) return;
      const k = chaveCid(u); if (!k) return;
      const n = titulo(u.cidade).trim(), a = m.get(k); if (!a || norm(a) === a.toLowerCase() && norm(n) !== n.toLowerCase()) m.set(k, n);
    }));
    return [...m].map(([k, n]) => { const uf = k.split('|')[1]; return [k, fUf || !uf ? n : `${n} - ${uf}`]; }).sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  }

  function redesFiltradas(mc) {
    const q = norm(fBusca).trim(), qd = dig(fBusca);
    return (base ? base.redes : []).filter(r => r.ativa !== false).map(r => ({ r, s: resumoRede(r, mc) })).filter(({ r, s }) =>
      (!fUf || (r.ufs || []).includes(fUf)) && (!fCid || (r.unidades || []).some(naCidade)) && (!fBand || (r.bandeiras || []).includes(fBand))
      && (!fVinc || (fVinc === 'com' ? s.comCt > 0 : s.comCt === 0))
      && (!q || norm(r.nome).includes(q) || (r.unidades || []).some(u => norm([u.razao, u.fantasia, u.cidade, u.codigo].join(' ')).includes(q)) || (qd.length >= 4 && (r.cnpjs || []).some(c => c.includes(qd)))))
      .sort((a, b) => (b.r.semRede ? 1 : 0) - (a.r.semRede ? 1 : 0) || b.s.men - a.s.men || ((b.r.qtd || {}).postos || 0) - ((a.r.qtd || {}).postos || 0) || a.r.nome.localeCompare(b.r.nome, 'pt-BR'));
  }

  function detalheRede(rd, mc) {
    const s = resumoRede(rd, mc), crm = sitCrm();
    const at = (rd.unidades || []).filter(u => u.ativo), cen = rd.semRede ? null : at.find(u => u.unidade === CENTRAL);
    const postos = postosDe(rd);
    const sitDe = u => {
      const l = mc.get(u.cnpj);
      if (l && l.length) return `<span class="ctpill ok" title="${esc(l.map(p => 'Contrato nº ' + p.numero).join(', '))}"><i></i>Contrato ${esc(l[0].numero || '')}</span>`;
      const c = crm.get(u.cnpj);
      if (c && c.sit === 'lead') return `<span class="ctpill and"><i></i>Lead · ${esc(c.etapa)}</span>`;
      if (c && c.sit === 'perdido') return `<span class="ctpill leg"><i></i>Perdido</span>`;
      return '<span class="agsem">—</span>';
    };
    const end = u => [[u.logradouro, u.numero].filter(Boolean).join(', '), u.bairro, [u.cidade, u.uf].filter(Boolean).join(' - ')].filter(Boolean).join(' · ');
    const cenHtml = cen ? `<div class="ctds"><h4>Central administrativa</h4><dl class="ctgr"><div><dt>Razão social</dt><dd>${esc(cen.razao || '—')}</dd></div><div><dt>CNPJ</dt><dd>${esc(fmtDoc(cen.cnpj))}</dd></div><div><dt>Código Argo</dt><dd>${esc(cen.codigo)}</dd></div><div><dt>Vendedor</dt><dd>${esc(titulo(cen.vendedor) || '—')}</dd></div><div class="full"><dt>Endereço</dt><dd>${esc(end(cen) || '—')}</dd></div>${cen.fones ? `<div class="full"><dt>Telefones</dt><dd>${esc(cen.fones)}</dd></div>` : ''}${cen.email ? `<div class="full"><dt>E-mail</dt><dd>${esc(cen.email)}</dd></div>` : ''}</dl></div>` : rd.semRede ? '' : '<div class="ctds"><p class="agaviso">Esta rede não tem Central Administrativa (unidade 100) no arquivo.</p></div>';
    const tab = l => `<div class="agpostos">${l.map(u => `<div class="agpo"><span class="agun">${esc(rotUn(u.unidade, rd.semRede))}</span><span class="agpon"><b>${esc(u.fantasia || u.razao || '(sem nome)')}</b><small>${esc([fmtDoc(u.cnpj), [u.cidade, u.uf].filter(Boolean).join(' - '), u.bandeira && !/nao definido/.test(norm(u.bandeira)) ? titulo(u.bandeira) : ''].filter(Boolean).join(' · '))}</small><small>Cód. ${esc(u.codigo)}${u.vendedor ? ' · ' + esc(titulo(u.vendedor)) : ''}</small></span>${sitDe(u)}</div>`).join('')}</div>`;
    // Com o filtro de cidade, os postos da cidade vêm primeiro e os demais ficam abaixo
    const daCid = fCid ? postos.filter(naCidade) : [], outros = postos.filter(u => !daCid.includes(u));
    const postosHtml = daCid.length ? `<div class="ctds"><h4>Postos em ${esc(titulo(daCid[0].cidade))} (${num(daCid.length)})</h4>${tab(daCid)}</div>${outros.length ? `<div class="ctds"><h4>Outros postos (${num(outros.length)})</h4>${tab(outros)}</div>` : ''}` : `<div class="ctds"><h4>Postos</h4>${tab(postos)}</div>`;
    const sai = (rd.saidas || []).length ? `<div class="ctds"><h4>Saíram da base</h4>${rd.saidas.slice(0, 20).map(u => `<div class="agsai"><span>${esc(rotUn(u.unidade, rd.semRede))} · ${esc(u.fantasia || u.razao || '')}<small>${esc(fmtDoc(u.cnpj))} · cód. ${esc(u.codigo)}</small></span><small>${esc(fmtD(u.saiuEm ? new Date(u.saiuEm + 'T12:00') : null))}</small></div>`).join('')}</div>` : '';
    const ini = rd.semRede ? '—' : String(rd.nome || '?').replace(/^rede\s+/i, '').trim().slice(0, 2).toUpperCase();
    return `<div class="ctdh"><div class="av" aria-hidden="true">${esc(ini)}</div><div class="ctdhn"><h3>${esc(rd.semRede ? NOME_SEM : titulo(rd.nome))}</h3><p>${esc([`${num(postos.length)} posto${postos.length === 1 ? '' : 's'}`, (rd.ufs || []).join(', ')].filter(Boolean).join(' · '))}</p></div><button type="button" class="x" data-ag="fechar" aria-label="Fechar">✕</button></div>
      <div class="ctds"><h4>No Shotgun</h4><div class="agmini"><div><b>${contratos ? num(s.contratos) : '…'}</b><small>contratos</small></div><div><b>${contratos ? brl0(s.men) : '…'}</b><small>por mês</small></div><div><b>${num(s.comCt)}/${num(postos.length)}</b><small>postos com contrato</small></div></div>
        ${s.contratos ? '<div class="ctacts"><button type="button" data-ag="vercontratos">Ver contratos da rede</button></div>' : ''}</div>
      ${cenHtml}${postosHtml}${sai}`;
  }

  function desenharBase(mc) {
    const box = $('agLista'), det = $('agDet');
    if (baseFalha) { box.innerHTML = `<p class="finvazio">Não foi possível ler a base (${esc(baseFalha)}).</p>`; det.hidden = true; return; }
    if (!base) { box.innerHTML = '<p class="finvazio">Carregando a base de clientes Argo…</p>'; det.hidden = true; return; }
    if (!base.redes.length) { box.innerHTML = `<div class="agvazio">${ic(IC.up)}<b>A base ainda está vazia</b><p>Toque em <b>Importar arquivo</b> e escolha o .csv de clientes exportado do sistema financeiro da Argo. Antes de gravar, aparece a prévia com o que vai entrar.</p></div>`; det.hidden = true; $('agBar').hidden = true; return; }
    $('agBar').hidden = false;
    const ufs = [...new Set(base.redes.flatMap(r => r.ufs || []))].sort(), bands = [...new Set(base.redes.flatMap(r => r.bandeiras || []))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const opc = (id, todos, l, v) => { const s = $(id); const h = `<option value="">${todos}</option>` + l.map(x => `<option value="${esc(x)}">${esc(titulo(x))}</option>`).join(''); if (s.dataset.h !== h) { s.innerHTML = h; s.dataset.h = h; } s.value = l.includes(v) ? v : ''; };
    opc('agUf', 'Todos os Estados', ufs, fUf); opc('agBand', 'Todas as bandeiras', bands, fBand); $('agVinc').value = fVinc;
    const cids = cidadesDaBase(); if (!cids.some(([k]) => k === fCid)) fCid = ''; // trocou de Estado ou a cidade saiu da base
    const sc = $('agCid'), hc = '<option value="">Todas as cidades</option>' + cids.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join(''); if (sc.dataset.h !== hc) { sc.innerHTML = hc; sc.dataset.h = hc; } sc.value = fCid;
    const nPostos = r => fCid ? postosDe(r).filter(naCidade).length : (r.qtd || {}).postos || 0;
    const l = redesFiltradas(mc), mostra = l.slice(0, limRedes), totP = l.reduce((s, x) => s + nPostos(x.r), 0);
    const linha = ({ r, s }) => { const cen = (r.unidades || []).find(u => u.ativo && u.unidade === CENTRAL); return `<tr data-rede="${esc(r.id)}" tabindex="0"${r.id === sel ? ' class="sel"' : ''}>
      <td class="agnome"><b>${esc(r.semRede ? NOME_SEM : titulo(r.nome))}</b><small>${esc(r.semRede ? 'clientes avulsos' : cen ? `Central: ${cen.cidade ? titulo(cen.cidade) + ' - ' + cen.uf : fmtDoc(cen.cnpj)} · cód. ${cen.codigo}` : 'sem Central')}</small></td>
      <td class="r"><b class="agn">${num(nPostos(r))}</b>${fCid ? '<small>na cidade</small>' : ''}</td><td>${esc((r.ufs || []).join(', '))}</td>
      <td class="agband">${esc((r.bandeiras || []).filter(b => !/nao definido/.test(norm(b))).map(titulo).slice(0, 3).join(', ') || '—')}</td>
      <td class="r">${contratos ? (s.contratos ? `<b class="agn">${brl0(s.men)}</b><small>${num(s.comCt)} de ${num((r.qtd || {}).postos || 0)} com contrato</small>` : '<small>sem contrato</small>') : '<small>…</small>'}</td></tr>`; };
    const card = ({ r, s }) => `<button type="button" class="ctc${r.id === sel ? ' sel' : ''}" data-rede="${esc(r.id)}"><span class="l1"><span><b>${esc(r.semRede ? NOME_SEM : titulo(r.nome))}</b><small>${num(nPostos(r))} ${nPostos(r) === 1 ? 'posto' : 'postos'}${fCid ? ' na cidade' : ''} · ${esc((r.ufs || []).join(', '))}</small></span>${s.contratos ? `<span class="ctval">${brl0(s.men)}<small>/mês</small></span>` : ''}</span></button>`;
    box.innerHTML = !l.length ? '<p class="finvazio">Nenhuma rede com estes filtros.</p>'
      : `<div class="cttab"><table><thead><tr><th>Rede</th><th class="r">Postos</th><th>Estados</th><th>Bandeiras</th><th class="r">No Shotgun</th></tr></thead><tbody>${mostra.map(linha).join('')}</tbody></table></div>
        <div class="ctcards">${mostra.map(card).join('')}</div>
        <div class="ctrod"><span>Mostrando ${num(mostra.length)} de <b>${num(l.length)}</b> redes${l.length > mostra.length ? ' <button type="button" class="lnk" data-ag="maisredes">Mostrar mais</button>' : ''}</span><span>${num(totP)} ${totP === 1 ? 'posto' : 'postos'} ${fCid ? 'na cidade' : 'na lista'}</span></div>`;
    const rd = sel && base.redes.find(r => r.id === sel);
    if (rd) { det.innerHTML = detalheRede(rd, mc); det.hidden = false; } else { sel = ''; det.hidden = true; det.innerHTML = ''; }
    $('agLay').classList.toggle('com', !!rd); $('viewArgo').classList.toggle('agdetaberto', !!rd);
  }

  function desenhar() {
    const v = $('viewArgo'); if (!v || v.hidden) return;
    const mc = mapaContratos();
    $('agSub').textContent = indice && indice.em ? `Base do sistema financeiro da Argo · importada em ${fmtDH(dt(indice.em))}${indice.arquivo ? ' (' + indice.arquivo + ')' : ''}` : 'Base do sistema financeiro da Argo: redes, Centrais administrativas e postos';
    const m = $('agMsg'); m.textContent = msgTela; m.hidden = !msgTela;
    if (base && base.redes.length) desenharKpis(mc); else $('agKpis').innerHTML = '';
    desenharPrevia();
    $('agBaseBox').hidden = !!prev;
    if (!prev) desenharBase(mc);
  }

  /* ---------- Exportar ---------- */
  async function planilha() { return window.Planilha || new Promise((ok, err) => { const s = document.createElement('script'); s.src = 'lib/planilha.js'; s.onload = () => ok(window.Planilha); s.onerror = err; document.head.appendChild(s); }); }
  function baixar(nome, abas) { return planilha().then(P => { const a = document.createElement('a'); a.href = URL.createObjectURL(P.gerar(abas)); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }).catch(() => { msgTela = 'Não foi possível gerar a planilha.'; desenhar(); }); }
  const COLS_X = [{ titulo: 'Rede', largura: 30 }, { titulo: 'Unidade', largura: 10 }, { titulo: 'Código Argo', largura: 12 }, { titulo: 'CNPJ', largura: 20 }, { titulo: 'Razão social', largura: 44 }, { titulo: 'Nome fantasia', largura: 32 }, { titulo: 'Cidade', largura: 22 }, { titulo: 'UF', largura: 6 }, { titulo: 'Bandeira', largura: 16 }, { titulo: 'Vendedor', largura: 28 }];
  const linhaX = (rede, u, semRede) => [rede, rotUn(u.unidade, semRede), u.codigo, fmtDoc(u.cnpj), u.razao, u.fantasia, u.cidade, u.uf, u.bandeira, u.vendedor];
  function exportarBase() {
    if (!base || !base.redes.length) return;
    const mc = mapaContratos(), linhas = [];
    base.redes.filter(r => r.ativa !== false).sort((a, b) => (a.semRede ? 1 : 0) - (b.semRede ? 1 : 0) || a.nome.localeCompare(b.nome, 'pt-BR')).forEach(r => (r.unidades || []).filter(u => u.ativo).forEach(u => { const l = mc.get(u.cnpj) || []; linhas.push([...linhaX(r.semRede ? 'Sem rede' : r.nome, u, r.semRede), l.map(p => p.numero).join(', '), l.length ? [...new Set(l)].reduce((s, p) => s + nr(p.totMen), 0) : '']); }));
    const fora = (contratos || []).filter(p => !cnpjsDoContrato(p).some(c => indice && indice.c.has(c)));
    baixar(`Clientes Argo ${hojeIso()}.xlsx`, [{ nome: 'Clientes Argo', colunas: [...COLS_X, { titulo: 'Contratos no Shotgun', largura: 20 }, { titulo: 'Mensal (R$)', largura: 14 }], linhas },
      { nome: 'Contratos fora da base', colunas: [{ titulo: 'Contrato', largura: 14 }, { titulo: 'Cliente', largura: 40 }, { titulo: 'CNPJ', largura: 20 }, { titulo: 'Cidade', largura: 26 }, { titulo: 'Vendedor', largura: 24 }, { titulo: 'Mensal (R$)', largura: 14 }], linhas: fora.map(p => [p.numero || '', p.cliente || '', fmtDoc(p.cnpj), p.cidade || '', p.vendedor || '', nr(p.totMen)]) }]);
  }
  function exportarPrevia() {
    if (!prev) return;
    const r = (x, tipo, det) => [tipo, ...linhaX(semRedeNome(x.rede) ? 'Sem rede' : (x.rede || x.redeNome), x, semRedeNome(x.rede)), det];
    const linhas = [...prev.novos.map(x => r(x, 'Novo', x.voltou ? 'Voltou para a base' : '')), ...prev.alterados.map(x => r(x, 'Alterado', x.mud.map(m => `${ROT[m.k]}: ${m.de || 'vazio'} → ${m.para || 'vazio'}`).join(' | '))),
      ...prev.saiu.map(x => r(x, 'Saiu da base', '')), ...prev.an.erros.map(x => r(x, 'Erro', `${x.msg} (linha ${x.n})`)), ...prev.an.avisos.map(x => r(x, 'Aviso', x.msg))];
    baixar(`Prévia importação Clientes Argo ${hojeIso()}.xlsx`, [{ nome: 'Prévia', colunas: [{ titulo: 'Situação', largura: 14 }, ...COLS_X, { titulo: 'Detalhe', largura: 60 }], linhas }]);
  }

  /* ---------- Tela ---------- */
  const CSS = `
#viewArgo{display:grid;gap:16px}#viewArgo[hidden]{display:none}
#viewArgo .agkpis{grid-template-columns:1.4fr repeat(4,1fr)}
#viewArgo .finkpi b em{font-style:normal;font-size:.55em;font-weight:600;color:var(--muted);margin-left:2px}
#viewArgo button.finkpi{font:inherit;color:inherit;text-align:left;cursor:pointer}
#viewArgo button.finkpi:hover{border-color:var(--accent)}
.agimp{display:inline-flex;align-items:center;gap:8px}
.agimp svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
.agmsg{margin:0;padding:10px 14px;border-radius:var(--raio);background:var(--accent-soft);color:var(--accent-text);font-size:13px;font-weight:600}
.agmsg[hidden]{display:none}
#agPrev{background:var(--surface);border:1px solid var(--line);border-radius:var(--raio-lg);padding:16px;display:grid;gap:12px}
#agPrev[hidden]{display:none}
.agprevcab{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
.agprevcab h3{margin:0;font-size:17px;font-weight:600}.agprevcab p{margin:2px 0 0;color:var(--muted);font-size:13px}
.agprevbts{display:flex;gap:8px;flex-wrap:wrap}
.agprevres{margin:0;font-size:13.5px;line-height:1.5}.agprevres b{font-variant-numeric:tabular-nums}
.agchips{display:flex;gap:8px;flex-wrap:wrap}
.agchips button{font:inherit;font-size:13px;font-weight:600;padding:7px 12px;border-radius:999px;border:1px solid var(--line);background:var(--surface-2);color:var(--fg);cursor:pointer;min-height:36px}
.agchips button b{font-variant-numeric:tabular-nums;margin-right:2px}
.agchips button[aria-selected=true]{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}
.agchips button:disabled{opacity:.45;cursor:default}
.agchips button.sus:not([aria-selected=true]):not(:disabled) b{color:var(--danger)}
.agchips button.ok:not([aria-selected=true]):not(:disabled) b{color:var(--ok-text)}
.agtab td small,.aglay .cttab td small{display:block;color:var(--muted);font-size:12px;margin-top:2px}
.agcod{font-variant-numeric:tabular-nums;font-weight:600;color:var(--muted);white-space:nowrap}
.agnome b{font-weight:600}
.agdet{display:flex;flex-direction:column;gap:3px}
.agmud{font-size:12.5px}.agmud s{color:var(--muted)}.agmud.erro{color:var(--danger);font-weight:600}
.agaviso{margin:0;padding:10px 12px;border-radius:var(--raio);background:var(--warn-soft);color:var(--warn-text);font-size:13px}
.agaviso.erro{background:color-mix(in srgb,var(--danger) 12%,transparent);color:var(--danger)}
.agcards,.agcards[hidden]{display:none}
.agbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.agbar select{min-height:38px;width:auto;max-width:220px}
.agbar[hidden]{display:none}
#agBaseBox{display:grid;gap:12px}#agBaseBox[hidden]{display:none}
.aglay{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start}
.aglay.com{grid-template-columns:minmax(0,1fr) 420px}
.aglay.com .cttab th:nth-child(3),.aglay.com .cttab td:nth-child(3),.aglay.com .cttab th:nth-child(4),.aglay.com .cttab td:nth-child(4){display:none}
.aglay .cttab tbody tr{cursor:pointer}
.aglay .cttab tbody tr:hover{background:var(--surface-2)}
.aglay .cttab tbody tr.sel{background:var(--accent-soft)}
.aglay .cttab tbody tr.sel td:first-child{box-shadow:inset 3px 0 0 var(--accent)}
.agn{font-variant-numeric:tabular-nums;font-weight:700}
.agband{color:var(--muted);font-size:12.5px}
.agmini{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.agmini div{background:var(--surface-2);border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:2px}
.agmini b{font-size:16px;font-variant-numeric:tabular-nums}.agmini small{color:var(--muted);font-size:11.5px}
#agDet .ctacts{margin-top:10px;display:flex;gap:8px;flex-wrap:wrap}
#agDet .ctgr{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin:0}
#agDet .ctgr .full{grid-column:1/-1}
#agDet .ctgr dt{font-size:11.5px;color:var(--muted)}#agDet .ctgr dd{margin:2px 0 0;font-size:13px;word-break:break-word}
#agDet .x{margin-left:auto;background:none;border:0;color:var(--muted);font-size:16px;cursor:pointer;min-width:36px;min-height:36px}
.agpostos{display:flex;flex-direction:column}
.agpo{display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid var(--line)}
.agpo:last-child{border-bottom:0}
.agun{font-weight:700;font-size:12px;color:var(--accent-text);background:var(--accent-soft);border-radius:8px;text-align:center;padding:5px 0;font-variant-numeric:tabular-nums}
.agpon{min-width:0;display:flex;flex-direction:column;gap:1px}.agpon b{font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.agpon small{color:var(--muted);font-size:11.5px}
.agsem{color:var(--muted)}
.agsai{display:flex;justify-content:space-between;gap:8px;padding:6px 0;font-size:13px;border-bottom:1px solid var(--line)}.agsai small{display:block;color:var(--muted);font-size:11.5px}
.agvazio{background:var(--surface);border:1px dashed var(--line);border-radius:var(--raio-lg);padding:32px 20px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:6px}
.agvazio .finic{width:32px;height:32px;color:var(--accent-text)}.agvazio p{margin:0;color:var(--muted);max-width:460px;font-size:13.5px}
.argotag.vazio{display:none}
.ata{display:inline-block;flex:none;background:url(icons/aqui-tem-argo.png) center/contain no-repeat;aspect-ratio:360/197;height:26px;vertical-align:middle}
.ata.linha{display:block;height:26px;width:48px;align-self:flex-start;margin:4px 0 1px}
.sgfaixa{display:flex;align-items:center;gap:12px;background:var(--accent-soft);border-radius:10px;padding:8px 12px;margin:0 0 10px;font-size:13px;line-height:1.4;color:var(--fg)}
.sgfaixa .ata{height:52px}.sgfaixa b{color:var(--accent-text)}.sgfaixa small{color:var(--muted);font-size:11.5px}
.sgcnpj{display:flex;align-items:center;gap:10px;margin-top:6px;font-size:12.5px;padding:6px 10px;border-radius:8px;background:var(--accent-soft);color:var(--fg);font-weight:400}
.sgcnpj .ata{height:34px}.sgcnpj b{color:var(--accent-text)}
.ctata{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--accent-text);max-width:100%;vertical-align:middle}
.ctata>span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.ctargo{display:block;margin-top:4px}.ptargo .ctata{font-size:13px}.ptargo .ata{height:32px}
.ctredebox .agpostos{max-height:260px;overflow:auto}
.ctredebox p{margin:0 0 8px;font-size:13px}
@media (max-width:1180px){#viewArgo .agkpis{grid-template-columns:repeat(3,1fr)}#viewArgo .agkpis .hero{grid-column:1/-1}.aglay.com{grid-template-columns:minmax(0,1fr) 360px}.aglay.com .cttab th:nth-child(2),.aglay.com .cttab td:nth-child(2){display:none}}
@media (max-width:640px){
 #viewArgo .agkpis{grid-template-columns:1fr 1fr}#viewArgo .agkpis .hero{grid-column:1/-1}
 #viewArgo .finkpi>b{font-size:22px}
 .agtab,.aglay .cttab{display:none}.agcards{display:flex;flex-direction:column;gap:8px}
 .agpc{background:var(--surface-2);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:3px}.agpc .l1{display:flex;justify-content:space-between;gap:8px}.agpc small{color:var(--muted);font-size:12px}
 .aglay .ctcards{display:flex;flex-direction:column;gap:8px}
 .aglay.com{grid-template-columns:1fr}.aglay.com #agLista{display:none}
 .agdetaberto>.agkpis,.agdetaberto #agBar,.agdetaberto .finfil{display:none}
 .agbar select{flex:1 1 40%;max-width:none}
 .agprevbts{width:100%}.agprevbts button{flex:1}
 #agDet{position:static;max-height:none}
}`;
  function montarTela() {
    const m = $('viewArgo'); if (!m) return false; if (m.dataset.ok) return true; m.dataset.ok = '1';
    const st = document.createElement('style'); st.id = 'agCss'; st.textContent = CSS; document.head.appendChild(st);
    m.innerHTML = `<div class="finhead"><div><h2>Clientes Argo</h2><p id="agSub"></p></div>
        <div class="finfil"><button type="button" class="primary agimp" id="agImp">${ic(IC.up).replace('finic', '')}Importar arquivo (.csv)</button><input type="file" id="agArq" accept=".csv,text/csv,text/plain" hidden><button type="button" id="agExp">Exportar Excel</button></div></div>
      <p class="agmsg" id="agMsg" role="status" aria-live="polite" hidden></p>
      <div id="agKpis" class="finkpis agkpis"></div>
      <section id="agPrev" aria-label="Prévia da importação" hidden></section>
      <div id="agBaseBox">
        <div class="agbar" id="agBar" hidden>
          <label class="ctbusca">${ic(IC.busca).replace('finic', '')}<input type="search" id="agBusca" placeholder="Buscar rede, posto, cidade, CNPJ ou código Argo" aria-label="Buscar na base Argo"></label>
          <select id="agUf" aria-label="Estado"></select><select id="agCid" aria-label="Cidade"></select><select id="agBand" aria-label="Bandeira"></select>
          <select id="agVinc" aria-label="Vínculo com o Shotgun"><option value="">Shotgun: todas</option><option value="com">Com contrato no Shotgun</option><option value="sem">Sem contrato no Shotgun</option></select>
        </div>
        <div class="aglay" id="agLay"><div id="agLista"></div><aside class="ctdet" id="agDet" aria-label="Detalhes da rede" hidden></aside></div>
      </div>`;
    ligar();
    return true;
  }
  function ligar() {
    const v = $('viewArgo');
    $('agArq').addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      if (f.size > 20e6) { msgTela = 'Arquivo grande demais (máximo 20 MB).'; desenhar(); return; }
      msgTela = 'Lendo o arquivo…'; desenhar();
      try { if (!base && admin) await carregarBase(); const txt = decodificar(await f.arrayBuffer()); montarPrevia(f.name, txt); sel = ''; }
      catch (err) { msgTela = 'Não foi possível ler o arquivo (' + (err.message || err) + ').'; }
      desenhar(); v.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    $('agImp').addEventListener('click', () => $('agArq').click());
    $('agExp').addEventListener('click', () => prev ? exportarPrevia() : exportarBase());
    let tm = null; $('agBusca').addEventListener('input', e => { clearTimeout(tm); tm = setTimeout(() => { fBusca = e.target.value; limRedes = 60; desenhar(); }, 200); });
    $('agUf').addEventListener('change', e => { fUf = e.target.value; limRedes = 60; desenhar(); });
    $('agCid').addEventListener('change', e => { fCid = e.target.value; limRedes = 60; desenhar(); });
    $('agBand').addEventListener('change', e => { fBand = e.target.value; limRedes = 60; desenhar(); });
    $('agVinc').addEventListener('change', e => { fVinc = e.target.value; limRedes = 60; desenhar(); });
    v.addEventListener('click', e => {
      const ch = e.target.closest('[data-prev]'); if (ch) { fPrev = ch.dataset.prev; limPrev = 100; desenhar(); return; }
      const b = e.target.closest('[data-ag]');
      if (b) {
        const a = b.dataset.ag;
        if (a === 'cancelar') { prev = null; msgTela = ''; desenhar(); }
        else if (a === 'gravar') gravar();
        else if (a === 'baixarprev') exportarPrevia();
        else if (a === 'maisprev') { limPrev += 200; desenhar(); }
        else if (a === 'maisredes') { limRedes += 60; desenhar(); }
        else if (a === 'fechar') { sel = ''; desenhar(); }
        else if (a === 'vcom') { fVinc = fVinc === 'com' ? '' : 'com'; desenhar(); }
        else if (a === 'fora') exportarBase();
        else if (a === 'avulsos') { sel = sel === SEM ? '' : SEM; desenhar(); }
        else if (a === 'vercontratos' && sel) { const id = sel; $('tabCt') && $('tabCt').click(); setTimeout(() => window.sgCtFiltrarRede && window.sgCtFiltrarRede(id), 60); }
        return;
      }
      const r = e.target.closest('[data-rede]');
      if (r) { sel = sel === r.dataset.rede ? '' : r.dataset.rede; desenhar(); if (sel && matchMedia('(max-width: 640px)').matches) setTimeout(() => $('agDet').scrollIntoView({ block: 'start', behavior: 'smooth' }), 0); }
    });
    $('agLista').addEventListener('keydown', e => { if (e.key === 'Enter') { const r = e.target.closest('tr[data-rede]'); if (r) r.click(); } });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && sel && !v.hidden && !document.querySelector('dialog[open]')) { sel = ''; desenhar(); } });
  }

  // Administração › Clientes Argo: a aba e a tela estão no index.html e a troca de abas é a do app (auth.js); aqui só lê ao abrir
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#tabArgo')) setTimeout(() => { montarTela(); carregarBase(); desenhar(); }); });

  function iniciar(det) {
    ({ F, db } = det || {}); perfil = (det && det.perfil) || perfil; admin = !!(det && det.admin);
    indice = null; indiceP = null; base = null; contratos = null; prev = null; redesCache.clear();
    carregarIndice();
    if (!$('viewArgo')?.hidden) { carregarBase(); desenhar(); }
  }
  window.addEventListener('shotgun-crm', e => iniciar(e.detail));
  window.addEventListener('argo-perfil', e => { if (!F) iniciar(e.detail); });
  window.addEventListener('argo-sair', () => { F = db = perfil = null; admin = false; indice = null; indiceP = null; base = null; contratos = null; prev = null; sel = ''; redesCache.clear(); });
  const pronto = () => { montarTela(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pronto); else pronto();

  // Prévia sem Firebase (capturas e testes)
  window.sgArgoDemo = o => {
    pronto(); admin = true; F = null; perfil = { nome: 'Demo' };
    base = o.base ? { redes: o.base.redes || [] } : { redes: [] };
    indice = decodIndice(o.base && o.base.indice); indiceP = Promise.resolve(indice);
    contratos = o.props || [];
    sel = o.sel || ''; prev = null; msgTela = o.msg || '';
    if (o.csv) montarPrevia(o.nomeArq || 'clientes.csv', o.csv);
    if (o.fPrev) fPrev = o.fPrev;
    if (o.abrir !== false) { document.querySelectorAll('main').forEach(m => { m.hidden = m.id !== 'viewArgo'; }); $('viewArgo').hidden = false; }
    emitir(); desenhar();
  };
  // Monta a base (redes e índice) a partir do .csv, como a gravação faria (usado pela prévia e pelos testes)
  window.sgArgoBaseDoCsv = txt => {
    const an = analisarArquivo(txt), redes = new Map(), c = {}, r = {};
    an.linhas.forEach(x => { if (!redes.has(x.redeId)) redes.set(x.redeId, { id: x.redeId, nome: x.semRede ? NOME_SEM : x.rede, semRede: !!x.semRede, unidades: [], saidas: [] }); redes.get(x.redeId).unidades.push(linhaBase(x)); });
    redes.forEach((rd, id) => {
      rd.unidades.sort((a, b) => (a.unidade === CENTRAL ? -1 : 0) - (b.unidade === CENTRAL ? -1 : 0) || a.unidade - b.unidade);
      const at = rd.unidades.filter(u => u.ativo), cen = at.filter(u => u.unidade === CENTRAL).length;
      at.forEach(u => { c[u.cnpj] = (c[u.cnpj] ? c[u.cnpj] + ';' : '') + [id, u.unidade, u.codigo].join(','); }); r[id] = rd.nome;
      Object.assign(rd, { ativa: at.length > 0, cnpjs: [...new Set(at.map(u => u.cnpj))], qtd: { postos: at.length - cen, centrais: cen, cnpjs: new Set(at.map(u => u.cnpj)).size }, ufs: [...new Set(at.map(u => u.uf).filter(Boolean))].sort(), bandeiras: [...new Set(at.map(u => u.bandeira).filter(Boolean))].sort() });
    });
    return { redes: [...redes.values()], indice: { c, r, em: new Date().toISOString(), por: 'Demo', arquivo: 'todos.csv' }, analise: { erros: an.erros.length, avisos: an.avisos.length, linhas: an.linhas.length } };
  };
})();
