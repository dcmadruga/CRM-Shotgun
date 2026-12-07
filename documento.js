// Enquadramento automático do documento na câmera do aceite (contrato.html).
// Acha as quatro bordas do documento no vídeo, desenha o contorno, tira a foto sozinho quando o documento
// fica parado e recorta corrigindo a perspectiva. Tudo roda no aparelho, sem biblioteca externa e sem internet:
// bordas (Sobel) → retas (Hough, separando as quase horizontais das quase verticais) → melhor quadrilátero.
// Se algo falhar, a tela continua com o botão "Tirar foto" e a moldura de antes.

const LARG = 320; // largura da imagem reduzida usada na detecção
// Limites do formato do documento. Padrão: documento de identidade deitado (aceite). Despesas passa os do cupom (em pé e comprido).
//   rmin/rmax = largura ÷ altura; propMin = área mínima em relação à moldura; ladoMin = lado mínimo em relação à moldura
const PADRAO = { rmin: 1.15, rmax: 2.1, propMin: 0.42, ladoMin: 0.35 };
let LIM = PADRAO; // vale durante uma chamada de acharDocumento (síncrona)

// ---------- detecção em uma imagem (ImageData da área de busca, já reduzida) ----------
// alvo = moldura dentro da imagem {x,y,w,h}. Devolve { quad:[tl,tr,br,bl], prop } ou { cod } quando não acha.
export function acharDocumento(img, alvo, opc) {
  LIM = { ...PADRAO, ...(opc || {}) };
  const { width: w, height: h, data: d } = img, n = w * h;
  // cinza + desfoque leve (duas passadas de [1 2 1])
  let g = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
  for (let p = 0; p < 2; p++) g = desfocar(g, w, h);
  // gradiente (Sobel)
  const gx = new Float32Array(n), gy = new Float32Array(n), mag = new Float32Array(n);
  const hist = new Uint32Array(1024);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, a = g[i - w - 1], b = g[i - w], c = g[i - w + 1], e = g[i - 1], f = g[i + 1], k = g[i + w - 1], l = g[i + w], m = g[i + w + 1];
    const sx = (c + 2 * f + m) - (a + 2 * e + k), sy = (k + 2 * l + m) - (a + 2 * b + c);
    gx[i] = sx; gy[i] = sy; const v = Math.hypot(sx, sy); mag[i] = v; hist[Math.min(1023, v | 0)]++;
  }
  // limiar: as 20% bordas mais fortes, nunca abaixo de 18 (evita ruído em imagem lisa)
  let lim = 1023; for (let acc = 0, alvoN = n * 0.2; lim > 0 && acc < alvoN; lim--) acc += hist[lim];
  lim = Math.max(18, lim);
  // afina as bordas (supressão de não máximos) e separa por orientação da reta: H = quase horizontal, V = quase vertical
  const H = new Uint8Array(n), V = new Uint8Array(n), ptsH = [], ptsV = [];
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x, v = mag[i]; if (v < lim) continue;
    const ax = Math.abs(gx[i]), ay = Math.abs(gy[i]);
    let o; // vizinho na direção do gradiente
    if (ay > 2.4 * ax) o = w; else if (ax > 2.4 * ay) o = 1; else o = (gx[i] * gy[i] > 0) ? w + 1 : w - 1;
    if (v < mag[i - o] || v < mag[i + o]) continue;
    if (ay > ax * 1.2) { H[i] = 1; ptsH.push(x, y); } else if (ax > ay * 1.2) { V[i] = 1; ptsV.push(x, y); }
  }
  if (ptsH.length < 40 || ptsV.length < 40) return { cod: 'nada' };
  const Hd = dilatar(H, w, h), Vd = dilatar(V, w, h);
  // retas candidatas: horizontais y = c + s·(x − w/2); verticais x = c + s·(y − h/2)
  const linH = hough(ptsH, w, h, false), linV = hough(ptsV, w, h, true);
  if (linH.length < 2 || linV.length < 2) return { cod: 'nada' };
  const areaAlvo = alvo.w * alvo.h;
  let melhor = null;
  for (let a = 0; a < linH.length; a++) for (let b = 0; b < linH.length; b++) {
    const top = linH[a], bot = linH[b]; if (bot.c - top.c < alvo.h * LIM.ladoMin) continue;
    for (let c = 0; c < linV.length; c++) for (let e = 0; e < linV.length; e++) {
      const esq = linV[c], dir = linV[e]; if (dir.c - esq.c < alvo.w * LIM.ladoMin) continue;
      const q = [cruzar(top, esq, w, h), cruzar(top, dir, w, h), cruzar(bot, dir, w, h), cruzar(bot, esq, w, h)];
      if (!q.every(p => p.x > -3 && p.y > -3 && p.x < w + 2 && p.y < h + 2)) continue;
      const geo = geometria(q); if (!geo) continue;
      const sup = Math.min(apoio(q[0], q[1], Hd, w, h), apoio(q[3], q[2], Hd, w, h), apoio(q[0], q[3], Vd, w, h), apoio(q[1], q[2], Vd, w, h));
      if (sup < 0.55) continue;
      const nota = geo.area * sup * sup;
      if (!melhor || nota > melhor.nota) melhor = { nota, q, geo, sup, lados: [top, bot, esq, dir] };
    }
  }
  if (!melhor) return { cod: 'nada' };
  // Faixa escura no documento (cabeçalho da CNH, foto) pode parecer a borda: tenta empurrar cada lado para fora
  // enquanto houver reta paralela com apoio razoável e os outros lados continuarem firmes.
  const lados = melhor.lados.slice(), quadDe = L => [cruzar(L[0], L[2], w, h), cruzar(L[0], L[3], w, h), cruzar(L[1], L[3], w, h), cruzar(L[1], L[2], w, h)];
  const apoios = q => [apoio(q[0], q[1], Hd, w, h), apoio(q[3], q[2], Hd, w, h), apoio(q[0], q[3], Vd, w, h), apoio(q[1], q[2], Vd, w, h)];
  for (let k = 0; k < 4; k++) {
    const cands = (k < 2 ? linH : linV).filter(L => (k % 2 === 0 ? L.c < lados[k].c - 3 : L.c > lados[k].c + 3) && Math.abs(L.s - lados[k].s) < 0.1)
      .sort((a, b) => k % 2 === 0 ? a.c - b.c : b.c - a.c); // mais de fora primeiro
    for (const L of cands) {
      const tent = lados.slice(); tent[k] = L; const q = quadDe(tent);
      if (!q.every(p => p.x > -3 && p.y > -3 && p.x < w + 2 && p.y < h + 2) || !geometria(q)) continue;
      const ap = apoios(q); if (ap[k] < 0.4 || ap.some((v, i) => i !== k && v < 0.5)) continue;
      // os lados vizinhos precisam continuar até a reta nova (senão é a borda de outra coisa, fora do documento)
      const q0 = quadDe(lados), cant = [[0, 1], [3, 2], [0, 3], [1, 2]][k], M = k < 2 ? Vd : Hd;
      const cen = { x: q0.reduce((t, p) => t + p.x, 0) / 4, y: q0.reduce((t, p) => t + p.y, 0) / 4 };
      if (cant.some(i => dist(q[i], cen) < dist(q0[i], cen) + 1)) continue; // a reta nova tem de ficar toda para fora
      const tr = cant.map(i => apoioTrecho(q0[i], q[i], M, w, h)), tmin = Math.min(...tr), tmax = Math.max(...tr);
      // a borda de verdade termina no canto: a reta nova não pode seguir firme para além dos dois cantos
      const a0 = q[cant[0]], a1 = q[cant[1]], vx = (a1.x - a0.x) * 0.12, vy = (a1.y - a0.y) * 0.12, Mk = k < 2 ? Hd : Vd;
      const alem = Math.max(apoioTrecho(a0, { x: a0.x - vx, y: a0.y - vy }, Mk, w, h), apoioTrecho(a1, { x: a1.x + vx, y: a1.y + vy }, Mk, w, h));
      if (!(tmin >= 0.35 || (tmax >= 0.6 && tmin >= 0.05 && alem < 0.5))) continue;
      lados[k] = L; break;
    }
  }
  if (lados.some((L, k) => L !== melhor.lados[k])) { const q = quadDe(lados); melhor = { ...melhor, q, geo: geometria(q), lados }; }
  // ajuste fino: mínimos quadrados com os pontos de borda perto de cada reta
  const [top, bot, esq, dir] = melhor.lados.map((L, k) => ajustar(L, k < 2 ? ptsH : ptsV, k >= 2, w, h));
  let q = [cruzar(top, esq, w, h), cruzar(top, dir, w, h), cruzar(bot, dir, w, h), cruzar(bot, esq, w, h)];
  let geo = geometria(q); if (!geo) { q = melhor.q; geo = melhor.geo; }
  const prop = geo.area / areaAlvo;
  if (prop < LIM.propMin) return { cod: 'longe', quad: q, prop };
  return { quad: q, prop, apoio: melhor.sup };
}

