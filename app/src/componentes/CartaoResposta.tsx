import { useEffect, useRef, useState } from "react";
import { questaoAtual } from "../apoio/teclado.ts";
import { Icone } from "./Icone.tsx";

/** O que a questao mostra neste momento. `certa` so vem depois de conferida: o cartao nunca adianta a resposta. */
export type Viva = { marcada: string | null; certa: string | null; estado: "vazia" | "marcada" | "certa" | "errada" | "anulada" };
export type ItemCartao = Viva & { id: string; ordem: number; letras: string[]; revisar: boolean };

const DITO: Record<Viva["estado"], string> = { vazia: "em branco", marcada: "marcada", certa: "certa", errada: "errada", anulada: "anulada" };
const questoes = () => [...document.querySelectorAll<HTMLElement>("article.q[data-id]")];

/** Cartao-resposta das questoes da pagina. Cada linha leva a questao; no celular vira uma tira de numeros. */
export function CartaoResposta({ itens, foco, mudarFoco }: { itens: ItemCartao[]; foco: boolean; mudarFoco: () => void }) {
  const [aqui, setAqui] = useState(""), tira = useRef<HTMLDivElement>(null), chave = itens.map((i) => i.id).join("\n");
  useEffect(() => {
    let quadro = 0; const ver = () => { quadro = 0; setAqui(questaoAtual()?.dataset.id ?? ""); }, f = () => { quadro ||= requestAnimationFrame(ver); };
    f(); addEventListener("scroll", f, { passive: true }); addEventListener("resize", f); addEventListener("focusin", f); return () => { cancelAnimationFrame(quadro); removeEventListener("scroll", f); removeEventListener("resize", f); removeEventListener("focusin", f); };
  }, [chave, itens.length]);
  useEffect(() => { const t = tira.current, b = t?.querySelector("[aria-current]"); if (t && b && t.scrollWidth > t.clientWidth) { const x = b.getBoundingClientRect(), y = t.getBoundingClientRect(); t.scrollTo({ left: t.scrollLeft + x.left - y.left - (y.width - x.width) / 2 }); } }, [aqui]);
  const ir = (id: string) => { const q = questoes().find((x) => x.dataset.id === id); q?.focus({ preventScroll: true }); q?.scrollIntoView({ block: "start" }); };
  return (
    <section className="cartao-resposta" aria-labelledby="t-cartao">
      <h2 id="t-cartao">Cartão-resposta</h2>
      <div className="marcacoes" role="group" aria-label="Questões desta página" ref={tira}>{itens.map((i) => { const dito = `Questão ${i.ordem}: ${DITO[i.estado]}${i.marcada ? `, você marcou ${i.marcada}` : ""}${i.certa && i.certa !== i.marcada ? `, a certa é ${i.certa}` : ""}${i.revisar ? ", marcada para revisão" : ""}`;
        return <button type="button" key={i.id} data-estado={i.estado} data-revisar={i.revisar || undefined} aria-current={i.id === aqui ? "true" : undefined} aria-label={dito} title={dito} onClick={() => ir(i.id)}>
          <b>{String(i.ordem).padStart(2, "0")}</b><span aria-hidden="true">{i.letras.map((l) => <s key={l} className={`${i.marcada === l ? "cheia" : ""}${i.certa === l ? " e-certa" : ""}`}>{l}</s>)}</span>{i.revisar && <Icone nome="bandeira" cheio tamanho={12} />}</button>; })}</div>
      <button type="button" className="modo-foco" data-foco aria-pressed={foco} title="Atalho: F" onClick={mudarFoco}>{foco ? "Sair do modo foco" : "Modo foco"}</button>
    </section>);
}
