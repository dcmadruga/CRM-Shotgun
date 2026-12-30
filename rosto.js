// Verificação do rosto na selfie do cadastro (MediaPipe Face Landmarker, roda no aparelho, nada sai do navegador).
// A foto é tirada sozinha com exatamente um rosto centralizado no oval, de frente, de olhos abertos e parado. Não há prova de
// vida (a piscada saiu a pedido em 1.12.23.001): uma foto de outra foto pode passar. Bibliotecas e modelo ficam em lib/mediapipe (sem custo, sem CDN).
const BASE = new URL('lib/mediapipe/', import.meta.url).href;
let carga = null, emCpu = false;

async function criar(delegate) {
  const { FilesetResolver, FaceLandmarker } = await import(BASE + 'vision_bundle.mjs');
  const fs = await FilesetResolver.forVisionTasks(BASE);
  return FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: BASE + 'face_landmarker.task', delegate }, runningMode: 'VIDEO', numFaces: 2, outputFaceBlendshapes: true, minFaceDetectionConfidence: 0.6, minFacePresenceConfidence: 0.6 });
}

// Carrega uma vez e reaproveita. GPU quando dá; senão CPU.
export function carregar() {
  if (!carga) carga = criar('GPU').catch(() => { emCpu = true; return criar('CPU'); }).catch(e => { carga = null; emCpu = false; throw e; });
  return carga;
}

// Em alguns aparelhos a GPU carrega sem erro, mas nunca acha o rosto. Troca para a CPU, que vale até a página fechar.
async function trocarParaCpu() {
  const antes = await carregar(); if (emCpu) return antes;
  const novo = await criar('CPU');
  if (emCpu) { novo.close(); return carga; } // outra chamada já trocou
  emCpu = true; carga = Promise.resolve(novo); return novo;
}

// Lê um resultado do Face Landmarker. w,h = tamanho da imagem; a área visível é o quadrado central (como na tela e na foto salva).
// Oval da tela: centro no meio, raios 34% (largura) e 42% (altura) do quadrado.
function ler(res, w, h, arquivo) {
  const faces = res.faceLandmarks || [];
  if (!faces.length) return { ok: false, cod: 'sem', txt: arquivo ? 'Não encontramos um rosto nessa foto.' : 'Posicione o rosto dentro do oval.' };
  if (faces.length > 1) return { ok: false, cod: 'varios', txt: 'Só uma pessoa na foto, por favor.' };
  const lado = Math.min(w, h), ox = (w - lado) / 2, oy = (h - lado) / 2;
  const pts = faces[0].map(p => ({ x: (p.x * w - ox) / lado, y: (p.y * h - oy) / lado }));
  let x0 = 1, x1 = 0, y0 = 1, y1 = 0; pts.forEach(p => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); });
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, alt = y1 - y0;
  // De frente: o nariz (1) fica no meio entre os cantos de fora dos olhos (33 e 263); o meio dos olhos fica na altura certa entre testa (10) e queixo (152)
  const ol = pts[33], or = pts[263], na = pts[1], te = pts[10], qu = pts[152];
  const giro = (na.x - Math.min(ol.x, or.x)) / Math.max(1e-6, Math.abs(or.x - ol.x));
  const incl = ((ol.y + or.y) / 2 - te.y) / Math.max(1e-6, qu.y - te.y);
  const bs = {}; ((res.faceBlendshapes || [])[0]?.categories || []).forEach(c => { bs[c.categoryName] = c.score; });
  const olhos = Math.min(bs.eyeBlinkLeft ?? 0, bs.eyeBlinkRight ?? 0); // 0 = abertos, 1 = fechados
  const base = { olhos, giro, incl, alt, cx, cy };
  if (x0 < -0.04 || x1 > 1.04 || y0 < -0.06 || y1 > 1.06) return { ...base, ok: false, cod: 'corte', txt: arquivo ? 'O rosto está cortado. Envie uma foto com o rosto inteiro.' : 'Centralize o rosto no oval.' };
  if (alt < (arquivo ? 0.3 : 0.42)) return { ...base, ok: false, cod: 'longe', txt: arquivo ? 'O rosto está muito pequeno. Envie uma foto mais de perto.' : 'Aproxime um pouco o rosto.' };
  if (!arquivo && alt > 0.92) return { ...base, ok: false, cod: 'perto', txt: 'Afaste um pouco o rosto.' };
  if (!arquivo && (Math.abs(cx - 0.5) > 0.11 || Math.abs(cy - 0.5) > 0.12)) return { ...base, ok: false, cod: 'centro', txt: 'Centralize o rosto no oval.' };
  if (giro < 0.3 || giro > 0.7 || incl < 0.22 || incl > 0.5) return { ...base, ok: false, cod: 'frente', txt: arquivo ? 'O rosto precisa estar de frente para a câmera.' : 'Olhe de frente para a câmera.' };
  return { ...base, ok: true, cod: 'ok', txt: '' };
}

