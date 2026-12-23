# Radar de Novos Postos – MT, RS, SC, PR, SP, SE, PA, TO, RO, GO e MS

Módulo da aba **Radar de Clientes → Em construção** (Estados MT, RS, SC, PR, SP, SE, PA, TO, RO, GO e MS) que procura, todo dia, publicações oficiais sobre abertura, ampliação e licenciamento de postos de combustíveis em Mato Grosso, no Rio Grande do Sul, em Santa Catarina, no Paraná, em São Paulo, em Sergipe, no Pará, no Tocantins, em Rondônia, em Goiás e em Mato Grosso do Sul. Acima da tela, além do Estado, há um filtro de Cidade que vale para todas as partes do Radar. O objetivo é achar o posto na fase de protocolo (pedido de Licença Prévia ou de Instalação), antes de ele abrir.

Nada é inventado: cada registro vem de um documento público, com link para o original e o trecho de texto que o sustenta. Campo que não aparece no documento fica como "pendente de confirmação".

## Fontes

### Mato Grosso

| Fonte | Situação | Observação |
| --- | --- | --- |
| Diário Oficial de MT (IOMAT) | Integrada | Busca pública do site, em JSON. Traz os avisos "torna público que requereu" (LP, LI, LO, renovação, titularidade) e as listas de licenças emitidas pela SEMA. |
| Base de postos da ANP | Integrada (cruzamento) | Usa a base que o Shotgun já baixa todo dia (`anp/`). Diz se o CNPJ já é posto autorizado e dá bandeira e coordenadas. |
| Jornal Oficial dos Municípios (AMM-MT) | Prevista | Busca pública funciona a partir do GitHub Actions. |
| Querido Diário | Prevista | API aberta; em MT só cobre Rondonópolis. |
| SIMLAM público (SEMA) | Não integrada | Recusa conexões vindas de servidores fora do Brasil (testado do GitHub Actions). |
| SEM@ Virtual, PNLA | Não integradas | Exigem login. O robô não usa senhas nem contorna login ou CAPTCHA. |
| Consulta de protocolo SEPLAG | Não integrada | Tem CAPTCHA. |

### Rio Grande do Sul

No RS a maior parte dos postos é licenciada pelas prefeituras (impacto local); a FEPAM licencia onde o município não é habilitado.

| Fonte | Situação | Observação |
| --- | --- | --- |
| Diário Oficial dos Municípios do RS (FAMURS) | Integrada | Pesquisa pública do site (SIGPub). O robô lê por inteiro as matérias com sinal de licenciamento (licenças emitidas pelas prefeituras e avisos de requerimento). |
| Diário Oficial do Estado (DOE-RS) | Integrada | Mesma API pública que o site usa na pesquisa (`doe-backend.pro.rs.gov.br`). Pesquisa é aproximada: o classificador descarta o que não é licença de posto. |
| Base de postos da ANP | Integrada (cruzamento) | Mesma base, filtrada pelo RS. |
| FEPAM: consulta de licenças / SOL | Não integrada | A consulta pública antiga (ww3.fepam.rs.gov.br) saiu do ar e o SOL exige login. |
| Querido Diário (diários próprios das cidades) | Integrada | API aberta (`api.queridodiario.org.br`), filtrada pelos códigos IBGE do RS. Cobre só parte das cidades; o robô lê os trechos em volta dos termos e fica com os que falam de licenciamento. |
| Porto Alegre: consulta pública de licenças ambientais (SMAMUS) | Integrada | Mesma API pública do site `licencas-ambientais.portoalegre.rs.gov.br` (sem login). Traz todas as licenças da prefeitura (LP, LI, LO e Única) desde 2013, da mais nova para a mais antiga, com empresa, CNPJ/CPF, endereço, processo e atividade. O serviço é lento (cada página vem com os PDFs), então a carga é leve: na rotina só a primeira página (20 licenças mais novas); na primeira coleta até 10 páginas. A fonte inteira tem teto de 5 minutos; se o serviço não responder nesse tempo, a fonte fica com erro na rodada e as outras seguem normalmente. Fica só com atividade de combustível/abastecimento; LP e LI entram como novo posto. A data de emissão é lida do PDF; sem data legível, vale o dia em que o robô encontrou (avisado no documento). A consulta demora a receber as licenças (no teste de nov/2026 a mais nova era de 23/09/2026), então o robô não corta pela data: tudo o que aparece nas páginas lidas entra uma vez só. Na avaliação (nov/2026), umas 500 licenças de set/2025 a nov/2026 não tinham nenhum posto: espere poucos achados por ano. |

