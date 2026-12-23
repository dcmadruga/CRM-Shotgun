// Administração › Log do sistema › aba Inconsistências (só ADM).
// Varre a base atrás de registros que apontam para algo que não existe mais ou está faltando (referências órfãs),
// antes que virem bug: proposta de vendedor excluído (some para o gerente), revenda que não existe, versão substituída
// por uma proposta apagada (some de todos os quadros), card do TASK sem a proposta, lead apagado etc.
// Não roda sozinha: lê usuarios, revendas, propostas, crm e tasks só quando o ADM toca em Processar verificação.
// Cada item diz o que está errado, o que isso causa e oferece a correção: abrir o registro, transferir os registros
// (window.sgTransferirRegistros, da tela Usuários), atribuir um dono, remover o vínculo quebrado, voltar a versão ao quadro.
// "Ignorar" guarda no aparelho (sg-inc-ignorar) os itens que o ADM já conhece.
// Prévia sem Firebase: window.sgIncDemo({ usuarios, revendas, props, leads, tasks, quando }).
(function () {
  const $ = id => document.getElementById(id);
  if (!$('logPainelInc')) return;
  let F = null, db = null, admin = false;
  let base = null, itens = [], carregado = false, carregando = false, selK = '', quando = null, demo = false;
  const filtro = { cat: '', busca: '', ignoradas: false };
  let ignorar = new Set();
  try { ignorar = new Set(JSON.parse(localStorage.getItem('sg-inc-ignorar') || '[]')); } catch (e) {}
  const salvarIgnorar = () => { try { localStorage.setItem('sg-inc-ignorar', JSON.stringify([...ignorar])); } catch (e) {} };
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const dig = v => String(v || '').replace(/\D/g, '');
  const fmtCnpj = v => { const d = dig(v); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : (v || ''); };
  const dt = ts => ts && ts.toDate ? ts.toDate() : ts && ts.seconds ? new Date(ts.seconds * 1000) : ts instanceof Date ? ts : null;
  const fmtD = ts => { const d = dt(ts); return d ? d.toLocaleDateString('pt-BR') : ''; };
  const msg = (t, erro) => { const el = $('incMsg'); el.textContent = t || ''; el.classList.toggle('erro', !!erro); };
  const CATS = [['', 'Tudo'], ['prop', 'Propostas'], ['ct', 'Contratos'], ['lead', 'Leads'], ['task', 'TASK'], ['user', 'Usuários e revendas']];
  const SEV = { grave: 'Grave', atencao: 'Atenção' };

  /* ---------- Situação de uma conta (mesma regra da tela Usuários) ---------- */
  const papeisDe = u => Array.isArray(u.papeis) && u.papeis.length ? u.papeis : [u.papel].filter(Boolean);
  const ehAdm = u => papeisDe(u).includes('adm');
  function contaDe(U, uid) {
    if (!uid) return 'vazio';
    const u = U[uid];
    if (!u) return 'inexistente';
    if (u.excluido) return 'excluida';
    if (u.desativado) return 'desativada';
    if (u.ativo === false && !u.pendente) return 'bloqueada';
    return '';
  }
  const CONTA = {
    vazio: ['grave', 'sem dono', 'Ninguém é dono deste registro. Ele não aparece para nenhum vendedor nem gerente, só para o ADM.'],
    inexistente: ['grave', 'com dono que não existe mais', 'O dono gravado não existe mais no cadastro de usuários (a conta foi apagada). O registro não aparece para o gerente da revenda nem para nenhum vendedor.'],
    excluida: ['grave', 'com dono excluído', 'O dono foi excluído. O registro continua na base, mas não aparece para o gerente da revenda nem para nenhum vendedor.'],
    desativada: ['atencao', 'com dono desativado', 'O dono foi desativado (desligado). Ninguém mais vai dar andamento a este registro enquanto ele não for transferido.'],
    bloqueada: ['atencao', 'com dono bloqueado', 'O dono está bloqueado e não consegue entrar no app. Enquanto isso, ninguém dá andamento a este registro.']
  };
  const nomeConta = { inexistente: 'não existe mais', excluida: 'excluída', desativada: 'desativada', bloqueada: 'bloqueada' };

  /* ---------- A varredura (pura: recebe os dados, devolve os itens) ---------- */
  function analisar({ usuarios = {}, revendas = {}, props = [], leads = [], tasks = [] }) {
    const U = usuarios, R = revendas, out = [];
    const P = new Map(props.map(p => [p.id, p])), L = new Map(leads.map(l => [l.id, l]));
    const nomeU = (uid, salvo) => (U[uid] && (U[uid].nome || U[uid].email)) || salvo || (uid ? 'uid ' + uid.slice(0, 8) + '…' : '—');
    const ativa = p => p.status !== 'substituida';
    const encerrada = p => !!p.crmPerdida;
    const rotP = p => (p.ctAceitoEm ? 'Contrato' : 'Proposta') + (p.numero ? ' nº ' + p.numero : '');
    const catP = p => p.ctAceitoEm ? 'ct' : 'prop';
    const cliP = p => p.cliente || p.fantasia || (p.cnpj ? fmtCnpj(p.cnpj) : '(sem cliente)');
    const add = it => out.push(it);
    const campoDono = (uid, salvo, c) => ['Dono', `${esc(nomeU(uid, salvo))}${c && c !== 'vazio' ? ` <span class="incconta ${c}">conta ${nomeConta[c]}</span>` : ''}`];

    // Propostas e contratos
    props.forEach(p => {
      const base = { cat: catP(p), col: 'propostas', id: p.id, tipo: rotP(p), nome: cliP(p), dono: p.owner, donoNome: nomeU(p.owner, p.vendedor), busca: [p.numero, p.cliente, p.fantasia, p.cnpj, p.vendedor, nomeU(p.owner)].join(' '), p };
      const extra = [['Cliente', esc(cliP(p)) + (p.cnpj ? ` <small>${esc(fmtCnpj(p.cnpj))}</small>` : '')], ['Criada em', esc(fmtD(p.criado) || p.data || '—')]];
      if (p.ctAceitoEm) extra.push(['Contrato aceito', esc(fmtD(p.ctAceitoEm))]);
      if (ativa(p)) {
        const c = contaDe(U, p.owner);
        if (c && !(c === 'bloqueada' && (encerrada(p) || p.ctAceitoEm))) {
          const [sev, t, ex] = CONTA[c];
          add({ ...base, k: 'dono:' + p.id, sev, regra: 'dono', conta: c, titulo: `${p.ctAceitoEm ? 'Contrato' : 'Proposta'} ${t}`, expl: ex, campos: [campoDono(p.owner, p.vendedor, c), ...extra], acoes: c === 'vazio' ? ['abrirProp', 'atribuir'] : ['transferir', 'abrirProp'] });
        }
        // Refeita / atualizada: a original sumiu ou continua ativa
        if (p.substitui) {
          const o = P.get(p.substitui);
          if (!o) add({ ...base, k: 'orig:' + p.id, sev: 'atencao', regra: 'orig', titulo: 'Proposta refeita sem a original', expl: `Esta proposta foi refeita a partir da ${p.substituiNumero ? 'nº ' + esc(p.substituiNumero) : 'versão anterior'}, que não existe mais na base. O histórico de versões fica incompleto e a exclusão de versões não acha a original.`, campos: [...extra, ['Original', `<code>${esc(p.substitui)}</code> (não encontrada)`]], acoes: ['abrirProp', 'tirarSubstitui'] });
          else if (o.status !== 'substituida' && ativa(p)) add({ ...base, k: 'dupla:' + p.id, sev: 'atencao', regra: 'dupla', titulo: 'Duas versões ativas da mesma proposta', expl: `Esta proposta substituiu a nº ${esc(o.numero || '?')}, mas a anterior não ficou marcada como substituída. As duas aparecem no quadro, no Painel e nos Contratos, e podem ser contadas em dobro.`, campos: [...extra, ['Versão anterior', `nº ${esc(o.numero || '?')} · ${esc(cliP(o))}`]], acoes: ['abrirProp', 'marcarSubst'], alvo: o.id });
        }
        if (p.leadId && leads.length && !L.has(p.leadId)) add({ ...base, k: 'plead:' + p.id, sev: 'atencao', regra: 'plead', titulo: 'Lead do CRM não existe mais', expl: 'A proposta aponta para um lead que foi apagado. O atalho "Lead no CRM" e o histórico do cliente no CRM não funcionam para ela.', campos: [...extra, ['Lead', `<code>${esc(p.leadId)}</code> (não encontrado)`]], acoes: ['abrirProp', 'tirarLead'] });
        if (!p.cliente && !p.fantasia && !dig(p.cnpj)) add({ ...base, k: 'cli:' + p.id, sev: 'atencao', regra: 'cli', titulo: `${p.ctAceitoEm ? 'Contrato' : 'Proposta'} sem cliente`, expl: 'Não tem nome nem CNPJ do cliente. Não dá para achar pela busca, gerar contrato certo ou ligar ao CRM.', campos: extra, acoes: ['abrirProp'] });
      } else if (p.substituidaPor && !P.has(p.substituidaPor)) {
        add({ ...base, k: 'subst:' + p.id, sev: 'grave', regra: 'subst', titulo: 'Proposta sumiu: substituída por uma que não existe', expl: 'Esta versão está marcada como substituída, mas a versão nova foi apagada. Por isso a proposta não aparece em nenhum quadro, Painel ou Contratos. Voltar ao quadro reativa esta versão.', campos: [campoDono(p.owner, p.vendedor, contaDe(U, p.owner)), ...extra, ['Substituída por', `<code>${esc(p.substituidaPor)}</code> (não encontrada)`]], acoes: ['reativar'] });
      }
    });

    // Leads do CRM
    leads.forEach(l => {
      const c = contaDe(U, l.owner);
      if (!c || (c === 'bloqueada' && /perd|ganh|fech|client/.test(norm(l.etapa)))) return;
      const [sev, t, ex] = CONTA[c];
      add({ cat: 'lead', col: 'crm', id: l.id, tipo: 'Lead', nome: l.empresa || l.fantasia || (l.cnpj ? fmtCnpj(l.cnpj) : '(sem nome)'), dono: l.owner, donoNome: nomeU(l.owner, l.vendedor), busca: [l.empresa, l.cnpj, l.cidade, l.vendedor, nomeU(l.owner)].join(' '), k: 'ldono:' + l.id, sev, regra: 'dono', conta: c, titulo: 'Lead ' + t, expl: ex + ((l.demos || []).some(d => d && !/realiz|cancel/.test(norm(d.status))) ? ' Tem demonstração agendada.' : ''), campos: [campoDono(l.owner, l.vendedor, c), ['Etapa', esc(l.etapa || '—')], ['Cidade', esc(l.cidade || '—')], ['Criado em', esc(fmtD(l.criado) || '—')]], acoes: c === 'vazio' ? ['abrirLead', 'atribuir'] : ['transferir', 'abrirLead'] });
    });

    // TASK
    const porProp = new Map();
    tasks.forEach(t => {
      if (t.removido) return;
      const base = { cat: 'task', col: 'tasks', id: t.id, tipo: 'Card do TASK', nome: t.apelido || t.razao || (t.central && t.central.nome) || t.cliente || '(sem nome)', busca: [t.apelido, t.razao, t.cnpj, t.cidade, t.central && t.central.nome].join(' '), t };
      const extra = [['Cliente', esc(base.nome) + (t.cnpj ? ` <small>${esc(fmtCnpj(t.cnpj))}</small>` : '')], ['Status', esc(t.finalizado || t.status === 'fin' ? 'Finalizado' : t.suspenso ? 'Suspenso' : 'Em andamento')]];
      const pid = t.propostaId;
      if (pid) {
        (porProp.get(pid) || porProp.set(pid, []).get(pid)).push(t);
        const p = P.get(pid);
        if (!p) add({ ...base, k: 'tprop:' + t.id, sev: 'atencao', regra: 'tprop', titulo: 'Card do TASK sem a proposta', expl: 'O card foi aberto a partir de uma proposta que não existe mais. Dados da proposta (itens, valores, contrato, Pré TASK) não aparecem no card e ele não entra nos Contratos.', campos: [...extra, ['Proposta', `<code>${esc(pid)}</code> (não encontrada)`]], acoes: ['abrirTask'] });
        else if (p.status === 'substituida') add({ ...base, k: 'tvers:' + t.id, sev: 'atencao', regra: 'tvers', titulo: 'Card do TASK ligado a uma versão antiga', expl: `O card aponta para a proposta nº ${esc(p.numero || '?')}, que já foi substituída por outra versão. O que mudou na versão nova não chega ao card.`, campos: [...extra, ['Proposta', `nº ${esc(p.numero || '?')} (substituída)`]], acoes: ['abrirTask'] });
      }
      if (t.propostaVinc && !P.has(t.propostaVinc)) add({ ...base, k: 'tvinc:' + t.id, sev: 'atencao', regra: 'tvinc', titulo: 'Card vinculado a uma proposta apagada', expl: 'O vínculo com a proposta ficou apontando para um registro que não existe mais. O atalho para a proposta no card não funciona.', campos: [...extra, ['Proposta vinculada', `<code>${esc(t.propostaVinc)}</code> (não encontrada)`]], acoes: ['abrirTask', 'tirarVinc'] });
      if (t.leadId && leads.length && !L.has(t.leadId)) add({ ...base, k: 'tlead:' + t.id, sev: 'atencao', regra: 'tlead', titulo: 'Card do TASK com lead apagado', expl: 'O card aponta para um lead do CRM que não existe mais.', campos: [...extra, ['Lead', `<code>${esc(t.leadId)}</code> (não encontrado)`]], acoes: ['abrirTask', 'tirarLead'] });
      const resps = [['Responsável pelo cadastro', t.respCadastro], ['Responsável pelo start', t.respStart], ...(Array.isArray(t.startVends) ? t.startVends : t.startVend ? [t.startVend] : []).map(v => ['Vendedor do start', v])];
      const ruins = resps.filter(([, r]) => r && r.uid && ['inexistente', 'excluida', 'desativada'].includes(contaDe(U, r.uid)) && !(t.finalizado || t.status === 'fin'));
      if (ruins.length) add({ ...base, k: 'tresp:' + t.id, sev: 'atencao', regra: 'tresp', dono: ruins[0][1].uid, donoNome: nomeU(ruins[0][1].uid, ruins[0][1].nome), conta: contaDe(U, ruins[0][1].uid), titulo: 'Card do TASK com responsável sem acesso', expl: 'Uma das pessoas responsáveis pelo card não tem mais conta ativa. Pendências e avisos do card vão para quem não vai ver.', campos: [...extra, ...ruins.map(([q, r]) => { const c = contaDe(U, r.uid); return [q, `${esc(nomeU(r.uid, r.nome))} <span class="incconta ${c}">conta ${nomeConta[c]}</span>`]; })], acoes: ['transferir', 'abrirTask'] });
      const c = t.central;
      if (c && c.tipo && c.tipo !== 'simples' && !(c.filiais || []).length) add({ ...base, k: 'tcen:' + t.id, sev: 'atencao', regra: 'tcen', titulo: 'Central sem filiais', expl: `O card é de uma Central${c.nome ? ' (' + esc(c.nome) + ')' : ''}, mas nenhuma filial foi cadastrada. Módulos, PDVs e o start por filial ficam sem base.`, campos: extra, acoes: ['abrirTask'] });
    });
    porProp.forEach((ts, pid) => {
      if (ts.length < 2) return;
      const p = P.get(pid), t = ts[0];
      add({ cat: 'task', col: 'tasks', id: t.id, tipo: 'Card do TASK', nome: t.apelido || t.razao || (p && p.cliente) || '(sem nome)', busca: [t.apelido, t.razao, p && p.numero, p && p.cliente].join(' '), k: 'tdup:' + pid, sev: 'atencao', regra: 'tdup', titulo: `${ts.length} cards do TASK para a mesma proposta`, expl: 'A mesma proposta tem mais de um card aberto no TASK. Cada setor pode estar trabalhando num card diferente.', campos: [['Proposta', p ? `nº ${esc(p.numero || '?')} · ${esc(p.cliente || '')}` : `<code>${esc(pid)}</code>`], ...ts.map((x, i) => [`Card ${i + 1}`, `${esc(x.apelido || x.razao || x.id)} <small>${esc(fmtD(x.criado))}</small>`])], acoes: ['abrirTask'], t });
    });

    // Usuários e revendas
    const conta = new Map(); const somar = (uid, k) => { if (!uid) return; const c = conta.get(uid) || { prop: 0, lead: 0 }; c[k]++; conta.set(uid, c); };
    props.filter(p => ativa(p) && !encerrada(p)).forEach(p => somar(p.owner, 'prop')); leads.forEach(l => somar(l.owner, 'lead'));
    const qtd = uid => { const c = conta.get(uid) || { prop: 0, lead: 0 }; return [c.prop && `${c.prop} proposta(s)`, c.lead && `${c.lead} lead(s)`].filter(Boolean).join(' e '); };
    Object.entries(U).forEach(([uid, u]) => {
      if (!u || u.excluido || u.desativado || u.pendente) return;
      const q = qtd(uid);
      const base = { cat: 'user', col: 'usuarios', id: uid, tipo: 'Usuário', nome: u.nome || u.email || uid, busca: [u.nome, u.email].join(' '), dono: uid, donoNome: u.nome || u.email };
      if (u.revenda && !R[u.revenda]) add({ ...base, k: 'urev:' + uid, sev: 'grave', regra: 'urev', titulo: 'Revenda do usuário não existe', expl: `O cadastro aponta para uma revenda que foi apagada. O gerente não vê ${q ? 'os registros dele (' + q + ')' : 'os registros dele'}, e os filtros de Estado não valem para ele.`, campos: [['Usuário', esc(base.nome)], ['Revenda', `<code>${esc(u.revenda)}</code> (não encontrada)`], ['Registros em aberto', esc(q || 'nenhum')]], acoes: ['usuarios'] });
      else if (!u.revenda && !ehAdm(u) && q && papeisDe(u).some(x => x === 'vendedor' || x === 'gerente')) add({ ...base, k: 'usem:' + uid, sev: 'atencao', regra: 'usem', titulo: 'Vendedor sem revenda: o gerente não vê', expl: `Este vendedor não está em nenhuma revenda. Os registros dele (${q}) só aparecem para ele e para o ADM: nenhum gerente acompanha.`, campos: [['Usuário', esc(base.nome)], ['Perfil', esc(papeisDe(u).join(', '))], ['Registros em aberto', esc(q)]], acoes: ['usuarios'] });
    });
    Object.entries(R).forEach(([rid, r]) => {
      const gs = Array.isArray(r.gerentes) ? r.gerentes.filter(Boolean) : r.gerente ? [r.gerente] : [];
      gs.forEach(g => {
        const c = contaDe(U, g);
        if (!['inexistente', 'excluida', 'desativada'].includes(c)) return;
        add({ cat: 'user', col: 'revendas', id: rid, tipo: 'Revenda', nome: r.nome || rid, busca: [r.nome, nomeU(g)].join(' '), dono: g, donoNome: nomeU(g), conta: c, k: 'rger:' + rid + ':' + g, sev: c === 'desativada' ? 'atencao' : 'grave', regra: 'rger', gerente: g, titulo: 'Gerente da revenda sem conta ativa', expl: `A revenda tem como gerente uma conta ${nomeConta[c]}. Se for o único gerente, ninguém acompanha a equipe.${gs.length === 1 ? ' É o único gerente desta revenda.' : ''}`, campos: [['Revenda', esc(r.nome || rid)], ['Gerente', `${esc(nomeU(g))} <span class="incconta ${c}">conta ${nomeConta[c]}</span>`], ['Gerentes da revenda', String(gs.length)]], acoes: ['tirarGerente', 'revendas'] });
      });
    });
    const ord = { grave: 0, atencao: 1 };
    return out.sort((a, b) => ord[a.sev] - ord[b.sev] || CATS.findIndex(c => c[0] === a.cat) - CATS.findIndex(c => c[0] === b.cat) || String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  }

  /* ---------- Leitura ---------- */
  async function carregar() {
    if (!F || !db || !admin || carregando) return;
    carregando = true; msg('Verificando a base… (propostas, leads, TASK, usuários e revendas)'); desenhar();
    try {
      const get = c => F.getDocs(F.collection(db, c)).then(s => s.docs.map(d => ({ id: d.id, ...d.data() })));
      const [us, rs, ps, cs, ts] = await Promise.all([get('usuarios'), get('revendas').catch(() => []), get('propostas'), get('crm').catch(() => []), get('tasks').catch(() => [])]);
      base = { usuarios: Object.fromEntries(us.map(u => [u.id, u])), revendas: Object.fromEntries(rs.map(r => [r.id, r])), props: ps, leads: cs.filter(l => l.tipo === 'lead'), tasks: ts };
      itens = analisar(base); carregado = true; quando = new Date(); msg('');
    } catch (e) {
      console.warn('[Shotgun] inconsistências', e);
      msg('Não foi possível verificar a base (' + (e.code || e.message || 'erro') + ').', true);
    } finally { carregando = false; desenhar(); }
  }

  /* ---------- Tela ---------- */
  const visiveis = () => itens.filter(i => filtro.ignoradas ? ignorar.has(i.k) : !ignorar.has(i.k));
  const daBusca = i => !filtro.busca || norm([i.titulo, i.tipo, i.nome, i.donoNome, i.busca].join(' ')).includes(filtro.busca);
  function desenhar() {
    const vis = visiveis().filter(daBusca), lista = vis.filter(i => !filtro.cat || i.cat === filtro.cat);
    const ativos = itens.filter(i => !ignorar.has(i.k)), graves = ativos.filter(i => i.sev === 'grave');
    const donos = new Set(ativos.filter(i => i.regra === 'dono' && i.conta !== 'vazio').map(i => i.dono));
    const bv = $('incVerificar'); if (bv) { bv.disabled = carregando; bv.textContent = carregando ? 'Processando…' : carregado ? 'Processar de novo' : 'Processar verificação'; }
    const b = $('incBadge'); if (b) { b.hidden = !graves.length; b.textContent = graves.length; }
    $('incResumo').innerHTML = !carregado ? '' : [
      ['erro2', 'Graves', graves.length, graves.length ? 'registros que somem ou ficam sem dono' : 'nenhum problema grave'],
      ['erro', 'Atenção', ativos.length - graves.length, ativos.length - graves.length ? 'vínculos quebrados e cadastros incompletos' : 'nada a conferir'],
      ['', 'Contas a transferir', donos.size, donos.size ? 'donos excluídos, apagados ou desativados' : 'nenhuma'],
      ['', 'Verificado', quando ? quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—', `${(base && base.props.length) || 0} propostas · ${(base && base.leads.length) || 0} leads · ${(base && base.tasks.length) || 0} cards`]
    ].map(([c, t, n, s]) => `<div class="logkpi ${c}"><small>${t}</small><b>${n}</b><span>${s}</span></div>`).join('');
    const cont = c => vis.filter(i => !c || i.cat === c).length;
    $('incChips').innerHTML = !carregado ? '' : CATS.map(([c, n]) => `<button type="button" class="logchip${filtro.cat === c ? ' on' : ''}" data-c="${c}" aria-pressed="${filtro.cat === c}">${n} <span>${cont(c)}</span></button>`).join('');
    $('incIgnTxt').textContent = `Mostrar ignorados (${itens.filter(i => ignorar.has(i.k)).length})`;
    $('incCount').textContent = carregado ? `${lista.length} item(ns)` : '';
    $('incLista').innerHTML = carregando && !carregado ? '' : !carregado ? '<p class="hint logvazio">A verificação não roda sozinha. Toque em Processar verificação quando quiser conferir a base.</p>' : lista.length ? lista.map(i => `
      <button type="button" class="logrow incrow${i.k === selK ? ' on' : ''}" data-k="${esc(i.k)}">
        <span class="logtipo"><i class="logpill inc-${i.sev}">${SEV[i.sev]}</i></span>
        <span class="logtxt"><b>${esc(i.titulo)}</b><small>${esc(i.tipo)} · ${esc(i.nome)}</small></span>
        <span class="logquem">${i.donoNome ? `<b>${esc(i.donoNome)}</b>${i.conta && nomeConta[i.conta] ? `<small class="incconta ${i.conta}">conta ${nomeConta[i.conta]}</small>` : ''}` : ''}</span>
      </button>`).join('') : `<p class="hint logvazio">${filtro.ignoradas ? 'Nenhum item ignorado.' : itens.length ? 'Nada com esses filtros.' : 'Nenhuma inconsistência encontrada. A base está em ordem.'}</p>`;
    detalhe(lista.find(i => i.k === selK) || null);
  }

  const ROT = {
    abrirProp: 'Abrir proposta', abrirLead: 'Abrir lead', abrirTask: 'Abrir card do TASK', transferir: 'Transferir registros',
    atribuir: 'Atribuir a um vendedor', tirarSubstitui: 'Remover vínculo com a original', marcarSubst: 'Marcar a anterior como substituída',
    tirarLead: 'Remover vínculo com o lead', tirarVinc: 'Remover vínculo', reativar: 'Voltar ao quadro', usuarios: 'Abrir Usuários',
    revendas: 'Abrir Revendas', tirarGerente: 'Tirar dos gerentes'
  };
  const GRAVA = new Set(['tirarSubstitui', 'marcarSubst', 'tirarLead', 'tirarVinc', 'reativar', 'tirarGerente']);
  let confirmar = '';
  function detalhe(i) {
    const box = $('incDet');
    if (!i) { box.innerHTML = `<p class="hint">${carregado ? 'Toque num item para ver o que está errado e como corrigir.' : 'A verificação lê a base inteira uma vez (propostas, leads, cards do TASK, usuários e revendas) e aponta registros que ficaram sem dono ou ligados a algo que não existe mais.'}</p>`; return; }
    const ativos = base && base.usuarios ? Object.entries(base.usuarios).filter(([, u]) => u && u.ativo && !u.excluido && !u.desativado && papeisDe(u).some(x => x === 'vendedor' || x === 'adm' || x === 'gerente')).sort((a, b) => String(a[1].nome).localeCompare(String(b[1].nome), 'pt-BR')) : [];
    const btn = (a, prim) => GRAVA.has(a) && confirmar === a ? `<button type="button" class="incperigo" data-a="${a}" data-ok="1">Confirmar: ${esc(ROT[a].toLowerCase())}</button>` : `<button type="button" class="${prim ? 'primary' : ''}" data-a="${a}">${esc(ROT[a])}</button>`;
    const sel = i.acoes.includes('atribuir') ? `<label class="incatrib">Atribuir a<select id="incAtrib"><option value="">Escolha…</option>${ativos.map(([uid, u]) => `<option value="${esc(uid)}">${esc(u.nome || u.email)}</option>`).join('')}</select></label>` : '';
    box.innerHTML = `<div class="logdethead"><i class="logpill inc-${i.sev}">${SEV[i.sev]}</i> <small class="hint">${esc(i.tipo)}</small></div>
      <h3>${esc(i.titulo)}</h3><p class="logpista">${i.expl}</p>
      <dl>${i.campos.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>
      ${sel}<div class="incacoes">${i.acoes.map((a, n) => btn(a, n === 0)).join('')}</div>
      <div class="incrodape"><button type="button" class="lnk" data-a="ignorar">${ignorar.has(i.k) ? 'Voltar a mostrar' : 'Ignorar (já sei, não é problema)'}</button></div>`;
  }

  /* ---------- Correções ---------- */
  const tirarDaLista = k => { itens = itens.filter(i => i.k !== k); selK = ''; };
  async function acao(a, ok) {
    const i = itens.find(x => x.k === selK); if (!i) return;
    if (a === 'ignorar') { ignorar.has(i.k) ? ignorar.delete(i.k) : ignorar.add(i.k); salvarIgnorar(); selK = ''; desenhar(); return; }
    if (a === 'abrirProp') { window.dispatchEvent(new CustomEvent('shotgun-abrir-proposta', { detail: { id: i.id } })); return; }
    if (a === 'abrirLead') { $('tabCrm')?.click(); setTimeout(() => window.crmAbrirLead && window.crmAbrirLead(i.id), 60); return; }
    if (a === 'abrirTask') { if (window.TK_abrirCard) window.TK_abrirCard(i.id); else $('tabTask')?.click(); return; }
    if (a === 'usuarios') { $('tabUsers')?.click(); return; }
    if (a === 'revendas') { $('tabRev')?.click(); return; }
    if (a === 'transferir') {
      let abriu = false;
      try { abriu = window.sgTransferirRegistros ? await window.sgTransferirRegistros({ deUid: i.dono }) : false; } catch (e) {}
      if (!abriu) { $('tabUsers')?.click(); msg(`Em Usuários, use Transferir registros na conta de ${i.donoNome}.`); }
      return;
    }
    if (demo) { msg('Prévia: nada foi gravado.'); return; }
    if (GRAVA.has(a) && !ok) { confirmar = a; detalhe(i); return; }
    confirmar = '';
    try {
      const del = F.deleteField(), up = (col, id, d) => F.updateDoc(F.doc(db, col, id), d);
      if (a === 'atribuir') {
        const uid = $('incAtrib').value; if (!uid) { msg('Escolha para quem atribuir.', true); return; }
        const u = base.usuarios[uid];
        await up(i.col, i.id, { owner: uid, vendedor: u.nome || u.email || '' });
        msg(`${i.tipo} atribuído a ${u.nome || u.email}.`);
      } else if (a === 'tirarSubstitui') { await up('propostas', i.id, { substitui: del, substituiNumero: del }); msg('Vínculo com a original removido.'); }
      else if (a === 'marcarSubst') { await up('propostas', i.alvo, { status: 'substituida', substituidaPor: i.id, substituidaEm: F.serverTimestamp() }); msg('A versão anterior foi marcada como substituída.'); }
      else if (a === 'tirarLead') { await up(i.col, i.id, { leadId: del }); msg('Vínculo com o lead removido.'); }
      else if (a === 'tirarVinc') { await up('tasks', i.id, { propostaVinc: del }); msg('Vínculo removido.'); }
      else if (a === 'reativar') { const p = i.p; await up('propostas', i.id, { status: p.ctAceitoEm || p.aprovadoEm ? 'aprovada' : 'enviada', substituidaPor: del, substituidaEm: del }); msg(`${i.tipo} voltou ao quadro.`); }
      else if (a === 'tirarGerente') {
        const r = base.revendas[i.id], gs = (Array.isArray(r.gerentes) ? r.gerentes : r.gerente ? [r.gerente] : []).filter(g => g && g !== i.gerente);
        await up('revendas', i.id, { gerentes: gs, gerente: gs[0] || '', atualizado: F.serverTimestamp() }); msg(`${i.donoNome} saiu dos gerentes de ${i.nome}.`);
      }
      tirarDaLista(i.k); desenhar();
    } catch (e) { msg('Não foi possível corrigir (' + (e.code || e.message || 'erro') + ').', true); }
  }

  /* ---------- Abas da tela de Log ---------- */
  function aba(qual) {
    $('logAbas').querySelectorAll('[data-aba]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.aba === qual)));
    $('logPainelEventos').hidden = qual !== 'eventos'; $('logPainelInc').hidden = qual !== 'inc';
    if ($('logPainelVer')) $('logPainelVer').hidden = qual !== 'ver';
    if ($('logPainelOn')) $('logPainelOn').hidden = qual !== 'online';
    if ($('logPainelMail')) $('logPainelMail').hidden = qual !== 'mail';
    window.dispatchEvent(new CustomEvent('sg-log-aba', { detail: qual })); // Manutenção do app: cada aba carrega só quando aparece
  }
  $('logAbas').addEventListener('click', e => { const b = e.target.closest('[data-aba]'); if (b) aba(b.dataset.aba); });
  $('incVerificar').addEventListener('click', () => demo ? desenhar() : carregar());
  $('incBusca').addEventListener('input', e => { filtro.busca = norm(e.target.value); desenhar(); });
  $('incIgn').addEventListener('change', e => { filtro.ignoradas = e.target.checked; selK = ''; desenhar(); });
  $('incChips').addEventListener('click', e => { const b = e.target.closest('button[data-c]'); if (!b) return; filtro.cat = b.dataset.c; desenhar(); });
  $('incLista').addEventListener('click', e => { const r = e.target.closest('[data-k]'); if (!r) return; selK = r.dataset.k; confirmar = ''; msg(''); desenhar(); if (matchMedia('(max-width: 980px)').matches) $('incDet').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('incDet').addEventListener('click', e => { const b = e.target.closest('button[data-a]'); if (b) acao(b.dataset.a, b.dataset.ok === '1'); });
  $('incBaixar').addEventListener('click', async () => {
    const lista = visiveis().filter(daBusca).filter(i => !filtro.cat || i.cat === filtro.cat);
    if (!lista.length) { msg('Nada para baixar.'); return; }
    try {
      const P = window.Planilha || await new Promise((ok, err) => { const sc = document.createElement('script'); sc.src = 'lib/planilha.js'; sc.onload = () => ok(window.Planilha); sc.onerror = err; document.head.appendChild(sc); });
      const txt = h => String(h || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
      const blob = P.gerar([{ nome: 'Inconsistências', filtro: true, colunas: [['Gravidade', 10], ['Problema', 44], ['Registro', 22], ['Cliente / nome', 34], ['Dono', 24], ['O que causa', 80], ['Coleção', 12], ['ID', 24]].map(([titulo, largura]) => ({ titulo, largura })),
        linhas: lista.map(i => [SEV[i.sev], i.titulo, i.tipo, i.nome, i.donoNome || '', txt(i.expl), i.col, i.id]) }]);
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `inconsistencias-shotgun-${new Date().toISOString().slice(0, 10)}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) { msg('Não foi possível gerar a planilha.', true); }
  });

  window.addEventListener('argo-perfil', e => { ({ F, db, admin } = e.detail); carregado = false; itens = []; base = null; demo = false; desenhar(); });
  window.addEventListener('argo-sair', () => { F = db = null; admin = false; carregado = false; itens = []; base = null; selK = ''; desenhar(); });

  window.sgIncAnalisar = analisar;
  window.sgIncDemo = o => { demo = true; base = { usuarios: o.usuarios || {}, revendas: o.revendas || {}, props: o.props || [], leads: o.leads || [], tasks: o.tasks || [] }; itens = analisar(base); carregado = true; quando = o.quando || new Date(); if (o.sel !== undefined) selK = o.sel; aba('inc'); desenhar(); };
  desenhar();
})();
