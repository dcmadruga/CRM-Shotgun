// Novidades do Shotgun: o que mudou em cada versão, em linguagem de usuário.
// A janela "Novidades" abre sozinha uma vez quando o app atualiza (uma vez por versão, por usuário, em cada aparelho)
// e pode ser revista a qualquer momento tocando em "Versão A.M.R" no cabeçalho.
//
// NUMERAÇÃO (desde nov/2026): A.M.R, por exemplo 1.11.302
//   A = ano do app (1 = 2026, 2 = 2027, ...), M = mês (1 a 12), R = número da release dentro do mês.
//   R continua subindo dentro do mês e volta a 1 na primeira release de um mês novo (ex.: 1.11.310 → 1.12.1).
//   As entradas antigas (até 301) ficam com número simples: o app sabe que elas vêm antes de qualquer A.M.R.
//
// COMO ACRESCENTAR UMA VERSÃO (em todo PR que sobe a versão do sw.js):
//   1. Suba a versão em sw.js (const VERSAO = 'shotgun-A.M.R'). Não mexa no "shotgun-v302" do comentário da 1ª linha.
//   2. Coloque uma entrada NO TOPO da lista abaixo com a mesma versão, entre aspas:
//        { v: 'A.M.R', data: 'AAAA-MM-DD', titulo: 'Frase curta', itens: ['O que a pessoa vê de diferente.', '...'] },
//      Escreva para quem usa o app: o que mudou na tela e onde encontrar. Sem nomes de código ou de arquivo.
//   3. Mudança só interna (sem nada visível para o usuário)? Pode pular a entrada: a janela não abre para essa versão.
//   Se dois PRs disputarem a mesma versão, quem fizer o merge depois troca para a próxima livre aqui e no sw.js.
window.SHOTGUN_NOVIDADES = [
  { v: '1.12.96', data: '2026-12-04', titulo: 'Radar: CNPJs novos de posto e postos recém-autorizados na ANP', itens: ['O Radar de Novos Postos ganhou duas fontes em todos os Estados: CNPJs novos de posto de combustível (Receita Federal, atividade 4731-8/00, abertos no último ano e ainda sem autorização da ANP = posto em implantação, com telefone e e-mail quando a Receita tem) e postos recém-autorizados pela ANP (confirmação de que o posto vai abrir).', 'Novos indicadores no topo: CNPJs novos sem ANP e Autorizados ANP em 30 dias. A base da Receita é atualizada uma vez por mês.'] },
  { v: '1.12.95', data: '2026-12-04', titulo: 'Quadro do termo PIX no lugar certo', itens: ['No Pré TASK, o quadro do termo do Pix TEF Fixo agora aparece logo abaixo dos campos do TEF Fixo, em linha inteira, e o PIX Integrado GPOS fica separado, embaixo, com o seu próprio quadro.'] },
  { v: '1.12.94', data: '2026-12-04', titulo: 'Termo PIX: link novo na mesma aba', itens: ['Abrir o link de outro termo na mesma aba do navegador agora recarrega a página, para nunca assinar o termo que estava aberto antes.'] },
  { v: '1.12.93', data: '2026-12-04', titulo: 'Termo de adesão PIX também no GPOS', itens: ['No Pré TASK (TEF / PIX), com Sim no PIX Integrado GPOS aparece o Termo de Responsabilidade e Adesão do PDV móvel, com o mesmo envio pelo WhatsApp, Copiar link, status e PDF assinado. O GPOS não pede Client ID nem Client Secret.'] },
  { v: '1.12.92', data: '2026-12-04', titulo: 'Status do termo PIX sempre atualizado', itens: ['O Pré TASK passa a buscar o status do termo de adesão PIX direto no servidor, para mostrar "Assinado" assim que o cliente assina.'] },
  { v: '1.12.91', data: '2026-12-04', titulo: 'Termo de adesão PIX TEF pelo WhatsApp', itens: ['No Pré TASK (TEF / PIX), com Sim no Pix TEF Fixo (Software Express), aparece o Termo de Responsabilidade e Adesão: botão Enviar termo pelo WhatsApp (para o Contato Cliente: TEF / PIX) e Copiar link.', 'O cliente abre o link, lê o termo já com os dados da empresa, informa nome e CPF do responsável e assina. O status muda para Assinado e o PDF assinado fica disponível no Pré TASK.', 'No cadastro direto no TASK, os dados da empresa vêm do Pré-Contrato: sem eles, o app pede o contrato social do cliente. O termo não trava o envio ao TASK.', 'Tipo de chave PIX = CNPJ já sugere o CNPJ do estabelecimento na Chave PIX.'] },
  { v: '1.12.90', data: '2026-12-04', titulo: 'Pré TASK sempre com os Parâmetros publicados', itens: ['Se a internet falhava na hora de abrir, o Pré TASK caía no formulário padrão antigo (Contato e agenda, O que foi vendido, Operação do cliente). Agora ele tenta de novo e, se não conseguir, mostra o erro com Tentar de novo, sem abrir o formulário errado.'] },
  { v: '1.12.89', data: '2026-12-04', titulo: 'Campos do Pix TEF Fixo conforme o integrador', itens: ['No Pré TASK (TEF / PIX), Client ID e Client Secret agora só aparecem, e são obrigatórios, quando o Integrador PIX (Software Express) escolhido pede. Caixa, Cresol, Itaú Unibanco S.A, PicPay e Stone pedem só a Chave PIX; os demais pedem Client ID, Client Secret e Chave PIX.'] },
  { v: '1.12.88', data: '2026-12-04', titulo: 'Integrador PIX (Software Express) com lista nova', itens: ['No Pré TASK (TEF / PIX), o campo Integrador Pix do Pix TEF Fixo agora se chama Integrador PIX (Software Express), com a lista nova: AILOS, Banco do Brasil S.A, Banco Santander (Brasil) S.A, Banco Senff S.A, Banco Sicoob S.A, Banco Triângulo S.A, Banrisul, Bradesco S.A, Caixa, Cielo, Cresol, Efi, Itaú Unibanco S.A, Mercado Pago, Numbrs, PagHiper, Pagseguro/Pagbank, PicPay, PSP Fiserv, Quero-Quero Pag, Realize CFI, Safra, Sicredi, Stone e Unicred do Brasil.', 'O que já estava escolhido aparece na opção nova (ex.: Itaú → Itaú Unibanco S.A). Verdecard saiu da lista: quem tinha escolhido precisa escolher de novo.'] },
  { v: '1.12.87', data: '2026-12-03', titulo: 'Correção na página de assinaturas', itens: ['A assinatura escrita da página de assinaturas do contrato aceito voltou a aparecer certinha (sem faixa preta e sem sumir).'] },
  { v: '1.12.85', data: '2026-12-03', titulo: 'PDF do contrato aceito leve de verdade', itens: ['O peso vinha das imagens das assinaturas (sem compressão). Agora entram em JPEG, e o logo do topo comprimido.'] },
  { v: '1.12.84', data: '2026-12-03', titulo: 'PDF do contrato mais leve', itens: ['O PDF do contrato aceito, que passava de 2 MB, fica bem menor: as assinaturas e o logo entram comprimidos.'] },
  { v: '1.12.83', data: '2026-12-03', titulo: 'Contrato aceito mais enxuto e leve', itens: ['O quadro curto "Aceite eletrônico" saiu do fim do contrato quando ele já traz o certificado completo (era repetido e ocupava uma página sozinho).', 'A selfie entra menor e quadrada no PDF.'] },
  { v: '1.12.82', data: '2026-12-03', titulo: 'Contrato aceito com assinaturas, certificado e QR de verificação', itens: ['O PDF do contrato aceito ganhou, no fim, a página de assinaturas (Argo Sistemas e cliente lado a lado, com data e hora), o certificado de aceite eletrônico (representante com selfie, e-mail e telefone, documento, contrato social, IP, local, aparelho) e a declaração com os valores, a MP 2.200-2 e a LGPD.', 'Novo QR Code de verificação: abre uma página pública que confirma o aceite (quem aceitou, quando e o hash), sem mostrar o link da proposta. O certificado que o cliente baixa também traz o número e o QR.'] },
  { v: '1.12.81', data: '2026-12-03', titulo: 'Contrato: o cliente escolhe aceite completo ou simples', itens: ['Ao abrir o link do contrato, o cliente vê as duas formas de aceite e escolhe: Aceite completo (dados, documento, selfie e assinatura, com certificado) ou Aceite simples (só nome e confirmação). Dá para trocar de forma depois.'] },
  { v: '1.12.80', data: '2026-12-03', titulo: 'Usuários: senha temporária definida pelo ADM', itens: ['Em Usuários, o botão Nova senha passou a se chamar Enviar link de nova senha (manda o e-mail para a pessoa criar a própria senha).', 'Novo botão Definir senha temporária: o ADM escolhe (ou gera) uma senha e passa para a pessoa. Ela vale em até uns 10 minutos, e no próximo acesso a pessoa cria a própria senha.'] },
  { v: '1.12.79', data: '2026-12-03', titulo: 'WhatsApp: assinatura Argo Sistemas', itens: ['As mensagens de WhatsApp (envio da proposta, dados para o contrato, contrato, pendências, agradecimento, demonstração na Agenda, aprovação e aceite do cliente) passam a dizer Argo Sistemas em vez de Argo.'] },
  { v: '1.12.78', data: '2026-12-03', titulo: 'ADM: mudar o vendedor da proposta', itens: ['No quadro de Propostas, o ADM clica com o botão direito numa proposta e escolhe Mudar vendedor. A proposta passa para o novo vendedor, e o lead do CRM vinculado a ela também (com uma anotação no lead).'] },
  { v: '1.12.77', data: '2026-12-03', titulo: 'Riscado do isento só nas licenças', itens: ['O preço riscado ao marcar Isento vale só para as licenças.'] },
  { v: '1.12.76', data: '2026-12-03', titulo: 'Item isento já aparece riscado', itens: ['Ao marcar Isento numa licença, o preço fica riscado na hora, e o subtotal mostra o valor riscado com "Isento (não soma)".'] },
  { v: '1.12.75', data: '2026-12-03', titulo: 'Ordenar os itens da proposta', itens: ['Cada licença e cada mensalidade da proposta tem setas para subir e descer. A ordem da tela é a mesma do PDF, da página de aprovação e do contrato.', 'Os catálogos dos Parâmetros também têm as setas.'] },
  { v: '1.12.74', data: '2026-12-02', titulo: 'Logo da revenda nas páginas do cliente', itens: ['A página de aprovação da proposta, a do contrato e a das informações complementares mostram o logo da revenda ao lado do logo da Argo, como no PDF.', 'Vale para as propostas salvas a partir de agora. Uma proposta já salva passa a mostrar o logo quando for atualizada.'] },
  { v: '1.12.73', data: '2026-12-02', titulo: 'Atualizar proposta de outro vendedor: aviso claro', itens: ['Ao atualizar (refazer) uma proposta de outro vendedor, a nova versão ficaria no nome dele, e só ele ou um ADM pode gravar. Agora o app avisa isso em vez de mostrar "permission-denied", e o botão Atualizar / Refazer só aparece para o dono da proposta e o ADM.'] },
  { v: '1.12.72', data: '2026-12-02', titulo: 'Desconto: digite o novo valor', itens: ['Na Licença Sistema Argo e na mensalidade do Sistema de Gestão Argo, o campo agora é Novo valor (R$): digite o preço que vai cobrar e o sistema calcula o desconto (em reais e em %) no subtotal.', 'O novo valor é por unidade: se mudar a quantidade, o desconto acompanha.'] },
  { v: '1.12.71', data: '2026-12-02', titulo: 'Contrato com o valor final, sem mostrar o desconto', itens: ['O desconto concedido aparece na proposta (PDF e página de aprovação). No contrato, o item vai só com o valor final, já com o desconto aplicado.'] },
  { v: '1.12.70', data: '2026-12-02', titulo: 'Desconto na mensalidade do Sistema de Gestão Argo', itens: ['Nas mensalidades, só a do Sistema de Gestão Argo tem o campo Desconto R$ (desconto por mês). As outras mensalidades continuam sem desconto.', 'Dá para usar junto com a isenção por dias: depois do período isento, cobra o valor com desconto.'] },
  { v: '1.12.69', data: '2026-12-02', titulo: 'Desconto só em R$ e só na Licença Sistema Argo', itens: ['O desconto nas licenças agora é só em reais (saiu a opção em %).', 'Só a Licença Sistema Argo (Posto, Loja…) tem o campo de desconto. As outras licenças não têm.'] },
  { v: '1.12.68', data: '2026-12-02', titulo: 'Proposta: valores travados para o vendedor depois de criada', itens: ['Quem é só vendedor não altera os valores de um orçamento depois de salvo ou enviado: quantidade, preço, desconto, isenção, nem acrescenta ou tira itens. Esses campos ficam travados.', 'Só o ADM e o gerente da revenda alteram os valores de um orçamento já criado. O vendedor continua montando livremente a proposta nova, até salvar.'] },
  { v: '1.12.67', data: '2026-12-02', titulo: 'Proposta: desconto nas licenças e isenção das mensalidades por prazo', itens: ['Nas licenças, ao lado de Isento, há o campo Desconto, em % ou em R$. O subtotal mostra o valor cheio e o valor com desconto, e o PDF, a página de aprovação e o contrato mostram o desconto.', 'Nas mensalidades não há mais isenção total nem desconto: a isenção é por prazo, escolhido numa lista (30, 60 ou 90 dias, por exemplo), a contar da emissão do primeiro cupom ou nota pelo sistema.', 'Em Parâmetros, o ADM define os prazos de isenção das mensalidades e o desconto máximo que o vendedor pode dar nas licenças (o ADM não tem limite).'] },
  { v: '1.12.66', data: '2026-12-02', titulo: 'TASK: ID do TeamViewer lido da foto', itens: ['Nos processos de TeamViewer (e AnyDesk), ao anexar a foto ou colar o print, o app lê a imagem e preenche o campo ID TeamViewer. Confira e, se precisar, corrija e toque em Salvar ID.', 'O ID fica guardado no processo, com o botão Copiar. A senha não é guardada (ela costuma mudar).', 'A leitura é feita no próprio navegador: a imagem não vai para nenhum serviço de fora.'] },
  { v: '1.12.65', data: '2026-12-02', titulo: 'TASK: lixeira na foto do processo', itens: ['A foto anexada no processo tem uma lixeira no canto da miniatura. Toque duas vezes para excluir (no primeiro toque a lixeira fica vermelha).', 'Se o processo exige foto e já estava finalizado, ao excluir a foto ele volta para Iniciado (não pode ficar finalizado sem a foto).'] },
  { v: '1.12.64', data: '2026-12-02', titulo: 'TASK: excluir a foto do processo', itens: ['Nos processos com foto anexada, além de Trocar foto há o botão Excluir foto (toque duas vezes para confirmar). A exclusão fica anotada no diário do módulo.', 'Processo já finalizado que exige foto não deixa excluir, só trocar a foto.'] },
  { v: '1.12.63', data: '2026-12-02', titulo: 'Ditado por voz nos campos de texto', itens: ['Os campos de texto grandes (observações, descrições, ressalvas, pendências, diário etc.) têm o botão Ditar logo abaixo: toque, fale e o texto entra no campo. Toque de novo para parar.', 'Usa o reconhecimento de voz do navegador, em português: funciona no Chrome e no Edge do computador, no Chrome do Android e no Safari do iPhone. Na primeira vez o navegador pede para usar o microfone.'] },
  { v: '1.12.61', data: '2026-12-02', titulo: 'Pré TASK: só quem pode salvar vê o Salvar', itens: ['O Pré TASK de uma proposta só pode ser gravado pelo ADM e pelo vendedor da proposta (até o lançamento no TASK). Para as outras pessoas, inclusive a equipe do TASK, ele abre só para leitura, sem os botões de salvar, em vez de mostrar "Não foi possível salvar (permission-denied)".', 'No cadastro direto no TASK (sem proposta) continua a regra de antes: ADM e equipe do TASK, respeitando o setor.'] },
  { v: '1.12.59', data: '2026-12-02', titulo: 'TASK: pergunta obrigatória ao finalizar um processo', itens: ['Em Parâmetros Módulos TASK, cada processo pode ter uma pergunta Sim / Não (botão + Pergunta ao lado de Foto ao finalizar). Dá para pedir uma descrição só com Sim, só com Não, sempre ou nunca, com o texto do campo que você escolher.', 'No TASK, ao tocar em Finalizado (ou Finalizado com ressalvas), a pergunta aparece antes de concluir. O processo só finaliza depois da resposta (e da descrição, quando pedida).', 'A resposta aparece na linha do processo e fica no diário do módulo. Se o processo exige foto, a foto vem primeiro.'] },
  { v: '1.12.58', data: '2026-12-02', titulo: 'TASK: Pré Start, Start e Pós Start depois da liberação da base', itens: ['Os módulos Pré Start, Start e Pós Start só ficam liberados depois que a Implantação finaliza o processo Liberar a base. Antes disso aparecem como Aguardando liberação.', 'Liberados, eles podem ser trabalhados pela equipe do TASK (respeitando o setor) e pelo vendedor.', 'O ADM continua podendo liberar na mão.'] },
  { v: '1.12.57', data: '2026-12-02', titulo: 'Pré TASK lançado: cada setor altera o seu bloco', itens: ['Depois que o Pré TASK é enviado ao TASK, quem é do perfil TASK e tem setor (Usuários → Setor no TASK) só altera os blocos do seu setor: por exemplo, o setor TEF / PIX altera o bloco TEF / PIX e vê os outros só para consulta.', 'Status, Implantação e os passos anteriores ficam com o setor Implantação. Quem não tem setor e o ADM continuam alterando tudo.'] },
  { v: '1.12.56', data: '2026-12-02', titulo: 'TASK: colar print nos processos que exigem foto', itens: ['Nos processos dos módulos que exigem foto, há o botão Colar print, que usa a imagem copiada (print de tela ou imagem copiada de outro lugar).', 'Quando o app pede a foto para finalizar, também dá para colar direto com Ctrl+V.'] },
  { v: '1.12.55', data: '2026-12-02', titulo: 'Setores do TASK no menu', itens: ['No rodapé do menu, abaixo do nome e do e-mail, aparecem os setores do TASK da pessoa (definidos em Usuários → Setor no TASK). O ADM não vê.'] },
  { v: '1.12.54', data: '2026-12-02', titulo: 'Olho para ver a senha no primeiro acesso', itens: ['Na tela Crie a sua senha (primeiro acesso), os campos Nova senha e Repita a nova senha têm o olho para mostrar ou esconder o que foi digitado.'] },
  { v: '1.12.53', data: '2026-12-02', titulo: 'Pré TASK lançado: TASK + Vendedor só visualiza', itens: ['Depois que o Pré TASK é enviado ao TASK, quem tem os perfis TASK e Vendedor ao mesmo tempo abre os dados (botão DADOS) só para visualizar, como o vendedor.', 'Continuam podendo alterar: o ADM e quem tem só o perfil TASK.'] },
  { v: '1.12.52', data: '2026-12-02', titulo: 'Sugestão de contatos nos campos de Responsável', itens: ['No Pré TASK, os campos de responsável sem a palavra "nome" (como Responsável no posto do Baratão e o responsável por promoções e vínculo de produtos das bandeiras) também mostram os contatos já informados. Tocar num contato preenche o nome e o telefone.'] },
  { v: '1.12.51', data: '2026-12-02', titulo: 'Pré TASK: o vendedor confirma o Regime Tributário', itens: ['Na Implantação do Pré TASK, o Regime Tributário do Estabelecimento tem o botão Confirmar regime. Mesmo quando vem preenchido (cartão de contribuinte, Receita Federal ou Pré-Contrato), o vendedor precisa confirmar.', 'Se o regime estiver errado, é só trocar na lista: escolher outro já conta como confirmado.', 'Sem a confirmação, o Pré TASK não é enviado ao TASK e a Implantação fica como incompleta.'] },
  { v: '1.12.50', data: '2026-12-02', titulo: 'A proposta passa sozinha para o próximo passo', itens: ['No bloco Propostas, quando um passo é concluído com a proposta aberta nele (por exemplo, os dados do Pré-Contrato chegam depois de Preencher pelo vendedor), a tela passa sozinha para o próximo passo, como o Contrato, com o aviso do que foi concluído.', 'Se você abriu um passo anterior para consultar, a tela fica onde está.'] },
  { v: '1.12.49', data: '2026-12-02', titulo: 'Copiar o link leva para a proposta', itens: ['Na proposta, em Envio para aprovação, ao tocar em Copiar ao lado do link, o app copia o link e já leva para o bloco Propostas do CRM, com a proposta aberta no Passo 1 · Proposta.'] },
  { v: '1.12.48', data: '2026-12-02', titulo: 'Abrir em Propostas vai direto ao passo em aberto', itens: ['No CRM, o botão Abrir em Propostas (e Ver proposta, no lead e no cliente) abre a proposta no quadro de Propostas já no passo que está em aberto, em vez de só filtrar a busca pelo número.'] },
  { v: '1.12.47', data: '2026-12-02', titulo: 'PIX Integrado GPOS com a lista de adquirentes GPOS', itens: ['No Pré TASK (TEF / PIX), o Integrador Pix do PIX Integrado GPOS agora mostra a lista de adquirentes GPOS: Cielo, Rede, Getnet, Stone, Caixa, PagBank, Sicredi, Sipag e Vero, com Outros e Qual?.', 'O Integrador Pix do Pix TEF Fixo continua com a lista de integradores aceitos. O que já foi escolhido no GPOS aparece na opção certa (por exemplo, Sicoob vira Sipag) ou em Outros.'] },
  { v: '1.12.46', data: '2026-12-02', titulo: 'Pix TEF Fixo: Client ID e Client Secret', itens: ['No Pré TASK (TEF / PIX), com Pix TEF Fixo (software Express) em Sim, aparecem os campos Client ID e Client Secret, logo depois da Chave PIX.'] },
  { v: '1.12.45', data: '2026-12-02', titulo: 'Bloco PIX reorganizado', itens: ['No Pré TASK (TEF / PIX), o bloco PIX mostra cada pergunta numa linha com os seus campos: Pix TEF Fixo, Integrador Pix, Tipo de chave e Chave PIX numa linha, e PIX Integrado GPOS com os dele na linha de baixo.', 'Nos outros blocos, cada pergunta Sim / Não que abre campos próprios (como PDV Móvel e Cartões Frota) começa numa linha nova.'] },
  { v: '1.12.44', data: '2026-12-02', titulo: 'TriShop: credenciais passam pelo posto', itens: ['No Pré TASK (Integração), com bandeira Rodoil e Integra TriShop em Sim, a pergunta agora é "Posto já recebeu a solicitação e as credenciais da TriShop?", porque a TriShop envia ao posto e o posto repassa à Argo.', 'Há também o campo Credenciais da TriShop, para colar o que o posto recebeu.'] },
  { v: '1.12.43', data: '2026-12-02', titulo: 'Petronas: regra de ativação no Pré TASK', itens: ['No Pré TASK (Integração), com bandeira Petronas, há um aviso: a ativação depende do parceiro, que envia as credenciais, e no PDV a integração fica em Voucher.', 'Com Integra Petronas em Sim, aparece "Petronas já enviou as credenciais?". Com Não, aparece o aviso para o posto pedir à Petronas que envie.', 'A resposta já dada em Integra Petronas continua.'] },
  { v: '1.12.42', data: '2026-12-02', titulo: 'Baratão: dados de ativação no Pré TASK', itens: ['No Pré TASK (APP de terceiros), ao escolher o Baratão aparece o aviso do que a ativação precisa.', 'Também pede o responsável no posto (para informar os custos de ativação), o telefone dele e o acesso à base do cliente (para vincular a pista e ativar as formas de pagamento). Os três são obrigatórios.'] },
  { v: '1.12.41', data: '2026-12-02', titulo: 'App 99: regra do 99Abastece no Pré TASK', itens: ['No Pré TASK (APP de terceiros), ao escolher o App 99 aparece o aviso do 99Abastece: é a 99 que escolhe os postos e envia a solicitação de ativação, mesmo que o posto tenha interesse.', 'Aparece também "A 99 já solicitou a ativação para este posto?". Com Não, o aviso lembra de não prometer a integração ao cliente.'] },
  { v: '1.12.40', data: '2026-12-02', titulo: 'Charrua: regra de ativação no Pré TASK', itens: ['No Pré TASK (Integração), com bandeira Charrua, há um aviso: a ativação depende do parceiro, que envia as credenciais, e no PDV a integração fica em Voucher.', 'Com Integra Charrua em Sim, aparece "Charrua já enviou as credenciais?". Com Não, aparece o aviso para o posto pedir à Charrua que envie.', 'A resposta já dada em Integra Charrua continua.'] },
  { v: '1.12.39', data: '2026-12-02', titulo: 'Rodoil: regra do TriShop no Pré TASK', itens: ['No Pré TASK (Integração), com bandeira Rodoil, o TriShop tem um aviso: a solicitação e as credenciais vêm da própria TriShop.', 'Com Integra TriShop em Sim, aparece "TriShop já enviou a solicitação e as credenciais?". Com Não, aparece o aviso para o posto pedir à TriShop que envie.', 'As respostas já dadas em Integra TriShop e Integra RodoilPró continuam.'] },
  { v: '1.12.38', data: '2026-12-02', titulo: 'Ipiranga organizada por etapas e avisos que aparecem com Não', itens: ['No Pré TASK (Integração), as perguntas da Ipiranga estão separadas em Pré-requisitos, Integrações e Formas de pagamento (PRO FROTAS e KMV).', 'Se o CNPJ não tem cadastro na Ipiranga, aceite PPI ou aceite Conecta (resposta Não), aparece o aviso de que as integrações não são ativadas e o que orientar ao posto.', 'Com AMPM ou JETOIL em Sim, o responsável por promoções e vínculo de produtos e o telefone dele passam a ser obrigatórios (são usados para agendar o treinamento).', 'Com INDICAR em Sim, aparece o aviso de que ele só funciona com o Jetoil ativo na Argo.', 'Shell: o aviso do CsOnline agora só aparece quando o posto ainda não solicitou o aceite.', 'Nos Parâmetros Pré TASK, em Perguntas por bandeira, o administrador pode usar o tipo Subtítulo e escolher "Só com Não em…" em Quando mostrar.'] },
  { v: '1.12.37', data: '2026-12-02', titulo: 'Petrobras: regras do BrMania, Premmia e Lubrax+ no Pré TASK', itens: ['No Pré TASK (Integração), com bandeira Petrobras, cada integração tem um aviso com a regra de ativação.', 'BrMania com Sim: pede o responsável por promoções e vínculo de produtos e o telefone, e confirma que ele sabe que produto sem vínculo trava no PDV.', 'Premmia com Sim: pede o SAP da pista (código de contrato com a Petrobras) e lembra que a virada para o Premmia só acontece com o posto já abastecendo.', 'Lubrax+ com Sim: confirma que o cliente sabe que a importação no portal Lubrax é manual, por arquivo .txt.', 'As respostas já dadas em Integra BrMania, Premmia e Lubrax+ continuam.'] },
  { v: '1.12.36', data: '2026-12-02', titulo: 'Shell: regras do ShellBox e do Shell Select / Café no Pré TASK', itens: ['No Pré TASK (Integração), com bandeira Shell, cada integração tem um aviso com a regra de ativação.', 'ShellBox com Sim: pergunta se o posto já solicitou o aceite do PDV Argo no portal CsOnline (só o posto acessa e solicita).', 'Shell Select/Café com Sim: pede o responsável por promoções e vínculo de produtos, o telefone dele e o IBM da loja, e pergunta se é rede nova na Shell. Rede nova mostra o aviso de que o prazo da carga de produtos é maior que os 3 dias de costume.', 'As respostas já dadas em Integra ShellBox e Integra Shell Select/Café continuam.'] },
  { v: '1.12.35', data: '2026-12-02', titulo: 'PIX Integrado GPOS', itens: ['No Pré TASK (TEF / PIX), o bloco PIX ganhou a pergunta PIX Integrado GPOS (Sim / Não), logo depois do Pix TEF Fixo (software Express).', 'Com Sim, aparecem Integrador Pix (com a mesma lista de integradores aceitos), Tipo de chave PIX e Chave PIX, separados dos do Pix TEF Fixo. Com Não, o bloco fica completo sem eles.'] },
  { v: '1.12.34', data: '2026-12-02', titulo: 'Pix TEF Fixo e lista de integradores Pix', itens: ['No Pré TASK (TEF / PIX), a pergunta "PIX integrado ao PDV" agora se chama Pix TEF Fixo (software Express).', 'Com Sim, o campo Integrador Pix (antes Banco ou adquirente do PIX) é uma lista com os integradores aceitos: Banco do Brasil, Bradesco, GerenciaNet (Efí Bank), Itaú, Mercado Pago, Santander, Senff, Sicoob, Sicredi e Verdecard.', 'O que já tinha sido digitado aparece na opção certa da lista (por exemplo, "Efí" vira GerenciaNet (Efí Bank) e "BB" vira Banco do Brasil).', 'O administrador pode mudar a lista nos Parâmetros Pré TASK.'] },
  { v: '1.12.33', data: '2026-12-02', titulo: 'Cartões Frota: lista de adquirentes', itens: ['No Pré TASK (TEF / PIX), com Sim em Cartões Frota cada linha tem o campo Adquirente Cartões Frota, com a lista de adquirentes e o código de cada uma (por exemplo, TicketLog Combustível (10125) e Valecard Combustível (10283)). Para mais de uma, toque em + Adicionar. Para uma que não está na lista, escolha Outros e escreva no Qual?.', 'Onde havia Adquirente 1, 2 e 3, as escolhas já feitas viram linhas, na mesma ordem. O que foi digitado antes aparece na opção certa (por exemplo, "Ticket Log" vira TicketLog Combustível) ou em Outros.', 'O administrador pode mudar a lista nos Parâmetros Pré TASK.'] },
  { v: '1.12.32', data: '2026-12-02', titulo: 'Adquirentes: lista padrão no lugar do texto livre', itens: ['No Pré TASK, os campos Adquirente (PDV Móvel, Conciliação de Cartões e os demais que pedem a adquirente) e a Adquirente principal do módulo TEF / PIX no TASK agora são uma lista: Cielo, Rede, Getnet, Stone, Safra, BIN (Caixa), BIN (Sicredi), Sipag (do Sicoob) e Vero (Banrisul). Para outra adquirente, escolha Outros e escreva no Qual?.', 'Nas linhas do PDV Móvel, o campo agora se chama Adquirente GPOS e tem a lista própria: Cielo, Rede, Getnet, Stone, Caixa, PagBank, Sicredi, Sipag e Vero, também com Outros.', 'O que já tinha sido digitado continua: aparece na opção certa da lista (por exemplo, "cielo" vira Cielo e "Sicoob" vira Sipag) ou em Outros com o texto, e fica gravado assim no próximo salvar.', 'O administrador pode mudar as duas listas nos Parâmetros Pré TASK, no campo de cada seção.'] },
  { v: '1.12.31', data: '2026-12-02', titulo: 'Contatos sugeridos só depois do Sim', itens: ['No Pré TASK, em blocos que começam com uma pergunta Sim/Não (por exemplo, Homologação de Boleto: "Vai gerar boletos diretamente pelo sistema Argo?"), a lista "Contatos já informados" só aparece depois de marcar Sim, junto com os campos de contato.', 'Se mudar para Não, a lista some de novo. O mesmo vale no formulário de dados do cliente.'] },
  { v: '1.12.30', data: '2026-12-02', titulo: 'Módulos TASK: exportar e importar processos em Excel', itens: ['Em Parâmetros Módulos TASK, o administrador tem os botões Exportar processos e Importar processos, com planilha Excel (.xlsx), e o Baixar modelo. Cada linha é um processo: módulo, tópico, processo, responsável padrão, prazo, foto ao finalizar e ordem.', 'Antes de aplicar, o app mostra os processos novos, o que muda em cada um e as linhas com erro, que ficam de fora. Tópico que ainda não existe é criado. A importação não exclui processos.', 'A importação muda só a tela (rascunho): nada vai para a equipe até você usar Salvar parcial ou Salvar e publicar módulos, com a mesma proteção contra gravar por cima de outra publicação.'] },
  { v: '1.12.29', data: '2026-12-02', titulo: 'Proposta: depois do Enviar pelo WhatsApp, vai direto para Propostas', itens: ['Ao tocar em Enviar pelo WhatsApp no fim da proposta, o WhatsApp abre como antes e o app já leva você ao CRM, no bloco Propostas, com a proposta enviada aberta no Passo 1 · Proposta.', 'Lá estão Ver PDF, Atualizar / Refazer proposta, Reenviar pelo WhatsApp e Enviar Link da Proposta.'] },
  { v: '1.12.28', data: '2026-12-02', titulo: 'Usuários: exportar e importar planilha Excel', itens: ['Na tela Usuários, o administrador tem os botões Exportar usuários e Importar usuários, com planilha Excel (.xlsx). A exportação traz nome, e-mail, telefone, perfil, setor no TASK, revenda, gerente, Estados de atuação e situação, nunca senhas (sai a lista com os filtros aplicados).', 'Para importar, use Baixar modelo ou uma exportação: e-mail novo cria o usuário (com a senha inicial da planilha, trocada no primeiro acesso) e e-mail já cadastrado altera o cadastro. Célula vazia mantém o valor atual.', 'Antes de gravar, o app mostra quem vai ser criado, o que muda em cada cadastro e as linhas com erro, que ficam de fora.'] },
  { v: '1.12.27', data: '2026-12-02', titulo: 'TASK: vendedor só olha os Dados depois de lançado', itens: ['Depois que o Pré TASK é salvo completo e o card vai para o TASK (o botão do card vira DADOS), o vendedor ainda abre os Dados para consultar, mas não consegue mais alterar nada: os campos ficam travados e os botões de salvar somem. Vale também pela proposta.', 'ADM e equipe do TASK continuam editando normalmente.'] },
  { v: '1.12.26', data: '2026-12-01', titulo: 'Pré TASK: certificado inválido não salva e perguntas da bandeira obrigatórias', itens: ['O certificado digital é conferido também depois de salvo. Com senha errada, vencido ou de outro CNPJ, o Pré TASK não salva (nem o Salvar parcial) e diz o motivo.', 'As perguntas Sim / Não das bandeiras (ex.: Ipiranga: Integra PISTA, AMPM, JETOIL, PRO FROTAS, KMV e INDICAR) passam a ser obrigatórias. O Salvar parcial guarda o rascunho, mas a próxima seção só é liberada com todas respondidas.'] },
  { v: '1.12.25', data: '2026-12-01', titulo: 'CRC do contador sempre em maiúsculo', itens: ['O campo CRC passa a ficar todo em maiúsculo ao sair dele, mesmo que tenha sido digitado em minúsculo (ex.: mt-012345/o vira MT-012345/O). Vale no Pré TASK, nas Informações complementares do cliente e no formulário de dados, e já é gravado assim.'] },
  { v: '1.12.24', data: '2026-12-01', titulo: 'Descrições dos itens só pelo ADM', itens: ['Em Parâmetros Proposta, a descrição e o texto de detalhe dos itens de Licenças e Mensalidades só podem ser alterados pelo ADM.', 'O Gerente continua mudando preço, quantidade e as opções dos itens do catálogo da sua revenda, mas não muda descrições nem cria itens novos.'] },
  { v: '1.12.23', data: '2026-12-01', titulo: 'Tela da proposta mais limpa', itens: ['Na tela da proposta, a barra escura de baixo agora mostra só os totais (Licenças, Mensalidade e Deslocamento). Os botões "Nova proposta", "Recarregar exemplo" e "Baixar PDF" saíram dela.', 'Em Licenças e em Mensalidades, o botão "+ Item em branco" saiu. Os itens entram pela lista do catálogo, ao lado.', 'Os itens de Licenças e Mensalidades não deixam mais mudar a descrição nem o texto de detalhe embaixo dela: eles vêm sempre como estão no catálogo dos Parâmetros. Quantidade, preço e as opções do item continuam editáveis.', 'Para começar uma proposta nova, continue usando "+ Nova proposta" no topo ou no CRM.'] },
  { v: '1.12.22', data: '2026-12-01', titulo: 'Pré TASK do vendedor preenchido na ordem', itens: ['No Pré TASK aberto pela proposta, as seções da Validação (Status e datas, Implantação e as seguintes) agora são preenchidas na ordem: a próxima só abre depois que a anterior for salva com os obrigatórios preenchidos. As seções ainda fechadas aparecem com um cadeado no menu.', 'Seção já salva continua aberta para editar. Ao salvar uma seção completa, o app já leva para a próxima.', 'Para o ADM e para a equipe do TASK nada muda: todas as seções continuam abertas.'] },
  { v: '1.12.21', data: '2026-12-01', titulo: 'Tela Hoje: propostas dos seus estados', itens: ['A tela Hoje do vendedor agora também mostra o próximo passo das propostas de outros vendedores com cliente nos Estados de atuação da sua revenda, com o nome de quem fez a proposta e o botão Ver proposta.', 'Marque "Só as minhas" para ver apenas as suas propostas.'] },
  { v: '1.12.20', data: '2026-12-01', titulo: 'Campo obrigatório faltando fica bem visível', itens: ['Quando falta preencher um campo obrigatório, o campo inteiro fica num quadro vermelho claro, com o nome em vermelho e um aviso embaixo (ex.: "Escolha uma opção" ou "Falta preencher este campo").', 'No formulário de informações complementares e no de dados do contrato, que o cliente preenche, todos os campos que faltam ficam marcados de uma vez, e perto do botão Enviar aparece o quadro "Faltam N campos obrigatórios" com um botão para cada campo: tocar leva direto até ele. O quadro vai diminuindo conforme a pessoa preenche.', 'No Pré TASK, ao salvar com campos faltando, todos os obrigatórios vazios da tela ficam destacados do mesmo jeito.'] },
  { v: '1.12.19', data: '2026-12-01', titulo: 'Pré TASK: vários adquirentes no PDV Móvel e vários cartões frota', itens: ['No Pré TASK (TEF / PIX), com Sim em PDV Móvel você lança quantas adquirentes precisar, cada uma com a sua quantidade: toque em "+ Adicionar adquirente" para mais uma linha e no × para tirar uma.', 'Cartões Frota funciona do mesmo jeito: com Sim, cada linha tem Quantos e a Administradora do cartão.', 'O que já estava preenchido continua na primeira linha. A quantidade de PDV Móvel da proposta já entra na primeira linha quando ela está vazia.', 'No card do TASK, os dados mostram a lista completa, uma linha por item (ex.: 5 × Cielo, 3 × Rede).'] },
  { v: '1.12.16', data: '2026-12-01', titulo: 'Contrato e Pré TASK sem ficar parados carregando', itens: ['No Passo 3 (Contrato), "Gerar e enviar pelo WhatsApp" não fica mais minutos em "Gerando o contrato…". O endereço da empresa agora é buscado em três consultas da Receita ao mesmo tempo, e o app já começa a busca quando a proposta aparece na lista. Se nenhuma responder em 7 segundos, o contrato sai com a cidade da proposta no endereço.', 'No Passo 4, "Preencher dados" abre o Pré TASK mais rápido: as leituras que não são essenciais (lista de centrais, bandeira da ANP, dono da proposta) correm juntas e não seguram mais a tela.', 'Se a internet travar, o Contrato e o Pré TASK mostram o aviso e deixam tentar de novo, em vez de ficar parados em "Carregando…".'] },
  { v: '1.12.15', data: '2026-12-01', titulo: 'Parâmetros Módulos TASK: alterações não se perdem mais', itens: ['A tela de Parâmetros Módulos TASK às vezes abria com uma cópia antiga guardada no aparelho, ou com os módulos padrão, em vez dos módulos publicados. Publicar a partir dela apagava as alterações anteriores. Agora a tela sempre lê os módulos direto do servidor.', 'Sem conexão com o servidor, a tela não abre para edição e mostra "Tentar de novo", para não gravar por cima do que já está publicado.', 'Depois de publicar, o app confere no servidor que a publicação ficou gravada. Se os módulos forem publicados em outro aparelho, a tela se atualiza sozinha quando não houver alterações suas pendentes.'] },
  { v: '1.12.14', data: '2026-12-01', titulo: 'Parâmetros Módulos TASK: Salvar parcial e publicação mais segura', itens: ['Novo botão "Salvar parcial" no fim de cada módulo e no topo da tela. Ele guarda as alterações de todos os módulos sem publicar para a equipe. Ao voltar à tela, o rascunho continua lá até você publicar ou tocar em "Descartar rascunho".', 'Se os módulos foram publicados em outro aparelho ou outra aba depois que você abriu a tela, o app avisa antes de publicar, para não apagar aquela alteração sem querer.', 'A barra com Publicar e o aviso fica sempre visível no topo, e o aviso também aparece no fim de cada módulo. Se faltar um nome (módulo, tópico, campo ou processo), o app leva até o campo vazio.'] },
  { v: '1.12.13', data: '2026-12-01', titulo: 'TASK: Não executados contados à parte e Finalizar tópico', itens: ['Processos "Não executado" aparecem contados à parte, em laranja, como "com ressalva": no topo do módulo ("4 de 6 processos finalizados · 1 com ressalva"), em cada tópico, no menu de módulos e no card. A barra de andamento mostra esse pedaço em outra cor. O módulo continua sem chegar a 100%.', '"Finalizar tópico" agora encerra o tópico, sem finalizar processos em massa. Ele só fica disponível quando todos os processos do tópico estão Finalizados, Finalizados com ressalvas ou Não executados. Enquanto isso, o botão fica desativado e o tópico mostra quais processos faltam.', 'Depois de finalizado, o tópico mostra "Tópico finalizado" com quem finalizou e quando. Se algum processo for reaberto, o tópico volta a ficar aberto.'] },
  { v: '1.12.12', data: '2026-12-01', titulo: 'TASK: Finalizado com ressalvas e Não executado travado', itens: ['Novo status de processo: "Finalizado com ressalvas". Ao escolher, escreva a ressalva (obrigatória), que fica no processo e no diário. Conta como finalizado no contador e no andamento. Se o processo exige foto, a foto é pedida antes.', 'Processo marcado como "Não executado" não pode mais ser finalizado: os botões Finalizado e Finalizado com ressalvas ficam desativados, e o "Finalizar tópico" pula esse processo. Só o administrador pode reabrir (Não iniciado, Iniciado ou Parado).', 'A barra de status de cada processo fica embaixo do nome, para caber os seis status.', 'O botão "Restaurar padrão" das telas de parâmetros aparece só para o administrador.'] },
  { v: '1.12.11', data: '2026-12-01', titulo: 'TASK: sem o botão Finalizar todos', itens: ['O botão "Finalizar todos" saiu do cabeçalho de Processos no card do TASK. Para finalizar vários de uma vez, use o "Finalizar tópico" de cada tópico, que continua pulando os processos que exigem foto.'] },
  { v: '1.12.10', data: '2026-12-01', titulo: 'TASK: foto para finalizar e status Não executado', itens: ['Em Administração > Parâmetros Módulos TASK, cada processo tem a opção "Foto ao finalizar". Marcada, o processo só vai para Finalizado com uma foto anexada.', 'No card do TASK, ao tocar em Finalizado num processo desses, aparecem "Tirar foto e finalizar" (abre a câmera no celular) e "Enviar arquivo e finalizar". A miniatura fica no processo, com quem anexou e quando; toque nela para ver a foto inteira ou em "Trocar foto" para substituir.', '"Finalizar todos" e "Finalizar tópico" pulam os processos que exigem foto e ainda não têm, e avisam quais ficaram de fora.', 'O status "Em andamento" virou "Não executado". Ao escolher, é preciso escrever o motivo, que fica registrado no processo e no diário.', 'Processos que estavam como "Em andamento" passam a aparecer como "Iniciado". Nada foi apagado.'] },
  { v: '1.12.9', data: '2026-12-01', titulo: 'TASK: processos separados em tópicos', itens: ['Em Administração > Parâmetros Módulos TASK, cada módulo pode ter tópicos de processos (ex.: no Pré Start, "Infra Estrutura" e "Regra de Negócio"). Toque em "+ Tópico", dê o nome e escolha o tópico de cada processo na coluna Tópico, ou arraste o processo para dentro dele.', 'Os tópicos podem ser renomeados, mudados de ordem com as setas e excluídos. Ao excluir um tópico, os processos dele ficam sem tópico. Cada tópico tem também o botão "+ Processo".', 'No card do TASK, a seção Processos mostra cada tópico com o título, a barra de andamento e quantos processos já foram finalizados. O botão "Finalizar tópico" finaliza de uma vez só os processos daquele tópico; o "Finalizar todos" continua valendo para o módulo inteiro.', 'Processos sem tópico aparecem no grupo "Geral". Módulos sem tópicos continuam com a lista simples, e nenhum status já lançado nos cards muda.', 'Em Minhas tarefas, o processo mostra também o tópico ao lado do módulo.'] },
  { v: '1.12.8', data: '2026-12-01', titulo: 'Pré TASK: Data do Start volta a ser escolhida', itens: ['A Data do Start voltou a ser escolhida no calendário, mas só a partir de 7 dias corridos depois da Data da Base. Datas antes disso ficam bloqueadas.', 'Com a Data da Base preenchida e o Start vazio, o Start já vem sugerido com Base + 7 dias. Se a Base mudar e o Start ficar antes do novo mínimo, ele passa para Base + 7.'] },
  { v: '1.12.7', data: '2026-12-01', titulo: 'Botão Fechar no fim da aprovação e do aceite', itens: ['Depois que o cliente aprova a proposta, aceita o contrato, envia as informações complementares ou manda a selfie pelo celular, aparece um botão Fechar.', 'Se o navegador do cliente não deixar a página se fechar sozinha (comum quando ela abre pelo link do WhatsApp), a página mostra uma tela final avisando que o processo terminou e que ele já pode fechar a aba.'] },
  { v: '1.12.6', data: '2026-12-01', titulo: 'Proposta: Enviar pelo WhatsApp já gera o link', itens: ['Ao tocar em Enviar pelo WhatsApp, a proposta é salva, o WhatsApp abre com a mensagem e o link, e o link da proposta já aparece logo abaixo dos botões, pronto para copiar. É o mesmo link do Enviar Link da Proposta.', 'O Enviar Link da Proposta não exige mais o WhatsApp do contato: salva a proposta e copia o link para você mandar por e-mail ou onde preferir. O Enviar pelo WhatsApp continua pedindo o número.'] },
  { v: '1.12.5', data: '2026-12-01', titulo: 'App instalado no computador abre em tela cheia', itens: ['No computador, o app do Shotgun instalado pelo navegador agora abre ocupando a tela toda, mesmo que da última vez a janela tenha ficado menor. A barra de tarefas continua aparecendo.', 'No celular e no navegador comum (em uma aba) nada muda.'] },
  { v: '1.12.4', data: '2026-12-01', titulo: 'Pré TASK: lista nova de sistemas legados e manual de extração', itens: ['Na seção Conversão de Dados, o campo Sistema Legado traz a lista atualizada, em ordem alfabética: AutoSystem (Linx), Databoff, EMSys (Linx), Mérito, Meta Posto, Posto Gestor, Quality (Web Posto), Rezende, Seller, SGA Petro, Sigilo, SSG, Suporte e Xpert. Outros continua no fim, para informar um sistema que não está na lista.', 'Proposta que já tinha um sistema que saiu da lista (como Linx ou WebPosto) continua mostrando o que foi escolhido.', 'Manual de extração: quando o sistema escolhido tem manual, aparece um ícone de livro ao lado do campo Sistema Legado. Toque nele para abrir o passo a passo de como tirar os dados daquele sistema.', 'Para o administrador: em Parâmetros > Pré TASK, no novo bloco Manuais de extração, anexe um PDF ou cole um link para cada sistema da lista e publique.', 'Na proposta, o botão "Copiar link da proposta" passou a se chamar "Enviar Link da Proposta". Ele continua fazendo a mesma coisa.', 'Os botões "Enviar pelo WhatsApp" da proposta ganharam o ícone do WhatsApp e o mesmo visual dos outros botões que enviam pelo WhatsApp (Pré-Contrato, Contrato, Informações complementares).', 'No card da proposta, o Passo 1 não tem mais o botão "Abrir no formulário". Para mudar uma proposta, use "Atualizar / Refazer proposta".'] },
  { v: '1.12.3', data: '2026-12-01', titulo: 'Pré TASK: Start pela Base, Nome do Posto pelo nome fantasia e senha do certificado oculta', itens: ['A Data do Start agora é preenchida sozinha: sempre 7 dias corridos depois da Data da Base, e não dá para editar à mão. Trocou a Base, o Start acompanha. Um Start já salvo antes continua como está até a Base ser trocada.', 'Na seção Base, a opção "Filial Nova em Central" do campo Inclusão só fica ativa quando o Tipo de Base é Central. Com Simples, a Inclusão fica em Base Nova.', 'O Nome do Posto vem sugerido com o nome fantasia da consulta do CNPJ; sem nome fantasia, com a razão social (sem o "Posto - " na frente). Dá para trocar à vontade.', 'A senha do certificado digital fica oculta no Pré TASK, no Passo 4 e na página Dados para o contrato. Toque no olho ao lado do campo para ver o que digitou e toque de novo para esconder.'] },
  { v: '1.12.2', data: '2026-12-01', titulo: 'Informações complementares: telefone de cobrança sugerido', itens: ['No formulário que o cliente preenche, o Telefone do contato de cobrança já vem preenchido com o telefone do estabelecimento. O cliente pode trocar por outro número, e o que ele digitar não é sobrescrito.'] },
  { v: '1.12.1', data: '2026-12-01', titulo: 'Administração: Excluir propostas', itens: ['Nova tela em Administração > Excluir propostas, só para o administrador. Busque pelo número, cliente, CNPJ ou vendedor, marque as propostas e confirme digitando EXCLUIR.', 'A exclusão é total: sai a proposta com o PDF, o contrato, os anexos, as respostas do cliente, o Pré TASK, as dúvidas e o card do TASK. Assim ela deixa de travar uma proposta nova com os mesmos valores.'] },
  { v: '1.11.374', data: '2026-11-30', titulo: 'Pré TASK: Salvar parcial no fim da etapa; módulos com os dados do Pré TASK', itens: ['O botão "Salvar parcial" saiu do topo do Pré TASK e fica só no fim de cada etapa. No topo ficam "Salvar e enviar ao TASK" e o fechar.', 'Módulos do TASK: os dados que ainda estão vazios (ex.: banco, agência e conta na Homologação de Boletos) já vêm do que foi preenchido no Pré TASK. Confira e toque em Salvar dados.'] },
  { v: '1.11.373', data: '2026-11-30', titulo: 'Pré TASK: fecha sozinho ao enviar e datas sem passado', itens: ['Ao tocar em "Salvar e enviar ao TASK" e salvar, a tela do Pré TASK fecha sozinha e o aviso aparece na lista de propostas. O "Salvar parcial" continua com a tela aberta.', 'Data da Base e Data do Start não aceitam data anterior a hoje, e o Start não pode ser antes da Base. Uma data já salva antes continua como está.', 'Homologação de Boleto: a resposta "Vai gerar boletos pelo Argo?" e os dados bancários já vêm preenchidos com o que o cliente respondeu nas informações complementares.'] },
  { v: '1.11.372', data: '2026-11-30', titulo: 'Pré TASK: um e-mail só para boleto e nota fiscal', itens: ['No Pré TASK, "E-mail para boleto" e "E-mail nota fiscal" viraram um campo só: "E-mail para boleto e nota fiscal". O e-mail digitado vale para os dois.', 'No formulário de informações complementares, o e-mail de cobrança do cliente também preenche os dois.'] },
  { v: '1.11.371', data: '2026-11-30', titulo: 'Pré TASK: aviso quando não consegue abrir', itens: ['Se o Pré TASK não conseguir montar a tela, em vez de ficar em "Carregando…" ele mostra o erro e um botão para tentar de novo.'] },
  { v: '1.11.370', data: '2026-11-30', titulo: 'Informações complementares: cobrança separada e sem a seção Proprietário', itens: ['No formulário de informações complementares, a seção "Estabelecimento e cobrança" virou duas: "Estabelecimento" (telefone e regime tributário) e "Dados de cobrança" (nome, e-mail e telefone de quem recebe os boletos e notas).', 'A seção Proprietário saiu do formulário.'] },
  { v: '1.11.369', data: '2026-11-30', titulo: 'Informações complementares: ver o certificado e o logo, confirmar o regime', itens: ['O certificado digital ganhou uma miniatura: toque para ver o titular, o CNPJ, quem emitiu e a validade (aparece depois que a senha confere).', 'Toque na miniatura do logo para ver a imagem em tamanho maior.', 'Ao escolher o Regime Tributário do Estabelecimento, o formulário pede confirmação.', 'Os regimes aparecem na ordem Lucro Real, Lucro Presumido e Simples Nacional, no formulário e no Pré TASK.'] },
  { v: '1.11.368', data: '2026-11-30', titulo: 'Informações complementares: mostrar a senha e excluir arquivos', itens: ['Botão de lixeira no certificado digital e no logo: se escolheu o arquivo errado, exclua e escolha outro.', 'Depois que o logo é carregado, a opção "Não tenho agora, envio depois" some.', 'No formulário de informações complementares, o campo "Senha do certificado" ganhou um botão de olho: toque para ver o que digitou e toque de novo para esconder.'] },
  { v: '1.11.367', data: '2026-11-30', titulo: 'Informações complementares: boletos, bancos, contabilidade e proprietário', itens: ['No formulário de informações complementares que o cliente preenche, os dados bancários começam com a pergunta "Vai gerar boletos direto no Argo?" (SIM / NÃO). Banco, agência, conta e gerente só aparecem, e só são obrigatórios, com SIM.', 'O campo Banco traz a lista de bancos da FEBRABAN (código e nome), com busca pelo nome ou pelo código. Se o banco não estiver na lista, o cliente marca "Meu banco não está na lista" e digita.', 'Na Contabilidade, o CNPJ vem primeiro, com o botão Pesquisar: preenche o nome da contabilidade (e telefone e e-mail, se vierem) e mostra os sócios do CNPJ para o cliente tocar e usar como Nome do contador.', 'Em Proprietário, os sócios que constam no CNPJ do posto aparecem para o cliente tocar e marcar como proprietário. Saíram CPF e RG e entrou Telefone / WhatsApp.', 'O certificado digital e a senha dele passaram a ser obrigatórios: saiu a opção "Não tenho agora, envio depois" do certificado. O logo continua podendo vir depois.'] },
  { v: '1.11.366', data: '2026-11-30', titulo: 'Regime Tributário do Estabelecimento, sem a opção MEI', itens: ['O campo "Regime tributário do posto" passou a se chamar "Regime Tributário do Estabelecimento", no formulário de informações complementares que o cliente preenche e na Pré TASK.', 'Saiu a opção MEI: ficam Simples Nacional, Lucro Presumido e Lucro Real. Quando a Receita ou o cartão de contribuinte indicam MEI, o campo vem sugerido como Simples Nacional.', 'Cadastros antigos que já tinham MEI escolhido continuam mostrando MEI até alguém trocar.'] },
  { v: '1.11.365', data: '2026-11-30', titulo: 'Dados para o contrato: SINTEGRA só quando falta a IE', itens: ['Na página Dados para o contrato que o cliente abre, o "Não sabe? Consultar no SINTEGRA" e o "Anexar cartão de contribuinte" só aparecem enquanto a inscrição estadual estiver vazia. Se o campo for apagado, eles voltam.'] },
  { v: '1.11.364', data: '2026-11-30', titulo: 'Dados para o contrato: contrato social obrigatório', itens: ['Na página Dados para o contrato que o cliente abre, saiu a opção "Não tenho disponível agora, vou lançar as informações manualmente". O cliente precisa enviar o contrato social (PDF ou fotos) para concluir o envio.'] },
  { v: '1.11.363', data: '2026-11-30', titulo: 'Pré TASK: acompanhe o cliente no formulário de informações complementares', itens: ['No Passo 4 · Pré TASK do card aparece o andamento do cliente no formulário de informações complementares, atualizado ao vivo: Enviado, Aberto pelo cliente (quantas vezes e quando), Preenchendo (quantos itens já preencheu, com barra) e Respondido.', 'Quando o cliente responde, o botão principal vira "Preencher Pré TASK": ele abre o Pré TASK já com as respostas do cliente para você conferir e salvar. Se o cliente marcou que manda o certificado ou o logo depois, isso aparece ali.', 'A tela Hoje mostra "Aguardando o cliente" enquanto ele preenche e "Cliente respondeu: preencher o Pré TASK" quando chegar. O sino também avisa quando o cliente responder.'] },
  { v: '1.11.362', data: '2026-11-30', titulo: 'Pré TASK: formulário de informações complementares', itens: ['No Passo 4 · Pré TASK do card da proposta, ao lado de "Preencher dados", o botão novo "Enviar Solicitação de informações complementares" abre o WhatsApp do contato da proposta com um texto cordial e o link de um formulário para o cliente preencher. Também dá para só copiar o link.', 'O formulário pede: certificado digital (com a senha, conferida na hora), logo do estabelecimento ou da rede, telefone do estabelecimento, contato, e-mail e telefone de cobrança, regime tributário, e-mail, nome, CPF e RG do proprietário, dados da contabilidade e do contador e os dados bancários para homologação de boletos.', 'O que o cliente envia entra na proposta: o certificado (com a senha) e o logo aparecem nos campos do Pré TASK, os dados que o Pré TASK já tem campo para receber chegam preenchidos e tudo fica em "Ver dados e anexos" do Passo 2.', 'Logo abaixo dos botões aparece o registro de cada envio e, quando o cliente responder, a data em que as informações chegaram.'] },
  { v: '1.11.361', data: '2026-11-30', titulo: 'Contrato: botão provisório de aceite simples', itens: ['Na página de aceite do contrato que o cliente abre, uma faixa "Provisório" logo abaixo das etapas traz o botão Aceite simples: o cliente confirma o nome, marca que leu e concorda e aceita o contrato direto, sem enviar documento, contrato social e selfie e sem assinar.', 'O aceite move o funil, o Pré TASK e o TASK como o aceite completo. No registro do aceite, no contrato em PDF e no certificado aparece "Aceite simples (provisório)", para ficar claro que foi feito por esse caminho.', 'É uma opção temporária e sai numa próxima versão.'] },
  { v: '1.11.360', data: '2026-11-29', titulo: 'Aceite: foto do documento automática e RG ou CNH sozinho', itens: ['Na câmera do documento, o contorno aparece em volta do RG ou da CNH e a foto é tirada sozinha quando o documento fica parado ("Segure firme…"). A foto já sai recortada e reta, mesmo com o documento torto. "Tirar foto" continua disponível.', 'As opções de documento viraram duas: "RG ou CNH" (foto frente e verso) e "RG ou CNH digital" (PDF). O sistema lê o documento no próprio aparelho e identifica se é RG ou CNH, seja foto da câmera, imagem enviada ou PDF.', 'O cliente vê "Identificamos: RG" (ou CNH) e pode trocar com um toque. Se não der para identificar, ele escolhe antes de seguir.', 'Foto de documento de cabeça para baixo é desvirada sozinha.'] },
  { v: '1.11.359', data: '2026-11-29', titulo: 'Estados de atuação agora vêm da revenda', itens: ['Os Estados de atuação ficam só no cadastro da revenda (Administração → Revendas). Cada usuário passa a usar os Estados da revenda a que pertence.', 'Valem os Estados da revenda no TASK (cards dos seus clientes), na Telemetria ANP, na pesquisa da ANP, nos avisos de postos novos do sino e na sigla de "Argo Sistemas" das mensagens ao cliente.', 'Em Administração → Usuários, o cartão de cada vendedor mostra os Estados da revenda dele, só para consulta, e o filtro por estado segue a revenda. O primeiro acesso não pede mais o estado.', 'Quem não está em nenhuma revenda fica sem Estado de atuação. Administradores continuam vendo todos os estados.', 'Administradores não recebem mais no sino os avisos da Telemetria (postos novos da ANP).'] },
  { v: '1.11.358', data: '2026-11-29', titulo: 'Pré-Contrato e Contrato: registro dos envios', itens: ['No Passo 2 · Pré-Contrato, depois de usar "Enviar Formulário no WhatsApp" ou "Enviar Solicitação de Informação simplificada", aparece logo abaixo dos botões o que foi enviado, quando, por quem e para qual contato.', 'O Passo 3 · Contrato ganhou o mesmo visual do Pré-Contrato: botões maiores, o símbolo do WhatsApp no botão de envio e, abaixo, o registro de cada envio do contrato.', 'O registro fica salvo na proposta, aparece para você e para a equipe sempre que abrir o passo e mostra quantas vezes já foi enviado.'] },
  { v: '1.11.357', data: '2026-11-29', titulo: 'Bandeiras da revenda também no celular', itens: ['No celular, as bandeiras dos estados da sua revenda aparecem ao lado do seu nome, na barra de cima.'] },
  { v: '1.11.356', data: '2026-11-29', titulo: 'Bandeiras da revenda no seu nome', itens: ['No computador, o rodapé do menu (seu nome e e-mail) mostra as bandeiras dos estados que a sua revenda atende. Administradores não veem.', 'As bandeiras saíram de Parâmetros Proposta.'] },
  { v: '1.11.355', data: '2026-11-29', titulo: 'Filtro por módulo nos Parâmetros Módulos TASK', itens: ['Em Administração → Parâmetros Módulos TASK, o campo "Filtrar por módulo" no topo mostra só o módulo escolhido (ex.: Implantação), com seus campos e processos. "Todos os módulos" volta a lista completa.', 'O filtro segue o módulo mesmo se ele mudar de nome ou de posição. Ao criar um módulo com o filtro ligado, a tela já abre nele.'] },
  { v: '1.11.354', data: '2026-11-29', titulo: 'Logo atual nas telas do cliente', itens: ['As telas que o cliente abre pelo link (Dados para o contrato, Aprovar proposta e Contrato) passam a mostrar sempre o logo atual: o mesmo Logo do PDF de Administração → Parâmetros Proposta. Trocou o logo e publicou, as telas do cliente acompanham.', 'No cabeçalho do formulário Dados para o contrato, o "Argo Sistemas" no nome do consultor traz a sigla do estado de atuação dele, como já acontece nas mensagens de WhatsApp (vale para os links novos).'] },
  { v: '1.11.353', data: '2026-11-29', titulo: 'Parâmetros da revenda: bandeiras dos estados', itens: ['Para o gerente de revenda, Parâmetros Proposta mostra logo abaixo do nome da revenda as bandeiras dos estados que ela atende.'] },
  { v: '1.11.349', data: '2026-11-29', titulo: 'Estado do vendedor nas mensagens ao cliente', itens: ['Nas mensagens de WhatsApp ao cliente (envio da proposta, pedido do Contrato Social depois da aprovação, Pré-Contrato, contrato e confirmação de demonstração), o "Argo Sistemas" que vem no nome do vendedor passa a trazer a sigla do estado de atuação dele, no lugar de uma sigla fixa.', 'Quem atua em vários estados: vale o estado do cliente, se estiver entre os seus.'] },
  { v: '1.11.348', data: '2026-11-29', titulo: 'Observação do item em várias linhas', itens: ['A observação em itálico de cada licença e mensalidade (por exemplo, "Parcela única") agora aceita várias linhas: aperte Enter para pular de linha e escrever mais informações. O campo cresce conforme o texto.', 'Vale na proposta e no catálogo de Parâmetros Proposta.', 'As quebras de linha aparecem no PDF da proposta e na página de aprovação do cliente.'] },
  { v: '1.11.347', data: '2026-11-29', titulo: 'Reajuste anual de preços', itens: ['Administração → Parâmetros Proposta tem o bloco Reajuste anual, só para o administrador: informe o percentual, escolha o que reajustar (licenças, mensalidades, deslocamento por km, também nas revendas) e o arredondamento.', 'Simular reajuste mostra a prévia de cada preço, antes → depois, sem gravar nada. Aplicar (com um segundo toque para confirmar) grava e publica os novos preços e mostra o resumo do que mudou.', 'Os preços próprios dos templates sobem junto. Propostas já criadas não mudam.'] },
  { v: '1.11.346', data: '2026-11-29', titulo: "Contrato com marca d'água", itens: ["Administração → Parâmetros Contrato tem a nova seção Marca d'água: carregue um logo (PNG ou JPG) e ele aparece clarinho no centro de cada página do contrato.", 'Dá para ajustar a intensidade e o tamanho, e a prévia mostra como fica. Confira em Ver exemplo em PDF e toque em Salvar e publicar contrato.', "A marca d'água sai no PDF do contrato e também no texto que o cliente lê na página de aceite."] },
  { v: '1.11.344', data: '2026-11-29', titulo: 'Revendas: filtro só com estados atendidos', itens: ['Administração → Revendas: o filtro Estado de atuação agora lista só os estados que têm alguma revenda vinculada, com a quantidade de revendas ao lado.', '"Sem estado" só aparece se alguma revenda ainda não tem estado marcado.'] },
  { v: '1.11.343', data: '2026-11-29', titulo: 'Bandeiras dos estados também em Usuários e no cadastro', itens: ['Os botões de Estado de atuação em Administração → Usuários e no cadastro do primeiro acesso agora mostram a bandeira do estado em miniatura, igual às Revendas.'] },
  { v: '1.11.342', data: '2026-11-29', titulo: 'Revendas: bandeira de cada estado', itens: ['Administração → Revendas: os botões de Estados de atuação agora mostram a bandeira do estado em miniatura, além da sigla.'] },
  { v: '1.11.341', data: '2026-11-29', titulo: 'Templates de proposta: ordem dos itens', itens: ['Em Parâmetros Proposta → Templates de proposta (e nos templates de cada revenda), cada licença e mensalidade tem setas para subir e descer. No computador também dá para arrastar pela coluna das setas.', 'A proposta que puxa o template recebe os itens nessa ordem, também no PDF.', 'Item acrescentado do catálogo entra no fim da lista.'] },
  { v: '1.11.340', data: '2026-11-29', titulo: 'Templates de proposta: texto editável', itens: ['Em Parâmetros Proposta → Templates de proposta (e nos templates de cada revenda), o administrador também muda o texto de cada licença e mensalidade do template.', 'O texto começa igual ao do catálogo. Quando é mudado, fica destacado e mostra embaixo o texto do catálogo. Apague o campo para voltar a seguir o catálogo.'] },
  { v: '1.11.339', data: '2026-11-29', titulo: 'Templates de proposta: preço editável', itens: ['Em Parâmetros Proposta → Templates de proposta (e nos templates de cada revenda), o administrador muda o preço de cada licença e mensalidade do template, ao lado da quantidade.', 'O preço começa igual ao do catálogo. Quando é mudado, fica destacado e mostra embaixo o valor do catálogo. Apague o valor para voltar a seguir o catálogo.', 'A lista de itens do template voltou a ficar organizada: nome, preço e quantidade na mesma linha.'] },
  { v: '1.11.338', data: '2026-11-29', titulo: 'Conciliação de Cartões: Sim / Não e salvar parcial mostra o que falta', itens: ['No Pré TASK, o bloco Conciliação de Cartões começa com a pergunta "Vai ter Conciliação de Cartões?". A Adquirente Principal só aparece, e é obrigatória, quando a resposta é Sim.', 'Salvar parcial com algum campo obrigatório vazio: o Pré TASK guarda assim mesmo, mostra o que falta e leva você até o campo, destacado.'] },
  { v: '1.11.337', data: '2026-11-29', titulo: 'Pré TASK: Status e datas reorganizado', itens: ['Na tela Status e datas, a Modalidade fica ao lado do Status; Data da Base e Data do Start na linha de baixo, e os responsáveis embaixo.'] },
  { v: '1.11.336', data: '2026-11-29', titulo: 'Quadro de propostas mais enxuto', itens: ['No quadro de Propostas (Proposta, Pré-Contrato, Contrato e Pré TASK), cada card mostra o nome do cliente em uma linha, o número da proposta e se é Posto ou Central. O nome do vendedor fica na linha de baixo, cortado no que não couber.', 'Toque no card para ver o status (aguardando dados, aguardando aceite...) e a proposta completa logo abaixo, como antes.'] },
  { v: '1.11.335', data: '2026-11-29', titulo: 'Importar no TASK só com contrato assinado', itens: ['No TASK, a lista Importar das propostas mostra só os clientes que já assinaram o contrato, com a data da assinatura.'] },
  { v: '1.11.333', data: '2026-11-29', titulo: 'Campo obrigatório faltando: o app leva você até ele', itens: ['Em todas as telas, ao salvar ou enviar com um campo obrigatório vazio (ou com valor errado), o app rola até o campo, põe o cursor nele, pisca um contorno vermelho e escreve embaixo qual campo falta, por exemplo "Falta preencher: WhatsApp do contato do cliente."', 'Vale para a proposta, o CRM (lead, contatos e histórico), a Agenda, o TASK, os Parâmetros, o cadastro e o login, o Pré TASK, e para as telas que o cliente abre: aprovação da proposta, aceite do contrato e dados para o contrato.', 'Assim que você começa a preencher, o destaque some.'] },
  { v: '1.11.332', data: '2026-11-29', titulo: 'Bandeira branca mais simples', itens: ['No Pré TASK, bloco Integração: quando a bandeira é Branca, o campo "Dados para integração com a Bandeira" some e não é pedido.', 'Quando o posto não é bandeirado, a bandeira já fica gravada como Branca.'] },
  { v: '1.11.331', data: '2026-11-29', titulo: 'Cards do funil mais enxutos', itens: ['No funil do CRM, o nome do cliente aparece em uma linha só, cortado com reticências quando é comprido.', 'A cidade / UF continua aparecendo inteira, e o card mostra o número da proposta.', 'O valor por mês saiu do card (o total da coluna continua no topo).', 'O nome do vendedor fica em uma linha, cortado no que não couber.', 'Toque no card para ver a proposta completa, como antes.'] },
  { v: '1.11.330', data: '2026-11-29', titulo: 'Pré-Contrato: botões reorganizados', itens: ['No Passo 2 · Pré-Contrato, o botão "Enviar pelo WhatsApp" passou a se chamar "Enviar Formulário no WhatsApp". Ele continua fazendo a mesma coisa.', 'O botão "Solicitação simplificada" passou a se chamar "Enviar Solicitação de Informação simplificada", com a nota "só para elaboração do contrato" logo abaixo.', 'Os botões que enviam pelo WhatsApp ficam na primeira linha. "Copiar link do Pré-Contrato" e "Preencher pelo vendedor" ficam na linha de baixo.'] },
  { v: '1.11.329', data: '2026-11-29', titulo: 'Central: PDVs TEF por filial', itens: ['No bloco Central, a tabela de filiais ganhou a coluna "PDVs TEF" (começa em 1). Cada filial já tem 1 PDV incluso na Mensalidade TEF.', 'A Mensalidade TEF fica com a quantidade de filiais, e os PDVs a mais de cada filial somam na linha "Mensalidade TEF - PDV adicional", com o valor do catálogo em Parâmetros. Exemplo: F1 com 2, F2 com 1 e F3 com 3 dá TEF ×3 (R$ 654,00) + PDV adicional ×3 (R$ 216,00) = R$ 870,00.', 'No PDF aparecem só essas duas linhas. Os PDVs de cada filial seguem para o Pré TASK, na tabela de filiais.'] },
  { v: '1.11.328', data: '2026-11-29', titulo: 'Central: F1 sempre com o CNPJ da proposta', itens: ['No bloco Central, a F1 sempre traz o CNPJ lançado no topo da proposta, com a razão social e a cidade dele.', 'Vale também quando o CNPJ é preenchido ou trocado depois de escolher Central. Se a F1 já tinha outro CNPJ (por exemplo, vindo da Pesquisa ANP), o CNPJ da proposta entra como F1 e as outras filiais descem uma posição.', 'Se você digitar outro CNPJ direto na F1, ele é respeitado.'] },
  { v: '1.11.327', data: '2026-11-29', titulo: 'Card aberto da Agenda fecha sozinho', itens: ['Na visão Semana da Agenda, o card que você abriu volta a ficar compacto depois de alguns segundos sem mexer nele.', 'Ele também fecha quando você toca fora dele, troca de semana ou de modo, ou sai da Agenda.'] },
  { v: '1.11.326', data: '2026-11-29', titulo: 'Pré-Contrato: botões maiores e contato da proposta', itens: ['O botão "Solicitação simplificada" do Pré-Contrato abre o WhatsApp do contato informado na proposta (A/C e WhatsApp do contato do cliente), e a mensagem começa com o nome completo do A/C.', 'Logo abaixo dos botões aparece para quem foi aberto, com nome e telefone. Se a proposta não tiver o WhatsApp do contato, o aviso aparece ali mesmo, pedindo para atualizar a proposta.', 'Os botões do Passo 2 · Pré-Contrato ficaram maiores e reagem ao passar o mouse ou tocar. Os que enviam pelo WhatsApp ganharam o símbolo do WhatsApp.'] },
  { v: '1.11.325', data: '2026-11-29', titulo: 'Pré-Contrato: Solicitação simplificada', itens: ['No Passo 2 · Pré-Contrato, o botão novo "Solicitação simplificada" abre o WhatsApp do contato com um texto pronto e cordial.', 'O texto agradece a aprovação da proposta e pede a cópia do Contrato Social e o telefone/WhatsApp do estabelecimento, já com o nome do contato, o número da proposta, o cliente e o seu nome.'] },
  { v: '1.11.324', data: '2026-11-29', titulo: 'TEF: PDV adicional calculado sozinho e contato obrigatório', itens: ['Na proposta de Posto ou UN nova de Central, ao colocar quantidade maior que 1 na Mensalidade TEF, o app deixa o TEF com 1 PDV fixo e cria a linha "Mensalidade TEF - PDV adicional" com os PDVs a mais. Exemplo: quantidade 3 vira 1 PDV fixo (R$ 218,00) + 2 PDVs adicionais (R$ 72,00 cada).', 'O valor do PDV adicional vem do item novo "Mensalidade TEF - PDV adicional" no catálogo de mensalidades, em Parâmetros Proposta (R$ 72,00). O administrador pode mudar o valor ali.', 'Na Central, a quantidade do TEF continua seguindo o número de unidades. PDVs a mais entram pelo "+ Adicionar do catálogo".', 'A/C (contato) e WhatsApp do contato do cliente agora são obrigatórios (com *). Sem eles, a proposta não é enviada nem salva: o app leva até o campo e marca em vermelho.', 'O link da proposta só aparece e só copia com os obrigatórios preenchidos. Se mudar algo depois de gerar o link, ele some e é preciso gerar de novo. No quadro de Propostas, proposta antiga sem A/C ou WhatsApp não envia nem copia o link: use Atualizar / Refazer e complete.', 'Os dois ficam gravados na proposta e aparecem em "Contatos já informados" no Pré TASK e no formulário do Pré-Contrato. No resumo da proposta do Pré TASK, o WhatsApp do contato também aparece.'] },
  { v: '1.11.323', data: '2026-11-29', titulo: 'Aviso de CNPJ que já tem proposta ou lead', itens: ['Na Nova proposta, ao informar um CNPJ que já tem proposta no sistema, aparece um aviso logo abaixo do CNPJ com as propostas anteriores.', 'Proposta ainda não aprovada: "Refazer esta proposta" abre ela para ajustar, e a nova versão entra no lugar dela. Proposta aprovada: "Usar como base" traz os itens dela para uma proposta nova.', 'Se o CNPJ já é um lead no CRM, o aviso mostra o lead e a proposta nova fica vinculada a ele. "Continuar com proposta nova" fecha o aviso.', 'O resumo de quantidades embaixo dos botões do Template saiu da proposta.'] },
  { v: '1.11.322', data: '2026-11-29', titulo: 'Contrato social aberto pela miniatura', itens: ['No aceite do contrato, em Documentos, toque na miniatura do contrato social para abrir o arquivo em tela e ler todas as páginas.', 'O mesmo vale para o PDF do RG ou da CNH enviado em formato digital. Feche pelo botão "Fechar" ou tocando fora.'] },
  { v: '1.11.321', data: '2026-11-29', titulo: 'Foto do documento com moldura', itens: ['No aceite do contrato, ao tirar a foto do RG ou da CNH, a câmera abre dentro da página com uma moldura para encaixar o documento.', 'A foto já vem recortada só na área do documento, sem a mesa ou o fundo.', 'O botão para tirar de novo agora se chama "Refazer foto".'] },
  { v: '1.11.320', data: '2026-11-29', titulo: 'Telefone do responsável legal sugerido pela proposta', itens: ['No formulário de dados para o contrato, quando o nome do responsável legal (sócio do contrato social) é o mesmo do contato da proposta, o telefone / WhatsApp para o qual a proposta foi enviada já vem preenchido como sugestão. Confira e troque se precisar.', 'A comparação ignora acentos e maiúsculas, e aceita só o primeiro nome ou abreviações como "Diego C. Madruga".', 'Em "Contatos já informados", cada contato mostra se veio da proposta ou do CRM.'] },
  { v: '1.11.318', data: '2026-11-29', titulo: 'Aceite do contrato em etapas', itens: ['O link do contrato que o cliente recebe agora é um passo a passo: Identificação, Documentos, Contrato, Selfie e Aceite.', 'O cliente confere os dados do representante, envia frente e verso do RG ou da CNH (foto ou PDF digital) e o contrato social, se ainda não veio no Pré-Contrato.', 'Depois lê a prévia do contrato, tira uma selfie (no computador aparece um QR Code para usar o celular) e assina digitando o nome.', 'O aceite guarda data, hora, IP, localização e um código de integridade. Em Propostas, o Passo 3 mostra esses dados e os arquivos ficam em "Ver dados e anexos". O PDF do contrato aceito também traz o registro.'] },
  { v: '1.11.317', data: '2026-11-29', titulo: 'Observações / Termos na tela de aceite', itens: ['Na tela em que o cliente aprova a proposta pelo link, aparece o bloco Observações / Termos logo abaixo do Deslocamento da implantação.', 'O texto é o mesmo daquela proposta (o que saiu no PDF). Proposta sem Observações / Termos não mostra o bloco.'] },
  { v: '1.11.316', data: '2026-11-29', titulo: 'Nova proposta sempre com a tela limpa', itens: ['Tocar em "+ Nova proposta", em qualquer lugar do sistema (CRM, menu ou a barra de baixo), agora sempre começa uma proposta do zero: sem CNPJ, cliente, tipo, dados da ANP nem avisos da proposta anterior.', 'A tela volta a mostrar só o Tipo de cliente, como em toda proposta nova.', 'Gerar proposta a partir de um lead do CRM continua trazendo os dados do lead.'] },
  { v: '1.11.315', data: '2026-11-29', titulo: 'Observações / Termos na proposta', itens: ['A proposta ganhou o bloco Observações / Termos, logo depois da Implantação.', 'Cada nova proposta já vem com o texto padrão (Despesas de Implantação e Reajuste pelo IPCA). Pode editar à vontade: a mudança vale só para aquela proposta.', 'O texto sai no PDF, no fim da proposta, com o título Observações / Termos. "Voltar ao texto padrão" recoloca o texto original.', 'O administrador muda o texto padrão em Parâmetros, no bloco Textos padrão.'] },
  { v: '1.11.314', data: '2026-11-29', titulo: 'Templates: quantidades, excluir item e Todos os Itens', itens: ['Nova proposta começa só com o Tipo de cliente. Escolha Posto, Central ou UN nova de Central e os outros campos aparecem.', 'No bloco Template da proposta, embaixo dos botões, aparecem as licenças e mensalidades com a quantidade de cada uma (por exemplo, Posto × 3, Loja × 1, TEF × 4).', 'O resumo se atualiza na hora quando você troca de template, muda uma quantidade ou lança filiais na Central.', 'Em Parâmetros Proposta, cada template mostra só os itens dele: o X exclui um item, e "+ Adicionar do catálogo" acrescenta outro. Licenças e Mensalidades ficam recolhidas: toque no título para abrir.', 'Dois templates novos: "Posto/Loja Todos os Itens" e "Central Todos os Itens", com todas as licenças e mensalidades do catálogo. No da Central, as quantidades seguem as filiais lançadas.'] },
  { v: '1.11.313', data: '2026-11-28', titulo: 'Campos alinhados e obrigatórios mais fáceis de achar', itens: ['"Contatos já informados" agora aparece numa linha própria, logo abaixo dos campos de contato. O telefone e os outros campos voltam para o lugar certo, sem espaço vazio.', 'Ao salvar com um campo obrigatório vazio, o app rola até ele, põe o cursor nele, pisca o destaque em vermelho e escreve embaixo qual campo falta preencher.', 'No formulário de dados do cliente, a mensagem também diz o nome dos campos que faltam e em qual bloco estão.'] },
  { v: '1.11.312', data: '2026-11-28', titulo: 'Central: nome sugerido e licenças pelas filiais', itens: ['No bloco Central da proposta, o Nome da Central já vem sugerido: "Central" + a razão social do cliente, sem LTDA, ME, EPP, EIRELI e parecidos.', 'Você pode editar o nome à vontade. Depois de editado, ele não muda mais sozinho.', 'As licenças também acompanham as filiais: Licença do Posto pelo número de postos, da Loja pelo número de lojas, e Biblioteca NFE e TEF pelo total.'] },
  { v: '1.11.311', data: '2026-11-28', titulo: 'Central: mensalidades pelas filiais', itens: ['Na proposta de Central, as mensalidades acompanham as filiais lançadas no bloco Central.', 'Mensalidade do Posto vai com o número de postos, a da Loja com o número de lojas, e a do TEF com o total. O valor acompanha a quantidade.', 'Ao adicionar, tirar ou trocar o Tipo de uma filial, as mensalidades se ajustam na hora. As licenças não mudam.'] },
  { v: '1.11.310', data: '2026-11-28', titulo: 'Agenda mais enxuta na semana', itens: ['Na visão Semana da Agenda, cada card mostra só o horário e o nome do cliente, em uma linha.', 'Toque no card para ver o resto: cidade, status, formato, quem apresenta e os botões de status.', 'Com o card aberto, toque de novo para abrir a demonstração.'] },
  { v: '1.11.309', data: '2026-11-28', titulo: 'Proposta aprovada não vira cliente perdido', itens: ['No funil do CRM, a Proposta aprovada segue a mesma regra do Contrato aceito: o card não mostra mais o Motivo da perda nem o botão Marcar como perdida.', 'Arrastar um card de Proposta aprovada para Perdido também não é aceito: aparece um aviso.', 'Proposta aprovada que tinha sido marcada como perdida volta para a coluna Proposta aprovada, sem o motivo de perda no card.'] },
  { v: '1.11.308', data: '2026-11-28', titulo: 'Contrato aceito não vira cliente perdido', itens: ['No funil do CRM, a proposta com contrato aceito não mostra mais o Motivo da perda nem o botão Marcar como perdida.', 'Arrastar um card de Contrato aceito para Perdido também não é aceito: aparece um aviso.', 'Proposta que tinha sido marcada como perdida e depois teve o contrato aceito volta para a coluna Contrato aceito, sem o motivo de perda no card.'] },
  { v: '1.11.307', data: '2026-11-28', titulo: 'Tipo de cliente já escolhe o template', itens: ['Na proposta, escolher Posto já marca o template Posto Simples, e escolher Central já marca o template Central, com as licenças e mensalidades dele.', 'Se você já tinha mexido nos itens, o app pede para tocar de novo no template antes de trocar.', 'O template continua podendo ser trocado à vontade.'] },
  { v: '1.11.306', data: '2026-11-28', titulo: 'Central na proposta: filiais opcionais', itens: ['No bloco Central da proposta, a Quantidade de Filiais saiu. A proposta começa só com a F1.', 'As demais filiais são opcionais nesta etapa: use "+ Adicionar filial" para lançar outra, ou o X da linha para tirar.', 'O que ficar de fora pode ser lançado depois, no Pré TASK.'] },
  { v: '1.11.305', data: '2026-11-28', titulo: 'Proposta: lançamento da Central', itens: ['Com o Tipo de cliente Central, a proposta abre o bloco Central: Nome da Central, Quantidade de Filiais e a lista de filiais (Filial, Tipo, CNPJ, Razão social e Cidade).', 'Digite o CNPJ de cada filial e a razão social e a cidade vêm da consulta. O botão Pesquisar Cliente ANP ajuda quando você não sabe o CNPJ.', 'O Nome da Central é obrigatório para salvar ou enviar.', 'Tudo segue para o Pré TASK, onde você marca a F100.'] },
  { v: '1.11.304', data: '2026-11-28', titulo: 'Proposta: Tipo de cliente', itens: ['No começo da proposta há o campo Tipo de cliente: Posto, Central ou UN nova de Central (unidade nova de uma Central que já é cliente).', 'Ele é obrigatório para salvar ou enviar a proposta.', 'O tipo aparece no card da proposta e no Pré TASK, que já chega com Tipo de Base e Inclusão sugeridos (dá para trocar).'] },
  { v: '1.11.303', data: '2026-11-28', titulo: 'Agenda: demonstração feita antes do dia', itens: ['Fez a demonstração antes do dia marcado? Abra a demonstração e, no Andamento, toque em "Demonstração realizada".', 'Informe o dia e a hora em que ela foi feita, conte como foi e registre. A demonstração passa para esse dia na agenda, e o horário que estava marcado fica guardado no histórico do lead.', 'Com o resultado "Quer proposta", o botão Gerar proposta aparece na hora.'] },
  { v: '1.11.302', data: '2026-11-28', titulo: 'Novo jeito de numerar as versões', itens: ['A versão no topo do app agora tem três partes, como 1.11.302: o ano do app (1 = 2026), o mês (11 = novembro) e o número da atualização dentro do mês.', 'Na virada do mês a contagem recomeça: a primeira atualização de dezembro será a 1.12.1.'] },
  { v: 301, data: '2026-11-28', titulo: 'Contatos já informados sem mistura', itens: ['Tocando num nome em "Contatos já informados", o telefone e o e-mail passam a ser só dessa pessoa: o que ela não tem fica em branco, sem sobrar o dado do contato anterior.', 'Cada contato mostra o papel, o telefone e o e-mail embaixo do nome, para você ver o que vai ser preenchido antes de tocar.'] },
  { v: 300, data: '2026-11-28', titulo: 'APP de terceiros deixa de ser obrigatório', itens: ['No Pré TASK, item Integração, o bloco APP de terceiros agora pergunta primeiro "Vai ter integração de terceiros?" (Sim / Não).', 'Só com Sim aparece a lista de quais apps, e só aí ela é obrigatória. Com Não, o bloco já fica completo.', 'Quem já tinha escolhido um app continua com a escolha, e a resposta fica como Sim.'] },
  { v: 299, data: '2026-11-28', titulo: 'Histórico: digite com quem você falou', itens: ['No histórico do lead e da ficha do cliente, o campo "Com quem?" agora aceita qualquer nome digitado, como um recepcionista ou o contador.', 'Os contatos e sócios já cadastrados continuam aparecendo como sugestão enquanto você digita.', 'O campo aparece sempre, mesmo quando o lead ainda não tem contato cadastrado.'] },
  { v: 298, data: '2026-11-28', titulo: 'Pré TASK cria o card do TASK na hora', itens: ['Ao salvar o Pré TASK (salvar final), o card já nasce no quadro do TASK, sem precisar de alguém estar com o TASK aberto.', 'Se o banco de dados falhar por um momento, o quadro do TASK tenta de novo sozinho e o card automático não fica perdido.', 'O botão Importar das propostas não fica mais preso em Importando… quando a consulta de CNPJ ou o logo demoram: o card entra e esses dados chegam logo depois.'] },
  { v: 297, data: '2026-11-28', titulo: 'App mais leve para o banco de dados', itens: ['O Radar de Novos Postos só carrega quando você abre a Telemetria, e só os postos do Estado escolhido.', 'Duas abas do app abertas no mesmo navegador passam a dividir os dados guardados, sem baixar tudo de novo.', 'Os robôs do Radar e da exclusão de contas consultam bem menos o banco.'] },
  { v: 296, data: '2026-11-28', titulo: 'Perguntas das bandeiras Charrua e Petronas', itens: ['No Pré TASK, bloco Integração: com a bandeira Charrua aparece a pergunta integra Charrua, e com a Petronas, integra Petronas.'] },
  { v: 295, data: '2026-11-28', titulo: 'Ipiranga: perguntas reajustadas', itens: ['Pré-requisitos da Ipiranga no bloco Integração: cadastro do CNPJ na Ipiranga, aceite PPI e aceite Conecta, com um aviso de quem faz cada coisa.', 'Com AMPM ou JETOIL, o Pré TASK pede o responsável no posto por promoções e vínculo de produtos, para agendar o treinamento.', 'Jetoil ativo na Argo e o acesso do Indicar agora aparecem com o INDICAR. PRO FROTAS e KMV aparecem como formas de pagamento.'] },
  { v: 294, data: '2026-11-28', titulo: 'Perguntas da bandeira Rodoil', itens: ['No Pré TASK, bloco Integração: quando a bandeira é Rodoil, aparecem as perguntas integra TriShop e integra RodoilPró.'] },
  { v: 293, data: '2026-11-28', titulo: 'Perguntas da bandeira Shell', itens: ['No Pré TASK, bloco Integração: quando a bandeira é Shell, aparecem as perguntas integra ShellBox e integra Shell Select/Café.'] },
  { v: 292, data: '2026-11-28', titulo: 'Perguntas das bandeiras Ipiranga e Petrobras', itens: ['No Pré TASK, bloco Integração: quando a bandeira é Ipiranga, aparecem as perguntas integra PISTA, AMPM, JETOIL, PRO FROTAS, KMV e INDICAR, além de Jetoil ativo e o acesso do Indicar.', 'Quando a bandeira é Petrobras: integra BrMania, Premmia e Lubrax+.', 'O administrador ajusta essas perguntas, ou cria perguntas para outras bandeiras, em Parâmetros Pré TASK, no bloco Perguntas por bandeira.'] },
  { v: 291, data: '2026-11-27', titulo: 'Fim das propostas repetidas', itens: ['Se você gerar de novo uma proposta igual para o mesmo cliente (mesmos valores), ela entra no lugar da anterior, e o link antigo leva o cliente para a nova. Assim o cliente não aprova duas vezes.', 'Se o cliente já aprovou uma proposta igual, o app avisa e não cria outra.', 'Propostas repetidas que já foram aprovadas aparecem uma vez só no quadro de Propostas, no Hoje, no CRM e no TASK. Nada foi apagado.'] },
  { v: 290, data: '2026-11-27', titulo: 'Hoje: uma linha por proposta', itens: ['Quando o cliente aprova duas vias iguais da mesma proposta, o painel Hoje mostra uma linha só, a da via que está mais adiantada.', 'A linha avisa quantas vias foram aprovadas. As outras vias continuam no quadro de Propostas.'] },
  { v: 289, data: '2026-11-27', titulo: 'Proposta aceita: um aviso só', itens: ['Quando o cliente aprova mais de uma vez a mesma proposta (por exemplo, como sócio e depois como gerente), o sino mostra um aviso só, com todos que aprovaram.', 'Se chegar uma nova aprovação, o aviso volta a aparecer como não lido.'] },
  { v: 288, data: '2026-11-27', titulo: 'Agenda: link do Meet automático', itens: ['Em Agendar demonstração, no modo Online, o botão "Gerar link do Meet" cria a reunião no seu Google Agenda e já preenche o link.', 'Na primeira vez o Google pede para você entrar e permitir o acesso à sua agenda.', 'Com a opção marcada, os participantes do cliente que têm e-mail no lead recebem o convite.', 'Se não der certo, aparece o botão "Criar sala no Meet" para fazer do jeito manual.'] },
  { v: 287, data: '2026-11-27', titulo: 'Agenda: tela de agendar mais limpa e sala no Meet', itens: ['A tela de agendar demonstração ficou mais simples: menos caixas, os contatos que participam aparecem logo abaixo do lead e o formato (Online ou Presencial) virou uma chave única.', 'Em Agendar demonstração, no modo Online, o botão "Criar sala no Meet" abre o Google Meet numa aba nova já com uma sala pronta.', 'Copie o link da sala, volte ao app e toque em Colar (ou cole no campo). Digitar o link à mão continua valendo.'] },
  { v: 286, data: '2026-11-27', titulo: 'Pesquisa na ANP nos seus Estados de atuação', itens: ['Em Novo lead e em Nova proposta, "Pesquisar na ANP" mostra no campo Estado só os Estados de atuação do seu cadastro (o administrador continua vendo todos). Com um só Estado, a pesquisa já abre nele.'] },
  { v: 285, data: '2026-11-27', titulo: 'TASK: cards dos seus Estados de atuação', itens: ['No Shotgun Task, quem é vendedor e não é administrador vê só os cards de clientes dos Estados marcados no seu cadastro (Administração → Usuários). Uma linha acima dos cards mostra quais Estados estão valendo.', 'O Estado do cliente vem da UF do cadastro, da cidade, das filiais da Central ou da proposta. A lista "Importar das propostas" segue a mesma regra.', 'Administrador e a equipe só TASK continuam vendo todos os cards.'] },
  { v: 284, data: '2026-11-27', titulo: 'Telemetria ANP nos seus Estados de atuação', itens: ['Na Telemetria ANP (postos novos dos últimos 15 dias), quem não é administrador vê só os Estados de atuação do próprio cadastro. Com mais de um Estado, a opção "Todos os meus Estados" junta todos eles; com um só, a tela já abre nele.'] },
  { v: 283, data: '2026-11-27', titulo: 'Postos em construção: Mato Grosso do Sul e Estados de atuação', itens: ['Na Telemetria, em Postos em construção, já dá para escolher Mato Grosso do Sul (MS).', 'O Radar lê os avisos de licença de posto publicados no Diário Oficial do Estado de MS e nos diários das cidades (Querido Diário), e cruza com a base da ANP.', 'Postos em construção agora respeita os seus Estados de atuação: quem não é administrador vê só os Estados do próprio cadastro no seletor (com um só Estado monitorado, a tela já abre nele).'] },
  { v: 282, data: '2026-11-27', titulo: 'Sessão volta sozinha quando o navegador a apaga', itens: [
    'Quando o navegador apagava a sua sessão com o app aberto, você caía na tela de login mesmo com o acesso valendo. Agora o app confere com o servidor e, se o acesso ainda vale, devolve a sessão na hora, sem pedir a senha.',
    'Se a sessão cair por outro motivo (senha trocada, conta bloqueada, Sair tocado em outra aba), a tela de login continua explicando o que aconteceu.'
  ] },
  { v: 281, data: '2026-11-27', titulo: 'Quando a sessão cai, o app diz o motivo', itens: [
    'Se você for levado de volta para a tela de login sem ter tocado em Sair, a tela agora explica o que aconteceu: saída feita em outra aba do Shotgun, senha trocada, conta desativada, ou sessão apagada pelo navegador.',
    'Se isso acontecer, mande um print dessa tela para o administrador: o motivo ajuda a resolver de vez.'
  ] },
  { v: 280, data: '2026-11-27', titulo: 'Homologação de Boleto: E-mail do Gerente', itens: [
    'Ao lado do Nome e do Telefone do Gerente entrou o campo E-mail do Gerente, com as mesmas condições do telefone.',
    'Tocando num nome em "Contatos já informados", o e-mail dessa pessoa também é preenchido.'
  ] },
  { v: 279, data: '2026-11-27', titulo: 'Nome sugerido para loja', itens: [
    'No Pré TASK, bloco Posto simples: quando o Tipo da unidade é Loja, o nome sugerido vem como "Loja - Razão social" (antes era sempre "Posto - Razão social"). Trocar o Tipo entre Posto e Loja ajusta a sugestão, desde que o nome ainda seja o sugerido.'
  ] },
  { v: 278, data: '2026-11-27', titulo: 'Ícone do app sem o quadrado escuro', itens: [
    'No computador, o atalho do Shotgun instalado como app passa a mostrar só o S, com fundo transparente, sem o quadrado preto atrás.',
    'No celular o ícone continua com o fundo escuro, porque Android e iPhone exigem um ícone com fundo.',
    'Se o atalho não mudar sozinho em até um dia, desinstale o app e instale de novo pelo navegador.'
  ] },
  { v: 277, data: '2026-11-27', titulo: 'Qual Banco: dá para trocar o banco escolhido', itens: [
    'Depois de escolher um banco, clicar no campo (ou na setinha) abre a lista completa de novo, com o banco atual destacado, para trocar por outro.',
    'Digitando, a lista filtra pelo nome ou pelo código, sem ligar para acentos. Também dá para usar as setas e o Enter.'
  ] },
  { v: 276, data: '2026-11-27', titulo: 'Qual Banco com a lista da FEBRABAN', itens: [
    'No Pré TASK, o campo Qual Banco (e Banco ou adquirente do PIX) mostra a lista de bancos da FEBRABAN, com código e nome. Digite parte do nome ou o código para achar.',
    'Banco que não está na lista: marque "Outro banco (não está na lista)" e digite o nome.'
  ] },
  { v: 275, data: '2026-11-27', titulo: 'Menu do Pré TASK: ✓ só quando algo foi respondido; contato no topo do TEF / PIX', itens: [
    'No menu do Pré TASK, um item sem perguntas obrigatórias (como Homologação de Boleto) só mostra o ✓ depois que alguma pergunta é respondida. Antes de responder, aparece o círculo de pendente.',
    'Isso não muda o Salvar final: ele continua exigindo só os campos obrigatórios.',
    'No item TEF / PIX, o bloco Contato Cliente: TEF / PIX passou para o topo, antes de TEF e PIX.',
    'Qual Bandeira: a lista agora inclui a WATT e também as bandeiras cadastradas em Logos das Bandeiras. Uma bandeira nova cadastrada lá aparece na lista sem editar o campo. Vale no Pré TASK e na página de dados do cliente.',
    'No item Integração, a pergunta "Tem integração com APP de terceiros?" ganhou um bloco próprio, APP de terceiros. A resposta já dada continua lá.'
  ] },
  { v: 274, data: '2026-11-27', titulo: 'Contato do cliente em TEF / PIX', itens: [
    'No Pré TASK, o item TEF / PIX ganhou o bloco Contato Cliente: TEF / PIX, com nome, telefone / WhatsApp e e-mail de quem cuida do TEF e do PIX no cliente.',
    'Embaixo do nome aparecem os contatos já informados (responsável legal, financeiro, contato técnico, proposta, CRM): um toque preenche o nome, o telefone e o e-mail.'
  ] },
  { v: 273, data: '2026-11-27', titulo: 'TEF / PIX volta a ser um item só, com TEF e PIX separados dentro', itens: [
    'No Pré TASK, TEF / PIX volta a ser um item só no menu de Validação. Dentro dele, as informações ficam em dois blocos: TEF (TEF Fixo, PDV Móvel, Cartões Frota e adquirentes) e PIX (PIX integrado ao PDV, banco ou adquirente, tipo de chave e chave PIX).',
    'O que já tinha sido preenchido continua no lugar.'
  ] },
  { v: 272, data: '2026-11-27', titulo: 'TEF / PIX volta a ser um setor só', itens: [
    'No TASK, TEF / PIX volta a ser um módulo e um setor só, como antes da versão 271, com o processo "Configurar PIX" de novo dentro dele. O que foi lançado no módulo PIX nesse meio-tempo voltou para o TEF / PIX.',
    'Usuários e avisos do sino seguem o setor TEF / PIX de sempre: não precisa mudar nada no cadastro das pessoas.',
    'No Pré TASK, TEF e PIX continuam como dois itens separados no menu.'
  ] },
  { v: 271, data: '2026-11-27', titulo: 'TEF e PIX separados', itens: [
    'No Pré TASK, o item TEF / PIX virou dois: TEF, com os mesmos campos de antes (TEF Fixo, PDV Móvel, Cartões Frota e adquirentes), e PIX, que pergunta se o PIX é integrado ao PDV, o banco ou adquirente, o tipo de chave e a chave PIX. O que já tinha sido preenchido continua no TEF.',
    'No TASK, o módulo TEF / PIX também virou dois setores, TEF e PIX. O processo "Configurar PIX" passou para o PIX, com o andamento que já tinha. Quem era do setor TEF / PIX passa a ver os dois.',
    'Para o ADM: em Parâmetros Pré TASK, a seção PIX já aparece pronta para conferir e publicar. Em Usuários, marque ou desmarque o setor PIX de cada pessoa. Os avisos do sino do PIX chegam para quem tiver o setor PIX salvo no cadastro.'
  ] },
  { v: 270, data: '2026-11-27', titulo: 'Cadastro direto sem a aba Pré-Contrato', itens: [
    'No Pré TASK do cadastro direto, a aba Pré-Contrato saiu: os dados do contrato não se aplicam a esse cadastro e deixam de ser exigidos no Salvar final. Os blocos que ficam nas outras abas continuam valendo.',
    'Em blocos com dois e-mails, como o Financeiro, o segundo ganhou a opção "Usar o mesmo e-mail para nota fiscal": ele copia o e-mail do boleto e acompanha se você mudar.'
  ] },
  { v: 269, data: '2026-11-27', titulo: 'Contatos já informados como sugestão', itens: [
    'No Pré TASK, embaixo do nome do contato de blocos como Financeiro e Contato técnico, aparecem os contatos já informados antes: o responsável legal, o contador, os outros blocos, o contato da proposta e os contatos do lead no CRM. Um toque preenche o nome, o telefone e o e-mail do bloco.',
    'A página de dados que o cliente preenche faz o mesmo com os contatos que ele já digitou e com o contato da proposta.',
    'A explicação embaixo do CNPJ ficou mais curta: "Digite CNPJ para pesquisa automática".'
  ] },
  { v: 268, data: '2026-11-27', titulo: 'Cadastro direto: explicação embaixo do CNPJ e CPF copiado para o CFC', itens: [
    'No Pré TASK do cadastro direto, embaixo do CNPJ da empresa contábil aparece uma explicação: não há botão de pesquisar, porque ao digitar o CNPJ a busca na Receita é automática e preenche Nome da Empresa, E-mail e Telefone. Os sócios aparecem embaixo do Nome do contador para escolher com um toque.',
    'O CNPJ da empresa no Pré-Contrato também ganhou a explicação de que a pesquisa é automática e busca a Inscrição estadual.',
    'Consultar no CFC (embaixo do CRC) agora copia o CPF do contador, e não mais o nome. No site do CFC é só colar no campo do CPF. Sem o CPF preenchido, vai o nome. Vale também para a página de dados que o cliente preenche.'
  ] },
  { v: 267, data: '2026-11-27', titulo: 'Miniatura dos anexos de imagem', itens: [
    'No Pré TASK, os anexos de imagem (como o Logo da Filial) mostram a miniatura recortada nas bordas brancas, então o desenho ocupa o quadro mesmo quando a imagem tem muita margem. Tocar na miniatura abre a imagem inteira.',
    'Se a imagem não puder ser mostrada, aparece o ícone de arquivo em vez de um quadro vazio.'
  ] },
  { v: 266, data: '2026-11-27', titulo: 'Card em preparação sem status', itens: [
    'Na TASK, o card que ainda está "Em preparação" (Pré TASK incompleto) não mostra mais o status (Futuro, Em andamento…). O status aparece quando o card fica "Pronto para as equipes".'
  ] },
  { v: 265, data: '2026-11-27', titulo: 'Cadastro direto: pesquisa na Receita e na SEFAZ', itens: [
    'No Pré TASK do cadastro direto, o CNPJ da empresa já vem da Implantação e completa sozinho os campos vazios do Pré-Contrato: razão social, nome fantasia, endereço, cidade, UF e a Inscrição estadual (quando a Receita traz).',
    'Embaixo da Inscrição estadual há o botão Consultar na SEFAZ: ele copia o CNPJ e abre a consulta da SEFAZ do Estado da empresa. É só colar o CNPJ no site. Ao lado, Anexar cartão de contribuinte lê o PDF ou o print da consulta e preenche a IE.',
    'No bloco da empresa contábil, digitar o CNPJ da contabilidade preenche o Nome da Empresa, o E-mail e o Telefone pela Receita, e mostra os sócios para escolher o Nome do contador com um toque. O CRC ganhou o link Consultar no CFC, com o nome do contador já copiado.'
  ] },
  { v: 264, data: '2026-11-27', titulo: 'Cadastro direto só salva com o cliente identificado', itens: [
    'No Novo cadastro direto da TASK, o Salvar parcial agora pede o Tipo de Base e os dados que identificam o cliente: no Posto simples, o CNPJ e o Nome do Posto; na Central, o Nome da Central e o CNPJ de cada filial. O que falta fica marcado em vermelho na aba Implantação. Assim não aparecem mais cards "Sem nome" na TASK.',
    'No card da TASK, o botão de link ao lado da Data da base fica desligado até o link da base ser informado e salvo em Módulos › Implantação.',
    'Os cards da TASK ficaram mais curtos: a lista de módulos (Implantação, Homologação de Boleto, Pré Start…) fica escondida. Toque em "Mostrar módulos" para ver o andamento de cada um, e em "Ocultar módulos" para fechar. Pendências e processos parados continuam aparecendo no card.'
  ] },
  { v: 263, data: '2026-11-27', titulo: 'Pré TASK do cadastro direto: Pesquisar Cliente ANP', itens: [
    'No cadastro direto da TASK, o Pré TASK (aba Implantação) ganhou o botão Pesquisar Cliente ANP nos blocos Posto simples e Central. Serve para quando você não sabe o CNPJ.',
    'Posto simples: o posto escolhido preenche CNPJ, razão social e cidade da Unidade, e o Nome do Posto vem como "Posto - Razão social".',
    'Central: o posto escolhido entra na primeira filial ainda sem CNPJ. Se todas já estiverem preenchidas, uma nova filial é acrescentada com os dados.'
  ] },
  { v: 262, data: '2026-11-27', titulo: 'Pré TASK: Nome do Posto sugerido pelo CNPJ', itens: [
    'No Pré TASK, aba Implantação, bloco Posto simples: a Unidade (Filial, Tipo, CNPJ, Razão social e Cidade) agora vem antes do Nome do Posto.',
    'Ao digitar o CNPJ, o Nome do Posto já aparece preenchido como "Posto - Razão social" (por exemplo, "Posto - SALAMONI PETROLEO LTDA"). Dá para trocar à vontade.',
    'Se você já tinha escrito um nome próprio para o posto, ele não é trocado. Corrigir a razão social atualiza a sugestão, enquanto o nome ainda for o sugerido.'
  ] },
  { v: 261, data: '2026-11-27', titulo: 'Próximo contato atrasado some quando a demonstração já está marcada', itens: [
    'Na Agenda, o lembrete "Atrasado" do Próximo contato de um lead deixa de aparecer quando esse lead já tem uma demonstração marcada (ou reagendada) para depois daquela data.',
    'Embaixo de cada lembrete de Próximo contato há agora os botões Reagendar (escolhe a nova data) e Feito (marca o contato como feito, com nova data se quiser). Os dois deixam uma anotação no histórico do lead.'
  ] },
  { v: 260, data: '2026-11-27', titulo: 'Tela de entrada e links do cliente mais claros', itens: [
    'Na tela de entrada, os avisos de erro (senha errada, campo vazio, sem internet) agora aparecem em vermelho, numa caixa própria, e não se confundem com as instruções.',
    'Nos links que o cliente abre (aprovar a proposta, aceitar o contrato e preencher os dados), os botões reagem ao passar o mouse, o botão de anexar arquivo ficou no padrão das telas e as caixas de aviso (aprovada, erro, pendências) ficaram mais fáceis de ler.',
    'No tema escuro desses links, os títulos das seções e os botões principais passam a usar texto escuro, que fica mais legível sobre o rosa e o roxo.'
  ] },
  { v: 259, data: '2026-11-26', titulo: 'Demonstração: horário marcado × horário real', itens: [
    'Na tela Hoje, cada demonstração mostra o status: Agendada, Confirmada, Em andamento, Atrasada ou Realizada.',
    'Atrasada aparece sozinha quando o horário da demonstração já terminou e ninguém registrou o resultado. Em andamento aparece entre o início e o fim marcados.',
    'Ao marcar como Realizada, informe a hora em que a demonstração começou e quanto durou. O card mostra, por exemplo, "Começou às 15:30 (30 min de atraso)", e isso vai para o histórico do lead.',
    'Se alguém muda a data ou a hora de uma demonstração já agendada, o card mostra o horário anterior ("Marcada antes para 15:00") e a mudança fica anotada no histórico do lead. Uma demonstração reagendada mostra de qual data veio.'
  ] },
  { v: 258, data: '2026-11-26', titulo: 'Cartão de contribuinte mais confiável e aba do vendedor fecha ao salvar', itens: [
    'Dados para o contrato: o botão "Anexar cartão de contribuinte" foi refeito para abrir a escolha de arquivo em qualquer navegador. Também dá para arrastar o arquivo e soltar em cima do botão.',
    'Ao escolher o arquivo, ele aparece logo abaixo do botão e a Inscrição estadual é preenchida pela leitura.',
    'Quando o vendedor preenche os dados em nome do cliente (Pré-Contrato), a aba fecha sozinha depois de Salvar dados e volta para a proposta. Se o navegador não deixar fechar, aparece o link para voltar ao app.'
  ] },
  { v: 257, data: '2026-11-26', titulo: 'Status da demonstração direto na Agenda', itens: [
    'Cada demonstração na Agenda agora mostra o status (Agendada, Realizada, Reagendada, Cancelada…) e tem os botões Realizada, Reagendada e Cancelada logo abaixo do card. Realizada aparece a partir do dia da demonstração.',
    'Reagendada: o app abre uma demonstração nova com tudo igual à original (lead, online ou presencial, link ou endereço, duração, participantes e observações) e obriga a informar a nova data e hora. A original fica marcada como Reagendada, com a nova data no card.',
    'Cancelada: pede o motivo (opcional) e fica anotado no histórico do lead. As demonstrações canceladas e reagendadas continuam aparecendo na Agenda, mais apagadas, para você ver o que aconteceu.'
  ] },
  { v: 256, data: '2026-11-26', titulo: 'Cartão de contribuinte salvo sem extensão também é lido', itens: [
    'Dados para o contrato: ao anexar o cartão de contribuinte, a página descobre o tipo pelo conteúdo do arquivo, e não pelo nome. Um PDF ou print salvo sem extensão, ou a página da SEFAZ salva no navegador, agora é lido e preenche a Inscrição estadual na hora.',
    'Se o conteúdo não der para ler, mas o nome do arquivo trouxer o número da IE (como "Cartão Contribuinte Inscrição Estadual 141994762"), esse número é usado, com o aviso para conferir.'
  ] },
  { v: 255, data: '2026-11-26', titulo: 'CNPJ copiado ao consultar o SINTEGRA', itens: [
    'Dados para o contrato: ao tocar em "Consultar no SINTEGRA", o CNPJ da empresa vai copiado (só os números) antes de o site da SEFAZ abrir. No site, é só tocar no campo do CNPJ e colar.',
    'A mensagem mostra o CNPJ copiado. Se o navegador não deixar copiar, ela mostra o número para colar à mão. Sem CNPJ digitado, pede para preencher primeiro.'
  ] },
  { v: 254, data: '2026-11-26', titulo: 'Telefone do responsável legal já preenchido', itens: [
    'Dados para o contrato: quando o nome do Responsável legal (vindo do contrato social ou digitado) é o mesmo de um contato cadastrado na proposta ou no lead do CRM, o Telefone / WhatsApp dele já vem preenchido. Embaixo aparece de qual contato veio, para conferir.',
    'O campo continua editável: o que for digitado nele fica. Vale para links do Pré-Contrato gerados a partir desta versão.'
  ] },
  { v: 253, data: '2026-11-26', titulo: 'Cartão de contribuinte aceita qualquer arquivo', itens: [
    'Dados para o contrato: o botão "Anexar cartão de contribuinte" aceita agora qualquer tipo de arquivo. PDF e imagem continuam sendo lidos para preencher a Inscrição estadual. Os outros tipos ficam guardados nos anexos da proposta, e a IE é digitada à mão.'
  ] },
  { v: 252, data: '2026-11-26', titulo: 'Formulário aguarda a leitura do contrato social', itens: [
    'Dados para o contrato: enquanto o app lê o contrato social, os demais campos e o botão Enviar ficam bloqueados, com o aviso "Aguarde a leitura do contrato social terminar". Assim ninguém preenche um campo que a leitura vai sobrescrever logo depois.',
    'Tudo é liberado quando a leitura termina, achando os sócios ou não. Durante a leitura dá para trocar o arquivo ou marcar "Não tenho disponível agora", que também libera os campos na hora.'
  ] },
  { v: 251, data: '2026-11-26', titulo: 'Regime Tributário só no Pré TASK', itens: [
    'Dados para o contrato: o cliente não precisa mais escolher o Regime Tributário. Se ele anexar o cartão de contribuinte ou pesquisar o CNPJ, o regime encontrado segue junto com os dados, sem aparecer na tela.',
    'Pré TASK, aba Implantação: o Regime Tributário passou a ser exigido aqui. Ele abre preenchido pelo cartão de contribuinte ou pela Receita Federal, com a origem indicada embaixo, para conferir.'
  ] },
  { v: 250, data: '2026-11-26', titulo: 'Cartão de contribuinte preenche a Inscrição Estadual', itens: [
    'Página de dados para o contrato: embaixo da Inscrição estadual tem o botão "Anexar cartão de contribuinte". O cliente anexa o PDF ou o print da consulta do SINTEGRA/SEFAZ e a página lê o documento no próprio aparelho.',
    'A Inscrição estadual (ou ISENTO) já vem preenchida, e o Regime Tributário também quando o cartão diz Simples Nacional, MEI, Lucro Presumido ou Real. Se o cartão for de outro CNPJ, a página avisa e não preenche.',
    'O cartão fica salvo nos anexos da proposta, junto com os outros documentos, e aparece no Pré TASK e na TASK.'
  ] },
  { v: 249, data: '2026-11-26', titulo: 'Cidade / UF na Agenda', itens: [
    'Agenda: nas visões Semana, Dia e Próximas, cada demonstração e cada lembrete de Próximo contato mostra a Cidade / UF do cliente logo abaixo do nome da empresa.',
    'Se o cadastro do lead não tiver cidade, o item fica como antes.'
  ] },
  { v: 248, data: '2026-11-26', titulo: 'Sócios lidos também em contrato escaneado junto com o requerimento', itens: [
    'Dados para o contrato: quando o PDF do contrato social mistura páginas digitais (como o requerimento da Junta) com páginas escaneadas, o app agora lê as páginas escaneadas uma a uma e encontra os sócios. Antes ele achava que o PDF inteiro tinha texto e pulava a leitura das imagens.',
    'Se o texto do PDF não trouxer nenhum sócio, o app lê todas as páginas como imagem antes de desistir. Pode levar alguns minutos, e a tela mostra a página que está sendo lida.'
  ] },
  { v: 247, data: '2026-11-26', titulo: 'Regime Tributário no Pré TASK', itens: [
    'Pré TASK, aba Implantação: o Regime Tributário informado pelo cliente nos dados para o contrato agora aparece no bloco Base, já preenchido.',
    'É o mesmo campo do Pré-Contrato: corrigir aqui corrige lá também, com o registro de quem alterou. Se o cliente não informou (contratos antigos), o Pré TASK sugere o regime pela Receita Federal, para conferir.'
  ] },
  { v: 246, data: '2026-11-26', titulo: 'Cidade / UF nos avisos e na tela Hoje', itens: [
    'Tela Hoje: em Demonstrações de hoje e na lista do próximo passo de cada proposta, a Cidade / UF do cliente aparece logo depois do nome da empresa.',
    'Sino: os avisos de demonstração (agendada para você, hoje e registrar resultado) e de proposta aceita também mostram a Cidade / UF. Se o cadastro não tiver cidade, o aviso fica como antes.'
  ] },
  { v: 245, data: '2026-11-26', titulo: 'Link para achar a Inscrição Estadual', itens: [
    'Página de dados para o contrato: abaixo do campo Inscrição estadual aparece o link "Consultar no SINTEGRA". Depois de pesquisar o CNPJ, ele abre direto a consulta da SEFAZ do Estado da empresa.',
    'Serve para quando a busca do CNPJ não traz a IE, o que é comum em empresa aberta há pouco tempo: as bases públicas gratuitas demoram a receber esse dado.'
  ] },
  { v: 244, data: '2026-11-26', titulo: 'Contrato social ao lado do formulário', itens: [
    'Dados para o contrato: ao tocar na miniatura do contrato social, o documento agora abre ao lado do formulário (no computador) ou na parte de cima da tela (no celular). Dá para ler o documento e preencher os campos ao mesmo tempo, sem fechar a visualização.',
    'No painel do documento tem zoom (− e +, tocar na porcentagem volta a ajustar à largura) e todas as páginas e fotos enviadas em sequência. Arraste a borda colorida para aumentar ou diminuir o painel. No celular, Recolher deixa só a barra de cima.',
    'Quem prefere o jeito antigo toca em Tela cheia, e o aparelho lembra a escolha.'
  ] },
  { v: 243, data: '2026-11-26', titulo: 'Cidade / UF nos cards do funil', itens: [
    'CRM → Funil de vendas: cada card de lead e de proposta mostra agora a Cidade / UF do cliente logo abaixo do nome da empresa, em todas as colunas.',
    'Nas listas de Leads e de Clientes a cidade aparece no mesmo formato. Se o cadastro não tiver cidade, o card fica como antes.'
  ] },
  { v: 242, data: '2026-11-26', titulo: 'Postos em construção em Goiás', itens: [
    'Telemetria → Postos em construção: o Estado agora tem também Goiás (GO), com os mesmos filtros de Cidade, mapa, lista, alertas e fontes.',
    'Em Goiás o Radar lê o Boletim Ambiental da SEMAD (pedidos e licenças de posto do Estado), os avisos de licença das prefeituras no Diário Oficial do Estado, os diários dos municípios (AGM e FGM) e os diários próprios das cidades (Querido Diário). No Boletim da SEMAD o município e o CNPJ não aparecem: ficam como pendente de confirmação.'
  ] },
  { v: 241, data: '2026-11-26', titulo: 'Postos em construção: licenças de Porto Alegre no RS', itens: [
    'Telemetria → Postos em construção, Estado RS: o Radar passa a ler também a consulta pública de licenças ambientais da Prefeitura de Porto Alegre e mostra as licenças de posto de combustível emitidas lá (LP e LI entram como novo posto).',
    'A fonte aparece na lista de fontes do RS. Porto Alegre emite poucas licenças de posto, então os achados devem ser raros.'
  ] },
  { v: 240, data: '2026-11-26', titulo: 'Atalhos de prazo no Próximo contato', itens: [
    'CRM → ficha do lead, em Negociação: embaixo de Próximo contato agora tem os botões 7 dias, 15 dias, 30 dias e 60 dias. Um toque marca a data de hoje mais esse prazo, e o botão fica destacado.',
    'A data continua editável à mão. Passando o dedo ou o mouse sobre o botão aparece a data que ele vai marcar.'
  ] },
  { v: 239, data: '2026-11-26', titulo: 'Postos novos da ANP no sino', itens: [
    'O sino de notificações agora avisa quando entram postos novos na base da ANP, todo dia, só nos seus Estados de atuação (os mesmos dos filtros do CRM). Vem um aviso por Estado e por dia, com os nomes dos postos e a cidade.',
    'Tocar no aviso abre Telemetria → Telemetria ANP já filtrada no Estado. Se mais postos entram no mesmo dia, o aviso volta como não lido. Quem não tem Estado de atuação marcado não recebe esses avisos.'
  ] },
  { v: 238, data: '2026-11-25', titulo: 'Agenda de demonstrações', itens: [
    'Novo item Agenda no menu, logo depois de Hoje. Nele você marca as demonstrações do sistema, sempre ligadas a um lead do CRM.',
    'Toque em + Agendar demonstração, escolha o lead (ou cadastre um novo ali mesmo), a data, a hora, a duração, se é online (com o link da reunião) ou presencial (o endereço vem do lead) e quem do cliente vai participar.',
    'Três jeitos de ver: Semana, Dia e Próximas. Os Próximos contatos dos leads também aparecem como lembrete, e os atrasados ficam em vermelho. Para esconder, desmarque Próximos contatos.',
    'Se você já tiver outra demonstração no mesmo horário, o app avisa antes de salvar.',
    'No CRM, a ficha do lead ganhou o bloco Demonstrações, com o botão para agendar, e o card do lead no funil mostra a data da próxima demonstração.',
    'Andamento: abra a demonstração e marque Cliente confirmou, Realizada, Não compareceu, Remarcar ou Cancelar. Tudo fica anotado no histórico do lead.',
    'Ao marcar Realizada, escolha o resultado: Quer proposta (o app oferece Gerar proposta), Vai pensar (marca o próximo contato) ou Sem interesse (o lead vai para Perdido). O lead em aberto passa para Qualificado no funil.',
    'Demonstração que já passou sem resultado aparece com o aviso Registrar resultado, na Agenda e no lead.',
    'Sino: quem apresenta recebe um aviso quando outra pessoa agenda uma demonstração no lead dele, um lembrete no dia ("Demonstração hoje às 14:00") e, depois do horário, o pedido para registrar como foi. Tocar no aviso abre a demonstração.',
    'Tela Hoje: as demonstrações do dia e as que ficaram sem resultado aparecem no topo, com o botão Abrir ou Registrar resultado.',
    'Depois de agendar ou remarcar, e dentro de cada demonstração: Confirmar pelo WhatsApp abre a conversa com o participante com a mensagem pronta (dia, hora, duração e o link ou o endereço), e Adicionar ao Google Agenda cria o evento já preenchido, convidando os participantes que têm e-mail.'
  ] },
  { v: 235, data: '2026-11-24', titulo: 'Postos em construção em Sergipe, Pará, Tocantins e Rondônia', itens: [
    'Telemetria → Postos em construção: o Estado agora tem também Sergipe (SE), Pará (PA), Tocantins (TO) e Rondônia (RO), com os mesmos filtros de Cidade, mapa, lista, alertas e fontes.',
    'No Pará o Radar lê os processos de licenciamento de posto na consulta pública da SEMAS-PA e as licenças publicadas pelas prefeituras no Diário dos Municípios (FAMEP). Nos processos da SEMAS o município, o CNPJ e o endereço não aparecem: ficam como pendente de confirmação.',
    'Em Rondônia e Sergipe entram os diários dos municípios (AROM e Sergipe) e, nos quatro Estados, os diários próprios das cidades (Querido Diário). Os sites da ADEMA (SE), do NATURATINS (TO) e da SEDAM (RO) recusam acesso de fora do Brasil e aparecem como não monitorados.'
  ] },
  { v: 234, data: '2026-11-24', titulo: 'Pré Start, Start e Pós Start como módulos próprios', itens: [
    'No TASK, Pré Start, Start e Pós Start deixaram de ser etapas dentro de Implantação e viraram módulos principais, cada um com a sua liberação.',
    'Liberação padrão: Pré Start quando "Liberar a base" (Implantação) é finalizado, Start quando "Agendar o start com o cliente" (Pré Start) é finalizado e Pós Start quando "Aceite do cliente" (Start) é finalizado. O administrador muda em Administração → Parâmetros Módulos TASK.'
  ] },
  { v: 233, data: '2026-11-24', titulo: 'Módulos do TASK com menu próprio', itens: [
    'Administração ganhou o item "Parâmetros Módulos TASK": é ali que ficam agora os módulos do TASK, quando cada um é liberado para a equipe, as responsabilidades do setor e as seções e campos de cada módulo.',
    'Parâmetros Pré TASK ficou só com o formulário do Pré TASK e os Logos das Bandeiras. Nada muda nos módulos já publicados.'
  ] },
  { v: 232, data: '2026-11-24', titulo: 'Setor de Validação nas seções do Pré TASK', itens: [
    'Administração → Parâmetros Pré TASK e Parâmetros Pré-Contrato: cada seção ganhou o campo "Setor de Validação", que escolhe onde ela aparece no Pré TASK: item próprio no menu, dentro de Status e datas, de Implantação ou de outra seção (ex.: TEF / PIX, Integração).',
    'No Pré-Contrato, o campo aparece nas seções que têm campos marcados "Pré TASK". A seção de Dados bancários para boleto já vem apontando para TEF / PIX. Depois de escolher, toque em Salvar e publicar.'
  ] },
  { v: 231, data: '2026-11-24', titulo: 'Pré TASK já vem marcado pela proposta e pela ANP', itens: [
    'No Pré TASK, a seção TEF / PIX já abre com Sim em TEF Fixo quando a proposta aceita tem item de TEF, e com Sim em PDV Móvel quando tem item de PDV Móvel. Cartões Frota fica marcado quando houver item de frota.',
    'Embaixo do campo aparece "Preenchido pela Proposta" com o item que deu origem. Sem o item, o campo continua em branco (não marca Não sozinho) e tudo segue editável.',
    'Na seção Integração, "Posto é Bandeirado?" vem da base da ANP pelo CNPJ do posto (na Central, de cada filial): com bandeira já marca Sim e preenche a bandeira; bandeira branca marca Não.',
    'Cada seção do Pré-Contrato com campos marcados "Pré TASK" (ex.: Dados da empresa contábil e do contador, Financeiro) agora aparece como item próprio no menu do Pré TASK, com o título da seção, em vez de tudo junto em "Dados complementares". A seção de Dados bancários para homologação de boleto entra dentro de TEF / PIX, mantendo o Sim/Não que abre os campos.'
  ] },
  { v: 230, data: '2026-11-24', titulo: 'Pesquisar na ANP: só as bandeiras que existem', itens: [
    'No painel Pesquisar na ANP, o filtro Bandeira agora lista só as bandeiras dos postos do estado e da cidade escolhidos, com quantos postos cada uma tem. Trocou a cidade, a lista de bandeiras se atualiza sozinha.'
  ] },
  { v: 229, data: '2026-11-24', titulo: 'Filtros na lista de revendas', itens: [
    'Administração → Revendas: acima das revendas cadastradas agora tem filtros por Estado de atuação e por Gerente de revenda (inclusive "Sem estado" e "Sem gerente").',
    'Os filtros se combinam, o contador mostra quantas revendas aparecem do total, e "Limpar filtros" volta a mostrar todas.'
  ] },
  { v: 228, data: '2026-11-24', titulo: 'Pesquisar na ANP: cidade pelo nome', itens: [
    'No painel Pesquisar na ANP (Novo lead, Nova proposta e Novo cadastro da TASK), o filtro Cidade virou um campo de digitar. Escreva parte do nome, sem se preocupar com acento ou maiúscula, e a lista de postos já filtra enquanto você digita.',
    'Abaixo do campo aparecem as cidades do estado que batem com o que você digitou, com quantos postos cada uma tem. Clique numa delas, ou use as setas e Enter, para ver só os postos dessa cidade.'
  ] },
  { v: 227, data: '2026-11-24', titulo: 'Templates e referências no cadastro da revenda', itens: [
    'Cada revenda agora tem os próprios Templates de proposta e a própria lista de Referências (página 2 do PDF). O administrador edita em Administração → Revendas, nos botões Editar templates e Editar referências.',
    'O gerente da revenda edita os dois em Parâmetros Proposta → Valores de base, e eles valem na hora para a equipe dele, sem precisar publicar. "Usar os gerais" volta para a lista geral.',
    'Os Templates e Referências de Parâmetros Proposta continuam valendo para quem não tem revenda.',
    'No bloco Logo da revenda tem a opção "Não vincular logo da revenda nas propostas". Marcada, os PDFs da revenda saem só com o logo principal, mesmo com logo cadastrado.'
  ] },
  { v: 226, data: '2026-11-24', titulo: 'Dados do vendedor vêm do cadastro', itens: [
    'Parâmetros Proposta: saiu o bloco Seus dados (Nome, Telefone e E-mail). O cabeçalho do PDF já usa o nome, o telefone e o e-mail do cadastro de cada usuário, ajustados pelo administrador em Usuários.',
    'No lugar fica só o Logo do PDF, para o administrador.'
  ] },
  { v: 225, data: '2026-11-24', titulo: 'Valores de base e logo no cadastro da revenda', itens: [
    'O logo da revenda, que sai no cabeçalho do PDF ao lado do logo principal, agora fica no cadastro de cada revenda. O PDF usa o logo da revenda do vendedor; quem não tem revenda sai só com o logo principal.',
    'Administração → Revendas: cada revenda agora tem os seus Valores de base (deslocamento em R$ por km, validade da condição, limites de porte por tancagem e bases de deslocamento). Campo vazio segue o valor geral.',
    'O gerente da revenda ajusta esses valores e o logo em Parâmetros Proposta → Valores de base, e eles valem na hora para a equipe dele, sem precisar publicar.',
    'Os Valores de base em Parâmetros Proposta do administrador continuam valendo para quem não tem revenda.',
    'Tela Hoje do gerente da revenda: além das próprias, mostra os próximos passos das propostas de todos os usuários da revenda, com o nome do vendedor e o botão Ver proposta. "Só as minhas" volta a mostrar só as dele.'
  ] },
  { v: 224, data: '2026-11-24', titulo: 'Dados Primários agora se chama Pré-Contrato', itens: [
    'O passo 2 da proposta (antes "Dados Primários") passou a se chamar Pré-Contrato: nos passos da proposta, no quadro por etapa, no Pré TASK, nos cards do TASK e nos avisos.',
    'Administração → Parâmetros Pré-Contrato é a antiga aba Parâmetros Dados Primários. Os botões de link agora dizem "Copiar link do Pré-Contrato".',
    'Nada muda nos dados: tudo o que os clientes já enviaram continua no mesmo lugar.'
  ] },
  { v: 223, data: '2026-11-24', titulo: 'Correção: menus e usuário sumindo', itens: [
    'O app às vezes abria só com Nova proposta e Administração, sem o usuário. A causa era um dado com problema guardado no aparelho (de uma proposta em edição ou dos parâmetros), que travava a abertura antes do login.',
    'Agora o app limpa esses dados antes de usar e, se mesmo assim algo falhar, volta ao padrão só aquela parte e continua abrindo com login e menus. Os parâmetros voltam da nuvem quando você entra.'
  ] },
  { v: 222, data: '2026-11-24', titulo: 'Filtros na lista de usuários', itens: [
    'Administração → Usuários: acima da lista de usuários cadastrados agora tem filtros por Revenda (inclusive "Sem revenda"), Estado de atuação e Perfil (Vendedor, TASK, Administrador ou Gerente de revenda).',
    'Os filtros se combinam, o contador mostra quantos usuários aparecem do total, e "Limpar filtros" volta a mostrar todos.'
  ] },
  { v: 221, data: '2026-11-24', titulo: 'Aceite do contrato já preenchido', itens: [
    'Na página de aceite do contrato, nome, CPF e cargo do representante já vêm preenchidos com os dados informados antes: o responsável legal do link de dados ou, sem ele, quem aprovou a proposta.',
    'O cliente confere e pode trocar tudo, se quem for aceitar for outra pessoa.',
    'Contratos gerados antes desta versão também trazem o nome e o CPF que aparecem no texto do contrato.'
  ] },
  { v: 220, data: '2026-11-24', titulo: 'Templates de proposta mais legíveis', itens: [
    'Parâmetros Proposta → Templates de proposta: licenças e mensalidades ficam uma embaixo da outra, com a descrição inteira, o preço e a quantidade sempre visíveis, no computador e no celular.'
  ] },
  { v: 219, data: '2026-11-23', titulo: 'Link de dados do cliente mais simples', itens: [
    'O link de dados que o cliente preenche não pede mais a "Data desejada para a implantação". O bloco Operação, que só tinha esse campo para o cliente, saiu da tela.',
    'O contrato passa a dizer que a licença será instalada em data a ser combinada entre as partes. Propostas antigas que já tinham a data continuam com ela no contrato.',
    'A data do Start continua sendo definida na Pré TASK.',
    'Contrato social: novo botão "Não tenho disponível agora, vou lançar as informações manualmente". Com ele marcado, o arquivo deixa de ser obrigatório e o cliente preenche os dados do representante legal à mão. No Responsável legal aparecem os sócios que constam no CNPJ (Receita Federal) para o cliente marcar quem vai assinar, e o nome já é preenchido. A proposta registra que o contrato social não foi enviado.'
  ] },
  { v: 218, data: '2026-11-23', titulo: 'Templates de proposta', itens: [
    'Nova proposta: no topo da tela há uma fileira de templates (Posto Simples, Loja Simples, Posto + Loja e Central). Escolha um e as licenças e mensalidades são preenchidas com os itens dele. Depois é só ajustar.',
    'Se a proposta já tiver itens, o app pede um segundo toque para confirmar a troca.',
    'Administração → Parâmetros Proposta → Templates de proposta: o administrador escolhe os itens do catálogo e a quantidade de cada template, cria templates novos e publica para a equipe.'
  ] },
  { v: 217, data: '2026-11-23', titulo: 'Cadastro de revendas', itens: [
    'Administração → Revendas (só o administrador): cadastre cada revenda com o nome, os estados de atuação, o gerente e os usuários que fazem parte dela. Cada usuário pertence a uma revenda só, e a tela Usuários também mostra e troca a revenda de cada um.',
    'O gerente da revenda ganha o menu Administração → Parâmetros Proposta: ajusta preços, textos e referências e clica em Publicar para a revenda. Só os usuários da revenda dele recebem esses valores; quem não tem revenda continua com os parâmetros gerais.',
    'Na tela Revendas o administrador vê quando o gerente publicou os parâmetros da revenda e pode voltar a revenda para os parâmetros gerais.'
  ] },
  { v: 216, data: '2026-11-23', titulo: 'Itens da aprovação em blocos separados', itens: [
    'Na página de aprovação que o cliente abre pelo link, Licenças e Mensalidades agora ficam em blocos separados, cada um com cabeçalho e total em destaque.',
    'Novo bloco Deslocamento da implantação: mostra os km rodados (com a rota ida e volta), o valor por km e o total. Em implantação remota aparece "Sem custo".'
  ] },
  { v: 215, data: '2026-11-23', titulo: 'Itens da proposta na página de aprovação', itens: [
    'A página que o cliente abre pelo link para aprovar a proposta agora mostra, abaixo dos totais, a lista dos itens: cada licença e cada mensalidade com quantidade, preço e total, igual ao PDF.',
    'Itens isentos aparecem com o valor riscado e o prazo da isenção. Itens ocultos na proposta continuam fora da lista.'
  ] },
  { v: 214, data: '2026-11-23', titulo: 'Postos em construção em São Paulo', itens: [
    'Telemetria → Postos em construção: São Paulo (SP) já pode ser escolhido no filtro de Estado, com o filtro de Cidade.',
    'Em SP o Radar lê o Diário Oficial do Estado: as licenças e os pedidos de licença de posto que a CETESB publica ali, o parecer técnico levado ao CONSEMA e as publicações de empresas e prefeituras. Compras de combustível e contratos ficam de fora.',
    'A CETESB só publica no Diário os licenciamentos com estudo de impacto, então em SP aparecem poucos casos por essa fonte. Os diários das prefeituras entram pelo Querido Diário assim que a API dele voltar a responder.',
    'O portal da CETESB não aceita consulta automática e o e-CETESB exige login, por isso aparecem na tela como fonte não monitorada.'
  ] },
  { v: 213, data: '2026-11-23', titulo: 'Telefone do cadastro sem sugestões', itens: [
    'No cadastro novo, o campo Telefone / WhatsApp não sugere mais números salvos no aparelho nem mostra o botão de contatos. A pessoa digita o celular com DDD e o app formata sozinho.'
  ] },
  { v: 212, data: '2026-11-23', titulo: 'Selfie do cadastro só aceita um rosto de verdade', itens: [
    'No primeiro acesso, a selfie agora confere o rosto antes de liberar o "Tirar foto": precisa ter uma pessoa só, com o rosto dentro do oval e de frente para a câmera. O oval fica laranja quando o rosto está no lugar e verde quando a foto pode ser tirada.',
    'Para provar que é uma pessoa de verdade, o app pede para piscar os olhos. Foto impressa ou na tela de outro celular não passa.',
    'A opção "Enviar uma foto" só aparece quando a câmera não abre, e a foto enviada também precisa mostrar um rosto, inteiro e de frente.'
  ] },
  { v: 211, data: '2026-11-23', titulo: 'Cadastro novo pede o telefone / WhatsApp', itens: [
    'Quem entra pela primeira vez e cria o próprio cadastro agora informa o celular com DDD (o WhatsApp). O campo já formata o número e, no celular, sugere os números salvos na conta Google do aparelho.',
    'O telefone chega junto com o pedido de acesso e aparece em Administração > Usuários, pronto para sair nas propostas.'
  ] },
  { v: 210, data: '2026-11-23', titulo: 'Novo cadastro do TASK pede os dados obrigatórios do Pré TASK', itens: [
    'No TASK, o "+ Novo cadastro" agora exige os mesmos dados obrigatórios do Pré TASK de uma proposta, incluindo o Pré-Contrato e os Dados complementares. O Salvar final só libera com tudo preenchido; o Salvar parcial continua guardando o card em "Em preparação".',
    'O Pré-Contrato aparece logo abaixo de Implantação e já vem com o CNPJ, a razão social, a cidade e o CEP do posto informado. Proposta e contrato continuam opcionais nesse cadastro.'
  ] },
  { v: 209, data: '2026-11-23', titulo: 'Excluir usuário apaga a conta de vez', itens: [
    'Em Administração > Usuários, o botão Excluir agora também apaga a conta da pessoa no Firebase, sem você precisar abrir o console. O acesso continua sendo cortado na hora; a conta some do Firebase em até 1 hora.',
    'Se precisar cadastrar o mesmo e-mail de novo depois, é só usar o cadastro normal.'
  ] },
  { v: 208, data: '2026-11-23', titulo: 'Conversão de Dados logo abaixo da Base', itens: [
    'No Pré TASK, aba Implantação, o bloco Conversão de Dados agora fica logo abaixo do bloco Base, antes do Posto simples ou da Central. No TASK, os dados aparecem na mesma ordem.'
  ] },
  { v: 207, data: '2026-11-23', titulo: 'Novo fluxo até o TASK pronto e Módulos por equipe', itens: [
    'Toda proposta agora tem um lead no CRM. Se a proposta foi feita direto, sem vir de um lead, o app cria o lead sozinho (origem "Proposta direta"). Se já existe lead com o mesmo CNPJ, ele é aproveitado.',
    'No TASK, o "+ Novo cadastro" (perfis TASK e Administrador) abre o Pré TASK completo. Proposta, Pré-Contrato e contrato não são obrigatórios nesse cadastro direto, e dá para vincular uma proposta aprovada depois.',
    'Cada card do TASK mostra por onde o cliente entrou (Veio de Lead, Veio de Proposta ou Cadastro direto) e se está "Em preparação" ou "Pronto para as equipes". Há uma aba nova, Em preparação, com os cards que ainda têm o Pré TASK incompleto.',
    'Módulos: cada equipe só começa quando o módulo dela é liberado. A Implantação libera quando o TASK fica pronto; TEF / PIX, Homologação de Boletos, Integração e Conciliação, quando a Implantação finaliza "Criar a base"; o Pós-vendas, no encerramento da implantação. O setor recebe aviso no sino. O administrador pode liberar na hora e mudar a ordem em Parâmetros Pré TASK > Módulos do TASK.',
    'Pendências: registre o que está faltando, com quem está (cliente, banco, adquirente, bandeira…) e o prazo. Ligada a um processo, ela deixa o processo Parado até ser resolvida. Pendência com o cliente tem o atalho Cobrar no WhatsApp.',
    'Diário: cada módulo guarda o histórico com quem fez e quando (status, liberações, pendências) e aceita anotações livres.',
    'Novo módulo Pós-vendas, e o botão Minhas tarefas agora separa a fila do setor em Com pendência, Atrasados, Em andamento, Liberados e Aguardando liberação.'
  ] },
  { v: 206, data: '2026-11-23', titulo: 'Pesquisar na ANP no Novo cadastro da TASK', itens: [
    'No Novo cadastro da TASK, aba Posto, apareceu o botão Pesquisar na ANP, no topo. Serve para quando você não sabe o CNPJ do posto.',
    'Filtre por nome, estado, cidade e bandeira e clique no posto: o app preenche CNPJ, razão social, cidade e UF, e sugere o nome do cadastro. E-mail e telefone vêm da Receita, quando houver.'
  ] },
  { v: 205, data: '2026-11-23', titulo: 'Cada setor do TASK explica pelo que é responsável', itens: [
    'Ao abrir os Módulos de um card no TASK, cada setor (Implantação, Pré Start, Start, Pós Start, Homologação de Boletos, TEF / PIX, Integração e Conciliação) mostra no topo um quadro com as responsabilidades e atribuições dele.',
    'O administrador ajusta esse texto em Parâmetros Pré TASK > Módulos do TASK, no campo Responsabilidades do setor de cada módulo, e publica.'
  ] },
  { v: 204, data: '2026-11-23', titulo: 'Propostas dentro do CRM', itens: [
    'As propostas agora ficam no CRM, num bloco abaixo do funil de vendas. Tudo continua igual: quadro por etapa, lista, busca e filtro.',
    'O item Propostas saiu do menu lateral. Abra o CRM e role a tela até o bloco Propostas.',
    'Os atalhos do painel Hoje, do sino de notificações e dos cards do CRM levam direto ao bloco Propostas.'
  ] },
  { v: 203, data: '2026-11-22', titulo: 'O app lembra o seu tema claro ou escuro', itens: [
    'O tema que você escolher no botão de sol e lua, no cabeçalho, fica guardado no seu usuário. Se fechou o app no escuro, ele abre no escuro; se fechou no claro, abre no claro.',
    'Vale em todos os aparelhos em que você entrar com o seu e-mail, e cada pessoa que usa o mesmo aparelho tem o seu próprio tema.'
  ] },
  { v: 202, data: '2026-11-22', titulo: 'Correção: menus e usuário sumindo depois de uma atualização', itens: [
    'Logo depois de uma atualização, o app às vezes abria sem o usuário e só com Nova proposta e Administração. Corrigido: se algum arquivo não chegar, o app usa a cópia guardada no aparelho.',
    'Se mesmo assim o app não carregar por completo, aparece um aviso com o botão Recarregar o app.'
  ] },
  { v: 201, data: '2026-11-22', titulo: 'Correção: Salvar proposta', itens: [
    'O botão Salvar proposta dava "permission-denied". Agora a proposta é salva e fica como Pendente de envio.'
  ] },
  { v: 200, data: '2026-11-22', titulo: 'Correção: menus e usuário sumindo depois da atualização', itens: [
    'Em alguns aparelhos, logo depois da versão 199, o menu mostrava só Nova proposta e Administração e o nome do usuário não aparecia. Corrigido.'
  ] },
  { v: 199, data: '2026-11-22', titulo: 'Salvar a proposta para enviar depois', itens: [
    'Nova proposta → Envio para aprovação: novo botão "Salvar proposta". Ele guarda a proposta sem enviar ao cliente.',
    'A proposta salva aparece na aba Propostas como "Pendente de envio", no painel Hoje como "Enviar a proposta ao cliente" e no funil do CRM, na nova coluna "Pendente de envio".',
    'Para enviar depois, abra o card na aba Propostas e use "Enviar pelo WhatsApp" ou "Copiar link da proposta". Na hora ela passa para "Aguardando aprovação".',
    'Também dá para abrir a proposta pendente no formulário, ajustar o que precisar e enviar: a versão nova entra no lugar da pendente.',
    'Novo filtro "Pendentes de envio" na aba Propostas.'
  ] },
  { v: 198, data: '2026-11-22', titulo: 'Pré-Contrato só com o que o contrato precisa', itens: [
    'O link do Pré-Contrato ficou mais curto: o cliente informa só o que entra no contrato (CNPJ, razão social, dados e endereço do responsável legal e o contrato social).',
    'Os demais dados (nome fantasia, inscrição estadual, telefone comercial, regime tributário, contabilidade, financeiro, dados bancários e observações) passaram para a Pré TASK, no novo item "Dados complementares", e o vendedor completa ali.',
    'Bandeira, sistema atual, certificado digital e logo saíram do link do cliente porque a Pré TASK já pede esses dados.',
    'Processos que já existem não perdem nada: o que o cliente já tinha enviado aparece preenchido nos Dados complementares.',
    'Administração → Parâmetros Pré-Contrato: nova coluna "Pré TASK" para escolher, campo a campo, o que o cliente preenche e o que fica para o vendedor.'
  ] },
  { v: 197, data: '2026-11-22', titulo: 'Postos em construção no Paraná e filtro de Cidade', itens: [
    'Telemetria → Postos em construção: o Paraná (PR) já pode ser escolhido no filtro de Estado.',
    'No PR o Radar lê as licenças ambientais de posto que o IAT (Instituto Água e Terra) concede e publica no Diário Oficial do Estado: Licença Prévia, de Instalação, de Operação, ampliações e renovações, com empresa, endereço, município e número da licença.',
    'Novo filtro de Cidade ao lado do Estado. Ele vale para a visão geral, a lista, o mapa, os documentos e os alertas.',
    'O Diário Oficial não traz o CNPJ: quando o Radar acha o posto na base da ANP, o CNPJ aparece marcado como vindo de lá. O que não aparece no documento fica como "pendente de confirmação".'
  ] },
  { v: 196, data: '2026-11-22', titulo: 'Postos em construção em Santa Catarina', itens: [
    'Telemetria → Postos em construção: Santa Catarina (SC) já pode ser escolhida no filtro de Estado.',
    'Em SC o Radar lê os pedidos de licença ambiental feitos às prefeituras (consulta pública do CIGA SINFAT), as licenças publicadas no Diário Oficial dos Municípios (DOM/SC) e os diários próprios das cidades (Querido Diário).',
    'Os pedidos aparecem ainda no protocolo, com empresa, CNPJ, endereço, número do processo e fase. Cada registro leva o link da consulta ou da publicação original.'
  ] },
  { v: 195, data: '2026-11-22', titulo: 'Postos em construção no Rio Grande do Sul', itens: [
    'Telemetria → Postos em construção: o Rio Grande do Sul (RS) já pode ser escolhido no filtro de Estado.',
    'O Radar do RS procura licenças de postos publicadas no Diário Oficial dos Municípios (FAMURS), no Diário Oficial do Estado e nos diários próprios das cidades (Querido Diário), cruza com a base da ANP e mostra empreendimentos, mapa, documentos e alertas, como no MT.',
    'No RS os pedidos de licença de posto quase não saem nos diários oficiais, então a lista deve começar pequena. Em Fontes e execuções dá para ver o que cada fonte trouxe.',
    'Cada registro traz o link do documento original. O que não aparece no documento fica como "pendente de confirmação".'
  ] },
  { v: 194, data: '2026-11-22', titulo: 'Menu em nova ordem', itens: [
    'O menu (lateral no computador e abas no celular) agora segue a ordem: Hoje, CRM, Propostas, TASK, Telemetria e Administração.'
  ] },
  { v: 193, data: '2026-11-22', titulo: 'Ícone do app: reinstale para ver o S', itens: [
    'O app instalado passa a ser reconhecido como um app novo, com o ícone do S. Para trocar o ícone antigo: desinstale o Shotgun (clique com o botão direito no atalho ou nas configurações do navegador) e instale de novo pelo botão Instalar app ou pelo ícone de instalar na barra de endereço.',
    'Seus dados e o seu login continuam os mesmos. Não é preciso fazer nada no celular se o ícone já estiver certo.'
  ] },
  { v: 192, data: '2026-11-22', titulo: 'Ícone novo do app e e-mail no menu', itens: [
    'O ícone do app instalado (atalho do computador, menu Iniciar e tela inicial do celular) passa a ser o S da nova marca.',
    'No computador, o Chrome ou o Edge pode pedir para confirmar a troca do ícone: aceite. Se o ícone antigo continuar depois de fechar e abrir o app, desinstale o Shotgun e instale de novo (os dados ficam salvos na conta).',
    'No computador, o pé do menu lateral mostra o seu e-mail logo abaixo do nome.'
  ] },
  { v: 191, data: '2026-11-22', titulo: 'Sino de notificações volta a abrir', itens: [
    'Tocar no sino mostra de novo a lista de notificações, no computador e no celular, no tema claro e no escuro.'
  ] },
  { v: 190, data: '2026-11-22', titulo: 'Endereço do estabelecimento no responsável legal', itens: [
    'Nos dados complementares, a seção do responsável legal tem o botão "Usar endereço do estabelecimento". Um toque busca na Receita o endereço do CNPJ da proposta e preenche endereço, número, complemento, bairro, cidade e estado. Depois é só conferir.'
  ] },
  { v: 189, data: '2026-11-22', titulo: 'Slogan no cabeçalho do celular', itens: [
    'No celular, o slogan "O cliente na mira, do primeiro contato ao pós-venda." voltou a aparecer no cabeçalho, logo abaixo da logomarca.'
  ] },
  { v: 188, data: '2026-11-22', titulo: 'Shotgun de cara nova', itens: [
    'Nova identidade visual em todo o app: logomarca com o S estilizado, cores grafite e laranja e a fonte Montserrat. O slogan agora é "O cliente na mira, do primeiro contato ao pós-venda."',
    'O app abre no tema escuro. Para usar o claro, toque no botão de sol no cabeçalho (ao lado do sino). A escolha fica salva no aparelho.',
    'No computador, o menu fica na lateral esquerda, com ícones. O botão no topo do menu recolhe a lateral e deixa só os ícones, para sobrar mais espaço.',
    'Botões principais em laranja, cards com cantos arredondados e novo ícone do app. Se o ícone antigo continuar na tela inicial do celular, remova e instale o app de novo.'
  ] },
  { v: 187, data: '2026-11-22', titulo: 'Documento pode ficar para depois', itens: [
    'Nos dados complementares, cada anexo obrigatório (como Certificado Digital e Logo) tem a opção "Não tenho em mãos, mando mais tarde". O cliente salva os dados sem o arquivo.',
    'A proposta mostra DOCUMENTO PENDENTE no Passo 2, com o que falta, e o botão Cobrar documento pelo WhatsApp. O Pré TASK também avisa na aba Anexos.',
    'Para enviar depois, o cliente abre o mesmo link do Pré-Contrato: a página mostra só os documentos que faltam.'
  ] },
  { v: 186, data: '2026-11-22', titulo: 'Proposta aceita no sino', itens: [
    'Quando o cliente aprova a proposta, o sino de notificações avisa o vendedor dono da proposta e o administrador, com o cliente, os valores e quem aprovou. Tocar no aviso abre a proposta.'
  ] },
  { v: 185, data: '2026-11-22', titulo: 'Proposta mais fácil de preencher no celular', itens: [
    'Nova proposta no celular: em Licenças e Mensalidades, cada item mostra a descrição em cima, Qtd. e Preço unitário lado a lado em campos grandes, e as opções Isento, Ocultar e Não constar em contrato embaixo, sem nada cortado na lateral.'
  ] },
  { v: 184, data: '2026-11-22', titulo: 'Pedidos de acesso no sino', itens: [
    'Administrador: quando alguém se cadastra pelo "Me cadastrar" e fica aguardando liberação, o pedido aparece no sino de notificações. Tocar no aviso abre a tela Usuários.'
  ] },
  { v: 183, data: '2026-11-22', titulo: 'Filtros por usuário e estado no CRM', itens: [
    'CRM: filtre o Funil, os Leads e os Clientes por estado. O estado vem da cidade do lead ou da proposta.',
    'Os seus estados de atuação aparecem primeiro na lista de estados.',
    'Administrador: o novo filtro de usuário (no lugar de "Só os meus") mostra os leads de cada vendedor, com os estados de atuação ao lado do nome. Escolhendo um estado, a lista mostra só quem atua nele.'
  ] },
  { v: 182, data: '2026-11-21', titulo: 'Nova senha em português e correção no cadastro', itens: [
    'Esqueci minha senha: o e-mail e a página para criar a nova senha agora vêm em português, com a cara do Shotgun.',
    'Login: se você começou o cadastro antes e não terminou, "Me cadastrar" com o mesmo e-mail e a mesma senha agora entra e leva você de volta para terminar o cadastro.'
  ] },
  { v: 181, data: '2026-11-21', titulo: 'Central de notificações e outras novidades', itens: [
    'Sino de notificações no topo da tela, ao lado da versão: o número mostra quantos avisos você ainda não leu. Cada pessoa vê os avisos do seu setor; o administrador vê os de todos.',
    'Login: "Me cadastrar" cria a sua conta. No primeiro acesso, o app pede nome completo, estado de atuação e uma selfie, e o cadastro fica aguardando liberação do administrador.',
    'Seus dados: você pode colocar a logo da sua revenda no cabeçalho do PDF da proposta (opcional).',
    'Implantação: nova modalidade "Só combustível". A proposta mostra a quilometragem de ida e volta e informa que é cobrado apenas o combustível.',
    'Módulos: botão "Finalizar todos" no cabeçalho de Processos marca de uma vez os processos que faltam.',
    'TASK: quando o Pré TASK está completo, o botão do card passa a se chamar DADOS.',
    'Telemetria: nova tela "Postos em construção" do Mato Grosso, com os avisos publicados no Diário Oficial (IOMAT).'
  ] },
  { v: 179, data: '2026-11-21', titulo: 'Ditado nas Observações do CRM', itens: [
    'CRM: grave um áudio e o app transcreve o texto direto no campo Observações.'
  ] },
  { v: 176, data: '2026-11-21', titulo: 'Novidades a cada atualização', itens: [
    'Sempre que o app atualizar, esta janela mostra o que mudou.',
    'Para rever depois, toque em "Versão" no topo da tela. Lá também fica o botão para forçar a atualização do app.'
  ] },
  { v: 175, data: '2026-11-21', titulo: 'Link da base ao finalizar "Criar a base"', itens: [
    'Módulos: ao marcar "Criar a base" como Finalizado, o app pede o link da base e só finaliza com um endereço válido.',
    'O link aparece abaixo do processo (com Alterar), preenche "Link da base" nos Dados do módulo e marca "Base liberada" como Sim.'
  ] },
  { v: 174, data: '2026-11-21', titulo: 'Filtros na Telemetria ANP', itens: [
    'Telemetria ANP: filtre os postos novos por Estado, Cidade e Bandeira.'
  ] },
  { v: 171, data: '2026-11-21', titulo: 'Sócios no cartão do posto', itens: [
    'Telemetria ANP: o cartão de cada posto mostra os sócios cadastrados na Receita.'
  ] },
  { v: 169, data: '2026-11-21', titulo: 'Telemetria ANP: postos novos', itens: [
    'Nova tela com os postos que entraram na ANP nos últimos 15 dias, com destaque para os que entraram hoje.'
  ] },
  { v: 167, data: '2026-11-21', titulo: 'Nova aba Telemetria', itens: [
    'Aba Telemetria para acompanhar postos em construção. As pesquisas são feitas por Estado, começando pelo Mato Grosso.'
  ] },
  { v: 166, data: '2026-11-21', titulo: 'Novo lead em blocos', itens: [
    'CRM: a tela do lead foi organizada em blocos (Empresa, Contatos e Negociação), mais fácil de preencher.'
  ] },
  { v: 165, data: '2026-11-21', titulo: 'Pesquisar na ANP sem o CNPJ', itens: [
    'CRM e Nova proposta: encontre o posto na ANP pelo nome, Estado, cidade e bandeira, mesmo sem saber o CNPJ.'
  ] },
  { v: 164, data: '2026-11-21', titulo: 'Cartão da ANP reorganizado', itens: [
    'CRM: o cartão da ANP ganhou o botão Abrir no mapa e legendas de Bandeira e Porte.',
    'Os Produtos ficam recolhidos no fim do cartão; toque para abrir. O CEP saiu do cartão.'
  ] },
  { v: 161, data: '2026-11-21', titulo: 'Cargo nos contatos', itens: [
    'CRM: cada contato do lead e do cliente agora tem o campo Cargo.'
  ] }
];