**O que o teste real mostrou (nov/2026):** pesquisando 12 meses, as três fontes do RS responderam normalmente, mas nenhuma trouxe licença ou pedido de licença de posto. Na FAMURS e no DOE-RS os resultados com "posto de combustíveis" são compras de combustível, contratos e editais; as poucas licenças ambientais publicadas eram de outras atividades. No RS a publicação do pedido de licença costuma sair em jornal local (súmula), que não tem fonte pública pesquisável. O Radar do RS continua rodando e mostra o que aparecer, mas a expectativa é de poucos achados até entrar uma fonte com as licenças (por exemplo, uma consulta pública da FEPAM, se voltar ao ar).

### Santa Catarina

Em SC boa parte dos postos é licenciada pelas prefeituras e fundações municipais, e mais de 100 delas usam o CIGA SINFAT, que tem consulta pública dos requerimentos.

| Fonte | Situação | Observação |
| --- | --- | --- |
| CIGA SINFAT municipal (consulta pública) | Integrada | `sinfatmunicipal.ciga.sc.gov.br/consulta`, sem login nem CAPTCHA. O robô pesquisa pelo nome do empreendimento (posto, combust, petro, abastec, derivados, conveniência) e pela lista geral da semana, abre cada requerimento e fica só com a atividade CONSEMA 42.32 (42.32.00 posto; 42.32.30 troca de tanques; 42.32.20/40 tancagem para consumo próprio). Traz pedido de LAP/LAI/LAO, renovação e licença concedida, com CNPJ, endereço, processo e fase. |
| Diário Oficial dos Municípios (DOM/SC) | Integrada | Pesquisa pública do site, só na categoria "Licenciamento ambiental". Lê o extrato de cada publicação. |
| Querido Diário (diários próprios das cidades) | Integrada | Mesma fonte do RS, filtrada pelos códigos IBGE de SC (hoje traz Joinville, por exemplo). |
| Base de postos da ANP | Integrada (cruzamento) | Mesma base, filtrada por SC. |
| IMA-SC: consulta e relatórios de licenciamento | Não integrada | Exigem reCAPTCHA. O robô não contorna CAPTCHA. |
| Diário Oficial do Estado (DOE-SC) | Não integrada | Fica para uma próxima entrega. |

**Teste real (nov/2026, 12 meses):** o SINFAT devolveu 247 requerimentos de posto (atividade 42.32), o DOM/SC 4 e o Querido Diário 7. Entre eles, 29 novos postos, ampliações ou trocas de tanques.

### Paraná

Pela Resolução CEMA, o IAT (Instituto Água e Terra) publica de forma automática no Diário Oficial do Estado a súmula de cada licença ambiental que concede. O pedido de licença continua sendo publicado pelo empreendedor (DIOE e jornal), em texto livre.

| Fonte | Situação | Observação |
| --- | --- | --- |
| Diário Oficial do Estado (DIOE), plataforma nova `dioe.pr.gov.br` | Integrada | Usa a mesma pesquisa pública do site (sem login nem CAPTCHA), que devolve o texto da página. O robô lê cada súmula "O Instituto Água e Terra torna público que concedeu à EMPRESA, a Licença ... nº ... para ... Posto de combustíveis ... no município de X/PR" e fica com as de posto: LP, LI, LO, ampliação (LP-A, LI-A), regularização, renovação e autorização ambiental. Traz empresa, endereço, município e número da licença; não traz CNPJ (vem da ANP quando o nome e o município batem). Súmulas de requerimento de posto, quando aparecem, vão para o classificador de texto. O número de protocolo que vem depois de cada súmula fica de fora, porque a página tem duas colunas e ele pode ser o da súmula vizinha. |
| Querido Diário (diários próprios das cidades) | Integrada | Mesma fonte do RS e de SC, filtrada pelos códigos IBGE do PR. No dia do teste a API respondia 503. |
| Base de postos da ANP | Integrada (cruzamento) | Mesma base, filtrada por PR. |
| IAT: consulta de processos no SGA | Não integrada | Exige CAPTCHA. O robô não contorna CAPTCHA. |
| Diário Oficial dos Municípios do Paraná (AMP) | Não integrada | Testada (mesmo sistema da FAMURS): só trouxe compras de combustível e leis municipais, nenhuma licença de posto. |

