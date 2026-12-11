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
// 1.12.10.050: cabeçalho claro igual ao da proposta. Os logos precisam estar preparados antes (sgPrepLogoPdf, index.html: margem
// transparente cortada e versão roxa do logo Argo branco): quem chama aguarda contratoPdfLogo(logo) antes.
// O logo da revenda continua só na proposta, não entra no contrato.
window.contratoPdfLogo = logo => (logo && window.sgPrepLogoPdf ? window.sgPrepLogoPdf(logo) : Promise.resolve());
window.contratoPdf = function ({ titulo, texto, numero, logo, logoW, logoH, aceite, marca }) {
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

  // Cabeçalho claro, no padrão do da proposta (index.html, buildPdf): fundo branco, fio roxo Argo embaixo, logo Argo
  // do mesmo tamanho e cor (versão roxa quando o logo é branco), título em cinza chumbo
  const lp = (src, w, h) => (window.sgLogoPdf ? window.sgLogoPdf(src, w, h) : { src, w: Number(w) || 1, h: Number(h) || 1 });
  const cabecalho = (t1, t2) => {
    doc.setFillColor(255, 255, 255); doc.rect(0, 0, W, 27, 'F'); doc.setFillColor(101, 44, 144); doc.rect(0, 27, W, 0.9, 'F');
    let tx = 12;
    if (logo) try {
      const la = lp(logo, logoW, logoH), ka = Math.min(30 / la.w, 16 / la.h), aw = la.w * ka, ah = la.h * ka;
      doc.addImage(la.claro && la.roxo ? la.roxo : la.src, 'PNG', 12, 13.5 - ah / 2, aw, ah, 'logoTopo', 'FAST'); tx = 12 + aw + 6; // x = 12, a margem da proposta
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
        ['Selfie', (r.selfie?.provaDeVida ? 'com prova de vida (piscar)' : 'foto') + ' · conferida no aparelho'], ['Assinatura escrita', r.assinatura || '-']]);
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
