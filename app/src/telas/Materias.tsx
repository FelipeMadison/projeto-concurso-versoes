import { Icone } from "../componentes/Icone.tsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../apoio/api.ts";
import type { Resultado } from "../nucleo/estado.ts";
import { conferir, faixas, geral, igual, MINIMO, porMateria, SEM } from "../nucleo/materias.ts";
import type { Config, Faixa, Lida } from "../nucleo/tipos.ts";
import type { Panorama } from "../nucleo/evolucao.ts";
import { porCampo, type Campo, type Quadro, type Tabela } from "../nucleo/tabela.ts";

const porcento = (x: number) => x.toLocaleString("pt-BR", { style: "percent", maximumFractionDigits: 0 });
type Linha = { k: number; nome: string; de: string; ate: string };

export function FormMaterias({ c, atuais, cancelar, salvar, mudou }: { c: Config; atuais: Faixa[]; cancelar: () => void; salvar: (f: Faixa[], id: string) => Promise<void>; mudou: (sim: boolean) => void }) {
  const k = useRef(0), [linhas, setLinhas] = useState<Linha[]>(() => (atuais.length ? atuais : [{ nome: "", de: c.primeira, ate: "" }]).map((f) => ({ k: k.current++, nome: f.nome, de: String(f.de), ate: String(f.ate) })));
  const [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false), [nomes, setNomes] = useState<string[]>([]), nova = useRef<HTMLInputElement>(null), somar = useRef<HTMLButtonElement>(null);
  const texto = JSON.stringify(linhas), inicio = useRef(texto), id = useMemo(() => crypto.randomUUID(), [texto]), lido = conferir(c, linhas);
  const sobra = "erro" in lido ? 0 : c.quantidade - lido.faixas.reduce((n, f) => n + f.ate - f.de + 1, 0);
  useEffect(() => { mudou(texto !== inicio.current); }, [texto]);
  useEffect(() => () => mudou(false), []);
  const focar = useRef(true); useEffect(() => { if (focar.current) nova.current?.focus(); focar.current = false; }, [linhas.length]); // ao abrir e ao adicionar
  useEffect(() => { // nomes ja usados em outras provas, para escrever igual; sem eles o formulario funciona do mesmo jeito
    let vivo = true;
    void (async () => { const m = new Map<string, string>(); for (const p of await api.listar()) for (const f of faixas(await api.eventos(p.id))) if (!m.has(igual(f.nome))) m.set(igual(f.nome), f.nome); if (vivo) setNomes([...m.values()].sort((a, b) => a.localeCompare(b, "pt-BR"))); })().catch(() => {});
    return () => { vivo = false; };
  }, []);
  const muda = (i: number, x: Partial<Linha>) => { setErro(""); setLinhas((l) => l.map((y, j) => (j === i ? { ...y, ...x } : y))); };
  return (
    <form className="materias" onSubmit={async (e) => {
      e.preventDefault(); if (ocupado) return; if ("erro" in lido) { setErro(lido.erro); return; }
      if (JSON.stringify(lido.faixas) === JSON.stringify(atuais)) return cancelar();
      setOcupado(true); setErro(""); try { await salvar(lido.faixas, id); } catch (x) { setErro(String(x)); setOcupado(false); }
    }}>
      <h2>Matérias</h2><p>Informe quais questões são de cada matéria. A divisão costuma estar no edital ou na capa da prova.</p>
      <datalist id="nomes-materias">{nomes.map((n) => <option key={n} value={n} />)}</datalist>
      <fieldset disabled={ocupado}><legend className="oculto">Matérias da prova</legend>
        <div className="cab" aria-hidden="true"><span>Matéria</span><span>Da</span><span>Até</span></div>
        {linhas.map((l, i) => <div className="faixa-materia" key={l.k}>
          <input ref={i === linhas.length - 1 ? nova : undefined} aria-label={`Nome da matéria ${i + 1}`} list="nomes-materias" maxLength={80} value={l.nome} onChange={(e) => muda(i, { nome: e.target.value })} />
          <input aria-label={`Primeira questão da matéria ${i + 1}`} inputMode="numeric" value={l.de} onChange={(e) => muda(i, { de: e.target.value })} />
          <input aria-label={`Última questão da matéria ${i + 1}`} inputMode="numeric" value={l.ate} onChange={(e) => muda(i, { ate: e.target.value })} />
          <button type="button" aria-label={`Remover ${l.nome.trim() || `a matéria ${i + 1}`}`} onClick={() => { setErro(""); setLinhas(linhas.filter((_, j) => j !== i)); somar.current?.focus(); }}><Icone nome="fechar" tamanho={16} /></button>
        </div>)}
        <button ref={somar} type="button" disabled={linhas.length >= 60} onClick={() => { focar.current = true; const n = Math.max(c.primeira - 1, ...linhas.map((l) => Number(l.ate) || 0)) + 1; setLinhas([...linhas, { k: k.current++, nome: "", de: n < c.primeira + c.quantidade ? String(n) : "", ate: "" }]); }}>Adicionar matéria</button>
      </fieldset>
      {sobra > 0 && sobra < c.quantidade && <p className="suave" role="status">{sobra === 1 ? "1 questão fica" : `${sobra} questões ficam`} sem matéria.</p>}
      {erro && <p role="alert" className="erro">{erro}</p>}
      <div className="acoes"><button type="button" onClick={cancelar} disabled={ocupado}>Cancelar</button><button className="principal" disabled={ocupado}>Salvar</button></div>
    </form>
  );
}

