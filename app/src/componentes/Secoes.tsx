import { useEffect, useRef, useState, type ReactNode } from "react";

/** Secoes longas com indice ao lado. Os nomes saem dos titulos, entao o indice nunca fica diferente da tela. */
export function Secoes({ children }: { children: ReactNode }) {
  const corpo = useRef<HTMLDivElement>(null), [nomes, setNomes] = useState<string[]>([]), [atual, setAtual] = useState(0), pedida = useRef(0);
  const partes = () => [...(corpo.current?.children ?? [])] as HTMLElement[];
  useEffect(() => { const l = partes().map((x) => x.querySelector("h2, summary")?.textContent ?? ""); if (l.join("\n") !== nomes.join("\n")) setNomes(l); });
  useEffect(() => {
    const f = () => { if (performance.now() < pedida.current) return; const l = partes(), fim = innerHeight + scrollY >= document.documentElement.scrollHeight - 4; setAtual(fim && scrollY > 0 ? l.length - 1 : Math.max(0, l.findLastIndex((x) => x.getBoundingClientRect().top < innerHeight * 0.35))); };
    addEventListener("scroll", f, { passive: true }); return () => removeEventListener("scroll", f);
  }, []);
  const ir = (i: number) => {
    const x = partes()[i], t = x?.querySelector<HTMLElement>("h2, summary"); if (!x || !t) return;
    setAtual(i); pedida.current = performance.now() + 900; // o item clicado continua marcado, mesmo sem espaco para rolar ate ele
    if (t.tagName === "H2") t.tabIndex = -1; t.focus({ preventScroll: true }); x.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <div className="com-indice">
      <nav className="indice" aria-label="Seções desta tela">{nomes.map((n, i) => <button type="button" key={n} aria-current={i === atual ? "true" : undefined} onClick={() => ir(i)}>{n}</button>)}</nav>
      <div className="secoes" ref={corpo}>{children}</div>
    </div>);
}
