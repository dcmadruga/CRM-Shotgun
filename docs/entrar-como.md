# Entrar como outro usuário (ADM)

Para o ADM testar o app como um vendedor, gerente ou TASK vê, sem saber a senha da pessoa.

## Como funciona

1. Administração › Usuários › **Entrar como este usuário** › **Confirmar**.
2. O app chama a função `entrarComo`. Ela confere no servidor que quem pediu é ADM ativo, que não está já "vendo como" outra pessoa
   e que o alvo existe, está liberado e não é ADM. Se estiver tudo certo, gera um token de login do alvo com as marcas
   `comoAdm` (uid do ADM), `comoAdmNome` e `comoEm` (quando), e grava "Entrou como ..." no Log do sistema.
3. O app entra com esse token e recarrega. Daí em diante a sessão é a da pessoa: as regras do Firestore tratam como ela,
   e **o que for criado ou alterado fica no nome dela** (dono da proposta, autor no log, etc.).
4. A faixa roxa mostra quem está sendo visto e tem **Voltar para o ADM**. A função `voltarAdm` só aceita sessões com a marca
   `comoAdm`, até 12 horas depois de entrar, e só se o ADM continua ADM ativo. Ela devolve o login do próprio ADM, sem senha.
   Depois de 12 horas, a volta é recusada: é só Sair e entrar com e-mail e senha.

O login vale para o navegador inteiro: outras abas do Shotgun abertas também passam a ver como a pessoa (e recarregam sozinhas).

## Segurança

- Só o servidor gera o token. Não existe caminho pelo app para um não-ADM chamar a função com sucesso.
- Não é possível entrar como outro ADM nem encadear (entrar como alguém estando "vendo como").
- Entrada e volta ficam no Log do sistema (tipo Sessão) no nome do ADM; os eventos da sessão saem como "Nome (ADM Fulano)".

## Se aparecer "falta permissão para assinar tokens"

As funções rodam com a conta `firebase-adminsdk-fbsvc@propostas-argo.iam.gserviceaccount.com`, que o Firebase cria com a
permissão "Criador de token da conta de serviço". Se o projeto não tiver essa permissão ou a API IAM Credentials estiver desligada,
abra o Cloud Shell em https://console.cloud.google.com/iam-admin/iam?project=propostas-argo e cole:

```bash
SA=firebase-adminsdk-fbsvc@propostas-argo.iam.gserviceaccount.com
gcloud services enable iamcredentials.googleapis.com --project propostas-argo
gcloud iam service-accounts add-iam-policy-binding $SA --member="serviceAccount:$SA" --role=roles/iam.serviceAccountTokenCreator --project propostas-argo -q
```
