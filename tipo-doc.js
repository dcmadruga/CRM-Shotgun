// Descobre se o documento é RG ou CNH lendo o texto da imagem, no aparelho (Tesseract.js em lib/tesseract, sem internet
// depois de carregado e sem enviar nada para fora). Serve para foto da câmera, imagem enviada e PDF.
// Devolve { tipo: 'rg'|'cnh'|null, pontos: {rg, cnh} }. Sem certeza, tipo = null e o cliente escolhe.
const BASE = new URL('lib/tesseract/', import.meta.url).href;
let trab = null;

function carregarJs(src) {
  return new Promise((ok, erro) => { if (window.Tesseract) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = erro; document.head.appendChild(s); });
}
// Carrega uma vez só (o leitor fica pronto para frente, verso e PDF)
export function preparar() {
  if (!trab) trab = (async () => {
    await carregarJs(BASE + 'tesseract.min.js');
    return window.Tesseract.createWorker('por', 1, { workerPath: BASE + 'worker.min.js', corePath: BASE, langPath: BASE, gzip: true, workerBlobURL: false, cacheMethod: 'none' });
  })().catch(e => { trab = null; throw e; });
  return trab;
}

// Palavras de cada documento (texto sem acento, maiúsculo). Peso 2 = só aparece nesse documento.
const SINAIS = {
  cnh: [[/HABILITA/, 2], [/CARTEIRA NACIONAL/, 2], [/DETRAN/, 2], [/PERMISSAO/, 2], [/RENACH/, 2], [/DENATRAN|SENATRAN|TRANSITO/, 2], [/CAT\.? ?HAB/, 2], [/\bACC\b/, 1], [/CONDUTOR/, 2], [/\bCNH\b/, 2], [/1A HAB|PRIMEIRA HAB/, 2], [/OBSERVACOES/, 1], [/ASSINATURA DO PORTADOR/, 2]],
  rg: [[/REGISTRO GERAL/, 2], [/CARTEIRA DE IDENTIDADE/, 2], [/IDENTIDADE NACIONAL/, 2], [/LEI N.{0,4}7\.? ?116/, 2], [/DOC\.? ?ORIGEM/, 2], [/DATA DE EXPEDICAO/, 2], [/NATURALIDADE/, 1], [/SECRETARIA D. SEGURANCA|SEGURANCA PUBLICA/, 2], [/INSTITUTO D. IDENTIFICACAO|IDENTIFICACAO CIVIL|POLICIA CIVIL/, 2], [/ASSINATURA DO DIRETOR/, 2], [/ASSINATURA DO TITULAR/, 1], [/\bIGP\b|\bSSP\b/, 1]],
};
export function pontuar(texto) {
  const t = String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9.\n ]+/g, ' ').replace(/ +/g, ' ');
  const p = { rg: 0, cnh: 0 };
  for (const k of ['rg', 'cnh']) for (const [re, w] of SINAIS[k]) if (re.test(t)) p[k] += w;
  return p;
}
export function decidir(p) {
  if (p.cnh >= 2 && p.cnh >= p.rg + 2) return 'cnh';
  if (p.rg >= 2 && p.rg >= p.cnh + 2) return 'rg';
  return null;
}

// Imagem em cinza, no máximo 1400 px, girada (graus) — o documento pode estar de cabeça para baixo ou em pé
function preparo(fonte, graus) {
  const w = fonte.naturalWidth || fonte.videoWidth || fonte.width, h = fonte.naturalHeight || fonte.videoHeight || fonte.height;
  const k = Math.min(1, 1400 / Math.max(w, h)), W = Math.round(w * k), H = Math.round(h * k), deitado = graus % 180 !== 0;
  const c = document.createElement('canvas'); c.width = deitado ? H : W; c.height = deitado ? W : H;
  const g = c.getContext('2d'); g.filter = 'grayscale(1) contrast(1.25)';
  g.translate(c.width / 2, c.height / 2); g.rotate(graus * Math.PI / 180); g.drawImage(fonte, -W / 2, -H / 2, W, H);
  return c;
}

// fonte: canvas, imagem ou Blob de imagem. Tenta em pé e de cabeça para baixo (e girada, se a imagem estiver em pé).
// giro = quantos graus girar a imagem para o texto ficar de pé (0 quando não deu para saber).
export async function reconhecer(fonte, { limiteMs = 25000 } = {}) {
  if (fonte instanceof Blob) fonte = await createImageBitmap(fonte);
  const w = fonte.naturalWidth || fonte.width, h = fonte.naturalHeight || fonte.height;
  const giros = w >= h ? [0, 180, 90, 270] : [90, 270, 0, 180];
  const t0 = performance.now(), soma = { rg: 0, cnh: 0 };
  const worker = await preparar();
  for (const g of giros) {
    if (performance.now() - t0 > limiteMs) break;
    const { data } = await worker.recognize(preparo(fonte, g));
    const p = pontuar(data.text); soma.rg += p.rg; soma.cnh += p.cnh;
    const tipo = decidir(p); if (tipo) return { tipo, pontos: p, giro: g };
  }
  return { tipo: decidir(soma), pontos: soma, giro: 0 };
}

// PDF: primeiro o texto do próprio PDF (rápido); se não tiver texto (PDF de imagem), lê a primeira página como imagem.
export async function reconhecerPdf(pdfjsLib, blob) {
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  let texto = '';
  for (let i = 1; i <= Math.min(2, pdf.numPages); i++) { const tc = await (await pdf.getPage(i)).getTextContent(); texto += ' ' + tc.items.map(x => x.str).join(' '); }
  const p = pontuar(texto), tipo = decidir(p); if (tipo) return { tipo, pontos: p, fonte: 'texto' };
  const pg = await pdf.getPage(1), v0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: Math.min(3, 1600 / Math.max(v0.width, v0.height)) });
  const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  await pg.render({ canvasContext: g, viewport: vp }).promise;
  const r = await reconhecer(c); return { ...r, fonte: 'imagem' };
}

// Gira a foto (Blob JPEG) para o documento ficar de pé
export async function girarFoto(blob, graus) {
  const bm = await createImageBitmap(blob), deitado = graus % 180 !== 0;
  const c = document.createElement('canvas'); c.width = deitado ? bm.height : bm.width; c.height = deitado ? bm.width : bm.height;
  const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.rotate(graus * Math.PI / 180); g.drawImage(bm, -bm.width / 2, -bm.height / 2);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9));
}