**Teste real (nov/2026, 12 meses):** o DIOE devolveu 732 licenças de posto concedidas pelo IAT, que viraram 658 empreendimentos: 119 novos postos (63 com LP e 50 com LI), 64 ampliações, 354 renovações e 121 outros (LO, regularização, autorização). 390 tiveram o CNPJ achado na base da ANP.

### São Paulo

Em SP quem licencia posto é a CETESB, mas ela não publica no Diário Oficial cada licença de posto: no DOE-SP saem só as súmulas dos licenciamentos com estudo de impacto (Diretoria de Avaliação de Impacto Ambiental), que raramente envolvem posto. O pedido de licença do empreendedor costuma sair em jornal local, não no Diário do Estado.

| Fonte | Situação | Observação |
| --- | --- | --- |
| Diário Oficial do Estado (DOE-SP), `doe.sp.gov.br` | Integrada | Usa a pesquisa pública do site (sem login nem CAPTCHA). Pesquisa termos de posto em 12 meses e lê inteiras só as matérias da CETESB, do CONSEMA, de "Atos Empresariais" e das prefeituras; compras de combustível, credenciamentos e contratos ficam de fora. As súmulas da CETESB ("torna público que concedeu, para EMPRESA, a Licença Ambiental Prévia nº ...", "recebeu o pedido de Licença ...") e o parecer técnico levado ao CONSEMA viram registros com empresa, município, número da licença e processo e-ambiente. O resto vai para o classificador de texto. |
| Querido Diário (diários próprios das cidades) | Integrada | Mesma fonte dos outros Estados, filtrada pelos 645 códigos IBGE de SP. No dia do teste a API respondia 503. |
| Base de postos da ANP | Integrada (cruzamento) | Mesma base, filtrada por SP (8.395 postos). |
| CETESB: portal e e-CETESB | Não integrada | O site da CETESB devolve resposta vazia para acesso automático, a consulta antiga de processos foi desligada (404) e o e-CETESB só consulta com login ou com o número do documento. O robô não contorna essas restrições. |

**Teste real (nov/2026, 12 meses):** o DOE-SP devolveu 302 matérias com termos de posto; 11 vieram de seções de licenciamento e 1 empreendimento de posto: NOVO CENTRO COMERCIAL R P LTDA, em Ribeirão Preto, com Licença Ambiental Prévia nº 3119 de 30/10/2026 para reativar dois postos (processo CETESB.069613/2025-84, com parecer técnico publicado em 07/10/2026). O Querido Diário estava fora do ar (503), então os diários das prefeituras de SP ainda não foram lidos.

### Pará

No Pará a SEMAS licencia os postos maiores e os municípios habilitados licenciam os de impacto local (Resolução COEMA nº 162/2021). Por isso entram as duas pontas: a consulta pública de processos da SEMAS e os diários das prefeituras.

| Fonte | Situação | Observação |
| --- | --- | --- |
| SEMAS-PA: consulta pública de processos (SIMLAM), `monitoramento.semas.pa.gov.br/simlam` | Integrada | Usa a mesma consulta pública do site (sem login nem CAPTCHA): pesquisa por ano do processo e nome do empreendimento ("posto", "combust", "petro", "abastec", "derivad"), abre cada processo e fica só com os de licenciamento cuja atividade licenciada é de posto (310, 314, 316, 317 e afins) ou de troca de tanques (312). Processos de posto com a atividade 2303 (transporte de produtos perigosos, ou seja, o caminhão-tanque), descomissionamento e processos infracionais ficam de fora. A consulta não mostra município, CNPJ nem endereço: ficam "pendente de confirmação" e o núcleo regional vai no trecho. A data é a do protocolo; quando já há licença emitida ou indeferimento, a da última movimentação. |
| Diário Oficial dos Municípios do Pará (FAMEP, SIGPub) | Integrada | Mesmo coletor da FAMURS. Traz as licenças das secretarias municipais e as resoluções do conselho municipal (ex.: CONSEMMA de Canaã dos Carajás aprovando LP e LI de posto). Matérias com várias licenças juntas são lidas uma a uma. |
| Querido Diário (diários próprios das cidades) | Integrada | Cobre só 3 cidades do PA (Belém, Garrafão do Norte e Santana do Araguaia); no teste não trouxe nada. |
| Base de postos da ANP | Integrada (cruzamento) | Filtrada por PA (1.768 postos). |
| Diário Oficial do Estado (IOEPA) | Não integrada | A pesquisa por texto do site devolve erro 500. |

