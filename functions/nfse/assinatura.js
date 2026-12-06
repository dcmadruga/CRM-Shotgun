// Assinatura XMLDSig (envelopada) da DPS e do pedido de evento, como o Sistema Nacional NFS-e exige:
// referência ao Id de infDPS / infPedReg, RSA-SHA256, digest SHA-256, canonicalização C14N exclusiva,
// <Signature> sem prefixo, logo depois do elemento assinado, com o certificado do titular em KeyInfo.
'use strict';
const { SignedXml } = require('xml-crypto');
const zlib = require('zlib');

function assinar(xml, { keyPem, certPem }) {
  const alvo = xml.includes('<infDPS') ? 'infDPS' : 'infPedReg';
  const sig = new SignedXml({
    privateKey: keyPem,
    publicCert: certPem,
    signatureAlgorithm: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
    canonicalizationAlgorithm: 'http://www.w3.org/2001/10/xml-exc-c14n#'
  });
  sig.addReference({
    xpath: `//*[local-name(.)='${alvo}']`,
    digestAlgorithm: 'http://www.w3.org/2001/04/xmlenc#sha256',
    transforms: ['http://www.w3.org/2000/09/xmldsig#enveloped-signature', 'http://www.w3.org/2001/10/xml-exc-c14n#']
  });
  sig.computeSignature(xml, { location: { reference: `//*[local-name(.)='${alvo}']`, action: 'after' } });
  return '<?xml version="1.0" encoding="UTF-8"?>' + sig.getSignedXml();
}

const gzipB64 = s => zlib.gzipSync(Buffer.from(s, 'utf8')).toString('base64');
const deGzipB64 = b => zlib.gunzipSync(Buffer.from(String(b || ''), 'base64')).toString('utf8');

module.exports = { assinar, gzipB64, deGzipB64 };
