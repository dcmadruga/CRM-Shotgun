// Planilhas Excel (.xlsx) sem biblioteca externa: gera e lê o básico (texto e número), o bastante para exportar e importar listas.
// window.Planilha.gerar([{ nome, colunas: [{ titulo, largura }], linhas: [[...]] }]) -> Blob .xlsx (1ª linha em destaque e congelada)
// window.Planilha.ler(arquivo) -> Promise<[{ nome, linhas: [[texto, ...]] }]> (todas as células como texto, já sem espaços nas pontas)
(function () {
  const enc = new TextEncoder();
  const xml = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const colL = n => { let s = ''; n++; while (n) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = (n - r - 1) / 26; } return s; };
  const colN = s => { let n = 0; for (const ch of s) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };

  /* ---------- ZIP (gravação sem compressão, leitura com ou sem compressão) ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(arquivos) {
    const partes = [], centrais = []; let pos = 0;
    const d = new Date(), hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const [nome, txt] of arquivos) {
      const n = enc.encode(nome), dados = enc.encode(txt), crc = crc32(dados);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, hora, true); h.setUint16(12, dia, true); h.setUint32(14, crc, true); h.setUint32(18, dados.length, true); h.setUint32(22, dados.length, true);
      h.setUint16(26, n.length, true); h.setUint16(28, 0, true);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, hora, true); c.setUint16(14, dia, true); c.setUint32(16, crc, true); c.setUint32(20, dados.length, true); c.setUint32(24, dados.length, true);
      c.setUint16(28, n.length, true); c.setUint32(42, pos, true);
      partes.push(h, n, dados); centrais.push(c, n); pos += 30 + n.length + dados.length;
    }
    const tam = centrais.reduce((s, x) => s + x.byteLength, 0), fim = new DataView(new ArrayBuffer(22));
    fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, arquivos.length, true); fim.setUint16(10, arquivos.length, true); fim.setUint32(12, tam, true); fim.setUint32(16, pos, true);
    return new Blob([...partes, ...centrais, fim], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  async function unzip(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf); let e = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('formato');
    const qt = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const out = {}, dec = new TextDecoder();
    for (let k = 0; k < qt; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('formato');
      const met = dv.getUint16(p + 10, true), tc = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const nome = dec.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      out[nome] = { met, tc, off };
    }
    const abrir = async nome => {
      const r = out[nome]; if (!r) return null;
      const ini = r.off + 30 + dv.getUint16(r.off + 26, true) + dv.getUint16(r.off + 28, true), bruto = u8.subarray(ini, ini + r.tc);
      if (r.met === 0) return dec.decode(bruto);
      if (r.met !== 8 || typeof DecompressionStream === 'undefined') throw new Error('compressao');
      const s = new Blob([bruto]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return dec.decode(await new Response(s).arrayBuffer());
    };
    return { nomes: Object.keys(out), abrir };
  }

  /* ---------- Gravação ---------- */
  function folha(f) {
    const cols = f.colunas || [], linhas = [cols.map(c => c.titulo), ...(f.linhas || [])];
    const larg = cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.largura || 18}" customWidth="1"/>`).join('');
    const rows = linhas.map((l, r) => `<row r="${r + 1}">${l.map((v, c) => {
      if (v === null || v === undefined || v === '') return '';
      const ref = colL(c) + (r + 1), st = r === 0 ? ' s="1"' : '';
      return typeof v === 'number' && isFinite(v) ? `<c r="${ref}"${st}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
    }).join('')}</row>`).join('');
    const ult = colL(Math.max(cols.length, 1) - 1) + Math.max(linhas.length, 1);
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><dimension ref="A1:${ult}"/><sheetViews><sheetView workbookViewId="0"${f.congelar === false ? '' : '><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView'}${f.congelar === false ? '/>' : '>'}</sheetViews><sheetFormatPr defaultRowHeight="15"/>${larg ? `<cols>${larg}</cols>` : ''}<sheetData>${rows}</sheetData>${f.filtro && linhas.length > 1 ? `<autoFilter ref="A1:${ult}"/>` : ''}</worksheet>`;
  }
  function gerar(folhas) {
    const n = folhas.length, sheets = folhas.map((f, i) => `<sheet name="${xml(String(f.nome || 'Planilha ' + (i + 1)).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('');
    const filtros = folhas.map((f, i) => f.filtro && (f.linhas || []).length ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xml(String(f.nome).replace(/'/g, "''"))}'!$A$1:$${colL(Math.max((f.colunas || []).length, 1) - 1)}$${(f.linhas || []).length + 1}</definedName>` : '').join('');
    return zip([
      ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${folhas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${sheets}</sheets>${filtros ? `<definedNames>${filtros}</definedNames>` : ''}</workbook>`],
      ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${folhas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      // Estilo 1 (cabeçalho): Montserrat negrito, texto branco gelo sobre cinza chumbo, com o traço laranja de destaque embaixo
      ['xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Montserrat"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FFF5F5F5"/><name val="Montserrat"/><family val="2"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2E2E2E"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="medium"><color rgb="FFFF6A00"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
      ...folhas.map((f, i) => [`xl/worksheets/sheet${i + 1}.xml`, folha(f)])
    ]);
  }

  /* ---------- Leitura ---------- */
  const doc = t => new DOMParser().parseFromString(t, 'application/xml');
  const tags = (el, n) => [...el.getElementsByTagNameNS('*', n)];
  const textoT = el => tags(el, 't').filter(t => !t.closest || !t.parentNode || t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  async function ler(arquivo) {
    const buf = await arquivo.arrayBuffer(), u8 = new Uint8Array(buf.slice(0, 8));
    if (u8[0] === 0xD0 && u8[1] === 0xCF) throw new Error('xls'); // Excel 97-2003
    if (u8[0] !== 0x50 || u8[1] !== 0x4B) throw new Error('formato');
    const z = await unzip(buf);
    const wbTxt = await z.abrir('xl/workbook.xml'); if (!wbTxt) throw new Error('formato');
    const rels = {}, relTxt = await z.abrir('xl/_rels/workbook.xml.rels');
    if (relTxt) tags(doc(relTxt), 'Relationship').forEach(r => { let t = r.getAttribute('Target') || ''; t = t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, ''); rels[r.getAttribute('Id')] = t; });
    const ssTxt = await z.abrir('xl/sharedStrings.xml'), ss = ssTxt ? tags(doc(ssTxt), 'si').map(textoT) : [];
    const out = [];
    for (const s of tags(doc(wbTxt), 'sheet')) {
      const rid = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id');
      const alvo = rels[rid], txt = alvo && await z.abrir(alvo); if (!txt) continue;
      const linhas = [];
      tags(doc(txt), 'row').forEach((row, ri) => {
        const r = (+row.getAttribute('r') || ri + 1) - 1, l = []; let c = 0;
        tags(row, 'c').forEach(cel => {
          const ref = cel.getAttribute('r'); if (ref) c = colN(ref.replace(/\d+/g, ''));
          const t = cel.getAttribute('t'), v = tags(cel, 'v')[0], vt = v ? v.textContent : '';
          let val = '';
          if (t === 's') val = ss[+vt] ?? '';
          else if (t === 'inlineStr') val = tags(cel, 'is').map(textoT).join('');
          else if (t === 'b') val = vt === '1' ? 'Sim' : 'Não';
          else if (t === 'e') val = '';
          else val = vt;
          l[c] = String(val).trim(); c++;
        });
        for (let i = 0; i < l.length; i++) if (l[i] === undefined) l[i] = '';
        linhas[r] = l;
      });
      for (let i = 0; i < linhas.length; i++) if (!linhas[i]) linhas[i] = [];
      out.push({ nome: s.getAttribute('name') || '', linhas });
    }
    return out;
  }

  window.Planilha = { gerar, ler };
})();