**Teste real (nov/2026, 12 meses):** 89 empreendimentos de posto no PA. A SEMAS devolveu 495 processos com os nomes pesquisados, dos quais 64 são licenciamento de posto (2 com Licença de Instalação emitida). A FAMEP trouxe 40 publicações de posto, quase todas de Canaã dos Carajás, Dom Eliseu, Marabá e Conceição do Araguaia, com 14 novos postos (LP ou LI emitida, ou pedido de LP), por exemplo Martins e Pimentel Combustíveis, Auto Posto Prime, R. E. I. Monteiro Comércio de Combustíveis, Posto Avenida Pará e W de Souza Comércio de Combustível.

### Tocantins, Rondônia e Sergipe

| Estado | Fonte | Situação | Observação |
| --- | --- | --- | --- |
| TO | Querido Diário (26 cidades, inclusive Palmas) | Integrada | No teste trouxe 3 publicações de Palmas (2 pedidos de licença de posto à Fundação Municipal de Meio Ambiente e 1 trecho a revisar). |
| TO | NATURATINS e Diário Oficial do Estado | Não integradas | Os sites recusam conexão de servidores fora do Brasil (tempo esgotado). O robô não contorna restrições de acesso. |
| RO | Diário Oficial dos Municípios de Rondônia (AROM, SIGPub) | Integrada | No teste achou 67 matérias com termos de posto, nenhuma licença de posto (eram compras e leis). |
| RO | Querido Diário (só Jaru) | Integrada | Nada no período. |
| RO | SEDAM (transparência e SOLAR) e DIOF-RO | Não integradas | A SEDAM recusa conexão de fora do Brasil; o DIOF responde de forma instável e não tem busca aberta. |
| SE | Diário Oficial dos Municípios de Sergipe (SIGPub) | Integrada | Nenhuma matéria com termos de posto no período. |
| SE | Querido Diário (29 cidades, inclusive Aracaju) | Integrada | 23 trechos, nenhum de licença de posto. |
| SE | ADEMA (licenciamento estadual) | Não integrada | Recusa conexão de servidores fora do Brasil. |

Nos três Estados a base da ANP também entra no cruzamento (TO 482, RO 543 e SE 339 postos).

### Goiás

Em GO os postos são licenciados pela SEMAD (Estado) ou pelas secretarias municipais de meio ambiente dos municípios habilitados. As prefeituras e as empresas publicam os avisos de pedido e de licença recebida no Diário Oficial do Estado.

| Fonte | Situação | Observação |
| --- | --- | --- |
| SEMAD-GO: Boletim Ambiental (Transparência Ambiental) | Integrada | Mesma API pública do portal (`portal.meioambiente.go.gov.br/boletim-ambiental-server`, sem login nem CAPTCHA). Traz os pedidos e as licenças emitidas pelo sistema Ipê, com empresa, número, atividade e tipo. O robô fica com a atividade E3.4 (posto revendedor ou ponto de abastecimento). Com outras atividades junto (usina, frigorífico, mineração), entra como abastecimento próprio. LP e LI entram como novo posto; LAU, LAC, LC (corretiva) e REG ficam como outro evento de posto. O boletim não informa município, CNPJ nem endereço: ficam como pendente de confirmação. |
| Diário Oficial do Estado de GO (ABC) | Integrada | Mesmo sistema de busca do IOMAT (`diariooficial.abc.go.gov.br`). O robô lê as páginas com os termos de posto e separa os avisos ("Protocolo NNNNNN"). É a fonte que mais traz: avisos de pedido de LP, LI e LO de posto das prefeituras (Aparecida de Goiânia, Valparaíso, Rio Verde, Senador Canedo e outras). |
| Diário Oficial dos Municípios de Goiás (AGM, SIGPub) | Integrada | Mesmo coletor da FAMURS. Na maior parte, compras de combustível e leis. |
| Diário Oficial dos Municípios Goianos (FGM, SIGPub) | Integrada | Mesmo coletor. Traz algumas licenças municipais (ex.: licença corretiva de posto em Mineiros). |
| Querido Diário (16 cidades, inclusive Goiânia e Aparecida de Goiânia) | Integrada | Mesma fonte dos outros Estados, filtrada pelos códigos IBGE de GO. |
| Base de postos da ANP | Integrada (cruzamento) | Mesma base, filtrada por GO (2.073 postos). |
| SEMAD-GO: sistema Ipê | Não integrada | Exige login. O que o Ipê publica entra pelo Boletim Ambiental. |

