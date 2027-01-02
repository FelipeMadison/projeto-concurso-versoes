import { Icone } from "./Icone.tsx";
import { MarcaC } from "./Logo.tsx";
import { limitar } from "../nucleo/tela.ts";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { api } from "../apoio/api.ts";
import { documento, motivo } from "../apoio/ler.ts";
import { useMaterial } from "../apoio/material.ts";
import { CONFIANCA } from "../nucleo/diagnostico.ts";
import { temIlegivel } from "../apoio/limparTexto.ts";
import { temResolucao, type Resolvida, type Resolvidas } from "../nucleo/resolucao.ts";
import type { Area, Config, Texto } from "../nucleo/tipos.ts";

/** Pedaco da prova original, desenhado do PDF so quando chega perto da tela. */
function Recorte({ sha, area, nome }: { sha: string; area: Area; nome: string }) {
  const caixa = useRef<HTMLDivElement>(null), tela = useRef<HTMLCanvasElement>(null), [erro, setErro] = useState(""), [perto, setPerto] = useState(false), [p, x, y, w, h] = area;
  useEffect(() => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setPerto(true); o.disconnect(); } }, { rootMargin: "400px" }); o.observe(caixa.current!); return () => o.disconnect(); }, []);
  useEffect(() => {
    if (!perto) return; let vivo = true, desenho: { cancel: () => void; promise: Promise<unknown> } | undefined;
    (async () => {
      try {
        const pg = await (await documento(sha)).getPage(p); if (!vivo || !tela.current) return;
        const css = Math.min(caixa.current!.clientWidth, w * 1.9), e = limitar((css / w) * Math.max(1.5, Math.min(devicePixelRatio, 2)), w, h), c = tela.current; c.width = Math.ceil(w * e); c.height = Math.ceil(h * e); c.style.width = `${css}px`;
        const t = pg.render({ canvas: c, viewport: pg.getViewport({ scale: e, offsetX: -x * e, offsetY: -y * e }) }); desenho = t; await t.promise; if (vivo) c.dataset.pronto = "sim";
      } catch (e) { if (vivo && (e as Error)?.name !== "RenderingCancelledException") setErro(motivo(e)); }
    })();
    return () => { vivo = false; desenho?.cancel(); };
  }, [perto, sha]);
  return <div ref={caixa} className="recorte">{erro ? <p className="erro menor">{erro}</p> : <canvas ref={tela} role="img" aria-label={nome} style={{ aspectRatio: `${w} / ${h}` }} />}</div>;
}

export const esquecerFiguras = () => { for (const u of figuras.values()) URL.revokeObjectURL(u); figuras.clear(); };
const figuras = new Map<number, string>(); // enderecos das figuras ja lidas; as mais antigas saem
/** Figura do acervo. Clicar amplia. */
function Figura({ id, nome }: { id: number; nome: string }) {
  const caixa = useRef<HTMLButtonElement>(null), grande = useRef<HTMLDialogElement>(null), [url, setUrl] = useState(figuras.get(id) ?? ""), [erro, setErro] = useState(""), [vez, setVez] = useState(0), falhas = useRef(0);
  useEffect(() => {
    if (url) return; let vivo = true; setErro("");
    const o = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; o.disconnect(); api.imagem(id).then((b) => { const u = figuras.get(id) ?? URL.createObjectURL(new Blob([b], { type: "image/webp" })); figuras.set(id, u); if (figuras.size > 200) { const [k, v] = figuras.entries().next().value!; figuras.delete(k); URL.revokeObjectURL(v); } if (vivo) setUrl(u); }, (x) => { if (vivo) setErro(String(x)); }); }, { rootMargin: "600px" });
    o.observe(caixa.current!); return () => { vivo = false; o.disconnect(); };
  }, [id, vez]);
  if (erro) return <p className="erro menor">{erro} <button type="button" onClick={() => { falhas.current = 0; setErro(""); setVez(vez + 1); }}>Tentar de novo</button></p>;
  return <><button type="button" ref={caixa} className="figura" aria-label="Ampliar a imagem da questão" onClick={() => grande.current?.showModal()}>{url ? <img src={url} alt={nome} onError={() => { figuras.delete(id); setUrl(""); if (++falhas.current > 2) setErro("A imagem não abriu."); else setVez(vez + 1); }} /> : <span className="suave">Abrindo a imagem…</span>}</button>
    <dialog ref={grande} className="ampliada" aria-label="Imagem ampliada" onClick={(e) => { if (e.target === e.currentTarget) grande.current?.close(); }}><button type="button" autoFocus onClick={() => grande.current?.close()}>Fechar</button>{url && <img src={url} alt={nome} />}</dialog></>;
}

