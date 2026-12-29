// Contrato assinado na Aprovei (o sistema antigo da Argo) e vinculado pelo ADM a uma proposta do Shotgun (1.12.29).
// Vale como contrato aceito (ctAceitoEm = data da assinatura), então funil, Contratos, Pré TASK e TASK andam como sempre.
// O aceite fica em propostas/{id}.ctAceite com externo: 'aprovei' e SEM hash: não gera certificado nem verificar.html,
// porque o aceite não foi feito no Shotgun.
//   ctAceite = { v: 2, externo: 'aprovei', assinadoEm 'AAAA-MM-DD', legado, arquivo, porAdm {uid, nome}, vinculadoEm }
//   legado   = { id, numero, titulo, partes, mensal }: contrato importado (propostas/{id}, legado: 'argo-sistemas'); partes = PDF em arquivo/legado-000…
//   arquivo  = { k, nome, tamanho, partes, sha256 }: PDF anexado pelo ADM, em propostas/{id}/arquivo/aprovei-{k}-000…
//              Cada envio usa um k novo; corrigir o vínculo não apaga o anterior, citado em ctAceitesAnteriores.
// Sem contar duas vezes: o contrato importado vira status 'substituida' (substituidaPor e vinculadaA = a proposta) e sai de
// todas as telas. Em Liberações ele continua sendo o que conta, como carteira, e a proposta vinculada não cria liberação
// (liberacoes.js, finrevenda.js): repasse e meta não mudam. PDF anexado sem contrato importado segue como contrato novo.
(function () {
  'use strict';
  const PART = 700000, MAX = 10 * 1048576;
  const de = p => p && p.ctAceitoEm && p.ctAceite && p.ctAceite.externo === 'aprovei' ? p.ctAceite : null;
  const idParte = (k, i) => `aprovei-${k}-${String(i).padStart(3, '0')}`;
  const idsLegado = n => Array.from({ length: Number(n) || 0 }, (_, i) => 'legado-' + String(i).padStart(3, '0'));
  const idsDe = a => a && a.arquivo ? Array.from({ length: Number(a.arquivo.partes) || 0 }, (_, i) => idParte(a.arquivo.k, i)) : [];
  // todos os pedaços de PDF da proposta (o atual e os de vínculos corrigidos), para a exclusão
  const ids = p => [p && p.ctAceite, ...((p && p.ctAceitesAnteriores) || []).map(x => x && x.aceite)].filter(a => a && a.externo === 'aprovei').flatMap(idsDe);
  const temPdf = a => !!(a && (a.arquivo || (a.legado && a.legado.partes)));
  // a proposta tem contrato para mostrar? (o da Aprovei com PDF, ou o gerado no Shotgun)
  const temContrato = p => { const a = de(p); return a ? temPdf(a) : !!(p && p.ctEm); };
  const dataBr = iso => String(iso || '').split('-').reverse().join('/');
  // Lê o PDF e grava em pedaços. Devolve o registro que vai em ctAceite.arquivo
  async function gravar(F, db, pid, file, passo) {
    if (file.size > MAX) throw new Error('o PDF passa de 10 MB');
    const buf = await file.arrayBuffer(), u8 = new Uint8Array(buf);
    if (!String.fromCharCode(...u8.subarray(0, 1024)).includes('%PDF-')) throw new Error('o arquivo não é um PDF');
    let sha256 = ''; try { const h = await crypto.subtle.digest('SHA-256', buf); sha256 = [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join(''); } catch (e) {}
    const b64 = await new Promise((ok, err) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => err(new Error('não foi possível ler o arquivo')); r.readAsDataURL(file); });
    const k = Date.now().toString(36), partes = Math.ceil(b64.length / PART);
    for (let i = 0; i < partes; i++) { if (passo) passo(i + 1, partes); await F.setDoc(F.doc(db, 'propostas', pid, 'arquivo', idParte(k, i)), { d: b64.slice(i * PART, (i + 1) * PART) }); }
    return { k, nome: String(file.name || 'contrato.pdf').slice(0, 160), tamanho: file.size, partes, sha256 };
  }
  // O PDF original, sem nenhuma marca do Shotgun
  async function ler(F, db, pid, p) {
    const a = de(p); if (!temPdf(a)) throw new Error('este contrato do sistema antigo está sem PDF');
    const dono = a.arquivo ? pid : a.legado.id, partes = a.arquivo ? idsDe(a) : idsLegado(a.legado.partes);
    return { blob: await baixar(F, db, dono, partes), nome: `Contrato Argo ${p.numero || ''} - assinado na Aprovei.pdf`.replace(/\s+/g, ' ') };
  }
  // O PDF de um contrato importado que ainda não foi vinculado (para conferir antes de vincular)
  const lerLegado = (F, db, x) => baixar(F, db, x.id, idsLegado(x.legadoPdf && x.legadoPdf.partes));
  async function baixar(F, db, dono, partes) {
    const ps = await Promise.all(partes.map(i => F.getDoc(F.doc(db, 'propostas', dono, 'arquivo', i))));
    if (!ps.length || ps.some(s => !s.exists())) throw new Error('PDF não encontrado');
    const bin = atob(ps.map(s => s.data().d).join('')), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: 'application/pdf' });
  }

  /* ---------- Leitura da assinatura no PDF ---------- */
  // lerAssinatura([texto por página], { hoje 'AAAA-MM-DD', selo }) -> { data, certa, trecho, pagina, datas, nomes }
  // Só sugere: a tela mostra de onde veio e a pessoa confere. certa = uma única data, escrita junto de "assinado/assinatura".
  // Datas diferentes de assinatura: vale a última (quando o contrato ficou assinado por todos), com aviso.
  // Sem data de assinatura escrita: a data do selo digital do PDF e, por fim, a do fecho ("Cidade - UF, 10 de março de 2026").
  const MES = { janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };
  const semAc = s => String(s || '').normalize('NFC').replace(/[À-ÿ]/g, c => c.normalize('NFD')[0]).toLowerCase(); // mantém o tamanho do texto
  const SIM = 'assinad[oa]s?|assinatura|assinou|aceit[oe]|aceitou|signed|signature';
  const NAO = 'nascimento|nascid[oa]|emissao|emitid[oa]|vigencia|validade|valid[oa]|vencimento|vence|inicio|termino|gerad[oa]|geracao|criad[oa]|criacao|impress[oa]|enviad[oa]|envio|visualizad[oa]|proposta|fundacao|abertura|reajuste|registrad[oa]|expedid[oa]|expedicao|pagamento|parcela|baixad[oa]';
  const LEI = /(?:\blei|medida provisoria|\bmp|decreto|portaria|resolucao|instrucao normativa)\b.{0,45}$/;
  const iso = (a, m, d) => { a = +a; m = +m; d = +d; if (a < 100) a += 2000; const x = new Date(Date.UTC(a, m - 1, d)); return a >= 2000 && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : ''; };
  const local = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(ms));
  function datasDe(t) {
    const r = [], poe = (m, d) => { if (d) r.push({ i: m.index, f: m.index + m[0].length, d }); };
    for (const m of t.matchAll(/(?<![\d./-])(\d{1,2})\s?([/.-])\s?(\d{1,2})\s?\2\s?(\d{4}|\d{2})(?![\d/-]|\.\d)/g)) poe(m, iso(m[4], m[3], m[1]));
    for (const m of t.matchAll(/(?<!\d)(\d{1,2})(?:º|°|o)? de ([a-z]+)(?: de|,)? (\d{4})(?!\d)/g)) if (MES[m[2]]) poe(m, iso(m[3], MES[m[2]], m[1]));
    for (const m of t.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?:[t ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(z| ?utc(?! ?[-+]))?)?(?!\d)/g)) poe(m, m[6] && iso(m[1], m[2], m[3]) ? local(Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5])) : iso(m[1], m[2], m[3]));
    return r.sort((a, b) => a.i - b.i).filter((x, i, l) => !i || x.i >= l[i - 1].f);
  }
  // De que é a data? Olha a palavra mais próxima, antes e depois, sem passar por cima de outra data
  function papel(antes, depois) {
    const ult = [...antes.matchAll(new RegExp(`\\b(?:(${SIM})|(${NAO}))\\b`, 'g'))].pop(), pri = depois.match(new RegExp(`\\b(?:(${SIM})|(${NAO}))\\b`));
    const v = m => m ? (m[1] ? 1 : -1) : 0;
    const colada = /(?:\bem|\bdia|\bdata|\bhora|:|\bon)[\s:]*$/.test(antes) || (ult && !antes.slice(ult.index + ult[0].length).trim());
    return colada ? v(ult) || v(pri) : v(pri && pri.index < 45 ? pri : null) || v(ult);
  }
  const PESSOA = /^[A-Za-zÀ-ÿ'´.]+(?: [A-Za-zÀ-ÿ'´.]+){1,7}$/;
  function nomesDe(t) {
    const r = [];
    for (const m of t.matchAll(/(?:assinad[oa](?: (?:eletr[oô]nica|digital)mente)?(?: de forma (?:eletr[oô]nica|digital))? por|signat[aá]rio(?:\(a\))?|nome do signat[aá]rio|quem assinou|aceito por|signed by)\s*:?\s*([^\n]{3,90})/gi)) {
      const n = m[1].replace(/^nome\s*:?\s*/i, '').split(/\s*(?:[,;:|()<\[\d/–—]|\s-\s|\s(?:em|no dia|cpf|cnpj|rg|e-?mail|data|na qualidade|cargo|ip|às|as)\b|\S+@)/i)[0].replace(/[\s.]+$/, '').replace(/\s+/g, ' ').trim();
      if (n.length <= 80 && PESSOA.test(n) && !/\b(?:ltda|eireli|s\.?a|sistemas?|certificad\w*|meio|ambas|todas?|partes?|contratante|contratada|assinatura)\b/i.test(semAc(n)) && !r.some(x => semAc(x) === semAc(n))) r.push(n);
    }
    return r;
  }
  // O modelo da própria Aprovei: certificado com "CONTRATO ASSINADO DIGITALMENTE Assinado em …" e "DADOS DO CONTRATANTE (SIGNATÁRIO)
  // NOME COMPLETO …". É a data do cliente (a da Argo costuma ser outra) e a que vale no sistema antigo.
  // O nome costuma ser o da empresa: é assim que a Aprovei registra o signatário.
  function modeloAprovei(pags, hoje) {
    const t = pags.map(p => String(p || '').normalize('NFC').replace(/\s+/g, ' ')), nt = t.join(' ');
    const id = (nt.match(/ID do Contrato: ?([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/i) || [])[1] || '';
    const nome = ((nt.match(/DADOS DO CONTRATANTE \(SIGNAT[ÁA]RIO\) NOME COMPLETO (.{2,120}?) CPF ?\/ ?CNPJ/) || [])[1] || '').trim();
    for (const re of [/CONTRATO ASSINADO DIGITALMENTE Assinado em (\d{2})\/(\d{2})\/(\d{4})/, /DATA E HORA DA ASSINATURA (\d{2})\/(\d{2})\/(\d{4})/]) for (let i = 0; i < t.length; i++) {
      const m = t[i].match(re), d = m && iso(m[3], m[2], m[1]);
      if (d && d <= hoje) return { data: d, certa: true, trecho: m[0], pagina: i + 1, datas: [d], nomes: nome ? [nome] : [], de: 'texto', id };
    }
    return { id };
  }
  function lerAssinatura(pags, op) {
    const hoje = (op && op.hoje) || local(Date.now()), ass = [], fecho = [], nomes = [], mod = modeloAprovei(pags, hoje);
    return mod.data ? mod : { ...lerGeral(pags, op, hoje, ass, fecho, nomes), id: mod.id };
  }
  function lerGeral(pags, op, hoje, ass, fecho, nomes) {
    pags.forEach((bruto, n) => {
      const orig = String(bruto || '').normalize('NFC'), t1 = orig.replace(/\s+/g, ' '), t = semAc(t1), ds = datasDe(t);
      for (const x of nomesDe(orig)) if (!nomes.some(y => semAc(y) === semAc(x))) nomes.push(x);
      ds.forEach((x, k) => {
        if (x.d > hoje || /^,? \d{1,2}:\d{2}/.test(t.slice(x.f)) && /\/\d{2}$/.test(t.slice(x.i, x.f)) && t[x.f] === ',') return; // "29/12/26, 13:03" é o cabeçalho de quem imprimiu a página
        const antes = t.slice(Math.max(k ? ds[k - 1].f : 0, x.i - 160), x.i), depois = t.slice(x.f, Math.min(k + 1 < ds.length ? ds[k + 1].i : t.length, x.f + 60));
        if (LEI.test(antes)) return;
        const ini = Math.max(k ? ds[k - 1].f : 0, x.i - 70), trecho = ((ini ? '…' : '') + t1.slice(ini, x.f).replace(ini ? /^\S*\s/ : /^/, '')).trim();
        const reg = { data: x.d, pagina: n + 1, trecho };
        if (papel(antes, depois) > 0) ass.push(reg);
        else if (/[a-z]{3,}(?: ?[-/(] ?[a-z]{2}\)?)?, ?(?:em )?(?:aos )?$/.test(antes) && papel(antes.slice(-30), '') >= 0) fecho.push(reg);
      });
    });
    const datas = [...new Set(ass.map(x => x.data))].sort();
    if (datas.length) { const u = ass.find(x => x.data === datas[datas.length - 1]); return { ...u, certa: datas.length === 1, datas, nomes, de: 'texto' }; }
    const s = op && op.selo && op.selo <= hoje ? op.selo : '';
    if (s) return { data: s, pagina: 0, trecho: '', certa: false, datas: [s], nomes, de: 'selo' };
    const u = fecho[fecho.length - 1];
    return u ? { ...u, certa: false, datas: [u.data], nomes, de: 'fecho' } : { data: '', pagina: 0, trecho: '', certa: false, datas: [], nomes, de: '' };
  }
  // Data do selo digital (assinatura com certificado dentro do próprio PDF), se houver: a última
  function seloPdf(buf) {
    const u8 = new Uint8Array(buf), s = new TextDecoder('latin1').decode(u8), r = [];
    for (let i = s.indexOf('/ByteRange'); i >= 0; i = s.indexOf('/ByteRange', i + 10)) {
      const a = s.lastIndexOf(' obj', i), b = s.indexOf('endobj', i), m = a >= 0 && b > a && s.slice(a, b).match(/\/M\s*\(D:(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?\s*(Z|[-+]\d{2})?/);
      if (m) { const ms = Date.UTC(m[1], m[2] - 1, m[3], m[4] || 12, m[5] || 0) - (m[7] && m[7] !== 'Z' ? +m[7] * 3600e3 : 0); r.push(m[7] ? local(ms) : iso(m[1], m[2], m[3])); }
    }
    return r.filter(Boolean).sort().pop() || '';
  }
  window.sgAprovei = { de, ids, temPdf, temContrato, dataBr, gravar, ler, lerLegado, lerAssinatura, seloPdf, MAX };
})();
