# Histórico de versões

## 1.0.5 (02/01/2027)
- **Leitura dos materiais:** cada assunto abre em página própria, com duas formas de ler e um botão para alternar: página contínua, com o índice ao lado, ou passo a passo. A escolha fica guardada. O conteúdo é o mesmo.
- **Para lembrar de verdade:** dá para esconder o quadro comparativo, resolver o exemplo um passo por vez e pensar no erro antes de ver a correção.
- **Acervo aberto:** as questões entram em uso assim que o download termina, sem fechar o aplicativo. Se a internet cair, o download continua de onde parou. O arquivo baixado pelo navegador é encontrado na pasta Downloads.
- **Correção:** texto selecionado sem querer fazia o clique seguinte não abrir o item.
- As questões são as mesmas da 1.0.1.

## 1.0.4 (02/01/2027)
- **Identidade cartão-resposta, com as mesmas cores:** o "C" da marca se fecha em volta da alternativa escolhida, e o losango dá uma volta na resposta certa depois de responder.
- **Questões:** cartão-resposta ao lado da lista, com o que você marcou em cada questão da página. O gabarito só aparece nele depois de responder. Em janela estreita, vira uma tira de números.
- **Depois de responder:** primeiro o resultado, depois a explicação, o histórico e as ações.
- **Cabeçalho:** abas em dois grupos e Ajustes à parte. Ajustes ganhou um índice.
- **Formas:** botões, busca e filtros mais arredondados. Hoje, Desempenho e Resultado contam em bolhas, sempre com o número ao lado.
- **Correção:** os botões não saem mais na impressão do caderno de erros.
- As questões são as mesmas da 1.0.1.

## 1.0.3 (31/12/2026)
- **Filtros:** clicar no nome de uma matéria, banca ou ano marca a opção. Antes, a caixa fechava sem marcar, e só o quadradinho funcionava.
- As questões são as mesmas da 1.0.1.

## 1.0.2 (31/12/2026)
- **Acabamento visual em todo o aplicativo, com as mesmas cores:** botões, abas e alternativas respondem ao clique; a linha do cabeçalho e o fundo das abas deslizam até a opção escolhida; janelas, filtros e a troca de tema têm transição suave. Com movimento reduzido no Windows, só a cor muda.
- **Correções visuais:** cabeçalho em uma linha na janela padrão, conteúdo sem deslocamento ao trocar de área, "Você acertou" ou "Você errou" antes das ações, abas da Redação em uma linha, tabelas e campos alinhados e ícones desenhados.
- **Celular:** a alternativa errada que você marcou agora fica vermelha.
- As questões são as mesmas da 1.0.1.

## 1.0.1 (31/12/2026)
- **Varredura visual e higienização profunda das alternativas e enunciados:** corrigidos vazamentos grudados sem espaço (ex.: `unProcesso Seletivo EFOMM/...`), cabeçalhos no meio de enunciados, tabelas de constantes coladas (`QUÍMICA Constantes`, `FÍSICA Constantes`), parênteses/colchetes/chaves corrompidos (`ቄ`/`ቅ` → `{`/`}`, glifos etíopes reduzidos de 411 para 89) e artefatos OCR (`|-` → `1-`). **382 questões** higienizadas no `acervo-completo.db` (`ordem 9`) e **30** no `acervo-aberto.db` (`ordem 4`), com delta `.pcq` de **14,48 MB** validado byte-a-byte.
- **Blindagem de exibição e correção visual nas alternativas:** `limparTexto.ts` endurecido na tela contra cabeçalhos colados e símbolos quebrados; `"Ver em texto"` exibe aviso claro para consultar a imagem original quando houver caractere ilegível (`\ufffd` — confirmado que 100% das 2.233 questões com `\ufffd` possuem imagem vinculada); corrigido o alinhamento lateral da barra de hover/seleção das alternativas e do botão `×` nos 3 temas (contraste > 5:1).

