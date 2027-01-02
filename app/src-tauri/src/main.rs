#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod lan;

#[tauri::command(async)]
fn iniciar_troca_celular(app: AppHandle, troca: State<lan::Troca>, caderno_json: String) -> Res<lan::Info> {
    let ip = lan::ip_local().map_err(|e| e.to_string())?;
    troca.iniciar(ip, caderno_json, move |v| app.emit("respostas-celular", v).is_ok()).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn parar_troca_celular(troca: State<lan::Troca>) { troca.parar(); }

use nucleo::*;
use serde_json::Value;
use std::{path::PathBuf, sync::Mutex};
use tauri::{ipc::Response, AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};
use tauri_plugin_updater::{Update, UpdaterExt};

#[derive(serde::Serialize)]
struct ArquivoPdf { nome: String, bytes: Vec<u8> }

#[tauri::command(async)]
fn ler_arquivos_pdf(caminhos: Vec<String>) -> Res<Vec<ArquivoPdf>> {
    use std::io::Read;
    const MAX: u64 = 200 << 20;
    let mut restante = MAX;
    caminhos.into_iter().map(|caminho| {
        let p = PathBuf::from(caminho);
        if !p.extension().is_some_and(|e| e.eq_ignore_ascii_case("pdf")) || !p.is_file() {
            return Err("Escolha um arquivo PDF.".into());
        }
        let arquivo = std::fs::File::open(&p).map_err(|e| e.to_string())?;
        let tamanho = arquivo.metadata().map_err(|e| e.to_string())?.len();
        if tamanho > restante { return Err("O lote de PDFs excede 200 MiB.".into()); }
        let mut bytes = Vec::with_capacity(tamanho as usize);
        arquivo.take(tamanho + 1).read_to_end(&mut bytes).map_err(|e| e.to_string())?;
        if bytes.len() as u64 != tamanho || !bytes.starts_with(b"%PDF-") {
            return Err("PDF inválido ou alterado durante a leitura.".into());
        }
        restante -= tamanho;
        Ok(ArquivoPdf { nome: p.file_name().unwrap().to_string_lossy().into_owned(), bytes })
    }).collect()
}

#[derive(serde::Serialize)]
struct Importados { documentos: Vec<Documento>, falhas: Vec<String> }
/// Um ou varios arquivos de uma vez. Um arquivo ruim nao impede os outros.
#[tauri::command(async)]
fn importar(app: AppHandle, b: State<Biblioteca>) -> Res<Option<Importados>> {
    #[allow(unused_mut)] let mut l: Option<Vec<PathBuf>> = None;
    #[cfg(debug_assertions)] // so em compilacao de teste: evita a janela nativa
    if let Ok(p) = std::env::var("CONCURSO_PDF_TESTE") { l = Some(p.split('|').map(PathBuf::from).collect()); }
    if l.is_none() { l = app.dialog().file().add_filter("PDF ou pacote de questões", &["pdf", "json"]).blocking_pick_files().map(|v| v.into_iter().filter_map(|f| f.into_path().ok()).collect()); }
    Ok(l.map(|caminhos| importar_lote(&b, caminhos, false)))
}

#[tauri::command(async)]
fn importar_caminhos(b: State<Biblioteca>, caminhos: Vec<String>) -> Res<Importados> {
    Ok(importar_lote(&b, caminhos.into_iter().map(PathBuf::from), true))
}

fn importar_lote(b: &Biblioteca, caminhos: impl IntoIterator<Item = PathBuf>, somente_pdf: bool) -> Importados {
    let mut r = Importados { documentos: vec![], falhas: vec![] };
    for caminho in caminhos {
        let resultado = if somente_pdf && (!caminho.extension().is_some_and(|e| e.eq_ignore_ascii_case("pdf")) || !caminho.is_file()) {
            Err("Escolha um arquivo PDF.".into())
        } else {
            b.importar(&caminho)
        };
        match resultado {
            Ok(d) => r.documentos.push(d),
            Err(e) => r.falhas.push(format!("{}: {e}", caminho.file_name().unwrap_or_default().to_string_lossy())),
        }
    }
    r
}
/// Filtros do acervo que vem com o aplicativo. Origem e licenca em acervo/README.md.
#[tauri::command(async)] fn acervo_indice(b: State<Biblioteca>) -> Res<Response> { b.acervo_indice().map(Response::new) }
#[tauri::command(async)] fn adotar(b: State<Biblioteca>, uid: String) -> Res<()> { b.adotar(&uid) }
#[tauri::command(async)] fn itens(b: State<Biblioteca>, uid: String) -> Res<Vec<(i64, i64)>> { b.itens(&uid) }
#[tauri::command(async)] fn montar(b: State<Biblioteca>, id: String, nome: String, itens: Vec<(String, i64)>, modo: Value, desconto: Option<f64>) -> Res<()> { b.montar_com(&id, &nome, &itens, &modo, desconto.unwrap_or(0.0)) }
#[tauri::command(async)] fn textos_de(b: State<Biblioteca>, itens: Vec<(String, i64)>) -> Res<Vec<Value>> { b.textos_de(&itens) }
#[tauri::command(async)] fn comentario(b: State<Biblioteca>, caderno: String, questao: i64) -> Res<Option<String>> { b.comentario(&caderno, questao) }
#[tauri::command(async)] fn imagem(b: State<Biblioteca>, id: i64) -> Res<Response> { b.imagem(id).map(Response::new) }
#[tauri::command(async)] fn material(b: State<Biblioteca>, chave: String) -> Res<Response> { b.material(&chave).map(Response::new) }
#[tauri::command(async)] fn procurar_lei(b: State<Biblioteca>, busca: String) -> Res<Vec<Value>> { b.procurar_lei(&busca) }
#[tauri::command(async)] fn descartar(b: State<Biblioteca>, sha: String) -> Res<bool> { b.descartar(&sha) }
#[tauri::command(async)] fn todos_eventos(b: State<Biblioteca>) -> Res<std::collections::HashMap<String, Vec<Evento>>> { b.todos_eventos() }
#[tauri::command(async)] fn guardar(b: State<Biblioteca>, novas: Vec<Nova>) -> Res<()> { b.guardar(&novas) }
#[tauri::command(async)] fn protecao(b: State<Biblioteca>) -> Protecao { b.proteger() }
#[tauri::command(async)] fn indice(b: State<Biblioteca>) -> Res<Vec<Value>> { b.indice() }
#[tauri::command(async)] fn textos(b: State<Biblioteca>, caderno: String) -> Res<Vec<Value>> { b.textos(&caderno) }
#[tauri::command(async)] fn procurar(b: State<Biblioteca>, busca: String, topico: Option<String>) -> Res<ResultadoBusca> { b.procurar_topico(&busca, topico.as_deref()) }
#[tauri::command(async)] fn renomear_caderno(b: State<Biblioteca>, id: String, novo_nome: String) -> Res<Evento> { b.renomear_caderno(&id, &novo_nome) }
#[tauri::command(async)] fn arquivar_caderno(b: State<Biblioteca>, id: String, arquivado: bool) -> Res<Evento> { b.arquivar_caderno(&id, arquivado) }
#[tauri::command(async)] fn acervo_raio_x(b: State<Biblioteca>, banca: Option<String>, materia: Option<String>, ano_min: Option<i64>, colecao: Option<String>, orgao: Option<String>) -> Res<Value> {
    b.acervo_raio_x(banca.as_deref(), materia.as_deref(), ano_min, colecao.as_deref(), orgao.as_deref())
}
#[tauri::command(async)] fn lei_incidencia(b: State<Biblioteca>, sigla: String, artigos: Vec<String>) -> Res<std::collections::BTreeMap<String,i64>> {
    b.lei_incidencia(&sigla, &artigos)
}
#[tauri::command(async)] fn acervo_ineditas_topico(b: State<Biblioteca>, topico: String, materia: Option<String>, excluir_ids: Vec<i64>, limite: i64) -> Res<Vec<i64>> { b.acervo_ineditas_topico(&topico, materia.as_deref(), &excluir_ids, limite) }
#[tauri::command(async)] fn ler_pdf(b: State<Biblioteca>, sha: String) -> Res<Response> { b.ler(&sha).map(Response::new) }
#[tauri::command(async)] fn listar(b: State<Biblioteca>) -> Res<Vec<Caderno>> { b.listar() }
#[tauri::command(async)] fn criar(b: State<Biblioteca>, id: String, sha: String, config: Config) -> Res<()> { b.criar(&id, &sha, &config) }
#[tauri::command(async)] fn eventos(b: State<Biblioteca>, caderno: String) -> Res<Vec<Evento>> { b.eventos(&caderno) }
#[tauri::command(async)] fn registrar(b: State<Biblioteca>, id: String, caderno: String, tipo: String, corpo: Value) -> Res<Evento> { b.registrar(&id, &caderno, &tipo, &corpo) }
#[tauri::command(async)] fn concluir(b: State<Biblioteca>, caderno: String, id_gabarito: String, gabarito: Value, id_conclusao: String) -> Res<()> { b.concluir(&caderno, &id_gabarito, &gabarito, &id_conclusao) }
#[tauri::command(async)] fn posicao(b: State<Biblioteca>, caderno: String, pagina: i64, questao: i64) -> Res<()> { b.posicao(&caderno, pagina, questao) }

