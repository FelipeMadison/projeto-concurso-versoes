//! Biblioteca local: PDF por SHA-256, banco cifrado e eventos imutaveis.
use rusqlite::{params, Connection, OptionalExtension, Transaction, TransactionBehavior};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{collections::{BTreeSet, HashMap}, fs, io::Write, path::{Path, PathBuf}, sync::{Arc, Mutex, RwLock}, time::Duration};
use windows_sys::Win32::{Foundation::LocalFree, Security::Cryptography::*};

mod acervo;
mod guardado;
pub use acervo::{Acervo, Material};
pub use guardado::{AcervoEstado, Comparacao};
use acervo::{fixo, sem_arquivo, SHA_ACERVO, SHA_OAB};

type Selecao = Vec<(String, i64)>;
pub type ResultadoBusca = (Selecao, Vec<i64>);
pub type Res<T> = Result<T, String>;
fn txt<E: std::fmt::Display>(e: E) -> String { e.to_string() }
const MAX_PDF: u64 = 200 * 1024 * 1024;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Config { pub nome: String, pub primeira: i64, pub quantidade: i64, pub alternativas: String, pub desconto_erro: f64, pub anulada_pontua: bool }
impl Config {
    fn validar(&self) -> Res<()> {
        let n = self.nome.trim().chars().count();
        if n == 0 || n > 120 { return Err("Dê um nome de até 120 letras.".into()); }
        if !(1..=9999).contains(&self.primeira) || !(1..=300).contains(&self.quantidade) { return Err("Confira a primeira questão e a quantidade (de 1 a 300).".into()); }
        if !["ABCDE", "ABCD", "CE"].contains(&self.alternativas.as_str()) || ![0.0, 0.5, 1.0].contains(&self.desconto_erro) { return Err("Formato de prova desconhecido.".into()); }
        Ok(())
    }
    fn questao(&self, v: &Value) -> Res<i64> {
        v["questao"].as_i64().filter(|q| (self.primeira..self.primeira + self.quantidade).contains(q)).ok_or_else(|| "Questão fora da prova.".into())
    }
    fn letra(&self, v: &Value) -> bool { v.as_str().is_some_and(|s| s.len() == 1 && self.alternativas.contains(s)) }
}
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Evento { pub seq: i64, pub id: String, pub tipo: String, pub corpo: Value, #[serde(rename = "criadoEm")] pub criado_em: String }
#[derive(Deserialize)]
pub struct Nova { pub id: String, pub sha: String, pub config: Config, pub eventos: Vec<(String, String, Value)> }
#[derive(Serialize)]
pub struct Documento { pub sha: String, pub nome: String }
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Caderno { pub id: String, pub sha: String, pub config: Config, pub criado_em: String, pub respondidas: i64, pub concluido: bool, pub pagina: i64, pub questao: i64, pub tem_pdf: bool, pub arquivado: bool }

fn dpapi(dados: &[u8], proteger: bool) -> Res<Vec<u8>> {
    let ent = CRYPT_INTEGER_BLOB { cbData: dados.len() as u32, pbData: dados.as_ptr() as *mut u8 };
    let mut sai = CRYPT_INTEGER_BLOB { cbData: 0, pbData: std::ptr::null_mut() };
    // SAFETY: ponteiros validos durante a chamada; a saida e copiada e liberada com LocalFree.
    unsafe {
        let ok = if proteger { CryptProtectData(&ent, std::ptr::null(), std::ptr::null(), std::ptr::null(), std::ptr::null(), CRYPTPROTECT_UI_FORBIDDEN, &mut sai) }
                 else { CryptUnprotectData(&ent, std::ptr::null_mut(), std::ptr::null(), std::ptr::null(), std::ptr::null(), CRYPTPROTECT_UI_FORBIDDEN, &mut sai) };
        if ok == 0 { return Err(txt(std::io::Error::last_os_error())); }
        let v = std::slice::from_raw_parts(sai.pbData, sai.cbData as usize).to_vec();
        LocalFree(sai.pbData as _);
        Ok(v)
    }
}
/// Grava num arquivo ao lado e troca o nome: ou fica completo, ou nao aparece.
fn gravar(arq: &Path, dados: &[u8]) -> Res<()> {
    let tmp = arq.with_extension("parcial");
    let r = (|| { let mut f = fs::File::create(&tmp)?; f.write_all(dados)?; f.sync_all()?; drop(f); fs::rename(&tmp, arq) })();
    if r.is_err() { let _ = fs::remove_file(&tmp); }
    r.map_err(txt)
}
fn chave(pasta: &Path) -> Res<String> {
    let arq = pasta.join("chave.bin");
    if arq.exists() { return String::from_utf8(dpapi(&fs::read(&arq).map_err(txt)?, false).map_err(|_| "Não foi possível abrir a chave dos seus dados neste usuário do Windows.")?).map_err(txt); }
    if pasta.join("estudo.db").exists() { return Err("O arquivo chave.bin sumiu. Seus dados continuam guardados, mas não abrem sem ele. Restaure o arquivo antes de continuar.".into()); }
    let mut b = [0u8; 32];
    getrandom::fill(&mut b).map_err(txt)?;
    let k: String = b.iter().map(|x| format!("{x:02x}")).collect();
    gravar(&arq, &dpapi(k.as_bytes(), true)?)?;
    Ok(k)
}
const GUARDA: usize = 5; // quantas copias automaticas ficam
#[derive(Serialize, Clone, Debug, PartialEq, Default)]
pub struct Protecao { pub recuperada: Option<String>, pub automatica: Option<String>, pub falhou: bool }
/// Abre com a chave e confere o arquivo. O primeiro valor do erro diz se o arquivo esta danificado; outra falha nunca aciona a recuperacao.
fn abrir_banco(arq: &Path, k: &str) -> std::result::Result<Connection, (bool, String)> {
    let ruim = |e: rusqlite::Error| { let c = e.sqlite_error_code(); (matches!(c, Some(rusqlite::ErrorCode::NotADatabase | rusqlite::ErrorCode::DatabaseCorrupt)), "A chave não abre este banco de dados.".to_string()) };
    let db = Connection::open(arq).map_err(|e| (false, txt(e)))?; db.pragma_update(None, "key", k).map_err(ruim)?;
    db.query_row("SELECT count(*) FROM sqlite_master", [], |r| r.get::<_, i64>(0)).map_err(ruim)?;
    let ok: String = db.query_row("PRAGMA quick_check(1)", [], |r| r.get(0)).map_err(ruim)?;
    if ok == "ok" { Ok(db) } else { Err((true, "O arquivo dos seus dados está danificado.".into())) }
}
/// Arquivo vazio ou sem as tabelas do aplicativo abre no SQLite, mas nao tem os dados.
fn com_dados(db: &Connection) -> bool { db.query_row("SELECT count(*)=2 FROM sqlite_master WHERE type='table' AND name IN ('evento','caderno')", [], |r| r.get(0)).unwrap_or(false) }
/// Copias automaticas, da mais antiga para a mais nova: dia e caminho.
fn automaticas(pasta: &Path) -> Vec<(String, PathBuf)> {
    let mut l: Vec<_> = fs::read_dir(pasta.join("seguranca")).into_iter().flatten().flatten().filter_map(|e| { let n = e.file_name().to_string_lossy().into_owned(); let d = n.strip_prefix("estudo-")?.strip_suffix(".db")?.to_string(); dia(&json!(d)).then(|| (d, e.path())) }).collect(); l.sort(); l
}
/// Arquivo danificado ou sumido: volta a copia automatica mais nova que abrir. O danificado e guardado, nunca apagado.
fn abrir_ou_recuperar(pasta: &Path, k: &str) -> Res<(Connection, Option<String>)> {
    let arq = pasta.join("estudo.db"); let copias = automaticas(pasta); let existe = arq.exists();
    if existe || copias.is_empty() { match abrir_banco(&arq, k) { Ok(db) if copias.is_empty() || com_dados(&db) => return Ok((db, None)), Ok(_) => {} Err((danificado, e)) => if !danificado || copias.is_empty() { return Err(e); } } }
    let boa = copias.iter().rev().find(|(_, c)| abrir_banco(c, k).is_ok_and(|db| com_dados(&db))).ok_or("O arquivo dos seus dados está danificado e nenhuma cópia automática abre. Nada foi apagado.")?;
    let marca = uuid::Uuid::new_v4();
    for fim in ["", "-wal", "-shm"] { let de = pasta.join(format!("estudo.db{fim}")); if de.exists() { fs::rename(&de, pasta.join("seguranca").join(format!("danificado-{marca}.db{fim}"))).map_err(txt)?; } }
    gravar(&arq, &fs::read(&boa.1).map_err(txt)?)?; Ok((abrir_banco(&arq, k).map_err(|x| x.1)?, Some(boa.0.clone())))
}
/// Uma copia por dia de uso, no mesmo computador e com a mesma chave. Falhar aqui nunca impede de estudar.
fn copia_automatica(pasta: &Path, k: &str, db: &Connection) -> Res<Option<String>> {
    if db.query_row("SELECT NOT EXISTS(SELECT 1 FROM evento) AND NOT EXISTS(SELECT 1 FROM geral)", [], |r| r.get::<_, bool>(0)).map_err(txt)? { return Ok(None); }
    let hoje: String = db.query_row("SELECT strftime('%Y-%m-%d','now','localtime')", [], |r| r.get(0)).map_err(txt)?; let l = automaticas(pasta);
    if l.iter().any(|(d, _)| *d == hoje) { return Ok(Some(hoje)); }
    // sem nada no WAL, o arquivo principal esta completo; so este processo o usa
    if db.query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |r| r.get::<_, i64>(0)).map_err(txt)? != 0 { return Err("Banco em uso.".into()); }
    let guarda = pasta.join("seguranca"); fs::create_dir_all(&guarda).map_err(txt)?; let nova = guarda.join(format!("estudo-{hoje}.db")); let tmp = guarda.join("nova.parcial");
    let r = (|| { fs::copy(pasta.join("estudo.db"), &tmp).map_err(txt)?; drop(abrir_banco(&tmp, k).map_err(|x| x.1)?); fs::File::options().write(true).open(&tmp).and_then(|f| f.sync_all()).map_err(txt)?; fs::rename(&tmp, &nova).map_err(txt) })();
    for f in ["nova.parcial-wal", "nova.parcial-shm"] { let _ = fs::remove_file(guarda.join(f)); } if let Err(e) = r { let _ = fs::remove_file(&tmp); return Err(e); }
    for (_, velha) in l.iter().rev().skip(GUARDA - 1) { let _ = fs::remove_file(velha); }
    Ok(Some(hoje))
}
fn id_valido(id: &str) -> Res<()> { uuid::Uuid::parse_str(id).map(|_| ()).map_err(|_| "Identificador inválido.".into()) }

