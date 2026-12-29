# Shotgun

> O cliente na mira, do primeiro contato ao pós-venda.

Shotgun é o app (PWA) para a equipes Proposta Comercial em PDF, no celular e no computador.

- `index.html`: o app. Funciona sem internet depois da primeira abertura (exceto busca de CNPJ e cálculo de km).
- Preços, textos e referências ficam no Firebase (protegidos pelo login) e são publicados pelo administrador.
- Os dados do vendedor (nome, telefone, e-mail) ficam em cada aparelho.

## Base de postos da ANP

- `anp/postos/NNN.json` guarda os postos revendedores da ANP (NNN = 3 primeiros dígitos do CNPJ). Não aparece em nenhuma tela: o CRM e a Nova proposta consultam pelo CNPJ e preenchem bandeira, endereço, coordenadas, bicos, combustíveis, tancagem e porte.
- Atualizada todo dia às 5h (Brasília) pela tarefa `.github/workflows/anp-postos.yml`, a partir da API pública `revendedoresapi.anp.gov.br`. Para atualizar na hora: Actions > Base de postos da ANP > Run workflow.
- As faixas de porte (Pequeno, Médio, Grande) ficam em Parâmetros Proposta > Valores de base.
- `anp/novos.json` alimenta a tela Radar de Clientes > Postos novos ANP (postos novos dos últimos 15 dias, com destaque para os que entraram hoje). Gerado na mesma tarefa diária por `scripts/anp-novos.mjs`: entra o posto cuja autorização na ANP é recente ou cujo CNPJ apareceu pela primeira vez na base naquele dia.

- Os postos novos também viram aviso no sino (`notificacoes.js`): um por dia e por Estado, dos últimos 7 dias, só nos Estados de atuação da revenda da pessoa (`revendas/{id}.estados`, a mesma regra dos filtros do CRM). O ADM não recebe esses avisos; sem Estado na revenda não há aviso. Tocar abre Radar de Clientes > Postos novos ANP filtrada no Estado.

## Mapa de clientes e postos

- Radar de Clientes > Mapa (`mapa-clientes.js`): clientes (`redesArgo` + contratos do CRM), todos os postos da lista atual da ANP (`anp/uf/UF.json`) e em construção (`radar_empreendimentos`, categoria `novo`). O mesmo CNPJ é desenhado uma vez só, nessa ordem de prioridade; o número de Postos da ANP conta a lista inteira, clientes incluídos. Quem não é ADM vê só os Estados de atuação da revenda.
- Posição: coordenada da ANP pelo CNPJ; sem ela, o centro da cidade (`lib/cidades-geo.json`, ponto vazado). Sem cidade reconhecida, entra na lista "fora do mapa".
- Clientes Argo e em construção são lidos do Firestore uma vez por dia em cada aparelho (`localStorage` `sgMapa:*`, apagado ao sair). O botão Atualizar lê de novo.
- `lib/mapa-brasil.json` (divisas dos Estados, simplificadas) vem de codeforamerica/click_that_hood, e `lib/cidades-geo.json`, de kelvins/municipios-brasileiros (dados do IBGE). As grafias da ANP que diferem das do IBGE estão como nomes extras.
- Segue a permissão de Radar de Clientes > Postos em Perfis de acesso; o botão Adicionar ao roteiro depende da permissão do Roteiro.

## Identidade visual

- `tema.css` concentra os design tokens (cores, Montserrat, espaçamentos, raios, sombras e tempos de animação) e a camada visual compartilhada: cabeçalho, menu lateral recolhível no computador, login, tela de carregamento, botões e cards. Telas novas devem usar as variáveis de lá (`--bg`, `--surface`, `--fg`, `--muted`, `--line`, `--accent`, `--accent-fg`, `--accent-text`, `--danger`, `--ok-text`...) em vez de cores fixas.
- Cor de destaque: roxo Argo `#652C90` (`--sg-roxo`), com texto branco por cima. No tema escuro o destaque usa o roxo clareado `#8B55B8` (`--sg-roxo-claro`), porque o roxo do logo some no fundo preto. `--sg-laranja` ficou só como nome antigo apontando para o roxo.
- Tema escuro é o inicial; o botão de sol/lua no cabeçalho troca para o claro e grava a escolha no aparelho (`sg-tema`).
- No tema claro tudo é claro: cabeçalho, menu lateral, abas do celular, faixas de título das seções e barra de resumo usam fundo branco (`--ink`) e cinza bem claro (`--ink-2`), com texto chumbo e o logo para fundo claro. Imagens que trocam com o tema levam as classes `sg-neg` (escuro) e `sg-pos` (claro).
- Logos em `icons/`: `shotgun-logo.png` (fundos claros), `shotgun-logo-negativo.png` (fundos escuros) `shotgun-simbolo-negativo.png` (o S, na tela de carregamento e no menu recolhido) e `shotgun-simbolo.png` (o S no menu recolhido do tema claro). Ícones do app e favicon usam só o S (`icons/shotgun-s-*.png`). Ao trocar um ícone, troque também o nome do arquivo: o Chrome e o Edge só atualizam o ícone do app instalado quando o endereço no manifest muda.
- As páginas que o cliente abre (`aprovar.html`, `dados.html`) seguem com a marca Argo. `contrato.html` usa o visual Shotgun (cores, Montserrat, tema claro/escuro) com o logo e o nome Argo no cabeçalho, porque é a Argo quem assina o contrato.

## Propostas

- No CRM, abaixo do funil (`auth.js`). Filtros: busca, Quadro/Lista, Usuário (só ADM e gerente) e Estado (`window.sgPropFiltro`, em `crm.js`, a mesma lógica dos filtros do CRM, com escolha própria), situação e período (data de criação). Os contadores do topo seguem os filtros de usuário e estado.
- Funil do CRM: a proposta `aprovada` por Enviar proposta + Contrato (`envioDireto`, sem `aprovadoNome`) segue em Proposta aprovada, mas o card avisa que o cliente ainda não aceitou (`semOkCliente` e `txtSemOk` em `crm.js`).
- A coluna No TASK do quadro esconde os clientes com o card Finalizado no TASK (`fimTask` em `auth.js`, `window.TK_finalizado` em `task.js`); eles continuam na Lista e em Contratos. O vendedor não lê `tasks`: para ele vale `propostas/{id}.taskFim`, que o app do ADM grava quando o card muda. Contrato do sistema antigo (`legado`) nunca vai para o TASK e também fica fora da coluna.

## Forma de pagamento

- `pagamento.js` (`window.sgPagamento`): Boleto ou PIX para licenças e deslocamento da implantação. A mensalidade fica fora: no contrato continua boleto, vencimento até o dia 5 (1.12.13.001). O vendedor escolhe na Nova proposta (seção Forma de pagamento) e fica em `propostas/{id}.dados.pagamento` = `{ lic: { forma, parcelas }, imp: { forma } }`. O cliente só vê.
- Só o boleto das licenças parcela: até `parcMax` parcelas (padrão 6), de pelo menos `parcMin` (padrão R$ 300), nos Parâmetros Proposta. A 1ª vence até 3 dias após o aceite e as demais a cada 30 dias. Centavos de diferença ficam na última.
- Aparece no PDF da proposta, em `aprovar.html`, no resumo de `contrato.html` e no Pré TASK. O contrato ganha os marcadores `{pagamento_licencas}`, `{pagamento_implantacao}` e `{argo_pix}` (Parâmetros Contrato › Dados da Argo › Chave PIX; vazio = CNPJ). Modelo publicado sem esses marcadores tem as frases de boleto das cláusulas 8ª e 11ª do modelo padrão trocadas na hora (`adaptarModelo`); a cláusula 9ª (mensalidade) não é tocada.
- Proposta sem `pagamento` (as antigas) vale como boleto em parcela única. Contratos já enviados guardam o texto gerado e não mudam.

## Contratos

- Menu → Contratos (abaixo de Painel), em `contratos.js`: a carteira de contratos aceitos (propostas com `ctAceitoEm`), do Shotgun e do sistema antigo (`legado`, que aparecem como "Só registro"). ADM vê todos (com filtro de revenda), gerente vê os da equipe e vendedor os seus, como no Painel.
- Indicadores: receita mensal da carteira (soma de `totMen` da lista filtrada), contratos, novos no mês, ticket médio e em implantação. Filtros de período (data do aceite), revenda, vendedor, Estado, origem e implantação; busca por cliente, CNPJ, cidade ou número; Exportar Excel (`lib/planilha.js`).
- Implantação: Aguardando Pré TASK (sem `e4Em`), No TASK, Implantado (card do TASK finalizado) e Suspenso. O card do TASK só é lido por quem tem acesso ao TASK (ADM e TASK); para os demais, Pré TASK salvo conta como No TASK.
- O painel do contrato mostra os itens (`dados.men` / `dados.lic`), o aceite, a linha do tempo e atalhos: PDF do contrato (`window.sgContratoPdf`, o mesmo do passo 3 das Propostas), a proposta nas Propostas, o card do TASK e o lead no CRM.
- Prévia sem Firebase: `window.sgContratosDemo({ props, usuarios, revendas, tasks, hoje, sel })`.

## Liberações

