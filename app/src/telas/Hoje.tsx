import { useRef, useState } from "react";
import { api } from "../apoio/api.ts";
import { guardar, PADRAO, planejar, rotinaDe, somaDias, type Etapa, type Lista } from "../nucleo/hoje.ts";
import type { Geral, Lida, Rotina } from "../nucleo/tipos.ts";
import { agendamento, ajustesDoDia } from "../apoio/guarda.ts";
import { agenda as agendaCartoes } from "../nucleo/cartoes.ts";

const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"], OBJETIVOS: [Rotina["objetivo"], string][] = [["edital", "Um concurso com edital"], ["base", "Construir uma base"], ["descobrir", "Ainda estou escolhendo"]];
const horas = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);

export function FormRotina({ atual, salvar, cancelar }: { atual: Rotina | null; salvar: (r: Rotina) => Promise<void>; cancelar: () => void }) {
  const [r, setR] = useState<Rotina>(atual ?? { ...PADRAO, dias: [1, 2, 3, 4, 5] }), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false);
  return (
    <form className="novo cartao" onSubmit={async (e) => { e.preventDefault(); if (ocupado) return; setOcupado(true); setErro(""); try { await salvar({ ...r, nome: r.nome.replace(/\s+/g, " ").trim() }); } catch (x) { setErro(String(x)); setOcupado(false); } }}>
      {!atual && <h2>Quando você pode estudar?</h2>}
      <label>Objetivo<select value={r.objetivo} onChange={(e) => setR({ ...r, objetivo: e.target.value as Rotina["objetivo"] })}>{OBJETIVOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
      {r.objetivo === "edital" && <label>Nome do concurso (opcional)<input maxLength={120} value={r.nome} onChange={(e) => setR({ ...r, nome: e.target.value })} /></label>}
      <fieldset className="dias"><legend>Dias de estudo</legend><div>{DIAS.map((d, i) => <label key={d} className="escolha"><input type="checkbox" checked={r.dias.includes(i)} onChange={(e) => setR({ ...r, dias: e.target.checked ? [...r.dias, i].sort() : r.dias.filter((x) => x !== i) })} /><span>{d}</span></label>)}</div></fieldset>
      <label>Minutos por dia<input type="number" required min={10} max={720} step={5} value={r.minutos || ""} onChange={(e) => setR({ ...r, minutos: Number(e.target.value) })} /></label>
      {erro && <p role="alert" className="erro">{erro}</p>}
      <div className="acoes"><button type="button" onClick={cancelar} disabled={ocupado}>{atual ? "Cancelar" : "Agora não"}</button><button className="principal" disabled={ocupado}>Salvar</button></div>
    </form>);
}

/** O plano em bolhas do cartao-resposta: cada bolha vale alguns minutos, na ordem das atividades. */
function Bolhas({ l }: { l: Etapa[] }) {
  const total = l.reduce((n, e) => n + e.minutos, 0), cada = [5, 10, 15, 30].find((x) => total / x <= 30) ?? 60; if (!total) return null; let k = 0;
  return <div className="bolhas" aria-hidden="true"><div>{l.map((e, i) => <span key={e.id} className={`b${Math.min(i, 2)}`} title={e.titulo}>{Array.from({ length: Math.max(1, Math.round(e.minutos / cada)) }, (_, j) => <i key={j} style={{ "--k": Math.min(k++, 30) } as React.CSSProperties} />)}</span>)}</div><small>1 bolha = {horas(cada)}</small></div>;
}