#[tauri::command(async)] fn registrar_geral(b: State<Biblioteca>, id: String, tipo: String, corpo: Value) -> Res<Evento> { b.registrar_geral(&id, &tipo, &corpo) }
#[tauri::command(async)] fn gerais(b: State<Biblioteca>) -> Res<Vec<Evento>> { b.gerais() }
#[tauri::command(async)] fn ultima_copia(b: State<Biblioteca>) -> Res<Option<String>> { b.ultima_copia() }
#[tauri::command(async)]
fn copiar(app: AppHandle, b: State<Biblioteca>, senha: String, nome: String) -> Res<Option<Copia>> {
    #[cfg(debug_assertions)]
    if let Ok(p) = std::env::var("CONCURSO_COPIA_TESTE") { return b.copiar(p.as_ref(), &senha).map(Some); }
    match app.dialog().file().add_filter("Cópia do Projeto Concurso", &["concurso"]).set_file_name(nome).blocking_save_file() {
        Some(f) => b.copiar(&f.into_path().map_err(|e| e.to_string())?, &senha).map(Some),
        None => Ok(None),
    }
}
/// O caminho escolhido fica aqui: a pagina so recebe o nome do arquivo.
struct Escolhida(Mutex<Option<PathBuf>>);
#[tauri::command(async)]
fn escolher_copia(app: AppHandle, e: State<Escolhida>) -> Res<Option<String>> {
    #[allow(unused_mut, unused_assignments)] let mut p: Option<PathBuf> = None;
    #[cfg(debug_assertions)] { p = std::env::var("CONCURSO_COPIA_TESTE").ok().map(PathBuf::from); }
    if p.is_none() { p = app.dialog().file().add_filter("Cópia do Projeto Concurso", &["concurso"]).blocking_pick_file().map(|f| f.into_path().map_err(|e| e.to_string())).transpose()?; }
    let nome = p.as_ref().and_then(|p| p.file_name()).map(|n| n.to_string_lossy().into_owned());
    if p.is_some() { *e.0.lock().unwrap_or_else(|x| x.into_inner()) = p; }
    Ok(nome)
}
#[tauri::command(async)]
fn restaurar(b: State<Biblioteca>, e: State<Escolhida>, senha: String) -> Res<Restauro> {
    let p = e.0.lock().unwrap_or_else(|x| x.into_inner()).clone().ok_or("Escolha o arquivo da cópia.")?;
    b.restaurar(&p, &senha)
}

