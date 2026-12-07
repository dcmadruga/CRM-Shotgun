# NFS-e: nota mensal das revendas para a Argo

Cada revenda emite todo mês a nota de serviço dela (prestadora) para a Argo Sistemas (tomadora), pelo Emissor Nacional.
O gerente da revenda (ou o ADM) faz isso na aba **Notas fiscais** do Shotgun: confere os dados e emite. O ADM vê todas as revendas.

## Como funciona

- O app é estático (GitHub Pages) e o navegador não consegue fazer a conexão mTLS que a API exige, por isso a emissão roda em
  funções do Firebase (`functions/`): `nfseCertificado`, `nfseEmitir`, `nfseVerificar` e `nfseCancelar`.
- A função monta a DPS, assina com o certificado A1 da revenda (XMLDSig RSA-SHA256), compacta e envia para a API
  da Sefin Nacional. A resposta (NFS-e autorizada ou motivo da recusa) vai para `notasFiscais/{id}`.
- O certificado A1 de cada revenda é cifrado com AES-256-GCM e guardado em `nfseCofre/{rid}`. A chave fica num único segredo
  do Secret Manager (`NFSE_CHAVE_MESTRA`). Ninguém consegue baixar o certificado de volta pelo app.
- Uma nota por revenda, competência e ambiente. Se a API não responder, a nota fica "Sem resposta" e o botão **Verificar**
  consulta a API antes de deixar emitir de novo (evita nota em dobro).
- **Ambientes:** cada revenda começa em **Teste (Produção Restrita)**, o ambiente oficial de testes, onde a nota não tem valor fiscal.
  O ADM muda para **Produção** no cadastro da revenda depois que a nota de teste sair autorizada.
- **Leiaute:** o atributo `versao` da DPS é sempre `1.01` (os XSD só aceitam 1.00 e 1.01). A Produção Restrita usa a NT 009
  (pacote de 24/11/2026: `finNFSe`, `indDest` logo depois do tomador, `cNBS` antes do `xDescServ`) e a Produção segue no leiaute atual.
  Quando a Produção mudar, grave no Firestore `config/nfse` o campo `leiauteDps` = `{ producao: "nt009" }` (sem novo deploy).
  Até 1.12.06.028 a Produção Restrita recebia `versao="1.02"` e sem `indDest`, e o Emissor recusava com E1235.
- **Tomadora:** Argo Sistemas (CNPJ 24.961.335/0001-34, Caxias do Sul/RS). Para trocar o endereço ou os dados, grave
  `config/nfse.tomador` = `{ cnpj, nome, cMun, cep, xLgr, nro, xCpl, xBairro }`.

## Custo

R$ 0 por mês: tudo cabe na cota gratuita do plano Blaze (4 funções, um segredo, poucas leituras e gravações por nota).
O plano Blaze pede um cartão na conta de faturamento. Crie um alerta de orçamento (ex.: R$ 10/mês) em
Console do Firebase > Uso e faturamento > Detalhes e configurações > Criar alerta de orçamento.

## Ativação (uma vez, no computador do administrador)

1. **Plano Blaze.** Console do Firebase > projeto *propostas-argo* > Uso e faturamento > Modificar plano > Blaze. Crie o alerta de orçamento.
2. **Firebase CLI.** Com o Node 22 instalado: `npm install -g firebase-tools` e depois `firebase login`.
3. **Chave mestra** (na raiz do repositório):
   ```
   openssl rand -base64 32 > chave.txt
   firebase functions:secrets:set NFSE_CHAVE_MESTRA --data-file chave.txt
   rm chave.txt
   ```
   Não guarde a chave em outro lugar. Se um dia ela for trocada, cada revenda só precisa enviar o certificado de novo.
4. **Publicar as funções:**
   ```
   cd functions && npm ci && cd ..
   firebase deploy --only functions
   ```
   Se o deploy perguntar sobre a política de limpeza das imagens (Artifact Registry), aceite com 1 dia: mantém o armazenamento dentro da cota grátis.
5. **Regras do banco:** cole o conteúdo de `docs/nfse-firestore.rules` nas regras do Firestore e publique.
6. **Cadastro de cada revenda** (Administração > Revendas > "Nota fiscal mensal para a Argo"): valor mensal, CNPJ, município e código IBGE,
   Simples Nacional, código de tributação nacional (ex.: 01.07.01), NBS (ex.: 1.1501.10.00) e a descrição. Deixe o ambiente em Teste.
7. **Certificado:** o gerente da revenda (ou o ADM) envia o e-CNPJ A1 (.pfx/.p12 + senha) na aba Notas fiscais.
8. **Nota de teste:** emita a nota do mês em Teste. Saiu "Autorizada"? Mude a revenda para Produção. Saiu "Rejeitada"? O motivo aparece
   no histórico (código e descrição da API), corrija o cadastro e tente de novo.

## Teste local (sem rede)

```
cd functions && npm ci && npm run teste
```
Gera um certificado de teste, monta a DPS e o pedido de cancelamento, assina e confere a assinatura. Com `XSD_NFSE=<esquemas de produção>` e `XSD_NFSE_NT009=<esquemas da Produção Restrita>`
também valida os dois XML contra os XSD oficiais.

## Referências

