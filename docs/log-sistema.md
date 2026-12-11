# Log do sistema

Tela: **Administração → Manutenção do app → Log de eventos** (só o ADM). A mesma tela tem as abas Versões do app (ver README, Manutenção do app) e Inconsistências. Código: `log.js` (gravador, primeiro script do `<head>`) e `log-adm.js` (tela).

## O que é registrado

| Tipo | O quê | De onde vem |
|---|---|---|
| Ação | Toda gravação que o app faz no Firestore: criar, alterar ou apagar proposta, lead, TASK, usuário, revenda, parâmetros, roteiro, despesa... Com o nº e o cliente quando o app conhece o documento, os campos alterados e `status`/`etapa`. Nunca os valores dos campos. Gravações iguais no mesmo documento em até 2 min viram uma linha com a contagem. | `sgLogEnvolverF` no `auth.js`: o `F` passado para todas as telas é uma cópia do módulo do Firestore com `setDoc`, `updateDoc`, `addDoc`, `deleteDoc` e `writeBatch` anotados |
| Erro | Erro de JavaScript sem tratamento (com arquivo, linha e pilha), promessa recusada sem tratamento, script ou estilo do app que não carregou, gravação recusada pelo servidor (ex.: `permission-denied`), app que não carregou em 20 s. Erros iguais na mesma sessão em até 10 min viram uma linha com a contagem. | `log.js` (`error`, `unhandledrejection`) e o envoltório do Firestore |
| Sessão | Entrou com e-mail e senha, abriu o app com o login guardado, saiu (com o motivo), quedas de sessão (as mesmas que o `auth.js` investiga em `motivoQueda`). | `auth.js` |
| Atualização | Versão nova instalada (comparando com a última versão vista no aparelho), service worker novo assumindo a tela, toque em atualizar o app. | `log.js` e `atualizarApp` no `index.html` |
| Fechamento | O app fechou sem passar pela saída normal. Veja abaixo. | `log.js` |

Erros e fechamentos levam a **trilha**: as últimas ações na tela (abas abertas, botões tocados, câmera aberta, arquivos escolhidos com o tamanho, gravações), que ficam só no aparelho e sobem junto do evento.

## Fechamento inesperado

Ninguém consegue gravar nada no instante em que o app cai. Por isso:

1. Enquanto o app está aberto, a cada 15 s (e a cada ação) ele anota no aparelho (`localStorage`, `sg-log-vivo:<aba>`) a tela, a trilha, a memória usada (`performance.memory`, Chrome/Edge), se está visível e se tem internet.
2. Ao fechar do jeito normal (`pagehide`: fechar a aba, recarregar, atualizar o app), a anotação é apagada.
3. Ao abrir, o app procura anotações de outras abas. As que não respondem (`BroadcastChannel sg-log`) viram um evento de fechamento:
   - **Fechou na tela**: estava visível. É o caso grave (o navegador ou o celular derrubou o app, normalmente por falta de memória). No computador, se só reabriu bem depois, pode ter sido o PC desligado.
   - **Fechou em 2º plano**: estava escondido. Normal no celular (o sistema libera memória, ou a pessoa fechou pela lista de apps).
   - **Aba descartada**: o Chrome avisou (`document.wasDiscarded`) que tirou a aba da memória.

## Onde fica, quanto tempo e quem vê

- Coleção `logs` do Firestore, um documento por evento: `uid`, `nome`, `tipo`, `acao`, `det` (detalhe), `tela`, `versao`, `aparelho`, `so`, `app`, `aba`, `n` (repetições), `quando` (hora no aparelho), `em` (hora do servidor), `expiraEm`.
- O app junta os eventos numa fila no aparelho (`sg-log-fila`, até 300) e grava em lote a cada 30 s, ao ir para segundo plano e antes de sair. Sem internet, a fila do próprio Firestore guarda e envia depois. Eventos de antes do login (ou de outra pessoa no mesmo aparelho) esperam o login certo, por até 7 dias.
- Regras (`firestore.rules`, `match /logs/{id}`): qualquer pessoa logada cria eventos só com o próprio `uid`; só o ADM lê e apaga; ninguém altera.
- **Limpar logs** (só ADM, ao lado de Baixar planilha): apaga de vez os eventos que os filtros mostram (período, usuário, tipo e busca). Abre uma confirmação com o resumo e pede para digitar LIMPAR. Se o período tem mais de 1.000 eventos, o app percorre o período de 500 em 500 e apaga também os que não couberam na tela. A limpeza fica registrada no próprio log como uma ação ("Limpou N eventos do log").
- **Retenção de 90 dias**: política TTL do Firestore no campo `expiraEm`. O robô **Retenção do log do sistema** (`.github/workflows/log-retencao.yml`) liga sozinho depois do merge. Se a conta do robô não tiver permissão, rode uma vez no Cloud Shell:

  ```bash
  gcloud firestore fields ttls update expiraEm --collection-group=logs --enable-ttl --project=propostas-argo
  ```

## Custo

Cada evento é uma gravação no Firestore. Uma equipe de 10 pessoas gera alguns milhares por dia, bem dentro da cota gratuita diária (20 mil gravações). A tela do ADM lê só quando abre ou em Recarregar (até 1.000 eventos por vez).

## Aba Inconsistências

Código: `inconsistencias.js`. Lê `usuarios`, `revendas`, `propostas`, `crm` (leads) e `tasks` inteiras só quando o ADM toca em **Processar verificação** (não roda sozinha, nem ao abrir a aba) e aponta referências órfãs:

| Gravidade | O quê |
|---|---|
| Grave | Proposta, contrato ou lead sem dono, com dono que não existe mais em `usuarios` ou com `excluido: true` (não aparece para o gerente) |
| Grave | Versão `substituida` cujo `substituidaPor` não existe (some de todos os quadros). Correção: Voltar ao quadro |
| Grave | Usuário com `revenda` que não existe; gerente da revenda (`gerentes`) que não existe ou foi excluído |
| Atenção | Dono desativado (`desativado: true`) ou bloqueado (só registros em aberto); gerente desativado |
| Atenção | Proposta refeita (`substitui`) sem a original; duas versões ativas (a anterior não ficou `substituida`); `leadId` apagado; proposta sem cliente |
| Atenção | Card do TASK com `propostaId` apagado ou de versão substituída, `propostaVinc`/`leadId` apagado, responsável (`respCadastro`, `respStart`, `startVends`) sem conta ativa, dois cards para a mesma proposta, Central sem filiais |
| Atenção | Vendedor sem revenda com registros em aberto (nenhum gerente vê) |

Correções: abrir o registro, **Transferir registros** (chama `window.sgTransferirRegistros({ deUid })` da tela Usuários), atribuir dono, remover vínculo, marcar a anterior como substituída, tirar gerente da revenda. As que gravam pedem confirmação e entram no log como ação. **Ignorar** guarda o item no aparelho (`sg-inc-ignorar`). Prévia sem Firebase: `window.sgIncDemo({ usuarios, revendas, props, leads, tasks })`.
