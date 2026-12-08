// "Cidade / UF" de um lead, proposta ou cliente, usado nos cards do CRM, na tela Hoje e nos avisos do sino.
// Separa a UF do fim da cidade ("Nova Mutum - MT" → "Nova Mutum / MT"); sem UF na cidade, usa a da ANP; sem cidade, o município da ANP.
// Sem cidade nem UF, devolve '' (quem chama não mostra nada).
(() => {
  const UFS = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));
  // UF do lead/proposta/cliente: a do fim da cidade ("Nova Mutum - MT"); sem ela, a da ANP. Sem nenhuma, ''.
  window.sgUfDe = x => {
    if (!x) return '';
    const m = String(x.cidade || '').trim().match(/^(.*?)\s*[-\/,]\s*([A-Za-z]{2})$/), ufCid = m && UFS.has(m[2].toUpperCase()) ? m[2].toUpperCase() : '';
    const ufAlt = String(x.anp?.uf || x.uf || '').toUpperCase();
    return ufCid || (UFS.has(ufAlt) ? ufAlt : '');
  };
  // Visão de equipe do gerente: o lead/proposta de outro usuário da revenda só entra se o cliente estiver num Estado de atuação da revenda.
  // Revenda sem Estado de atuação não filtra. Sem UF conhecida (sem cidade nem ANP) também entra, porque não dá para saber o Estado.
  window.sgNaAtuacao = (x, estados) => {
    const es = (Array.isArray(estados) ? estados : []).map(u => String(u).toUpperCase());
    if (!es.length) return true;
    const uf = window.sgUfDe(x); return !uf || es.includes(uf);
  };
  // Nome do vendedor nas mensagens: se o nome termina em "Argo Sistemas XX", a sigla passa a ser a do estado de atuação dele.
  // Atua em vários estados: vale o do cliente, se estiver entre eles; senão mantém a sigla do nome, se for um deles; senão o primeiro.
  // Sem estado de atuação, fica só "Argo Sistemas". Nome sem esse final ou estados desconhecidos (null): o nome sai como está.
  const RX_ARGO_UF = /(Argo\s+Sistemas)\s+([A-Za-z]{2})\s*$/i;
  window.sgNomeVendUf = (nome, estados, x) => {
    const n = String(nome || '').replace(/\s+/g, ' ').trim(), m = n.match(RX_ARGO_UF);
    if (!m || !Array.isArray(estados)) return n;
    const es = estados.map(u => String(u).toUpperCase()), cli = window.sgUfDe(x), atual = m[2].toUpperCase();
    const uf = es.includes(cli) ? cli : es.includes(atual) ? atual : es[0] || '';
    return n.replace(RX_ARGO_UF, uf ? '$1 ' + uf : '$1');
  };
  window.sgCidadeUf = x => {
    if (!x) return '';
    const s = String(x.cidade || '').trim(), m = s.match(/^(.*?)\s*[-\/,]\s*([A-Za-z]{2})$/), ufCid = m && UFS.has(m[2].toUpperCase()) ? m[2].toUpperCase() : '';
    const cid = (ufCid ? m[1] : s).trim() || String(x.anp?.municipio || '').trim();
    const ufAlt = String(x.anp?.uf || x.uf || '').toUpperCase(), uf = ufCid || (UFS.has(ufAlt) ? ufAlt : '');
    return [cid, uf].filter(Boolean).join(' / ');
  };
})();
