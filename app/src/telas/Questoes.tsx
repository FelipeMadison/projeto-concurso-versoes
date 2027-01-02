import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api } from "../apoio/api.ts";
import { avisarFalha } from "../apoio/falhas.ts";
import { Certeza, Corpo, letrasDe, Opcoes, type Filtra } from "../componentes/Completa.tsx";
import { Icone } from "../componentes/Icone.tsx";
import { Entenda } from "../componentes/Entenda.tsx";
import { CadernosFixos } from "../componentes/CadernosFixos.tsx";
import { aplicarRespostas, questoesPara } from "../apoio/celular.ts";
import { leiAlterada } from "../apoio/leiAlterada.ts";
import { useGuardado } from "../apoio/guarda.ts";
import { criar, lerCadernos, MAX_CADERNOS, MAX_ITENS, type CadernoFixo } from "../nucleo/cadernosFixos.ts";
import { PorQue } from "./Erros.tsx";
import { VirarCartao } from "../componentes/VirarCartao.tsx";
import { TreinarConceito } from "../componentes/Treinar.tsx";
import { Escolha } from "../componentes/Filtros.tsx";
import { useMaterial } from "../apoio/material.ts";
import type { Resolvidas } from "../nucleo/resolucao.ts";
import { MarcaTexto } from "../componentes/MarcaTexto.tsx";
import { CartaoResposta, type Viva } from "../componentes/CartaoResposta.tsx";
import { useTeclado } from "../apoio/teclado.ts";
import { useSoltos } from "../apoio/textos.ts";
import { relatos } from "../nucleo/diagnostico.ts";
import { jaVistas, modoDe, resultados, temChave } from "../nucleo/estado.ts";
import { confereNaHora, historico, situacoes } from "../nucleo/lista.ts";
import { gruposDe, igual, inteiro } from "../nucleo/materias.ts";
import { achar, CAMPOS, dividir, filtrar, lerFiltros, linhaDe, opcoes, ordenar, padrao, POR_PAGINA, REFAZ, resumir, SEM_FILTRO, semFiltro, situar, sortear, virtual, type Campo, type Filtros, type Onde, type Ordem, type Ref, type Tabela } from "../nucleo/tabela.ts";
import type { Evento, Geral, Lida, Texto } from "../nucleo/tipos.ts";