## 1.0.0 (31/12/2026)
- **Modo Prova / Foco Total e Diagnóstico de Erro:** tela limpa sem distrações (`F`), grade de navegação rápida por número da questão (respondida / em branco / revisão `M`), **marca-texto no enunciado** (destaque de pegadinhas como *EXCETO*, *INCORRETA*, *NÃO* + grifos manuais), curva de **tempo × acerto por bloco** (detecção de fadiga) no Simulado com botão **"Transformar erros em Caderno + Cartões FSRS"**, e painel **"Onde você mais perde ponto"** em Desempenho com geração de **caderno cirúrgico de correção** em 1 clique.
- **Importador Universal 2.0 com Drag & Drop nativo:** arrastar-e-soltar múltiplos PDFs (provas + gabaritos) direto na janela (`importar_caminhos`), bateria fixa de regressão multi-banca (FCC, Vunesp, IBFC, Quadrix, FGV, Cebraspe) e **Catálogo de Provas Oficiais (2024–2026)** na aba Provas.
- **Atualização Incremental `.pcq` Automática e Sincronização Wi-Fi por QR Code:** suporte nativo a `manifest-acervo.json` no download de acervo (baixando apenas **12,54 MB** via delta PCQ1 — **97,10% de economia** frente aos 432,88 MB do banco cheio, com fallback seguro e validação SHA-256) e servidor LAN efêmero sob demanda (`lan.rs`, token aleatório, 5 min, zero nuvem) com QR Code para sincronizar cadernos com o celular.
- **PWA Mobile `v1.0` com 3 abas offline e GitHub Pages:** evoluído em `app/mobile/` para **Questões**, **Cartões FSRS** e **Lei Seca** 100% offline, pronto para deploy automático em HTTPS (`.github/workflows/pages.yml`) + CI unificado (`.github/workflows/ci.yml`).
- **Conteúdo, Explicações e Higienização final:** **+112 novas resoluções comentadas verificadas** priorizando o `acervo-aberto.db` (**546 resoluções** e **21.523 artigos/súmulas** no `material.db`), cobertura de **Português elevada para 55,0%** (94/100 de precisão amostral; **208.262 tópicos** no completo e **22.101** no aberto), cabeçalhos residuais zerados no aberto (`9 → 0`) e derrubados de `110 → 9` no completo, e validação `acervo_real_passa_na_validacao` corrigida.

## 0.19.0 (30/12/2026)
- **Expansão multiárea de provas 2024–2026 e Classificador de Tópicos v2:** incorporadas **+542 questões inéditas** (CNU 2024, CPNU 2025, ENAM 2026.1, ENARE 2024/25, Enamed e PND — total de **253.841 questões / 5.490 provas** no acervo completo) e salto de cobertura de tópicos para **203.884 questões** no completo (+70.510) e **21.733** no `acervo-aberto.db` (+8.597), mantendo **93,06%** de precisão amostral independente em Língua Portuguesa.
- **Pacote de Materiais v2 (`material.db` — 49,2 MB):** ampliado de 96 para **138 normas** (+39 leis essenciais e súmulas vigentes de **TST [334]**, **TSE [66]** e **CARF [212]**, somando **21.523 artigos e súmulas**), **434 resoluções comentadas válidas** (resolução órfã corrigida + 50 novas), **+8 análises discursivas** (Cebraspe e FGV/OAB) e novos guias de **MCASP/AFO**, **Conitec/Saúde** e **Exatas/Estatística**.
- **Estudo inteligente e orientado pelo edital:** importação em lote de **Prova + Gabarito** pareados automaticamente pelo nome; painel **"Entenda o gabarito"** em camadas (resolução → justificativa da banca → artigo de lei clicável → ficha do assunto); **Edital conectado** com atalhos diretos para "Estudar questões", "Raio-X" e prioridade ponderada no **Plano de hoje**; **alerta de lei alterada** para provas anteriores a grandes reformas; **tempo médio por questão** em Desempenho e **notas de corte históricas de referência** no Simulado.
- **Cadernos fixos, Companheiro Mobile/PWA offline e Delta `.pcq`:** criação de cadernos congelados portáveis (exportação levando o texto das questões + importação das respostas sem duplicar), novo companheiro estático offline em `app/mobile/` (marca **Órbita C**, Service Worker, zero conta/servidor) e pacote delta `.pcq` (`0.18.2 → 0.19.0`) com **94,96% de economia** no download.

