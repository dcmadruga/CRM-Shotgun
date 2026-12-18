/* Buscar CNPJ (tela Hoje): um campo que procura um CNPJ em todo o sistema e mostra, num lugar só, tudo o que já foi lançado para ele:
   leads do CRM, visitas (Roteiro, visitas anotadas no lead e demonstrações da Agenda), propostas, contratos, cards do TASK e despesas.
   Com 14 números procura o CNPJ exato; com 8 a 13, a raiz (a empresa com todas as filiais).
   Cada módulo entrega os próprios registros em window.sgCnpjFontes[nome] = casa => itens | null (null = a pessoa não lê aquilo, o
   grupo some). Não lê o Firebase de novo: usa o que cada tela já carregou, então vale o mesmo perfil de cada tela
   (vendedor: os dele; gerente: os da revenda; ADM: todos). Item: { grupo, titulo, sub, pill: { t, k }, valor, quando, nome, botao, abrir }.
   Tocar no item abre o registro na tela dele. Para testes: window.sgBuscaCnpj.procurar('12345678000190'). */
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dig = v => String(v || '').replace(/\D/g, '');
  const fmtCnpj = v => { const d = dig(v); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d.length === 8 ? d.replace(/^(\d{2})(\d{3})(\d{3})$/, '$1.$2.$3') : d; };
  // Máscara enquanto digita: 00.000.000/0000-00
  const mascara = v => { const d = dig(v).slice(0, 14); return d.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2'); };
  const svg = p => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  // Ícones Lucide (traço 1,75)
  const IC = {
    crm: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    visitas: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
    propostas: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    contratos: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="m9 15 2 2 4-4"/>',
    task: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
    despesas: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    busca: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>'
  };
  // Ordem da jornada do cliente: do primeiro contato ao pós-venda
  const GRUPOS = [
    { id: 'crm', nome: 'CRM', fonte: 'crm' },
    { id: 'visitas', nome: 'Visitas', fonte: ['crm', 'roteiros'] },
    { id: 'propostas', nome: 'Propostas', fonte: 'propostas' },
    { id: 'contratos', nome: 'Contratos', fonte: 'propostas' },
    { id: 'task', nome: 'TASK', fonte: 'task' },
    { id: 'despesas', nome: 'Despesas', fonte: 'despesas' }
  ];
  let q = '', itens = [], abertos = new Set();

  function procurar(txt) {
    q = dig(txt);
    if (q.length < 8) { itens = []; desenhar(); return []; }
    const casa = c => { const d = dig(c); return !!d && (q.length === 14 ? d === q : d.startsWith(q)); };
    const F = window.sgCnpjFontes || {}, lidas = {};
    Object.keys(F).forEach(k => { try { lidas[k] = F[k](casa); } catch (e) { console.warn('Buscar CNPJ:', k, e); lidas[k] = null; } });
    itens = []; GRUPOS.forEach(g => [].concat(g.fonte).forEach(f => (lidas[f] || []).forEach(x => { if (x.grupo === g.id) itens.push(x); })));
    // Grupo que a pessoa não lê (fonte null em todas) fica fora; com fonte, aparece mesmo vazio (contagem 0)
    desenhar(GRUPOS.filter(g => [].concat(g.fonte).some(f => Array.isArray(lidas[f]))));
    return itens;
  }

  function desenhar(grupos) {
    const box = $('hCnpjRes'); if (!box) return;
    if (q.length < 8) { box.innerHTML = q.length ? `<p class="hint hcnvazio">Digite os 14 números do CNPJ, ou os 8 primeiros para ver a empresa com todas as filiais.</p>` : ''; $('hCnpjSec').classList.remove('achou'); return; }
    grupos = grupos || GRUPOS;
    const por = id => itens.filter(x => x.grupo === id).sort((a, b) => (b.quando || 0) - (a.quando || 0));
    const nome = (itens.find(x => x.grupo === 'contratos') || itens.find(x => x.grupo === 'propostas') || itens.find(x => x.grupo === 'crm') || itens.find(x => x.grupo === 'task') || itens.find(x => x.nome) || {}).nome || '';
    const tag = q.length === 14 && window.sgArgo && window.sgArgo.tag ? window.sgArgo.tag(q) : '';
    const total = itens.length;
    const cab = `<div class="hcncab"><div class="hcnid"><b>${esc(nome || (total ? 'Cliente' : 'Nada encontrado'))}</b><small>${q.length === 14 ? 'CNPJ ' + esc(fmtCnpj(q)) : 'Raiz ' + esc(fmtCnpj(q)) + ' · todas as filiais'}${total ? ` · ${total} registro${total === 1 ? '' : 's'}` : ''}</small>${tag}</div>
      <div class="hcnchips">${grupos.map(g => { const n = por(g.id).length; return `<button type="button" class="hcnchip${n ? '' : ' zero'}" data-hcng="${g.id}"${n ? '' : ' disabled'}>${svg(IC[g.id])}<span>${esc(g.nome)}</span><b>${n}</b></button>`; }).join('')}</div></div>`;
    const MAX = 5;
    const linha = x => `<div class="hitem hcnitem"><span class="n hcnic">${svg(IC[x.grupo])}</span><div><b>${esc(x.titulo)}${x.pill ? ` <span class="hcnpill ${esc(x.pill.k || 'mut')}">${esc(x.pill.t)}</span>` : ''}</b><small>${esc(x.sub || '')}${x.valor ? ` · <span class="hcnval">${esc(x.valor)}</span>` : ''}</small></div>${x.abrir ? `<button type="button" data-hcni="${itens.indexOf(x)}">${esc(x.botao || 'Abrir')}</button>` : ''}</div>`;
    const blocos = grupos.map(g => { const l = por(g.id); if (!l.length) return '';
      const todos = abertos.has(g.id), mostra = todos ? l : l.slice(0, MAX);
      return `<div class="hcngrp" id="hcng-${g.id}"><h3>${svg(IC[g.id])}${esc(g.nome)} <span>${l.length}</span></h3><div class="hlist">${mostra.map(linha).join('')}</div>${l.length > MAX ? `<button type="button" class="lnk hcnmais" data-hcnmais="${g.id}">${todos ? 'Mostrar menos' : `Mostrar todos os ${l.length}`}</button>` : ''}</div>`; }).join('');
    const vazio = !total ? `<p class="hint hcnvazio">Nada lançado com este CNPJ ${grupos.length ? 'em ' + grupos.map(g => g.nome).join(', ').replace(/, ([^,]*)$/, ' e $1') : ''}${grupos.length < GRUPOS.length ? ' (no que o seu perfil vê)' : ''}. Confira os números ou cadastre um lead no CRM.</p>` : '';
    box.innerHTML = cab + vazio + blocos;
    $('hCnpjSec').classList.toggle('achou', true);
  }

  function ligar() {
    const inp = $('hCnpj'); if (!inp || inp.dataset.ok) return; inp.dataset.ok = '1';
    let tm = null;
    inp.addEventListener('input', () => {
      const pos = inp.selectionStart, antes = inp.value.length; inp.value = mascara(inp.value);
      try { const p = pos + (inp.value.length - antes); inp.setSelectionRange(p, p); } catch (e) {}
      $('hCnpjLimpar').hidden = !inp.value; abertos.clear();
      clearTimeout(tm); tm = setTimeout(() => procurar(inp.value), 150);
    });
    // Colar com pontos, barra, espaços ou texto em volta: fica só com os números
    inp.addEventListener('paste', e => { const t = (e.clipboardData || window.clipboardData).getData('text'); if (!t) return; e.preventDefault(); inp.value = mascara(dig(t)); inp.dispatchEvent(new Event('input')); });
    inp.addEventListener('keydown', e => { if (e.key === 'Escape' && inp.value) { e.preventDefault(); inp.value = ''; inp.dispatchEvent(new Event('input')); } });
    $('hCnpjLimpar').addEventListener('click', () => { inp.value = ''; inp.dispatchEvent(new Event('input')); inp.focus(); });
    $('hCnpjRes').addEventListener('click', e => {
      const i = e.target.closest('[data-hcni]'); if (i) { const x = itens[+i.dataset.hcni]; if (x && x.abrir) x.abrir(); return; }
      const m = e.target.closest('[data-hcnmais]'); if (m) { const g = m.dataset.hcnmais; abertos.has(g) ? abertos.delete(g) : abertos.add(g); procurar(q); return; }
      const c = e.target.closest('[data-hcng]'); if (c) { const el = $('hcng-' + c.dataset.hcng); if (el) el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
    });
  }
  // Os dados chegam aos poucos (CRM, propostas, TASK, despesas): com uma busca na tela, refaz quando algo chega
  let refazT = null;
  const refazer = () => { if (q.length < 8 || !$('viewHoje') || $('viewHoje').hidden) return; clearTimeout(refazT); refazT = setTimeout(() => procurar(q), 300); };
  ['crm-dados', 'tk-tasks', 'sg-argo-indice'].forEach(ev => window.addEventListener(ev, refazer));
  document.addEventListener('click', e => { if (e.target.closest('#tabHoje') && q.length >= 8) setTimeout(() => procurar(q), 0); });
  window.addEventListener('argo-sair', () => { q = ''; itens = []; abertos.clear(); const i = $('hCnpj'); if (i) { i.value = ''; $('hCnpjLimpar').hidden = true; } desenhar(); });
  document.addEventListener('DOMContentLoaded', ligar);
  if (document.readyState !== 'loading') ligar();

  window.sgBuscaCnpj = { procurar: t => { const i = $('hCnpj'); if (i) { i.value = mascara(t); $('hCnpjLimpar').hidden = !i.value; } return procurar(t); }, mascara };
})();
