// 1.12.10.061 (pedido do Diego): Anexos do cliente, comum a todos os setores.
// Junta num lugar só todos os arquivos já gravados do cliente, sem mudar nada do que é gravado:
//   propostas/{id}/anexos (Pré-Contrato, aceite do contrato: RG/CNH, selfie, contrato social; Pré TASK: certificado, logo, base)
//   tasks/{id}/anexos (cadastro direto e fotos dos processos dos setores)
// Os anexos do Pré TASK que foram tirados do campo (× e salvar) continuam no banco, mas não aparecem aqui:
// só entram os que ainda estão nos valores do Pré TASK, e cada um mostra a filial do campo (Central).
// Usado no Pré TASK (item Anexos, em Dos passos anteriores) e na tela Módulos do TASK (grupo Do cliente). Só leitura.
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CATS = [
    ['doc', 'Documentos do cliente', 'contrato social, documento e selfie do aceite'],
    ['cert', 'Certificado digital', ''],
    ['logo', 'Logo', ''],
    ['base', 'Arquivos da base', 'para a conversão de dados'],
    ['foto', 'Fotos dos processos', 'enviadas pelos setores no TASK'],
    ['outro', 'Outros arquivos', '']
  ];
  const SVG = { clipe: '<path d="M21 11.5 12.5 20a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L10.2 17.7a1.7 1.7 0 0 1-2.4-2.4L15.5 7.6"/>', doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>', cadeado: '<rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>' };
  const ehPfx = n => /\.(pfx|p12)$/i.test(n || '');
  function categoria(a) {
    const c = String(a.campo || ''), s = c + ' ' + (a.nome || '');
    if (a.etapa === 'modulo' || /^foto do processo/i.test(c)) return 'foto';
    if (/certificad|\be-?cnpj/i.test(c) || ehPfx(a.nome) || ehPfx(a.orig)) return 'cert';
    if (/contrato\s*social/i.test(s) || /^aceite\b/i.test(c) || /selfie|\b(rg|cnh)\b|documento/i.test(c)) return 'doc';
    if (/logo|marca/i.test(c)) return 'logo';
    if (/convers|legado|base/i.test(c) || /\.(csv|txt|xlsx?|ods)$/i.test(a.orig || a.nome || '')) return 'base';
    return 'outro';
  }
  // ordem dentro dos documentos: contrato social, documento (frente, verso), selfie
  const ordemDoc = a => { const s = (a.campo || '') + ' ' + (a.nome || ''); return /contrato\s*social/i.test(s) ? 0 : /selfie/i.test(s) ? 3 : /verso/i.test(s) ? 2 : 1; };
  const origemDe = a => a.etapa === 'modulo' ? 'Setor ' + (a.setor || '') : a.etapa === 4 ? 'Pré TASK' : /^aceite\b/i.test(a.campo || '') ? 'Aceite do contrato' : a.R && a.R[0] === 'tasks' ? 'Cadastro' : 'Pré-Contrato';
  const tsMs = x => x && x.toMillis ? x.toMillis() : x && x.seconds ? x.seconds * 1000 : typeof x === 'number' ? x : 0;
  const kb = n => { n = Number(n) || 0; return n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; };
  const ehImg = a => /^image\//.test(a.tipo || '') || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(a.orig || a.nome || '');
  const ehPdf = a => /pdf/i.test(a.tipo || '') || /\.pdf$/i.test(a.orig || a.nome || '');
  // Arquivo sem extensão (o cartão de contribuinte da SEFAZ costuma vir assim), página salva ou texto: o tipo só se sabe pelo
  // conteúdo. Mostra Visualizar e, ao ler o arquivo para a miniatura, tira o botão se não for algo que a tela consiga abrir
  const talvez = a => !ehImg(a) && !ehPdf(a) && (/^text\/(html|plain)/i.test(a.tipo || '') || /\.(html?|mht|mhtml|txt)$/i.test(a.orig || a.nome || '') || !/\.[a-z][a-z0-9]{1,5}$/i.test(a.orig || a.nome || ''));

  // Monta a lista a partir do que já foi lido. ops:
  //   an: anexos [{ id, R, ...dados do anexo }]  valores: valores do Pré TASK (C.v / etapa4.valores)
  //   filiais: [{ cod, razao }]  setores: { mid: título } para as fotos dos processos
  function montar(ops) {
    const vals = ops.valores || null, fils = ops.filiais || [], noE4 = {};
    if (vals) Object.entries(vals).forEach(([k, l]) => { if (!Array.isArray(l)) return; const m = k.match(/^f(\d+)__/); l.forEach(x => { if (x && x.id) noE4[x.id] = { nome: x.nome, senha: String(vals[k + '__senha'] || ''), fil: m && fils.length > 1 ? (fils[+m[1]] || {}).cod || 'F' + (+m[1] + 1) : '' }; }); });
    const vistos = new Set();
    return (ops.an || []).filter(a => {
      if (!a || !a.id || vistos.has(a.id)) return false; vistos.add(a.id);
      return a.etapa !== 4 || !vals || !!noE4[a.id]; // anexo do Pré TASK tirado do campo: fica fora
    }).map(a => {
      const e4 = noE4[a.id] || {}, it = { ...a, nome: e4.nome || a.nome || a.orig || 'arquivo', fil: e4.fil || '', senha: e4.senha || '', setor: a.mid && ops.setores ? ops.setores[a.mid] || '' : '' };
      it.cat = categoria(it); it.origem = origemDe(it); return it;
    });
  }
  async function ler(F, db, R) { try { return (await F.getDocs(F.collection(db, ...R, 'anexos'))).docs.map(d => ({ id: d.id, R, ...d.data() })); } catch (e) { return []; } }
  // Lê do banco: a proposta (se houver) e o card do TASK (se houver)
  async function listar(F, db, ops) {
    const rs = [ops.pid ? ['propostas', ops.pid] : null, ops.tid ? ['tasks', ops.tid] : null].filter(Boolean);
    const an = (await Promise.all(rs.map(R => ler(F, db, R)))).flat();
    return montar({ ...ops, an });
  }

  function itemHtml(a) {
    const auto = talvez(a), mini = ehImg(a) || ehPdf(a) || auto, cert = a.cat === 'cert';
    const ico = `<svg viewBox="0 0 24 24" aria-hidden="true">${cert ? SVG.cadeado : ehPdf(a) || auto ? SVG.doc : SVG.clipe}</svg>`, ver = mini && !cert;
    const meta = [a.origem, String(a.campo || '').replace(/^aceite:\s*/i, '').replace(/^foto do processo:\s*[^›]*›\s*/i, 'Processo: '), kb(a.tamanho)].filter(Boolean);
    const quando = tsMs(a.em) ? new Date(tsMs(a.em)).toLocaleDateString('pt-BR') : '';
    return `<li class="sganx-it" data-sgafil="${esc(a.fil)}">
      <button type="button" class="sganx-mini" ${ver ? 'data-sgavis="1"' : 'disabled'} data-sgaid="${esc(a.id)}" data-sgar="${esc(a.R.join('/'))}" title="${ver ? 'Visualizar' : cert ? 'Certificado digital: use Baixar' : 'Use Baixar para abrir'}">${ver ? `<img alt="" data-sgamini="${auto ? 'auto' : ehPdf(a) ? 'pdf' : 'img'}" hidden>` : ''}<span>${ico}</span></button>
      <div class="sganx-tx"><b title="${esc(a.nome)}">${esc(a.nome)}</b><small>${esc(meta.join(' · '))}${quando ? ' · ' + esc(quando) : ''}</small>
        ${cert && a.senha ? senhaHtml(a.senha) : ''}<div class="sganx-bt">${a.fil ? `<em class="sganx-fil">${esc(a.fil)}</em>` : ''}${cert && a.senha ? '<button type="button" data-sgacp="1" title="Copiar a senha do certificado">Copiar senha</button>' : ''}${!ver ? '' : `<button type="button" data-sgavis="1" data-sgaid="${esc(a.id)}" data-sgar="${esc(a.R.join('/'))}">Visualizar</button>`}<button type="button" data-sgabx="1" data-sgaid="${esc(a.id)}" data-sgar="${esc(a.R.join('/'))}" data-nome="${esc(a.nome)}">⬇ Baixar</button></div></div></li>`;
  }
  // 1.12.11.002 (pedido do Diego): senha do certificado no card (a do campo, __senha nos valores), oculta, com o olho e Copiar senha
  const senhaHtml = sn => { const inp = `<input type="password" readonly value="${esc(sn)}" aria-label="Senha do certificado" class="sganx-sn">`;
    return `<div class="sganx-snl"><span>Senha</span>${window.olhoSenha ? window.olhoSenha(inp) : inp}</div>`; };
  // ops.filiais: chips para filtrar por filial (Central com 2 ou mais); ops.pend: pendências do Pré-Contrato
  function html(itens, ops = {}) {
    const fils = (ops.filiais || []).filter(f => f && f.cod), comFil = fils.length > 1 && itens.some(a => a.fil);
    const grupos = CATS.map(([k, t, sub]) => {
      let l = itens.filter(a => a.cat === k); if (!l.length) return '';
      l = l.sort((x, y) => (k === 'doc' ? ordemDoc(x) - ordemDoc(y) : 0) || String(x.fil).localeCompare(String(y.fil), 'pt', { numeric: true }) || tsMs(x.em) - tsMs(y.em));
      return `<div class="sganx-g" data-sgacat="${k}"><b class="sganx-gt">${esc(t)} <span>(${l.length})</span>${sub ? `<small>${esc(sub)}</small>` : ''}</b><ul class="sganx-l">${l.map(itemHtml).join('')}</ul></div>`;
    }).join('');
    const pend = ops.pend && ops.pend.length ? `<p class="sganx-pend">Pendente: ${esc(ops.pend.join(', '))}. O cliente vai enviar depois pelo link do Pré-Contrato.</p>` : '';
    const chips = comFil ? `<div class="sganx-chips" role="group" aria-label="Filial"><button type="button" data-sgaf="" aria-pressed="true">Todas</button>${fils.map(f => `<button type="button" data-sgaf="${esc(f.cod)}" aria-pressed="false">${esc(f.cod)}</button>`).join('')}</div>` : '';
    return `<div class="sganx">${pend}${chips}${grupos || '<p class="sganx-vazio">Nenhum arquivo do cliente ainda.</p>'}</div>`;
  }

  // Tipo pelo conteúdo (sefaz.js): PDF, imagem, página salva (text/html) ou texto; '' se não reconhecer
  async function tipoReal(u8, nome) {
    if (!window.SefazIE) return '';
    const t = await window.SefazIE.tipoPeloConteudo(new File([u8], nome || 'arquivo'));
    return t !== 'texto' ? t : /<(!doctype html|html|body|table|div)\b/i.test(new TextDecoder('latin1').decode(u8)) && !/^mime-version:/im.test(new TextDecoder('latin1').decode(u8.slice(0, 2048))) ? 'text/html' : 'text/plain';
  }
  const ehTexto = tipo => /^text\/(html|plain)/i.test(tipo || '');
  // Página salva ou texto num quadro isolado: o arquivo vem do cliente, então não roda scripts, não busca nada na internet e não tem links
  async function quadro(b) {
    const q = document.createElement('iframe'); q.setAttribute('sandbox', ''); q.setAttribute('referrerpolicy', 'no-referrer'); q.title = 'Conteúdo do arquivo';
    const u8 = new Uint8Array(await b.arrayBuffer()); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { t = new TextDecoder('windows-1252').decode(u8); }
    let corpo;
    if (/^text\/html/i.test(b.type)) {
      const d = new DOMParser().parseFromString(t, 'text/html');
      d.querySelectorAll('script,noscript,meta,base,link,iframe,frame,object,embed').forEach(x => x.remove());
      d.querySelectorAll('[href]').forEach(x => x.removeAttribute('href')); d.querySelectorAll('[*|href]').forEach(x => x.removeAttributeNS('http://www.w3.org/1999/xlink', 'href'));
      d.querySelectorAll('[src],[srcset],[background],[poster]').forEach(x => { ['srcset', 'background', 'poster'].forEach(k => x.removeAttribute(k)); if (!/^data:image\//i.test(x.getAttribute('src') || '')) x.removeAttribute('src'); });
      corpo = d.head.innerHTML + d.body.outerHTML;
    } else {
      if (/^mime-version:/im.test(t.slice(0, 2048)) && window.SefazIE) t = await window.SefazIE.textoDeArquivo(new File([b], 'pagina')); // página salva em .mht
      corpo = `<pre style="margin:16px;font:14px/1.5 sans-serif;white-space:pre-wrap;overflow-wrap:anywhere">${esc(t)}</pre>`;
    }
    q.srcdoc = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:"><style>html{background:#fff;color:#111;font-family:sans-serif}</style>${corpo}`;
    return q;
  }

  async function blob(F, db, R, aid) {
    const meta = (await F.getDoc(F.doc(db, ...R, 'anexos', aid))).data() || {};
    const ps = await F.getDocs(F.collection(db, ...R, 'anexos', aid, 'partes'));
    const b64 = ps.docs.sort((x, y) => x.id.localeCompare(y.id)).map(x => x.data().d).join('').replace(/\s/g, '');
    const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    let tipo = meta.tipo || ''; if (!/\//.test(tipo) || /octet/.test(tipo)) { const n = meta.orig || meta.nome || ''; tipo = /\.pdf$/i.test(n) ? 'application/pdf' : /\.jpe?g$/i.test(n) ? 'image/jpeg' : /\.png$/i.test(n) ? 'image/png' : await tipoReal(u8, n) || tipo || 'application/octet-stream'; }
    return { blob: new Blob([u8], { type: tipo }), meta };
  }
  const CACHE = new Map(); // id → Promise<{ blob, meta }>
  const pegar = (F, db, R, aid) => { const k = R.join('/') + '/' + aid; if (!CACHE.has(k)) { const p = blob(F, db, R, aid); CACHE.set(k, p); p.catch(() => CACHE.delete(k)); } return CACHE.get(k); };
  let csP = null;
  const carregaCS = () => window.ContratoSocial ? Promise.resolve(window.ContratoSocial) : (csP = csP || new Promise((ok, err) => { const sc = document.createElement('script'); sc.src = 'contrato-social.js'; sc.onload = () => ok(window.ContratoSocial); sc.onerror = () => { csP = null; err(new Error('pdf')); }; document.head.appendChild(sc); }));

  // Liga os botões (Visualizar, Baixar, filtro de filial) e carrega as miniaturas de imagens e PDFs (até 4 MB)
  function ligar(root, F, db, itens, aviso) {
    if (!root) return; const box = root.querySelector('.sganx'); if (!box) return;
    const porId = new Map((itens || []).map(a => [a.R.join('/') + '/' + a.id, a]));
    box.querySelectorAll('img[data-sgamini]').forEach(im => {
      const bt = im.closest('[data-sgaid]'), R = bt.dataset.sgar.split('/'), a = porId.get(bt.dataset.sgar + '/' + bt.dataset.sgaid) || {};
      if ((a.tamanho || 0) > 4 * 1024 * 1024) return;
      pegar(F, db, R, bt.dataset.sgaid).then(async ({ blob: b }) => {
        const auto = im.dataset.sgamini === 'auto';
        if (auto && ehTexto(b.type)) { const q = await quadro(b), s = im.nextElementSibling; q.tabIndex = -1; q.setAttribute('aria-hidden', 'true'); im.replaceWith(q); if (s) s.hidden = true; return; }
        if (auto && !/^image\/|pdf/.test(b.type)) { const v = bt.closest('.sganx-it').querySelector('.sganx-bt [data-sgavis]'); if (v) v.remove(); bt.disabled = true; bt.title = 'Use Baixar para abrir'; return; }
        const src = (auto ? /pdf/.test(b.type) : im.dataset.sgamini === 'pdf') ? (await (await carregaCS()).miniatura(new File([b], 'a.pdf', { type: 'application/pdf' }), 160)).url : URL.createObjectURL(b);
        im.onload = () => { im.hidden = false; const s = im.nextElementSibling; if (s) s.hidden = true; }; im.src = src;
      }).catch(() => {});
    });
    box.addEventListener('click', async ev => {
      const f = ev.target.closest('[data-sgaf]');
      if (f) { box.querySelectorAll('[data-sgaf]').forEach(x => x.setAttribute('aria-pressed', String(x === f))); const v = f.dataset.sgaf; box.querySelectorAll('.sganx-it').forEach(li => { li.hidden = !!v && !!li.dataset.sgafil && li.dataset.sgafil !== v; }); box.querySelectorAll('.sganx-g').forEach(g => { g.hidden = ![...g.querySelectorAll('.sganx-it')].some(li => !li.hidden); }); return; }
      const cp = ev.target.closest('[data-sgacp]');
      if (cp) { const v = (cp.closest('.sganx-it').querySelector('.sganx-sn') || {}).value || ''; try { await navigator.clipboard.writeText(v); cp.textContent = 'Copiada'; setTimeout(() => { cp.textContent = 'Copiar senha'; }, 1500); } catch (e) { if (aviso) aviso('Não foi possível copiar. Toque no olho e copie a senha.'); } return; }
      const b = ev.target.closest('[data-sgavis],[data-sgabx]'); if (!b || b.disabled) return;
      const R = b.dataset.sgar.split('/'), aid = b.dataset.sgaid, a = porId.get(b.dataset.sgar + '/' + aid) || {};
      if (b.dataset.sgavis && window.sgVerArquivo) return window.sgVerArquivo(a.nome || 'Anexo', [a.origem, a.campo, a.fil].filter(Boolean).join(' · '), async () => { const r = await pegar(F, db, R, aid); return { blob: r.blob, nome: a.nome || r.meta.nome || 'anexo' }; }, { direto: true });
      b.disabled = true; const tx = b.textContent; b.textContent = 'Baixando…';
      try { const r = await pegar(F, db, R, aid), url = URL.createObjectURL(r.blob), l = document.createElement('a'); l.href = url; l.download = b.dataset.nome || a.nome || r.meta.nome || 'anexo'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
      catch (e) { if (aviso) aviso('Não foi possível baixar o anexo (' + (e.code || e.message) + ').'); }
      finally { b.disabled = false; b.textContent = tx; }
    });
  }

  const css = `
.sganx{display:flex;flex-direction:column;gap:14px}
.sganx-pend{margin:0;color:var(--danger);font-weight:600;font-size:13px}
.sganx-vazio{margin:0;color:var(--muted);font-size:13px}
.sganx-chips{display:flex;flex-wrap:wrap;gap:6px}
.sganx-chips button{min-height:0;padding:5px 14px;border-radius:999px;border:1px solid var(--line);background:var(--field);color:var(--fg);font-size:12.5px;font-weight:600}
.sganx-chips button[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}
.sganx-g[hidden],.sganx-it[hidden]{display:none}
.sganx-gt{display:flex;align-items:baseline;gap:6px;flex-wrap:wrap;font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--accent-text);margin-bottom:8px}
.sganx-gt span{color:var(--muted);font-weight:500}.sganx-gt small{text-transform:none;letter-spacing:0;color:var(--muted);font-weight:500;font-size:12px}
.sganx-l{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:8px}
.sganx-it{display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--field);min-width:0}
.sganx-mini{flex:none;width:64px;height:64px;padding:0;min-height:0;border:1px solid var(--line);border-radius:8px;background:#fff;display:grid;place-items:center;overflow:hidden;cursor:zoom-in;font-size:24px}
.sganx-mini svg{width:26px;height:26px;fill:none;stroke:var(--accent-text);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.sganx-mini:disabled{cursor:default;opacity:1;background:var(--chip-bg)}
.sganx-mini img{width:100%;height:100%;object-fit:contain}.sganx-mini iframe{width:640px;height:640px;border:0;transform:scale(.1);transform-origin:0 0;pointer-events:none;place-self:start}.sganx-mini img[hidden],.sganx-mini span[hidden]{display:none}
.sganx-tx{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}
.sganx-tx b{font-weight:600;font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sganx-tx small{color:var(--muted);font-size:12px;line-height:1.35}
.sganx-bt{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:4px}
.sganx-bt button{min-height:0;padding:4px 12px;font-size:12.5px;font-weight:600;border-radius:8px}
.sganx-snl{display:flex;align-items:center;gap:6px;margin-top:4px;flex-wrap:wrap}.sganx-snl>span{font-size:12px;font-weight:600;color:var(--muted)}
.sganx-snl .olhow{flex:0 1 170px;width:170px;max-width:170px}.sganx-snl input{min-height:0;padding:5px 10px;font-size:13px;border-radius:8px;width:100%}
.sganx-snl>button{min-height:0;padding:4px 12px;font-size:12.5px;font-weight:600;border-radius:8px}
.sganx-fil{font-style:normal;font-size:11.5px;font-weight:700;color:var(--accent-text);border:1px solid var(--accent-text);border-radius:6px;padding:1px 6px}
@media (max-width:640px){.sganx-l{grid-template-columns:1fr}}
`;
  function estilos() { if (document.getElementById('sganxCss')) return; const s = document.createElement('style'); s.id = 'sganxCss'; s.textContent = css; document.head.appendChild(s); }

  window.SgAnexos = { montar, listar, html, ligar, estilos, categoria, ehTexto, quadro };
})();