**Teste de 12 meses (nov/2026, modo de teste):** a SEMAD trouxe 124 publicações de posto, o DOE-GO 710 avisos, a FGM 4, a AGM 1 e o Querido Diário 26. Ao todo foram 688 empreendimentos, 75 deles como novo posto, ampliação ou instalação de tanques.

### Mato Grosso do Sul

Em MS os postos são licenciados pelo IMASUL (Estado) ou pelas secretarias municipais de meio ambiente dos municípios habilitados (Campo Grande, Três Lagoas, Nova Andradina, Coxim, Paranaíba e outros). As empresas publicam os avisos de pedido e de licença recebida em "Publicações a pedido" do Diário Oficial do Estado.

| Fonte | Situação | Observação |
| --- | --- | --- |
| Diário Oficial do Estado de MS (Imprensa Oficial) | Integrada | Mesma busca pública do site (`www.diariooficial.ms.gov.br/api/diarios/busca-diarios`, sem login nem CAPTCHA). A busca devolve as páginas com os termos de posto; o robô baixa o PDF de cada página ("Abrir página" do site), lê o texto com o `pdftotext` (pacote poppler-utils, instalado pelo workflow) e separa os avisos por parágrafo. Fica só o parágrafo que é publicação de licença ("torna público") e fala de posto ou combustível. Teto de 12 minutos para baixar as páginas, das mais novas para as mais antigas. |
| Querido Diário (13 cidades, inclusive Campo Grande, Corumbá e Dourados) | Integrada | Mesma fonte dos outros Estados, filtrada pelos códigos IBGE de MS. Em Campo Grande traz os avisos da PLANURB/SEMADUR publicados no DIOGRANDE. |
| Base de postos da ANP | Integrada (cruzamento) | Mesma base, filtrada por MS (634 postos). |
| IMASUL: sistema SIRIEMA | Não integrada | Exige login. O que o IMASUL licencia aparece nos avisos do Diário Oficial do Estado. |
| Diário Oficial da ASSOMASUL (`diariooficialms.com.br`) | Não integrada | A busca é protegida por CAPTCHA (reCAPTCHA). |
| Diário Oficial dos Municípios de MS (SIGPub, `diariomunicipal.com.br/ms`) | Não integrada | Sem nenhuma edição publicada no último ano. |
| DIOGRANDE (Campo Grande) | Não integrada direto | A busca do e-Diário exige login; o conteúdo chega pelo Querido Diário. |

**Teste de 12 meses (nov/2026, modo de teste):** o DOE-MS trouxe 165 páginas com os termos, 41 avisos de posto e 32 empreendimentos, 7 deles como novo posto ou ampliação (Coxim, Paranaíba, Corumbá, Ribas do Rio Pardo, Nova Andradina). O Querido Diário respondeu erro 503 nas duas rodadas de teste (instabilidade da API, que afeta todos os Estados); na rotina diária a consulta é bem menor.

Uma fonte só aparece como "Monitorada" no app depois de uma execução real com sucesso.

## Como funciona