- Menu Liberações (abaixo de Contratos), em `liberacoes.js`: o quadro que acompanha cada item de mensalidade de um contrato aceito até a entrega conferida. É a fase 1 do projeto "Gestão financeira das revendas" (mundo Argo). O faturamento dos clientes continua no sistema financeiro da Argo, fora do Shotgun.
- Colunas: Aguardando entrega (`st: 'ag'`), A conferir (`conf`) e Liberado (`ok`); Cancelado (`can`) aparece em "Ver canceladas". O card mostra cliente, produto, quantidade, valor por mês e dias parado (aviso a partir de 10 dias).
- O item só entra em Aguardando entrega depois de iniciado no TASK (o card sai de Aguardando início: algum processo com andamento). Antes disso fica fora da coluna, da contagem e da soma, e aparece no rodapé dela ("N itens aguardando início no TASK", botão Ver), sem Confirmar entrega nem Enviar cupom. O `st` continua `ag` e os dias da coluna contam do início no TASK. ADM e gerente usam o card (`window.TK_inicio`, em `task.js`); Financeiro Argo e vendedor não leem `tasks` e usam `liberacoes/{id}.taskIni`, que o app do ADM grava quando o card muda. Item devolvido não volta para a espera.
- Item da mensalidade do Sistema Argo (Posto ou Loja, `pedeCupom`): o gerente da revenda prova a entrega com a foto do primeiro cupom (NFC-e) emitido no Sistema Argo. O app reduz a foto, lê o QR Code (`window.sgQrNfce`, o mesmo leitor da tela Despesas) e compara o CNPJ do emitente com o do contrato (`confere`: `cnpj`, `raiz` = outra filial da mesma rede, `nao`, `semqr`). Os demais itens têm só Confirmar entrega.
- Financeiro Argo (perfil novo `fin`, em Administração › Usuários) e ADM: veem todas as revendas, abrem o cupom, Conferir (libera), Devolver para a revenda (com motivo), Cancelar (com motivo), Reabrir e Já é carteira (cliente ativo antes do corte, dentro do valor fixo do repasse). Liberado depois do corte (dez/2026) mostra o mês a partir do qual o cliente entra no repasse (o mês seguinte ao da conferência).
- Quem vê: ADM e Financeiro Argo, tudo; gerente da revenda, as da revenda (`where revenda ==`); vendedor, as próprias (`where vendedor ==`), só acompanhando.
- Criação: ao abrir a tela, o ADM ou o Financeiro Argo cria as liberações que faltam a partir das propostas com `ctAceitoEm` (botão Buscar contratos novos faz o mesmo na hora). Uma por item de `dados.men` (fora os ocultos), com id fixo `{propostaId}_{índice}`, então nunca duplica. Contrato do sistema antigo (`legado`) já nasce Liberado, como carteira.
- Dados: `liberacoes/{id}` (`proposta`, `numero`, `cliente`, `fantasia`, `cnpj`, `cidade`, `revenda`, `revNome`, `vendedor`, `vendNome`, `item`, `desc`, `qty`, `price`, `valor`, `pedeCupom`, `legado`, `carteira`, `st`, `aceiteEm`, `taskIni`, `entrega` {em, por, cupom}, `conferencia` {em, por}, `cancel`, `hist`) e a foto em `liberacoes/{id}/cupom/img`. Regras no bloco "Liberações" do `firestore.rules` (explicadas em `docs/liberacoes-firestore.rules`).
- Aviso no sino ao enviar o cupom (setor `fin`; o ADM vê todos os avisos).
- Prévia sem Firebase: `window.sgLibDemo({ lista, perfil, admin, fin, gerente, sel, canc, pre })`.

## Aviso de base liberada

- No TASK, quando a Implantação salva a base como liberada (campo Base liberada em Sim, "Liberar a base" finalizado ou "Criar a base" com o link), o vendedor do cliente e os gerentes da revenda dele recebem aviso no sino e e-mail com o link. Trocar o link de uma base já liberada avisa de novo. Salvar só uma observação não avisa.
- Salvar os Dados do setor com um link válido marca Base liberada = Sim (`liberaPeloLink`), a não ser que a pessoa marque Não na mesma gravação.
- `task.js` (`salvarMods`) detecta a mudança e chama a função `avisarBase` (`functions/email/aviso.js`), que grava as notificações, envia os e-mails e marca `tasks/{id}.baseAviso`. O e-mail de envio é configurado pelo ADM em Administração › Manutenção do app › E-mails (`emails-adm.js`, função `emailConfig`); veja `docs/emails-avisos.md`.

## Repasse e meta nacional

- De/para do catálogo (1.12.23): cada mensalidade do catálogo (`catMen[].meta`, Administração › Parâmetros Proposta) diz como conta: `posto`, `loja`, `light` (Sistema Argo: pede cupom, entra no trimestral, pontua pelas faixas), `p:<produto da Tabela de pontuação>` ou `nao`; vazio = pelo nome. O campo vai com o item para a proposta. A liberação grava `classe`, `classeOrigem` (`catalogo`, `nome`, `manual`) e `aConferir` (item sem produto de mesmo nome no catálogo). O ADM e o Financeiro trocam a classe no detalhe do item em Liberações. Buscar contratos novos completa as liberações antigas (menos carteira). Pelo nome, conta como Sistema Argo "Sistema Argo", "Sistema de Gestão Argo" e "Sistema Gestão".
- Quadro só com o que pontua (1.12.23.014): Liberações esconde o item que não conta no repasse (Sistema Argo) nem soma pontos na meta (`classe` `nao`, ou `pontosDe` = 0 pela Tabela de pontuação; `window.sgRepasse.pontua`). Carteira e legado também saem (estão no valor fixo), menos o Sistema Argo cancelado, que desconta no trimestral. Eles ficam em "Ver o que não pontua", ao lado da busca. Sem a tabela carregada, mostra tudo. O repasse e a meta não mudam.
- Implantação Remota na meta (1.12.28): a proposta grava `impQuem` (`Argo` ou `Revenda`) quando a implantação é Remota (bloco Implantação). A liberação guarda em `pi.implQuem`: `Argo`, `Revenda`, `nao` (Presencial ou Só combustível) ou `?` (Remota sem a escolha). Remoto Argo tira `pImpl` (0,5) da venda do posto e dá para a Implantação Remota; Revenda e `nao` deixam tudo com a venda; `?` e liberações sem `implQuem` seguem a regra antiga (`pi.licArgo`). Buscar contratos novos recalcula o `pi` das liberações sem `implQuem`. Venda direta continua 0,25 + 0,25.
- Modalidade alterada depois da proposta (`modalidade.js`, `window.sgModalidade`): `propostas/{id}.implAj` = `{ mod, quem, antes, por, uid, em }` vale sobre a escolha da proposta; o card guarda `modalidade`, `modQuem` e `modAj`, no mesmo lote. Alteram: ADM, vendedor da proposta e colegas da mesma revenda (gerente incluído), TASK do setor `impl` (ou sem setor) e Equipe interna Argo; com o TASK Finalizado, só o ADM. No Pré TASK o botão Alterar modalidade aparece com a tela só leitura e, para o ADM, também na tela em edição com ou sem card (`admModal`, 1.12.28.007). `sgModalidade.pode` e as regras (`firestore.rules`, bloco Modalidade de Implantação) conferem o mesmo: mude os dois juntos. A liberação acompanha até o ADM fechar a meta do mês em que foi conferida (`modalNova`: ao abrir Liberações ou Repasse, ao conferir e antes de Fechar a meta do mês, `sgLibModalidade`); com o mês fechado, os pontos não mudam.

- Menu Repasse, em `repasse.js` (fases 2, 3 e 5 do projeto "Gestão financeira das revendas"). ADM e Financeiro Argo veem todas as revendas; o gerente da revenda vê só a dele. Abas:
  - Fechamento do mês: o Financeiro fecha o mês (`argoFechamentos/{AAAA-MM}_{rid}`, `st: 'conferencia'`) com o valor em vigor e lança estornos ou ajustes. O gerente dá o de acordo (`aprovado`) ou contesta (`contestado`), emite a NFS-e (atalho para Notas fiscais) e informa o número (`nf`). A Argo marca pago (`pago`). Aviso no sino para os gerentes da revenda.
  - Aumento mensal (era Trimestral até 1.12.28): prévia dos clientes novos (liberação `ok`, `pedeCupom`, fora de carteira e legado, conferida no mês e depois do corte) e de quem saiu (cancelada no mês depois de liberada). Cada um soma ou desconta o percentual da revenda sobre a mensalidade. Aprovar (só depois do fim do mês) grava `argoTrimestres/{AAAA-MM}_{rid}` e um evento `tri` no repasse, que vale a partir do mês seguinte ao fim do mês, sem retroativo. Período = o mês (`tri` = `AAAA-MM`, doc `argoTrimestres/{AAAA-MM}_{rid}`), vale a partir do mês seguinte. O Fechamento do mês avisa se o aumento do mês anterior não foi aprovado.
  - Mínimo de clientes (1.12.28.009): `argoRepasse/{rid}.carteiraIni` (clientes em dez/2026, ADM) e `.minimo` (vazio = `argoParam/pontuacao.minClientes`). Clientes = carteira + CNPJs novos ativos − CNPJs da carteira cancelados; cada CNPJ conta uma vez. No Aumento mensal só os clientes depois do mínimo somam (`abaixo: true` nos outros); sem mínimo, todos somam como antes. Cancelamento baixa a contagem e só desconta enquanto a revenda está acima do mínimo (no mês que cruza o mínimo, desconta só o que estava acima); sem mínimo, desconta como antes.
  - Notas divididas (1.12.28): `argoRepasse/{rid}.emissores` [{uid, nome, valor}] (ADM, em Valores fixos › Quem emite a nota). Fechar o mês grava `partes` {uid: {nome, valor, nf, pago}} e `vendPartes` [uid]; a revenda emite o restante (total − partes). Revenda cujo repasse não cobre as partes não fecha. A Argo marca cada parte paga (`partes.{uid}.pago`, `pagoRev`); todas pagas = `st: 'pago'`. O vendedor lê o fechamento (vendPartes) e grava só `partes.{uid}.nf` (regra `fnMinhaParte`). No Fin. revenda a parte desconta da comissão do mês (item `nota`); total negativo passa para o mês seguinte (item `saldo`).
  - Revenda sem repasse (1.12.28): `argoRepasse/{rid}.semRepasse` (ADM, botão "Sem repasse (vendedores CLT)" em Valores fixos). Fica fora do aumento mensal, do aviso, do fechamento e das notas. Na meta, a venda de revenda sem repasse (que não é venda direta) soma na chave `v:<uid>` com `rev` = revenda; o gerente vê na meta a soma dos vendedores da revenda.
  - Valores fixos: `argoRepasse/{rid}` = `valorCorte` (dez/2026) e `pctNovo`, que só o ADM muda, e `eventos` (`correcao` com `pct`, `tri` com `delta`, cada um com `aPartir: 'AAAA-MM'`). O valor de um mês soma os eventos em ordem (`window.sgRepasse.valorEm`). Aplicar correção anual (ADM) sugere o percentual do último Reajuste anual de preços.
  - Meta nacional: `argoParam/pontuacao` (ADM) = `meta` (padrão 33), `premio` (padrão R$ 22.000), `regras` (faixas da mensalidade do Sistema Argo) e `itens` [{desc, pts, porQtd}] dos outros produtos (sem salvar, vale a tabela de jan/2027 do código). A mensalidade do Sistema Argo (`pedeCupom`) pontua por CNPJ (× quantidade) pela faixa, com os dados gravados na liberação em `pi` (`tipoCli`, `licUnit`, `licArgo`, `menUnit`, `light`; as liberações antigas são completadas ao Buscar contratos novos): posto por licença (≥ 5 mil = 3, ≥ 2 mil = 2) ou mensalidade (padrão = 1, abaixo = 0,75, Light = 0,5); loja ≥ R$ 600 = 0,5, abaixo = 0,25; loja diversa, empresa diversa e holding pelo corte de R$ 599. Licença de implantação faturada pela Argo (`licArgo`): 0,5 sai da venda e vai para a Implantação Remota (`porRevenda._impl`), que entra no rateio. Outros produtos: a linha da tabela cujo nome aparece na descrição do item. Conta o item conferido no mês (fora carteira e legado, depois do corte); cancelado depois de liberado desconta os mesmos pontos da venda no mês do cancelamento. Venda sem revenda, ou de vendedor marcado pelo ADM em `diretos` (diretoria: Rodrigo Policastro, Alerio), fica em `_argo`: a mensalidade do Sistema Argo vale 0,25 para a venda e 0,25 para a Implantação Remota, por CNPJ. Batida a meta, valor do ponto = prêmio ÷ pontos feitos no país. O Financeiro e o ADM mantêm `argoMetas/{AAAA-MM}` atualizado; o ADM define o prêmio do mês e fecha a meta.
