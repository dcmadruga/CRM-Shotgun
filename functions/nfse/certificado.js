// Leitura do certificado ICP-Brasil A1 (.pfx / .p12): chave privada, certificado, titular, CNPJ e validade.
'use strict';
const forge = require('node-forge');

const OID_CNPJ = '2.16.76.1.3.3'; // ICP-Brasil: CNPJ da pessoa jurídica titular (otherName do SubjectAltName)

function cnpjDoCert(cert) {
  // 1) SubjectAltName: otherName (tag [0]) com o OID 2.16.76.1.3.3 e o CNPJ como texto
  try {
    const ext = cert.getExtension('subjectAltName');
    if (ext && ext.value) {
      const nomes = forge.asn1.fromDer(ext.value).value || [];
      for (const n of nomes) {
        if (n.tagClass !== forge.asn1.Class.CONTEXT_SPECIFIC || n.type !== 0 || !Array.isArray(n.value)) continue;
        const [oid, val] = n.value;
        if (!oid || forge.asn1.derToOid(oid.value) !== OID_CNPJ || !val) continue;
        const interno = Array.isArray(val.value) ? val.value[0] : val;
        const txt = interno && typeof interno.value === 'string' ? interno.value : '';
        const m = txt.replace(/\D/g, '').match(/\d{14}/); if (m) return m[0];
      }
    }
  } catch (e) { /* segue para o CN */ }
  // 2) CN no formato "RAZÃO SOCIAL:12345678000199"
  const cn = (cert.subject.getField('CN') || {}).value || '';
  const m = String(cn).match(/(\d{14})\s*$/);
  return m ? m[1] : '';
}

function lerPfx(pfxB64, senha) {
  let p12;
  try {
    const der = forge.util.decode64(String(pfxB64 || ''));
    p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(der), String(senha || ''));
  } catch (e) {
    const err = new Error('Não foi possível abrir o certificado. Confira o arquivo (.pfx ou .p12) e a senha.'); err.codigo = 'certificado-invalido'; throw err;
  }
  const chaves = [
    ...(p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] || []),
    ...(p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] || [])
  ].filter(b => b.key);
  const certs = (p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] || []).filter(b => b.cert);
  if (!chaves.length || !certs.length) { const err = new Error('O arquivo não tem a chave privada e o certificado. Use o A1 exportado com a chave.'); err.codigo = 'certificado-invalido'; throw err; }
  const key = chaves[0].key;
  // o certificado do titular é o que casa com a chave privada (os outros são da cadeia)
  const doTitular = certs.find(b => b.cert.publicKey && b.cert.publicKey.n && b.cert.publicKey.n.equals(key.n)) || certs[0];
  const cert = doTitular.cert;
  const cadeia = certs.filter(b => b !== doTitular).map(b => forge.pki.certificateToPem(b.cert));
  return {
    keyPem: forge.pki.privateKeyToPem(key),
    certPem: forge.pki.certificateToPem(cert),
    cadeiaPem: cadeia,
    titular: String((cert.subject.getField('CN') || {}).value || '').replace(/:\d{14}\s*$/, ''),
    cnpj: cnpjDoCert(cert),
    validoDe: cert.validity.notBefore.toISOString(),
    validoAte: cert.validity.notAfter.toISOString(),
    emissor: String((cert.issuer.getField('CN') || {}).value || '')
  };
}

module.exports = { lerPfx };