const plural = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "questão" : "questões"}`;
const NOMES: Record<Campo, string> = { colecao: "Tipo de prova", materia: "Matéria", assunto: "Assunto", banca: "Banca", orgao: "Órgão", ano: "Ano", prova: "Prova", formato: "Formato" };
const PRIMEIROS: Campo[] = ["materia", "banca", "ano", "colecao"], OUTROS: Campo[] = ["formato", "orgao", "prova", "assunto"];
const ESTADOS: [Filtros["estado"], string][] = [["", "Todas"], ["novas", "Não resolvidas"], ["erradas", "Que errei"], ["primeira", "Errei na primeira vez"], ["certas", "Que acertei"], ["favoritas", "Favoritas"]];
const MAIS_ESTADOS: typeof ESTADOS = [["teimosas", "Errei mais de uma vez"], ["convicta", "Errei com certeza"], ["chute", "Acertei em dúvida"], ["anotadas", "Com anotação"], ["escondidas", "Escondidas"]];
const ORDENS: [Ordem, string][] = [["", "Ordem padrão"], ["recentes", "Mais recentes"], ["antigas", "Mais antigas"], ["acaso", "Embaralhadas"]];
const MOTIVOS = [["falha", "O texto está com falha"], ["desatualizada", "Está desatualizada"], ["naoestudo", "Não estudo isto"]] as const;
/** O ultimo registro de cada chave vale. */
const ultimos = <T,>(l: [string, T][]) => [...new Map(l).values()];

type Props = { topico: string | null; mudarTopico: (t: string | null) => void; t: Tabela; provas: Lida[]; gerais: Geral[]; filtros: Filtros; mudar: (f: Filtros) => void; pagina: number; irPagina: (n: number) => void; mudou: (prova: Lida, e: Evento[]) => Promise<void> | void; gravarGeral: (tipo: Geral["tipo"], corpo: unknown) => Promise<void>; abrirProva: (caderno: string, questao?: number) => void; adicionar: () => void; ocupado: boolean; hoje: number; verMaterial: (materia: string) => void; verLei: (sigla: string, artigo: string) => void };
/** Todas as questoes, uma abaixo da outra. Os filtros so mostram o que existe. */
export function Questoes({ topico, mudarTopico, t, provas, gerais, filtros: f, mudar, pagina, irPagina, mudou, gravarGeral, abrirProva, adicionar, ocupado, hoje, verMaterial, verLei }: Props) {
  const [semAviso, setSemAviso] = useState(() => { try { return localStorage.getItem("aviso-so-locais-fechado") === "sim"; } catch { return false; } }), fecharAviso = () => { try { localStorage.setItem("aviso-so-locais-fechado", "sim"); } catch { /* vale so agora */ } setSemAviso(true); };
  const [achadas, setAchadas] = useState<{ busca: string; l: Uint8Array } | null>(null), [naProva, setNaProva] = useState<{ de: string; l: Set<number> } | null>(null), [busca, setBusca] = useState(f.busca), [erro, setErro] = useState(""), [mais, setMais] = useState(false), [simulado, setSimulado] = useState(false), [ajuda, setAjuda] = useState(false), topo = useRef<HTMLDivElement>(null), campoBusca = useRef<HTMLInputElement>(null);
  useTeclado();
  const estreita = useEstreita(), [foco, setFoco] = useState(false), [, setMarcas] = useState(0), vivas = useRef(new Map<string, Viva>()); // o que cada questao mostra agora, para o cartao-resposta
  useEffect(() => { document.body.classList.toggle("foco", foco); return () => document.body.classList.remove("foco"); }, [foco]);
  const ocultas = useMemo(() => new Set(gerais.filter((g) => g.tipo === "colecoes").at(-1)?.corpo.ocultas ?? []), [gerais]);
  const favoritas = useMemo(() => new Set(achar(t, ultimos(gerais.flatMap((g): [string, Ref & { sim: boolean }][] => (g.tipo === "favorita" ? [[`${g.corpo.caderno} ${g.corpo.questao}`, { c: g.corpo.caderno, q: g.corpo.questao, sim: g.corpo.sim }]] : []))).filter((x) => x.sim))), [gerais, t]);
  const escondidas = useMemo(() => new Set(achar(t, ultimos(gerais.flatMap((g): [string, Ref & { sim: boolean }][] => (g.tipo === "oculta" ? [[`${g.corpo.caderno} ${g.corpo.questao}`, { c: g.corpo.caderno, q: g.corpo.questao, sim: g.corpo.sim }]] : []))).filter((x) => x.sim))), [gerais, t]);
  const salvas = useMemo(() => ultimos(gerais.flatMap((g): [string, { nome: string; filtros: string; sim: boolean }][] => (g.tipo === "lista" ? [[igual(g.corpo.nome), g.corpo]] : []))).filter((x) => x.sim), [gerais]);
  const resolucoes = useMaterial<Resolvidas>("resolucoes"), comentadas = useMemo(() => new Set((resolucoes.dado ?? []).map(([k]) => linhaDe(t, k)).filter((l) => l >= 0)), [resolucoes.dado, t]), esperaResolucoes = f.resolucao && resolucoes.dado === undefined;
  // a lista so se refaz quando os filtros mudam: a questao que acabou de ser respondida continua na tela
  const quadro = useMemo(() => situar(t, provas), [t, provas]), agora = useRef({ quadro, favoritas }); agora.current = { quadro, favoritas }; const [recemEscondida, setRecem] = useState<Ref | null>(null);
  const daProva = f.prova.join("\n"), procurando = ((f.busca.trim().length >= 2 || !!topico) && achadas?.busca !== `${f.busca.trim().length >= 2 ? f.busca : ""}\n${topico ?? ""}`) || (!!daProva && naProva?.de !== daProva) || esperaResolucoes, digitando = busca.trim() !== f.busca.trim(), r = useMemo(() => filtrar(t, agora.current.quadro, f, { achadas: f.busca.trim().length >= 2 || topico ? achadas?.l ?? new Uint8Array(t.total) : null, favoritas: agora.current.favoritas, ocultas, escondidas, comentadas, naProva: naProva?.de === daProva && daProva ? naProva.l : null }), [topico, t, f, achadas, naProva, ocultas, escondidas, comentadas]);
  const [cadernos, setCadernos] = useGuardado("cadernos-fixos", lerCadernos), [fixo, setFixo] = useState<string | null>(null), caderno = cadernos.find((c) => c.id === fixo) ?? null;
  // linha de cada item de um caderno fixo, inclusive de prova do acervo ainda nao comecada
  const linhasDos = useMemo(() => {
    const m = new Map<string, number>(), falta = new Set<number>(), a = t.base.acervo;
    for (const [c, q] of cadernos.flatMap((x) => x.itens)) { const k = `${c} ${q}`, x = t.lugar.get(k) ?? linhaDe(t, t.base.ks.get(c)?.find(([n]) => n === q)?.[1] ?? 0); if (x >= 0) m.set(k, x); else { const i = t.provaDe.get(c); if (i !== undefined) falta.add(i); } }
    if (a && falta.size) for (let i = 0; i < a.p.length; i++) if (falta.has(a.p[i])) m.set(`${a.provas[a.p[i]][0]} ${a.n[i]}`, t.donos.length + i);
    return m;
  }, [t, cadernos]);
  const linhasDe = (c: CadernoFixo) => c.itens.flatMap(([u, q]) => linhasDos.get(`${u} ${q}`) ?? []);
  const resolvidas = (c: CadernoFixo) => linhasDe(c).filter((x) => [1, 2, 3].includes(quadro.estado[x])).length;
  const l = useMemo(() => (caderno ? linhasDe(caderno) : ordenar(t, r.linhas, f)), [r, caderno, linhasDos]), resumo = useMemo(() => resumir(quadro, l), [quadro, l]), paginas = Math.max(1, Math.ceil(l.length / POR_PAGINA)), p = Math.min(pagina, paginas), tela = useMemo(() => l.slice((p - 1) * POR_PAGINA, p * POR_PAGINA).map((linha) => { const o = agora.current.quadro.onde.get(linha); return { linha, ...(o ? { c: o.c, q: o.q } : padrao(t, linha)) }; }), [l, p]);
  useEffect(() => { if (fixo) irPagina(1); }, [fixo]);
  const porId = useMemo(() => new Map(provas.map((x) => [x.caderno.id, x])), [provas]), textos = useSoltos(tela, (c) => t.provaDe.has(c)), virtuais = useRef(new Map<string, Lida | null>()), provaDe = (c: string) => { const x = porId.get(c); if (x) return x; if (!virtuais.current.has(c)) virtuais.current.set(c, virtual(t, c)); return virtuais.current.get(c) ?? null; };
  // uma letra so casaria com quase tudo: a busca comeca com duas
  const termo = f.busca.trim().length >= 2 ? f.busca : "", chaveBusca = `${termo}\n${topico ?? ""}`;
  useEffect(() => {
    if (!termo && !topico) { setAchadas(null); setErro(""); return; } let vivo = true; setErro("");
    api.procurar(termo, topico).then(([minhas, ids]) => { if (!vivo) return; const m = new Uint8Array(t.total), P = t.donos.length; for (const [c, q] of minhas) { const i = t.lugar.get(`${c} ${q}`); if (i !== undefined && i >= 0) m[i] = 1; } for (const k of ids) if (P + k - 1 < t.total) m[P + k - 1] = 1; setAchadas({ busca: chaveBusca, l: m }); }, (e) => { if (vivo) { setAchadas({ busca: chaveBusca, l: new Uint8Array(t.total) }); setErro(`A busca falhou: ${e}`); } }); return () => { vivo = false; };
  }, [chaveBusca, t]);
  // a mesma questao pode estar em varias provas: o filtro de prova traz a prova inteira
  useEffect(() => {
    if (!daProva) { setNaProva(null); return; } let vivo = true; const s = new Set<number>(), nomes = new Set(f.prova.map(igual)); for (const [ref, linha] of t.lugar) { const x = porId.get(ref.split(" ")[0]); if (x && linha >= 0 && nomes.has(igual(x.caderno.config.nome))) s.add(linha); }
    const uids = f.prova.flatMap((n) => { const k = t.col.prova.codigo.get(igual(n)); return k === undefined ? [] : t.uids.get(k) ?? []; }); const v = t.col.prova.v, quer = new Set(f.prova.map((n) => t.col.prova.codigo.get(igual(n)))); for (let i = 0; i < t.total; i++) if (quer.has(v[i])) s.add(i);
    Promise.all(uids.map((u) => api.itens(u))).then((x) => { if (!vivo) return; for (const [, k] of x.flat()) { const i = t.donos.length + k - 1; if (i < t.total) s.add(i); } setNaProva({ de: daProva, l: s }); }, (e) => { if (vivo) { setErro(String(e)); setNaProva({ de: daProva, l: s }); } }); return () => { vivo = false; };
  }, [daProva, t]);
  const novos = useRef(f); novos.current = f; // a busca atrasada nunca desfaz um filtro escolhido depois
  useEffect(() => { if (busca === novos.current.busca) return; const x = setTimeout(() => mudar({ ...novos.current, busca }), busca ? 350 : 0); return () => clearTimeout(x); }, [busca]); // limpar vale na hora
  useEffect(() => { setBusca(f.busca); }, [f.busca]);
  const ir = (n: number) => { irPagina(n); topo.current?.focus({ preventScroll: true }); scrollTo(0, 0); }, semFiltros = { ...SEM_FILTRO, ordem: f.ordem, semente: f.semente }, limpo = semFiltro(f), grupos = useMemo(() => gruposDe(t.col.materia.nomes), [t]), cheios = grupos.filter((g) => inteiro(f.materia, g)), emGrupo = new Set(cheios.flatMap((g) => g.itens.map(igual)));
  /** Grupo todo marcado aparece como uma etiqueta so. */
  const chips = CAMPOS.flatMap((c) => [...(c === "materia" ? cheios.map((g) => [c, g.nome, g.itens] as const) : []), ...f[c].filter((v) => c !== "materia" || !emGrupo.has(igual(v))).map((v) => [c, v, [v]] as const)]);
  if (!t.total) return <div className="papel vazio"><h1>Coloque as provas e resolva aqui</h1><p>Escolha um ou vários PDFs de provas. O aplicativo separa as questões, com enunciado e alternativas, e monta a lista com filtros. Tudo fica neste computador.</p><button className="principal" disabled={ocupado} onClick={adicionar}>{ocupado ? "Abrindo…" : "Adicionar provas"}</button></div>;
  const vistas = () => { const l: number[] = []; for (let i = t.donos.length; i < t.total; i++) if (quadro.estado[i]) l.push(i - t.donos.length + 1); return l; };
  /** Clicar na materia, na banca ou na prova de uma questao mostra as outras do mesmo valor. */
  const filtrarPor: Filtra = (c, v) => { const x = novos.current; mudar({ ...x, [c]: x[c].some((y) => igual(y) === igual(v)) ? x[c] : [...x[c], v] }); topo.current?.focus({ preventScroll: true }); scrollTo(0, 0); };
  const estados = mais ? [...ESTADOS, ...MAIS_ESTADOS] : [...ESTADOS, ...MAIS_ESTADOS.filter(([v]) => v === f.estado)];
  const campo = (c: Campo) => (t.col[c].nomes.length ? <Escolha key={c} nome={NOMES[c]} grupos={c === "materia" ? grupos : undefined} marcados={f[c]} opcoes={() => opcoes(t, r, f, c)} mudar={(v) => mudar({ ...novos.current, [c]: v })} /> : null);
  const ferramentas = (
    <div className="ferramentas-q">
      <label className="ordem"><span>Ordem</span><select aria-label="Ordem das questões" value={f.ordem} onChange={(e) => mudar({ ...novos.current, ordem: e.target.value as Ordem, semente: 1 + Math.floor(Math.random() * 1e9) })}>{ORDENS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
      {t.base.acervo && l.some((x) => x >= t.donos.length) && !procurando && <button className="atalho" disabled={digitando} onClick={() => setSimulado(true)}>Criar simulado<Icone nome="direita" /></button>}
      {!caderno && l.length > 0 && !procurando && <SalvarCaderno total={l.length} parada={digitando || cadernos.length >= MAX_CADERNOS} salvar={(nome) => setCadernos([...cadernos, criar(crypto.randomUUID(), nome, l.slice(0, MAX_ITENS).map((x) => { const y = padrao(t, x); return [y.c, y.q]; }))])} />}
      <CadernosFixos lista={cadernos} mudar={setCadernos} abrir={setFixo} progresso={resolvidas}
        textos={(c) => questoesPara(c, { prova: provaDe, textos: api.textos, textosDe: api.textosDe, doAcervo: (u) => t.provaDe.has(u) })}
        trazer={(r) => aplicarRespostas(r, { prova: provaDe, adotar: api.adotar, eventos: api.eventos, registrar: api.registrar, mudou })} />
    </div>);
  return (
    <div className="papel">
      <div ref={topo} tabIndex={-1} className="filtros" role="search" aria-label="Filtrar questões">
        <div className="busca"><div className="campo-busca"><input ref={campoBusca} type="search" value={busca} placeholder="Buscar por palavra, assunto, banca, prova ou código" aria-describedby="dica-busca" aria-keyshortcuts="/" aria-label="Buscar por palavra, assunto, banca, prova ou código" onChange={(e) => setBusca(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") mudar({ ...novos.current, busca }); else if (e.key === "Escape" && busca) { e.preventDefault(); setBusca(""); mudar({ ...novos.current, busca: "" }); } }} />{!busca && <kbd className="atalho-busca" aria-hidden="true">/</kbd>}{busca && <button type="button" className="limpar-busca" aria-label="Limpar a busca" onClick={() => { setBusca(""); campoBusca.current?.focus(); }}><Icone nome="fechar" /></button>}</div><button className="somar" disabled={ocupado} onClick={adicionar}><Icone nome="subir" />{ocupado ? "Abrindo…" : "Adicionar provas"}</button></div>
        <p id="dica-busca" className="dica-busca"><kbd>/</kbd> vai para a busca · <kbd>"frase exata"</kbd> entre aspas · <kbd>Esc</kbd> limpa</p>
        <div className="campos">{PRIMEIROS.map(campo)}{mais && OUTROS.map(campo)}{comentadas.size > 0 && <button type="button" className="so-resolucao" aria-pressed={f.resolucao} onClick={() => mudar({ ...novos.current, resolucao: !f.resolucao })}>Com resolução comentada</button>}<button className="discreto" aria-expanded={mais} onClick={() => setMais(!mais)}>{mais ? "Menos filtros" : "Mais filtros"}</button></div>
        {!limpo && <div className="chips">{chips.map(([c, v, itens]) => <button key={c + v + itens.length} aria-label={`Tirar o filtro ${NOMES[c]}: ${v}`} onClick={() => mudar({ ...novos.current, [c]: f[c].filter((x) => !itens.some((y) => igual(y) === igual(x))) })}><span>{v}</span><Icone nome="fechar" tamanho={14} /></button>)}{f.resolucao && <button aria-label="Tirar o filtro Com resolução comentada" onClick={() => mudar({ ...novos.current, resolucao: false })}><span>Com resolução comentada</span><Icone nome="fechar" tamanho={14} /></button>}<button className="discreto" onClick={() => { setBusca(""); mudar(semFiltros); }}>Limpar filtros</button><SalvarLista parada={digitando || procurando} nomes={salvas.map((x) => x.nome)} salvar={(nome) => gravarGeral("lista", { nome, filtros: JSON.stringify(f), sim: true })} /></div>}
        {salvas.length > 0 && <details className="menor"><summary>Listas salvas ({salvas.length})</summary><ul className="salvas">{salvas.map((x) => <li key={x.nome}><button onClick={() => { let v: unknown = null; try { v = JSON.parse(x.filtros); } catch { /* lista ilegivel abre sem filtros */ } const y = lerFiltros(v); setBusca(y.busca); mudar(y); }}>{x.nome}<Andamento t={t} quadro={quadro} filtros={x.filtros} extra={{ favoritas, ocultas, escondidas, comentadas }} /></button><button className="discreto" aria-label={`Apagar a lista ${x.nome}`} onClick={() => void gravarGeral("lista", { ...x, sim: false }).catch((e) => setErro(String(e)))}>Apagar</button></li>)}</ul></details>}
      </div>
      {caderno && <p className="aviso-linha" role="status">Caderno <strong>{caderno.nome}</strong>: {resolvidas(caderno)} de {caderno.itens.length} resolvidas.{l.length < caderno.itens.length && ` ${caderno.itens.length - l.length} não estão nas provas deste computador.`} <button className="discreto" onClick={() => { setFixo(null); irPagina(1); }}>Voltar à lista</button></p>}
      {!t.base.acervo && !semAviso && <p className="aviso-linha so-locais"><span>Mostrando apenas suas provas locais ({plural(t.total)}). Para liberar todas as 102 matérias, carregue o acervo em Ajustes.</span><button type="button" className="discreto" aria-label="Fechar este aviso" onClick={fecharAviso}><Icone nome="fechar" /></button></p>}
      {f.busca.trim().length === 1 && <p role="status" className="suave menor">Digite ao menos 2 letras para buscar.</p>}
      {topico && <p className="aviso-linha">Só o assunto <strong>{topico}</strong>. <button className="discreto" onClick={() => mudarTopico(null)}>Tirar este filtro</button></p>}
      {f.materia.length === 1 && !topico && <Assuntos materia={f.materia[0]} escolher={mudarTopico} />}
      {erro && <p role="alert" className="erro">{erro}</p>}
      {f.resolucao && resolucoes.erro && <p role="alert" className="erro">{resolucoes.erro} <button type="button" onClick={resolucoes.tentar}>Tentar de novo</button></p>}
      <div className="contagem faixa-lista">
        <div className="regua"><div className="estados" role="group" aria-label="Situação">{estados.map(([v, n]) => <button key={v} aria-pressed={f.estado === v} onClick={() => mudar({ ...novos.current, estado: v })}>{n}</button>)}</div>
          <p role="status"><strong>{procurando ? "Procurando…" : <>{l.length.toLocaleString("pt-BR")}<small>{l.length === 1 ? " questão" : " questões"}</small></>}</strong></p></div>
        {(resumo.total1 > 0 || resumo.totalR > 0 || hoje > 0 || (limpo && quadro.reservadas > 0)) && <p className="parciais">{resumo.total1 > 0 && <span>Primeira vez: {resumo.certas1} de {resumo.total1}</span>}{resumo.totalR > 0 && <span>Repetidas: {resumo.certasR} de {resumo.totalR}</span>}{hoje > 0 && <span>Hoje: {hoje}</span>}{limpo && quadro.reservadas > 0 && <span>{plural(quadro.reservadas)} em simulados abertos</span>}</p>}
      </div>
      {recemEscondida && <p className="aviso-linha" role="status">Questão escondida. Ela fica em Mais filtros, Escondidas. <button className="discreto" onClick={() => { const y = recemEscondida; void gravarGeral("oculta", { caderno: y.c, questao: y.q, sim: false, motivo: "" }).then(() => setRecem(null), (e) => setErro(String(e))); }}>Desfazer</button></p>}
      {simulado && <NovoSimulado t={t} linhas={l} estado={quadro.estado} nome={chips.map(([, v]) => v).slice(0, 2).join(", ")} fechar={() => setSimulado(false)} criado={(id) => { setSimulado(false); abrirProva(id); }} />}
      <div className="corpo-q">
      <aside className="coluna" aria-label="Cartão-resposta e ferramentas da lista">
        {!procurando && tela.length > 0 && <CartaoResposta foco={foco} mudarFoco={() => setFoco(!foco)} itens={tela.flatMap((x, i) => { const prova = provaDe(x.c); if (!prova) return []; const id = `${x.c} ${x.q}`, viva = vivas.current.get(id); return [{ id, ordem: (p - 1) * POR_PAGINA + i + 1, letras: letrasDe(textos.de(x), prova.caderno.config).map(([k]) => k), marcada: viva?.marcada ?? null, certa: viva?.certa ?? null, estado: viva?.estado ?? "vazia", revisar: paraRevisar.has(id) }]; })} />}
        {!estreita && ferramentas}
      </aside>
      <div className="lista-q">
      {!l.length && !procurando && <div className="nada"><p>Nenhuma questão com esses filtros.</p>{!limpo && <button onClick={() => { setBusca(""); mudar(semFiltros); }}>Limpar filtros</button>}</div>}
      {!procurando && tela.map((x, i) => { const texto = textos.de(x), prova = provaDe(x.c), antes = tela[i - 1]; return prova && texto ? <Resolver marcas={(id, viva) => { if (viva) vivas.current.set(id, viva); else if (viva === null) vivas.current.delete(id); setMarcas((n) => n + 1); }} tabela={t} vistas={vistas} key={`${x.c} ${x.q} ${REFAZ.has(f.estado)}`} t={texto} onde={quadro.onde.get(x.linha)} provas={provas} filtrar={filtrarPor} escondida={escondidas.has(x.linha)} esconder={async (sim, motivo) => { const y = padrao(t, x.linha); await gravarGeral("oculta", { caderno: y.c, questao: y.q, sim, motivo }); setRecem(sim ? y : null); }} prova={prova} q={x.q} ordem={(p - 1) * POR_PAGINA + i + 1} apoioVisto={!!texto.apoio && !!antes && textos.de(antes)?.apoio === texto.apoio} aberta={REFAZ.has(f.estado)} favorita={favoritas.has(x.linha)} favoritar={(sim) => { const r = padrao(t, x.linha); return gravarGeral("favorita", { caderno: r.c, questao: r.q, sim }); }} mudou={mudou} abrirProva={abrirProva} verMaterial={verMaterial} verLei={verLei} parecidas={(k) => { setFixo(null); const b = `parecidas com a questão ${k}`; setBusca(b); mudar({ ...SEM_FILTRO, busca: b }); }} /> : <article key={`${x.c} ${x.q}`} className="q"><p className={textos.erro ? "erro" : "suave"}>{textos.erro || "Abrindo…"}</p></article>; })}
      {paginas > 1 && !procurando && <nav className="paginas" aria-label="Páginas"><button disabled={p === 1} onClick={() => ir(p - 1)}><Icone nome="esquerda" />Anterior</button><form onSubmit={(e) => { e.preventDefault(); const n = Math.round(Number(new FormData(e.currentTarget).get("n"))); if (n) ir(Math.min(paginas, Math.max(1, n))); }}><label>Página <input key={p} name="n" type="number" min={1} max={paginas} defaultValue={p} /></label> de {paginas.toLocaleString("pt-BR")}</form><button disabled={p === paginas} onClick={() => ir(p + 1)}>Próxima<Icone nome="direita" /></button></nav>}
      {l.length > 0 && <p className="dica"><button className="discreto" data-atalhos onClick={() => setAjuda(true)}>Atalhos do teclado</button></p>}
      </div>
      {estreita && ferramentas}
      </div>
      {ajuda && <Atalhos fechar={() => setAjuda(false)} />}
    </div>
  );
}

/** Janela de celular: as ferramentas vem depois da lista, na tela e na ordem do teclado. */
function useEstreita() {
  const [sim, setSim] = useState(() => matchMedia("(max-width: 620px)").matches);
  useEffect(() => { const m = matchMedia("(max-width: 620px)"), f = () => setSim(m.matches); f(); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  return sim;
}
/** Assuntos da materia escolhida. Sem assuntos no acervo, nada aparece. */
function Assuntos({ materia, escolher }: { materia: string; escolher: (t: string) => void }) {
  const [l, setL] = useState<[string, number][]>([]);
  useEffect(() => { let vivo = true; setL([]); api.raioX(null, materia, null).then((r) => { if (vivo) setL(r.topicos.flatMap((x) => (x.topico ? [[x.topico, x.quantidade] as [string, number]] : []))); }, () => {}); return () => { vivo = false; }; }, [materia]);
  return l.length ? <label className="assuntos"><strong>Assunto de {materia}</strong><select value="" onChange={(e) => escolher(e.target.value)}><option value="">Todos os assuntos</option>{l.map(([x, n]) => <option key={x} value={x}>{x} ({plural(n)})</option>)}</select></label> : null;
}

/** Quanto de uma lista salva ja foi resolvido. Lista com busca ou prova depende de outra leitura, entao fica sem o numero. */
function Andamento({ t, quadro, filtros, extra }: { t: Tabela; quadro: ReturnType<typeof situar>; filtros: string; extra: Parameters<typeof filtrar>[3] }) {
  const n = useMemo(() => { try { const f = lerFiltros(JSON.parse(filtros)); if (f.busca || f.prova.length) return null; const r = filtrar(t, quadro, ["favoritas", "anotadas", "escondidas"].includes(f.estado) ? f : { ...f, estado: "" }, extra); return [r.resumo.resolvidas, r.linhas.length]; } catch { return null; } }, [t, quadro, filtros, extra?.comentadas]);
  return n && <small className="suave"> {n[0].toLocaleString("pt-BR")} de {n[1].toLocaleString("pt-BR")} resolvidas</small>;
}
const TECLAS = [["J e K", "Próxima questão e anterior"], ["A a E, ou 1 a 5", "Escolher a alternativa"], ["Enter", "Responder"], ["← e →", "Questão anterior e próxima"], ["R", "Riscar a alternativa escolhida ou em foco"], ["M", "Marcar para revisão"], ["F", "Entrar ou sair do modo foco"], ["S", "Marcar ou tirar das favoritas"], ["/", "Ir para a busca"], ["?", "Abrir esta ajuda"]];
function Atalhos({ fechar }: { fechar: () => void }) {
  const caixa = useRef<HTMLDialogElement>(null); useEffect(() => { caixa.current?.showModal(); }, []);
  return <dialog ref={caixa} className="janela" aria-labelledby="t-atalhos" onClose={fechar} onClick={(e) => { if (e.target === e.currentTarget) caixa.current?.close(); }}><div className="novo"><h2 id="t-atalhos">Atalhos do teclado</h2><table className="tabela teclas"><tbody>{TECLAS.map(([k, v]) => <tr key={k}><th scope="row"><kbd>{k}</kbd></th><td>{v}</td></tr>)}</tbody></table><div className="acoes"><button className="principal" autoFocus onClick={() => caixa.current?.close()}>Fechar</button></div></div></dialog>;
}

function SalvarLista({ salvar, nomes, parada }: { salvar: (nome: string) => Promise<void>; nomes: string[]; parada: boolean }) {
  const [abre, setAbre] = useState(false), [nome, setNome] = useState(""), [erro, setErro] = useState("");
  const limpo = nome.replace(/\s+/g, " ").trim(), ja = nomes.find((x) => igual(x) === igual(limpo));
  if (!abre) return <button className="discreto" disabled={parada} onClick={() => setAbre(true)}>Salvar esta lista</button>;
  return <form className="salvar" onSubmit={async (e) => { e.preventDefault(); if (!limpo || parada) return; try { await salvar(limpo); setAbre(false); setNome(""); setErro(""); } catch (x) { setErro(String(x)); } }}><input autoFocus required maxLength={60} value={nome} placeholder="Nome da lista" aria-label="Nome da lista" onChange={(e) => setNome(e.target.value)} /><button disabled={!limpo || parada}>{ja ? "Substituir" : "Salvar"}</button><button type="button" className="discreto" onClick={() => setAbre(false)}>Cancelar</button>{ja && <p role="status" className="suave menor">Já existe uma lista com esse nome. Os filtros dela serão trocados pelos de agora.</p>}{erro && <p role="alert" className="erro">{erro}</p>}</form>;
}

/** Congela a lista atual num caderno com nome. */
function SalvarCaderno({ salvar, total, parada }: { salvar: (nome: string) => void; total: number; parada: boolean }) {
  const [abre, setAbre] = useState(false), [nome, setNome] = useState(""), limpo = nome.trim();
  if (!abre) return <button className="atalho" disabled={parada} onClick={() => setAbre(true)}>Salvar como caderno fixo<Icone nome="direita" /></button>;
  return <form className="salvar" onSubmit={(e) => { e.preventDefault(); if (!limpo || parada) return; salvar(limpo); setAbre(false); setNome(""); }}><input autoFocus required maxLength={120} value={nome} placeholder="Nome do caderno" aria-label="Nome do caderno" onChange={(e) => setNome(e.target.value)} /><button disabled={!limpo || parada}>Salvar {plural(Math.min(total, MAX_ITENS))}</button><button type="button" className="discreto" onClick={() => setAbre(false)}>Cancelar</button></form>;
}

/** Sorteia questoes do acervo entre as que estao na lista. Enquanto o simulado estiver aberto, elas somem daqui. */
function NovoSimulado({ t, linhas, estado, nome, fechar, criado }: { t: Tabela; linhas: number[]; estado: Uint8Array; nome: string; fechar: () => void; criado: (id: string) => void }) {
  const caixa = useRef<HTMLDialogElement>(null), id = useRef(crypto.randomUUID()), [n, setN] = useState("30"), [minutos, setMinutos] = useState(""), [novas, setNovas] = useState(true), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false);
  useEffect(() => { caixa.current?.showModal(); }, []);
  const [linhasEm] = useState(linhas), [desconto, setDesconto] = useState(0), [divisao, setDivisao] = useState<"" | "igual" | "escolher">(""), [cotas, setCotas] = useState(new Map<number, number>()); // a selecao nao muda com o dialogo aberto
  const { servem, materias } = useMemo(() => {
    const s = linhasEm.filter((x) => x >= t.donos.length && estado[x] !== 5 && estado[x] !== 4 && (!novas || estado[x] === 0)), m = new Map<number, number[]>(), v = t.col.materia.v; for (const x of s) if (v[x] >= 0) { let l = m.get(v[x]); if (!l) m.set(v[x], (l = [])); l.push(x); }
    return { servem: s, materias: [...m].sort(([a], [b]) => t.col.materia.nomes[a].localeCompare(t.col.materia.nomes[b], "pt-BR")) };
  }, [linhasEm, novas]);
  const pedidas = Math.min(300, Math.max(0, Math.round(Number(n)) || 0)), porMateria = divisao && materias.length > 1 ? (divisao === "igual" ? dividir(pedidas, materias.map(([, l]) => l.length)) : materias.map(([m, l]) => Math.min(l.length, cotas.get(m) ?? 0))) : null;
  const quer = porMateria ? porMateria.reduce((a, b) => a + b, 0) : Math.min(servem.length, pedidas), demais = quer > 300;
  const escolhidas = () => (porMateria ? materias.flatMap(([, l], i) => sortear(l, porMateria[i])) : sortear(servem, quer).sort((a, b) => a - b));
  return (
    <dialog ref={caixa} className="janela" aria-label="Criar simulado" onClose={fechar}>
      <form className="novo" onSubmit={async (e) => { e.preventDefault(); if (ocupado || !quer || demais) return; setOcupado(true); setErro(""); try { const itens = escolhidas().map((x) => { const y = padrao(t, x); return [y.c, y.q] as [string, number]; }); await api.montar(id.current, `Simulado${nome ? `: ${nome}` : ""}`.slice(0, 100), itens, { modo: "simulado", minutos: minutos ? Number(minutos) : null, vista: false }, desconto); criado(id.current); } catch (x) { id.current = crypto.randomUUID(); setErro(String(x)); setOcupado(false); } }}>
        <h2>Criar simulado</h2><p className="suave">O aplicativo sorteia questões desta lista. O resultado só aparece quando você finalizar.</p>
        <div className="dupla">{divisao === "escolher" && porMateria ? <p className="campo">Quantas questões<strong>{quer}</strong></p> : <label>Quantas questões<input type="number" required min={1} max={300} value={n} autoFocus onChange={(e) => setN(e.target.value)} /></label>}<label>Tempo em minutos (opcional)<input type="number" min={1} max={720} value={minutos} onChange={(e) => setMinutos(e.target.value)} /></label></div>
        <div className="dupla">{materias.length > 1 && <label>Matérias<select value={divisao} onChange={(e) => setDivisao(e.target.value as typeof divisao)}><option value="">Sorteio livre</option><option value="igual">Mesma quantidade de cada</option><option value="escolher">Eu digo quantas de cada</option></select></label>}<label>Cada erro desconta<select value={desconto} onChange={(e) => setDesconto(Number(e.target.value))}><option value={0}>Nada</option><option value={0.5}>Meio ponto</option><option value={1}>Um ponto</option></select></label></div>
        {divisao === "escolher" && porMateria && <ul className="cotas">{materias.map(([m, l], i) => <li key={m}><label><span>{t.col.materia.nomes[m]}<small>{l.length.toLocaleString("pt-BR")} disponíveis</small></span><input type="number" min={0} max={Math.min(300, l.length)} value={porMateria[i] || ""} placeholder="0" aria-label={`Quantas de ${t.col.materia.nomes[m]}`} onChange={(e) => setCotas(new Map(cotas).set(m, Math.max(0, Math.round(Number(e.target.value)) || 0)))} /></label></li>)}</ul>}
        <label className="linha"><input type="checkbox" checked={novas} onChange={(e) => setNovas(e.target.checked)} /> Só as que ainda não resolvi</label>
        <p role="status" className="suave">{demais ? "Um simulado tem no máximo 300 questões." : servem.length ? `${plural(servem.length)} disponíveis.${divisao !== "escolher" && quer < Number(n) ? ` O simulado terá ${plural(quer)}.` : ""}` : "Nenhuma questão serve para este simulado."}</p>
        {erro && <p role="alert" className="erro">{erro}</p>}
        <div className="acoes"><button type="button" onClick={() => caixa.current?.close()}>Cancelar</button><button className="principal" disabled={!quer || demais || ocupado}>{ocupado ? "Criando…" : "Começar simulado"}</button></div>
      </form>
    </dialog>);
}

const rascunhos = new Map<string, { letra: string | null; certeza: number | null; riscadas: Set<string>; vezes: number }>(); // escolha ainda nao respondida: continua la ao trocar de pagina
let parado = 0, saiu: number | null = document.hasFocus() ? null : 0; addEventListener("blur", () => { saiu ??= performance.now(); }); addEventListener("focus", () => { if (saiu !== null) parado += performance.now() - saiu; saiu = null; });
/** Relogio que so anda com o aplicativo em uso: o tempo em outro programa nao entra na questao. */
const relogio = () => (saiu ?? performance.now()) - parado;
let ultimaResposta = 0; // na lista, o tempo de uma questao vai da resposta anterior ate a dela
/** O arquivo de questoes mudou: o que estava marcado sem responder podia ser de outra questao. */
export const esquecerRascunhos = () => { rascunhos.clear(); paraRevisar.clear(); grifos.clear(); };
const paraRevisar = new Set<string>(), grifos = new Map<string, Set<number>>(); // marcas desta sessao de estudo
/** Uma questao da lista: escolher, responder e ver o resultado ali mesmo. `aberta`: a que foi errada volta sem mostrar a resposta. */
function Resolver({ marcas, tabela, vistas, verMaterial, verLei, parecidas, onde, provas, filtrar, escondida, esconder, t, q, prova, ordem, apoioVisto, aberta, favorita, favoritar, mudou, abrirProva }: { marcas: (id: string, viva?: Viva | null) => void; tabela: Tabela; vistas: () => number[]; verMaterial: (materia: string) => void; verLei: Props["verLei"]; parecidas: (k: number) => void; onde: Onde | undefined; provas: Lida[]; filtrar: Filtra; escondida: boolean; esconder: (sim: boolean, motivo: string) => Promise<void>; t: Texto; q: number; prova: Lida; ordem: number; apoioVisto: boolean; aberta: boolean; favorita: boolean; favoritar: (sim: boolean) => Promise<void>; mudou: Props["mudou"]; abrirProva: Props["abrirProva"] }) {
  const { caderno, eventos } = prova, vez = useMemo(() => situacoes(prova)(q), [prova]), chaveR = `${caderno.id} ${q}`, guardado = rascunhos.get(chaveR), rascunho = guardado?.vezes === vez.vezes ? guardado : null; // rascunho de antes da ultima resposta nao vale mais
  const [refazendo, setRefazendo] = useState((aberta && vez.vezes > 0 && vez.gabarito !== null) || (!!rascunho?.letra && vez.vezes > 0)), [escolha, setEscolha] = useState<string | null>(rascunho?.letra ?? (refazendo ? null : vez.marcada)), [certeza, setCerteza] = useState<number | null>(rascunho?.certeza ?? null), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState(""), [semLer, setSemLer] = useState(false), [riscadas, setRiscadas] = useState(rascunho?.riscadas ?? new Set<string>());
  const [grifo, setGrifo] = useState(grifos.has(chaveR)), meus = grifos.get(chaveR) ?? new Set<number>(), [, redesenhar] = useState(0), [agora, setAgora] = useState(false); // respondida agora: so ai a correcao se anima
  const revisar = () => { if (!paraRevisar.delete(chaveR)) paraRevisar.add(chaveR); marcas(chaveR); };
  const anotar = (x: { letra?: string | null; certeza?: number | null; riscadas?: Set<string> }) => rascunhos.set(chaveR, { letra: escolha, certeza, riscadas, vezes: vez.vezes, ...x });
  const ids = useRef(new Map<string, string>()), abriu = useRef(relogio()), artigo = useRef<HTMLElement>(null), pagina = t.areas[0]?.[0] ?? 1, vista = vez.vezes > 0 || vez.estado === "anulada", fechada = vista && !refazendo, opc = letrasDe(t, caderno.config);
  const naHora = confereNaHora(eventos), concluida = caderno.concluido || eventos.some((e) => e.tipo === "conclusao"), podeRefazer = vez.conferida && vez.gabarito !== null, chave = temChave(eventos), modo = modoDe(eventos).modo;
  const item = useMemo(() => (vez.conferida ? (concluida ? resultados(caderno.config, eventos).at(-1)?.itens : [...jaVistas(eventos).values()])?.find((i) => i.questao === q) : undefined), [prova]), dito = item && relatos(eventos, { itens: [item] }).get(q);
  /** Mesmo id ate ser aceito: tentar de novo nunca grava duas vezes. */
  const por = (tipo: string, corpo: unknown) => { const k = tipo + JSON.stringify(corpo); if (!ids.current.has(k)) ids.current.set(k, crypto.randomUUID()); return api.registrar(ids.current.get(k)!, caderno.id, tipo, corpo); };
  /** Depois de gravar, falhar ao reler nao e perder a resposta: so falta abrir o resultado. */
  const reler = async () => { setOcupado(true); try { await mudou(prova, await api.eventos(caderno.id)); ids.current.clear(); rascunhos.delete(chaveR); setSemLer(false); setErro(""); setRefazendo(false); setCerteza(null); artigo.current?.focus({ preventScroll: true }); } catch { setSemLer(true); } setOcupado(false); };
  const responder = async () => {
    if (!escolha || ocupado) return; setOcupado(true); setErro(""); setAgora(true);
    try {
      if (!caderno.criadoEm) await api.adotar(caderno.id); // primeira resposta nesta prova do acervo
      if (podeRefazer || concluida) { await por("revisao", { questao: q, letra: escolha, pagina }); ultimaResposta = relogio(); }
      else {
        if (vez.marcada !== escolha || certeza) await por("resposta", { questao: q, letra: escolha, confianca: certeza, pagina });
        const ms = Math.min(600_000, Math.round(relogio() - Math.max(abriu.current, ultimaResposta))); if (vez.marcada === null && ms > 0 && document.hasFocus()) { ultimaResposta = relogio(); await por("tempo", { questao: q, ms }).catch((e) => avisarFalha(`O tempo da questão não foi salvo: ${e}`)); }
        if (naHora) await por("conferida", { questoes: [q] });
      }
    } catch (e) { setErro(String(e)); setOcupado(false); return; }
    await reler();
  };
  const aparece: Viva["estado"] = fechada ? (vez.estado === "certa" || vez.estado === "errada" || vez.estado === "anulada" ? vez.estado : "vazia") : escolha ? "marcada" : "vazia", certaViva = fechada ? vez.gabarito : null;
  // antes de pintar: o cartao nunca mostra por um instante o gabarito de uma tentativa anterior
  useLayoutEffect(() => { marcas(chaveR, { marcada: escolha, certa: certaViva, estado: aparece }); }, [escolha, certaViva, aparece]);
  useLayoutEffect(() => () => marcas(chaveR, null), []);
  if (vez.estado === "reservada") return null; const acertou = vez.estado === "certa", letra = (g: string | null) => (t.ce ? (g === "C" ? "Certo" : "Errado") : g);
  const acoes = <>
        {fechada && podeRefazer && <button className="discreto" onClick={() => { setEscolha(null); setRiscadas(new Set()); setRefazendo(true); }}>Refazer</button>}
        {fechada && t.k && t.materia && <button className="discreto" onClick={() => verMaterial(t.materia!)}>Ver material</button>}
        {fechada && t.k && <button className="discreto" onClick={() => parecidas(t.k!)}>Questões parecidas</button>}
        {fechada && vez.estado === "errada" && <>
          <VirarCartao t={t} caderno={caderno.id} questao={q} gabarito={vez.gabarito} />
          {t.topico && <TreinarConceito t={tabela} topico={t.topico} materia={t.materia} vistas={() => (t.k ? [...vistas(), t.k] : vistas())} abrir={(id) => abrirProva(id)} parecidas={t.k ? () => parecidas(t.k!) : undefined} />}
        </>}
        <button type="button" className="discreto" data-revisar aria-pressed={paraRevisar.has(chaveR)} title="Atalho: M" onClick={revisar}><Icone nome="bandeira" cheio={paraRevisar.has(chaveR)} />{paraRevisar.has(chaveR) ? "Para revisar" : "Revisar depois"}</button>
        <button type="button" className="discreto" aria-pressed={grifo} onClick={() => { if (grifo) grifos.delete(chaveR); else grifos.set(chaveR, meus); setGrifo(!grifo); }}>Marca-texto</button>
  </>;
  return (
    <article ref={artigo} tabIndex={-1} className="q" aria-label={`Questão ${ordem}`} data-estado={vez.estado} data-id={chaveR} data-agora={agora || undefined}>
      <Corpo enunciado={grifo ? <MarcaTexto texto={t.enunciado} meus={meus} mudar={(n) => { grifos.set(chaveR, n); redesenhar((x) => x + 1); }} /> : undefined} t={t} sha={caderno.sha} ordem={ordem} titulo={caderno.config.nome} apoioVisto={apoioVisto} filtrar={filtrar} extra={<><button type="button" className="discreto favorita" aria-pressed={favorita} aria-label="Favorita" title={favorita ? "Tirar das favoritas" : "Marcar como favorita"} onClick={() => void favoritar(!favorita).catch((e) => setErro(String(e)))}><Icone nome="estrela" cheio={favorita} tamanho={20} /></button><MaisOpcoes escondida={escondida} esconder={(s, m) => void esconder(s, m).catch((e) => setErro(String(e)))} prova={caderno.criadoEm ? () => abrirProva(caderno.id, q) : undefined} /></>} />
      {leiAlterada([t.enunciado, ...t.alternativas].join("\n"), t.ano).map((n) => <p key={n} className="lei-alterada" role="note">Atenção: norma alterada após {t.ano} — confira a redação atual: {n}.</p>)}
      <Opcoes opcoes={opc} escolha={escolha} mudar={(l) => { anotar({ letra: l }); setEscolha(l); }} travada={fechada || ocupado || semLer} certa={fechada ? vez.gabarito : null} riscadas={riscadas} riscar={t.ce ? undefined : (l) => { const n = new Set(riscadas); if (!n.delete(l)) n.add(l); anotar({ riscadas: n }); setRiscadas(n); }} />
      <div className="q-baixo">
        {!fechada && !semLer && <><button className="principal" disabled={!escolha || ocupado || (vez.estado === "guardada" && escolha === vez.marcada && !naHora)} onClick={() => void responder()}>{ocupado ? "Gravando…" : erro ? "Tentar de novo" : "Responder"}</button>{escolha && !podeRefazer && !concluida && vez.estado !== "guardada" && <Certeza valor={certeza} mudar={(n) => { anotar({ certeza: n }); setCerteza(n); }} />}{refazendo && <span className="suave menor">Você já resolveu esta. O resultado conta como repetida.</span>}</>}
        {semLer && <><p className="visto">Sua resposta foi gravada, mas o resultado não abriu.</p><button disabled={ocupado} onClick={() => void reler()}>Abrir resultado</button></>}
        <div role="status">{fechada ? <p className={`visto ${vez.estado === "anulada" ? "" : acertou ? "bom" : "ruim"}`}>{vez.estado === "anulada" ? "Questão anulada" : acertou ? "Você acertou" : `Você errou. A resposta certa é ${letra(vez.gabarito)}`}</p>
          : vez.estado === "guardada" && escolha === vez.marcada && !naHora ? <p className="visto">{chave || concluida ? `Resposta guardada. ${modo === "treinamento" ? "O resultado sai a cada bloco de 10, na prova." : "O resultado sai ao finalizar a prova."}` : "Resposta guardada. Falta o gabarito para corrigir."}</p> : null}</div>
        {vez.estado === "guardada" && escolha === vez.marcada && !naHora && <button onClick={() => abrirProva(caderno.id, q)}>{chave ? "Abrir a prova" : "Colar gabarito"}</button>}
        {fechada && acertou && (onde?.total1 ? !onde.certas1 : vez.primeira === false) && <span className="suave menor">Na primeira vez, você errou.</span>}
        {!fechada && acoes}
      </div>
      {fechada && <Entenda t={t} caderno={caderno.id} q={q} gabarito={vez.gabarito} errada={vez.estado === "errada"} verLei={verLei} verMaterial={verMaterial} />}
      {fechada && vez.vezes > 0 && <Historico prova={prova} q={q} provas={provas} />}
      {fechada && item && item.gabarito !== null && <PorQue key={`${q}${item.gabarito}`} i={item} atual={dito} salvar={async (x, id) => { await api.registrar(id, caderno.id, "relato", x); await api.eventos(caderno.id).then((e) => mudou(prova, e), () => {}); }} />}
      {fechada && <div className="q-baixo q-acoes">{acoes}</div>}
      {erro && <p role="alert" className="erro">Não foi gravado: {erro}</p>}
    </article>
  );
}

/** Menu pequeno da questao. Esconder tem volta: nada e apagado. */
function MaisOpcoes({ escondida, esconder, prova }: { escondida: boolean; esconder: (sim: boolean, motivo: string) => void; prova?: () => void }) {
  const caixa = useRef<HTMLDetailsElement>(null), [aberto, setAberto] = useState(false), fechar = () => { if (caixa.current) caixa.current.open = false; };
  useEffect(() => { if (!aberto) return; const f = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) fechar(); }; addEventListener("pointerdown", f); return () => removeEventListener("pointerdown", f); }, [aberto]);
  return <details ref={caixa} className="opcoes-q" onToggle={(e) => setAberto(e.currentTarget.open)} onKeyDown={(e) => { if (e.key === "Escape") { fechar(); caixa.current?.querySelector("summary")?.focus(); } }}><summary aria-label="Mais opções da questão" title="Mais opções"><Icone nome="mais" tamanho={20} /></summary><div className="menu">
    {prova && <button type="button" onClick={prova}>Abrir a prova inteira</button>}
    {escondida ? <button type="button" onClick={() => { fechar(); esconder(false, ""); }}>Mostrar de novo na lista</button> : <><p className="suave menor">Esconder da lista porque</p>{MOTIVOS.map(([v, n]) => <button type="button" key={v} onClick={() => { fechar(); esconder(true, v); }}>{n}</button>)}</>}
  </div></details>;
}
/** Todas as tentativas desta questao, em qualquer prova onde ela aparece. So existe depois de conferir. */
function Historico({ prova, q, provas }: { prova: Lida; q: number; provas: Lida[] }) {
  const [abre, setAbre] = useState(false), l = useMemo(() => (abre ? historico(prova, q, provas) : []), [abre, prova, provas]);
  return <details className="menor" onToggle={(e) => setAbre(e.currentTarget.open)}><summary>Meu histórico</summary><ol className="historico">{l.map((x, i) => <li key={i}><time dateTime={x.quando}>{new Date(x.quando).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })}</time><span>{x.primeira ? "Primeira vez" : "Repetida"}</span><b className={x.certa ? "sim" : "nao"}>{x.certa ? "Acertou" : x.marcada ? "Errou" : "Em branco"}</b></li>)}</ol></details>;
}
