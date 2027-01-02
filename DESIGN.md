# DESIGN.md: Projeto Concurso

**Estado** · visual da 0.5.0 rejeitado; lista de questões em uso desde a 0.6.0. A base vem da 0.5.0, a partir do pedido do usuário em 25/12/2026. Ainda sem aprovação dele depois de ver as telas.
**Pedido** · "quero algo mais simples, claro, minimalista e facil de usar, assim como os websites e sistemas já existentes para estudo de concurso."

## Referências
| Fonte (25/12/2026) | O que foi visto | O que foi aplicado |
|---|---|---|
| Gran Questões, página pública | menu simples no alto, fundo branco, azul só na ação principal | mesma estrutura, sem banner, foto ou promoção |
| Tec Concursos, página pública | menu no alto, azul e um botão destacado | uma ação principal por tela |

As áreas internas desses sites, que pedem login, não foram vistas. O Qconcursos bloqueou o acesso automático. Uma questão por vez com o mapa de todas é convenção comum desse tipo de sistema, não cópia de uma tela vista.

## Decisões
- Só tema claro. Fundo `#f5f7fa`, cartões brancos, texto `#1a2330`, uma cor de ação `#1558d6`. Verde e vermelho só para certo e errado, sempre com texto ou letra junto.
- Quatro áreas: Hoje, Provas, Desempenho, Ajustes.
- Hoje destaca a próxima tarefa com um botão. O restante fica em "Ajustar".
- Prova: PDF à esquerda; à direita, uma questão por vez, letras grandes, mapa de todas e "Finalizar prova". As letras do teclado também marcam.
- Nova prova pede nome, quantidade, tipo de resposta e modalidade. As regras da nota aparecem em uma frase e mudam em um grupo recolhido.
- Fonte do Windows (Segoe UI), sem download. Transições curtas, desligadas com movimento reduzido.

## Mudança na 0.6.0, 25/12/2026
O usuário rejeitou o visual da 0.5.0 (PDF à esquerda, uma questão por vez) e mandou uma tela do Qconcursos: "eu quero algo que USE TODAS AS QUESTÕES e seja mais parecido com isto". Onde esta seção diverge das decisões acima, vale esta. Ainda sem aprovação dele depois de ver as telas novas.

- A tela inicial é a lista de questões: página branca, coluna única, questões completas separadas por linha cinza fina.
- Cada questão: número em caixa cinza, código, matéria > assunto; linha pequena com Ano, Banca, Órgão e Prova; enunciado; alternativas empilhadas com a letra em círculo fino.
- Filtros no alto: matéria, assunto, banca e situação. Ano e órgão ficam em "Mais filtros".
- Áreas: Questões, Provas, Plano de hoje, Desempenho, Ajustes.
- O PDF ao lado só aparece quando as questões não puderam ser lidas.
- Da referência foi usada a organização da questão. Marca, textos e questões do site não foram copiados.

## Mudança na 0.8.0, 25/12/2026
Mesma linguagem da 0.6.0, ajustada para 194.583 questões. O usuário disse sobre a versão anterior que "está ficando bom, mas há muitos pontos para melhorarmos". As telas novas ainda não foram aprovadas por ele.

- Filtros viram botões que abrem uma caixa com busca, várias escolhas e quantidade em cada opção. Tipo de prova entra no alto; órgão e prova ficam em "Mais filtros".
- Situação em botões: todas, não resolvidas, que errei, errei na primeira vez, que acertei, favoritas.
- Listas salvas, favoritas, página pelo número e simulado criado a partir dos filtros.
- Provas: "Suas provas" no alto e, abaixo, a procura nas provas completas do aplicativo.
- Ajustes: esconder tipos de prova, tamanho da letra, cores claro, sépia e escuro, e "De onde vêm as questões".

## Mudança na 0.9.0, 25/12/2026
O usuário pediu "algo mais completo, robusto e mais refinado esteticamente". Mesma linguagem, com acabamento novo. Ainda não foi aprovada por ele.

- Uma só largura (960 px) em todas as abas e cabeçalho fixo.
- Busca maior, com lupa. Situações sem borda; só a escolhida ganha fundo e contorno.
- Contagem com primeira vez, repetidas e hoje em etiquetas separadas. "Criar simulado" com fundo claro, menos forte que "Responder".
- Alternativa escolhida, certa e errada pintam a linha inteira, sempre com texto junto da cor.
- Provas completas em linhas num bloco só. Resultado e desempenho com números em caixas iguais.
- Gráfico de 12 semanas com novas e repetidas separadas, e a mesma informação em tabela.
- Figuras com fundo claro próprio no tema escuro.

## Mudança na 0.10.0, 26/12/2026
Duas abas novas, "Materiais" e "Redação", na mesma linguagem. Ainda não foram aprovadas pelo usuário.

- Listas em bloco único, uma linha por matéria, guia ou proposta. Abas internas em pílulas.
- Texto de estudo com até 70 letras por linha. Teste rápido com a resposta escondida.
- Na redação, o padrão da banca fica fechado até terminar ou pedir.
- Em janela estreita, a navegação rola na horizontal.

## Mudança na 0.12.0, 26/12/2026
Mesma linguagem. Ainda não foi aprovada pelo usuário.