- Prévia sem Firebase: `window.sgRepDemo({ admin, fin, gerente, perfil, revs, reps, tris, fechs, metas, libs, param, aba, comp, tri, compMeta, aberto })`.

## Financeiro da revenda

- Menu Fin. revenda, em `finrevenda.js` (fase 4): o mundo da revenda. Só os gerentes dela mexem; a Argo (nem o ADM) não lê nada aqui. É opcional: o gerente liga (`revendas/{rid}/fin/cfg.on`).
  - Faturamento direto: as licenças "Cobrado por: Revenda" (`lic[].cobRev`) dos contratos aceitos da equipe viram `revendas/{rid}/liberacoes/{propostaId}_L{i}`, no quadro A faturar (`af`) → Faturado (`fat`, com competência e número da nota). No catálogo de licenças, o ADM já define quem cobra cada item.
  - Plano da equipe (`fin/plano`): padrão e exceções por vendedor: % do acréscimo que cada cliente novo trouxe ao repasse, por N meses (0 = enquanto durar), e % do faturamento direto.
  - Comissão por meta (`metas/{AAAA-MM}`): o prêmio da revenda na meta nacional e quanto cada vendedor recebe (pode ser ninguém).
  - Comissões: prévia do mês pelo plano (clientes novos dos trimestrais aprovados, faturamento direto, meta e ajustes). Fechar o mês grava `pagamentos/{AAAA-MM}` e o extrato de cada vendedor em `comissoes/{AAAA-MM}_{uid}`; depois, Marcar pago.
- Vendedor: o menu aparece como Minha comissão, com os meses fechados.
- Prévia sem Firebase: `window.sgFrDemo({ gerente, ligado, equipe, plano, libs, tris, metasArgo, metasRev, pags, minhas, aba, comp })`.
- Regras dos dois menus no bloco "Repasse e meta nacional" do `firestore.rules` (explicadas em `docs/financeiro-firestore.rules`).

## Perfis de acesso

- Administração › Perfis de acesso, em `acessos.js`: o ADM escolhe, menu a menu, o que cada perfil vê. Fase 1: controla quais menus aparecem (esconde o botão e a tela); o que cada um lê e grava continua pelas regras de cada perfil.
- Colunas: Vendedor, Gerente de revenda (vale no lugar de Vendedor para quem é gerente de uma revenda), TASK e Financeiro Argo, mais os perfis personalizados. "—" é um menu que o perfil não usa hoje (a tabela `MENUS` diz quem usa cada um). O TASK sempre vê o TASK. O ADM vê sempre tudo.
- Padrão = acesso de hoje: sem `publico/acessos`, nada some. Quem tem mais de um perfil vê a soma (o menu some só se todos os perfis da pessoa que usam aquele menu o escondem).
- Perfil personalizado: `nome`, `base` (perfil da casa, para saber quais menus existem) e `ocultos`. Escolhido em Usuários › Perfil de acesso (`usuarios/{uid}.acesso`), substitui os menus dos perfis marcados na pessoa.
- Ver menu: o ADM vê o menu de um perfil (com o que está na tela, mesmo sem salvar), com uma faixa para voltar. Entrar como aplica o perfil da pessoa.
- Atalho para um menu escondido (sino, busca, botão de outra tela) leva ao primeiro menu que sobrou.
- Dados: `publico/acessos` = `{ papeis: { vendedor, gerente, task, fin: { ocultos: [ids das abas] } }, perfis: { id: { nome, base, ocultos } }, em, por }`. Gravado só pelo ADM (regra de `publico`). Cópia no aparelho em `sg-acessos` para abrir sem internet.
- Prévia sem Firebase: `window.sgAcessosDemo({ cfg, perfil, admin, gerente, vendo, abrir })`.

### Financeiro Argo no Painel, Contratos e Despesas

- 1.12.21.003: o papel `fin` vê o Painel (e o Painel de Leads), os Contratos e as Despesas de todas as revendas, como o ADM, só lendo. Nos três primeiros, `soLer` liga a visão do ADM (`admin = admin || soLer`) e esconde Definir metas e Distribuir meta; em Despesas, `leTudo` abre toda a equipe e a edição continua só das próprias (`podeEditar`). Os Contratos não leem o TASK para o Financeiro (as regras do TASK são do ADM e do TASK).
- Regras: no bloco das Liberações, leitura de `crm`, `roteiros`, `metas`, `fotos`, `despesas` e `despesas/{id}/arquivo` para `lbTem('fin')`. Nenhuma gravação nova.

### Fotos do TeamViewer

- `teamviewer.js` (`window.sgTeamViewer`): botão TeamViewer no topo do Pré TASK, no card do TASK e no topo dos Módulos. Uma foto por computador do cliente, as mesmas nos três lugares. O ID é lido da foto no navegador (`window.sgLerIdAcesso`, em `task.js`). O campo Computador é obrigatório: a janela não fecha com foto recém-lançada sem ele; foto antiga sem nome só fica marcada.
- Dados: `teamviewer/{chave}` (`fotos.{aid}` = `local`, `id`, `fil`, `por`, `uid`, `em`) e a imagem em `teamviewer/{chave}/fotos/{aid}`. Chave = id da proposta ou, no cadastro direto, id do card. Coleção própria porque o vendedor não lê `tasks`.
- Lançam e veem: ADM, TASK, o vendedor da proposta e quem é da mesma revenda. No cadastro direto, o gerente da revenda só vê. A Diretoria só vê. Não entra em Anexos nem na mensagem do Publicar.

### Gerente da revenda: equipe e TASK

- 1.12.21.004, Administração › Equipe da revenda (`equipe-revenda.js`, só para o gerente que não é ADM): cadastra vendedor na própria revenda (conta pelo `window.sgCriarConta` de `auth.js`, com a 2ª instância do Firebase, e `usuarios/{uid}` com `papel: 'vendedor'`, `trocarSenha` e `criadoPor`), libera, bloqueia e corrige nome e telefone. Não mexe em si, em outro gerente nem em ADM.
- TASK só consulta: o gerente sem perfil TASK (`body.tk-leitura`) recebe o evento `tk-leitura` e o `task.js` lê só `tasks` com `revenda ==` a dele e as propostas aprovadas da equipe. Nada automático roda (`soConsulta()`, que vale também para a Diretoria) e a guarda de gravação de `auth.js` recusa gravações em `tasks` e `taskTemplates`.
- `tasks/{id}.revenda` = revenda do vendedor dono da proposta: gravada na criação do card e acertada por `completarRevenda()` quando o ADM (não a Diretoria) ou o TASK abrem o quadro. Card de cadastro direto (sem proposta) fica sem revenda e o gerente não vê.
- Regras: no bloco do gerente, leitura de `tasks` e anexos da revenda e `create`/`update` de `usuarios` com os limites acima.

### Diretoria

- Perfil `dir` (Diretoria) em Usuários: vê tudo como o ADM (`fb.admin` fica ligado, `body.is-dir`) e não grava nada. Administração, Entrar como e Buscar contratos novos ficam escondidos; tarefas automáticas do ADM (criar liberações, atualizar a meta nacional) não rodam.
- Guarda de gravação em `auth.js` (`argoFbSoLeitura`): com o perfil ligado, `setDoc`, `updateDoc`, `deleteDoc`, `addDoc`, `writeBatch` e `runTransaction` são recusados com o código "Diretoria só consulta" e o aviso `sgDirAviso` (em `acessos.js`). Passam só presença, log e o próprio cadastro, foto e avisos lidos.
- Regras: bloco "Diretoria" no fim do `firestore.rules`: leitura de qualquer coleção (até 3 níveis), menos `nfseCofre`, `senhasTemp`, `notasFiscais`, `nfseEmissores` e o mundo financeiro da revenda (`revendas/{rid}/fin`, `liberacoes`, `metas`, `pagamentos`, `comissoes`). Nenhuma gravação nova.
- Quem tem Diretoria e outro perfil (menos ADM) fica como Diretoria.

## Clientes Argo

- Administração › Clientes Argo (só ADM), em `clientes-argo.js`: importa o .csv de clientes do sistema financeiro da Argo (Rede, Unidade de Negócio, Código Argo Cliente, CNPJ...), com prévia antes de gravar. Unidade 100 = Central Administrativa da rede; 1, 2, 3... = postos.
- Grava `redesArgo/{id}` e o índice `argo/indice` (CNPJ → rede). A rede aparece no lead do CRM, em Contratos (filtro e bloco da rede) e no Pré TASK, sem gravar nada nas propostas. Detalhes em `docs/clientes-argo.md`.
- Selo "Aqui tem Argo" (`icons/aqui-tem-argo.png`) em todo cliente da base: cards do CRM, Propostas e TASK, ficha do lead, Pré TASK, Nova proposta (embaixo do CNPJ) e Contratos.