## 0.18.2 (30/12/2026)
- **Higienização completa do texto das questões e do extrator de PDF:** novo módulo determinístico `higienizar.py` integrado ao pipeline de montagem/extração, removendo vazamentos de texto/cabeçalho da página seguinte na última alternativa (ex.: EFOMM, FUVEST, ENEM), prefixos residuais (`º Questão`, `ª QUESTÃO`), artefatos de PDF (`¬`, soft-hyphen, `#####`) e recuperando 43 sequências de alternativas que estavam coladas no enunciado. **5.231 questões** corrigidas no acervo completo e **572** no `acervo-aberto.db` atualizado (com índice FTS5 reconstruído e SHA-256 atualizado no download direto do app).
- **Blindagem defensiva na exibição ("Ver em texto"):** limpeza automática na interface para PDFs próprios ou acervos antigos (preservando negação lógica `¬P`), aviso claro `"Alternativas disponíveis na imagem original da prova"` para questões só-imagem e alinhamento refinado do botão riscar (`×`).
- **Estabilidade e tratamento de erros:** falhas ao salvar tempo, posição ou redação agora mostram aviso claro na tela em vez de falharem silenciosamente, e a abertura do app isola falhas individuais de leitura com botão **"Tentar de novo"**.

## 0.18.1 (30/12/2026)
- **Nova marca oficial Órbita C e correção definitiva do ícone:** marca geométrica **Órbita C** (C em branco-gelo + losango verde-menta sobre azul-noite `#101827`) aplicada em `Logo.tsx`, favicon, capa do GitHub, executável Windows (`icon.ico` em 9 resoluções de 16 a 256 px) e instalador NSIS (`installerIcon` + `build.rs` com `rerun-if-changed` + verificação automática em `publicar.py`).
- **Baixar acervo aberto direto no aplicativo:** novo botão **"Baixar acervo aberto"** com barra de progresso, verificação SHA-256 e ativação automática, além de aviso claro em Questões quando o usuário ainda está vendo apenas provas locais/OAB.
- **Raio-X limpo e Boas-vindas fechável:** o banner "Boas-vindas!" agora tem botão explícito `×` (salvo localmente) e a aba **Raio-X** não exibe mais erro vermelho sem `acervo.db` — mostra o resumo local por matéria das provas já presentes e atalho direto para baixar/escolher o acervo.

## 0.18.0 (30/12/2026)
- **Nova identidade visual e logo oficial:** emblema próprio (livro aberto + marcador/check em azul-marinho e âmbar) no ícone do aplicativo Windows (`icon.ico`), no cabeçalho em SVG (`Logo.tsx`) e na página do GitHub, com temas Claro, Sépia e Escuro refinados (contraste mínimo >= 5,24:1), leitura confortável (`70ch`), contraste corrigido no botão riscar e banner acolhedor de primeiro uso quando não há acervo carregado.
- **Filtros e pesquisa aprimorados:** atalho `/` para buscar, dicas de frase entre aspas, dropdown de filtros com `"Selecionar visíveis"` e `"Limpar"`, navegação completa por teclado (`↑`/`↓`/`Enter`/`Esc`), itens marcados fixados no topo e melhor adaptação em telas estreitas.
- **FSRS completo com 4 botões:** `Errei`, `Difícil`, `Bom` e `Fácil` com prévia do próximo intervalo em cada botão e preferência para não aposentar questões após 3 acertos seguidos (deixando o FSRS espaçar continuamente até a prova).
- **Anki `.apkg` com progresso real:** exportação e importação agora preservam agendamento (`ivl`, `due`, `reps`, `lapses`, `revlog`) e tags de matéria/assunto.
- **Simulado com modelos reutilizáveis e peso por bloco:** salve, aplique e exclua modelos de edital nomeados (sincronizados no `.concurso`) com pontos de acerto e desconto configuráveis por bloco.
- **Lei Seca clicável e Raio-X com desempenho pessoal:** selo `"Citado em X questões"` alimentado por incidência real (`lei_incidencia`) e clicável para abrir as questões da norma, grifos estáveis por artigo com suporte a offset, e **Raio-X da banca** com filtros de `Coleção` e `Órgão` + coluna **"Seu acerto"** cruzada com o histórico do usuário.
- **Classificador de tópicos refinado:** precisão de **Língua Portuguesa** elevada de ~72% para **93,1%** e **Direito Tributário** para **87,9%** (`133.374` questões classificadas no acervo local `ordem 6`).