function desfocar(g, w, h) {
  const t = new Float32Array(g.length), o = new Float32Array(g.length);
  for (let y = 0; y < h; y++) { const r = y * w; t[r] = g[r]; t[r + w - 1] = g[r + w - 1]; for (let x = 1; x < w - 1; x++) t[r + x] = (g[r + x - 1] + 2 * g[r + x] + g[r + x + 1]) * 0.25; }
  o.set(t.subarray(0, w)); o.set(t.subarray((h - 1) * w), (h - 1) * w);
  for (let y = 1; y < h - 1; y++) for (let x = 0; x < w; x++) { const i = y * w + x; o[i] = (t[i - w] + 2 * t[i] + t[i + w]) * 0.25; }
  return o;
}
function dilatar(M, w, h) {
  const o = new Uint8Array(M.length);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (M[i] || M[i - 1] || M[i + 1] || M[i - w] || M[i + w] || M[i - w - 1] || M[i - w + 1] || M[i + w - 1] || M[i + w + 1]) o[i] = 1; }
  return o;
}
// Hough simples: inclinação s em [−0,36; 0,36] e posição c no centro da imagem. Devolve as retas mais votadas.
function hough(pts, w, h, vert) {
  const S = 37, passo = 0.02, meio = vert ? h / 2 : w / 2, tam = vert ? w : h, folga = Math.ceil(0.36 * meio) + 2, B = tam + 2 * folga;
  const acc = new Uint16Array(S * B);
  for (let p = 0; p < pts.length; p += 2) {
    const u = vert ? pts[p + 1] : pts[p], v = vert ? pts[p] : pts[p + 1], du = u - meio;
    for (let k = 0; k < S; k++) { const s = (k - 18) * passo, c = Math.round(v - s * du) + folga; if (c >= 0 && c < B) acc[k * B + c]++; }
  }
  const picos = [], minimo = Math.max(12, (vert ? h : w) * 0.12);
  for (let k = 0; k < S; k++) for (let c = 1; c < B - 1; c++) {
    const val = acc[k * B + c]; if (val < minimo) continue;
    let max = true;
    for (let dk = -1; dk <= 1 && max; dk++) for (let dc = -2; dc <= 2; dc++) {
      const kk = k + dk, cc = c + dc; if (kk < 0 || kk >= S || cc < 0 || cc >= B || (!dk && !dc)) continue;
      const o = acc[kk * B + cc]; if (o > val || (o === val && (dk < 0 || (!dk && dc < 0)))) { max = false; break; }
    }
    if (max) picos.push({ s: (k - 18) * passo, c: c - folga, v: val, vert });
  }
  picos.sort((a, b) => b.v - a.v);
  const fica = [];
  for (const p of picos) { if (fica.some(f => Math.abs(f.c - p.c + (f.s - p.s) * meio) < 5 && Math.abs(f.c - p.c - (f.s - p.s) * meio) < 5)) continue; fica.push(p); if (fica.length >= 10) break; }
  return fica;
}
function cruzar(H, V, w, h) {
  // H: y = H.c + H.s·(x − w/2) ; V: x = V.c + V.s·(y − h/2)
  const cx = w / 2, cy = h / 2, x = (V.c + V.s * (H.c - H.s * cx - cy)) / (1 - V.s * H.s);
  return { x, y: H.c + H.s * (x - cx) };
}
// convexo, ângulos entre 62° e 118°, proporção dentro dos limites (LIM)
function geometria(q) {
  let sinal = 0, area = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[(i + 3) % 4], b = q[i], c = q[(i + 1) % 4];
    const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
    const cr = v1x * v2y - v1y * v2x, l = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y); if (!l) return null;
    const cos = (v1x * v2x + v1y * v2y) / l; if (Math.abs(cos) > 0.47) return null;
    const sg = Math.sign(cr); if (sinal && sg !== sinal) return null; sinal = sg;
    area += b.x * c.y - c.x * b.y;
  }
  const larg = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2, alt = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2, r = larg / alt;
  if (r < LIM.rmin || r > LIM.rmax) return null;
  return { area: Math.abs(area) / 2, larg, alt };
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// fração do lado (sem as pontas) que cai sobre borda da orientação certa
function apoio(a, b, M, w, h) {
  const L = dist(a, b), n = Math.max(16, Math.round(L / 2)); let ok = 0, tot = 0;
  for (let i = 0; i <= n; i++) {
    const t = 0.06 + 0.88 * i / n, x = Math.round(a.x + (b.x - a.x) * t), y = Math.round(a.y + (b.y - a.y) * t);
    if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue; tot++; if (M[y * w + x]) ok++;
  }
  return tot ? ok / (n + 1) : 0;
}
function apoioTrecho(a, b, M, w, h) {
  const n = Math.max(4, Math.round(dist(a, b))); let ok = 0;
  for (let i = 0; i <= n; i++) { const x = Math.round(a.x + (b.x - a.x) * i / n), y = Math.round(a.y + (b.y - a.y) * i / n); if (x > 0 && y > 0 && x < w - 1 && y < h - 1 && M[y * w + x]) ok++; }
  return ok / (n + 1);
}
function ajustar(L, pts, vert, w, h) {
  const meio = vert ? h / 2 : w / 2; let sn = 0, su = 0, sv = 0, suu = 0, suv = 0;
  for (let p = 0; p < pts.length; p += 2) {
    const u = (vert ? pts[p + 1] : pts[p]) - meio, v = vert ? pts[p] : pts[p + 1];
    if (Math.abs(v - (L.c + L.s * u)) > 2.5) continue; sn++; su += u; sv += v; suu += u * u; suv += u * v;
  }
  if (sn < 10) return L;
  const den = sn * suu - su * su; if (Math.abs(den) < 1e-6) return L;
  const s = (sn * suv - su * sv) / den, c = (sv - s * su) / sn;
  if (Math.abs(s - L.s) > 0.06 || Math.abs(c - L.c) > 4) return L;
  return { ...L, s, c };
}

