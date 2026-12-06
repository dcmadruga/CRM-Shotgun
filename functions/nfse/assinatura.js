// Assinatura XMLDSig (envelopada) da DPS e do pedido de evento, como o Sistema Nacional NFS-e exige:
// referência ao Id de infDPS / infPedReg, RSA-SHA256, digest SHA-256, canonicalização C14N exclusiva,
// <Signature> sem prefixo, logo depois do elemento assinado, com o certificado do titular em KeyInfo.
'use strict';
const { SignedXml } = require('xml-crypto');
const zlib = require('zlib');

// DPS: C14N exclusiva (aceita pelo Emissor). Pedido de evento: C14N inclusiva 20010315, a do manual, porque o
// cancelamento com a exclusiva voltava HTTP 500 sem motivo na Produção Restrita.
const C14N_EXC = 'http://www.w3.org/2001/10/xml-exc-c14n#', C14N_INC = 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315';
function assinar(xml, { keyPem, certPem }) {
  const alvo = xml.includes('<infDPS') ? 'infDPS' : 'infPedReg';
  const c14n = alvo === 'infDPS' ? C14N_EXC : C14N_INC;
  const sig = new SignedXml({
    privateKey: keyPem,
    publicCert: certPem,
    signatureAlgorithm: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
    canonicalizationAlgorithm: c14n
  });
  sig.addReference({
    xpath: `//*[local-name(.)='${alvo}']`,
    digestAlgorithm: 'http://www.w3.org/2001/04/xmlenc#sha256',
    transforms: ['http://www.w3.org/2000/09/xmldsig#enveloped-signature', c14n]
  });
  sig.computeSignature(xml, { location: { reference: `//*[local-name(.)='${alvo}']`, action: 'after' } });
  return '<?xml version="1.0" encoding="UTF-8"?>' + sig.getSignedXml();
}

const gzipB64 = s => zlib.gzipSync(Buffer.from(s, 'utf8')).toString('base64');
const deGzipB64 = b => zlib.gunzipSync(Buffer.from(String(b || ''), 'base64')).toString('utf8');

module.exports = { assinar, gzipB64, deGzipB64 };
