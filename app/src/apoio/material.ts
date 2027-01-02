import { useEffect, useState } from "react";
import { api } from "./api.ts";
import type { Cartao } from "../nucleo/cartoes.ts";
export type Topico = { nome: string; busca: string; questoes: number; resumo: string; pontos: string[]; pegadinhas: string[]; exemplo: { pergunta: string; resposta: string } | null; lembrar: string | null; base: string[]; id?: string; resolvido?: { problema: string; passos: string[]; resultado: string; confira: string }; quadro?: { titulo: string; colunas: string[]; linhas: string[][] } | null; erros?: { errado: string; certo: string; porque: string }[]; cartoes?: Cartao[] };
export type Ficha = { materia: string; visao: string; dicas: string[]; topicos: Topico[] };
export type ResumoLei = { sigla: string; nome: string; materia: string; versao: string; fonte: string; artigos: number; baixada?: string; ate?: string };
export type Lei = Omit<ResumoLei, "artigos"> & { artigos: [string, string][]; /** questoes que citam cada artigo, quando o material trouxer */ incidencia?: (number | null)[] };
export type MateriaDe = { nome: string; area: string; topicos: string[]; questoes: number; leis: string[] };
export type Livro = { titulo: string; orgao: string; materias: string[]; url: string; licenca: string; paginas: number | null };
export type Indice = { materias: MateriaDe[]; leis: ResumoLei[] };
export type Regra = { nome: string; tipo: string; min: number | null; max: number | null; criterios: [string, number | string | null][]; total: string; minima: string; formula: string; zera: string[]; modelo: string; fonte: string; falta: string[]; copia?: boolean };
export type ResumoGuia = { id: string; nome: string; grupo: string; genero: string; linhas: number; tempo: number; resumo: string };
export type Guia = ResumoGuia & { passos: { nome: string; linhas: string; faz: string; apoio: string }[]; confere: string[]; dicas: string[]; cuidado: string; exemplos: { id: string; prova: string; genero: string; tema: string }[]; regras: Regra[] };
export type Exemplo = { id: string; prova: string; genero: string; tema: string; texto: string; anotacoes: { trecho: string; funcao: string }[]; reaproveitar: string[]; nao_copiar: string[] };
export type Eixo = { eixo: string; perguntas: string[]; causas: string[]; agentes: string[]; itens: { nome: string; tipo: string; ideia: string; usa: string; evite: string }[] };
export type Escrita = { guias: ResumoGuia[]; eixos: { eixo: string; perguntas: string[] }[]; enem: { fonte: string; temas: [string, string, string][] }; propostas: number };
export type Proposta = { id: number; evento: string; orgao: string | null; ano: number | null; prova: string; rotulo: string; tipo: string; linhas: number | null; enunciado: string; padrao: string; definitivo: boolean; quesitos: [string, [number, string][]][] };
export type LinhaProposta = [id: number, evento: string, orgao: string | null, ano: number | null, prova: string, tipo: string, linhas: number | null, padrao: boolean, comeco: string, guia?: string];
/** Analise nossa de uma redacao real. O texto do candidato nao e guardado: fica o endereco oficial. */
export type ResumoAnalise = { id: string; guia: string; exame: string; ano: number; tema: string; genero: string; classe: string };
export type Analise = ResumoAnalise & { fonte: { titulo: string; url: string; pagina: number | null }; tese: string; paragrafos: { funcao: string; faz: string; acerto: string }[]; repertorio: { nome: string; uso: string }[]; coesao: string; acertos: string[]; poderia: string[]; levar: string[]; evitar: string[]; banca: string };
export type Sintese = { exame: string; guia: string; quantas: number; anos: [number, number]; comuns: { nome: string; como: string; exemplos: { id: string; ano: number }[] }[]; repertorio: string[]; poderia: string[]; cuidado: string[] };
export type Coringa = { id: string; nome: string; guias: string[]; quando: string; evitar: string; aviso: string; blocos: { nome: string; linhas: string; pergunta: string; apoio: string }[]; exemplos: { tema: string; partes: string[] }[] };
const lidos = new Map<string, unknown>(); // so muda quando o arquivo de questoes e trocado
export const esquecerMaterial = () => lidos.clear();
/** Le e guarda o que nao muda. Os grandes e o que veio vazio (pode ter sido falha de leitura) sao lidos de novo. */
export async function lerMaterial<T>(chave: string): Promise<T | null> {
  if (lidos.has(chave)) return lidos.get(chave) as T;
  const d = await api.material<T>(chave); if (d !== null && !chave.startsWith("lei:") && !chave.startsWith("proposta:")) lidos.set(chave, d); return d;
}
/** `undefined` enquanto abre, `null` quando nao existe. `tentar` le de novo. */
export function useMaterial<T>(chave: string | null): { dado: T | null | undefined; erro: string; tentar: () => void } {
  const [r, setR] = useState<{ chave: string; dado: T | null; erro: string } | null>(null), [vez, setVez] = useState(0), tentar = () => { setR(null); setVez((v) => v + 1); };
  useEffect(() => { if (!chave || lidos.has(chave)) return; let vale = true; lerMaterial<T>(chave).then((d) => { if (vale) setR({ chave, dado: d, erro: "" }); }, (e) => { if (vale) setR({ chave, dado: null, erro: String(e) }); }); return () => { vale = false; }; }, [chave, vez]);
  if (chave && lidos.has(chave)) return { dado: lidos.get(chave) as T, erro: "", tentar }; return r && r.chave === chave ? { dado: r.dado, erro: r.erro, tentar } : { dado: undefined, erro: "", tentar };
}
const dataBr = (d: string) => d.slice(0, 10).split("-").reverse().join("/"), comData = (d?: string) => /^\d{4}-\d\d-\d\d/.test(d ?? "");
export const versaoDe = (l: { versao: string; baixada?: string; ate?: string }) => (l.ate && comData(l.baixada) ? `Texto baixado em ${dataBr(l.baixada!)}, ${l.ate}` : /^\d{4}-\d\d-\d\d$/.test(l.versao) ? `Texto em vigor em ${dataBr(l.versao)}` : comData(l.baixada) ? `Texto baixado em ${dataBr(l.baixada!)}` : "Data não informada");
