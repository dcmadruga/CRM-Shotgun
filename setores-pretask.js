// Ligação entre os campos do Pré TASK e os setores (módulos) do TASK — Etapa 1 do fluxo "um dado só".
// Cada campo dos Parâmetros Pré TASK guarda:
//   setores: [mid, ...]  módulos do TASK que recebem o dado (ids de Parâmetros Módulos TASK)
//   altera:  mid | 'adm' quem altera o dado depois que o Pré TASK é lançado no TASK ('adm' = só o Administrador)
//   setoresAuto: true    a ligação foi sugerida pelo app e o ADM ainda não conferiu (some ao publicar)
// As próximas etapas (ficha do cliente no card, setor altera, campos que travam) leem daqui.
(function () {
  const nz = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(d[aeo]s?|para|pelo|pela|com|em|no|na|e|o|a)\b/g, ' ').replace(/\s+/g, ' ').trim();
  // Módulos principais (sem "pai"), na ordem dos Parâmetros Módulos TASK
  const topos = mods => ((mods && mods.secoes) || []).filter(m => !m.pai && String(m.titulo || '').trim());
  // Palavras que apontam para um setor, quando o nome do bloco do Pré TASK não é igual ao do módulo
  const PISTAS = [
    [/\b(tef|pix|pdv|adquirente|cartoes frota|frota|maquininha)\b/, /\b(tef|pix)\b/],
    [/\b(integra\w*|bandeir\w*|app|apps|aplicativ\w*|fidelidade|franquia|franqueada)\b/, /\bintegra/],
    [/\b(boleto\w*|bancari\w*|banco|agencia|carteira|convenio)\b/, /\bboleto/],
    [/\bconcilia\w*/, /\bconcilia/],
    [/\b(pos venda\w*|satisfac\w*)\b/, /\bpos venda/],
    [/\b(convers\w*|legado|certificad\w*|anexo\w*|logo|base|implanta\w*|status|filia\w*|central)\b/, /\bimplanta/]
  ];
  // Mesmos apelidos que o módulo usa para puxar o dado do Pré TASK (task.js, doPreTask)
  const ALIAS = [[/^banco$/, /^banco$|^banco (do )?boleto|^qual banco/], [/^agencia/, /^agencia/], [/^conta$|^conta corrente/, /^conta$|^conta corrente|^numero conta/],
    [/carteira|convenio/, /carteira|convenio/], [/^bandeira$/, /^qual bandeira$|^bandeira$/], [/^posto bandeirado/, /^posto (e )?bandeirado/], [/^adquirente principal/, /^adquirente principal/]];
  function moduloPorNome(txt, L) {
    const t = nz(txt); if (!t) return null;
    const igual = L.find(m => nz(m.titulo) === t); if (igual) return igual;
    for (const [re, alvo] of PISTAS) if (re.test(t)) { const m = L.find(x => alvo.test(nz(x.titulo))); if (m) return m; }
    // palavra de 4+ letras em comum (ex.: "Homologação de Boleto" x "Homologação de Boletos")
    const pal = t.split(' ').filter(w => w.length >= 4);
    return L.find(m => nz(m.titulo).split(' ').some(w => w.length >= 4 && pal.some(p => p.startsWith(w.slice(0, 5)) || w.startsWith(p.slice(0, 5))))) || null;
  }
  // Bloco do Pré TASK onde a seção aparece (Setor de Validação): ela mesma, Implantação ('base'/'status') ou outra seção
  function blocoDe(s, cfg) {
    const v = s.setor; if (!v || v === 'proprio') return s.titulo;
    if (v === 'base' || v === 'status') return 'Implantação';
    const o = (cfg.secoes || []).find(x => x !== s && (x.id === v || nz(x.titulo) === nz(v)));
    return o ? o.titulo : s.titulo;
  }
  const principal = L => L.find(m => (m.libera || {}).tipo === 'pronto') || L.find(m => /implanta/.test(nz(m.titulo))) || L[0];
  // Sugestão para um campo: o setor do bloco em que ele aparece + os módulos que têm um campo com o mesmo nome
  function sugerir(c, s, cfg, mods) {
    const L = topos(mods); if (!L.length) return { setores: [], altera: 'adm' };
    const lab = nz(c.label), out = [];
    const doBloco = moduloPorNome(s.titulo, L) || moduloPorNome(blocoDe(s, cfg), L) || principal(L);
    if (doBloco) out.push(doBloco.id);
    L.forEach(m => (m.campos || []).forEach(x => {
      const a = nz(x.label), al = ALIAS.find(([re]) => re.test(a));
      if ((a && a === lab) || (al && al[1].test(lab))) if (!out.includes(m.id)) out.push(m.id);
    }));
    if (/bandeir/.test(lab)) { const i = L.find(m => /\bintegra/.test(nz(m.titulo))); if (i && !out.includes(i.id)) out.push(i.id); }
    return { setores: out, altera: out[0] || 'adm' };
  }
  // Preenche a ligação dos campos que ainda não têm (setores undefined). Devolve quantos campos foram sugeridos.
  function completar(cfg, mods, todos) {
    if (!cfg || !Array.isArray(cfg.secoes) || !topos(mods).length) return 0;
    let n = 0;
    cfg.secoes.forEach(s => (s.campos || []).forEach(c => {
      if (!todos && Array.isArray(c.setores)) return;
      const g = sugerir(c, s, cfg, mods); c.setores = g.setores; c.altera = g.altera; c.setoresAuto = true; n++;
    }));
    return n;
  }
  // Ids que não existem mais nos módulos ficam de fora (módulo excluído ou renomeado de id)
  const validos = (c, mods) => { const ids = new Set(topos(mods).map(m => m.id)); return (c.setores || []).filter(id => ids.has(id)); };
  // Setores do campo: os publicados nos Parâmetros Pré TASK ou, enquanto o ADM não publicou a coluna, a sugestão
  const setoresDoCampo = (c, s, cfg, mods) => Array.isArray(c.setores) ? validos(c, mods) : sugerir(c, s, cfg, mods).setores;
  const alteraDoCampo = (c, s, cfg, mods) => { const st = setoresDoCampo(c, s, cfg, mods); return c.altera === 'adm' || st.includes(c.altera) ? c.altera : (st[0] || 'adm'); };

  /* ---------- Ficha do cliente (Etapa 2): os dados do Pré TASK guardados no próprio card do TASK ----------
     tasks/{id}.ficha = { v: {chave: valor}, l: {rótulo legível: valor}, fil: [{cod, razao}], em, por, origem }
     v e l vêm do salvar final do Pré TASK (propostas/{id}/etapa4/dados ou, no cadastro direto, tasks/{id}.pre4).
     Anexos (listas de arquivos) ficam de fora: continuam no Pré TASK. alt = { chave: { val, antes, por, uid, setor, em } }: as alterações feitas pelos setores no módulo (Etapa 3). */
  const simples = x => x != null && typeof x !== 'object';
  function fichaDe(doc, origem, emMs) {
    if (!doc || doc.parcial) return null;
    const v = {}, l = {};
    Object.entries(doc.valores || {}).forEach(([k, x]) => { if (simples(x) && String(x).trim() !== '') v[k] = x; });
    Object.entries(doc.campos || {}).forEach(([k, x]) => { if (simples(x) && String(x).trim() !== '') l[k] = String(x); });
    const fil = ((doc.pre && doc.pre.filiais) || []).map(f => ({ cod: f.cod || '', razao: f.razao || '' }));
    const em = emMs || (doc.em && doc.em.toMillis ? doc.em.toMillis() : doc.em && doc.em.seconds ? doc.em.seconds * 1000 : Date.now());
    return { v, l, fil, central: !!(doc.pre && doc.pre.tipoBase === 'Central'), em, por: doc.por || '', origem: origem || 'proposta' };
  }
  // Mantém as alterações feitas pelos setores (Etapa 3) quando a ficha é refeita a partir do Pré TASK
  // Campos do Pré TASK que vão para o módulo mid (pela coluna Setores no TASK), na ordem dos Parâmetros
  function camposDoSetor(cfg, mods, mid) {
    const out = [], n = {};
    ((cfg && cfg.secoes) || []).forEach(s => (s.campos || []).forEach(c => { const r = nz(c.label); n[r] = (n[r] || 0) + 1; }));
    ((cfg && cfg.secoes) || []).forEach(s => (s.campos || []).forEach(c => {
      if (c.show === false || ['nota', 'titulo', 'anexo', 'arquivo'].includes(c.tipo)) return;
      // dup: outro campo do Pré TASK tem o mesmo rótulo (ex.: "Nome do contato" em dois blocos): o texto legível, que é
      // guardado pelo rótulo, não diz de qual bloco é; usa só o valor gravado pela chave do campo
      if (setoresDoCampo(c, s, cfg, mods).includes(mid)) out.push({ c, s, altera: alteraDoCampo(c, s, cfg, mods), dup: n[nz(c.label)] > 1 });
    }));
    return out;
  }
  // Valores de um campo na ficha. Uma "vaga" por filial quando o bloco é preenchido filial por filial na Central
  // (chave f0__campo, rótulo "F1 - Campo"), senão uma só (chave do campo). Cada item: { k, rot, val, vazio, alt }.
  // val: a alteração do setor (ficha.alt[k]), senão o texto legível (o mesmo que o Pré TASK mostra), senão o valor pela chave.
  // dup: o rótulo se repete no Pré TASK, então o texto legível (guardado pelo rótulo) não serve: só o valor pela chave.
  function valoresNaFicha(ficha, c, dup, s) {
    if (!ficha) return [];
    const l = dup ? {} : (ficha.l || {}), v = ficha.v || {}, alt = ficha.alt || {}, fil = ficha.fil || [], out = [];
    const txt = x => simples(x) && String(x).trim() !== '' ? String(x) : '';
    const porFil = ficha.central && fil.length && (!s || s.porFilial !== false);
    const vagas = porFil ? fil.map((f, j) => ({ k: 'f' + j + '__' + c.k, rot: f.cod, lk: f.cod + ' - ' + c.label })) : [{ k: c.k, rot: '', lk: c.label }];
    // Central com bloco por filial, mas o valor veio sem prefixo (ou o contrário): mostra o que houver
    if (porFil && !vagas.some(x => txt(l[x.lk]) || txt(v[x.k]) || alt[x.k]) && (txt(l[c.label]) || txt(v[c.k]))) vagas.splice(0, vagas.length, { k: c.k, rot: '', lk: c.label });
    vagas.forEach(x => {
      const a = alt[x.k] && alt[x.k].por ? alt[x.k] : null, val = a ? txt(a.val) : (txt(l[x.lk]) || txt(v[x.k]));
      out.push({ k: x.k, rot: x.rot, val, vazio: !val, alt: a });
    });
    // Multi condicional: os campos de cada opção aparecem embaixo (só leitura)
    if (c.tipo === 'multicond') Object.values(c.cond || {}).flatMap(x => x || []).forEach(y => {
      if (txt(l[y.label])) out.push({ k: null, rot: y.label, val: l[y.label] });
      fil.forEach(f => { if (txt(l[f.cod + ' - ' + y.label])) out.push({ k: null, rot: y.label + ' · ' + f.cod, val: l[f.cod + ' - ' + y.label] }); });
    });
    return out;
  }
  // Tipos que o setor altera no módulo (os outros, como listas e multi condicional, continuam pelo Pré TASK)
  const EDITAVEL = ['texto', 'textolongo', 'numero', 'data', 'email', 'telefone', 'cpf', 'rg', 'cnpj', 'cep', 'simnao', 'opcoes'];
  const editavel = c => EDITAVEL.includes(c.tipo || 'texto') && !c.lista;
  // Alteração de um setor: devolve a ficha nova (não mexe na velha). O valor antigo fica em alt[k].antes, para o histórico.
  function alterarFicha(ficha, x, novo, quem) {
    const f = JSON.parse(JSON.stringify(ficha || { v: {}, l: {}, fil: [] }));
    f.v = f.v || {}; f.l = f.l || {}; f.alt = f.alt || {};
    const ant = f.alt[x.k] ? f.alt[x.k].antes : x.val; // o "antes" é sempre o valor do Pré TASK
    f.alt[x.k] = { val: String(novo), antes: ant == null ? '' : String(ant), por: quem.por, uid: quem.uid || '', setor: quem.setor || '', em: Date.now() };
    f.v[x.k] = String(novo);
    return f;
  }
  // Ficha refeita a partir do Pré TASK: a alteração do setor continua valendo quando é mais nova que o salvar do Pré TASK
  // ou quando o Pré TASK já traz o mesmo valor (ex.: o ADM salvou o Pré TASK com o valor que o setor tinha posto).
  // Pré TASK mais novo com outro valor: vale o Pré TASK (a alteração sai da ficha; o diário do módulo guarda o histórico).
  function juntarFicha2(nova, velha) {
    if (!nova || !velha || !velha.alt) return nova;
    const alt = {};
    Object.entries(velha.alt).forEach(([k, a]) => {
      if (!a) return;
      const atual = simples(nova.v && nova.v[k]) ? String(nova.v[k]) : '';
      if ((a.em || 0) > (nova.em || 0) || atual === String(a.val)) { alt[k] = a; if (nova.v) nova.v[k] = a.val; }
    });
    return Object.keys(alt).length ? { ...nova, alt } : nova;
  }
  // Etapa 4: campo do módulo (Parâmetros Módulos TASK) que repete um campo do Pré TASK ligado ao setor (mesmo nome ou apelido
  // de task.js doPreTask). lista = camposDoSetor(...). Devolve o item da lista (ou null): no card o campo do módulo some e vale a ficha.
  const PROT = /contato|fone|telefone|whats/;
  function repete(mc, lista) {
    if (!mc || !lista || !lista.length || ['nota', 'titulo', 'anexo', 'arquivo', 'filiais'].includes(mc.tipo)) return null;
    const a = nz(mc.label); if (!a) return null;
    const al = ALIAS.find(([re]) => re.test(a));
    return lista.find(x => nz(x.c.label) === a) || (al && lista.find(x => { const b = nz(x.c.label); return al[1].test(b) && PROT.test(b) === PROT.test(a); })) || null;
  }
  window.sgSetoresPre = { nz, topos, sugerir, completar, validos, setoresDoCampo, alteraDoCampo, fichaDe, juntarFicha: juntarFicha2, camposDoSetor, valoresNaFicha, editavel, alterarFicha, repete };
})();
