<p align="center">
  <img src="docs/logo-projeto-concurso.png" alt="Logo do Projeto Concurso" width="112" height="112" />
</p>

<h1 align="center">Projeto Concurso</h1>

<p align="center">
  Aplicativo gratuito, offline e de código aberto para estudar para concursos públicos, OAB, Enade, ENEM e vestibulares no Windows — com respostas cifradas no próprio computador.
</p>

<p align="center">
  <strong><a href="https://github.com/FelipeMadison/projeto-concurso/releases/latest">Baixar a versão mais recente</a></strong> ·
  <a href="CONTRIBUTING.md">Contribuir</a> ·
  <a href="https://github.com/FelipeMadison/projeto-concurso/issues/new/choose">Avisar um erro</a>
</p>

## O que ele faz
- **Materiais e Lei Seca:** 102 matérias em 890 assuntos (com resumo, pontos-chave, pegadinhas, teste rápido, exemplo resolvido, quadro comparativo, erros comuns e 5.184 cartões de memória), **96 leis, súmulas e julgados do TCU** grifáveis com notas pessoais e incidência clicável em provas, e 387 livros e cursos gratuitos.
- **Questões, Busca e Raio-X:** importa provas em PDF ou carrega um banco de questões (como o `acervo-aberto.db` disponível na página de releases), com busca ranqueada (`BM25`), frases exatas, 6 grupos globais de matérias, filtro por assunto, **384 resoluções comentadas**, **Raio-X da banca** (com seu acerto pessoal por assunto) e **"Treinar este conceito"**.
- **Revisão FSRS, Anki e Ciclo de Estudos:** revisão espaçada **FSRS** com 4 botões (`Errei`, `Difícil`, `Bom`, `Fácil`), 1 clique erro → cartão, exportação/importação **Anki `.apkg`** com progresso e tags, **Ciclo de Estudos** com Pomodoro (25/40/50 min) e modelos prontos, **Simulado com templates e pesos por bloco** e **Caderno de Erros imprimível**.
- **Redação:** 22 guias por prova, 288 redações reais analisadas, 16 estruturas coringas, regras de 154 editais, editor com cronômetro e comparação entre versões.
- **Modo prova e diagnóstico:** modo foco (`F`), grade rápida por número, marca-texto com palavras de pegadinha, `M` para revisar depois; no Simulado, desempenho e tempo por bloco; em Desempenho, "Onde você mais perde ponto" com caderno e cartões gerados dos erros.
- **Celular (PWA, sem internet):** Questões, Cartões e Lei Seca; na mesma rede Wi-Fi, o caderno vai por QR Code e as respostas voltam em um toque. Funciona no Chrome (que pede permissão de rede local); em navegadores sem esse acesso, como o Safari, use o arquivo.
- **Backup cifrado `.concurso`:** exporta e restaura tudo entre computadores (respostas, ciclo, grifos, cartões próprios, regras de simulado, FSRS, tema e tamanho da letra).

## Instalar
1. Abra a [versão mais recente](https://github.com/FelipeMadison/projeto-concurso/releases/latest) e baixe `Projeto-Concurso-<versão>.exe`.
2. *(Opcional)* Para já começar com **27.741 questões abertas** offline (Enade, ENEM/Encceja, Revalida/Residências, OAB e POSCOMP), abra o aplicativo e use **Baixar acervo aberto** na tela de boas-vindas ou em **Ajustes > Versão e acervo**: as questões entram sozinhas no fim. Se preferir o navegador, [baixe o `acervo-aberto.db`](https://github.com/FelipeMadison/projeto-concurso/releases/download/v1.0.2/acervo-aberto.db) e volte ao aplicativo, que encontra o arquivo na pasta Downloads.
3. O aplicativo procura versão nova uma vez por dia e só atualiza com o seu clique (pode desligar em Ajustes).

## Acervo aberto e suas provas

O `acervo-aberto.db` traz só questões de provas de divulgação aberta: Enade, ENEM e Encceja, Revalida e Residências, OAB e POSCOMP (27.741 questões). Não traz provas das demais bancas de concurso: essas você importa do PDF que a própria banca publica.

Para importar prova e gabarito de uma vez:

1. Em **Provas**, use **Adicionar provas** e selecione juntos os PDFs das provas e dos gabaritos (vale para vários).
2. O aplicativo liga cada gabarito à sua prova pelo nome (`prova_X.pdf` + `gabarito_X.pdf`). Se os nomes não baterem, escolha o **Arquivo de gabarito** na prévia.
3. Confira a contagem de questões e de gabaritos e confirme.

PDF digitalizado (só imagem) não é lido, e um gabarito incompleto ou contraditório não é aplicado: nesse caso, cole as respostas.

## Contribuir
Toda ajuda conta, inclusive sem programar: corrigir uma ficha, avisar que uma lei mudou, sugerir uma função ou escrever novas resoluções comentadas de questões. O caminho está em [CONTRIBUTING.md](CONTRIBUTING.md).

## O que fica fora deste repositório
Provas das bancas, textos de candidatos e livros de terceiros não estão aqui e não podem ser enviados. Os direitos são dos seus titulares. O aplicativo abre sem eles e recebe um arquivo de questões em **Ajustes > Versão e acervo**.

## Como o código se organiza

| Pasta | Conteúdo |
|---|---|
| [`conteudo/`](conteudo) | Fichas, leis, análises e guias |
| [`app/src/`](app/src) | Interface: `telas`, `componentes`, `apoio`, `estilos` e as regras de estudo em `nucleo` |
| [`app/src-tauri/`](app/src-tauri) | Banco cifrado, cópias de segurança e atualização (Rust) |
| [`app/testes/`](app/testes) | Testes das regras e percursos no aplicativo compilado |
| [`ferramentas/`](ferramentas) | Coleta, montagem do conteúdo e lançamento de versões (Python) |
| [`docs/`](docs) | Guia do aplicativo e manutenção |

Leia também o [guia do aplicativo](docs/guia-do-aplicativo.md), a [manutenção](docs/manutencao.md), as [decisões de visual](DESIGN.md) e o [histórico de versões](CHANGELOG.md).

## Privacidade
Nenhuma resposta sai do computador. A internet é usada só para procurar e baixar uma versão nova.

## Aviso
O conteúdo é um resumo de estudo e pode conter erros. Confira a lei atual e o edital antes da prova.

## Licenças
- **Código:** [GPL-3.0](LICENSE). Quem distribuir uma versão modificada precisa manter o código aberto.
- **Textos próprios** (fichas, cartões, guias, análises e estruturas, em `conteudo/`): [CC BY-SA 4.0](LICENSE-CONTEUDO). Cite "Projeto Concurso, Felipe Madison e colaboradores" e mantenha a mesma licença.
- **Leis e atos oficiais** não têm direito autoral (Lei 9.610/1998, art. 8º, IV). Os livros e cursos indicados mantêm a licença de cada autor.

Criado por Felipe Madison.