## 0.17.1 (28/12/2026)
- **Backup `.concurso` 100% completo:** ciclo de estudos e horas líquidas, grifos e anotações da Lei Seca, cartões próprios, regras de simulado, preferências FSRS, tema e tamanho da letra agora são gravados no banco cifrado (`estado_local`, até 4 MiB por chave) e restaurados automaticamente ao trocar de computador. Renomear ou arquivar provas em um PC não gera mais conflito ao restaurar respostas novas do outro PC.
- **Busca e filtros corrigidos e ampliados:** ranking por relevância (`BM25`), frases exatas entre aspas, termos técnicos e jurídicos (`C++`, `TCP/IP`, `art. 5º`, `Lei 14.133`, `SUS` com fronteira de palavra), busca também por assunto/tópico, matéria, banca, órgão e código, prioridade de sigla/número nas leis, limpeza imediata (0 ms) com botão `×`, barra de rolagem escura e contraste aprimorado no dropdown, `Enter` seleciona o primeiro item e **6 grupos globais de matérias** (TI, Direito, Saúde, Gestão/Fiscal/Controle, Engenharias e Básicas), além do seletor de Assunto destacado com contagem.
- **Usabilidade, tema escuro e estudo diário:** correção de contraste no botão "Fechar" de imagens ampliadas e legendas no tema escuro, botão "Modo noturno" no leitor de PDF, correção do layout dos botões de renomear/arquivar em Provas, filtros de Matéria e Banca no Caderno de Erros (corrigindo também as letras `A), B)` na impressão), filtro "Só grifados e anotados" na Lei Seca, preservação de minutos excedentes + Pomodoro de 25/40/50 min + 4 modelos prontos no Ciclo de Estudos, coluna "Anuladas" no Simulado, aceitação de `ANULADA`/`ANULADO` na leitura de gabaritos, introdução simples nos Cartões e remoção do clique morto de "Treinar este conceito" em PDFs sem assunto.

## 0.17.0 (28/12/2026)
- **Classificação global por assunto e Raio-X da banca:** 133.700 questões ativas classificadas em 877 tópicos das 102 matérias (88,3% de acerto em amostra estratificada), liberando a tela **Raio-X da banca** (incidência por banca, matéria e período), o **filtro por assunto** na lista de questões e o botão **"Treinar este conceito"** (questões inéditas do mesmo assunto após errar).
- **Revisão espaçada com FSRS e 1 clique erro → cartão:** algoritmo FSRS (`ts-fsrs`, retenção 90% e teto diário configurável) reaproveitando todo o histórico antigo sem migração destrutiva, fila única de revisões no "Plano de hoje" e criação instantânea de cartão a partir de qualquer questão errada.
- **Ciclo de estudos, Pomodoro e simulado realista:** novo **Ciclo de Estudos** ponderado integrado ao edital, sessão de foco (Pomodoro/cronômetro) com registro manual de horas líquidas por matéria, **Simulado com pesos e mínimos por bloco** e **Caderno de erros imprimível**.
- **Anki, Lei Seca e jurisprudência do TCU:** exportação e importação de cartões em `.apkg`/`.txt`, grifos e anotações pessoais na Lei Seca, e inclusão de **253 súmulas vigentes e 2.105 julgados (2023–2026)** dos dados abertos do TCU em Leis (agora 96 normas/coletâneas).
- **Conteúdo global ampliado fora de TI:** mais **100 resoluções comentadas** em 12 matérias gerais (agora **384 resoluções** ao todo: Tributário, Auditoria, Português, Civil, Processo Civil, Previdenciário, Trabalho, Administração Pública, Contabilidade Pública, Medicina/SUS, Pedagogia e Mercado Financeiro) e mais **27 provas (+1.402 questões válidas)** no acervo local (ordem 5: **5.475 provas** e **245.388 questões válidas**, incluindo Selecon, POSCOMP 2002–2014 e cadernos globais).
- **Correções críticas, desempenho, pacotes leves e segurança:** corrigida a recusa na troca de acervo para quem já havia respondido provas com questões anuladas (comparação por conteúdo no app e faixa fixa a partir de 10 milhões para anuladas/soltas), abertura otimizada do histórico, renomear/arquivar provas importadas, suporte a pacotes incrementais leves (`.pcq`), `trusted_schema=OFF` no acervo externo, limites de 16 MP / 600 páginas com botão Cancelar na leitura de PDF, senha obrigatória na assinatura de releases e testes Rust + Clippy na CI do GitHub.

