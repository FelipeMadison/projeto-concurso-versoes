import { importarSoltos, ondeSoltar } from "./apoio/soltar.ts";
import { OndePerde } from "./componentes/OndePerde.tsx";
import { TempoMedio } from "./componentes/TempoMedio.tsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { abrirGravacoes, api, fecharGravacoes, tudoGravado, type Protecao } from "./apoio/api.ts";
import { Copia, Restaurar } from "./telas/Copia.tsx";
import { Importar, type Doc } from "./telas/Importar.tsx";
import { Aparencia, aplicarAparencia, Colecoes, Origem } from "./telas/Ajustes.tsx";
import { Provas } from "./telas/Provas.tsx";
import { esquecerRascunhos, Questoes } from "./telas/Questoes.tsx";
import { esquecerTextos } from "./apoio/textos.ts";
import { Motivos } from "./telas/Erros.tsx";
import { Atualizar, AvisoVersao } from "./telas/Atualizar.tsx";
import { Edital } from "./telas/Edital.tsx";
import { Hoje } from "./telas/Hoje.tsx";
import { Evolucao, PorGrupo, PorMateria } from "./telas/Materias.tsx";
import { EscolherModo, ExtrasModo } from "./componentes/Modalidade.tsx";
import { Prova } from "./telas/Prova.tsx";
import { AvisoRevisao, levantar, Rever } from "./telas/Revisao.tsx";
import { modoDe, respostas } from "./nucleo/estado.ts";
import { constancia, type Etapa } from "./nucleo/hoje.ts";
import { emOrdem, faixasDe } from "./nucleo/lista.ts";
import { panorama } from "./nucleo/evolucao.ts";
import { faixas, igual, tentativas } from "./nucleo/materias.ts";
import { iguaisDe, lerFiltros, propria, SEM_FILTRO, situar, tabela, type Base, type Campo, type Filtros } from "./nucleo/tabela.ts";
import type { Caderno, Config, Evento, Geral, Indice, Lida, Modo } from "./nucleo/tipos.ts";
import { Estudar } from "./telas/Estudar.tsx";
import { Redacao } from "./telas/Redacao.tsx";
import { Ciclo } from "./telas/Ciclo.tsx";
import { RaioX, type Escolha } from "./telas/RaioX.tsx";
import { SessaoCartoes } from "./telas/Cartoes.tsx";
import { CadernoErros } from "./telas/CadernoErros.tsx";
import { RevisoesAjustes } from "./telas/Ajustes.tsx";
import { agendamento, ajustesDoDia, hidratarGuardado, lerGuardado } from "./apoio/guarda.ts";
import { agenda as agendaCartoes } from "./nucleo/cartoes.ts";
import { dia } from "./nucleo/revisao.ts";
import { EVENTO_FALHA, ouVazio } from "./apoio/falhas.ts";
import { Icone } from "./componentes/Icone.tsx";
import { Logo } from "./componentes/Logo.tsx";
import { Cabecalho } from "./componentes/Cabecalho.tsx";
import { Secoes } from "./componentes/Secoes.tsx";
import { ACERVO_PRONTO, CarregarAcervo } from "./componentes/Acervo.tsx";
import { esquecerFiguras } from "./componentes/Completa.tsx";
import { esquecerMaterial } from "./apoio/material.ts";
import "./estilos/estilo.css";
import "./estilos/cartao-resposta.css";

type Aba = "questoes" | "materiais" | "redacao" | "hoje" | "ciclo" | "raiox" | "provas" | "progresso" | "ajustes";
/** Duas familias: o que se resolve e o que organiza o estudo. Ajustes fica a parte. */
const GRUPOS: [string, [Aba, string][]][] = [["Praticar", [["questoes", "Questões"], ["provas", "Provas"], ["materiais", "Materiais"], ["redacao", "Redação"]]], ["Acompanhar", [["hoje", "Plano de hoje"], ["ciclo", "Ciclo"], ["progresso", "Desempenho"], ["raiox", "Raio-X"]]]];

