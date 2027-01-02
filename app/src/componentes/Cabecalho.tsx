import { useEffect, useRef } from "react";
import { Icone } from "./Icone.tsx";
import { Logo } from "./Logo.tsx";

const calmo = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Topo do aplicativo: as areas em dois grupos e Ajustes a parte. Em janela estreita, as areas rolam de lado numa segunda linha. */
export function Cabecalho<A extends string>({ grupos, ajustes, atual, abrir }: { grupos: [string, [A, string][]][]; ajustes: A; atual: A; abrir: (a: A) => void }) {
  const rolo = useRef<HTMLDivElement>(null), primeira = useRef(true);
  // encolhe ao descer. As duas alturas diferentes evitam o vai e vem quando a propria mudanca mexe na rolagem
  useEffect(() => { const c = document.documentElement.classList, f = () => { if (scrollY > 72) c.add("rolou"); else if (scrollY < 8) c.remove("rolou"); }; f(); addEventListener("scroll", f, { passive: true }); return () => { removeEventListener("scroll", f); c.remove("rolou"); }; }, []);
  useEffect(() => { const r = rolo.current, b = r?.querySelector("[aria-current]"); if (r && b && r.scrollWidth > r.clientWidth) { const x = b.getBoundingClientRect(), y = r.getBoundingClientRect(); r.scrollTo({ left: r.scrollLeft + x.left - y.left - (y.width - x.width) / 2, behavior: primeira.current || calmo() ? "auto" : "smooth" }); } primeira.current = false; }, [atual]);
  const botao = (a: A, t: string) => <button key={a} aria-current={atual === a ? "page" : undefined} onClick={() => abrir(a)}>{t}</button>;
  return (
    <header className="cima"><div>
      <span className="marca"><Logo /><strong>Projeto Concurso</strong></span>
      <nav aria-label="Áreas">
        <div className="areas" ref={rolo}>{grupos.map(([nome, l]) => <div key={nome} role="group" aria-label={nome}>{l.map(([a, t]) => botao(a, t))}</div>)}</div>
        <button className="ir-ajustes" aria-current={atual === ajustes ? "page" : undefined} title="Ajustes" onClick={() => abrir(ajustes)}><Icone nome="ajustes" /><span>Ajustes</span></button>
      </nav>
    </div></header>);
}
