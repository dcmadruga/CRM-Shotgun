# Clientes Argo

Administração › Clientes Argo (só ADM): a base de clientes do sistema financeiro da Argo, ligada ao Shotgun pelo CNPJ.
Pensada para o Painel Financeiro (receita por rede, carteira por bandeira, Estado e vendedor).

## Arquivo

Relatório de clientes exportado do sistema financeiro, em .csv separado por `;` (ou `,`), em UTF-8 ou ISO-8859-1.
Colunas obrigatórias: **Rede**, **Unidade de Negócio**, **Código Argo Cliente** e **CNPJ**. As demais (Razão Social,
Nome Fantasia, Telefones, ID Vendedor, Vendedor, CEP, Logradouro, Numero, Complemento, Bairro, Cidade, UF, Ativo,
Bandeira, Email) entram quando existem. O nome da coluna é comparado sem acento e sem maiúscula.

- Chave de cada linha: **Código Argo Cliente**.
- **Unidade 100 = Central Administrativa da rede.** Repete o CNPJ de uma filial e não conta como posto.
- Unidades 1, 2, 3... = postos (F1, F2, F3..., o mesmo número do "- F3" da razão social).
- Rede `-` ou vazia = cliente sem rede (avulso), guardado em `redesArgo/sem-rede`.

## Importação

1. Importar arquivo (.csv): o app lê o arquivo no aparelho e mostra a prévia. Nada é gravado.
2. Prévia: Novos, Alterados (campo a campo, de → para), Saíram da base (estavam na base e não vieram no arquivo),
   Com erro (sem código, código repetido, CNPJ/CPF com dígito errado, unidade que não é número: ficam de fora),
   Avisos (CPF no lugar de CNPJ, rede sem Central ou com duas) e Sem alteração. Baixar prévia gera um Excel.
3. Gravar importação: grava as redes, o índice e o resumo. Rodar de novo com o mesmo arquivo não duplica nada.
   Quem saiu fica em `saidas` da rede, com a data (`saiuEm`), para o painel mostrar quem deixou a carteira.

## Selo "Aqui tem Argo"

Todo CNPJ que está no `argo/indice` ganha o selo (`icons/aqui-tem-argo.png`), feito por `window.sgArgo.tag(cnpj, modo)`:

| Modo | Onde |
|---|---|
| `selo` | linha própria nos cards do CRM (funil e Leads), das Propostas (quadro e cards) e da TASK (na Central, vale o CNPJ de qualquer filial) |
| `bloco` | faixa no topo da ficha do lead: selo, rede, papel e código |
| `cnpj` | Nova proposta, embaixo do campo CNPJ (`#cnpjArgo`, atualizado ao digitar e em `cnpjJa()`) |
| padrão | selo pequeno + rede e papel: Contratos, lista de Clientes do CRM e cabeçalho do Pré TASK e popup do posto no Roteiro (a lista Postos da ANP usa `selo`; o filtro "Aqui tem Argo" fica na lista e no mapa, sincronizados) |

Enquanto o índice não carregou, o app deixa um marcador vazio (`data-argo-cnpj`) que é trocado pelo selo quando o índice chega.

## Firestore

| Caminho | Conteúdo |
|---|---|
| `redesArgo/{id}` | `nome`, `semRede`, `ativa`, `unidades` (linhas do arquivo), `saidas`, `cnpjs`, `qtd` (postos, centrais, cnpjs), `ufs`, `bandeiras`, `atualizadoEm`, `por` |
| `argo/indice` | `c` (cnpj → `redeId,unidade,código;...`), `r` (redeId → nome), `totais`, `em`, `por`, `arquivo`. Um documento só, lido uma vez por sessão |
| `argoImportacoes/{id}` | resumo de cada importação (quem, quando, arquivo, contagens) |

Regras: bloco "Clientes Argo" em `firestore.rules`. Todo usuário liberado lê `redesArgo` e `argo/indice`; só o ADM grava.

## Onde a rede aparece

- **Lead no CRM**: faixa "Cliente Argo: Rede X · F3 · cód. 1234" no topo do lead, pelo CNPJ.
- **Contratos**: etiqueta da rede abaixo do cliente, filtro **Rede** (redes que têm contrato e "Fora da base Argo"),
  coluna Rede Argo no Excel e, no painel do contrato, o bloco **Rede (base Argo)**: Central da rede, postos da rede
  que estão neste contrato (CNPJ do cliente e, na proposta de Central, os CNPJs das filiais) e os que estão fora.
- **Pré TASK**: etiqueta da rede no cabeçalho.
- **Clientes Argo**: receita mensal ligada à base, redes, postos, Centrais e contratos fora da base; lista de redes
  com filtro por Estado, cidade (só as do Estado escolhido; a coluna Postos passa a contar os da cidade), bandeira e vínculo; painel da rede com a Central, os postos e a situação de cada um no
  Shotgun (contrato, lead ou perdido).

API para outras telas: `window.sgArgo.de(cnpj)`, `window.sgArgo.tag(cnpj, 'bloco'?)`, `window.sgArgo.rede(id)`,
`window.sgArgo.cnpjsDoContrato(proposta)`; evento `sg-argo-indice` quando o índice chega.
