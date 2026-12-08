# Publicação automática das regras e das funções

Ninguém precisa mais colar script no Cloud Shell. O GitHub publica sozinho, logo depois do merge no `main`:

| O que mudou no PR | Robô (aba Actions) | O que ele faz |
|---|---|---|
| `firestore.rules` | **Publicar regras do Firestore** | Mostra a diferença e publica as regras no Firebase. Se tiver erro de sintaxe, o Firebase recusa e nada muda. |
| `functions/` | **Publicar funções do servidor** | Roda os testes e, se passarem, faz `firebase deploy --only functions`. |

Os dois usam o segredo `FIREBASE_SERVICE_ACCOUNT`, o mesmo do Radar.

## Regras do Firestore

- `firestore.rules` na raiz do repositório é **a versão completa e oficial** das regras. Toda mudança de regra é feita
  nesse arquivo, no PR, junto com o código do app. Os arquivos `docs/*-firestore.rules` são só explicações por assunto.
- Proteção: se alguém mudar as regras por fora (no console do Firebase ou por um script antigo no Cloud Shell), o robô
  percebe que as regras publicadas não batem com a versão anterior do GitHub e **não publica**, para não apagar essa
  mudança. Ele mostra a diferença no log. Aí é só trazer a mudança para o `firestore.rules` num PR, ou rodar o robô à mão
  (Actions > Publicar regras do Firestore > Run workflow) marcando "forçar".
- Para voltar atrás: reverter o PR no GitHub (o robô publica a versão anterior), ou Firebase console > Firestore >
  Regras, que guarda o histórico.

## Funções do servidor: passo único

A conta do robô já publica regras, mas ainda não tem permissão para publicar funções. Isso se faz **uma vez só**:

1. Abra https://console.cloud.google.com/iam-admin/iam?project=propostas-argo
2. Clique no ícone `>_` (Ativar o Cloud Shell), no alto à direita.
3. Cole o bloco abaixo e aperte Enter:

```bash
SA=firebase-adminsdk-fbsvc@propostas-argo.iam.gserviceaccount.com
for R in cloudfunctions.admin iam.serviceAccountUser run.admin artifactregistry.admin secretmanager.admin firebaseextensions.viewer cloudbuild.builds.editor serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding propostas-argo --member="serviceAccount:$SA" --role="roles/$R" --condition=None -q >/dev/null && echo "ok $R"
done
```

Quando aparecerem as linhas `ok`, acabou. A partir daí as funções também saem sozinhas.

Sem esse passo, o robô de funções avisa "falta o passo único" e não publica nada (nada quebra).