export function TabelaProva({ f, r }: { f: Faixa[]; r: Resultado }) {
  const l = porMateria(f, r), anuladas = r.contagem.anulada > 0; if (!l.length) return null;
  return (
    <table className="tabela"><caption>Por matéria</caption>
      <thead><tr><th scope="col">Matéria</th><th scope="col">Certas</th><th scope="col">Erradas</th><th scope="col">Branco</th>{anuladas && <th scope="col">Anul.</th>}</tr></thead>
      <tbody>{l.map((x) => <tr key={igual(x.nome)}><th scope="row">{x.nome}</th><td>{x.acerto}</td><td>{x.erro}</td><td>{x.branco}</td>{anuladas && <td>{x.anulada}</td>}</tr>)}</tbody>
    </table>);
}

export function PorMateria({ provas, resolver }: { provas: Lida[]; resolver: (materia: string) => void }) {
  const p = provas.filter((x) => x.caderno.concluido || x.eventos.some((e) => e.tipo === "conferida")); if (!p.length) return <section className="cartao"><h2>Por matéria</h2><p>Resolva algumas questões para ver aqui os acertos de cada matéria.</p></section>;
  if (!p.some((x) => faixas(x.eventos).some((f) => igual(f.nome) !== igual(SEM)))) return <section className="cartao"><h2>Por matéria</h2><p>As questões que você resolveu ainda não têm matéria. Abra uma prova sua e escolha Dividir em matérias.</p></section>;
  return (
    <section className="cartao"><h2>Por matéria</h2><p className="suave">A matéria com menor acerto vem primeiro. As que ainda têm poucas questões ficam no fim.</p>
      <table className="tabela"><thead><tr><th scope="col">Matéria</th><th scope="col">Primeira vez</th><th scope="col">Acerto provável</th><th scope="col">Repetidas</th><th><span className="oculto">Resolver</span></th></tr></thead>
        <tbody>{geral(p.map((x) => ({ sha: x.caderno.sha, config: x.caderno.config, eventos: x.eventos, iguais: x.iguais }))).map((x) => <tr key={igual(x.nome)}><th scope="row">{x.nome}</th><td>{x.total ? `${x.certas} de ${x.total}` : "Nenhuma"}</td><td>{x.margem ? <span className="faixa-acerto"><span>{porcento(x.margem[0])} a {porcento(x.margem[1])}</span><i aria-hidden="true"><b style={{ left: `${100 * x.margem[0]}%`, right: `${100 - 100 * x.margem[1]}%` }} /></i></span> : <span className="suave">Poucas questões</span>}</td><td>{x.repetidas ? `${x.repetidasCertas} de ${x.repetidas}` : "Nenhuma"}</td><td>{x.nome !== SEM && <button className="discreto menor" aria-label={`Resolver questões de ${x.nome}`} onClick={() => resolver(x.nome)}>Resolver</button>}</td></tr>)}</tbody></table>
      <details><summary>Como ler esta tabela</summary><p className="suave">O acerto provável é uma faixa, porque poucas questões não mostram tudo. Ele só aparece a partir de {MINIMO} questões vistas pela primeira vez. Em branco conta como não acertada e anulada não conta. Revisões, provas refeitas e provas que você já conhecia ficam em Repetidas.</p></details>
    </section>);
}