// ---------- recorte com correção de perspectiva ----------
// fonte: canvas/vídeo/imagem; quad em pixels da fonte (tl,tr,br,bl). Devolve um canvas retangular.
export function recortar(fonte, quad, maxLarg = 1600) {
  const fw = fonte.videoWidth || fonte.naturalWidth || fonte.width, fh = fonte.videoHeight || fonte.naturalHeight || fonte.height;
  // folga de 1,5% para não cortar a borda do documento
  const cx = quad.reduce((s, p) => s + p.x, 0) / 4, cy = quad.reduce((s, p) => s + p.y, 0) / 4;
  const q = quad.map(p => ({ x: Math.min(fw - 1, Math.max(0, cx + (p.x - cx) * 1.015)), y: Math.min(fh - 1, Math.max(0, cy + (p.y - cy) * 1.015)) }));
  let W = Math.max(dist(q[0], q[1]), dist(q[3], q[2])), Hh = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
  const k = Math.min(1, maxLarg / W); W = Math.round(W * k); Hh = Math.round(Hh * k);
  // só lê da fonte o retângulo que contém o documento
  const x0 = Math.max(0, Math.floor(Math.min(...q.map(p => p.x)))), y0 = Math.max(0, Math.floor(Math.min(...q.map(p => p.y))));
  const x1 = Math.min(fw, Math.ceil(Math.max(...q.map(p => p.x))) + 1), y1 = Math.min(fh, Math.ceil(Math.max(...q.map(p => p.y))) + 1);
  const sw = x1 - x0, sh = y1 - y0, cs = document.createElement('canvas'); cs.width = sw; cs.height = sh;
  const cxs = cs.getContext('2d', { willReadFrequently: true }); cxs.drawImage(fonte, x0, y0, sw, sh, 0, 0, sw, sh);
  const src = cxs.getImageData(0, 0, sw, sh).data;
  const out = document.createElement('canvas'); out.width = W; out.height = Hh;
  const oc = out.getContext('2d'), od = oc.createImageData(W, Hh), o = od.data;
  const M = homografia([{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: Hh }, { x: 0, y: Hh }], q.map(p => ({ x: p.x - x0, y: p.y - y0 })));
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const X = x + 0.5, Y = y + 0.5, z = M[6] * X + M[7] * Y + 1;
    let u = (M[0] * X + M[1] * Y + M[2]) / z - 0.5, v = (M[3] * X + M[4] * Y + M[5]) / z - 0.5;
    u = Math.min(sw - 1.001, Math.max(0, u)); v = Math.min(sh - 1.001, Math.max(0, v));
    const ix = u | 0, iy = v | 0, fx = u - ix, fy = v - iy, i = (iy * sw + ix) * 4, j = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) {
      const a = src[i + c], b = src[i + 4 + c], e = src[i + sw * 4 + c], f = src[i + sw * 4 + 4 + c];
      o[j + c] = (a + (b - a) * fx) * (1 - fy) + (e + (f - e) * fx) * fy;
    }
    o[j + 3] = 255;
  }
  oc.putImageData(od, 0, 0); return out;
}
// matriz 3x3 (h33 = 1) que leva os 4 pontos de "de" para "para"
function homografia(de, para) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = de[i], { x: u, y: v } = para[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  for (let c = 0; c < 8; c++) { // Gauss com pivô
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < 8; r++) { if (r === c) continue; const f = A[r][c] / A[c][c]; for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
  }
  return b.map((v, i) => v / A[i][i]);
}

