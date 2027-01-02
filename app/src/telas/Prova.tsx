import { ComparaCorte } from "./Simulado.tsx";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { api, tudoGravado } from "../apoio/api.ts";
import { avisarFalha } from "../apoio/falhas.ts";
import { Pdf } from "../componentes/Pdf.tsx";
import { Cronometro } from "../nucleo/cronometro.ts";
import { conferidas, modoDe, respostas, resultados, temChave, tempos, type Resultado } from "../nucleo/estado.ts";
import { Fila, type EstadoFila } from "../nucleo/fila.ts";
import { lerGabarito } from "../nucleo/gabarito.ts";
import { PorQue } from "./Erros.tsx";
import { Folha, type Marca } from "../componentes/Folha.tsx";
import { Comentario, Corpo, letrasDe, Opcoes, Resolucao } from "../componentes/Completa.tsx";
import { ListaProva } from "./ListaProva.tsx";
import { esquecerTextos, textosDe, useTextos } from "../apoio/textos.ts";
import { lerArquivo, motivo as porque } from "../apoio/ler.ts";
import { faixasDe } from "../nucleo/lista.ts";
import { ChaveOculta, FormModo, nomeModo } from "../componentes/Modalidade.tsx";
import { relatos } from "../nucleo/diagnostico.ts";
import { FormMaterias, TabelaProva } from "./Materias.tsx";
import { faixas } from "../nucleo/materias.ts";
import { repetidas } from "../nucleo/revisao.ts";
import { Rever, type ParaRever } from "./Revisao.tsx";
import type { Caderno, Config, Evento, Item, Relato } from "../nucleo/tipos.ts";

