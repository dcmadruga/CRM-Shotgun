// Lista com bandeirinhas dos estados (filtro de revenda do Painel Financeiro e do Painel de Leads).
// Um <select> comum não mostra imagem, então este módulo põe um botão + lista por cima dele e esconde o select.
// O select continua sendo a fonte da verdade: as opções vêm dele (data-ufs="MT,MS" em cada <option>) e a escolha
// dispara o 'change' dele, então o código de cada painel não muda.
// Uso: window.sgSelBandeiras(select) depois de montar as opções (pode chamar de novo sempre que elas mudarem).
// Também exporta window.sgBandeirasHtml(['MT','MS'], max) para mostrar as bandeiras em outros lugares (rankings).
// 1.12.13.004: na frente do nome vai a bandeira e a sigla da UF (ex.: [RS] RS  Argo Matriz - RS). Revenda com mais de 2 Estados
// mostra as 2 primeiras e "+N". Opções sem Estado podem levar data-ico: "argo" (Equipe interna Argo, logo da Argo) ou "sem"
// (Vendedor sem revenda: moldura tracejada e "—"). Usado no filtro Revenda de Administração › Usuários e nos Painéis.
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
  const ufsDe = s => String(s || '').split(',').map(u => u.trim().toUpperCase()).filter(u => UFS.includes(u));
  // Até max bandeiras; o resto vira "+N" (o título mostra todas)
  const bandeiras = (ufs, max = 3) => {
    ufs = (ufs || []).filter(u => UFS.includes(u)); if (!ufs.length) return '';
    const vis = ufs.slice(0, max), resto = ufs.length - vis.length;
    return `<span class="sgbands" title="${esc(ufs.join(', '))}">${vis.map(u => `<img src="icons/uf/${u.toLowerCase()}.png" alt="${u}" width="20" height="14" loading="lazy">`).join('')}${resto > 0 ? `<small>+${resto}</small>` : ''}</span>`;
  };
  window.sgBandeirasHtml = bandeiras;
  // Bandeira(s) + sigla(s) na frente do nome, em colunas de largura fixa para os nomes ficarem alinhados
  const frente = o => {
    const ufs = ufsDe(o.dataset.ufs), ico = o.dataset.ico;
    if (ufs.length) {
      const vis = ufs.slice(0, 2), resto = ufs.length - vis.length;
      return `<span class="sgbands" title="${esc(ufs.join(', '))}">${vis.map(u => `<img src="icons/uf/${u.toLowerCase()}.png" alt="" width="20" height="14" loading="lazy">`).join('')}</span><span class="sguf">${vis.join('/')}${resto > 0 ? `<small>+${resto}</small>` : ''}</span>`;
    }
    if (ico === 'argo') return '<span class="sgbands"><img class="sgico" src="icons/argo-192.png" alt="" width="16" height="16" loading="lazy"></span><span class="sguf" aria-hidden="true"></span>';
    if (ico === 'sem') return '<span class="sgbands"><i class="sgsemuf" aria-hidden="true"></i></span><span class="sguf mud" aria-hidden="true">—</span>';
    return o.value ? '<span class="sgbands vazio" aria-hidden="true"></span><span class="sguf" aria-hidden="true"></span>' : '';
  };
  let seq = 0;
  // A lista é fixa na tela: acompanha o botão quando a página (ou um painel) rola ou a janela muda de tamanho
  const reposiciona = e => document.querySelectorAll('.sgsellista:not([hidden])').forEach(l => { if (e && e.target === l) return; const w = l.parentElement; if (w && w._posiciona) w._posiciona(); });
  window.addEventListener('scroll', reposiciona, true); window.addEventListener('resize', reposiciona);
  document.addEventListener('pointerdown', e => { document.querySelectorAll('.sgsellista:not([hidden])').forEach(l => { const w = l.parentElement; if (w && !w.contains(e.target) && w._fechar) w._fechar(false); }); });

  window.sgSelBandeiras = sel => {
    if (!sel) return;
    let w = sel._sgBand;
    if (!w) {
      const id = 'sgsb' + (++seq);
      w = document.createElement('div'); w.className = 'sgselb';
      w.innerHTML = `<button type="button" class="sgselbtn" aria-haspopup="listbox" aria-expanded="false" aria-controls="${id}"></button><ul class="sgsellista" role="listbox" id="${id}" tabindex="-1" hidden></ul>`;
      if (sel.getAttribute('aria-label')) { w.querySelector('button').setAttribute('aria-label', sel.getAttribute('aria-label')); w.querySelector('ul').setAttribute('aria-label', sel.getAttribute('aria-label')); }
      sel.after(w); sel.classList.add('sgselnativo'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
      sel._sgBand = w;
      const btn = w.querySelector('button'), lista = w.querySelector('ul');
      let ativo = 0;
      const itens = () => [...lista.querySelectorAll('[role=option]')];
      const marca = i => { const l = itens(); ativo = Math.max(0, Math.min(l.length - 1, i)); l.forEach((li, k) => li.classList.toggle('foco', k === ativo)); if (l[ativo]) { lista.setAttribute('aria-activedescendant', l[ativo].id); const li = l[ativo]; if (li.offsetTop < lista.scrollTop) lista.scrollTop = li.offsetTop - 4; else if (li.offsetTop + li.offsetHeight > lista.scrollTop + lista.clientHeight) lista.scrollTop = li.offsetTop + li.offsetHeight - lista.clientHeight + 4; } };
      /* 1.12.13.005: a lista abre em position:fixed, calculada a partir do botão. Assim não fica cortada dentro de cards com
         overflow:hidden (ex.: Novo usuário). Abre para baixo; sem espaço embaixo e com mais espaço em cima, abre para cima. */
      const posiciona = () => {
        if (lista.hidden) return;
        const r = btn.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight, M = 8;
        const estreito = vw <= 760, larg = estreito ? r.width : Math.max(r.width, Math.min(lista.scrollWidth + 2, 360, vw - 2 * M));
        const baixo = vh - r.bottom - M - 4, cima = r.top - M - 4, paraCima = baixo < 220 && cima > baixo;
        const alt = Math.max(120, Math.min(380, paraCima ? cima : baixo));
        Object.assign(lista.style, { position: 'fixed', width: larg + 'px', minWidth: '0', maxWidth: 'none', maxHeight: alt + 'px', right: 'auto', bottom: 'auto',
          left: Math.max(M, Math.min(r.left, vw - larg - M)) + 'px', top: (paraCima ? Math.max(M, r.top - 4 - Math.min(alt, lista.scrollHeight + 2)) : r.bottom + 4) + 'px' });
      };
      w._posiciona = posiciona;
      const abrir = () => { lista.style.width = ''; lista.hidden = false; btn.setAttribute('aria-expanded', 'true'); posiciona(); marca(Math.max(0, sel.selectedIndex)); lista.focus({ preventScroll: true }); };
      const fechar = foca => { lista.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (foca) btn.focus(); };
      const escolhe = i => { const op = itens()[i]; if (!op) return; if (sel.value !== op.dataset.v) { sel.value = op.dataset.v; sel.dispatchEvent(new Event('change', { bubbles: true })); } itens().forEach(li => li.setAttribute('aria-selected', String(li.dataset.v === sel.value))); desenha(); fechar(true); };
      btn.addEventListener('click', () => lista.hidden ? abrir() : fechar(false));
      sel.addEventListener('focus', () => btn.focus()); // quem foca o select (ex.: campo obrigatório) foca o botão
      /* 1.12.13.008: quando o select está dentro de um <label> (ex.: Revenda nos cards de Administração › Usuários), o clique
         no texto do rótulo, no espaço vazio ao lado do botão ou num item da nossa lista "ativava" o rótulo, e o navegador
         abria a lista nativa (sem bandeiras) do select escondido, por cima ou junto da nossa. O rótulo não ativa mais o select:
         o clique fora do botão só leva o foco para o botão. */
      const rot = sel.closest('label');
      if (rot && rot.control === sel) rot.addEventListener('click', e => { if (!w.contains(e.target) && e.target.closest('input,select,textarea,button,a')) return; e.preventDefault(); if (!w.contains(e.target)) btn.focus(); });
      btn.addEventListener('keydown', e => { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); abrir(); } });
      lista.addEventListener('click', e => { const li = e.target.closest('[role=option]'); if (li) escolhe(itens().indexOf(li)); });
      lista.addEventListener('pointermove', e => { const li = e.target.closest('[role=option]'); if (li) marca(itens().indexOf(li)); });
      lista.addEventListener('keydown', e => {
        const k = e.key;
        if (k === 'ArrowDown') marca(ativo + 1); else if (k === 'ArrowUp') marca(ativo - 1); else if (k === 'Home') marca(0); else if (k === 'End') marca(itens().length - 1);
        else if (k === 'Enter' || k === ' ') escolhe(ativo); else if (k === 'Escape') fechar(true); else if (k === 'Tab') fechar(false);
        else if (k.length === 1) { const i = itens().findIndex((li, n) => n > ativo && li.textContent.trim().toLowerCase().startsWith(k.toLowerCase())); const j = i >= 0 ? i : itens().findIndex(li => li.textContent.trim().toLowerCase().startsWith(k.toLowerCase())); if (j >= 0) marca(j); return; }
        else return;
        e.preventDefault();
      });
      w._fechar = fechar; // fechar ao tocar fora: um ouvinte só para todas as listas (abaixo), porque os cards de usuário redesenham a toda hora
      const desenha = () => {
        const op = sel.options[sel.selectedIndex];
        btn.innerHTML = `${op ? frente(op) : ''}<span class="sgselt">${esc(op ? op.textContent : '')}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;
      };
      w._desenha = desenha;
      new MutationObserver(() => { w.hidden = sel.hidden; }).observe(sel, { attributes: true, attributeFilter: ['hidden'] });
    }
    const lista = w.querySelector('ul');
    lista.innerHTML = [...sel.options].map((o, i) => `<li role="option" id="${lista.id}-${i}" data-v="${esc(o.value)}" aria-selected="${o.selected}">${frente(o) || '<span class="sgbands vazio todas" aria-hidden="true"></span><span class="sguf" aria-hidden="true"></span>'}<span class="sgnome">${esc(o.textContent)}</span></li>`).join('');
    w.hidden = sel.hidden;
    w._desenha();
  };
})();