#[derive(Serialize, Debug, PartialEq)]
pub struct Copia { pub provas: usize, pub respostas: usize, #[serde(rename = "pdfsFaltando")] pub pdfs_faltando: usize }
#[derive(Serialize, Debug, PartialEq, Default)]
pub struct Restauro { pub novas: usize, pub atualizadas: usize, pub iguais: usize, pub divergentes: Vec<String>, #[serde(rename = "pdfsFaltando")] pub pdfs_faltando: usize }

const MARCA: i32 = 0x434F_4E43; // "CONC": identifica o arquivo de copia
const VERSAO_COPIA: i32 = 9; // 9: editais, cartoes e opcoes de revisao; 8: redacoes e topicos estudados; 7: questoes escondidas; 2: passou a ter revisoes; 3: materias; 4: modalidades, relatos e registros gerais; 5: questoes completas; 6: acervo, simulado montado, favoritas e listas
/// Arquivo de copia: outro banco cifrado, com a senha do usuario. O prefixo impede que a senha seja lida como chave crua ("raw:").
fn abrir_copia(arq: &Path, senha: &str, criar: bool) -> Res<Connection> {
    use rusqlite::OpenFlags as F;
    if senha.chars().count() < 10 { return Err("A senha precisa ter pelo menos 10 caracteres.".into()); }
    let c = Connection::open_with_flags(arq, if criar { F::SQLITE_OPEN_READ_WRITE | F::SQLITE_OPEN_CREATE } else { F::SQLITE_OPEN_READ_ONLY }).map_err(|_| "Não foi possível abrir o arquivo.")?;
    c.query_row("PRAGMA cipher='chacha20'", [], |_| Ok(())).optional().map_err(txt)?;
    c.query_row("PRAGMA kdf_iter=600000", [], |_| Ok(())).optional().map_err(txt)?;
    c.pragma_update(None, "key", format!("senha:{senha}")).map_err(txt)?;
    if !criar {
        c.query_row("SELECT count(*) FROM sqlite_master", [], |r| r.get::<_, i64>(0)).map_err(|_| "Senha errada, ou o arquivo não é uma cópia do Projeto Concurso.")?;
        c.execute_batch("PRAGMA trusted_schema=OFF").map_err(txt)?;
        let n = |p: &str| c.query_row(p, [], |r| r.get::<_, i32>(0)).map_err(txt);
        if n("PRAGMA application_id")? != MARCA { return Err("O arquivo não é uma cópia do Projeto Concurso.".into()); }
        let v = n("PRAGMA user_version")?;
        if v > VERSAO_COPIA { return Err("Esta cópia foi feita por uma versão mais nova do aplicativo.".into()); }
        if v < 1 { return Err("O arquivo não é uma cópia do Projeto Concurso.".into()); }
        let ok: String = c.query_row("PRAGMA integrity_check", [], |r| r.get(0)).map_err(|_| "A cópia está danificada.")?;
        if ok != "ok" { return Err("A cópia está danificada.".into()); }
    }
    Ok(c)
}
fn sha_de(dados: &[u8]) -> String { Sha256::digest(dados).iter().map(|b| format!("{b:02x}")).collect() }
/// Mesmo registro nos dois lados. O numero apontado pela conclusao muda de um computador para outro.
/// O que veio com a prova (texto, modo, materias e chave do acervo) e o mesmo registro em qualquer computador, ainda que guardado em outra hora.
fn mesmo(a: &Linha, b: &Linha) -> bool { a.1 == b.1 && a.2 == b.2 && (a.4 == b.4 || matches!(a.2.as_str(), "questoes" | "modo" | "materias" | "chave" | "montada")) && (a.3 == b.3 || a.2 == "conclusao") }
type Linha = (i64, String, String, String, String); // seq, id, tipo, corpo, criado_em
// Só nome e arquivamento podem divergir. O histórico de estudo precisa
// continuar sendo um prefixo do outro, inclusive após várias restaurações.
fn eventos_a_importar(local: &[Linha], origem: &[Linha]) -> Option<Vec<bool>> {
    if local.iter().zip(origem).all(|(a,b)| mesmo(a,b)) {
        return Some((0..origem.len()).map(|i| i >= local.len()).collect());
    }
    let estudo = |e: &&Linha| !matches!(e.2.as_str(), "nome" | "arquivo");
    let mut aqui = local.iter().filter(estudo);
    let mut importar = vec![false; origem.len()];
    for (i, e) in origem.iter().enumerate().filter(|(_, e)| estudo(e)) {
        match aqui.next() {
            Some(a) if !mesmo(a, e) => return None,
            Some(_) => {}
            None => importar[i] = true,
        }
    }
    for tipo in ["nome", "arquivo"] {
        let anteriores: HashMap<_, _> = local.iter().filter(|e| e.2 == tipo).map(|e| (&e.1, e)).collect();
        let atual = local.iter().rev().find(|e| e.2 == tipo);
        let mut ultimo = None;
        for (i, e) in origem.iter().enumerate().filter(|(_, e)| e.2 == tipo) {
            if let Some(a) = anteriores.get(&e.1) {
                if !mesmo(a, e) { return None; }
            } else if atual.is_none() {
                importar[i] = true;
            }
            ultimo = Some((i, e));
        }
        if let (Some(a), Some((i, e))) = (atual, ultimo) {
            // Desempate estável entre computadores na mesma fração de segundo.
            importar[i] = !anteriores.contains_key(&e.1) && (e.4.as_str(), &e.1) > (a.4.as_str(), &a.1);
        }
    }
    Some(importar)
}

fn linhas(c: &Connection, caderno: &str) -> Res<Vec<Linha>> {
    let mut q = c.prepare("SELECT seq,id,tipo,corpo,criado_em FROM evento WHERE caderno=? ORDER BY seq").map_err(txt)?;
    let l = q.query_map([caderno], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?))).map_err(txt)?.collect::<Result<_, _>>().map_err(txt); l
}

/// O que ja aconteceu no caderno e limita o que ainda pode ser gravado.
#[derive(Default)]
struct Estado { fim: bool, modo: String, modo_todo: Value, chave: Option<Value>, conferidas: BTreeSet<i64> }
impl Estado {
    fn anotar(&mut self, tipo: &str, corpo: &Value) {
        match tipo {
            "conclusao" => self.fim = true,
            "modo" => { self.modo = corpo["modo"].as_str().unwrap_or_default().into(); self.modo_todo = corpo.clone(); }
            "chave" => self.chave = Some(corpo.clone()),
            "conferida" => self.conferidas.extend(corpo["questoes"].as_array().into_iter().flatten().filter_map(Value::as_i64)),
            _ => {}
        }
    }
    fn ler(c: &Connection, caderno: &str) -> Res<Self> {
        let mut e = Self::default(); let mut q = c.prepare("SELECT tipo,corpo FROM evento WHERE caderno=? AND tipo IN ('modo','chave','conferida','conclusao') ORDER BY seq").map_err(txt)?; let mut l = q.query([caderno]).map_err(txt)?;
        while let Some(r) = l.next().map_err(txt)? { e.anotar(&r.get::<_, String>(0).map_err(txt)?, &serde_json::from_str(&r.get::<_, String>(1).map_err(txt)?).map_err(txt)?); }
        Ok(e)
    }
}
fn campos(v: &Value, n: usize) -> bool { v.as_object().is_some_and(|o| o.len() == n) }
fn texto(v: &Value, max: usize) -> bool { v.as_str().is_some_and(|s| s.chars().count() <= max && !s.chars().any(|c| c.is_control() && c != '\n')) }
fn dia(v: &Value) -> bool { v.as_str().is_some_and(|s| { let b = s.as_bytes(); b.len() == 10 && b.iter().enumerate().all(|(i, x)| if i == 4 || i == 7 { *x == b'-' } else { x.is_ascii_digit() }) && (1..=12).contains(&s[5..7].parse().unwrap_or(0)) && (1..=31).contains(&s[8..].parse().unwrap_or(0)) }) }
/// Questoes lidas do PDF ou de um pacote: texto para mostrar, sem o gabarito (que fica em `chave`).
fn validar_questoes(c: &Config, v: &Value) -> Res<()> {
    let ruim = || "As questões lidas não são válidas.".to_string(); let l = v["itens"].as_array().filter(|l| campos(v, 1) && !l.is_empty() && (l.len() as i64) <= c.quantidade).ok_or_else(ruim)?;
    let nulo = |x: &Value, n: usize| x.is_null() || texto(x, n);
    let mut antes = i64::MIN;
    for x in l {
        let q = c.questao(x)?; if q <= antes { return Err(ruim()); } antes = q;
        let curtos = ["materia", "assunto", "codigo", "banca", "orgao", "prova"].iter().all(|k| nulo(&x[*k], 300)); let alt = x["alternativas"].as_array().is_some_and(|a| a.len() <= 5 && a.iter().all(|t| texto(t, 6000)));
        let areas = ["areas", "figuras"].iter().all(|k| x[*k].as_array().is_some_and(|a| a.len() <= 20 && a.iter().all(|r| r.as_array().is_some_and(|r| r.len() == 5 && r.iter().all(|n| n.as_f64().is_some_and(|n| (0.0..=100_000.0).contains(&n)))))));
        let ano = x["ano"].is_null() || x["ano"].as_i64().is_some_and(|a| (1900..=2100).contains(&a));
        if !campos(x, 15) || !texto(&x["enunciado"], 30_000) || !nulo(&x["apoio"], 40_000) || !curtos || !alt || !areas || !ano || !x["figura"].is_boolean() || !x["ce"].is_boolean() { return Err(ruim()); }
    }
    Ok(())
}
/// Minusculas e sem acento, para buscar e reconhecer a mesma questao em duas provas.
// Siglas curtas e frases exigem palavra inteira. Termos maiores aceitam prefixo.
fn encontra_termo(texto: &str, termo: &str, prefixo: bool) -> bool {
    let parcial = prefixo && termo.chars().count() >= 4;
    texto.match_indices(termo).any(|(i, _)| {
        !texto[..i].ends_with(char::is_alphanumeric)
            && (parcial || !texto[i + termo.len()..].starts_with(char::is_alphanumeric))
    })
}

