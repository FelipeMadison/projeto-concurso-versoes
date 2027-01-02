import { useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { listen } from "@tauri-apps/api/event";
import { abrirGravacoes, api, fecharGravacoes, type AcervoEstado, type Andamento, type Comparacao, type VersaoNova } from "../apoio/api.ts";
import { acervoPronto } from "../componentes/Acervo.tsx";
import type { Geral } from "../nucleo/tipos.ts";

const ler = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const por = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sem espaco: vale so agora */ } };
const procuraAoAbrir = () => ler("versao-procurar") !== "nao";
const maisNova = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true }) > 0;
/** O que a ultima procura achou e em que dia foi. */
const guardada = (): { dia: string; versao: string | null } => { try { return JSON.parse(ler("versao-achada") ?? "") ?? { dia: "", versao: null }; } catch { return { dia: "", versao: null }; } };
const hoje = () => new Date().toLocaleDateString("sv-SE");
const guardar = (v: VersaoNova | null) => por("versao-achada", JSON.stringify({ dia: hoje(), versao: v?.versao ?? null }));
/** Andamento mandado pelo programa enquanto baixa ou copia. */
function useAndamento(evento: string) {
  const [a, setA] = useState<Andamento | null>(null);
  useEffect(() => { const p = listen<Andamento>(evento, (e) => setA(e.payload)); return () => { void p.then((f) => f(), () => {}); }; }, [evento]);
  return [a, setA] as const;
}
const Barra = ({ a, nome }: { a: Andamento | null; nome: string }) => <p role="status">{nome}{a && a.total ? ` ${Math.floor((a.feito / a.total) * 100)}%` : "…"}<br /><progress aria-label={nome} {...(a && a.total ? { value: a.feito, max: a.total } : {})} /></p>;

// o download continua quando a pessoa muda de aba
let baixando: Promise<VersaoNova> | null = null, pronta: VersaoNova | null = null;
const baixar = () => baixando ??= api.baixarVersao().then((v) => (pronta = v)).finally(() => { baixando = null; });

/** Tudo parado enquanto confere o que falta gravar e entrega ao instalador. */
function Fechando() {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => { const para = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); }; window.addEventListener("keydown", para, true); d.current?.showModal(); return () => window.removeEventListener("keydown", para, true); }, []);
  return <dialog ref={d} className="cartao" aria-labelledby="t-fechando" onCancel={(e) => e.preventDefault()}><p id="t-fechando" role="alert">Gravando e fechando para atualizar. Não desligue o computador.</p></dialog>;
}