export const numero = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const duracao = (ms: number) => { const s = Math.round(ms / 1000); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`; };
export const letras = (c: Config) => [...c.alternativas].map((l) => [l, c.alternativas === "CE" ? (l === "C" ? "Certo" : "Errado") : l] as const);

export function Prova({ caderno, sair, inicio }: { caderno: Caderno; sair: () => void; inicio?: number }) {
  const c = caderno.config;
  const [eventos, setEventos] = useState<Evento[] | null>(null), [marcas, setMarcas] = useState(new Map<number, Marca>());
  const [pagina, setPagina] = useState(caderno.pagina), [questao, setQuestao] = useState(inicio ?? caderno.questao), [questao0] = useState(questao);
  const [gravacao, setGravacao] = useState<[EstadoFila, string]>(["salvo", ""]), [corrigindo, setCorrigindo] = useState(false), [aviso, setAviso] = useState("");
  const [fila] = useState(() => new Fila((e, m) => setGravacao([e, m]))), cron = useRef<Cronometro | null>(null);
  const [editando, setEditando] = useState(false), [versao, setVersao] = useState(0), parado = useRef(false), sujo = useRef(false); const [mudandoModo, setMudandoModo] = useState(false), [conferindo, setConferindo] = useState(false), [semLer, setSemLer] = useState<number[] | null>(null), idsConferir = useRef(new Map<string, string>()), [somado, setSomado] = useState(0);
  parado.current = corrigindo || editando || mudandoModo;
  const [fechado, setFechado] = useState(false), [preso, setPreso] = useState(false), peloX = useRef(false), [revendo, setRevendo] = useState<ParaRever[] | null>(null);
  const lido = !!eventos?.some((e) => e.tipo === "conclusao"), concluido = fechado || lido;
  const carregar = async () => { const e = await api.eventos(caderno.id); setEventos(e); setMarcas(new Map([...respostas(e)].map(([q, r]) => [q, { letra: r.letra, confianca: r.confianca }]))); };
  const reler = () => carregar().then(() => setAviso(""), (e) => setAviso(String(e)));
  const gravar = (tipo: string, corpo: unknown) => { const id = crypto.randomUUID(); return fila.por(() => api.registrar(id, caderno.id, tipo, corpo)); };
  // tempo e posicao ajudam, mas nunca podem segurar as respostas
  const [semPosicao, setSemPosicao] = useState("");
  // a mensagem aparece na prova e, se a pessoa ja saiu dela, na tela seguinte
  const naoSalvou = (oque: string, e: unknown) => { const m = `Não foi possível salvar ${oque} na prova "${c.nome}": ${e}`; setSemPosicao(m); if (saindo.current) avisarFalha(m); };
  const saindo = useRef(false);
  const tempoPendente = useRef(new Map<string, { questao: number; ms: number }>());
  const gravarTempo = (q: number, ms: number) => {
    setSomado((t) => t + ms);
    tempoPendente.current.set(crypto.randomUUID(), { questao: q, ms }); // o que falhou vai de novo, com o mesmo id, na proxima vez
    for (const [id, corpo] of tempoPendente.current) fila.por(() => api.registrar(id, caderno.id, "tempo", corpo), true).then(() => { tempoPendente.current.delete(id); setSemPosicao(""); }, (e) => naoSalvou("o tempo", e));
  };
  const gravarPosicao = () => { const { pagina: p, questao: q } = atual.current; return fila.por(() => api.posicao(caderno.id, p, q), true).then(() => setSemPosicao(""), (e) => naoSalvou("a posição", e)); };
  useEffect(() => { void reler(); }, []);

  useEffect(() => {
    if (!eventos || concluido) return;
    const k = new Cronometro(() => performance.now(), gravarTempo, questao); cron.current = k; if (!document.hasFocus()) k.focar(false);
    const uso = () => k.atividade(), foco = () => k.focar(true), fora = () => k.focar(false), t = setInterval(() => k.parcial(), 30_000), usos = ["pointerdown", "pointermove", "keydown", "wheel"];
    usos.forEach((n) => addEventListener(n, uso, { passive: true })); addEventListener("focus", foco); addEventListener("blur", fora);
    return () => { k.parar(); cron.current = null; clearInterval(t); usos.forEach((n) => removeEventListener(n, uso)); removeEventListener("focus", foco); removeEventListener("blur", fora); };
  }, [!!eventos, concluido]);
  useEffect(() => { cron.current?.trocar(questao); }, [questao]);
  useEffect(() => { if (parado.current) cron.current?.parar(); else cron.current?.continuar(); }, [corrigindo, editando, mudandoModo]);
  useEffect(() => { if (gravacao[0] === "salvo") setPreso(false); }, [gravacao]);
  useEffect(() => { if (!eventos) return; const t = setTimeout(() => void gravarPosicao(), 150); return () => clearTimeout(t); }, [pagina, questao, !!eventos]);

  /** Grava tudo antes de sair. Se nao der, fica na prova e avisa; so o botao do aviso descarta. */
  const atual = useRef({ pagina, questao }); atual.current = { pagina, questao };
  const saida = useRef<Promise<boolean> | null>(null), envio = useRef<Promise<void> | null>(null);
  /** Envio de gabarito em andamento: a saida espera por ele e, se falhar, o formulario continua aberto. */
  const acompanhar = (fazer: () => Promise<void>) => { const p = fazer().finally(() => { envio.current = null; }); envio.current = p; return p; };
  const semSalvar = () => { if (sujo.current) setAviso("As matérias ainda não foram salvas. Salve ou cancele antes de sair."); return sujo.current; };
  const pronto = () => (saida.current ??= (async () => {
    const prazo = () => new Promise<boolean>((r) => setTimeout(() => r(false), 4000)), emCurso = envio.current;
    if (emCurso) { let falhou = false; const ok = await Promise.race([emCurso.then(() => true, () => { falhou = true; return false; }), prazo()]); if (!ok) { if (!falhou) setPreso(true); return false; } }
    if (semSalvar()) return false;
    saindo.current = true; cron.current?.parar(); void gravarPosicao(); if (fila.estado === "falhou") void fila.andar();
    const ok = await Promise.race([fila.vazia().then(() => true, () => false), prazo()]);
    if (!ok) { saindo.current = false; if (!parado.current) cron.current?.continuar(); setPreso(true); }
    return (await tudoGravado()) && ok && !semSalvar(); // o formulario pode ter sido aberto enquanto a fila andava
  })().finally(() => { saida.current = null; }));
  useEffect(() => { const j = getCurrentWindow().onCloseRequested(async (e) => { peloX.current = true; if (!(await pronto())) e.preventDefault(); }); return () => { void j.then((f) => f()); }; }, []);

  const marcar = (q: number, m: Marca) => {
    const a = marcas.get(q); if (concluido || conferindo || semLer || (a?.letra === m.letra && a?.confianca === m.confianca) || (!a && !m.letra)) return;
    setQuestao(q); setMarcas((l) => new Map(l).set(q, m));
    void gravar("resposta", { questao: q, ...m, pagina: textosDe(caderno.id)?.get(q)?.areas[0]?.[0] ?? pagina });
  };
  const modo = useMemo(() => modoDe(eventos ?? []), [eventos]), vistas = useMemo(() => conferidas(eventos ?? []), [eventos]), guardada = useMemo(() => temChave(eventos ?? []), [eventos]);
  const gastos = useMemo(() => [...tempos(eventos ?? []).values()].reduce((a, b) => a + b, 0), [eventos !== null]), resta = modo.minutos === null ? null : Math.ceil(modo.minutos - (gastos + somado) / 60_000);
  /** Espera as respostas gravadas antes de seguir: o que for conferido ou concluido e exatamente o que esta na tela. */
  const assentar = async () => { if (fila.estado === "falhou") void fila.andar(); await fila.vazia().catch((e) => { throw `Ainda há respostas não gravadas: ${e}`; }); };
  const conferir = (questoes: number[]) => {
    if (conferindo) return; setConferindo(true); setAviso(""); const k = questoes.join(); if (!idsConferir.current.has(k)) idsConferir.current.set(k, crypto.randomUUID());
    void acompanhar(async () => { await assentar(); await fila.por(() => api.registrar(idsConferir.current.get(k)!, caderno.id, "conferida", { questoes }), true); setSemLer(questoes); await carregar(); setSemLer(null); }).catch((e) => setAviso(`Não foi conferido: ${e}`)).finally(() => setConferindo(false));
  };
  // com as questoes lidas, a prova aparece inteira na tela; sem elas, fica o PDF com as letras ao lado
  const leitura = useTextos([caderno.id]), textos = textosDe(caderno.id), emLista = !!textos?.size, [lendo, setLendo] = useState(""), corte = useRef<AbortController | null>(null);
  const lerQuestoes = async () => {
    setLendo("Lendo…"); setAviso(""); corte.current = new AbortController();
    try {
      await assentar(); const r = await lerArquivo(caderno.sha, c.nome, (a, b) => setLendo(`Página ${a} de ${b}`), corte.current.signal); if ("pacote" in r) return; const q = r.pdf.questoes.filter((x) => x.questao >= c.primeira && x.questao < c.primeira + c.quantidade);
      if (!q.length) { setAviso("Não reconheci as questões deste PDF. Continue com ele aberto."); return; }
      await fila.por(() => api.registrar(crypto.randomUUID(), caderno.id, "questoes", { itens: q.map((x) => ({ ...x, banca: x.banca ?? r.pdf.banca, ano: x.ano ?? r.pdf.ano, orgao: x.orgao ?? r.pdf.orgao, prova: x.prova ?? c.nome })) }), true);
      const f = faixasDe(q); if (f.length && !faixas(eventos ?? []).length) await fila.por(() => api.registrar(crypto.randomUUID(), caderno.id, "materias", { faixas: f }), true);
      esquecerTextos(); if (await pronto()) sair();
    } catch (e) { setAviso(typeof e === "string" ? e : porque(e)); } finally { setLendo(""); }
  };
  const feitas = [...marcas.values()].filter((m) => m.letra).length, [estado, motivo] = gravacao;
  if (revendo) return <Rever itens={revendo} sair={() => { setRevendo(null); void reler(); }} />;
  return (
    <main className={emLista ? "prova lida" : "prova"}>
      <header className="topo">
        <button onClick={async () => { peloX.current = false; if (await pronto()) sair(); }}>Voltar</button>
        <h1>{c.nome}</h1>
        <span role="status" className={estado === "falhou" ? "erro" : "suave"}>{estado === "falhou" ? `Não gravado: ${motivo}` : estado === "salvando" ? "Gravando…" : "Tudo gravado"}</span>
        {estado === "falhou" && <button onClick={() => void fila.andar()}>Tentar de novo</button>}
      </header>
      {(aviso || preso) && <div role="alert" className="erro faixa">{aviso || "Ainda há respostas não gravadas."} {preso && <button onClick={() => { if (semSalvar()) return; if (peloX.current) void getCurrentWindow().destroy(); else sair(); }}>Sair e perder essas respostas</button>}</div>}
      {semPosicao && <p role="alert" className="erro faixa">{semPosicao}</p>}
      {leitura.prontos && !emLista && <Pdf sha={caderno.sha} pagina={pagina} mudar={setPagina} esconder={!concluido} />}
      <aside className="lado">
        {!eventos || !leitura.prontos || (concluido && !lido) ? <div className="notas"><p>{aviso || leitura.erro ? "Seus dados estão guardados, mas não abriram agora." : "Abrindo…"}</p>{(aviso || leitura.erro) && <button onClick={() => { if (leitura.erro) sair(); else void reler(); }}>{leitura.erro ? "Voltar" : "Abrir de novo"}</button>}</div>
        : editando ? <FormMaterias c={c} atuais={faixas(eventos)} mudou={(s) => { sujo.current = s; if (!s) setAviso(""); }} cancelar={() => setEditando(false)} salvar={(f, id) => acompanhar(async () => {
            await assentar();
            const e = await fila.por(() => api.registrar(id, caderno.id, "materias", { faixas: f }), true); setEventos((l) => [...l!.filter((x) => x.id !== e.id), e]); setEditando(false);
          })} />
        : concluido ? <Notas caderno={caderno} refazer={setRevendo} ver={emLista ? (i) => { const t = textos!.get(i.questao); return t ? <div className="q"><Corpo t={t} sha={caderno.sha} ordem={i.questao} /><Opcoes opcoes={letrasDe(t, c)} escolha={i.marcada} mudar={() => {}} travada certa={i.gabarito} />{t.comentada && <Comentario caderno={caderno.id} questao={i.questao} />}<Resolucao h={t.h} gabarito={i.gabarito} /></div> : null; } : undefined} versao={versao} setVersao={setVersao} materias={() => setEditando(true)} c={c} eventos={eventos} irPara={(p, q) => { setPagina(p); setQuestao(q); }} relatar={(x, id) => acompanhar(async () => { const e = await fila.por(() => api.registrar(id, caderno.id, "relato", x), true); setEventos((l) => [...l!.filter((y) => y.id !== e.id), e]); })} novo={(i, id) => acompanhar(async () => { const e = await fila.por(() => api.registrar(id, caderno.id, "gabarito", { itens: i }), true); setEventos((l) => (l!.some((x) => x.id === e.id) ? l : [...l!, e])); })} />
        : mudandoModo ? <FormModo c={c} atual={modo} temChave={guardada} cancelar={() => setMudandoModo(false)} salvar={(m, k, ids) => acompanhar(async () => {
            await assentar();
            await fila.por(() => api.registrar(ids[0], caderno.id, "modo", m), true); if (k) await fila.por(() => api.registrar(ids[1], caderno.id, "chave", { itens: k }), true);
            await carregar(); setMudandoModo(false);
          })} />
        : corrigindo && guardada ? <Concluir feitas={feitas} total={c.quantidade} cancelar={() => setCorrigindo(false)} enviar={(ids) => acompanhar(async () => {
            await assentar(); await fila.por(() => api.concluir(caderno.id, ids[0], null, ids[1]), true); setFechado(true); setCorrigindo(false); await reler();
          })} />
        : corrigindo ? <Gabarito c={c} oculto botao="Concluir e corrigir" texto={`Você respondeu ${feitas} de ${c.quantidade}. Depois de concluir, as respostas não mudam mais.`} cancelar={() => setCorrigindo(false)} enviar={(itens, ids) => acompanhar(async () => {
            await assentar();
            await fila.por(() => api.concluir(caderno.id, ids[0], itens, ids[1]), true); setFechado(true); setCorrigindo(false); await reler();
          })} />
        : <div className="painel">
            <div className="resumo"><div><span><strong>{feitas} de {c.quantidade}</strong> respondidas</span><span>{nomeModo(modo.modo)}</span></div><span className="andamento" aria-hidden="true"><i style={{ width: `${(100 * feitas) / c.quantidade}%` }} /></span>
              {resta !== null && <div>{resta > 0 ? (resta === 1 ? "Falta 1 minuto" : `Faltam ${resta} minutos`) : "O tempo acabou. Você pode finalizar ou continuar."}</div>}</div>
            {modo.modo !== "simulado" && !guardada && <div className="aviso"><p>Para conferir durante a prova, falta o gabarito.</p><button onClick={() => setMudandoModo(true)}>Colar gabarito</button></div>}
            {semLer && !conferindo && <div className="aviso"><p>A conferência foi gravada, mas o resultado não abriu.</p><button onClick={() => conferir(semLer)}>Abrir resultado</button></div>}
            {emLista ? <ListaProva c={c} sha={caderno.sha} textos={textos!} modo={modo.modo} pronta={guardada} marcas={marcas} vistas={vistas} inicio={questao0} parada={conferindo || !!semLer} ativar={setQuestao} marcar={marcar} conferir={conferir} /> : <Folha c={c} modo={modo.modo} pronta={guardada} marcas={marcas} vistas={vistas} questao={questao} parada={conferindo || !!semLer} ativar={setQuestao} marcar={marcar} conferir={conferir} />}
            <div className="rodape"><button className={feitas === c.quantidade ? "principal" : ""} onClick={() => setCorrigindo(true)}>Finalizar prova</button>
              <details><summary>Opções da prova</summary><div className="acoes"><button onClick={() => setEditando(true)}>Matérias</button>{vistas.size === 0 && <button onClick={() => setMudandoModo(true)}>Mudar modalidade</button>}{!emLista && caderno.temPdf && <button disabled={!!lendo} onClick={() => void lerQuestoes()}>{lendo || "Mostrar as questões em lista"}</button>}{!!lendo && <button onClick={() => corte.current?.abort()}>Cancelar leitura</button>}</div></details></div>
          </div>}
      </aside>
    </main>
  );
}

function Concluir({ feitas, total, cancelar, enviar }: { feitas: number; total: number; cancelar: () => void; enviar: (ids: [string, string]) => Promise<void> }) {
  const [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false), ids = useRef<[string, string]>([crypto.randomUUID(), crypto.randomUUID()]);
  return (
    <form className="gabarito" onSubmit={async (e) => { e.preventDefault(); if (ocupado) return; setOcupado(true); setErro(""); try { await enviar(ids.current); } catch (x) { setErro(String(x)); setOcupado(false); } }}>
      <h2>Concluir a prova</h2><p>Você respondeu {feitas} de {total}. A nota usa o gabarito que já está guardado. Depois de concluir, as respostas não mudam mais.</p>
      {erro && <p role="alert" className="erro">{erro}</p>}
      <div className="acoes"><button type="button" onClick={cancelar} disabled={ocupado}>Cancelar</button><button className="principal" disabled={ocupado} autoFocus>Concluir e corrigir</button></div>
    </form>);
}

/** `oculto`: antes de concluir, as letras nao aparecem, porque ainda da para voltar e mudar respostas. */
function Gabarito({ c, oculto, botao, texto, cancelar, enviar }: { c: Config; oculto?: boolean; botao: string; texto: string; cancelar: () => void; enviar: (i: Item[], ids: [string, string]) => Promise<void> }) {
  const [colado, setColado] = useState(""), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false);
  const [chave, setChave] = useState<Item[] | null>(null), lido = useMemo(() => (oculto ? (chave ? { itens: chave } : { erro: "" }) : lerGabarito(colado, c)), [colado, chave]), ids = useMemo<[string, string]>(() => [crypto.randomUUID(), crypto.randomUUID()], [colado, chave]);
  return (
    <form className="gabarito" onSubmit={async (e) => { e.preventDefault(); if ("erro" in lido || ocupado) return; setOcupado(true); setErro(""); try { await enviar(lido.itens, ids); } catch (x) { setErro(String(x)); setOcupado(false); } }}>
      <h2>Gabarito</h2><p>{texto}</p>
      {oculto ? <><ChaveOculta c={c} itens={chave} mudar={setChave} rotulo={`Gabarito oficial. Exemplo: ${c.primeira}-${c.alternativas[0]} ${c.primeira + 1}-${c.alternativas[1]}. Use X para anulada.`} /><p className="suave">Se algo sair errado, você pode usar outro gabarito depois, sem perder as respostas.</p></> : <>
      <label htmlFor="g">Cole o gabarito oficial. Exemplo: {c.primeira}-{c.alternativas[0]} {c.primeira + 1}-{c.alternativas[1]}. Use X para anulada.</label>
      <textarea id="g" rows={6} readOnly={ocupado} value={colado} autoFocus spellCheck={false} onChange={(e) => setColado(e.target.value)} aria-describedby="g-msg" />
      <div id="g-msg" role="status">{"erro" in lido ? colado.trim() && <p className="erro">{lido.erro}</p> : <><p>Confira antes de continuar:</p><ol className="conferir">{lido.itens.map((i) => <li key={i.questao}><b>{i.questao}</b> {i.gabarito ?? "anulada"}</li>)}</ol></>}</div></>}
      {erro && <p role="alert" className="erro">{erro}</p>}
      <div className="acoes"><button type="button" onClick={cancelar} disabled={ocupado}>Cancelar</button><button className="principal" disabled={"erro" in lido || ocupado}>{botao}</button></div>
    </form>
  );
}

/** O cartao-resposta ja corrigido. Repete em desenho o que a contagem e a lista dizem em texto. */
const CartaoCorrigido = ({ itens }: { itens: Resultado["itens"] }) => <div className="corrigido" aria-hidden="true">{itens.map((i, k) => <span key={i.questao} className={i.situacao} style={{ "--k": Math.min(k, 40) } as React.CSSProperties}><b>{String(i.questao).padStart(2, "0")}</b><i>{i.marcada ?? "–"}</i>{i.situacao === "erro" && <em>{i.gabarito}</em>}</span>)}</div>;
const NOMES = { erro: "Errou", branco: "Em branco", anulada: "Anulada", acerto: "Acertou" } as const;
const QUAIS = [["rever", "Para rever"], ["erro", "Erradas"], ["branco", "Em branco"], ["duvida", "Acertos em dúvida"], ["anulada", "Anuladas"], ["todas", "Todas"]] as const;
function Notas({ caderno, refazer, ver, versao: escolhida, setVersao, c, eventos, irPara, novo, materias, relatar }: { caderno: Caderno; refazer: (l: ParaRever[]) => void; ver?: (i: Resultado["itens"][number]) => ReactNode; relatar: (r: Relato, id: string) => Promise<void>; versao: number; setVersao: (v: number) => void; materias: () => void; c: Config; eventos: Evento[]; irPara: (p: number, q: number) => void; novo: (i: Item[], id: string) => Promise<void> }) {
  const lista = useMemo(() => resultados(c, eventos), [eventos]), t = useMemo(() => tempos(eventos), [eventos]), rev = useMemo(() => repetidas(c, eventos), [eventos]), fx = useMemo(() => faixas(eventos), [eventos]);
  const versao = escolhida || lista.length, [trocar, setTrocar] = useState(false), [quais, setQuais] = useState<(typeof QUAIS)[number][0]>("rever"), [aberta, setAberta] = useState<number | null>(null);
  const r: Resultado = lista[versao - 1] ?? lista[lista.length - 1], total = [...t.values()].reduce((a, b) => a + b, 0);
  if (trocar) return <Gabarito c={c} botao="Corrigir de novo" texto="A nota anterior continua guardada." cancelar={() => setTrocar(false)} enviar={async (i, ids) => { await novo(i, ids[0]); setVersao(0); setTrocar(false); }} />;
  const ditos = relatos(eventos, r), duvida = (i: Resultado["itens"][number]) => i.situacao === "acerto" && (i.confianca === 1 || i.confianca === 2), chutes = r.itens.filter((i) => i.situacao === "acerto" && i.confianca === 1).length;
  const serve: Record<typeof quais, (i: Resultado["itens"][number]) => boolean> = { rever: (i) => i.situacao === "erro" || i.situacao === "branco", erro: (i) => i.situacao === "erro", branco: (i) => i.situacao === "branco", duvida, anulada: (i) => i.situacao === "anulada", todas: () => true };
  const itens = r.itens.filter(serve[quais]), novo0 = lista[lista.length - 1], refaz = novo0.itens.filter((i) => i.gabarito !== null && (quais === "duvida" ? duvida(i) : serve.rever(i)));
  return (
    <div className="notas">
      <h2>Resultado</h2>
      {lista.length > 1 && <label>Gabarito <select value={versao} onChange={(e) => setVersao(Number(e.target.value))}>{lista.map((x) => <option key={x.versao} value={x.versao}>{x.versao}º, de {new Date(x.criadoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</option>)}</select></label>}
      <div className={r.itens.length > 40 ? "placar longo" : "placar"}><p className="nota"><strong>{numero(r.nota)}</strong> de {numero(r.maximo)}{r.maximo > 0 && r.nota >= 0 && <span> · {Math.round((100 * r.nota) / r.maximo)}%</span>}</p>
        <CartaoCorrigido itens={r.itens} /></div>
      {caderno.config.descontoErro > 0 && <p className="ajuda">Cada erro desconta {numero(caderno.config.descontoErro)} {caderno.config.descontoErro === 1 ? "ponto" : "de ponto"}.</p>}
      <dl><div className="certo"><dt>Acertos</dt><dd>{r.contagem.acerto}</dd></div><div className="ruim"><dt>Erros</dt><dd>{r.contagem.erro}</dd></div><div><dt>Em branco</dt><dd>{r.contagem.branco}</dd></div><div><dt>Anuladas</dt><dd>{r.contagem.anulada}</dd></div><div><dt>Tempo</dt><dd>{duracao(total)}</dd></div></dl>
      {rev.total > 0 && <p className="suave">Na revisão, pelo gabarito mais novo: {rev.certas} {rev.certas === 1 ? "acerto" : "acertos"} em {rev.total} {rev.total === 1 ? "tentativa" : "tentativas"}. Não entra na nota.</p>}
      {chutes > 0 && <p className="suave">{chutes === 1 ? "1 acerto foi" : `${chutes} acertos foram`} no chute. Vale conferir a teoria.</p>}
      {r.maximo > 0 && <ComparaCorte percentual={(100 * r.nota) / r.maximo} />}
      <TabelaProva f={fx} r={r} />
      <div className="acoes esq">{refaz.length > 0 && <button className="principal" onClick={() => refazer(refaz.map((i) => ({ questao: i.questao, vence: "", pagina: i.pagina ?? 1, marcada: i.marcada, gabarito: i.gabarito!, caderno })))}>{quais === "duvida" ? "Refazer as que acertei em dúvida" : "Refazer erradas e em branco"} ({refaz.length})</button>}<button onClick={materias}>{fx.length ? "Mudar matérias" : "Dividir em matérias"}</button></div>
      <div className="estados" role="group" aria-label="Quais questões mostrar">{QUAIS.filter(([v]) => v === "rever" || v === "todas" || r.itens.some(serve[v])).map(([v, n]) => <button key={v} aria-pressed={quais === v} onClick={() => setQuais(v)}>{n}</button>)}</div>
      {itens.length === 0 ? <p>{quais === "rever" ? "Nenhum erro nem questão em branco." : "Nenhuma questão aqui."}</p> : <ul className="lista">{itens.map((i) => <li key={i.questao}><div className="item"><b>{i.questao}</b><span>{NOMES[i.situacao]}<small>{i.marcada ? `Você: ${i.marcada}` : "Sem resposta"}{i.gabarito && ` · Gabarito: ${i.gabarito}`}{t.has(i.questao) && ` · ${duracao(t.get(i.questao)!)}`}</small></span>{ver && <button aria-expanded={aberta === i.questao} onClick={() => setAberta(aberta === i.questao ? null : i.questao)}>{aberta === i.questao ? "Fechar" : "Ver questão"}</button>}{!ver && i.pagina && <button onClick={() => irPara(i.pagina!, i.questao)}>Página {i.pagina}</button>}</div>{ver && aberta === i.questao && ver(i)}{(i.situacao === "erro" || i.situacao === "branco") && <PorQue key={`${i.questao}${i.gabarito}`} i={i} atual={ditos.get(i.questao)} salvar={relatar} />}</li>)}</ul>}
      <button onClick={() => setTrocar(true)}>Usar outro gabarito</button>
    </div>
  );
}