## WhatsApp da equipe (whats.js)

- `whats.js` (carregado só no `index.html`): no computador, os botões de WhatsApp abrem `https://web.whatsapp.com/send?phone=…&text=…` numa aba de nome fixo (`sg-whatsapp`), reaproveitada nos próximos envios; no celular/tablet continuam no `https://wa.me/…` (abre o app). O WhatsApp Web não pode ficar dentro do Shotgun num iframe (ele bloqueia).
- Use `sgWa.abrir(numero, texto[, janela])`; antes de algo assíncrono, `sgWa.preabrir()` e, se der erro, `sgWa.fechar(janela)` (só fecha se ainda estiver em branco). Links `<a href="https://wa.me/…">` das telas também são desviados para o WhatsApp Web no computador.
- As telas do cliente (`dados.html`, `aprovar.html`, `contrato.html`, `complementar.html`) continuam no `wa.me`.

## Buscar CNPJ (tela Hoje)

- `busca-cnpj.js`: campo no topo do Hoje. Com os 14 números procura o CNPJ exato; com 8 a 13, a raiz (a empresa com todas as filiais). Mostra num lugar só: leads do CRM, visitas (Roteiro, visitas anotadas no lead e demonstrações da Agenda), propostas, contratos, cards do TASK (também pela filial da Central) e despesas (CNPJ do estabelecimento ou do cliente vinculado). Tocar no item abre o registro na tela dele.
- Não lê o Firebase de novo: cada módulo entrega o que já carregou em `window.sgCnpjFontes` (`crm`, `roteiros`, `propostas`, `task`, `despesas`), então vale o perfil de cada tela. Grupo que a pessoa não lê (ex.: TASK para o vendedor) não aparece. No ADM, propostas que não são contrato vêm das 500 mais recentes do quadro.
- Para testes: `window.sgBuscaCnpj.procurar('12345678000190')`.

## Pesquisar nas configurações

- `busca-adm.js`: campo no topo das telas da Administração (aparece com qualquer subaba aberta; Ctrl K no computador). Procura, sem acento e sem diferença de maiúsculas, nos títulos de seção, campos, botões, abas internas e textos de ajuda de todas as subabas, e nos nomes de seções e campos dos formulários montados pelo ADM (Pré-Contrato, Pré TASK, Módulos TASK).
- Respeita o perfil: subaba escondida para a pessoa fica fora, e partes escondidas pelas classes de perfil (`admin`, `soadm`, `sogerente`, `noadmin`...) também. Não lê o Firebase: procura no que já está montado na tela.
- Tocar no resultado abre a subaba, a aba interna ou o bloco recolhido, rola até o lugar e destaca (classe `admachado`). Para testes: `window.sgBuscaAdm.procurar('pix')`.

## Manutenção do app

- Administração › Manutenção do app (só ADM) reúne quatro abas: **Quem está online** (`online-adm.js`), **Versões do app** (`versoes-adm.js`), **Log de eventos** (`log-adm.js`) e **Inconsistências** (`inconsistencias.js`).
- Quem está online: lê ao vivo (só com a aba aberta) a coleção `presenca`, um documento por pessoa e aparelho, gravado pelo `log.js` ao entrar, ao trocar de tela (no máximo 1 vez por minuto), a cada 3 min com o app na frente, ao ir para 2º plano e ao sair. Com o app escondido, nada é gravado. Online = app na frente com sinal nos últimos 5 min; 2º plano = escondido com sinal na última hora; ausente = 7 dias ou mais sem acesso.
- Versões do app: em qual versão cada pessoa está, por aparelho (coleção `versoes`, gravada pelo `log.js` uma vez por dia; para versões antigas, o Log de eventos dos últimos 7 dias).
- **Exigir a versão publicada** grava `publico/app.minV`. Abaixo dela, `versao-app.js` cobre o app com "Atualize o app para continuar", e as regras recusam criar proposta, lead e card do TASK sem `appV` igual ou acima da mínima (o envoltório do Firestore no `log.js` põe `appV` nessas criações). Alterações de registros existentes não são barradas.
- **Forçar atualização agora** grava `publico/app.forcar*`: as abas abertas numa versão anterior mostram um aviso e recarregam em 30 s (no máximo 2 vezes por pedido).
- Prévias sem Firebase: `window.sgVersoesDemo(...)` e `window.sgVersaoDemo(...)`.

## Log do sistema

- Administração → Manutenção do app → Log de eventos (só ADM): ações gravadas pelos usuários, erros do app, quedas de sessão, atualizações e fechamentos inesperados, com a trilha das últimas ações antes de cada problema. Guardado por 90 dias (TTL do Firestore em `logs.expiraEm`).
- `log.js` grava (primeiro script do `<head>`), `log-adm.js` mostra. Aba Inconsistências (`inconsistencias.js`): registros sem dono ou ligados a algo que não existe mais, com a correção. Detalhes em `docs/log-sistema.md`.

## Cadastro no primeiro acesso

- No primeiro login, o app pede nome completo e uma foto do rosto (selfie). Quem já tem tudo isso preenchido não vê a tela.
- Na tela de login, "Me cadastrar" cria a conta (e-mail e senha) e leva para o cadastro. Quem entra com uma conta que ainda não está cadastrada em Usuários preenche os mesmos dados e fica "Aguardando liberação": o cadastro aparece no topo da tela Usuários, com a foto, e o administrador clica em Liberar.
- Precisa das regras de `docs/cadastro-firestore.rules` publicadas no Firestore.

## Planilha de usuários

- Usuários (só ADM): Exportar usuários, Importar usuários e Baixar modelo, em Excel (.xlsx). `lib/planilha.js` gera e lê o .xlsx no próprio navegador, sem biblioteca externa (carregado só quando usado).
- Colunas: E-mail (login), Nome, Telefone / WhatsApp, Perfil, Setor no TASK, Revenda, Gerente da revenda, Estados de atuação, Situação e Senha inicial. A exportação nunca traz senha; Gerente e Estados só informam (mudam em Revendas).
- Importar: o e-mail é a chave. E-mail já cadastrado altera o cadastro (célula vazia mantém o valor); e-mail novo cria a conta no Firebase Auth com a senha inicial (mín. 6, `trocarSenha: true`), como o Cadastrar usuário. E-mail de alguém excluído é reativado e recebe e-mail de nova senha. Antes de gravar aparece a prévia (novos, alterações, sem alteração e erros por linha); linhas com erro ficam de fora.

## Setores no TASK (Parâmetros Pré TASK)

- Cada campo dos Parâmetros Pré TASK tem a coluna Setores no TASK: para quais módulos do TASK o dado vai (`setores`, ids de Parâmetros Módulos TASK) e quem altera depois que o Pré TASK é lançado (`altera`: id do módulo ou `adm`). Fica no formulário publicado (`config/etapa4`).
- Campo sem ligação recebe a sugestão do app (`setores-pretask.js`): o módulo do bloco em que o campo aparece (pelo nome do bloco ou do Setor de Validação) mais os módulos que têm um campo com o mesmo nome. Vem marcado "sugerido" (`setoresAuto`) até o ADM publicar. "Sugerir setores de novo" refaz para todos.
- A coluna usa os módulos publicados (não o rascunho).

## Ficha do cliente no card (TASK)

- `tasks/{id}.ficha = { v, l, fil, central, em, por, origem }`: os dados do salvar final do Pré TASK guardados no card. `v` = valores pela chave do campo (`f0__`, `f1__`… na Central), `l` = textos legíveis pelo rótulo ("F1 - Rótulo" na Central), `fil` = filiais. Anexos ficam só no Pré TASK. `alt` fica reservado para as alterações dos setores (próxima etapa) e é mantido quando a ficha é refeita.
- Gravada no salvar final do Pré TASK por quem pode mexer no TASK (`pretask.js`), na criação do card (`criarDaProposta`) e, para cards sem ficha ou com Pré TASK mais novo que ela (`preSync` > `ficha.em`), pelo `completarDatas` do quadro do TASK. O vendedor não grava no card (regras): o card dele recebe a ficha quando alguém do TASK abre o quadro.
- Nos Módulos, o bloco Dados do Pré TASK mostra os campos ligados ao setor (`sgSetoresPre.camposDoSetor`, com a sugestão enquanto a coluna não foi publicada), lidos da ficha. Rótulo repetido no Pré TASK (ex.: "Nome do contato" em dois blocos) usa só o valor pela chave. Os campos do módulo que não repetem o Pré TASK continuam puxando pelo nome (`doPreTask`).
- Alteração pelo setor (Etapa 3): quem é do setor marcado em "Quem altera depois" (`campo.altera`), com o módulo liberado (`podeEditar`), vê Alterar nos tipos simples (texto, número, data, Sim/Não, lista de opções…); o ADM altera todos. Grava `ficha.alt[chave] = { val, antes, por, uid, setor, em }` e `ficha.v[chave]`, e anota no diário do módulo (`mods[mid].hist`). A trava por setor é da tela: as regras de `tasks` já deixam o TASK gravar o card inteiro.
- A alteração continua valendo quando a ficha é refeita a partir do Pré TASK se for mais nova que o salvar do Pré TASK, ou se o Pré TASK já traz o mesmo valor. O Pré TASK aberto pelo card aplica `ficha.alt` (mais novas que o último salvar dele) nos campos, para um salvar posterior não desfazer.
- Etapa 4, campos que travam: cada campo dos Parâmetros Módulos TASK guarda `exige` = id de um processo do próprio módulo, ou `'*'` (todos). Com o campo vazio em `mods[mid].dados`, Finalizado e Finalizado com ressalvas daquele processo ficam travados (`faltaDados`, `pedirDados` em `task.js`), a linha do processo mostra o que falta e Finalizar todos deixa o processo de fora (`travaFim`). A trava é da tela, como a foto e a pergunta obrigatórias.
- Etapa 4, sem dado repetido: campo do módulo com o mesmo nome (ou apelido, `sgSetoresPre.repete`) de um campo do Pré TASK ligado ao setor some de Dados do setor quando o card tem ficha (`camposModVis`) e não é mais puxado pelo `doPreTask`. Se esse campo tiver `exige`, vale o valor da ficha, e o finalizar abre o campo em Dados do Pré TASK. Salvar dados mantém o que já estava gravado nos campos escondidos. O Resumo para esta etapa lê adquirente e bandeira da ficha quando o módulo não tem (`fichaPor`).

