import { useEffect, useRef, useState, type ReactNode } from "react";
import { Certeza, Corpo, letrasDe, Opcoes } from "../componentes/Completa.tsx";
import { Pdf } from "../componentes/Pdf.tsx";
import type { Marca } from "../componentes/Folha.tsx";
import { useTeclado } from "../apoio/teclado.ts";
import { bloco } from "../nucleo/estado.ts";
import type { Config, Item, Modo, Texto } from "../nucleo/tipos.ts";

/** Questao que o leitor nao entendeu: aponta o lugar e deixa abrir o PDF ali mesmo. */
function SemTexto({ q, sha, pagina }: { q: number; sha: string; pagina: number }) {
  const [abre, setAbre] = useState(false), [p, setP] = useState(pagina);
  return <><header className="q-cima"><h2 className="q-num" data-casas={String(q).length}>{q}</h2><span className="q-tema">Não consegui ler esta questão</span><button className="discreto" onClick={() => setAbre(!abre)}>{abre ? "Fechar o PDF" : "Ver no PDF"}</button></header>{abre && <div className="pdf-dentro"><Pdf sha={sha} pagina={p} mudar={setP} esconder /></div>}</>;
}
export function Enunciado({ q, t, sha, pagina, apoioVisto, extra }: { q: number; t: Texto | undefined; sha: string; pagina: number; apoioVisto?: boolean; extra?: ReactNode }) {
  return t ? <Corpo t={t} sha={sha} ordem={q} apoioVisto={apoioVisto} extra={extra} /> : <SemTexto q={q} sha={sha} pagina={pagina} />;
}
/** A prova inteira na tela. Questao conferida fica travada e mostra o certo; as outras nao dao nenhuma pista. */
export function ListaProva({ c, sha, textos, modo, pronta, marcas, vistas, inicio, parada, ativar, marcar, conferir }: { c: Config; sha: string; textos: Map<number, Texto>; modo: Modo["modo"]; pronta: boolean; marcas: Map<number, Marca>; vistas: Map<number, Item>; inicio: number; parada: boolean; ativar: (q: number) => void; marcar: (q: number, m: Marca) => void; conferir: (q: number[]) => void }) {
  const [confirma, setConfirma] = useState<number | null>(null), onde = useRef<HTMLElement>(null), nums = Array.from({ length: c.quantidade }, (_, i) => c.primeira + i); let pagina = 1;
  useTeclado();
  useEffect(() => { if (inicio > c.primeira) onde.current?.scrollIntoView({ block: "start" }); }, []);
  return <div className="papel">{nums.map((q) => {
    const t = textos.get(q), m = marcas.get(q), v = vistas.get(q), b = bloco(c, q), vazias = b.filter((x) => !marcas.get(x)?.letra).length, certa = v && !v.anulada && m?.letra === v.gabarito; pagina = t?.areas.at(-1)?.[0] ?? pagina;
    return <article key={q} ref={q === inicio ? onde : undefined} className="q" tabIndex={-1} aria-label={`Questão ${q}`} onPointerDown={() => ativar(q)} onFocusCapture={() => ativar(q)}>
      <Enunciado q={q} t={t} sha={sha} pagina={pagina} apoioVisto={!!t?.apoio && textos.get(q - 1)?.apoio === t.apoio} />
      <Opcoes opcoes={letrasDe(t, c)} escolha={m?.letra ?? null} mudar={(l) => marcar(q, { letra: l, confianca: m?.confianca ?? null })} travada={!!v || parada} certa={v?.gabarito} />
      <div className="q-baixo">
        {v ? <p role="status" className={`visto ${v.anulada ? "" : certa ? "bom" : "ruim"}`}>{v.anulada ? "Questão anulada" : certa ? "Você acertou" : `${m?.letra ? "Você errou" : "Em branco"}. A resposta certa é ${letrasDe(t, c).find(([l]) => l === v.gabarito)?.[c.alternativas === "CE" || t?.ce ? 1 : 0] ?? v.gabarito}`}</p>
          : m?.letra && <>{modo === "aprendizagem" && pronta && <button className="principal" disabled={parada} onClick={() => conferir([q])}>Conferir</button>}<Certeza valor={m.confianca} mudar={(n) => marcar(q, { letra: m.letra, confianca: n })} /><button className="discreto" disabled={parada} aria-label={`Limpar a questão ${q}`} onClick={() => marcar(q, { letra: null, confianca: null })}>Limpar</button></>}
      </div>
      {modo === "treinamento" && pronta && !v && q === b.at(-1) && <div className="bloco">{confirma === b[0] ? <><p>{vazias === 1 ? "1 questão deste bloco está" : `${vazias} questões deste bloco estão`} em branco. Conferir mesmo assim?</p><div className="acoes"><button onClick={() => setConfirma(null)}>Voltar</button><button className="principal" disabled={parada} onClick={() => { setConfirma(null); conferir(b); }}>Conferir assim</button></div></> : <button className="principal" disabled={parada} onClick={() => (vazias ? setConfirma(b[0]) : conferir(b))}>Conferir questões {b[0]} a {b.at(-1)}</button>}</div>}
    </article>; })}</div>;
}