## 0.16.0 (28/12/2026)
- Aprofundamento completo em Tecnologia da Informação nas 8 matérias da área: 20 novos tópicos com exemplo resolvido, quadro comparativo, erros comuns e 120 novos cartões de memória (agora 890 assuntos e 5.184 cartões ao todo), cobrindo Python, Java, JavaScript/TypeScript, C/C++ (ponteiros e memória), complexidade Big-O e grafos, SQL avançado (CTEs, subconsultas e Window Functions), triggers/views/DCL, planos de execução (EXPLAIN) e índices, NoSQL/CAP, fórmulas de Excel/Calc, Linux e chmod, atalhos de teclado, portas e protocolos (HTTP/2-3, QUIC, TLS 1.3, DNS, DHCP), IPv6/CIDR/VLSM, OWASP Top 10, Zero Trust/SOC/SIEM, arquitetura de computadores e sistemas operacionais, Python para dados/ETL/Spark e IN SGD/ME nº 94/2022 com PMBOK 7.
- Mais 80 resoluções comentadas de questões reais em todas as 8 matérias de Tecnologia da Informação (agora 284 questões com resolução comentada, sendo 167 de TI), incluindo 15 de Informática, 15 de Desenvolvimento de Software, 12 de Banco de Dados, 10 de Ciência de Dados, 10 de Governança de TI, 6 de Redes, 6 de Segurança da Informação e 6 de Infraestrutura de TI.
- Mais 40 livros, documentações oficiais e cursos gratuitos de Tecnologia da Informação verificados em Materiais (agora 387 materiais gratuitos ao todo), incluindo Oracle Java, MDN JavaScript/HTTP, TypeScript Handbook, Algoritmos IME-USP, Pense em Python, Engenharia de Software Moderna (UFMG), Scrum Guide PT-BR, Refactoring.Guru, PostgreSQL, SQLite, SQLBolt, MongoDB, Use The Index Luke, LibreOffice, funções Excel, Debian Handbook, IFRS, IPv6.br/NIC.br, OWASP Top 10 e Cheat Sheets, NIST CSF 2.0, MITRE ATT&CK, OSTEP, Kubernetes, Docker, Python Data Science Handbook, Pandas, Scikit-learn, R for Data Science, SGD/MGI (IN 94/2022 e PPSI) e cursos EV.G/ENAP.
- Ampliação do acervo local de questões com 8 edições adicionais do POSCOMP/SBC (2015–2019 e 2024–2026) e cadernos locais importados (ordem 4: 5.448 provas e 243.986 questões válidas, elevando Tecnologia da Informação para 19.863 questões).

