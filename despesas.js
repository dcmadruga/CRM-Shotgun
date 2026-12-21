// Despesas (Fase 1): lançar, ler e vincular.
// - Menu Despesas: lista do mês, totais e "+ Nova despesa".
// - Comprovante: foto, galeria/PDF (leitura automática pela função despesaLer, no servidor), QR Code da NFC-e (chave de acesso,
//   sem IA) ou Km rodado (mesma distância e R$ por km da proposta). Sem comprovante também vale.
// - Cada despesa fica vinculada a um Lead (custo de venda), a um TASK (custo de implantação) ou a nada.
// - Bloco "Despesas" no lead (crm.js), na ficha do cliente e nos Módulos do TASK (task.js): window.sgDespBloco(tipo, id, ctx).
// Dados: despesas/{id} (uid, revenda, tipo, valor, data, cnpj, estab, cidade, quemPaga, vinc, vincId, origem, ia, nfce, km...)
// e o arquivo do comprovante em despesas/{id}/arquivo/comp. Regras: docs/despesas-firestore.rules. Ativação da leitura: docs/despesas.md.
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dig = v => String(v ?? '').replace(/\D/g, '');
  const brl = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  // Período aceito para a data da despesa: o ano atual até hoje. Em janeiro vale também dezembro do ano anterior (1 mês de folga na virada).
  const dataMin = () => { const h = hoje(), a = +h.slice(0, 4); return h.slice(5, 7) === '01' ? `${a - 1}-12-01` : `${a}-01-01`; };
  const dataOk = d => !!d && d >= dataMin() && d <= hoje();
  const dataBr = d => d ? d.split('-').reverse().join('/') : '';
  const fmtD = iso => { if (!iso) return ''; const [y, m, d] = String(iso).split('-'); return `${d}/${m}/${y}`; };
  const fmtCnpj = v => { const d = dig(v); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : (v || ''); };
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const num = v => { if (typeof v === 'number') return v; const s = String(v || '').replace(/[^\d,.-]/g, ''); return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s) || 0; };
  const valTxt = n => (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  const IC = {
    foto: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    galeria: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
    qr: '<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/>',
    carro: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
    lapis: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
    brilho: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
    lead: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    task: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
    agenda: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    mais: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    lupa: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    carteira: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    predio: '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
    pessoa: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    cadeado: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    refazer: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    elo: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    link: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    alerta: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    // tipos
    'Combustível': '<line x1="3" x2="15" y1="22" y2="22"/><line x1="4" x2="14" y1="9" y2="9"/><path d="M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18"/><path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2a2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 5"/>',
    'Alimentação': '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 3 2h2Zm0 0v7"/>',
    'Hospedagem': '<path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/>',
    'Pedágio': '<path d="M4 19 8 5"/><path d="m16 5 4 14"/><path d="M12 6v2"/><path d="M12 11v2"/><path d="M12 16v2"/>',
    'Estacionamento': '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 17V7h4a3 3 0 0 1 0 6H9"/>',
    'Transporte': '<path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>',
    'Km rodado': '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
    'Material': '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><path d="m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7"/>',
    'Outros': '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>'
  };
  const ic = (k, cls) => `<svg class="dpic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${IC[k] || IC.Outros}</svg>`;
  const TIPOS = ['Combustível', 'Alimentação', 'Hospedagem', 'Pedágio', 'Estacionamento', 'Transporte', 'Km rodado', 'Material', 'Outros'];
  const PAGA = {
    reembolso: { t: 'Reembolsar para mim', s: 'Paguei do meu bolso.', ic: 'carteira', curto: 'Reembolso' },
    cartao: { t: 'Cartão da empresa', s: 'Só prestação de contas.', ic: 'predio', curto: 'Cartão da empresa' },
    repasse: { t: 'Repassar ao cliente', s: 'Entra na cobrança da implantação.', ic: 'pessoa', curto: 'Repassar ao cliente' }
  };

  let F = null, db = null, perfil = null, admin = false, gerente = false, leTudo = false, ligadoUid = '', unsub = null;
  let lista = [], carregou = false, erroLista = '', leads = [], mes = hoje().slice(0, 7), ver = 'minhas', busca = '';
  let D = null; // despesa aberta no formulário
  let aoLancar = null; // retorno de window.sgDespNovaKm (roteiro.js), chamado depois de gravar

  /* ---------- Servidor (leitura automática) ---------- */
  let fns = null;
  async function chamar(nome, dados) {
    if (window.sgDespServidor) return window.sgDespServidor(nome, dados); // testes e capturas
    if (!fns) fns = (async () => {
      const b = 'https://www.gstatic.com/firebasejs/10.12.2/';
      const [{ getApp }, Fx] = await Promise.all([import(b + 'firebase-app.js'), import(b + 'firebase-functions.js')]);
      return { Fx, f: Fx.getFunctions(getApp(), 'us-central1') };
    })().catch(e => { fns = null; throw e; });
    let Fx, f; try { ({ Fx, f } = await fns); } catch (e) { throw new Error('Sem conexão com o servidor de leitura. Preencha os campos à mão.'); }
    try { return (await Fx.httpsCallable(f, nome, { timeout: 95000 })(dados)).data; }
    catch (e) {
      const c = String(e && e.code || '');
      if (c === 'functions/not-found' || c === 'functions/unavailable' && !/comprovante/.test(e.message) || (c === 'functions/internal' && /internal/i.test(e.message)))
        throw new Error('A leitura automática ainda não foi ativada no servidor. Preencha os campos à mão.');
      throw new Error(e && e.message ? e.message : 'Não foi possível ler o comprovante.');
    }
  }

  /* ---------- Dados ---------- */
  const minha = d => d.uid === (perfil && perfil.uid);
  const podeEditar = d => !!perfil && (admin || minha(d));
  function ouvir() {
    if (unsub) unsub(); carregou = false; erroLista = '';
    const col = F.collection(db, 'despesas');
    const q = leTudo ? F.query(col, F.orderBy('data', 'desc'), F.limit(2000))
      : gerente && perfil.revenda ? F.query(col, F.where('revenda', '==', perfil.revenda))
        : F.query(col, F.where('uid', '==', perfil.uid));
    unsub = F.onSnapshot(q, qs => {
      lista = qs.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.data || '').localeCompare(a.data || '') || (b.criado?.seconds || 9e9) - (a.criado?.seconds || 9e9));
      carregou = true; erroLista = ''; desenhar(); atualizarBlocos();
    }, e => {
      carregou = true; erroLista = e.code === 'permission-denied' ? 'As regras do banco ainda não liberam as despesas (docs/despesas-firestore.rules).' : 'Não foi possível carregar as despesas (' + (e.code || 'erro') + ').';
      desenhar(); atualizarBlocos();
    });
  }
  function entrou(det, crm) {
    if (!det || !det.perfil) return;
    F = det.F; db = det.db; perfil = det.perfil; admin = !!det.admin;
    { const ps = Array.isArray(perfil.papeis) ? perfil.papeis : [perfil.papel]; leTudo = admin || ps.includes('fin'); } // Financeiro Argo (1.12.21.003): vê todas, só edita as próprias
    gerente = !admin && !!(window.argoFb && window.argoFb.gerente);
    if (ligadoUid === perfil.uid && unsub) { if (crm) desenhar(); return; }
    ligadoUid = perfil.uid; mes = hoje().slice(0, 7); ver = leTudo && !admin ? 'equipe' : 'minhas'; busca = '';
    ligar(); ouvir(); desenhar();
  }
  window.addEventListener('shotgun-crm', e => entrou(e.detail, true));
  window.addEventListener('argo-perfil', e => entrou(e.detail, false));
  // Buscar CNPJ (tela Hoje, busca-cnpj.js): despesas que a pessoa vê com o CNPJ no estabelecimento ou no cliente vinculado
  (window.sgCnpjFontes = window.sgCnpjFontes || {}).despesas = casa => {
    if (!carregou || !perfil || erroLista) return null;
    return lista.filter(d => casa(d.cnpj) || (d.vinc && casa(d.vinc.cnpj))).map(d => {
      const noCli = d.vinc && casa(d.vinc.cnpj);
      return { grupo: 'despesas', nome: noCli ? d.vinc.nome : d.estab, titulo: [d.tipo, d.estab].filter(Boolean).join(' · ') || 'Despesa', valor: brl(d.valor),
        pill: noCli ? { t: 'Vinculada ao cliente', k: 'acc' } : { t: 'Gasto no posto', k: 'mut' },
        sub: [fmtD(d.data), d.nome, noCli ? vincTxt(d.vinc) : '', d.quemPaga === 'cliente' ? 'repassar ao cliente' : ''].filter(Boolean).join(' · '),
        quando: Date.parse((d.data || '') + 'T12:00') || 0, botao: 'Abrir despesa', abrir: () => abrir({ ...d, novo: false, iaCampos: d.iaCampos || [] }) };
    });
  };
  window.addEventListener('crm-dados', e => { leads = e.detail.leads || []; if (D && $('dpDlg').open) desenharVinc(); });
  window.addEventListener('argo-sair', () => { if (unsub) unsub(); unsub = null; lista = []; leads = []; ligadoUid = ''; perfil = null; carregou = false; if ($('dpDlg') && $('dpDlg').open) $('dpDlg').close(); });

  const tasks = () => (window.sgTkLista ? window.sgTkLista() : []) || [];
  const nomeLead = l => String(l.fantasia || l.empresa || 'Lead').trim();
  const nomeTask = t => String(t.apelido || t.razao || t.cliente || t.nome || 'TASK').trim();
  const vincTxt = v => !v ? '' : (v.tipo === 'task' ? 'TASK · ' : '') + (v.nome || '') + (v.modNome ? ' · ' + v.modNome : '');

  /* ---------- Tela Despesas ---------- */
  function meses() { const out = [], d = new Date(); d.setDate(1); for (let i = 0; i < 13; i++) { out.push(d.toISOString().slice(0, 7)); d.setMonth(d.getMonth() - 1); } return out; }
  const mesTxt = m => { const [a, mm] = m.split('-'); return `${MES[+mm - 1]} de ${a}`; };
  const mesCurto = m => { const [a, mm] = m.split('-'); return `${MES[+mm - 1].slice(0, 3)}/${a}`; };
  function visiveis() {
    const b = norm(busca);
    return lista.filter(d => (ver === 'equipe' || minha(d)) && String(d.data || '').startsWith(mes)
      && (!b || norm([d.tipo, d.estab, d.cidade, d.obs, d.nome, vincTxt(d.vinc), fmtCnpj(d.cnpj)].join(' ')).includes(b)));
  }
  function linhaHtml(d, mostrarQuem, o = {}) {
    const p = PAGA[d.quemPaga] || PAGA.reembolso;
    return `<button type="button" class="dplin" data-dp-abrir="${esc(d.id)}">
      <span class="dpico">${ic(d.tipo)}</span>
      <span class="dptx"><b>${esc(d.tipo || 'Despesa')}${d.estab ? ' · ' + esc(d.estab) : ''}</b>
        <small>${esc([o.semData ? '' : fmtD(d.data), mostrarQuem ? d.nome : '', d.km && d.km.km ? String(d.km.km).replace('.', ',') + ' km' : '', d.cidade].filter(Boolean).join(' · '))}</small>
        <span class="dpchips">${o.semVinc ? (d.vinc && d.vinc.modNome && d.vinc.tipo === 'task' ? `<span class="dpchip">${esc(d.vinc.modNome)}</span>` : '') : d.vinc ? `<span class="dpchip acc">${ic(d.vinc.tipo === 'task' ? 'task' : 'lead')}${esc(vincTxt(d.vinc))}</span>` : '<span class="dpchip">Sem vínculo</span>'}${d.quemPaga && d.quemPaga !== 'reembolso' ? `<span class="dpchip">${esc(p.curto)}</span>` : ''}${d.nfse && d.nfse.notaId ? `<span class="dpchip ok">Na NFS-e${d.nfse.numero ? ' nº ' + esc(d.nfse.numero) : ''}</span>` : ''}${d.temArq ? '' : d.origem === 'km' ? '' : '<span class="dpchip warn">Sem comprovante</span>'}</span></span>
      <span class="dpval">${brl(d.valor)}</span></button>`;
  }
  function desenhar() {
    const area = $('dpArea'); if (!area || !perfil) return;
    const sel = $('dpMes'); if (sel && sel.dataset.m !== mes) { sel.innerHTML = meses().map(m => `<option value="${m}"${m === mes ? ' selected' : ''}>${mesCurto(m)}</option>`).join(''); sel.dataset.m = mes; }
    const seg = $('dpVer'); if (seg) { seg.hidden = !(leTudo || gerente); seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.ver === ver))); }
    $('dpSub').textContent = ver === 'equipe' ? (leTudo ? 'Despesas de toda a equipe' : 'Despesas da sua revenda') : 'Suas despesas, vinculadas aos leads e aos TASKs';
    if (erroLista) { area.innerHTML = `<p class="dpaviso">${ic('alerta')}${esc(erroLista)}</p>`; return; }
    if (!carregou) { area.innerHTML = '<p class="hint">Carregando…</p>'; return; }
    const vs = visiveis(), soma = f => vs.filter(f).reduce((s, d) => s + (Number(d.valor) || 0), 0);
    const tot = soma(() => true), reemb = soma(d => (d.quemPaga || 'reembolso') === 'reembolso'), venda = soma(d => d.vinc && d.vinc.tipo === 'lead'), impl = soma(d => d.vinc && d.vinc.tipo === 'task');
    const dias = new Map(); vs.forEach(d => { const k = d.data || ''; if (!dias.has(k)) dias.set(k, []); dias.get(k).push(d); });
    area.innerHTML = `
      <div class="dptiles">
        <div class="fincard dptile"><span>Total do mês</span><b>${brl(tot)}</b><small>${vs.length} ${vs.length === 1 ? 'lançamento' : 'lançamentos'}</small></div>
        <div class="fincard dptile"><span>Reembolsar</span><b>${brl(reemb)}</b><small>pago do próprio bolso</small></div>
        <div class="fincard dptile"><span>Venda (leads)</span><b>${brl(venda)}</b><small>custo para vender</small></div>
        <div class="fincard dptile"><span>Implantação (TASK)</span><b>${brl(impl)}</b><small>custo para implantar</small></div>
      </div>
      ${vs.length ? [...dias.entries()].map(([dia, ds]) => `<section class="fincard dpdia"><h3>${esc(diaTxt(dia))}<small>${brl(ds.reduce((s, d) => s + (Number(d.valor) || 0), 0))}</small></h3>${ds.map(d => linhaHtml(d, ver === 'equipe', { semData: true })).join('')}</section>`).join('')
        : `<section class="fincard dpvazio">${ic('Outros')}<p><b>Nenhuma despesa em ${esc(mesTxt(mes))}${busca ? ' com essa busca' : ''}.</b><br>Toque em Nova despesa e fotografe o comprovante: o app lê os dados e você só confere.</p></section>`}`;
  }
  function diaTxt(iso) {
    if (!iso) return 'Sem data';
    const d = new Date(iso + 'T12:00:00'), s = d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
    return (iso === hoje() ? 'Hoje · ' : '') + s.charAt(0).toUpperCase() + s.slice(1);
  }

  /* ---------- Bloco no lead, na ficha do cliente e no TASK ---------- */
  // tipo: 'lead' | 'task' | 'cliente'; id: id do lead ou do card; ctx: { nome, cidade, cnpj, mod, modNome, leadIds }
  function doBloco(tipo, id, ctx) {
    if (tipo === 'cliente') { const ids = new Set(ctx.leadIds || []), c = dig(ctx.cnpj); return lista.filter(d => d.vinc && (ids.has(d.vincId) || (c.length === 14 && dig(d.vinc.cnpj) === c))); }
    return lista.filter(d => d.vincId === id && d.vinc && d.vinc.tipo === tipo);
  }
  function blocoCorpo(tipo, id, ctx) {
    if (erroLista) return `<p class="hint">${esc(erroLista)}</p>`;
    if (!carregou) return '<p class="hint">Carregando…</p>';
    const ds = doBloco(tipo, id, ctx), tot = ds.reduce((s, d) => s + (Number(d.valor) || 0), 0);
    const venda = ds.filter(d => d.vinc.tipo === 'lead').reduce((s, d) => s + (Number(d.valor) || 0), 0);
    const resumo = tipo === 'cliente' && ds.length ? `<div class="dpres"><span>Venda <b>${brl(venda)}</b></span><span>Implantação <b>${brl(tot - venda)}</b></span><span>Total <b>${brl(tot)}</b></span></div>`
      : ds.length ? `<div class="dpres"><span>${tipo === 'task' ? 'Gasto na implantação' : 'Gasto na venda'} <b>${brl(tot)}</b></span><span>${ds.length} ${ds.length === 1 ? 'lançamento' : 'lançamentos'}</span></div>` : '';
    const mostra = ds.slice(0, 6);
    return `${resumo}${ds.length ? `<div class="dplista">${mostra.map(d => linhaHtml(d, true, { semVinc: tipo !== 'cliente' })).join('')}</div>${ds.length > mostra.length ? `<p class="hint">e mais ${ds.length - mostra.length} no menu Despesas.</p>` : ''}` : `<p class="hint">${tipo === 'cliente' ? 'Nenhuma despesa lançada nos leads ou nos TASKs deste cliente.' : 'Nenhuma despesa lançada aqui ainda.'}</p>`}`;
  }
  // NFS-e para cliente (nfse.js): despesas "Repassar ao cliente" vinculadas a um lead/TASK desse cliente (pelo CNPJ ou pelos leads)
  // e que ainda não entraram em nenhuma nota. ctx: { cnpj, leadIds }
  window.sgDespRepasse = (ctx = {}) => {
    const ids = new Set(ctx.leadIds || []), c = dig(ctx.cnpj);
    return lista.filter(d => d.quemPaga === 'repasse' && !(d.nfse && d.nfse.notaId) && d.vinc && (!ctx.uid || d.uid === ctx.uid)
      && (ids.has(d.vincId) || (c.length === 14 && dig(d.vinc.cnpj) === c)))
      .map(d => ({ id: d.id, tipo: d.tipo || 'Despesa', estab: d.estab || '', data: d.data || '', valor: Number(d.valor) || 0, nome: d.nome || '' }));
  };
  // Roteiro (roteiro.js): abre o lançamento de Km rodado já preenchido. o: { km, data, origem, destino, obs }.
  // O km do roteiro já inclui a volta, então vai sem "Ida e volta". onDone(id) roda depois de gravar.
  window.sgDespNovaKm = (o = {}, onDone) => {
    if (!perfil) return false;
    const cfg = window.sgCfgKm ? window.sgCfgKm() : { vkm: 0 }, d = novaDespesa();
    Object.assign(d, { origem: 'km', tipo: 'Km rodado', data: o.data && o.data <= hoje() ? o.data : hoje(), obs: String(o.obs || '').slice(0, 500),
      km: { origem: String(o.origem || '').slice(0, 120), destino: String(o.destino || '').slice(0, 120), idaVolta: false, km: Math.round((Number(o.km) || 0) * 10) / 10, valorKm: Number(cfg.vkm) || 0, estimado: false } });
    abrir(d, onDone); return true;
  };
  window.sgDespBloco = (tipo, id, ctx = {}) => {
    if (!perfil || (tipo !== 'cliente' && !id)) return '';
    const dados = esc(JSON.stringify({ tipo, id, ...ctx }));
    const titulo = tipo === 'task' ? 'Despesas da implantação' : tipo === 'cliente' ? 'Despesas do cliente' : 'Despesas';
    const botao = tipo === 'cliente' ? '' : `<button type="button" class="crmctadd dpnova" data-dp-nova="${dados}">${ic('mais')}Lançar despesa ${tipo === 'task' ? 'neste TASK' : 'neste lead'}</button>`;
    return `<section class="crmbloco dpbloco" data-dp-bloco="${dados}"><h4>${titulo}</h4><div class="dpcorpo">${blocoCorpo(tipo, id, ctx)}</div>${botao}</section>`;
  };
  function atualizarBlocos() {
    document.querySelectorAll('[data-dp-bloco]').forEach(el => { try { const c = JSON.parse(el.dataset.dpBloco); el.querySelector('.dpcorpo').innerHTML = blocoCorpo(c.tipo, c.id, c); } catch (e) {} });
  }

  /* ---------- Formulário ---------- */
  const dlg = () => $('dpDlg');
  const msgDlg = (t, erro) => { const el = $('dpDlgMsg'); el.textContent = t || ''; el.classList.toggle('erro', !!erro); };
  function novaDespesa(c = {}) {
    const v = c.tipo === 'lead' || c.tipo === 'task' ? { tipo: c.tipo, id: c.id, nome: c.nome || '', cidade: c.cidade || '', cnpj: dig(c.cnpj), ...(c.mod ? { mod: c.mod, modNome: c.modNome || '' } : {}) } : null;
    return { id: '', novo: true, data: hoje(), tipo: '', valor: 0, cnpj: '', estab: '', cidade: '', obs: '', quemPaga: 'reembolso', vinc: v, origem: '', ia: null, nfce: null, km: null, arq: null, temArq: false, iaCampos: [], fixoVinc: !!v };
  }
  function abrir(desp, cb) {
    aoLancar = cb || null; D = desp; vincAberto = false; vincAba = D.vinc ? D.vinc.tipo : (leadsMeus().length ? 'lead' : tasks().length ? 'task' : 'lead'); vincBusca = '';
    $('dpDlgTit').textContent = D.novo ? 'Nova despesa' : 'Despesa';
    desenharForm(); msgDlg('');
    if (!dlg().open) dlg().showModal();
    if (!D.novo && D.temArq && !D.arq) carregarArquivo(D.id);
  }
  const ro = () => !D.novo && !podeEditar(D);
  function desenharForm() {
    const b = $('dpDlgBody'), km = D.origem === 'km', ia = k => D.iaCampos.includes(k) ? ' ia' : '';
    const brilho = k => D.iaCampos.includes(k) ? `<span class="dpia" title="Preenchido pela leitura automática">${ic('brilho')}</span>` : '';
    b.innerHTML = `
      ${ro() ? `<p class="dpaviso">${ic('alerta')}Lançada por ${esc(D.nome || 'outra pessoa')}. Só quem lançou (ou um ADM) altera.</p>` : ''}
      <section class="dpsec"><h4>1 · Vincular a</h4><div id="dpVinc"></div></section>
      <section class="dpsec"><h4>2 · Comprovante</h4>
        ${D.novo && !D.origem ? `<div class="dpmodos">
          <button type="button" class="dpmodo" data-dp-modo="foto">${ic('foto')}<b>Fotografar</b></button><input type="file" accept="image/*" capture="environment" data-dp-arq data-dp-nativa hidden>
          <label class="dpmodo">${ic('galeria')}<b>Galeria ou PDF</b><input type="file" accept="image/*,application/pdf" data-dp-arq hidden></label>
          <button type="button" class="dpmodo" data-dp-modo="qr">${ic('qr')}<b>QR Code da nota</b></button>
          <button type="button" class="dpmodo" data-dp-modo="km">${ic('carro')}<b>Km rodado</b></button>
        </div>
        <p class="dpdica">${ic('brilho')}<span>Fotografe o cupom ou a nota: o app lê CNPJ, estabelecimento, valor, data e tipo, e você só confere. <button type="button" class="linkbtn" data-dp-modo="manual">Lançar sem comprovante</button></span></p>`
        : km ? `<p class="dpdica">${ic('carro')}<span>Km rodado não precisa de comprovante: a distância sai da rota de carro, como no deslocamento da proposta.</span></p>`
          : `<div class="dpcomp" id="dpComp">${compHtml()}</div>`}
        <div id="dpQr" hidden></div>
        <div id="dpLer">${lerHtml()}</div>
        <p class="dpst" id="dpSt" role="status" aria-live="polite"></p>
      </section>
      ${D.novo && !D.origem ? '' : `<section class="dpsec"><h4>3 · Dados da despesa</h4>
        ${km ? kmHtml() : `<div class="tkform">
          <label><span class="dplbl">CNPJ do estabelecimento${brilho('cnpj')}</span><span class="tkrow"><input data-dp="cnpj" class="${ia('cnpj')}" inputmode="numeric" placeholder="00.000.000/0000-00" value="${esc(fmtCnpj(D.cnpj))}"><button type="button" data-dp-a="cnpj" aria-label="Buscar o CNPJ" title="Buscar o CNPJ">${ic('lupa')}</button></span></label>
          <label><span class="dplbl">Estabelecimento${brilho('estab')}</span><input data-dp="estab" class="${ia('estab')}" value="${esc(D.estab)}" placeholder="Ex.: Auto Posto, restaurante, hotel"></label>
          <label><span class="dplbl">Valor *${brilho('valor')}</span><input data-dp="valor" class="${ia('valor')} dpnum" inputmode="decimal" placeholder="0,00" value="${D.valor ? esc(valTxt(D.valor)) : ''}"></label>
          <label><span class="dplbl">Data *${brilho('data')}</span><input data-dp="data" class="${ia('data')}" type="date" value="${esc(D.data)}" min="${dataMin()}" max="${hoje()}"></label>
          <label><span class="dplbl">Tipo *${brilho('tipo')}</span><select data-dp="tipo" class="${ia('tipo')}"><option value="">Escolha…</option>${TIPOS.filter(t => t !== 'Km rodado').map(t => `<option${t === D.tipo ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
          <label><span class="dplbl">Cidade${brilho('cidade')}</span><input data-dp="cidade" class="${ia('cidade')}" value="${esc(D.cidade)}" placeholder="Ex.: Rio Verde - GO"></label>
        </div>`}
        <div class="dppaga" role="radiogroup" aria-label="Quem paga">${Object.entries(PAGA).map(([k, p]) => `<button type="button" role="radio" aria-checked="${D.quemPaga === k}" data-dp-paga="${k}">${ic(p.ic)}<span><b>${p.t}</b><small>${p.s}</small></span></button>`).join('')}</div>
        <label class="dpobs">Observação<textarea data-dp="obs" rows="2" placeholder="Ex.: ida e volta para a demonstração">${esc(D.obs)}</textarea></label>
      </section>`}
      ${D.novo && !D.origem ? '' : `<div class="tools dpacts">
        ${ro() ? '' : `<button type="button" class="primary" data-dp-a="salvar">${D.novo ? 'Lançar despesa' : 'Salvar'}</button>`}
        ${!D.novo && podeEditar(D) ? '<button type="button" class="danger" data-dp-a="excluir">Excluir</button>' : ''}
      </div>`}`;
    if (ro()) b.querySelectorAll('input,select,textarea,[data-dp-paga],[data-dp-a="cnpj"]').forEach(x => { x.disabled = true; });
    desenharVinc();
  }
  function compHtml() {
    const a = D.arq;
    const thumb = !a ? (D.temArq ? '<span class="dpthumb vazio">Carregando…</span>' : `<span class="dpthumb vazio">${ic('Outros')}</span>`)
      : a.midia === 'application/pdf' ? `<button type="button" class="dpthumb pdf" data-dp-a="verarq">PDF</button>` : `<button type="button" class="dpthumb" data-dp-a="verarq"><img alt="Comprovante" src="data:${esc(a.midia)};base64,${a.b64}"></button>`;
    const n = D.nfce, st = D.ia ? `<span class="dpchip acc">${ic('brilho')}Lido automaticamente</span>` : n ? `<span class="dpchip ok">${ic('qr')}QR Code da NFC-e</span>` : D.origem === 'manual' ? '<span class="dpchip warn">Sem comprovante</span>' : '';
    return `${thumb}<div class="dpcompinfo">${st}${n ? `<small>NFC-e nº ${esc(n.numero)} · série ${esc(n.serie)} · ${esc(n.uf)}${n.url ? ` · <a href="${esc(n.url)}" target="_blank" rel="noopener">Consultar na SEFAZ ${ic('link')}</a>` : ''}</small>` : ''}
      ${a && a.nome ? `<small>${esc(a.nome)}</small>` : ''}
      ${ro() ? '' : `<span class="dpcompbts"><button type="button" class="linkbtn" data-dp-modo="foto">${D.temArq || a ? 'Fotografar de novo' : 'Fotografar'}</button><input type="file" accept="image/*" capture="environment" data-dp-arq data-dp-nativa hidden><label class="linkbtn">${D.temArq || a ? 'Trocar arquivo' : 'Anexar foto ou PDF'}<input type="file" accept="image/*,application/pdf" data-dp-arq hidden></label>${D.nfce ? '' : '<button type="button" class="linkbtn" data-dp-modo="qr">Ler QR Code</button>'}</span>`}</div>`;
  }
  function kmHtml() {
    const k = D.km || {}, cfg = window.sgCfgKm ? window.sgCfgKm() : { vkm: 0, bases: [] };
    return `<div class="tkform">
      <label>Saída<input data-dpk="origem" list="dpBases" value="${esc(k.origem || cfg.bases[0] || '')}" placeholder="Ex.: Goiânia - GO"><datalist id="dpBases">${cfg.bases.map(x => `<option>${esc(x)}</option>`).join('')}</datalist></label>
      <label>Destino<input data-dpk="destino" value="${esc(k.destino || (D.vinc && D.vinc.cidade) || '')}" placeholder="Cidade do cliente (ex.: Jataí - GO)"></label>
      <label class="dpchk"><input type="checkbox" data-dpk="idaVolta"${k.idaVolta === false ? '' : ' checked'}> Ida e volta</label>
      <div class="dpkmcalc"><button type="button" data-dp-a="km">${ic('carro')}Calcular distância</button><small id="dpKmMsg">${k.estimado ? 'Estimativa em linha reta + 30% (o serviço de rotas não respondeu).' : ''}</small></div>
      <label>Distância (km) *<input data-dpk="km" class="dpnum" inputmode="decimal" value="${k.km ? esc(String(k.km).replace('.', ',')) : ''}"></label>
      <label>Valor por km (R$)<input data-dpk="valorKm" class="dpnum" inputmode="decimal" value="${esc(valTxt(k.valorKm != null ? k.valorKm : cfg.vkm))}"></label>
      <label>Data *<input data-dp="data" type="date" value="${esc(D.data)}" min="${dataMin()}" max="${hoje()}"></label>
      <div class="dpkmtot"><span>A reembolsar</span><b id="dpKmTot">${brl(kmValor())}</b></div>
    </div>`;
  }
  function lerKm() {
    const g = k => dlg().querySelector(`[data-dpk="${k}"]`);
    if (!g('km')) return D.km;
    D.km = { origem: g('origem').value.trim(), destino: g('destino').value.trim(), idaVolta: g('idaVolta').checked, km: Math.round(num(g('km').value) * 10) / 10, valorKm: num(g('valorKm').value), estimado: !!(D.km && D.km.estimado) };
    return D.km;
  }
  const kmValor = () => { const k = D.km || {}; return Math.round((Number(k.km) || 0) * (Number(k.valorKm) || 0) * 100) / 100; };
  async function calcularKm() {
    const k = lerKm(), m = $('dpKmMsg');
    if (!k.origem || !k.destino) { m.textContent = 'Informe a saída e o destino (cidade - UF).'; return; }
    if (!window.sgRotaKm) { m.textContent = 'Cálculo indisponível. Informe os km.'; return; }
    m.textContent = 'Calculando a rota de carro…';
    try {
      const r = await window.sgRotaKm(k.origem, k.destino), km = Math.round(r.km * (k.idaVolta ? 2 : 1) * 10) / 10;
      D.km = { ...k, km, estimado: !!r.estimado }; dlg().querySelector('[data-dpk="km"]').value = String(km).replace('.', ',');
      m.textContent = `${String(Math.round(r.km * 10) / 10).replace('.', ',')} km até ${k.destino}${k.idaVolta ? ', ida e volta' : ''}.${r.estimado ? ' Estimativa: o serviço de rotas não respondeu, usei linha reta + 30%.' : ''}`;
      $('dpKmTot').textContent = brl(kmValor());
    } catch (e) { m.textContent = e && e.semCidade ? `Não encontrei "${e.semCidade}" no mapa. Use o formato Cidade - UF.` : 'Não consegui calcular. Informe os km.'; }
  }

  /* ---------- Vínculo ---------- */
  let vincAberto = false, vincAba = 'lead', vincBusca = '';
  const leadsMeus = () => leads.filter(l => admin || !l.owner || l.owner === perfil.uid);
  function sugestoes() {
    const dia = D.data || hoje(), cid = norm(String(D.cidade || (D.km && D.km.destino) || '').split(/[-\/,]/)[0]);
    const out = [];
    leadsMeus().forEach(l => {
      const demo = (Array.isArray(l.demos) ? l.demos : []).find(d => d && d.data === dia && !['cancelada', 'remarcada', 'naocompareceu'].includes(d.status));
      if (demo) out.push({ tipo: 'lead', l, tag: 'Agenda', ic: 'agenda', s: `Demonstração ${demo.hora ? 'às ' + demo.hora + ' ' : ''}${dia === hoje() ? 'hoje' : 'em ' + fmtD(dia)}${demo.formato === 'presencial' ? ' · presencial' : ''}` });
      else if (cid && cid.length > 2 && norm(String(l.cidade || '').split(/[-\/,]/)[0]) === cid && !['perdido'].includes(l.etapa)) out.push({ tipo: 'lead', l, tag: 'Mesma cidade', ic: 'pin', s: l.cidade });
    });
    if (cid && cid.length > 2) tasks().forEach(t => { if (norm(String(t.cidade || '').split(/[-\/,]/)[0]) === cid) out.push({ tipo: 'task', t, tag: 'Mesma cidade', ic: 'pin', s: 'TASK · ' + (t.cidade || '') }); });
    return out.slice(0, 4);
  }
  const vLead = l => ({ tipo: 'lead', id: l.id, nome: nomeLead(l), cidade: l.cidade || '', cnpj: dig(l.cnpj) });
  const vTask = t => ({ tipo: 'task', id: t.id, nome: nomeTask(t), cidade: t.cidade || '', cnpj: dig(t.cnpj) });
  function desenharVinc() {
    const box = $('dpVinc'); if (!box || !D) return;
    const v = D.vinc;
    if (!vincAberto) {
      box.innerHTML = v ? `<div class="dpvsel">${ic(v.tipo === 'task' ? 'task' : 'lead')}<span><b>${esc(v.nome)}</b><small>${v.tipo === 'task' ? 'TASK · custo de implantação' : 'Lead · custo de venda'}${v.modNome ? ' · ' + esc(v.modNome) : ''}${v.cidade ? ' · ' + esc(v.cidade) : ''}</small></span>${ro() ? '' : '<button type="button" class="linkbtn" data-dp-a="trocarvinc">Trocar</button>'}</div>`
        : `<div class="dpvsel vazio">${ic('elo')}<span><b>Sem vínculo</b><small>Vincule a um lead (custo de venda) ou a um TASK (custo de implantação).</small></span>${ro() ? '' : '<button type="button" class="linkbtn" data-dp-a="trocarvinc">Vincular</button>'}</div>${ro() || !D.novo ? '' : (() => { const sg = sugestoes().slice(0, 2); return sg.length ? `<div class="dpvsug"><small class="dpvt">Sugeridos</small>${sg.map(x => x.tipo === 'lead' ? `<button type="button" class="dpvit" data-dp-vl="${esc(x.l.id)}">${ic(x.ic)}<span><b>${esc(nomeLead(x.l))}</b><small>${esc(x.s || '')}</small></span><em>${esc(x.tag)}</em></button>` : `<button type="button" class="dpvit" data-dp-vt="${esc(x.t.id)}">${ic(x.ic)}<span><b>${esc(nomeTask(x.t))}</b><small>${esc(x.s || '')}</small></span><em>${esc(x.tag)}</em></button>`).join('')}</div>` : ''; })()}`;
      return;
    }
    const temTask = tasks().length > 0, b = norm(vincBusca);
    const itemL = (l, tag, icn, s) => `<button type="button" class="dpvit" data-dp-vl="${esc(l.id)}">${ic(icn || 'lead')}<span><b>${esc(nomeLead(l))}</b><small>${esc(s || ['Lead', l.cidade].filter(Boolean).join(' · '))}</small></span>${tag ? `<em>${esc(tag)}</em>` : ''}</button>`;
    const itemT = (t, tag, icn, s) => `<button type="button" class="dpvit" data-dp-vt="${esc(t.id)}">${ic(icn || 'task')}<span><b>${esc(nomeTask(t))}</b><small>${esc(s || ['TASK', t.cidade].filter(Boolean).join(' · '))}</small></span>${tag ? `<em>${esc(tag)}</em>` : ''}</button>`;
    const sug = b ? [] : sugestoes();
    let corpo = '';
    if (vincAba === 'lead') {
      const ls = leadsMeus().filter(l => !b || norm([l.empresa, l.fantasia, l.cidade, dig(l.cnpj)].join(' ')).includes(b))
        .sort((x, y) => (x.etapa === 'perdido') - (y.etapa === 'perdido') || nomeLead(x).localeCompare(nomeLead(y))).slice(0, 40);
      corpo = ls.length ? ls.map(l => itemL(l)).join('') : `<p class="hint">${leads.length ? 'Nenhum lead encontrado.' : 'Abra o CRM uma vez para carregar os seus leads.'}</p>`;
    } else if (vincAba === 'task') {
      const ts = tasks().filter(t => !b || norm([nomeTask(t), t.razao, t.cidade, dig(t.cnpj)].join(' ')).includes(b)).slice(0, 40);
      corpo = ts.length ? ts.map(t => itemT(t)).join('') : '<p class="hint">Nenhum TASK encontrado.</p>';
    }
    box.innerHTML = `<div class="dpvpick">
      <div class="nnseg" role="tablist">${[['lead', 'Lead'], ...(temTask ? [['task', 'TASK']] : []), ['nenhum', 'Nenhum']].map(([k, t]) => `<button type="button" data-dp-vaba="${k}" aria-pressed="${vincAba === k}">${t}</button>`).join('')}</div>
      ${vincAba === 'nenhum' ? '<p class="hint">A despesa fica sem vínculo (ex.: despesa geral do escritório).</p><button type="button" data-dp-vnenhum>Lançar sem vínculo</button>' : `
      <label class="dpbusca">${ic('lupa')}<input type="search" data-dp-vbusca placeholder="Buscar por nome, CNPJ ou cidade" value="${esc(vincBusca)}"></label>
      ${sug.length ? `<small class="dpvt">Sugeridos</small>${sug.map(x => x.tipo === 'lead' ? itemL(x.l, x.tag, x.ic, x.s) : itemT(x.t, x.tag, x.ic, x.s)).join('')}<small class="dpvt">${vincAba === 'task' ? 'TASKs' : 'Seus leads'}</small>` : ''}
      <div class="dpvlista">${corpo}</div>`}
      ${D.vinc ? '<button type="button" class="linkbtn" data-dp-a="fecharvinc">Manter o vínculo atual</button>' : ''}
    </div>`;
  }

  /* ---------- Comprovante: arquivo, leitura e QR ---------- */
  const st = (t, erro) => { const el = $('dpSt'); if (el) { el.textContent = t || ''; el.classList.toggle('erro', !!erro); } };
  const lerB64 = file => new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = falha; r.readAsDataURL(file); });
  async function imagemDe(file) {
    const url = URL.createObjectURL(file);
    try { const im = new Image(); im.src = url; await im.decode(); return im; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
  // Reduz a foto (lado maior 1600 px, JPEG) até caber num documento do Firestore
  function reduzir(im) {
    let lado = 1600, q = 0.72, out = null;
    for (let i = 0; i < 6; i++) {
      const f = Math.min(1, lado / Math.max(im.naturalWidth || im.width, im.naturalHeight || im.height));
      const c = document.createElement('canvas'); c.width = Math.round((im.naturalWidth || im.width) * f); c.height = Math.round((im.naturalHeight || im.height) * f);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      out = { b64: c.toDataURL('image/jpeg', q).split(',')[1], midia: 'image/jpeg', w: c.width, h: c.height, canvas: c };
      if (out.b64.length < 850000) return out;
      lado = Math.round(lado * 0.8); q = Math.max(0.5, q - 0.06);
    }
    return out;
  }
  async function escolheuArquivo(file) {
    if (!file) return;
    const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!pdf && !/^image\//.test(file.type)) { st('Envie uma foto (JPG, PNG) ou um PDF.', true); return; }
    // Foto de qualquer tamanho é reduzida aqui no aparelho (lado maior 1600 px, JPEG) antes de enviar; só o PDF vai como está
    if (pdf && file.size > 5 * 1024 * 1024) { st('PDF grande demais (até 5 MB). Tire uma foto do comprovante.', true); return; }
    if (!pdf && file.size > 40 * 1024 * 1024) { st('Foto grande demais. Tente outra foto.', true); return; }
    lerCampos();
    if (!D.origem) D.origem = pdf ? 'arquivo' : 'foto';
    st('Preparando o arquivo…');
    let arq, enviar;
    try {
      if (pdf) { const b64 = await lerB64(file); arq = { b64, midia: 'application/pdf', nome: file.name }; enviar = arq; }
      else { const im = await imagemDe(file), r = reduzir(im); arq = { b64: r.b64, midia: r.midia, nome: file.name || 'foto.jpg', w: r.w, h: r.h }; enviar = arq; if (!D.nfce) await qrDaImagem(r.canvas); }
    } catch (e) { st('Não consegui abrir o arquivo. Tente outra foto.', true); return; }
    D.arq = arq; D.arqNovo = true; if (D.origem === 'manual') D.origem = pdf ? 'arquivo' : 'foto';
    desenharForm(); lerComprovante(enviar);
  }
  /* Leitura automática em etapas visíveis: Enviando → Lendo o cupom → Preenchendo → Leitura concluída (com o que foi preenchido).
     O estado fica em D.ler para sobreviver aos redesenhos do formulário. */
  const ETAPAS = [['enviando', 'Enviando', 'Enviando a foto'], ['lendo', 'Lendo', 'Lendo o cupom'], ['preenchendo', 'Preenchendo', 'Preenchendo os campos']];
  const NOME_CAMPO = { valor: 'Valor', data: 'Data', cnpj: 'CNPJ', estab: 'Estabelecimento', tipo: 'Tipo', cidade: 'Cidade' };
  let lerTimer = 0;
  function lerHtml() {
    const L = D && D.ler; if (!L) return '';
    if (L.fase === 'pronto') {
      const chips = (L.campos || []).map(k => `<span class="dplchip">${ic('check')}${NOME_CAMPO[k] || k}</span>`).join('');
      return `<div class="dpler ok" role="status"><div class="dplert">${ic('check')}<b>Leitura concluída</b></div>
        <p>${L.campos && L.campos.length ? (L.baixa ? 'A foto não está muito nítida: confira com atenção os campos marcados.' : 'Confira os campos marcados com o brilho laranja e ajuste se precisar.') : 'Não achei dados para preencher. Preencha os campos à mão.'}</p>
        ${chips ? `<div class="dplchips">${chips}</div>` : ''}
        ${L.dataFora ? `<p class="dplfora">${ic('alerta')}<span>O cupom é de ${dataBr(L.dataFora)}, fora do período aceito (de ${dataBr(dataMin())} até hoje). Informe a data certa ou lance outro comprovante.</span></p>` : ''}</div>`;
    }
    if (L.fase === 'erro') return `<div class="dpler erro" role="alert"><div class="dplert">${ic('alerta')}<b>Não deu para ler</b></div><p>${esc(L.msg || '')}</p>
      ${L.repetir ? `<button type="button" class="linkbtn" data-dp-a="reler">${ic('refazer')}Tentar de novo</button>` : ''}</div>`;
    const idx = ETAPAS.findIndex(e => e[0] === L.fase), pct = Math.round(L.pct || 0);
    return `<div class="dpler" role="status" aria-live="polite"><div class="dplert"><span class="dpgiro" aria-hidden="true"></span><b>${ETAPAS[idx][2]}…</b><small>Etapa ${idx + 1} de 3</small></div>
      <div class="dplbarra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Progresso da leitura"><b style="width:${pct}%"></b></div>
      <ol class="dpletapas">${ETAPAS.map((e, i) => `<li class="${i < idx ? 'feito' : i === idx ? 'agora' : ''}">${i < idx ? ic('check') : `<span>${i + 1}</span>`}${e[1]}</li>`).join('')}</ol>
      <p class="dplnota">${ic('cadeado')}O que você já digitou fica salvo. Não feche esta tela até terminar.</p></div>`;
  }
  function lerFase(fase, extra = {}) {
    if (!D) return; D.ler = { ...(D.ler || {}), fase, ...extra };
    const el = $('dpLer'); if (el) el.innerHTML = lerHtml();
  }
  async function lerComprovante(a) {
    const eu = D; clearInterval(lerTimer); st('');
    D.lerArq = a; lerFase('enviando', { pct: 8 });
    $('dpDlg').classList.add('lendo');
    // a chamada é uma só: "Enviando" dura o tempo de subir a foto (estimado pelo tamanho), depois "Lendo" avança devagar até a resposta
    const subir = Math.min(2500, 400 + a.b64.length / 300), t0 = Date.now();
    lerTimer = setInterval(() => {
      if (D !== eu || !D.ler) { clearInterval(lerTimer); return; }
      const t = Date.now() - t0;
      if (t < subir) lerFase('enviando', { pct: 8 + 22 * t / subir });
      else lerFase('lendo', { pct: 30 + 55 * (1 - Math.exp(-(t - subir) / 6000)) });
    }, 200);
    try {
      const r = await chamar('despesaLer', { b64: a.b64, midia: a.midia });
      clearInterval(lerTimer);
      if (D !== eu || !$('dpDlg').open) return;
      if (r && r.comprovante === false) { lerFase('erro', { msg: 'Não parece um comprovante. Fotografe o cupom de novo ou preencha à mão.', repetir: false }); return; }
      lerFase('preenchendo', { pct: 92 });
      lerCampos();
      const antes = D.iaCampos.slice();
      const preencher = (k, v) => { if (v && !(D[k] && D.iaManual && D.iaManual.includes(k))) { D[k] = v; if (!D.iaCampos.includes(k)) D.iaCampos.push(k); } };
      preencher('cnpj', r.cnpj); preencher('estab', r.fantasia || r.estabelecimento); preencher('valor', r.valor > 0 ? r.valor : 0);
      let dataFora = '';
      if (r.data && dataOk(r.data)) preencher('data', r.data);
      else if (r.data && !(D.data && D.iaManual && D.iaManual.includes('data'))) { dataFora = r.data; D.data = ''; D.iaCampos = D.iaCampos.filter(k => k !== 'data'); }
      preencher('tipo', r.tipo && r.tipo !== 'Outros' ? r.tipo : ''); preencher('cidade', r.cidade ? r.cidade + (r.uf ? ' - ' + r.uf : '') : '');
      if (r.chave && !D.nfce) D.nfce = nfceDaChave(r.chave);
      D.ia = { modelo: r.modelo || '', confianca: r.confianca || '', resumo: r.resumo || '', pagamento: r.pagamento || '', em: new Date().toISOString() };
      if (!D.obs && r.resumo) D.obs = r.resumo;
      const campos = ['valor', 'data', 'cnpj', 'estab', 'tipo', 'cidade'].filter(k => D.iaCampos.includes(k) || antes.includes(k));
      D.ler = { fase: 'pronto', pct: 100, campos, baixa: r.confianca === 'baixa', dataFora };
      desenharForm();
      sugerirVinculo();
    } catch (e) {
      clearInterval(lerTimer);
      if (D === eu) lerFase('erro', { msg: e.message || 'Não consegui ler o comprovante agora. Preencha os campos à mão.', repetir: true });
    }
    finally { $('dpDlg').classList.remove('lendo'); }
  }
  // Depois da leitura, se ainda não há vínculo e há uma sugestão forte (Agenda do dia), já deixa escolhida
  function sugerirVinculo() {
    if (D.vinc || !D.novo) return;
    const s = sugestoes().find(x => x.tag === 'Agenda');
    if (s) { D.vinc = vLead(s.l); vincAberto = false; desenharVinc(); }
  }

  // Chave de acesso (44 dígitos): cUF(2) AAMM(4) CNPJ(14) mod(2) série(3) número(9) tpEmis(1) código(8) DV(1)
  const UF_COD = { 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA', 31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' };
  function chaveOk(c) { c = dig(c); if (c.length !== 44) return false; let s = 0, p = 2; for (let i = 42; i >= 0; i--) { s += +c[i] * p; p = p === 9 ? 2 : p + 1; } const r = s % 11, dv = r < 2 ? 0 : 11 - r; return dv === +c[43]; }
  function nfceDaChave(c, extra = {}) {
    c = dig(c); if (!chaveOk(c)) return null;
    return { chave: c, uf: UF_COD[+c.slice(0, 2)] || '', aamm: c.slice(2, 6), cnpj: c.slice(6, 20), modelo: c.slice(20, 22), serie: String(+c.slice(22, 25)), numero: String(+c.slice(25, 34)), ...extra };
  }
  // Texto do QR Code da NFC-e: URL da SEFAZ com p=chave|versão|ambiente|... (no modo contingência vêm também o dia e o valor)
  function lerQrNfce(txt) {
    const s = String(txt || '').trim();
    let p = ''; try { p = new URL(s).searchParams.get('p') || ''; } catch (e) { p = (s.match(/[?&]p=([^&\s]+)/) || [])[1] || ''; }
    if (!p) { const m = s.match(/\d{44}/); p = m ? m[0] : ''; }
    const partes = decodeURIComponent(p).split('|'), n = nfceDaChave(partes[0], /^https?:/i.test(s) ? { url: s.slice(0, 500) } : {});
    if (!n) return null;
    if (partes.length >= 7 && /^\d{1,2}$/.test(partes[3]) && /^\d+(\.\d{1,2})?$/.test(partes[4])) {
      const dia = partes[3].padStart(2, '0'), data = `20${n.aamm.slice(0, 2)}-${n.aamm.slice(2)}-${dia}`;
      if (!isNaN(new Date(data + 'T12:00:00'))) n.data = data;
      n.valor = Number(partes[4]);
    }
    return n;
  }
  async function detector() {
    if ('BarcodeDetector' in window) { try { const f = await window.BarcodeDetector.getSupportedFormats(); if (f.includes('qr_code')) { const d = new window.BarcodeDetector({ formats: ['qr_code'] }); return async src => ((await d.detect(src))[0] || {}).rawValue || ''; } } catch (e) {} }
    if (!window.jsQR) await new Promise((ok, falha) => { const s = document.createElement('script'); s.src = 'lib/jsqr.js'; s.onload = ok; s.onerror = falha; document.head.appendChild(s); });
    return async src => {
      const c = src instanceof HTMLCanvasElement ? src : (() => { const k = document.createElement('canvas'); k.width = src.videoWidth; k.height = src.videoHeight; k.getContext('2d').drawImage(src, 0, 0); return k; })();
      const im = c.getContext('2d').getImageData(0, 0, c.width, c.height), r = window.jsQR(im.data, im.width, im.height, { inversionAttempts: 'dontInvert' });
      return r ? r.data : '';
    };
  }
  async function qrDaImagem(canvas) {
    try { const det = await detector(), t = await det(canvas), n = t && lerQrNfce(t); if (n) aplicarNfce(n, false); } catch (e) { /* sem QR na foto: segue com a leitura */ }
  }
  async function aplicarNfce(n, buscar = true) {
    lerCampos(); D.nfce = n;
    if (!D.origem || D.origem === 'manual') D.origem = 'qr';
    if (!D.cnpj) D.cnpj = n.cnpj;
    if (n.valor && !D.valor) D.valor = n.valor;
    if (n.data && dataOk(n.data)) D.data = n.data;
    else if (n.data) { D.data = ''; n.dataFora = n.data; }
    if (buscar) {
      desenharForm(); st('QR Code lido. Buscando o estabelecimento pelo CNPJ…');
      await buscarCnpj(true);
      if (n.dataFora) st(`A nota é de ${dataBr(n.dataFora)}, fora do período aceito (de ${dataBr(dataMin())} até hoje). Confira a data.`, true);
      else st(n.valor ? 'Pronto. Confira os campos.' : 'QR Code lido. Esta nota não traz o valor no QR: toque em Fotografar para o app ler o valor do cupom, ou digite o valor.');
      sugerirVinculo();
    }
  }
  let camStream = null, camLoop = 0;
  function pararCamera() { cancelAnimationFrame(camLoop); camLoop = 0; if (camStream) camStream.getTracks().forEach(t => t.stop()); camStream = null; const q = $('dpQr'); if (q) { q.hidden = true; q.innerHTML = ''; } }
  async function abrirCamera() {
    const q = $('dpQr'); if (!q) return; lerCampos();
    q.hidden = false; q.innerHTML = `<div class="dpcam"><video playsinline muted></video><span class="dpmira"></span></div><p class="hint">Aponte para o QR Code no rodapé do cupom.</p><div class="tools"><button type="button" data-dp-a="pararcam">Cancelar</button><button type="button" class="linkbtn" data-dp-a="digitarchave">Digitar a chave de acesso</button></div>`;
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
      const v = q.querySelector('video'); v.srcObject = camStream; await v.play();
      const det = await detector(); let ocupado = false;
      const passo = async () => {
        if (!camStream) return;
        if (!ocupado && v.readyState >= 2) { ocupado = true; try { const t = await det(v), n = t && lerQrNfce(t); if (n) { pararCamera(); await aplicarNfce(n); return; } else if (t) st('Esse QR Code não é de uma NFC-e.', true); } catch (e) {} ocupado = false; }
        camLoop = requestAnimationFrame(passo);
      };
      passo();
    } catch (e) { pararCamera(); digitarChave(); st('Não consegui abrir a câmera. Digite a chave de acesso (44 números, no rodapé do cupom) ou fotografe o cupom.', true); }
  }

  function digitarChave() {
    const q = $('dpQr'); if (!q) return; q.hidden = false;
    q.innerHTML = `<label class="dpbusca">${ic('qr')}<input data-dp-chave inputmode="numeric" placeholder="Chave de acesso (44 números)"></label><div class="tools"><button type="button" class="primary" data-dp-a="usarchave">Usar a chave</button><button type="button" data-dp-a="pararcam">Cancelar</button></div>`;
    q.querySelector('input').focus();
  }
  async function buscarCnpj(silencioso) {
    lerCampos(); const d = dig(D.cnpj);
    if (d.length !== 14) { if (!silencioso) st('Digite os 14 números do CNPJ.', true); return; }
    if (!window.cnpjInfo) return;
    if (!silencioso) st('Buscando o CNPJ…');
    const r = await window.cnpjInfo(d).catch(() => null);
    if (!D || dig(D.cnpj) !== d) return;
    if (!r) { if (!silencioso) st('Não encontrei esse CNPJ agora. Preencha à mão.', true); return; }
    lerCampos();
    if (!D.estab) D.estab = r.fantasia || r.razao || '';
    if (!D.cidade && r.municipio) D.cidade = r.municipio + (r.uf ? ' - ' + r.uf : '');
    if (!D.tipo && /combust|posto/i.test((r.atividade || '') + ' ' + (r.razao || ''))) D.tipo = 'Combustível';
    desenharForm(); if (!silencioso) st('Dados do CNPJ preenchidos.');
  }

  async function carregarArquivo(id) {
    try {
      const s = await F.getDoc(F.doc(db, 'despesas', id, 'arquivo', 'comp'));
      if (D && D.id === id && s.exists()) { D.arq = s.data(); const c = $('dpComp'); if (c) c.innerHTML = compHtml(); }
    } catch (e) { const c = $('dpComp'); if (c) c.querySelector('.dpthumb').textContent = 'Sem acesso'; }
  }
  function verArquivo() {
    const a = D && D.arq; if (!a) return;
    const bin = atob(a.b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([u8], { type: a.midia })); window.open(url, '_blank'); setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  /* ---------- Ler, conferir e gravar ---------- */
  function lerCampos() {
    if (!D) return; const box = $('dpDlgBody'); if (!box) return;
    box.querySelectorAll('[data-dp]').forEach(el => {
      const k = el.dataset.dp; let v = el.value;
      if (k === 'valor') v = Math.round(num(v) * 100) / 100; else if (k === 'cnpj') v = dig(v); else v = String(v).trim();
      if (D.iaCampos.includes(k) && String(v) !== String(D[k] ?? '')) { (D.iaManual = D.iaManual || []).push(k); D.iaCampos = D.iaCampos.filter(x => x !== k); }
      D[k] = v;
    });
    if (D.origem === 'km') { lerKm(); D.tipo = 'Km rodado'; D.valor = kmValor(); }
  }
  function conferir() {
    if (!D.data) return 'Informe a data.';
    if (D.data > hoje()) return 'A data não pode ser no futuro.';
    if (D.data < dataMin()) return `Só dá para lançar despesas a partir de ${dataBr(dataMin())}. Confira a data.`;
    if (D.origem === 'km') { if (!(D.km && D.km.km > 0)) return 'Informe a distância em km (ou toque em Calcular distância).'; if (!(D.km.valorKm > 0)) return 'Informe o valor por km.'; }
    else { if (!D.tipo) return 'Escolha o tipo da despesa.'; if (!(D.valor > 0)) return 'Informe o valor.'; }
    if (D.valor > 50000) return 'Valor alto demais para uma despesa. Confira.';
    if (D.cnpj && dig(D.cnpj).length !== 14) return 'O CNPJ precisa ter 14 números (ou deixe em branco).';
    return '';
  }
  async function salvar(bt) {
    lerCampos(); const e = conferir(); if (e) { msgDlg(e, true); return; }
    if (D.novo && D.nfce && lista.some(x => x.nfce && x.nfce.chave === D.nfce.chave)) { msgDlg('Esta nota já foi lançada. Abra a despesa existente na lista.', true); return; }
    const novo = D.novo, ref = novo ? (D.nfce ? F.doc(db, 'despesas', 'nfce_' + D.nfce.chave) : F.doc(F.collection(db, 'despesas'))) : F.doc(db, 'despesas', D.id);
    const v = D.vinc ? { tipo: D.vinc.tipo, id: D.vinc.id, nome: String(D.vinc.nome || '').slice(0, 120), cidade: String(D.vinc.cidade || '').slice(0, 80), cnpj: dig(D.vinc.cnpj), ...(D.vinc.mod ? { mod: D.vinc.mod, modNome: String(D.vinc.modNome || '').slice(0, 80) } : {}) } : null;
    const dados = {
      tipo: D.tipo, valor: Math.round(D.valor * 100) / 100, data: D.data, cnpj: dig(D.cnpj), estab: String(D.estab || '').slice(0, 120), cidade: String(D.cidade || '').slice(0, 80),
      obs: String(D.obs || '').slice(0, 500), quemPaga: PAGA[D.quemPaga] ? D.quemPaga : 'reembolso', vinc: v, vincId: v ? v.id : '',
      origem: D.origem || 'manual', ia: D.ia || null, iaCampos: D.iaCampos || [], nfce: D.nfce ? { ...D.nfce } : null, km: D.origem === 'km' ? D.km : null,
      temArq: !!(D.arq || D.temArq), status: 'lancada', atualizado: F.serverTimestamp()
    };
    if (novo) Object.assign(dados, { uid: perfil.uid, nome: perfil.nome || perfil.email || '', revenda: perfil.revenda || '', criado: F.serverTimestamp() });
    bt.disabled = true; msgDlg('Gravando…');
    try {
      const lote = F.writeBatch(db);
      if (novo) lote.set(ref, dados); else lote.update(ref, dados);
      if (D.arq && D.arqNovo) lote.set(F.doc(db, 'despesas', ref.id, 'arquivo', 'comp'), { b64: D.arq.b64, midia: D.arq.midia, nome: String(D.arq.nome || '').slice(0, 120), w: D.arq.w || 0, h: D.arq.h || 0, uid: novo ? perfil.uid : D.uid });
      await lote.commit();
      dlg().close(); D = null;
      if (aoLancar) { const f = aoLancar; aoLancar = null; try { f(ref.id); } catch (e) {} }
      const m = $('dpMsgTela'); if (m) { m.textContent = novo ? 'Despesa lançada.' : 'Despesa salva.'; m.hidden = false; clearTimeout(m.t); m.t = setTimeout(() => { m.hidden = true; }, 4000); }
    } catch (err) {
      msgDlg(err.code === 'permission-denied' ? (novo && D.nfce ? 'Esta nota já foi lançada por outra pessoa, ou as regras do banco ainda não liberam as despesas.' : 'O banco não deixou gravar. As regras das despesas já foram publicadas? (docs/despesas-firestore.rules)')
        : 'Não foi possível gravar (' + (err.code || err.message) + ').', true);
    } finally { bt.disabled = false; }
  }
  let armado = 0;
  async function excluir(bt) {
    if (Date.now() - armado > 5000) { armado = Date.now(); bt.textContent = 'Toque de novo para excluir'; return; }
    armado = 0; bt.disabled = true;
    try {
      const lote = F.writeBatch(db); lote.delete(F.doc(db, 'despesas', D.id, 'arquivo', 'comp')); lote.delete(F.doc(db, 'despesas', D.id)); await lote.commit();
      dlg().close(); D = null;
    } catch (e) { msgDlg('Não foi possível excluir (' + (e.code || 'erro') + ').', true); bt.disabled = false; }
  }

  /* ---------- Eventos ---------- */
  let ligado = false;
  /* ---------- Fotografar com enquadramento automático (documento.js, o mesmo do aceite) ----------
     Câmera dentro do app com moldura em pé: acha as bordas do cupom, espera ficar parado, tira a foto sozinho e recorta
     corrigindo a perspectiva. Sem câmera ou sem permissão, abre a câmera do aparelho como antes. */
  const CUPOM = { rmin: 0.18, rmax: 1.4, propMin: 0.15, ladoMin: 0.2, nome: 'o cupom' };
  let fc = { stream: null, auto: null, mod: null, tirando: false };
  const fcEl = id => document.getElementById(id);
  function fcDlg() {
    let d = fcEl('dpCamDlg'); if (d) return d;
    d = document.createElement('dialog'); d.id = 'dpCamDlg'; d.className = 'dpcamdlg'; d.setAttribute('aria-labelledby', 'dpCamTit');
    d.innerHTML = `<h3 id="dpCamTit">Fotografar comprovante</h3>
      <p class="dpcamsub">Coloque o cupom sobre uma superfície escura, com boa luz. A foto é tirada sozinha quando ele ficar parado.</p>
      <div class="dpcamdoc" id="dpCamBox"><video id="dpCamVid" playsinline muted autoplay></video><div class="moldura" id="dpCamMoldura"><i></i><i></i><i></i><i></i></div><svg class="contorno" id="dpCamContorno" aria-hidden="true"><polygon points=""/></svg><div class="barra"><b id="dpCamBarra"></b></div><div class="dica" id="dpCamDica">Encaixe o cupom dentro da moldura</div><div class="flash" id="dpCamFlash"></div></div>
      <p class="dpst erro" id="dpCamMsg" role="status"></p>
      <div class="dpcamrow"><button type="button" id="dpCamCancelar">Cancelar</button><button type="button" class="primary" id="dpCamTirar" disabled>${ic('foto')}Tirar foto</button></div>`;
    document.body.appendChild(d);
    fcEl('dpCamCancelar').addEventListener('click', fecharFoto);
    fcEl('dpCamTirar').addEventListener('click', () => tirarFoto(fc.auto && fc.auto.contorno()));
    d.addEventListener('close', () => { pararFotoAuto(); pararStream(); });
    return d;
  }
  const nativa = () => { const i = document.querySelector('[data-dp-nativa]'); if (i) i.click(); };
  function pararFotoAuto() { if (fc.auto) { fc.auto.parar(); fc.auto = null; } }
  function pararStream() { if (fc.stream) fc.stream.getTracks().forEach(t => t.stop()); fc.stream = null; }
  function fecharFoto() { pararFotoAuto(); pararStream(); const d = fcEl('dpCamDlg'); if (d && d.open) d.close(); }
  async function abrirFoto() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { nativa(); return; }
    lerCampos(); pararCamera();
    const d = fcDlg(); fcEl('dpCamMsg').textContent = ''; fcEl('dpCamTirar').disabled = true;
    mostrarFoto({ fase: 'procura', txt: 'Encaixe o cupom dentro da moldura', quad: null, progresso: 0 });
    d.showModal();
    try {
      fc.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1920 } }, audio: false });
      if (!d.open) { pararStream(); return; }
      const v = fcEl('dpCamVid'); v.srcObject = fc.stream;
      v.onloadedmetadata = () => { fcEl('dpCamTirar').disabled = false; iniciarFotoAuto(); };
    } catch (e) { fecharFoto(); nativa(); }
  }
  // o vídeo aparece com object-fit: cover: k = escala vídeo→tela, dx/dy = deslocamento
  function escala(v) { const box = fcEl('dpCamBox').getBoundingClientRect(), vw = v.videoWidth, vh = v.videoHeight, k = Math.max(box.width / vw, box.height / vh); return { box, k, dx: (box.width - vw * k) / 2, dy: (box.height - vh * k) / 2 }; }
  function molduraVideo(v) { if (!v.videoWidth) return null; const { box, k, dx, dy } = escala(v), m = fcEl('dpCamMoldura').getBoundingClientRect(); return { x: (m.left - box.left - dx) / k, y: (m.top - box.top - dy) / k, w: m.width / k, h: m.height / k }; }
  function recorteMoldura(v) {
    const vw = v.videoWidth, vh = v.videoHeight, f = 0.03; let { x, y, w, h } = molduraVideo(v);
    x -= w * f; y -= h * f; w *= 1 + 2 * f; h *= 1 + 2 * f; x = Math.max(0, x); y = Math.max(0, y); w = Math.min(vw - x, w); h = Math.min(vh - y, h);
    const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); c.getContext('2d').drawImage(v, x, y, w, h, 0, 0, c.width, c.height); return c;
  }
  async function iniciarFotoAuto() {
    pararFotoAuto(); const vez = fc.stream;
    try { fc.mod = fc.mod || await import('./documento.js'); } catch (e) { return; } // sem o módulo: fica a moldura e o botão Tirar foto
    if (!fc.stream || vez !== fc.stream) return;
    const v = fcEl('dpCamVid');
    fc.auto = fc.mod.vigiar(v, () => molduraVideo(v), mostrarFoto, q => tirarFoto(q), CUPOM);
  }
  function mostrarFoto(e) {
    const v = fcEl('dpCamVid'), svg = fcEl('dpCamContorno'), box = fcEl('dpCamBox'); if (!svg) return;
    fcEl('dpCamDica').textContent = e.txt;
    box.classList.toggle('firme', e.fase === 'firme' || e.fase === 'pronto');
    fcEl('dpCamBarra').style.width = Math.round((e.progresso || 0) * 100) + '%';
    svg.classList.toggle('ve', !!e.quad); svg.classList.toggle('firme', (e.fase === 'firme' && e.progresso > 0.25) || e.fase === 'pronto');
    if (e.quad && v.videoWidth) { const { k, dx, dy } = escala(v); svg.querySelector('polygon').setAttribute('points', e.quad.map(p => `${(p.x * k + dx).toFixed(1)},${(p.y * k + dy).toFixed(1)}`).join(' ')); }
  }
  async function tirarFoto(quad) {
    if (fc.tirando) return; fc.tirando = true;
    const v = fcEl('dpCamVid'); pararFotoAuto();
    fcEl('dpCamFlash').classList.add('on'); setTimeout(() => fcEl('dpCamFlash').classList.remove('on'), 60);
    let c = null;
    try { if (quad && fc.mod) c = fc.mod.recortar(v, quad); } catch (e) { c = null; }
    try { if (!c) c = recorteMoldura(v); } catch (e) { c = null; }
    const blob = c && await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
    fc.tirando = false; setTimeout(fecharFoto, 150);
    if (!blob) { st('Não consegui tirar a foto. Tente de novo.', true); return; }
    if (D) escolheuArquivo(new File([blob], 'cupom.jpg', { type: 'image/jpeg' }));
  }

  function ligar() {
    if (ligado || !$('dpDlg')) return; ligado = true;
    $('dpNova').addEventListener('click', () => abrir(novaDespesa()));
    $('dpMes').addEventListener('change', e => { mes = e.target.value; desenhar(); });
    $('dpBusca').addEventListener('input', e => { busca = e.target.value; desenhar(); });
    $('dpVer').addEventListener('click', e => { const b = e.target.closest('[data-ver]'); if (b) { ver = b.dataset.ver; desenhar(); } });
    $('dpDlgFechar').addEventListener('click', () => dlg().close());
    dlg().addEventListener('close', () => { if (dlg().open) return; pararCamera(); fecharFoto(); D = null; });
    // Abrir e lançar a partir de qualquer tela (lista, lead, ficha do cliente, TASK)
    document.addEventListener('click', e => {
      const a = e.target.closest('[data-dp-abrir]'); if (a) { const d = lista.find(x => x.id === a.dataset.dpAbrir); if (d) abrir({ ...d, novo: false, iaCampos: d.iaCampos || [], arq: null }); return; }
      const n = e.target.closest('[data-dp-nova]'); if (n) { let c = {}; try { c = JSON.parse(n.dataset.dpNova); } catch (er) {} abrir(novaDespesa(c)); }
    });
    const body = $('dpDlgBody');
    body.addEventListener('change', e => {
      if (e.target.matches('[data-dp-arq]')) { escolheuArquivo(e.target.files[0]); e.target.value = ''; return; }
      if (e.target.matches('[data-dp="cnpj"]') && dig(e.target.value).length === 14) buscarCnpj(true);
      if (e.target.matches('[data-dp="data"]')) { lerCampos(); if (vincAberto) desenharVinc(); }
      if (e.target.matches('[data-dpk]')) { lerKm(); const t = $('dpKmTot'); if (t) t.textContent = brl(kmValor()); }
    });
    body.addEventListener('input', e => {
      if (e.target.matches('[data-dp-vbusca]')) { vincBusca = e.target.value; const pos = e.target.selectionStart; desenharVinc(); const i = body.querySelector('[data-dp-vbusca]'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (er) {} } }
      if (e.target.matches('[data-dpk="km"],[data-dpk="valorKm"]')) { lerKm(); const t = $('dpKmTot'); if (t) t.textContent = brl(kmValor()); }
    });
    body.addEventListener('click', e => {
      const t = e.target.closest('button,[data-dp-modo]'); if (!t || t.disabled) return;
      if (t.dataset.dpModo === 'km') { D.origem = 'km'; D.tipo = 'Km rodado'; D.km = null; desenharForm(); return; }
      if (t.dataset.dpModo === 'manual') { D.origem = 'manual'; desenharForm(); return; }
      if (t.dataset.dpModo === 'qr') { abrirCamera(); return; }
      if (t.dataset.dpModo === 'foto') { abrirFoto(); return; }
      if (t.dataset.dpPaga) { lerCampos(); D.quemPaga = t.dataset.dpPaga; body.querySelectorAll('[data-dp-paga]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.dpPaga === D.quemPaga))); return; }
      if (t.dataset.dpVaba) { vincAba = t.dataset.dpVaba; vincBusca = ''; desenharVinc(); return; }
      if (t.hasAttribute('data-dp-vnenhum')) { D.vinc = null; vincAberto = false; desenharVinc(); return; }
      if (t.dataset.dpVl) { const l = leads.find(x => x.id === t.dataset.dpVl); if (l) { D.vinc = vLead(l); vincAberto = false; desenharVinc(); if (D.origem === 'km') { const d = body.querySelector('[data-dpk="destino"]'); if (d && !d.value) d.value = l.cidade || ''; } } return; }
      if (t.dataset.dpVt) { const k = tasks().find(x => x.id === t.dataset.dpVt); if (k) { D.vinc = vTask(k); vincAberto = false; desenharVinc(); if (D.origem === 'km') { const d = body.querySelector('[data-dpk="destino"]'); if (d && !d.value) d.value = k.cidade || ''; } } return; }
      const a = t.dataset.dpA; if (!a) return;
      if (a === 'trocarvinc') { lerCampos(); vincAberto = true; desenharVinc(); }
      else if (a === 'fecharvinc') { vincAberto = false; desenharVinc(); }
      else if (a === 'cnpj') buscarCnpj(false);
      else if (a === 'km') calcularKm();
      else if (a === 'salvar') salvar(t);
      else if (a === 'excluir') excluir(t);
      else if (a === 'verarq') verArquivo();
      else if (a === 'reler') { if (D.lerArq) lerComprovante(D.lerArq); }
      else if (a === 'pararcam') pararCamera();
      else if (a === 'digitarchave') { pararCamera(); digitarChave(); }
      else if (a === 'usarchave') { const n = nfceDaChave(body.querySelector('[data-dp-chave]').value); if (!n) { st('Chave inválida: confira os 44 números.', true); return; } pararCamera(); aplicarNfce(n); }
    });
  }
  document.addEventListener('DOMContentLoaded', ligar);
  if (document.readyState !== 'loading') ligar();

  // Testes e capturas sem Firebase: window.sgDespDemo({ perfil, admin, gerente, lista, leads })
  window.sgDespDemo = o => { ligar(); perfil = o.perfil || { uid: 'demo', nome: 'Demo' }; admin = !!o.admin; gerente = !!o.gerente; lista = o.lista || []; leads = o.leads || []; carregou = true; erroLista = ''; if (o.mes) mes = o.mes; if (o.ver) ver = o.ver; desenhar(); atualizarBlocos(); };
  window.sgDespDemoAbrir = (o = {}) => { const d = o.id ? lista.find(x => x.id === o.id) : null; abrir(d ? { ...d, novo: false, iaCampos: d.iaCampos || [], arq: o.arq || null } : Object.assign(novaDespesa(o.ctx || {}), o.campos || {})); if (o.vincAberto) { vincAberto = true; desenharVinc(); } };
  window.sgDespTeste = { lerQrNfce, nfceDaChave, chaveOk, num };
  // Liberações (liberacoes.js): lê o QR Code da NFC-e numa foto do cupom. Devolve { chave, cnpj, aamm, data?... } ou null
  window.sgQrNfce = async canvas => { try { const det = await detector(), t = await det(canvas); return t ? lerQrNfce(t) : null; } catch (e) { return null; } };
})();