- Documentação técnica do Sistema Nacional NFS-e: https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica
- Manual dos contribuintes, Emissor Público e API (v1.2): rotas `POST /nfse`, `GET /dps/{id}`, `GET /nfse/{chave}`, `POST /nfse/{chave}/eventos`
- Produção: `https://sefin.nfse.gov.br/SefinNacional` · Produção Restrita: `https://sefin.producaorestrita.nfse.gov.br/SefinNacional`


## Notas para clientes (1.12.06.027)

Além da mensal para a Argo, a revenda emite notas para os clientes dela (aba Notas fiscais > Nova nota > Para um cliente).

- Tomador: um cliente do CRM com contrato aceito ou outro CNPJ/CPF. O endereço vem da consulta pública do CNPJ e só vai na nota se estiver completo (município, CEP, logradouro e bairro).
- Valor, descrição, código de tributação (padrão do cadastro), NBS e retenção do ISS são da nota.
- Várias notas por mês. A chave da conferência (`idem`) impede enviar a mesma nota duas vezes.
- `notasFiscais/{id}.tipo` = `cliente` ou `argo` (notas antigas sem `tipo` são da Argo).
- Precisa publicar as funções de novo: `firebase deploy --only functions`.

## Padrões de tributação da revenda (1.12.06.028)

- `nfse.cTribNac` é escolhido numa lista com busca (`lib/ctribnac.js`, lista nacional de serviços).
- `nfse.retPadrao`: retenção do ISSQN pelo tomador nas notas para clientes (`1` Não, padrão; `2` Sim).
- `nfse.pisCofinsCst` (padrão `00` Nenhum) e `nfse.tpRetPisCofins` (padrão `0` PIS/COFINS/CSLL Não Retidos). Valem para a nota da Argo e são o padrão das notas para clientes, que podem trocar.
- No padrão (00 e 0) a DPS não leva `<tribFed>`. Fora dele vai `<tribFed><piscofins><CST/><tpRetPisCofins/></piscofins></tribFed>` (sem valores de base e alíquota).
- Precisa publicar as funções de novo.

## Valor e despesas da nota para cliente (1.12.07.005)

- Valor: soma das mensalidades marcadas `semContrato` ("Não constar em contrato") nas propostas com contrato aceito (`sgClientesNf().nf`).
- Despesas `quemPaga: 'repasse'` vinculadas ao cliente (lead/TASK com o mesmo CNPJ ou leads do cliente) e sem `nfse` aparecem para marcar (`sgDespRepasse`).
- `nfseEmitir` recebe `despesas: [ids]`, confere na transação (existe, é repasse, sem `nfse`) e reserva com `despesas/{id}.nfse = { notaId, status: 'processando' }`.
  Autorizada: `nfse.status = 'autorizada'` e `numero`. Rejeitada ou cancelada: `nfse` apagado (a despesa volta a ficar disponível). A nota guarda `despesas` (id, tipo, estab, data, valor).
- Precisa publicar as funções de novo.

## Cada vendedor emite do próprio CNPJ (1.12.07.006)

- Cada vendedor tem cadastro fiscal (`nfseEmissores/{uid}.nfse`) e certificado A1 próprios (cofre `nfseCofre/u_{uid}`), com o CNPJ pessoal dele.
- Ele emite as notas dos clientes dele (propostas aceitas em que é o dono) e a própria mensal para a Argo, uma por competência.
- Na nota para cliente só aparecem as despesas "Repassar ao cliente" que o próprio vendedor lançou.
- A aba Notas fiscais aparece para o ADM e para quem está numa revenda. O vendedor vê só as notas dele (`notasFiscais.emissor == uid`).
- O ADM vê todos os vendedores, pode preencher o cadastro e enviar o certificado de qualquer um, e é o único que muda o ambiente (Teste/Produção).
- As notas antigas, emitidas pela revenda (sem `emissor`), continuam no histórico do ADM e são verificadas ou canceladas com o cofre da revenda.
- O bloco de nota fiscal saiu do cadastro da revenda (Administração > Revendas).
- Regras do banco: `docs/nfse-firestore.rules` (blocos `notasFiscais`, `nfseEmissores` e `nfseCofre`).

## Lista de códigos NBS (1.12.07.008)

- `lib/nbs.js`: os 677 NBS usados na NFS-e Nacional com a descrição (`SG_NBS`) e os NBS indicados para cada código de tributação (`SG_NBS_POR_TRIB`).
- Fonte: Anexo B (LISTA.NBS_v2.0, v1.01, 22/01/2026) e Anexo VIII (correlação item × NBS), pela tabela aberta github.com/sendnf/codigos-servico-nbs.
- O campo Código NBS (cadastro fiscal e nota para cliente) mostra primeiro os indicados para o serviço escolhido e um alerta quando o NBS não é um deles.

## Só o dono da conta (1.12.07.014)

- A aba Notas fiscais aparece só para dcmadrug@gmail.com. Para os outros usuários (ADM ou vendedor) ela fica escondida e nada é lido.
- O mesmo e-mail é conferido nas funções do servidor (`DONO_NF` em functions/index.js) e nas regras do banco (`nfDono()` em docs/nfse-firestore.rules).
- O cadastro fiscal e o certificado continuam por vendedor: o dono preenche e emite por cada um.