(function () {
  const LISTA = window.SHOTGUN_NOVIDADES || [];
  // Ordem das versões: '1.11.302' (A.M.R) vale A*1e8 + M*1e6 + R; número antigo (301) vale ele mesmo, sempre menor
  const chaveV = v => { const m = String(v ?? '').match(/^(\d+)\.(\d+)\.(\d+)$/); return m ? m[1] * 1e8 + m[2] * 1e6 + +m[3] : (+v || 0); };
  const ULTIMA = LISTA.reduce((m, n) => chaveV(n.v) > chaveV(m) ? n.v : m, 0);
  const MAX_AUTO = 5;                 // na abertura automática, no máximo as 5 versões mais recentes que a pessoa ainda não viu
  const CHAVE = 'shotgun-novidades-vista';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtD = d => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
  const ler = k => { try { return localStorage.getItem(k) || 0; } catch (_) { return 0; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (_) {} };

  // auto: abertura automática, mostra só o que a pessoa ainda não viu (desde = última versão vista; 0 = nunca viu)
  function abrir(auto, desde) {
    const dlg = document.getElementById('novDlg'), body = document.getElementById('novBody');
    if (!dlg || !body || !LISTA.length) return;
    const novas = auto ? LISTA.filter(n => chaveV(n.v) > chaveV(desde)).slice(0, MAX_AUTO) : [];
    const mostrar = novas.length ? novas : LISTA;
    document.getElementById('novTit').textContent = novas.length ? 'Novidades desta versão' : 'Novidades do Shotgun';
    body.innerHTML = mostrar.map((n, i) => `
      <article class="novitem${novas.length && i === 0 ? ' atual' : ''}">
        <div class="novv"><span class="novnum">Versão ${n.v}</span>${n.data ? `<span class="novdata">${fmtD(n.data)}</span>` : ''}</div>
        <h4>${esc(n.titulo)}</h4>
        <ul>${(n.itens || []).map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      </article>`).join('') + (novas.length && LISTA.length > novas.length ? '<button type="button" class="lnk novtodas" id="novTodas">Ver versões anteriores</button>' : '');
    const todas = document.getElementById('novTodas');
    if (todas) todas.addEventListener('click', () => abrir(false));
    body.scrollTop = 0;
    if (!dlg.open) dlg.showModal();
  }

  // Abre sozinha quando a versão mais nova desta lista ainda não foi vista por este usuário neste aparelho
  function conferir(uid) {
    if (!ULTIMA) return;
    const chave = CHAVE + (uid ? ':' + uid : '');
    const vista = ler(chave);
    if (chaveV(vista) >= chaveV(ULTIMA)) return;
    gravar(chave, ULTIMA);
    abrir(true, vista); // primeira vez com esta janela: mostra as versões mais recentes
  }

  window.shotgunNovidades = { abrir: () => abrir(false), conferir, ultima: ULTIMA };

  document.addEventListener('DOMContentLoaded', () => {
    const dlg = document.getElementById('novDlg'); if (!dlg) return;
    document.getElementById('novFechar').addEventListener('click', () => dlg.close());
    document.getElementById('novOk').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    document.getElementById('novAtualizar').addEventListener('click', () => { if (typeof window.atualizarApp === 'function') window.atualizarApp(document.getElementById('versaoApp')); });
  });
  // Com login: espera a pessoa entrar (auth.js avisa com o evento shotgun-entrou). Sem login (Firebase desligado): confere ao abrir.
  window.addEventListener('shotgun-entrou', e => setTimeout(() => conferir(e.detail && e.detail.uid), 400));
  window.addEventListener('load', () => { if (!document.body.classList.contains('locked') && typeof FB_ON !== 'undefined' && !FB_ON) setTimeout(() => conferir(''), 400); });
})();
