# Despesas: ativação

O menu **Despesas** funciona assim que as regras do Firestore estiverem publicadas. A leitura automática do comprovante (foto ou PDF)
precisa também da função `despesaLer` no servidor. Sem ela, o app avisa "A leitura automática ainda não foi ativada" e a pessoa preenche à mão.
O QR Code da NFC-e e o Km rodado não dependem do servidor.

## 1. Regras do Firestore (obrigatório)

Cole o bloco de `docs/despesas-firestore.rules` nas regras atuais (Console do Firebase > Firestore Database > Regras) e publique.

## 2. Leitura automática (opcional, recomendado)

A função `despesaLer` (em `functions/`) recebe a foto reduzida ou o PDF, pede ao Claude (modelo `claude-opus-5-5`, esforço baixo)
os campos do comprovante e devolve para o app conferir. Nada é gravado pelo servidor além de um contador por pessoa e por dia
(`despesasIa/{uid}_{dia}`), que limita a 40 leituras por dia. Para mudar o limite sem novo deploy, grave `config/despesas.limiteIaDia`.

1. **Chave da API do Claude.** No Claude Console (platform.claude.com) > API Keys, crie uma chave só para o Shotgun e defina um limite de gasto mensal.
2. **Segredo no Firebase** (na raiz do repositório, com o Firebase CLI já logado como na ativação das notas fiscais):
   ```
   firebase functions:secrets:set ANTHROPIC_API_KEY
   ```
   Cole a chave quando o terminal pedir. Ela fica no Secret Manager; o app nunca vê a chave.
3. **Publicar só a função nova:**
   ```
   cd functions && npm install && cd ..
   firebase deploy --only functions:despesaLer
   ```
4. **Testar:** no app, Despesas > Nova despesa > Fotografar um cupom. Os campos lidos aparecem com o brilho laranja.

### Custo

Uma leitura de cupom usa poucos milhares de tokens (a foto vai reduzida a 1600 px). Acompanhe o gasto real no Claude Console
(Usage) nos primeiros dias e ajuste o limite diário se precisar. A função roda na cota gratuita do plano Blaze.

### Testes locais

`cd functions && npm run teste` roda os testes da NFS-e e da leitura do comprovante (sem chamar a API).
