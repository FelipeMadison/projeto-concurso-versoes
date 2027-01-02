import { type ReactNode, useEffect, useRef, useState } from "react";
import { type Ficha, type Topico, useMaterial } from "../apoio/material.ts";
import { paragrafos, pedacos } from "../nucleo/leitura.ts";
import { Falhou, nq, Volta } from "./Estudar.tsx";
import "../estilos/leitura.css";

type Modo = "pagina" | "passo";
const CHAVE = "leitura-modo", lerModo = (): Modo => { try { return localStorage.getItem(CHAVE) === "passo" ? "passo" : "pagina"; } catch { return "pagina"; } };
export const AVISO_IA = "Resumos escritos com ajuda de inteligência artificial. Servem para revisar, não substituem a lei nem o edital. Se algo parecer diferente da norma, vale a norma.";

/** Texto da ficha com os destaques. */
const Rico = ({ t, termo }: { t: string; termo?: boolean }) => <>{pedacos(t, termo).map((p, i) => p.c === "termo" ? <strong key={i}>{p.t}</strong> : p.c ? <span className="cit" key={i}>{p.t}</span> : p.t)}</>;
const Cabeca = ({ t, children }: { t: string; children?: ReactNode }) => <div className="cab-parte"><h2>{t}</h2>{children}</div>;
/** O que acabou de aparecer no lugar de um botao recebe o foco, para o teclado nao voltar ao comeco da pagina. */
const focar = (e: HTMLElement | null) => { e?.focus({ preventScroll: true }); e?.scrollIntoView({ block: "nearest" }); };
/** O "C" da marca: aberto enquanto a parte nao foi lida, desenhado depois. */
const MarcaParte = () => <svg viewBox="0 0 44 44" aria-hidden="true" focusable="false"><circle cx="22" cy="22" r="18" /><path className="arco" pathLength="1" d="M34.7 9.3A18 18 0 1 0 34.7 34.7" /><path className="ponta" d="M40 16L46 22L40 28L34 22Z" /></svg>;

/** Quadro comparativo. Dá para esconder as respostas e tentar lembrar uma a uma. */
function Comparar({ q }: { q: NonNullable<Topico["quadro"]> }) {
  const [vistos, setVistos] = useState<Set<string> | null>(null), ultimo = useRef(""), total = q.linhas.reduce((n, l) => n + Math.max(0, l.length - 1), 0), esconde = !!vistos && vistos.size < total;
  return <><Cabeca t={q.titulo}><button aria-pressed={esconde} onClick={() => { ultimo.current = ""; setVistos(esconde ? null : new Set()); }}>{esconde ? "Mostrar tudo" : "Esconder e tentar lembrar"}</button></Cabeca>
    <div className="comparar" role="region" aria-label={q.titulo} tabIndex={0}><table><thead><tr>{q.colunas.map((c, j) => <th key={j} scope="col">{c}</th>)}</tr></thead><tbody>{q.linhas.map((l, i) => <tr key={i}>{l.map((c, j) => {
      const k = `${i}-${j}`, tapada = j > 0 && esconde && !vistos.has(k);
      return <td key={j} data-c={q.colunas[j]}>{tapada ? <button className="tampa" aria-label={`Mostrar ${q.colunas[j]} de ${l[0]}`} onClick={() => { ultimo.current = k; setVistos(new Set(vistos).add(k)); }}><span aria-hidden="true">{c}</span></button> : ultimo.current === k ? <span className="chegou" tabIndex={-1} ref={focar}><Rico t={c} /></span> : <Rico t={c} />}</td>; })}</tr>)}</tbody></table></div></>;
}
/** Exemplo resolvido: um passo de cada vez, ou todos de uma vez. */
function Resolvido({ r }: { r: NonNullable<Topico["resolvido"]> }) {
  const passos = r.passos ?? [], n = passos.length, [k, setK] = useState(0), fim = k > n;
  return <><Cabeca t="Exemplo resolvido" /><p className="problema"><Rico t={r.problema} /></p>
    <ol className="um-a-um" aria-live="polite">{passos.slice(0, k).map((p, i) => <li className="chegou" key={i}><b aria-hidden="true">{i + 1}</b><span><Rico t={p} /></span></li>)}
      {fim && <li className="chegou fim" tabIndex={-1} ref={focar}><b aria-hidden="true">✓</b><div><p><span className="oculto">Resultado: </span><strong><Rico t={r.resultado} /></strong></p>{r.confira && <p><strong>Confira:</strong> <Rico t={r.confira} /></p>}</div></li>}</ol>
    {!fim && <div className="acoes esquerda"><button className="principal" onClick={() => setK(k + 1)}>{k === 0 ? "Começar a resolver" : k < n ? `Próximo passo (${k} de ${n})` : "Ver o resultado"}</button><button className="discreto" onClick={() => setK(n + 1)}>Mostrar tudo</button></div>}</>;
}
function Erro({ e }: { e: NonNullable<Topico["erros"]>[number] }) {
  const [visto, setVisto] = useState(false);
  return <li className={visto ? "vista" : undefined}><span className="rotulo">{visto ? "Errado" : "O que está errado aqui?"}</span><p className="frase"><Rico t={e.errado} /></p>
    {visto ? <div className="chegou" tabIndex={-1} ref={focar}><span className="rotulo">Certo</span><p className="correta"><Rico t={e.certo} /></p><p className="suave"><Rico t={e.porque} /></p></div> : <button onClick={() => setVisto(true)}>Ver o certo</button>}</li>;
}
function Teste({ x }: { x: NonNullable<Topico["exemplo"]> }) {
  const [visto, setVisto] = useState(false);
  return <><Cabeca t="Teste rápido" /><p className="pergunta"><Rico t={x.pergunta} /></p>{visto ? <p className="resposta chegou" tabIndex={-1} ref={focar}><Rico t={x.resposta} /></p> : <button className="principal" onClick={() => setVisto(true)}>Ver resposta</button>}</>;
}