export function Atualizar(_: { gerais: Geral[]; gravar: (tipo: "colecoes", corpo: unknown) => Promise<void> }) {
  const [atual, setAtual] = useState(""), [nova, setNova] = useState<VersaoNova | null | undefined>(pronta ?? undefined), [acervo, setAcervo] = useState<AcervoEstado | null>(null);
  const [ocupado, setOcupado] = useState<"" | "procurar" | "baixar" | "instalar" | "acervo">(""), [erro, setErro] = useState(""), [erroAcervo, setErroAcervo] = useState("");
  const [menor, setMenor] = useState<Comparacao | null>(null), [recado, setRecado] = useState(""), [abrirProcura, setAbrirProcura] = useState(procuraAoAbrir);
  const [baixa, setBaixa] = useAndamento("versao_progresso"), [copia, setCopia] = useAndamento("acervo_progresso");
  const ver = () => api.acervoEstado().then(setAcervo, (e) => setErroAcervo(String(e)));
  const acompanhar = async () => { setOcupado("baixar"); setErro(""); try { setNova(await baixar()); } catch (e) { setErro(String(e)); } setOcupado(""); };
  useEffect(() => { void getVersion().then(setAtual, () => {}); void ver(); if (baixando) void acompanhar(); }, []);
  const procurar = async () => { setOcupado("procurar"); setErro(""); setNova(undefined); try { const v = await api.procurarVersao(); guardar(v); setNova(v); } catch (e) { setErro(String(e)); } setOcupado(""); };
  const instalar = async () => { setOcupado("instalar"); setErro(""); try { if (!(await fecharGravacoes())) throw "Algo ainda não foi gravado. Grave de novo o que falhou ou espere um instante; se continuar, feche e abra o aplicativo antes de atualizar."; await api.instalarVersao(); } catch (e) { abrirGravacoes(); setErro(String(e)); setOcupado(""); } };
  const questoes = (e: AcervoEstado) => `${e.questoes.toLocaleString("pt-BR")} questões${e.versao ? `, versão ${e.versao}` : ""}`;
  const mexer = async (f: () => Promise<void>) => { setOcupado("acervo"); setErroAcervo(""); setRecado(""); setCopia(null); try { await f(); } catch (e) { setErroAcervo(String(e)); } setOcupado(""); await ver(); };
  const usar = async (aceitar: boolean) => { setMenor(null); const n = await api.usarAcervo(aceitar); setRecado(`Arquivo conferido (${questoes(n)}).`); acervoPronto(); };
  const escolher = () => mexer(async () => { setMenor(null); const c = await api.escolherAcervo(); if (!c) return; if (c.menor) setMenor(c); else await usar(false); });
  const voltar = () => mexer(async () => { await api.voltarAcervo(); acervoPronto(); });
  const n = (x: number) => x.toLocaleString("pt-BR");
  return <section className="cartao" aria-labelledby="t-versao"><h2 id="t-versao">Versão e acervo</h2>
    <p>Versão do aplicativo: <strong>{atual || "…"}</strong></p>
    <div className="acoes"><button disabled={!!ocupado} onClick={() => void procurar()}>{ocupado === "procurar" ? "Procurando…" : "Procurar versão nova"}</button></div>
    {nova === null && <p role="status">Você está na versão mais nova.</p>}
    {nova && <><p role="status">Há a versão <strong>{nova.versao}</strong>.{pronta?.versao === nova.versao && " Já foi baixada."}</p>{nova.notas && <p style={{ whiteSpace: "pre-line" }}>{nova.notas}</p>}
      {ocupado === "baixar" ? <><Barra a={baixa} nome="Baixando a versão nova" /><p className="suave">Pode continuar usando o aplicativo.</p></>
        : <div className="acoes">{pronta?.versao === nova.versao ? <button className="principal" disabled={!!ocupado} onClick={() => void instalar()}>Fechar e atualizar</button> : <button className="principal" disabled={!!ocupado} onClick={() => { setBaixa(null); void acompanhar(); }}>Baixar versão nova</button>}</div>}
      <p className="suave">Nada é fechado sem o seu clique. Ao atualizar, o programa fecha, instala e abre de novo; suas respostas continuam neste computador.</p></>}
    {ocupado === "instalar" && <Fechando />}
    {erro && (erro.startsWith("Ainda não há versão publicada") ? <p role="status">{erro}</p> : <p role="alert" className="erro">{erro}</p>)}
    <label className="ed-marca"><input type="checkbox" checked={abrirProcura} onChange={(e) => { por("versao-procurar", e.target.checked ? "sim" : "nao"); setAbrirProcura(e.target.checked); }} /><span>Procurar versão nova ao abrir</span></label>
    <p className="suave">Só a busca e o download da versão usam a internet; a busca automática é no máximo uma por dia. Nenhuma resposta é enviada.</p>
    <h3>Arquivo de questões</h3>
    <p>{!acervo ? "…" : acervo.tem ? `${questoes(acervo)} (${n(Math.round(acervo.bytes / 1048576))} MB).` : "Nenhum arquivo de questões neste computador. Os materiais continuam disponíveis."}</p>
    {acervo?.aviso && <p role="alert" className="erro">{acervo.aviso}</p>}
    {ocupado === "acervo" && copia && <Barra a={copia} nome="Copiando e conferindo o arquivo" />}
    {menor && <><p role="alert">O arquivo escolhido tem {n(menor.arquivo.questoes)} questões; o de agora tem {n(menor.agora)}. O de agora fica guardado e você pode voltar a ele até a próxima troca.</p>
      <div className="acoes"><button disabled={!!ocupado} onClick={() => void mexer(() => usar(true))}>Usar o arquivo menor</button><button className="principal" disabled={!!ocupado} onClick={() => setMenor(null)}>Manter o de agora</button></div></>}
    <div className="acoes"><button disabled={!!ocupado} onClick={() => void escolher()}>{ocupado === "acervo" ? "Aguarde…" : "Escolher arquivo de questões"}</button>
      {acervo?.anterior != null && <button disabled={!!ocupado} onClick={() => void voltar()}>Voltar ao arquivo anterior ({n(acervo.anterior)} questões)</button>}</div>
    {recado && <p role="status">{recado}</p>}
    {erroAcervo && <p role="alert" className="erro">{erroAcervo}</p>}</section>;
}

/** Linhas no topo: versao nova, e arquivo de questoes recusado nesta abertura. A procura e no maximo uma por dia; sem internet, fica calada. */
export function AvisoVersao() {
  const [versao, setVersao] = useState<string | null>(null), [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => { void api.acervoEstado().then((e) => setAviso(e.aviso), () => {}); }, []);
  useEffect(() => { if (!procuraAoAbrir()) return; let vale = true; void (async () => {
    const atual = await getVersion(); let g = guardada();
    if (g.dia !== hoje()) { por("versao-achada", JSON.stringify({ ...g, dia: hoje() })); const v = await api.procurarVersao(); guardar(v); g = guardada(); }
    if (vale && g.versao && maisNova(g.versao, atual)) setVersao(g.versao);
  })().catch(() => {}); return () => { vale = false; }; }, []);
  return <>{aviso && <p role="alert" className="aviso-linha">{aviso}</p>}{versao && <p role="status" className="aviso-linha">Há uma versão nova ({versao}). Abra Ajustes para atualizar.</p>}</>;
}
