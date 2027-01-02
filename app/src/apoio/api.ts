import { invoke } from "@tauri-apps/api/core";
import { arrumarEnem } from "../nucleo/enem.ts";
import { limparQuestao } from "./limparTexto.ts";
import { gravacoes, identidade } from "../nucleo/gravacoes.ts";
import type { Acervo } from "../nucleo/tabela.ts";
import type { Caderno, Config, Evento, Geral, Indice, Item, Modo, Texto } from "../nucleo/tipos.ts";
export type Restauro = { novas: number; atualizadas: number; iguais: number; divergentes: string[]; pdfsFaltando: number };
/** Copias automaticas do dia, e se esta abertura precisou recuperar uma. */
export type Protecao = { recuperada: string | null; automatica: string | null; falhou: boolean };
export type Nova = { id: string; sha: string; config: Config; eventos: [id: string, tipo: string, corpo: unknown][] };
/** Acervo de questoes em uso. */
export type AcervoEstado = { tem: boolean; versao: string | null; questoes: number; bytes: number; anterior: number | null; aviso: string | null };
export type Comparacao = { agora: number; arquivo: AcervoEstado; menor: boolean };
export type VersaoNova = { versao: string; notas: string | null; data: string | null };
export type Andamento = { feito: number; total: number };
export type RaioX = { total: number; topicos: { topico: string | null; quantidade: number; percentual: number; respondidas?: number; acertos?: number }[] };
const portao = gravacoes();
/** Gravacao em curso: fechar a janela espera por ela. */
const grava = <T,>(fazer: () => Promise<T>, chave: string | null = null) => portao.grava(chave, fazer);
/** `fecharGravacoes`: so para instalar a versao nova; falso quando ha algo em curso ou sem gravar. */
export const { tudoGravado, fechar: fecharGravacoes, abrir: abrirGravacoes } = portao;
export type Importados = { documentos: { sha: string; nome: string }[]; falhas: string[] };
export const api = {
  acervoEstado: () => invoke<AcervoEstado>("acervo_estado"),
  /** Janela do Windows para escolher o arquivo de questoes, sem trocar nada. Nulo quando a pessoa desiste. */
  escolherAcervo: () => invoke<Comparacao | null>("escolher_acervo"),
  usarAcervo: (aceitarMenor: boolean) => grava(() => invoke<AcervoEstado>("usar_acervo", { aceitarMenor })),
  /** Baixa o acervo aberto da pagina de versoes e passa a usar. Usa a internet, so no clique. */
  baixarAcervo: () => invoke<AcervoEstado>("baixar_acervo_aberto"),
  /** Passa a usar agora o arquivo ja conferido. Quem chama fecha as gravacoes antes: resposta no meio da troca se perderia.
   *  adiado: so na proxima abertura. mantido: o novo nao abriu e o de antes continua. */
  ativarAcervo: () => invoke<"trocado" | "adiado" | "mantido">("ativar_acervo"),
  usarAchado: () => grava(() => invoke<AcervoEstado>("usar_achado")),
  /** Arquivo de questoes que a pessoa baixou pelo navegador. So procura pelo nome, neste computador. */
  acharAcervo: () => invoke<{ nome: string; questoes: number } | null>("achar_acervo"),
  voltarAcervo: () => grava(() => invoke<void>("voltar_acervo")),
  /** Unica chamada que usa a internet. */
  procurarVersao: () => invoke<VersaoNova | null>("procurar_versao"),
  baixarVersao: () => invoke<VersaoNova>("baixar_versao"),
  /** Fecha o aplicativo. So depois de baixar, do clique e de tudo gravado. */
  instalarVersao: () => invoke<void>("instalar_versao"),
  ultimaCopia: () => invoke<string | null>("ultima_copia"),
  protecao: () => invoke<Protecao>("protecao"),
  copiar: (senha: string, nome: string) => invoke<{ provas: number; respostas: number; pdfsFaltando: number } | null>("copiar", { senha, nome }),
  escolherCopia: () => invoke<string | null>("escolher_copia"),
  restaurar: (senha: string) => invoke<Restauro>("restaurar", { senha }),
  importar: () => invoke<Importados | null>("importar"),
  iniciarTroca: (cadernoJson: string) => invoke<{ api_url: string; token: string; expira_em: number }>("iniciar_troca_celular", { cadernoJson }),
  pararTroca: () => invoke<void>("parar_troca_celular"),
  /** Filtros de todas as questoes que vem com o aplicativo. Nulo quando o arquivo do acervo nao esta la. */
  acervo: async () => JSON.parse(new TextDecoder().decode(await invoke<ArrayBuffer>("acervo_indice"))) as Acervo | null,
  adotar: (uid: string) => grava(() => invoke<void>("adotar", { uid })),
  montar: (id: string, nome: string, itens: [string, number][], modo: Modo, desconto = 0) => grava(() => invoke<void>("montar", { id, nome, itens, modo, desconto })),
  itens: (uid: string) => invoke<[number, number][]>("itens", { uid }),
  textosDe: (itens: [string, number][]) => invoke<(Texto | null)[]>("textos_de", { itens }).then((l) => l.map((t) => t && limparQuestao(arrumarEnem(t)))),
  comentario: (caderno: string, questao: number) => invoke<string | null>("comentario", { caderno, questao }),
  imagem: (id: number) => invoke<ArrayBuffer>("imagem", { id }),
  /** Material de estudo. Nulo quando nao existe; falha de leitura rejeita com a mensagem. */
  material: async <T>(chave: string) => JSON.parse(new TextDecoder().decode(await invoke<ArrayBuffer>("material", { chave }))) as T | null,
  /** Artigos com todas as palavras: lei, posicao do artigo e texto. */
  procurarLei: (busca: string) => invoke<[string, number, string][]>("procurar_lei", { busca }),
  descartar: (sha: string) => invoke<boolean>("descartar", { sha }),
  todosEventos: () => invoke<Record<string, Evento[]>>("todos_eventos"),
  guardar: (novas: Nova[]) => grava(() => invoke<void>("guardar", { novas })), // todas ou nenhuma
  indice: () => invoke<(Indice | { c: string; ks: [number, number][] })[]>("indice"),
  textos: (caderno: string) => invoke<Texto[]>("textos", { caderno }).then((l) => l.map((t) => limparQuestao(arrumarEnem(t)))),
  procurar: (busca: string, topico: string | null = null) => invoke<[[string, number][], number[]]>("procurar", { busca, topico }),
  raioX: (banca: string | null, materia: string | null, anoMin: number | null, colecao: string | null = null, orgao: string | null = null) => invoke<RaioX>("acervo_raio_x", { banca, materia, anoMin, colecao, orgao }),
  leiIncidencia: (sigla: string, artigos: string[]) => invoke<Record<string, number>>("lei_incidencia", { sigla, artigos }),
  /** Ate 5 questoes do acervo sobre o assunto, fora as ja conhecidas. */
  ineditasTopico: (topico: string, materia: string | null, excluirIds: number[], limite = 5) => invoke<number[]>("acervo_ineditas_topico", { topico, materia, excluirIds, limite }),
  renomearCaderno: (id: string, novoNome: string) => grava(() => invoke<Evento>("renomear_caderno", { id, novoNome })),
  arquivarCaderno: (id: string, arquivado: boolean) => grava(() => invoke<Evento>("arquivar_caderno", { id, arquivado })),
  pdf: (sha: string) => invoke<ArrayBuffer>("ler_pdf", { sha }),
  listar: () => invoke<Caderno[]>("listar"),
  criar: (id: string, sha: string, config: Config) => grava(() => invoke<void>("criar", { id, sha, config })),
  eventos: (caderno: string) => invoke<Evento[]>("eventos", { caderno }),
  registrar: (id: string, caderno: string, tipo: string, corpo: unknown) => grava(() => invoke<Evento>("registrar", { id, caderno, tipo, corpo }), `registrar ${caderno} ${tipo} ${identidade(corpo)}`),
  concluir: (caderno: string, idGabarito: string, itens: Item[] | null, idConclusao: string) => grava(() => invoke<void>("concluir", { caderno, idGabarito, gabarito: itens && { itens }, idConclusao }), `concluir ${caderno}`), // sem itens, vale o gabarito ja guardado
  gerais: () => invoke<Geral[]>("gerais"),
  registrarGeral: (id: string, tipo: string, corpo: unknown) => grava(() => invoke<Geral>("registrar_geral", { id, tipo, corpo }), `geral ${tipo} ${identidade(corpo)}`),
  /** Chave nula: a recusa fica calada e nao segura a atualizacao; quem reenvia e `estadoLocal`. */
  guardarEstado: (corpo: { chave: string; valor: unknown }) => grava(() => invoke<Geral>("registrar_geral", { id: crypto.randomUUID(), tipo: "estado_local", corpo })),
  posicao: (caderno: string, pagina: number, questao: number) => invoke<void>("posicao", { caderno, pagina, questao }),
};