## Planilha de processos (Módulos TASK)

- Parâmetros Módulos TASK (só ADM): Exportar processos, Importar processos e Baixar modelo, em Excel (.xlsx), com o mesmo `lib/planilha.js` da planilha de usuários.
- Colunas: Módulo, Tópico, Processo, Responsável padrão, Prazo (dias após a Data da Base), Foto ao finalizar, Ordem e Código (id do processo, vem na exportação). A exportação traz o que está na tela (com o filtro de módulo, se houver).
- Importar: a chave é o Código; sem ele, o nome do processo dentro do módulo. A linha descreve o processo inteiro (Responsável, Prazo ou Tópico vazios ficam vazios). Tópico novo é criado; módulo que não existe é erro (a planilha não cria módulos). A importação não exclui processos. Prévia com novos, alterações e erros por linha antes de aplicar.
- A importação só altera `MOD` na tela: depois vale o fluxo normal de Salvar parcial / Salvar e publicar, com a leitura do servidor e o aviso de publicação de outra tela (1.12.14/1.12.15).

## Painel Financeiro

- Menu Painel Financeiro (`financeiro.js`): indicadores, pódio, ranking de vendedores e de revendas, tendência de 12 meses, funil e maiores contratos, com filtro de período (Este mês, Mês passado, Trimestre, Este ano, 12 meses) e, para o ADM, de revenda.
- Quem vê: ADM vê tudo (lê as propostas criadas nos últimos 24 meses); o gerente da revenda vê a equipe (mesma leitura do Hoje, regra de `docs/revendas-firestore.rules`); o vendedor vê só as próprias propostas, sem rankings. Os dados só são lidos quando a tela abre.
- Definições: enviada = saiu para o cliente (`enviadaEm` ou `criado`, fora as pendentes de envio); aceita = `ctAceitoEm`; receita recorrente nova = soma de `totMen` dos contratos aceitos no período; Convertidos em Negócio efetivo (conversão) = das enviadas no período, quantas já têm contrato aceito; ticket médio = receita ÷ aceitos. Período em andamento compara com o período anterior até o mesmo dia. A revenda de cada vendedor vem de `usuarios/{uid}.revenda`.
- O pódio mostra a selfie (`fotos/{uid}`) quando a regra deixa ler; senão, as iniciais.
- O ranking de revendas mostra o logo da revenda (`revendas/{id}.base.logoRev`, o mesmo da proposta), a menos que ela esteja marcada sem logo (`base.semLogo`); sem logo, as iniciais do nome.
- Aba Metas (ADM e gerente; o vendedor não vê): realizado x meta de receita recorrente nova, contratos aceitos, propostas enviadas e conversão mínima. As metas ficam em `metas/{AAAA-MM}_{rid}` (`mes`, `revenda`, `mrr`, `aceitas`, `enviadas`, `conv` em %), uma por revenda e mês; só o ADM grava, em Definir metas (sugestão = média dos 3 meses anteriores + 10%, ou copiar o mês anterior). Período com vários meses soma as metas mensais (conversão: média); se só alguns meses têm meta, meta e realizado contam só esses meses. Ritmo = dias úteis passados (seg. a sex., sem feriados nacionais fixos, contando hoje) ÷ dias úteis do período; projeção = realizado ÷ ritmo. O ADM vê o ranking de revendas por % da meta e, ao tocar numa revenda (ou filtrar), os vendedores, o histórico de 6 meses e os alertas; o gerente vê a própria revenda. Precisa das regras de `docs/metas-firestore.rules`.
- Metas individuais: `metas/{AAAA-MM}_{rid}.vendedores` = `{ uid: { mrr, aceitas, enviadas } }`, gravado em Distribuir meta pelo gerente da revenda (só esses campos, numa meta que já existe) ou pelo ADM. A revenda mostra cada pessoa x a própria meta; o ADM vê o Pódio da meta; o vendedor vê "Minha meta" (anel, o que falta, indicadores). Avisos no sino (`window.shotgunAvisos('metas', ...)`, montados no login sem gravar nada): meta do mês definida, distribuir (gerente), abaixo do ritmo nos dias 10 e 20 e meta batida.

## Roteiro