```
GitHub Actions (a cada 15 min)
  └─ scripts/radar/radar.mjs  (uma rodada cobre todas as fontes; cada uma tem o seu cursor de datas)
       ├─ lê radar_config/geral (frequência, "Pesquisar agora")
       ├─ fontes/iomat.mjs   → MT: páginas do diário com as expressões pesquisadas
       ├─ fontes/famurs.mjs  → RS: matérias do Diário dos Municípios (o mesmo coletor SIGPub serve FAMEP-PA, AROM-RO e Sergipe)
       ├─ fontes/doers.mjs   → RS: matérias do Diário Oficial do Estado
       ├─ fontes/querido.mjs → RS, SC, PR, SP, SE, PA, TO, RO, GO e MS: trechos dos diários próprios das cidades (Querido Diário)
       ├─ fontes/semadgo.mjs → GO: Boletim Ambiental da SEMAD (pedidos e licenças do Ipê, já estruturados)
       ├─ fontes/doems.mjs   → MS: páginas do Diário Oficial do Estado (PDF de cada página lido com o pdftotext)
       ├─ fontes/poa.mjs     → RS: licenças emitidas pela prefeitura de Porto Alegre (consulta pública da SMAMUS, já estruturadas)
       ├─ fontes/sinfat.mjs  → SC: requerimentos de licença das prefeituras (CIGA SINFAT, já estruturados)
       ├─ fontes/domsc.mjs   → SC: publicações de licenciamento do Diário dos Municípios
       ├─ fontes/dioepr.mjs  → PR: súmulas de licença do IAT no Diário Oficial do Estado (já estruturadas)
       ├─ fontes/doesp.mjs   → SP: Diário Oficial do Estado (súmulas da CETESB estruturadas; o resto vai ao classificador)
       ├─ fontes/simlampa.mjs → PA: processos de licenciamento de posto na consulta pública da SEMAS-PA (já estruturados)
       ├─ classificar.mjs    → separa os avisos, decide se é posto, extrai os campos, classifica
       ├─ fontes/anp.mjs     → confirma o CNPJ e acha CNPJ pelo nome + município
       ├─ deduplica (CNPJ; sem CNPJ, razão social + município; processo = órgão + número)
       └─ firestore.mjs      → grava as coleções radar_* (API REST, conta de serviço)
App (radar.js, aba Radar de Clientes → Em construção → Estado e Cidade) lê as coleções e permite revisão, filtros, mapa e alertas.
```

O agendamento confere a cada 15 minutos, mas só pesquisa quando passou o tempo configurado no app (padrão 24 h) ou quando um administrador usa **Pesquisar agora**. Isso roda no GitHub, mesmo com o app fechado.

### Classificação

- **Categoria** (empreendimento): novo posto, ampliação, reforma, instalação de tanques, renovação, mudança de titularidade, ponto de abastecimento próprio (fazenda/frota), outro.
- **Evento** (cada documento): solicitação de LP, LI, LO, LP+LI, LP+LI+LO, renovação, titularidade; licença emitida (LP, LI, LO); indeferido/arquivado. Pedido de licença e licença emitida são eventos diferentes.
- **Situação**: solicitado (protocolo), em análise, aprovado, indeferido.
- **Confiança**: *processo confirmado* (atividade de posto explícita + CNPJ ou nº de processo), *possível novo empreendimento* (posto sem CNPJ nem processo), *documento aguardando análise* (ponto de abastecimento de fazenda, texto truncado), *informação não confirmada* (campo deduzido, como CNPJ achado pelo nome na ANP).
- Pedido de LP/LI de um CNPJ que já é posto autorizado na ANP é tratado como ampliação/reforma.

Cada registro tem o campo `uf` (MT, RS, SC, PR, SP, SE, PA, TO, RO ou GO). Registros antigos sem `uf` são de MT.

## Coleções no Firestore

| Coleção | Conteúdo |
| --- | --- |
| `radar_empreendimentos` | Um por empresa/local: razão social, CNPJ, município, endereço, coordenadas, categoria, situação, confiança, eventos, resumo dos processos e documentos, `revisao` (feita pelo adm), `leadId` (lead criado no CRM). |
| `radar_processos` | Por órgão + número do processo (ou evento + data quando não há número). |
| `radar_documentos` | Cada aviso encontrado: fonte, link, data de publicação, data da coleta, trecho, classificação. |
| `radar_fontes` | Situação real de cada fonte, última coleta, último erro, cursor de datas, ligada/desligada. |
| `radar_historico` | Cada documento novo e cada revisão manual. |
| `radar_alertas` | Alertas no app (quem já leu). Só para registro novo ou mudança relevante publicada nos últimos 10 dias. |
| `radar_execucoes` | Cada rodada do robô: período, fontes, quantidades, erros. |
| `radar_config/geral` | Frequência e pedido de "Pesquisar agora". |

## Instalação (uma vez, feita pelo administrador do Firebase)

