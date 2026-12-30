// Gera o PDF do contrato (Etapa 3) a partir do texto já preenchido.
// Linha começando com "# " vira título; linha em branco separa parágrafos.
// marca: marca d'água publicada em Parâmetros Contrato ({ img, w, h, opac, tam }), clarinha no centro de cada página.
// Reduz a marca d'água uma vez (assíncrono, guarda em window.__marcaMenor) para o PDF ficar leve
window.contratoPdfPreparar = function (marca) {
  const img = marca && marca.img; if (!img || !/^data:image\//i.test(img)) return Promise.resolve();
  if (window.__marcaMenor && window.__marcaMenor.de === img) return Promise.resolve();
  return new Promise(ok => {
    const im = new Image();
    im.onload = () => { try { const L = 700; let out = img;
      if (im.naturalWidth > L) { const c = document.createElement('canvas'); c.width = L; c.height = Math.max(1, Math.round(im.naturalHeight * L / im.naturalWidth)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); out = c.toDataURL('image/png'); }
      window.__marcaMenor = { de: img, img: out }; } catch (e) {} ok(); };
    im.onerror = () => ok(); im.src = img;
  });
};
// 1.12.10.050: cabeçalho claro igual ao da proposta.
// O logo da revenda continua só na proposta, não entra no contrato.
// 1.12.10.052: o contrato usa sempre o logo horizontal roxo oficial da Argo (abaixo), e não o logo dos Parâmetros
window.CONTRATO_LOGO_ARGO = { src: 'data:image/png;base64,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', w: 480, h: 188 };
window.contratoPdfLogo = () => Promise.resolve(); // o logo fixo já vem recortado e roxo: nada a preparar
window.contratoPdf = function ({ titulo, texto, numero, aceite, marca }) { // logo/logoW/logoH de quem chama são ignorados
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, H = 297, M = 18, R = W - M, LW = W - 2 * M;
  const safe = s => String(s ?? '').replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/ /g, ' ').replace(/\t/g, '    ');
  const font = (st = 'normal', sz = 10) => { doc.setFont('helvetica', st); doc.setFontSize(sz); };
  const txt = [25, 25, 25];
  let y = 0;

  // Marca d'água: desenhada no começo de cada página, antes do texto, para ficar por baixo dele
  let md = marca && marca.img && /^data:image\/(png|jpe?g)/i.test(marca.img) ? marca : null;
  // 1.12.84: a marca d'água entra reduzida (no máx. 700 px), preparada antes por contratoPdfPreparar: o PNG grande deixava o PDF com mais de 2 MB
  if (md && window.__marcaMenor && window.__marcaMenor.de === md.img) md = { ...md, img: window.__marcaMenor.img };
  else if (md) window.contratoPdfPreparar(md);
  const marcaDagua = () => {
    if (!md) return;
    try {
      const iw = Number(md.w) || 1, ih = Number(md.h) || 1, tam = Math.min(0.9, Math.max(0.2, Number(md.tam) || 0.6));
      let w = W * tam, h = w * ih / iw; const hMax = H * 0.7; if (h > hMax) { h = hMax; w = h * iw / ih; }
      const op = Math.min(0.4, Math.max(0.03, Number(md.opac) || 0.1)), fmt = /^data:image\/png/i.test(md.img) ? 'PNG' : 'JPEG';
      doc.saveGraphicsState();
      if (doc.GState) doc.setGState(new doc.GState({ opacity: op }));
      doc.addImage(md.img, fmt, (W - w) / 2, (H - h) / 2, w, h, 'marcaDagua', 'FAST');
      doc.restoreGraphicsState();
    } catch (e) {}
  };

  // Cabeçalho claro, no padrão do da proposta (index.html, buildPdf): fundo branco, fio roxo Argo embaixo, logo horizontal roxo
  // da Argo no mesmo tamanho do da proposta, título em cinza chumbo
  const cabecalho = (t1, t2) => {
    doc.setFillColor(255, 255, 255); doc.rect(0, 0, W, 27, 'F'); doc.setFillColor(101, 44, 144); doc.rect(0, 27, W, 0.9, 'F');
    let tx = 12;
    try {
      const la = window.CONTRATO_LOGO_ARGO, ka = Math.min(30 / la.w, 16 / la.h), aw = la.w * ka, ah = la.h * ka;
      doc.addImage(la.src, 'PNG', 12, 13.5 - ah / 2, aw, ah, 'logoTopo', 'FAST'); tx = 12 + aw + 6; // x = 12, a margem da proposta
    } catch (e) {}
    doc.setTextColor(46, 46, 46); font('bold', 14); doc.text(safe(t1), tx, 12.5);
    doc.setTextColor(110, 110, 110); font('normal', 9); if (t2) doc.text(safe(t2), tx, 18.5);
    doc.setTextColor(...txt);
  };

  marcaDagua();
  cabecalho('Contrato', numero ? 'Proposta nº ' + numero : '');

  y = 39; doc.setTextColor(...txt);
  font('bold', 12.5);
  const tl = doc.splitTextToSize(safe(titulo || 'Contrato').toUpperCase(), LW);
  doc.text(tl, W / 2, y, { align: 'center' }); y += tl.length * 5.6 + 4;

  const ensure = h => { if (y + h > H - 16) { doc.addPage(); marcaDagua(); y = 18; } };
  const linhas = safe(texto).split(/\r?\n/);
  linhas.forEach((ln, i) => {
    const t = ln.trimEnd();
    if (!t.trim()) { y += 2.6; return; }
    if (/^#\s+/.test(t)) {
      font('bold', 10.2); const hl = doc.splitTextToSize(t.replace(/^#\s+/, ''), LW);
      ensure(hl.length * 4.6 + 8); y += 2.2; doc.text(hl, M, y); y += hl.length * 4.6 + 1; return;
    }
    font('normal', 9.6); const pl = doc.splitTextToSize(t, LW);
    pl.forEach(l => { ensure(4.6); doc.text(l, M, y); y += 4.4; });
  });

  const novas = !!(aceite && aceite.reg && aceite.reg.hash); // 1.12.83: com as páginas finais, o quadro curto não se repete
  if (aceite && !novas) {
    // Aceite em etapas (ctAceite): acrescenta documento, selfie, IP, local e o hash de integridade
    const r = aceite.reg;
    const al = r && r.porVendedor ? [ // 1.12.07.017: aceite simples registrado pelo vendedor
      `Aceite simples registrado pelo vendedor ${safe(r.porVendedor.nome || aceite.nome)}, em nome de ${safe(aceite.cliente || 'CONTRATANTE')}, em ${safe(aceite.em)}${r.responsavelCliente ? ', combinado com ' + safe(r.responsavelCliente) : ''}.`,
      'O vendedor confirmou que o cliente leu e concordou com o contrato. O cliente não abriu o link do contrato; sem documento, selfie e assinatura digital.',
      r.contratoSha256 ? `Hash do contrato (SHA-256): ${safe(r.contratoSha256)}` : ''
    ].filter(Boolean) : [
      `Contrato aceito por ${safe(aceite.nome)}${aceite.cargo ? ' (' + safe(aceite.cargo) + ')' : ''}, CPF ${safe(aceite.cpf || '')},`,
      `em nome de ${safe(aceite.cliente || 'CONTRATANTE')}, em ${safe(aceite.em)},`,
      'pelo link enviado pela Argo Sistemas, marcando a confirmação de leitura e concordância com todas as cláusulas.'
    ];
    if (r && r.porVendedor) { /* linhas acima */ }
    else if (r && r.simples) { // PROVISÓRIO aceite simples
      al.push('Aceite simples (provisório): sem conferência de documento, selfie e assinatura digital.');
      al.push(`IP ${safe(r.ip || 'não identificado')}${r.local ? ' · ' + safe(r.local) : ''}.`);
      al.push(`Hash de integridade (SHA-256): ${safe(r.hash)}`);
    } else if (r) {
      al.push(`Comprovações: ${safe(r.documento && r.documento.tipo || 'documento')}, selfie${r.selfie && r.selfie.provaDeVida ? ' com prova de vida' : ''} e assinatura digital (${safe(r.assinatura)}).`);
      al.push(`IP ${safe(r.ip || 'não identificado')}${r.local ? ' · ' + safe(r.local) : ''}${r.geo ? ' · GPS ' + r.geo.lat + ', ' + r.geo.lng : ''}.`);
      al.push(`Hash de integridade (SHA-256): ${safe(r.hash)}`);
    }
    font('normal', 9.4);
    const ls = al.map(l => doc.splitTextToSize(l, LW - 10)), alt = 14 + ls.reduce((a, l) => a + l.length * 4.6 + 0.8, 0);
    ensure(alt + 12); y += 8;
    doc.setDrawColor(31, 122, 70); doc.setLineWidth(0.5); doc.setFillColor(240, 248, 243);
    doc.roundedRect(M, y, LW, alt, 2, 2, 'FD');
    doc.setTextColor(31, 122, 70); font('bold', 10.5); doc.text('ACEITE ELETRÔNICO', M + 5, y + 7);
    doc.setTextColor(...txt); font('normal', 9.4);
    let yy = y + 14; ls.forEach(l => { doc.text(l, M + 5, yy); yy += l.length * 4.6 + 0.8; });
    y += alt + 4;
  } else if (!aceite) {
    ensure(20); y += 6;
    font('italic', 8.8); doc.setTextColor(90, 90, 90);
    doc.text(doc.splitTextToSize('Este contrato é aceito eletronicamente pelo representante da CONTRATANTE no link enviado pela Argo Sistemas. O registro do aceite (nome, CPF, data e hora) fica guardado no sistema.', LW), M, y);
    doc.setTextColor(...txt);
  }

  if (novas) try { paginasAceite(); } catch (e) { console.error(e); }

  /* 1.12.82: páginas no fim do contrato aceito: assinaturas das duas partes, certificado de aceite eletrônico
     (representante, selfie, comprovações, dados técnicos) e declaração com o QR Code de verificação on-line.
     aceite: { nome, cpf, cargo, em, cliente, cnpj, reg, ctEm (Date), selfie (dataURL), argo {razao, cnpj, representante},
     valores {lic, men}, verifUrl } */
  function paginasAceite() {
    const r = aceite.reg, simples = !!r.simples, ar = aceite.argo || {};
    const fuso = r.fuso || undefined;
    const dh = d => { try { return d.toLocaleString('pt-BR', { timeZone: fuso, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }).replace(',', ' às'); } catch (e) { return d.toLocaleString('pt-BR').replace(',', ' às'); } };
    const emAceite = r.emCliente ? new Date(r.emCliente) : null;
    const codigo = 'AC-' + r.hash.slice(0, 12).toUpperCase();
    const rep = r.representante || {};
    const sub = [101, 44, 144], cinza = [110, 110, 110], verde = [31, 122, 70];
    const cursiva = (nome, w, h) => { // assinatura escrita (mesma letra cursiva do aceite)
      try {
        const c = document.createElement('canvas'); c.width = 900; c.height = 135; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.scale(0.75, 0.75); // 1.12.85: JPEG menor (o PNG ia sem compressão e pesava ~0,9 MB cada)
        g.fillStyle = '#1b2b4a'; g.textAlign = 'center'; g.textBaseline = 'middle';
        let t = 72; do { g.font = `600 ${t}px "Dancing Script", "Segoe Script", "Brush Script MT", cursive`; t -= 4; } while (g.measureText(nome).width > 1120 && t > 28);
        g.fillText(nome, 600, 90); return c.toDataURL('image/jpeg', 0.85);
      } catch (e) { return ''; }
    };
    const nova = () => { doc.addPage(); marcaDagua(); y = 20; };
    const sec = t => { if (y > H - 40) nova(); y += 4; font('bold', 10); doc.setTextColor(...sub); doc.text(t.toUpperCase(), M, y); y += 2; doc.setDrawColor(226, 226, 226); doc.setLineWidth(0.3); doc.line(M, y, R, y); y += 5.5; doc.setTextColor(...txt); };
    // pares rótulo/valor em 2 colunas
    const campos = (lista, larg = LW) => {
      const cw = (larg - 8) / 2;
      for (let i = 0; i < lista.length; i += 2) {
        let hMax = 0;
        [lista[i], lista[i + 1]].forEach((it, k) => {
          if (!it) return; const x = M + k * (cw + 8);
          font('normal', 7.6); doc.setTextColor(...cinza); doc.text(safe(it[0]).toUpperCase(), x, y);
          font('bold', 9); doc.setTextColor(...txt); const l = doc.splitTextToSize(safe(it[1] || '-'), cw); doc.text(l, x, y + 4.3);
          hMax = Math.max(hMax, 4.3 + l.length * 4.2);
        });
        y += hMax + 3;
      }
    };
    const selo = (t, x, yy) => { font('bold', 7.8); const w = doc.getTextWidth(t) + 6; doc.setFillColor(231, 244, 236); doc.roundedRect(x, yy - 3.4, w, 5, 2.4, 2.4, 'F'); doc.setTextColor(...verde); doc.text(t, x + 3, yy + 0.2); doc.setTextColor(...txt); return w; };

    // ---------- 1) assinaturas ----------
    nova(); y = 28;
    font('normal', 9.5); doc.setTextColor(...cinza);
    doc.text(safe(`${aceite.cidadeForo || 'Caxias do Sul'}, ${emAceite ? emAceite.toLocaleDateString('pt-BR', { timeZone: fuso }) : safe(aceite.em)} · Proposta nº ${numero || ''}`), W / 2, y, { align: 'center' });
    y += 14; const colW = (LW - 14) / 2, xs = [M, M + colW + 14], y0 = y;
    const lado = (x, img, nomeAss, linhas, seloTxt) => {
      let yy = y0;
      if (img) { try { doc.addImage(img, /^data:image\/png/i.test(img) ? 'PNG' : 'JPEG', x + colW / 2 - 38, yy, 76, 11.4); } catch (e) {} }
      else { font('italic', 9); doc.setTextColor(...cinza); doc.text(safe(nomeAss), x + colW / 2, yy + 8, { align: 'center' }); }
      yy += 13; doc.setDrawColor(27, 43, 74); doc.setLineWidth(0.4); doc.line(x + 4, yy, x + colW - 4, yy); yy += 5;
      linhas.forEach(([t, b]) => { font(b ? 'bold' : 'normal', b ? 9.4 : 8.2); doc.setTextColor(...(b ? txt : cinza)); const l = doc.splitTextToSize(safe(t), colW - 4); doc.text(l, x + colW / 2, yy, { align: 'center' }); yy += l.length * 4.2; });
      yy += 2.5; font('bold', 7.8); const w = doc.getTextWidth(seloTxt) + 6; selo(seloTxt, x + colW / 2 - w / 2, yy);
      return yy + 6;
    };
    const ctEm = aceite.ctEm instanceof Date ? aceite.ctEm : null;
    // 1.12.10.031: a assinatura da contratada é a do representante (Rodrigo): a imagem cadastrada em Parâmetros > Contrato
    // (argo.assinatura) ou, sem imagem, o nome dele em letra cursiva. Antes saía "Argo Sistemas" escrito.
    const repArgo = String(ar.representante || 'Rodrigo Grillo Policastro').split(/\s*[,(–—]|\s+-\s+/)[0].trim() || 'Argo Sistemas';
    const assArgo = /^data:image\//.test(ar.assinatura || '') ? ar.assinatura : cursiva(repArgo);
    const y1 = lado(xs[0], assArgo, repArgo,
      [[ar.razao || 'ARGO SISTEMAS LTDA.', true], ['CNPJ ' + (ar.cnpj || '24.961.335/0001-34') + ' · CONTRATADA'], [ar.representante || '']].filter(l => l[0]),
      ctEm ? 'Contrato emitido em ' + dh(ctEm) : 'Contrato emitido pela contratada');
    const y2 = lado(xs[1], simples ? '' : cursiva(r.assinatura || rep.nome || aceite.nome), simples ? 'Aceite simples' : (r.assinatura || aceite.nome),
      [[aceite.cliente || r.contratante?.nome || 'CONTRATANTE', true], ['CNPJ ' + (r.contratante?.doc || aceite.cnpj || '') + ' · CONTRATANTE'], [(rep.nome || aceite.nome || '') + (rep.cpf || aceite.cpf ? ' · CPF ' + (rep.cpf || aceite.cpf) : '')]],
      emAceite ? 'Aceito em ' + dh(emAceite) : 'Aceito em ' + safe(aceite.em));
    y = Math.max(y1, y2) + 8; font('normal', 7.8); doc.setTextColor(...cinza);
    doc.text(doc.splitTextToSize(simples ? 'Aceite simples: a contratante confirmou a leitura e a concordância no link do contrato, sem documento, selfie e assinatura escrita.' : 'A assinatura da contratante é a que o representante escreveu no aceite eletrônico. Os detalhes estão no certificado a seguir.', LW), W / 2, y, { align: 'center' });

    // ---------- 2) certificado ----------
    nova(); y = 0;
    cabecalho('Certificado de aceite eletrônico', `Nº ${codigo} · Proposta nº ${numero || ''} · Argo Sistemas`);
    y = 36; doc.setFillColor(231, 244, 236); doc.setDrawColor(191, 227, 205); doc.roundedRect(M, y, LW, 11, 2, 2, 'FD');
    font('bold', 10); doc.setTextColor(...verde);
    doc.text(safe(`Contrato aceito eletronicamente${emAceite ? ' em ' + dh(emAceite) : ''} (${simples ? 'aceite simples' : 'aceite completo'})`), M + 5, y + 7);
    y += 15; doc.setTextColor(...txt);
    sec('Representante (signatário)');
    const comFoto = !simples && aceite.selfie, yFoto = y;
    campos([['Nome', rep.nome || aceite.nome], ['CPF', rep.cpf || aceite.cpf], ['Cargo', rep.cargo || aceite.cargo], ['Empresa', aceite.cliente || r.contratante?.nome],
      ['E-mail', rep.email], ['Telefone', rep.fone]].filter(x => x[1]), comFoto ? LW - 46 : LW);
    if (comFoto) {
      try { doc.addImage(aceite.selfie, /^data:image\/png/i.test(aceite.selfie) ? 'PNG' : 'JPEG', R - 38, yFoto - 2, 38, 38); } catch (e) {}
      font('normal', 7.4); doc.setTextColor(...cinza); doc.text(r.selfie && r.selfie.provaDeVida ? 'Selfie com prova de vida' : 'Selfie', R - 19, yFoto + 40, { align: 'center' }); doc.setTextColor(...txt);
      y = Math.max(y, yFoto + 44);
    }
    sec('Comprovações');
    if (simples) campos([['Forma de aceite', 'Aceite simples: nome e confirmação de leitura e concordância'], ['Documento, selfie e assinatura', 'não exigidos nesta forma de aceite']]);
    else {
      const cs = r.contratoSocial || {}, csT = { 'pre-contrato': 'recebido no Pré-Contrato', aceite: 'enviado no aceite', pendente: 'pendente', 'nao-enviado': 'não enviado' }[cs.origem] || '-';
      campos([['Documento', (r.documento?.tipo || 'documento') + (r.documento?.digital ? ' (arquivo digital)' : ' (foto frente e verso)') + ' · conferido'], ['Contrato social', csT],
        ['Selfie', (r.selfie?.provaDeVida ? 'com prova de vida (piscar)' : r.selfie?.camera ? 'tirada na hora pela câmera' : 'foto') + (r.selfie?.conferida === false ? ' · sem conferência automática do rosto' : ' · conferida no aparelho')], ['Assinatura escrita', r.assinatura || '-']]);
    }
    sec('Dados técnicos');
    const ua = String(r.navegador || ''), apar = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
    const nav = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
    campos([['IP', r.ip || 'não identificado'], ['Localização', (r.local || 'não identificada') + (r.geo ? ' · GPS ' + r.geo.lat + ', ' + r.geo.lng : '')],
      ['Data e hora', emAceite ? dh(emAceite) + (fuso ? ' (' + fuso + ')' : '') : safe(aceite.em)], ['Aparelho', [apar, nav].filter(Boolean).join(' · ') || '-']]);
    if (ua) { font('normal', 7); doc.setTextColor(...cinza); const l = doc.splitTextToSize('Navegador: ' + safe(ua), LW); doc.text(l, M, y); y += l.length * 3.2 + 2; doc.setTextColor(...txt); }

    // ---------- 3) declaração e verificação ----------
    if (y > H - 120) nova();
    sec('Declaração');
    const vals = aceite.valores || {}, valTxt = [vals.lic ? 'R$ ' + vals.lic + ' em licenças' : '', vals.men ? 'R$ ' + vals.men + ' mensais' : ''].filter(Boolean).join(' e ');
    const decl = [
      `Eu, ${rep.nome || aceite.nome}${rep.cpf || aceite.cpf ? ', CPF ' + (rep.cpf || aceite.cpf) : ''}, em nome de ${aceite.cliente || r.contratante?.nome || 'CONTRATANTE'}${r.contratante?.doc ? ' (CNPJ ' + r.contratante.doc + ')' : ''}, declaro que li e aceitei integralmente o contrato da proposta nº ${numero || ''} com a ${ar.razao || 'ARGO SISTEMAS LTDA.'}${valTxt ? ', no valor de ' + valTxt : ''}.`,
      'Aceite eletrônico válido nos termos do art. 10, §2º, da Medida Provisória nº 2.200-2/2001. Os dados pessoais coletados neste aceite (' + (simples ? 'nome, IP e aparelho' : 'documento, selfie, localização e aparelho') + ') são usados só para comprovar o aceite, conforme a Lei nº 13.709/2018 (LGPD).'
    ];
    decl.forEach((t, i) => { font('normal', 9.2); doc.setTextColor(...(i ? [80, 80, 80] : txt)); const l = doc.splitTextToSize(safe(t), LW); if (y + l.length * 4.4 > H - 16) nova(); doc.text(l, M, y); y += l.length * 4.4 + 2.5; });
    doc.setTextColor(...txt);
    // QR Code de verificação
    let qr = null; try { if (aceite.verifUrl && window.qrcode) { qr = window.qrcode(0, 'M'); qr.addData(aceite.verifUrl); qr.make(); } } catch (e) { qr = null; }
    const boxH = qr ? 40 : 0;
    if (qr) {
      if (y + boxH + 30 > H - 16) nova();
      y += 3; doc.setFillColor(245, 245, 245); doc.roundedRect(M, y, LW, boxH, 2, 2, 'F');
      const n = qr.getModuleCount(), lado = 32, cel = lado / n, qx = M + 4, qy = y + 4;
      doc.setFillColor(255, 255, 255); doc.rect(qx - 1, qy - 1, lado + 2, lado + 2, 'F'); doc.setFillColor(20, 20, 20);
      for (let rr = 0; rr < n; rr++) for (let cc = 0; cc < n; cc++) if (qr.isDark(rr, cc)) doc.rect(qx + cc * cel, qy + rr * cel, cel + 0.02, cel + 0.02, 'F');
      const tx = qx + lado + 8; font('bold', 10.5); doc.setTextColor(...txt); doc.text('Verifique este contrato on-line', tx, y + 10);
      font('normal', 8.4); doc.setTextColor(...cinza); doc.text('Aponte a câmera do celular para o QR Code ou acesse:', tx, y + 15.5);
      font('normal', 8); doc.setTextColor(24, 95, 165); const ul = doc.splitTextToSize(aceite.verifUrl, R - tx - 4); doc.text(ul, tx, y + 21); doc.link(tx, y + 18, R - tx - 4, ul.length * 4, { url: aceite.verifUrl });
      font('normal', 7.8); doc.setTextColor(...cinza); doc.text(doc.splitTextToSize('A página mostra se o aceite existe, quem aceitou, quando e o hash de integridade.', R - tx - 4), tx, y + 23 + ul.length * 3.6);
      y += boxH + 6;
    }
    if (y + 22 > H - 16) nova();
    doc.setFillColor(245, 245, 245); doc.roundedRect(M, y, LW, 18, 2, 2, 'F'); font('bold', 9); doc.setTextColor(...txt); doc.text('Hash de integridade (SHA-256)', M + 4, y + 6);
    doc.setFont('courier', 'normal'); doc.setFontSize(8.4); doc.text(r.hash, M + 4, y + 12.5);
    y += 22; font('normal', 7.6); doc.setTextColor(...cinza);
    doc.text(doc.splitTextToSize('Aceite eletrônico registrado pelo link enviado pela Argo Sistemas. O hash é calculado sobre todos os dados do registro do aceite e muda se qualquer dado for alterado.', LW), M, y);
    doc.setTextColor(...txt);
  }

  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); font('normal', 8); doc.setTextColor(120, 120, 120);
    doc.text((numero ? 'Contrato · proposta nº ' + safe(numero) + '   ·   ' : '') + 'página ' + i + ' de ' + n, W / 2, H - 8, { align: 'center' });
  }
  return doc;
};
