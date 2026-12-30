// Módulo TASK: checklist de implantação. Roda para usuários TASK e administradores.
// Dados: tasks/{id} (cadastros com checklists) e taskTemplates/{id} (modelos de checklist).
let F, db, perfil, admin = false, leitura = false, podeCriar = false, podeCad = false, unsubT = null, unsubM = null, unsubP = null, unsubMod = null, tasksOk = false, aprovadas = null;
// Módulos do TASK (Implantação, TEF/PIX…): configurados em Parâmetros Módulos TASK
let MODS = window.MODULOS_PADRAO ? JSON.parse(JSON.stringify(window.MODULOS_PADRAO)) : { secoes: [] };
let tasks = [], removidas = new Set(), templates = [], resps = [], aba = 'and', minhas = false, painelOn = false, setorVer = null, modsOk = false;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dig = v => String(v || '').replace(/\D/g, '');
const hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const fmtD = iso => { if (!iso) return ''; const [y, m, d] = String(iso).split('-'); return `${d}/${m}/${y}`; };
const fmtTs = ts => ts && ts.toDate ? ts.toDate().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
const fmtCnpj = v => { const d = dig(v); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : (v || ''); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// 1.13.6: status automático. Ninguém escolhe mais: sai do andamento dos setores (statusAuto, em Módulos).
// Card finalizado na mão antes da 1.13.6 (sem a marca stAuto) continua Finalizado até alguém mudar um processo dele.
const legadoFin = t => !t.stAuto && (t.status === 'fin' || (!STATUS[t.status] && !!t.finalizado));
// 1.13.7: Suspenso (ADM, com motivo): congela o TASK até alguém retomar. Fica fora de Minhas tarefas
// 1.12.08.005: Finalizado pelo ADM (menu ... do card): tasks/{id}.finManual = { por, uid, em }. Vale por cima do automático
// até o ADM reabrir. Só o ADM grava esse campo (firestore.rules).
const finMan = t => !!(t.finManual && t.finManual.em);
const statusCalc = t => t.suspenso ? 'sus' : finMan(t) ? 'fin' : statusAuto(t);
const statusDe = t => t.suspenso ? 'sus' : finMan(t) || legadoFin(t) ? 'fin' : statusAuto(t);
const STATUS = { and: 'Em andamento', fut: 'Aguardando início', fin: 'Finalizado', sus: 'Suspenso' };
const parado = t => ['fin', 'sus'].includes(statusDe(t));
const progresso = t => { const it = (t.checklists || []).flatMap(c => c.itens || []); return { feitos: it.filter(i => i.ok).length, total: it.length }; };
// Estados de atuação (os da revenda da pessoa, Administração → Revendas): quem é vendedor e não é administrador vê só os cards de clientes
// dos seus Estados. Administrador e equipe só TASK (sem perfil de vendedor) continuam vendo todos.
// A UF do cliente vem do card, da cidade ("Cuiabá - MT"), das filiais da Central e da proposta vinculada.
const UFS_BR = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));
let meusUfs = null; // null = vê todos
const ufCidade = c => { const m = String(c || '').trim().match(/[-\/,]\s*([A-Za-z]{2})$/); return m ? m[1].toUpperCase() : ''; };
function ufsDe(t) {
  const out = new Set(), add = u => { u = String(u || '').trim().toUpperCase(); if (UFS_BR.has(u)) out.add(u); };
  add(t.uf); add(ufCidade(t.cidade));
  ((t.central && t.central.filiais) || []).forEach(f => { add(f.uf); add(f.info && f.info.uf); add(ufCidade(f.cidade)); });
  const p = propostaDe(t); if (p) { add(p.uf); add(ufCidade(p.cidade)); }
  return [...out];
}
const visivel = t => !meusUfs || ufsDe(t).some(u => meusUfs.includes(u));
// Despesas (despesas.js): cards que a pessoa enxerga, para vincular uma despesa a um TASK
window.sgTkLista = () => tasks.filter(visivel);
// Buscar CNPJ (tela Hoje, busca-cnpj.js): cards do TASK com o CNPJ do posto ou de uma filial da Central.
// Quem não lê o TASK (vendedor) não tem tasksOk: o grupo nem aparece.
(window.sgCnpjFontes = window.sgCnpjFontes || {}).task = casa => {
  if (!tasksOk) return null;
  return vistos().filter(t => casa(t.cnpj) || ((t.central && t.central.filiais) || []).some(f => f && casa(f.cnpj))).map(t => {
    const st = statusDe(t), fil = !casa(t.cnpj) && ((t.central && t.central.filiais) || []).find(f => f && casa(f.cnpj));
    return { grupo: 'task', nome: t.razao || t.apelido, cidade: t.cidade, titulo: nomeCard(t).nome, pill: { t: STATUS[st] || st, k: st === 'fin' ? 'ok' : st === 'sus' ? 'erro' : st === 'and' ? 'acc' : 'warn' },
      sub: [fil ? 'filial ' + (fil.cod || fil.nome || fmtCnpj(fil.cnpj)) + ' da Central' : t.central ? 'Central' : 'Posto', t.cidade, t.dataBase ? 'Data da Base ' + t.dataBase.split('-').reverse().join('/') : ''].filter(Boolean).join(' · '),
      quando: Date.parse((t.dataBase || '') + 'T12:00') || 0, botao: 'Abrir no TASK', abrir: () => window.TK_mostrarCnpj(dig(t.cnpj).length >= 3 ? dig(t.cnpj) : t.apelido || t.razao || '') };
  });
};
// Abre o TASK em Todos com a busca preenchida (CNPJ do card ou, sem CNPJ, o nome)
window.TK_mostrarCnpj = busca => { const tab = $('tabTask'); if (tab) tab.click(); minhas = false; painelOn = false; setorF = ''; setorSit = ''; aba = 'todos'; if ($('tkBusca')) $('tkBusca').value = busca || ''; desenhar(); };
const vistos = () => tasks.filter(visivel);
const msg = t => { const el = $('tkMsg'); el.textContent = t || ''; el.hidden = !t; };

window.addEventListener('argo-perfil', e => { ({ F, db, perfil, admin } = e.detail); leitura = false; iniciar(); });
// 1.12.21.004: gerente de revenda sem perfil TASK vê os cards dos clientes da revenda dele, só leitura (auth.js manda este evento).
// Lê só tasks com revenda == a dele (campo mantido pelo ADM/TASK em completarRevenda) e as propostas da equipe; não roda nada automático.
window.addEventListener('tk-leitura', e => { ({ F, db, perfil } = e.detail); admin = false; leitura = true; iniciar(); });
window.addEventListener('argo-sair', () => { clearTimeout(religT); clearTimeout(religP); clearTimeout(religMod); clearTimeout(modsEspera); if (unsubT) unsubT(); if (unsubM) unsubM(); if (unsubP) unsubP(); if (unsubMod) unsubMod(); if (unsubCfg4) unsubCfg4(); unsubT = unsubM = unsubP = unsubMod = unsubCfg4 = null; CFG4 = null; aprovadas = null; tasksOk = false; tasks = []; templates = []; revDe = {}; revNomes = null; revUfs = {}; });

// Ouvintes do quadro: se o banco recusar (ex.: cota diária de leituras esgotada), o Firestore encerra o ouvinte
// para sempre e o automático parava sem aviso até recarregar a página. Agora ele tenta de novo sozinho.
let religT = null, religP = null, tasksErro = false;
function ouvirTasks() {
  if (unsubT) unsubT(); clearTimeout(religT);
  unsubT = F.onSnapshot(leitura ? F.query(F.collection(db, 'tasks'), F.where('revenda', '==', perfil.revenda || '-')) : F.collection(db, 'tasks'), qs => {
    const todos = qs.docs.map(d => ({ id: d.id, ...d.data() }));
    // Cards removidos pelo ADM ficam só como marca (removido: true), para o automático não recriar
    removidas = new Set(todos.filter(t => t.removido).flatMap(t => [t.id, t.propostaId]).filter(Boolean));
    tasks = todos.filter(t => !t.removido);
    if (window.modulosHerdar) tasks.forEach(t => window.modulosHerdar(t, MODS)); // andamento lançado no módulo PIX da v271 volta para o TEF / PIX
    if (tasksErro) { tasksErro = false; msg(''); }
    tasksOk = true; desenhar(); if (!leitura) { sincronizar(); completarDatas(); acertarStatus(); lembrarPreparacao(); completarRevenda(); acertarModal(); } window.dispatchEvent(new Event('tk-tasks'));
  }, e => { tasksErro = true; msg('Não foi possível carregar os cadastros (' + (e.code || 'erro') + '). Tentando de novo em 1 minuto…'); console.warn('TASK: cards', e); unsubT = null; if (perfil) religT = setTimeout(() => { if (perfil && !unsubT) ouvirTasks(); }, 60000); });
}
// 26.12.05.009: processos dos módulos (Parâmetros Módulos TASK, config/modulos). Antes o ouvinte não tinha tratamento de erro:
// se o Firestore recusasse uma vez (cota de leituras esgotada, conexão caída), ele morria calado e o TASK seguia com os
// módulos PADRÃO do código (os 6 processos de fábrica do Pré Start) até recarregar a página, como se o cadastro tivesse sumido.
// Agora: guarda no aparelho a última versão publicada que chegou, usa essa cópia enquanto o servidor não responde,
// ignora a leitura do cache local que vem sem os módulos e tenta de novo sozinho, como os outros ouvintes.
const MODS_LS = 'sg-modulos-publicados';
// 26.12.05.012: além dos módulos padrão, o TASK podia ficar preso numa cópia VELHA dos módulos guardada no cache do
// Firestore do aparelho (de uma publicação antiga) quando o servidor não respondia, sem aviso nenhum. Agora:
// - o ouvinte pede includeMetadataChanges, para saber quando a cópia foi confirmada pelo servidor;
// - enquanto não estiver confirmada, em 6 s faz uma leitura direta no servidor, e repete a cada 1 minuto;
// - se o servidor não responder, a tela de Módulos mostra um aviso vermelho dizendo de quando é a versão na tela e o erro.
let religMod = null, modsErro = false, modsFonte = 'padrao', modsEspera = null, modsVer = '', modsFalha = ''; // fonte: padrao | fabrica | aparelho | servidor
const modsPadrao = () => JSON.parse(JSON.stringify(window.MODULOS_PADRAO || { secoes: [] }));
const modsDoAparelho = () => { try { const j = localStorage.getItem(MODS_LS); return j ? { obj: JSON.parse(j), em: localStorage.getItem(MODS_LS + '-em') || '' } : null; } catch (e) { return null; } };
const guardarMods = (j, em) => { try { localStorage.setItem(MODS_LS, j); localStorage.setItem(MODS_LS + '-em', em || ''); } catch (e) {} };
function conferirMods(ms) {
  clearTimeout(modsEspera);
  modsEspera = setTimeout(async () => {
    if (modsFonte === 'servidor' || !perfil) return;
    try {
      const d = await (F.getDocFromServer || F.getDoc)(F.doc(db, 'config', 'modulos'));
      if (modsFonte === 'servidor') return;
      const j = d && d.exists && d.exists() && d.data().json;
      modsFalha = '';
      if (j) { guardarMods(j, d.data().em); aplicarMods(JSON.parse(j), 'servidor', d.data().em || ''); return; }
      if (d && d.exists && !d.exists()) { aplicarMods(modsPadrao(), 'servidor', ''); return; }
    } catch (e) { console.warn('TASK: leitura direta dos módulos', e); modsFalha = (e && e.code) || 'sem resposta'; }
    if (modsFonte === 'padrao') aplicarMods(modsPadrao(), 'fabrica', ''); else redesenharMods();
    conferirMods(60000);
  }, ms == null ? 6000 : ms);
}
const fmtVer = em => { const d = em ? new Date(em) : null; return d && !isNaN(d) ? d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''; };
const avisoFabrica = () => {
  if (modsFonte === 'servidor' || (modsFonte !== 'fabrica' && !modsFalha)) return '';
  const qual = modsFonte === 'fabrica' ? 'os processos de fábrica (não são os cadastrados)' : 'uma cópia guardada neste aparelho' + (modsVer ? ', publicada em ' + fmtVer(modsVer) : '') + ', que pode estar desatualizada';
  return `<p class="tkatr" role="alert" style="grid-column:1/-1;margin:0">Atenção: o servidor não respondeu à leitura dos processos publicados em Parâmetros Módulos TASK${modsFalha ? ' (' + esc(modsFalha) + ')' : ''}. Mostrando ${qual}. Tentando de novo a cada minuto; recarregue o app ou verifique a internet.</p>`;
};
const redesenharMods = () => { desenhar(); if ($('tkDlg').open && $('tkDlg').dataset.modo === 'mods' && $('tkMods')) formMods($('tkMods').dataset.id, $('tkMods').dataset.mid); };
function aplicarMods(obj, fonte, em) {
  MODS = obj; modsFonte = fonte; modsVer = em || '';
  if (fonte === 'servidor') { clearTimeout(modsEspera); modsFalha = ''; } else if (perfil) conferirMods(modsFalha ? 60000 : 6000);
  try { if (window.modulosCompletar) window.modulosCompletar(MODS); if (window.modulosHerdar) tasks.forEach(t => window.modulosHerdar(t, MODS)); } catch (e) { console.warn('TASK: completar módulos', e); }
  window.TK_MODS = MODS;
  // O status automático só grava com os módulos confirmados pelo servidor (nunca com os padrão nem com a cópia do aparelho)
  modsOk = fonte === 'servidor'; acertarStatus(); if (tasksOk) window.dispatchEvent(new Event('tk-tasks'));
  window.dispatchEvent(new Event('tk-modulos')); redesenharMods();
}
let modsAssin = '';
function ouvirMods() {
  if (unsubMod) unsubMod(); clearTimeout(religMod);
  if (modsFonte === 'padrao') { const loc = modsDoAparelho(); if (loc) aplicarMods(loc.obj, 'aparelho', loc.em); else conferirMods(6000); }
  unsubMod = F.onSnapshot(F.doc(db, 'config', 'modulos'), { includeMetadataChanges: true }, d => {
    const j = d && d.exists && d.exists() && d.data().json, cache = !!(d && d.metadata && d.metadata.fromCache), em = j ? d.data().em || '' : '';
    if (!j && cache) return; // o cache local veio sem os módulos: a leitura direta (conferirMods) resolve
    const fonte = cache ? 'aparelho' : 'servidor', assin = fonte + '|' + em + '|' + (j ? j.length : 0);
    if (assin === modsAssin && modsFonte === fonte) return; // só mudou metadado sem efeito
    let obj; try { obj = j ? JSON.parse(j) : modsPadrao(); } catch (e) { console.warn('TASK: módulos ilegíveis', e); return; }
    // cópia do cache mais velha que a guardada no aparelho: fica com a guardada
    let ver = em; if (cache) { const loc = modsDoAparelho(); if (loc && loc.em && em && loc.em > em) { obj = loc.obj; ver = loc.em; } }
    if (j && !cache) guardarMods(j, em);
    if (modsErro) { modsErro = false; msg(''); }
    modsAssin = assin; aplicarMods(obj, fonte, ver);
  }, e => {
    console.warn('TASK: módulos', e); unsubMod = null; modsErro = true; modsFalha = (e && e.code) || 'erro';
    if (modsFonte === 'padrao') { const loc = modsDoAparelho(); if (loc) aplicarMods(loc.obj, 'aparelho', loc.em); else aplicarMods(modsPadrao(), 'fabrica', ''); } else redesenharMods();
    msg('Não foi possível carregar os processos dos módulos (' + modsFalha + ').' + (modsFonte === 'fabrica' ? ' Mostrando os processos de fábrica até a conexão voltar.' : ' Mostrando a última versão salva neste aparelho.') + ' Tentando de novo em 1 minuto…');
    if (perfil) religMod = setTimeout(() => { if (perfil && !unsubMod) ouvirMods(); }, 60000);
  });
}
// Formulário publicado do Pré TASK (Parâmetros Pré TASK): diz quais campos vão para cada módulo (coluna Setores no TASK)
let CFG4 = null, unsubCfg4 = null;
function ouvirCfg4() {
  if (unsubCfg4) unsubCfg4();
  unsubCfg4 = F.onSnapshot(F.doc(db, 'config', 'etapa4'), d => {
    // 1.12.15.001: "não existe" vindo só do cache do aparelho não troca o formulário publicado pelo padrão (espera o servidor)
    if (d && d.metadata && d.metadata.fromCache && !(d.exists() && d.data().json)) return;
    try { const j = d && d.exists && d.exists() && d.data().json; CFG4 = (window.pretaskCompletar || (x => x))(j ? JSON.parse(j) : JSON.parse(JSON.stringify(window.ETAPA4_PADRAO || { secoes: [] }))); }
    catch (e) { console.warn('TASK: formulário do Pré TASK', e); return; }
    redesenharMods();
  }, e => { console.warn('TASK: formulário do Pré TASK', e); unsubCfg4 = null; });
}
function ouvirAprovadas() {
  if (unsubP) unsubP(); clearTimeout(religP);
  if (leitura) { ouvirAprovadasEquipe(); return; }
  unsubP = F.onSnapshot(F.query(F.collection(db, 'propostas'), F.where('status', '==', 'aprovada')), qs => {
    aprovadas = qs.docs.map(d => ({ id: d.id, ...d.data() })); sincronizar(); desenhar(); lembrarPreparacao(); completarRevenda(); acertarModal();
  }, e => { console.warn('TASK: propostas aprovadas', e); unsubP = null; if (perfil) religP = setTimeout(() => { if (perfil && !unsubP) ouvirAprovadas(); }, 60000); });
}
// Gerente (leitura): propostas aprovadas da equipe, pelos donos (as regras deixam o gerente ler as da equipe)
async function ouvirAprovadasEquipe() {
  try {
    const us = await F.getDocs(F.query(F.collection(db, 'usuarios'), F.where('revenda', '==', perfil.revenda || '-')));
    const uids = us.docs.map(d => d.id), partes = {}, subs = [];
    if (!uids.length) { aprovadas = []; desenhar(); return; }
    for (let i = 0; i < uids.length; i += 30) {
      const k = i;
      subs.push(F.onSnapshot(F.query(F.collection(db, 'propostas'), F.where('owner', 'in', uids.slice(i, i + 30))), qs => {
        partes[k] = qs.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => p.status === 'aprovada'); aprovadas = Object.values(partes).flat(); desenhar();
      }, e => console.warn('TASK leitura: propostas', e)));
    }
    unsubP = () => subs.forEach(f => f());
  } catch (e) { console.warn('TASK leitura: equipe', e); aprovadas = []; desenhar(); }
}
// Revenda do card (tasks/{id}.revenda) = a do vendedor dono da proposta. É o que deixa o gerente ler os cards da revenda.
// Quem grava: ADM (não a Diretoria) e TASK, quando a revenda falta ou mudou. Card sem proposta (cadastro direto) fica sem.
const acertandoRev = new Set();
function completarRevenda() {
  if (leitura || !tasksOk || !aprovadas || !podeCriar || document.body.classList.contains('is-dir') || !Object.keys(revDe).length) return;
  tasks.forEach(t => {
    const u = vendUid(t); if (!u || !(u in revDe) || acertandoRev.has(t.id)) return;
    const r = revDe[u] || ''; if ((t.revenda || '') === r && 'revenda' in t) return;
    acertandoRev.add(t.id);
    F.updateDoc(F.doc(db, 'tasks', t.id), { revenda: r }).catch(e => console.warn('TASK: revenda do card', t.id, e)).finally(() => setTimeout(() => acertandoRev.delete(t.id), 60000));
  });
}
function iniciar() {
  linkPublicado(); // link de anexo/contrato/card vindo da mensagem do Publicar
  const papeis = Array.isArray(perfil.papeis) && perfil.papeis.length ? perfil.papeis : [perfil.papel || 'vendedor'];
  meusUfs = admin || leitura || !papeis.includes('vendedor') ? null : (Array.isArray(perfil.estados) ? perfil.estados : []).map(u => String(u).toUpperCase());
  // podeCriar: quem mexe no TASK (perfis Administrador e TASK); vale também para o que roda sozinho (card automático, revenda, lembretes)
  podeCriar = !leitura && (!!admin || perfil.papel === 'adm' || perfil.papel === 'task' || papeis.includes('adm') || papeis.includes('task'));
  // 1.12.29.020 (pedido do Diego): Importar das propostas e + Novo cadastro só para o ADM e a Equipe interna Argo (mesma regra em firestore.rules)
  podeCad = podeCriar && podeAjustarPosto();
  ['tkNovo', 'tkImportar'].forEach(id => { const b = $(id); if (b) b.hidden = !podeCad; });
  if (unsubT) unsubT();
  if (unsubM) unsubM();
  if (unsubP) unsubP();
  tasksOk = false; aprovadas = null; modsOk = false;
  inicioAdm();
  ouvirTasks(); ouvirAprovadas();
  if (!leitura && window.sgTeamViewer) window.sgTeamViewer.ouvirTodos(F, db); // número de fotos em cada card
  if (unsubMod) unsubMod();
  ouvirMods(); ouvirCfg4();
  unsubM = F.onSnapshot(F.collection(db, 'taskTemplates'), qs => {
    templates = qs.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
    if ($('tkDlg').open && $('tkDlg').dataset.modo === 'templates') desenharTemplates();
  }, () => {});
  F.getDocs(leitura ? F.query(F.collection(db, 'usuarios'), F.where('revenda', '==', perfil.revenda || '-')) : F.collection(db, 'usuarios')).then(qs => {
    todosU = qs.docs.map(d => ({ uid: d.id, nome: d.data().nome || d.data().email || '' }));
    revDe = Object.fromEntries(qs.docs.map(d => [d.id, d.data().revenda || ''])); completarRevenda();
    if (admin) F.getDocs(F.collection(db, 'revendas')).then(rs => { revNomes = Object.fromEntries(rs.docs.map(d => [d.id, d.data().nome || 'Sem nome'])); revUfs = Object.fromEntries(rs.docs.map(d => [d.id, Array.isArray(d.data().estados) ? d.data().estados : []])); desenhar(); }).catch(() => {});
    // 26.12.05: vendedores com os Estados de atuação da revenda, para escolher quem acompanha o start
    // 1.12.08.014: o Administrador também entra e aparece em qualquer Estado (o ADM não é limitado por Estado)
    // 1.12.08.015: os Estados do vendedor vêm da revenda dele (revendas/{id}.estados), como no resto do app; sem revenda, nenhum.
    // Se a leitura das revendas falhar, usa ao menos a revenda de quem está logado.
    const ehAdmU = u => u.papel === 'adm' || (u.papeis || []).includes('adm'), estRev = window.sgEstadosDaRevenda || (r => (r && Array.isArray(r.estados) ? r.estados : []).map(x => String(x).toUpperCase()));
    const us = qs.docs.map(d => ({ uid: d.id, ...d.data() })).filter(u => u.ativo !== false && !u.excluido && (u.papel === 'vendedor' || (u.papeis || []).includes('vendedor') || ehAdmU(u)));
    F.getDocs(F.collection(db, 'revendas')).then(rs => Object.fromEntries(rs.docs.map(d => [d.id, estRev(d.data())])))
      .catch(() => { const r = window.argoFb && window.argoFb.revenda; return r && r.id ? { [r.id]: estRev(r) } : {}; })
      .then(ufsRev => {
        vendsU = us.map(u => ({ uid: u.uid, nome: u.nome || u.email || '', todos: ehAdmU(u), ufs: (u.revenda && ufsRev[u.revenda]) || [] })).sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
        desenhar();
      });
    resps = qs.docs.map(d => ({ uid: d.id, ...d.data() })).filter(u => u.ativo && !u.excluido && (u.papel === 'task' || u.papel === 'adm' || (u.papeis || []).some(x => x === 'task' || x === 'adm')))
      .map(u => ({ uid: u.uid, nome: u.nome || u.email })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    desenhar();
  }).catch(() => { resps = [{ uid: perfil.uid, nome: perfil.nome || perfil.email }]; desenhar(); });
}

/* ---------- Lista ---------- */
function filtrados(ignorarAba) {
  const b = $('tkBusca').value.trim().toLowerCase(), bd = dig(b), rc = $('tkRespCad').value, rs = $('tkRespStart').value, uf = $('tkUf').value, rv = $('tkRev').value;
  const sf = setorFiltro();
  return vistos().filter(t => (!sf || (k => k && (!setorSit || setorSit === k))(sitSetor(t, sf)))
    && (ignorarAba || aba === 'todos' || (aba === 'prep' ? !parado(t) && !pronto(t) : aba === 'atr' ? setoresAtrasados(t).length > 0 : statusDe(t) === aba))
    && (!rc || t.respCadastro?.uid === rc) && (!rs || t.respStart?.uid === rs)
    && (!uf || (uf === '-' ? !ufsDe(t).length : ufsDe(t).includes(uf))) && (!rv || (rv === '-' ? !revendaDe(t) : revendaDe(t) === rv))
    && (!b || [t.apelido, t.razao, t.cidade].join(' ').toLowerCase().includes(b) || (bd.length >= 3 && dig(t.cnpj).includes(bd))));
}
// 1.12.08: filtros de Estado (UF do cliente) e Revenda (a do vendedor dono da proposta). Os nomes das revendas só o ADM lê;
// sem eles o filtro de Revenda fica escondido.
let revDe = {}, revNomes = null, revUfs = {};
const revendaDe = t => revDe[vendUid(t)] || '';
// ufs (opcional): Estados de cada chave, para a lista com bandeira + UF (sel-bandeiras.js); semIco: data-ico da opção "sem"
function opcoesContadas(sel, atual, chaves, nome, semTxt, ufs, semIco) {
  const n = new Map(); let sem = 0; vistos().forEach(t => { const ks = chaves(t); if (!ks.length) sem++; ks.forEach(k => n.set(k, (n.get(k) || 0) + 1)); });
  if (atual && atual !== '-' && !n.has(atual)) n.set(atual, 0);
  const o = (v, l) => `<option value="${esc(v)}"${v === atual ? ' selected' : ''}${ufs && v && v !== '-' ? ` data-ufs="${esc((ufs(v) || []).join(','))}"` : ''}${semIco && v === '-' ? ` data-ico="${semIco}"` : ''}>${esc(l)}</option>`;
  $(sel).innerHTML = o('', `Todos (${vistos().length})`) + [...n].map(([k, c]) => [k, nome(k), c]).sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')).map(([k, l, c]) => o(k, `${l} (${c})`)).join('') + (sem ? o('-', `${semTxt} (${sem})`) : '');
}
function opcoesResp(sel, atual) {
  const lista = [...resps]; vistos().forEach(t => [t.respCadastro, t.respStart].forEach(r => { if (r?.uid && !lista.some(x => x.uid === r.uid)) lista.push(r); }));
  return lista.map(r => `<option value="${esc(r.uid)}"${r.uid === atual ? ' selected' : ''}>${esc(r.nome)}</option>`).join('');
}
/* 1.12.09: Pendências do setor (1.12.10.008: + Implantação, que não tem pergunta no Pré TASK: sai quando conclui). Para a equipe de TEF / PIX, Homologação de Boletos, Integração e Conciliação ver o que está
   em aberto no seu setor: cards com o setor contratado (não marcado Não se aplica) e ainda não concluído. Só lê os cards. */
const SETORES_F = [['impl', /implanta/i], ['tef', /tef|pix/i], ['boletos', /boleto/i], ['integ', /integra/i], ['conc', /concilia/i]];
const ICO_SETOR = {
  impl: '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>',
  tef: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  boletos: '<path d="M3 5v14M7 5v14M11 5v14M14 5v14M18 5v14M21 5v14"/>',
  integ: '<path d="M12 22v-5M9 8V2M15 8V2M18 8v5a6 6 0 0 1-12 0V8z"/>',
  conc: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>'
};
const icoSetor = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO_SETOR[k] || ''}</svg>`;
const SIT_SETOR = { pe: 'Com pendência', at: 'Atrasado', an: 'Em andamento', li: 'A iniciar', ag: 'Aguardando liberação' };
const SIT_ORD = { at: 0, pe: 1, an: 2, li: 3, ag: 4 };
let setorF = null, setorSit = ''; // setorF: null = ainda não escolhido (abre no setor da pessoa), '' = todos
window.addEventListener('argo-sair', () => { setorF = null; setorSit = ''; });
// Módulos principais que entram no filtro (pelo id de fábrica ou pelo nome, se o ADM renomeou/recriou)
function setoresF() {
  const top = topos(), out = [];
  SETORES_F.forEach(([id, re]) => { const m = top.find(x => x.id === id) || top.find(x => re.test(String(x.titulo || '')) && !out.some(o => o.m === x)); if (m && !out.some(o => o.m === m)) out.push({ k: id, m }); });
  return out;
}
const setorFiltro = () => { if (!setorF) return null; const x = setoresF().find(o => o.m.id === setorF); return x ? x.m : null; };
// 1.12.10.003: setor contratado pela resposta Sim / Não do Pré TASK (ficha do card). Não em todas as respostas (uma por filial na
// Central) = não contratado. Sim em alguma, ou sem resposta (Pré TASK incompleto, card antigo sem a pergunta) = continua na lista.
const PERG_SETOR = { tef: /^vai\s+ter\s+tef/i, boletos: /boleto/i, integ: /^vai\s+ter\s+integra/i, conc: /^vai\s+ter\s+concilia/i };
function contratadoPre(t, m) {
  const k = (setoresF().find(o => o.m === m) || {}).k, re = PERG_SETOR[k], l = (t.ficha && t.ficha.l) || null;
  if (!re || !l) return true;
  const vals = Object.entries(l).filter(([rot, v]) => /^(Sim|Não)$/.test(String(v).trim()) && /\?\s*$/.test(rot) && re.test(rot.replace(/^[^?]{1,16}? - (?=\S)/, '').trim())).map(([, v]) => String(v).trim());
  return !vals.length || vals.includes('Sim');
}
// Situação do setor no card. null = fora do filtro (card finalizado/suspenso, setor Não se aplica ou Não no Pré TASK, sem processos ou concluído)
function sitSetor(t, m) {
  if (parado(t) || naDe(t, m.id) || !contratadoPre(t, m) || !contaMod(t, filhosDe(m)).tot || setorConcluido(t, m)) return null;
  if (atrasoSetor(t, m)) return 'at';
  const e = estadoMod(t, m).k; return SIT_SETOR[e] ? e : null;
}
function faixaSetor() {
  const box = $('tkSetorF'); if (!box) return; const L = setoresF();
  box.hidden = !L.length; if (!L.length) { setorF = ''; return; }
  if (setorF === null && perfil && ehAdmTask()) setorF = '';
  if (setorF === null && perfil) { const meu = L.find(o => meusSetores().includes(o.m.id)); setorF = meu ? meu.m.id : ''; if (setorF) aba = 'todos'; }
  if (setorF && !setorFiltro()) { setorF = ''; setorSit = ''; }
  const base = vistos();
  $('tkSetorCh').innerHTML = `<button type="button" data-setorf="" aria-pressed="${!setorF}">Todos os setores</button>` + L.map(({ k, m }) => {
    const sit = base.map(t => sitSetor(t, m)).filter(Boolean), at = sit.filter(x => x === 'at').length;
    return `<button type="button" data-setorf="${esc(m.id)}" aria-pressed="${setorF === m.id}" title="${esc('Clientes com ' + m.titulo + ' contratado e ainda não concluído')}">${icoSetor(k)}${esc(m.titulo)}${meusSetores().includes(m.id) ? ' <span class="tksetor-meu">meu</span>' : ''}<i>${sit.length}</i>${at ? `<i class="atr" title="${at} atrasado${at > 1 ? 's' : ''}">${at} atr.</i>` : ''}</button>`;
  }).join('');
  const m = setorFiltro(), sub = $('tkSetorSub'); sub.hidden = !m; if (!m) { sub.innerHTML = ''; return; }
  const sit = base.map(t => sitSetor(t, m)).filter(Boolean), n = k => sit.filter(x => x === k).length;
  if (setorSit && !n(setorSit)) setorSit = '';
  sub.innerHTML = `<small><b>${sit.length} cliente${sit.length === 1 ? '' : 's'}</b> com ${esc(m.titulo)} contratado e em aberto${sit.length ? ':' : '.'}</small>` + (sit.length ? `<button type="button" data-setorsit="" aria-pressed="${!setorSit}">Todos <b>${sit.length}</b></button>` + Object.keys(SIT_SETOR).map(k => n(k) ? `<button type="button" data-setorsit="${k}" aria-pressed="${setorSit === k}"><span class="d ${k}" aria-hidden="true"></span>${SIT_SETOR[k]} <b>${n(k)}</b></button>` : '').join('') : '');
}
// Quadro do setor no topo do card, quando o filtro está ligado
function blocoSetor(t, m) {
  const k = sitSetor(t, m); if (!k) return '';
  const c = contaMod(t, filhosDe(m)), feito = c.f + c.ne, pct = c.tot ? Math.round(feito * 100 / c.tot) : 0, ico = (setoresF().find(o => o.m === m) || {}).k;
  let det = '';
  if (k === 'at') { const hj = hoje(); let ac = null; filhosDe(m).forEach(mm => (mm.processos || []).forEach(p => { const s = procDe(t, mm.id, p.id); if (s && ['fi', 'ne'].includes(s.st)) return; const pz = prazoDe(t, p); if (pz && pz < hj && (!ac || pz < ac.pz)) ac = { p, pz }; })); if (ac) det = `Prazo era <b>${esc(fmtDC(ac.pz))}</b>: "${esc(ac.p.t)}"`; }
  const pd = pendAbertas(t, filhosDe(m))[0];
  if (!det && pd) det = `Pendência com ${esc(pd.com || 'equipe')}: ${esc(pd.txt || '')}`;
  if (!det && k === 'ag') det = `<small>${esc(liberacao(t, m).txt)}</small>`;
  if (!det && k === 'li') det = '<small>Liberado. Nenhum processo iniciado ainda.</small>';
  if (!det) { const q = quemCuida(t, m); if (q) det = `<small>Com ${esc(q.nome)}</small>`; }
  const ed = podeEditar(t, m);
  return `<div class="tkc-setor k-${k}"><div class="tkc-setor-1">${icoSetor(ico)}<b>${esc(m.titulo)}</b><span class="tag ${k}">${k === 'ag' ? 'Aguardando' : SIT_SETOR[k]}</span><em>${feito}/${c.tot} proc.</em></div>
    <div class="bar"><i style="width:${pct}%"></i></div>${det ? `<p>${det}</p>` : ''}
    <button type="button"${ed ? ' class="primary"' : ''} data-tk="mods" data-mid="${esc(m.id)}">${ed ? 'Abrir' : 'Ver'} ${esc(m.titulo)}</button></div>`;
}
// Minhas tarefas: processos ainda não finalizados dos módulos do meu setor, em todos os cards que não estão finalizados
function minhasTarefas() {
  const top = (MODS.secoes || []).filter(m => !m.pai), meus = meusSetores().filter(id => top.some(m => m.id === id));
  if (setorVer === null) setorVer = meus.length === 1 ? meus[0] : meus.length ? 'meus' : '';
  const alvo = setorVer === 'meus' ? meus : setorVer ? [setorVer] : top.map(m => m.id);
  const mods = (MODS.secoes || []).filter(m => alvo.includes(topDe(m).id)), hj = hoje(), b = $('tkBusca').value.trim().toLowerCase(), bd = dig(b), itens = [];
  vistos().filter(t => !parado(t) && (!b || [t.apelido, t.razao, t.cidade].join(' ').toLowerCase().includes(b) || (bd.length >= 3 && dig(t.cnpj).includes(bd)))).forEach(t => mods.forEach(m => (m.processos || []).forEach(p => {
    if (naDe(t, topDe(m).id)) return; // setor Não se aplica neste cliente
    const s = procDe(t, m.id, p.id), st = s ? s.st : 'ni'; if (st === 'fi') return;
    itens.push({ t, m, p, st, s, pz: prazoDe(t, p) });
  })));
  itens.sort((a, b) => (a.pz || '9999') .localeCompare(b.pz || '9999') || String(a.t.apelido || a.t.razao || '').localeCompare(String(b.t.apelido || b.t.razao || ''), 'pt-BR'));
  const opt = (v, l) => `<option value="${esc(v)}"${setorVer === v ? ' selected' : ''}>${esc(l)}</option>`;
  const sel = `<label>Setor<select id="tkSetor">${meus.length > 1 ? opt('meus', 'Meus setores') : ''}${opt('', 'Todos os setores')}${top.map(m => opt(m.id, m.titulo)).join('')}</select></label>`;
  const nAtr = itens.filter(x => x.pz && x.pz < hj).length;
  return `<div class="mtwrap"><div class="mttopo">${sel}<span class="hint">${itens.length} processo${itens.length === 1 ? '' : 's'} pendente${itens.length === 1 ? '' : 's'}${nAtr ? ` · <b style="color:var(--danger)">${nAtr} atrasado${nAtr === 1 ? '' : 's'}</b>` : ''}</span></div>
    ${(() => {
      // Fila do setor: separada em grupos, na ordem em que a equipe deve olhar
      const it = x => { const atr = x.pz && x.pz < hj; return `<button type="button" class="mtit${atr ? ' atr' : ''}${x.st === 'pa' || x.st === 'ne' ? ' pa' : x.st === 'in' ? ' an' : ''}" data-mtid="${esc(x.t.id)}" data-mtmod="${esc(x.m.id)}"><span class="t">${esc(x.p.t)}</span><span class="st">${esc(PST[x.st] || '')}</span><span class="s">${esc(x.t.apelido || x.t.razao || '')} · ${esc(x.m.titulo)}${window.topicoDe && window.topicoDe(x.m, x.p) ? ' › ' + esc(window.topicoDe(x.m, x.p)) : ''}${x.pd ? ' · pendência com ' + esc(x.pd.com || 'equipe') + ': ' + esc(x.pd.txt) : x.st === 'pa' && x.s.motivo ? ' · ' + esc(x.s.motivo) : ''}</span><span class="pz">${x.pz ? (atr ? 'atrasado · ' : 'prazo ') + fmtD(x.pz) : 'sem prazo'}</span></button>`; };
      itens.forEach(x => { x.lib = liberacao(x.t, x.m).ok; x.pd = pendsDe(x.t, x.m.id).find(q => q.st !== 're' && (q.pid === x.p.id || !q.pid)) || null; });
      const G = [['Com pendência', x => x.lib && (x.st === 'pa' || x.st === 'ne' || x.pd)], ['Atrasados', x => x.lib && x.pz && x.pz < hj], ['Em andamento', x => x.lib && (x.st === 'an' || x.st === 'in')], ['Liberados, a iniciar', x => x.lib && x.st === 'ni'], ['Aguardando liberação', x => !x.lib]];
      const usados = new Set();
      const html = G.map(([nome, f]) => { const ls = itens.filter(x => !usados.has(x) && f(x)); ls.forEach(x => usados.add(x)); return ls.length ? `<div class="mtgrupo${nome === 'Aguardando liberação' ? ' ag' : ''}"><h4>${nome}<i>${ls.length}</i></h4><div class="mtlista">${ls.map(it).join('')}</div></div>` : ''; }).join('');
      return html || '<p class="hint">Nenhum processo pendente para este setor.</p>';
    })()}</div>`;
}
/* 1.13.11: Painel da implantação. Tudo calculado na tela a partir dos cards (respeita os Estados de atuação), sem gravar nada.
   Tempo do setor: do primeiro processo mexido até o último Finalizado/Não se aplica, nos setores concluídos.
   Tempo do TASK: da criação do card até a finalização, nos finalizados dos últimos 90 dias. */
const msTs = v => v && v.seconds ? v.seconds * 1000 : typeof v === 'number' ? v : 0;
function tempoSetor(t, top) {
  if (!setorConcluido(t, top)) return null; let ini = Infinity, fim = 0;
  filhosDe(top).forEach(m => (m.processos || []).forEach(p => { const s = procDe(t, m.id, p.id); if (!s || !s.st || s.st === 'ni') return; ini = Math.min(ini, s.desde || s.em || Infinity); if (['fi', 'ne'].includes(s.st)) fim = Math.max(fim, s.em || 0); }));
  return ini < Infinity && fim >= ini ? (fim - ini) / 864e5 : null;
}
const mediaDias = L => L.length ? L.reduce((a, b) => a + b, 0) / L.length : null;
const txtDias = d => d == null ? '—' : d < 1 ? 'menos de 1 dia' : Math.round(d) + (Math.round(d) === 1 ? ' dia' : ' dias');
function painelHtml() {
  const L = vistos(), agora = Date.now(), abertos = L.filter(t => !parado(t));
  const k = { prep: abertos.filter(t => !pronto(t)).length, fut: abertos.filter(t => pronto(t) && statusDe(t) === 'fut').length, and: abertos.filter(t => statusDe(t) === 'and').length, atr: L.filter(t => setoresAtrasados(t).length).length, sus: L.filter(t => statusDe(t) === 'sus').length, fin30: L.filter(t => statusDe(t) === 'fin' && agora - msTs(t.finalizadoEm) < 30 * 864e5).length };
  const durs = L.filter(t => statusDe(t) === 'fin' && msTs(t.finalizadoEm) && msTs(t.criado) && agora - msTs(t.finalizadoEm) < 90 * 864e5).map(t => (msTs(t.finalizadoEm) - msTs(t.criado)) / 864e5);
  const linhas = topos().map(m => {
    const ems = abertos.filter(t => pronto(t)), est = ems.map(t => estadoMod(t, m).k);
    return { m, and: est.filter(x => x === 'an' || x === 'pe').length, li: est.filter(x => x === 'li').length, ag: est.filter(x => x === 'ag').length, atr: ems.filter(t => atrasoSetor(t, m)).length, med: mediaDias(L.map(t => tempoSetor(t, m)).filter(x => x != null)) };
  });
  const segura = linhas.filter(x => x.and + x.li + x.atr).sort((a, b) => (b.atr * 3 + b.and * 2 + b.li) - (a.atr * 3 + a.and * 2 + a.li))[0];
  const tile = (n, rot, cls, abaK) => `<button type="button" class="pnkpi${cls ? ' ' + cls : ''}"${abaK ? ` data-pnaba="${abaK}"` : ''}><b>${n}</b><span>${rot}</span></button>`;
  return `<div class="pnwrap">
    <div class="pnkpis">${tile(k.prep, 'Em preparação', 'prep', 'prep')}${tile(k.fut, 'Aguardando início', '', 'fut')}${tile(k.and, 'Em andamento', 'and', 'and')}${tile(k.atr, 'Com setor atrasado', 'atr', 'atr')}${tile(k.sus, 'Suspensos', '', 'sus')}${tile(k.fin30, 'Finalizados em 30 dias', 'fin', 'fin')}</div>
    <p class="pnfrase">${segura ? `Quem mais segura os clientes agora: <b>${esc(segura.m.titulo)}</b> (${segura.and + segura.li} em aberto${segura.atr ? `, ${segura.atr} atrasado${segura.atr > 1 ? 's' : ''}` : ''}).` : 'Nenhum setor com clientes em aberto.'} Tempo médio de implantação (finalizados em 90 dias): <b>${esc(txtDias(mediaDias(durs)))}</b>${durs.length ? ` em ${durs.length} cliente${durs.length > 1 ? 's' : ''}` : ''}.</p>
    <div class="pntab"><table><thead><tr><th>Setor</th><th>Em andamento</th><th>A iniciar</th><th>Atrasados</th><th>Aguardando liberação</th><th>Tempo médio</th></tr></thead><tbody>
      ${linhas.map(x => `<tr${segura && x.m === segura.m ? ' class="pnseg"' : ''}><td>${esc(x.m.titulo)}</td><td>${x.and}</td><td>${x.li}</td><td${x.atr ? ' class="pnatr"' : ''}>${x.atr}</td><td>${x.ag}</td><td>${esc(txtDias(x.med))}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="hint">Conta os cards que você vê no TASK. Tempo médio do setor: do primeiro processo iniciado ao último finalizado, nos clientes em que ele concluiu.</p></div>`;
}
function desenhar() {
  if (!$('tkGrid')) return;
  const so = minhas || painelOn;
  $('tkMinhas').setAttribute('aria-pressed', String(minhas)); if ($('tkPainel')) $('tkPainel').setAttribute('aria-pressed', String(painelOn)); $('tkAbas').hidden = so; document.querySelector('.tkfiltros').hidden = so; if ($('tkSetorF')) $('tkSetorF').hidden = so;
  avisoUfs();
  if (minhas) { $('tkGrid').innerHTML = minhasTarefas(); return; }
  if (painelOn) { $('tkGrid').innerHTML = painelHtml(); return; }
  const rcV = $('tkRespCad').value, rsV = $('tkRespStart').value, base = vistos().length;
  $('tkRespCad').innerHTML = `<option value="">Todos (${base})</option>` + opcoesResp(null, rcV);
  $('tkRespStart').innerHTML = `<option value="">Todos (${base})</option>` + opcoesResp(null, rsV);
  opcoesContadas('tkUf', $('tkUf').value, ufsDe, k => k, 'Sem Estado');
  $('tkRevLbl').hidden = !revNomes; if (!revNomes) $('tkRev').value = '';
  else { opcoesContadas('tkRev', $('tkRev').value, t => { const r = revendaDe(t); return r ? [r] : []; }, k => revNomes[k] || 'Revenda excluída', 'Sem revenda', k => revUfs[k], 'sem'); if (window.sgSelBandeiras) window.sgSelBandeiras($('tkRev')); }
  faixaSetor();
  const sem = filtrados(true);
  const n = { todos: sem.length, prep: 0, and: 0, fut: 0, fin: 0, sus: 0, atr: 0 }; sem.forEach(t => { n[statusDe(t)]++; if (!parado(t) && !pronto(t)) n.prep++; if (setoresAtrasados(t).length) n.atr++; });
  document.querySelectorAll('#tkAbas [data-aba]').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.aba === aba)); b.querySelector('i').textContent = n[b.dataset.aba]; });
  const sfm = setorFiltro();
  const vis = filtrados().sort((a, b) => (sfm ? SIT_ORD[sitSetor(a, sfm)] - SIT_ORD[sitSetor(b, sfm)] : 0) || (statusDe(a) === 'fin' && statusDe(b) === 'fin' ? (b.finalizadoEm?.seconds || 0) - (a.finalizadoEm?.seconds || 0) : String(a.start || '9').localeCompare(String(b.start || '9'))));
  $('tkGrid').innerHTML = vis.length ? vis.map(cartao).join('') : `<p class="hint">${base && sfm ? 'Nenhum cliente em aberto em ' + esc(sfm.titulo) + ' com esse filtro.' : base ? 'Nenhum cadastro com esse filtro.' : meusUfs ? (meusUfs.length ? 'Nenhum cadastro de cliente nos seus Estados de atuação.' : 'Nenhum Estado de atuação na sua revenda.') : podeCad ? 'Nenhum cadastro ainda. Use "Novo cadastro" ou "Importar das propostas".' : 'Nenhum cadastro ainda.'}</p>`;
}
// Linha acima dos cards dizendo que a lista está limitada aos Estados de atuação
function avisoUfs() {
  const el = $('tkUfs'); if (!el) return;
  el.hidden = !meusUfs;
  if (meusUfs) el.innerHTML = meusUfs.length ? `Mostrando só clientes dos Estados de atuação da sua revenda: <b>${esc(meusUfs.slice().sort().join(', '))}</b>.` : 'Nenhum Estado de atuação na sua revenda. Peça ao administrador para vincular você a uma revenda e marcar os Estados dela em Administração → Revendas.';
}
// Etapas da venda: proposta vinculada pelo id ou, nos cadastros manuais, pelo CNPJ
function propostaDe(t) {
  const ps = aprovadas || [];
  return ps.find(p => p.id === (t.propostaId || t.propostaVinc || t.id)) || (dig(t.cnpj).length === 14 ? ps.filter(p => !p.legado && dig(p.cnpj) === dig(t.cnpj)).sort((a, b) => (b.aprovadoEm?.seconds || 0) - (a.aprovadoEm?.seconds || 0))[0] : null);
}
const apvDe = p => window.sgAprovei ? window.sgAprovei.de(p) : null; // contrato assinado na Aprovei (aprovei.js)
const temCt = p => window.sgAprovei ? window.sgAprovei.temContrato(p) : !!(p && p.ctEm); // há contrato para mostrar
function etapas(t) {
  const p = propostaDe(t);
  // 1.13.11: depois do Pré TASK completo, as etapas da venda viram uma linha só (o card destaca a implantação)
  if (p && pronto(t) && p.ctAceitoEm) { const dd = p.ctAceitoEm.toDate ? p.ctAceitoEm.toDate().toLocaleDateString('pt-BR') : ''; return `<div class="tkvenda"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M20 6 9 17l-5-5"/></svg><span>Venda concluída${dd ? ` <small>contrato aceito em ${esc(dd)}</small>` : ''}</span><button type="button" class="tkver" data-tk="pdf" data-pid="${esc(p.id)}">Ver proposta</button></div>`; }
  if (direto(t) && !p) return `<div class="tketapas"><span class="tke none">Cadastro direto no TASK: proposta e contrato não se aplicam</span></div>`;
  if (!p) return `<div class="tketapas"><span class="tke none">${t.propostaId ? 'Proposta ainda não aprovada' : 'Sem proposta vinculada'}</span></div>`;
  const e = (n, nome, ok, quando, pend) => `<span class="tke ${ok ? 'ok' : pend ? 'pend' : 'none'}" title="${esc(nome + (quando ? ' em ' + quando : ''))}"><b>${ok ? '✓' : n}</b>${esc(nome)}${ok && quando ? `<small>${esc(quando)}</small>` : pend ? `<small>${esc(pend)}</small>` : ''}</span>`;
  const d = ts => ts && ts.toDate ? ts.toDate().toLocaleDateString('pt-BR') : '';
  return `<div class="tketapas">${e(1, 'Proposta', true, d(p.aprovadoEm)).replace('</span>', `<button type="button" class="tkver" data-tk="pdf" data-pid="${esc(p.id)}">Ver proposta</button></span>`)}${p.e2Em ? e(2, 'Pré-Contrato', true, d(p.e2Em)).replace('</span>', `<button type="button" class="tkver" data-tk="e2" data-pid="${esc(p.id)}">Ver dados</button></span>`) : e(2, 'Pré-Contrato', false, '', 'aguardando')}${(() => { const h = e(3, 'Contrato', !!p.ctAceitoEm, d(p.ctAceitoEm), p.ctAceitoEm ? '' : p.ctEm ? 'aguardando aceite' : p.e2Em ? 'a gerar' : ''); return temCt(p) ? h.replace('</span>', `<button type="button" class="tkver" data-tk="ct" data-pid="${esc(p.id)}">Ver contrato</button></span>`) : h; })()}${p.e4Em ? e(4, 'Pré TASK', true, d(p.e4Em)).replace('</span>', `<button type="button" class="tkver" data-tk="e4" data-pid="${esc(p.id)}">Ver dados</button></span>`) : e(4, 'Pré TASK', false, '', p.ctAceitoEm ? 'aguardando vendedor' : '')}</div>`;
}
// Pré TASK completo (salvar final com todos os obrigatórios): o botão do card passa de "Pré TASK" para "DADOS".
// preOk é gravado pelo Pré TASK; cards antigos usam o passo 4 da proposta (e4Em só é marcado no salvar final).
const preCompleto = t => t.preOk !== undefined ? !!t.preOk : !!(propostaDe(t) || {}).e4Em;
// Cadastro direto no TASK (sem proposta). Cards manuais antigos também contam como diretos
const direto = t => t.origem === 'direto' || (!t.propostaId && !t.auto);
// TASK pronto: Pré TASK completo. Card manual antigo, sem a marca preOk, já estava em uso: conta como pronto
const pronto = t => t.preOk !== undefined ? !!t.preOk : direto(t) ? true : preCompleto(t);
// Por onde o cliente entrou: lead feito no CRM, proposta direta (lead criado pelo app) ou cadastro direto no TASK
function origemDe(t) {
  if (direto(t)) return { cls: 'dir', txt: 'Cadastro direto' };
  const p = propostaDe(t) || {};
  return p.leadId && !String(p.leadId).startsWith('auto-') ? { cls: 'lead', txt: 'Veio de Lead' } : { cls: 'prop', txt: 'Veio de Proposta' };
}
function faseHtml(t) {
  if (parado(t)) return '';
  if (pronto(t)) return '<span class="tkfase ok" title="Pré TASK completo: as equipes já podem trabalhar">Pronto para as equipes</span>';
  // 1.13.11: o que falta no Pré TASK (gravado no último Salvar parcial), com atalho para completar
  const f = Array.isArray(t.preFaltas) ? t.preFaltas : [];
  return `<span class="tkfase prep" title="Faltam dados obrigatórios no Pré TASK">Em preparação</span>${f.length ? `<button type="button" class="tkfaltas" data-tk="dados" title="${esc('Falta: ' + f.join(', '))}"><b>Falta${f.length > 1 ? 'm' : ''} ${f.length} dado${f.length > 1 ? 's' : ''}:</b> ${esc(f.slice(0, 3).join(', '))}${f.length > 3 ? '…' : ''}<span>Completar</span></button>` : ''}`;
}
// 26.12.05: card resumido (prévia aprovada). Cabeçalho com miniatura do logo, status e datas numa linha, faixa fina de base liberada,
// barra de setores (um traço por setor) e só os setores que pedem atenção agora (até 3). O resto fica em DADOS, Módulos e no menu.
const ICO = {
  lapis: '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>',
  mais: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/></svg>',
  ok: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M20 6 9 17l-5-5"/></svg>',
  abrir: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>',
  copiar: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
};
const fmtDC = iso => { const [, m, d] = String(iso || '').split('-'); return d ? `${d}/${m}` : ''; };
// 1.12.14.002: nome do posto/central e "F1 - Loja" ajustados pela Equipe interna Argo na tela Dados do posto.
// Os ajustes ficam no próprio card (apelido, centralNome e ajFil), separados da central que vem do Pré TASK,
// para não se perderem quando o card é sincronizado de novo. O código original da filial continua ligando os anexos.
const chFil = f => dig(f && f.cnpj) || 'cod:' + ((f && f.cod) || '');
const rotFil = (t, f) => { const a = (t && t.ajFil && t.ajFil[chFil(f)]) || {}; return { cod: a.cod || (f && f.cod) || '', tipo: a.tipo || (f && f.tipo) || '' }; };
const nomeCentral = t => (t && (t.centralNome || (t.central && t.central.nome))) || '';
function nomeCard(t) {
  const c = t.central, fs = (c && c.filiais) || [];
  if (c && c.tipo !== 'simples') { const f1 = fs.find(f => f.f100 || (c.f100 && c.f100 === f.cod)); return { nome: nomeCentral(t) || t.apelido || t.razao || 'Sem nome', sub: ['Central', fs.length ? fs.length + (fs.length > 1 ? ' filiais' : ' filial') : '', f1 ? 'F100 = ' + rotFil(t, f1).cod : ''].filter(Boolean).join(' · ') }; }
  if (c) { const f = fs[0] || {}; return { nome: t.apelido || t.razao || 'Sem nome', sub: ['Posto simples', rotFil(t, f).cod, fmtCnpj(f.cnpj || t.cnpj)].filter(Boolean).join(' · ') }; }
  return { nome: t.apelido || t.razao || 'Sem nome', sub: [t.razao && t.razao !== t.apelido ? t.razao : '', [t.cidade, t.uf].filter(Boolean).join(' - ')].filter(Boolean).join(' · ') };
}
function menuCard(t) {
  const p = propostaDe(t), fs = (t.central && t.central.filiais) || [], lk = linkBaseDe(t);
  const itens = [p ? `<button type="button" data-tk="pdf" data-pid="${esc(p.id)}">Ver proposta</button>` : '', fs.length ? `<button type="button" data-tk="filiais">${t.central.tipo === 'simples' ? 'Dados do posto' : 'Dados das filiais'}</button>` : '', lk && !baseLib(t) ? '<button type="button" data-tk="linkbase">Copiar link da base</button>' : '', podeAjustarPosto() && !t.removido ? '<button type="button" data-tk="datas">Alterar datas e modalidade</button>' : podeModal(t) ? '<button type="button" data-tk="modal">Alterar modalidade</button>' : '', admin && statusDe(t) !== 'fin' ? '<button type="button" data-tk="finalizar" title="Marca o TASK como Finalizado, mesmo com setores em aberto">Marcar como finalizado</button>' : '', admin && (finMan(t) || legadoFin(t)) ? '<button type="button" data-tk="reabrir" title="Desfaz o Finalizado: o status volta a seguir os setores">Reabrir TASK</button>' : '', admin ? '<button type="button" class="tkrem" data-tk="remover" title="Remover este card do TASK">Remover do TASK</button>' : ''].filter(Boolean).join('');
  return `<details class="tkmais"><summary title="Mais ações" aria-label="Mais ações">${ICO.mais}</summary><div class="tkmaisbox"><small>${esc(origemDe(t).txt)}</small>${itens}</div></details>`;
}
// 1.12.23.004 (pedido do Diego): a faixa fica entre Fotos do TeamViewer e DADOS / Módulos, e o card ganha moldura verde (.baseok)
function baseFaixa(t) {
  const b = baseLib(t); if (!b) return ''; const lk = linkBaseDe(t), url = lk ? comHttp(lk.url) : '', ok = url && /^https?:\/\//i.test(url);
  return `<div class="tkc-base">${ICO.ok}<span><b>Base Liberada</b> <small>${b.em ? esc(fmtDC(new Date(b.em).toISOString().slice(0, 10))) : ''}${b.por ? ' · ' + esc(primeiroNome(b.por)) : ''}</small></span>${lk ? `${ok ? `<a class="tkc-ib" href="${esc(url)}" target="_blank" rel="noopener" title="${esc('Abrir o link da base: ' + lk.url)}" aria-label="Abrir o link da base">${ICO.abrir}</a>` : ''}<button type="button" class="tkc-ib" data-tk="linkbase" title="Copiar link da base" aria-label="Copiar link da base">${ICO.copiar}</button>` : '<small class="tkc-sem">sem link</small>'}</div>`;
}
// 26.12.05: régua de setores em cortina. Fechada: só o resumo e a barra. Aberta: todos os setores,
// do mais concluído para o menos concluído. Guarda quais cards estão abertos para não fechar a cada atualização.
const cortAberta = new Set();
// 26.12.05: nomes curtos na cortina, para caber nome + situação + contagem sem corte (nome inteiro fica no title)
const ABREV = [[/Homologa(ç|c)(ã|a)o( de)?/gi, 'Homolog.'], [/Implanta(ç|c)(ã|a)o/gi, 'Implant.'], [/Concilia(ç|c)(ã|a)o/gi, 'Concil.'], [/Integra(ç|c)(ã|a)o/gi, 'Integr.']];
const nomeCurto = s => { s = String(s || ''); if (s.length <= 12) return s; return ABREV.reduce((r, [re, v]) => r.replace(re, v), s).replace(/\s+/g, ' ').trim(); };
function setoresCard(t) {
  const top = topos(); if (!top.length) return '';
  const info = top.map(m => { const e = estadoMod(t, m), c = contaMod(t, filhosDe(m)), atr = atrasoSetor(t, m), pc = pendAbertas(t, filhosDe(m)).filter(x => x.com === 'Cliente').length; return { m, e, c, atr, pc, k: atr ? 'at' : e.k }; });
  const cs = top.filter(m => contaFim(m) && !naDe(t, m.id) && contaMod(t, filhosDe(m)).tot), co = cs.filter(m => setorConcluido(t, m)).length, tot = contaMod(t, top.flatMap(filhosDe));
  // ordem: concluídos, depois pela fração feita (maior primeiro), depois andamento > pendente > liberado > aguardando; não se aplica por último
  const grau = x => x.k === 'na' ? -2 : x.k === 'co' ? 2 : x.c.tot ? x.c.f / x.c.tot : 0;
  const ord = { co: 0, at: 1, an: 2, pe: 3, li: 4, ag: 5, na: 6 };
  const resto = info.slice().sort((a, b) => grau(b) - grau(a) || (ord[a.k] ?? 9) - (ord[b.k] ?? 9));
  // 26.12.05 (pedido do Diego): Implantação, Pré Start e Start sempre primeiro, nessa ordem, e visíveis com a cortina fechada
  const FIXOS = [['impl', /^implanta/i], ['prestart', /^pr[ée]\s*-?\s*start$/i], ['start', /^start$/i]];
  const fixos = FIXOS.map(([id, re]) => resto.find(x => x.m.id === id) || resto.find(x => re.test(String(x.m.titulo || '').trim()))).filter(Boolean);
  const lista = fixos.concat(resto.filter(x => !fixos.includes(x)));
  const det = x => { if (x.atr) return 'atrasado'; if (x.k === 'co') return 'concluído'; if (x.pc) return 'pend. cliente'; if (x.e.k === 'pe') return x.e.txt.toLowerCase(); if (x.e.k === 'li') return 'a iniciar'; if (x.e.k === 'ag' || x.e.k === 'na') return x.e.txt.toLowerCase(); const q = quemCuida(t, x.m); return q ? primeiroNome(q.nome) : ''; };
  const rot = x => x.m.titulo + ': ' + (x.atr ? 'atrasado' : x.e.txt);
  const barra = lista.filter(x => cs.includes(x.m));
  // 26.12.05 (pedido do Diego): cada setor é atalho; abre Módulos já no setor. Quem não é do setor (ou antes de liberar) abre só para ver
  const linha = x => { const ed = podeEditar(t, x.m), dica = x.m.titulo + (det(x) ? ' · ' + det(x) : '') + (ed ? ' · toque para trabalhar' : ' · toque para ver (só leitura)'); return `<button type="button" class="tkc-li f-${x.k}${ed ? ' ed' : ''}" data-tk="mods" data-mid="${esc(x.m.id)}" title="${esc(dica)}" aria-label="${esc(dica)}"><span class="tkdot" aria-hidden="true"></span><span class="tkc-fn">${esc(nomeCurto(x.m.titulo))}${det(x) ? ` <small>· ${esc(det(x))}</small>` : ''}</span><em>${x.c.f}/${x.c.tot}</em>${ed ? '<svg class="tkc-go" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>' : '<svg class="tkc-go" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'}</button>`; };
  return `<details class="tkc-reg" data-cort="${esc(t.id)}"${cortAberta.has(t.id) ? ' open' : ''}><summary><div class="tkc-regh"><b>${co} de ${cs.length} setores concluídos</b><span>${tot.f}/${tot.tot} proc.<svg class="tkc-chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></span></div>
    <div class="tkc-seg" role="img" aria-label="${esc(barra.map(rot).join(', '))}">${barra.map(x => `<i class="s-${x.k}" title="${esc(rot(x))}"></i>`).join('')}</div>
    ${fixos.length ? `<div class="tkc-foco tkc-fixos">${fixos.map(linha).join('')}</div>` : ''}</summary>
    <div class="tkc-foco tkc-resto">${lista.filter(x => !fixos.includes(x)).map(linha).join('')}</div></details>`;
}
// Selo "Aqui tem Argo" (Administração › Clientes Argo): CNPJ do cliente ou, na Central, de uma das filiais
const seloArgo = t => { if (!window.sgArgo) return ''; const fs = (t.central && t.central.filiais) || []; const c = [t.cnpj, ...fs.map(f => f && f.cnpj)].find(x => x && window.sgArgo.de(x) !== null); return c ? window.sgArgo.tag(c, 'selo') : ''; };
function cartao(t) {
  const st = statusDe(t), pr = progresso(t), pct = pr.total ? Math.round(pr.feitos * 100 / pr.total) : 0, nc = nomeCard(t), prep = !parado(t) && !pronto(t);
  const meta = [t.dataBase ? `Base <b>${esc(fmtDC(t.dataBase))}</b>` : '', t.start ? `Start <b>${esc(fmtDC(t.start))}</b>` : '', t.modalidade ? esc(rotMod(t)) : ''].filter(Boolean).join(' · ');
  const ini = (nc.nome.match(/[A-Za-zÀ-ÿ0-9]/g) || ['?']).slice(0, 2).join('').toUpperCase();
  return `<article class="tkcard tkc2${baseLib(t) ? ' baseok' : ''}" data-id="${esc(t.id)}">
    <div class="tkc-top">${t.logo ? `<button type="button" class="tkc-av tkc-avbt" data-tk="logo" title="Ver o logo ampliado" aria-label="${esc('Ver o logo de ' + nc.nome + ' ampliado')}"><img src="${esc(t.logo)}" alt="Logo de ${esc(nc.nome)}"></button>` : `<div class="tkc-av"><span>${esc(ini)}</span></div>`}<div class="tkc-nm"><b title="${esc(nc.nome)}">${esc(nc.nome)}</b>${nc.sub ? `<small>${esc(nc.sub)}</small>` : ''}${seloArgo(t)}</div>${menuCard(t)}</div>
    <div class="tkc-st"><span class="tkst ${prep ? 'prep' : st}"${finMan(t) && st === 'fin' ? ` title="${esc('Finalizado pelo ADM' + (t.finManual.por ? ' ' + t.finManual.por : '') + ' em ' + new Date(t.finManual.em).toLocaleDateString('pt-BR'))}"` : ''}>${prep ? 'Em preparação' : STATUS[st]}</span>${finMan(t) && st === 'fin' ? `<span class="tkc-meta">pelo ADM${t.finManual.por ? ' · ' + esc(primeiroNome(t.finManual.por)) : ''}</span>` : ''}${datasCard(t, meta)}${pronto(t) && !t.removido ? pubBtn(t) : ''}</div>
    ${setorFiltro() ? blocoSetor(t, setorFiltro()) : ''}
    ${prep ? faseHtml(t).replace(/<span class="tkfase prep"[^>]*>Em preparação<\/span>/, '') + etapas(t) : ''}
    ${setoresCard(t)}
    ${pr.total ? `<div class="tkprogtxt">Checklists antigos: ${pr.feitos} de ${pr.total} itens (${pct}%)</div>` : ''}
    ${window.sgTeamViewer && !t.removido ? window.sgTeamViewer.botaoHtml(chaveTv(t), 'Fotos do TeamViewer', 'data-tk="tv"') : ''}
    ${baseFaixa(t)}
    <div class="tkacts"><button type="button" data-tk="dados"${pronto(t) ? ' title="Pré TASK completo: todos os obrigatórios lançados"' : ''}>${pronto(t) ? 'DADOS' : 'Pré TASK'}</button><button type="button" class="primary" data-tk="mods">Módulos</button>${pr.total ? '<button type="button" data-tk="check">Checklists antigos</button>' : ''}</div>
  </article>`;
}

/* ---------- Módulos: andamento por processo ---------- */
const PST = window.PROC_STATUS || { ni: 'Não iniciado', in: 'Iniciado', ne: 'Não se aplica', pa: 'Parado', fi: 'Finalizado', fr: 'Finalizado com ressalvas' };
// Finalizado com ressalvas: gravado como st 'fi' + ress (texto). Na tela vira o botão fr. Não executado (ne) não pode ser finalizado.
const stTela = s => !s ? 'ni' : s.st === 'fi' && s.ress ? 'fr' : s.st;
// "Em andamento" (an) saiu na 1.12.10: o que estava gravado assim aparece (e conta) como Iniciado, sem regravar o card
const procDe = (t, mid, pid) => { const s = ((((t.mods || {})[mid] || {}).proc || {})[pid]) || null; return s && s.st === 'an' ? { ...s, st: 'in' } : s; };
const filhosDe = m => [m, ...(MODS.secoes || []).filter(x => x.pai === m.id)];
// ne: processos Não executados, contados à parte como "com ressalva" (o módulo não chega a 100%)
const txtNe = n => n ? n + (n > 1 ? ' não se aplicam' : ' não se aplica') : '';
function contaMod(t, lista) { let f = 0, an = 0, tot = 0, ne = 0; const pa = []; lista.forEach(m => (m.processos || []).forEach(p => { tot++; const s = procDe(t, m.id, p.id); if (s && s.st === 'fi') f++; if (s && (s.st === 'in' || s.st === 'an')) an++; if (s && s.st === 'pa') pa.push(m.titulo + ': ' + p.t); if (s && s.st === 'ne') ne++; })); return { f, an, tot, pa, ne }; }
// Tópico finalizado: só quando todos os processos do tópico estão Finalizados (com ou sem ressalvas) ou Não executados.
// Grava em tasks/{id}.mods[mid].topFim[topId] = { por, em } ('_geral' para os sem tópico). Se algum processo reabrir, deixa de valer.
const topChave = g => g.id || '_geral';
const topEncDe = (t, m, g) => { const r = ((((t.mods || {})[m.id] || {}).topFim) || {})[topChave(g)] || {}; return g.procs.length && g.procs.every(p => ['fi', 'ne'].includes((procDe(t, m.id, p.id) || {}).st)) ? r : null; };
const contaProcs = (t, m, L) => { let f = 0, tot = 0, ne = 0; L.forEach(p => { tot++; const s = procDe(t, m.id, p.id); if (s && s.st === 'fi') f++; if (s && s.st === 'ne') ne++; }); return { ne, f, tot }; };
// Setores: cada módulo principal é um setor (as etapas dele são do mesmo setor). O ADM marca o setor de cada pessoa em Usuários.
const topDe = m => (m && m.pai && (MODS.secoes || []).find(x => x.id === m.pai)) || m;
const meusSetores = () => (perfil && Array.isArray(perfil.setores)) ? perfil.setores : [];
// Administrador: o TASK sempre abre em Todos os setores (mesmo tendo setores no cadastro)
const ehAdmTask = () => !!admin || !!(perfil && (perfil.papel === 'adm' || (Array.isArray(perfil.papeis) && perfil.papeis.includes('adm'))));
function inicioAdm() { if (!perfil || !ehAdmTask()) return false; setorF = ''; setorSit = ''; aba = 'fut'; return true; } // Todos os setores + Aguardando início
// Quem não tem setor marcado (e o ADM) altera todos os módulos
// 1.12.58: Pré Start, Start e Pós Start também são do vendedor (perfil Vendedor), além do TASK
const ehStartMod = m => !!m && /start/i.test(String(m.titulo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
const souVendedor = () => !!perfil && (perfil.papel === 'vendedor' || (Array.isArray(perfil.papeis) && perfil.papeis.includes('vendedor')));
const podeMod = m => !leitura && (admin || (ehStartMod(m) && souVendedor()) || !meusSetores().length || meusSetores().includes(topDe(m).id));
/* ---------- Liberação, pendências e diário dos módulos ----------
   Cada módulo principal é a área de trabalho de uma equipe. Ele fica "Aguardando liberação" até a regra dele valer
   (TASK pronto, ou um processo de outro módulo finalizado: config "libera" em Parâmetros Módulos TASK).
   Quando libera, o setor recebe aviso no sino. Pendências e diário ficam em tasks/{id}.mods[mid].pend e .hist. */
const PEND_COM = window.PEND_COM || ['Cliente', 'Equipe interna', 'Outro setor', 'Banco', 'Adquirente', 'Bandeira', 'Fornecedor', 'Outro'];
const topos = () => (MODS.secoes || []).filter(m => !m.pai);
const regraDe = m => { const top = topDe(m); return (top && top.libera) || { tipo: 'pronto' }; };
// Já começou (algum processo com status): continua liberado, para não travar quem já estava trabalhando
const jaComecou = (t, top) => filhosDe(top).some(m => (m.processos || []).some(p => { const s = procDe(t, m.id, p.id); return s && s.st && s.st !== 'ni'; }));
// 1.13.8: a regra fixa da 1.12.58 (Pré Start, Start e Pós Start esperam "Liberar a base") virou a regra configurada desses módulos
// em Parâmetros Módulos TASK (modulosCompletar, marca startRegraV1138): agora uma regra só para todos os setores
// 1.13.9: Pré Start, Start e Pós Start não ficam liberados só porque alguém já iniciou um processo: esperam a regra (base liberada) ou o ADM
function liberacao(t, m) {
  const top = topDe(m); if (!top) return { ok: true, txt: '' };
  const x = ((t.mods || {})[top.id] || {}).lib, r = regraDe(top);
  const mm = r.tipo === 'proc' ? (MODS.secoes || []).find(y => y.id === r.mid) : null, pp = mm && (mm.processos || []).find(y => y.id === r.pid);
  const dep = mm ? topDe(mm) : null;
  if (x && x.manual) return { ok: true, manual: true, txt: 'Liberado manualmente por ' + (x.por || ''), em: x.em, dep };
  if (r.tipo === 'livre') return { ok: true, txt: 'Módulo sempre liberado' };
  if (mm && pp) {
    const s = procDe(t, mm.id, pp.id);
    if (s && s.st === 'fi') return { ok: true, txt: `${mm.titulo} finalizou "${pp.t}"${s.por ? ' (' + s.por + ')' : ''}`, em: s.em, dep };
    if (jaComecou(t, top) && !ehStartMod(top)) return { ok: true, txt: 'Liberado: o trabalho já tinha começado', dep };
    return { ok: false, txt: `Libera quando ${mm.titulo} finalizar "${pp.t}"`, dep };
  }
  if (pronto(t)) return { ok: true, txt: 'TASK pronto: Pré TASK completo' };
  if (jaComecou(t, top) && !ehStartMod(top)) return { ok: true, txt: 'Liberado: o trabalho já tinha começado' };
  return { ok: false, txt: 'Libera quando o Pré TASK estiver completo' };
}
const pendsDe = (t, mid) => ((((t.mods || {})[mid] || {}).pend) || []);
const pendAbertas = (t, lista) => lista.flatMap(m => pendsDe(t, m.id).filter(p => p.st !== 're').map(p => ({ ...p, mid: m.id, mt: m.titulo })));
// Situação do módulo (com as etapas dele): Aguardando, Liberado, Em andamento, Com pendência, Concluído
function estadoMod(t, m) {
  const top = topDe(m), lista = m.pai ? [m] : filhosDe(top), c = contaMod(t, lista), pa = pendAbertas(t, lista).length;
  if (naDe(t, top.id)) return { k: 'na', txt: 'Não se aplica' };
  if (c.tot && c.f + c.ne === c.tot) return { k: 'co', txt: 'Concluído' }; // 1.13.6: Não se aplica (com motivo) conta como feito
  if (!liberacao(t, m).ok) return { k: 'ag', txt: 'Aguardando' };
  if (pa) return { k: 'pe', txt: pa + (pa > 1 ? ' pendências' : ' pendência') };
  if (c.f || c.an || c.pa.length) return { k: 'an', txt: 'Em andamento' };
  return { k: 'li', txt: 'Liberado' };
}
/* 1.13.6: status do TASK automático, puxado pelos setores
   Aguardando início: nenhum processo iniciado. Em andamento: algum setor começou. Finalizado: todos os setores que contam
   para finalizar (Parâmetros Módulos TASK; o Pós-vendas não conta) com todos os processos Finalizados ou que não se aplicam.
   Em preparação (Pré TASK incompleto) continua vindo de pronto(). */
// 1.13.7: setor "Não se aplica" neste cliente (tasks/{id}.mods[mid].na = { motivo, por, em }): não segura a finalização
const naDe = (t, mid) => (((t.mods || {})[mid] || {}).na) || null;
const contaFim = m => window.modContaFim ? window.modContaFim(m) : m.id !== 'posvenda';
const setorConcluido = (t, top) => { const c = contaMod(t, filhosDe(top)); return c.tot > 0 && c.f + c.ne === c.tot; };
function statusAuto(t) {
  const L = topos().filter(m => contaFim(m) && !naDe(t, m.id) && contaMod(t, filhosDe(m)).tot);
  if (L.length && L.every(m => setorConcluido(t, m))) return 'fin';
  return topos().some(m => jaComecou(t, m)) ? 'and' : 'fut';
}
// Para o Pré TASK mostrar o status do card (só leitura)
window.TK_statusTxt = id => { const t = tasks.find(x => x.id === id); return t ? statusTxt(t) : ''; };
const statusTxt = t => { const st = statusDe(t); return !parado(t) && !pronto(t) ? 'Em preparação' : STATUS[st]; };
// 1.13.7: resumo para o CRM (lead): status e situação de cada setor
window.TK_resumo = t => { if (!t) return null; t = tasks.find(x => x.id === t.id) || t; return { status: statusTxt(t), k: !parado(t) && !pronto(t) ? 'prep' : statusDe(t), setores: topos().map(m => ({ t: m.titulo, ...estadoMod(t, m) })) }; };
// Quadro de Propostas (auth.js): o card desta proposta está finalizado no TASK? true, false ou null (não dá para saber por aqui).
// certo = só responde com os módulos do servidor (para gravar na proposta)
window.TK_finalizado = (p, certo) => {
  if (!tasksOk || (certo && !modsOk)) return null;
  const ids = [p.id, ...(p._viasIds || [])];
  const ts = tasks.filter(t => ids.includes(t.id) || ids.includes(t.propostaId) || ids.includes(t.propostaVinc));
  if (!ts.length) return leitura ? null : false;
  return ts.every(t => modsOk ? statusDe(t) === 'fin' : !t.suspenso && (finMan(t) || t.status === 'fin'));
};
// Liberações (liberacoes.js): quando a implantação desta proposta começou no TASK, em ms. 0 = ainda não começou; null = não dá para saber por aqui.
// Começou = algum processo com andamento (o card saiu de Aguardando início). Sem card ligado à proposta (via repetida), vale o card do mesmo CNPJ
// que começou depois do aceite. certo = só responde com os módulos do servidor (para gravar).
const inicioDoCard = t => {
  const st = modsOk ? (t.suspenso ? statusAuto(t) : statusDe(t)) : t.status || (t.finalizado ? 'fin' : 'fut');
  if (!['and', 'fin'].includes(st)) return 0;
  const ms = []; // o processo guarda só a última mudança; o diário guarda a virada do status
  Object.values(t.mods || {}).forEach(m => {
    Object.values((m && m.proc) || {}).forEach(s => { if (s && s.st && s.st !== 'ni') ms.push(s.desde || s.em); });
    ((m && m.hist) || []).forEach(h => { if (String(h.txt || '').startsWith(`Status do TASK: ${STATUS.fut} →`)) ms.push(h.em); });
  });
  const ok = ms.filter(n => n > 0);
  return ok.length ? Math.min(...ok) : msTs(t.finalizadoEm) || msTs(t.criado) || Date.now();
};
window.TK_inicio = (pid, cnpj, aceiteMs, certo) => {
  if (!tasksOk || (certo && !modsOk)) return null;
  const meus = tasks.filter(t => [t.id, t.propostaId, t.propostaVinc].includes(pid)), c = dig(cnpj);
  const ini = (meus.length ? meus.map(inicioDoCard) : c.length === 14 ? tasks.filter(t => dig(t.cnpj) === c).map(inicioDoCard).filter(n => n >= (aceiteMs || 0)) : []).filter(Boolean);
  if (ini.length) return Math.min(...ini);
  return leitura && !meus.length ? null : 0;
};
// 1.13.10: starts marcados, para a Agenda (só cards em aberto, com data do start)
window.TK_starts = () => tasks.filter(t => t.start && !parado(t)).map(t => ({ id: t.id, nome: t.apelido || t.razao || 'Cliente', cidade: [t.cidade, t.uf].filter(Boolean).join(' - '), data: t.start, modalidade: t.modalidade || '', owner: vendUid(t), base: !!baseLib(t) }));
window.TK_abrirCard = id => { const t = tasks.find(x => x.id === id); const tab = $('tabTask') || document.getElementById('tabTask'); if (tab) tab.click(); if (!t) return; minhas = false; aba = 'todos'; if ($('tkBusca')) $('tkBusca').value = t.apelido || t.razao || ''; desenhar(); setTimeout(() => formMods(id, (topos().find(m => temStart(m)) || {}).id), 60); };
// 26.12.05.003: abre o card do TASK a partir da proposta (o card usa o id da proposta, ou a guarda em propostaId / propostaVinc)
window.TK_abrirProposta = pid => { const t = tasks.find(x => !x.removido && x.id === pid) || tasks.find(x => !x.removido && (x.propostaId === pid || x.propostaVinc === pid)); window.TK_abrirCard(t ? t.id : pid); };
// 1.13.11: card "Em preparação" parado há 3 dias ou mais: lembra o vendedor no sino (no máximo a cada 3 dias). Quem é ADM ou TASK dispara
const lembrando = new Set();
function lembrarPreparacao() {
  if (soConsulta()) return;
  if (!tasksOk || !podeCriar || !aprovadas) return; const agora = Date.now(), D3 = 3 * 864e5;
  tasks.forEach(t => {
    if (pronto(t) || parado(t) || lembrando.has(t.id)) return;
    const u = vendUid(t); if (!u || !perfil || u === perfil.uid) return;
    const mexeu = Math.max(t.preFaltasEm || 0, (t.alteradoEm && t.alteradoEm.seconds ? t.alteradoEm.seconds * 1000 : 0), (t.criado && t.criado.seconds ? t.criado.seconds * 1000 : 0));
    if (!mexeu || agora - mexeu < D3 || agora - (t.preLembrete || 0) < D3) return;
    lembrando.add(t.id); const f = Array.isArray(t.preFaltas) ? t.preFaltas : [];
    F.updateDoc(F.doc(db, 'tasks', t.id), { preLembrete: agora }).then(() => avisarVendedor(t, 'Pré TASK parado', `O card está em preparação há ${Math.floor((agora - mexeu) / 864e5)} dias.${f.length ? ' Falta: ' + f.slice(0, 5).join(', ') + '.' : ''} Complete o Pré TASK para as equipes começarem.`)).catch(e => console.warn('lembrete Pré TASK', e));
  });
}
// Vendedor do cliente (dono da proposta), para o sino
const vendUid = t => { const p = propostaDe(t); return (p && p.owner) || ''; };
function avisarVendedor(t, titulo, texto) {
  const u = vendUid(t); if (!u || !perfil || u === perfil.uid || !window.shotgunNotificar) return;
  window.shotgunNotificar({ titulo: `${titulo}: ${t.apelido || t.razao || 'cliente'}`, texto, para: u, aba: 'tabTask' }).catch(e => console.warn('aviso ao vendedor', e));
}
// Cards gravados com status diferente do calculado (manual antigo ou mudança nos Parâmetros): acerta no banco, uma vez.
// Só quem é ADM ou TASK grava; os finalizados na mão antes da 1.13.6 ficam como estão.
const acertando = new Set();
function acertarStatus() {
  if (soConsulta()) return;
  if (!tasksOk || !modsOk || !podeCriar) return;
  tasks.forEach(t => {
    if (legadoFin(t) && !t.suspenso) return;
    const st = statusCalc(t), fin = st === 'fin';
    if (t.stAuto && t.status === st && !!t.finalizado === fin) return;
    const k = t.id + ':' + st; if (acertando.has(k)) return; acertando.add(k);
    const up = { status: st, finalizado: fin, stAuto: true };
    if (fin && !t.finalizado) up.finalizadoEm = F.serverTimestamp(); else if (!fin && t.finalizado) up.finalizadoEm = null;
    F.updateDoc(F.doc(db, 'tasks', t.id), up).catch(e => console.warn('TASK: status automático', t.id, e));
  });
}
// Pode alterar: é do setor (ou ADM) e o módulo já foi liberado
const podeEditar = (t, m) => podeMod(m) && (admin || liberacao(t, m).ok);
// Quem libera na mão: ADM, ou quem é do setor que normalmente libera
const podeLiberar = (t, m) => { const l = liberacao(t, m); return !l.ok && (admin || (l.dep && meusSetores().includes(l.dep.id))); };
const quemSou = () => (perfil && (perfil.nome || perfil.email)) || '';
const anotar = (mods, mid, txt) => { const x = mods[mid] = mods[mid] || {}; x.hist = (x.hist || []).concat([{ em: Date.now(), por: quemSou(), txt: String(txt).slice(0, 600) }]).slice(-200); };
function avisarLiberado(t, m, txt) {
  if (!window.shotgunNotificar) return;
  window.shotgunNotificar({ titulo: `${m.titulo} liberado: ${t.apelido || t.razao || 'cadastro'}`, texto: (txt || '') + '. Abra o TASK › Módulos para começar.', setor: m.id, aba: 'tabTask' }).catch(e => console.warn('aviso de liberação', e));
}
// Chamado pelo Pré TASK quando o card fica pronto: avisa os setores liberados pelo "TASK pronto"
window.TK_aoPronto = (tid, nome) => {
  const t = tasks.find(x => x.id === tid) || { id: tid, apelido: nome || '', mods: {} };
  topos().filter(m => regraDe(m).tipo === 'pronto' && !jaComecou(t, m)).forEach(m => avisarLiberado({ ...t, apelido: t.apelido || nome }, m, 'TASK pronto: Pré TASK completo'));
};
// Link para baixar a base: campo "Link da base" do módulo Implantação (ou de uma etapa dele), preenchido pelo setor de Implantação
function linkBaseDe(t) {
  const ms = (MODS.secoes || []).filter(m => m.id === 'impl' || topDe(m).id === 'impl' || /implanta/i.test(topDe(m).titulo || ''));
  for (const m of ms) { const c = (m.campos || []).find(x => /link/i.test(x.label || '') && /base/i.test(x.label || '')) || (m.campos || []).find(x => x.k === 'linkBase'); const v = c && (((t.mods || {})[m.id] || {}).dados || {})[c.k]; if (v && String(v).trim()) return { url: String(v).trim(), mid: m.id }; }
  return null;
}
// 1.13.9: base liberada pela Implantação (processo "Liberar a base" finalizado, ou o campo Sim/Não "Base liberada") em destaque no card, com o link
function baseLib(t) {
  const nz = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const impl = (MODS.secoes || []).find(x => !x.pai && (x.id === 'impl' || /implant/i.test(nz(x.titulo)))); if (!impl) return null;
  const p = (impl.processos || []).find(x => /liber/i.test(x.t || '') && /\bbase\b/i.test(x.t || '')), s = p && procDe(t, impl.id, p.id);
  if (s && s.st === 'fi') return { em: s.em, por: s.por || '' };
  const c = (impl.campos || []).find(x => x.tipo === 'simnao' && /base/i.test(x.label || '') && /liberad/i.test(x.label || '')), d = ((t.mods || {})[impl.id] || {});
  return c && /^s/i.test(String((d.dados || {})[c.k] || '')) ? { em: d.dadosEm, por: d.dadosPor || '' } : null;
}
function baseLibHtml(t) {
  const b = baseLib(t); if (!b) return '';
  const lk = linkBaseDe(t), url = lk ? comHttp(lk.url) : '', ok = url && /^https?:\/\//i.test(url), txt = lk ? lk.url.replace(/^https?:\/\//i, '').replace(/\/$/, '') : '';
  const quando = b.em ? new Date(b.em).toLocaleDateString('pt-BR') : '';
  return `<div class="tkbaselib"><div class="tkbaselib1"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M20 6 9 17l-5-5"/></svg><b>Base liberada</b>${quando ? `<small>em ${esc(quando)}${b.por ? ' · ' + esc(b.por) : ''}</small>` : ''}</div>`
    + (lk ? `<div class="tkbaselib2">${ok ? `<a href="${esc(url)}" target="_blank" rel="noopener" title="Abrir o link da base">${esc(txt)}</a>` : `<span>${esc(txt)}</span>`}<button type="button" class="tklink" data-tk="linkbase" title="Copiar link para baixar a base" aria-label="Copiar link da base"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div>` : '<div class="tkbaselib2 vazio">Link da base ainda não informado (Módulos › Implantação)</div>')
    + '</div>';
}
const modDoLink = () => { const m = (MODS.secoes || []).find(m => (m.campos || []).some(x => /link/i.test(x.label || '') && /base/i.test(x.label || '')) && /implanta/i.test(topDe(m).titulo || '')); return m ? m.id : 'impl'; };
// Processo "Criar a base" (Implantação): só finaliza com o link da base, que vai também para o campo "Link da base"
const exigeLink = (m, p) => !!m && !!p && /criar\s+(a\s+)?base/i.test(p.t || '') && (m.id === 'impl' || /implanta/i.test(topDe(m).titulo || ''));
const campoLinkBase = () => { const mid = modDoLink(), m = (MODS.secoes || []).find(x => x.id === mid); const c = m && ((m.campos || []).find(x => /link/i.test(x.label || '') && /base/i.test(x.label || '')) || (m.campos || []).find(x => x.k === 'linkBase')); const lib = m && ((m.campos || []).find(x => x.tipo === 'simnao' && /base/i.test(x.label || '') && /liberad/i.test(x.label || '')) || (m.campos || []).find(x => x.k === 'baseLiberada')); return { mid, k: c ? c.k : 'linkBase', lib: lib ? lib.k : 'baseLiberada' }; };
const urlOk = v => { if (/\s/.test(v)) return false; try { const u = new URL(v); return /^https?:$/.test(u.protocol) && (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(u.hostname) || u.hostname === 'localhost'); } catch (e) { return false; } };
const comHttp = v => { v = String(v || '').trim(); return v && !/^[a-z][a-z0-9+.-]*:/i.test(v) ? 'https://' + v : v; };
// 1.12.23.005 (pedido do Diego): salvar os Dados do setor com um link válido marca Base liberada = Sim.
// Só respeita o Não de quem marcou agora, ou o Não que já estava gravado quando o link não mudou nesta gravação
function liberaPeloLink(t, mid, v) {
  const cl = campoLinkBase(), url = comHttp(v[cl.k]), ant = (((t || {}).mods || {})[mid] || {}).dados || {}, x = String(v[cl.lib] || '');
  if (mid !== cl.mid || !url || !urlOk(url) || /^s/i.test(x)) return false;
  return !x || (/^n/i.test(String(ant[cl.lib] || '')) && url !== comHttp(ant[cl.k]));
}
let pedeLink = null; // { id, mid, pid, todos? } enquanto o usuário informa o link para finalizar
// "Finalizar todos": marca Finalizado os processos do módulo que ainda não estão. "Criar a base" leva o link junto (url).
// top: id do tópico para finalizar só os processos dele (undefined = o módulo inteiro; '' = os sem tópico, "Geral")
const procsDoTopico = (m, top) => top === undefined || top === null ? (m.processos || []) : ((window.procGrupos ? window.procGrupos(m) : []).find(g => g.id === top) || { procs: [] }).procs;
/* ---------- Foto ao finalizar ----------
   Processo com "Exigir foto ao finalizar" (p.foto nos Parâmetros Módulos TASK) só vai para Finalizado com uma foto.
   A foto é reduzida (JPEG, lado maior 1600 px) e gravada como anexo do card: tasks/{id}/anexos/{aid} (+ partes, mesmo formato
   dos anexos do cadastro direto e com a mesma regra). O processo guarda a referência em proc[pid].foto = { aid, nome, por, em }.
   "Finalizar todos" e "Finalizar tópico" pulam os processos que exigem foto e ainda não têm. */
const exigeFoto = p => !!(p && p.foto);
// 1.12.59: pergunta obrigatória ao finalizar (Parâmetros Módulos TASK → processo → Pergunta). p.perg = { q, desc: nunca|sim|nao|sempre, rotulo }
// A resposta fica em proc[pid].resp = { q, r: 'Sim' | 'Não', d, por, em } e no diário. Ao finalizar de novo, pergunta outra vez (já preenchida)
let pedePerg = null, pergPass = null; // pedePerg: { id, mid, pid, alvo: 'fi' | 'fr' }; pergPass: pid liberado logo depois de responder
const exigePerg = p => !!(p && p.perg && String(p.perg.q || '').trim());
const pedeDesc = (cfg, r) => { const d = (cfg && cfg.desc) || 'nunca'; return d === 'sempre' || (d === 'sim' && r === 'Sim') || (d === 'nao' && r === 'Não'); };
// 1.12.66: processos de TeamViewer / AnyDesk guardam o ID de acesso remoto (só o ID; a senha costuma ser temporária).
// Ao anexar a foto (ou colar o print), o app lê a imagem no próprio navegador (OCR, Tesseract.js) e preenche o ID;
// a pessoa confere e corrige. Fica em proc[pid].acesso = { tipo, id, origem: 'foto' | 'manual', por, em }
const acessoTipo = p => !p ? '' : /team\s*viewer/i.test(p.t || '') ? 'TeamViewer' : /any\s*desk/i.test(p.t || '') ? 'AnyDesk' : '';
const lendoId = {};
let tesseract = null;
const carregarOcr = () => tesseract || (tesseract = new Promise((ok, err) => { if (window.Tesseract) return ok(window.Tesseract); const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'; s.onload = () => window.Tesseract ? ok(window.Tesseract) : err(new Error('OCR')); s.onerror = () => { tesseract = null; err(new Error('Não carregou o leitor de imagem')); }; document.head.appendChild(s); }));
const fmtIdAcesso = d => String(d || '').replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
function acharIdAcesso(txt) {
  const linhas = String(txt || '').split(/\n/), cands = [];
  linhas.forEach((l, i) => { const re = /\d[\d .]{6,16}\d/g; let m; while ((m = re.exec(l))) { const d = m[0].replace(/\D/g, ''); if (d.length >= 9 && d.length <= 10) cands.push({ d, peso: (/\bid\b|seu id|your id|endere/i.test(l + ' ' + (linhas[i - 1] || '')) ? 2 : 1) + (/ /.test(m[0]) ? 1 : 0) }); } });
  cands.sort((a, b) => b.peso - a.peso); return cands[0] ? fmtIdAcesso(cands[0].d) : '';
}
// O mesmo leitor para as fotos do TeamViewer (teamviewer.js)
window.sgLerIdAcesso = async du => { const T = await carregarOcr(), r = await T.recognize(du, 'eng'); return acharIdAcesso(r && r.data && r.data.text); };
async function lerIdDaFoto(id, mid, pid, du, tipo) {
  const k = id + '|' + mid + '|' + pid; lendoId[k] = true; const re = () => { if ($('tkMods') && $('tkMods').dataset.id === id && $('tkMods').dataset.mid === mid) formMods(id, mid); }; re();
  try {
    const T = await carregarOcr(), r = await T.recognize(du, 'eng'), idl = acharIdAcesso(r && r.data && r.data.text);
    delete lendoId[k];
    if (!idl) { re(); dmsg(`Não encontrei o ID do ${tipo} na foto. Preencha à mão no campo ID ${tipo}.`); return; }
    const ok = await salvarMods(id, mods => { const x = mods[mid] = mods[mid] || {}; x.proc = x.proc || {}; const ant = x.proc[pid] || {}; x.proc[pid] = { ...ant, acesso: { tipo, id: idl, origem: 'foto', por: quemSou(), em: Date.now() } }; }, mid, `leu o ID ${tipo} da foto: ${idl}.`);
    if (ok) dmsg(`ID ${tipo} lido da foto: ${idl}. Confira.`);
  } catch (e) { delete lendoId[k]; re(); dmsg(`Não foi possível ler o ID da foto (${e.message || 'erro'}). Preencha à mão.`); }
}
function acessoHtml(t, m, p, s, pode) {
  const tipo = acessoTipo(p); if (!tipo) return '';
  const a = (s && s.acesso) || {}, lendo = lendoId[t.id + '|' + m.id + '|' + p.id], v = a.id || '';
  const info = lendo ? 'Lendo o ID da foto…' : a.id ? (a.origem === 'foto' ? 'Lido da foto · confira' : 'Informado') + (a.por ? ' por ' + a.por : '') + (a.em ? ' em ' + fmtQ(a.em) : '') : 'Anexe o print do ' + tipo + ' para ler o ID, ou digite.';
  if (!pode) return v ? `<div class="mdacesso"><span>ID ${tipo}</span><b class="mdacid">${esc(v)}</b><button type="button" data-accopiar="${esc(v)}">Copiar</button></div>` : '';
  return `<div class="mdacesso"><label><span>ID ${tipo}</span><input data-acid="${esc(p.id)}" value="${esc(v)}" inputmode="numeric" autocomplete="off" placeholder="Ex.: 1 234 567 890"${lendo ? ' disabled' : ''}></label><button type="button" data-acsalvar="${esc(p.id)}"${lendo ? ' disabled' : ''}>Salvar ID</button>${v ? `<button type="button" data-accopiar="${esc(v)}">Copiar</button>` : ''}<small>${esc(info)}</small></div>`;
}
function pergHtml(t, m, p, s, st, pode) {
  if (!exigePerg(p)) return '';
  const pede = pode && pedePerg && pedePerg.id === t.id && pedePerg.mid === m.id && pedePerg.pid === p.id, R = s && s.resp;
  if (pede) {
    const r0 = (R && R.r) || '', d0 = (R && R.d) || '';
    return `<div class="mdperg" data-perg="${esc(p.id)}" data-pdesc="${esc(p.perg.desc || 'nunca')}"><span class="mdpergq">${esc(p.perg.q)} <b>*</b></span>
      <div class="mdpergseg" role="group" aria-label="${esc(p.perg.q)}">${['Sim', 'Não'].map(v => `<button type="button" data-pergr="${v}" aria-pressed="${r0 === v}">${v}</button>`).join('')}</div>
      <label class="mdpergd"${pedeDesc(p.perg, r0) ? '' : ' hidden'}><span>${esc(p.perg.rotulo || 'Descreva')} <b>*</b></span><textarea rows="2" maxlength="600" data-pergd>${esc(d0)}</textarea></label>
      <div class="mdpergbt"><button type="button" class="primary" data-pergok="${esc(p.id)}">${pedePerg.alvo === 'fr' ? 'Responder e continuar' : 'Responder e finalizar'}</button><button type="button" data-pergcanc="1">Cancelar</button></div></div>`;
  }
  if (R && R.r && st === 'fi') return `<div class="mdpergr"><b>${esc(R.q || p.perg.q)}</b> ${esc(R.r)}${R.d ? ' · ' + esc(R.d) : ''}</div>`;
  return '';
}
const semFoto = (t, mid, p) => exigeFoto(p) && !((procDe(t, mid, p.id) || {}).foto || {}).aid;
/* ---------- Etapa 4 do fluxo "um dado só" ----------
   1) Campo do módulo que repete um campo do Pré TASK ligado ao setor (mesmo nome ou apelido) some do card quando há ficha:
      o dado é um só e fica em "Dados do Pré TASK" (altera-se ali, Etapa 3).
   2) Campo do módulo com "Exigido para" (Parâmetros Módulos TASK) trava o finalizar daquele processo enquanto estiver vazio
      ('*' = todos os processos do módulo). Para o campo que repete o Pré TASK, vale o valor da ficha. */
function camposModVis(t, m) {
  const C = (m.campos || []).filter(x => x.show !== false), L = t && t.ficha ? fichaLista(t, m) : null;
  return L ? C.filter(c => !SP().repete(c, L)) : C;
}
const vazioDado = v => v == null || (Array.isArray(v) ? !v.length : typeof v === 'object' ? !Object.keys(v).length : !String(v).trim());
const exigeDe = (c, p) => !!c.exige && (c.exige === '*' || c.exige === p.id);
function faltaDados(t, mid, p) {
  const m = (MODS.secoes || []).find(x => x.id === mid); if (!m || !p || !t) return [];
  const ex = (m.campos || []).filter(c => c.show !== false && exigeDe(c, p)); if (!ex.length) return [];
  const dados = ((t.mods || {})[mid] || {}).dados || {}, L = t.ficha ? fichaLista(t, m) : null;
  return ex.map(c => ({ c, x: L ? SP().repete(c, L) : null })).filter(f => f.x ? !f.x.vals.some(v => !v.vazio) : vazioDado(dados[f.c.k]));
}
// Processo que não pode ser finalizado de uma vez (Finalizar todos): falta foto ou falta dado exigido
const travaFim = (t, mid, p) => semFoto(t, mid, p) || faltaDados(t, mid, p).length > 0;
let pedeFr = null; // { id, mid, pid } enquanto a pessoa escreve a ressalva
let pedeNe = null; // { id, mid, pid } enquanto a pessoa escreve o motivo do Não se aplica
let pedeFoto = null; // { id, mid, pid } quando a pessoa tocou em Finalizado e falta a foto
const fotoCache = {}; // aid -> data URL
function reduzirFoto(file) {
  return new Promise((ok, err) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { const M = 1600, k = Math.min(1, M / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
      const du = c.toDataURL('image/jpeg', 0.8); ok({ du, b64: du.split(',')[1] || '', w, h }); };
    img.onerror = () => { URL.revokeObjectURL(url); err(new Error('imagem')); };
    img.src = url;
  });
}
async function enviarFotoProc(id, mid, pid, file, finalizar) {
  const t = tasks.find(x => x.id === id), m = (MODS.secoes || []).find(x => x.id === mid), p = m && (m.processos || []).find(x => x.id === pid);
  if (!t || !p) return;
  if (!podeEditar(t, m)) { dmsg('Só o setor responsável altera este módulo, depois de liberado.'); return; }
  if (!file || !/^image\//.test(file.type || '') && !/\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(file.name || '')) { dmsg('Escolha uma imagem (foto).'); return; }
  dmsg('Enviando a foto…');
  let r; try { r = await reduzirFoto(file); } catch (e) { dmsg('Não foi possível abrir esta imagem. Tente outra foto (JPG ou PNG).'); return; }
  const quem = quemSou(), agora = Date.now(), nome = 'foto-' + (m.titulo || mid).replace(/[^\wÀ-ÿ]+/g, '-') + '-' + (p.t || pid).replace(/[^\wÀ-ÿ]+/g, '-').slice(0, 40) + '-' + new Date(agora).toISOString().slice(0, 10) + '.jpg';
  try {
    const ref = F.doc(F.collection(db, 'tasks', id, 'anexos')), PART = 700000, partes = Math.max(1, Math.ceil(r.b64.length / PART));
    for (let i = 0; i < partes; i++) await F.setDoc(F.doc(db, 'tasks', id, 'anexos', ref.id, 'partes', String(i).padStart(3, '0')), { d: r.b64.slice(i * PART, (i + 1) * PART) });
    await F.setDoc(ref, { nome, orig: file.name || nome, tipo: 'image/jpeg', tamanho: Math.round(r.b64.length * 3 / 4), campo: 'Foto do processo: ' + (m.titulo || '') + ' › ' + (p.t || ''), mid, pid, partes, etapa: 'modulo', em: F.serverTimestamp(), por: quem });
    fotoCache[ref.id] = r.du;
    const perg = exigePerg(p) && (finalizar === true || finalizar === 'fr'); // com pergunta: anexa a foto e pergunta antes de finalizar
    const foto = { aid: ref.id, nome, por: quem, em: agora, w: r.w, h: r.h }, fim = finalizar === true && !exigeLink(m, p) && !perg;
    pedeFoto = null;
    const ok = await salvarMods(id, mods => { const x = mods[mid] = mods[mid] || {}; x.proc = x.proc || {}; const ant = x.proc[pid] || {};
      x.proc[pid] = fim && ant.st !== 'fi' ? { st: 'fi', por: quem, em: agora, desde: agora, motivo: '', foto, ...(ant.resp ? { resp: ant.resp } : {}), ...(ant.acesso ? { acesso: ant.acesso } : {}) } : { ...ant, foto }; },
      mid, (fim ? 'finalizou "' + p.t + '" com foto.' : 'anexou foto em "' + p.t + '".'));
    if (ok && acessoTipo(p)) lerIdDaFoto(id, mid, pid, r.du, acessoTipo(p));
    if (ok && perg) { pedePerg = { id, mid, pid, alvo: finalizar === 'fr' ? 'fr' : 'fi' }; formMods(id, mid); dmsg('Foto anexada. Agora responda a pergunta.'); return; }
    if (ok && finalizar === 'fr') { pedeFr = { id, mid, pid }; formMods(id, mid); dmsg('Foto anexada. Agora escreva a ressalva.'); const i = document.querySelector(`[data-frmot="${CSS.escape(pid)}"]`); if (i) i.focus(); return; }
    if (ok) { dmsg(fim ? 'Foto anexada e processo finalizado.' : 'Foto anexada.'); if (finalizar === true && exigeLink(m, p)) { pedeLink = { id, mid, pid }; formMods(id, mid); dmsg('Foto anexada. Agora informe o link da base para finalizar.'); } }
  } catch (e) { dmsg('Não foi possível enviar a foto (' + (e.code || e.message || 'erro') + ').'); }
}
async function fotoDe(id, aid) {
  if (fotoCache[aid]) return fotoCache[aid];
  const ps = await F.getDocs(F.collection(db, 'tasks', id, 'anexos', aid, 'partes'));
  const b64 = ps.docs.sort((x, y) => x.id.localeCompare(y.id)).map(x => x.data().d).join('');
  return (fotoCache[aid] = b64 ? 'data:image/jpeg;base64,' + b64 : '');
}
function carregarFotos(id) { document.querySelectorAll('#tkMods img[data-fotoaid]').forEach(im => { if (im.src) return; fotoDe(id, im.dataset.fotoaid).then(u => { if (u) im.src = u; else im.closest('.mdfoto')?.classList.add('erro'); }).catch(() => im.closest('.mdfoto')?.classList.add('erro')); }); }
function verFoto(id, aid, legenda) {
  const d = dlg(), ov = document.createElement('div'); ov.className = 'mdfotover'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Foto do processo');
  ov.innerHTML = `<div class="mdfotobar"><span>${esc(legenda || '')}</span><button type="button" data-fotofechar="1" aria-label="Fechar foto">✕</button></div><img alt="Foto do processo">`;
  d.appendChild(ov); fotoDe(id, aid).then(u => { ov.querySelector('img').src = u; });
  const fechar = () => { ov.remove(); document.removeEventListener('keydown', tecla, true); };
  const tecla = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); } };
  document.addEventListener('keydown', tecla, true);
  ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-fotofechar]')) fechar(); });
  ov.querySelector('button').focus();
}
// 1.12.13.006: imagem em tela cheia por cima do app (logo do card do TASK). Fecha no X, tocando fora da imagem ou com Esc;
// o foco volta para quem abriu
function verImagem(src, legenda, volta) {
  document.querySelector('.tkimgver')?.remove();
  const ov = document.createElement('div'); ov.className = 'mdfotover tkimgver'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', legenda ? 'Logo de ' + legenda : 'Imagem');
  ov.innerHTML = `<div class="mdfotobar"><span>${esc(legenda || '')}</span><button type="button" data-fotofechar="1" aria-label="Fechar">✕</button></div><div class="tkimgbox"><img alt="${esc(legenda ? 'Logo de ' + legenda : '')}"></div>`;
  ov.querySelector('img').src = src;
  document.body.appendChild(ov);
  const fechar = () => { ov.remove(); document.removeEventListener('keydown', tecla, true); if (volta && volta.isConnected) volta.focus(); };
  const tecla = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); } else if (e.key === 'Tab') { e.preventDefault(); ov.querySelector('button').focus(); } };
  document.addEventListener('keydown', tecla, true);
  ov.addEventListener('click', e => { if (!e.target.closest('img') || e.target.closest('[data-fotofechar]')) fechar(); });
  ov.querySelector('button').focus();
}
function finalizarTodos(id, mid, url, top) {
  const m0 = (MODS.secoes || []).find(x => x.id === mid), quem = perfil.nome || perfil.email, agora = Date.now(), cl = campoLinkBase();
  const t0 = tasks.find(x => x.id === id) || {}, pulados = procsDoTopico(m0, top).filter(p => travaFim(t0, mid, p));
  const m = { ...m0, processos: procsDoTopico(m0, top).filter(p => !pulados.includes(p)) }, nomeTop = top == null ? '' : top ? window.topicoDe(m0, m.processos[0]) : 'Geral';
  return salvarMods(id, mods => {
    const x = mods[mid] = mods[mid] || {}; x.proc = x.proc || {}; let lk = false;
    (m.processos || []).forEach(p => { const ant = x.proc[p.id] || {}; if (ant.st === 'fi' || ant.st === 'ne') return; const exige = exigeLink(m, p); if (exige) lk = true; x.proc[p.id] = { st: 'fi', por: quem, em: agora, desde: agora, motivo: '', ...(ant.foto ? { foto: ant.foto } : {}), ...(ant.resp ? { resp: ant.resp } : {}), ...(ant.acesso ? { acesso: ant.acesso } : {}), ...(exige ? { link: url } : {}) }; });
    if (lk && url) { const y = mods[cl.mid] = mods[cl.mid] || {}; y.dados = { ...(y.dados || {}), [cl.k]: url, [cl.lib]: 'Sim' }; }
    pedeLink = null;
  }, mid, (nomeTop ? 'finalizou todos os processos do tópico "' + nomeTop + '"' : 'finalizou todos os processos do módulo') + (url ? ' (link da base: ' + url + ')' : '') + '.').then(ok => { if (ok) dmsg(nomeTop ? 'Todos os processos de "' + nomeTop + '" foram finalizados.' : 'Todos os processos deste módulo foram finalizados.'); if (ok && pulados.length) dmsg((nomeTop ? 'Processos de "' + nomeTop + '" finalizados' : 'Processos do módulo finalizados') + ', menos ' + (pulados.length > 1 ? 'os que exigem foto: ' : 'o que exige foto: ') + pulados.map(p => '"' + p.t + '"').join(', ') + '. Anexe a foto em cada um para finalizar.'); return ok; });
}
const prazoDe = (t, p) => { if (p.prazo === '' || p.prazo == null || !t.dataBase) return ''; const dt = new Date(t.dataBase + 'T12:00:00'); dt.setDate(dt.getDate() + (+p.prazo || 0)); return dt.toISOString().slice(0, 10); };
// 1.13.10: setor atrasado = liberado, não concluído e com processo em aberto que passou do prazo
function atrasoSetor(t, top) {
  if (naDe(t, top.id) || setorConcluido(t, top) || !liberacao(t, top).ok) return 0; const hj = hoje();
  return filhosDe(top).reduce((n, m) => n + (m.processos || []).filter(p => { const s = procDe(t, m.id, p.id); if (s && ['fi', 'ne'].includes(s.st)) return false; const pz = prazoDe(t, p); return pz && pz < hj; }).length, 0);
}
const setoresAtrasados = t => parado(t) || !pronto(t) ? [] : topos().filter(m => atrasoSetor(t, m));
// 1.13.10: quem está cuidando do setor = quem mexeu por último num processo dele
function quemCuida(t, top) {
  let ult = null; filhosDe(top).forEach(m => (m.processos || []).forEach(p => { const s = procDe(t, m.id, p.id); if (s && s.por && s.st && s.st !== 'ni' && (!ult || (s.em || 0) > (ult.em || 0))) ult = s; }));
  return ult ? { nome: ult.por, em: ult.em } : null;
}
const primeiroNome = n => String(n || '').trim().split(/\s+/)[0] || '';
// Lista de módulos do card: escondida por padrão, abre no botão Mostrar (o estado fica só nesta tela)
const modsAbertos = new Set();
function modsCard(t) {
  const top = (MODS.secoes || []).filter(m => !m.pai); if (!top.length) return '';
  const linhas = top.map(m => { const c = contaMod(t, filhosDe(m)), pct = c.tot ? c.f * 100 / c.tot : 0, pa = c.tot ? c.an * 100 / c.tot : 0, e = estadoMod(t, m), atr = atrasoSetor(t, m), qc = e.k !== 'na' && e.k !== 'ag' ? quemCuida(t, m) : null; return `<div class="tkmod est-${e.k}${c.pa.length ? ' parado' : ''}${atr ? ' atr' : ''}" title="${esc(e.txt + (atr ? ' · ' + atr + (atr > 1 ? ' processos atrasados' : ' processo atrasado') : '') + ' · ' + c.f + ' de ' + c.tot + ' processos finalizados' + (c.ne ? ' · ' + txtNe(c.ne) : '') + (c.an ? ' · ' + c.an + ' iniciados' : '') + (qc ? ' · com ' + qc.nome + (qc.em ? ' desde ' + fmtQ(qc.em) : '') : ''))}"><span><span class="tkdot" aria-hidden="true"></span>${esc(m.titulo)}${qc ? `<small class="tkquem"> · ${esc(primeiroNome(qc.nome))}</small>` : ''}</span><i><b style="width:${pct}%"></b>${c.ne ? `<b class="ne" style="width:${c.ne * 100 / c.tot}%"></b>` : ''}<b class="an" style="width:${pa}%"></b></i><em>${e.k === 'na' ? 'n/a' : c.f + '/' + c.tot}${e.k !== 'na' && c.ne ? ` <span class="mdnetxt" title="${esc(txtNe(c.ne))}">+${c.ne}</span>` : ''}</em></div>`; }).join('');
  const pa = contaMod(t, MODS.secoes || []).pa, pe = pendAbertas(t, MODS.secoes || []), pc = pe.filter(x => x.com === 'Cliente').length;
  // 1.13.7: régua de setores sempre visível (antes ficava atrás de "Mostrar módulos")
  const tot = contaMod(t, top.flatMap(filhosDe)), cs = top.filter(m => contaFim(m) && !naDe(t, m.id) && contaMod(t, filhosDe(m)).tot), co = cs.filter(m => setorConcluido(t, m)).length;
  const at = setoresAtrasados(t);
  return `${at.length ? `<div class="tkatr" title="Processos que passaram do prazo (contado a partir da Data da base)">Atrasado: ${esc(at.map(m => m.titulo).join(', '))}</div>` : ''}<div class="tkmodsres"><b>${co} de ${cs.length} setores concluídos</b><small>${tot.f} de ${tot.tot} processos${tot.ne ? ' · ' + tot.ne + ' com ressalva' : ''}</small></div><div class="tkmods">${linhas}</div>${pe.length ? `<div class="tkpend" title="${esc(pe.map(x => x.mt + ': ' + x.txt).join('\n'))}">${pe.length} pendência${pe.length > 1 ? 's' : ''} aberta${pe.length > 1 ? 's' : ''}${pc ? ' · ' + pc + ' com o cliente' : ''}</div>` : ''}${pa.length ? `<div class="tkparado" title="${esc(pa.join('\n'))}">${pa.length} processo${pa.length > 1 ? 's' : ''} parado${pa.length > 1 ? 's' : ''} · ${esc(pa[0].split(':')[0])}</div>` : ''}`;
}
const fmtQ = ms => ms ? new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
function libHtml(t, m, lib) {
  if (lib.ok) return `<div class="mdlib ok"><span class="dot"></span><div><b>Liberado${lib.em ? ' em ' + esc(fmtQ(lib.em)) : ''}</b><small>${esc(lib.txt)}</small></div></div>`;
  return `<div class="mdlib ag"><span class="dot"></span><div><b>Aguardando liberação</b><small>${esc(lib.txt)}. Até lá a equipe só acompanha.</small></div>${podeLiberar(t, m) ? '<button type="button" data-mdlib="1">Liberar agora</button>' : ''}</div>`;
}
// 1.13.10: Data do start num lugar só. Pré Start e Start editam a mesma data do card (a do Pré TASK, dos Dados gerais e da Agenda).
// "Agendar o start" só finaliza com a data informada. O vendedor é avisado; o cliente, pelo WhatsApp, num toque
const ehAgendarStart = p => !!p && /agend/i.test(p.t || '') && /start/i.test(p.t || '');
// 1.12.09.015 (pedido do Diego): o bloco Despesas da implantação só aparece no módulo Start (e nas etapas dele).
// Despesas já lançadas a partir de outro módulo continuam no TASK: o bloco do Start lista todas as do card, e o menu Despesas e a ficha do cliente também.
const ehModStart = m => { const top = topDe(m); return !!top && (top.id === 'start' || String(top.titulo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase() === 'start'); };
const temStart = m => { const top = topDe(m); return !!top && (filhosDe(top).some(x => (x.processos || []).some(ehAgendarStart)) || /^\s*start\s*$/i.test(top.titulo || '')); };
// 26.12.05 (pedido do Diego): no start presencial, nº de técnicos e pedido de reserva de hotel ao cliente entram na mensagem.
// Vendedor que acompanha o start: lista de vendedores cujas revendas atuam no Estado do cliente
const ehPresencial = t => /presencial/i.test(t.modalidade || '');
// 26.12.05: mais de um vendedor pode acompanhar o start (startVends = [{uid, nome}]; startVend antigo = um só)
const vendsStart = t => Array.isArray(t.startVends) ? t.startVends.filter(v => v && v.uid) : t.startVend && t.startVend.uid ? [t.startVend] : [];
const juntaNomes = L => L.length <= 1 ? (L[0] || '') : L.slice(0, -1).join(', ') + ' e ' + L[L.length - 1];
const vendsDoUf = t => { const uf = String(t.uf || '').toUpperCase(); const L = vendsU.filter(v => !uf || v.todos || v.ufs.includes(uf)); vendsStart(t).slice().reverse().forEach(cur => { if (!L.some(v => v.uid === cur.uid)) L.unshift({ uid: cur.uid, nome: cur.nome || 'Vendedor', ufs: [] }); }); return L; };
function msgStart(t) {
  const pres = ehPresencial(t), n = parseInt(t.startTec, 10) || 0, vs = vendsStart(t).map(v => v.nome).filter(Boolean);
  return [`Olá${t.contato ? ' ' + t.contato : ''}! O start da implantação do sistema está agendado para ${fmtD(t.start)}${t.modalidade ? ' (' + t.modalidade.toLowerCase() + ')' : ''}.`,
    pres && n ? `Vamos enviar ${n} técnico${n > 1 ? 's' : ''} para o start.` : '',
    pres && t.startHotel !== false ? `Pedimos, por gentileza, que vocês façam a reserva do hotel para ${n > 1 ? 'os técnicos' : n === 1 ? 'o técnico' : 'a nossa equipe'} nas datas do start e nos confirmem.` : '',
    vs.length ? `${vs.length > 1 ? 'Quem acompanha pelo comercial são' : 'Quem acompanha pelo comercial é'} ${juntaNomes(vs)}.` : '',
    'Qualquer dúvida, estamos à disposição.'].filter(Boolean).join(' ');
}
// vendedores marcados na tela (caixinhas)
const vendsMarcados = t0 => { const box = document.getElementById('mdStartVends'); if (!box) return vendsStart(t0); return [...box.querySelectorAll('input[type=checkbox]:checked')].map(c => { const v = vendsU.find(x => x.uid === c.value) || vendsStart(t0).find(x => x.uid === c.value) || { uid: c.value, nome: c.dataset.nome || '' }; return { uid: v.uid, nome: v.nome || '' }; }); };
// prévia da mensagem acompanha o que a pessoa digita, antes de salvar
function previaStart() {
  const box = document.querySelector('.mdstart'); if (!box || !$('tkMods')) return; const t0 = tasks.find(x => x.id === $('tkMods').dataset.id); if (!t0) return;
  const tec = $('mdStartTec'), hot = $('mdStartHotel'), dt = $('mdStartData');
  const t = { ...t0, start: (dt && dt.value) || t0.start, startTec: tec ? tec.value : t0.startTec, startHotel: hot ? hot.checked : t0.startHotel, startVends: vendsMarcados(t0) };
  const p = box.querySelector('.mdmsg p'); if (p) p.textContent = msgStart(t);
  const a = box.querySelector('a.mdwa'); if (a) a.href = a.href.replace(/\?text=.*$/, '?text=' + encodeURIComponent(msgStart(t)));
  const n = box.querySelector('.mdvends summary b'); if (n) n.textContent = t.startVends.length ? juntaNomes(t.startVends.map(v => v.nome)) : 'Ninguém';
}
['input', 'change'].forEach(ev => document.addEventListener(ev, e => { if (e.target && (/^mdStart(Tec|Hotel|Data)$/.test(e.target.id || '') || e.target.closest && e.target.closest('#mdStartVends'))) previaStart(); }));
function startHtml(t, m, pode) {
  if (!temStart(m)) return ''; const ed = pode || admin, fone = dig(t.fone), pres = ehPresencial(t), dis = ed ? '' : ' disabled';
  const wa = t.start && fone.length >= 10 ? `<a class="mdwa" target="_blank" rel="noopener" href="https://wa.me/${fone.length <= 11 ? '55' + fone : fone}?text=${encodeURIComponent(msgStart(t))}">Avisar o cliente no WhatsApp</a>` : '';
  const vs = vendsDoUf(t), sel = new Set(vendsStart(t).map(v => v.uid)), nomes = vendsStart(t).map(v => v.nome);
  const extra = `${pres ? `<label><span>Técnicos enviados</span><input type="number" id="mdStartTec" min="0" max="20" step="1" inputmode="numeric" value="${esc(t.startTec || '')}" placeholder="0"${dis}></label>
    <label class="mdchk"><input type="checkbox" id="mdStartHotel"${t.startHotel !== false ? ' checked' : ''}${dis}><span>Pedir ao cliente a reserva do hotel</span></label>` : ''}
    <div class="mdvendsw"><span>Vendedores que acompanham${t.uf ? ' (atuam em ' + esc(String(t.uf).toUpperCase()) + ')' : ''}</span><details class="mdvends"><summary><b>${esc(nomes.length ? juntaNomes(nomes) : 'Ninguém')}</b><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary>
      <div id="mdStartVends" class="mdvendsbox">${vs.length ? vs.map(v => `<label class="mdchk"><input type="checkbox" value="${esc(v.uid)}" data-nome="${esc(v.nome)}"${sel.has(v.uid) ? ' checked' : ''}${dis}><span>${esc(v.nome)}</span></label>`).join('') : '<small>Nenhum vendedor atua no Estado deste cliente.</small>'}</div></details></div>`;
  const prev = t.start ? `<div class="mdmsg"><span>Mensagem para o cliente</span><p>${esc(msgStart(t))}</p></div>` : '';
  return `<div class="mdstart"><label><span>Data do start</span><input type="date" id="mdStartData" value="${esc(t.start || '')}"${dis}></label>${extra}${ed ? '<button type="button" data-mdstart="1">Salvar start</button>' : ''}${wa}${prev}<small>A data é a mesma do card, do Pré TASK e da Agenda. Os vendedores são avisados quando ela muda.</small></div>`;
}
// 1.13.7: setor Não se aplica neste cliente. Marca o próprio setor (mesmo antes de liberar) ou o ADM, com motivo
function naHtml(t, m) {
  if (m.pai) return ''; const na = naDe(t, m.id), quem = admin || podeMod(m);
  if (na) return `<div class="mdna on"><div><b>Não se aplica a este cliente</b><small>${esc(na.motivo || '')}${na.por ? ' · ' + esc(na.por) : ''}${na.em ? ' · ' + esc(fmtQ(na.em)) : ''}</small></div>${quem ? '<button type="button" data-mdna="0">Voltar a aplicar</button>' : ''}</div>`;
  if (!quem) return '';
  return `<details class="mdna"><summary>Este setor não se aplica a este cliente?</summary><div class="tkrow"><input id="mdNaMot" placeholder="Motivo (obrigatório). Ex.: cliente não usa integração" aria-label="Motivo"><button type="button" data-mdna="1">Marcar Não se aplica</button></div><small class="hint">O setor sai da conta para finalizar o TASK e da fila de Minhas tarefas.</small></details>`;
}
function pendHtml(t, m, pode) {
  const L = pendsDe(t, m.id), ab = L.filter(p => p.st !== 're'), re = L.filter(p => p.st === 're').slice(-5).reverse(), hj = hoje();
  const proc = pid => ((m.processos || []).find(p => p.id === pid) || {}).t || '';
  const fone = dig(t.fone), wa = p => p.com === 'Cliente' && fone.length >= 10 ? `<a class="mdwa" target="_blank" rel="noopener" href="https://wa.me/${fone.length <= 11 ? '55' + fone : fone}?text=${encodeURIComponent(`Olá${t.contato ? ' ' + t.contato : ''}! Para seguirmos com a implantação, ainda falta: ${p.txt}. Pode nos ajudar?`)}">Cobrar no WhatsApp</a>` : '';
  const linha = p => `<div class="mdpend${p.st === 're' ? ' re' : p.prazo && p.prazo < hj ? ' atr' : ''}"><div><div class="t">${esc(p.txt)}</div><div class="d">${esc(['Com ' + (p.com || 'Equipe interna'), p.prazo ? 'prazo ' + fmtD(p.prazo) : '', proc(p.pid) ? 'processo "' + proc(p.pid) + '"' : '', p.st === 're' ? 'resolvida em ' + fmtQ(p.resEm) + (p.resPor ? ' por ' + p.resPor : '') : 'aberta em ' + fmtQ(p.em) + (p.por ? ' por ' + p.por : '')].filter(Boolean).join(' · '))}</div></div>
    <div class="mdpendacts">${p.st === 're' ? '<span class="mdtag ok">Resolvida</span>' : `${wa(p)}${pode ? `<button type="button" data-pdres="${esc(p.id)}">Resolver</button>` : '<span class="mdtag wa">Aberta</span>'}`}</div></div>`;
  return `<div class="ptsec"><h5>Pendências<small>${ab.length ? ab.length + (ab.length > 1 ? ' abertas' : ' aberta') : 'nenhuma aberta'}</small></h5><div class="mdpends">
    ${ab.map(linha).join('')}${re.length ? `<div class="mdsub">Resolvidas recentemente</div>${re.map(linha).join('')}` : ''}${!L.length ? '<p class="hint">O que estiver travando o trabalho (dado que falta, retorno do banco, credencial da bandeira…) entra aqui, com quem está e o prazo.</p>' : ''}
    ${pode ? `<div class="mdpendnova"><input id="pdTxt" placeholder="O que está faltando? (ex.: cliente não enviou o modelo das maquininhas)" aria-label="Descrição da pendência" maxlength="300" data-ditar>
      <label>Com quem está<select id="pdCom">${PEND_COM.map(x => `<option>${esc(x)}</option>`).join('')}</select></label>
      <label>Prazo<input id="pdPrazo" type="date"></label>
      <label>Processo<select id="pdProc"><option value="">Nenhum em especial</option>${(m.processos || []).filter(p => !['fi', 'ne'].includes((procDe(t, m.id, p.id) || {}).st)).map(p => `<option value="${esc(p.id)}">${esc(p.t)}</option>`).join('')}</select></label>
      <button type="button" class="primary" data-pdadd="1">Abrir pendência</button>
      <p class="hint">Ligada a um processo, a pendência deixa o processo como Parado até ser resolvida.</p></div>` : ''}
  </div></div>`;
}
function diarioHtml(t, m) {
  const H = ((((t.mods || {})[m.id] || {}).hist) || []).slice().reverse(), mais = !!(diarioTudo[t.id + m.id]), vis = mais ? H : H.slice(0, 12);
  return `<div class="ptsec"><h5>Diário<small>histórico do módulo, com quem fez e quando</small></h5><div class="mddiario">
    <div class="mdnota"><textarea id="hNota" rows="2" maxlength="600" placeholder="Anote uma conversa, combinado ou situação (ex.: falei com o gerente, ele envia as fotos amanhã)" aria-label="Anotação no diário"></textarea><button type="button" data-hnota="1">Anotar</button></div>
    ${vis.length ? `<ul class="mdhist">${vis.map(h => `<li><time>${esc(fmtQ(h.em))}</time><span><b>${esc(h.por || '')}</b> ${esc(h.txt)}</span></li>`).join('')}</ul>` : '<p class="hint">Nada registrado ainda. Mudanças de status, liberações e pendências entram aqui sozinhas.</p>'}
    ${H.length > vis.length ? `<button type="button" class="linkbtn" data-hmais="1">Ver tudo (${H.length})</button>` : ''}
  </div></div>`;
}
const diarioTudo = {};
function fotoHtml(t, m, p, s, st, pode) {
  if (!exigeFoto(p) && !(s && s.foto && s.foto.aid)) return '';
  const f = s && s.foto && s.foto.aid ? s.foto : null, pede = pedeFoto && pedeFoto.id === t.id && pedeFoto.mid === m.id && pedeFoto.pid === p.id;
  const ins = (rot, cap, prim) => `<label class="mdfotobt${prim ? ' primary' : ''}">${ICO_CAM}<span>${rot}</span><input type="file" accept="image/*"${cap ? ' capture="environment"' : ''} data-fotoin="${esc(p.id)}"${pede ? ' data-fotofim="' + (pedeFoto.alvo === 'fr' ? 'fr' : '1') + '"' : ''} hidden></label>`;
  // 1.12.65: lixeira no canto da miniatura (dois toques). Processo finalizado que exige foto volta para Iniciado ao excluir
  if (f) return `<div class="mdfotook"><span class="mdfotow"><button type="button" class="mdfoto" data-fotover="${esc(f.aid)}" data-fotoleg="${esc(p.t + ' · foto de ' + (f.por || '') + ' em ' + fmtQ(f.em))}" aria-label="Ver foto de ${esc(p.t)}"><img data-fotoaid="${esc(f.aid)}" alt=""></button>${pode ? `<button type="button" class="mdfotolixo" data-fotodel="${esc(p.id)}" title="Excluir foto" aria-label="Excluir a foto de ${esc(p.t)}">${ICO_LIXO}</button>` : ''}</span><div><b>Foto anexada</b><small>${esc([f.por, fmtQ(f.em)].filter(Boolean).join(' · '))}</small>${pode ? ins('Trocar foto', false, false) : ''}</div></div>`;
  if (st === 'fi') return '';
  if (!pode) return '<div class="mdlkdica">Exige foto para finalizar.</div>';
  // 1.12.56: "Colar print" usa a imagem da área de transferência (print de tela, imagem copiada). Com o pedido de foto aberto, Ctrl+V também cola
  const colar = `<button type="button" class="mdfotobt" data-fotocolar="${esc(p.id)}"${pede ? ' data-fotofim="' + (pedeFoto.alvo === 'fr' ? 'fr' : '1') + '"' : ''} title="Cola a imagem copiada (print de tela). Também dá para usar Ctrl+V">${ICO_COLAR}<span>${pede ? (pedeFoto.alvo === 'fr' ? 'Colar print e continuar' : 'Colar print e finalizar') : 'Colar print'}</span></button>`;
  return `<div class="mdfotopede${pede ? ' ativo' : ''}"><span>${pede ? (pedeFoto.alvo === 'fr' ? 'Anexe a foto. Depois escreva a ressalva.' : 'Anexe a foto para finalizar este processo.') + ' <small class="mdcolardica">Ou cole um print com Ctrl+V.</small>' : 'Exige foto para finalizar.'}</span>${ins(pede ? (pedeFoto.alvo === 'fr' ? 'Tirar foto e continuar' : 'Tirar foto e finalizar') : 'Tirar foto', true, pede)}${ins(pede ? (pedeFoto.alvo === 'fr' ? 'Enviar arquivo e continuar' : 'Enviar arquivo e finalizar') : 'Enviar arquivo', false, false)}${colar}${pede ? '<button type="button" data-fotocanc="1">Cancelar</button>' : ''}</div>`;
}
// 1.12.64: excluir a foto do processo. Processo finalizado que exige foto não deixa excluir (só trocar)
const ICO_LIXO = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>';
const ICO_COLAR = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>';
// Imagem da área de transferência vira arquivo com nome (o envio reduz e grava como JPG)
const arqDoPrint = (blob, tipo) => new File([blob], 'print-' + new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '') + '.' + ((tipo || 'image/png').split('/')[1] || 'png'), { type: tipo || 'image/png' });
const ICO_CAM = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>';
/* ---------- Ficha do cliente no módulo (Etapa 2 do fluxo "um dado só") ----------
   Os campos do Pré TASK ligados a este setor (Parâmetros Pré TASK → Setores no TASK) aparecem lidos da ficha do card
   (tasks/{id}.ficha), que acompanha o último salvar final do Pré TASK. Só leitura nesta etapa: altera-se pelo Pré TASK (DADOS). */
const SP = () => window.sgSetoresPre;
let pedeFi = null; // { id, mid, k } enquanto o setor altera um dado do Pré TASK no módulo
function fichaLista(t, m) {
  if (!SP() || !CFG4) return null;
  const top = topDe(m) || m, L = SP().camposDoSetor(CFG4, MODS, top.id); if (!L.length) return null;
  return L.map(x => {
    const vals = SP().valoresNaFicha(t.ficha, x.c, x.dup, x.s);
    if (!t.ficha || vals.some(v => !v.vazio)) return { ...x, vals };
    const cab = cabDoCard(t, x.c); if (cab) return { ...x, vals: [{ k: null, rot: '', val: cab, vazio: false, cab: true }] };
    const na = naoSeAplicaFi(t, x); if (na) return { ...x, vals: [{ k: null, rot: '', val: 'Não se aplica (' + na + ')', vazio: false, na: true }] };
    return { ...x, vals };
  });
}
// 1.12.10.057: campo dos Parâmetros Pré TASK que repete o cabeçalho fixo (Data da Base, Data do Start, Modalidade, Tipo de Base…).
// No Pré TASK ele não aparece (o cabeçalho cobre), então a ficha não tem valor pela chave dele: vale o que foi lançado no cabeçalho.
const CAB_FI = [[/da[dt]a\s*(d[aoe]\s*)?base/i, t => fmtD(t.dataBase), 'Data da Base'], [/da[dt]a\s*(d[aoe]\s*)?start|in[ií]cio da implanta/i, t => fmtD(t.start), 'Data do Start'],
  [/tipo de start|modalidade/i, t => t.modalidade, 'Modalidade'], [/tipo de base|^\s*base\s*:?\s*$/i, null, 'Tipo de Base'], [/^\s*inclus[aã]o/i, null, 'Inclusão'],
  [/nome do posto/i, null, 'Nome do Posto'], [/nome da central/i, null, 'Nome da Central'], [/quantidade de filiais/i, null, 'Quantidade de Filiais'], [/potencial/i, null, 'Cliente Potencial + de 5 Unidades']];
function cabDoCard(t, c) {
  const r = CAB_FI.find(([re]) => re.test(c.label || '')); if (!r) return '';
  const l = (t.ficha && t.ficha.l) || {};
  return String(l[r[2]] || (r[1] ? r[1](t) || '' : '')).trim();
}
// Campo vazio que vem depois de uma pergunta Sim/Não do mesmo bloco respondida Não (ex.: Sistema Legado com "Vai ter Conversão?" Não):
// não foi preenchido porque não se aplica. Devolve o texto da pergunta e resposta, ou ''.
function naoSeAplicaFi(t, x) {
  if (x.c.tipo === 'simnao') return '';
  const cs = (x.s && x.s.campos) || [], i = cs.indexOf(x.c); if (i <= 0) return '';
  for (let j = i - 1; j >= 0; j--) {
    const q = cs[j]; if (q.tipo !== 'simnao' || !/\?\s*$/.test(q.label || '')) continue;
    const vs = SP().valoresNaFicha(t.ficha, q, false, x.s).filter(v => !v.vazio);
    return vs.length && vs.every(v => v.val === 'Não') ? String(q.label).trim() + ' Não' : '';
  }
  return '';
}
const nomeSetorFi = id => id === 'adm' ? 'Administrador' : ((MODS.secoes || []).find(x => x.id === id) || {}).titulo || id;
// Quem altera o dado do Pré TASK no módulo (Etapa 3): o setor marcado em "Quem altera depois" (Parâmetros Pré TASK), com o
// módulo liberado e o usuário do setor (podeEditar); o ADM altera todos. Listas e multi condicional continuam pelo Pré TASK.
const podeFi = (t, m, x) => !!t.ficha && SP().editavel(x.c) && (admin || (x.altera === (topDe(m) || m).id && podeEditar(t, m)));
const isoFi = v => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/) || String(v || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return !m ? '' : m[1].length === 4 ? `${m[1]}-${m[2]}-${m[3]}` : `${m[3]}-${m[2]}-${m[1]}`; };
const mostraFi = (c, v) => c.tipo === 'data' && /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? fmtD(v) : String(v ?? '');
function campoFi(c, v) {
  const at = 'data-fival aria-label="' + esc(c.label) + '"';
  if (c.tipo === 'simnao') return `<select ${at}>${['', 'Sim', 'Não'].map(o => `<option${o === v ? ' selected' : ''}>${o}</option>`).join('')}</select>`;
  if (c.tipo === 'opcoes') { const ops = String(c.opcoes || '').split(/[,;\n]/).map(o => o.trim()).filter(Boolean); if (v && !ops.includes(v)) ops.unshift(v); return `<select ${at}><option value=""></option>${ops.map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`; }
  if (c.tipo === 'textolongo') return `<textarea rows="3" ${at}>${esc(v)}</textarea>`;
  if (c.tipo === 'data') return `<input type="date" ${at} value="${esc(isoFi(v))}">`;
  return `<input ${at} value="${esc(v)}"${c.tipo === 'numero' ? ' inputmode="decimal"' : ''}>`;
}
function fichaHtml(t, m) {
  const L = fichaLista(t, m); if (!L) return '';
  const top = topDe(m) || m, fmtQ2 = ms => new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  const aberto = v => pedeFi && pedeFi.id === t.id && pedeFi.mid === m.id && pedeFi.k === v.k;
  // 1.12.10.055 (pedido do Diego): mostra todos os campos ligados ao setor, preenchidos ou não (1.12.10.058: só os do setor)
  const mostra = () => true, vis = L;
  const dd = (x, v) => {
    const ed = v.k && podeFi(t, m, x), aqui = ed && pedeFi && pedeFi.id === t.id && pedeFi.mid === m.id && pedeFi.k === v.k;
    if (aqui) return `<dd class="mdfied" data-fik="${esc(v.k)}">${v.rot ? `<small>${esc(v.rot)}</small>` : ''}${campoFi(x.c, v.val)}<span class="mdfibt"><button type="button" class="primary" data-fiok="${esc(v.k)}">Salvar</button><button type="button" data-ficanc="1">Cancelar</button></span><em class="mdfialt">Vale para todos os setores e para o Pré TASK. O valor de antes fica no diário.</em></dd>`;
    const a = v.alt ? `<em class="mdfimud">Alterado por ${esc(v.alt.por || '')}${v.alt.setor ? ' (' + esc(nomeSetorFi(v.alt.setor)) + ')' : ''}${v.alt.em ? ' em ' + esc(fmtQ2(v.alt.em)) : ''} · antes: ${esc(mostraFi(x.c, v.alt.antes) || 'vazio')}</em>` : '';
    return `<dd>${v.rot ? `<small>${esc(v.rot)}</small>` : ''}<span${v.vazio || v.na ? ' class="mdfivazio"' : ''}>${v.vazio ? 'Não preenchido' : esc(mostraFi(x.c, v.val))}</span>${ed ? `<button type="button" class="mdfibtalt" data-fialt="${esc(v.k)}" aria-label="${v.vazio ? 'Preencher' : 'Alterar'} ${esc(x.c.label)}${v.rot ? ' ' + esc(v.rot) : ''}">${v.vazio ? 'Preencher' : 'Alterar'}</button>` : ''}${a}</dd>`;
  };
  const corpo = !t.ficha ? `<p class="hint">${pronto(t) ? 'A ficha deste card ainda está sendo montada a partir do Pré TASK. Abra de novo em instantes.' : 'O Pré TASK ainda não foi lançado: os dados chegam aqui no salvar final.'}</p>`
    : !vis.length ? '<p class="hint">Nenhum campo do Pré TASK está ligado a este setor.</p>'
    : `<dl class="mdficha">${vis.map(x => `<div class="mdfi"><dt>${esc(x.c.label)}</dt>${x.vals.filter(v => mostra(x, v)).map(v => dd(x, v)).join('')}${x.altera !== top.id ? `<em class="mdfialt" title="Quem altera depois do lançamento (Parâmetros Pré TASK)">altera: ${esc(x.altera === 'adm' ? 'só o Administrador' : nomeSetorFi(x.altera))}</em>` : ''}</div>`).join('')}</dl>`;
  const quando = t.ficha && t.ficha.em ? fmtQ2(t.ficha.em) : '';
  return `<div class="ptsec mdfichasec"><h5>Dados do Pré TASK<small>${t.ficha ? `ficha do cliente${quando ? ' · ' + esc(quando) : ''}${t.ficha.por ? ' · ' + esc(t.ficha.por) : ''}` : ''}</small></h5>${corpo}</div>`;
}
// Setor alterou um dado do Pré TASK no módulo: grava na ficha do card (vale para todos) e anota no diário do módulo
async function salvarFi(k) {
  const id = $('tkMods').dataset.id, mid = $('tkMods').dataset.mid, t = tasks.find(x => x.id === id), m = (MODS.secoes || []).find(x => x.id === mid);
  if (!t || !m || !t.ficha) return;
  const x = (fichaLista(t, m) || []).find(y => y.vals.some(v => v.k === k)), v = x && x.vals.find(y => y.k === k);
  if (!x || !v || !podeFi(t, m, x)) { dmsg('Só o setor responsável altera este dado.'); return; }
  const el = document.querySelector('#tkMods [data-fival]'); let novo = el ? String(el.value || '').trim() : '';
  if (!novo) { dmsg('Preencha o valor.'); if (el) sgFalta(el); return; }
  if (novo === String(v.val || '')) { pedeFi = null; return formMods(id, mid); }
  const top = topDe(m) || m, por = perfil.nome || perfil.email;
  const ficha = SP().alterarFicha(t.ficha, v, novo, { por, uid: perfil.uid, setor: top.id });
  const nota = `alterou ${x.c.label}${v.rot ? ' (' + v.rot + ')' : ''} do Pré TASK: ${mostraFi(x.c, v.val) || 'vazio'} → ${mostraFi(x.c, novo)}.`;
  pedeFi = null;
  const ok = await salvarMods(id, () => {}, mid, nota, { ficha });
  if (ok) dmsg('Dado alterado. Vale para todos os setores e aparece no Pré TASK.');
}
// Finalizar travado por dado exigido: avisa, abre o campo que falta e marca em vermelho
function pedirDados(id, mid, pp, fd) {
  const nomes = fd.map(f => f.c.label).join(', ');
  const f0 = fd[0], t = tasks.find(x => x.id === id) || {}, m = (MODS.secoes || []).find(x => x.id === mid);
  if (f0.x) { const v = f0.x.vals.find(y => y.k); if (v && m && podeFi(t, m, f0.x)) { pedeFi = { id, mid, k: v.k }; formMods(id, mid); } else formMods(id, mid); }
  dmsg(`Para finalizar "${pp.t}", preencha e salve: ${nomes}.`);
  const el = f0.x ? document.querySelector('#tkMods [data-fival]') || document.querySelector('#tkMods .mdfichasec') : document.querySelector(`#mdDados [data-pk="${CSS.escape(f0.c.k)}"]`);
  if (el && window.sgFalta) sgFalta(el, { msg: 'Falta preencher: ' + f0.c.label + '.' }); else if (el) el.scrollIntoView({ block: 'center' });
}
// No formulário do setor, o campo exigido diz qual processo ele trava
function notasExige(m, box) {
  (m.campos || []).filter(c => c.exige).forEach(c => {
    const el = box.querySelector(`[data-pk="${CSS.escape(c.k)}"]`), lab = el && (el.closest('.ptf') || el.parentElement); if (!lab || lab.querySelector('.mdexnota')) return;
    const p = c.exige === '*' ? null : (m.processos || []).find(x => x.id === c.exige); if (c.exige !== '*' && !p) return;
    const n = document.createElement('small'); n.className = 'mdexnota'; n.textContent = p ? 'Exigido para finalizar: ' + p.t : 'Exigido para finalizar os processos deste módulo';
    lab.appendChild(n);
  });
}
// 1.12.10.059 (pedido do Diego): Status e datas do Pré TASK em todos os setores, logo abaixo do Liberado. Só leitura:
// altera-se no Pré TASK (DADOS → Status e datas).
function statusSetorHtml(t) {
  const st = !parado(t) && !pronto(t) ? 'Em preparação' : STATUS[statusDe(t)] || '', p = propostaDe(t), rc = t.respCadastro || {};
  const ro = (l, v, sub, html) => `<div class="ptf"><span>${esc(l)}</span><div class="ptro">${html || (v ? esc(v) : '<small>não informado</small>')}${sub ? `<small>${esc(sub)}</small>` : ''}</div></div>`;
  // 1.12.11.006: nome e e-mail do responsável em linhas próprias (o e-mail quebra), para não estourar o campo
  const quem = (n, e) => (n || e) ? `<span class="ptquem">${n ? `<span>${esc(n)}</span>` : ''}${e ? `<span class="ptmail" title="${esc(e)}">${esc(e)}</span>` : ''}</span>` : '';
  const cad = quem(rc.nome || (t.ficha && t.ficha.por) || '', rc.email);
  const prop = direto(t) && !p ? ro('Origem', 'Cadastro direto no TASK', 'sem proposta e sem contrato') : ro('Responsável pela Proposta', '', p ? 'elaborou e enviou a proposta' : '', p ? quem(p.vendedor, p.vendedorEmail) : '');
  return `<div class="ptsec mdstatus"><h5>Contatos, status e datas<small>do Pré TASK · só leitura</small></h5><div class="ptgrid">
    ${ro('Status do TASK', st, 'automático: muda conforme os setores trabalham')}${ro('Modalidade de Implantação', rotMod(t))}${ro('Data do Start', fmtD(t.start))}${ro('Data da Base', fmtD(t.dataBase))}
    ${ro('Responsável pelo Cadastro', '', '', cad)}${prop}</div>${contatosSetorHtml(t, p)}</div>`;
}
// 1.12.10.059: todos os contatos do cliente, juntos (Dados gerais do card, Pré TASK por bloco, proposta e CRM). Nome repetido entra uma vez.
const nomePessoaFi = t => (/\bnome\b/.test(t) && !/empresa|fantasia|raz[aã]o|posto|filial|central|bandeira|banco|social|m[aã]e|pai\b/.test(t)) || (/^respons[aá]vel\b/.test(t) && !/telefone|whats|celular|\bfone\b|e-?mail|cpf|cargo|legal\b/.test(t));
const foneFi = t => /telefone|whats|celular|\bfone\b/.test(t), emailFi = t => /e-?mail/.test(t);
const curtoFi = t => /cont[aá]bil|contador/i.test(t) ? 'Contador' : /respons[aá]vel legal/i.test(t) ? 'Responsável legal' : /t[eé]cnico/i.test(t) ? 'Contato técnico' : /financ/i.test(t) ? 'Financeiro' : /boleto/i.test(t) ? 'Boleto' : /\btef\b|\bpix\b/i.test(t) ? 'TEF / PIX' : String(t || '').length > 26 ? String(t).slice(0, 24) + '…' : String(t || '');
function contatosDoCard(t, p) {
  const L = [], add = (nome, fone, email, origem) => {
    nome = String(nome || '').replace(/\s+/g, ' ').trim(); if (!nome || /[@.]/.test(nome) || /mesma da central/i.test(nome)) return; // nome com @ ou ponto (e-mail) não vira contato
    const k = nome.toLowerCase(), fd = dig(fone).replace(/^55(?=\d{10,11}$)/, ''), em = String(email || '').trim().toLowerCase(), ja = L.find(x => x.k === k);
    if (ja) { if (!ja.fone && fd.length >= 10) ja.fone = fd; if (!ja.email && em.includes('@')) ja.email = em; if (origem && !ja.origens.includes(origem)) ja.origens.push(origem); return; }
    L.push({ k, nome, fone: fd.length >= 10 ? fd : '', email: em.includes('@') ? em : '', origens: origem ? [origem] : [] });
  };
  add(t.contato, t.fone, t.email, 'Contato do posto');
  const f = t.ficha;
  if (f && CFG4 && SP()) (CFG4.secoes || []).forEach(s => {
    const cs = (s.campos || []).filter(c => c.show !== false), val = c => (SP().valoresNaFicha(f, c, false, s).find(v => !v.vazio) || {}).val || '';
    const nomes = cs.filter(c => nomePessoaFi(String(c.label || '').toLowerCase()) && val(c)); if (!nomes.length) return;
    const fo = cs.find(c => (c.tipo === 'telefone' || foneFi(String(c.label || '').toLowerCase())) && dig(val(c)).length >= 10), em = cs.find(c => (c.tipo === 'email' || emailFi(String(c.label || '').toLowerCase())) && val(c).includes('@'));
    nomes.forEach((c, j) => add(val(c), j || !fo ? '' : val(fo), j || !em ? '' : val(em), curtoFi(s.titulo)));
  });
  // Blocos do Pré-Contrato guardados com o nome do bloco na frente (ex.: "Financeiro · Nome do contato")
  if (f && f.l) { const G = {}; Object.entries(f.l).forEach(([k, v]) => { const m = k.match(/^(Financeiro|Contador|Boleto) · (.+)$/); if (m) (G[m[1]] = G[m[1]] || []).push([m[2].toLowerCase(), String(v)]); });
    Object.entries(G).forEach(([g, kv]) => { const n = kv.find(([k]) => nomePessoaFi(k)); if (n) add(n[1], (kv.find(([k, v]) => foneFi(k) && dig(v).length >= 10) || [])[1], (kv.find(([k, v]) => emailFi(k) && v.includes('@')) || [])[1], g); }); }
  if (p && p.contato) add(p.contato, p.waCli || p.fone, p.email, 'Proposta');
  try { if (window.crmContatosDe) window.crmContatosDe(dig(t.cnpj), t.razao || t.apelido).forEach(x => add(x.nome, x.fone, x.email, 'CRM' + (x.cargo ? ' · ' + x.cargo : ''))); } catch (e) {}
  return L;
}
function contatosSetorHtml(t, p) {
  const L = contatosDoCard(t, p);
  const wa = d => `https://wa.me/${d.length <= 11 ? '55' + d : d}`;
  const corpo = !L.length ? '<p class="hint" style="margin:0">Nenhum contato informado no Pré TASK, na proposta ou nos Dados gerais.</p>'
    : `<ul class="mdctts">${L.map(c => `<li><div><b>${esc(c.nome)}</b><small>${esc(c.origens.join(' · '))}</small></div><div class="mdctt-d">${c.fone ? `<a href="${esc(wa(c.fone))}" target="_blank" rel="noopener" title="Abrir no WhatsApp">${esc(fmtFoneCt(c.fone))}</a>` : ''}${c.email ? `<span>${esc(c.email)}</span>` : ''}${!c.fone && !c.email ? '<small>sem telefone nem e-mail</small>' : ''}</div></li>`).join('')}</ul>`;
  return `<div class="mdcttsec"><b class="mdctt-t">Contatos (${L.length})</b>${corpo}</div>`;
}
const fmtFoneCt = d => d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d;
/* 1.12.11.003 (pedido do Diego): na tela Módulos, comum a todos os setores, o grupo "Do cliente · todos os setores" no fim do menu:
   Proposta, Contratos e Termos e Anexos, as mesmas informações de "Dos passos anteriores" do Pré TASK. Só leitura; nada é gravado.
   O item abre no lugar da tela do setor (mid = 'cli:prop' | 'cli:ct' | 'cli:anx') */
const OLHO_SVG = '<svg class="icover" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
function navCli(t, cli) {
  const p = propostaDe(t), ok = '<span class="dgm ok" title="Completo">✓</span>', vazio = '<span class="dgm vazio"></span>';
  const it = (k, tit, ic, marca) => `<button type="button" class="dgnav" data-md="cli:${k}" aria-selected="${cli === k}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[ic]}</svg><span>${esc(tit)}</span>${marca}</button>`;
  return `<span class="mdcligt">Do cliente · todos os setores</span>${it('prop', 'Proposta', 'lista', p ? ok : vazio)}${it('ct', 'Contratos e Termos', 'lista', p && p.ctAceitoEm ? ok : vazio)}${it('anx', 'Anexos', 'clipe', `<small class="mdn" data-mdanxn>${anxCont[t.id] != null ? anxCont[t.id] : ''}</small>`)}`;
}
const anxCont = {};
async function anexosDoCard(t) {
  const p = propostaDe(t), pid = t.propostaId || (p && p.id) || '';
  let e4 = t.pre4 || null; if (pid) try { const r = await F.getDoc(F.doc(db, 'propostas', pid, 'etapa4', 'dados')); if (r.exists()) e4 = r.data(); } catch (e) {}
  const fils = (e4 && e4.pre && e4.pre.filiais) || (t.central && t.central.filiais) || [];
  const itens = await window.SgAnexos.listar(F, db, { pid, tid: t.id, valores: (e4 && e4.valores) || null, filiais: fils, setores: Object.fromEntries((MODS.secoes || []).map(x => [x.id, x.titulo || ''])) });
  anxCont[t.id] = itens.length; const n = document.querySelector(`#tkMods[data-id="${CSS.escape(t.id)}"] [data-mdanxn]`); if (n) n.textContent = itens.length;
  return { itens, fils };
}
const roCli = (l, v) => `<div class="ptf"><span>${esc(l)}</span><div class="ptro">${v || '<small>—</small>'}</div></div>`;
const tsTxt = ts => ts && ts.toDate ? ts.toDate().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
const brlCli = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
async function propostaPdfBlob(pid) {
  const snap = await F.getDoc(F.doc(db, 'propostas', pid, 'arquivo', 'pdf')); if (!snap.exists()) throw new Error('PDF não encontrado');
  const bin = atob(snap.data().b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: 'application/pdf' });
}
async function mostrarCli(t, cli) {
  const corpo = document.querySelector('#tkMods .dgcorpo'); if (!corpo) return;
  window.PtCampos && window.PtCampos.estilos();
  const p = propostaDe(t), sem = txt => `<p class="ptnote">${esc(txt)}</p>`;
  const cab = (tit, sub) => `<div class="mdtopo"><h4>${esc(tit)}<small>${esc(sub)}</small></h4></div>`;
  if (cli === 'prop') {
    if (!p) { corpo.innerHTML = cab('Proposta', 'do cliente · todos os setores') + sem(direto(t) ? 'Cadastro direto no TASK: a proposta não se aplica.' : 'Sem proposta aprovada vinculada a este card.'); return; }
    corpo.innerHTML = cab('Proposta', 'valores da proposta só para leitura · todos os setores') + `<div class="ptsec"><h5>Proposta nº ${esc(p.numero || '')}</h5><div class="ptgrid">
      ${roCli('Cliente', esc(p.cliente))}${roCli('CNPJ', esc(fmtCnpj(p.cnpj)))}${roCli('Cidade', esc(p.cidade))}${roCli('Contato', esc(p.contato))}${roCli('Vendedor', esc(p.vendedor))}
      ${window.PtCampos && window.PtCampos.resumoFin ? '' : roCli('Licenças', brlCli(p.totLic)) + roCli('Mensalidade', brlCli(p.totMen)) + (p.implantacao === 'Remota' ? roCli('Implantação', 'Remota (sem custo)') : roCli('Deslocamento', brlCli(p.totDes)))}
      ${roCli('Aprovada por', p.aprovadoNome ? esc(p.aprovadoNome) + (p.aprovadoCargo ? ' (' + esc(p.aprovadoCargo) + ')' : '') + `<small>${esc(tsTxt(p.aprovadoEm))}</small>` : '')}
      <div class="ptbtns full"><button type="button" class="verprop" data-mdcli="pver">${OLHO_SVG}Visualizar proposta</button><button type="button" data-mdcli="ppdf">Ver proposta (PDF)</button></div></div></div>${window.PtCampos && window.PtCampos.resumoFin ? window.PtCampos.resumoFin(p) : ''}`; // 1.12.15.005: Resumo financeiro Revenda e Argo, como na Pré TASK
    corpo.onclick = ev => { const b = ev.target.closest('[data-mdcli]'); if (!b) return;
      if (b.dataset.mdcli === 'ppdf') return verProposta(p.id, b);
      if (b.dataset.mdcli === 'pver') return verArquivo('Proposta nº ' + (p.numero || ''), p.cliente || 'Proposta do cliente', async () => ({ blob: await propostaPdfBlob(p.id), nome: 'Proposta ' + (p.numero || '') + '.pdf' }), { direto: true }); };
    return;
  }
  if (cli === 'ct') {
    if (!p) { corpo.innerHTML = cab('Contratos e Termos', 'do cliente · todos os setores') + sem(direto(t) ? 'Cadastro direto no TASK: o contrato não se aplica.' : 'Sem proposta aprovada vinculada a este card.'); return; }
    corpo.innerHTML = cab('Contratos e Termos', 'contrato e termos aceitos ficam só para leitura · todos os setores') + `<div class="ptsec"><h5>Aceite do contrato</h5><div class="ptgrid">
      ${p.ctAceitoEm ? '' : `<p class="ptnote full">${p.ctEm ? 'Contrato enviado, aguardando o aceite do cliente.' : 'Contrato ainda não gerado.'}</p>`}
      ${roCli('Aceito por', esc(p.ctAceitoNome))}${roCli('CPF', esc(p.ctAceitoCpf))}${roCli('Cargo', esc(p.ctAceitoCargo))}${apvDe(p) ? roCli('Assinado na Aprovei em', esc(window.sgAprovei.dataBr(apvDe(p).assinadoEm))) : roCli('Data do aceite', esc(tsTxt(p.ctAceitoEm)))}
      ${temCt(p) ? `<div class="ptbtns full"><button type="button" class="verprop" data-mdcli="cver">${OLHO_SVG}Visualizar contrato</button><button type="button" data-mdcli="cpdf">Ver contrato (PDF)</button></div>` : ''}</div></div><div id="mdCliTermos"><p class="hint">Carregando os termos…</p></div>`;
    let termos = [];
    corpo.onclick = ev => { const b = ev.target.closest('[data-mdcli],[data-mdtv],[data-mdtp]'); if (!b) return;
      if (b.dataset.mdcli === 'cpdf') return verContrato(p.id, b);
      if (b.dataset.mdcli === 'cver') return window.sgVerContratoTela(p.id, p);
      const tm = termos[+(b.dataset.mdtv ?? b.dataset.mdtp)]; if (!tm || !window.TermoPix) return;
      const tipo = tm.tipo || (String(tm.origem || '').split('|')[2] === 'gpos' ? 'gpos' : 'tef'), nome = (tipo === 'gpos' ? 'Termo de adesao PIX PDV movel - ' : 'Termo de adesao PIX TEF - ') + String((tm.cliente && tm.cliente.razao) || 'cliente').replace(/[\\/:*?"<>|]/g, '') + '.pdf';
      if (b.dataset.mdtv != null) return verArquivo(window.TermoPix.nomeTermo({ tipo }), [(tm.cliente && tm.cliente.razao), tm.cliente && tm.cliente.cnpj].filter(Boolean).join(' · ') || 'Termo do cliente', async () => ({ blob: window.TermoPix.pdf(tm).output('blob'), nome }), { direto: true });
      try { const url = URL.createObjectURL(window.TermoPix.pdf(tm).output('blob')); window.open(url, '_blank'); setTimeout(() => URL.revokeObjectURL(url), 120000); } catch (e) { dmsg('Não foi possível gerar o PDF do termo agora.'); } };
    try {
      const q = await F.getDocs(F.query(F.collection(db, 'termosPix'), F.where('pid', '==', p.id)));
      const fils = (t.central && t.central.filiais) || [], j = x => +((String(x.origem || '').split('|')[1] || '').match(/^f(\d+)__/) || [0, 0])[1];
      termos = q.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => j(a) - j(b));
      const box = $('mdCliTermos'); if (!box) return;
      box.innerHTML = !termos.length ? '<div class="ptsec"><h5>Termos do TEF / PIX</h5><div class="ptgrid"><p class="ptnote full">Nenhum termo gerado para este cliente.</p></div></div>' : termos.map((tm, i) => {
        const tipo = tm.tipo || (String(tm.origem || '').split('|')[2] === 'gpos' ? 'gpos' : 'tef'), f = fils[j(tm)] || {}, a = tm.aceitoEm && tm.aceite;
        const sub = fils.length > 1 ? [f.cod, f.razao || (tm.cliente && tm.cliente.razao)].filter(Boolean).join(' · ') : '';
        return `<div class="ptsec"><h5>${esc(window.TermoPix ? window.TermoPix.nomeTermo({ tipo }) : 'Termo do PIX')}${sub ? `<small>${esc(sub)}</small>` : ''}</h5><div class="ptgrid">
          ${a ? '' : '<p class="ptnote full">Aguardando a assinatura do cliente.</p>'}${roCli('Assinado por', a ? esc(tm.aceite.nome) : '')}${roCli('CPF', a ? esc(tm.aceite.cpf) : '')}${roCli('Situação', a ? 'Assinado' : 'Aguardando assinatura')}${roCli('Data da assinatura', a ? esc(tsTxt(tm.aceitoEm) || (window.TermoPix ? window.TermoPix.dataHora(tm.aceite) : '')) : '')}
          <div class="ptbtns full"><button type="button" class="verprop" data-mdtv="${i}">${OLHO_SVG}Visualizar termo</button><button type="button" data-mdtp="${i}">Ver termo (PDF)</button></div></div></div>`; }).join('');
    } catch (e) { const box = $('mdCliTermos'); if (box) box.innerHTML = '<div class="ptsec"><h5>Termos do TEF / PIX</h5><div class="ptgrid"><p class="ptnote full">Não foi possível carregar os termos agora.</p></div></div>'; }
    return;
  }
  // Anexos: os mesmos do Pré TASK (proposta e card), com a filial do campo na Central
  if (!window.SgAnexos) { corpo.innerHTML = cab('Anexos', 'do cliente · todos os setores') + sem('Não foi possível carregar os anexos. Atualize o app.'); return; }
  window.SgAnexos.estilos();
  corpo.innerHTML = cab('Anexos', 'todos os arquivos do cliente, em um só lugar · só leitura · todos os setores') + '<div id="mdCliAnx"><p class="hint">Carregando os anexos…</p></div>';
  const { itens, fils } = await anexosDoCard(t);
  const box = $('mdCliAnx'); if (!box) return;
  box.innerHTML = window.SgAnexos.html(itens, { filiais: fils }); window.SgAnexos.ligar(box, F, db, itens, dmsg);
}
// Fotos do TeamViewer (teamviewer.js): botão no card e no topo dos Módulos, as mesmas fotos do Pré TASK
const chaveTv = t => t.propostaId || t.id;
const ctxTv = t => ({ F, db, perfil, chave: chaveTv(t), nome: nomeCard(t).nome, pode: podeCriar && !soConsulta(), filiais: ((t.central && t.central.filiais) || []).map(f => rotFil(t, f).cod).filter(Boolean),
  // fotos já anexadas nos processos de TeamViewer / AnyDesk: só consulta
  procs: (MODS.secoes || []).flatMap(m => (m.processos || []).map(p => ({ m, p, s: acessoTipo(p) ? procDe(t, m.id, p.id) : null }))).filter(x => x.s && x.s.foto && x.s.foto.aid)
    .map(({ m, p, s }) => ({ aid: s.foto.aid, titulo: p.t, sub: [m.titulo, s.foto.por, fmtQ(s.foto.em)].filter(Boolean).join(' · '), id: (s.acesso && s.acesso.id) || '', carregar: () => fotoDe(t.id, s.foto.aid) })) });
const abrirTv = id => { const t = tasks.find(x => x.id === id); if (t && window.sgTeamViewer) window.sgTeamViewer.abrir(ctxTv(t)); };
function formMods(id, mid) {
  const t = tasks.find(x => x.id === id); if (!t) return;
  // Sem os módulos publicados (nem do servidor, nem a cópia do aparelho): não mostra os processos de fábrica no lugar deles
  if (modsFonte === 'padrao') { abrirDlg('mods', 'Módulos · ' + (t.apelido || t.razao || ''), `<div class="dgwrap" id="tkMods" data-id="${esc(id)}" data-mid="${esc(mid || '')}"><p class="hint" style="padding:16px">Carregando os processos publicados em Parâmetros Módulos TASK…</p></div>`); return; }
  const L = MODS.secoes || [], ordem = []; L.filter(m => !m.pai).forEach(m => { ordem.push(m); L.filter(x => x.pai === m.id).forEach(x => ordem.push(x)); });
  const cli = String(mid || '').startsWith('cli:') ? mid.slice(4) : ''; // 1.12.11.003: Proposta / Contratos e Termos / Anexos (Do cliente)
  const m = ordem.find(x => x.id === mid) || ordem[0]; if (pedeLink && (pedeLink.id !== id || !m || pedeLink.mid !== m.id)) pedeLink = null; if (pedeFoto && (pedeFoto.id !== id || !m || pedeFoto.mid !== m.id)) pedeFoto = null; if (pedeNe && (pedeNe.id !== id || !m || pedeNe.mid !== m.id)) pedeNe = null; if (pedeFr && (pedeFr.id !== id || !m || pedeFr.mid !== m.id)) pedeFr = null; if (pedePerg && (pedePerg.id !== id || !m || pedePerg.mid !== m.id)) pedePerg = null; if (pedeFi && (pedeFi.id !== id || !m || pedeFi.mid !== m.id)) pedeFi = null; if (!m) { abrirDlg('mods', 'Módulos', '<p class="hint">Nenhum módulo configurado. O administrador cria em Administração → Parâmetros Módulos TASK.</p>'); return; }
  const d = dlg(), top = d.open ? d.scrollTop : 0;
  const nav = x => { const c = contaMod(t, [x]), e = x.pai ? null : estadoMod(t, x); return `<button type="button" class="dgnav${x.pai ? ' sub' : ''}" data-md="${esc(x.id)}" aria-selected="${!cli && x.id === m.id}">${iconeDe(x.titulo)}<span>${esc(x.titulo)}${e ? `<em class="mdest ${e.k}">${esc(e.txt)}</em>` : ''}</span><small class="mdn${c.pa.length ? ' pa' : c.ne ? ' ne' : c.tot && c.f === c.tot ? ' ok' : ''}"${c.ne ? ` title="${esc(txtNe(c.ne))}"` : ''}>${c.f}/${c.tot}${c.ne ? ' +' + c.ne : ''}</small></button>`; };
  const c = contaMod(t, [m]), pct = c.tot ? Math.round(c.f * 100 / c.tot) : 0, dados = ((t.mods || {})[m.id] || {}).dados || {};
  const fmtDia = ms => ms ? new Date(ms).toLocaleDateString('pt-BR') : '';
  const prazo = p => { const d = prazoDe(t, p); return d ? 'prazo ' + fmtD(d) : ''; };
  const pode = podeEditar(t, m), lib = liberacao(t, m), pend = (m.processos || []).filter(p => { const s = procDe(t, m.id, p.id); return (!s || (s.st !== 'fi' && s.st !== 'ne')) && !semFoto(t, m.id, p); }).length;
  const meta = (p, s) => { const st = s ? s.st : 'ni'; const quem = s && s.por ? ' · ' + s.por : ''; const txt = st === 'fi' ? `${s.ress ? 'Finalizado com ressalvas' : 'Finalizado'} em ${fmtDia(s.em)}${quem}` : st === 'pa' ? `Parado desde ${fmtDia(s.desde || s.em)}${quem}` : st === 'ne' ? `Não se aplica em ${fmtDia(s.desde || s.em)}${quem}` : st === 'in' ? `Iniciado em ${fmtDia(s.desde || s.em)}${quem}` : 'Não iniciado'; return [txt, p.resp ? 'resp.: ' + p.resp : '', prazo(p)].filter(Boolean).join(' · '); };
  window.PtCampos && window.PtCampos.estilos();
  abrirDlg('mods', 'Módulos · ' + (t.apelido || t.razao || ''), `<div class="dgwrap" id="tkMods" data-id="${esc(id)}" data-mid="${esc(m.id)}">${avisoFabrica()}
    <nav class="dgmenu" aria-label="Módulos">${ordem.map(nav).join('')}${navCli(t, cli)}</nav>
    <div class="dgcorpo">
      <div class="mdtopo"><h4>${esc(m.titulo)}${m.pai ? `<small>etapa de ${esc((L.find(x => x.id === m.pai) || {}).titulo || '')}</small>` : ''}</h4><span class="hint">${c.f} de ${c.tot} processos finalizados${c.ne ? ` · <b class="mdnetxt">${txtNe(c.ne)}</b>` : ''}</span></div>
      <div class="tkprog"><span style="width:${pct}%"></span>${c.ne ? `<span class="ne" style="width:${c.ne * 100 / c.tot}%"></span>` : ''}</div>
      ${window.sgDespBloco && ehModStart(m) ? `<div id="mdDesp">${window.sgDespBloco('task', t.id, { nome: t.apelido || t.razao || '', cidade: t.cidade || '', cnpj: dig(t.cnpj), mod: m.id, modNome: m.titulo || '' })}</div>` : ''}
      ${libHtml(t, m, lib)}
      ${statusSetorHtml(t)}
      ${startHtml(t, m, pode)}
      ${pode ? '' : podeMod(m) && !lib.ok ? '' : `<p class="mdro">Só o setor ${esc(topDe(m).titulo)} altera este módulo. Você pode acompanhar.</p>`}
      ${fichaHtml(t, m)}
      ${naHtml(t, m)}
      ${camposModVis(t, m).length ? `<div class="ptsec"><h5>${fichaLista(t, m) ? 'Dados do setor' : 'Dados'}</h5><div class="ptgrid" id="mdDados">${window.PtCampos ? window.PtCampos.camposHtml(camposModVis(t, m), '', dados, {}) : ''}${pode ? '<div class="ptbtns full"><button type="button" class="primary" data-mdsalvar="1">Salvar dados</button></div>' : ''}</div></div>` : ''}
      <div class="ptsec"><h5>Processos</h5><div class="mdprocs">${(() => { const linha = p => { const s = procDe(t, m.id, p.id), st = s ? s.st : 'ni'; const lk = exigeLink(m, p), lkUrl = lk ? ((s && s.link) || (linkBaseDe(t) || {}).url || '') : '', pede = lk && pedeLink && pedeLink.id === id && pedeLink.mid === m.id && pedeLink.pid === p.id; return `<div class="mdproc" data-pid="${esc(p.id)}"><div><div class="t">${esc(p.t)}</div><div class="d">${esc(meta(p, s))}</div>${fotoHtml(t, m, p, s, st, pode)}${acessoHtml(t, m, p, s, pode)}${pergHtml(t, m, p, s, st, pode)}${lk && st === 'fi' && lkUrl && !pede ? `<div class="mdlink"><span>Link da base:</span> <a href="${esc(lkUrl)}" target="_blank" rel="noopener">${esc(lkUrl)}</a>${pode ? `<button type="button" data-lkalt="${esc(p.id)}">Alterar</button>` : ''}</div>` : ''}${lk && !pede && st !== 'fi' ? `<div class="mdlkdica">Para finalizar, informe o link da base.</div>` : ''}${st !== 'fi' && st !== 'ne' ? ((fd) => fd.length ? `<div class="mdlkdica mdexdica">Para finalizar, preencha: ${esc(fd.map(f => f.c.label).join(', '))}.</div>` : '')(faltaDados(t, m.id, p)) : ''}${pede ? `<div class="mdmot mdlkbox"><input type="url" data-lk="${esc(p.id)}" value="${esc(lkUrl)}" placeholder="https://… link para acessar a base" aria-label="Link da base" inputmode="url"><button type="button" class="primary" data-lkok="${esc(p.id)}">${pedeLink.todos ? 'Finalizar todos com este link' : st === 'fi' ? 'Salvar link' : 'Finalizar com este link'}</button><button type="button" data-lkcanc="1">Cancelar</button></div>` : ''}${st === 'pa' ? `<div class="mdmot"><input data-mot="${esc(p.id)}" value="${esc(s.motivo || '')}" placeholder="Motivo da parada (ex.: aguardando o banco)" aria-label="Motivo da parada"><button type="button" data-motok="${esc(p.id)}">Salvar motivo</button></div>` : ''}${st === 'ne' && !(pedeNe && pedeNe.pid === p.id) ? `<div class="mdmot"><input data-mot="${esc(p.id)}" data-motreq="1" value="${esc(s.motivo || '')}" placeholder="Por que não foi executado?" aria-label="Por que não se aplica" maxlength="300"><button type="button" data-motok="${esc(p.id)}">Salvar motivo</button></div>` : ''}${pedeNe && pedeNe.id === t.id && pedeNe.mid === m.id && pedeNe.pid === p.id ? `<div class="mdmot mdnebox"><input data-nemot="${esc(p.id)}" value="${esc((s && s.st === 'ne' && s.motivo) || '')}" placeholder="Por que não foi executado? (obrigatório)" aria-label="Por que não se aplica" maxlength="300"><button type="button" class="primary" data-neok="${esc(p.id)}">Salvar como Não se aplica</button><button type="button" data-necanc="1">Cancelar</button><small>O motivo é obrigatório e fica registrado no processo.</small></div>` : ''}${st === 'ne' ? '<div class="mdneloc">Não se aplica: este processo não pode mais ser finalizado.' + (admin ? ' Como administrador, você pode reabrir (Não iniciado, Iniciado ou Parado).' : '') + '</div>' : ''}${st === 'fi' && s.ress && !(pedeFr && pedeFr.pid === p.id) ? `<div class="mdmot"><input data-ress="${esc(p.id)}" value="${esc(s.ress)}" placeholder="Ressalva" aria-label="Ressalva" maxlength="300"><button type="button" data-ressok="${esc(p.id)}">Salvar ressalva</button></div>` : ''}${st === 'fi' && !s.ress && pode && !(pedeFr && pedeFr.pid === p.id) ? `<button type="button" class="linkbtn mdaddress" data-pst="fr" data-pid="${esc(p.id)}">Adicionar ressalva</button>` : ''}${pedeFr && pedeFr.id === t.id && pedeFr.mid === m.id && pedeFr.pid === p.id ? `<div class="mdmot mdfrbox"><input data-frmot="${esc(p.id)}" value="${esc((s && s.ress) || '')}" placeholder="Qual é a ressalva? (obrigatório)" aria-label="Ressalva" maxlength="300"><button type="button" class="primary" data-frok="${esc(p.id)}">Salvar como Finalizado com ressalvas</button><button type="button" data-frcanc="1">Cancelar</button><small>A ressalva é obrigatória e fica registrada no processo.</small></div>` : ''}</div>
        <div class="ptseg ps" role="group" aria-label="Status de ${esc(p.t)}">${Object.entries(PST).filter(([k]) => k !== 'fr').map(([k, n]) => `<button type="button" data-pst="${k}" data-pid="${esc(p.id)}" aria-pressed="${stTela(s) === k || (k === 'fi' && stTela(s) === 'fr')}"${!pode || (st === 'ne' && k !== 'ne' && (k === 'fi' || k === 'fr' || !admin)) ? ' disabled' : ''}${st === 'ne' && (k === 'fi' || k === 'fr') ? ' title="Processo marcado como Não se aplica não pode ser finalizado"' : ''}>${n}</button>`).join('')}</div></div>`; }; const G = window.procGrupos ? window.procGrupos(m) : [{ id: '', t: '', procs: m.processos || [] }]; if (G.length === 1 && !G[0].t) return G[0].procs.map(linha).join(''); return G.map(g => { const cg = contaProcs(t, m, g.procs), pg = g.procs.filter(p => !['fi', 'ne'].includes((procDe(t, m.id, p.id) || {}).st) && !semFoto(t, m.id, p)).length, pctg = cg.tot ? cg.f * 100 / cg.tot : 0, pedeG = pedeLink && pedeLink.todos && pedeLink.id === id && pedeLink.mid === m.id && pedeLink.top === g.id; return `<div class="mdtopg" data-top="${esc(g.id)}"><div class="mdtopcab"><b>${esc(g.t)}</b><i aria-hidden="true"><b style="width:${pctg}%"></b>${cg.ne ? `<b class="ne" style="width:${cg.ne * 100 / cg.tot}%"></b>` : ''}</i><span class="mdtopn${cg.tot && cg.f === cg.tot ? ' ok' : ''}" title="${cg.f} de ${cg.tot} processos finalizados neste tópico">${cg.f}/${cg.tot}</span>${cg.ne ? `<span class="mdnetxt">${txtNe(cg.ne)}</span>` : ''}${(() => { const falta = g.procs.filter(p => !['fi', 'ne'].includes((procDe(t, m.id, p.id) || {}).st)), enc = topEncDe(t, m, g); if (!g.procs.length) return '</div>';
          if (enc) return `<span class="mdtopfim" title="Tópico finalizado: todos os processos acabaram">Tópico finalizado${enc.por ? ' · ' + esc(enc.por) : ''}${enc.em ? ' · ' + esc(fmtQ(enc.em)) : ''}</span></div>`;
          const bt = ''; // 1.13.8: o tópico encerra sozinho quando todos os processos dele acabam (sem botão)
          return bt + '</div>' + (falta.length && pode ? `<div class="mdtopfalta">O tópico encerra sozinho quando acabarem:  ${falta.map(p => esc(p.t)).join(', ')}.</div>` : ''); })()}${g.procs.map(linha).join('') || '<p class="hint">Nenhum processo neste tópico.</p>'}</div>`; }).join(''); })() || '<p class="hint">Nenhum processo neste módulo.</p>'}</div></div>
      ${pendHtml(t, m, pode)}
      ${diarioHtml(t, m)}
    </div></div>`);
  d.classList.add('largo');
  if (window.PtCampos && $('mdDados')) { window.PtCampos.ligarCampos($('mdDados')); window.PtCampos.sincronizar($('mdDados')); if (!pode) $('mdDados').querySelectorAll('input,select,textarea,button').forEach(x => { x.disabled = true; }); }
  if ($('mdDados')) { notasExige(m, $('mdDados')); doPreTask(t, { ...m, campos: camposModVis(t, m) }, dados, $('mdDados')); }
  if (!pode) d.querySelectorAll('[data-mot],[data-motok]').forEach(x => { x.disabled = true; });
  d.scrollTop = top; carregarFotos(id);
  if (cli) { mostrarCli(t, cli); return; }
  if (anxCont[t.id] == null && window.SgAnexos) { anxCont[t.id] = ''; anexosDoCard(t).catch(() => { delete anxCont[t.id]; }); } // número ao lado de Anexos
  const li = pedeLink && d.querySelector('[data-lk]'); if (li) { li.focus(); li.select(); }
}
// Dados do módulo que ainda estão vazios vêm do que foi preenchido no Pré TASK (e no Pré-Contrato / informações complementares),
// casando pelo nome do campo. Só preenche a tela; grava quando o setor tocar em "Salvar dados". O que já foi salvo no módulo não muda.
const preCache = new Map();
async function fontesPre(t) {
  const ch = t.id; if (preCache.has(ch)) return preCache.get(ch);
  const pr = (async () => {
    const ler = async (...c) => { try { const r = await F.getDoc(F.doc(db, ...c)); return r.exists() ? r.data() : null; } catch (e) { return null; } };
    const json = d => { try { return d && d.json ? JSON.parse(d.json) : null; } catch (e) { return null; } };
    const pid = t.propostaId || '';
    const [e2, e4, pub2] = pid ? await Promise.all([ler('propostas', pid, 'etapa2', 'resposta'), ler('propostas', pid, 'etapa4', 'dados'), ler('publico', 'etapa2')])
      : [{ valores: (t.pre4 && t.pre4.v2) || {}, campos: {} }, t.pre4 || null, await ler('publico', 'etapa2')];
    const L = []; const add = (lab, v) => { if (v == null || typeof v === 'object') return; v = String(v).trim(); if (v) L.push([String(lab || ''), v]); };
    // 1) Pré TASK (legível: "Rótulo" ou "F1 - Rótulo")
    Object.entries((e4 && e4.campos) || {}).forEach(([k, v]) => add(k.replace(/^F\d+\s*-\s*/, ''), v));
    // 2) Pré-Contrato / campos do vendedor: pelo rótulo dos Parâmetros
    const cfg2 = json(pub2) || window.ETAPA2_PADRAO || { secoes: [] }, v2 = (e2 && e2.valores) || {};
    (cfg2.secoes || []).forEach(sc => (sc.campos || []).forEach(c => { add(c.label, v2[c.k]); if (c.tipo === 'multicond') Object.values(c.cond || {}).forEach(l => (l || []).forEach(x => add(x.label, v2[x.k]))); }));
    // 3) textos da resposta (Pré-Contrato e formulário de informações complementares: "Grupo: Rótulo")
    Object.entries((e2 && e2.campos) || {}).forEach(([k, v]) => { add(k, v); if (k.includes(': ')) add(k.slice(k.indexOf(': ') + 2), v); });
    return L;
  })();
  preCache.set(ch, pr); setTimeout(() => preCache.delete(ch), 60000); return pr;
}
async function doPreTask(t, m, dados, box) {
  const campos = (m.campos || []).filter(c => c.show !== false && !['anexo', 'arquivo', 'nota', 'filiais'].includes(c.tipo) && !String(dados[c.k] ?? '').trim());
  if (!campos.length) return;
  const L = await fontesPre(t); if (!L.length || !box.isConnected) return;
  const nz = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\b(d[aeo]s?|para|pelo|pela)\b/g, ' ').replace(/\s+/g, ' ').trim();
  // Nomes diferentes para o mesmo dado (módulo x Pré TASK)
  const ALIAS = [[/^banco$/, /^banco$|^banco (do )?boleto/], [/^agencia/, /^agencia/], [/^conta$|^conta corrente/, /^conta$|^conta corrente|^numero conta/], [/carteira|convenio/, /carteira|convenio/],
    [/gerente/, /^nome gerente|^gerente$/]];
  campos.forEach(c => {
    const el = box.querySelector(`[data-pk="${CSS.escape(c.k)}"]`); if (!el || el.disabled) return;
    const a = nz(c.label), al = ALIAS.find(([re]) => re.test(a));
    const hit = L.find(([lab]) => nz(lab) === a) || (al && L.find(([lab]) => al[1].test(nz(lab)) && !/contato|fone|telefone|whats/.test(nz(lab)) === !/contato|fone|telefone|whats/.test(a)));
    if (!hit) return; let v = hit[1];
    if (el.dataset.seg) { v = /^s/i.test(v) ? 'Sim' : /^n/i.test(v) ? 'Não' : ''; const b = v && el.querySelector(`[data-v="${v}"]`); if (!b || el.querySelector('[aria-pressed=true]')) return; b.click(); }
    else if (el.tagName === 'SELECT') { const o = [...el.options].find(o => o.value && nz(o.text) === nz(v)); if (!o || el.value) return; el.value = o.value; el.dispatchEvent(new Event('change', { bubbles: true })); }
    else { if (el.value) return; el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
    const lab = el.closest('.ptf') || el.parentElement; if (lab && !lab.querySelector('.mdpre')) { const n = document.createElement('small'); n.className = 'ptauto mdpre'; n.textContent = '✓ Veio do Pré TASK. Confira e toque em Salvar dados.'; lab.appendChild(n); }
  });
}
// Base liberada: o servidor avisa o vendedor do cliente e os gerentes da revenda dele, no sino e por e-mail (functions/email/aviso.js)
let fnsTk = null;
async function chamarServidor(nome, dados) {
  if (window.sgTaskServidor) return window.sgTaskServidor(nome, dados); // testes e capturas
  if (!fnsTk) fnsTk = (async () => {
    const b = 'https://www.gstatic.com/firebasejs/10.12.2/';
    const [{ getApp }, Fx] = await Promise.all([import(b + 'firebase-app.js'), import(b + 'firebase-functions.js')]);
    return { Fx, f: Fx.getFunctions(getApp(), 'us-central1') };
  })().catch(e => { fnsTk = null; throw e; });
  const { Fx, f } = await fnsTk;
  return (await Fx.httpsCallable(f, nome, { timeout: 60000 })(dados)).data;
}
async function avisarBaseLiberada(t, link) {
  const nome = t.apelido || t.razao || 'cliente', p = propostaDe(t);
  let txt;
  try {
    const r = await chamarServidor('avisarBase', { id: t.id, link, proposta: p ? p.id : '' });
    if (r.repetido) return;
    const quem = (r.avisados || []).map(a => `${a.nome} (${a.papel})`).join(', '), sem = (r.avisados || []).filter(a => !a.email).map(a => a.nome).join(', ');
    txt = !quem ? (r.motivo === 'sem-proposta' ? 'Ninguém foi avisado da base liberada: este card não tem proposta, então não tem vendedor.' : 'Ninguém foi avisado da base liberada: o vendedor está sem acesso ativo e a revenda está sem gerente.')
      : r.email === 'ok' ? `Base liberada: aviso no sino e e-mail enviados para ${quem}.`
      : r.email === 'sem-config' ? `Base liberada: aviso no sino para ${quem}. O e-mail não saiu porque o ADM ainda não configurou o envio.`
      : `Base liberada: aviso no sino para ${quem}. O e-mail não saiu para ${sem}.`;
  } catch (e) { console.warn('aviso de base liberada', e); txt = 'A base foi salva, mas o aviso ao vendedor e ao gerente não saiu (' + (e.code || e.message || 'erro') + ').'; }
  const d = $('tkMods'); if ($('tkDlg').open && d && d.dataset.id === t.id) dmsg(txt); else msg(nome + ': ' + txt);
}
async function salvarMods(id, fn, mid, nota, extra) {
  const t = tasks.find(x => x.id === id); if (!t) return;
  const mods = JSON.parse(JSON.stringify(t.mods || {}));
  const antes = new Set(topos().filter(m => liberacao(t, m).ok).map(m => m.id));
  fn(mods);
  if (nota && mid) anotar(mods, mid, nota);
  // Módulos que esta alteração libera: registra no diário deles e avisa o setor no sino
  const depois = { ...t, mods }, novos = topos().filter(m => !antes.has(m.id) && liberacao(depois, m).ok);
  novos.forEach(m => anotar(mods, m.id, 'Módulo liberado. ' + liberacao(depois, m).txt + '.'));
  // Base que passou a liberada nesta gravação, ou base já liberada que ganhou outro link: avisa vendedor e gerente depois de gravar
  const linkAntes = (linkBaseDe(t) || {}).url || '', linkNovo = (linkBaseDe(depois) || {}).url || '';
  const avisaBase = !!baseLib(depois) && (!baseLib(t) || (!!linkNovo && linkNovo !== linkAntes));
  // 1.13.6: o status do TASK acompanha os setores. Card finalizado na mão antes da 1.13.6 só muda se um processo mudar
  const sts = x => JSON.stringify(topos().flatMap(filhosDe).map(m => (m.processos || []).map(p => (procDe(x, m.id, p.id) || {}).st || '')));
  const stAntes = statusDe(t), stNovo = statusCalc(depois), up = {};
  if (!legadoFin(t) || sts(t) !== sts(depois)) {
    Object.assign(up, { status: stNovo, finalizado: stNovo === 'fin', stAuto: true });
    if (stNovo === 'fin' && !t.finalizado) up.finalizadoEm = F.serverTimestamp(); else if (stNovo !== 'fin' && t.finalizado) up.finalizadoEm = null;
    if (stNovo !== stAntes) anotar(mods, mid || topos()[0].id, `Status do TASK: ${STATUS[stAntes]} → ${STATUS[stNovo]} (automático).`);
  }
  try {
    await F.updateDoc(F.doc(db, 'tasks', id), { mods, ...up, ...(extra || {}), alteradoEm: F.serverTimestamp(), alteradoPor: perfil.nome || perfil.email }); t.mods = mods; if (extra) Object.assign(t, extra); if (up.status) Object.assign(t, { status: up.status, finalizado: up.finalizado, stAuto: true });
    if (up.status && stNovo !== stAntes && stNovo === 'and' && stAntes === 'fut') avisarVendedor(t, 'Implantação começou', `${quemSou()} iniciou o trabalho no TASK. Acompanhe os setores no card.`);
    if (up.status && stNovo !== stAntes && stNovo === 'fin') avisarVendedor(t, 'TASK finalizado', 'Todos os setores concluíram a implantação.');
    if (up.status && stNovo !== stAntes) msg(`Status do TASK${t.apelido || t.razao ? ' ' + (t.apelido || t.razao) : ''}: ${STATUS[stNovo]}.`);
    novos.forEach(m => avisarLiberado(depois, m, liberacao(depois, m).txt));
    if (avisaBase) avisarBaseLiberada(t, linkNovo);
    formMods(id, mid); if (novos.length) setTimeout(() => { const ant = $('tkDlgMsg').textContent; dmsg((ant ? ant + ' ' : '') + 'Liberado para: ' + novos.map(m => m.titulo).join(', ') + '. O setor foi avisado no sino.'); }, 60);
    return true;
  }
  catch (e) { dmsg('Não foi possível salvar (' + (e.code || 'erro') + ').'); return false; }
}

/* ---------- Diálogo ---------- */
const dlg = () => $('tkDlg');
function abrirDlg(modo, titulo, html) {
  const d = dlg(); d.dataset.modo = modo; d.classList.remove('largo'); d.classList.toggle('cheia', modo === 'mods'); $('tkDlgTit').textContent = titulo; $('tkDlgBody').innerHTML = html; $('tkDlgMsg').textContent = '';
  if (!d.open) d.showModal();
  // botão TeamViewer no topo, só na tela Módulos
  const tv = modo === 'mods' && $('tkMods') ? $('tkMods').dataset.id : '', t = tv && tasks.find(x => x.id === tv);
  if (window.sgTeamViewer) window.sgTeamViewer.noTopo($('tkDlgFechar'), t ? chaveTv(t) : '', t ? () => { const a = tasks.find(x => x.id === tv); return a ? ctxTv(a) : null; } : null);
}
const dmsg = t => { $('tkDlgMsg').textContent = t || ''; };
let armado = null;
function confirmar(bt, chave, texto) { if (armado === chave) { armado = null; return true; } armado = chave; bt.textContent = texto; dmsg('Clique de novo para confirmar.'); setTimeout(() => { if (armado === chave) armado = null; }, 5000); return false; }

/* Dados gerais / novo cadastro */
// Dados gerais: menu lateral por assunto (como um cadastro em etapas), com os campos editáveis do TASK
// e, ao lado, as respostas do Pré-Contrato e da Etapa 4 agrupadas pelas seções configuradas
const ICONES = {
  status: '<path d="M3 12h4l3-8 4 16 3-8h4"/>', posto: '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M6 9h6M14 10h2a2 2 0 0 1 2 2v4a2 2 0 0 0 4 0V8l-3-3"/>',
  pessoas: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>', banco: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  globo: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>', cartao: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19"/>',
  chip: '<rect x="6" y="6" width="12" height="12" rx="1.5"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>', ajustes: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  monitor: '<rect x="2.5" y="4" width="19" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>', clipe: '<path d="M21 11.5 12.5 20a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L10.2 17.7a1.7 1.7 0 0 1-2.4-2.4L15.5 7.6"/>',
  agenda: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', lista: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>'
};
const iconeDe = t => { t = String(t || '').toLowerCase(); const k = /status/.test(t) ? 'status' : /posto|empresa|base|central|rede/.test(t) ? 'posto' : /respons|contato|financ|s[oó]cio/.test(t) ? 'pessoas' : /legado|convers/.test(t) ? 'banco' : /argo|sistema/.test(t) ? 'globo' : /tef|pix|pos|cart|pagamento/.test(t) ? 'cartao' : /automa/.test(t) ? 'chip' : /computa|equipa|hardware|m[aá]quina/.test(t) ? 'monitor' : /anexo|arquivo/.test(t) ? 'clipe' : /data|agenda|prazo/.test(t) ? 'agenda' : /extra|opera|outro/.test(t) ? 'ajustes' : 'lista'; return `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[k]}</svg>`; };
window.TK_ICONE = iconeDe;
const marcaDe = (feitos, total) => !total || !feitos ? '<span class="dgm vazio"></span>' : feitos >= total ? '<span class="dgm ok" title="Completo">✓</span>' : '<span class="dgm parcial" title="Incompleto"></span>';
function formDados(t) {
  if (!t && !podeCad) { msg('Só o Administrador e a Equipe interna Argo podem criar um cadastro.'); return; }
  // Card que veio de proposta: abre o Pré TASK (mesma tela do Passo 4), onde tudo é revisado e editado
  if (t && t.propostaId && window.PreTask) {
    if (dlg().open) dlg().close();
    return window.PreTask.abrir({ F, db, perfil, pid: t.propostaId, origem: 'task', task: t, podeTask: true, verContrato });
  }
  // Cadastro direto (perfis TASK e ADM): abre o Pré TASK completo, sem proposta nem contrato obrigatórios
  if (window.PreTask) {
    if (dlg().open) dlg().close();
    const novo = !t, tk = t || { id: F.doc(F.collection(db, 'tasks')).id, respCadastro: { uid: perfil.uid, nome: perfil.nome || perfil.email } };
    const usadas = new Set(tasks.flatMap(x => [x.propostaId, x.propostaVinc]).filter(Boolean));
    const propostasLivres = (window.sgViaUnica ? window.sgViaUnica(aprovadas || []) : aprovadas || []).filter(p => !p.legado && ![p.id, ...(p._viasIds || [])].some(id => usadas.has(id) && id !== tk.propostaVinc) || p.id === tk.propostaVinc).map(p => ({ id: p.id, numero: p.numero || '', cliente: p.cliente || '' }));
    return window.PreTask.abrir({ F, db, perfil, origem: 'task', task: tk, novo, podeTask: true, propostasLivres, propostaVinc: tk.propostaVinc || '' });
  }
  t = t || { respCadastro: { uid: perfil.uid, nome: perfil.nome || perfil.email } };
  const sel = (id, r) => `<select id="${id}"><option value="">Ninguém</option>${opcoesResp(null, r?.uid)}</select>`;
  const cheios = (...v) => v.filter(x => String(x || '').trim()).length;
  const secs = [
    { id: 'status', titulo: 'Status', marca: marcaDe(cheios(t.dataBase, t.start, t.respStart?.uid), 3), html: `
      <div class="full tkstauto"><span>Status</span><b>${t.id ? esc(window.TK_statusTxt(t.id) || STATUS.fut) : 'Em preparação'}</b><small>${t.suspenso ? `Suspenso por ${esc(t.suspenso.por || '')}${t.suspenso.em ? ' em ' + esc(fmtQ(t.suspenso.em)) : ''}: ${esc(t.suspenso.motivo || '')}` : 'Automático: muda sozinho conforme os setores trabalham nos processos.'}</small>${t.id && admin ? (t.suspenso ? '<button type="button" id="tkRetomar">Retomar o TASK</button>' : '<span class="tkrow"><input id="tkSuspMot" placeholder="Motivo para suspender (ex.: cliente pediu para adiar)" aria-label="Motivo da suspensão"><button type="button" id="tkSusp">Suspender</button></span>') : ''}</div>
      <label>Data da base<input id="tkBase" type="date" value="${esc(t.dataBase || '')}"></label>
      <label>Data do start<input id="tkStart" type="date" value="${esc(t.start || '')}"></label>
      <label>Responsável pelo cadastro${sel('tkRC', t.respCadastro)}</label>
      <label>Responsável pelo start${sel('tkRS', t.respStart)}</label>
      <label class="full">Observações<textarea id="tkObs" rows="3">${esc(t.obs || '')}</textarea></label>
      ${t.propostaId ? `<p class="hint full">Importado da proposta nº ${esc(t.propostaNumero || '')}.</p>` : ''}` },
    { id: 'posto', titulo: t.central && t.central.tipo !== 'simples' ? 'Central' : 'Posto', marca: marcaDe(cheios(t.apelido, t.cnpj, t.razao, t.cidade, t.uf), 5), html: `
      <div class="full tkanp"><span class="anpacao tkanpacao"><button type="button" id="tkAnpBtn"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M10 3a7 7 0 0 1 5.6 11.2l4.6 4.6-1.4 1.4-4.6-4.6A7 7 0 1 1 10 3Zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z"/></svg>Pesquisar na ANP</button><small>quando não souber o CNPJ</small></span><div id="tkAnpBusca" hidden></div></div>
      <label class="full">Nome do cadastro (como aparece no cartão)<input id="tkApelido" value="${esc(t.apelido || '')}" placeholder="Ex.: Rede - Filial 1 - POSTO CONTINENTAL" required></label>
      <label>CNPJ<span class="tkrow"><input id="tkCnpj" value="${esc(fmtCnpj(t.cnpj))}" inputmode="numeric" placeholder="00.000.000/0000-00"><button type="button" id="tkBuscaCnpj">Pesquisar</button></span></label>
      <label>Razão social<input id="tkRazao" value="${esc(t.razao || '')}"></label>
      <label>Cidade<input id="tkCidade" value="${esc(t.cidade || '')}"></label>
      <label>UF<input id="tkUf" value="${esc(t.uf || '')}" maxlength="2" style="text-transform:uppercase"></label>
      ${t.central && t.central.tipo !== 'simples' ? `<div class="full dgcentral"><small>Central</small><b>${esc(nomeCentral(t))}</b><span class="hint">${(t.central.filiais || []).length} filiais</span></div><div class="full dgfiliais">${filiaisHtml(t)}</div>` : ''}` },
    { id: 'resp', titulo: 'Responsáveis', marca: marcaDe(cheios(t.contato, t.email, t.fone), 3), html: `
      <label>Contato no posto<input id="tkContato" value="${esc(t.contato || '')}"></label>
      <label>E-mail<input id="tkEmail" type="email" value="${esc(t.email || '')}"></label>
      <label>Telefone / WhatsApp<input id="tkFone" inputmode="tel" value="${esc(t.fone || '')}"></label>` }
  ];
  const navItem = sc => `<button type="button" class="dgnav" data-dg="${esc(sc.id)}" aria-selected="false">${iconeDe(sc.titulo)}<span>${esc(sc.titulo)}</span>${sc.marca || ''}</button>`;
  const painel = sc => `<section class="dgpainel${sc.ro ? ' ro' : ''}" data-dgp="${esc(sc.id)}" hidden><h4>${esc(sc.titulo)}${sc.sub ? `<small>${esc(sc.sub)}</small>` : ''}</h4><div class="${sc.ro ? 'dgro' : 'tkform'}">${sc.html}</div></section>`;
  abrirDlg('dados', t.id ? 'Dados gerais' + (t.apelido ? ' · ' + t.apelido : '') : 'Novo cadastro', `
    <form id="tkForm" class="dgwrap" data-id="${esc(t.id || '')}" novalidate>
      <nav class="dgmenu" aria-label="Seções">${secs.map(navItem).join('')}<div class="dgmais"></div></nav>
      <div class="dgcorpo">${secs.map(painel).join('')}<div class="dgmaisp"></div>
        <div class="tkacts"><button type="submit" class="primary">Salvar</button>${t.id && admin ? '<button type="button" class="danger" id="tkExcluir">Excluir cadastro</button>' : ''}</div></div>
    </form>`);
  dlg().classList.add('largo');
  mostrarDg(t.id ? 'status' : 'posto');
  if (!t.id) setTimeout(() => $('tkApelido').focus(), 30);
  if (t.propostaId) carregarDg(t, navItem, painel);
  if (t.central && t.central.tipo !== 'simples') anexosFiliais(t);
}
function mostrarDg(id) {
  document.querySelectorAll('#tkForm .dgnav').forEach(b => b.setAttribute('aria-selected', b.dataset.dg === id));
  document.querySelectorAll('#tkForm .dgpainel').forEach(p => { p.hidden = p.dataset.dgp !== id; });
}
// Respostas do Pré-Contrato e da Etapa 4, agrupadas pelas seções dos formulários
async function carregarDg(t, navItem, painel) {
  const pid = t.propostaId, form = $('tkForm');
  const ler = async (...c) => { try { const r = await F.getDoc(F.doc(db, ...c)); return r.exists() ? r.data() : null; } catch (e) { return null; } };
  const [e2, e4, pub2, cfg4] = await Promise.all([ler('propostas', pid, 'etapa2', 'resposta'), ler('propostas', pid, 'etapa4', 'dados'), ler('publico', 'etapa2'), ler('config', 'etapa4')]);
  let an = []; try { an = (await F.getDocs(F.collection(db, 'propostas', pid, 'anexos'))).docs.map(x => ({ id: x.id, ...x.data() })); } catch (e) {}
  if (!form.isConnected || $('tkForm') !== form) return;
  const json = d => { try { return d && d.json ? JSON.parse(d.json) : null; } catch (e) { return null; } };
  const titulosDe = cfg => ((cfg && cfg.secoes) || []).map(sc => ({ titulo: sc.titulo, labels: (sc.campos || []).filter(c => c.show !== false).map(c => c.label) }));
  // Agrupa "Rótulo: valor" pelas seções; aceita prefixo de filial (F1 - ...) e complementos (... - Senha)
  const agrupar = (campos, secoes, pre) => {
    const ent = Object.entries(campos || {}), usados = new Set(), out = [];
    secoes.forEach((sc, si) => {
      const rows = ent.filter(([k]) => !usados.has(k) && sc.labels.some(L => k === L || k.startsWith(L + ' - ') || k.endsWith(' - ' + L) || k.includes(' - ' + L + ' - ')));
      rows.forEach(([k]) => usados.add(k));
      out.push({ id: pre + si, titulo: sc.titulo, rows, total: sc.labels.length });
    });
    const resto = ent.filter(([k]) => !usados.has(k)); if (resto.length) out.push({ id: pre + 'x', titulo: secoes.length ? 'Outros' : 'Dados', rows: resto, total: resto.length });
    return out.filter(g => g.rows.length);
  };
  const linhas = rows => `<table class="tkdados"><tbody>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td style="white-space:pre-wrap">${valorOuLink(v)}</td></tr>`).join('')}</tbody></table>`;
  const grupos = [];
  if (e2) agrupar(e2.campos, titulosDe(json(pub2) || window.ETAPA2_PADRAO), 'e2_').forEach(g => grupos.push({ ...g, sub: 'Dados do cliente (Pré-Contrato)' }));
  if (e4) agrupar(e4.campos, e4.secoes || titulosDe((window.pretaskCompletar || (x => x))(json(cfg4))), 'e4_').forEach(g => grupos.push({ ...g, sub: 'Referência da implantação (Etapa 4)' }));
  const nomes4 = {}; Object.values((e4 && e4.valores) || {}).forEach(l => { if (Array.isArray(l)) l.forEach(a => { if (a && a.id && a.nome) nomes4[a.id] = a.nome; }); });
  const v2 = (e2 && e2.valores) || {};
  const arqs = an.map(x => { let nome = x.etapa === 4 ? nomes4[x.id] || x.nome : x.nome; if (!x.etapa && /logo/i.test(x.campo || '')) nome = [dig(v2.cnpj), v2.razao].map(y => String(y || '').replace(/[\\/:*?"<>|]+/g, '-').trim()).filter(Boolean).concat('Logo').join('_') + ((String(x.nome || '').match(/\.[^.]+$/) || [''])[0]); return { ...x, nome }; });
  const secs = grupos.map(g => ({ id: g.id, titulo: g.titulo, sub: g.sub, ro: true, marca: marcaDe(g.rows.length, Math.max(g.total, g.rows.length)), html: linhas(g.rows) }));
  if (arqs.length) secs.push({ id: 'anexos', titulo: 'Anexos', ro: true, marca: marcaDe(1, 1), html: botoesAnexos(pid, arqs) });
  if (!secs.length) return;
  form.querySelector('.dgmais').innerHTML = secs.map(navItem).join('');
  form.querySelector('.dgmaisp').innerHTML = secs.map(painel).join('');
}
// Pesquisar na ANP sem o CNPJ: ao escolher o posto, preenche CNPJ, razão social, cidade, UF e o nome do cadastro.
// Depois completa e-mail e telefone pela Receita (só nos campos vazios).
function pesquisarAnp() {
  window.anpPesquisa && window.anpPesquisa($('tkAnpBusca'), $('tkUf').value.trim(), async cnpj => {
    $('tkCnpj').value = fmtCnpj(cnpj);
    let p = null; try { p = await window.anpPosto(cnpj); } catch (e) {}
    if (p) {
      if (p.razao) $('tkRazao').value = p.razao;
      if (p.municipio) $('tkCidade').value = p.municipio;
      if (p.uf) $('tkUf').value = p.uf;
      if (!$('tkApelido').value.trim() && p.razao) $('tkApelido').value = p.razao;
      dmsg('Preenchido com os dados da ANP. Confira.');
    }
    await buscarCnpj(!!p);
    $('tkApelido').focus();
  });
}
async function buscarCnpj(daAnp) {
  // daAnp: veio da Pesquisar na ANP, que já preencheu o principal; a Receita só completa e não troca o aviso se falhar
  const d = dig($('tkCnpj').value); if (d.length !== 14) { dmsg('Digite um CNPJ com 14 números.'); return; }
  if (!daAnp) dmsg('Pesquisando…');
  const falha = t => { if (!daAnp) dmsg(t); };
  try {
    const r = await fetch('https://brasilapi.com.br/api/cnpj/v1/' + d); if (!r.ok) { falha(r.status === 404 ? 'CNPJ não encontrado na Receita.' : 'Não foi possível pesquisar agora.'); return; }
    const j = await r.json(), set = (id, v) => { if (v && !$(id).value) $(id).value = v; };
    $('tkCnpj').value = fmtCnpj(d); set('tkRazao', j.razao_social); set('tkCidade', j.municipio); set('tkUf', j.uf); set('tkEmail', j.email && String(j.email).toLowerCase());
    set('tkApelido', j.nome_fantasia || j.razao_social);
    const f = dig(j.ddd_telefone_1); if (f.length >= 10) set('tkFone', f.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3'));
    dmsg(daAnp ? 'Preenchido com os dados da ANP e da Receita. Confira.' : 'Preenchido com os dados da Receita. Confira.');
  } catch (e) { falha('Não foi possível pesquisar agora.'); }
}
const respDe = id => { const v = $(id).value; if (!v) return null; const r = resps.find(x => x.uid === v) || tasks.flatMap(t => [t.respCadastro, t.respStart]).find(x => x?.uid === v); return r ? { uid: r.uid, nome: r.nome } : null; };
async function salvarDados(form) {
  const apelido = $('tkApelido').value.trim(); if (!apelido) { dmsg('Informe o nome do cadastro.'); mostrarDg('posto'); setTimeout(() => sgFalta('tkApelido'), 30); return; }
  const dados = { apelido, cnpj: dig($('tkCnpj').value), razao: $('tkRazao').value.trim(), cidade: $('tkCidade').value.trim(), uf: $('tkUf').value.trim().toUpperCase(),
    email: $('tkEmail').value.trim(), contato: $('tkContato').value.trim(), fone: $('tkFone').value.trim(), start: $('tkStart').value, dataBase: $('tkBase').value, obs: $('tkObs').value.trim(),
    respCadastro: respDe('tkRC'), respStart: respDe('tkRS') };
  const id = form.dataset.id;
  try {
    if (id) {
      await F.updateDoc(F.doc(db, 'tasks', id), { ...dados, alteradoEm: F.serverTimestamp(), alteradoPor: perfil.nome || perfil.email });
    } else {
      await F.addDoc(F.collection(db, 'tasks'), { ...dados, status: 'fut', finalizado: false, stAuto: true, checklists: [], criado: F.serverTimestamp(), criadoPor: perfil.nome || perfil.email });
    }
    dlg().close(); msg(id ? 'Cadastro salvo.' : 'Cadastro criado.');
  } catch (e) { dmsg('Não foi possível salvar (' + (e.code || 'erro') + ').'); }
}

/* Checklists */
function formCheck(id) {
  const t = tasks.find(x => x.id === id); if (!t) return;
  const pr = progresso(t);
  abrirDlg('check', 'Checklists · ' + (t.apelido || t.razao), `
    <div data-id="${esc(id)}" id="tkCk">
      <p class="hint">${pr.total ? `${pr.feitos} de ${pr.total} itens concluídos. ` : ''}Checklists antigos: só para consulta. O andamento agora fica em Módulos.</p>
      ${(t.checklists || []).map((c, ci) => {
        const f = (c.itens || []).filter(i => i.ok).length;
        return `<section class="tkck" data-ci="${ci}"><h4>${esc(c.nome)} <span>${f}/${(c.itens || []).length}</span></h4>
          <ul>${(c.itens || []).map((it, ii) => `<li><label class="chk"><input type="checkbox" data-ii="${ii}" ${it.ok ? 'checked' : ''} disabled> <span>${esc(it.t)}</span></label>${it.ok && it.por ? `<small>${esc(it.por)}${it.em ? ' · ' + esc(new Date(it.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })) : ''}</small>` : ''}</li>`).join('')}</ul></section>`;
      }).join('')}
    </div>`);
}
async function salvarChecklists(id, fn) {
  const t = tasks.find(x => x.id === id); const cl = JSON.parse(JSON.stringify(t.checklists || []));
  fn(cl);
  try {
    // 1.13.6: checklists antigos não finalizam mais o card; quem finaliza são os setores (status automático)
    await F.updateDoc(F.doc(db, 'tasks', id), { checklists: cl, alteradoEm: F.serverTimestamp(), alteradoPor: perfil.nome || perfil.email });
    t.checklists = cl; formCheck(id);
  } catch (e) { dmsg('Não foi possível salvar (' + (e.code || 'erro') + ').'); }
}

/* Templates */
function desenharTemplates(sel) {
  const atual = sel || $('tkTplSel')?.value || templates[0]?.id || '';
  const m = templates.find(x => x.id === atual);
  abrirDlg('templates', 'Templates de checklist', `
    <div class="tkform">
      <label class="full">Template<select id="tkTplSel">${templates.map(x => `<option value="${esc(x.id)}"${x.id === atual ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}<option value=""${!m ? ' selected' : ''}>+ Novo template</option></select></label>
      <label class="full">Nome<input id="tkTplNome" value="${esc(m?.nome || '')}" placeholder="Ex.: Implantação posto completo"></label>
      <label class="full">Itens (um por linha)<textarea id="tkTplItens" rows="12" placeholder="Instalar servidor&#10;Cadastrar produtos&#10;Treinar frentistas">${esc((m?.itens || []).join('\n'))}</textarea></label>
      <div class="tkacts full"><button type="button" class="primary" data-tp="salvar">Salvar template</button>${m ? '<button type="button" class="danger" data-tp="excluir">Excluir template</button>' : ''}</div>
      <p class="hint full">Mudar um template não altera os checklists que já foram adicionados aos cadastros.</p>
    </div>`);
}

/* Importar das propostas aprovadas */
async function formImportar() {
  if (!podeCad) { msg('Só o Administrador e a Equipe interna Argo podem importar das propostas.'); return; }
  abrirDlg('importar', 'Importar das propostas', '<p class="hint">Carregando propostas aprovadas…</p>');
  try {
    const qs = await F.getDocs(F.query(F.collection(db, 'propostas'), F.where('status', '==', 'aprovada')));
    const ja = new Set(tasks.map(t => t.propostaId).filter(Boolean));
    const todas = qs.docs.map(d => ({ id: d.id, ...d.data() }));
    const ps = (window.sgViaUnica ? window.sgViaUnica(todas) : todas).filter(p => p.ctAceitoEm && !p.legado && ![p.id, ...(p._viasIds || [])].some(id => ja.has(id)) && (!meusUfs || meusUfs.includes(String(p.uf || '').toUpperCase()) || meusUfs.includes(ufCidade(p.cidade)))).sort((a, b) => (b.aprovadoEm?.seconds || 0) - (a.aprovadoEm?.seconds || 0));
    $('tkDlgBody').innerHTML = ps.length ? `<p class="hint">Quando o vendedor conclui a Etapa 4 (Dados Referência Implantação), o cadastro é criado sozinho. Aqui aparecem só os clientes com contrato assinado: use para trazer antes quem ainda não chegou nessa fase, ou para trazer de volta um card removido.</p>
      <ul class="tkimp">${ps.map(p => `<li><div><b>${esc(p.cliente)}</b><small>Nº ${esc(p.numero)} · ${esc(p.cidade || '')} · ${esc(p.vendedor || '')}${' · Contrato assinado' + (p.ctAceitoEm && p.ctAceitoEm.toDate ? ' em ' + p.ctAceitoEm.toDate().toLocaleDateString('pt-BR') : '')}</small></div><button type="button" data-imp="${esc(p.id)}">Importar</button></li>`).join('')}</ul>`
      : '<p class="hint">Nenhum cliente com contrato assinado pendente de importação.</p>';
  } catch (e) { $('tkDlgBody').innerHTML = `<p class="hint">Não foi possível carregar as propostas (${esc(e.code || 'erro')}).</p>`; }
}
// Modalidade para o card: a do Pré TASK salvo ou, se foi alterada depois dele, a da proposta (implAj)
function modDe(d, p) {
  const a = p && p.implAj && SM() ? SM().atual(p) : null, e4 = { modalidade: (d && d.modalidade) || '', modQuem: (d && d.pre && d.pre.implQuem) || '' };
  return a && (!e4.modalidade || a.em >= ((d && d.emMs) || 0)) ? { modalidade: a.mod, modQuem: a.quem } : e4;
}
// Datas da Etapa 4 (pelo nome do campo): "Data da base" e a data do start
const isoDe = v => { v = String(v || ''); let m = v.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`; m = v.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/); if (!m) return ''; const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; };
async function datasE4(pid) {
  try {
    const r = await F.getDoc(F.doc(db, 'propostas', pid, 'etapa4', 'dados')); if (!r.exists()) return null;
    if (r.data().parcial) return null; // salvo parcial: o card só recebe o salvar final
    const c = Object.entries(r.data().campos || {}), em = r.data().em, emMs = em && em.toMillis ? em.toMillis() : em && em.seconds ? em.seconds * 1000 : 0;
    // Novo Pré TASK: cabeçalho estruturado (status, datas, modalidade, base e filiais)
    const pre = r.data().pre;
    if (pre && window.PreTask) return { pre, emMs, dataBase: pre.dataBase || '', start: pre.start || '', modalidade: pre.modalidade || '', status: pre.status || 'fut', central: window.PreTask.centralDoPre(pre), simples: false, campos: Object.fromEntries(c), por: r.data().por || '', porUid: r.data().porUid || '', porEmail: r.data().porEmail || '' };
    // Só aceita valores que são uma data inteira (evita pegar números de links, por exemplo)
    const ehData = v => /^\s*(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{4}-\d{2}-\d{2})\s*$/.test(String(v || ''));
    const achar = (...res) => { for (const re of res) { const e = c.find(([k, v]) => re.test(k) && ehData(v)); if (e) return isoDe(e[1]); } return ''; };
    // Central: nome da central e filiais (F1 - Posto - CNPJ), quando a Etapa 4 tiver filiais
    const val = r.data().valores || {}, filiais = [].concat(...Object.keys(val).filter(k => /__fil$/.test(k) && Array.isArray(val[k])).map(k => val[k]));
    const nc = c.find(([k, v]) => /nome.*central|central.*nome/i.test(k) && v && !/\n/.test(v)) || c.find(([k, v]) => /central/i.test(k) && !/filia/i.test(k) && v && !/\n/.test(v) && !/^\s*central\s*$/i.test(v));
    const central = filiais.length || nc ? { nome: nc ? String(nc[1]).trim() : '', filiais: filiais.map(f => ({ cod: f.cod || '', tipo: f.tipo || '', cnpj: f.cnpj || '', razao: f.razao || '', info: f.info || null, dados: f.dados || null })) } : null;
    const simples = !central && c.some(([k, v]) => /^\s*(posto\s+)?simples\s*$/i.test(String(v || '')));
    return { dataBase: achar(/da[dt]a.*base|base.*da[dt]a/i, /base/i), start: achar(/start|in[ií]cio da implanta/i), central, simples, campos: Object.fromEntries(c), por: r.data().por || '', porUid: r.data().porUid || '' };
  } catch (e) { return null; }
}
// Logo do posto ou rede: anexo do Pré-Contrato com "logo" no nome do campo, reduzido para uma miniatura
async function logoDe(pid) {
  try {
    const R = Array.isArray(pid) ? pid : ['propostas', pid]; // cadastro direto: ['tasks', id]
    const an = await F.getDocs(F.collection(db, ...R, 'anexos'));
    // Aceita imagem pelo tipo ou pela extensão, e PDF (usa a primeira página)
    const ehImg = x => /^image\//.test(x.tipo || '') || /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(x.nome || ''), ehPdf = x => /pdf/i.test(x.tipo || '') || /\.pdf$/i.test(x.nome || '');
    const lista = an.docs.map(d => ({ id: d.id, ...d.data() })).filter(x => /logo|marca/i.test(x.campo || '') || /logo|marca/i.test(x.nome || ''));
    const a = lista.find(ehImg) || lista.find(ehPdf);
    if (!a) return '';
    const ps = await F.getDocs(F.collection(db, ...R, 'anexos', a.id, 'partes'));
    const b64 = ps.docs.sort((x, y) => x.id.localeCompare(y.id)).map(x => x.data().d).join('');
    let src;
    if (ehImg(a)) { const ext = (String(a.nome || '').match(/\.(\w+)$/) || [])[1] || 'png'; const tipo = /^image\//.test(a.tipo || '') ? a.tipo : 'image/' + (/svg/i.test(ext) ? 'svg+xml' : /jpe?g/i.test(ext) ? 'jpeg' : ext.toLowerCase()); src = `data:${tipo};base64,` + b64; }
    else {
      if (!window.ContratoSocial) await new Promise((ok, err) => { const sc = document.createElement('script'); sc.src = 'contrato-social.js'; sc.onload = ok; sc.onerror = err; document.head.appendChild(sc); });
      const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      src = (await window.ContratoSocial.miniatura(new File([u8], a.nome || 'logo.pdf', { type: 'application/pdf' }), 800)).url;
    }
    const img = await new Promise((ok, err) => { const i = new Image(); i.onload = () => ok(i); i.onerror = err; i.src = src; });
    // Corta as bordas brancas ou transparentes, para o logo ocupar o espaço todo
    const W = img.naturalWidth, H = img.naturalHeight, s0 = Math.min(1, 800 / Math.max(W, H)), w0 = Math.max(1, Math.round(W * s0)), h0 = Math.max(1, Math.round(H * s0));
    const t = document.createElement('canvas'); t.width = w0; t.height = h0; const g = t.getContext('2d'); g.drawImage(img, 0, 0, w0, h0);
    const px = g.getImageData(0, 0, w0, h0).data; let x0 = w0, y0 = h0, x1 = -1, y1 = -1;
    for (let y = 0; y < h0; y++) for (let x = 0; x < w0; x++) { const i = (y * w0 + x) * 4; if (px[i + 3] > 16 && (px[i] < 235 || px[i + 1] < 235 || px[i + 2] < 235)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    if (x1 < 0) { x0 = 0; y0 = 0; x1 = w0 - 1; y1 = h0 - 1; }
    const m = 4; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w0 - 1, x1 + m); y1 = Math.min(h0 - 1, y1 + m);
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1, k = Math.min(1, 360 / Math.max(cw, ch)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(cw * k)); c.height = Math.max(1, Math.round(ch * k));
    c.getContext('2d').drawImage(t, x0, y0, cw, ch, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  } catch (e) { return ''; }
}
// Razão social das filiais que vieram sem ela: aproveita a do card ou consulta pelo CNPJ
// Posto simples: mesmo quadro da Central, com o CNPJ do próprio posto
const baseSimples = (d, cnpj) => { if (d && !d.central && d.simples && dig(cnpj).length === 14) d.central = { tipo: 'simples', nome: '', filiais: [{ cod: '', tipo: 'Posto', cnpj: fmtCnpj(cnpj), razao: '', info: null, dados: Object.fromEntries(Object.entries(d.campos || {}).filter(([k, v]) => !/^\s*(posto\s+)?simples\s*$/i.test(String(v || '')))) }] }; };
async function razoesFiliais(c, antigo) {
  const ja = {}; ((antigo && antigo.filiais) || []).forEach(f => { if (f.info) ja[dig(f.cnpj)] = f.info; });
  for (const f of c.filiais || []) {
    const d = dig(f.cnpj); if (f.info || d.length !== 14) continue;
    f.info = ja[d] || (window.cnpjInfo ? await window.cnpjInfo(d) : null);
    if (!f.razao && f.info) f.razao = f.info.razao || '';
  }
}
// Dados das filiais da Central, vindos da consulta de CNPJ feita na Etapa 4
function verFiliais(t) {
  const c = (t && t.central) || {}, fd = v => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : v || ''; };
  const tel = v => { v = dig(v); return v.length >= 10 ? v.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3') : v; };
  const linha = (l, v) => v ? `<div><small>${l}</small>${esc(v)}</div>` : '';
  abrirDlg('filiais', tituloFiliais(t), (podeAjustarPosto() ? barraAjuste(t) : '') + filiaisHtml(t));
  anexosFiliais(t); ligarAjuste(t);
}
const tituloFiliais = t => { const c = (t && t.central) || {}; return c.tipo === 'simples' ? 'Posto - ' + (t.apelido || t.razao || '') : 'Filiais' + (nomeCentral(t) ? ' - ' + nomeCentral(t) : ''); };
// Equipe interna Argo (TASK sem revenda e sem perfil Vendedor, ou TASK marcado como também da Equipe interna Argo) e Administrador: alteram o nome e o "F1 - Loja" na tela Dados do posto.
// As regras do Firestore fazem a mesma conferência (firestore.rules, tasks/{id}).
function podeAjustarPosto() {
  if (ehAdmTask()) return true;
  const ps = perfil && Array.isArray(perfil.papeis) && perfil.papeis.length ? perfil.papeis : [(perfil && perfil.papel) || 'vendedor'];
  // 1.12.21.006: quem está numa revenda e foi marcado como também da Equipe interna Argo (equipeArgo) também altera
  return ps.includes('task') && ((!ps.includes('vendedor') && !(perfil && perfil.revenda)) || !!(perfil && perfil.revenda && perfil.equipeArgo === true));
}
const barraAjuste = t => `<div class="tkfilaj"><span class="hint">Equipe interna Argo: dá para alterar o nome ${t.central && t.central.tipo !== 'simples' ? 'da central' : 'do posto'} e o código e tipo ${(t.central.filiais || []).length > 1 ? 'das filiais' : 'da filial'}.</span><button type="button" data-aj="abrir"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg> Alterar</button></div>`;
function formAjuste(t) {
  const c = t.central || {}, simples = c.tipo === 'simples', tipos = ['Posto', 'Loja'];
  return `<form class="tkfilajf" id="tkAjForm" novalidate>
    <label class="full">${simples ? 'Nome do posto (aparece como "Posto - nome")' : 'Nome da central'}<input id="tkAjNome" value="${esc(simples ? (t.apelido || t.razao || '') : nomeCentral(t))}" maxlength="120" required></label>
    ${(c.filiais || []).map((f, j) => { const r = rotFil(t, f), ts = tipos.includes(r.tipo) || !r.tipo ? tipos : tipos.concat(r.tipo); return `<div class="tkfilajl" data-j="${j}"><small>${esc(f.razao || (f.info && f.info.razao) || '')} · ${esc(f.cnpj)}</small>
      <label>Código<input data-ajc value="${esc(r.cod)}" maxlength="10" placeholder="F1"></label>
      <label>Tipo<select data-ajt>${ts.map(o => `<option${r.tipo === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label></div>`; }).join('')}
    <div class="tkfilajb"><button type="button" data-aj="cancelar">Cancelar</button><button type="submit" class="primary" data-aj="salvar">Salvar</button></div>
  </form>`;
}
function ligarAjuste(t) {
  const body = $('tkDlgBody'); if (!body || !podeAjustarPosto()) return;
  const ab = body.querySelector('[data-aj="abrir"]');
  if (ab) ab.onclick = () => { body.querySelector('.tkfilaj').outerHTML = formAjuste(t); ligarAjuste(t); setTimeout(() => { const i = $('tkAjNome'); if (i) i.focus(); }, 30); };
  const fm = $('tkAjForm'); if (!fm) return;
  fm.querySelector('[data-aj="cancelar"]').onclick = () => { dmsg(''); verFiliais(tasks.find(x => x.id === t.id) || t); };
  fm.onsubmit = async e => {
    e.preventDefault();
    const c = t.central || {}, simples = c.tipo === 'simples', nome0 = $('tkAjNome').value.trim(), nome = simples ? nome0.replace(/^posto\s*-\s*/i, '').trim() : nome0;
    if (!nome) { dmsg('Informe o nome.'); $('tkAjNome').focus(); return; }
    const aj = { ...(t.ajFil || {}) }, cods = [];
    fm.querySelectorAll('.tkfilajl').forEach(l => {
      const f = (c.filiais || [])[+l.dataset.j]; if (!f) return;
      const cod = l.querySelector('[data-ajc]').value.trim().toUpperCase(), tipo = l.querySelector('[data-ajt]').value;
      cods.push(cod || f.cod || '');
      if ((cod || f.cod || '') === (f.cod || '') && tipo === (f.tipo || '')) delete aj[chFil(f)]; else aj[chFil(f)] = { cod: cod || f.cod || '', tipo };
    });
    const rep = cods.filter(Boolean).find((x, i, a) => a.indexOf(x) !== i); if (rep) { dmsg(`O código ${rep} está repetido.`); return; }
    const up = { ajFil: aj, ajPor: perfil.nome || perfil.email || '', ajEm: F.serverTimestamp() };
    if (simples) { up.apelido = nome; if (t.pre4 && t.pre4.pre) up['pre4.pre.nome'] = nome; } else up.centralNome = nome;
    const bt = fm.querySelector('[data-aj="salvar"]'); bt.disabled = true; dmsg('Salvando…');
    try {
      await F.updateDoc(F.doc(db, 'tasks', t.id), up);
      const novo = { ...t, ajFil: aj, ...(simples ? { apelido: nome } : { centralNome: nome }) };
      verFiliais(novo); dmsg('Alteração salva.'); msg('Dados do posto alterados.');
    } catch (er) { bt.disabled = false; dmsg(er && er.code === 'permission-denied' ? 'Só a Equipe interna Argo e o Administrador podem alterar esses dados.' : 'Não foi possível salvar (' + ((er && er.code) || 'erro') + ').'); }
  };
}
// 1.12.14.010 (pedido do Diego): datas de Base e Start e a modalidade (Presencial / Remoto) alteradas pela Equipe interna Argo e
// pelo ADM direto no card (linha "Base · Start · Presencial" e menu ···). Revenda e vendedor só veem. Depois do lançamento o Pré TASK
// fica só leitura (só o ADM salva), então o ajuste fica no próprio card, com datasAj; o Pré TASK passa a mostrar o que está no card.
const datasCard = (t, meta) => podeAjustarPosto() && !t.removido
  ? `<button type="button" class="tkc-meta tkc-datas tkc-datasbt" data-tk="datas" title="Alterar as datas de Base e Start e a modalidade" aria-label="${esc('Alterar datas e modalidade' + (meta ? ': ' + meta.replace(/<[^>]+>/g, '') : ''))}"><span>${meta || 'Definir datas de Base e Start'}</span>${ICO.lapis}</button>`
  : podeModal(t) ? `<button type="button" class="tkc-meta tkc-datas tkc-datasbt" data-tk="modal" title="Alterar a modalidade da implantação" aria-label="${esc('Alterar modalidade' + (meta ? ': ' + meta.replace(/<[^>]+>/g, '') : ''))}"><span>${meta || 'Definir a modalidade'}</span>${ICO.lapis}</button>`
  : meta ? `<span class="tkc-meta tkc-datas">${meta}</span>` : '';
// 1.12.28.002 (pedido do Diego): a modalidade também é do vendedor, do gerente e do TASK Implantação (modalidade.js). Quem não é da
// Equipe interna Argo altera só a modalidade; as datas continuam com a Equipe interna e o ADM.
const SM = () => window.sgModalidade;
// Só a proposta ligada ao card: a achada pelo CNPJ (propostaDe) pode ser de outra implantação
const propModal = t => (aprovadas || []).find(p => p.id === (t.propostaId || t.propostaVinc || t.id)) || null;
const rotMod = t => { if (!SM()) return t.modalidade || ''; const p = t.modalidade === 'Remoto' && !t.modQuem && propModal(t); return SM().rotulo(t.modalidade || '', t.modQuem || (p ? SM().atual(p).quem : '')); };
const podeModal = t => !!SM() && !!t && (!t.propostaId || !!propModal(t)) && SM().pode(perfil, { p: propModal(t), t });
function verModal(t) {
  if (!podeModal(t)) return;
  SM().abrir({ F, db, perfil, p: propModal(t), t, aoSalvar: n => { msg('Modalidade alterada para ' + SM().rotulo(n.mod, n.quem) + '.'); desenhar(); } });
}
// Modalidade alterada na proposta sem chegar ao card (ex.: pelo vendedor, antes de o card existir): o card acompanha
const acertandoModal = new Set();
function acertarModal() {
  if (!SM() || !tasksOk || !aprovadas || soConsulta() || !podeCriar) return;
  tasks.forEach(t => {
    const p = propModal(t); if (!p || !p.implAj || statusDe(t) === 'fin' || !podeModal(t)) return;
    const a = SM().atual(p), ms = SM().ms; if (!a.em || a.em <= Math.max(ms(t.modAj && t.modAj.em), ms(t.datasAj && t.datasAj.em), t.preSync || 0)) return;
    if (t.modalidade === a.mod && (t.modQuem || '') === a.quem) return;
    const k = t.id + ':' + a.em; if (acertandoModal.has(k)) return; acertandoModal.add(k);
    F.updateDoc(F.doc(db, 'tasks', t.id), { modalidade: a.mod, modQuem: a.quem, modAj: { antes: rotMod(t), por: p.implAj.por || '', uid: perfil.uid, em: F.serverTimestamp() } }).catch(e => console.warn('TASK: modalidade do card', t.id, e));
  });
}
function verDatas(t) {
  if (!t || !podeAjustarPosto()) return;
  const S = SM(), p = propModal(t), aj = t.datasAj, poMod = podeModal(t);
  const mod0 = { mod: S.MODS.find(x => x.toLowerCase() === String(t.modalidade || '').toLowerCase()) || '', quem: '' };
  if (mod0.mod === 'Remoto') mod0.quem = t.modQuem || (p ? S.atual(p).quem : '');
  S.estilos();
  abrirDlg('datas', 'Datas e modalidade - ' + nomeCard(t).nome, `<form class="tkfilajf tkdatasf" id="tkDtForm" novalidate>
    <p class="hint">Equipe interna Argo: altere aqui as datas e a modalidade da implantação. Vale para o card, o Pré TASK, a Agenda e o setor Start.</p>
    <div class="tkdtrow"><label>Data da Base<input type="date" id="tkDtBase" value="${esc(t.dataBase || '')}"></label>
      <label>Data do Start<input type="date" id="tkDtStart" value="${esc(t.start || '')}"></label></div>
    ${poMod ? S.camposHtml(mod0, !!p) : `<p class="hint">Modalidade: <b>${esc(rotMod(t) || 'não informada')}</b>. Com o TASK finalizado, só o ADM altera.</p>`}
    ${aj && aj.por ? `<small class="tkdtult">Última alteração: ${esc(aj.por)}${aj.em ? ' em ' + esc(fmtQ(aj.em)) : ''}</small>` : ''}
    <div class="tkfilajb"><button type="button" data-dt="cancelar">Cancelar</button><button type="submit" class="primary" data-dt="salvar">Salvar</button></div>
  </form>`);
  const fm = $('tkDtForm');
  const box = fm.querySelector('[data-mdlc]'); if (box) S.ligar(box, p, () => dmsg(''));
  fm.querySelector('[data-dt="cancelar"]').onclick = () => dlg().close();
  fm.onsubmit = async e => {
    e.preventDefault();
    const base = $('tkDtBase').value, start = $('tkDtStart').value, novo = box ? S.ler(box) : mod0, modal = novo.mod;
    if (base && start && base > start) { dmsg('A Data da Base precisa ser antes da Data do Start.'); if (window.sgFalta) sgFalta('tkDtBase', { msg: 'A Base vem antes do Start.' }); return; }
    const mudouMod = !!box && !(S.igual(novo, mod0) && novo.mod === (t.modalidade || '')), fm0 = mudouMod || !mod0.mod ? box && S.falta(novo, !!p) : ''; if (fm0) { dmsg(fm0); return; }
    const mud = [base !== (t.dataBase || '') ? `Data da Base ${t.dataBase ? fmtD(t.dataBase) : '(vazia)'} → ${base ? fmtD(base) : '(vazia)'}` : '',
      start !== (t.start || '') ? `Data do Start ${t.start ? fmtD(t.start) : '(vazia)'} → ${start ? fmtD(start) : '(vazia)'}` : '',
      mudouMod ? `Modalidade ${S.rotulo(t.modalidade, mod0.quem) || '(vazia)'} → ${S.rotulo(novo.mod, novo.quem)}` : ''].filter(Boolean);
    if (!mud.length) { dmsg('Nada mudou.'); return; }
    const mods = JSON.parse(JSON.stringify(t.mods || {})), impl = topos().find(m => /implant/i.test(m.titulo || '')) || topos()[0];
    if (impl) anotar(mods, impl.id, 'Alterou no card: ' + mud.join('; ') + '.');
    const up = { dataBase: base, start, datasAj: { por: quemSou(), em: Date.now() }, mods, alteradoEm: F.serverTimestamp(), alteradoPor: quemSou() };
    const bt = fm.querySelector('[data-dt="salvar"]'); bt.disabled = true; dmsg('Salvando…');
    try {
      // com a modalidade, a proposta e o card mudam no mesmo lote (modalidade.js)
      if (mudouMod) await S.gravar({ F, db, perfil, p, t, antes: mod0, novo, extra: up }); else await F.updateDoc(F.doc(db, 'tasks', t.id), up);
      Object.assign(t, { dataBase: base, start, datasAj: up.datasAj, mods });
      if (mud.some(x => /^Data do Start/.test(x)) && start) {
        const txt = `Start ${mud.find(x => /^Data do Start/.test(x)).includes('(vazia) →') ? 'agendado para ' : 'remarcado para '}${fmtD(start)} (${S.rotulo(novo.mod, novo.quem)}).`;
        avisarVendedor(t, 'Start remarcado', txt);
        vendsStart(t).filter(x => x.uid !== vendUid(t) && x.uid !== (perfil || {}).uid).forEach(x => { if (window.shotgunNotificar) window.shotgunNotificar({ titulo: `Você acompanha o start: ${t.apelido || t.razao || 'cliente'}`, texto: txt, para: x.uid, aba: 'tabTask' }).catch(er => console.warn('aviso vendedor do start', er)); });
      }
      dlg().close(); msg('Datas e modalidade alteradas: ' + mud.join('; ') + '.'); desenhar();
    } catch (er) { bt.disabled = false; dmsg(er && er.code === 'permission-denied' ? 'Não foi salvo: o seu perfil não altera estes dados, ou o TASK já foi finalizado.' : 'Não foi possível salvar (' + ((er && er.code) || 'erro') + ').'); }
  };
}
function filiaisHtml(t) {
  const c = (t && t.central) || {}, fd = v => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : v || ''; };
  const tel = v => { v = dig(v); return v.length >= 10 ? v.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3') : v; };
  const linha = (l, v) => v ? `<div><small>${l}</small>${esc(v)}</div>` : '';
  return (c.filiais || []).map(f => { const i = f.info || {}, r = rotFil(t, f); return `<div class="tkfilinfo"><h4>${esc([r.cod, r.tipo].filter(Boolean).join(' - '))}${f.f100 || (c.f100 && c.f100 === f.cod) ? ' <span class="tk100">F100</span>' : ''}<span>${esc(f.cnpj)}</span></h4>
    ${linha('Razão social', f.razao || i.razao)}${!i.municipio && f.cidade ? linha('Cidade', [f.cidade, f.uf].filter(Boolean).join(' - ')) : ''}${linha('Nome fantasia', i.fantasia)}${linha('Situação', i.situacao)}${linha('Abertura', fd(i.abertura))}${linha('Atividade principal', i.atividade)}${linha('Endereço', [i.endereco, [i.municipio, i.uf].filter(Boolean).join(' / '), i.cep ? 'CEP ' + String(i.cep).replace(/^(\d{5})(\d{3})$/, '$1-$2') : ''].filter(Boolean).join(' - '))}${linha('Telefone', tel(i.telefone))}${linha('E-mail', i.email)}
    ${Object.keys(f.dados || {}).length ? `<div class="tkfildados"><small>Dados da implantação</small><table>${Object.entries(f.dados).map(([k, x]) => `<tr><td>${esc(k)}</td><td>${valorOuLink(x)}</td></tr>`).join('')}</table></div>` : ''}
    <div class="tkfilanx" data-cod="${esc(f.cod)}"></div>
    ${f.info ? '' : '<p class="hint">Consulta do CNPJ ainda não disponível. Abra o TASK de novo em alguns instantes.</p>'}</div>`; }).join('') || '<p class="hint">Nenhuma filial informada.</p>';
}
function anexosFiliais(t) {
  const c = (t && t.central) || {};
  // Anexos da Etapa 4 de cada filial (campo começa com o código da filial)
  if (t && t.propostaId && c.tipo !== 'simples') anexosE4(t.propostaId).then(arqs => document.querySelectorAll('#tkDlgBody .tkfilanx').forEach(el => { const pre = el.dataset.cod + ' - '; el.innerHTML = botoesAnexos(t.propostaId, arqs.filter(a => String(a.campo || '').startsWith(pre)), pre); }));
  else if (t && t.propostaId) anexosE4(t.propostaId).then(arqs => { const el = document.querySelector('#tkDlgBody .tkfilanx'); if (el) el.innerHTML = botoesAnexos(t.propostaId, arqs); });
}
// Quem preencheu a Etapa 4 vira o responsável pelo cadastro
let todosU = [], vendsU = [];
const respE4 = d => { if (!d || !d.por) return null; const u = (d.porUid && todosU.find(x => x.uid === d.porUid)) || todosU.find(x => x.nome === d.por); return { uid: u ? u.uid : (d.porUid || 'nome:' + d.por), nome: u ? u.nome : d.por, email: d.porEmail || '' }; };
const completando = new Set();
function completarDatas() {
  if (soConsulta()) return;
  // Cadastro direto: só o logo (vem do anexo de logo do Pré TASK, guardado no próprio card)
  tasks.filter(t => t.origem === 'direto' && t.pre4 && (t.logoV !== 3 || !t.logo) && !completando.has(t.id)).forEach(t => {
    completando.add(t.id);
    logoDe(['tasks', t.id]).then(lg => { if (lg !== (t.logo || '') || t.logoV !== 3) return F.updateDoc(F.doc(db, 'tasks', t.id), { logo: lg, logoV: 3 }); }).catch(() => {});
  });
  // Ficha do cliente (Etapa 2): cadastro direto lançado sem ficha, ou com o Pré TASK salvo depois dela
  if (SP()) tasks.filter(t => t.origem === 'direto' && t.pre4 && !t.pre4.parcial && t.preOk !== false && (!t.ficha || (t.preSync || 0) > (t.ficha.em || 0)) && !completando.has('ficha:' + t.id)).forEach(t => {
    completando.add('ficha:' + t.id);
    const f = SP().juntarFicha(SP().fichaDe(t.pre4, 'direto', t.preSync || 0), t.ficha); if (f) F.updateDoc(F.doc(db, 'tasks', t.id), { ficha: f }).catch(() => {});
  });
  // A Central é conferida uma vez por sessão, para refletir alterações feitas depois na Etapa 4
  tasks.filter(t => t.propostaId && !completando.has(t.id)).forEach(t => {
    completando.add(t.id);
    (async () => {
      const up = {};
      { const d = await datasE4(t.propostaId); baseSimples(d, t.cnpj);
        // Pré TASK salvo depois da última sincronização: o card passa a refletir o que foi validado
        if (d && d.pre && d.emMs && d.emMs > (t.preSync || 0)) { Object.assign(up, { dataBase: d.dataBase, start: d.start, ...modDe(d, (aprovadas || []).find(x => x.id === t.propostaId)), preSync: d.emMs }); if (respE4(d)) up.respCadastro = { ...respE4(d), email: d.porEmail || '' }; } if (!t.respCadastro?.nome && respE4(d)) up.respCadastro = respE4(d); if (d && d.central) await razoesFiliais(d.central, t.central); const sig = c => c ? [c.tipo || '', c.nome, ...(c.filiais || []).map(f => [f.cod, f.tipo, f.cnpj, f.razao || '', f.info ? 1 : 0, JSON.stringify(Object.entries(f.dados || {}).sort())].join('|'))].join('\n') : ''; if (d && sig(d.central) !== sig(t.central)) up.central = d.central || null; }
      if (!t.dataBase && !up.preSync) { const d = await datasE4(t.propostaId); if (d && d.dataBase) up.dataBase = d.dataBase; else if (t.dataBase === undefined) up.dataBase = ''; if (!t.start && d && d.start) up.start = d.start; }
      // Logo: refaz se é de versão antiga ou se ainda não tinha (o anexo pode ter chegado depois)
      if (t.logoV !== 3 || !t.logo) { const lg = await logoDe(t.propostaId); if (lg !== (t.logo || '') || t.logoV !== 3) { up.logo = lg; up.logoV = 3; } }
      // Ficha do cliente (Etapa 2): card lançado sem ficha, ou Pré TASK salvo depois da ficha
      if (SP() && (!t.ficha || (up.preSync || t.preSync || 0) > (t.ficha.em || 0))) { const f = SP().juntarFicha(await fichaDaProposta(t.propostaId), t.ficha); if (f) up.ficha = f; }
      if (Object.keys(up).length) await F.updateDoc(F.doc(db, 'tasks', t.id), up);
    })().catch(() => {});
  });
}
// Ficha a partir do salvar final do Pré TASK da proposta (null se não há ou se está só no salvar parcial)
async function fichaDaProposta(pid) {
  try { const r = await F.getDoc(F.doc(db, 'propostas', pid, 'etapa4', 'dados')); return r.exists() && SP() ? SP().fichaDe(r.data(), 'proposta') : null; } catch (e) { return null; }
}
const limite = (pr, ms, padrao) => Promise.race([Promise.resolve(pr).catch(() => padrao), new Promise(ok => setTimeout(() => ok(padrao), ms))]);
// Cria o cadastro a partir da proposta (id do cadastro = id da proposta, para não duplicar)
async function criarDaProposta(pid, auto) {
  const ref = F.doc(db, 'tasks', pid);
  const atual = await F.getDoc(ref);
  // Removido pelo ADM: o automático respeita a remoção, a importação manual traz de volta
  if (atual.exists() && (auto || !atual.data().removido)) return null;
  const p = (await F.getDoc(F.doc(db, 'propostas', pid))).data();
  let v = {}; try { const r = await F.getDoc(F.doc(db, 'propostas', pid, 'etapa2', 'resposta')); if (r.exists()) v = r.data().valores || {}; } catch (e) {}
  const sc = window.splitCidade ? window.splitCidade(p.cidade) : { cidade: p.cidade || '', uf: '' };
  const d4 = (await datasE4(pid)) || {}; baseSimples(d4, v.cnpj || p.cnpj);
  // Consulta de CNPJ das filiais e miniatura do logo têm limite de tempo: antes, se uma delas travasse
  // (site de CNPJ sem responder, PDF do logo que não abre), o card nunca era criado (nem no automático, nem no Importar).
  // O que ficar faltando o completarDatas() refaz depois, com o card já no quadro.
  if (d4.central) await limite(razoesFiliais(d4.central), 15000, null);
  const logo = await limite(logoDe(pid), 15000, ''), ficha = await fichaDaProposta(pid);
  const novo = { dataBase: d4.dataBase || '', central: d4.central || null, logo, logoV: 3,
    apelido: v.fantasia || p.cliente || '', razao: v.razao || p.cliente || '', cnpj: dig(v.cnpj || p.cnpj), cidade: v.cidade || sc.cidade, uf: (v.uf || sc.uf || '').toUpperCase(),
    email: v.respEmail || v.finEmail || '', contato: v.respNome || (apvDe(p) ? p.contato || p.ctAceitoNome : p.ctAceitoNome || p.contato) || '', fone: v.respFone || p.fone || '',
    respCadastro: respE4(d4) || (auto ? null : { uid: perfil.uid, nome: perfil.nome || perfil.email }), respStart: null, start: d4.start || v.dataImpl || '', obs: v.obs || '',
    propostaId: pid, propostaNumero: p.numero || '', vendedor: p.vendedor || '', revenda: revDe[p.owner] || '', finalizado: false, status: 'fut', stAuto: true, ...modDe(d4, p), preSync: d4.emMs || 0, checklists: [],
    criado: F.serverTimestamp(), criadoPor: auto ? 'Automático (Etapa 4 concluída)' : (perfil.nome || perfil.email), auto: !!auto
  };
  if (ficha) novo.ficha = ficha;
  await F.setDoc(ref, novo);
  window.TK_aoPronto(pid, novo.apelido); // card nasce pronto (Pré TASK salvo): avisa quem é liberado pelo TASK pronto
  return novo;
}
// Pré TASK salvo (salvar final) por quem pode mexer no TASK: o card nasce na hora, sem depender
// de alguém estar com o quadro do TASK aberto. Respeita card removido e cadastro direto já vinculado à proposta.
window.TK_criarDaProposta = async pid => {
  if (!F || !db || !pid || !tasksOk || criando.has(pid) || removidas.has(pid)) return null;
  if (tasks.some(t => t.id === pid || t.propostaId === pid || t.propostaVinc === pid)) return null;
  criando.add(pid);
  try { return await criarDaProposta(pid, true); } finally { criando.delete(pid); }
};
// Remove o card (só ADM). Se veio de proposta, deixa a marca para o automático não recriar; a proposta volta para "Importar".
async function removerTask(id) {
  const t = tasks.find(x => x.id === id); if (!t) return;
  const pid = t.propostaId || '';
  if (pid || t.auto) await F.setDoc(F.doc(db, 'tasks', id), { removido: true, propostaId: pid || id, apelido: t.apelido || t.razao || '', removidoEm: F.serverTimestamp(), removidoPor: perfil.nome || perfil.email });
  else await F.deleteDoc(F.doc(db, 'tasks', id));
  return t;
}
let armadoCard = null;
// 1.12.08.005: o ADM marca o TASK como Finalizado (ou reabre) pelo menu ... do card. Finalizar tira a suspensão;
// reabrir devolve o status ao automático dos setores (se todos já estiverem concluídos, continua Finalizado).
async function marcarFinalizado(id, fin) {
  const t = tasks.find(x => x.id === id); if (!t) return;
  if (!admin) { msg('Só o ADM marca o TASK como finalizado.'); return; }
  const nome = t.apelido || t.razao || 'cliente';
  const novo = { ...t, stAuto: true, finManual: fin ? { por: quemSou(), uid: perfil.uid, em: Date.now() } : null, suspenso: fin ? null : t.suspenso }, st = statusCalc(novo);
  const up = { finManual: novo.finManual, status: st, finalizado: st === 'fin', stAuto: true, alteradoEm: F.serverTimestamp(), alteradoPor: quemSou() };
  if (fin && t.suspenso) up.suspenso = null;
  if (st === 'fin' && !t.finalizado) up.finalizadoEm = F.serverTimestamp(); else if (st !== 'fin' && t.finalizado) up.finalizadoEm = null;
  try {
    await F.updateDoc(F.doc(db, 'tasks', id), up); Object.assign(t, up, { finalizadoEm: st === 'fin' ? (t.finalizadoEm || { seconds: Date.now() / 1000 }) : null }); desenhar();
    if (fin) { avisarVendedor(t, 'TASK finalizado', `${quemSou()} marcou o TASK como finalizado.`); msg(`TASK ${nome} marcado como Finalizado. Para desfazer, use Reabrir TASK no menu … do card.`); }
    else msg(st === 'fin' ? `TASK ${nome} reaberto, mas todos os setores já estão concluídos: continua Finalizado.` : `TASK ${nome} reaberto: ${STATUS[st]}.`);
  } catch (er) { msg('Não foi possível salvar (' + (er.code || 'erro') + ').'); }
}
async function cliqueRemover(b, id) {
  if (!admin) return;
  if (armadoCard !== id) { armadoCard = id; b.textContent = 'Confirmar remoção'; b.classList.add('armado'); setTimeout(() => { if (armadoCard === id) { armadoCard = null; b.textContent = 'Remover'; b.classList.remove('armado'); } }, 5000); return; }
  armadoCard = null; b.disabled = true; b.textContent = 'Removendo…';
  try { const t = await removerTask(id); msg(`${t?.apelido || 'Card'} removido. A proposta ficou disponível em "Importar" de novo.`); }
  catch (er) { b.disabled = false; b.textContent = 'Remover'; msg('Não foi possível remover (' + (er.code || 'erro') + ').'); }
}
async function importar(pid, bt) {
  if (!podeCad) { dmsg('Só o Administrador e a Equipe interna Argo podem importar das propostas.'); return; }
  bt.disabled = true; bt.textContent = 'Importando…';
  try { const n = await criarDaProposta(pid, false); bt.closest('li').remove(); dmsg(n ? `${n.apelido} importado.` : 'Essa proposta já tinha virado cadastro.'); }
  catch (e) { bt.disabled = false; bt.textContent = 'Importar'; dmsg('Não foi possível importar (' + (e.code || 'erro') + ').'); }
}
// Alimentação automática: Etapa 4 concluída (dados de referência salvos pelo vendedor) vira cadastro no TASK
const criando = new Set();
const soConsulta = () => leitura || document.body.classList.contains('is-dir'); // gerente (leitura) e Diretoria: nada automático
function sincronizar() {
  if (!tasksOk || !aprovadas || soConsulta()) return;
  const tem = new Set([...tasks.flatMap(t => [t.id, t.propostaId, t.propostaVinc]).filter(Boolean), ...removidas]);
  aprovadas.filter(p => p.ctAceitoEm && p.e4Em && !tem.has(p.id) && !criando.has(p.id)).forEach(p => {
    criando.add(p.id);
    criarDaProposta(p.id, true).then(n => { if (n) msg(`Novo cadastro automático: ${n.apelido} (Etapa 4 concluída).`); })
      .catch(e => console.warn('TASK automático', p.id, e)).finally(() => criando.delete(p.id));
  });
  voltarPronto();
}
// O ADM salvou parcial (o card voltou para "Em preparação") e o vendedor completou e enviou de novo: o vendedor não grava no card,
// então quem é ADM ou TASK completa aqui, como na criação do card. Olha uma vez cada envio (e4Em). A transação confere de novo
// que o Pré TASK não voltou a parcial e que ninguém já atualizou, para o aviso de TASK pronto sair uma vez só.
const prontoVisto = {};
// Pré TASK salvo parcial antes da 1.12.29.021: a proposta seguia marcada como lançada (e4Em) e o CRM mostrava "No TASK"
const reabrirPasso4 = p => !(admin || p.owner === (perfil || {}).uid) ? null : F.runTransaction(db, async tx => {
  const rp = F.doc(db, 'propostas', p.id), r4 = await tx.get(F.doc(db, 'propostas', p.id, 'etapa4', 'dados')), r = await tx.get(rp);
  if (r4.exists() && r4.data().parcial && r.exists() && r.data().e4Em) tx.update(rp, { e4Em: null, e4PorUid: perfil.uid });
});
function voltarPronto() {
  tasks.filter(t => t.propostaId && t.origem !== 'direto' && t.preOk === false && !t.finalizado).forEach(t => {
    const p = aprovadas.find(x => x.id === t.propostaId), e4 = p && p.e4Em && p.e4Em.toMillis ? p.e4Em.toMillis() : 0;
    if (!e4 || prontoVisto[t.id] === e4) return; prontoVisto[t.id] = e4;
    (async () => {
      const d = await datasE4(p.id); if (!d) await reabrirPasso4(p); if (!d || !d.pre) return; // null = ainda parcial
      const ficha = await fichaDaProposta(p.id), ref = F.doc(db, 'tasks', t.id);
      const ok = await F.runTransaction(db, async tx => {
        const r4 = await tx.get(F.doc(db, 'propostas', p.id, 'etapa4', 'dados')), rt = await tx.get(ref), at = rt.exists() ? rt.data() : null;
        if (!at || at.removido || at.preOk !== false || !r4.exists() || r4.data().parcial) return false;
        const up = { preOk: true, preFaltas: [], dataBase: d.dataBase, start: d.start, ...modDe(d, p), central: d.central || null, preSync: d.emMs || Date.now(), alteradoEm: F.serverTimestamp(), alteradoPor: d.por || 'Pré TASK' };
        if (respE4(d)) up.respCadastro = { ...respE4(d), email: d.porEmail || '' };
        if (ficha) up.ficha = SP().juntarFicha(ficha, at.ficha);
        tx.update(ref, up); return true;
      });
      if (ok) { msg(`Pré TASK completo: ${t.apelido || p.cliente || ''} está pronto no TASK.`); window.TK_aoPronto(t.id, t.apelido || p.cliente || ''); }
    })().catch(e => { console.warn('TASK: Pré TASK completado', t.id, e); if (e && e.code !== 'permission-denied') setTimeout(() => { delete prontoVisto[t.id]; }, 60000); });
  });
}

async function verProposta(pid, bt) {
  const janela = window.open('', '_blank'); const txt = bt.textContent; bt.disabled = true; bt.textContent = 'Abrindo…';
  try {
    const snap = await F.getDoc(F.doc(db, 'propostas', pid, 'arquivo', 'pdf'));
    if (!snap.exists()) throw new Error('PDF não encontrado');
    const bin = atob(snap.data().b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([u8], { type: 'application/pdf' }));
    if (janela && !janela.closed) janela.location.href = url; else window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  } catch (e) { if (janela) janela.close(); msg('Não foi possível abrir a proposta (' + (e.code || e.message) + ').'); }
  finally { bt.disabled = false; bt.textContent = txt; }
}

async function verDados(pid) {
  const p = (aprovadas || []).find(x => x.id === pid) || {};
  abrirDlg('e2', 'Dados complementares · ' + (p.cliente || ''), '<p class="hint">Carregando…</p>');
  try {
    const [r, an] = await Promise.all([F.getDoc(F.doc(db, 'propostas', pid, 'etapa2', 'resposta')), F.getDocs(F.collection(db, 'propostas', pid, 'anexos'))]);
    const d = r.exists() ? r.data() : { campos: {} };
    const arqs = an.docs.map(x => ({ id: x.id, ...x.data() })).filter(x => !x.etapa);
    $('tkDlgBody').innerHTML = `<div id="tkE2" data-pid="${esc(pid)}">
      ${d.em ? `<p class="hint">Enviado pelo cliente em ${esc(fmtTs(d.em))}.</p>` : ''}
      <table class="tkdados"><tbody>${Object.entries(d.campos || {}).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('') || '<tr><td>Sem respostas salvas.</td></tr>'}</tbody></table>
      ${arqs.length ? `<h4 class="tkh4">Anexos</h4><div class="tkanexos">${arqs.map(x => { if (/logo/i.test(x.campo || '')) { const v = d.valores || {}, ext = (String(x.nome || '').match(/\.[^.]+$/) || [''])[0]; x.nome = [dig(v.cnpj), v.razao].map(y => String(y || '').replace(/[\\/:*?"<>|]+/g, '-').trim()).filter(Boolean).concat('Logo').join('_') + ext; } return x; }).map(x => `<button type="button" data-anexo="${esc(x.id)}" data-nome="${esc(x.nome)}">⬇ ${esc(x.nome)} <small>${esc(x.campo || '')} · ${(Number(x.tamanho || 0) / 1048576).toFixed(1)} MB</small></button>`).join('')}</div>` : ''}
      <div class="tkacts" style="margin-top:12px"><button type="button" id="tkE2Copiar">Copiar dados</button></div></div>`;
    $('tkE2').dataset.texto = d.texto || Object.entries(d.campos || {}).map(([k, v]) => k + ': ' + v).join('\n');
  } catch (e) { $('tkDlgBody').innerHTML = `<p class="hint">Não foi possível carregar (${esc(e.code || e.message)}).</p>`; }
}
async function verContrato(pid, bt) {
  const janela = window.open('', '_blank'); const txt = bt.textContent; bt.disabled = true; bt.textContent = 'Abrindo…';
  try {
    const p = (aprovadas || []).find(x => x.id === pid) || (await F.getDoc(F.doc(db, 'propostas', pid))).data();
    if (apvDe(p)) { // o PDF original da Aprovei
      const url = URL.createObjectURL((await window.sgAprovei.ler(F, db, pid, p)).blob);
      if (janela && !janela.closed) janela.location.href = url; else window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 120000); return;
    }
    const snap = await F.getDoc(F.doc(db, 'propostas', pid, 'arquivo', 'contrato'));
    if (!snap.exists()) throw new Error('contrato não encontrado');
    const d = snap.data(), C = typeof CFG !== 'undefined' ? CFG : {};
    if (typeof logoAtual === 'function' && window.contratoPdfLogo) await window.contratoPdfLogo(logoAtual());
    const doc = window.contratoPdf({ titulo: d.titulo, texto: d.texto, numero: p.numero, logo: typeof logoAtual === 'function' ? logoAtual() : undefined, logoW: C.logoW, logoH: C.logoH, marca: window.marcaContrato ? window.marcaContrato() : null,
      aceite: window.sgAceitePdf ? await window.sgAceitePdf({ id: pid, ...p }, d) : null });
    const url = URL.createObjectURL(doc.output('blob'));
    if (janela && !janela.closed) janela.location.href = url; else window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  } catch (e) { if (janela) janela.close(); msg('Não foi possível abrir o contrato (' + (e.code || e.message) + ').'); }
  finally { bt.disabled = false; bt.textContent = txt; }
}
// Valor que é um link: mostra só um botão para copiar
const valorOuLink = v => { const t = String(v == null ? '' : v).trim(); return /^https?:\/\/\S+$/i.test(t) ? `<button type="button" class="tkcopia" data-link="${esc(t)}">Copiar link</button>` : esc(v); };
const botoesAnexos = (pid, arqs, tira) => arqs.length ? `<h4 class="tkh4">Anexos</h4><div class="tkanexos">${arqs.map(x => `<button type="button" data-anexo="${esc(x.id)}" data-pid="${esc(pid)}" data-nome="${esc(x.nome)}">⬇ ${esc(x.nome)} <small>${esc(tira ? String(x.campo || '').replace(tira, '') : x.campo || '')} · ${(Number(x.tamanho || 0) / 1024).toFixed(0)} KB</small></button>`).join('')}</div>` : '';
// Anexos da Etapa 4, com o nome padrão (F1_CNPJ_Senha) guardado nas respostas
const anexosE4 = async pid => {
  try {
    const [an, r] = await Promise.all([F.getDocs(F.collection(db, 'propostas', pid, 'anexos')), F.getDoc(F.doc(db, 'propostas', pid, 'etapa4', 'dados')).catch(() => null)]);
    const nomes = {}; Object.values((r && r.exists() && r.data().valores) || {}).forEach(l => { if (Array.isArray(l)) l.forEach(a => { if (a && a.id && a.nome) nomes[a.id] = a.nome; }); });
    return an.docs.map(x => ({ id: x.id, ...x.data() })).filter(x => x.etapa === 4).map(x => ({ ...x, nome: nomes[x.id] || x.nome }));
  } catch (e) { return []; }
};
async function verRef(pid) {
  const p = (aprovadas || []).find(x => x.id === pid) || {};
  abrirDlg('e4', 'Dados referência implantação · ' + (p.cliente || ''), '<p class="hint">Carregando…</p>');
  try {
    const [r, arqs] = await Promise.all([F.getDoc(F.doc(db, 'propostas', pid, 'etapa4', 'dados')), anexosE4(pid)]); const d = r.exists() ? r.data() : { campos: {} };
    $('tkDlgBody').innerHTML = `${d.por ? `<p class="hint">Preenchido por ${esc(d.por)}${d.em ? ' em ' + esc(fmtTs(d.em)) : ''}.</p>` : ''}
      <table class="tkdados"><tbody>${Object.entries(d.campos || {}).map(([k, v]) => `<tr><th>${esc(k)}</th><td style="white-space:pre-wrap">${valorOuLink(v)}</td></tr>`).join('') || '<tr><td>Nada preenchido.</td></tr>'}</tbody></table>${botoesAnexos(pid, arqs)}`;
  } catch (e) { $('tkDlgBody').innerHTML = `<p class="hint">Não foi possível carregar (${esc(e.code || e.message)}).</p>`; }
}
async function baixarAnexo(pid, aid, bt) {
  bt.disabled = true;
  try {
    const meta = (await F.getDoc(F.doc(db, 'propostas', pid, 'anexos', aid))).data();
    const ps = await F.getDocs(F.collection(db, 'propostas', pid, 'anexos', aid, 'partes'));
    const b64 = ps.docs.sort((x, y) => x.id.localeCompare(y.id)).map(x => x.data().d).join('');
    const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([u8], { type: meta.tipo || 'application/octet-stream' }));
    const l = document.createElement('a'); l.href = url; l.download = bt.dataset.nome || meta.nome || 'anexo'; document.body.appendChild(l); l.click(); l.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) { dmsg('Não foi possível baixar o anexo (' + (e.code || e.message) + ').'); }
  finally { bt.disabled = false; }
}

/* ---------- 1.12.10.028: Publicar (card do TASK) ----------
   Monta a mensagem para o grupo dos setores no WhatsApp: saudação pela hora, cidade e Estado do cliente, os dados do Pré TASK,
   os anexos como links e o agradecimento com o nome do vendedor. O WhatsApp não anexa arquivo por link: cada anexo vai como um
   link do próprio Shotgun (?sga=...), que só abre com login de quem já pode ver o card (TASK, ADM ou o vendedor dono).
   O certificado digital e a senha dele nunca entram na mensagem: ficam no card. tasks/{id}.publicado = { em, por, uid } */
const UF_NOME = { AC: 'do Acre', AL: 'de Alagoas', AP: 'do Amapá', AM: 'do Amazonas', BA: 'da Bahia', CE: 'do Ceará', DF: 'do Distrito Federal', ES: 'do Espírito Santo', GO: 'de Goiás', MA: 'do Maranhão', MT: 'de Mato Grosso', MS: 'de Mato Grosso do Sul', MG: 'de Minas Gerais', PA: 'do Pará', PB: 'da Paraíba', PR: 'do Paraná', PE: 'de Pernambuco', PI: 'do Piauí', RJ: 'do Rio de Janeiro', RN: 'do Rio Grande do Norte', RS: 'do Rio Grande do Sul', RO: 'de Rondônia', RR: 'de Roraima', SC: 'de Santa Catarina', SP: 'de São Paulo', SE: 'de Sergipe', TO: 'do Tocantins' };
const pubBase = () => location.href.split('#')[0].split('?')[0];
const pubLink = q => pubBase() + '?' + new URLSearchParams(q).toString();
const saudacao = (d = new Date()) => { const h = d.getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
const pubBtn = t => { const p = t.publicado, quando = p && p.em ? new Date(p.em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '';
  return `<button type="button" class="tkpub${p ? ' ok' : ''}" data-tk="publicar" title="${esc(p ? `Publicado em ${quando}${p.por ? ' por ' + p.por : ''}. Toque para publicar de novo.` : 'Gerar a mensagem com os dados e anexos do cliente para o grupo dos setores no WhatsApp')}">${p ? ICO.ok : '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7z"/></svg>'}${p ? 'Publicado' : 'Publicar'}</button>`; };
// Cidade e UF do cliente: F100 / primeira filial, depois o card, depois a proposta ("Cuiabá - MT")
function cidadeUf(t, p) {
  const fs = (t.central && t.central.filiais) || [], f = fs.find(x => x.f100) || fs[0] || {}, inf = f.info || {};
  const [pc, pu] = String((p && p.cidade) || '').split(/\s+-\s+/);
  const [tc, tu] = String(t.cidade || '').split(/\s+-\s+/);
  const cid = f.cidade || inf.municipio || tc || pc || '', uf = String(f.uf || inf.uf || t.uf || tu || (p && p.uf) || pu || '').trim().toUpperCase();
  return { cid: String(cid).trim(), uf: UFS_BR.has(uf) ? uf : '' };
}
const tipoAnexo = a => { const s = (a.campo || '') + ' ' + (a.nome || '');
  if (/certificad/i.test(a.campo || '') || /\.(pfx|p12)$/i.test(a.nome || '')) return 'cert';
  if (/contrato\s*social/i.test(s)) return 'cs';
  if (/logo|marca/i.test(s)) return 'logo';
  return ''; };
const tsMs = x => x && x.toMillis ? x.toMillis() : x && x.seconds ? x.seconds * 1000 : 0;
async function dadosPublicar(t) {
  const p = propostaDe(t), R = p ? ['propostas', p.id] : ['tasks', t.id];
  const ler = async (...c) => { try { const r = await F.getDoc(F.doc(db, ...c)); return r.exists() ? r.data() : null; } catch (e) { return null; } };
  const lista = async R2 => { try { return (await F.getDocs(F.collection(db, ...R2, 'anexos'))).docs.map(d => ({ id: d.id, R: R2, ...d.data() })); } catch (e) { return []; } };
  const termos = async pref => { try { return (await F.getDocs(F.query(F.collection(db, 'termosPix'), F.where('origem', '>=', pref), F.where('origem', '<', pref + '')))).docs.map(d => ({ id: d.id, ...d.data() })); } catch (e) { return []; } };
  const [e4, an1, an2, tp1, tp2] = await Promise.all([p ? ler('propostas', p.id, 'etapa4', 'dados') : Promise.resolve(t.pre4 || null), lista(R), p ? lista(['tasks', t.id]) : Promise.resolve([]), termos((p ? 'p_' + p.id : 't_' + t.id) + '|'), p ? termos('t_' + t.id + '|') : Promise.resolve([])]);
  const anexos = an1.concat(an2), ult = tp => anexos.filter(a => tipoAnexo(a) === tp).sort((a, b) => tsMs(b.em) - tsMs(a.em))[0] || null;
  return { p, e4: e4 || {}, anexos, cs: ult('cs'), logo: ult('logo'), cert: ult('cert'), termos: tp1.concat(tp2) };
}
// 1.12.30.005: Filial Nova em Central mostra qual filial entra e o tipo ("Central · Filial 8 · Loja"), não a quantidade:
// "1 filial" parecia ser a filial 1 ou o tamanho da Central. Base Nova segue com a quantidade.
function linhaCentral(t, sub) {
  const c = t.central || {}, fs = (c.filiais || []).map(f => rotFil(t, f)).filter(r => r.cod);
  if (c.inclusao !== 'Filial Nova em Central' || !fs.length) return sub;
  const num = r => String(r.cod).trim().replace(/^F(?=\d+$)/i, '');
  return 'Central · ' + (fs.length === 1 ? ['Filial ' + num(fs[0]), fs[0].tipo].filter(Boolean).join(' · ') : 'Filiais ' + fs.map(r => num(r) + (r.tipo ? ' (' + r.tipo + ')' : '')).join(', '));
}
// Texto da mensagem (negrito do WhatsApp: *texto*)
function textoPublicar(t, D, sel) {
  const { p, e4 } = D, nc = nomeCard(t), { cid, uf } = cidadeUf(t, p);
  const [art, ...un] = String(UF_NOME[uf] || '').split(' ');
  const onde = [cid ? `na cidade de *${cid}*` : '', uf ? `no estado ${art} *${un.join(' ')} (${uf})*` : ''].filter(Boolean).join(', ');
  const L = [`${saudacao()}! Venho por meio desta informar mais um cliente${onde ? ' ' + onde : ''}, segue dados e informações:`];
  // Cliente
  const fs = (t.central && t.central.filiais) || [], f = fs.find(x => x.f100) || fs[0] || {}, inf = f.info || {};
  const razao = f.razao || inf.razao || t.razao || (p && p.cliente) || '', cnpj = fmtCnpj(f.cnpj || t.cnpj || (p && p.cnpj) || '');
  const end = [[inf.endereco || inf.rua, inf.numero].filter(Boolean).join(', '), inf.bairro].filter(Boolean).join(' · ');
  const cli = [nc.nome, razao && razao !== nc.nome ? 'Razão social: ' + razao : '', cnpj ? 'CNPJ: ' + cnpj : '', t.central ? (t.central.tipo === 'simples' ? 'Posto simples' : linhaCentral(t, nc.sub)) : '', end ? 'Endereço: ' + end : '', cid || uf ? 'Cidade: ' + [cid, uf].filter(Boolean).join('/') : ''].filter(Boolean);
  L.push('', '*🏢 CLIENTE*', ...cli);
  // Dados do Pré TASK, na ordem das seções. Fora: senhas, anexos (nomes de arquivo) e o que já foi no bloco do cliente
  const campos = e4.campos || {}, anxLab = new Set(D.anexos.map(a => String(a.campo || '').trim()).filter(Boolean));
  const ehArq = v => String(v).split('\n').every(x => /\.[a-z0-9]{2,4}$/i.test(x.trim()));
  const fora = (k, v) => /senha/i.test(k) || /\.(pfx|p12)\b/i.test(String(v)) || anxLab.has(k) || anxLab.has(k.replace(/^F\d+\s*-\s*/, ''));
  const usados = new Set(), linhaDe = (rot, v) => { const s = String(v).trim(); return s.includes('\n') ? [rot + ':', ...s.split('\n').map(x => '• ' + x.trim()).filter(x => x !== '• ')] : [rot + ': ' + s]; };
  const secoes = Array.isArray(e4.secoes) && e4.secoes.length ? e4.secoes : [{ titulo: 'Dados', labels: Object.keys(campos) }];
  secoes.forEach(s => {
    const out = [];
    (s.labels || []).forEach(lab => {
      if (!lab || / - $/.test(lab)) return;
      const ks = [lab, ...Object.keys(campos).filter(k => k.endsWith(' - ' + lab) && /^F\d+ - /.test(k))];
      ks.forEach(k => { const v = campos[k]; if (usados.has(k) || v == null || typeof v === 'object' || !String(v).trim() || fora(k, v) || ehArq(v)) return; usados.add(k); out.push(...linhaDe(k.replace(/^(F\d+) - (.+)$/, '$1 · $2'), v)); });
    });
    if (out.length) L.push('', `*${String(s.titulo || '').toUpperCase()}*`, ...out);
  });
  // Anexos
  const ax = [];
  if (sel.cs && D.cs) ax.push('Contrato social: ' + pubLink({ sga: 'anexo', r: D.cs.R[0] === 'tasks' ? 't' : 'p', id: D.cs.R[1], a: D.cs.id }));
  if (sel.ct && temCt(p)) ax.push('Contrato Argo' + (apvDe(p) ? ' (assinado na Aprovei)' : p.ctAceitoEm ? '' : ' (aguardando aceite)') + ': ' + pubLink({ sga: 'contrato', p: p.id }));
  if (sel.pix) D.termos.forEach(x => ax.push((window.TermoPix ? window.TermoPix.nomeTermo({ tipo: /\|gpos$/.test(x.origem || '') ? 'gpos' : 'tef' }) : 'Termo do PIX') + (/\|f\d+__/.test(x.origem || '') ? ' (' + ((fs[+((x.origem || '').match(/\|f(\d+)__/) || [])[1]] || {}).cod || '') + ')' : '') + ': ' + (x.aceitoEm ? pubLink({ sga: 'termo', id: x.id }) : 'aguardando assinatura do cliente')));
  if (sel.logo && D.logo) ax.push('Logo: ' + pubLink({ sga: 'anexo', r: D.logo.R[0] === 'tasks' ? 't' : 'p', id: D.logo.R[1], a: D.logo.id }));
  if (sel.cert && D.cert) ax.push('Certificado digital: no card do TASK (acesso restrito) 🔒');
  if (ax.length) L.push('', '*📎 ANEXOS*', ...ax);
  L.push('', '*🔗 Card no Shotgun:* ' + pubLink({ sga: 'card', t: t.id }));
  const vend = (p && p.vendedor) || (t.respCadastro && t.respCadastro.nome) || perfil.nome || '';
  L.push('', 'Desde já agradeço a todos os envolvidos, fico à disposição para maiores esclarecimentos caso necessário.');
  if (vend) L.push('', '*' + vend + '*');
  return L.join('\n');
}
async function formPublicar(id) {
  const t = tasks.find(x => x.id === id); if (!t) return;
  abrirDlg('publicar', 'Publicar cliente · ' + nomeCard(t).nome, '<p class="hint">Montando a mensagem…</p>');
  let D; try { D = await dadosPublicar(t); } catch (e) { $('tkDlgBody').innerHTML = `<p class="hint">Não foi possível montar a mensagem (${esc(e.code || e.message)}).</p>`; return; }
  if (dlg().dataset.modo !== 'publicar') return;
  const p = D.p, kb = a => a && a.tamanho ? (a.tamanho > 1048576 ? (a.tamanho / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(a.tamanho / 1024)) + ' KB') : '';
  const assin = D.termos.filter(x => x.aceitoEm).length;
  const itens = [
    { k: 'cs', nome: 'Contrato social', ok: !!D.cs, info: D.cs ? kb(D.cs) : 'não encontrado' },
    { k: 'ct', nome: 'Contrato Argo', ok: temCt(p), info: !p ? 'cadastro direto: não se aplica' : apvDe(p) ? 'assinado na Aprovei' + (temCt(p) ? ', PDF' : ', sem PDF') : p.ctAceitoEm ? 'aceito, PDF' : p.ctEm ? 'aguardando aceite' : 'não gerado' },
    { k: 'pix', nome: 'Termo do PIX', ok: D.termos.length > 0, info: D.termos.length ? (assin === D.termos.length ? 'assinado' : assin ? assin + ' de ' + D.termos.length + ' assinados' : 'aguardando assinatura') : 'não há termo' },
    { k: 'logo', nome: 'Logo', ok: !!D.logo, info: D.logo ? kb(D.logo) : 'não encontrado' }
  ];
  $('tkDlgBody').innerHTML = `<div class="tkpubw">
    <p class="hint">Os links abrem no Shotgun e só funcionam com login de quem já vê este card. Confira o texto, toque em <b>Abrir no WhatsApp</b> e escolha o grupo.</p>
    <div class="tkpubanx"><b>Anexos que vão como link</b>${itens.map(x => `<label class="tkpubax${x.ok ? '' : ' off'}"><input type="checkbox" data-pubsel="${x.k}"${x.ok ? ' checked' : ' disabled'}><span>${esc(x.nome)}</span><small>${esc(x.info)}</small></label>`).join('')}
      ${D.cert ? `<label class="tkpubax lock"><input type="checkbox" data-pubsel="cert" checked><span>Certificado digital<small>O arquivo e a senha não vão no WhatsApp: a mensagem só avisa que está no card do TASK.</small></span></label>` : '<div class="tkpubax off"><span>Certificado digital</span><small>não encontrado</small></div>'}</div>
    <label class="tkpubtx"><b>Mensagem</b><small>Dá para editar antes de enviar. Marcar ou desmarcar um anexo monta o texto de novo.</small><textarea id="tkPubTxt" rows="16" spellcheck="true"></textarea></label>
    <div class="tkacts"><button type="button" id="tkPubCopiar">Copiar texto</button><button type="button" class="primary" id="tkPubWa">Abrir no WhatsApp</button></div>
    ${t.publicado && t.publicado.em ? `<p class="hint">Já publicado em ${esc(new Date(t.publicado.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }))}${t.publicado.por ? ' por ' + esc(t.publicado.por) : ''}.</p>` : ''}</div>`;
  const box = $('tkDlgBody'), sel = () => Object.fromEntries([...box.querySelectorAll('[data-pubsel]')].map(x => [x.dataset.pubsel, x.checked]));
  const montar = () => { $('tkPubTxt').value = textoPublicar(t, D, sel()); };
  montar(); box.querySelectorAll('[data-pubsel]').forEach(x => x.addEventListener('change', montar));
  const marcar = async () => { const por = perfil.nome || perfil.email || ''; try { await F.updateDoc(F.doc(db, 'tasks', t.id), { publicado: { em: Date.now(), por, uid: perfil.uid || '' } }); } catch (e) { console.warn('Publicar: marca no card', e); } };
  $('tkPubCopiar').addEventListener('click', async () => { const tx = $('tkPubTxt').value; try { await navigator.clipboard.writeText(tx); dmsg('Texto copiado. Cole no grupo do WhatsApp.'); marcar(); } catch (e) { $('tkPubTxt').select(); dmsg('Não foi possível copiar pelo botão. O texto ficou selecionado: use Ctrl+C.'); } });
  $('tkPubWa').addEventListener('click', () => { window.sgWa.abrir('', $('tkPubTxt').value); dmsg('WhatsApp aberto com a mensagem. Escolha o grupo dos setores e envie.'); marcar(); });
}
// Links da mensagem (?sga=anexo|contrato|card): abrem depois do login, numa janela com o botão para baixar (o navegador
// bloqueia download e janela nova sem um toque da pessoa)
let sgaFeito = false;
function linkPublicado() {
  if (sgaFeito) return; const q = new URLSearchParams(location.search), a = q.get('sga'); if (!a) return; sgaFeito = true;
  try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
  setTimeout(async () => {
    if (a === 'card') { const tid = q.get('t'); for (let i = 0; i < 60 && !tasks.find(x => x.id === tid); i++) await new Promise(r => setTimeout(r, 250)); const t = tasks.find(x => x.id === tid);
      if ($('tabTask')) $('tabTask').click(); if (!t) { msg('Card do TASK não encontrado ou sem acesso.'); return; } formDados(t);
      // o app pode ainda abrir a aba Hoje logo depois do login: volta para o TASK (com a janela do card aberta) até a pessoa tocar em algo
      let mexeu = false; const pare = () => { mexeu = true; }; document.addEventListener('pointerdown', pare, { once: true, capture: true });
      for (let i = 0; i < 40 && !mexeu; i++) { await new Promise(r => setTimeout(r, 250)); if (!mexeu && $('viewTask') && $('viewTask').hidden && $('tabTask')) $('tabTask').click(); }
      return; }
    // 1.12.10.030: contrato, termo do PIX e anexos abrem na mesma tela: miniatura, Visualizar (na própria tela) e Baixar
    if (a === 'contrato') { const pid = q.get('p'); return verArquivo('Contrato Argo', 'Contrato do cliente', async () => ({ blob: await contratoBlob(pid), nome: 'Contrato Argo.pdf' })); }
    if (a === 'termo') { const id = q.get('id') || ''; return verArquivo('Termo do PIX', 'Termo de adesão assinado pelo cliente', async () => {
      const r = await F.getDoc(F.doc(db, 'termosPix', id)); if (!r.exists()) throw new Error('termo não encontrado'); const d = r.data();
      if (!window.TermoPix) throw new Error('não deu para montar o termo');
      return { blob: window.TermoPix.pdf(d).output('blob'), nome: (d.tipo === 'gpos' ? 'Termo de adesao PIX PDV movel - ' : 'Termo de adesao PIX TEF - ') + String((d.cliente || {}).razao || 'cliente').replace(/[\\/:*?"<>|]/g, '') + '.pdf' }; }); }
    if (a === 'anexo') {
      const R = [q.get('r') === 't' ? 'tasks' : 'propostas', q.get('id') || ''], aid = q.get('a') || '';
      return verArquivo('Anexo do cliente', '', async () => {
        const r = await F.getDoc(F.doc(db, ...R, 'anexos', aid)); if (!r.exists()) throw new Error('anexo não encontrado'); const m = r.data();
        if (tipoAnexo(m) === 'cert') throw new Error('o certificado digital só abre pelo card do TASK');
        return { blob: await blobAnexo(R, aid, m), nome: m.nome || 'anexo', rotulo: m.campo || 'Anexo' };
      });
    }
  }, 300);
}
async function contratoBlob(pid) {
  const p = (aprovadas || []).find(x => x.id === pid) || (await F.getDoc(F.doc(db, 'propostas', pid))).data() || {};
  if (apvDe(p)) return (await window.sgAprovei.ler(F, db, pid, p)).blob;
  const snap = await F.getDoc(F.doc(db, 'propostas', pid, 'arquivo', 'contrato'));
  if (!snap.exists()) throw new Error('contrato não encontrado');
  const d = snap.data(), C = typeof CFG !== 'undefined' ? CFG : {};
  if (typeof logoAtual === 'function' && window.contratoPdfLogo) await window.contratoPdfLogo(logoAtual());
  return window.contratoPdf({ titulo: d.titulo, texto: d.texto, numero: p.numero, logo: typeof logoAtual === 'function' ? logoAtual() : undefined, logoW: C.logoW, logoH: C.logoH, marca: window.marcaContrato ? window.marcaContrato() : null,
    aceite: window.sgAceitePdf ? await window.sgAceitePdf({ id: pid, ...p }, d) : null }).output('blob');
}
const carregaCS = async () => { if (!window.ContratoSocial) await new Promise((ok, err) => { const sc = document.createElement('script'); sc.src = 'contrato-social.js'; sc.onload = ok; sc.onerror = err; document.head.appendChild(sc); }); return window.ContratoSocial; };
// Tela de um arquivo do Publicar: miniatura (imagem ou 1ª página do PDF), Visualizar na própria tela e Baixar
// 1.12.10.031: a tela do link fica numa janela própria no <body>, fora da aba TASK: logo depois do login o app troca de aba
// (abre Hoje) e escondia a aba TASK junto com a janela, que sumia sem mostrar Baixar / Visualizar
function sgaDlg(titulo, html) {
  let d = $('sgaDlg');
  if (!d) { d = document.createElement('dialog'); d.id = 'sgaDlg'; d.className = 'tkdlg'; d.setAttribute('aria-labelledby', 'sgaDlgTit');
    d.innerHTML = '<div class="tkdlghead"><h3 id="sgaDlgTit"></h3><button type="button" aria-label="Fechar">✕</button></div><div id="sgaDlgBody"></div>';
    d.querySelector('.tkdlghead button').addEventListener('click', () => d.close()); document.body.appendChild(d); }
  $('sgaDlgTit').textContent = titulo; $('sgaDlgBody').innerHTML = html; if (!d.open) d.showModal(); return $('sgaDlgBody');
}
async function verArquivo(titulo, rotulo, carregar, op = {}) { // op.direto: já abre o documento inteiro (sem a miniatura)
  sgaDlg(titulo, `<div class="tksga"><p id="tkSgaRot">${esc(rotulo)}</p><div class="tksgaprev" id="tkSgaPrev"><span class="hint">Carregando…</span></div><div class="tkacts"><button type="button" id="tkSgaVer" disabled>Visualizar</button><button type="button" class="primary" id="tkSgaBt" disabled>⬇ Baixar</button></div></div>`);
  let A; try { A = await carregar(); } catch (e) { $('sgaDlgBody').innerHTML = `<p class="hint">Não foi possível abrir (${esc(e.code === 'permission-denied' ? 'sem acesso com este login' : e.code || e.message)}).</p>`; return; }
  const prev = $('tkSgaPrev'); if (!prev) return;
  if (A.rotulo) $('tkSgaRot').textContent = A.rotulo;
  const { blob, nome } = A, url = URL.createObjectURL(blob);
  const ehImg = /^image\//.test(blob.type) || /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(nome), ehPdf = /pdf/i.test(blob.type) || /\.pdf$/i.test(nome);
  const ehTxt = !ehImg && !ehPdf && !!window.SgAnexos && window.SgAnexos.ehTexto(blob.type); // página salva ou texto (ex.: cartão de contribuinte da SEFAZ)
  const bt = $('tkSgaBt'), ver = $('tkSgaVer'); bt.textContent = '⬇ Baixar ' + nome; bt.disabled = false;
  bt.addEventListener('click', () => { const l = document.createElement('a'); l.href = url; l.download = nome; document.body.appendChild(l); l.click(); l.remove(); });
  const mini = src => `<button type="button" class="tksgami" title="Visualizar"><img src="${src}" alt="${esc(A.rotulo || titulo)}"></button>`;
  if (ehImg) prev.innerHTML = mini(url);
  else if (ehPdf) { try { const mi = await (await carregaCS()).miniatura(new File([blob], nome, { type: 'application/pdf' }), 640); prev.innerHTML = mini(mi.url) + `<small>PDF · ${mi.paginas} página${mi.paginas > 1 ? 's' : ''}</small>`; } catch (e) { prev.innerHTML = '<span class="tksgaico">📄 PDF</span>'; } }
  else if (ehTxt) prev.innerHTML = '<span class="tksgaico">📄 Página salva</span>';
  else { prev.innerHTML = `<span class="tksgaico">📎 ${esc((String(nome).match(/\.(\w+)$/) || [, 'arquivo'])[1].toUpperCase())}</span>`; ver.hidden = true; return; }
  // Visualizar: o documento inteiro na própria tela (todas as páginas do PDF, ou a imagem grande)
  const visualizar = async () => {
    ver.disabled = true; const box = document.createElement('div'); box.className = 'tksgaver'; prev.replaceWith(box); box.id = 'tkSgaPrev';
    if (ehImg) { box.innerHTML = `<img src="${url}" alt="">`; ver.hidden = true; return; }
    if (ehTxt) { try { box.replaceChildren(await window.SgAnexos.quadro(blob)); ver.hidden = true; } catch (e) { box.innerHTML = '<span class="hint">Não deu para mostrar na tela. Use o botão Baixar.</span>'; } return; }
    box.innerHTML = '<span class="hint">Abrindo o documento…</span>';
    try { const larg = Math.min(1400, Math.round((box.clientWidth || 600) * (window.devicePixelRatio || 1))); let primeiro = true;
      await (await carregaCS()).paginas(new File([blob], nome, { type: 'application/pdf' }), larg, (src, i, n) => { if (primeiro) { box.innerHTML = ''; primeiro = false; } const im = document.createElement('img'); im.src = src; im.alt = 'Página ' + i + ' de ' + n; box.appendChild(im); });
      ver.hidden = true;
    } catch (e) { box.innerHTML = `<span class="hint">Não deu para mostrar na tela. Use o botão Baixar.</span>`; }
  };
  ver.disabled = false; ver.addEventListener('click', visualizar); prev.querySelector('.tksgami')?.addEventListener('click', visualizar);
  if (op.direto) visualizar();
}
window.sgMiniaturaPdf = async (blob, larg = 320) => (await carregaCS()).miniatura(new File([blob], 'arquivo.pdf', { type: 'application/pdf' }), larg); // 1ª página: { url, paginas } (Liberações)
window.sgVerArquivo = verArquivo; // Visualizar proposta (auth.js, Envio para aprovação)
// Visualizar contrato (Pré TASK, painel Contrato): o contrato com o aceite, na própria tela
window.sgVerContratoTela = (pid, p = {}) => verArquivo('Contrato' + (p.numero ? ' · proposta nº ' + p.numero : ''), p.cliente || 'Contrato do cliente', async () => ({ blob: await contratoBlob(pid), nome: 'Contrato Argo.pdf' }), { direto: true });
async function blobAnexo(R, aid, meta) {
  const ps = await F.getDocs(F.collection(db, ...R, 'anexos', aid, 'partes'));
  const b64 = ps.docs.sort((x, y) => x.id.localeCompare(y.id)).map(x => x.data().d).join('').replace(/\s/g, '');
  const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: meta.tipo || 'application/octet-stream' });
}

/* ---------- Eventos ---------- */
let ligado = false;
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligar); else ligar();
function ligar() {
  if (ligado || !$('tkGrid')) return; ligado = true;
  $('tkBusca').addEventListener('input', desenhar);
  $('tkMinhas').addEventListener('click', () => { minhas = !minhas; if (minhas) painelOn = false; desenhar(); });
  $('tkGrid').addEventListener('click', e => { const b = e.target.closest('[data-pnaba]'); if (!b) return; painelOn = false; aba = b.dataset.pnaba; desenhar(); });
  if ($('tkPainel')) $('tkPainel').addEventListener('click', () => { painelOn = !painelOn; if (painelOn) minhas = false; desenhar(); });
  $('tkGrid').addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.cort) d.open ? cortAberta.add(d.dataset.cort) : cortAberta.delete(d.dataset.cort); }, true);
  $('tkGrid').addEventListener('change', e => { if (e.target.id === 'tkSetor') { setorVer = e.target.value; desenhar(); } });
  $('tkGrid').addEventListener('click', e => { const it = e.target.closest('[data-mtid]'); if (it) formMods(it.dataset.mtid, it.dataset.mtmod); });
  $('tkRespCad').addEventListener('change', desenhar);
  $('tkRespStart').addEventListener('change', desenhar);
  $('tkUf').addEventListener('change', desenhar);
  $('tkRev').addEventListener('change', desenhar);
  if ($('tabTask')) $('tabTask').addEventListener('click', () => { if (inicioAdm()) desenhar(); }); // ADM: ao abrir o TASK, volta para Todos os setores + Aguardando início
  $('tkSetorCh').addEventListener('click', e => { const b = e.target.closest('[data-setorf]'); if (!b) return; setorF = b.dataset.setorf; setorSit = ''; if (setorF) aba = 'todos'; desenhar(); });
  $('tkSetorSub').addEventListener('click', e => { const b = e.target.closest('[data-setorsit]'); if (!b) return; setorSit = b.dataset.setorsit; desenhar(); });
  $('tkAbas').addEventListener('click', e => { const b = e.target.closest('[data-aba]'); if (!b) return; aba = b.dataset.aba; desenhar(); });
  $('tkNovo').addEventListener('click', () => formDados());
  $('tkTemplates').addEventListener('click', () => desenharTemplates());
  $('tkImportar').addEventListener('click', formImportar);
  $('tkGrid').addEventListener('click', e => {
    const b = e.target.closest('[data-tk]'); if (!b) return; const id = b.closest('[data-id]').dataset.id;
    if (b.dataset.tk === 'remover') return cliqueRemover(b, id);
    if (b.dataset.tk === 'finalizar' || b.dataset.tk === 'reabrir') { const d = b.closest('details'); if (d) d.open = false; return marcarFinalizado(id, b.dataset.tk === 'finalizar'); }
    // 1.12.13.006: logo do card ampliado (só abre a imagem; não dispara outra ação do card)
    if (b.dataset.tk === 'logo') { e.preventDefault(); e.stopPropagation(); const t = tasks.find(x => x.id === id); return t && t.logo && verImagem(t.logo, nomeCard(t).nome, b); }
    if (b.dataset.tk === 'tv') return abrirTv(id);
    if (b.dataset.tk === 'publicar') return formPublicar(id);
    if (b.dataset.tk === 'pdf') return verProposta(b.dataset.pid, b);
    if (b.dataset.tk === 'e2') return verDados(b.dataset.pid);
    if (b.dataset.tk === 'ct') return verContrato(b.dataset.pid, b);
    if (b.dataset.tk === 'e4') return verRef(b.dataset.pid);
    if (b.dataset.tk === 'filiais') return verFiliais(tasks.find(t => t.id === id));
    if (b.dataset.tk === 'modal') { e.preventDefault(); e.stopPropagation(); const dt = b.closest('details'); if (dt) dt.open = false; return verModal(tasks.find(t => t.id === id)); }
    if (b.dataset.tk === 'datas') { e.preventDefault(); e.stopPropagation(); const dt = b.closest('details'); if (dt) dt.open = false; return verDatas(tasks.find(t => t.id === id)); }
    if (b.dataset.tk === 'mods') { if (b.dataset.mid) { e.preventDefault(); e.stopPropagation(); } return formMods(id, b.dataset.mid); }
    if (b.dataset.tk === 'vermods') { if (modsAbertos.has(id)) modsAbertos.delete(id); else modsAbertos.add(id); desenhar(); return; }
    if (b.dataset.tk === 'linkbase') { const lk = linkBaseDe(tasks.find(t => t.id === id) || {}); if (!lk) return formMods(id, modDoLink());
      const ok = () => { b.classList.add('ok'); b.title = 'Link copiado'; msg('Link da base copiado: ' + lk.url); setTimeout(() => { b.classList.remove('ok'); b.title = 'Copiar link para baixar a base'; }, 1800); };
      const reserva = () => { const ta = document.createElement('textarea'); ta.value = lk.url; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); ok(); } catch (e) { msg('Copie o link: ' + lk.url); } ta.remove(); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(lk.url).then(ok, reserva); else reserva(); return; }
    if (b.dataset.tk === 'dados') formDados(tasks.find(t => t.id === id)); else formCheck(id);
  });
  $('tkDlgFechar').addEventListener('click', () => dlg().close());
  dlg().addEventListener('click', e => { if (e.target === dlg()) dlg().close(); });
  $('tkDlgBody').addEventListener('submit', e => { if (e.target.id === 'tkForm') { e.preventDefault(); salvarDados(e.target); } });
  $('tkDlgBody').addEventListener('change', async e => {
    if (e.target.id === 'tkTplSel') { desenharTemplates(e.target.value || '__novo'); return; }
    const ii = e.target.dataset.ii; if (ii == null) return;
    const id = $('tkCk').dataset.id, ci = +e.target.closest('[data-ci]').dataset.ci, ok = e.target.checked;
    await salvarChecklists(id, cl => { const it = cl[ci].itens[+ii]; it.ok = ok; it.por = ok ? (perfil.nome || perfil.email) : ''; it.em = ok ? Date.now() : null; });
  });
  // Foto do processo: câmera (celular) ou arquivo
  // ID de acesso remoto (TeamViewer / AnyDesk): salvar à mão e copiar
  $('tkDlgBody').addEventListener('click', async e => {
    const cp = e.target.closest('[data-accopiar]');
    if (cp) { try { await navigator.clipboard.writeText(cp.dataset.accopiar.replace(/\s+/g, '')); dmsg('ID copiado.'); } catch (er) { dmsg('Não foi possível copiar. Selecione o ID e copie.'); } return; }
    const sv = e.target.closest('[data-acsalvar]'); if (!sv || !$('tkMods')) return;
    const id = $('tkMods').dataset.id, mid = $('tkMods').dataset.mid, pid = sv.dataset.acsalvar, t = tasks.find(x => x.id === id), m = (MODS.secoes || []).find(x => x.id === mid), p = m && (m.processos || []).find(x => x.id === pid);
    if (!t || !p) return; if (!podeEditar(t, m)) { dmsg('Só o setor responsável altera este módulo, depois de liberado.'); return; }
    const inp = sv.parentElement.querySelector('[data-acid]'), d = (inp && inp.value || '').replace(/\D/g, ''), tipo = acessoTipo(p);
    if (d && (d.length < 8 || d.length > 12)) { dmsg(`O ID do ${tipo} tem 9 ou 10 números.`); if (inp) inp.focus(); return; }
    const idf = fmtIdAcesso(d);
    salvarMods(id, mods => { const x = mods[mid] = mods[mid] || {}; x.proc = x.proc || {}; const ant = x.proc[pid] || {}; if (d) x.proc[pid] = { ...ant, acesso: { tipo, id: idf, origem: 'manual', por: quemSou(), em: Date.now() } }; else { delete ant.acesso; x.proc[pid] = ant; } }, mid, d ? `informou o ID ${tipo}: ${idf}.` : `apagou o ID ${tipo}.`).then(ok => { if (ok) dmsg(d ? 'ID salvo.' : 'ID apagado.'); });
  });
  // Excluir foto do processo (dois toques): tira do processo, anota no diário e apaga o arquivo
  $('tkDlgBody').addEventListener('click', async e => {
    const b = e.target.closest('[data-fotodel]'); if (!b || !$('tkMods')) return;
    const id = $('tkMods').dataset.id, mid = $('tkMods').dataset.mid, pid = b.dataset.fotodel, t = tasks.find(x => x.id === id), m = (MODS.secoes || []).find(x => x.id === mid), p = m && (m.processos || []).find(x => x.id === pid);
    if (!t || !p) return;
    if (!podeEditar(t, m)) { dmsg('Só o setor responsável altera este módulo, depois de liberado.'); return; }
    const s0 = procDe(t, mid, pid), f = s0 && s0.foto; if (!f || !f.aid) return;
    const volta = s0.st === 'fi' && exigeFoto(p); // finalizado sem a foto obrigatória não vale: volta para Iniciado
    if (armado !== 'fotodel' + id + pid) { armado = 'fotodel' + id + pid; b.classList.add('armado'); dmsg(volta ? 'Toque de novo na lixeira para excluir. Como este processo exige foto, ele volta para Iniciado.' : 'Toque de novo na lixeira para excluir a foto.'); setTimeout(() => { if (armado === 'fotodel' + id + pid) { armado = null; b.classList.remove('armado'); } }, 5000); return; }
    armado = null;
    const ok = await salvarMods(id, mods => { const x = ((mods[mid] || {}).proc || {})[pid]; if (!x) return; delete x.foto; if (volta) { x.st = 'in'; x.desde = Date.now(); x.em = Date.now(); x.por = quemSou(); delete x.ress; } }, mid, `excluiu a foto de "${p.t}"${volta ? ' (o processo exige foto e voltou para Iniciado)' : ''}.`);
    if (!ok) return;
    dmsg('Foto excluída.'); delete fotoCache[f.aid];
    try { const ps = await F.getDocs(F.collection(db, 'tasks', id, 'anexos', f.aid, 'partes')); await Promise.all(ps.docs.map(d => F.deleteDoc(d.ref))); await F.deleteDoc(F.doc(db, 'tasks', id, 'anexos', f.aid)); } catch (er) {}
  });
  // Colar print: botão (lê a área de transferência) e Ctrl+V com o pedido de foto aberto
  $('tkDlgBody').addEventListener('click', async e => {
    const b = e.target.closest('[data-fotocolar]'); if (!b || !$('tkMods')) return;
    const fim = b.dataset.fotofim === 'fr' ? 'fr' : !!b.dataset.fotofim;
    if (!navigator.clipboard || !navigator.clipboard.read) { dmsg('Este navegador não deixa ler a área de transferência pelo botão. Use Ctrl+V com o pedido de foto aberto.'); return; }
    try {
      const itens = await navigator.clipboard.read();
      for (const it of itens) { const tp = it.types.find(x => /^image\//.test(x)); if (tp) { const blob = await it.getType(tp); return enviarFotoProc($('tkMods').dataset.id, $('tkMods').dataset.mid, b.dataset.fotocolar, arqDoPrint(blob, tp), fim); } }
      dmsg('Não há imagem copiada. Tire o print (ou copie a imagem) e toque em Colar print de novo.');
    } catch (er) { dmsg('Não foi possível ler a área de transferência (' + (er.name === 'NotAllowedError' ? 'permissão negada' : er.message) + '). Use Ctrl+V com o pedido de foto aberto.'); }
  });
  document.addEventListener('paste', e => {
    if (!pedeFoto || !$('tkDlg').open || !$('tkMods') || $('tkMods').dataset.id !== pedeFoto.id) return;
    const it = [...((e.clipboardData && e.clipboardData.items) || [])].find(x => x.kind === 'file' && /^image\//.test(x.type)); if (!it) return; // texto colado segue normal
    const f = it.getAsFile(); if (!f) return; e.preventDefault();
    enviarFotoProc(pedeFoto.id, pedeFoto.mid, pedeFoto.pid, arqDoPrint(f, f.type), pedeFoto.alvo === 'fr' ? 'fr' : true);
  });
  $('tkDlgBody').addEventListener('change', e => { const i = e.target.closest('[data-fotoin]'); if (!i || !$('tkMods')) return; const f = i.files && i.files[0]; i.value = ''; if (f) enviarFotoProc($('tkMods').dataset.id, $('tkMods').dataset.mid, i.dataset.fotoin, f, i.dataset.fotofim === 'fr' ? 'fr' : !!i.dataset.fotofim); });
  $('tkDlgBody').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-novo]')) { e.preventDefault(); e.target.closest('.tkck').querySelector('[data-ck=additem]').click(); } });
  $('tkDlgBody').addEventListener('click', async e => {
    const dg = e.target.closest('[data-dg]'); if (dg) return mostrarDg(dg.dataset.dg);
    const md = e.target.closest('[data-md]'); if (md) return formMods($('tkMods').dataset.id, md.dataset.md);
    if (e.target.closest('[data-frcanc]') && $('tkMods')) { pedeFr = null; dmsg(''); return formMods($('tkMods').dataset.id, $('tkMods').dataset.mid); }
    const fok = e.target.closest('[data-frok]'), rok = e.target.closest('[data-ressok]');
    if ((fok || rok) && $('tkMods')) {
      const id = $('tkMods').dataset.id, mid = $('tkMods').dataset.mid, pid = (fok || rok).dataset[fok ? 'frok' : 'ressok'], t0 = tasks.find(x => x.id === id) || {}, mm = (MODS.secoes || []).find(x => x.id === mid), pp = mm && (mm.processos || []).find(x => x.id === pid);
      if (!podeEditar(t0, mm)) { dmsg('Só o setor responsável altera este módulo, depois de liberado.'); return; }
      const inp = document.querySelector(fok ? `[data-frmot="${CSS.escape(pid)}"]` : `[data-ress="${CSS.escape(pid)}"]`), v = (inp && inp.value || '').trim();
      if (!v) { dmsg('Escreva a ressalva. Ela é obrigatória.'); if (inp) sgFalta(inp, { msg: 'Falta preencher: ressalva.' }); return; }
      if (rok) return salvarMods(id, mods => { const x = ((mods[mid] || {}).proc || {})[pid]; if (x) x.ress = v; }, mid, `alterou a ressalva de "${pp ? pp.t : pid}": ${v}`).then(ok => { if (ok) dmsg('Ressalva salva.'); });
      if (semFoto(t0, mid, pp)) { pedeFr = null; pedeFoto = { id, mid, pid, alvo: 'fr' }; formMods(id, mid); dmsg('Anexe a foto antes.'); return; }
      pedeFr = null; const quem = quemSou(), agora = Date.now();
      return salvarMods(id, mods => { const x = mods[mid] = mods[mid] || {}; x.proc = x.proc || {}; const ant = x.proc[pid] || {}; x.proc[pid] = { st: 'fi', ress: v, por: quem, em: agora, desde: agora, motivo: '', ...(ant.foto ? { foto: ant.foto } : {}), ...(ant.resp ? { resp: ant.resp } : {}), ...(ant.acesso ? { acesso: ant.acesso } : {}), ...(ant.link ? { link: ant.link } : {}) }; }, mid, `finalizou "${pp ? pp.t : pid}" com ressalvas: ${v}`).then(ok => { if (ok) dmsg('Finalizado com ressalvas.'); });
    }
    if (e.target.closest('[data-necanc]') && $('tkMods')) { pedeNe = null; dmsg(''); return formMods($('tkMods').dataset.id, $('tkMods').dataset.mid); }
    const nok = e.target.closest('[data-neok]');
    if (nok && $('tkMods')) {
      const id = $('tkMods').dataset.id, mid = $('tkMods').dataset.mid, pid = nok.dataset.neok, t0 = tasks.find(x => x.id === id) || {}, mm = (MODS.secoes || []).find(x => x.id === mid), pp = mm && (mm.processos || []).find(x => x.id === pid);
      if (!podeEditar(t0, mm)) { dmsg('Só o setor responsável altera este módulo, depois de liberado.'); return; }
      const inp = document.querySelector(`[data-nemot="${CSS.escape(pid)}"]`), v = (inp && inp.value || '').trim();
      if (!v) { dmsg('Escreva o motivo. Sem ele o processo não fica como Não se aplica.'); if (inp) sgFalta(inp, { msg: 'Falta preencher: motivo.' }); return; }
      pedeNe = null; const quem = quemSou(), agora = Date.now();
      return salvarMods(id, mods => { const x = mods[mid] = mods[mid] || {}; x.proc = x.proc || {}; const ant = x.proc[pid] || {}; x.proc[pid] = { st: 'ne', por: quem, em: agora, desde: agora, motivo: v, ...(ant.foto ? { foto: ant.foto } : {}), ...(ant.resp ? { resp: ant.resp } : {}), ...(ant.acesso ? { acesso: ant.acesso } : {}), ...(ant.link ? { link: ant.link } : {}) }; }, mid, `marcou "${pp ? pp.t : pid}" como Não se aplica. Motivo: ${v}`).then(ok => { if (ok) dmsg('Marcado como Não se aplica.'); });
    }
    const fv = e.target.closest('[data-fotover]'); if (fv && $('tkMods')) return verFoto($('tkMods').dataset.id, fv.dataset.fotover, fv.dataset.fotoleg);
    if (e.target.closest('[data-fotocanc]') && $('tkMods')) { pedeFoto = null; dmsg(''); return formMods($('tkMods').dataset.id, $('tkMods').dataset.mid); }
    const ps = e.target.closest('[data-pst]');
    const tkM = () => tasks.find(x => x.id === $('tkMods').dataset.id) || {}, mdM = () => (MODS.secoes || []).find(x => x.id === $('tkMods').dataset.mid);
    if ((ps || e.target.closest('[data-motok]') || e.target.closest('[data-mdsalvar]') || e.target.closest('[data-pdadd]') || e.target.closest('[data-pdres]')) && $('tkMods') && !podeEditar(tkM(), mdM())) { dmsg(podeMod(mdM()) ? 'Este módulo ainda aguarda liberação.' : 'Só o setor responsável altera este módulo.'); return; }
    if (e.target.closest('[data-mdstart]') && $('tkMods')) {
      const id = $('tkMods').dataset.id, mid = $('tkMods').dataset.mid, t0 = tkM(), v = $('mdStartData').value; if (!(admin || podeEditar(t0, mdM()))) return;
      if (!v) { dmsg('Escolha a data do start.'); sgFalta('mdStartData', { msg: 'Escolha a data do start.' }); return; }
      const tecEl = $('mdStartTec'), hotEl = $('mdStartHotel');
      const tec = tecEl ? Math.max(0, Math.min(20, parseInt(tecEl.value, 10) || 0)) : (t0.startTec || 0), hotel = hotEl ? hotEl.checked : t0.startHotel !== false;
      const vends = vendsMarcados(t0), antV = vendsStart(t0), chave = L => L.map(v => v.uid).sort().join(',');
      const ant = t0.start, mudouData = v !== ant, mudouVend = chave(antV) !== chave(vends), novosV = vends.filter(x => !antV.some(y => y.uid === x.uid));
      const mudou = mudouData || tec !== (parseInt(t0.startTec, 10) || 0) || hotel !== (t0.startHotel !== false) || mudouVend;
      if (!mudou) { dmsg('Nada mudou no start.'); return; }
      const partes = [mudouData ? (ant ? `mudou a data do start de ${fmtD(ant)} para ${fmtD(v)}` : `agendou o start para ${fmtD(v)}`) : '', tecEl && tec !== (parseInt(t0.startTec, 10) || 0) ? `${tec} técnico${tec === 1 ? '' : 's'} no start` : '', mudouVend ? (vends.length ? `vendedores do start: ${juntaNomes(vends.map(x => x.nome))}` : 'tirou os vendedores do start') : ''].filter(Boolean);
      return salvarMods(id, () => {}, mid, (partes.join('; ') || 'atualizou o start') + '.', { start: v, startTec: tec, startHotel: hotel, startVends: vends, startVend: vends[0] || null }).then(ok => {
        if (!ok) return; dmsg('Start salvo.');
        const txt = `Start ${mudouData && ant ? 'remarcado de ' + fmtD(ant) + ' para ' : 'agendado para '}${fmtD(v)}${t0.modalidade ? ' (' + t0.modalidade + ')' : ''}${tec && ehPresencial(t0) ? ', ' + tec + ' técnico' + (tec > 1 ? 's' : '') : ''}.`;
        if (mudouData) avisarVendedor(t0, ant ? 'Start remarcado' : 'Start agendado', txt);
        (mudouData ? vends : novosV).filter(x => x.uid !== vendUid(t0) && x.uid !== (perfil || {}).uid).forEach(x => { if (window.shotgunNotificar) window.shotgunNotificar({ titulo: `Você acompanha o start: ${t0.apelido || t0.razao || 'cliente'}`, texto: txt, para: x.uid, aba: 'tabTask' }).catch(er => console.warn('aviso vendedor do start', er)); });
      });
    }
    const na = e.target.closest('[data-mdna]');
    if (na && $('tkMods')) {
      const id = $('tkMods').dataset.id, m0 = topDe(mdM()); if (!(admin || podeMod(m0))) return;
      if (na.dataset.mdna === '1') { const v = ($('mdNaMot') || {}).value ? $('mdNaMot').value.trim() : ''; if (!v) { dmsg('Escreva o motivo.'); sgFalta('mdNaMot', { msg: 'Escreva o motivo.' }); return; }
        return salvarMods(id, mods => { const x = mods[m0.id] = mods[m0.id] || {}; x.na = { motivo: v.slice(0, 300), por: quemSou(), em: Date.now() }; }, m0.id, `marcou o setor como Não se aplica: ${v}`).then(ok => { if (ok) dmsg('Setor marcado como Não se aplica.'); }); }
      return salvarMods(id, mods => { const x = mods[m0.id] = mods[m0.id] || {}; delete x.na; }, m0.id, 'voltou a aplicar o setor neste cliente.').then(ok => { if (ok) dmsg('O setor voltou a contar para o TASK.'); });
    }
    // Liberar agora (ADM ou setor que normalmente libera)
    if (e.target.closest('[data-mdlib]')) { const id = $('tkMods').dataset.id, m0 = topDe(mdM()); if (!podeLiberar(tkM(), m0)) return; return salvarMods(id, mods => { const x = mods[m0.id] = mods[m0.id] || {}; x.lib = { manual: true, em: Date.now(), por: quemSou() }; }, $('tkMods').dataset.mid); }
    // Pendências
    if (e.target.closest('[data-pdadd]')) {
      const id = $('tkMods').dataset.id, mid = $('tkMods').dataset.mid, txt = $('pdTxt').value.trim(), com = $('pdCom').value, prazo = $('pdPrazo').value, pid = $('pdProc').value;
      if (!txt) { dmsg('Descreva o que está faltando.'); sgFalta('pdTxt', { msg: 'Descreva o que está faltando.' }); return; }
      const mm = mdM(), pp = pid && (mm.processos || []).find(x => x.id === pid);
      return salvarMods(id, mods => { const x = mods[mid] = mods[mid] || {}; x.pend = (x.pend || []).concat([{ id: uid(), txt, com, prazo, pid: pid || '', st: 'ab', em: Date.now(), por: quemSou() }]);
        if (pp) { x.proc = x.proc || {}; const ant = x.proc[pid] || {}; x.proc[pid] = { ...ant, st: 'pa', por: quemSou(), em: Date.now(), desde: ant.st === 'pa' ? (ant.desde || Date.now()) : Date.now(), motivo: txt }; } },
        mid, `abriu pendência com ${com}: ${txt}${prazo ? ' (prazo ' + fmtD(prazo) + ')' : ''}${pp ? '. "' + pp.t + '" ficou Parado' : ''}.`).then(ok => { if (ok) { dmsg('Pendência aberta.'); if (com === 'Cliente') avisarVendedor(tkM(), 'Pendência com o cliente', `${mm.titulo}: ${txt}${prazo ? ' (prazo ' + fmtD(prazo) + ')' : ''}. Se puder, ajude a cobrar.`); } });
    }
    const pr = e.target.closest('[data-pdres]');
    if (pr) {
      const id = $('tkMods').dataset.id, mid = $('tkMods').dataset.mid, pdid = pr.dataset.pdres, p0 = pendsDe(tkM(), mid).find(x => x.id === pdid); if (!p0) return;
      const mm = mdM(), pp = p0.pid && (mm.processos || []).find(x => x.id === p0.pid);
      return salvarMods(id, mods => { const x = mods[mid] = mods[mid] || {}; x.pend = (x.pend || []).map(q => q.id === pdid ? { ...q, st: 're', resEm: Date.now(), resPor: quemSou() } : q);
        const outras = x.pend.some(q => q.st !== 're' && q.pid === p0.pid); const pc = p0.pid && (x.proc || {})[p0.pid];
        if (pc && pc.st === 'pa' && !outras) x.proc[p0.pid] = { ...pc, st: 'in', por: quemSou(), em: Date.now(), desde: Date.now(), motivo: '' }; },
        mid, `resolveu a pendência: ${p0.txt}${pp ? '. "' + pp.t + '" voltou para Iniciado' : ''}.`).then(ok => { if (ok) dmsg('Pendência resolvida.'); });
    }
    // Diário: anotação livre (qualquer pessoa que abre o TASK)
    if (e.target.closest('[data-hnota]')) { const id = $('tkMods').dataset.id, mid = $('tkMods').dataset.mid, v = $('hNota').value.trim(); if (!v) { $('hNota').focus(); return; } return salvarMods(id, () => {}, mid, 'anotou: ' + v).then(ok => { if (ok) dmsg('Anotado no diário.'); }); }
    if (e.target.closest('[data-hmais]')) { diarioTudo[$('tkMods').dataset.id + $('tkMods').dataset.mid] = true; return formMods($('tkMods').dataset.id, $('tkMods').dataset.mid); }
    // Pergunta ao finalizar: escolhe Sim / Não, mostra a descrição quando pedida, salva a resposta e segue o finalizar
    const pr2 = e.target.closest('[data-pergr]');
    if (pr2) { const box = pr2.closest('[data-perg]'); box.querySelectorAll('[data-pergr]').forEach(b => b.setAttribute('aria-pressed', String(b === pr2))); const d = box.querySelector('.mdpergd'); d.hidden = !pedeDesc({ desc: box.dataset.pdesc }, pr2.dataset.pergr); if (!d.hidden) d.querySelector('textarea').focus(); return; }
    if (e.target.closest('[data-pergcanc]') && $('tkMods')) { pedePerg = null; dmsg(''); return formMods($('tkMods').dataset.id, $('tkMods').dataset.mid); }
    const pok = e.target.closest('[data-pergok]');
    if (pok && $('tkMods') && pedePerg) {
      const id = $('tkMods').dataset.id, mid = $('tkMods').dataset.mid, pid = pok.dataset.pergok, box = pok.closest('[data-perg]'), mm = (MODS.secoes || []).find(x => x.id === mid), pp = mm && (mm.processos || []).find(x => x.id === pid);
      if (!pp || !exigePerg(pp)) { pedePerg = null; return formMods(id, mid); }
      const sel = box.querySelector('[data-pergr][aria-pressed="true"]'), r = sel ? sel.dataset.pergr : '', ta = box.querySelector('[data-pergd]'), d = (ta && ta.value || '').trim(), quer = pedeDesc(pp.perg, r);
      if (!r) { dmsg('Responda Sim ou Não.'); box.querySelector('[data-pergr]').focus(); return; }
      if (quer && !d) { dmsg('Preencha: ' + (pp.perg.rotulo || 'descrição') + '.'); if (ta) sgFalta(ta, { msg: 'Falta preencher: ' + (pp.perg.rotulo || 'descrição') + '.' }); return; }
      const alvo = pedePerg.alvo, q = pp.perg.q, quem = quemSou(), agora = Date.now();
      pedePerg = null;
      return salvarMods(id, mods => { const x = mods[mid] = mods[mid] || {}; x.proc = x.proc || {}; const ant = x.proc[pid] || {}; x.proc[pid] = { ...ant, resp: { q, r, d: quer ? d : '', por: quem, em: agora } }; }, mid, `respondeu "${q}": ${r}${quer && d ? ' · ' + d : ''}.`)
        .then(ok => { if (!ok) return; pergPass = pid; const b = document.querySelector(`#tkMods [data-pid="${CSS.escape(pid)}"][data-pst="${alvo}"]`) || document.querySelector(`[data-pst="${alvo}"][data-pid="${CSS.escape(pid)}"]`); if (b) b.click(); else pergPass = null; });
    }
    if (ps) {
      const id = $('tkMods').dataset.id, mid = $('tkMods').dataset.mid, pid = ps.dataset.pid, st = ps.dataset.pst, quem = perfil.nome || perfil.email;
      const mm = (MODS.secoes || []).find(x => x.id === mid), pp = mm && (mm.processos || []).find(x => x.id === pid);
      const passou = pergPass === pid; pergPass = null;
      if (st === 'fi' && ehAgendarStart(pp) && !(tasks.find(x => x.id === id) || {}).start) { dmsg('Informe e salve a Data do start (no topo deste módulo) para finalizar "' + pp.t + '".'); const i = $('mdStartData'); if (i) { i.focus(); sgFalta('mdStartData', { msg: 'Falta a data do start.' }); } return; }
      const jaFi = (procDe(tasks.find(x => x.id === id) || {}, mid, pid) || {}).st === 'fi';
      if (pedePerg && pedePerg.pid === pid && st !== 'fi' && st !== 'fr') pedePerg = null;
      { const s0 = procDe(tasks.find(x => x.id === id) || {}, mid, pid);
        if (s0 && s0.st === 'ne' && st !== 'ne') { if (st === 'fi' || st === 'fr') { dmsg('Processo marcado como Não se aplica não pode ser finalizado.'); return; } if (!admin) { dmsg('Só o administrador reabre um processo marcado como Não se aplica.'); return; } } }
      if ((st === 'fi' || st === 'fr') && !jaFi) { const fd = faltaDados(tasks.find(x => x.id === id) || {}, mid, pp); if (fd.length) return pedirDados(id, mid, pp, fd); }
      if (st === 'fr') { const t0 = tasks.find(x => x.id === id) || {}, s0 = procDe(t0, mid, pid); if (s0 && s0.st === 'fi' && s0.ress) return;
        if (exigeLink(mm, pp) && !(s0 && s0.link)) { dmsg('Este processo só finaliza com o link da base. Use Finalizado e informe o link.'); return; }
        if (semFoto(t0, mid, pp)) { pedeFoto = { id, mid, pid, alvo: 'fr' }; formMods(id, mid); dmsg('Este processo exige foto. Anexe a foto e depois escreva a ressalva.'); return; }
        if (exigePerg(pp) && !passou && !jaFi) { pedePerg = { id, mid, pid, alvo: 'fr' }; formMods(id, mid); dmsg('Responda a pergunta e depois escreva a ressalva.'); return; }
        pedeFr = { id, mid, pid }; formMods(id, mid); dmsg('Escreva a ressalva para finalizar com ressalvas.'); const i = document.querySelector(`[data-frmot="${CSS.escape(pid)}"]`); if (i) i.focus(); return; }
      if (pedeFr && pedeFr.pid === pid) pedeFr = null;
      if (st === 'ne') { const s0 = procDe(tasks.find(x => x.id === id) || {}, mid, pid); if (s0 && s0.st === 'ne') return; pedeNe = { id, mid, pid }; formMods(id, mid); dmsg('Escreva o motivo para marcar como Não se aplica.'); const i = document.querySelector(`[data-nemot="${CSS.escape(pid)}"]`); if (i) i.focus(); return; }
      if (pedeNe && pedeNe.pid === pid) pedeNe = null;
      if (st === 'fi' && semFoto(tasks.find(x => x.id === id) || {}, mid, pp)) { pedeFoto = { id, mid, pid }; formMods(id, mid); dmsg('Este processo exige foto para finalizar. Tire a foto ou envie um arquivo.'); const b = document.querySelector('.mdfotopede.ativo label'); if (b) b.focus(); return; }
      if (pedeFoto && pedeFoto.pid === pid) pedeFoto = null;
      if (st === 'fi' && exigePerg(pp) && !passou && !jaFi) { pedePerg = { id, mid, pid, alvo: 'fi' }; formMods(id, mid); dmsg('Responda a pergunta para finalizar.'); const b = document.querySelector('.mdperg [data-pergr]'); if (b) b.focus(); return; }
      if (pedePerg && pedePerg.pid === pid) pedePerg = null;
      if (st === 'fi' && exigeLink(mm, pp)) { const t0 = tasks.find(x => x.id === id), s0 = t0 && procDe(t0, mid, pid); if (s0 && s0.st === 'fi') { if (s0.ress) return salvarMods(id, mods => { const x = ((mods[mid] || {}).proc || {})[pid]; if (x) delete x.ress; }, mid, `mudou "${pp.t}" para Finalizado.`); return; } pedeLink = { id, mid, pid }; formMods(id, mid); dmsg('Informe o link da base para finalizar esta etapa.'); return; }
      if (pedeLink && pedeLink.pid === pid) pedeLink = null;
      return salvarMods(id, mods => { const m = mods[mid] = mods[mid] || {}; m.proc = m.proc || {}; const ant = m.proc[pid] || {}; m.proc[pid] = { st, por: quem, em: Date.now(), desde: ant.st === st ? (ant.desde || ant.em || Date.now()) : Date.now(), motivo: st === 'pa' ? (ant.motivo || '') : '', ...(ant.foto ? { foto: ant.foto } : {}), ...(ant.resp ? { resp: ant.resp } : {}), ...(ant.acesso ? { acesso: ant.acesso } : {}), ...(ant.link ? { link: ant.link } : {}) }; }, mid, `mudou "${pp ? pp.t : pid}" para ${PST[st] || st}.`).then(ok => { if (ok && st === 'pa') { const i = document.querySelector(`[data-mot="${CSS.escape(pid)}"]`); if (i) i.focus(); dmsg('Informe o motivo da parada.'); } });
    }
    const tf = e.target.closest('[data-tpfim]');
    if (tf && $('tkMods')) {
      const id = $('tkMods').dataset.id, mid = $('tkMods').dataset.mid, t = tasks.find(x => x.id === id), mm = (MODS.secoes || []).find(x => x.id === mid);
      if (!t || !mm || !podeEditar(t, mm)) { dmsg(mm && podeMod(mm) ? 'Este módulo ainda aguarda liberação.' : 'Só o setor responsável altera este módulo.'); return; }
      const g = (window.procGrupos ? window.procGrupos(mm) : []).find(x => x.id === tf.dataset.tpfim); if (!g) return;
      const falta = g.procs.filter(p => !['fi', 'ne'].includes((procDe(t, mid, p.id) || {}).st));
      if (falta.length) { dmsg('Para finalizar o tópico, ' + (falta.length > 1 ? 'faltam: ' : 'falta: ') + falta.map(p => '"' + p.t + '"').join(', ') + '.'); return; }
      if (!confirmar(tf, 'tpfim' + id + mid + g.id, 'Confirmar')) { dmsg(`Finalizar o tópico "${g.t}"? Clique de novo para confirmar.`); return; }
      const ne = g.procs.filter(p => (procDe(t, mid, p.id) || {}).st === 'ne').length;
      return salvarMods(id, mods => { const x = mods[mid] = mods[mid] || {}; x.topFim = { ...(x.topFim || {}), [topChave(g)]: { por: quemSou(), em: Date.now() } }; }, mid, `finalizou o tópico "${g.t}"${ne ? ' (' + txtNe(ne) + ')' : ''}.`).then(ok => { if (ok) dmsg(`Tópico "${g.t}" finalizado.`); });
    }
    const ft = e.target.closest('[data-mdtodos]');
    if (ft) {
      const id = $('tkMods').dataset.id, mid = $('tkMods').dataset.mid, t = tasks.find(x => x.id === id), mm = (MODS.secoes || []).find(x => x.id === mid);
      if (!t || !mm || !podeEditar(t, mm)) { dmsg(mm && podeMod(mm) ? 'Este módulo ainda aguarda liberação.' : 'Só o setor responsável altera este módulo.'); return; }
      const top = ft.dataset.top != null ? ft.dataset.top : undefined;
      const pend = procsDoTopico(mm, top).filter(p => { const s = procDe(t, mid, p.id); return (!s || (s.st !== 'fi' && s.st !== 'ne')) && !travaFim(t, mid, p); }), nf = procsDoTopico(mm, top).filter(p => !['fi', 'ne'].includes((procDe(t, mid, p.id) || {}).st) && travaFim(t, mid, p)).length; if (!pend.length) { if (nf) dmsg('Os processos que faltam exigem foto ou dados do setor. Complete cada um para finalizar.'); return; }
      if (!confirmar(ft, 'todos' + id + mid + (top != null ? ':' + top : ''), `Confirmar (${pend.length})`)) { const pa = pend.filter(p => (procDe(t, mid, p.id) || {}).st === 'pa').length; dmsg(`Finalizar ${pend.length} processo${pend.length > 1 ? 's' : ''}${top != null ? ' deste tópico' : ''} de uma vez${pa ? ` (${pa} parado${pa > 1 ? 's' : ''})` : ''}?${nf ? ` ${nf} que exige${nf > 1 ? 'm' : ''} foto ou dados do setor fica${nf > 1 ? 'm' : ''} de fora.` : ''} Clique de novo para confirmar.`); return; }
      const pl = pend.find(p => exigeLink(mm, p));
      if (pl) { const url = (linkBaseDe(t) || {}).url || ''; if (!url || !urlOk(url)) { pedeLink = { id, mid, pid: pl.id, todos: true, top }; formMods(id, mid); dmsg(`"${pl.t}" só finaliza com o link da base. Informe o link para finalizar todos.`); return; } return finalizarTodos(id, mid, url, top); }
      return finalizarTodos(id, mid, '', top);
    }
    const la = e.target.closest('[data-lkalt]');
    if (la) { pedeLink = { id: $('tkMods').dataset.id, mid: $('tkMods').dataset.mid, pid: la.dataset.lkalt }; return formMods(pedeLink.id, pedeLink.mid); }
    if (e.target.closest('[data-lkcanc]')) { const id = $('tkMods').dataset.id, mid = $('tkMods').dataset.mid; pedeLink = null; formMods(id, mid); return; }
    const lo = e.target.closest('[data-lkok]');
    if (lo) {
      if (!podeEditar(tasks.find(x => x.id === $('tkMods').dataset.id) || {}, (MODS.secoes || []).find(x => x.id === $('tkMods').dataset.mid))) { dmsg('Só o setor responsável altera este módulo, depois de liberado.'); return; }
      const id = $('tkMods').dataset.id, mid = $('tkMods').dataset.mid, pid = lo.dataset.lkok, inp = document.querySelector(`[data-lk="${CSS.escape(pid)}"]`), url = comHttp(inp && inp.value), quem = perfil.nome || perfil.email;
      if (!url) { dmsg('Informe o link da base. Sem ele a etapa não é finalizada.'); if (inp) sgFalta(inp, { msg: 'Falta preencher: link da base.' }); return; }
      if (!urlOk(url)) { dmsg('Link inválido. Cole o endereço completo da base (ex.: https://…).'); if (inp) sgFalta(inp, { msg: 'Link inválido. Cole o endereço completo (https://…).' }); return; }
      if (pedeLink && pedeLink.todos && pedeLink.id === id && pedeLink.mid === mid) return finalizarTodos(id, mid, url, pedeLink.top);
      const cl = campoLinkBase();
      return salvarMods(id, mods => { const m = mods[mid] = mods[mid] || {}; m.proc = m.proc || {}; const ant = m.proc[pid] || {}; m.proc[pid] = ant.st === 'fi' ? { ...ant, link: url, linkPor: quem, linkEm: Date.now() } : { st: 'fi', por: quem, em: Date.now(), desde: Date.now(), motivo: '', link: url, ...(ant.foto ? { foto: ant.foto } : {}), ...(ant.resp ? { resp: ant.resp } : {}), ...(ant.acesso ? { acesso: ant.acesso } : {}) }; const x = mods[cl.mid] = mods[cl.mid] || {}; x.dados = { ...(x.dados || {}), [cl.k]: url, [cl.lib]: 'Sim' }; pedeLink = null; }, mid, `finalizou com o link da base: ${url}`).then(ok => { if (ok) dmsg('Etapa finalizada com o link da base.'); });
    }
    const mk = e.target.closest('[data-motok]');
    if (mk) { const id = $('tkMods').dataset.id, mid = $('tkMods').dataset.mid, pid = mk.dataset.motok, inp = document.querySelector(`[data-mot="${CSS.escape(pid)}"]`), v = inp.value.trim(), ne = !!inp.dataset.motreq; if (ne && !v) { dmsg('O motivo do Não se aplica é obrigatório.'); sgFalta(inp, { msg: 'Falta preencher: motivo.' }); return; } return salvarMods(id, mods => { const p = ((mods[mid] || {}).proc || {})[pid]; if (p) p.motivo = v; }, mid, v ? (ne ? 'alterou o motivo do Não se aplica: ' : 'informou o motivo da parada: ') + v : '').then(ok => { if (ok) dmsg('Motivo salvo.'); }); }
    // Dados do Pré TASK no módulo (Etapa 3): Alterar / Salvar / Cancelar
    const fa = e.target.closest('[data-fialt]');
    if (fa && $('tkMods')) { pedeFi = { id: $('tkMods').dataset.id, mid: $('tkMods').dataset.mid, k: fa.dataset.fialt }; formMods(pedeFi.id, pedeFi.mid); const el = document.querySelector('#tkMods [data-fival]'); if (el) el.focus(); return; }
    if (e.target.closest('[data-ficanc]') && $('tkMods')) { pedeFi = null; dmsg(''); return formMods($('tkMods').dataset.id, $('tkMods').dataset.mid); }
    const fo = e.target.closest('[data-fiok]');
    if (fo && $('tkMods')) return salvarFi(fo.dataset.fiok);
    const ms = e.target.closest('[data-mdsalvar]');
    if (ms) {
      const id = $('tkMods').dataset.id, mid = $('tkMods').dataset.mid, m = (MODS.secoes || []).find(x => x.id === mid), root = $('mdDados');
      const t = tasks.find(x => x.id === id), vis = camposModVis(t || {}, m), ocultos = (m.campos || []).filter(c => c.show !== false && !vis.includes(c));
      const r = window.PtCampos.lerCampos(root, vis, '', {});
      if (r.falta) { dmsg('Preencha os campos obrigatórios.'); sgFalta(r.falta); return; }
      const libSim = liberaPeloLink(t, mid, r.valores); if (libSim) r.valores[campoLinkBase().lib] = 'Sim';
      // Campos que repetem o Pré TASK não estão na tela: o que já estava gravado neles continua (não é apagado)
      return salvarMods(id, mods => { const x = mods[mid] = mods[mid] || {}; const fica = Object.fromEntries(Object.entries(x.dados || {}).filter(([k]) => ocultos.some(c => k === c.k || k.startsWith(c.k + '__')))); x.dados = { ...fica, ...r.valores }; x.dadosPor = perfil.nome || perfil.email; x.dadosEm = Date.now(); }, mid, 'salvou os dados do módulo.' + (libSim ? ' Base liberada marcada como Sim pelo link da base.' : '')).then(ok => { if (ok) dmsg(libSim ? 'Dados salvos. Base liberada marcada como Sim.' : 'Dados salvos.'); });
    }
    const cl = e.target.closest('[data-link]');
    if (cl) { try { await navigator.clipboard.writeText(cl.dataset.link); } catch (er) { const ta = document.createElement('textarea'); ta.value = cl.dataset.link; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); } cl.textContent = 'Link copiado ✓'; setTimeout(() => { cl.textContent = 'Copiar link'; }, 1800); return; }
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'tkBuscaCnpj') return buscarCnpj();
    if (b.id === 'tkAnpBtn') return pesquisarAnp();
    if (b.dataset.anexo) return baixarAnexo(b.dataset.pid || $('tkE2').dataset.pid, b.dataset.anexo, b);
    if (b.id === 'tkE2Copiar') { try { await navigator.clipboard.writeText($('tkE2').dataset.texto || ''); dmsg('Dados copiados.'); } catch (_) { dmsg('Não foi possível copiar.'); } return; }
    if ((b.id === 'tkSusp' || b.id === 'tkRetomar') && admin) {
      const id = $('tkForm').dataset.id, t = tasks.find(x => x.id === id); if (!t) return;
      const sus = b.id === 'tkSusp', v = sus ? $('tkSuspMot').value.trim() : ''; if (sus && !v) { dmsg('Escreva o motivo.'); sgFalta('tkSuspMot', { msg: 'Escreva o motivo.' }); return; }
      const novo = { ...t, suspenso: sus ? { motivo: v.slice(0, 300), por: quemSou(), em: Date.now() } : null }, st = statusCalc(novo);
      const up = { suspenso: novo.suspenso, status: st, finalizado: st === 'fin', stAuto: true, alteradoEm: F.serverTimestamp(), alteradoPor: perfil.nome || perfil.email };
      if (st === 'fin' && !t.finalizado) up.finalizadoEm = F.serverTimestamp(); else if (st !== 'fin' && t.finalizado) up.finalizadoEm = null;
      try { await F.updateDoc(F.doc(db, 'tasks', id), up); Object.assign(t, up); avisarVendedor(t, sus ? 'TASK suspenso' : 'TASK retomado', sus ? v : `Status: ${STATUS[st]}.`); dlg().close(); msg(sus ? 'TASK suspenso.' : 'TASK retomado: ' + STATUS[st] + '.'); }
      catch (er) { dmsg('Não foi possível salvar (' + (er.code || 'erro') + ').'); } return;
    }
    if (b.id === 'tkExcluir') { const id = $('tkForm').dataset.id; if (!confirmar(b, 'task' + id, 'Confirmar exclusão')) return; try { await removerTask(id); dlg().close(); msg('Cadastro excluído.'); } catch (er) { dmsg('Não foi possível excluir (' + (er.code || 'erro') + ').'); } return; }
    if (b.dataset.imp) return importar(b.dataset.imp, b);
    if (b.dataset.ck) {
      const id = $('tkCk').dataset.id, sec = b.closest('[data-ci]'), ci = sec ? +sec.dataset.ci : -1;
      if (b.dataset.ck === 'addck') { const m = templates.find(x => x.id === $('tkTpl').value); if (!m) return; return salvarChecklists(id, cl => cl.push({ id: uid(), nome: m.nome, itens: (m.itens || []).map(t => ({ t, ok: false })) })); }
      if (b.dataset.ck === 'additem') { const inp = sec.querySelector('[data-novo]'), t = inp.value.trim(); if (!t) { inp.focus(); return; } return salvarChecklists(id, cl => cl[ci].itens.push({ t, ok: false })); }
      if (b.dataset.ck === 'delck') { if (!confirmar(b, 'ck' + id + ci, 'Confirmar remoção')) return; return salvarChecklists(id, cl => cl.splice(ci, 1)); }
    }
    if (b.dataset.tp) {
      const sel = $('tkTplSel').value, m = templates.find(x => x.id === sel);
      if (b.dataset.tp === 'salvar') {
        const nome = $('tkTplNome').value.trim(), itens = $('tkTplItens').value.split('\n').map(x => x.trim()).filter(Boolean);
        if (!nome || !itens.length) { dmsg('Informe o nome e pelo menos um item.'); sgFalta(!nome ? 'tkTplNome' : 'tkTplItens', !nome ? {} : { msg: 'Escreva pelo menos um item (um por linha).' }); return; }
        try {
          if (m) { await F.updateDoc(F.doc(db, 'taskTemplates', m.id), { nome, itens, alteradoEm: F.serverTimestamp() }); dmsg('Template salvo.'); }
          else { const r = await F.addDoc(F.collection(db, 'taskTemplates'), { nome, itens, criado: F.serverTimestamp() }); if (!templates.some(x => x.id === r.id)) templates.push({ id: r.id, nome, itens }); desenharTemplates(r.id); dmsg('Template criado.'); }
        } catch (er) { dmsg('Não foi possível salvar (' + (er.code || 'erro') + ').'); }
      }
      if (b.dataset.tp === 'excluir' && m) { if (!confirmar(b, 'tp' + m.id, 'Confirmar exclusão')) return; try { await F.deleteDoc(F.doc(db, 'taskTemplates', m.id)); templates = templates.filter(x => x.id !== m.id); desenharTemplates(templates[0]?.id || '__novo'); dmsg('Template excluído.'); } catch (er) { dmsg('Não foi possível excluir (' + (er.code || 'erro') + ').'); } }
    }
  });
}