- Menu Roteiro (`roteiro.js`): o vendedor monta o dia de visitas com os postos da base ANP. Lista em Meus roteiros (próximos e anteriores); o ADM e o gerente da revenda veem também os da equipe (só leitura para o gerente).
- Mapa: Leaflet + OpenStreetMap (o mesmo do Radar), com os postos do Estado escolhido. Quem não é ADM vê só os Estados de atuação da revenda. Filtros de cidade, bandeira, porte (faixas de Parâmetros Proposta > Valores de base), situação no CRM e nome/CNPJ. A cor do ponto vem de `window.crmSituacoes()` (crm.js): nunca contatado, lead aberto, cliente (contrato aceito) ou perdido.
- Lista Postos da ANP (painel do editor, abaixo das paradas): os mesmos postos de `filtrados()`, com Estado, cidade e bandeira ligados aos filtros do mapa, ordem por nome ou tancagem, 40 por página; o nome centraliza o posto no mapa e Adicionar põe no roteiro.
- Ordenar pelo menor caminho: matriz de tempos de carro do OSRM público (`router.project-osrm.org`, o mesmo do km da proposta) e, no aparelho, vizinho mais próximo + melhorias 2-opt e mover parada. O custo simula o dia (direção, visitas, espera e multa por chegar atrasado nas demonstrações de horário fixo). Sem o OSRM, linha reta × 1,3 a 45 km/h, avisado na tela. Até 25 paradas por roteiro.
- Ordem automática: com `autoOrdem` ligado (padrão, caixa Manter as paradas no menor caminho), adicionar parada, mudar a partida ou a volta reordena sozinho (`autoOrdenar`, mesma matriz e `ordenar`, com espera de 0,7 s e descarte se as paradas mudaram no meio). Mover com as setas desliga (`autoOrdem: false` gravado no roteiro). A lista Postos da ANP tem a ordem Perto do caminho (distância até o traçado ou à linha entre as paradas).
- O traçado e os km/tempos de cada trecho vêm da rota do OSRM na ordem atual. O ponto de partida digitado é localizado pelo Nominatim (OpenStreetMap); também dá para usar o GPS do aparelho.
- Demonstrações presenciais da Agenda no dia do roteiro podem entrar como parada de horário fixo (local pelo CNPJ do lead na ANP; sem ele, pelo local ou pela cidade do lead).
- Navegação: cada parada abre o Google Maps ou o Waze; a rota inteira abre no Google Maps, em trechos de até 10 paradas (limite do link).
- Na rua (fase 2): o roteiro do dia aparece no topo da lista com Iniciar roteiro. O modo do dia mostra uma parada por vez (Navegar, Waze, Cheguei). Cheguei grava a hora e o GPS (`visita.lat/lng` e `dist`, em metros até o ponto da ANP); não há rastreio contínuo. O resultado (com quem falou, como foi, observação) vai para o CRM: nota `Visita` no lead (`arrayUnion` em `notas`) ou lead novo com origem `Roteiro` e o resumo da ANP, só quando houve conversa. Pediu proposta leva o lead de Lead a Qualificado, Voltar em grava `prox`, Sem interesse vai para Perdido com o motivo; Agendar demonstração abre a Agenda (`window.agendaNova`). Pular guarda o motivo. No fim, o resumo e Lançar km em Despesas (`window.sgDespNovaKm` em despesas.js, Km rodado sem ida e volta, porque o total do roteiro já inclui a volta).
- Inteligência (fase 3): Sugerir paradas procura postos a até 5 km do caminho (traçado do OSRM ou linha entre as paradas), nesta ordem: lead com `prox` vencido ou na semana do roteiro, novo na ANP há até 15 dias (`anp/novos.json`), em construção no Radar (`radar_empreendimentos` do Estado), filial da mesma rede (8 primeiros dígitos do CNPJ) de uma parada, lead/cliente sem visita há 60 dias (visitas dos roteiros e notas `Visita` do lead) e postos grandes nunca contatados. No máximo 8 por grupo. A parada adicionada guarda `sugestao` com o grupo.
- Local do posto: no Cheguei a mais de 300 m do pino (ou em posto sem coordenada), "Usar minha posição para este posto" grava `anpCoords/{cnpj}` (`lat`, `lng`, `uf`, `uid`, `nome`, `em`, `antes`, `roteiro`). O mapa do Roteiro aplica esses locais por cima do índice da ANP para todas as revendas. Posto sem coordenada aparece na busca e entra com `semLocal` no centro da cidade (Nominatim).
- Gerente monta para o vendedor: em + Novo roteiro, o gerente (ou o ADM) escolhe o vendedor; o roteiro é gravado com `owner` do vendedor, `revenda` dele e `criadoPor`. O gerente altera os roteiros da revenda que ainda não foram iniciados e exclui os que montou.
- Regras da fase 3 (gerente cria/altera, `anpCoords`): `docs/roteiros-firestore.rules`.
- Viagem de vários dias: no editor cabem até 60 paradas (`MAX_VIAGEM`); acima de 25 ou passando das 18h aparece Dividir em dias. As paradas são ordenadas (OSRM `table` + `ordenar`) e cortadas em dias pela hora de saída, tempo de visita e linha reta × 1,3 a 45 km/h; o dia 2 em diante sai do pernoite (última parada do dia anterior), só o último volta ao ponto de partida, domingos são pulados e demonstrações de hora marcada ficam no dia 1. Cada dia é um `roteiros/{id}` com `viagem` `{ id, dia, de }`.
- Painel de Leads, quadro Trabalho de rua (`painel-leads.js`): lê `roteiros` (ADM: `data` dos últimos 24 meses; gerente: `revenda`; vendedor: `owner`) e mostra visitas por semana, conversas, leads novos na rua, leads das visitas que viraram proposta/contrato (pela etapa de hoje), km e km por contrato, com tabela por vendedor para gerente e ADM.
- Mapa offline: não há, de propósito. A política de uso dos tiles do OpenStreetMap proíbe baixar áreas para uso offline (https://operations.osmfoundation.org/policies/tiles/). O roteiro e as visitas já funcionam sem sinal pelo cache do Firestore; para o mapa, o vendedor pode baixar a região no Google Maps (mapas offline) antes de sair.
- Gravação sem esperar a rede: o cache do Firestore aplica na hora e sobe quando a conexão voltar.
- Dados: `roteiros/{id}` (`owner`, `vendedor`, `revenda`, `data`, `saida`, `partida`, `voltar`, `durVisita`, `paradas`, `km`, `min`, e na fase 2 `status` (`andamento`/`concluido`), `iniciado`, `concluido`, `kmLancado`, `paradas[i].visita` e `paradas[i].pulada`). Precisa das regras de `docs/roteiros-firestore.rules` publicadas no Firestore (a fase 2 não muda as regras).
- Postos: `anp/uf/UF.json` ganhou latitude, longitude, tancagem (m³) e bicos depois das 4 colunas da pesquisa (`scripts/anp-uf.mjs`, chamado pela tarefa diária). Para regravar o índice a partir de `anp/postos`: `node scripts/anp-uf.mjs`.

## Revendas

- Administração > Revendas (só ADM): `revendas/{id}` guarda `nome`, `estados` (UFs de atuação) e `gerentes` (lista de uids: a revenda pode ter vários gerentes, todos com os mesmos poderes). O campo antigo `gerente` (um uid) continua gravado com o primeiro da lista, para as regras e os aparelhos na versão anterior; revenda sem `gerentes` vale pelo `gerente`. O vínculo de cada pessoa fica no cadastro dela (`usuarios/{uid}.revenda`), então cada usuário pertence a uma revenda só. Os Estados de atuação de cada usuário são os da revenda dele (sem revenda, nenhum; o ADM vê todos). O antigo `usuarios/{uid}.estados` continua no Firestore, mas não é mais lido nem mostrado. A tela Usuários também troca a revenda.
- Cada gerente da revenda vê Parâmetros Proposta e publica em `revendas/{id}/parametros/proposta` (cópia completa dos parâmetros). Os usuários da revenda carregam esse documento; se ele não existir, usam `config/parametros`. O ADM sempre edita os gerais e pode apagar os da revenda ("Voltar aos parâmetros gerais"). O Logo do PDF (logo da Argo: `logo`, `logoW`, `logoH`) é só do ADM: a seção fica escondida para o gerente, o app não grava esses campos nos parâmetros da revenda e sempre usa os de `config/parametros`, e as regras recusam o gerente gravar ou mudar esses campos em `revendas/{id}/parametros/proposta`.
- Logo da revenda (`base.logoRev`, com `logoRevW`/`logoRevH`) e valores de base (R$ por km, validade, portes por tancagem e bases de deslocamento) ficam no cadastro da revenda (`revendas/{id}.base`), editados em Administração > Revendas: o ADM em todas, o gerente só no cartão da revenda dele ("Sua revenda"). Os Parâmetros Proposta do gerente só mostram um aviso com atalho para lá. Campo vazio segue o valor geral (`config/parametros`). O app aplica esses valores por cima dos parâmetros carregados.
- Dois logos por revenda: `base.logoRev` (+W/H) é o de fundo escuro e `base.logoRevClaro` (+W/H) o de fundo branco, cada um com envio próprio no cadastro (Administração > Revendas). O PDF (cabeçalho escuro) usa o de fundo escuro, ou o de fundo branco se só houver ele (`logoRevEf` no auth.js). O Painel Financeiro usa o de fundo branco no tema claro e o de fundo escuro no tema escuro, com o fundo do quadro combinando; falta um, vale o outro.
- Topo da tela principal (`logo-topo.js`): cada pessoa vê o logo da própria revenda à direita do cabeçalho, antes do botão do tema. Tema claro: fundo branco, transparente, fundo escuro; tema escuro: fundo escuro, transparente (se o desenho for claro), fundo branco. Sem logo, sem revenda ou com a opção "Não vincular" marcada, entra o da Argo (`icons/argo-logo.png` e `icons/argo-logo-negativo.png`).
- Visualizar prévia (`logo-previa.js`, botão no bloco Logo da revenda, ADM e gerente): mostra o logo em todos os lugares onde aparece, com o código de cada um: `buildPdf` com um cliente de exemplo (1ª página pelo pdf.js), o cabeçalho de `aprovar.html`, `contrato.html` e `complementar.html` com o `marca-cliente.js` (`window.sgMarcaPrevia`) o topo da tela principal e as linhas dos rankings nos dois temas. Não grava nada. Lugar novo com o logo da revenda? Acrescente lá.
- Precisa das regras de `docs/revendas-firestore.rules` publicadas no Firestore.
- A tela Hoje do vendedor também mostra as propostas de outros vendedores com cliente nos Estados de atuação da revenda (só leitura, pelo campo `propostas/{id}.uf`). Precisa das regras de `docs/estados-firestore.rules`.

## Notas fiscais (NFS-e das revendas para a Argo)

- Aba Notas fiscais (`nfse.js`), para o ADM e o gerente de revenda: cada revenda emite todo mês a NFS-e dela para a Argo pelo Emissor Nacional, com conferência antes, histórico, PDF, XML, verificação e cancelamento.
- O valor mensal e os dados fiscais ficam no cadastro da revenda (`revendas/{rid}.nfse`, Administração > Revendas). O certificado A1 vai cifrado para `nfseCofre/{rid}`; o histórico fica em `notasFiscais/{id}`.
- A emissão roda em funções do Firebase (`functions/`), porque a API exige mTLS com o certificado. Ativação (plano Blaze, chave mestra, deploy e regras): `docs/nfse.md`.

## Importação do sistema antigo (Argo Sistemas)

- `scripts/importar-argo/importar.mjs` lê o backup em .csv do sistema antigo no computador do ADM (os arquivos não saem dele) e traz: cards do funil como leads do CRM (`crm`, com os comentários em `notas`) e contratos assinados como propostas legado (`propostas/{argo-q-…}`, `status: 'aprovada'`, `ctAceitoEm`). Propostas em aberto viram nota no lead. Selfies, documentos, CPF/RG, IP, logs e anexos ficam só no backup.
- Sempre simula antes: sem `--gravar` só gera as planilhas de conferência (`importacao-argo-saida/`). Com `--chave` (conta de serviço) compara com o Firestore, só lendo. Dono de cada lead/proposta pelo `de-para.json` (modelo em `de-para.exemplo.json`). `--desfazer` apaga o que o import criou e tira as notas acrescentadas.
- Deduplicação pela mesma chave do CRM (CNPJ com 14 números; sem CNPJ, o nome normalizado). Lead que já existe no Shotgun só ganha as notas antigas (`legadoJuntado`); etapa, dono e próximo contato não mudam. Contrato de cliente que já tem contrato aceito no Shotgun não entra.
- Tudo leva `legado: 'argo-sistemas'`. No app, a proposta legado aparece no quadro na coluna No TASK com "sistema antigo", sem passos, PDF, link do cliente, Pré TASK ou TASK; não entra no Hoje, na importação do TASK, no vínculo por CNPJ dos cards do TASK nem no lead automático. Conta como cliente no CRM, no Roteiro e no Painel Financeiro (mês do aceite). Leads importados vêm com `fantasia` vazio para o app não consultar a Receita um por um.
- PDFs dos contratos assinados: `scripts/importar-argo/anexar-pdfs.mjs --backup <pasta> --pdfs <pasta dos PDFs> [--chave …] [--gravar]` liga cada `Contrato_<título>_<8 hex>.pdf` ao contrato antigo (começo do id em `contracts.csv`) e à proposta `argo-q-<quote_id>`. Simula antes (`conferencia-pdfs.csv`); de vários PDFs do mesmo contrato fica o mais recente. Grava em `propostas/{id}/arquivo/legado` (`nome`, `tamanho`, `partes`) e pedaços base64 em `arquivo/legado-000…` (limite de 1 MB por documento), mais o campo `legadoPdf` na proposta. Na tela Contratos o contrato legado mostra "Ver contrato assinado (PDF)". Usa a regra que já existe para `arquivo/{f}`. `--desfazer` apaga.

## Exclusão total de propostas

- Administração > Excluir propostas (só ADM, `excluir.js`): lista todas as propostas, inclusive versões substituídas e vias iguais aprovadas, com busca por número, cliente, CNPJ ou vendedor e filtros de situação e vendedor. Marca uma ou mais e confirma digitando EXCLUIR.
- Apaga a proposta, `arquivo/pdf` e `arquivo/contrato`, `anexos` (com as `partes`), `etapa2/resposta`, `etapa4/dados`, `duvidas` e os cards do TASK criados dela (`tasks/{id}` e os com `propostaId` igual). Card de cadastro direto só vinculado (`propostaVinc`) fica, sem o vínculo. Com a opção marcada, as versões anteriores (Atualizar / Refazer) saem junto. O lead do CRM fica.
- Serve para destravar uma proposta nova bloqueada por "o cliente já aprovou a proposta nº ... com os mesmos valores".

## Reajuste anual de preços

- Administração > Parâmetros Proposta > Reajuste anual (só ADM, `reajuste.js`): percentual, arredondamento (centavos ou reais inteiros) e o que reajustar (licenças, mensalidades, R$ por km, revendas). "Simular reajuste" mostra a prévia antes → depois de cada preço sem gravar; "Aplicar" (dois toques) grava e mostra o resumo.
- Muda: `catLic`/`catMen` (itens isentos ou com preço zero ficam iguais), `vkm`, preços próprios dos templates (`templates[].lic|men[].price`; preço igual ao do catálogo volta a seguir o catálogo) e valores em "R$ ..." escritos no texto de um item quando batem com o preço antigo de um item reajustado (ex.: "PDVs adicionais: R$ 72,00"). Nas revendas: `revendas/{id}/parametros/proposta` (mesmos campos) e `revendas/{id}.base` (`vkm` e `templates`). Usa as regras que já existem.
- Os parâmetros gerais são publicados na hora (junto com qualquer alteração ainda não publicada no aparelho). O histórico fica em `config/parametros.reajustes` (últimos 20). Propostas já criadas não mudam.

## Novidades a cada versão

- `novidades.js` guarda o que mudou em cada versão, em linguagem de usuário. Quando o app atualiza, a janela "Novidades" abre sozinha uma vez (por usuário, em cada aparelho), depois do login. Tocar em "Versão ..." no cabeçalho reabre a janela, que também tem o botão "Forçar atualização do app".
- Todo PR que sobe a versão do `sw.js` acrescenta no topo de `novidades.js` uma entrada com a mesma versão (instruções no começo do arquivo).
- A versão segue o formato A.MM.DD.NNN, por exemplo 1.12.06.007: ano do app (1 = 2026, 2 = 2027...), mês, dia (data de Cuiabá) e o número da publicação no dia, que volta a 001 quando o dia vira. `node scripts/versao.mjs --aplicar` calcula a próxima e grava no `sw.js`; o PR confere com `--conferir` (tarefa `.github/workflows/versao.yml`). Em 05 e 06/12/2026 o ano saiu com 2 dígitos (26.12.06.006); o app trata essa forma como igual à nova. As versões antigas (A.M.R, como 1.13.11, e números simples até 301) continuam reconhecidas e sempre contam como mais velhas. Mudança sem nada visível pode ficar sem entrada.

## Entrar como outro usuário (ADM)

- Administração › Usuários › **Entrar como este usuário** (só ADM; não aparece para outro ADM nem para bloqueado/desativado). O 1º toque arma, o 2º entra.
- O servidor (`functions/index.js`: `entrarComo`, `voltarAdm`; regras em `functions/como/regras.js`) gera um login do usuário com a marca `comoAdm` no token. A sessão é a da pessoa: as regras do banco valem como para ela e **o que for gravado fica no nome dela**. Não pede troca de senha nem cadastro e não grava o tema no cadastro dela.
- Faixa roxa no topo (`#comoFaixa`, `auth.js`) com **Voltar para o ADM**, que volta sem senha até 12 h depois de entrar. Sair também volta para o ADM.
- Log do sistema: "Entrou como..." e "Voltou para o ADM" (gravados pelo servidor, no nome do ADM) e tudo o que a sessão registrar sai como "Jaime (ADM Diego)".
- Detalhes e o que fazer se o servidor recusar: `docs/entrar-como.md`.

## Nova senha e e-mails da conta

- `acao.html` é a página das ações de conta do Firebase (criar nova senha, confirmar e-mail), em português e com a marca Shotgun. O app pede os e-mails em `pt-BR`.
- Configuração no Console do Firebase (idioma dos modelos e URL de ação): `docs/emails-firebase.md`.

## Aceite do contrato (contrato.html)

- Assistente em 5 etapas: Identificação (representante, com a sugestão gravada junto do contrato), Documentos (RG ou CNH: foto de frente e verso ou PDF digital; contrato social em PDF se ainda não veio no Pré-Contrato, senão só a miniatura), Contrato (prévia somente leitura e PDF), Selfie e Aceite (termo, assinatura digitada igual ao nome e confirmação).
- Conferências feitas no aparelho, sem serviço pago: foto do documento com tamanho mínimo, luz e foco; PDF legível; selfie com um rosto só, de frente e de olhos abertos (`rosto.js`, o mesmo do cadastro). A selfie é tirada sozinha no fim de uma contagem de 3 s com o rosto enquadrado (anel e número, `anel()` em `rosto.js`; sair do lugar recomeça), sem prova de vida desde a 1.12.23.001: `ctAceite.selfie.provaDeVida` só é `true` nos aceites antigos; `camera` diz se foi tirada na hora ou enviada.
- Documento: duas opções, "RG ou CNH" (foto frente e verso) e "RG ou CNH digital" (PDF). O tipo (RG ou CNH) é descoberto sozinho lendo o texto do documento no aparelho (`tipo-doc.js`, Tesseract.js em `lib/tesseract`, carregado só quando precisa e fora do `sw.js`); no PDF, primeiro pelo texto do próprio arquivo. O cliente pode trocar na faixa "Identificamos: ..."; sem reconhecimento, ele escolhe. Foto de cabeça para baixo é desvirada. O registro guarda `documento.tipoAuto`.
- Câmera do documento: `documento.js` acha as bordas do documento no vídeo (sem biblioteca), mostra o contorno, tira a foto sozinho quando o documento fica parado ~0,8 s e recorta corrigindo a perspectiva. "Tirar foto" continua como opção manual; sem o módulo, vale o recorte pela moldura.
- Selfie no computador: o QR Code abre `contrato.html#{id}/selfie/{anexo}` no celular, que grava a foto nesse anexo; o computador acompanha o anexo e avança sozinho.
- Grava na proposta os mesmos campos de antes (`ctAceitoNome`, `ctAceitoCpf`, `ctAceitoCargo`, `ctAceitoEm`: funil, Pré TASK e TASK seguem iguais) e o registro em `ctAceite` (representante, assinatura, documento e selfie com SHA-256 de cada arquivo, contrato social, IP e cidade por `ipapi.co`, GPS se o cliente permitir, data, navegador e `hash` SHA-256 de tudo). Os arquivos vão para `propostas/{id}/anexos` (campo "Aceite: ...").
- Regras do Firestore: `docs/aceite-firestore.rules` (campo `ctAceite` no aceite e leitura da selfie e do contrato social só enquanto o aceite está pendente). Sem elas, o registro vira o anexo "Aceite: registro", a selfie é tirada no próprio aparelho e o contrato social fica opcional. O contrato gerado leva `csAnexo` (contrato social do Pré-Contrato) para a página mostrar a miniatura.
- **Provisório: aceite simples.** Faixa abaixo das etapas com o botão "Aceite simples": nome, "li e concordo" e confirmação, sem documento, contrato social, selfie e assinatura. Grava os mesmos `ctAceito*` e um `ctAceite` com `simples: true` e `caminho: 'aceite-simples'` (com IP, data e hash, sem arquivos); a TASK, o PDF do contrato e o certificado mostram "Aceite simples (provisório)". Para tirar, apague os trechos marcados com `PROVISÓRIO aceite simples` em `contrato.html`, `auth.js` e `contrato-pdf.js` (e este item).
- Tela final: hash de integridade e "Ver certificado de aceite" (PDF gerado no aparelho). Não há envio de e-mail (o app não tem servidor); o consultor é avisado pelo WhatsApp como antes.

## Informações complementares (complementar.html)

- Botão "Enviar Solicitação de informações complementares" no Passo 4 · Pré TASK do card: abre o WhatsApp do contato da proposta com o link `complementar.html#<id da proposta>` (ou copia o link). Cada envio fica em `propostas/{id}.e4Envios`.
- O cliente preenche certificado digital A1 (senha conferida no aparelho com `lib/forge.min.js`), logo, telefone do estabelecimento, contato/e-mail/telefone de cobrança, regime tributário, contabilidade e contador, e dados bancários para homologação de boletos.
- Grava como o Pré-Contrato: anexos em `propostas/{id}/anexos` (campos "Certificado digital" e "Logo", que o Pré TASK traz para os campos dele), texto em `etapa2/resposta.campos` (com o grupo na frente) e, quando o Pré-Contrato tem o campo marcado "Pré TASK" correspondente (ou o Regime Tributário), também em `etapa2/resposta.valores`, para o Pré TASK abrir preenchido. Campos do contrato não são alterados.
- Andamento (1.11.363): a página grava em `etapa2/resposta.valores.compStatus` quando o cliente abriu (`abertoEm`, `aberturas`), quantos itens já preencheu (`preenchidos`/`total`, só a contagem) e quando respondeu (`respondidoEm`, `depois`). O card escuta esse documento (só propostas com o formulário enviado e Pré TASK não salvo) e mostra a linha do tempo, troca o botão para "Preencher Pré TASK", atualiza a tela Hoje e avisa no sino (`shotgunAvisos('comp')`). Não precisa de regra nova.
- Regra opcional: `docs/complementar-firestore.rules` (marca `compEm`/`compN` na proposta para o card mostrar quando chegou).

## Agenda de demonstrações

- Menu Agenda (`agenda.js`): demonstrações do sistema, sempre ligadas a um lead do CRM. Quem apresenta é o vendedor dono do lead. Modos Semana, Dia e Próximas; os "Próximo contato" dos leads em aberto aparecem como lembrete (atrasados em vermelho); o lembrete some quando o lead já tem demo válida (não cancelada, não remarcada, não "não compareceu") com data igual ou posterior ao `prox`. Cada lembrete tem os botões Reagendar e Feito, que gravam um novo `prox` e uma anotação no histórico.
- As demonstrações ficam no próprio lead, em `crm/{id}.demos` (lista com `id`, `data`, `hora`, `dur`, `formato`, `link`, `local`, `participantes`, `obs`, `status`). Por isso valem as mesmas regras do CRM, sem regra nova no Firestore: o vendedor vê as dele e o ADM vê todas (com filtro por usuário).
- Andamento (`status`): agendada, confirmada, realizada (com `resultado`: proposta, pensar ou sem), naocompareceu, remarcada (na tela "Reagendada": obriga nova data e hora, repete o resto da demo original e `remarcadaPara` aponta a demo nova) e cancelada (`motivoCanc`). Os botões Realizada, Reagendada e Cancelada também ficam embaixo de cada card da Agenda. Cada mudança grava uma anotação "Reunião" no histórico do lead. Realizada move o lead em aberto para Qualificado, ou para Perdido quando não há interesse; "Vai pensar" grava o Próximo contato.
- Planejado × real: Realizada pede a hora em que começou (`horaReal`) e a duração real (`durReal`). Editar a data ou a hora de uma demo já agendada guarda o primeiro horário em `agOrig` e anota a mudança no histórico. Na tela (sem gravar nada) há também Em andamento (entre o início e o fim) e Atrasada (passou do fim sem resultado). Os cards da Agenda e da tela Hoje mostram horário anterior, origem da reagendada e atraso de início.
- Avisos sem gravar nada: a Agenda monta os avisos do sino (`window.shotgunAvisos('agenda', lista)`, em `notificacoes.js`) só para quem apresenta: demo agendada por outra pessoa, lembrete no dia e "Como foi a demonstração?" depois do horário. O lido/não lido usa o mesmo `notifLidas` do sino. A tela Hoje ganha o bloco "Demonstrações de hoje".
- Cliente: "Confirmar pelo WhatsApp" (wa.me com a mensagem pronta, assinada "- Argo" como as outras mensagens ao cliente; o envio fica anotado no histórico do lead) e "Adicionar ao Google Agenda" (link `calendar.google.com/calendar/render?action=TEMPLATE`, com fuso do aparelho e convite para os participantes com e-mail). Sem integração automática.
- A Agenda não lê o banco: recebe os leads do `crm.js` pelo evento `crm-dados`. O formulário avisa quando a pessoa já tem outra demonstração no mesmo horário.

## Despesas (Fase 1: lançar, ler e vincular)

- Menu Despesas (`despesas.js`): lista do mês por dia, totais (total, reembolsar, venda e implantação), busca e "+ Nova despesa". O ADM e o gerente da revenda trocam entre Minhas e Equipe.
- Comprovante: Fotografar ou Galeria/PDF. A foto é reduzida no aparelho (JPEG, lado maior 1600 px) e vai para a função `despesaLer` (`functions/despesas/ler.js`), que pede ao Claude CNPJ, estabelecimento, valor, data, cidade, tipo e a chave da NFC-e (saída em JSON com esquema). Os campos lidos ficam marcados com o brilho laranja; o que a pessoa muda deixa de ser marcado. Sem a função ativada, o app avisa e a pessoa preenche à mão. Ativação, custo e limite diário: `docs/despesas.md`.
- QR Code da NFC-e (sem IA): câmera com `BarcodeDetector` (ou `lib/jsqr.js`, carregado só quando o navegador não tem), ou a chave de 44 números digitada. A chave dá CNPJ, UF, número e série; o QR em contingência traz também dia e valor. O estabelecimento vem da consulta do CNPJ (`window.cnpjInfo`). A foto do cupom também é varrida atrás do QR. A despesa com chave grava com o id `nfce_<chave>`, então a mesma nota não entra duas vezes (nem por outra pessoa).
- Km rodado: saída (bases da proposta), destino (cidade do lead ou do TASK), ida e volta, distância pela mesma rota da proposta (`window.sgRotaKm`, OSRM ou linha reta + 30%) e o R$ por km dos parâmetros (`window.sgCfgKm`), que a pessoa pode ajustar.
- Quem paga: Reembolsar para mim, Cartão da empresa ou Repassar ao cliente (`quemPaga`). Aprovação e pagamento ficam para a Fase 2: por enquanto toda despesa fica `status: 'lancada'`.
- Vínculo: Lead (custo de venda), TASK (custo de implantação, guarda também o módulo quando lançado dos Módulos) ou nenhum. Sugestões: lead com demonstração na data da despesa (Agenda) e leads/TASKs da mesma cidade. A lista de leads vem do evento `crm-dados`; a de TASKs, de `window.sgTkLista` (cards que a pessoa enxerga).
- Blocos: `window.sgDespBloco(tipo, id, ctx)` desenha o bloco Despesas no lead (`crm.js`, depois das demonstrações), na ficha do cliente (despesas dos leads do cliente e dos TASKs com o mesmo CNPJ, separadas em venda e implantação) e nos Módulos do TASK (`task.js`). Os blocos se atualizam sozinhos quando chega uma despesa nova.
- Dados: `despesas/{id}` (`uid`, `nome`, `revenda`, `tipo`, `valor`, `data`, `cnpj`, `estab`, `cidade`, `obs`, `quemPaga`, `vinc` `{ tipo, id, nome, cidade, cnpj, mod?, modNome? }`, `vincId`, `origem` foto/arquivo/qr/km/manual, `ia`, `iaCampos`, `nfce`, `km`, `temArq`, `status`) e o comprovante em `despesas/{id}/arquivo/comp` (`b64`, `midia`). Leitura: o ADM lê tudo, o gerente lê as da revenda, os demais só as próprias. Regras: `docs/despesas-firestore.rules`.
- Perfil só TASK (técnicos) também vê o menu Despesas e o bloco nos Módulos, para lançar as despesas da implantação.
- Prévia sem Firebase (capturas e testes): `window.sgDespDemo({ perfil, admin, lista, leads })` e `window.sgDespDemoAbrir({ ctx, campos, id })`.

## Fluxo até o TASK pronto

- O cliente entra por três caminhos: **Lead** (CRM), **Proposta** (o app cria o lead sozinho, `crm/auto-<id da proposta>`, origem "Proposta direta", se ainda não houver lead com o mesmo CNPJ ou nome) e **cadastro direto no TASK** (perfis TASK e ADM, sem proposta nem contrato). O card mostra a origem e a fase: "Em preparação" (Pré TASK incompleto) ou "Pronto para as equipes".
- Manuais de extração do Sistema Legado: nos Parâmetros Pré TASK, o ADM anexa um PDF (até 15 MB) ou cola um link para cada sistema da lista (`E4.manuaisLegado`, publicado com o formulário). O PDF fica em `manuais_legado/{id}/partes`, que precisa da regra de `docs/manuais-legado-firestore.rules`. No Pré TASK, o ícone de manual aparece ao lado do campo quando o sistema escolhido tem manual.
- Cadastro direto: o "+ Novo cadastro" abre o Pré TASK completo. Tudo fica no próprio card (`tasks/{id}.pre4`, com o Pré-Contrato opcionais em `pre4.v2`); os anexos ficam em `tasks/{id}/anexos`, que precisa da regra de `docs/task-direto-firestore.rules`. Uma proposta aprovada pode ser vinculada depois (`propostaVinc`).
- Módulos: cada módulo principal é a área de trabalho de uma equipe e fica "Aguardando liberação" até a regra `libera` valer (TASK pronto, processo de outro módulo finalizado ou sempre liberado; o ADM muda em Parâmetros Pré TASK > Módulos do TASK). Ao liberar, o setor recebe aviso no sino. Quem é do setor anterior ou o ADM pode "Liberar agora". Módulo que já tinha trabalho começado continua liberado.
- Tópicos de processos (1.12.9): em Parâmetros Módulos TASK cada módulo pode ter `topicos` (`[{ id, t }]`, na ordem da tela) e cada processo guarda o tópico em `top`. No card, a seção Processos agrupa por tópico (título, barra, contagem e "Finalizar tópico"); processo sem tópico, ou com tópico excluído, fica em "Geral", no fim. Sem tópicos, a lista é a de antes. O status continua por processo (`tasks/{id}.mods[mid].proc[pid]`), então mudar o tópico não mexe no andamento. Não precisa de regra nova.
- Foto ao finalizar (1.12.10): processo com `foto: true` (Parâmetros Módulos TASK, coluna "Foto ao finalizar") só vai para Finalizado com foto. A foto é reduzida no aparelho (JPEG, lado maior 1600 px) e gravada em `tasks/{id}/anexos/{aid}` (+ `partes`), com `campo` "Foto do processo: ...", usando a mesma regra dos anexos do cadastro direto (`docs/task-direto-firestore.rules`). O processo guarda `proc[pid].foto = { aid, nome, por, em, w, h }`, mantida nas trocas de status. "Finalizar tópico" pula os processos sem a foto exigida. O "Finalizar todos" do módulo saiu do card na 1.12.11.
- Status "Não executado" (`ne`, 1.12.10) substituiu "Em andamento" (`an`) e exige motivo (`proc[pid].motivo`). Andamento antigo gravado como `an` é lido como Iniciado (`in`) sem regravar o card; resolver uma pendência devolve o processo para Iniciado. Depois de salvo como Não executado, o processo não vai mais para Finalizado (nem com ressalvas), o "Finalizar tópico" o pula e não entra na lista de processos da pendência; só o ADM reabre (Não iniciado, Iniciado ou Parado).
- "Finalizado com ressalvas" (1.12.12) grava `st: 'fi'` com o texto em `proc[pid].ress` (obrigatório), então conta como finalizado em tudo (contadores, liberação dos módulos, Minhas tarefas). Respeita a foto exigida e o link da base. Na tela é o botão `fr`.
- Não executados contam à parte como "com ressalva" (1.12.13): contador do módulo, de cada tópico, menu de módulos e card, com um trecho da barra em outra cor; o módulo não chega a 100%.
- "Finalizar tópico" (1.12.13) não finaliza processos em massa: só fica ativo quando todos os processos do tópico estão `fi` (com ou sem `ress`) ou `ne`, e grava `tasks/{id}.mods[mid].topFim[topId] = { por, em }` (`_geral` para os sem tópico). Se algum processo reabrir, o tópico volta a aparecer como aberto.
- Parâmetros Módulos TASK (1.12.14): "Salvar parcial" grava o rascunho em `config/modulos` nos campos `rascunho` (JSON), `rascEm` e `rascPor` (setDoc com merge, mesma regra da publicação). O app e o sino continuam lendo só `json`. Ao abrir a tela, o ADM recebe o rascunho; publicar regrava o documento inteiro e apaga o rascunho; "Descartar rascunho" apaga os três campos. Antes de publicar, a tela confere se `em` mudou desde que carregou (outro aparelho ou aba publicou) e pede um segundo toque para substituir.
- 1.12.15: a tela lê `config/modulos` com `getDocFromServer` (até 3 tentativas). O `getDoc` com o cache persistente podia devolver uma cópia velha ou "não existe" e a tela abria com os módulos padrão ("Usando os módulos padrão"); publicar dali apagava a configuração real. Sem leitura do servidor, a edição fica bloqueada com "Tentar de novo". Depois de publicar, relê do servidor para confirmar. Um `onSnapshot` atualiza a tela com publicações de outro aparelho quando não há alteração local.
- "Restaurar padrão" (Pré-Contrato, Pré TASK, Módulos TASK e Contrato) só aparece e só funciona para o ADM.
- Pendências (`mods[mid].pend`) e diário (`mods[mid].hist`, últimas 200 entradas) ficam no card. Pendência ligada a um processo deixa o processo Parado até ser resolvida.