const n = (x: number) => x.toLocaleString("pt-BR"), diaMes = (d: string) => new Date(d + "T12:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
/** Numeros gerais e questoes por semana. As barras mostram quantidade; o acerto vem escrito, para nao comparar semanas com poucas questoes pela altura. */
export function Evolucao({ p }: { p: Panorama }) {
  const maior = Math.max(1, ...p.semanas.map((s) => s.novas + s.repetidas)), cada = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((x) => maior / x <= 14) ?? 1000, bolhas = (q: number, classe: string) => Array.from({ length: Math.ceil(q / cada) }, (_, i) => <i key={classe + i} className={classe} />);
  return (
    <section className="cartao"><h2>Visão geral</h2>
      <dl><div><dt>Questões novas</dt><dd>{n(p.novas)}</dd></div><div><dt>Acerto na primeira vez</dt><dd>{p.novas ? porcento(p.certas / p.novas) : "–"}</dd></div><div><dt>Repetidas</dt><dd>{n(p.repetidas)}</dd></div><div><dt>Hoje</dt><dd>{n(p.hoje)}</dd></div><div><dt>Dias com estudo em 4 semanas</dt><dd>{p.dias}</dd></div></dl>
      <h3>Questões por semana</h3>
      <div className="semanas" aria-hidden="true">{p.semanas.map((s) => { const t = s.novas + s.repetidas; return <div key={s.de} title={`Semana de ${diaMes(s.de)}: ${s.novas} novas, ${s.certas} certas na primeira vez, ${s.repetidas} repetidas`}><small>{t || ""}</small><span>{bolhas(s.repetidas, "rep")}{bolhas(s.novas, "nov")}</span><small>{diaMes(s.de)}</small></div>; })}</div>
      <p className="legenda" aria-hidden="true"><span><i className="nov" /> Novas</span><span><i className="rep" /> Repetidas</span><span>1 bolha = {cada === 1 ? "1 questão" : `até ${cada} questões`}</span></p>
      <details><summary>Ver em tabela</summary><table className="tabela"><thead><tr><th scope="col">Semana de</th><th scope="col">Novas</th><th scope="col">Certas na primeira vez</th><th scope="col">Repetidas</th></tr></thead><tbody>{[...p.semanas].reverse().map((s) => <tr key={s.de}><th scope="row">{diaMes(s.de)}</th><td>{n(s.novas)}</td><td>{s.novas ? `${n(s.certas)} (${porcento(s.certas / s.novas)})` : "–"}</td><td>{n(s.repetidas)}</td></tr>)}</tbody></table></details>
    </section>);
}
const GRUPOS: [Campo, string][] = [["banca", "Banca"], ["colecao", "Tipo de prova"], ["formato", "Formato"], ["ano", "Ano"]];
export function PorGrupo({ t, quadro, resolver }: { t: Tabela; quadro: Quadro; resolver: (c: Campo, v: string) => void }) {
  const [c, setC] = useState<Campo>("banca"), l = porCampo(t, quadro, c); if (!quadro.onde.size) return null;
  return (
    <section className="cartao"><h2>Outras divisões</h2>
      <div className="estados" role="group" aria-label="Dividir por">{GRUPOS.map(([v, nome]) => <button key={v} aria-pressed={c === v} onClick={() => setC(v)}>{nome}</button>)}</div>
      {l.length ? <table className="tabela"><thead><tr><th scope="col">{GRUPOS.find(([v]) => v === c)![1]}</th><th scope="col">Primeira vez</th><th scope="col">Repetidas</th><th><span className="oculto">Resolver</span></th></tr></thead>
        <tbody>{l.map((x) => <tr key={x.nome}><th scope="row">{x.nome}</th><td>{x.total ? `${x.certas} de ${x.total}` : "Nenhuma"}</td><td>{x.repetidas ? `${x.repetidasCertas} de ${x.repetidas}` : "Nenhuma"}</td><td><button className="discreto menor" aria-label={`Resolver questões de ${x.nome}`} onClick={() => resolver(c, x.nome)}>Resolver</button></td></tr>)}</tbody></table> : <p className="suave">As questões que você resolveu não têm essa informação.</p>}
    </section>);
}
