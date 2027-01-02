import { lerGuardado, useGuardado } from "../apoio/guarda.ts";
import { chaveArtigo, chavesArtigos, citacao, comNota, notaDe, CORES, lerNotas, partes, SUMULA, type NotaArtigo } from "../nucleo/lei.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../apoio/api.ts";
import { Cartoes, SessaoCartoes } from "./Cartoes.tsx";
import { type Ficha, type Indice, type Lei, type Livro, type MateriaDe, type ResumoLei, useMaterial, versaoDe } from "../apoio/material.ts";
import { acharArtigos, estudados } from "../nucleo/escrita.ts";
import { igual } from "../nucleo/materias.ts";
import type { Geral } from "../nucleo/tipos.ts";
import { AVISO_IA, VerAssunto } from "./Assunto.tsx";
import { exportarLei } from "../apoio/celular.ts";
import { baixar } from "../apoio/anki.ts";
import "../estilos/estudar.css";

export const nq = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "questão" : "questões"}`;
export type Lugar = { t: "inicio" } | { t: "ficha"; materia: string } | { t: "assunto"; materia: string; topico: string } | { t: "lei"; sigla: string; artigo?: number; busca?: string } | { t: "cartoes"; materia?: string; topico?: string };
type Props = { gerais: Geral[]; gravarGeral: (tipo: Geral["tipo"], corpo: unknown) => Promise<void>; resolver: (materia: string, busca?: string) => void; inicio?: string | { lei: string; artigo: string } };

/** Escolha de uma entre poucas vistas da mesma area. */
export function Vistas<T extends string>({ nome, itens, valor, mudar }: { nome: string; itens: [T, string][]; valor: T; mudar: (v: T) => void }) {
  return <div className="vistas" role="group" aria-label={nome}>{itens.map(([k, t]) => <button key={k} aria-pressed={valor === k} onClick={() => mudar(k)}>{t}</button>)}</div>;
}
/** Endereco de fora. O aplicativo nao abre a internet: so mostra e copia. */
export function Fonte({ t, url }: { t: string; url: string }) {
  const [feito, setFeito] = useState("");
  return <div className="fonte suave menor"><span>{t}: {url}</span>{url.startsWith("http") && <button className="discreto" onClick={() => { navigator.clipboard.writeText(url).then(() => setFeito("Copiado"), () => setFeito("Não copiou. Selecione o endereço.")); }}>{feito || "Copiar endereço"}</button>}</div>;
}
/** Leitura que nao veio: diz o que houve e deixa tentar de novo. */
export function Falhou({ texto, tentar }: { texto: string; tentar: () => void }) {
  return <div className="falhou"><p role="alert" className="erro">{texto}</p><button onClick={tentar}>Tentar de novo</button></div>;
}
/** Titulo da tela aberta por cima da lista. Recebe o foco para quem usa teclado ou leitor de tela. */
export function Volta({ titulo, voltar, para, children }: { titulo: string; voltar: () => void; para: string; children?: React.ReactNode }) {
  const h = useRef<HTMLHeadingElement>(null); useEffect(() => { scrollTo(0, 0); h.current?.focus({ preventScroll: true }); }, [titulo]);
  return <><button className="discreto volta" onClick={voltar}>‹ {para}</button><div className="titulo"><h1 ref={h} tabIndex={-1}>{titulo}</h1>{children}</div></>;
}

export function Estudar({ gerais, gravarGeral, resolver, inicio }: Props) {
  const { dado: ind, erro, tentar } = useMaterial<Indice>("indice"), [onde, setOnde] = useState<Lugar[]>(inicio ? [{ t: "inicio" }, typeof inicio === "string" ? { t: "ficha", materia: inicio } : { t: "lei", sigla: inicio.lei, busca: inicio.artigo }] : [{ t: "inicio" }]), [vista, setVista] = useState<"materias" | "cartoes" | "leis" | "livros">("materias"), [busca, setBusca] = useState(""), ja = useMemo(() => estudados(gerais), [gerais]), visto = useRef(""); // visto: ao voltar de um assunto, a lista para nele
  if (erro) return <Falhou texto={erro} tentar={tentar} />; if (ind === undefined) return <p>Abrindo…</p>; if (!ind) return <><h1>Materiais</h1><Falhou texto="O material de estudo vem com as questões do aplicativo, e elas não abriram." tentar={tentar} /></>;
  const aqui = onde.at(-1)!, ir = (l: Lugar) => { visto.current = l.t === "assunto" ? l.topico : ""; setOnde([...onde, l]); }, voltar = () => setOnde(onde.slice(0, -1)), antes = onde.at(-2), para = !antes || antes.t === "inicio" ? "Materiais" : antes.t === "ficha" ? antes.materia : antes.t === "assunto" ? antes.topico : antes.t === "cartoes" ? "Cartões" : "Lei";
  const marcar = (materia: string, topico: string) => (sim: boolean) => gravarGeral("topico", { materia, topico, sim });
  if (aqui.t === "ficha" && ind.materias.some((x) => x.nome === aqui.materia)) return <VerFicha key={aqui.materia} m={ind.materias.find((x) => x.nome === aqui.materia)!} visto={visto.current} leis={ind.leis} feitos={ja.get(aqui.materia) ?? new Set()} resolver={resolver} voltar={voltar} para={para} lei={(sigla) => ir({ t: "lei", sigla })} cartoes={() => ir({ t: "cartoes", materia: aqui.materia })} abrir={(topico) => ir({ t: "assunto", materia: aqui.materia, topico })} />;
  if (aqui.t === "assunto") return <VerAssunto key={`${aqui.materia}|${aqui.topico}`} materia={aqui.materia} topico={aqui.topico} feito={!!ja.get(aqui.materia)?.has(aqui.topico)} marcar={marcar(aqui.materia, aqui.topico)} resolver={(b) => resolver(aqui.materia, b)} cartoes={() => ir({ t: "cartoes", materia: aqui.materia, topico: aqui.topico })} abrir={(topico) => { visto.current = topico; setOnde([...onde.slice(0, -1), { ...aqui, topico }]); }} voltar={voltar} para={para} />;
  if (aqui.t === "cartoes") return <SessaoCartoes key={`${aqui.materia}|${aqui.topico}`} materia={aqui.materia} topico={aqui.topico} gerais={gerais} gravarGeral={gravarGeral} voltar={voltar} para={para} />;
  if (aqui.t === "lei") return <VerLei resolver={resolver} key={aqui.sigla} sigla={aqui.sigla} artigo={aqui.artigo} inicial={aqui.busca} voltar={voltar} para={para} />;
  return (
    <>
      <div className="titulo"><div><h1>Materiais</h1><p>Resumo, dicas e pegadinhas de cada matéria, as leis mais cobradas com o texto completo e livros gratuitos para ir além.</p></div></div>
      <Vistas nome="Tipo de material" itens={[["materias", "Matérias"], ["cartoes", "Cartões"], ["leis", "Leis"], ["livros", "Livros e cursos"]]} valor={vista} mudar={(v) => { setVista(v); setBusca(""); }} />
      <div className="busca so"><input type="search" value={busca} aria-label={{ materias: "Procurar matéria ou assunto", leis: "Procurar nas leis", livros: "Procurar livro ou curso", cartoes: "Procurar matéria" }[vista]} placeholder={{ materias: "Procurar matéria ou assunto", leis: "Procurar por lei ou por palavras do artigo", livros: "Procurar por título, matéria ou órgão", cartoes: "Procurar matéria" }[vista]} onChange={(e) => setBusca(e.target.value)} /></div>
      {vista === "materias" ? <Materias l={ind.materias} busca={busca} ja={ja} abrir={ir} /> : vista === "cartoes" ? <Cartoes materias={ind.materias} busca={busca} gerais={gerais} abrir={ir} /> : vista === "leis" ? <Leis l={ind.leis} busca={busca} abrir={ir} /> : <Livros busca={busca} />}
    </>);
}

function Materias({ l, busca, ja, abrir }: { l: MateriaDe[]; busca: string; ja: Map<string, Set<string>>; abrir: (x: Lugar) => void }) {
  const w = igual(busca).split(" ").filter(Boolean), bate = (t: string) => { const x = igual(t); return w.every((y) => x.includes(y)); }, areas = [...new Set(l.map((m) => m.area))];
  const topicos = w.length ? l.flatMap((m) => m.topicos.filter((t) => bate(t)).map((t) => [m.nome, t] as const)).slice(0, 40) : [];
  const achou = areas.map((a) => [a, l.filter((m) => m.area === a && (!w.length || bate(m.nome)))] as const).filter(([, x]) => x.length);
  return <>
    {topicos.length > 0 && <section className="secao"><h2>Assuntos</h2><ul className="cadernos catalogo">{topicos.map(([m, t]) => <li key={m + t}><button onClick={() => abrir({ t: "assunto", materia: m, topico: t })}><strong>{t}<small>{m}</small></strong></button></li>)}</ul></section>}
    {achou.map(([a, x]) => <section className="secao" key={a}><h2>{a}</h2><ul className="cadernos catalogo em-colunas">{x.map((m) => { const k = m.topicos.filter((t) => ja.get(m.nome)?.has(t)).length; return <li key={m.nome}><button onClick={() => abrir({ t: "ficha", materia: m.nome })}><strong>{m.nome}<small>{[`${m.topicos.length} assuntos`, m.leis.length > 0 && `${m.leis.length} ${m.leis.length === 1 ? "lei" : "leis"}`, k > 0 && (k === m.topicos.length ? "✓ Tudo estudado" : `${k} de ${m.topicos.length} estudados`)].filter(Boolean).join(" · ")}</small></strong>{m.questoes > 0 && <span><b>{m.questoes.toLocaleString("pt-BR")}</b> {m.questoes === 1 ? "questão" : "questões"}</span>}</button></li>; })}</ul></section>)}
    {!achou.length && !topicos.length && <p className="nada">Nada com esse nome. Tente uma palavra só.</p>}
  </>;
}

/** Um artigo com grifos e anotacao. A selecao com o mouse ou o teclado oferece as cores. */
function Artigo({ chave, antiga, texto, alvo, incidencia, abrirQuestoes }: { chave: string; antiga: string; texto: string; alvo: boolean; incidencia?: number | null; abrirQuestoes?: () => void }) {
  const [notas, gravar] = useGuardado("lei-notas", lerNotas), atual = notaDe(notas, chave, antiga) ?? { grifos: [], nota: "" };
  const [trecho, setTrecho] = useState(""), [onde, setOnde] = useState<number | undefined>(), [aberta, setAberta] = useState(false), [erro, setErro] = useState("");
  const salvar = (v: NotaArtigo) => { try { gravar(comNota(lerNotas(lerGuardado("lei-notas")), chave, v, antiga)); setErro(""); } catch { setErro("Não foi possível guardar neste computador."); } };
  const marcar = (ev: { currentTarget: HTMLElement }) => {
    const sel = getSelection(), s = (sel?.toString() ?? "").trim();
    setTrecho(s && texto.includes(s) ? s : "");
    if (!s || !sel?.rangeCount) return setOnde(undefined);
    // a posicao no artigo: o que vem antes da selecao dentro do paragrafo
    const faixa = sel.getRangeAt(0), antes = document.createRange(), bruto = faixa.toString();
    antes.selectNodeContents(ev.currentTarget); antes.setEnd(faixa.startContainer, faixa.startOffset);
    const i = antes.toString().length + bruto.length - bruto.trimStart().length;
    setOnde(texto.startsWith(s, i) ? i : undefined);
  };
  const cabeca = texto.match(/^(Art\.?\s*[\d.]+\s*[º°o]?(?:-[A-Z]{1,2})?\.?)/)?.[1].length ?? 0;
  // o numero do artigo em negrito, mesmo quando um grifo passa por ele
  let pos = 0;
  const pedacos = partes(texto, atual.grifos).map((p, i) => { const de = pos; pos += p.t.length; const n = Math.max(0, Math.min(p.t.length, cabeca - de)), corpo = <>{n > 0 && <strong>{p.t.slice(0, n)}</strong>}{p.t.slice(n)}</>; return p.c ? <mark key={i} className={`grifo ${p.c}`}>{corpo}</mark> : <span key={i}>{corpo}</span>; });
  return (
    <div className="artigo">
      <p className={alvo ? "alvo" : undefined} onMouseUp={marcar} onKeyUp={marcar}>{pedacos}</p>
      {!!incidencia && (() => { const t = incidencia === 1 ? "Citado em 1 questão" : `Citado em ${incidencia.toLocaleString("pt-BR")} questões`; return abrirQuestoes ? <button className="selo" title="Abrir essas questões" onClick={abrirQuestoes}>{t} →</button> : <p className="selo">{t}</p>; })()}
      <div className="ferramentas">
        {trecho && <span role="group" aria-label="Cor do grifo">{CORES.map((c) => <button key={c} className={`grifo ${c}`} onClick={() => { salvar({ ...atual, grifos: [...atual.grifos.filter((g) => g.t !== trecho), { t: trecho, c, i: onde }] }); setTrecho(""); getSelection()?.removeAllRanges(); }}>Grifar em {c}</button>)}</span>}
        {!trecho && <button className="discreto" onClick={() => { const c = CORES[0]; salvar({ ...atual, grifos: atual.grifos.some((g) => g.t === texto) ? [] : [{ t: texto, c }] }); }}>{atual.grifos.some((g) => g.t === texto) ? "Tirar o grifo" : "Grifar artigo inteiro"}</button>}
        {atual.grifos.length > 0 && !atual.grifos.some((g) => g.t === texto) && <button className="discreto" onClick={() => salvar({ ...atual, grifos: [] })}>Tirar grifos</button>}
        <button className="discreto" aria-expanded={aberta} onClick={() => setAberta(!aberta)}>{atual.nota ? "Editar anotação" : "Anotar"}</button>
      </div>
      {aberta ? <label className="anotacao">Sua anotação<textarea autoFocus rows={3} maxLength={2000} value={atual.nota} onChange={(e) => salvar({ ...atual, nota: e.target.value })} /></label> : atual.nota && <p className="anotacao">{atual.nota}</p>}
      {erro && <p role="alert" className="erro">{erro}</p>}
    </div>);
}

function Leis({ l, busca, abrir }: { l: ResumoLei[]; busca: string; abrir: (x: Lugar) => void }) {
  const [achados, setAchados] = useState<{ de: string; l: [string, number, string][] } | null>(null), [tipo, setTipo] = useState<"" | "leis" | "sumulas">(""), [erro, setErro] = useState(""), b = busca.trim(), w = igual(b).split(" ").filter(Boolean), nomes = new Map(l.map((x) => [x.sigla, x.nome]));
  useEffect(() => { if (b.length < 3) return; let vale = true; const r = setTimeout(() => api.procurarLei(b).then((x) => { if (vale) { setErro(""); setAchados({ de: b, l: x }); } }, (e) => { if (vale) setErro(String(e)); }), 250); return () => { vale = false; clearTimeout(r); }; }, [b]);
  const doTipo = (sigla: string) => !tipo || SUMULA.test(sigla) === (tipo === "sumulas");
  const leis = l.filter((x) => { if (!doTipo(x.sigla)) return false; const t = igual(`${x.nome} ${x.sigla} ${x.materia}`); return w.every((y) => t.includes(y)); }), artigos = b.length >= 3 && achados?.de === b ? achados.l.filter(([s]) => doTipo(s)) : [];
  return <>
    {l.some((x) => SUMULA.test(x.sigla)) && <label>Mostrar<select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}><option value="">Leis, súmulas e jurisprudência</option><option value="leis">Só leis</option><option value="sumulas">Súmulas e jurisprudência (TCU, STJ, STF)</option></select></label>}
    {erro && <p role="alert" className="erro">{erro}</p>}
    {leis.length > 0 && <ul className="cadernos catalogo">{leis.map((x) => <li key={x.sigla}><button onClick={() => abrir({ t: "lei", sigla: x.sigla })}><strong>{x.nome}<small>{x.materia} · {versaoDe(x)}</small></strong><span>{x.artigos.toLocaleString("pt-BR")} {SUMULA.test(x.sigla) ? "súmulas" : "artigos"}</span></button></li>)}</ul>}
    {artigos.length > 0 && <section className="secao"><h2>Artigos com essas palavras</h2><ul className="cadernos catalogo">{artigos.map(([s, i, t]) => <li key={s + i}><button onClick={() => abrir({ t: "lei", sigla: s, artigo: i })}><strong className="trecho">{nomes.get(s) ?? s}<small>{t.length > 220 ? `${t.slice(0, 220)}…` : t}</small></strong></button></li>)}</ul></section>}
    {!leis.length && !artigos.length && (b.length < 3 || achados?.de === b) && <p className="nada">Nenhuma lei nem artigo com essas palavras.</p>}
  </>;
}

const VerLivro = ({ x, materias }: { x: Livro; materias?: boolean }) => <li><strong>{x.titulo}</strong><small className="suave">{[x.orgao, x.paginas && `${x.paginas.toLocaleString("pt-BR")} páginas`, x.licenca, materias && x.materias.join(", ")].filter(Boolean).join(" · ")}</small><Fonte t="Endereço" url={x.url} /></li>;
function Livros({ busca }: { busca: string }) {
  const { dado: l, erro, tentar } = useMaterial<Livro[]>("materiais"), [ate, setAte] = useState(30), w = igual(busca).split(" ").filter(Boolean);
  if (erro) return <Falhou texto={erro} tentar={tentar} />; if (l === undefined) return <p>Abrindo…</p>;
  const achou = (l ?? []).filter((x) => { const t = igual(`${x.titulo} ${x.orgao} ${x.materias.join(" ")}`); return w.every((y) => t.includes(y)); });
  return <>
    <p role="status" className="suave">{achou.length === 1 ? "1 material gratuito" : `${achou.length.toLocaleString("pt-BR")} materiais gratuitos`} de órgãos públicos, universidades e projetos abertos. Copie o endereço e abra no navegador.</p>
    <ul className="livros">{achou.slice(0, ate).map((x) => <VerLivro key={x.url} x={x} materias />)}</ul>
    {achou.length > ate && <button className="mais" onClick={() => setAte(ate + 30)}>Mostrar mais</button>}{!achou.length && <p className="nada">Nenhum material com essas palavras.</p>}
  </>;
}

function VerFicha({ m, visto, abrir, leis, feitos, resolver, voltar, para, lei, cartoes }: { m: MateriaDe; visto: string; abrir: (topico: string) => void; leis: ResumoLei[]; feitos: Set<string>; resolver: Props["resolver"]; voltar: () => void; para: string; lei: (s: string) => void; cartoes: () => void }) {
  const { dado: f, erro, tentar } = useMaterial<Ficha>(`ficha:${m.nome}`), { dado: todos } = useMaterial<Livro[]>("materiais"), livros = (todos ?? []).filter((x) => x.materias.includes(m.nome)), minhas = leis.filter((l) => m.leis.includes(l.sigla)), k = m.topicos.filter((t) => feitos.has(t)).length, maior = Math.max(1, ...(f?.topicos ?? []).map((t) => t.questoes));
  const lista = useRef<HTMLOListElement>(null); useEffect(() => { const b = f && visto ? [...(lista.current?.querySelectorAll("button") ?? [])].find((x) => x.dataset.topico === visto) : undefined; b?.scrollIntoView({ block: "center" }); b?.focus({ preventScroll: true }); }, [f]);
  return (
    <>
      <Volta titulo={m.nome} voltar={voltar} para={para}>{m.questoes > 0 && <button className="principal" onClick={() => resolver(m.nome)}>Resolver {nq(m.questoes)}</button>}</Volta>
      {f === undefined && <p>Abrindo…</p>}{f === null && <Falhou texto={erro || "Não encontrei a ficha desta matéria. Pode ter sido uma falha de leitura."} tentar={tentar} />}
      {f && <>
        <p className="visao">{f.visao}</p>
        <details><summary>Dicas para estudar ({f.dicas.length})</summary><ol className="saber">{f.dicas.map((d) => <li key={d}><span>{d}</span></li>)}</ol></details>
        {f.topicos.some((t) => t.cartoes?.length) && <div className="acoes esquerda"><button onClick={cartoes}>Cartões desta matéria</button></div>}
        {minhas.length > 0 && <section className="secao"><h2>Leis desta matéria</h2><div className="acoes esquerda">{minhas.map((l) => <button key={l.sigla} onClick={() => lei(l.sigla)}>{l.nome}</button>)}</div></section>}
        <section className="secao"><div className="titulo"><h2>Assuntos</h2><p>{k ? `${k} de ${m.topicos.length} estudados` : "Assuntos com mais questões encontradas primeiro"}</p></div>
          <ol className="assuntos-lista" ref={lista}>{f.topicos.map((t, i) => <li key={t.nome}><button data-topico={t.nome} onClick={() => abrir(t.nome)}><i aria-hidden="true">{i + 1}</i><strong>{t.nome}{feitos.has(t.nome) && <span className="estudado">✓ Estudado</span>}</strong><em aria-hidden="true">{t.questoes > 0 && <b style={{ width: `${Math.max(4, 100 * t.questoes / maior)}%` }} />}</em><small>{t.questoes > 0 && nq(t.questoes)}</small></button></li>)}</ol>
        </section>
        {livros.length > 0 && <details className="topico extra"><summary><span>Livros e cursos gratuitos</span><small>{livros.length}</small></summary><div className="miolo"><ul className="livros">{livros.map((x) => <VerLivro key={x.url} x={x} />)}</ul></div></details>}
        <p className="suave menor">{AVISO_IA}</p>
      </>}
    </>);
}

const POR_VEZ = 40;
function VerLei({ sigla, artigo, inicial, voltar, para, resolver }: { sigla: string; artigo?: number; inicial?: string; voltar: () => void; para: string; resolver: Props["resolver"] }) {
  const { dado: l, erro, tentar } = useMaterial<Lei>(`lei:${sigla}`), [busca, setBusca] = useState(inicial ?? ""), [de, setDe] = useState(artigo ?? 0), [marcados, setMarcados] = useState(false), [notas] = useGuardado("lei-notas", lerNotas), [avisoLei, setAvisoLei] = useState(""), todos = useMemo(() => (l ? acharArtigos(l.artigos, busca) : []), [l, busca]), chaves = useMemo(() => (l ? chavesArtigos(l.sigla, l.artigos.map((a) => a[1])) : []), [l]);
  const achados = marcados && l ? todos.filter((i) => notaDe(notas, chaves[i], chaveArtigo(l.sigla, l.artigos[i][1]))) : todos;
  // sem busca, comeca no artigo pedido; ha como voltar aos anteriores
  const inicio = busca.trim() || marcados ? 0 : de, [ate, setAte] = useState(POR_VEZ), vista = achados.slice(inicio, inicio + ate); let grupo = "";
  // contagem atual de citacoes so dos artigos na tela; sem o comando, vale a que veio com o material
  const [citados, setCitados] = useState<Record<string, number>>({}), pedir = l ? [...new Set(vista.flatMap((i) => citacao(l.sigla, l.artigos[i][1])?.chave ?? []))].join("|") : "";
  useEffect(() => { if (!pedir) return; let vale = true; api.leiIncidencia(sigla, pedir.split("|").slice(0, 4096)).then((x) => { if (vale) setCitados((a) => ({ ...a, ...x })); }, () => {}); return () => { vale = false; }; }, [sigla, pedir]);
  if (!l) return <><Volta titulo="Lei" voltar={voltar} para={para} />{l === undefined ? <p>Abrindo…</p> : <Falhou texto={erro || "Não encontrei o texto desta lei. Pode ter sido uma falha de leitura."} tentar={tentar} />}</>;
  return (
    <>
      <Volta titulo={l.nome} voltar={voltar} para={para} />
      <p className="suave">{versaoDe(l)}. {l.artigos.length.toLocaleString("pt-BR")} {SUMULA.test(l.sigla) ? "súmulas" : "artigos"}.</p>
      {l.fonte && <Fonte t="Fonte" url={l.fonte} />}
      <button className="discreto" onClick={() => { baixar(`lei-${l.sigla.replace(/[^\w-]+/g, "-")}-celular.json`, JSON.stringify(exportarLei(l)), "application/json"); setAvisoLei("Arquivo salvo. No celular, abra a aba Lei Seca e toque em Importar."); }}>Levar para o celular</button>
      <p role="status" className="suave menor">{avisoLei}</p>
      <div className="busca so"><input type="search" value={busca} aria-label="Procurar nesta lei" placeholder="Número do artigo ou palavras" onChange={(e) => { setBusca(e.target.value); setAte(POR_VEZ); }} /></div>
      <label className="escolha"><input type="checkbox" checked={marcados} onChange={(e) => { setMarcados(e.target.checked); setAte(POR_VEZ); }} /><span>Só grifados e anotados</span></label>
      {(busca.trim() || marcados) && <p role="status" className="suave">{achados.length === 1 ? "1 artigo" : `${achados.length.toLocaleString("pt-BR")} artigos`}.</p>}
      {inicio > 0 && <button className="mais" onClick={() => { setDe(Math.max(0, de - POR_VEZ)); setAte(ate + Math.min(POR_VEZ, de)); }}>Mostrar artigos anteriores</button>}
      <p className="suave menor">Selecione um trecho de um artigo para grifar. Grifos e anotações ficam neste computador e entram na sua cópia .concurso.</p>
      <div className="lei">{vista.map((i) => { const [t, x] = l.artigos[i], novo = t !== grupo; grupo = t; return <div key={i}>{novo && t && <h2>{t}</h2>}<Artigo chave={chaves[i]} antiga={chaveArtigo(l.sigla, x)} texto={x} alvo={i === artigo && !busca.trim()} incidencia={citados[citacao(l.sigla, x)?.chave ?? ""] ?? l.incidencia?.[i]} abrirQuestoes={citacao(l.sigla, x) ? () => resolver("", citacao(l.sigla, x)!.busca) : undefined} /></div>; })}</div>
      {achados.length > inicio + ate && <button className="mais" onClick={() => setAte(ate + POR_VEZ)}>Mostrar mais artigos</button>}
      {!achados.length && <p className="nada">{marcados ? "Nenhum artigo grifado ou anotado aqui." : "Nenhum artigo com isso nesta lei."}</p>}
    </>);
}