// Acompanha a câmera e tira a foto sozinho. onEstado({ fase, txt }) a cada mudança; fase: 'ajuste' | 'pronto'.
// Com o rosto enquadrado e de frente começa a contagem de CONTA ms: onConta(p, s) a cada quadro (p de 0 a 1, s = segundos que
// faltam) e onConta(null) quando ela é cancelada. Sair do lugar volta a contagem ao início; piscar ou uma falha curta (FOLGA) não.
// onFoto() é chamado uma única vez, no fim da contagem, com os olhos abertos e o rosto parado por SEGURA ms (foto sem tremer).
// Quem chama copia o quadro do vídeo ali mesmo. Devolve { parar }.
// Se em TROCA ms nenhum rosto ficou bom, passa a detectar na CPU.
const CONTA = 3000, SEGURA = 300, FOLGA = 350, TROCA = 3000;
export async function vigiar(video, onEstado, onFoto, onConta = () => {}) {
  let fl = await carregar(), quadro = null, inicio = 0, tentou = false, erro = false;
  let vivo = true, ultimo = -1, est = null, lo = 1, bom = null, conta = 0, visto = 0;
  // 'lo' é o nível de olhos abertos da pessoa (sorriso e olhos puxados já dão uns 0,3): o fechado é medido em relação a ele
  const fechado = () => Math.min(0.65, Math.max(0.45, lo + 0.25));
  const avisa = e => { if (!est || est.fase !== e.fase || est.txt !== e.txt) { est = e; onEstado(e); } };
  // Na CPU o quadro passa por um canvas comum, em vez de ir direto do vídeo para a placa de vídeo
  const imagem = () => {
    if (!emCpu) return video;
    if (!quadro) quadro = document.createElement('canvas');
    const k = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight)), w = Math.round(video.videoWidth * k), h = Math.round(video.videoHeight * k);
    if (quadro.width !== w || quadro.height !== h) { quadro.width = w; quadro.height = h; }
    quadro.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0, w, h); return quadro;
  };
  const passo = () => {
    if (!vivo) return;
    const t = performance.now();
    if (video.readyState >= 2 && video.videoWidth && t - ultimo > 66) {
      ultimo = t; if (!inicio) inicio = t;
      let r; try { r = ler(fl.detectForVideo(imagem(), t), video.videoWidth, video.videoHeight, false); } catch (e) { if (!erro) { erro = true; console.error('rosto', e); } r = { ok: false, cod: 'sem', txt: 'Posicione o rosto dentro do oval.' }; }
      if (r.cod === 'sem' || r.cod === 'varios') lo = 1; else lo = Math.min(lo + 0.002, r.olhos);
      if (!r.ok) {
        bom = null;
        if (!emCpu && !tentou && !visto && t - inicio > TROCA) { tentou = true; trocarParaCpu().then(n => { fl = n; }, e => console.error('rosto cpu', e)); }
        if (!conta || t - visto > FOLGA) { if (conta) { conta = 0; onConta(null); } avisa({ fase: 'ajuste', txt: r.txt }); }
      } else {
        visto = t; if (!conta) conta = t;
        const abertos = r.olhos <= fechado();
        if (!abertos) bom = null;
        else {
          if (!bom || Math.hypot(r.cx - bom.cx, r.cy - bom.cy) > 0.03 || Math.abs(r.alt - bom.alt) > 0.04) bom = { t, n: 0, cx: r.cx, cy: r.cy, alt: r.alt };
          bom.n++;
        }
        const fim = t - conta >= CONTA;
        avisa({ fase: 'pronto', txt: fim && !abertos ? 'Abra os olhos…' : 'Isso! Fique parado…' });
        if (fim && bom && bom.n >= 3 && t - bom.t >= SEGURA) { vivo = false; onConta(1, 1); onFoto(); return; }
      }
    }
    if (conta) { const p = Math.min(1, (performance.now() - conta) / CONTA); onConta(p, Math.max(1, Math.ceil(CONTA * (1 - p) / 1000))); }
    requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
  return { parar: () => { vivo = false; } };
}

// Desenho da contagem, igual no aceite e no cadastro: anel verde que se completa sobre o contorno do oval e o número (3, 2, 1)
// no canto de cima da caixa, fora do rosto. oval = elemento do contorno; caixa = onde vai o número (precisa de position).
// Devolve a função para passar em onConta.
export function anel(oval, caixa) {
  const w = oval.offsetWidth, h = oval.offsetHeight, e = 5, rx = (w - e) / 2, ry = (h - e) / 2, cy = h / 2;
  oval.innerHTML = `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true" style="position:absolute;left:50%;top:50%;width:${w}px;height:${h}px;transform:translate(-50%,-50%);overflow:visible;visibility:hidden"><path pathLength="100" d="M${w / 2} ${cy - ry}A${rx} ${ry} 0 0 1 ${w / 2} ${cy + ry}A${rx} ${ry} 0 0 1 ${w / 2} ${cy - ry}" fill="none" stroke="#22C55E" stroke-width="${e}" stroke-dasharray="100" stroke-dashoffset="100"/></svg>`;
  caixa.querySelector('.anelNum')?.remove();
  const n = document.createElement('span'); n.className = 'anelNum'; n.hidden = true; n.setAttribute('aria-hidden', 'true');
  n.style.cssText = 'position:absolute;top:8px;right:8px;z-index:2;width:44px;height:44px;border-radius:50%;background:#15803D;color:#fff;font-size:24px;font-weight:700;line-height:44px;text-align:center;pointer-events:none';
  caixa.appendChild(n);
  const svg = oval.firstChild, tr = svg.firstChild;
  return (p, s) => {
    n.hidden = p === null; svg.style.visibility = p === null ? 'hidden' : 'visible';
    if (p === null) return;
    tr.style.strokeDashoffset = 100 * (1 - p); if (n.textContent !== String(s)) n.textContent = s;
  };
}

// Confere uma foto enviada (sem câmera): um rosto só, inteiro, grande o bastante e de frente. Devolve { ok, txt }.
export async function conferirFoto(img) {
  const conferir = async fl => {
    await fl.setOptions({ runningMode: 'IMAGE' });
    try { return ler(fl.detect(img), img.naturalWidth || img.width, img.naturalHeight || img.height, true); }
    finally { await fl.setOptions({ runningMode: 'VIDEO' }); }
  };
  let r = null; try { r = await conferir(await carregar()); } catch (e) { if (emCpu) throw e; }
  return (r && r.cod !== 'sem') || emCpu ? r : conferir(await trocarParaCpu());
}