#[derive(Clone, serde::Serialize)]
struct Andamento { feito: u64, total: u64 }
#[tauri::command]
async fn baixar_acervo_aberto(app: AppHandle) -> Res<AcervoEstado> {
    tauri::async_runtime::spawn_blocking(move || {
        app.state::<Biblioteca>().baixar_acervo_aberto(|baixado, total| {
            let _ = app.emit("acervo-progresso", serde_json::json!({ "baixado": baixado, "total": total }));
        })
    }).await.map_err(|_| "O download foi interrompido.")?
}
#[tauri::command(async)] fn acervo_estado(b: State<Biblioteca>) -> Res<AcervoEstado> { b.acervo_estado() }
#[tauri::command(async)]
fn escolher_acervo(app: AppHandle, b: State<Biblioteca>, e: State<AcervoEscolhido>) -> Res<Option<Comparacao>> {
    #[allow(unused_mut, unused_assignments)] let mut p: Option<PathBuf> = None;
    #[cfg(debug_assertions)] { p = std::env::var("CONCURSO_ACERVO_ESCOLHIDO_TESTE").ok().map(PathBuf::from); }
    if p.is_none() { p = app.dialog().file().add_filter("Acervo de questões", &["db"]).blocking_pick_file().map(|f| f.into_path().map_err(|e| e.to_string())).transpose()?; }
    let Some(p) = p else { return Ok(None) };
    let c = b.comparar_acervo(&p)?; *e.0.lock().unwrap_or_else(|x| x.into_inner()) = Some(p);
    Ok(Some(c))
}
/// Copia o arquivo que `escolher_acervo` comparou. O caminho nao vem da pagina.
#[tauri::command(async)]
fn usar_acervo(app: AppHandle, b: State<Biblioteca>, e: State<AcervoEscolhido>, aceitar_menor: bool) -> Res<AcervoEstado> {
    let p = e.0.lock().unwrap_or_else(|x| x.into_inner()).clone().ok_or("Escolha o arquivo de questões.")?;
    b.trocar_acervo(&p, aceitar_menor, |feito, total| { let _ = app.emit("acervo_progresso", Andamento { feito, total }); })
}
#[tauri::command(async)]
fn aplicar_pacote_acervo(app: AppHandle, b: State<Biblioteca>, origem: Option<PathBuf>) -> Res<AcervoEstado> {
    let caminho = match origem {
        Some(p) => p,
        None => app.dialog().file().add_filter("Atualização de acervo", &["pcq"])
            .blocking_pick_file().ok_or("Seleção cancelada.")?.into_path().map_err(|e| e.to_string())?,
    };
    if !caminho.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("pcq")) || !caminho.is_file() {
        return Err("Escolha um arquivo .pcq.".into());
    }
    b.aplicar_pacote_acervo(&caminho)
}
/// Passa a usar agora o arquivo que acabou de ser conferido.
#[tauri::command(async)] fn ativar_acervo(b: State<Biblioteca>) -> Res<&'static str> { b.ativar_acervo() }
/// Arquivo de questoes que a pessoa ja baixou pelo navegador: so olha os nomes publicados, em Downloads e ao lado do programa.
fn procurar_acervo(app: &AppHandle, b: &Biblioteca) -> Option<(PathBuf, Achado)> {
    #[allow(unused_mut)] let mut pastas: Vec<PathBuf> = [app.path().download_dir().ok(), std::env::current_exe().ok().and_then(|p| p.parent().map(Into::into))].into_iter().flatten().collect();
    #[cfg(debug_assertions)] if let Ok(p) = std::env::var("CONCURSO_DOWNLOADS_TESTE") { pastas = vec![p.into()]; }
    for p in pastas { for nome in ["acervo-completo.db", "acervo-aberto.db"] {
        let arq = p.join(nome); if !arq.is_file() { continue; }
        if let Ok(c) = b.comparar_acervo(&arq) { if c.arquivo.questoes > c.agora { return Some((arq, Achado { nome: nome.into(), questoes: c.arquivo.questoes })); } }
    } }
    None
}
#[tauri::command(async)] fn achar_acervo(app: AppHandle, b: State<Biblioteca>) -> Option<Achado> { procurar_acervo(&app, &b).map(|x| x.1) }
/// Separado de `usar_acervo`: a busca sozinha nunca troca o que a pessoa escolheu na janela.
#[tauri::command(async)]
fn usar_achado(app: AppHandle, b: State<Biblioteca>) -> Res<AcervoEstado> {
    let (p, _) = procurar_acervo(&app, &b).ok_or("O arquivo não está mais na pasta.")?;
    b.trocar_acervo(&p, false, |feito, total| { let _ = app.emit("acervo_progresso", Andamento { feito, total }); })
}
#[derive(serde::Serialize)]
struct Achado { nome: String, questoes: i64 }
#[tauri::command(async)] fn voltar_acervo(b: State<Biblioteca>) -> Res<()> { b.voltar_acervo() }
struct AcervoEscolhido(Mutex<Option<PathBuf>>);