## 0.15.0 (28/12/2026)
- Exemplo resolvido, quadro comparativo e erros comuns concluídos em todas as 102 matérias (870 assuntos, 5.064 cartões de memória ao todo — mais 61 matérias completas desde a 0.14.0).
- Mais 87 resoluções comentadas em sete matérias de Tecnologia da Informação (agora 204 questões com resolução comentada).
- Fichas atualizadas com legislação recente verificada em fontes oficiais: Emenda Constitucional 142/2026 em Segurança Pública (extinção da Polícia Ferroviária Federal e ampliação da PRF) e ADC 80/STF em Direito Processual do Trabalho (novo critério da justiça gratuita), além da Política Nacional de Segurança do Paciente de 2026 e ajustes factuais em Geologia e Mercado Financeiro.
- Mais 6 obras oficiais gratuitas (Senado Federal BDSF e EV.G/ENAP) em Materiais (347 livros e cursos gratuitos cobrindo todas as 102 matérias).
- Filtro de matéria com o grupo Tecnologia da Informação, que marca as oito matérias de TI de uma vez, e correção do encaixe do filtro em janelas estreitas.
- Coletor da FGV corrigido para separar corretamente cargos, turnos e formatos tabulares (PBH e CGE-SP), com conferência dos gabaritos já presentes no acervo.
- Acervo de questões ampliado para 242.596 questões válidas de 5.430 provas (+292 provas e +9.421 questões válidas da FGV) e reclassificado com o classificador v2: 50.087 questões sem matéria foram classificadas, deixando apenas 179 (0,07%) sem matéria; questões de TI passaram de 14.252 para 19.064.

## 0.14.0 (27/12/2026)
- Resolução comentada em 117 questões de dez matérias, com o motivo de cada alternativa e filtro na lista. Aparece só depois da resposta.
- Exemplo resolvido, quadro comparativo e erros comuns em mais 16 matérias: agora são 41 (418 assuntos), com mais 835 cartões de memória.
- Corrigido: em 448 questões do Enem, as alternativas apareciam fora do lugar. O conserto vale para o arquivo de questões que você já tem; respostas antigas não mudam.
- Corrigido: texto digitado enquanto o edital era gravado podia se perder.
- Corrigido: a atualização só começa com tudo gravado e com a cópia de segurança feita.
- Corrigido: a troca do arquivo de questões confere cada questão usada e volta ao arquivo que estava mesmo em uso.
- Corrigido: rascunho de redação recusado pode ser aberto e copiado; cópias antigas com prova concluída voltam a ser restauradas.

## 0.13.0 (27/12/2026)
Primeira versão pública e de código aberto.
- Atualização pela internet, com assinatura conferida e só com o seu clique.
- Acervo de questões fora do programa, escolhido em Ajustes.
- Edital verticalizado, com progresso por matéria.
- Cartões de memória com revisão espaçada.
- Exemplo resolvido, quadro comparativo e erros comuns em 25 matérias (240 assuntos).
- Comparação entre versões da mesma redação.
- Revisão dos acertos por chute ou dúvida.
- Leis atualizadas com as mudanças de 2025 e 2026.

## 0.12.0 (26/12/2026)
- Redações bem avaliadas analisadas, estruturas adaptáveis e regras de editais.
- Livros e cursos gratuitos por matéria e mais 20 leis.

## 0.11.0 (26/12/2026)
- Mais leis, súmulas do STF e do STJ e propostas de redação.
- Leitura de PDF, Word e HTML nas ferramentas de conteúdo.

## 0.10.0 (26/12/2026)
- Abas Materiais e Redação.
- Questões parecidas com a que você está resolvendo.

## 0.9.0 (25/12/2026)
- Cópia de segurança diária, histórico, simulado por matéria e desempenho.

## 0.6.0 a 0.8.0 (25/12/2026)
- Lista de questões completas, com filtros e uso pelo teclado.
- Suporte a acervos grandes.

## 0.2.0 a 0.5.0 (24 e 25/12/2026)
- Cópia com senha, revisão dos erros em 2, 7 e 21 dias, separação por matéria e plano do dia.

## Primeira versão (24/12/2026)
- Prova em PDF, folha de respostas, gabarito, nota e erros.