let acervo: ReturnType<typeof api.acervo> | null = null; // so muda quando a pessoa troca o arquivo de questoes
/** Filtros da ultima vez. O texto da busca nao fica guardado. */
function guardados(): { filtros: Filtros; pagina: number } { try { const x = JSON.parse(localStorage.getItem("lista") ?? "null"); return { filtros: lerFiltros(x?.filtros), pagina: Number.isInteger(x?.pagina) && x.pagina > 0 ? x.pagina : 1 }; } catch { return { filtros: SEM_FILTRO, pagina: 1 }; } }

function Inicio() {
  const [dados, setDados] = useState<{ provas: Lida[]; gerais: Geral[]; base: Base } | null>(null), [aba, setAba] = useState<Aba>("questoes"), [material, setMaterial] = useState<string | { lei: string; artigo: string } | undefined>(), [novo, setNovo] = useState<Doc | null>(null), [aberto, setAberto] = useState<{ caderno: Caderno; questao?: number } | null>(null), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false);
  const [tela, setTela] = useState<"" | "copia" | "restaurar" | "rever" | "cartoes">(""), [topico, setTopico] = useState<string | null>(null), [arquivo, setArquivo] = useState(""), [ultima, setUltima] = useState<string | null | undefined>(undefined), [hora, setHora] = useState(0), [protecao, setProtecao] = useState<Protecao | null>(null), [ciente, setCiente] = useState(false);
  const [semBoasVindas, setSemBoasVindas] = useState(() => lerGuardado("boas-vindas-fechado") === "sim"), fecharBoasVindas = () => { try { localStorage.setItem("boas-vindas-fechado", "sim"); } catch { /* vale so agora */ } setSemBoasVindas(true); };
  const [falhas, setFalhas] = useState<string[]>([]), [naoSalvo, setNaoSalvo] = useState("");
  const [raioXDe, setRaioXDe] = useState<string | undefined>();
  useEffect(() => { const f = (e: Event) => setNaoSalvo((e as CustomEvent<string>).detail); addEventListener(EVENTO_FALHA, f); return () => removeEventListener(EVENTO_FALHA, f); }, []);
  const [lendo, setLendo] = useState<{ documentos: Doc[]; falhas: string[] } | null>(null), [filtros, setFiltros] = useState<Filtros>(() => guardados().filtros), [pagina, setPagina] = useState(() => guardados().pagina);
  useEffect(() => { try { localStorage.setItem("lista", JSON.stringify({ filtros: { ...filtros, busca: "" }, pagina: filtros.busca ? 1 : pagina })); } catch { /* sem espaco: so nao lembra os filtros */ } }, [filtros, pagina]);
  // a tela some ate a leitura nova ficar pronta: a antiga ofereceria de novo o que acabou de ser feito
  const vez = useRef(0), hidratar = useRef(true), carregar = async () => {
    const k = ++vez.current; setDados(null); setErro("");
    try {
      const ruins: string[] = [];
      // provas e respostas andam juntas: prova sem as respostas apareceria como nunca resolvida
      const [u, [l, eventos], gerais, indice, a] = await Promise.all([api.ultimaCopia().catch(() => undefined),
        ouVazio<[Caderno[], Record<string, Evento[]>]>("suas provas e respostas", Promise.all([api.listar(), api.todosEventos()]), [[], {}], ruins),
        ouVazio<Geral[] | null>("favoritas, listas e ajustes", api.gerais(), null, ruins),
        ouVazio("o texto das suas provas", api.indice(), [], ruins),
        ouVazio("o acervo de questões", (acervo ??= api.acervo()).catch((e) => { acervo = null; throw e; }), null, ruins)]);
      const base: Base = { acervo: a, proprias: indice.filter((x): x is Indice => !("ks" in x)), ks: new Map(indice.flatMap((x) => ("ks" in x ? [[x.c, x.ks] as const] : []))) }, iguais = iguaisDe(base);
      const provas = emOrdem(l.map((caderno) => ({ caderno, eventos: eventos[caderno.id] ?? [], iguais: iguais.get(caderno.id) })));
      if (k === vez.current) { if (hidratar.current && gerais) { hidratar.current = false; hidratarGuardado(gerais); aplicarAparencia(); } setFalhas(ruins); setUltima(u); setDados({ provas, gerais: gerais ?? [], base }); }
    } catch (e) { acervo = null; if (k === vez.current) setErro(String(e)); }
  };
  useEffect(() => { void carregar(); const v = () => void api.protecao().then(setProtecao, () => {}); v(); const r = setInterval(v, 1_200_000); return () => clearInterval(r); }, []);
  // arquivo de questoes novo: entra em uso sem fechar o aplicativo. Espera sair da prova, da revisao, da redacao ou da leitura
  const [pendente, setPendente] = useState(false), [recado, setRecado] = useState(""), parado = !aberto && !tela && !lendo && !novo && aba !== "redacao" && aba !== "materiais" && !!dados;
  useEffect(() => { const f = () => setPendente(true); addEventListener(ACERVO_PRONTO, f); return () => removeEventListener(ACERVO_PRONTO, f); }, []);
  useEffect(() => { if (!pendente || !parado) return; let vale = true, de: ReturnType<typeof setTimeout> | undefined;
    const trocar = async () => {
      // resposta ainda sendo gravada termina no arquivo de antes; com algo por gravar, tenta de novo daqui a pouco
      const livre = await fecharGravacoes(); if (!vale) { if (livre) abrirGravacoes(); return; }
      if (!livre) { de = setTimeout(() => void trocar(), 2000); return; }
      const tinha = !!dados?.base.acervo; vez.current++; setPendente(false); setDados(null); let r = "";
      try {
        const como = await api.ativarAcervo(); acervo = null; esquecerTextos(); esquecerMaterial(); esquecerFiguras(); if (tinha && como === "trocado") esquecerRascunhos();
        r = como === "trocado" ? "Pronto: o arquivo de questões já está em uso." : como === "adiado" ? "O arquivo de questões novo entra em uso na próxima vez que você abrir o aplicativo." : (await api.acervoEstado()).aviso ?? "O arquivo novo não abriu. O de antes continua em uso.";
      } catch (e) { r = String(e); } finally { abrirGravacoes(); }
      await carregar(); setRecado(r);
    };
    void trocar(); return () => { vale = false; clearTimeout(de); };
  }, [pendente, parado]);
  // fora da prova: fechar a janela espera a resposta que esta sendo gravada
  const naProva = useRef(false); naProva.current = !!aberto;
  useEffect(() => { const j = getCurrentWindow().onCloseRequested(async (e) => { if (naProva.current || !(await tudoGravado())) e.preventDefault(); }); return () => { void j.then((f) => f()); }; }, []);
  const t = useMemo(() => dados && tabela(dados.base, new Map(dados.provas.map((p) => [p.caderno.id, p.caderno.config.nome])), new Set(dados.provas.filter((p) => p.caderno.config.alternativas === "CE").map((p) => p.caderno.id)), new Map(dados.provas.map((p) => [p.caderno.id, faixas(p.eventos)]))), [dados?.base]);
  const praticado = useMemo(() => tentativas((dados?.provas ?? []).map((x) => ({ sha: x.caderno.sha, config: x.caderno.config, eventos: x.eventos, iguais: x.iguais }))), [dados?.provas]), geralDe = useMemo(() => panorama(praticado, new Date()), [praticado, hora]);
  const quadro = useMemo(() => (dados && t && aba === "progresso" ? situar(t, dados.provas) : null), [dados?.provas, t, aba]);
  // aplicativo aberto de um dia para o outro: refaz a conta ao voltar para a janela
  useEffect(() => { const f = () => setHora((n) => n + 1); addEventListener("focus", f); return () => removeEventListener("focus", f); }, []);
  const voltar = () => { setTela(""); setAberto(null); setNovo(null); setLendo(null); esquecerTextos(); void carregar(); };
  // PDFs soltos em qualquer tela do aplicativo entram pela mesma porta do botao
  const [sobrePdf, setSobrePdf] = useState(false), receberSoltos = useRef<(c: string[]) => void>(() => {});
  useEffect(() => ondeSoltar(setSobrePdf, (c) => receberSoltos.current(c)), []);
  useEffect(() => { document.body.classList.toggle("soltando", sobrePdf); }, [sobrePdf]);
  if (aberto) return <Prova key={aberto.caderno.id} caderno={aberto.caderno} inicio={aberto.questao} sair={voltar} />;
  if (tela === "copia") return <Copia voltar={voltar} />;
  if (tela === "restaurar") return <Restaurar arquivo={arquivo} voltar={() => { hidratar.current = true; voltar(); }} />;
  /** O registro recem gravado volta sem numero de ordem: aqui ele e sempre o ultimo. */
  const gravado = (e: Geral) => setDados((d) => d && { ...d, gerais: [...d.gerais.filter((x) => x.id !== e.id), { ...e, seq: Math.max(0, ...d.gerais.map((x) => x.seq)) + 1 }] });
  const gravarGeral = async (tipo: Geral["tipo"], corpo: unknown, id: string = crypto.randomUUID()) => gravado(await api.registrarGeral(id, tipo, corpo));
  const ativas = (dados?.provas ?? []).filter((p) => !p.caderno.arquivado), ajustes = ajustesDoDia(agendaCartoes(dados?.gerais ?? [], undefined, undefined, agendamento().importados));
  const rever = dados && levantar(ativas, dados.gerais, dia(new Date()), ajustes);
  if (tela === "rever" && rever) return <Rever itens={rever.hoje} sair={voltar} gerais={dados!.gerais} gravarGeral={gravarGeral} />;
  if (tela === "cartoes" && dados) return <main className="inicio largo"><SessaoCartoes gerais={dados.gerais} gravarGeral={gravarGeral} voltar={voltar} para="Voltar ao plano de hoje" /></main>;
  if (lendo && !novo) return <Importar docs={lendo.documentos} falhas={lendo.falhas} provas={dados?.provas ?? []} sair={(mudou) => { if (mudou) { setAba("questoes"); setFiltros(SEM_FILTRO); setPagina(1); voltar(); } else setLendo(null); }} semLeitura={setNovo} />;
  if (novo) return <Novo doc={novo} anterior={dados?.provas.find((p) => p.caderno.sha === novo.sha)?.caderno} cancelar={voltar} criado={async (id, abrir) => { if (!abrir) { setAba("provas"); voltar(); return; } const c = (await api.listar()).find((x) => x.id === id); setNovo(null); if (c) setAberto({ caderno: c }); else voltar(); }} />;
  const tentar = async (f: () => Promise<void>) => { setErro(""); setOcupado(true); try { await f(); } catch (e) { setErro(String(e)); } setOcupado(false); };
  const adicionar = () => tentar(async () => { const d = await api.importar(); if (d) setLendo(d); });
  receberSoltos.current = (c) => void tentar(async () => setLendo(await importarSoltos(c)));
  /** Atualiza so a prova respondida. Prova do acervo entra aqui na primeira resposta. */
  const mudou = async (p: Lida, eventos: Evento[]) => {
    const id = p.caderno.id, nova = !dados!.provas.some((x) => x.caderno.id === id); let { caderno, iguais } = p;
    if (nova) { const [l, ks] = await Promise.all([api.listar(), api.itens(id)]); caderno = l.find((x) => x.id === id) ?? caderno; dados!.base.ks.set(id, ks); iguais = new Map(ks.map(([q, k]) => [q, `k${k}`])); }
    const x: Lida = { caderno: { ...caderno, respondidas: [...respostas(eventos).values()].filter((r) => r.letra).length }, eventos, iguais }; setDados((d) => d && { ...d, provas: d.provas.some((y) => y.caderno.id === id) ? d.provas.map((y) => (y.caderno.id === id ? x : y)) : [x, ...d.provas] });
  };
  const abrirCaderno = (id: string, questao?: number) => void tentar(async () => { const c = (await api.listar().catch((e) => { void carregar(); throw e; })).find((x) => x.id === id); if (c) setAberto({ caderno: c, questao }); });
  const resolverPor = (c: Campo, v: string) => { setTopico(null); setFiltros({ ...SEM_FILTRO, [c]: [v] }); setPagina(1); setAba("questoes"); }, resolver = (materia: string) => resolverPor("materia", materia), resolverAssunto = (materia: string, busca = "") => { setTopico(null); setFiltros({ ...SEM_FILTRO, materia: materia ? [materia] : [], busca }); setPagina(1); setAba("questoes"); };
  const resolverRaioX = (e: Escolha) => { setTopico(e.topico); setFiltros({ ...SEM_FILTRO, materia: e.materia ? [e.materia] : [], banca: e.banca ? [e.banca] : [], colecao: e.colecao ? [e.colecao] : [], orgao: e.orgao ? [e.orgao] : [] }); setPagina(1); setAba("questoes"); scrollTo(0, 0); };
  const verMaterial = (m: string) => { setMaterial(m); setAba("materiais"); scrollTo(0, 0); };
  const verLei = (lei: string, artigo: string) => { setMaterial({ lei, artigo }); setAba("materiais"); scrollTo(0, 0); };
  const verRaioX = (m: string) => { setRaioXDe(m); setAba("raiox"); scrollTo(0, 0); };
  const fazer = (e: Etapa) => {
    if (e.tipo === "revisao") { setTela("rever"); return; } if (e.tipo === "cartoes") { setTela("cartoes"); return; } if (e.tipo === "adicionar") { void adicionar(); return; } if (e.tipo === "lista") { if (e.materia) resolver(e.materia); else setAba("questoes"); return; }
    const p = dados?.provas.find((x) => x.caderno.id === e.caderno); if (!p) return;
    void tentar(async () => { const m = modoDe(p.eventos); if (e.tipo === "simulado" && m.modo !== "simulado") await api.registrar(crypto.randomUUID(), p.caderno.id, "modo", { ...m, modo: "simulado" }); setAberto({ caderno: p.caderno, questao: e.questao }); });
  };
  return (
    <>
      <Cabecalho grupos={GRUPOS} ajustes="ajustes" atual={aba} abrir={(a) => { setErro(""); setMaterial(undefined); setRaioXDe(undefined); setAba(a); }} />
      <main className={aba === "questoes" ? "pagina" : "inicio largo"}>
        <AvisoVersao />
        {erro && <p role="alert" className="erro">{erro} {!dados && <button onClick={() => void carregar()}>Tentar de novo</button>}</p>}
        {falhas.length > 0 && <div role="alert" className="aviso-linha forte"><p>Não foi possível abrir: {falhas.join("; ")}. O restante continua disponível. Antes de responder ou mudar ajustes, tente de novo.</p><button onClick={() => { esquecerTextos(); void carregar(); }}>Tentar de novo</button></div>}
        {recado && <div role="status" className="aviso-linha"><p>{recado}</p><button onClick={() => setRecado("")}>Entendi</button></div>}
        {naoSalvo && <div role="alert" className="aviso-linha forte"><p>{naoSalvo}</p><button onClick={() => setNaoSalvo("")}>Entendi</button></div>}
        {protecao?.recuperada && !ciente && <div role="alert" className="aviso-linha forte"><p>O arquivo dos seus dados estava com problema. O aplicativo voltou para a cópia automática de {new Date(protecao.recuperada + "T12:00").toLocaleDateString("pt-BR", { day: "numeric", month: "long" })}. O que você respondeu depois dela pode faltar. O arquivo antigo foi guardado.</p><button onClick={() => setCiente(true)}>Entendi</button></div>}
        {dados && !dados.base.acervo && !falhas.length && !semBoasVindas && aba === "questoes" && <section className="acolhida" aria-labelledby="acolhida-titulo">
          <button type="button" className="fechar discreto" aria-label="Fechar" title="Fechar" onClick={fecharBoasVindas}><Icone nome="fechar" /></button>
          <Logo tamanho={56} />
          <div><h2 id="acolhida-titulo">Boas-vindas! Vamos carregar suas questões</h2>
            <p>O arquivo de questões não está neste computador. Materiais e Redação já funcionam; para resolver questões, escolha um caminho:</p>
            <ul><li><strong>Acervo pronto:</strong> baixe o acervo aberto ou escolha um arquivo que você já tem. Essa opção também fica em Ajustes.</li><li><strong>Suas provas:</strong> adicione o PDF da prova e o app separa as questões.</li></ul>
            <CarregarAcervo />
            <div className="acoes esquerda"><button onClick={() => void adicionar()}>Adicionar prova em PDF</button></div></div>
        </section>}
        {!dados || !rever || !t ? !erro && <p>Abrindo…</p> : aba === "questoes" ? <Questoes topico={topico} mudarTopico={(x) => { setTopico(x); setPagina(1); }} t={t} provas={dados.provas} gerais={dados.gerais} filtros={filtros} mudar={(f) => { if (f === SEM_FILTRO) setTopico(null); setFiltros(f); setPagina(1); }} pagina={pagina} irPagina={setPagina} mudou={mudou} gravarGeral={gravarGeral} hoje={geralDe.hoje} ocupado={ocupado} adicionar={() => void adicionar()} abrirProva={abrirCaderno} verMaterial={verMaterial} verLei={verLei} /> : aba === "hoje" ? <>
            <Hoje provas={ativas} gerais={dados.gerais} fazer={fazer} gravado={gravado} lista={{ minhas: new Set(ativas.filter((p) => propria(p, dados.base)).map((p) => p.caderno.id)), materias: new Set(t.col.materia.nomes.map(igual)), questoes: t.total }} />
            <AvisoRevisao s={rever} gerais={dados.gerais} gravarGeral={gravarGeral} />
            <Edital gerais={dados.gerais} gravarGeral={gravarGeral} resolver={resolverAssunto} estudar={verMaterial} raioX={verRaioX} />
          </> : aba === "ciclo" ? <Ciclo gerais={dados.gerais} materias={t.col.materia.nomes} /> : aba === "raiox" ? <RaioX t={t} inicio={raioXDe} resolver={resolverRaioX} /> : aba === "materiais" ? <Estudar gerais={dados.gerais} gravarGeral={gravarGeral} resolver={resolverAssunto} inicio={material} /> : aba === "redacao" ? <Redacao gerais={dados.gerais} gravarGeral={gravarGeral} /> : aba === "provas" ? <Provas t={t} provas={dados.provas} ocupado={ocupado} adicionar={() => void adicionar()} abrir={(caderno) => setAberto({ caderno })} mudou={() => void carregar()} /> : aba === "progresso" ? <><h1>Desempenho</h1>{praticado.length > 0 && <Evolucao p={geralDe} />}<Constancia provas={dados.provas} gerais={dados.gerais} /><PorMateria provas={dados.provas} resolver={resolver} /><TempoMedio t={t} provas={dados.provas} />{quadro && <PorGrupo t={t} quadro={quadro} resolver={resolverPor} />}<OndePerde t={t} provas={dados.provas} /><Motivos provas={dados.provas} /><CadernoErros provas={dados.provas} /></> : <>
            <h1>Ajustes</h1>
            <Secoes>
            <section className="cartao" aria-labelledby="t-copia"><h2 id="t-copia">Cópia de segurança</h2>
              <p className="suave">{ultima ? `Última cópia: ${new Date(ultima).toLocaleString("pt-BR", { dateStyle: "long", timeStyle: "short" })}.` : ultima === undefined ? "Não foi possível ver a data da última cópia." : "Você ainda não fez nenhuma. Se este computador falhar, suas respostas se perdem."}</p>
              <p className="suave">{protecao?.falhou ? "A cópia automática de hoje não foi feita. Faça uma cópia sua." : protecao?.automatica ? "O aplicativo também guarda uma cópia automática por dia, neste computador. Ela serve se o arquivo se danificar, mas não se o computador falhar." : "Depois das primeiras respostas, o aplicativo passa a guardar uma cópia automática por dia, neste computador."}</p>
              <div className="acoes"><button className="principal" disabled={(!dados.provas.length && !dados.gerais.length) || ocupado} onClick={() => setTela("copia")}>Fazer cópia</button><button disabled={ocupado} onClick={() => void tentar(async () => { const n = await api.escolherCopia(); if (n) { setArquivo(n); setTela("restaurar"); } })}>Restaurar cópia</button></div>
            </section>
            {!dados.base.acervo && <section className="cartao" aria-labelledby="t-baixar"><h2 id="t-baixar">Acervo aberto</h2><p className="suave">Baixa as questões abertas para este computador. Usa a internet só quando você clica.</p><CarregarAcervo escolher={false} /></section>}
            {dados.base.acervo && <Colecoes nomes={dados.base.acervo.colecoes} gerais={dados.gerais} gravar={gravarGeral} />}
            <Aparencia />
            <RevisoesAjustes />
            <Atualizar gerais={dados.gerais} gravar={gravarGeral} />
            {dados.base.acervo && <Origem />}
            <section className="cartao"><h2>Se estiver difícil</h2><p className="suave">Se você precisar conversar, o CVV atende de graça, 24 horas por dia, pelo telefone 188.</p></section>
            </Secoes>
          </>}
      </main>
    </>
  );
}