/// Versao nova achada na ultima procura, para nao procurar de novo ao instalar.
struct Achada(Mutex<Option<Update>>);
#[derive(serde::Serialize)]
struct VersaoNova { versao: String, notas: Option<String>, data: Option<String> }
fn resumo_de(u: &Update) -> VersaoNova { VersaoNova { versao: u.version.clone(), notas: u.body.clone(), data: u.raw_json["pub_date"].as_str().map(String::from) } }
/// Instalador ja baixado e com a assinatura conferida, esperando o clique da pessoa.
struct Baixada(Mutex<Option<(Update, Vec<u8>)>>);
/// So pede a lista de versoes publicada. Nada da pessoa e enviado.
async fn procurar_no_ar(app: &AppHandle) -> Res<Option<Update>> {
    use tauri_plugin_updater::Error;
    let falha = |e: Error| match e { Error::ReleaseNotFound => "Ainda não há versão publicada para comparar.".to_string(), _ => "Não foi possível procurar versão nova. Confira a internet e tente de novo.".to_string() };
    app.updater_builder().timeout(std::time::Duration::from_secs(10)).build().map_err(falha)?.check().await.map_err(falha)
}
#[tauri::command]
async fn procurar_versao(app: AppHandle, a: State<'_, Achada>) -> Res<Option<VersaoNova>> {
    let u = procurar_no_ar(&app).await?;
    let v = u.as_ref().map(resumo_de);
    *a.0.lock().unwrap_or_else(|x| x.into_inner()) = u;
    Ok(v)
}
/// So baixa e confere a assinatura: a pessoa continua usando o programa.
#[tauri::command]
async fn baixar_versao(app: AppHandle, a: State<'_, Achada>, b: State<'_, Baixada>) -> Res<VersaoNova> {
    let guardada = a.0.lock().unwrap_or_else(|x| x.into_inner()).take();
    let mut u = match guardada { Some(u) => u, None => procurar_no_ar(&app).await?.ok_or("Você já está na versão mais nova.")? };
    u.timeout = Some(std::time::Duration::from_secs(3600)); // os 10 s valem so para a procura
    let mut feito = 0u64;
    let dados = u.download(|n, total| { feito += n as u64; let _ = app.emit("versao_progresso", Andamento { feito, total: total.unwrap_or(0) }); }, || {}).await
        .map_err(|e| format!("A versão nova não foi baixada ou não passou na conferência de assinatura. Nada foi alterado. ({e})"))?;
    let v = resumo_de(&u);
    *b.0.lock().unwrap_or_else(|x| x.into_inner()) = Some((u, dados));
    Ok(v)
}
/// Fecha o programa: a tela so chama depois do clique em "Fechar e atualizar" e de tudo gravado.
#[tauri::command(async)]
fn instalar_versao(b: State<Biblioteca>, x: State<Baixada>) -> Res<()> {
    let g = x.0.lock().unwrap_or_else(|x| x.into_inner());
    let (u, dados) = g.as_ref().ok_or("Baixe a versão nova antes de instalar.")?;
    b.antes_de_sair(|| u.install(dados))?.map_err(|e| format!("Não foi possível instalar: {e}"))
}

