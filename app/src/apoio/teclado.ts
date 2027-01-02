import { useEffect } from "react";
import { atalhoProva } from "../nucleo/marcaTexto.ts";
/** A questao em que a pessoa esta: a que tem o foco, se aparece na janela; senao, a primeira que passa do alto. O cartao-resposta usa a mesma regra, para destacar sempre a que o teclado vai responder. */
export function questaoAtual() {
  const l = [...document.querySelectorAll<HTMLElement>("article.q")], a = document.activeElement?.closest<HTMLElement>("article.q"), r = a?.getBoundingClientRect();
  return a && r && r.bottom > 0 && r.top < innerHeight ? a : (l.find((x) => x.getBoundingClientRect().bottom > innerHeight * 0.3) ?? null);
}
/** Atalhos nas telas com uma questao abaixo da outra: J e K (ou setas) trocam de questao, as letras (ou 1 a 5) escolhem, Enter responde, S marca favorita, F modo foco, R risca, M marca para revisao, ? mostra a ajuda.
 *  Usa os mesmos botoes da tela, entao nada passa por cima das regras deles. */
export function useTeclado() {
  useEffect(() => {
    const ativa = questaoAtual;
    const f = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented || document.querySelector("dialog[open]") || t.closest("textarea, select, .caixa, .menu, input:not([type=radio])")) return;
      const k = e.key.toLowerCase();
      if (k === "/") { const b = document.querySelector<HTMLInputElement>(".busca input"); if (b) { e.preventDefault(); b.focus(); } return; }
      if (k === "?") { const b = document.querySelector<HTMLButtonElement>("[data-atalhos]"); if (b) { e.preventDefault(); b.click(); } return; }
      const a = atalhoProva(k);
      if (a === "foco") { const b = document.querySelector<HTMLButtonElement>("[data-foco]"); if (b) { e.preventDefault(); b.click(); } return; }
      const q = ativa(); if (!q) return;
      if (a === "revisar") { const b = q.querySelector<HTMLButtonElement>("button[data-revisar]"); if (b) { e.preventDefault(); b.click(); } return; }
      if (a === "riscar") { const b = (t.closest("label") ?? q.querySelector(".alternativas input:checked")?.closest("label"))?.querySelector<HTMLButtonElement>(".riscar"); if (b) { e.preventDefault(); b.click(); } return; }
      if (k === "s") { const b = q.querySelector<HTMLButtonElement>(".favorita"); if (b) { e.preventDefault(); b.click(); } return; }
      if (k === "j" || k === "k" || a === "proxima" || a === "anterior") { const l = [...document.querySelectorAll<HTMLElement>("article.q")], i = l.indexOf(q), dentro = q.contains(document.activeElement), n = dentro ? l[i + (k === "j" || a === "proxima" ? 1 : -1)] : q; if (n) { e.preventDefault(); n.focus({ preventScroll: true }); n.scrollIntoView({ block: "start" }); } return; }
      if (k === "enter") { if (t.closest("button, summary, a")) return; const b = q.querySelector<HTMLButtonElement>(".q-baixo .principal:not(:disabled)"); if (b) { e.preventDefault(); b.click(); } return; }
      const i = "12345".indexOf(k), op = [...q.querySelectorAll<HTMLInputElement>(".alternativas:not(:disabled) input")], r = k.length !== 1 ? undefined : i >= 0 ? op[i] : op.find((x) => x.value.toLowerCase() === k);
      if (r) { e.preventDefault(); r.click(); r.focus({ preventScroll: true }); }
    };
    addEventListener("keydown", f); return () => removeEventListener("keydown", f);
  }, []);
}