type Props = { materia: string; topico: string; feito: boolean; marcar: (sim: boolean) => Promise<void>; resolver: (busca: string) => void; cartoes: () => void; abrir: (topico: string) => void; voltar: () => void; para: string };
export function VerAssunto(p: Props) {
  const { dado: f, erro, tentar } = useMaterial<Ficha>(`ficha:${p.materia}`), i = f?.topicos.findIndex((t) => t.nome === p.topico) ?? -1;
  if (!f || i < 0) return <><Volta titulo={p.topico} voltar={p.voltar} para={p.para} />{f === undefined ? <p>Abrindo…</p> : <Falhou texto={erro || "Não encontrei este assunto. Pode ter sido uma falha de leitura."} tentar={tentar} />}</>;
  return <Leitura {...p} t={f.topicos[i]} proximo={f.topicos[i + 1]?.nome} />;
}

function Leitura({ t, proximo, feito, marcar, resolver, cartoes, abrir, voltar, para }: Props & { t: Topico; proximo?: string }) {
  const [modo, setModo] = useState(lerModo), [passo, setPasso] = useState(0), [rolado, setRolado] = useState({ aqui: 0, ate: 0 }), [falha, setFalha] = useState(""), raiz = useRef<HTMLDivElement>(null), levar = useRef(false);
  const partes: [string, ReactNode][] = [["A ideia", <div className="abre">{paragrafos(t.resumo).map((x, i) => <p key={i}><Rico t={x} /></p>)}</div>]];
  partes.push(["O que saber", <><Cabeca t="O que saber" /><ol className="saber">{t.pontos.map((x) => <li key={x}><span><Rico t={x} termo /></span></li>)}</ol></>]);
  if (t.quadro && t.quadro.linhas?.length > 0) partes.push(["Comparar", <Comparar q={t.quadro} />]);
  if (t.resolvido) partes.push(["Exemplo", <Resolvido r={t.resolvido} />]);
  if (t.erros && t.erros.length > 0) partes.push(["Erros comuns", <><Cabeca t="Erros comuns" /><ul className="lista-erros">{t.erros.map((e, i) => <Erro key={i} e={e} />)}</ul></>]);
  if (t.pegadinhas.length > 0) partes.push(["Pegadinhas", <><Cabeca t="Pegadinhas" /><ul className="cuidado">{t.pegadinhas.map((x) => <li key={x}><span><Rico t={x} /></span></li>)}</ul></>]);
  if (t.exemplo) partes.push(["Teste rápido", <Teste x={t.exemplo} />]);
  partes.push([t.lembrar ? "Para lembrar" : "Praticar", <>
    {t.lembrar && <div className="fecho"><h2>Para lembrar</h2><p>{t.lembrar}</p></div>}
    {t.base.length > 0 && <p className="suave menor">Base: {t.base.join("; ")}.</p>}
    <div className="acoes esquerda">{t.questoes > 0 && <button className="principal" onClick={() => resolver(t.busca)}>Resolver questões do assunto</button>}{t.cartoes && t.cartoes.length > 0 && <button onClick={cartoes}>Cartões deste assunto</button>}<label className="linha"><input type="checkbox" checked={feito} onChange={(e) => { setFalha(""); marcar(e.target.checked).catch((x) => setFalha(String(x))); }} /> Já estudei</label></div>
    {falha && <p role="alert" className="erro">{falha}</p>}
    {proximo && <button className="proximo" onClick={() => abrir(proximo)}><span><small>Próximo assunto</small>{proximo}</span><span aria-hidden="true">→</span></button>}
    <p className="suave menor">{AVISO_IA}</p></>]);
  const n = partes.length, secoes = () => [...(raiz.current?.querySelectorAll<HTMLElement>(".parte") ?? [])], emPasso = modo === "passo";
  useEffect(() => {
    if (emPasso) return;
    const medir = () => {
      const s = secoes(); let a = s.findLastIndex((x) => x.getBoundingClientRect().top < innerHeight * .4);
      if (scrollY > 0 && innerHeight + scrollY > document.documentElement.scrollHeight - 6) a = s.length - 1;
      a = Math.max(0, a); setRolado((r) => r.aqui === a && r.ate >= a ? r : { aqui: a, ate: Math.max(r.ate, a) });
    };
    medir(); addEventListener("scroll", medir, { passive: true }); addEventListener("resize", medir); return () => { removeEventListener("scroll", medir); removeEventListener("resize", medir); };
  }, [emPasso]);
  // em janela estreita o indice e uma fila: a parte atual fica a vista
  useEffect(() => { const b = raiz.current?.querySelector<HTMLElement>(".trilho [aria-current]"), f = b?.parentElement; if (b && f && f.scrollWidth > f.clientWidth) f.scrollTo({ left: b.offsetLeft - f.offsetLeft - 24 }); }, [rolado.aqui, modo]);
  // depois de mudar de parte ou de forma: mostra o comeco dela e leva o foco junto
  useEffect(() => { if (!levar.current) return; levar.current = false; const s = secoes()[passo]; if (!s) return;
    if (!emPasso) s.scrollIntoView({ block: "start" }); else if (raiz.current && raiz.current.getBoundingClientRect().top < 0) raiz.current.scrollIntoView({ block: "start" });
    s.focus({ preventScroll: true }); }, [passo, modo]);
  const ir = (k: number) => { if (k < 0 || k >= n || k === passo) return; levar.current = true; setPasso(k); };
  const trocar = (m: Modo) => { if (m === modo) return; try { localStorage.setItem(CHAVE, m); } catch { /* sem espaco: vale so agora */ } if (m === "passo") setPasso(rolado.aqui); else { levar.current = passo > 0; setRolado({ aqui: passo, ate: Math.max(rolado.ate, passo) }); } setModo(m); };
  const rolar = (k: number) => { const s = secoes()[k]; s?.scrollIntoView({ block: "start" }); s?.focus({ preventScroll: true }); };
  useEffect(() => { if (!emPasso) return; const f = (e: KeyboardEvent) => { if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || (e.target as HTMLElement).closest?.("input, textarea, select, .comparar, dialog")) return; if (e.key === "ArrowRight") ir(passo + 1); if (e.key === "ArrowLeft") ir(passo - 1); }; addEventListener("keydown", f); return () => removeEventListener("keydown", f); });
  return <>
    <Volta titulo={t.nome} voltar={voltar} para={para}>{t.questoes > 0 && <button className="principal" onClick={() => resolver(t.busca)}>Resolver {nq(t.questoes)}</button>}</Volta>
    <div className="formas" role="group" aria-label="Forma de ler">{([["pagina", "Página contínua"], ["passo", "Passo a passo"]] as const).map(([m, r]) => <button key={m} aria-pressed={modo === m} onClick={() => trocar(m)}>{r}</button>)}</div>
    <div className="leitura" data-modo={modo} ref={raiz}>
      {emPasso ? <nav className="passos-barra" aria-label="Partes do assunto">{partes.map(([r], k) => <button key={r} className={k < passo ? "feito" : undefined} aria-current={k === passo ? "step" : undefined} aria-label={`${k + 1} de ${n}: ${r}`} title={r} onClick={() => ir(k)} />)}</nav>
        : <nav className="trilho" aria-label="Partes do assunto">{partes.map(([r], k) => <button key={r} className={k < rolado.ate || rolado.ate === n - 1 ? "ja-lida" : undefined} aria-current={k === rolado.aqui ? "true" : undefined} onClick={() => rolar(k)}><MarcaParte /><span>{r}</span></button>)}</nav>}
      <div className="partes">{partes.map(([r, corpo], k) => <section className={k === n - 1 ? "parte ultima" : "parte"} key={r} aria-label={r} tabIndex={-1} hidden={emPasso && k !== passo}>{corpo}</section>)}
        {emPasso && <div className="andar"><button disabled={passo === 0} onClick={() => ir(passo - 1)}>Voltar</button>{passo < n - 1 && <button className="principal" onClick={() => ir(passo + 1)}>Continuar: {partes[passo + 1][0]}</button>}</div>}
      </div>
    </div></>;
}
