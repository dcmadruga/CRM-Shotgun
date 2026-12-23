# E-mails de aviso (base liberada)

O sino funciona sem configurar nada. Para os e-mails saírem, o ADM faz isto uma vez:

1. Escolha a conta que vai enviar (Gmail ou Google Workspace) e ligue nela a verificação em duas etapas.
2. Em https://myaccount.google.com/apppasswords, crie uma senha de app com o nome "Shotgun". São 16 letras.
3. No app: Administração › Manutenção do app › E-mails. Informe o e-mail e a senha de app e toque em **Enviar teste e salvar**.

O servidor envia um teste para o e-mail de quem está salvando e só guarda se ele sair. A senha fica cifrada (AES-256-GCM, chave mestra
`NFSE_CHAVE_MESTRA`) em `nfseCofre/_email`, que nenhum usuário lê. **Desligar os e-mails** apaga a senha guardada.

Outro provedor: "Não é Gmail? Mude o servidor", com o SMTP dele na porta 465 (SSL) ou 587 (STARTTLS).

O Gmail limita a quantidade de envios por dia; os avisos de base ficam muito abaixo disso.
