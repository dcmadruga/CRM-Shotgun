// Etapa 4 - Dados Referência Implantação: preenchida pelo vendedor depois do contrato aceito.
// O administrador altera pela aba "Parâmetros Referência Implantação"; isto é só o ponto de partida.
window.ETAPA4_PADRAO = {
  secoes: [
    { id: 'contato', titulo: 'Contato e agenda', campos: [
      { k: 'contatoImpl', label: 'Contato do cliente para a implantação', tipo: 'texto', req: true, show: true },
      { k: 'contatoFone', label: 'Telefone / WhatsApp do contato', tipo: 'telefone', req: true, show: true },
      { k: 'dataCombinada', label: 'Data combinada com o cliente para o start', tipo: 'data', req: true, show: true },
      { k: 'horario', label: 'Melhor horário para a implantação', tipo: 'opcoes', req: false, show: true, opcoes: 'Manhã, Tarde, Noite, Madrugada, Qualquer horário' }
    ] },
    { id: 'comercial', titulo: 'O que foi vendido', campos: [
      { k: 'modulos', label: 'Módulos e serviços vendidos', tipo: 'textolongo', req: true, show: true },
      { k: 'negociado', label: 'Condições especiais negociadas (descontos, brindes, prazos)', tipo: 'textolongo', req: false, show: true }
    ] },
    { id: 'operacao', titulo: 'Operação do cliente', campos: [
      { k: 'sistemaAnterior', label: 'Sistema anterior e migração de dados', tipo: 'textolongo', req: false, show: true },
      { k: 'particularidades', label: 'Particularidades do cliente (rede, filiais, operação)', tipo: 'textolongo', req: false, show: true },
      { k: 'obsImpl', label: 'Observações para a equipe de implantação', tipo: 'textolongo', req: false, show: true }
    ] }
  ]
};
// TEF / PIX: um item só no menu do Pré TASK, com dois blocos dentro, TEF e PIX (v273).
// Nos parâmetros já publicados, a seção "TEF / PIX" ganha o título de bloco "TEF" (mesmos campos, então o que já foi
// preenchido continua lá) e a seção "PIX" entra logo depois, com o Setor de Validação apontando para TEF / PIX (é o que
// a coloca dentro do mesmo item). Também desfaz a v271, que tinha virado dois itens ("TEF" com "antes", e "PIX").
// Uma vez só (marca tefPixJunto): se o ADM mudar ou apagar a seção PIX e publicar, fica como ele deixou.
(function () {
  const PIX = () => ({ id: 'pix', titulo: 'PIX', campos: [
    { k: 'pixIntegrado', label: 'PIX integrado ao PDV', tipo: 'simnao', req: true, show: true },
    { k: 'pixBanco', label: 'Banco ou adquirente do PIX', tipo: 'texto', req: true, show: true },
    { k: 'pixTipoChave', label: 'Tipo de chave PIX', tipo: 'opcoes', req: true, show: true, opcoes: 'CNPJ, E-mail, Telefone, Chave aleatória' },
    { k: 'pixChave', label: 'Chave PIX', tipo: 'texto', req: true, show: true }
  ] });
  // Contato do cliente para TEF / PIX: terceiro bloco do mesmo item (v274). Marca tefPixContato, uma vez só
  const CONTATO = () => ({ id: 'contatoTefPix', titulo: 'Contato Cliente: TEF / PIX', topo: true, campos: [
    { k: 'tefPixContatoNome', label: 'Nome do contato', tipo: 'texto', req: true, show: true },
    { k: 'tefPixContatoFone', label: 'Telefone / WhatsApp', tipo: 'telefone', req: true, show: true },
    { k: 'tefPixContatoEmail', label: 'E-mail', tipo: 'email', req: false, show: true }
  ] });
  // Sistemas legados (campo Sistema Legado da Conversão de Dados), em ordem alfabética. Outros entra no fim, à parte
  window.SISTEMAS_LEGADO_PADRAO = ['AutoSystem (Linx)', 'Databoff', 'EMSys (Linx)', 'Mérito', 'Meta Posto', 'Posto Gestor', 'Quality (Web Posto)', 'Rezende', 'Seller', 'SGA Petro', 'Sigilo', 'SSG', 'Suporte', 'Xpert'];
  const tefPix = x => /\btef\b/i.test(x || '') && /\bpix\b/i.test(x || '');
  // 1.12.32: adquirentes principais (cartão de crédito e débito), passadas pelo Diego, com os nomes exatamente assim.
  // Viram a lista dos campos Adquirente (PDV Móvel, TEF, Conciliação de Cartões…); "Outros" com "Qual?" vem no fim, à parte
  window.ADQUIRENTES_PADRAO = ['Cielo', 'Rede', 'Getnet', 'Stone', 'Safra', 'BIN (Caixa)', 'BIN (Sicredi)', 'Sipag (do Sicoob)', 'Vero (Banrisul)'];
  // Adquirentes GPOS (linhas do PDV Móvel, campo Adquirente GPOS), também passadas pelo Diego, com os nomes exatamente assim
  window.ADQUIRENTES_GPOS_PADRAO = ['Cielo', 'Rede', 'Getnet', 'Stone', 'Caixa', 'PagBank', 'Sicredi', 'Sipag', 'Vero'];
  // Campo de texto que pede a adquirente (não o "Banco ou adquirente do PIX", nem "Outros adquirentes", código, contato…)
  window.campoAdquirente = c => !!c && (c.tipo || 'texto') === 'texto' && /adquirente/i.test(c.label || '')
    && !/\bbanco\b|outr[oa]s|n[uú]mero|l[oó]gico|c[oó]digo|contato|telefone|e-?mail|\bec\b|estabelecimento/i.test(c.label || '');
  // Valor digitado antes da lista (texto livre) → a opção da lista que ele quer dizer, ou '' se não der para saber.
  // Ex.: "cielo" → Cielo, "Get Net" → Getnet, "Sicoob" ou "Sipag" → Sipag (do Sicoob), "Banrisul" → Vero (Banrisul),
  // "Itaú Rede" ou "Redecard" → Rede. "BIN" sozinho (Caixa ou Sicredi?) ou duas adquirentes no mesmo texto ficam sem opção.
  window.casarAdquirente = (ops, val) => {
    const nz = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), sem = t => nz(t).replace(/ /g, '');
    const v = sem(val), L = (ops || []).filter(o => !/^outr[oa]s?(\b|$)/i.test(String(o).trim())); if (!v) return '';
    const ex = L.find(o => sem(o) === v); if (ex) return ex;
    const base = o => sem(String(o).replace(/\([^)]*\)/g, '')), par = o => sem(((String(o).match(/\(([^)]*)\)/) || [])[1] || '').replace(/^\s*d[oa]s?\s+/i, ''));
    // outros nomes da mesma adquirente: banco ou marca antiga → o nome da lista
    const ALIAS = { sicoob: 'sipag', banrisul: 'vero', pagseguro: 'pagbank', redecard: 'rede' };
    const tk = nz(val).split(' '), t0 = tk.concat(tk.slice(1).map((t, i) => tk[i] + t)), toks = t0.concat(t0.map(t => ALIAS[t]).filter(Boolean)); // palavras e pares juntos ("get net")
    const tem = b => b.length >= 3 && toks.some(t => t === b || (b.length >= 4 && t.startsWith(b)));
    const uni = f => { const m = L.filter(f); return m.length === 1 ? m[0] : ''; };
    return uni(o => base(o) === v) || uni(o => par(o) === v) || uni(o => tem(base(o)) || tem(par(o)));
  };
  window.pretaskCompletar = cfg => {
    if (!cfg || !Array.isArray(cfg.secoes)) return cfg;
    juntar(cfg);
    if (!cfg.tefPixContato) {
      const L = cfg.secoes, t = L.find(s => tefPix(s.titulo));
      if (t && !L.some(x => x.id === 'contatoTefPix' || (/contato/i.test(x.titulo || '') && tefPix(x.titulo)))) {
        const ct = CONTATO(), alvo = t.id || String(t.titulo).trim(), ult = L.reduce((u, x, k) => x === t || x.setor === alvo ? k : u, -1);
        ct.setor = alvo; if (t.porFilial === false) ct.porFilial = false;
        L.splice(ult + 1, 0, ct); cfg.tefPixMudou = true;
      }
      cfg.tefPixContato = true;
    }
    // v275: a pergunta "Tem integração com APP de terceiros?" vira o bloco próprio APP de terceiros, no mesmo item em que estava
    // (normalmente Integração). Vai junto o que depende dela (campos que só aparecem com Sim ou com uma opção dela).
    // Mesma chave do campo, então a resposta já dada continua. Uma vez só (marca appTerceirosBloco)
    if (!cfg.appTerceirosBloco) {
      const L = cfg.secoes, ehApp = c => /integra[cç][aã]o\s+com\s+(o\s+)?app/i.test(c.label || '');
      const s = L.find(x => x.id !== 'appTerceiros' && (x.campos || []).some(ehApp));
      if (s && !L.some(x => x.id === 'appTerceiros')) {
        const cs = s.campos, i = cs.findIndex(ehApp), c = cs[i], vai = [c];
        const abre = c.tipo === 'simnao' && (c.abre != null ? c.abre : i === 0) && i < cs.length - 1;
        for (let j = i + 1; j < cs.length; j++) {
          const x = cs[j];
          if (x.seOpcao && x.seOpcao[0] === c.k) { vai.push(x); continue; }
          if (abre && !x.solto && !(x.tipo === 'simnao' && x.abre)) { vai.push(x); continue; }
          if (abre) break;
        }
        s.campos = cs.filter(x => !vai.includes(x));
        const alvo = s.setor && s.setor !== 'proprio' ? s.setor : (s.id || String(s.titulo || '').trim());
        const app = { id: 'appTerceiros', titulo: 'APP de terceiros', setor: alvo, campos: vai.map((x, k) => k === 0 && x.tipo === 'simnao' && x.abre == null ? { ...x, abre: abre } : x) };
        if (s.porFilial === false) app.porFilial = false;
        L.splice(L.indexOf(s) + 1, 0, app); cfg.tefPixMudou = true;
      }
      cfg.appTerceirosBloco = true;
    }
    // v300: o bloco APP de terceiros começa com a pergunta Sim/Não "Vai ter integração de terceiros?". A lista de apps
    // só aparece (e só é obrigatória) com Sim; com Não o bloco fica completo. "simSeTem": proposta já salva com um app
    // escolhido conta como Sim. Mesma chave da lista, então o app já escolhido continua. Uma vez só (marca appTerceirosSimNao)
    if (!cfg.appTerceirosSimNao) {
      const ehApp = c => /integra[cç][aã]o\s+com\s+(o\s+)?app/i.test(c.label || '') || /app\s+de\s+terceiros/i.test(c.label || '');
      const s = cfg.secoes.find(x => x.id === 'appTerceiros') || cfg.secoes.find(x => (x.campos || []).some(c => c.tipo !== 'simnao' && ehApp(c)));
      const cs = s && (s.campos || []), i = cs ? cs.findIndex(c => c.tipo !== 'simnao' && ehApp(c)) : -1;
      if (i >= 0 && !cs.slice(0, i).some(c => c.tipo === 'simnao')) {
        const c = cs[i], chaves = new Set(cfg.secoes.flatMap(x => (x.campos || []).map(y => y.k)));
        let k = 'appTerceirosTem', n = 2; while (chaves.has(k)) k = 'appTerceirosTem' + n++;
        if (/integra[cç][aã]o\s+com\s+(o\s+)?app/i.test(c.label || '')) c.label = 'Quais APPs de terceiros?';
        c.req = true; delete c.solto;
        cs.splice(i, 0, { k, label: 'Vai ter integração de terceiros?', tipo: 'simnao', req: true, show: true, abre: true, simSeTem: c.k });
        cfg.appTerceirosMudou = true;
      }
      cfg.appTerceirosSimNao = true;
    }
    // 1.11.338: o bloco Conciliação de Cartões começa com a pergunta Sim/Não "Vai ter Conciliação de Cartões?". Os campos
    // do bloco (Adquirente Principal…) só aparecem, e só são obrigatórios, com Sim; com Não o bloco fica completo.
    // "simSeTem": quem já informou a adquirente conta como Sim. Uma vez só (marca concCartoesSimNao)
    if (!cfg.concCartoesSimNao) {
      const s = cfg.secoes.find(x => /concilia/i.test(x.titulo || '') && /cart/i.test(x.titulo || '')) || cfg.secoes.find(x => /concilia/i.test(x.titulo || ''));
      const cs = s && (s.campos || []);
      if (cs && cs.length && !cs.some(c => c.tipo === 'simnao' && /concilia/i.test(c.label || ''))) {
        const chaves = new Set(cfg.secoes.flatMap(x => (x.campos || []).map(y => y.k)));
        let k = 'concCartoesTem', n = 2; while (chaves.has(k)) k = 'concCartoesTem' + n++;
        const adq = cs.find(c => /adquirente/i.test(c.label || '') && c.tipo !== 'nota') || cs.find(c => c.tipo !== 'nota' && c.tipo !== 'simnao');
        if (adq) { adq.req = true; delete adq.solto; }
        cs.unshift({ k, label: 'Vai ter Conciliação de Cartões?', tipo: 'simnao', req: true, show: true, abre: true, ...(adq ? { simSeTem: adq.k } : {}) });
        cfg.concCartoesMudou = true;
      }
      cfg.concCartoesSimNao = true;
    }
    // 1.12.19: PDV Móvel e Cartões Frota com Sim permitem lançar vários itens, cada um com a sua quantidade ("lista": os
    // campos logo abaixo do Sim/Não viram linhas, com "+ Adicionar"). PDV Móvel usa os campos que já tem (Quantos +
    // Adquirente). Cartões Frota sem campos abaixo ganha Quantos + Administradora do cartão. O que já foi preenchido
    // continua na 1ª linha (mesmas chaves). Uma vez só (marca listaPdvFrota): se o ADM desmarcar e publicar, fica como ele deixou
    if (!cfg.listaPdvFrota) {
      const chaves = new Set(cfg.secoes.flatMap(x => (x.campos || []).map(c => c.k)));
      const nova = base => { let k = base, n = 2; while (chaves.has(k)) k = base + n++; chaves.add(k); return k; };
      const ehPdv = c => /pdv\s*m[oó]vel|tef\s*m[oó]vel/i.test(c.label || ''), ehFrota = c => /cart[oõ]es?\s*(de\s*)?frota/i.test(c.label || '');
      cfg.secoes.forEach(x => {
        const cs = x.campos || [];
        cs.slice().forEach(c => {
          if (c.tipo !== 'simnao' || c.lista || !(ehPdv(c) || ehFrota(c))) return;
          const i = cs.indexOf(c), prox = cs[i + 1], semCampos = !prox || prox.tipo === 'simnao' || prox.solto;
          if (semCampos && ehFrota(c)) {
            cs.splice(i + 1, 0, { k: nova('frotaQtd'), label: 'Quantos', tipo: 'numero', req: true, show: true }, { k: nova('frotaAdm'), label: 'Administradora do cartão', tipo: 'texto', req: true, show: true, ph: 'Ex.: Ticket Log, Valecard, Goodcard' });
          } else if (semCampos) return;
          c.lista = true; c.abre = true; cfg.listaMudou = true;
        });
      });
      cfg.listaPdvFrota = true;
    }
    // v275: o contato vem primeiro dentro do item TEF / PIX (topo). Uma vez só (marca tefPixContatoTopo)
    if (!cfg.tefPixContatoTopo) { const ct = cfg.secoes.find(x => x.id === 'contatoTefPix'); if (ct && !ct.topo) { ct.topo = true; cfg.tefPixMudou = true; } cfg.tefPixContatoTopo = true; }
    // v280: onde tem Nome + Telefone do Gerente (ex.: Homologação de Boleto) entra o E-mail do Gerente logo depois do telefone,
    // com as mesmas condições de exibição do telefone. A sugestão "Contatos já informados" também preenche o e-mail.
    // Uma vez só (marca emailGerente): se o ADM apagar o campo e publicar, fica como ele deixou
    if (!cfg.emailGerente) {
      const chaves = new Set(cfg.secoes.flatMap(x => (x.campos || []).map(c => c.k)));
      cfg.secoes.forEach(x => {
        const cs = x.campos || [], ger = c => /gerente/i.test(c.label || '');
        const fone = cs.find(c => ger(c) && (c.tipo === 'telefone' || /telefone|whats|celular|\bfone\b/i.test(c.label || '')));
        if (!fone || cs.some(c => ger(c) && (c.tipo === 'email' || /e-?mail/i.test(c.label || '')))) return;
        let k = 'emailGerente', n = 2; while (chaves.has(k)) k = 'emailGerente' + n++; chaves.add(k);
        const em = { ...fone, k, label: String(fone.label).replace(/telefone(\s*\/\s*whats\s*app)?|whats\s*app|celular|\bfone\b/i, 'E-mail'), tipo: 'email', req: false };
        if (em.label === fone.label) em.label = 'E-mail do Gerente';
        delete em.ph; delete em.opcoes; delete em.abre;
        cs.splice(cs.indexOf(fone) + 1, 0, em); cfg.tefPixMudou = true;
      });
      cfg.emailGerente = true;
    }
    // v292: perguntas extras por bandeira (bloco Perguntas por bandeira dos Parâmetros Pré TASK). Começa com a Ipiranga.
    // Uma vez só (marca perguntasBandeiraV292): se o ADM mudar ou apagar e publicar, fica como ele deixou
    if (!cfg.perguntasBandeiraV292) {
      if (!Array.isArray(cfg.perguntasBandeira)) { cfg.perguntasBandeira = window.PERGUNTAS_BANDEIRA_PADRAO(); cfg.bandPergMudou = true; }
      cfg.perguntasBandeiraV292 = true;
    }
    // Grupos de bandeira que vieram depois (v293 Shell, v294 Rodoil, v296 Charrua e Petronas): entram nas configurações já publicadas, se ainda não
    // houver grupo daquela bandeira. Uma vez só por grupo (marca de cada um): se o ADM apagar e publicar, fica como ele deixou
    // v295: a Ipiranga ganha as regras reais (pré-requisitos, contato para treinamento, INDICAR com Jetoil ativo na Argo).
    // Troca o grupo só se ele ainda for o da v292 (todas as chaves são as padrão pbIp…); se o ADM criou perguntas próprias, fica.
    // Mesmas chaves das perguntas que já existiam, então as respostas continuam. Uma vez só (marca perguntasIpirangaV295)
    if (!cfg.perguntasIpirangaV295) {
      const g = (cfg.perguntasBandeira || []).find(x => /ipiranga/i.test(x.bandeira || ''));
      if (g && (g.campos || []).every(c => /^pbIp/.test(c.k || ''))) { g.campos = IPIRANGA(); cfg.bandPergMudou = true; }
      cfg.perguntasIpirangaV295 = true;
    }
    // 1.12.26: perguntas Sim / Não das bandeiras passam a ser obrigatórias (pedido do Diego: o Salvar parcial deixava a seção como
    // completa com "Integra PISTA", "AMPM"… sem resposta). Só as que aparecem contam (as de "Só com Sim em…" só quando abertas).
    // Uma vez só (marca perguntasBandReqV11226): se o ADM desmarcar Obrigatório e publicar, fica como ele deixou
    if (!cfg.perguntasBandReqV11226) {
      (cfg.perguntasBandeira || []).forEach(g => (g.campos || []).forEach(c => { if ((c.tipo || 'simnao') === 'simnao') c.req = true; }));
      cfg.perguntasBandReqV11226 = true;
    }
    [['perguntasShellV293', 'Shell', /shell|ra[ií]zen/i], ['perguntasRodoilV294', 'Rodoil', /rodoil/i], ['perguntasCharruaV296', 'Charrua', /charrua/i], ['perguntasPetronasV296', 'Petronas', /petronas/i]].forEach(([marca, nome, re]) => {
      if (cfg[marca]) return;
      const L = cfg.perguntasBandeira = Array.isArray(cfg.perguntasBandeira) ? cfg.perguntasBandeira : [];
      if (!L.some(g => re.test(g.bandeira || ''))) { L.push(window.PERGUNTAS_BANDEIRA_PADRAO().find(g => g.bandeira === nome)); cfg.bandPergMudou = true; }
      cfg[marca] = true;
    });
    // 1.12.4: lista nova do campo Sistema Legado (seção Conversão de Dados), passada pelo Diego, em ordem alfabética e com
    // Outros no fim. Uma vez só (marca sistemasLegadoV1124): se o ADM mudar a lista nos Parâmetros e publicar, fica como ele deixou.
    // Propostas que já tinham um sistema que saiu da lista (ex.: Linx, WebPosto) continuam mostrando o valor salvo.
    if (!cfg.sistemasLegadoV1124) {
      const sec = cfg.secoes.find(x => /convers[aã]o/i.test(x.titulo || ''));
      const c = sec && (sec.campos || []).find(x => x.tipo === 'opcoes' && /legado/i.test(x.label || ''));
      if (c) {
        const L = window.SISTEMAS_LEGADO_PADRAO.slice(); if (!c.outros) L.push('Outros');
        const nova = L.join(', ');
        if (String(c.opcoes || '') !== nova) { c.opcoes = nova; cfg.legadoMudou = true; }
      }
      cfg.sistemasLegadoV1124 = true;
    }
    // 1.12.32: os campos Adquirente (PDV Móvel, TEF, Conciliação de Cartões…) deixam de ser texto livre e viram a lista de
    // adquirentes principais, com "Outros" + "Qual?". Mesma chave, então o que já foi digitado continua: na tela ele já aparece
    // na opção da lista (ex.: "cielo" → Cielo) ou em Outros, e é gravado assim no próximo salvar.
    // Uma vez só (marca adquirentesV11232): se o ADM mudar a lista nos Parâmetros e publicar, fica como ele deixou
    if (!cfg.adquirentesV11232) {
      const nova = window.ADQUIRENTES_PADRAO.join(', ');
      const vira = c => { if (!window.campoAdquirente(c)) return; c.tipo = 'opcoes'; c.opcoes = nova; c.outros = true; delete c.ph; cfg.adqMudou = true; };
      const todos = cs => (cs || []).forEach(c => { vira(c); Object.values(c.cond || {}).forEach(todos); });
      cfg.secoes.forEach(x => todos(x.campos)); (cfg.perguntasBandeira || []).forEach(g => todos(g.campos));
      cfg.adquirentesV11232 = true;
    }
    // 1.12.32: nas linhas do PDV Móvel o campo Adquirente passa a se chamar "Adquirente GPOS" e usa a lista própria
    // (ADQUIRENTES_GPOS_PADRAO), pedidos do Diego. Mesma chave.
    // Uma vez só (marca adqGposV11232): se o ADM mudar o nome e publicar, fica como ele deixou
    if (!cfg.adqGposV11232) {
      cfg.secoes.forEach(x => {
        const cs = x.campos || [];
        cs.forEach((c, i) => {
          if (c.tipo !== 'simnao' || !/pdv\s*m[oó]vel|tef\s*m[oó]vel/i.test(c.label || '')) return;
          for (let j = i + 1; j < cs.length && cs[j].tipo !== 'simnao' && !cs[j].solto; j++)
            if (/^\s*adquirente\s*$/i.test(cs[j].label || '')) {
              const c = cs[j]; c.label = 'Adquirente GPOS'; cfg.adqMudou = true;
              if (c.tipo === 'opcoes' && c.opcoes === window.ADQUIRENTES_PADRAO.join(', ')) c.opcoes = window.ADQUIRENTES_GPOS_PADRAO.join(', ');
            }
        });
      });
      cfg.adqGposV11232 = true;
    }
    return cfg;
  };
  function juntar(cfg) {
    if (cfg.tefPixJunto) return;
    const L = cfg.secoes, t = L.find(s => tefPix(s.titulo)) || L.find(s => tefPix(s.antes));
    if (t) {
      if (tefPix(t.antes)) t.titulo = t.antes; delete t.antes;
      if (!t.bloco) t.bloco = 'TEF';
      let px = L.find(x => x !== t && (x.id === 'pix' || /^\s*pix\s*$/i.test(x.titulo || '')));
      if (!px && !cfg.tefPixSeparado) { px = PIX(); L.splice(L.indexOf(t) + 1, 0, px); }
      if (px) { px.setor = t.id || String(t.titulo).trim(); if (t.porFilial === false) px.porFilial = false; else delete px.porFilial; }
      cfg.tefPixMudou = true;
    }
    delete cfg.tefPixSeparado; cfg.tefPixJunto = true;
  }
  window.ETAPA4_PADRAO.tefPixJunto = true;
  window.ETAPA4_PADRAO.tefPixContato = true;
  window.ETAPA4_PADRAO.tefPixContatoTopo = true;
  window.ETAPA4_PADRAO.appTerceirosBloco = true;
  window.ETAPA4_PADRAO.appTerceirosSimNao = true;
  window.ETAPA4_PADRAO.emailGerente = true;
  window.ETAPA4_PADRAO.concCartoesSimNao = true;
  window.ETAPA4_PADRAO.sistemasLegadoV1124 = true;
  window.ETAPA4_PADRAO.listaPdvFrota = true;
  window.ETAPA4_PADRAO.adquirentesV11232 = true;
  window.ETAPA4_PADRAO.adqGposV11232 = true;
  // Perguntas que aparecem no bloco Integração do Pré TASK quando "Qual bandeira" é a do grupo
  // Ipiranga (v295, regras passadas pelo Diego): pré-requisitos da Ipiranga, integrações, contato para treinamento quando
  // tem AMPM ou JETOIL, e INDICAR com Jetoil ativo na Argo e o acesso que a Ipiranga envia
  const IPIRANGA = () => [
    { k: 'pbIpNotaPre', label: 'Para ativar as integrações, o CNPJ precisa ter cadastro na Ipiranga e os aceites PPI e Conecta. Os cadastros e aceites são feitos com a Ipiranga (portal ou Consultor Ipiranga, que ajuda o posto se precisar). O Suporte Argo não solicita, só consulta se existem.', tipo: 'nota' },
    { k: 'pbIpCadastro', label: 'CNPJ tem cadastro na Ipiranga', tipo: 'simnao', req: true },
    { k: 'pbIpPpi', label: 'Aceite PPI', tipo: 'simnao', req: true },
    { k: 'pbIpConecta', label: 'Aceite Conecta', tipo: 'simnao', req: true },
    { k: 'pbIpPista', label: 'Integra PISTA', tipo: 'simnao', req: true },
    { k: 'pbIpAmpm', label: 'Integra AMPM', tipo: 'simnao', req: true },
    { k: 'pbIpJetoil', label: 'Integra JETOIL', tipo: 'simnao', req: true },
    { k: 'pbIpRespNome', label: 'Responsável no posto por promoções e vínculo de produtos (AMPM / JETOIL)', tipo: 'texto', req: false, ph: 'Nome, para agendarmos o treinamento', seSim: ['pbIpAmpm', 'pbIpJetoil'] },
    { k: 'pbIpRespFone', label: 'Telefone / WhatsApp do responsável', tipo: 'telefone', req: false, seSim: ['pbIpAmpm', 'pbIpJetoil'] },
    { k: 'pbIpProFrotas', label: 'Integra PRO FROTAS (forma de pagamento)', tipo: 'simnao', req: true },
    { k: 'pbIpKmv', label: 'Integra KMV (forma de pagamento)', tipo: 'simnao', req: true },
    { k: 'pbIpIndicar', label: 'Integra INDICAR', tipo: 'simnao', req: true },
    { k: 'pbIpJetoilAtivo', label: 'Tem Jetoil ativo na Argo (necessário para o INDICAR)', tipo: 'simnao', req: true, seSim: 'pbIpIndicar' },
    { k: 'pbIpIndicarAcesso', label: 'Acesso do Indicar (a Ipiranga disponibiliza)', tipo: 'texto', req: false, ph: 'Acesso enviado pela Ipiranga', seSim: 'pbIpIndicar' },
    { k: 'pbIpNotaFluxo', label: 'Depois: o Suporte consulta os aceites (Postman). Com tudo ok, baixamos a carga de produtos (cerca de 24h) e ativamos as integrações na unidade de negócio.', tipo: 'nota' }
  ];
  window.PERGUNTAS_BANDEIRA_PADRAO = () => [{ bandeira: 'Ipiranga', campos: IPIRANGA() }, { bandeira: 'Petrobras', campos: [
    { k: 'pbBrMania', label: 'Integra BrMania', tipo: 'simnao', req: true },
    { k: 'pbBrPremmia', label: 'Integra Premmia', tipo: 'simnao', req: true },
    { k: 'pbBrLubrax', label: 'Integra Lubrax+', tipo: 'simnao', req: true }
  ] }, { bandeira: 'Shell', campos: [
    { k: 'pbShellBox', label: 'Integra ShellBox', tipo: 'simnao', req: true },
    { k: 'pbShellSelect', label: 'Integra Shell Select/Café', tipo: 'simnao', req: true }
  ] }, { bandeira: 'Rodoil', campos: [
    { k: 'pbRodoilTriShop', label: 'Integra TriShop', tipo: 'simnao', req: true },
    { k: 'pbRodoilPro', label: 'Integra RodoilPró', tipo: 'simnao', req: true }
  ] }, { bandeira: 'Charrua', campos: [
    { k: 'pbCharrua', label: 'Integra Charrua', tipo: 'simnao', req: true }
  ] }, { bandeira: 'Petronas', campos: [
    { k: 'pbPetronas', label: 'Integra Petronas', tipo: 'simnao', req: true }
  ] }];
  window.ETAPA4_PADRAO.perguntasBandeira = window.PERGUNTAS_BANDEIRA_PADRAO();
  window.ETAPA4_PADRAO.perguntasBandeiraV292 = true;
  window.ETAPA4_PADRAO.perguntasShellV293 = true;
  window.ETAPA4_PADRAO.perguntasRodoilV294 = true;
  window.ETAPA4_PADRAO.perguntasIpirangaV295 = true;
  window.ETAPA4_PADRAO.perguntasCharruaV296 = true;
  window.ETAPA4_PADRAO.perguntasPetronasV296 = true;
  window.ETAPA4_PADRAO.perguntasBandReqV11226 = true;
})();