function Constancia({ provas, gerais }: { provas: Lida[]; gerais: Geral[] }) {
  const x = constancia(provas, gerais, new Date()); if (!x) return null;
  return <section className="cartao"><h2>Constância</h2><p>Você estudou em {x.cumpridos} de {x.planejados} {x.planejados === 1 ? "dia planejado" : "dias planejados"} nas últimas quatro semanas.</p><span className="andamento" aria-hidden="true"><i style={{ width: `${(100 * x.cumpridos) / x.planejados}%` }} /></span></section>;
}

function Novo({ doc, anterior, cancelar, criado }: { anterior?: Caderno; doc: { sha: string; nome: string }; cancelar: () => void; criado: (id: string, abrir: boolean) => Promise<void> }) {
  const id = useRef(crypto.randomUUID()), idModo = useRef(""), idTextos = useRef(crypto.randomUUID()), idFaixas = useRef(crypto.randomUUID()), [modo, setModo] = useState<Modo>({ modo: "simulado", minutos: null, vista: false }), [tipo, setTipo] = useState<Config["alternativas"]>(anterior?.config.alternativas ?? "ABCDE"), [desconto, setDesconto] = useState(anterior?.config.descontoErro ?? 0), [anulada, setAnulada] = useState(true), [extras, setExtras] = useState(false), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false);
  return (
    <main className="inicio">
      <h1>Nova prova</h1>
      <form className="novo cartao" onInvalidCapture={(e) => { if ((e.target as HTMLElement).closest("details")) setExtras(true); }} onSubmit={async (e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget); if (!String(f.get("nome")).trim()) { setErro("Dê um nome para a prova."); return; } setErro(""); setOcupado(true);
        const abrir = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") !== "guardar";
        try { await api.criar(id.current, doc.sha, { nome: String(f.get("nome")).trim(), primeira: Number(f.get("primeira")), quantidade: Number(f.get("quantidade")), alternativas: tipo, descontoErro: desconto, anuladaPontua: anulada }); }
        catch (x) { id.current = crypto.randomUUID(); setErro(String(x)); setOcupado(false); return; }
        // a prova ja existe daqui em diante: repetir usa a mesma, sem criar outra
        try { idModo.current ||= crypto.randomUUID(); await api.registrar(idModo.current, id.current, "modo", modo);
          // mesma prova outra vez: aproveita as questoes que ja foram lidas
          if (anterior) { const de = Number(f.get("primeira")), q = (await api.textos(anterior.id)).filter((x) => x.questao >= de && x.questao < de + Number(f.get("quantidade"))); if (q.length) { await api.registrar(idTextos.current, id.current, "questoes", { itens: q }); const fx = faixasDe(q); if (fx.length) await api.registrar(idFaixas.current, id.current, "materias", { faixas: fx }); } }
          await criado(id.current, abrir); } catch (x) { setErro(String(x)); setOcupado(false); }
      }}>
        <label>Nome<input name="nome" required maxLength={120} defaultValue={doc.nome} autoFocus /></label>
        <div className="dupla"><label>Quantidade de questões<input name="quantidade" type="number" required min={1} max={300} defaultValue={anterior?.config.quantidade} /></label>
          <label>Respostas<select value={tipo} onChange={(e) => { const t = e.target.value as Config["alternativas"]; setTipo(t); setDesconto(t === "CE" ? 1 : 0); }}><option value="ABCDE">A, B, C, D, E</option><option value="ABCD">A, B, C, D</option><option value="CE">Certo ou errado</option></select></label></div>
        <EscolherModo m={modo} mudar={(m) => { idModo.current = ""; setModo(m); }} />
        {modo.modo !== "simulado" && <p className="suave">Você cola o gabarito na próxima tela. As letras ficam escondidas.</p>}
        <div><p className="regras">Regras da nota: {desconto === 0 ? "erro não desconta" : `cada erro desconta ${desconto === 1 ? "um ponto" : "meio ponto"}`} e questão anulada {anulada ? "vale ponto" : "não conta"}. Confira no edital, porque elas não mudam depois.</p>
          <details open={extras} onToggle={(e) => setExtras(e.currentTarget.open)}><summary>Mudar regras e outras opções</summary><div className="extras">
            <label>Cada erro desconta<select name="desconto" value={desconto} onChange={(e) => setDesconto(Number(e.target.value))}><option value="0">Nada</option><option value="0.5">Meio ponto</option><option value="1">Um ponto</option></select></label>
            <label className="linha"><input type="checkbox" checked={anulada} onChange={(e) => setAnulada(e.target.checked)} /> Questão anulada vale ponto para todos</label>
            <label>Número da primeira questão<input name="primeira" type="number" required min={1} max={9999} defaultValue={anterior?.config.primeira ?? 1} /></label>
            <ExtrasModo m={modo} mudar={(m) => { idModo.current = ""; setModo(m); }} />
          </div></details></div>
        {erro && <p role="alert" className="erro">{erro}</p>}
        <div className="acoes"><button type="button" onClick={cancelar}>Cancelar</button><button value="guardar" disabled={ocupado}>Guardar para depois</button><button className="principal" disabled={ocupado}>Começar</button></div>
      </form>
    </main>
  );
}
// texto selecionado sem querer virava "arrastar" no clique seguinte, e o botao nao respondia. Nada aqui se arrasta para fora
addEventListener("dragstart", (e) => e.preventDefault());
aplicarAparencia(); createRoot(document.getElementById("raiz")!).render(<Inicio />);
