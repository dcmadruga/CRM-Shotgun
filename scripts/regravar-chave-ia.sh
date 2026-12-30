# Shotgun: troca a chave da IA (ANTHROPIC_API_KEY). Testa a chave nova, grava, publica a função despesaLer (a única que usa a chave) e confere.
# Cole tudo no Cloud Shell (projeto propostas-argo). Quando pedir, cole a chave copiada do Console e tecle Enter (ela não aparece na tela).
(
P=propostas-argo; D=~/despesas-funcao
parar(){ echo; echo "PAROU: $1"; echo "Nao apague as chaves antigas ainda. Mande o print desta tela (a chave nao aparece nela)."; exit 1; }
gcloud config set project $P -q >/dev/null 2>&1
read -rs -p "Cole a chave da IA e tecle Enter: " K; echo
K=$(printf '%s' "$K" | tr -d '[:space:]')
[ -n "$K" ] || parar "nenhuma chave foi colada. Nada foi gravado."
echo "Comeco da chave: ${K:0:11}...   fim: ...${K: -4}   tamanho: ${#K} caracteres"
R=$(curl -s https://api.anthropic.com/v1/messages -H "x-api-key: $K" -H "anthropic-version: 2026-10-21" -H "content-type: application/json" \
  -d '{"model":"claude-opus-5-5","max_tokens":20,"messages":[{"role":"user","content":"Responda so: ok"}]}')
if ! printf '%s' "$R" | grep -q '"type": *"message"'; then
  printf '%s\n' "$R" | head -c 400; echo
  parar "a IA recusou esta chave. Nada foi gravado. Confira se copiou a chave inteira no Console e rode de novo."
fi
echo "Chave aceita pela IA. Gravando e publicando (leva alguns minutos)..."
T=$(mktemp); printf '%s' "$K" > "$T"; unset K
firebase functions:secrets:set ANTHROPIC_API_KEY --data-file "$T" --project $P --force; S=$?
rm -f "$T"
[ $S -eq 0 ] || parar "nao consegui gravar a chave no Firebase."
rm -rf "$D"
git clone -q --depth 1 https://github.com/dcmadruga/CRM-Shotgun.git "$D" && cd "$D" && (cd functions && npm ci --silent) || parar "a chave foi gravada, mas nao consegui baixar o codigo da funcao."
firebase deploy --only functions:despesaLer --project $P || parar "a chave foi gravada, mas a publicacao da funcao falhou."
N=$(gcloud secrets versions list ANTHROPIC_API_KEY --project $P --filter=state=enabled --sort-by=~createTime --limit=1 --format='value(name.basename())')
U=$(gcloud functions describe despesaLer --gen2 --region us-central1 --project $P --format='value(serviceConfig.secretEnvironmentVariables[0].version)')
echo; echo "Versao da chave gravada: $N   versao em uso na funcao: $U"
[ -n "$N" ] && [ "$N" = "$U" ] || parar "nao consegui confirmar que a funcao usa a chave nova."
echo "PRONTO. Feche e abra o app e fotografe um cupom em Despesas. So apague as chaves antigas depois que ele ler."
)