/** Clicar em um dado da questao filtra a lista por ele. */
export type Filtra = (campo: "materia" | "assunto" | "ano" | "banca" | "orgao" | "prova", valor: string) => void;
const Dado = ({ campo, valor, filtrar }: { campo: Parameters<Filtra>[0]; valor: string; filtrar?: Filtra }) => (filtrar ? <button type="button" className="dado" title="Mostrar só estas questões" onClick={() => filtrar(campo, valor)}>{valor}</button> : <>{valor}</>);
const Ficha = ({ t, filtrar }: { t: Texto; filtrar?: Filtra }) => { const l = ([["Ano", "ano", t.ano], ["Banca", "banca", t.banca], ["Órgão", "orgao", t.orgao], ["Prova", "prova", t.prova]] as const).filter(([, , v]) => v); return l.length ? <p className="ficha">{l.map(([n, c, v]) => <span key={n}><b>{n}:</b> <Dado campo={c} valor={String(v)} filtrar={filtrar} /></span>)}</p> : null; };

/** Cabecalho e enunciado, iguais em todas as telas. */
export function Corpo({ t, sha, ordem, titulo, apoioVisto, extra, filtrar, enunciado }: { enunciado?: ReactNode; t: Texto; sha: string; ordem: number; titulo?: string; apoioVisto?: boolean; extra?: ReactNode; filtrar?: Filtra }) {
  const [original, setOriginal] = useState(false), [apoio, setApoio] = useState(!apoioVisto), fotos = t.imagens ?? [], mostrar = original || (t.figura && !fotos.length), dizer = `Questão ${t.questao} como está na prova`;
  // sem texto de alternativas, as letras sozinhas so fazem sentido com a imagem
  const semAlternativas = !t.ce && !t.alternativas.length && <p className="suave">Alternativas disponíveis na imagem original da prova.</p>;
  return (
    <>
      <header className="q-cima"><h2 className="q-num" data-casas={String(ordem).length} aria-label={`Questão ${ordem}`}>{ordem}</h2>{t.codigo && <span className="q-cod">{t.codigo}</span>}<span className="q-tema">{t.materia ? <Dado campo="materia" valor={t.materia} filtrar={filtrar} /> : !t.prova && titulo}{t.materia && t.assunto && <><i aria-hidden="true"> &gt; </i><Dado campo="assunto" valor={t.assunto} filtrar={filtrar} /></>}</span>{!t.figura && t.areas.length > 0 && <button type="button" className="discreto menor ver-original" aria-expanded={original} onClick={() => setOriginal(!original)}>{original ? "Fechar original" : "Ver original"}</button>}{extra}</header>
      <Ficha t={t} filtrar={filtrar} />
      {fotos.length > 0 && <figure className="original">{fotos.map((i) => <Figura key={i} id={i} nome={t.enunciado || dizer} />)}</figure>}
      {fotos.length > 0 ? <details className="menor"><summary>Ver em texto</summary>{temIlegivel([t.apoio, t.enunciado, ...t.alternativas]) ? <p className="aviso-texto" role="note">Este texto contém símbolos que não puderam ser lidos do PDF — use a imagem original acima.</p> : t.soImagem && <p className="suave">O texto pode ter falhas. Na dúvida, vale a imagem.</p>}{t.apoio && <p className="enunciado">{t.apoio}</p>}<p className="enunciado">{t.enunciado}</p>{semAlternativas}</details> : <>
      {t.apoio && <details className="apoio" open={apoio} onToggle={(e) => setApoio(e.currentTarget.open)}><summary>Texto de apoio</summary><p>{t.apoio}</p></details>}
      {t.enunciado && (enunciado ?? <p className="enunciado">{t.enunciado}</p>)}</>}
      {!mostrar && t.figuras.map((a, i) => <Recorte key={i} sha={sha} area={a} nome={`Figura da questão ${t.questao}`} />)}
      {mostrar && t.areas.length > 0 && <figure className="original"><figcaption>Como está na prova</figcaption>{t.areas.map((a, i) => <Recorte key={i} sha={sha} area={a} nome={dizer} />)}</figure>}
      {!fotos.length && mostrar && t.areas.length > 0 && semAlternativas}
    </>
  );
}