fn main() {
    tauri::Builder::default().manage(lan::Troca::default()).plugin(tauri_plugin_dialog::init()).plugin(tauri_plugin_updater::Builder::new().build()).manage(Escolhida(Mutex::new(None))).manage(Achada(Mutex::new(None))).manage(Baixada(Mutex::new(None))).manage(AcervoEscolhido(Mutex::new(None)))
        .setup(|app| {
            #[allow(unused_mut)] let mut pasta = app.path().app_local_data_dir()?;
            #[cfg(debug_assertions)] if let Ok(p) = std::env::var("CONCURSO_DADOS_TESTE") { pasta = p.into(); }
            #[allow(unused_mut)] let mut arq = app.path().resolve("acervo.db", tauri::path::BaseDirectory::Resource)?;
            #[allow(unused_mut)] let mut material = app.path().resolve("material.db", tauri::path::BaseDirectory::Resource)?;
            #[cfg(debug_assertions)] if let Ok(p) = std::env::var("CONCURSO_ACERVO_TESTE") { arq = p.into(); }
            #[cfg(debug_assertions)] if let Ok(p) = std::env::var("CONCURSO_MATERIAL_TESTE") { material = p.into(); }
            // sem o acervo, o aplicativo ainda abre com as provas da pessoa. Em teste, o arquivo do projeto nunca e movido.
            match Biblioteca::abrir_instalado(&pasta, Some(&arq), Some(&material), !cfg!(debug_assertions)) {
                Ok(b) => { app.manage(b); }
                Err(e) => { app.dialog().message(e).title("Projeto Concurso").kind(MessageDialogKind::Error).blocking_show(); std::process::exit(1); }
            }
            // Logo apos fechar o aplicativo, o WebView2 ainda segura a pasta e a janela nao abriria: espera soltar, por ate 15 s.
            // So ha um aplicativo aberto por vez (Biblioteca::abrir garante), entao a trava so pode ser da abertura anterior.
            let web = std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").map(std::path::PathBuf::from).unwrap_or(app.path().app_local_data_dir()?).join("EBWebView").join("lockfile");
            #[cfg(debug_assertions)] let inicio = std::time::Instant::now();
            for _ in 0..300 { if !web.exists() || std::fs::OpenOptions::new().write(true).open(&web).is_ok() { break; } std::thread::sleep(std::time::Duration::from_millis(50)); }
            #[cfg(debug_assertions)] eprintln!("espera da trava: {} ms", inicio.elapsed().as_millis());
            // mesmo sem a trava, o WebView2 pode responder "em uso" por um instante: tenta de novo por ate 10 s
            let janela = app.config().app.windows[0].clone(); let mut vez = 0;
            while let Err(e) = tauri::WebviewWindowBuilder::from_config(app.handle(), &janela)?.build() {
                #[cfg(debug_assertions)] eprintln!("janela, tentativa {vez}: {e}");
                vez += 1; if vez >= 40 { app.dialog().message(format!("Não foi possível abrir a janela. Espere alguns segundos e abra o aplicativo de novo.\n\n{e}")).title("Projeto Concurso").kind(MessageDialogKind::Error).blocking_show(); std::process::exit(1); }
                std::thread::sleep(std::time::Duration::from_millis(250));
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![iniciar_troca_celular, parar_troca_celular, ler_arquivos_pdf, renomear_caderno, arquivar_caderno, acervo_raio_x, lei_incidencia, acervo_ineditas_topico, importar, importar_caminhos, acervo_indice, adotar, itens, montar, textos_de, comentario, imagem, material, procurar_lei, descartar, todos_eventos, guardar, indice, textos, procurar, ler_pdf, listar, criar, eventos, registrar, concluir, posicao, registrar_geral, gerais, protecao, ultima_copia, copiar, escolher_copia, restaurar, acervo_estado, baixar_acervo_aberto, escolher_acervo, usar_acervo, aplicar_pacote_acervo, ativar_acervo, achar_acervo, usar_achado, voltar_acervo, procurar_versao, baixar_versao, instalar_versao])
        .run(tauri::generate_context!()).expect("falha ao iniciar");
}

#[test]
fn leitura_pdf_em_lote() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    std::fs::create_dir(&dir).unwrap();
    let caminho = |nome: &str| dir.join(nome).to_string_lossy().into_owned();
    for nome in ["a.PDF", "b.pdf", "c.txt"] { std::fs::write(caminho(nome), b"%PDF-1.7").unwrap(); }
    let l = ler_arquivos_pdf(vec![caminho("a.PDF"), caminho("b.pdf")]).unwrap();
    assert_eq!(l.len(), 2);
    assert_eq!(l[1].nome, "b.pdf");
    assert_eq!(l[0].bytes, b"%PDF-1.7");
    assert!(ler_arquivos_pdf(vec![caminho("c.txt")]).is_err());
    std::fs::File::create(caminho("grande.pdf")).unwrap().set_len((200 << 20) + 1).unwrap();
    assert!(ler_arquivos_pdf(vec![caminho("grande.pdf")]).is_err());
    std::fs::remove_dir_all(dir).unwrap();
}

#[test]
fn importar_lote_preserva_pdfs_e_informa_falhas() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    let b = Biblioteca::abrir(&dir).unwrap();
    let caminhos = ["um.PDF", "pacote.json", "ruim.pdf", "dois.pdf"].map(|nome| dir.join(nome));
    for (p, dados) in caminhos.iter().zip(["%PDF-1.4", "{}", "invalido", "%PDF-1.7"]) {
        std::fs::write(p, dados).unwrap();
    }
    let lote = importar_lote(&b, caminhos.clone(), true);
    assert_eq!(lote.documentos.len(), 2);
    assert_eq!(lote.falhas.len(), 2);
    assert!(lote.falhas[0].starts_with("pacote.json:"));
    assert!(lote.falhas[1].starts_with("ruim.pdf:"));
    assert_eq!(importar_lote(&b, [caminhos[1].clone()], false).documentos.len(), 1);
    drop(b);
    std::fs::remove_dir_all(dir).unwrap();
}
