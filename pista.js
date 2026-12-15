// Pista (1.12.14.012, pedido do Diego): bloco do Pré TASK, dentro de Implantação, com o cadastro da pista do posto.
// Não é obrigatório: começa com "Configurar Pista?" (Sim / Não). Com Não, ou sem resposta, nada é pedido e o Pré TASK finaliza
// normalmente. Com Sim aparecem, todos opcionais:
//   Concentrador: marca, modelo, conexão e IP
//   Tanques: nº, combustível (nome livre, com sugestões), capacidade em litros e observações
//   Bombas e bicos: bomba nº, marca, modelo, série, 4 lacres (o lacre é da bomba) e os bicos (nº e o tanque de onde puxa)
//   Combustíveis e preços: a bandeira do posto só para consulta (vem do item Integração) e combustível, preço de custo e de venda
// Fica por filial na Central (chave f0__pista, f1__pista…) e numa chave só no Posto simples (pista). O valor é um objeto:
//   { usa, conc: { marca, modelo, conexao, ip }, tanques: [{ n, comb, cap, obs }],
//     bombas: [{ n, marca, modelo, serie, lacres: [4], bicos: [{ n, tq }] }], combs: [{ comb, custo, venda }] }
// O Pré TASK (pretask.js) desenha com html(), lê a tela com ler(), grava o texto legível com legivel() e liga os botões com ligar().
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const COMBUSTIVEIS = ['Gasolina comum', 'Gasolina aditivada', 'Gasolina Premium', 'Etanol', 'Etanol aditivado', 'Diesel S10', 'Diesel S10 aditivado', 'Diesel S500', 'Diesel S500 aditivado', 'Arla 32', 'GNV'];
  const CONEXOES = ['IP', 'Serial', 'USB'];
  const vazio = () => ({ usa: '', conc: { marca: '', modelo: '', conexao: '', ip: '' }, tanques: [], bombas: [], combs: [] });
  const tem = x => String(x ?? '').trim() !== '';

  const css = `
.pista .ptgrid{grid-template-columns:repeat(auto-fit,minmax(180px,1fr))}
.pista .pistacorpo{display:contents}.pista .pistacorpo[hidden]{display:none}
.pista .ptlrow>.ptf.pcurto{flex:0 1 90px}.pista .ptlrow>.ptf.pmedio{flex:0 1 160px}
.pista .ptlrow input,.pista .ptlrow select{width:100%}
.pistabomba{border:1px solid var(--line);border-radius:var(--raio-sm,8px);background:var(--surface-2,var(--field));overflow:hidden}
.pistabomba>.ptlrow{border:0;border-radius:0;border-bottom:1px solid var(--line)}
.pistabomba .pbsub{padding:10px 12px;border-bottom:1px solid var(--line)}.pistabomba .pbsub:last-child{border-bottom:0}
.pistabomba .pbsub>p{margin:0 0 8px;font-size:12.5px;font-weight:700;color:var(--muted)}
.pistabomba .pblacres{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px 10px}.pistabomba .pblacres input{width:100%}
.pistabomba .pbicos .ptlrow{background:var(--surface)}
.pista .pnada{margin:0;text-align:center;font-size:12.5px;color:var(--muted)}
.pista .pband{padding:9px 12px;border:1px solid var(--line);border-radius:var(--raio-sm,8px);background:var(--field);color:var(--fg);font-weight:500}
.pista .pband small{display:block;margin-top:2px;font-size:11.5px;color:var(--muted);font-weight:500}
.ptsoler .pista [data-pistaadd],.ptsoler .pista [data-pistarm]{display:none!important}
@media (max-width:560px){.pista .ptlrow>*{order:3}.pista .ptlrow>.ptf{flex:1 1 100%!important}.pista .ptlrow>.ptf.pcurto,.pista .ptlrow>.ptf.pmedio{flex:0 1 calc(50% - 6px)!important}.pista .ptlrow>.ptf:first-child{order:1}.pista .ptlrow>.ptlrm{order:2;margin-left:auto}.pista [data-pl="comb"]>.ptlrm{order:4}}
`;
  function estilos() { if (document.getElementById('pistaCss')) return; const s = document.createElement('style'); s.id = 'pistaCss'; s.textContent = css; document.head.appendChild(s); }

  // Normaliza o que veio gravado (ou nada) para o formato completo
  function norm(o) {
    const v = vazio(); if (!o || typeof o !== 'object') return v;
    const arr = x => Array.isArray(x) ? x.filter(y => y && typeof y === 'object') : [];
    v.usa = o.usa === 'Sim' || o.usa === 'Não' ? o.usa : '';
    Object.keys(v.conc).forEach(k => { v.conc[k] = String((o.conc && o.conc[k]) || ''); });
    v.tanques = arr(o.tanques).map(t => ({ n: String(t.n || ''), comb: String(t.comb || ''), cap: String(t.cap || ''), obs: String(t.obs || '') }));
    v.bombas = arr(o.bombas).map(b => ({ n: String(b.n || ''), marca: String(b.marca || ''), modelo: String(b.modelo || ''), serie: String(b.serie || ''),
      lacres: [0, 1, 2, 3].map(i => String((Array.isArray(b.lacres) && b.lacres[i]) || '')), bicos: arr(b.bicos).map(x => ({ n: String(x.n || ''), tq: String(x.tq || '') })) }));
    v.combs = arr(o.combs).map(c => ({ comb: String(c.comb || ''), custo: String(c.custo || ''), venda: String(c.venda || '') }));
    return v;
  }

  /* ---------- Tela ---------- */
  const campo = (l, f, v, cls, ph, extra) => `<label class="ptf${cls ? ' ' + cls : ''}"><span>${esc(l)}</span><input data-pf="${f}" value="${esc(v)}"${ph ? ` placeholder="${esc(ph)}"` : ''}${extra || ''}></label>`;
  const rm = o => `<button type="button" class="ptlrm" data-pistarm="${o}" title="Remover" aria-label="Remover">×</button>`;
  const add = (o, t) => `<button type="button" class="ptladd" data-pistaadd="${o}">+ Adicionar ${t}</button>`;
  const combIn = (v, pref) => `<input data-pf="comb" value="${esc(v)}" list="pistaCombs" placeholder="Ex.: Gasolina comum" autocomplete="off">`;
  const rotTanque = t => 'T' + (tem(t.n) ? String(t.n).trim() : '?') + (tem(t.comb) ? ' · ' + String(t.comb).trim() : '');
  const tanqueRow = t => `<div class="ptlrow" data-pl="tanque">${campo('Nº', 'n', t.n, 'pcurto', '1', ' inputmode="numeric"')}<label class="ptf"><span>Combustível</span>${combIn(t.comb)}</label>${campo('Capacidade (litros)', 'cap', t.cap, 'pmedio', '15000', ' inputmode="numeric"')}${campo('Observações', 'obs', t.obs)}${rm('tanque')}</div>`;
  const opsTanque = (tanques, sel) => `<option value="">Escolha</option>` + tanques.filter(t => tem(t.n)).map(t => `<option value="${esc(String(t.n).trim())}"${String(t.n).trim() === String(sel).trim() ? ' selected' : ''}>${esc(rotTanque(t))}</option>`).join('')
    + (tem(sel) && !tanques.some(t => String(t.n).trim() === String(sel).trim()) ? `<option value="${esc(sel)}" selected>T${esc(sel)} (tanque removido)</option>` : '');
  const bicoRow = (b, tanques) => `<div class="ptlrow" data-pl="bico">${campo('Bico nº', 'n', b.n, 'pcurto', '1', ' inputmode="numeric"')}<label class="ptf"><span>Tanque / combustível</span><select data-pf="tq">${opsTanque(tanques, b.tq)}</select></label>${rm('bico')}</div>`;
  const bombaBox = (b, tanques) => `<div class="pistabomba" data-pl="bomba">
    <div class="ptlrow">${campo('Bomba nº', 'n', b.n, 'pcurto', '1', ' inputmode="numeric"')}${campo('Marca', 'marca', b.marca, '', 'Ex.: Gilbarco')}${campo('Modelo', 'modelo', b.modelo)}${campo('Série', 'serie', b.serie)}${rm('bomba')}</div>
    <div class="pbsub"><p>Lacres da bomba</p><div class="pblacres">${b.lacres.map((x, i) => `<input data-pf="lacre${i}" value="${esc(x)}" placeholder="Lacre ${i + 1}" aria-label="Lacre ${i + 1}">`).join('')}</div></div>
    <div class="pbsub"><p>Bicos da bomba</p><div class="ptlista pbicos">${b.bicos.length ? '' : '<p class="pnada">Nenhum bico nesta bomba.</p>'}${b.bicos.map(x => bicoRow(x, tanques)).join('')}${add('bico', 'bico')}</div></div>
  </div>`;
  const combRow = c => `<div class="ptlrow" data-pl="comb"><label class="ptf"><span>Combustível</span>${combIn(c.comb)}</label>${campo('Preço de custo (R$)', 'custo', c.custo, 'pmedio', '0,00', ' inputmode="decimal"')}${campo('Preço de venda (R$)', 'venda', c.venda, 'pmedio', '0,00', ' inputmode="decimal"')}${rm('comb')}</div>`;
  const bandHtml = b => `<div class="pband" data-pistaband>${b ? esc(b) : 'Ainda não informada'}<small>Vem do item Integração (Qual Bandeira). Para mudar, altere lá.</small></div>`;

  // Um bloco (uma filial, ou o posto): key = chave do valor (f0__pista ou pista); band = bandeira da Integração (texto)
  function secao({ key, titulo, sub, val, band, attrs }) {
    estilos();
    const o = norm(val), sim = o.usa === 'Sim';
    return `<div class="ptsec pista" data-pista="${esc(key)}"${attrs || ''}><h5>${esc(titulo || 'Pista')}${sub ? `<small>${esc(sub)}</small>` : ''}</h5><div class="ptgrid">
      <div class="ptf full"><span>Configurar Pista?</span><div class="ptseg" data-pistasn>${['Sim', 'Não'].map(x => `<button type="button" data-v="${x}" aria-pressed="${o.usa === x}">${x}</button>`).join('')}</div><small class="hint" style="font-weight:500">Opcional. Com Não, ou sem resposta, o Pré TASK finaliza normalmente.</small></div>
      <div class="pistacorpo"${sim ? '' : ' hidden'}>
        <p class="ptbtit full">Concentrador</p>
        <div class="full ptgrid" data-pl="conc">${campo('Marca', 'marca', o.conc.marca, '', 'Ex.: Company')}${campo('Modelo', 'modelo', o.conc.modelo, '', 'Ex.: X1')}<label class="ptf"><span>Conexão</span><select data-pf="conexao"><option value="">Escolha</option>${CONEXOES.concat(tem(o.conc.conexao) && !CONEXOES.includes(o.conc.conexao) ? [o.conc.conexao] : []).map(x => `<option${x === o.conc.conexao ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>${campo('IP', 'ip', o.conc.ip, '', '192.168.0.10')}</div>
        <p class="ptbtit full">Tanques</p>
        <div class="ptlista full" data-pll="tanque">${o.tanques.map(tanqueRow).join('')}${add('tanque', 'tanque')}</div>
        <p class="ptbtit full">Bombas e bicos</p>
        <div class="ptlista full" data-pll="bomba">${o.bombas.map(b => bombaBox(b, o.tanques)).join('')}${add('bomba', 'bomba')}</div>
        <p class="ptbtit full">Combustíveis e preços</p>
        <div class="ptf full"><span>Bandeira do posto</span>${bandHtml(band)}</div>
        <div class="ptlista full" data-pll="comb">${o.combs.map(combRow).join('')}${add('comb', 'combustível')}</div>
      </div>
    </div></div>`;
  }
  // Lista de sugestões dos combustíveis (uma só na tela)
  const datalist = () => `<datalist id="pistaCombs">${COMBUSTIVEIS.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;

  /* ---------- Leitura ---------- */
  const val = (el, f) => { const x = el && el.querySelector(`:scope [data-pf="${f}"]`); return x ? String(x.value || '').trim() : ''; };
  const linhas = (box, tipo) => box ? [...box.querySelectorAll(`:scope > [data-pl="${tipo}"]`)] : [];
  function lerSec(sec) {
    const o = vazio();
    o.usa = sec.querySelector('[data-pistasn] [aria-pressed=true]')?.dataset.v || '';
    const conc = sec.querySelector('[data-pl="conc"]'); Object.keys(o.conc).forEach(k => { o.conc[k] = val(conc, k); });
    const tb = sec.querySelector('[data-pll="tanque"]'), bb = sec.querySelector('[data-pll="bomba"]'), cb = sec.querySelector('[data-pll="comb"]');
    o.tanques = linhas(tb, 'tanque').map(r => ({ n: val(r, 'n'), comb: val(r, 'comb'), cap: val(r, 'cap'), obs: val(r, 'obs') }));
    o.bombas = linhas(bb, 'bomba').map(b => { const cab = b.querySelector(':scope > .ptlrow');
      return { n: val(cab, 'n'), marca: val(cab, 'marca'), modelo: val(cab, 'modelo'), serie: val(cab, 'serie'), lacres: [0, 1, 2, 3].map(i => val(b, 'lacre' + i)),
        bicos: linhas(b.querySelector('.pbicos'), 'bico').map(r => ({ n: val(r, 'n'), tq: val(r, 'tq') })) }; });
    o.combs = linhas(cb, 'comb').map(r => ({ comb: val(r, 'comb'), custo: val(r, 'custo'), venda: val(r, 'venda') }));
    return o;
  }
  function ler(root, key) { const s = root && root.querySelector(`[data-pista="${CSS.escape(key)}"]`); return s ? lerSec(s) : null; }
  // O que vale guardar: linhas vazias saem; sem resposta e sem nada preenchido, nada é gravado (null)
  function limpar(o) {
    o = norm(o); const algum = x => Object.values(x).some(y => Array.isArray(y) ? y.some(tem) : tem(y));
    const r = { usa: o.usa, conc: o.conc, tanques: o.tanques.filter(algum), combs: o.combs.filter(algum),
      bombas: o.bombas.map(b => ({ ...b, bicos: b.bicos.filter(algum) })).filter(b => algum({ ...b, bicos: '' }) || b.bicos.length) };
    const preenchido = algum(r.conc) || r.tanques.length || r.bombas.length || r.combs.length;
    return r.usa || preenchido ? r : null;
  }

  /* ---------- Texto legível (vai para o TASK) ---------- */
  // pre: prefixo do rótulo ("F2 - " na Central). Com Não, só a resposta; com Sim, um texto por parte que tiver dado
  function legivel(o, pre) {
    o = limpar(o); const out = {}; if (!o) return out; pre = pre || '';
    out[pre + 'Configurar Pista?'] = o.usa || 'Sem resposta';
    if (o.usa !== 'Sim') return out;
    const j = xs => xs.filter(x => typeof x === 'string' && tem(x)).join(' · ');
    const c = o.conc, cTxt = j([c.marca && 'Marca: ' + c.marca, c.modelo && 'Modelo: ' + c.modelo, c.conexao && 'Conexão: ' + c.conexao, c.ip && 'IP: ' + c.ip]);
    if (cTxt) out[pre + 'Pista - Concentrador'] = cTxt;
    const tq = n => o.tanques.find(t => String(t.n).trim() === String(n).trim());
    if (o.tanques.length) out[pre + 'Pista - Tanques'] = o.tanques.map(t => j([rotTanque(t), t.cap && t.cap + ' L', t.obs])).join('\n');
    if (o.bombas.length) out[pre + 'Pista - Bombas e bicos'] = o.bombas.map(b => j(['Bomba ' + (b.n || '?'), b.marca, b.modelo, b.serie && 'Série ' + b.serie, b.lacres.some(tem) && 'Lacres: ' + b.lacres.filter(tem).join(', '),
      b.bicos.length && 'Bicos: ' + b.bicos.map(x => 'bico ' + (x.n || '?') + (tem(x.tq) ? ' (' + (tq(x.tq) ? rotTanque(tq(x.tq)) : 'T' + x.tq) + ')' : '')).join(', ')])).join('\n');
    if (o.combs.length) out[pre + 'Pista - Combustíveis e preços'] = o.combs.map(x => j([x.comb || 'Combustível', x.custo && 'custo R$ ' + x.custo, x.venda && 'venda R$ ' + x.venda])).join('\n');
    return out;
  }

  /* ---------- Botões ---------- */
  // Os bicos escolhem o tanque da lista de tanques da mesma filial: a lista acompanha o que é digitado nos tanques
  function atualizarBicos(sec) {
    const ts = linhas(sec.querySelector('[data-pll="tanque"]'), 'tanque').map(r => ({ n: val(r, 'n'), comb: val(r, 'comb') }));
    sec.querySelectorAll('[data-pl="bico"] select[data-pf="tq"]').forEach(s => { const v = s.value; s.innerHTML = opsTanque(ts, v); });
  }
  function ligar(root, mudou) {
    if (!root || root.dataset.pistaOn) return; root.dataset.pistaOn = '1';
    const avisa = el => { el.dispatchEvent(new Event('change', { bubbles: true })); if (mudou) mudou(); };
    root.addEventListener('click', ev => {
      const sec = ev.target.closest && ev.target.closest('[data-pista]'); if (!sec) return;
      const sn = ev.target.closest('[data-pistasn] > button');
      if (sn) { if (sn.disabled) return; const ja = sn.getAttribute('aria-pressed') === 'true';
        sn.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === sn && !ja)));
        sec.querySelector('.pistacorpo').hidden = !(sn.dataset.v === 'Sim' && !ja); avisa(sn); return; }
      const a = ev.target.closest('[data-pistaadd]');
      if (a) { const t = a.dataset.pistaadd, o = lerSec(sec), box = a.parentElement;
        const prox = xs => String(xs.reduce((m, x) => Math.max(m, parseInt(x.n, 10) || 0), 0) + 1);
        let h = '';
        if (t === 'tanque') h = tanqueRow({ n: prox(o.tanques), comb: '', cap: '', obs: '' });
        if (t === 'bomba') h = bombaBox({ n: prox(o.bombas), marca: '', modelo: '', serie: '', lacres: ['', '', '', ''], bicos: [] }, o.tanques);
        if (t === 'comb') h = combRow({ comb: '', custo: '', venda: '' });
        if (t === 'bico') { const bomba = a.closest('[data-pl="bomba"]'), bs = linhas(box, 'bico').map(r => ({ n: val(r, 'n') })), todos = o.bombas.flatMap(b => b.bicos);
          box.querySelector(':scope > .pnada')?.remove(); h = bicoRow({ n: prox(todos.length ? todos : bs), tq: '' }, o.tanques); if (!bomba) return; }
        a.insertAdjacentHTML('beforebegin', h);
        const novo = a.previousElementSibling, foco = novo && novo.querySelector('input:not([data-pf="n"]),select'); if (foco) foco.focus();
        avisa(a); return; }
      const r = ev.target.closest('[data-pistarm]');
      if (r) { const t = r.dataset.pistarm, linha = t === 'bomba' ? r.closest('[data-pl="bomba"]') : r.closest(`[data-pl="${t}"]`); if (!linha) return;
        const box = linha.parentElement; linha.remove();
        if (t === 'bico' && !linhas(box, 'bico').length) box.insertAdjacentHTML('afterbegin', '<p class="pnada">Nenhum bico nesta bomba.</p>');
        if (t === 'tanque') atualizarBicos(sec);
        avisa(box); }
    });
    root.addEventListener('input', ev => { const sec = ev.target.closest && ev.target.closest('[data-pista]'); if (sec && ev.target.closest('[data-pl="tanque"]')) atualizarBicos(sec); });
  }
  // Troca o texto da bandeira (quando a resposta da Integração muda com a tela aberta)
  function bandeira(root, key, b) { const el = root && root.querySelector(`[data-pista="${CSS.escape(key)}"] [data-pistaband]`); if (el && el.firstChild && el.firstChild.nodeType === 3) el.firstChild.textContent = b || 'Ainda não informada'; else if (el) el.innerHTML = bandHtml(b).replace(/^<div[^>]*>|<\/div>$/g, ''); }

  window.SgPista = { secao, datalist, ler, limpar, legivel, ligar, bandeira, norm, COMBUSTIVEIS };
})();