/** Explicacao da banca. So existe depois de conferir, porque entrega a resposta. */
export function Comentario({ caderno, questao }: { caderno: string; questao: number }) {
  const [texto, setTexto] = useState<string | null>(null), [erro, setErro] = useState("");
  return <details className="menor" onToggle={(e) => { if (e.currentTarget.open && texto === null) api.comentario(caderno, questao).then((t) => { setTexto(t ?? "A banca não deixou comentário."); setErro(""); }, (x) => setErro(String(x))); }}><summary>Comentário da banca</summary>{erro ? <p className="erro">{erro}</p> : <p className="enunciado">{texto ?? "Abrindo…"}</p>}</details>;
}

/** Resolucao escrita pelo projeto. Como o comentario, so depois de conferir; e so vale para o gabarito com que foi escrita. */
export function Resolucao({ h, gabarito }: { h?: string | null; gabarito: string | null }) {
  const [aberta, setAberta] = useState(false), { dado: lista } = useMaterial<Resolvidas>("resolucoes"), { dado: r, erro, tentar } = useMaterial<Resolvida>(aberta && h ? `resolucao:${h}` : null);
  if (gabarito === null || !temResolucao(lista, h)) return null;
  return (
    <details className="resolucao menor" onToggle={(e) => { if (e.currentTarget.open) setAberta(true); }}><summary>Resolução comentada</summary>
      {erro || r === null ? <p className="erro" role="alert">{erro || "A resolução não abriu."} <button type="button" onClick={tentar}>Tentar de novo</button></p>
        : !r ? <p className="suave">Abrindo…</p>
        : r.gabarito !== gabarito ? <p className="suave">O gabarito desta questão mudou, então a resolução não aparece.</p>
        : <div><h3>O que a questão cobra</h3><p>{r.cobra}</p><h3>Caminho</h3><ol>{r.caminho.map((x, i) => <li key={i}>{x}</li>)}</ol>
          <h3>Alternativas</h3><ul>{r.alternativas.map((a) => <li key={a.letra} className={a.certa ? "certa" : undefined}><b>{a.letra}</b><p>{a.certa && <strong>Resposta certa. </strong>}{a.porque}</p></li>)}</ul>
          <h3>Para guardar</h3><p>{r.guarde}</p>{r.base.length > 0 && <p className="suave">Base: {r.base.map((x) => x.trim().replace(/\.$/, "")).join("; ")}.</p>}</div>}
    </details>
  );
}

/** Letras e textos das alternativas. Sem texto lido, sobram so as letras. */
export const letrasDe = (t: Texto | undefined, c: Config): [string, string][] => (t?.ce || c.alternativas === "CE" ? [["C", "Certo"], ["E", "Errado"]] : t && t.alternativas.length >= 2 ? t.alternativas.map((a, i) => ["ABCDE"[i], a]) : [...c.alternativas].map((l) => [l, ""]));

export function Opcoes({ opcoes, escolha, mudar, travada, certa, naoSei, riscadas, riscar }: { riscadas?: Set<string>; riscar?: (l: string) => void; opcoes: [string, string][]; escolha: string | null | undefined; mudar: (l: string | null) => void; travada: boolean; certa?: string | null; naoSei?: boolean }) {
  const nome = useId();
  return (
    <fieldset className="alternativas" disabled={travada}><legend className="oculto">Alternativas</legend>
      {opcoes.map(([l, x]) => <label key={l} className={certa ? (l === certa ? "certa" : l === escolha ? "errada" : "") : riscadas?.has(l) ? "riscada" : ""}><input type="radio" name={nome} value={l} checked={escolha === l} onChange={() => mudar(l)} /><span className="letra"><i>{l}</i><MarcaC /></span><span className="texto">{x || <span className="suave">Alternativa {l}</span>}{certa === l && <small> Resposta certa</small>}{certa && certa !== l && escolha === l && <small> Sua resposta</small>}</span>{riscar && !travada && <button type="button" className="riscar" aria-pressed={!!riscadas?.has(l)} aria-label={`Riscar a alternativa ${l}`} title="Riscar" onClick={(e) => { e.preventDefault(); riscar(l); }}><Icone nome="fechar" tamanho={16} /></button>}</label>)}
      {naoSei && <label><input type="radio" name={nome} checked={escolha === null} onChange={() => mudar(null)} /><span className="letra"><i>?</i><MarcaC /></span><span className="texto">Não sei</span></label>}
    </fieldset>
  );
}

/** Pergunta curta e opcional; some quando a questao e conferida. */
export const Certeza = ({ valor, mudar }: { valor: number | null; mudar: (n: number | null) => void }) => <div className="certeza-linha" role="group" aria-label="Qual é a sua certeza? Opcional">{CONFIANCA.map(([n, t]) => <button type="button" key={n} aria-pressed={valor === n} onClick={() => mudar(valor === n ? null : n)}>{t}</button>)}</div>;