- Regras de edital em linhas "nome e valor", nunca em colunas estreitas. Na janela estreita, o nome fica acima do valor.
- Redação ganhou as vistas "Redações analisadas", "Coringas" e "Editais". Materiais ganhou "Livros e cursos".
- Em janela estreita, o rótulo à direita desce para baixo do título, para o texto não ficar espremido.
- Endereço de fora aparece como texto, com "Copiar endereço". O aplicativo não abre a internet.

## Mudança na 0.13.0, 27/12/2026
Mesma linguagem. Ainda não foi aprovada pelo usuário.

- Ficha do assunto: quadro comparativo na largura toda; exemplo resolvido, erros comuns e teste rápido na largura de leitura. Passos e erros ficam fechados até a pessoa pedir.
- Cartão de memória: frente sozinha, depois o verso abaixo de uma linha fina, com "Não lembrei" e "Lembrei" lado a lado, sem cor de certo ou errado.
- Edital verticalizado dentro de "Plano de hoje": três barras (teoria, questões e revisão), três próximos tópicos e uma linha por tópico. Sem aviso de atraso.
- Comparação de redações: o que saiu fica riscado e o que entrou fica sublinhado. A cor só reforça.
- Opção de ligar e desligar é caixa simples. O fundo azul fica só para escolha entre alternativas.
- "Ainda não há versão publicada" é aviso neutro, não erro.

## Mudança de acabamento e movimento, 31/12/2026
Mesma linguagem e as mesmas cores nos três temas. Aprovada pelo usuário em 31/12/2026.

- Um só vocabulário de estado: passar o mouse clareia, apertar escurece e encolhe pouco, escolher preenche. Com movimento reduzido só a cor muda.
- A linha do cabeçalho e o fundo das vistas deslizam até a opção escolhida. O cabeçalho fica em uma linha só na janela de 1280 px.
- Alternativa: a letra se preenche do centro ao escolher; no acerto, um anel sai dela. A correção traz primeiro o veredito e depois as ações, em cinza.
- Movimento entre 150 e 280 ms, sem mola; barras de progresso e o anel do acerto podem ir até 600 ms.
- Ícones são desenhos em `Icone.tsx`, não caracteres. Listas que abrem outra tela têm seta à direita.
- O conteúdo não se desloca de lado entre áreas com e sem barra de rolagem.
- No celular (`app/mobile`), a alternativa errada marcada agora fica vermelha; antes ficava com a borda de escolhida.

## Identidade "cartão-resposta", 02/01/2027
Escolha do usuário entre três direções, depois de três prévias: "Realmente a A ficou perfeita!", o "C" da marca para assinalar a alternativa, "prefiro o cabeçalho claro mesmo!" e "Bolha está perfeito". As cores não mudaram. As regras ficam em `app/src/estilos/cartao-resposta.css`, depois de `estilo.css`.
- Forma: pílula em tudo que se aperta (`--r`), 18 px no que contém (`--rc`), 12 px em linha dentro de caixa (`--ri`). Retos só tabelas, réguas e o veredito, que é um carimbo.
- Números e títulos em Bahnschrift, fonte que já vem no Windows, com reserva. O texto corrido segue em Segoe UI.
- Alternativa: o "C" da marca se fecha em volta da letra escolhida, e o losango ocupa a abertura. Ele dá uma volta na resposta certa, só logo depois de responder.
- Questões: cartão-resposta ao lado da lista, com a escolha de cada questão da página. O gabarito só aparece nele depois de conferido. Em janela estreita vira uma tira de números. Situação e total ficam sobre a régua; ordem, simulado e cadernos ficam abaixo do cartão.
- Depois de responder: veredito, explicação, histórico e só então as ações.
- Cabeçalho claro com duas famílias, Praticar e Acompanhar, e Ajustes à parte. Ajustes ganhou índice ao lado.
- Hoje, Desempenho e Resultado contam em bolhas do cartão, sempre com o número em texto junto.
- Partes de uma tela se separam por linha, não por caixa dentro de caixa.
- Movimento: a regra de 150 a 280 ms continua para toque e troca de estado. Exceções aprovadas na prévia: desenho do "C" (500 ms), volta do losango (950 ms) e entrada das bolhas em sequência. Com movimento reduzido, nada disso se move.
- O aplicativo do celular (`app/mobile`) ainda não recebeu esta identidade.

## Preservar
Foco visível, uso só com teclado, contraste AA, nenhuma pista do gabarito antes da hora e nenhum aviso de dívida ou culpa.

## Leitura dos materiais, 02/01/2027

Escolha do usuário sobre a prévia interativa: as duas formas, com botão para alternar. A forma escolhida fica guardada no computador.

- Cada assunto abre em página própria. Página contínua: índice das partes ao lado, e o "C" da marca se desenha no que já passou. Passo a passo: uma parte por vez, com Voltar e Continuar e as setas do teclado.
- Conteúdo, palavras e ordem são os da ficha. Só a apresentação muda: primeira frase maior, exemplos entre aspas com fundo, termo antes dos dois-pontos em negrito.
- Resposta só aparece a pedido: quadro que se esconde, exemplo resolvido passo a passo, erro comum antes da correção, teste rápido.
- O que aparece no lugar de um botão recebe o foco. Sem movimento quando o Windows pede movimento reduzido.
- Ao voltar, a lista da matéria para no assunto que estava aberto.
