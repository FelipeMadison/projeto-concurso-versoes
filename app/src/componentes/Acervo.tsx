import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Fonte } from "../telas/Estudar.tsx";
import { api, type Andamento } from "../apoio/api.ts";

/** Endereco do arquivo em si: a pagina da versao mais nova pode nao trazer o arquivo de questoes. */
const ARQUIVO = "https://github.com/FelipeMadison/projeto-concurso/releases/download/v1.0.2/acervo-aberto.db";
/** Arquivo conferido e esperando: a tela inicial passa a usar assim que der, sem fechar o aplicativo. */
export const ACERVO_PRONTO = "acervo-pronto";
export const acervoPronto = () => void dispatchEvent(new Event(ACERVO_PRONTO));
const FEITO = "Arquivo conferido. Abrindo as questões…";

// o download continua quando a pessoa muda de aba
let baixando: Promise<unknown> | null = null;
const baixar = () => baixando ??= api.baixarAcervo().then(acervoPronto).finally(() => { baixando = null; });

/** Baixar o acervo aberto ou escolher um arquivo que ja esta no computador. */
export function CarregarAcervo({ escolher = true }: { escolher?: boolean }) {
  const [ocupado, setOcupado] = useState<"" | "baixar" | "escolher">(baixando ? "baixar" : ""), [a, setA] = useState<Andamento | null>(null);
  const [recado, setRecado] = useState(""), [erro, setErro] = useState(""), [semBaixa, setSemBaixa] = useState(false), [achado, setAchado] = useState<{ nome: string; questoes: number } | null>(null);
  // quem baixou pelo navegador volta para ca: o arquivo aparece sem precisar procurar a pasta
  useEffect(() => { let vale = true; const f = () => void api.acharAcervo().then((x) => { if (vale) setAchado(x); }, () => {}); f(); addEventListener("focus", f); return () => { vale = false; removeEventListener("focus", f); }; }, []);
  // o download avisa em "acervo-progresso"; a copia de um arquivo escolhido, em "acervo_progresso"
  useEffect(() => { const p = [listen<{ baixado: number; total: number }>("acervo-progresso", (e) => setA({ feito: e.payload.baixado, total: e.payload.total })), listen<Andamento>("acervo_progresso", (e) => setA(e.payload))]; return () => { p.forEach((x) => void x.then((f) => f(), () => {})); }; }, []);
  const acompanhar = async () => {
    setOcupado("baixar"); setErro(""); setRecado(""); setSemBaixa(false); setA(null);
    try { await baixar(); setRecado(FEITO); }
    catch (e) { setErro(String(e)); setSemBaixa(true); }
    setOcupado("");
  };
  useEffect(() => { if (baixando) void acompanhar(); }, []);
  const abrir = async () => {
    setOcupado("escolher"); setErro(""); setRecado(""); setA(null);
    try {
      const c = await api.escolherAcervo();
      if (c?.menor) setErro("Esse arquivo é menor que o atual. Faça a troca em Ajustes.");
      else if (c) { await api.usarAcervo(false); setRecado(FEITO); acervoPronto(); }
    } catch (e) { setErro(String(e)); }
    setOcupado("");
  };
  const usarAchado = async () => {
    setOcupado("escolher"); setErro(""); setRecado(""); setA(null);
    try { await api.usarAchado(); setRecado(FEITO); acervoPronto(); } catch (e) { setErro(String(e)); }
    setOcupado("");
  };
  const nome = ocupado === "baixar" ? "Baixando o acervo aberto" : "Copiando e conferindo o arquivo";
  return <div className="carregar-acervo">
    {achado && !ocupado && !recado && <div className="achado"><p><strong>{achado.nome}</strong> já está neste computador. Quer usar?</p><button type="button" className="principal" onClick={() => void usarAchado()}>Usar este arquivo</button></div>}
    <div className="acoes esquerda">
      <button type="button" className={achado ? undefined : "principal"} disabled={!!ocupado} onClick={() => void acompanhar()}>{semBaixa ? "Continuar o download" : "Baixar acervo aberto"}</button>
      {escolher && <button type="button" disabled={!!ocupado} onClick={() => void abrir()}>Escolher arquivo de questões</button>}
    </div>
    {ocupado && <p role="status">{nome}{a && a.total ? ` ${Math.floor((a.feito / a.total) * 100)}%` : "…"}<br /><progress aria-label={nome} {...(a && a.total ? { value: a.feito, max: a.total } : {})} /></p>}
    {ocupado === "baixar" && <p className="suave menor">São 416 MB. Pode continuar usando o aplicativo: as questões aparecem sozinhas no fim. Se a internet cair, o download continua de onde parou.</p>}
    {recado && <p role="status">{recado}</p>}
    {erro && <p role="alert" className="erro">{erro}</p>}
    {semBaixa && <div><p>Se preferir, baixe pelo navegador neste endereço. Quando terminar, volte aqui: o arquivo é encontrado na pasta Downloads.</p><Fonte t="Arquivo" url={ARQUIVO} /></div>}
  </div>;
}