// ---------- câmera ao vivo ----------
// video: <video> com a câmera; area(): moldura em pixels do vídeo {x,y,w,h}; aviso(estado) a cada leitura:
// { fase: 'procura'|'longe'|'firme'|'pronto', txt, quad (pixels do vídeo, ou null), progresso 0..1 }
// Quando o documento fica parado por ~0,8 s, chama aoPronto(quad) uma vez. opc: limites do formato (ver PADRAO) e textos.
export function vigiar(video, area, aviso, aoPronto, opc) {
  const nome = (opc && opc.nome) || 'o documento';
  let parado = false, timer = 0, hist = [], disparou = false, ultimo = null;
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
  const FIRME_MS = 800;
  const passo = () => {
    if (parado) return;
    const t0 = performance.now();
    try { ler(); } catch (e) { /* um quadro ruim não para a câmera */ }
    const gasto = performance.now() - t0;
    timer = setTimeout(passo, Math.max(60, 140 - gasto));
  };
  function ler() {
    const vw = video.videoWidth, vh = video.videoHeight; if (!vw || !vh || video.readyState < 2) return;
    const m = area(); if (!m || m.w < 20) return;
    // área de busca: moldura com 14% de folga para cada lado
    const fx = m.w * 0.14, fy = m.h * 0.14;
    const rx = Math.max(0, m.x - fx), ry = Math.max(0, m.y - fy), rw = Math.min(vw, m.x + m.w + fx) - rx, rh = Math.min(vh, m.y + m.h + fy) - ry;
    const esc = LARG / rw, W = LARG, H = Math.max(40, Math.round(rh * esc));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    ctx.drawImage(video, rx, ry, rw, rh, 0, 0, W, H);
    const r = acharDocumento(ctx.getImageData(0, 0, W, H), { x: (m.x - rx) * esc, y: (m.y - ry) * esc, w: m.w * esc, h: m.h * esc }, opc);
    const agora = performance.now();
    const quad = r.quad ? r.quad.map(p => ({ x: rx + p.x / esc, y: ry + p.y / esc })) : null;
    if (!quad || r.cod) {
      hist = []; ultimo = null;
      aviso({ fase: r.cod === 'longe' ? 'longe' : 'procura', txt: r.cod === 'longe' ? 'Aproxime ' + nome : 'Encaixe ' + nome + ' dentro da moldura', quad: r.cod === 'longe' ? quad : null, progresso: 0 });
      return;
    }
    ultimo = { quad, em: agora };
    hist.push({ quad, em: agora });
    // parado = cantos mexendo menos de 1,8% da largura da moldura em relação a cada leitura recente
    const tol = m.w * 0.018;
    while (hist.length > 1 && hist.some((h, i) => i < hist.length - 1 && desvio(h.quad, quad) > tol)) hist.shift();
    const tempo = agora - hist[0].em, progresso = Math.min(1, tempo / FIRME_MS);
    if (progresso >= 1 && hist.length >= 4 && !disparou) {
      disparou = true; aviso({ fase: 'pronto', txt: 'Pronto! Tirando a foto…', quad, progresso: 1 });
      parar(); aoPronto(quad); return;
    }
    aviso({ fase: 'firme', txt: 'Segure firme…', quad, progresso });
  }
  function parar() { parado = true; clearTimeout(timer); }
  timer = setTimeout(passo, 300);
  return {
    parar,
    // último contorno achado há menos de 0,4 s (para o botão "Tirar foto" também recortar certinho)
    contorno: () => (ultimo && performance.now() - ultimo.em < 400) ? ultimo.quad : null,
  };
}
const desvio = (a, b) => Math.max(...a.map((p, i) => dist(p, b[i])));