fn simples(s: &str) -> String {
    s.chars().flat_map(char::to_lowercase).map(|c| match c { 'á' | 'à' | 'â' | 'ã' | 'ä' => 'a', 'é' | 'ê' | 'è' | 'ë' => 'e', 'í' | 'ì' | 'î' | 'ï' => 'i', 'ó' | 'ô' | 'õ' | 'ò' | 'ö' => 'o', 'ú' | 'ù' | 'û' | 'ü' => 'u', 'ç' => 'c', c => c }).collect::<String>().split_whitespace().collect::<Vec<_>>().join(" ")
}
/// Registros que nao pertencem a uma prova: rotina, plano do dia, etapas feitas e avaliacoes adiadas.
fn validar_geral(tipo: &str, c: &Value) -> Res<()> {
    let curto = |v: &Value, max: usize| texto(v, max) && v != "";
    let min = |v: &Value, de: i64| v.as_i64().is_some_and(|m| (de..=720).contains(&m)); let etapa = |v: &Value| texto(v, 200) && v != "";
    // o edital cheio (40 materias de 200 topicos) precisa caber
    let ok = c.to_string().len() <= match tipo { "redacao" => 80_000, "edital" => 12_000_000, "estado_local" => 4 * 1024 * 1024, _ => 20_000 } && match tipo {
        "estado_local" => campos(c, 2) && curto(&c["chave"], 64) && c.get("valor").is_some(),
        // cada gravacao guarda o texto inteiro; vale a ultima de cada redacao
        "redacao" => campos(c, 10) && c["redacao"].as_str().is_some_and(|i| id_valido(i).is_ok()) && (c["proposta"].is_null() || c["proposta"].as_i64().is_some_and(|n| n > 0)) && texto(&c["guia"], 60) && texto(&c["tema"], 12_000) && texto(&c["texto"], 30_000)
            && (c["linhas"].is_null() || c["linhas"].as_i64().is_some_and(|n| (1..=300).contains(&n))) && c["segundos"].as_i64().is_some_and(|n| (0..=360_000).contains(&n)) && c["pronta"].is_boolean() && c["sim"].is_boolean()
            && c["notas"].as_array().is_some_and(|l| l.len() <= 20 && l.iter().all(|x| x.as_array().is_some_and(|x| x.len() == 3 && texto(&x[0], 300) && x[1..].iter().all(|n| n.is_null() || n.as_f64().is_some_and(|n| (0.0..=1000.0).contains(&n)))))),
        "topico" => campos(c, 3) && etapa(&c["materia"]) && etapa(&c["topico"]) && c["sim"].is_boolean(),
        "rotina" => campos(c, 4) && c["objetivo"].as_str().is_some_and(|o| ["descobrir", "base", "edital"].contains(&o)) && texto(&c["nome"], 120) && min(&c["minutos"], 10)
            && c["dias"].as_array().is_some_and(|d| d.len() <= 7 && d.iter().enumerate().all(|(i, x)| x.as_i64().is_some_and(|n| (0..7).contains(&n)) && !d[..i].contains(x))),
        "plano" => campos(c, 4) && dia(&c["dia"]) && min(&c["minutos"], 5) && c["puladas"].as_array().is_some_and(|p| p.iter().all(etapa)) && c["etapas"].as_array().is_some_and(|e| e.iter().all(|x| campos(x, 2) && etapa(&x["id"]) && min(&x["minutos"], 1))),
        "feita" => campos(c, 5) && dia(&c["dia"]) && etapa(&c["etapa"]) && c["feita"].is_boolean() && texto(&c["titulo"], 300) && min(&c["minutos"], 1),
        "avaliacao" => campos(c, 3) && c["caderno"].as_str().is_some_and(|i| id_valido(i).is_ok()) && dia(&c["ate"]) && c["acao"].as_str().is_some_and(|a| ["adiar", "recusar"].contains(&a)),
        "favorita" => campos(c, 3) && c["caderno"].as_str().is_some_and(|i| id_valido(i).is_ok()) && c["questao"].as_i64().is_some_and(|q| (1..=10_299).contains(&q)) && c["sim"].is_boolean(),
        "oculta" => campos(c, 4) && c["caderno"].as_str().is_some_and(|i| id_valido(i).is_ok()) && c["questao"].as_i64().is_some_and(|q| (1..=10_299).contains(&q)) && c["sim"].is_boolean() && texto(&c["motivo"], 40),
        "lista" => campos(c, 3) && etapa(&c["nome"]) && texto(&c["filtros"], 8000) && c["sim"].is_boolean(), // combinacao de filtros com nome; `sim` falso tira da tela
        "colecoes" => campos(c, 1) && c["ocultas"].as_array().is_some_and(|l| l.len() <= 50 && l.iter().all(etapa)),
        "revisao_opcoes" => campos(c, 1) && c["inseguros"].is_boolean(),
        "cartao" => campos(c, 3) && c["id"].as_str().and_then(|i| i.strip_prefix('c')).is_some_and(|h| h.len() == 10 && h.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))) && curto(&c["materia"], 120) && c["lembrou"].is_boolean(),
        "edital" => campos(c, 6) && c["id"].as_str().is_some_and(|i| id_valido(i).is_ok()) && curto(&c["nome"], 120) && texto(&c["banca"], 80) && c.get("prova").is_some_and(|p| p.is_null() || dia(p)) && c["arquivado"].is_boolean()
            && c["materias"].as_array().is_some_and(|l| l.len() <= 40 && l.iter().all(|m| campos(m, 3) && curto(&m["nome"], 120) && m.get("peso").is_some_and(|p| p.is_null() || p.as_f64().is_some_and(|p| p > 0.0 && p <= 1000.0))
                && m["topicos"].as_array().is_some_and(|t| t.len() <= 200 && t.iter().all(|t| campos(t, 2) && curto(&t["id"], 40) && curto(&t["nome"], 300))))),
        "edital_marca" => campos(c, 4) && c["edital"].as_str().is_some_and(|i| id_valido(i).is_ok()) && curto(&c["topico"], 40) && c["etapa"].as_str().is_some_and(|e| ["teoria", "questoes", "revisao"].contains(&e)) && c["feito"].is_boolean(),
        _ => false,
    };
    if ok { Ok(()) } else { Err("Registro inválido.".into()) }
}
/// O acervo aberto, de que arquivo veio e o que avisar. Troca inteiro, com o programa aberto.
#[derive(Default)]
struct EmUso { acervo: Option<Arc<Acervo>>, arquivo: Option<PathBuf>, aviso: Option<String> }
pub struct Biblioteca { pasta: PathBuf, db: Mutex<Connection>, em_uso: RwLock<EmUso>, material: Option<Material>, troca: Mutex<()>, chave: String, protecao: Mutex<Protecao>, _trava: fs::File }
impl Biblioteca {
    pub fn abrir(pasta: &Path) -> Res<Self> { Self::abrir_com(pasta, None) }
    pub fn abrir_com(pasta: &Path, acervo: Option<Acervo>) -> Res<Self> {
        fs::create_dir_all(pasta.join("documentos")).map_err(txt)?;
        let trava = fs::File::create(pasta.join("em-uso")).map_err(txt)?;
        trava.try_lock().map_err(|_| "O aplicativo já está aberto.")?;
        let k = chave(pasta)?;
        let (db, recuperada) = abrir_ou_recuperar(pasta, &k)?;
        db.busy_timeout(Duration::from_secs(3)).map_err(txt)?;
        db.execute_batch("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;
            CREATE TABLE IF NOT EXISTS documento(sha TEXT PRIMARY KEY, nome TEXT NOT NULL, criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ'))) STRICT;
            CREATE TABLE IF NOT EXISTS caderno(id TEXT PRIMARY KEY, sha TEXT NOT NULL REFERENCES documento(sha), config TEXT NOT NULL, criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ'))) STRICT;
            CREATE TABLE IF NOT EXISTS evento(seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, caderno TEXT NOT NULL REFERENCES caderno(id), tipo TEXT NOT NULL, corpo TEXT NOT NULL, criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ'))) STRICT;
            CREATE INDEX IF NOT EXISTS evento_caderno ON evento(caderno, seq);
            CREATE TABLE IF NOT EXISTS posicao(caderno TEXT PRIMARY KEY REFERENCES caderno(id), pagina INTEGER NOT NULL, questao INTEGER NOT NULL) STRICT;
            CREATE TRIGGER IF NOT EXISTS evento_nao_muda BEFORE UPDATE ON evento BEGIN SELECT RAISE(ABORT,'evento imutavel'); END;
            CREATE TRIGGER IF NOT EXISTS evento_nao_some BEFORE DELETE ON evento BEGIN SELECT RAISE(ABORT,'evento imutavel'); END;
            CREATE TRIGGER IF NOT EXISTS caderno_nao_muda BEFORE UPDATE ON caderno BEGIN SELECT RAISE(ABORT,'caderno imutavel'); END;
            CREATE TABLE IF NOT EXISTS geral(id TEXT PRIMARY KEY, tipo TEXT NOT NULL, corpo TEXT NOT NULL, criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ'))) STRICT;
            CREATE TRIGGER IF NOT EXISTS geral_nao_muda BEFORE UPDATE ON geral BEGIN SELECT RAISE(ABORT,'evento imutavel'); END;
            CREATE TRIGGER IF NOT EXISTS geral_nao_some BEFORE DELETE ON geral BEGIN SELECT RAISE(ABORT,'evento imutavel'); END;
            CREATE TABLE IF NOT EXISTS ajuste(nome TEXT PRIMARY KEY, valor TEXT NOT NULL) STRICT;
            PRAGMA user_version=1;").map_err(txt)?;
        let automatica = copia_automatica(pasta, &k, &db);
        Ok(Self { pasta: pasta.into(), db: Mutex::new(db), em_uso: RwLock::new(EmUso { acervo: acervo.map(Arc::new), ..Default::default() }), material: None, troca: Mutex::new(()), chave: k, protecao: Mutex::new(Protecao { recuperada, automatica: automatica.as_ref().ok().cloned().flatten(), falhou: automatica.is_err() }), _trava: trava })
    }
    /// Como estao as copias automaticas e se esta abertura precisou de uma delas.
    pub fn protecao(&self) -> Protecao { self.protecao.lock().map(|p| p.clone()).unwrap_or_default() }
    /// Aplicativo aberto por muito tempo: faz a copia do dia se ela ainda nao existe.
    pub fn proteger(&self) -> Protecao {
        let Ok(db) = self.db.lock() else { return self.protecao(); }; let r = copia_automatica(&self.pasta, &self.chave, &db); drop(db);
        if let Ok(mut p) = self.protecao.lock() { p.falhou = r.is_err(); if let Ok(Some(d)) = r { p.automatica = Some(d); } } self.protecao()
    }
    fn db(&self) -> std::sync::MutexGuard<'_, Connection> { self.db.lock().unwrap_or_else(|e| e.into_inner()) }
    fn caminho(&self, sha: &str) -> Res<PathBuf> {
        if sha.len() != 64 || !sha.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f')) { return Err("Documento inválido.".into()); }
        Ok(self.pasta.join("documentos").join(format!("{sha}.pdf")))
    }
    pub fn importar(&self, origem: &Path) -> Res<Documento> {
        if fs::metadata(origem).map_err(|_| "Não foi possível ler o arquivo.")?.len() > MAX_PDF { return Err("O PDF passa de 200 MB.".into()); }
        let nome: String = origem.file_stem().map(|n| n.to_string_lossy().chars().take(120).collect()).unwrap_or_default();
        self.importar_dados(&nome, &fs::read(origem).map_err(|_| "Não foi possível ler o arquivo.")?)
    }
    pub fn importar_dados(&self, nome: &str, dados: &[u8]) -> Res<Documento> {
        if !dados[..dados.len().min(1024)].windows(5).any(|w| w == b"%PDF-") && dados.iter().find(|b| !b.is_ascii_whitespace() && ![0xEF, 0xBB, 0xBF].contains(*b)) != Some(&b'{') { return Err("Este arquivo não é um PDF nem um pacote de questões.".into()); }
        let sha = sha_de(dados);
        let destino = self.caminho(&sha)?;
        if !fs::read(&destino).is_ok_and(|x| x == dados) { gravar(&destino, dados)?; }
        let db = self.db();
        db.execute("INSERT OR IGNORE INTO documento(sha,nome) VALUES(?,?)", params![sha, nome]).map_err(txt)?;
        db.query_row("SELECT sha,nome FROM documento WHERE sha=?", [&sha], |r| Ok(Documento { sha: r.get(0)?, nome: r.get(1)? })).map_err(txt)
    }
    pub fn ler(&self, sha: &str) -> Res<Vec<u8>> { fs::read(self.caminho(sha)?).map_err(|_| "O PDF não está mais na biblioteca. Importe-o de novo; suas respostas continuam guardadas.".into()) }
    pub fn criar(&self, id: &str, sha: &str, config: &Config) -> Res<()> { self.guardar(&[Nova { id: id.into(), sha: sha.into(), config: config.clone(), eventos: vec![] }]) }
    /// Tira da pasta o documento de uma importacao cancelada. O que alguma prova usa nunca sai.
    pub fn descartar(&self, sha: &str) -> Res<bool> {
        let arq = self.caminho(sha)?; let db = self.db();
        let saiu = db.execute("DELETE FROM documento WHERE sha=?1 AND NOT EXISTS(SELECT 1 FROM caderno WHERE sha=?1)", [sha]).map_err(txt)? > 0;
        if saiu { let _ = fs::remove_file(arq); } Ok(saiu)
    }
    /// Cada consulta segura o seu: uma troca no meio nao muda o arquivo de quem ja comecou.
    fn aberto(&self) -> Option<Arc<Acervo>> { self.em_uso.read().unwrap_or_else(|e| e.into_inner()).acervo.clone() }
    fn acervo(&self) -> Res<Arc<Acervo>> { self.aberto().ok_or_else(|| "O acervo de questões não foi encontrado. Em Ajustes, escolha o arquivo de questões; suas respostas continuam guardadas.".into()) }
    fn do_acervo(&self, caderno: &str) -> Option<Arc<Acervo>> { self.aberto().filter(|a| a.tem(caderno)) }
    pub fn acervo_indice(&self) -> Res<Vec<u8>> { match self.aberto() { Some(a) => a.indice(), None => Ok(b"null".to_vec()) } }
    pub fn itens(&self, uid: &str) -> Res<Vec<(i64, i64)>> { self.acervo()?.itens(uid) }
    pub fn imagem(&self, id: i64) -> Res<Vec<u8>> { self.acervo()?.imagem(id) }
    /// Primeiro o material do instalador, depois o do acervo. `null` quando nao existe; falha de leitura e erro.
    pub fn material(&self, chave: &str) -> Res<Vec<u8>> {
        let primeiro = self.material.as_ref().map_or(Ok(None), |m| m.material(chave));
        if let Ok(Some(v)) = &primeiro { return Ok(v.clone().into_bytes()); }
        if let Some(v) = self.aberto().map_or(Ok(None), |a| a.material(chave))? { return Ok(v.into_bytes()); }
        primeiro.map(|_| b"null".to_vec())
    }
    /// A busca vem de um banco so, para os numeros dos artigos baterem com o texto da lei.
    pub fn procurar_lei(&self, busca: &str) -> Res<Vec<Value>> {
        let primeiro = self.material.as_ref().map(|m| m.procurar_lei(busca));
        match (primeiro, self.aberto()) { (Some(Ok(l)), _) => Ok(l), (_, Some(a)) => a.procurar_lei(busca), (Some(e), None) => e, (None, None) => Ok(vec![]) }
    }
    pub fn textos_de(&self, itens: &[(String, i64)]) -> Res<Vec<Value>> { self.acervo()?.textos_de(itens) }
    /// Cria o caderno de uma prova do acervo. Repetir nao duplica.
    pub fn adotar(&self, uid: &str) -> Res<()> {
        if self.db().query_row("SELECT 1 FROM caderno WHERE id=?", [uid], |_| Ok(())).optional().map_err(txt)?.is_some() { return Ok(()); }
        let p = self.acervo()?.prova(uid)?;
        self.db().execute("INSERT OR IGNORE INTO documento(sha,nome) VALUES(?,?)", params![p.sha, p.nome]).map_err(txt)?;
        self.guardar(&[Nova { id: uid.into(), sha: p.sha, config: p.config, eventos: p.eventos }])
    }
    /// Prova nova com questoes escolhidas no acervo. A selecao fica congelada.
    pub fn montar(&self, id: &str, nome: &str, itens: &[(String, i64)], modo: &Value) -> Res<()> { self.montar_com(id, nome, itens, modo, 0.0) }
    pub fn montar_com(&self, id: &str, nome: &str, itens: &[(String, i64)], modo: &Value, desconto: f64) -> Res<()> {
        let a = self.acervo()?; id_valido(id)?; let mut l = vec![]; let mut vistas = BTreeSet::new();
        for (i, (uid, n)) in itens.iter().enumerate() { let k = a.item(uid, *n)?.ok_or("Uma das questões não está no acervo.")?; if !vistas.insert(k) { return Err("Há questões repetidas na seleção.".into()); } l.push((i as i64 + 1, k)); }
        let (ce, cinco) = a.so_ce(&l)?; let config = Config { nome: nome.trim().chars().take(120).collect(), primeira: 1, quantidade: l.len() as i64, alternativas: if ce { "CE" } else if cinco { "ABCDE" } else { "ABCD" }.into(), desconto_erro: desconto, anulada_pontua: true };
        self.db().execute("INSERT OR IGNORE INTO documento(sha,nome) VALUES(?,?)", params![SHA_ACERVO, "Acervo do aplicativo"]).map_err(txt)?;
        self.guardar(&[Nova { id: id.into(), sha: SHA_ACERVO.into(), config, eventos: vec![(fixo(&format!("{id} montada")), "montada".into(), json!({ "itens": itens })), (fixo(&format!("{id} modo")), "modo".into(), modo.clone()), (fixo(&format!("{id} chave")), "chave".into(), a.chave(&l)?)] }])
    }
    fn montada(db: &Connection, caderno: &str) -> Res<Option<Vec<(String, i64)>>> {
        let c: Option<String> = db.query_row("SELECT corpo FROM evento WHERE caderno=? AND tipo='montada'", [caderno], |r| r.get(0)).optional().map_err(txt)?;
        c.map(|c| serde_json::from_str::<Value>(&c).and_then(|mut v| serde_json::from_value(v["itens"].take())).map_err(txt)).transpose()
    }
    /// Comentario da banca: so depois que a questao foi conferida, porque ele entrega a resposta.
    pub fn comentario(&self, caderno: &str, questao: i64) -> Res<Option<String>> {
        let a = self.acervo()?; let (livre, m) = { let db = self.db(); let st = Estado::ler(&db, caderno)?; (st.fim || st.conferidas.contains(&questao), Self::montada(&db, caderno)?) }; if !livre { return Err("Registro não permitido agora.".into()); }
        let k = match m { Some(l) => match l.get((questao - 1).max(0) as usize) { Some((u, n)) => a.item(u, *n)?, None => None }, None => a.item(caderno, questao)? };
        k.map(|k| a.comentario(k)).transpose().map(Option::flatten)
    }
    /// Provas com tudo o que veio delas. Entram todas ou nenhuma; repetir nao duplica.
    pub fn guardar(&self, novas: &[Nova]) -> Res<()> {
        let mut db = self.db(); let tx = db.transaction_with_behavior(TransactionBehavior::Immediate).map_err(txt)?;
        for n in novas {
            id_valido(&n.id)?; n.config.validar()?; let c = serde_json::to_string(&n.config).map_err(txt)?;
            let ja: Option<(String, String)> = tx.query_row("SELECT sha,config FROM caderno WHERE id=?", [&n.id], |r| Ok((r.get(0)?, r.get(1)?))).optional().map_err(txt)?;
            match ja {
                Some(x) if x == (n.sha.clone(), c.clone()) => {}
                Some(_) => return Err("Identificador repetido.".into()),
                None => { tx.execute("INSERT INTO caderno(id,sha,config) VALUES(?,?,?)", params![n.id, n.sha, c]).map_err(txt)?; tx.execute("INSERT INTO posicao VALUES(?,1,?)", params![n.id, n.config.primeira]).map_err(txt)?; }
            }
            for (id, tipo, corpo) in &n.eventos {
                if Self::existente(&tx, id, &n.id, tipo, corpo)?.is_some() { continue; }
                Self::validar_evento(&n.config, &Estado::ler(&tx, &n.id)?, tipo, corpo)?; Self::inserir(&tx, id, &n.id, tipo, corpo)?;
            }
        }
        tx.commit().map_err(txt)
    }
    pub fn renomear_caderno(&self, id: &str, nome: &str) -> Res<Evento> {
        self.registrar(&uuid::Uuid::new_v4().to_string(), id, "nome", &json!({"nome":nome.trim()}))
    }
    pub fn arquivar_caderno(&self, id: &str, arquivado: bool) -> Res<Evento> {
        self.registrar(&uuid::Uuid::new_v4().to_string(), id, "arquivo", &json!({"arquivado":arquivado}))
    }
    pub fn listar(&self) -> Res<Vec<Caderno>> {
        let db = self.db();
        let mut q = db.prepare("SELECT c.id,c.sha,c.config,c.criado_em,p.pagina,p.questao,
            (SELECT count(*) FROM (SELECT json_extract(corpo,'$.letra') l, max(seq) FROM evento WHERE caderno=c.id AND tipo='resposta' GROUP BY json_extract(corpo,'$.questao')) WHERE l IS NOT NULL),
            EXISTS(SELECT 1 FROM evento WHERE caderno=c.id AND tipo='conclusao'),
            (SELECT json_extract(corpo,'$.nome') FROM evento WHERE caderno=c.id AND tipo='nome' ORDER BY seq DESC LIMIT 1),
            coalesce((SELECT json_extract(corpo,'$.arquivado') FROM evento WHERE caderno=c.id AND tipo='arquivo' ORDER BY seq DESC LIMIT 1),0)
            FROM caderno c JOIN posicao p ON p.caderno=c.id ORDER BY coalesce((SELECT max(criado_em) FROM evento WHERE caderno=c.id),c.criado_em) DESC, c.rowid DESC").map_err(txt)?;
        let linhas = q.query_map([], |r| Ok((r.get::<_, String>(2)?, r.get::<_, Option<String>>(8)?, Caderno { arquivado: r.get(9)?, id: r.get(0)?, sha: r.get(1)?, config: Config { nome: String::new(), primeira: 1, quantidade: 1, alternativas: String::new(), desconto_erro: 0.0, anulada_pontua: true }, criado_em: r.get(3)?, pagina: r.get(4)?, questao: r.get(5)?, respondidas: r.get(6)?, concluido: r.get(7)?, tem_pdf: false }))).map_err(txt)?;
        linhas.map(|l| { let (c, nome, mut k) = l.map_err(txt)?; k.config = serde_json::from_str(&c).map_err(txt)?; if let Some(n) = nome { k.config.nome = n; } k.tem_pdf = sem_arquivo(&k.sha) || self.caminho(&k.sha)?.is_file(); Ok(k) }).collect()
    }
    /// Antes da conclusao, o gabarito guardado so mostra as questoes ja conferidas: o resto nem chega a tela.
    pub fn eventos(&self, caderno: &str) -> Res<Vec<Evento>> { let db = self.db(); self.eventos_com(&db, caderno) }
    /// Todos os cadernos de uma vez, para abrir o aplicativo.
    pub fn todos_eventos(&self) -> Res<HashMap<String, Vec<Evento>>> {
        self.historico(&self.db(), None)
    }
    fn historico(&self, db: &Connection, filtro: Option<&str>) -> Res<HashMap<String, Vec<Evento>>> {
        let mut sql = String::from("SELECT c.id,e.seq,e.id,e.tipo,
            CASE WHEN e.tipo='chave' AND NOT EXISTS(
                SELECT 1 FROM evento x WHERE x.caderno=c.id AND x.tipo IN ('conclusao','conferida'))
                THEN json_object('total',json_array_length(e.corpo,'$.itens'),'itens',json_array()) ELSE e.corpo END,
            e.criado_em FROM caderno c LEFT JOIN evento e ON e.caderno=c.id AND e.tipo<>'questoes'");
        sql.push_str(if filtro.is_some() { " WHERE c.id=?1 ORDER BY e.seq" } else { " ORDER BY c.id,e.seq" });
        let mut q = db.prepare_cached(&sql).map_err(txt)?;
        let mut linhas = q.query(rusqlite::params_from_iter(filtro)).map_err(txt)?;
        let mut mapa: HashMap<String,Vec<Evento>> = HashMap::new();
        while let Some(r) = linhas.next().map_err(txt)? {
            let eventos = mapa.entry(r.get(0).map_err(txt)?).or_default();
            if let Some(seq) = r.get(1).map_err(txt)? {
                eventos.push(Evento { seq, id:r.get(2).map_err(txt)?, tipo:r.get(3).map_err(txt)?,
                    corpo:serde_json::from_str(&r.get::<_,String>(4).map_err(txt)?).map_err(txt)?, criado_em:r.get(5).map_err(txt)? });
            }
        }
        for eventos in mapa.values_mut() {
            let mut st = Estado::default();
            for e in eventos.iter().filter(|e| matches!(e.tipo.as_str(), "conclusao" | "conferida")) { st.anotar(&e.tipo,&e.corpo); }
            if !st.fim {
                for e in eventos.iter_mut().filter(|e| e.tipo=="chave") {
                    let total = e.corpo["total"].as_u64();
                    let mut itens = e.corpo["itens"].take();
                    let lista = itens.as_array_mut().ok_or("Gabarito inválido.")?;
                    let n = total.unwrap_or(lista.len() as u64);
                    lista.retain(|x| x["questao"].as_i64().is_some_and(|q| st.conferidas.contains(&q)));
                    e.corpo = json!({"total":n,"itens":lista});
                }
            }
        }
        Ok(mapa)
    }
    fn eventos_com(&self, db: &Connection, caderno: &str) -> Res<Vec<Evento>> {
        let mut v = self.historico(db,Some(caderno))?.remove(caderno).unwrap_or_default();
        // materia do acervo vale enquanto a pessoa nao mudar; nao fica gravada, para poder melhorar em outra versao
        if !v.iter().any(|e| e.tipo == "materias") { if let Some(a) = self.aberto() {
            let f = match Self::montada(db, caderno)? { Some(l) => { let mut m = vec![]; for (i, t) in a.textos_de(&l)?.iter().enumerate() { m.push((i as i64 + 1, t["materia"].as_str().map(String::from))); } acervo::faixas(m) }, None => a.faixas(caderno)? };
            if !f.is_empty() { v.insert(0, Evento { seq: 0, id: fixo(&format!("{caderno} materias")), tipo: "materias".into(), corpo: json!({ "faixas": f }), criado_em: String::new() }); }
        } }
        Ok(v)
    }
    /// Passa pelas questoes de cada prova, sempre pela leitura mais nova.
    fn cada_questao(&self, so: Option<&str>, mut f: impl FnMut(&str, &Value)) -> Res<()> {
        let db = self.db(); let mut q = db.prepare("SELECT caderno,corpo FROM evento e WHERE tipo='questoes' AND (?1 IS NULL OR caderno=?1) AND seq=(SELECT max(seq) FROM evento WHERE caderno=e.caderno AND tipo='questoes') ORDER BY seq").map_err(txt)?;
        let mut l = q.query([so]).map_err(txt)?;
        while let Some(x) = l.next().map_err(txt)? { let (c, v): (String, String) = (x.get(0).map_err(txt)?, x.get(1).map_err(txt)?); let v: Value = serde_json::from_str(&v).map_err(txt)?; for i in v["itens"].as_array().into_iter().flatten() { f(&c, i); } }
        Ok(())
    }
    /// O que os filtros precisam das questoes que a pessoa trouxe, sem os textos. `h` e igual quando a mesma questao aparece em duas provas; `k` e a mesma questao no acervo.
    /// Provas do acervo vem resumidas: `{c, ks}`, com o numero de cada questao.
    pub fn indice(&self) -> Res<Vec<Value>> {
        let mut l = vec![]; let ids: Vec<(String, Option<Selecao>)> = { let db = self.db(); let i: Vec<String> = db.prepare("SELECT id FROM caderno").map_err(txt)?.query_map([], |r| r.get(0)).map_err(txt)?.collect::<Result<_, _>>().map_err(txt)?; i.into_iter().map(|i| Self::montada(&db, &i).map(|m| (i, m))).collect::<Res<_>>()? };
        let mut prontas = BTreeSet::new(); let aberto = self.aberto();
        if let Some(a) = self.aberto() { for (c, m) in &ids {
            let ks: Vec<(i64, i64)> = match m { Some(m) => { let mut v = vec![]; for (i, (u, n)) in m.iter().enumerate() { if let Some(k) = a.item(u, *n)? { v.push((i as i64 + 1, k)); } } v }, None => a.itens(c)? };
            if !ks.is_empty() { l.push(json!({ "c": c, "ks": ks })); prontas.insert(c.clone()); } } }
        self.cada_questao(None, |c, i| {
            if prontas.contains(c) { return; }
            let alt = i["alternativas"].as_array().map(|a| a.iter().filter_map(Value::as_str).collect::<Vec<_>>().join(" ")).unwrap_or_default();
            let t = simples(&format!("{} {} {alt}", i["apoio"].as_str().unwrap_or_default(), i["enunciado"].as_str().unwrap_or_default()));
            // com figura, o texto igual nao prova que a questao e a mesma
            let h = (t.len() >= 20 && i["figura"] != json!(true) && i["figuras"].as_array().is_none_or(Vec::is_empty)).then(|| sha_de(t.as_bytes())[..16].to_string()); let k = h.as_ref().and_then(|h| aberto.as_ref()?.por_h(h));
            l.push(json!({ "c": c, "q": i["questao"], "m": i["materia"], "a": i["assunto"], "b": i["banca"], "o": i["orgao"], "p": i["prova"], "ano": i["ano"], "ce": i["ce"], "h": h, "k": k }));
        })?;
        Ok(l)
    }
    pub fn textos(&self, caderno: &str) -> Res<Vec<Value>> {
        let m = Self::montada(&self.db(), caderno)?;
        if let Some(m) = m { let mut l = self.acervo()?.textos_de(&m)?; for (i, t) in l.iter_mut().enumerate() { if t.is_object() { t["questao"] = json!(i + 1); t["caderno"] = json!(caderno); } } l.retain(Value::is_object); return Ok(l); }
        if let Some(a) = self.do_acervo(caderno) { return a.textos(caderno); }
        let mut l = vec![]; self.cada_questao(Some(caderno), |_, i| l.push(i.clone()))?; Ok(l)
    }
    /// Questoes que tem todas as palavras, sem diferenciar acento nem maiuscula: as da pessoa e as do acervo.
    pub fn acervo_raio_x(&self, banca: Option<&str>, materia: Option<&str>, ano_min: Option<i64>,
        colecao: Option<&str>, orgao: Option<&str>) -> Res<Value> {
        let a = self.acervo()?;
        // O último registro local pode apagar a letra. Nunca revelar o resultado de um simulado aberto.
        let linhas = {
            let db = self.db();
            let mut stmt = db.prepare_cached("WITH ultimas AS (
                SELECT caderno, json_extract(corpo,'$.questao') AS n, json_extract(corpo,'$.letra') AS letra,
                    max(seq) AS ordem FROM evento WHERE tipo='resposta' GROUP BY caderno,n),
                liberadas AS (SELECT DISTINCT caderno, j.value AS n FROM evento,
                    json_each(corpo,'$.questoes') j WHERE tipo='conferida')
                SELECT u.caderno,u.n,u.letra FROM ultimas u LEFT JOIN liberadas l USING(caderno,n)
                WHERE u.letra IS NOT NULL AND (l.n IS NOT NULL OR u.caderno IN
                    (SELECT caderno FROM evento WHERE tipo='conclusao')) ORDER BY u.ordem").map_err(txt)?;
            let rows = stmt.query_map([], |r| Ok((r.get::<_,String>(0)?,r.get::<_,i64>(1)?,r.get::<_,String>(2)?)))
                .map_err(txt)?.collect::<Result<Vec<_>,_>>().map_err(txt)?;
            rows
        };
        let mut respostas = std::collections::BTreeMap::new();
        if !linhas.is_empty() {
            let mut ids = std::collections::HashMap::new();
            for item in self.indice()? {
                let Some(c) = item["c"].as_str() else { continue };
                let mapa = ids.entry(c.to_owned()).or_insert_with(std::collections::HashMap::new);
                if let Some(pares) = item["ks"].as_array() {
                    for par in pares {
                        if let (Some(n),Some(k)) = (par[0].as_i64(),par[1].as_i64()) { mapa.insert(n,k); }
                    }
                } else if let (Some(n),Some(k)) = (item["q"].as_i64(),item["k"].as_i64()) { mapa.insert(n,k); }
            }
            for (c,n,letra) in linhas {
                if let Some(k) = ids.get(&c).and_then(|m| m.get(&n)) { respostas.insert(*k,letra); }
            }
        }
        a.raio_x_com(banca,materia,ano_min,colecao,orgao,&respostas)
    }

    pub fn lei_incidencia(&self, sigla: &str, artigos: &[String]) -> Res<std::collections::BTreeMap<String,i64>> {
        self.acervo()?.lei_incidencia(sigla, artigos)
    }

    pub fn acervo_ineditas_topico(&self, topico: &str, materia: Option<&str>, excluir: &[i64], limite: i64) -> Res<Vec<i64>> {
        self.acervo()?.ineditas_topico(topico, materia, excluir, limite)
    }
    pub fn procurar_topico(&self, busca: &str, topico: Option<&str>) -> Res<ResultadoBusca> {
        let Some(t) = topico.filter(|s| !s.is_empty()) else { return self.procurar(busca) };
        let a = self.acervo()?;
        let ids = if busca.trim().is_empty() { None } else { Some(a.procurar(busca)?) };
        Ok((vec![], a.filtrar_topico(t, ids)?))
    }
    pub fn procurar(&self, busca: &str) -> Res<ResultadoBusca> {
        let b = simples(busca); let p = acervo::termos(&b, 60); let mut l = vec![]; if p.is_empty() { return Ok((l, vec![])); }
        self.cada_questao(None, |c, i| {
            let mut t = String::new(); for k in ["codigo", "materia", "assunto", "banca", "orgao", "prova", "apoio", "enunciado"] { t.push_str(i[k].as_str().unwrap_or_default()); t.push(' '); }
            for a in i["alternativas"].as_array().into_iter().flatten() { t.push_str(a.as_str().unwrap_or_default()); t.push(' '); }
            let t = simples(&t); if p.iter().all(|(x,prefixo)| encontra_termo(&t, x, *prefixo)) { l.push((c.to_string(), i["questao"].as_i64().unwrap_or_default())); }
        })?;
        Ok((l, match self.aberto() { Some(a) => a.procurar(busca)?, None => vec![] }))
    }
    fn config(tx: &Transaction, caderno: &str) -> Res<Config> {
        let c: String = tx.query_row("SELECT config FROM caderno WHERE id=?", [caderno], |r| r.get(0)).map_err(|_| "Caderno não encontrado.")?;
        serde_json::from_str(&c).map_err(txt)
    }
    /// Repetir o mesmo evento devolve o ja gravado; reutilizar o id com outro conteudo e erro.
    fn existente(tx: &Transaction, id: &str, caderno: &str, tipo: &str, corpo: &Value) -> Res<Option<Evento>> {
        let e: Option<(i64, String, String, String, String)> = tx.query_row("SELECT seq,caderno,tipo,corpo,criado_em FROM evento WHERE id=?", [id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?))).optional().map_err(txt)?;
        let Some((seq, c, t, x, criado_em)) = e else { return Ok(None) };
        if c != caderno || t != tipo || serde_json::from_str::<Value>(&x).map_err(txt)? != *corpo { return Err("Identificador repetido.".into()); }
        Ok(Some(Evento { seq, id: id.into(), tipo: t, corpo: corpo.clone(), criado_em }))
    }
    fn inserir(tx: &Transaction, id: &str, caderno: &str, tipo: &str, corpo: &Value) -> Res<Evento> {
        id_valido(id)?;
        tx.query_row("INSERT INTO evento(id,caderno,tipo,corpo) VALUES(?,?,?,?) RETURNING seq,criado_em", params![id, caderno, tipo, corpo.to_string()], |r| Ok(Evento { seq: r.get(0)?, id: id.into(), tipo: tipo.into(), corpo: corpo.clone(), criado_em: r.get(1)? })).map_err(txt)
    }
    fn validar_gabarito(c: &Config, corpo: &Value) -> Res<()> {
        let itens = corpo["itens"].as_array().ok_or("Gabarito inválido.")?;
        let ok = itens.len() as i64 == c.quantidade && itens.iter().enumerate().all(|(i, x)| x["questao"].as_i64() == Some(c.primeira + i as i64)
            && match x["anulada"].as_bool() { Some(true) => x["gabarito"].is_null(), Some(false) => c.letra(&x["gabarito"]), None => false });
        if ok { Ok(()) } else { Err("O gabarito não corresponde a esta prova.".into()) }
    }
    pub fn registrar(&self, id: &str, caderno: &str, tipo: &str, corpo: &Value) -> Res<Evento> {
        let mut db = self.db(); let tx = db.transaction_with_behavior(TransactionBehavior::Immediate).map_err(txt)?;
        if let Some(e) = Self::existente(&tx, id, caderno, tipo, corpo)? { return Ok(e); }
        let (c, st) = (Self::config(&tx, caderno)?, Estado::ler(&tx, caderno)?);
        Self::validar_evento(&c, &st, tipo, corpo)?;
        let e = Self::inserir(&tx, id, caderno, tipo, corpo)?;
        tx.commit().map_err(txt)?;
        Ok(e)
    }
    fn validar_evento(c: &Config, st: &Estado, tipo: &str, corpo: &Value) -> Res<()> {
        let fim = st.fim; let aberto = !fim && st.conferidas.is_empty();
        match tipo {
            "nome" if campos(corpo,1) && texto(&corpo["nome"],120) && corpo["nome"].as_str().is_some_and(|n| !n.trim().is_empty()) => {}
            "arquivo" if campos(corpo,1) && corpo["arquivado"].is_boolean() => {}
            "resposta" | "tempo" if fim => return Err("Este caderno já foi concluído.".into()),
            "resposta" => { if st.conferidas.contains(&c.questao(corpo)?) { return Err("Esta questão já foi conferida.".into()); }
                if !(corpo["letra"].is_null() || c.letra(&corpo["letra"])) || !(corpo["confianca"].is_null() || corpo["confianca"].as_i64().is_some_and(|x| (1..=3).contains(&x))) || !corpo["pagina"].as_i64().is_some_and(|p| p >= 1) { return Err("Resposta inválida.".into()); } }
            "modo" if aberto => { let m = &corpo["minutos"];
                if !campos(corpo, 3) || !corpo["modo"].as_str().is_some_and(|m| ["aprendizagem", "treinamento", "simulado"].contains(&m)) || !corpo["vista"].is_boolean() || !(m.is_null() || m.as_i64().is_some_and(|x| (1..=720).contains(&x))) { return Err("Modalidade inválida.".into()); } }
            "chave" if aberto => Self::validar_gabarito(c, corpo)?,
            "modo" if !fim && *corpo == st.modo_todo => {} // o mesmo de antes: so marca que a prova foi aberta por inteiro
            "modo" | "chave" => return Err("Isso não pode mais mudar: há questões conferidas.".into()),
            "conferida" if !fim => { if st.chave.is_none() { return Err("Falta o gabarito.".into()); }
                let q: Option<Vec<i64>> = corpo["questoes"].as_array().filter(|_| campos(corpo, 1)).map(|l| l.iter().filter_map(Value::as_i64).collect()); let q = q.unwrap_or_default();
                let certo = match (st.modo.as_str(), q.first()) {
                    ("aprendizagem", Some(x)) => q.len() == 1 && (c.primeira..c.primeira + c.quantidade).contains(x),
                    ("treinamento", Some(x)) if *x >= c.primeira && (x - c.primeira) % 10 == 0 => { let fim = (x + 10).min(c.primeira + c.quantidade); q == (*x..fim).collect::<Vec<_>>() }
                    _ => false,
                };
                if !certo || q.iter().any(|x| st.conferidas.contains(x)) { return Err("Estas questões não podem ser conferidas agora.".into()); } }
            "relato" if fim || c.questao(corpo).is_ok_and(|q| st.conferidas.contains(&q)) => { c.questao(corpo)?; let k = &corpo["causa"];
                if !campos(corpo, 4) || !c.letra(&corpo["certa"]) || !(k.is_null() || k.as_str().is_some_and(|k| ["nao_sabia", "esqueci", "confundi", "leitura", "tempo", "outro"].contains(&k))) || !(corpo["texto"].is_null() || texto(&corpo["texto"], 300)) { return Err("Relato inválido.".into()); } }
            "tempo" => { c.questao(corpo)?; if !corpo["ms"].as_i64().is_some_and(|m| (1..=600_000).contains(&m)) { return Err("Tempo inválido.".into()); } }
            "revisao" => { let q = c.questao(corpo)?; if !fim && !st.conferidas.contains(&q) { return Err("Registro não permitido agora.".into()); }
                let so = corpo.as_object().is_some_and(|o| o.len() == 3 && o.contains_key("letra"));
                if !so || !(corpo["letra"].is_null() || c.letra(&corpo["letra"])) || !corpo["pagina"].as_i64().is_some_and(|p| p >= 1) { return Err("Revisão inválida.".into()); } }
            "materias" => { let f = corpo["faixas"].as_array().filter(|f| f.len() <= 300 && corpo.as_object().is_some_and(|o| o.len() == 1)); let mut antes = c.primeira - 1;
                let ok = f.is_some_and(|f| f.iter().all(|x| {
                    let nome = x["nome"].as_str().is_some_and(|n| n.trim() == n && (1..=60).contains(&n.chars().count()) && !n.chars().any(char::is_control));
                    let (Some(de), Some(ate)) = (x["de"].as_i64(), x["ate"].as_i64()) else { return false };
                    let cabe = de > antes && ate >= de && ate < c.primeira + c.quantidade; antes = ate;
                    nome && cabe && x.as_object().is_some_and(|o| o.len() == 3)
                }));
                if !ok { return Err("Confira as matérias: as questões precisam caber na prova, sem repetir.".into()); } }
            "questoes" => validar_questoes(c, corpo)?,
            "montada" if aberto && st.chave.is_none() => { if !campos(corpo, 1) || !corpo["itens"].as_array().is_some_and(|l| l.len() as i64 == c.quantidade && l.iter().all(|x| x.as_array().is_some_and(|x| x.len() == 2 && x[0].as_str().is_some_and(|i| id_valido(i).is_ok()) && x[1].as_i64().is_some()))) { return Err("Seleção inválida.".into()); } }
            "gabarito" if fim => Self::validar_gabarito(c, corpo)?,
            _ => return Err("Registro não permitido agora.".into()),
        }
        Ok(())
    }
    /// Gabarito e conclusao entram juntos; a conclusao congela as respostas usadas na nota.
    pub fn concluir(&self, caderno: &str, id_gabarito: &str, gabarito: &Value, id_conclusao: &str) -> Res<()> {
        let mut db = self.db(); let tx = db.transaction_with_behavior(TransactionBehavior::Immediate).map_err(txt)?;
        let st = Estado::ler(&tx, caderno)?; let guardada = st.chave.clone().unwrap_or(Value::Null); let gabarito = if gabarito.is_null() { &guardada } else { gabarito }; // sem gabarito novo, vale o que ja estava guardado
        if st.fim { return if Self::existente(&tx, id_gabarito, caderno, "gabarito", gabarito)?.is_some() { Ok(()) } else { Err("Este caderno já foi concluído.".into()) }; }
        let c = Self::config(&tx, caderno)?; Self::validar_gabarito(&c, gabarito)?;
        let limite: i64 = tx.query_row("SELECT coalesce(max(seq),0) FROM evento WHERE caderno=?", [caderno], |r| r.get(0)).map_err(txt)?;
        Self::inserir(&tx, id_gabarito, caderno, "gabarito", gabarito)?;
        Self::inserir(&tx, id_conclusao, caderno, "conclusao", &json!({ "limiteSeq": limite, "regra": 1 }))?;
        tx.commit().map_err(txt)
    }
    pub fn registrar_geral(&self, id: &str, tipo: &str, corpo: &Value) -> Res<Evento> {
        id_valido(id)?; validar_geral(tipo, corpo)?; let db = self.db();
        db.execute("INSERT OR IGNORE INTO geral(id,tipo,corpo) VALUES(?,?,?)", params![id, tipo, corpo.to_string()]).map_err(txt)?;
        let (t, c, em): (String, String, String) = db.query_row("SELECT tipo,corpo,criado_em FROM geral WHERE id=?", [id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).map_err(txt)?;
        if t != tipo || serde_json::from_str::<Value>(&c).map_err(txt)? != *corpo { return Err("Identificador repetido.".into()); }
        Ok(Evento { seq: 0, id: id.into(), tipo: t, corpo: corpo.clone(), criado_em: em })
    }
    /// Do mais antigo para o mais novo. `seq` e so a posicao nesta lista.
    pub fn gerais(&self) -> Res<Vec<Evento>> {
        let db = self.db(); let mut q = db.prepare("SELECT id,tipo,corpo,criado_em FROM geral ORDER BY criado_em,rowid").map_err(txt)?; let mut l = q.query([]).map_err(txt)?; let mut v = vec![];
        while let Some(r) = l.next().map_err(txt)? { v.push(Evento { seq: v.len() as i64 + 1, id: r.get(0).map_err(txt)?, tipo: r.get(1).map_err(txt)?, corpo: serde_json::from_str(&r.get::<_, String>(2).map_err(txt)?).map_err(txt)?, criado_em: r.get(3).map_err(txt)? }); }
        Ok(v)
    }
    pub fn ultima_copia(&self) -> Res<Option<String>> { self.db().query_row("SELECT valor FROM ajuste WHERE nome='ultima_copia'", [], |r| r.get(0)).optional().map_err(txt) }
    /// Um arquivo so, cifrado com a senha: respostas e PDFs. So aparece com o nome final depois de reaberto e conferido.
    pub fn copiar(&self, destino: &Path, senha: &str) -> Res<Copia> {
        if destino.parent().and_then(|p| p.canonicalize().ok()).is_some_and(|p| self.pasta.canonicalize().is_ok_and(|m| p.starts_with(m))) { return Err("Escolha uma pasta fora da pasta do aplicativo.".into()); }
        let mut nome = destino.file_name().ok_or("Escolha onde salvar.")?.to_os_string(); nome.push(format!(".{}.parcial", uuid::Uuid::new_v4()));
        let tmp = destino.with_file_name(nome);
        fs::File::options().write(true).create_new(true).open(&tmp).map_err(|_| "Não foi possível gravar nessa pasta.")?; // temporario so desta copia
        let r = self.escrever_copia(&tmp, senha).and_then(|c| { fs::File::options().write(true).open(&tmp).and_then(|f| f.sync_all()).map_err(txt)?;
            if c.pdfs_faltando > 0 && destino.exists() { return Err("Falta o PDF de uma prova. Salve com outro nome, para não substituir uma cópia mais completa.".into()); }
            fs::rename(&tmp, destino).map_err(txt)?; Ok(c) });
        if r.is_err() { let _ = fs::remove_file(&tmp); }
        let c = r?;
        self.db().execute("INSERT INTO ajuste VALUES('ultima_copia',strftime('%Y-%m-%dT%H:%M:%fZ')) ON CONFLICT(nome) DO UPDATE SET valor=excluded.valor", []).ok(); // a copia ja esta salva: a data e so um lembrete
        Ok(c)
    }
    fn escrever_copia(&self, tmp: &Path, senha: &str) -> Res<Copia> {
        let db = self.db(); // respostas ficam paradas durante a copia: o arquivo e um retrato coerente
        let mut d = abrir_copia(tmp, senha, true)?;
        d.execute_batch(&format!("PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL; PRAGMA application_id={MARCA}; PRAGMA user_version={VERSAO_COPIA};
            CREATE TABLE documento(sha TEXT PRIMARY KEY, nome TEXT NOT NULL, criado_em TEXT NOT NULL, dados BLOB) STRICT;
            CREATE TABLE caderno(id TEXT PRIMARY KEY, sha TEXT NOT NULL, config TEXT NOT NULL, criado_em TEXT NOT NULL, pagina INTEGER NOT NULL, questao INTEGER NOT NULL) STRICT;
            CREATE TABLE evento(seq INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, caderno TEXT NOT NULL, tipo TEXT NOT NULL, corpo TEXT NOT NULL, criado_em TEXT NOT NULL) STRICT;
            CREATE INDEX evento_caderno ON evento(caderno, seq);
            CREATE TABLE geral(id TEXT PRIMARY KEY, tipo TEXT NOT NULL, corpo TEXT NOT NULL, criado_em TEXT NOT NULL) STRICT;")).map_err(|e| format!("Não foi possível gravar a cópia: {e}"))?;
        let t = d.transaction().map_err(txt)?;
        let (mut provas, mut eventos, mut faltando) = (0, 0, 0);
        { let mut q = db.prepare("SELECT sha,nome,criado_em FROM documento").map_err(txt)?; let mut l = q.query([]).map_err(txt)?;
          while let Some(r) = l.next().map_err(txt)? { let sha: String = r.get(0).map_err(txt)?;
            let dados = match fs::read(self.caminho(&sha)?) { Ok(b) => Some(b).filter(|b| sha_de(b) == sha), Err(e) if e.kind() == std::io::ErrorKind::NotFound => None, Err(e) => return Err(format!("Não foi possível ler um dos PDFs: {e}")) }; if dados.is_none() && !sem_arquivo(&sha) { faltando += 1; }
            t.execute("INSERT INTO documento VALUES(?,?,?,?)", params![sha, r.get::<_, String>(1).map_err(txt)?, r.get::<_, String>(2).map_err(txt)?, dados]).map_err(|e| format!("Não foi possível gravar a cópia: {e}"))?; } }
        { let mut q = db.prepare("SELECT c.id,c.sha,c.config,c.criado_em,p.pagina,p.questao FROM caderno c JOIN posicao p ON p.caderno=c.id ORDER BY c.rowid").map_err(txt)?; let mut l = q.query([]).map_err(txt)?;
          while let Some(r) = l.next().map_err(txt)? { let id: String = r.get(0).map_err(txt)?;
            t.execute("INSERT INTO caderno VALUES(?,?,?,?,?,?)", params![id, r.get::<_, String>(1).map_err(txt)?, r.get::<_, String>(2).map_err(txt)?, r.get::<_, String>(3).map_err(txt)?, r.get::<_, i64>(4).map_err(txt)?, r.get::<_, i64>(5).map_err(txt)?]).map_err(txt)?;
            for (s, i, tipo, corpo, em) in linhas(&db, &id)? { t.execute("INSERT INTO evento VALUES(?,?,?,?,?,?)", params![s, i, id, tipo, corpo, em]).map_err(txt)?; eventos += 1; }
            provas += 1; } }
        let mut gerais = 0;
        { let mut q = db.prepare("SELECT id,tipo,corpo,criado_em FROM geral").map_err(txt)?; let mut l = q.query([]).map_err(txt)?;
          while let Some(r) = l.next().map_err(txt)? { t.execute("INSERT INTO geral VALUES(?,?,?,?)", params![r.get::<_, String>(0).map_err(txt)?, r.get::<_, String>(1).map_err(txt)?, r.get::<_, String>(2).map_err(txt)?, r.get::<_, String>(3).map_err(txt)?]).map_err(txt)?; gerais += 1; } }
        t.commit().map_err(|e| format!("Não foi possível gravar a cópia: {e}"))?;
        d.close().map_err(|(_, e)| txt(e))?;
        let v = abrir_copia(tmp, senha, false)?; // reabre com a senha e confere o que foi escrito
        let n: (i64, i64, i64) = v.query_row("SELECT (SELECT count(*) FROM caderno),(SELECT count(*) FROM evento),(SELECT count(*) FROM evento WHERE tipo='resposta')", [], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).map_err(txt)?;
        let g: i64 = v.query_row("SELECT count(*) FROM geral", [], |r| r.get(0)).map_err(txt)?;
        if (n.0 as usize, n.1 as usize, g as usize) != (provas, eventos, gerais) { return Err("A conferência da cópia falhou.".into()); }
        Ok(Copia { provas, respostas: n.2 as usize, pdfs_faltando: faltando })
    }
    /// So acrescenta. Prova que mudou dos dois lados fica como esta aqui e e informada.
    pub fn restaurar(&self, origem: &Path, senha: &str) -> Res<Restauro> {
        let o = abrir_copia(origem, senha, false)?; let ruim = || String::from("A cópia tem dados inválidos. Nada foi alterado.");
        let mut s = Restauro::default(); let versao: i32 = o.query_row("PRAGMA user_version", [], |r| r.get(0)).map_err(txt)?;
        let data = "criado_em NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-9][0-9]:[0-9][0-9]:[0-9][0-9].[0-9][0-9][0-9]Z' OR substr(criado_em,12,2)>'23' OR julianday(criado_em) IS NULL"; // as datas da revisao saem daqui
        let ruins: i64 = o.query_row(&format!("SELECT (SELECT count(*) FROM evento WHERE {data})+(SELECT count(*) FROM caderno WHERE {data})+(SELECT count(*) FROM evento WHERE caderno NOT IN (SELECT id FROM caderno) OR length(corpo)>CASE tipo WHEN 'questoes' THEN 35000000 ELSE 1000000 END)+(SELECT count(*) FROM caderno WHERE sha NOT IN (SELECT sha FROM documento))+(SELECT count(*) FROM documento WHERE length(dados)>?)"), [MAX_PDF as i64], |r| r.get(0)).map_err(|_| ruim())?;
        if ruins > 0 { return Err(ruim()); }
        let mut db = self.db(); let tx = db.transaction_with_behavior(TransactionBehavior::Immediate).map_err(txt)?;
        { let mut q = o.prepare("SELECT sha,nome,criado_em FROM documento").map_err(txt)?; let mut l = q.query([]).map_err(txt)?;
          while let Some(r) = l.next().map_err(txt)? { tx.execute("INSERT OR IGNORE INTO documento VALUES(?,?,?)", params![r.get::<_, String>(0).map_err(txt)?, r.get::<_, String>(1).map_err(txt)?, r.get::<_, String>(2).map_err(txt)?]).map_err(txt)?; } }
        let mut q = o.prepare("SELECT id,sha,config,criado_em,pagina,questao FROM caderno ORDER BY rowid").map_err(txt)?; let mut l = q.query([]).map_err(txt)?;
        while let Some(r) = l.next().map_err(txt)? {
            let (id, sha, config, em): (String, String, String, String) = (r.get(0).map_err(txt)?, r.get(1).map_err(txt)?, r.get(2).map_err(txt)?, r.get(3).map_err(txt)?);
            let (pagina, questao): (i64, i64) = (r.get(4).map_err(txt)?, r.get(5).map_err(txt)?);
            id_valido(&id)?; let c: Config = serde_json::from_str(&config).map_err(|_| ruim())?; c.validar().map_err(|_| ruim())?;
            let mut de_la = linhas(&o, &id)?; let mut st = Estado::default(); let mut corpos: Vec<Value> = vec![];
            for (k, (_, eid, tipo, corpo, _)) in de_la.iter().enumerate() { // confere tudo, ate o que ja existe aqui
                id_valido(eid).map_err(|_| ruim())?; let v: Value = serde_json::from_str(corpo).map_err(|_| ruim())?;
                match tipo.as_str() {
                    "conclusao" if !st.fim && k > 0 && de_la[k - 1].2 == "gabarito" => { let certo = if k > 1 { de_la[k - 2].0 } else { 0 }; if v["limiteSeq"] != json!(certo) || v["regra"] != json!(1) { return Err(ruim()); } }
                    "gabarito" if !st.fim => { if de_la.get(k + 1).is_none_or(|x| x.2 != "conclusao") { return Err(ruim()); } Self::validar_gabarito(&c, &v).map_err(|_| ruim())?; }
                    "revisao" if versao < 2 => return Err(ruim()),
                    "materias" if versao < 3 => return Err(ruim()),
                    "modo" | "chave" | "conferida" | "relato" if versao < 4 => return Err(ruim()),
                    "questoes" if versao < 5 => return Err(ruim()),
                    "montada" if versao < 6 => return Err(ruim()),
                    _ => Self::validar_evento(&c, &st, tipo, &v).map_err(|_| ruim())?,
                }
                st.anotar(tipo, &v); corpos.push(v);
            }
            let aqui: Option<(String, String)> = tx.query_row("SELECT sha,config FROM caderno WHERE id=?", [&id], |r| Ok((r.get(0)?, r.get(1)?))).optional().map_err(txt)?;
            let mut ja = linhas(&tx, &id)?;
            let mut ultimo = ja.last().map_or(0, |e| e.0);
            // prova que hoje vem no aplicativo: ate a 0.7.0 o enunciado ficava no caderno, agora fica no acervo
            let tem = |l: &[Linha]| l.iter().any(|x| x.2 == "questoes");
            if !ja.is_empty() && acervo::sem_arquivo(&sha) && tem(&ja) != tem(&de_la) {
                ja.retain(|x| x.2 != "questoes"); let fica: Vec<bool> = de_la.iter().map(|x| x.2 != "questoes").collect();
                let mut i = fica.iter(); de_la.retain(|_| *i.next().unwrap()); let mut i = fica.iter(); corpos.retain(|_| *i.next().unwrap());
            }
            let mut importar = vec![true; de_la.len()];
            let mut mover_posicao = true;
            if let Some((sh, cf)) = &aqui {
                let igual = *sh == sha && serde_json::from_str::<Config>(cf).map_err(txt)? == c;
                let Some(plano) = eventos_a_importar(&ja, &de_la).filter(|_| igual) else {
                    s.divergentes.push(c.nome);
                    continue;
                };
                if !plano.contains(&true) { s.iguais += 1; continue; }
                mover_posicao = de_la.iter().zip(&plano).any(|(e, incluir)|
                    *incluir && !matches!(e.2.as_str(), "nome" | "arquivo"));
                importar = plano;
                s.atualizadas += 1;
            } else {
                tx.execute("INSERT INTO caderno(id,sha,config,criado_em) VALUES(?,?,?,?)", params![id, sha, config, em]).map_err(|_| ruim())?;
                tx.execute("INSERT INTO posicao VALUES(?,1,?)", params![id, c.primeira]).map_err(txt)?; s.novas += 1;
            }
            // A conclusão aponta para o último evento local antes do gabarito.
            let mut limite = 0;
            for (k, (_, eid, tipo, _, em)) in de_la.iter().enumerate() {
                if !importar[k] { continue; }
                let mut v = corpos[k].clone();
                if tipo == "gabarito" { limite = ultimo; }
                if tipo == "conclusao" { v["limiteSeq"] = json!(limite); }
                ultimo = tx.query_row("INSERT INTO evento(id,caderno,tipo,corpo,criado_em) VALUES(?,?,?,?,?) RETURNING seq", params![eid, id, tipo, v.to_string(), em], |r| r.get(0)).map_err(|_| ruim())?;
            }
            if !mover_posicao { continue; }
            tx.execute("UPDATE posicao SET pagina=?,questao=? WHERE caderno=?", params![pagina.max(1), questao.clamp(c.primeira, c.primeira + c.quantidade - 1), id]).map_err(txt)?;
        }
        if versao >= 4 { // registros gerais: une pelos identificadores; a data decide qual vale
            if o.query_row(&format!("SELECT count(*) FROM geral WHERE {data}"), [], |r| r.get::<_, i64>(0)).map_err(|_| ruim())? > 0 { return Err(ruim()); }
            let mut q = o.prepare("SELECT id,tipo,corpo,criado_em FROM geral").map_err(|_| ruim())?; let mut l = q.query([]).map_err(txt)?;
            while let Some(r) = l.next().map_err(txt)? {
                let x: (String, String, String, String) = (r.get(0).map_err(txt)?, r.get(1).map_err(txt)?, r.get(2).map_err(txt)?, r.get(3).map_err(txt)?);
                id_valido(&x.0).map_err(|_| ruim())?; validar_geral(&x.1, &serde_json::from_str(&x.2).map_err(|_| ruim())?).map_err(|_| ruim())?;
                let ja: Option<(String, String, String)> = tx.query_row("SELECT tipo,corpo,criado_em FROM geral WHERE id=?", [&x.0], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).optional().map_err(txt)?;
                match ja { Some(j) if j == (x.1.clone(), x.2.clone(), x.3.clone()) => {} Some(_) => return Err(ruim()), None => { tx.execute("INSERT INTO geral VALUES(?,?,?,?)", params![x.0, x.1, x.2, x.3]).map_err(txt)?; } }
            }
        }
        // o banco ja foi todo conferido; os PDFs entram antes de confirmar, e saem se algo falhar
        let mut postos: Vec<PathBuf> = vec![];
        let r = self.repor_pdfs(&o, &mut postos).and_then(|n| { s.pdfs_faltando = n; tx.commit().map_err(txt) });
        if let Err(e) = r { for a in postos { let _ = fs::remove_file(a); } return Err(e); }
        Ok(s)
    }
    fn repor_pdfs(&self, o: &Connection, postos: &mut Vec<PathBuf>) -> Res<usize> {
        let mut faltando = 0; let mut q = o.prepare("SELECT sha,dados FROM documento").map_err(txt)?; let mut l = q.query([]).map_err(txt)?;
        while let Some(r) = l.next().map_err(txt)? {
            let sha: String = r.get(0).map_err(txt)?; let arq = self.caminho(&sha)?;
            let (aqui, la) = (fs::read(&arq).is_ok_and(|x| sha_de(&x) == sha), r.get::<_, Option<Vec<u8>>>(1).map_err(txt)?);
            match la {
                Some(b) if sha_de(&b) != sha => return Err("A cópia tem um PDF danificado. Nada foi alterado.".into()),
                _ if aqui => {}
                None if sem_arquivo(&sha) => {}
                None => faltando += 1,
                Some(b) => { let novo = !arq.exists(); gravar(&arq, &b)?; if novo { postos.push(arq); } }
            }
        }
        Ok(faltando)
    }
    pub fn posicao(&self, caderno: &str, pagina: i64, questao: i64) -> Res<()> {
        self.db().execute("UPDATE posicao SET pagina=max(1,?),questao=? WHERE caderno=?", params![pagina, questao, caderno]).map(|_| ()).map_err(txt)
    }
}
