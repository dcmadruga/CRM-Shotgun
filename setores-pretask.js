// Ligação entre os campos do Pré TASK e os setores (módulos) do TASK — Etapa 1 do fluxo "um dado só".
// Cada campo dos Parâmetros Pré TASK guarda:
//   setores: [mid, ...]  módulos do TASK que recebem o dado (ids de Parâmetros Módulos TASK)
//   altera:  mid | 'adm' quem altera o dado depois que o Pré TASK é lançado no TASK ('adm' = só o Administrador)
//   setoresAuto: true    a ligação foi sugerida pelo app e o ADM ainda não conferiu (some ao publicar)
// Por enquanto só a tela de Parâmetros usa: os módulos continuam com o casamento pelo nome (task.js, doPreTask).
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
     Anexos (listas de arquivos) ficam de fora: continuam no Pré TASK. "alt" fica reservado para as alterações dos setores (Etapa 3). */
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
  const juntarFicha = (nova, velha) => nova && velha && velha.alt ? { ...nova, alt: velha.alt } : nova;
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
  // Valores de um campo na ficha: um por filial na Central (rótulo "F1 - Campo"), senão um só.
  // Usa o texto legível (o mesmo que o Pré TASK mostra); sem ele, o valor gravado pela chave.
  function valoresNaFicha(ficha, c, dup) {
    if (!ficha) return [];
    const l = dup ? {} : (ficha.l || {}), v = ficha.v || {}, out = [];
    const rotulos = [c.label].concat(c.tipo === 'multicond' ? Object.values(c.cond || {}).flatMap(x => (x || []).map(y => y.label)) : []);
    rotulos.forEach((r, i) => {
      if (l[r] != null) out.push({ rot: i ? r : '', val: l[r] });
      (ficha.fil || []).forEach(f => { const k = f.cod + ' - ' + r; if (f.cod && l[k] != null) out.push({ rot: (i ? r + ' · ' : '') + f.cod, val: l[k] }); });
    });
    if (!out.length) {
      if (simples(v[c.k]) && v[c.k] !== '') out.push({ rot: '', val: String(v[c.k]) });
      (ficha.fil || []).forEach((f, j) => { const x = v['f' + j + '__' + c.k]; if (simples(x) && x !== '') out.push({ rot: f.cod, val: String(x) }); });
    }
    return out;
  }
  window.sgSetoresPre = { nz, topos, sugerir, completar, validos, setoresDoCampo, alteraDoCampo, fichaDe, juntarFicha, camposDoSetor, valoresNaFicha };
})();
