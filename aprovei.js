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
    const dono = a.arquivo ? pid : a.legado.id, partes = a.arquivo ? idsDe(a) : Array.from({ length: a.legado.partes }, (_, i) => 'legado-' + String(i).padStart(3, '0'));
    const ps = await Promise.all(partes.map(i => F.getDoc(F.doc(db, 'propostas', dono, 'arquivo', i))));
    if (!ps.length || ps.some(s => !s.exists())) throw new Error('PDF não encontrado');
    const bin = atob(ps.map(s => s.data().d).join('')), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return { blob: new Blob([u8], { type: 'application/pdf' }), nome: `Contrato Argo ${p.numero || ''} - assinado na Aprovei.pdf`.replace(/\s+/g, ' ') };
  }
  window.sgAprovei = { de, ids, temPdf, temContrato, dataBr, gravar, ler, MAX };
})();