export function Hoje({ provas, gerais, gravado, fazer, lista }: { lista: Lista; provas: Lida[]; gerais: Geral[]; gravado: (e: Geral) => void; fazer: (e: Etapa) => void }) {
  const rotina = rotinaDe(gerais), [editar, setEditar] = useState(!rotina && !gerais.length && !provas.length), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false);
  const envio = useRef<{ chave: string; id: string } | null>(null);
  const p = planejar(provas, gerais, new Date(), lista, ajustesDoDia(agendaCartoes(gerais, undefined, undefined, agendamento().importados))), aFazer = p.etapas.filter((e) => !e.feita);
  const gravar = async (tipo: Geral["tipo"], corpo: unknown) => { const chave = tipo + JSON.stringify(corpo); if (envio.current?.chave !== chave) envio.current = { chave, id: crypto.randomUUID() }; const e = await api.registrarGeral(envio.current.id, tipo, corpo); envio.current = null; gravado(e); }; // o mesmo pedido repetido leva o mesmo id
  const tentar = async (f: () => Promise<void>) => { if (ocupado) return; setOcupado(true); setErro(""); try { await f(); } catch (e) { setErro(String(e)); } setOcupado(false); };
  const plano = (etapas = p.etapas, puladas = p.puladas, minutos = p.minutos) => tentar(() => gravar("plano", guardar(p, etapas, puladas, minutos)));
  const trocar = (a: Etapa, b: Etapa) => void plano(p.etapas.map((x) => (x === a ? b : x === b ? a : x)));
  const feita = (e: Etapa, sim: boolean) => tentar(() => gravar("feita", { dia: p.dia, etapa: e.id, feita: sim, titulo: e.titulo, minutos: e.minutos }));
  if (editar) return <><h1>{rotina ? "Sua rotina" : "Comece por aqui"}</h1><FormRotina atual={rotina} cancelar={() => setEditar(false)} salvar={async (r) => { await gravar("rotina", r); setEditar(false); }} /></>;
  const cartao = (e: Etapa) => {
    const i = aFazer.indexOf(e), ant = aFazer[i - 1], seg = aFazer[i + 1], destaque = e === aFazer[0], teoria = e.tipo === "teoria";
    return (
      <li key={e.id} className={destaque ? "destaque" : ""}>
        <span className="ordem-etapa" aria-hidden="true">{i + 1}</span>
        <div className="texto"><strong>{e.titulo}</strong><p>{e.motivo}</p></div>
        {e.tipo !== "adicionar" && <span className="minutos">{e.minutos < 60 ? <><b>{e.minutos}</b> min</> : <b>{horas(e.minutos)}</b>}</span>}
        <button className={destaque ? "principal" : ""} disabled={ocupado} aria-label={e.tipo === "adicionar" ? undefined : `${teoria ? "Já estudei" : "Começar"}: ${e.titulo}`} onClick={() => (teoria ? void feita(e, true) : fazer(e))}>{e.tipo === "adicionar" ? "Adicionar prova em PDF" : teoria ? "Já estudei" : "Começar"}</button>
        {e.tipo !== "adicionar" && <details className="ajustar"><summary>Ajustar</summary><div>
          {!teoria && <button disabled={ocupado} onClick={() => void feita(e, true)}>Marcar como feita</button>}
          {ant && <button disabled={ocupado} onClick={() => trocar(e, ant)}>Fazer antes</button>}{seg && <button disabled={ocupado} onClick={() => trocar(e, seg)}>Fazer depois</button>}
          <button disabled={ocupado || e.minutos <= 5} onClick={() => void plano(p.etapas.map((x) => (x === e ? { ...x, minutos: Math.max(5, x.minutos - 5) } : x)))}>Menos 5 min</button><button disabled={ocupado || e.minutos >= 240} onClick={() => void plano(p.etapas.map((x) => (x === e ? { ...x, minutos: x.minutos + 5 } : x)), p.puladas, Math.min(720, Math.max(p.minutos, p.etapas.reduce((n, x) => n + x.minutos, 5))))}>Mais 5 min</button>
          {e.tipo === "simulado" ? <><button disabled={ocupado} onClick={() => void tentar(() => gravar("avaliacao", { caderno: e.caderno, acao: "adiar", ate: somaDias(p.dia, 3) }))}>Adiar 3 dias</button><button disabled={ocupado} onClick={() => void tentar(() => gravar("avaliacao", { caderno: e.caderno, acao: "adiar", ate: somaDias(p.dia, 7) }))}>Adiar 7 dias</button><button disabled={ocupado} onClick={() => void tentar(() => gravar("avaliacao", { caderno: e.caderno, acao: "recusar", ate: somaDias(p.dia, 28) }))}>Não quero este simulado</button></>
            : <button disabled={ocupado} onClick={() => void plano(p.etapas.filter((x) => x !== e), [...p.puladas, e])}>Pular hoje</button>}
        </div></details>}
      </li>);
  };
  const feitas = p.etapas.filter((e) => e.feita);
  return (
    <>
      <div className="titulo"><div><h1>Hoje</h1><p>{new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}{rotina?.nome && ` · ${rotina.nome}`}{aFazer.length > 0 && aFazer[0].tipo !== "adicionar" && ` · ${horas(aFazer.reduce((n, e) => n + e.minutos, 0))} em ${aFazer.length} ${aFazer.length === 1 ? "atividade" : "atividades"}`}</p></div>
        <div className="tempo"><label>Tempo <select value={p.minutos} disabled={ocupado} onChange={(e) => void tentar(() => gravar("plano", { dia: p.dia, minutos: Number(e.target.value), etapas: [], puladas: p.puladas.map((x) => x.id) }))}>{[...new Set([10, 25, 45, 60, 90, 120, 180, 240, p.minutos])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{horas(m)}</option>)}</select></label><button className="discreto" onClick={() => setEditar(true)}>{rotina ? "Mudar rotina" : "Definir rotina"}</button></div></div>
      {erro && <p role="alert" className="erro">{erro}</p>}
      {!aFazer.length && <div className="cartao"><p>{feitas.length ? "Você terminou o plano de hoje. Se quiser continuar, aumente o tempo." : "Nada no plano de hoje. Você pode trazer de volta o que pulou."}</p></div>}
      <div className="plano">{aFazer.some((e) => e.tipo !== "adicionar") && <Bolhas l={aFazer.filter((e) => e.tipo !== "adicionar")} />}
      <ol className="etapas">{aFazer.map(cartao)}{feitas.map((e) => <li key={e.id} className="feita"><strong>{e.titulo}</strong><button className="discreto" disabled={ocupado} onClick={() => void feita(e, false)}>Desfazer</button></li>)}</ol></div>
      {p.puladas.length > 0 && <section className="puladas"><h2>Puladas hoje</h2><ul>{p.puladas.map((e) => <li key={e.id}>{e.titulo} <button className="discreto" disabled={ocupado} onClick={() => void plano([...p.etapas, e], p.puladas.filter((x) => x !== e))}>Trazer de volta</button></li>)}</ul></section>}
    </>);
}
