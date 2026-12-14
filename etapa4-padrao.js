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
// 1.12.34: integradores Pix aceitos no Pix TEF Fixo (software Express), passados pelo Diego, em ordem alfabética.
// Só os aceitos: a lista não tem Outros. GerenciaNet hoje se chama Efí Bank
// 1.12.88: lista nova (Software Express), passada pelo Diego
window.INTEGRADORES_PIX_PADRAO = ['AILOS', 'Banco do Brasil S.A', 'Banco Santander (Brasil) S.A', 'Banco Senff S.A', 'Banco Sicoob S.A', 'Banco Triângulo S.A', 'Banrisul', 'Bradesco S.A', 'Caixa', 'Cielo', 'Cresol', 'Efi', 'Itaú Unibanco S.A', 'Mercado Pago', 'Numbrs', 'PagHiper', 'Pagseguro/Pagbank', 'PicPay', 'PSP Fiserv', 'Quero-Quero Pag', 'Realize CFI', 'Safra', 'Sicredi', 'Stone', 'Unicred do Brasil'];
// nomes da lista antiga (1.12.34) → nome da lista nova, para o que já foi escolhido aparecer na opção certa
// 1.12.89: integradores que pedem Client ID e Client Secret (os outros pedem só a Chave PIX: Caixa, Cresol, Itaú, PicPay e Stone)
window.INTEGRADORES_PIX_CLIENT = window.INTEGRADORES_PIX_PADRAO.filter(o => !['Caixa', 'Cresol', 'Itaú Unibanco S.A', 'PicPay', 'Stone'].includes(o));
window.INTEGRADORES_PIX_ANTIGOS = { 'banco do brasil': 'Banco do Brasil S.A', bb: 'Banco do Brasil S.A', bradesco: 'Bradesco S.A', 'gerencianet (efi bank)': 'Efi', gerencianet: 'Efi', 'efi bank': 'Efi', itau: 'Itaú Unibanco S.A', santander: 'Banco Santander (Brasil) S.A', senff: 'Banco Senff S.A', sicoob: 'Banco Sicoob S.A', pagseguro: 'Pagseguro/Pagbank', pagbank: 'Pagseguro/Pagbank', fiserv: 'PSP Fiserv', triangulo: 'Banco Triângulo S.A', unicred: 'Unicred do Brasil' };
(function () {
  const PIX = () => ({ id: 'pix', titulo: 'PIX', colunas: 4, campos: [
    { k: 'pixIntegrado', label: 'Pix TEF Fixo (software Express)', tipo: 'simnao', req: true, show: true },
    { k: 'pixBanco', label: 'Integrador PIX (Software Express)', tipo: 'opcoes', req: true, show: true, opcoes: window.INTEGRADORES_PIX_PADRAO.join(', ') },
    // 1.12.10.001: Tipo de chave PIX, Chave PIX, Client ID e Client Secret opcionais (pedido do Diego)
    { k: 'pixTipoChave', label: 'Tipo de chave PIX', tipo: 'opcoes', req: false, show: true, opcoes: 'CNPJ, E-mail, Telefone, Chave aleatória' },
    { k: 'pixChave', label: 'Chave PIX', tipo: 'texto', req: false, show: true },
    ...PIX_CLIENT(),
    ...PIX_GPOS(),
    ...PIX_ARGO()
  ] });
  // 1.12.46: credenciais do integrador no Pix TEF Fixo (só com Sim, junto com Integrador, Tipo de chave e Chave)
  // 1.12.89: só aparecem (e só são obrigatórios) quando o integrador escolhido pede (INTEGRADORES_PIX_CLIENT)
  const PIX_CLIENT = ks => { ks = ks || {}; const se = [ks.banco || 'pixBanco', window.INTEGRADORES_PIX_CLIENT.slice()]; return [
    { k: ks.id || 'pixClientId', label: 'Client ID', tipo: 'texto', req: false, show: true, seOpcao: se },
    { k: ks.secret || 'pixClientSecret', label: 'Client Secret', tipo: 'texto', req: false, show: true, seOpcao: se }
  ]; };
  // 1.12.35: PIX Integrado GPOS (Sim / Não), logo depois do Pix TEF Fixo, no mesmo bloco PIX. Com Sim, pede os próprios
  // Integrador Pix, Tipo de chave PIX e Chave PIX (independentes dos do TEF Fixo). "abre": é um grupo próprio, não fica dentro do anterior
  const PIX_GPOS = (tipos, ks) => { ks = ks || {}; return [
    { k: ks.sn || 'pixGpos', label: 'PIX Integrado GPOS', tipo: 'simnao', req: true, show: true, abre: true },
    // 1.12.47: no GPOS o integrador vem da lista de adquirentes GPOS (a mesma das linhas do PDV Móvel), com Outros
    { k: ks.banco || 'pixGposBanco', label: 'Integrador Pix', tipo: 'opcoes', req: true, show: true, opcoes: window.ADQUIRENTES_GPOS_PADRAO.join(', '), outros: true },
    // 1.12.97: o GPOS não pede Tipo de chave nem Chave PIX (só o integrador e o termo de adesão)
  ]; };
  // 1.12.06.008: Pix Argo (Verde Card), Sim / Não obrigatório, numa linha própria depois do PIX Integrado GPOS. Não abre campos:
  // "solto" para não ficar dentro do grupo do GPOS (só apareceria com Sim nele) e "abre" para começar numa linha nova
  const PIX_ARGO = k => [{ k: k || 'pixArgo', label: 'Pix Argo (Verde Card)', tipo: 'simnao', req: true, show: true, abre: true, solto: true }];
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
  // 1.12.33: adquirentes dos Cartões Frota, com o código entre parênteses, passadas pelo Diego exatamente assim (ordem dele)
  window.ADQUIRENTES_FROTA_PADRAO = ['TicketLog Combustível (10125)', 'Ticket Combustível (10054)', 'Valecard Combustível (10283)', 'Goodcard Combustível (10135)', 'Veloe Combustível (10136)', 'Wizeo Combustível (10139)', 'Sodexo Combustível (10033)', 'Fleetcor Combustível (10304)', 'Policard Combustível (10179)', 'Policard Combustível Frota (10163)', 'Alelo Combustível (10381)', 'Alelo Combustível Frota (10082)', 'VR Combustível (10049)', 'TruckPag Combustível (10187)', 'FlexFrota Combustível (10117)', 'Valefrota Combustível (10284)', 'Fleetcard Combustível (10113)', 'Elo Combustível', 'Cabal Combustível (10358)', 'Sorocred Combustível (10370)', 'Siapnet Combustível (10235)', 'Siapnet Combustível Frota (10236)', 'Telenet Combustível (10123)', 'Rotacard Combustível (10161)', 'Goldicard Combustível (10112)', 'Planvale Combustível (10074)', 'Refeisul Combustível (10088)', 'Vegascard Combustível Frota (10253)', 'Card Ideal Combustível Frota (10255)', 'ECXCard Combustível Frota (10186)', 'Uauh Combustível Frota (10258)', 'OneCard Combustível Frota (10375)', 'Bamex Combustível Frota (10330)', 'Valeshop Combustível (10180)', 'Sollus Combustível (10299)', 'Volus Combustível (10263)', 'Caash Combustível (10387)', 'Bigcard Combustível (10301)', 'Nutricash Combustível (10278)', 'Maxxcard Combustível (10364)', 'Maxxicard Combustível (20075)', 'Greencard Combustível (10279)', 'Senff Combustível (10303)', 'Tipcard Combustível (10275)', 'Smartn Combustível (10298)', 'Fancard Combustível (10306)', 'GCard Combustível (10294)', 'Topcard Combustível (10295)', 'Gax Combustível (10296)', 'Bonus CBA Combustível (10273)', 'Abrapetite Combustível (10382)', 'PersonalCard Combustível (10369)', 'Verocheque Combustível (10265)', 'Neo', 'Trivale', 'Prime', 'CTF', 'Repom', 'Embratec'];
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
    const ALIAS = { sicoob: 'sipag', banrisul: 'vero', pagseguro: 'pagbank', redecard: 'rede', efi: 'gerencianet', bb: 'bancodobrasil' };
    const tk = nz(val).split(' '), t0 = tk.concat(tk.slice(1).map((t, i) => tk[i] + t)), toks = t0.concat(t0.map(t => ALIAS[t]).filter(Boolean)); // palavras e pares juntos ("get net")
    const tem = b => b.length >= 3 && toks.some(t => t === b || (b.length >= 4 && t.startsWith(b)));
    const uni = f => { const m = L.filter(f); return m.length === 1 ? m[0] : ''; };
    const r = uni(o => base(o) === v) || uni(o => par(o) === v) || uni(o => tem(base(o)) || tem(par(o))); if (r) return r;
    // Cartões Frota (1.12.33): a marca é o nome sem "Combustível" / "Frota" (ex.: "Ticket Log" → TicketLog Combustível).
    // Duas marcas em que uma contém a outra (Ticket x TicketLog): vale a mais longa. Marca com as duas versões (Policard
    // Combustível e Policard Combustível Frota): "frota" no texto escolhe a Frota, senão a outra
    const marca = o => sem(nz(String(o).replace(/\([^)]*\)/g, '')).replace(/\b(combustivel|frota)\b/g, ''));
    let ms = L.filter(o => { const m = marca(o); return m && m !== base(o) && (m === v || tem(m)); }); if (!ms.length) return '';
    const marcas = [...new Set(ms.map(marca))], maior = marcas.filter(m => !marcas.some(n => n !== m && n.includes(m)));
    if (maior.length !== 1) return '';
    ms = ms.filter(o => marca(o) === maior[0]); if (ms.length === 1) return ms[0];
    const fr = /frota/.test(nz(val).replace(/\bflex ?frota|valefrota\b/g, ''));
    ms = ms.filter(o => /\bfrota\b/i.test(String(o).replace(/\([^)]*\)/g, '')) === fr); return ms.length === 1 ? ms[0] : '';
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
    // 1.12.36: a Shell ganha as regras reais (avisos do CsOnline e do Shell Select / Café, responsável, IBM da loja, rede nova).
    // Troca o grupo só se ele ainda for o da v293 (só Integra ShellBox e Integra Shell Select/Café); se o ADM criou perguntas
    // próprias, fica. Mesmas chaves das duas perguntas, então as respostas continuam. Uma vez só (marca perguntasShellV11236)
    // 1.12.37: a Petrobras ganha as regras reais (avisos de BrMania, Premmia e Lubrax+, responsável, SAP da pista, confirmações).
    // Troca o grupo só se ele ainda for o padrão (só Integra BrMania, Premmia e Lubrax+); se o ADM criou perguntas próprias, fica.
    // Mesmas chaves das três perguntas, então as respostas continuam. Uma vez só (marca perguntasPetrobrasV11237)
    // 1.12.38: Ipiranga com subtítulos, aviso de pré-requisito pendente (só com Não), responsável obrigatório e aviso do INDICAR.
    // Troca o grupo só se ele ainda tiver só as perguntas padrão (as chaves da v295); se o ADM criou perguntas próprias, fica.
    // A Shell passa a mostrar o aviso do CsOnline só quando a resposta é Não. Uma vez só (marca perguntasIpirangaV11238)
    // 1.12.39: Rodoil com o aviso do TriShop e "TriShop já enviou a solicitação e as credenciais?" (aviso com Não). Troca o grupo só
    // se ele ainda tiver só as duas perguntas padrão; mesmas chaves. Uma vez só (marca perguntasRodoilV11239)
    // 1.12.40: Charrua com o aviso (credenciais vêm da Charrua, Voucher no PDV) e "Charrua já enviou as credenciais?" (aviso com Não).
    // Troca o grupo só se ele ainda tiver só a pergunta padrão; mesma chave. Uma vez só (marca perguntasCharruaV11240)
    // 1.12.41: APP de terceiros com o App 99 (99Abastece): quando a opção da 99 está escolhida na lista de apps, aparece o aviso
    // (a 99 escolhe os postos e envia a solicitação) e "A 99 já solicitou a ativação para este posto?", com aviso se Não.
    // A lista de apps vem dos Parâmetros publicados: a opção da 99 é achada pelo nome (tem "99"). Uma vez só (marca app99V11241)
    if (!cfg.app99V11241) {
      const ehApp = c => ['opcoes', 'multicond'].includes(c.tipo) && (/app/i.test(c.label || '') && /terceir/i.test(c.label || ''));
      const s = cfg.secoes.find(x => x.id === 'appTerceiros' && (x.campos || []).some(ehApp)) || cfg.secoes.find(x => (x.campos || []).some(ehApp));
      const cs = s && s.campos, c = cs && cs.find(ehApp);
      const op = c && String(c.opcoes || '').split(/[,;\n]/).map(x => x.trim()).find(x => /(^|\D)99(\D|$)/.test(x));
      if (op && !cs.some(x => /\b99\b/.test(x.label || '') && x !== c)) {
        const chaves = new Set(cfg.secoes.flatMap(x => (x.campos || []).map(y => y.k)));
        const nova = base => { let k = base, n = 2; while (chaves.has(k)) k = base + n++; chaves.add(k); return k; };
        const se = [c.k, op], kq = nova('app99Solicitou');
        cs.splice(cs.indexOf(c) + 1, 0,
          { k: nova('app99Nota'), label: '99Abastece: é a 99 que escolhe em quais postos a integração é disponibilizada, com base no estudo de mapas (onde há mais motoristas e postos próximos já integrados). A solicitação de ativação vem da própria 99. Mesmo com interesse do posto, quem decide é a 99.', tipo: 'nota', show: true, seOpcao: se },
          { k: kq, label: 'A 99 já solicitou a ativação para este posto?', tipo: 'simnao', req: true, show: true, seOpcao: se },
          { k: nova('app99NotaPend'), label: 'Não prometa a integração ao cliente: ela só é ativada se a 99 escolher o posto e enviar a solicitação.', tipo: 'nota', show: true, seOpcao: se, seNao: kq });
        cfg.app99Mudou = true;
      }
      cfg.app99V11241 = true;
    }
    // 1.12.42: APP de terceiros com o Baratão: quando a opção do Baratão está escolhida, aparecem o aviso, o responsável no posto
    // (custos de ativação) com telefone e o Acesso à base do cliente (informado pelo vendedor, para vincular a pista e ativar as
    // formas de pagamento), todos obrigatórios. Opção achada pelo nome (Baratão). Uma vez só (marca appBarataoV11242)
    if (!cfg.appBarataoV11242) {
      const ehApp = c => ['opcoes', 'multicond'].includes(c.tipo) && (/app/i.test(c.label || '') && /terceir/i.test(c.label || ''));
      const s = cfg.secoes.find(x => x.id === 'appTerceiros' && (x.campos || []).some(ehApp)) || cfg.secoes.find(x => (x.campos || []).some(ehApp));
      const cs = s && s.campos, c = cs && cs.find(ehApp);
      const op = c && String(c.opcoes || '').split(/[,;\n]/).map(x => x.trim()).find(x => /barat[aã]o/i.test(x));
      if (op && !cs.some(x => /barat[aã]o/i.test(x.label || '') && x !== c)) {
        const chaves = new Set(cfg.secoes.flatMap(x => (x.campos || []).map(y => y.k)));
        const nova = base => { let k = base, n = 2; while (chaves.has(k)) k = base + n++; chaves.add(k); return k; };
        const se = [c.k, op];
        // depois dos campos do App 99 (se houver), para cada app ficar com os seus juntos
        let i = cs.indexOf(c) + 1; while (i < cs.length && cs[i].seOpcao && cs[i].seOpcao[0] === c.k) i++;
        cs.splice(i, 0,
          { k: nova('appBarataoNota'), label: 'Baratão: a ativação precisa do contato do responsável no posto, para informar os custos de ativação, e do acesso à base do cliente, para vincular a pista e ativar as formas de pagamento.', tipo: 'nota', show: true, seOpcao: se },
          { k: nova('appBarataoRespNome'), label: 'Responsável no posto (custos de ativação do Baratão)', tipo: 'texto', req: true, show: true, ph: 'Nome do responsável', seOpcao: se },
          { k: nova('appBarataoRespFone'), label: 'Telefone / WhatsApp do responsável', tipo: 'telefone', req: true, show: true, seOpcao: se },
          { k: nova('appBarataoAcesso'), label: 'Acesso à base do cliente', tipo: 'texto', req: true, show: true, ph: 'Dados de acesso para vincular a pista e ativar as formas de pagamento', seOpcao: se });
        cfg.app99Mudou = true;
      }
      cfg.appBarataoV11242 = true;
    }
    // 1.12.43: Petronas igual à Charrua (aviso, "Petronas já enviou as credenciais?" e aviso com Não). Troca o grupo só se ele ainda
    // tiver só a pergunta padrão; mesma chave. Uma vez só (marca perguntasPetronasV11243)
    // 1.12.44: TriShop com as credenciais passando pelo posto: textos novos e o campo Credenciais da TriShop. Só no grupo que ainda
    // tem as perguntas da 1.12.39 (pbRodoilTriCred); mesmas chaves. Uma vez só (marca perguntasTriShopV11244)
    // 1.12.45: bloco PIX em 4 colunas, para o Pix TEF Fixo e o PIX Integrado GPOS ficarem cada um numa linha com os seus campos
    // (Integrador, Tipo de chave e Chave). Uma vez só (marca pixColunasV11245)
    // 1.12.46: Client ID e Client Secret no grupo do Pix TEF Fixo (antes do PIX Integrado GPOS ou de outro Sim / Não ou campo solto).
    // Uma vez só (marca pixClientV11246)
    // 1.12.47: Integrador Pix do PIX Integrado GPOS passa a usar a lista de adquirentes GPOS (com Outros) em vez da lista do
    // Pix TEF Fixo. Só troca se ainda estiver com a lista do TEF Fixo. Uma vez só (marca pixGposListaV11247)
    if (!cfg.pixGposListaV11247) {
      const sec = cfg.secoes.find(x => x.id === 'pix') || cfg.secoes.find(x => /^\s*pix\s*$/i.test(x.titulo || ''));
      const cs = (sec && sec.campos) || [], i0 = cs.findIndex(c => c.tipo === 'simnao' && /gpos/i.test(c.label || ''));
      for (let j = i0 + 1; i0 >= 0 && j < cs.length && cs[j].tipo !== 'simnao' && !cs[j].solto; j++) {
        const c = cs[j];
        if (c.tipo === 'opcoes' && /integrador/i.test(c.label || '') && String(c.opcoes || '') === window.INTEGRADORES_PIX_PADRAO.join(', ')) {
          c.opcoes = window.ADQUIRENTES_GPOS_PADRAO.join(', '); c.outros = true; cfg.pixColMudou = true; break;
        }
      }
      cfg.pixGposListaV11247 = true;
    }
    if (!cfg.pixClientV11246) {
      const sec = cfg.secoes.find(x => x.id === 'pix') || cfg.secoes.find(x => /^\s*pix\s*$/i.test(x.titulo || ''));
      const cs = sec && sec.campos;
      if (cs && !cs.some(c => /client\s*(id|secret)/i.test(c.label || ''))) {
        const chaves = new Set(cfg.secoes.flatMap(x => (x.campos || []).map(c => c.k)));
        const nova = base => { let k = base, n = 2; while (chaves.has(k)) k = base + n++; chaves.add(k); return k; };
        const i0 = cs.findIndex(c => c.tipo === 'simnao' && /pix/i.test(c.label || '') && !/gpos/i.test(c.label || ''));
        if (i0 >= 0) {
          let fim = cs.length; for (let j = i0 + 1; j < cs.length; j++) if (cs[j].solto || cs[j].tipo === 'simnao') { fim = j; break; }
          cs.splice(fim, 0, ...PIX_CLIENT({ id: nova('pixClientId'), secret: nova('pixClientSecret') }));
          cfg.pixColMudou = true;
        }
      }
      cfg.pixClientV11246 = true;
    }
    if (!cfg.pixColunasV11245) {
      const sec = cfg.secoes.find(x => x.id === 'pix') || cfg.secoes.find(x => /^\s*pix\s*$/i.test(x.titulo || ''));
      if (sec && !sec.colunas) { sec.colunas = 4; cfg.pixColMudou = true; }
      cfg.pixColunasV11245 = true;
    }
    if (!cfg.perguntasTriShopV11244) {
      const g = (cfg.perguntasBandeira || []).find(x => /rodoil/i.test(x.bandeira || '')), cs = g && g.campos;
      if (cs && cs.some(c => c.k === 'pbRodoilTriCred') && !cs.some(c => c.k === 'pbRodoilTriCredenciais')) {
        const P = RODOIL(), de = k => P.find(c => c.k === k);
        ['pbRodoilNotaTri', 'pbRodoilTriCred', 'pbRodoilNotaTriPend'].forEach(k => { const c = cs.find(x => x.k === k); if (c) c.label = de(k).label; });
        cs.splice(cs.findIndex(c => c.k === 'pbRodoilTriCred') + 1, 0, { ...de('pbRodoilTriCredenciais') });
        cfg.bandPergMudou = true;
      }
      cfg.perguntasTriShopV11244 = true;
    }
    if (!cfg.perguntasPetronasV11243) {
      const g = (cfg.perguntasBandeira || []).find(x => /petronas/i.test(x.bandeira || ''));
      if (g && (g.campos || []).length && g.campos.every(c => c.k === 'pbPetronas')) { g.campos = PETRONAS(); cfg.bandPergMudou = true; }
      cfg.perguntasPetronasV11243 = true;
    }
    if (!cfg.perguntasCharruaV11240) {
      const g = (cfg.perguntasBandeira || []).find(x => /charrua/i.test(x.bandeira || ''));
      if (g && (g.campos || []).length && g.campos.every(c => c.k === 'pbCharrua')) { g.campos = CHARRUA(); cfg.bandPergMudou = true; }
      cfg.perguntasCharruaV11240 = true;
    }
    if (!cfg.perguntasRodoilV11239) {
      const g = (cfg.perguntasBandeira || []).find(x => /rodoil/i.test(x.bandeira || ''));
      if (g && (g.campos || []).length && g.campos.every(c => ['pbRodoilTriShop', 'pbRodoilPro'].includes(c.k))) { g.campos = RODOIL(); cfg.bandPergMudou = true; }
      cfg.perguntasRodoilV11239 = true;
    }
    if (!cfg.perguntasIpirangaV11238) {
      const V295 = ['pbIpNotaPre', 'pbIpCadastro', 'pbIpPpi', 'pbIpConecta', 'pbIpPista', 'pbIpAmpm', 'pbIpJetoil', 'pbIpRespNome', 'pbIpRespFone', 'pbIpProFrotas', 'pbIpKmv', 'pbIpIndicar', 'pbIpJetoilAtivo', 'pbIpIndicarAcesso', 'pbIpNotaFluxo'];
      const g = (cfg.perguntasBandeira || []).find(x => /ipiranga/i.test(x.bandeira || ''));
      if (g && (g.campos || []).length && g.campos.every(c => V295.includes(c.k))) { g.campos = IPIRANGA(); cfg.bandPergMudou = true; }
      const sh = (cfg.perguntasBandeira || []).find(x => /shell|ra[ií]zen/i.test(x.bandeira || '')), n = sh && (sh.campos || []).find(c => c.k === 'pbShellNotaCs');
      if (n && [].concat(n.seSim || []).join() === 'pbShellBox' && sh.campos.some(c => c.k === 'pbShellCsOnline')) { delete n.seSim; n.seNao = 'pbShellCsOnline'; n.label = SHELL().find(c => c.k === 'pbShellNotaCs').label; cfg.bandPergMudou = true; }
      cfg.perguntasIpirangaV11238 = true;
    }
    if (!cfg.perguntasPetrobrasV11237) {
      const g = (cfg.perguntasBandeira || []).find(x => /petrobras|\bbr\b|vibra/i.test(x.bandeira || ''));
      if (g && (g.campos || []).length && (g.campos || []).every(c => ['pbBrMania', 'pbBrPremmia', 'pbBrLubrax'].includes(c.k))) { g.campos = PETROBRAS(); cfg.bandPergMudou = true; }
      cfg.perguntasPetrobrasV11237 = true;
    }
    if (!cfg.perguntasShellV11236) {
      const g = (cfg.perguntasBandeira || []).find(x => /shell|ra[ií]zen/i.test(x.bandeira || ''));
      if (g && (g.campos || []).length && (g.campos || []).every(c => ['pbShellBox', 'pbShellSelect'].includes(c.k))) { g.campos = SHELL(); cfg.bandPergMudou = true; }
      cfg.perguntasShellV11236 = true;
    }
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
    // 1.12.33: Cartões Frota com a lista própria (ADQUIRENTES_FROTA_PADRAO). Nas linhas do Cartões Frota, os campos de adquirente
    // ou administradora (ex.: Adquirente 1, 2 e 3, ou Administradora do cartão) viram um campo só, "Adquirente Cartões Frota",
    // com a lista e Outros + "Qual?": cada adquirente é uma linha, com "+ Adicionar". Os outros campos da linha (ex.: Quantos)
    // continuam. O que já foi escolhido nos campos que saíram vira linhas do campo que ficou (frotaJuntou + pretaskJuntarValores).
    // Uma vez só (marca adqFrotaV11233): se o ADM mudar e publicar, fica como ele deixou
    if (!cfg.adqFrotaV11233) {
      const nova = window.ADQUIRENTES_FROTA_PADRAO.join(', ');
      const ehFrota = c => /cart[oõ]es?\s*(de\s*)?frota/i.test(c.label || ''), ehAdqF = c => ['texto', 'opcoes'].includes(c.tipo || 'texto') && /adquirente|administradora|bandeira|cart[aã]o/i.test(c.label || '') && !/quant|qtd|n[uú]mero|c[oó]digo|contato|telefone|e-?mail/i.test(c.label || '');
      cfg.secoes.forEach(x => {
        const cs = x.campos || [];
        cs.slice().forEach(c => {
          if (c.tipo !== 'simnao' || !ehFrota(c)) return;
          const i = cs.indexOf(c), deps = [];
          for (let j = i + 1; j < cs.length; j++) { const d = cs[j]; if (d.solto || d.tipo === 'simnao' || d.tipo === 'anexo' || d.tipo === 'arquivo' || d.tipo === 'nota' || d.tipo === 'titulo' || d.tipo === 'multicond' || d.seSim || d.seNao || d.seOpcao || d.naoBranca || d.bandTit) break; deps.push(d); }
          const adqs = deps.filter(ehAdqF); if (!adqs.length) return;
          const alvo = adqs[0]; alvo.label = 'Adquirente Cartões Frota'; alvo.tipo = 'opcoes'; alvo.opcoes = nova; alvo.outros = true; delete alvo.ph;
          if (adqs.some(d => d.req)) alvo.req = true;
          const sai = adqs.slice(1); if (sai.length) { const fica = cs.filter(d => !sai.includes(d)); cs.length = 0; cs.push(...fica); (cfg.frotaJuntou = cfg.frotaJuntou || []).push({ alvo: alvo.k, de: sai.map(d => d.k) }); }
          c.lista = true; c.abre = true; cfg.adqMudou = true;
        });
      });
      cfg.adqFrotaV11233 = true;
    }
    // 1.12.34: no bloco PIX, "PIX integrado ao PDV" passa a se chamar "Pix TEF Fixo (software Express)" e o "Banco ou adquirente
    // do PIX" (texto livre) vira "Integrador Pix", com a lista de integradores aceitos (INTEGRADORES_PIX_PADRAO, sem Outros).
    // Os dois seguem a mesma regra de antes: só aparecem com Sim. Mesma chave, então o que já foi digitado aparece na opção certa
    // (ex.: "Efí" → GerenciaNet (Efí Bank), "BB" → Banco do Brasil). Uma vez só (marca pixTefV11234): se o ADM mudar e publicar, fica
    if (!cfg.pixTefV11234) {
      const sec = cfg.secoes.find(x => x.id === 'pix') || cfg.secoes.find(x => /^\s*pix\s*$/i.test(x.titulo || ''));
      const cs = (sec && sec.campos) || [];
      const sn = cs.find(c => c.tipo === 'simnao' && /pix\s+integrado/i.test(c.label || '') && !/gpos/i.test(c.label || ''));
      if (sn) { sn.label = 'Pix TEF Fixo (software Express)'; cfg.pixMudou = true; }
      const bc = cs.find(c => (c.tipo || 'texto') === 'texto' && /\bbanco\b|adquirente|integrador/i.test(c.label || '') && /pix/i.test(c.label || ''));
      if (bc) { bc.label = 'Integrador Pix'; bc.tipo = 'opcoes'; bc.opcoes = window.INTEGRADORES_PIX_PADRAO.join(', '); delete bc.outros; delete bc.ph; cfg.pixMudou = true; }
      cfg.pixTefV11234 = true;
    }
    // 1.12.35: PIX Integrado GPOS no bloco PIX, logo depois do grupo do Pix TEF Fixo (antes de qualquer outro Sim / Não ou campo solto
    // que o ADM tenha posto). O Tipo de chave copia as opções do Tipo de chave que já existe. Uma vez só (marca pixGposV11235)
    if (!cfg.pixGposV11235) {
      const sec = cfg.secoes.find(x => x.id === 'pix') || cfg.secoes.find(x => /^\s*pix\s*$/i.test(x.titulo || ''));
      const cs = sec && sec.campos;
      if (cs && !cs.some(c => /gpos/i.test(c.label || ''))) {
        const chaves = new Set(cfg.secoes.flatMap(x => (x.campos || []).map(c => c.k)));
        const nova = base => { let k = base, n = 2; while (chaves.has(k)) k = base + n++; chaves.add(k); return k; };
        const i0 = cs.findIndex(c => c.tipo === 'simnao' && /pix/i.test(c.label || ''));
        let fim = cs.length;
        if (i0 >= 0) { for (let j = i0 + 1; j < cs.length; j++) if (cs[j].solto || cs[j].tipo === 'simnao') { fim = j; break; } }
        const tc = cs.find(c => c.tipo === 'opcoes' && /tipo\s+de\s+chave/i.test(c.label || ''));
        cs.splice(fim, 0, ...PIX_GPOS(tc && tc.opcoes, { sn: nova('pixGpos'), banco: nova('pixGposBanco'), tipo: nova('pixGposTipoChave'), chave: nova('pixGposChave') }));
        cfg.pixGposMudou = true;
      }
      cfg.pixGposV11235 = true;
    }
    // 1.12.88: o Integrador Pix do Pix TEF Fixo (lista de integradores aceitos, não a de adquirentes GPOS) passa a se chamar
    // "Integrador PIX (Software Express)" e ganha a lista nova. Uma vez só (marca pixIntSeV11288): se o ADM mudar e publicar, fica
    if (!cfg.pixIntSeV11288) {
      const sec = cfg.secoes.find(x => x.id === 'pix') || cfg.secoes.find(x => /^\s*pix\s*$/i.test(x.titulo || ''));
      ((sec && sec.campos) || []).forEach(c => {
        if (c.tipo === 'opcoes' && /^\s*integrador\s+pix\s*$/i.test(c.label || '') && (c.k === 'pixBanco' || /verdecard|senff/i.test(c.opcoes || '')) && !/gpos/i.test(c.k || '')) {
          c.label = 'Integrador PIX (Software Express)'; c.opcoes = window.INTEGRADORES_PIX_PADRAO.join(', '); delete c.outros; cfg.pixIntSeMudou = true;
        }
      });
      cfg.pixIntSeV11288 = true;
    }
    // 1.12.89: Client ID e Client Secret do Pix TEF Fixo só com integrador que pede (os outros pedem só a Chave PIX).
    // Uma vez só (marca pixClientCondV11289): se o ADM mudar e publicar, fica
    if (!cfg.pixClientCondV11289) {
      const sec = cfg.secoes.find(x => x.id === 'pix') || cfg.secoes.find(x => /^\s*pix\s*$/i.test(x.titulo || ''));
      const cs = (sec && sec.campos) || [];
      const integ = cs.find(c => c.tipo === 'opcoes' && /software\s+express/i.test(c.label || '')) || cs.find(c => c.k === 'pixBanco');
      if (integ) cs.forEach(c => {
        if (/^\s*client\s*(id|secret)\s*$/i.test(c.label || '') && !/gpos/i.test(c.k || '') && !c.seOpcao) { c.seOpcao = [integ.k, window.INTEGRADORES_PIX_CLIENT.slice()]; cfg.pixClientCondMudou = true; }
      });
      cfg.pixClientCondV11289 = true;
    }
    // 1.12.97: PIX Integrado GPOS sem Tipo de chave PIX e Chave PIX. Uma vez só (marca pixGposSemChaveV11297)
    if (!cfg.pixGposSemChaveV11297) {
      const sec = cfg.secoes.find(x => x.id === 'pix') || cfg.secoes.find(x => /^\s*pix\s*$/i.test(x.titulo || ''));
      const cs = sec && sec.campos, i0 = cs ? cs.findIndex(c => c.tipo === 'simnao' && /gpos/i.test(c.label || '')) : -1;
      if (i0 >= 0) {
        const sai = [];
        for (let j = i0 + 1; j < cs.length; j++) { const c = cs[j]; if (c.solto || c.tipo === 'simnao') break; if (/tipo\s+de\s+chave/i.test(c.label || '') || /^\s*chave\s+pix\s*$/i.test(c.label || '')) sai.push(c); }
        if (sai.length) { const fica = cs.filter(c => !sai.includes(c)); cs.length = 0; cs.push(...fica); cfg.pixGposSemChaveMudou = true; }
      }
      cfg.pixGposSemChaveV11297 = true;
    }
    // 1.12.06.008: Pix Argo (Verde Card) no bloco PIX, logo depois do grupo do PIX Integrado GPOS (antes de outro Sim / Não ou campo
    // solto que o ADM tenha posto); sem GPOS, no fim do bloco. Uma vez só (marca pixArgoV1120608): se o ADM mudar e publicar, fica
    if (!cfg.pixArgoV1120608) {
      const sec = cfg.secoes.find(x => x.id === 'pix') || cfg.secoes.find(x => /^\s*pix\s*$/i.test(x.titulo || ''));
      const cs = sec && sec.campos;
      if (cs && !cs.some(c => /pix\s+argo|verde\s*card/i.test(c.label || '') && c.tipo === 'simnao')) {
        const chaves = new Set(cfg.secoes.flatMap(x => (x.campos || []).map(c => c.k)));
        let k = 'pixArgo', n = 2; while (chaves.has(k)) k = 'pixArgo' + n++;
        const i0 = cs.findIndex(c => c.tipo === 'simnao' && /gpos/i.test(c.label || ''));
        let fim = cs.length;
        if (i0 >= 0) { for (let j = i0 + 1; j < cs.length; j++) if (cs[j].solto || cs[j].tipo === 'simnao') { fim = j; break; } }
        cs.splice(fim, 0, ...PIX_ARGO(k));
        cfg.pixArgoMudou = true;
      }
      cfg.pixArgoV1120608 = true;
    }
    // 1.12.08.010: Conciliação de Cartões com mais de um adquirente. "Vai ter Conciliação de Cartões?" vira lista (como o PDV
    // Móvel): com Sim, o Adquirente vira linhas e "+ Adicionar adquirente" lança mais um. A 1ª linha usa a chave de sempre, então
    // o adquirente já escolhido continua. "Adquirente Principal" passa a ser "Adquirente". Uma vez só (marca concAdqListaV1120810):
    // se o ADM desmarcar e publicar, fica como ele deixou
    if (!cfg.concAdqListaV1120810) {
      const s = cfg.secoes.find(x => /concilia/i.test(x.titulo || '') && /cart/i.test(x.titulo || '')) || cfg.secoes.find(x => /concilia/i.test(x.titulo || ''));
      const cs = (s && s.campos) || [], i = cs.findIndex(c => c.tipo === 'simnao' && /concilia/i.test(c.label || ''));
      const adq = i >= 0 ? cs[i + 1] : null, prox = i >= 0 ? cs[i + 2] : null;
      // só quando o Adquirente é o único campo do grupo do Sim (outro campo logo depois também viraria linha)
      const sozinho = !prox || prox.solto || ['simnao', 'anexo', 'arquivo', 'nota', 'titulo', 'multicond'].includes(prox.tipo) || prox.seSim || prox.seNao || prox.seOpcao;
      if (adq && sozinho && !cs[i].lista && /adquirente/i.test(adq.label || '') && adq.tipo !== 'simnao' && adq.tipo !== 'nota' && !adq.solto) {
        cs[i].lista = true; cs[i].abre = true;
        if (/^\s*adquirente\s+principal\s*$/i.test(adq.label || '')) adq.label = 'Adquirente';
        cfg.concAdqMudou = true;
      }
      cfg.concAdqListaV1120810 = true;
    }
    // 1.12.08.010: Contato do cliente na Conciliação de Cartões (como o Contato Cliente: TEF / PIX): nome e telefone obrigatórios,
    // e-mail opcional, com a sugestão "Contatos já informados" (contatos de outras etapas) embaixo do nome. Só aparecem com Sim em
    // "Vai ter Conciliação de Cartões?" (seSim, que também os deixa fora das linhas de adquirente). Uma vez só (marca concContatoV1120810)
    if (!cfg.concContatoV1120810) {
      const s = cfg.secoes.find(x => /concilia/i.test(x.titulo || '') && /cart/i.test(x.titulo || '')) || cfg.secoes.find(x => /concilia/i.test(x.titulo || ''));
      const cs = (s && s.campos) || [], sn = cs.find(c => c.tipo === 'simnao' && /concilia/i.test(c.label || ''));
      if (sn && !cs.some(c => /contato/i.test(c.label || '') && c.tipo !== 'simnao')) {
        const chaves = new Set(cfg.secoes.flatMap(x => (x.campos || []).map(c => c.k)));
        const nova = base => { let k = base, n = 2; while (chaves.has(k)) k = base + n++; chaves.add(k); return k; };
        const se = [sn.k];
        cs.push(
          { k: nova('concContatoTit'), label: 'Contato do cliente', tipo: 'titulo', show: true, seSim: se },
          { k: nova('concContatoNome'), label: 'Nome do contato', tipo: 'texto', req: true, show: true, seSim: se },
          { k: nova('concContatoFone'), label: 'Telefone / WhatsApp', tipo: 'telefone', req: true, show: true, seSim: se },
          { k: nova('concContatoEmail'), label: 'E-mail', tipo: 'email', req: false, show: true, seSim: se });
        cfg.concAdqMudou = true;
      }
      cfg.concContatoV1120810 = true;
    }
    // 1.12.08.011: o Contato do cliente da Conciliação de Cartões vira um bloco próprio no topo do item, como o "Contato Cliente:
    // TEF / PIX" (pedido do Diego: mesmo modelo da TEF / PIX). Os campos da 1.12.08.010 saem de dentro do bloco da Conciliação com
    // as mesmas chaves (o que já foi preenchido continua) e continuam só com Sim em "Vai ter Conciliação de Cartões?".
    // Uma vez só (marca concContatoBlocoV1120811): se o ADM mudar e publicar, fica como ele deixou
    if (!cfg.concContatoBlocoV1120811) {
      const L = cfg.secoes, s = L.find(x => /concilia/i.test(x.titulo || '') && /cart/i.test(x.titulo || '')) || L.find(x => /concilia/i.test(x.titulo || '') && x.id !== 'contatoConc');
      const cs = (s && s.campos) || [], sn = cs.find(c => c.tipo === 'simnao' && /concilia/i.test(c.label || ''));
      if (s && !L.some(x => x.id === 'contatoConc')) {
        const ehMeu = c => /^concContato(Tit|Nome|Fone|Email)\d*$/.test(c.k || '');
        const velhos = cs.filter(ehMeu), chaves = new Set(L.flatMap(x => (x.campos || []).map(c => c.k)));
        const nova = base => { let k = base, n = 2; while (chaves.has(k)) k = base + n++; chaves.add(k); return k; };
        const pega = (re, base) => velhos.find(c => re.test(c.k)) || { k: nova(base) };
        const se = sn ? { seSim: [sn.k] } : {};
        s.campos = cs.filter(c => !ehMeu(c));
        const alvo = s.setor && s.setor !== 'proprio' ? s.setor : (s.id || String(s.titulo).trim());
        const ct = { id: 'contatoConc', titulo: 'Contato Cliente: Conciliação de Cartões', topo: true, setor: alvo, campos: [
          { k: pega(/Nome/, 'concContatoNome').k, label: 'Nome do contato', tipo: 'texto', req: true, show: true, ...se },
          { k: pega(/Fone/, 'concContatoFone').k, label: 'Telefone / WhatsApp', tipo: 'telefone', req: true, show: true, ...se },
          { k: pega(/Email/, 'concContatoEmail').k, label: 'E-mail', tipo: 'email', req: false, show: true, ...se }
        ] };
        if (s.porFilial === false) ct.porFilial = false;
        const ult = L.reduce((u, x, k) => x === s || x.setor === alvo ? k : u, -1);
        L.splice(ult + 1, 0, ct); cfg.concAdqMudou = true;
      }
      cfg.concContatoBlocoV1120811 = true;
    }
    // 1.12.08.012: Cartões Frota e PDV Móvel com uma imagem em cada linha de adquirente (pedido do Diego): campo anexo "naLinha"
    // no fim do grupo do Sim (vira parte de cada linha, com Escolher arquivos e Colar imagem). Não obrigatório. Uma vez só
    // (marca imgLinhaFrotaPdvV1120812): se o ADM tirar e publicar, fica como ele deixou
    if (!cfg.imgLinhaFrotaPdvV1120812) {
      const chaves = new Set(cfg.secoes.flatMap(x => (x.campos || []).map(c => c.k)));
      const nova = base => { let k = base, n = 2; while (chaves.has(k)) k = base + n++; chaves.add(k); return k; };
      const ehPdv = c => /pdv\s*m[oó]vel|tef\s*m[oó]vel/i.test(c.label || ''), ehFrota = c => /cart[oõ]es?\s*(de\s*)?frota/i.test(c.label || '');
      const quebra = x => x.solto || x.tipo === 'simnao' || ((x.tipo === 'anexo' || x.tipo === 'arquivo') && !x.naLinha) || ['nota', 'titulo', 'multicond'].includes(x.tipo) || x.seSim || x.seNao || x.seOpcao || x.naoBranca || x.bandTit;
      cfg.secoes.forEach(x => {
        const cs = x.campos || [];
        cs.slice().forEach(c => {
          if (c.tipo !== 'simnao' || !c.lista || !(ehPdv(c) || ehFrota(c))) return;
          const i = cs.indexOf(c); let fim = i + 1; while (fim < cs.length && !quebra(cs[fim])) fim++;
          if (fim === i + 1 || cs.slice(i + 1, fim).some(y => y.naLinha)) return;
          cs.splice(fim, 0, { k: nova(ehFrota(c) ? 'frotaImg' : 'pdvImg'), label: 'Imagem', tipo: 'anexo', req: false, show: true, naLinha: true, accept: '.png,.jpg,.jpeg,.webp,.gif,.pdf' });
          cfg.imgLinhaMudou = true;
        });
      });
      cfg.imgLinhaFrotaPdvV1120812 = true;
    }
    // 1.12.09.013: TEF Argo Link (pedido do Diego), logo depois do grupo do PDV Móvel, com as mesmas informações: Sim / Não
    // obrigatório e, com Sim, linhas com Quantos, Adquirente GPOS e Imagem (+ Adicionar). É cópia do grupo do PDV Móvel como
    // está publicado (mesmos rótulos, listas e obrigatórios), com chaves próprias. Uma vez só (marca tefArgoLinkV1120913):
    // se o ADM mudar ou apagar e publicar, fica como ele deixou
    if (!cfg.tefArgoLinkV1120913) {
      const copia = o => JSON.parse(JSON.stringify(o)), chaves = new Set(cfg.secoes.flatMap(x => (x.campos || []).map(c => c.k)));
      const nova = base => { let k = base, n = 2; while (chaves.has(k)) k = base + n++; chaves.add(k); return k; };
      const ehPdv = c => /pdv\s*m[oó]vel|tef\s*m[oó]vel/i.test(c.label || ''), ehLink = c => /argo\s*link/i.test(c.label || '');
      const quebra = x => x.solto || x.tipo === 'simnao' || ((x.tipo === 'anexo' || x.tipo === 'arquivo') && !x.naLinha) || ['nota', 'titulo', 'multicond'].includes(x.tipo) || x.seSim || x.seNao || x.seOpcao || x.naoBranca || x.bandTit;
      const base = d => d.tipo === 'anexo' || d.tipo === 'arquivo' ? 'argoLinkImg' : d.tipo === 'numero' || /quant|qtd/i.test(d.label || '') ? 'argoLinkQtd' : /adquirente/i.test(d.label || '') ? 'argoLinkAdq' : 'argoLinkCampo';
      if (!cfg.secoes.some(x => (x.campos || []).some(ehLink))) {
        const x = cfg.secoes.find(s => (s.campos || []).some(c => c.tipo === 'simnao' && ehPdv(c)));
        if (x) {
          const cs = x.campos, i = cs.findIndex(c => c.tipo === 'simnao' && ehPdv(c));
          let fim = i + 1; if (cs[i].lista) while (fim < cs.length && !quebra(cs[fim])) fim++;
          const sn = { ...copia(cs[i]), k: nova('tefArgoLink'), label: 'TEF Argo Link', abre: true };
          delete sn.simSeTem; delete sn.seSim; delete sn.seNao; delete sn.seOpcao;
          const deps = cs.slice(i + 1, fim).map(d => ({ ...copia(d), k: nova(base(d)) }));
          cs.splice(fim, 0, sn, ...deps);
          cfg.argoLinkMudou = true;
        }
      }
      cfg.tefArgoLinkV1120913 = true;
    }
    // 1.12.10.001: no Pix TEF Fixo, Tipo de chave PIX, Chave PIX, Client ID e Client Secret deixam de ser obrigatórios (pedido do
    // Diego). Pix TEF Fixo (Sim / Não) e Integrador PIX continuam obrigatórios. Só no grupo do Pix TEF Fixo (antes do PIX Integrado
    // GPOS). Uma vez só (marca pixDadosOpcV1121001): se o ADM voltar a marcar e publicar, fica como ele deixou
    if (!cfg.pixDadosOpcV1121001) {
      const sec = cfg.secoes.find(x => x.id === 'pix') || cfg.secoes.find(x => /^\s*pix\s*$/i.test(x.titulo || ''));
      const cs = (sec && sec.campos) || [], iG = cs.findIndex(c => c.tipo === 'simnao' && /gpos/i.test(c.label || ''));
      cs.slice(0, iG >= 0 ? iG : cs.length).forEach(c => {
        if (c.req && !/gpos/i.test(c.k || '') && (/tipo\s+de\s+chave/i.test(c.label || '') || /^\s*chave\s+pix\s*$/i.test(c.label || '') || /^\s*client\s*(id|secret)\s*$/i.test(c.label || ''))) {
          c.req = false; cfg.pixDadosOpcMudou = true;
        }
      });
      cfg.pixDadosOpcV1121001 = true;
    }
    // 1.12.10.003: TEF / PIX começa com "Vai ter TEF / PIX?" (Sim / Não, obrigatória, pedido do Diego). Com Não, os campos dos blocos
    // TEF e PIX (os do item TEF / PIX, fora APP de terceiros) não aparecem nem contam, e o cliente sai da lista de pendências do
    // setor TEF / PIX no TASK. "seTem": o campo só aparece com Sim nessa pergunta. "simSeTem": Pré TASK já salvo com o TEF Fixo
    // respondido conta como Sim. Uma vez só (marca tefPixTemV1121003): se o ADM mudar ou apagar e publicar, fica como ele deixou
    if (!cfg.tefPixTemV1121003) {
      const L = cfg.secoes, ehTem = c => c.tipo === 'simnao' && /^\s*vai\s+ter\s+tef/i.test(c.label || '');
      const tef = L.find(x => x.id === 'tef') || L.find(x => /\btef\b/i.test(x.titulo || '') && !/^\s*pix\s*$/i.test(x.titulo || ''));
      if (tef && (tef.campos || []).length && !L.some(x => (x.campos || []).some(ehTem))) {
        const chaves = new Set(L.flatMap(x => (x.campos || []).map(c => c.k)));
        let k = 'tefPixTem', n = 2; while (chaves.has(k)) k = 'tefPixTem' + n++;
        const alvo = [tef.id, String(tef.titulo || '').trim()].filter(Boolean), mesmoPref = s => (s.porFilial === false) === (tef.porFilial === false);
        const doItem = s => s === tef || (s.setor && alvo.includes(s.setor) && s.id !== 'appTerceiros' && !/\bapp\b|integra|concilia|boleto/i.test(s.titulo || '') && mesmoPref(s));
        L.filter(doItem).forEach(s => (s.campos || []).forEach(c => { c.seTem = k; }));
        const fixo = tef.campos.find(c => c.tipo === 'simnao' && /tef/i.test(c.label || '')) || tef.campos.find(c => c.tipo === 'simnao');
        tef.campos.unshift({ k, label: 'Vai ter TEF / PIX?', tipo: 'simnao', req: true, show: true, abre: false, ...(fixo ? { simSeTem: fixo.k } : {}) });
        cfg.tefPixTemMudou = true;
      }
      cfg.tefPixTemV1121003 = true;
    }
    // 1.12.10.018: o bloco de perguntas do item Integração (Posto é Bandeirado?, Qual bandeira…) passa a se chamar
    // "Integração Distribuidora" (pedido do Diego). Só o título do bloco: o item do menu continua Integração. Uma vez só
    // (marca integDistribV1121018): se o ADM mudar e publicar, fica como ele deixou
    if (!cfg.integDistribV1121018) {
      const n = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      const s = cfg.secoes.find(x => n(x.titulo) === 'integracao' && (x.campos || []).some(c => /bandeir/i.test(c.label || '')));
      if (s && !s.bloco) { s.bloco = 'Integração Distribuidora'; cfg.integDistribMudou = true; }
      // e a pergunta do setor "Vai ter integração de terceiros?" vira "Vai ter Integração?" (mesma chave: a resposta continua)
      cfg.secoes.forEach(x => (x.campos || []).forEach(c => { if (c.tipo === 'simnao' && /^\s*vai\s+ter\s+integra[cç][aã]o\s+de\s+terceiros\s*\?\s*$/i.test(c.label || '')) { c.label = 'Vai ter Integração?'; cfg.integDistribMudou = true; } }));
      cfg.integDistribV1121018 = true;
    }
    // 1.12.14: o Sim/Não do bloco APP de terceiros ("Vai ter integração de terceiros?") virou a pergunta do item inteiro
    // ("Vai ter Integração?", 1.12.10.018), e a lista "Quais APPs de terceiros?" ficou obrigatória sempre que o item tem
    // integração (pedido do Diego: tem que respeitar o Sim/Não). O bloco volta a ter Sim/Não próprio, "Vai ter APP de
    // terceiros?", logo antes da lista: com Sim a lista aparece e é obrigatória; com Não o bloco fica completo. "simSeTem":
    // quem já escolheu um app conta como Sim. Uma vez só (marca appTerceirosSimNaoV2)
    if (!cfg.appTerceirosSimNaoV2) {
      const s = cfg.secoes.find(x => x.id === 'appTerceiros'), cs = s && (s.campos || []);
      const ehSetor = c => c.tipo === 'simnao' && /^\s*vai\s+ter\s+integra/i.test(c.label || '');
      const i = cs ? cs.findIndex(c => c.tipo !== 'simnao' && c.tipo !== 'nota' && /app/i.test(c.label || '')) : -1;
      if (i >= 0 && !cs.slice(0, i).some(c => c.tipo === 'simnao' && !ehSetor(c))) {
        const c = cs[i], chaves = new Set(cfg.secoes.flatMap(x => (x.campos || []).map(y => y.k)));
        let k = 'appTerceirosUsa', n = 2; while (chaves.has(k)) k = 'appTerceirosUsa' + n++;
        c.req = true; delete c.solto;
        cs.splice(i, 0, { k, label: 'Vai ter APP de terceiros?', tipo: 'simnao', req: true, show: true, abre: true, simSeTem: c.k });
        cfg.appTerceirosV2Mudou = true;
      }
      cfg.appTerceirosSimNaoV2 = true;
    }
    // 1.12.11: CNPJ da contabilidade nunca é obrigatório (obrigatorio.js), em todos os setores
    if (window.sgCnpjContabOpc) window.sgCnpjContabOpc(cfg);
    return cfg;
  };
  // Valores dos campos de Cartões Frota que viraram um só (frotaJuntou, 1.12.33): Adquirente 1, 2 e 3 de cada linha passam a
  // ser linhas seguidas do campo que ficou, na mesma ordem (por filial também). Só mexe quando há valor nos campos que saíram
  window.pretaskJuntarValores = (cfg, v) => {
    if (!cfg || !v || !Array.isArray(cfg.frotaJuntou)) return v;
    const kL = (k, r) => r ? k + '__' + (r + 1) : k;
    cfg.frotaJuntou.forEach(j => {
      const ks = [j.alvo].concat(j.de || []), pres = new Set();
      Object.keys(v).forEach(key => ks.forEach(k => { const m = key.match(new RegExp('^(f\\d+__)?' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(__\\d+)?$')); if (m) pres.add(m[1] || ''); }));
      pres.forEach(pf => {
        if (!(j.de || []).some(k => Object.keys(v).some(key => key === pf + k || key.startsWith(pf + k + '__')) )) return;
        const vals = [];
        for (let r = 0; r < 200; r++) { let algum = false; ks.forEach(k => { const x = v[pf + kL(k, r)]; if (x != null) algum = true; if (String(x ?? '').trim()) vals.push(x); delete v[pf + kL(k, r)]; }); if (!algum && r > 0) break; }
        vals.forEach((x, r) => { v[pf + kL(j.alvo, r)] = x; });
      });
    });
    return v;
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
  window.ETAPA4_PADRAO.adqFrotaV11233 = true;
  window.ETAPA4_PADRAO.pixTefV11234 = true;
  window.ETAPA4_PADRAO.pixGposV11235 = true;
  window.ETAPA4_PADRAO.tefArgoLinkV1120913 = true;
  window.ETAPA4_PADRAO.tefPixTemV1121003 = true; // o padrão não tem o bloco TEF
  // Perguntas que aparecem no bloco Integração do Pré TASK quando "Qual bandeira" é a do grupo
  // Ipiranga (v295, regras passadas pelo Diego): pré-requisitos da Ipiranga, integrações, contato para treinamento quando
  // tem AMPM ou JETOIL, e INDICAR com Jetoil ativo na Argo e o acesso que a Ipiranga envia
  // 1.12.38: subtítulos (Pré-requisitos, Integrações, Formas de pagamento), aviso de pré-requisito pendente (só com Não),
  // responsável AMPM / JETOIL obrigatório e aviso do INDICAR (precisa do Jetoil ativo na Argo). Mesmas chaves de antes
  const IPIRANGA = () => [
    { k: 'pbIpTitPre', label: 'Pré-requisitos', tipo: 'titulo' },
    { k: 'pbIpNotaPre', label: 'Para ativar as integrações, o CNPJ precisa ter cadastro na Ipiranga e os aceites PPI e Conecta. Os cadastros e aceites são feitos com a Ipiranga (portal ou Consultor Ipiranga, que ajuda o posto se precisar). O Suporte Argo não solicita, só consulta se existem.', tipo: 'nota' },
    { k: 'pbIpCadastro', label: 'CNPJ tem cadastro na Ipiranga', tipo: 'simnao', req: true },
    { k: 'pbIpPpi', label: 'Aceite PPI', tipo: 'simnao', req: true },
    { k: 'pbIpConecta', label: 'Aceite Conecta', tipo: 'simnao', req: true },
    { k: 'pbIpNotaPend', label: 'Sem cadastro na Ipiranga, aceite PPI ou aceite Conecta, as integrações não são ativadas. Oriente o posto a resolver com a Ipiranga (portal ou Consultor Ipiranga).', tipo: 'nota', seNao: ['pbIpCadastro', 'pbIpPpi', 'pbIpConecta'] },
    { k: 'pbIpTitInteg', label: 'Integrações', tipo: 'titulo' },
    { k: 'pbIpPista', label: 'Integra PISTA', tipo: 'simnao', req: true },
    { k: 'pbIpAmpm', label: 'Integra AMPM', tipo: 'simnao', req: true },
    { k: 'pbIpJetoil', label: 'Integra JETOIL', tipo: 'simnao', req: true },
    { k: 'pbIpRespNome', label: 'Responsável no posto por promoções e vínculo de produtos (AMPM / JETOIL)', tipo: 'texto', req: true, ph: 'Nome, para agendarmos o treinamento', seSim: ['pbIpAmpm', 'pbIpJetoil'] },
    { k: 'pbIpRespFone', label: 'Telefone / WhatsApp do responsável', tipo: 'telefone', req: true, seSim: ['pbIpAmpm', 'pbIpJetoil'] },
    { k: 'pbIpIndicar', label: 'Integra INDICAR', tipo: 'simnao', req: true },
    { k: 'pbIpJetoilAtivo', label: 'Tem Jetoil ativo na Argo (necessário para o INDICAR)', tipo: 'simnao', req: true, seSim: 'pbIpIndicar' },
    { k: 'pbIpIndicarAcesso', label: 'Acesso do Indicar (a Ipiranga disponibiliza)', tipo: 'texto', req: false, ph: 'Acesso enviado pela Ipiranga', seSim: 'pbIpIndicar' },
    { k: 'pbIpNotaIndicar', label: 'O INDICAR só funciona com o Jetoil ativo na Argo. O acesso do Indicar é a Ipiranga que disponibiliza.', tipo: 'nota', seSim: 'pbIpIndicar' },
    { k: 'pbIpTitPag', label: 'Formas de pagamento', tipo: 'titulo' },
    { k: 'pbIpProFrotas', label: 'Integra PRO FROTAS', tipo: 'simnao', req: true },
    { k: 'pbIpKmv', label: 'Integra KMV', tipo: 'simnao', req: true },
    { k: 'pbIpNotaFluxo', label: 'Depois: o Suporte consulta os aceites (Postman). Com tudo ok, baixamos a carga de produtos (cerca de 24h) e ativamos as integrações na unidade de negócio.', tipo: 'nota' }
  ];
  // Shell (1.12.36, regras passadas pelo Diego): ShellBox depende do aceite no portal CsOnline (só o posto acessa e solicita);
  // Shell Select / Café pede o responsável por promoções e vínculo de produtos e o IBM da loja; prazo de 3 dias para a carga de
  // produtos, maior quando é rede nova na Shell
  const SHELL = () => [
    { k: 'pbShellNotaBox', label: 'ShellBox: a ativação depende do aceite no portal CsOnline. Só o posto tem acesso ao portal e é ele quem solicita o aceite com o PDV Argo. O Suporte Argo não acessa esse portal.', tipo: 'nota' },
    { k: 'pbShellBox', label: 'Integra ShellBox', tipo: 'simnao', req: true },
    { k: 'pbShellCsOnline', label: 'Posto já solicitou o aceite do PDV Argo no CsOnline?', tipo: 'simnao', req: true, seSim: 'pbShellBox' },
    { k: 'pbShellNotaCs', label: 'Sem o aceite no CsOnline a integração ShellBox não é ativada. Oriente o posto a solicitar o aceite do PDV Argo no portal.', tipo: 'nota', seNao: 'pbShellCsOnline' },
    { k: 'pbShellNotaSelect', label: 'Shell Select / Café (conveniência): a ativação precisa do contato do responsável por promoções e vínculo de produtos e do IBM da loja. A Argo precisa de 3 dias para pedir a carga de produtos à Shell e baixar no cliente. Rede nova: a Shell precisa enviar a carga de produtos antes, e isso demora mais.', tipo: 'nota' },
    { k: 'pbShellSelect', label: 'Integra Shell Select/Café', tipo: 'simnao', req: true },
    { k: 'pbShellRespNome', label: 'Responsável por promoções e vínculo de produtos', tipo: 'texto', req: true, ph: 'Nome do responsável', seSim: 'pbShellSelect' },
    { k: 'pbShellRespFone', label: 'Telefone / WhatsApp do responsável', tipo: 'telefone', req: true, seSim: 'pbShellSelect' },
    { k: 'pbShellIbm', label: 'IBM da loja', tipo: 'texto', req: true, ph: 'Código IBM da loja', seSim: 'pbShellSelect' },
    { k: 'pbShellRedeNova', label: 'É rede nova na Shell?', tipo: 'simnao', req: true, seSim: 'pbShellSelect' },
    { k: 'pbShellNotaRede', label: 'Rede nova: a Shell precisa enviar a carga de produtos antes. Combine com o cliente um prazo maior que os 3 dias de costume.', tipo: 'nota', seSim: 'pbShellRedeNova' }
  ];
  // Petrobras (1.12.37, regras passadas pelo Diego): BrMania pede o responsável por promoções e vínculo (produto sem vínculo trava
  // no PDV quando as transmissões começam); Premmia pede o SAP da pista e a virada depende do posto estar abastecendo;
  // Lubrax+ não tem API: arquivo .txt de Relatórios > Mercadorias a terceiros, importado no portal Lubrax
  const PETROBRAS = () => [
    { k: 'pbBrNotaMania', label: 'BrMania: a ativação precisa do contato do responsável pelas promoções e pelo vínculo de produtos. Quando as transmissões começam, produto sem vínculo trava no PDV, então alguém no posto precisa estar ciente disso desde o início da integração.', tipo: 'nota' },
    { k: 'pbBrMania', label: 'Integra BrMania', tipo: 'simnao', req: true },
    { k: 'pbBrRespNome', label: 'Responsável por promoções e vínculo de produtos', tipo: 'texto', req: true, ph: 'Nome do responsável', seSim: 'pbBrMania' },
    { k: 'pbBrRespFone', label: 'Telefone / WhatsApp do responsável', tipo: 'telefone', req: true, seSim: 'pbBrMania' },
    { k: 'pbBrVinculoCiente', label: 'Responsável ciente de que produto sem vínculo trava no PDV?', tipo: 'simnao', req: true, seSim: 'pbBrMania' },
    { k: 'pbBrNotaPremmia', label: 'Premmia: a ativação precisa do SAP da pista (código de contrato com a Petrobras). Depois de ativada, a virada depende do Premmia: o posto precisa estar abastecendo para que eles recebam as informações.', tipo: 'nota' },
    { k: 'pbBrPremmia', label: 'Integra Premmia', tipo: 'simnao', req: true },
    { k: 'pbBrSap', label: 'SAP da pista (código de contrato Petrobras)', tipo: 'texto', req: true, ph: 'Código SAP', seSim: 'pbBrPremmia' },
    { k: 'pbBrNotaVirada', label: 'Avise o cliente: a virada para o Premmia só acontece depois que o posto já está abastecendo com a integração ativa.', tipo: 'nota', seSim: 'pbBrPremmia' },
    { k: 'pbBrNotaLubrax', label: 'Lubrax+: não há integração por API. O posto extrai um arquivo .txt no PDV Argo (Relatórios > Mercadorias a terceiros) e importa no portal Lubrax.', tipo: 'nota' },
    { k: 'pbBrLubrax', label: 'Integra Lubrax+', tipo: 'simnao', req: true },
    { k: 'pbBrLubraxCiente', label: 'Cliente ciente de que a importação no portal Lubrax é manual (arquivo .txt)?', tipo: 'simnao', req: true, seSim: 'pbBrLubrax' }
  ];
  // Rodoil (1.12.39, regra passada pelo Diego): a própria TriShop encaminha a solicitação e as credenciais para a ativação.
  // RodoilPró ainda sem regra (só a pergunta)
  // 1.12.44: as credenciais passam pelo posto (a TriShop envia ao posto, que repassa à Argo); campo para colar as credenciais
  const RODOIL = () => [
    { k: 'pbRodoilNotaTri', label: 'TriShop: a própria TriShop envia a solicitação e as credenciais para a ativação ao posto, e o posto repassa à Argo.', tipo: 'nota' },
    { k: 'pbRodoilTriShop', label: 'Integra TriShop', tipo: 'simnao', req: true },
    { k: 'pbRodoilTriCred', label: 'Posto já recebeu a solicitação e as credenciais da TriShop?', tipo: 'simnao', req: true, seSim: 'pbRodoilTriShop' },
    { k: 'pbRodoilTriCredenciais', label: 'Credenciais da TriShop', tipo: 'textolongo', req: false, ph: 'Cole aqui as credenciais que a TriShop enviou ao posto', seSim: 'pbRodoilTriShop' },
    { k: 'pbRodoilNotaTriPend', label: 'Aguardando a TriShop. Oriente o posto a pedir à TriShop a solicitação e as credenciais e a repassá-las à Argo.', tipo: 'nota', seNao: 'pbRodoilTriCred' },
    { k: 'pbRodoilPro', label: 'Integra RodoilPró', tipo: 'simnao', req: true }
  ];
  // Charrua (1.12.40, regra passada pelo Diego): depende do parceiro, a própria Charrua envia as credenciais; no PDV fica em Voucher
  const CHARRUA = () => [
    { k: 'pbCharruaNota', label: 'A ativação depende do parceiro: a própria Charrua envia as credenciais para a Argo. No PDV, a integração fica disponível em Voucher.', tipo: 'nota' },
    { k: 'pbCharrua', label: 'Integra Charrua', tipo: 'simnao', req: true },
    { k: 'pbCharruaCred', label: 'Charrua já enviou as credenciais?', tipo: 'simnao', req: true, seSim: 'pbCharrua' },
    { k: 'pbCharruaNotaPend', label: 'Aguardando a Charrua. Oriente o posto a pedir à Charrua que envie as credenciais para a Argo.', tipo: 'nota', seNao: 'pbCharruaCred' }
  ];
  // Petronas (1.12.43): mesma regra da Charrua, passada pelo Diego. Depende do parceiro, a própria Petronas envia as credenciais;
  // no PDV fica em Voucher
  const PETRONAS = () => [
    { k: 'pbPetronasNota', label: 'A ativação depende do parceiro: a própria Petronas envia as credenciais para a Argo. No PDV, a integração fica disponível em Voucher.', tipo: 'nota' },
    { k: 'pbPetronas', label: 'Integra Petronas', tipo: 'simnao', req: true },
    { k: 'pbPetronasCred', label: 'Petronas já enviou as credenciais?', tipo: 'simnao', req: true, seSim: 'pbPetronas' },
    { k: 'pbPetronasNotaPend', label: 'Aguardando a Petronas. Oriente o posto a pedir à Petronas que envie as credenciais para a Argo.', tipo: 'nota', seNao: 'pbPetronasCred' }
  ];
  window.PERGUNTAS_BANDEIRA_PADRAO = () => [{ bandeira: 'Ipiranga', campos: IPIRANGA() }, { bandeira: 'Petrobras', campos: PETROBRAS() }, { bandeira: 'Shell', campos: SHELL() }, { bandeira: 'Rodoil', campos: RODOIL() }, { bandeira: 'Charrua', campos: CHARRUA() }, { bandeira: 'Petronas', campos: PETRONAS() }];
  window.ETAPA4_PADRAO.perguntasBandeira = window.PERGUNTAS_BANDEIRA_PADRAO();
  window.ETAPA4_PADRAO.perguntasBandeiraV292 = true;
  window.ETAPA4_PADRAO.perguntasShellV293 = true;
  window.ETAPA4_PADRAO.perguntasRodoilV294 = true;
  window.ETAPA4_PADRAO.perguntasIpirangaV295 = true;
  window.ETAPA4_PADRAO.perguntasCharruaV296 = true;
  window.ETAPA4_PADRAO.perguntasPetronasV296 = true;
  window.ETAPA4_PADRAO.perguntasBandReqV11226 = true;
  window.ETAPA4_PADRAO.perguntasShellV11236 = true;
  window.ETAPA4_PADRAO.perguntasPetrobrasV11237 = true;
  window.ETAPA4_PADRAO.perguntasIpirangaV11238 = true;
  window.ETAPA4_PADRAO.perguntasRodoilV11239 = true;
  window.ETAPA4_PADRAO.perguntasCharruaV11240 = true;
  window.ETAPA4_PADRAO.perguntasPetronasV11243 = true;
  window.ETAPA4_PADRAO.perguntasTriShopV11244 = true;
  window.ETAPA4_PADRAO.pixColunasV11245 = true;
  window.ETAPA4_PADRAO.pixClientV11246 = true;
  window.ETAPA4_PADRAO.pixGposListaV11247 = true;
  window.ETAPA4_PADRAO.pixArgoV1120608 = true;
})();
