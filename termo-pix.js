/* Termo de Responsabilidade e Adesão – PIX em TEF (SiTef – Software Express), 1.12.91.
   Texto do modelo do Diego (TERMO_DE_ADESÃO_PIX_TEFF.docx), com os dados do cliente preenchidos.
   Usado no Pré TASK (botão de envio e PDF assinado) e na página pública termo-pix.html (leitura, assinatura e PDF).
   d = { cliente: { razao, cnpj, endereco, numero, bairro, cidade, uf }, aceite: { nome, cpf, emCliente, fuso, ip, local, navegador, hash }, id } */
(function () {
  const ARGO = { razao: 'ARGO SISTEMAS LTDA', cnpj: '24.961.335/0001-34', sede: 'Rua Domingos Oliva dos Santos, 90, Oitavo Andar, Bairro Sanvitto, Caxias do Sul – RS', rep: 'Allan Cherri Gomes de Souza', repCpf: '038.562.560-08' };
  const s = v => String(v == null ? '' : v).trim();
  const enderecoTxt = c => {
    const rua = s(c.endereco), num = s(c.numero), loc = [s(c.cidade), s(c.uf)].filter(Boolean).join(' - ');
    return [rua + (num ? ', n° ' + num : ''), s(c.bairro) ? 'Bairro ' + s(c.bairro) : '', loc].filter(Boolean).join(', ');
  };
  // Blocos do termo: t = tipo (tit, p, cl = cláusula, li = item de lista)
  // 1.12.93: dois modelos: tef (Pix TEF Fixo, SiTef – Software Express) e gpos (PIX Integrado GPOS, PDV móvel)
  const gpos = d => !!d && d.tipo === 'gpos';
  const nomeTermo = d => gpos(d) ? 'Termo de adesão PIX PDV móvel (GPOS)' : 'Termo de adesão PIX TEF (SiTef – Software Express)';
  function blocos(d) {
    const c = (d && d.cliente) || {}, g = gpos(d), sist = g ? 'PDV móvel' : 'TEF';
    return [
      { t: 'tit', x: g ? 'TERMO DE RESPONSABILIDADE E ADESÃO – USO DE PAGAMENTO VIA PIX EM PDV MÓVEL' : 'TERMO DE RESPONSABILIDADE E ADESÃO – USO DE PAGAMENTO VIA PIX EM TEF (SITEF – SOFTWARE EXPRESS)' },
      { t: 'p', x: 'Pelo presente instrumento particular, de um lado:' },
      { t: 'p', x: `${ARGO.razao}, pessoa jurídica de direito privado, inscrita no CNPJ sob nº ${ARGO.cnpj}, com sede em ${ARGO.sede}, doravante denominada simplesmente “ARGO SISTEMAS”, neste ato representada por ${ARGO.rep}, CPF ${ARGO.repCpf}, conforme procuração.` },
      { t: 'p', x: 'e, de outro lado,' },
      { t: 'p', x: `${s(c.razao).toUpperCase() || 'RAZÃO SOCIAL'}, pessoa jurídica inscrita no CNPJ sob nº ${s(c.cnpj) || '—'}, com sede/endereço em ${enderecoTxt(c) || '—'}, doravante denominada simplesmente “CLIENTE”;` },
      { t: 'p', x: 'têm entre si justo e acordado o presente Termo de Responsabilidade e Adesão, que se regerá pelas cláusulas e condições abaixo:' },
      { t: 'cl', x: 'CLÁUSULA 1 – OBJETO' },
      { t: 'p', x: '1.1. O presente instrumento tem por objeto a formalização da ativação e utilização da funcionalidade de recebimento de pagamentos via PIX no sistema de ' + (g ? 'PDV móvel' : 'TEF (Sitef - Software Express)') + ' disponibilizado pela ARGO SISTEMAS.' },
      { t: 'cl', x: 'CLÁUSULA 2 – RESPONSABILIDADE DO CLIENTE' },
      { t: 'p', x: '2.1. O CLIENTE declara estar ciente de que a utilização do meio de pagamento PIX é de sua exclusiva responsabilidade.' },
      { t: 'p', x: '2.2. Compete exclusivamente ao CLIENTE:' },
      ...['a administração, controle e conferência dos valores recebidos;', 'a gestão das chaves PIX utilizadas;', 'a conciliação financeira das transações;', 'o acompanhamento dos recebimentos junto à instituição financeira.'].map(x => ({ t: 'li', x })),
      { t: 'cl', x: 'CLÁUSULA 3 – LIMITAÇÃO DE RESPONSABILIDADE DA ARGO SISTEMAS' },
      { t: 'p', x: '3.1. A ARGO SISTEMAS não realiza a gestão financeira das transações efetuadas via PIX.' },
      { t: 'p', x: '3.2. A ARGO SISTEMAS não possui acesso a:' },
      ...['contas bancárias do CLIENTE;', 'extratos financeiros;', ...(g ? ['chaves PIX;'] : []), 'dados de transações realizadas junto às instituições financeiras.'].map(x => ({ t: 'li', x })),
      { t: 'p', x: '3.3. A ARGO SISTEMAS não se responsabiliza, em hipótese alguma, por:' },
      ...['divergências de valores recebidos;', 'falhas, instabilidades ou indisponibilidades de instituições financeiras;', 'não confirmação de pagamentos;', 'erros de envio ou recebimento de valores;', 'fraudes, estornos ou transações indevidas;', 'dificuldades na identificação, rastreamento ou localização de transações;', 'quaisquer prejuízos financeiros decorrentes do uso do PIX.'].map(x => ({ t: 'li', x })),
      { t: 'cl', x: 'CLÁUSULA 4 – SUPORTE E INTERMEDIAÇÃO' },
      { t: 'p', x: '4.1. O CLIENTE declara ciência de que qualquer inconsistência, erro ou problema relacionado às transações via PIX deverá ser tratado diretamente com a instituição financeira responsável.' },
      { t: 'p', x: '4.2. A ARGO SISTEMAS não possui obrigação de:' },
      ...['suporte financeiro;', 'verificação de transações;', 'intermediação junto a bancos ou instituições de pagamento.'].map(x => ({ t: 'li', x })),
      { t: 'cl', x: 'CLÁUSULA 5 – ACEITE E VIGÊNCIA' },
      { t: 'p', x: '5.1. A ativação da funcionalidade PIX no sistema de ' + sist + ' implica na aceitação integral e irretratável dos termos deste instrumento.' },
      { t: 'p', x: '5.2. O presente termo entra em vigor na data de sua assinatura eletrônica e permanecerá válido enquanto o CLIENTE utilizar a funcionalidade.' },
      { t: 'cl', x: 'CLÁUSULA 6 – VALIDADE JURÍDICA DA ASSINATURA DIGITAL' },
      { t: 'p', x: '6.1. As partes concordam que este documento poderá ser assinado eletronicamente, nos termos da Medida Provisória nº 2.200-2/2001, sendo consideradas válidas e eficazes as assinaturas realizadas por meio de plataformas digitais.' },
      { t: 'p', x: '6.2. As partes reconhecem a autenticidade, integridade e validade jurídica do presente instrumento em formato eletrônico.' },
      { t: 'cl', x: 'CLÁUSULA 7 – DISPOSIÇÕES GERAIS' },
      { t: 'p', x: '7.1. Este termo obriga as partes e seus sucessores, a qualquer título.' },
      { t: 'p', x: '7.2. A eventual tolerância de uma das partes quanto ao descumprimento de qualquer cláusula não implicará em novação ou renúncia de direito.' },
      { t: 'cl', x: 'CLÁUSULA 8 – FORO' },
      { t: 'p', x: '8.1. Fica eleito o foro da comarca de CAXIAS DO SUL - RS, com renúncia de qualquer outro, por mais privilegiado que seja, para dirimir quaisquer dúvidas oriundas deste instrumento.' },
      { t: 'cl', x: 'ASSINATURA ELETRÔNICA' },
      { t: 'p', x: 'E, por estarem justas e contratadas, as partes firmam o presente instrumento em formato eletrônico.' }
    ];
  }
  const dataHora = a => { if (!a || !a.emCliente) return ''; const d = new Date(a.emCliente); try { return d.toLocaleString('pt-BR', { timeZone: a.fuso || undefined, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }).replace(',', ' às'); } catch (e) { return d.toLocaleString('pt-BR'); } };
  // Faltas que impedem gerar o termo (dados do cliente)
  const faltas = c => { c = c || {}; const f = []; if (!s(c.razao)) f.push('razão social'); if (String(c.cnpj || '').replace(/\D/g, '').length !== 14) f.push('CNPJ'); if (!s(c.endereco)) f.push('endereço'); if (!s(c.cidade)) f.push('cidade'); return f; };

  function pdf(d) {
    const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const W = 210, H = 297, M = 20, LW = W - 2 * M; let y = 22;
    const nova = () => { doc.addPage(); y = 22; };
    const txt = (t, sz, bold, gap, x0) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(sz); const l = doc.splitTextToSize(t, LW - (x0 || 0)); l.forEach(li => { if (y > H - 22) nova(); doc.text(li, M + (x0 || 0), y); y += sz * 0.45; }); y += gap; };
    doc.setTextColor(30, 30, 30);
    blocos(d).forEach(b => {
      if (b.t === 'tit') { txt(b.x, 12, true, 4); }
      else if (b.t === 'cl') { y += 2; txt(b.x, 10.5, true, 1.5); }
      else if (b.t === 'li') { if (y > H - 22) nova(); doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.text('•', M + 3, y); txt(b.x, 10, false, 0.6, 8); }
      else txt(b.x, 10, false, 2.2);
    });
    const a = d.aceite || {}, c = d.cliente || {};
    if (y > H - 80) nova(); y += 6;
    const col = (LW - 12) / 2, xs = [M, M + col + 12], y0 = y;
    const lado = (x, linhas) => { let yy = y0; doc.setDrawColor(27, 43, 74); doc.setLineWidth(0.4); doc.line(x, yy + 12, x + col, yy + 12); yy += 17; linhas.forEach(([t, b]) => { doc.setFont('helvetica', b ? 'bold' : 'normal'); doc.setFontSize(b ? 9.6 : 8.6); const l = doc.splitTextToSize(t, col); doc.text(l, x, yy); yy += l.length * 4.2; }); return yy; };
    const assin = (x, nome) => { doc.setFont('times', 'italic'); doc.setFontSize(15); doc.setTextColor(27, 43, 74); doc.text(nome, x + col / 2, y0 + 10, { align: 'center' }); doc.setTextColor(30, 30, 30); };
    assin(xs[0], ARGO.rep); if (a.nome) assin(xs[1], a.nome);
    const y1 = lado(xs[0], [[ARGO.razao + '.', true], ['PP. ' + ARGO.rep], ['CNPJ ' + ARGO.cnpj]]);
    const y2 = lado(xs[1], [[s(c.razao).toUpperCase() || 'CLIENTE', true], ['Responsável: ' + (a.nome || '—') + (a.cpf ? ' · CPF ' + a.cpf : '')], ['Data: ' + (a.emCliente ? new Date(a.emCliente).toLocaleDateString('pt-BR', { timeZone: a.fuso || undefined }) : '—')]]);
    y = Math.max(y1, y2) + 8;
    if (a.hash) {
      if (y > H - 50) nova();
      doc.setFillColor(231, 244, 236); doc.setDrawColor(191, 227, 205); const linhas = [
        `Assinado eletronicamente por ${a.nome}${a.cpf ? ', CPF ' + a.cpf : ''}, em nome de ${s(c.razao).toUpperCase()}, em ${dataHora(a)}${a.fuso ? ' (' + a.fuso + ')' : ''}.`,
        `IP ${a.ip || 'não identificado'}${a.local ? ' · ' + a.local : ''}${a.navegador ? ' · ' + String(a.navegador).slice(0, 90) : ''}`,
        `Hash de integridade (SHA-256): ${a.hash}`];
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.2);
      const ls = linhas.flatMap(t => doc.splitTextToSize(t, LW - 8)); const h = ls.length * 3.8 + 9;
      doc.roundedRect(M, y, LW, h, 2, 2, 'FD'); doc.setTextColor(31, 122, 70); doc.setFont('helvetica', 'bold'); doc.text('ASSINATURA ELETRÔNICA', M + 4, y + 5.5);
      doc.setFont('helvetica', 'normal'); doc.setTextColor(40, 40, 40); doc.text(ls, M + 4, y + 10); y += h + 4;
    }
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(140, 140, 140); doc.text(`${nomeTermo(d)} · ${s(c.razao)} · página ${i} de ${n}`, W / 2, H - 10, { align: 'center' }); }
    return doc;
  }
  window.TermoPix = { blocos, pdf, faltas, enderecoTxt, dataHora, nomeTermo, ARGO };
})();