1. **Chave da conta de serviço.** No [console do Firebase](https://console.firebase.google.com/), projeto `propostas-argo` → engrenagem → **Configurações do projeto** → aba **Contas de serviço** → **Gerar nova chave privada**. Baixa um arquivo `.json`. Guarde com cuidado: ele dá acesso de administrador ao banco.
2. **Segredo no GitHub.** No repositório → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**. Nome: `FIREBASE_SERVICE_ACCOUNT`. Valor: o conteúdo inteiro do arquivo `.json`. Salve e apague o arquivo do computador.
3. **Regras do Firestore.** Console do Firebase → **Firestore Database** → **Regras**. Cole os blocos de [`docs/radar-firestore.rules`](radar-firestore.rules) dentro do `match /databases/{database}/documents { ... }` existente, sem apagar o resto, e **Publique**.
4. **Primeira execução.** GitHub → **Actions** → **Radar de novos postos (MT)** → **Run workflow**. Sem data, a primeira rodada busca os últimos 12 meses (leva alguns minutos). Depois disso o agendamento segue sozinho.

Sem o segredo, o agendamento não faz nada, e o push de código roda em **modo de teste**: pesquisa e classifica de verdade, mas não grava; o resultado fica como artefato `radar-saida` na execução.

## Operação

- **Frequência:** aba Radar de Clientes → Em construção → MT → Configuração (adm). 6, 12, 24, 48 ou 72 horas.
- **Pesquisar agora:** botão no topo do Radar (adm). O robô atende na próxima checagem (até 15 min).
- **Reprocessar um período:** Actions → Run workflow → campo "Pesquisar a partir de". Documentos já gravados não são duplicados.
- **Revisão:** no detalhe do empreendimento, o adm confirma ou descarta (descartados somem das listas e indicadores). O robô nunca altera a revisão.
- **Criar lead no CRM:** botão no detalhe; leva razão social, CNPJ e município.

## Manutenção

- **Nova fonte:** criar `scripts/radar/fontes/<id>.mjs` exportando `info` ({ id, uf, nome, url, tipo }) e `coletar(de, ate, log)` que devolva `{ docs: [{ id, titulo, entidade, texto, data, url, local }], consultas }`; acrescentar em `FONTES` no `radar.mjs` e na lista de fontes do Estado no `radar.js`.
- **Novo Estado:** acrescentar em `UFS` (`municipios.mjs`), em `ATIVOS` (`telemetria.js`) e em `NOME_UF`/`CENTRO_UF` (`radar.js`). Ela só aparece como monitorada depois da primeira coleta com sucesso.
- **Novas expressões de busca:** `TERMOS` em `fontes/iomat.mjs`.
- **Regras de classificação:** `classificar.mjs`. Para testar sem gravar: `RADAR_TESTE=true node scripts/radar/radar.mjs` (`RADAR_FONTES=famurs,doe-rs,querido-rs,poa-rs` limita às fontes do RS `RADAR_FONTES=sinfat-sc,dom-sc,querido-sc` às de SC e `RADAR_FONTES=dioe-pr,querido-pr` às do PR e `RADAR_FONTES=doe-sp,querido-sp` às de SP; `RADAR_FONTES=simlam-pa,famep,querido-pa` às do PA, `dom-se,querido-se` às de SE, `querido-to` às do TO e `arom,querido-ro` às de RO; `RADAR_AMOSTRA_LOG=1` mostra no log o que cada fonte devolveu) (precisa de internet para as fontes).
- **Erros:** aparecem em Fontes e execuções (no app) e no log da execução no GitHub Actions. A fonte que falha fica "Com erro" e o cursor de datas dela não avança, então nada se perde: a próxima coleta boa recupera o período. O robô tenta essa fonte de novo depois de 6 h, sem repetir as que estão em dia. No GitHub o erro é um aviso; a execução só fica vermelha quando uma fonte passa de 3 dias sem coleta boa (`DIAS_FALHA` no `radar.mjs`).
- **Gravação:** cada fonte é gravada assim que termina. Se a rodada for interrompida, o que já foi lido fica salvo. Depois de 65 min nenhuma outra fonte começa; as que faltaram entram na checagem seguinte.
- **Querido Diário:** fica por último, começando pelo Estado mais atrasado. Tem teto de 10 min por Estado e 30 min por rodada, e é deixado de lado na rodada quando falha em 2 Estados seguidos (`fontes/querido.mjs`).
- **Cidades:** códigos do IBGE e centro aproximado ficam em `scripts/radar/municipios-ibge.json` (código, nome, latitude, longitude). Município novo entra ali.
- **Custo:** o GitHub Actions é gratuito para repositório público; cada checagem sem trabalho leva poucos segundos.
