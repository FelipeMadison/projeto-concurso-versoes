//! Onde o acervo fica: na pasta de dados (acervo/atual.json) ou no recurso instalado. Nada aqui toca nas respostas.
use super::*;

/// `arquivo` e `anterior` sao nomes dentro da pasta acervo. `novo`: trocado e ainda nao aberto.
#[derive(Serialize, Deserialize, PartialEq)]
struct Atual { arquivo: String, anterior: Option<String>, #[serde(default)] novo: bool,
    /// Ordem do acervo que a pessoa deixou por vontade propria: o instalador nao o traz de volta.
    #[serde(default)] recusada: i64 }
#[derive(Serialize, Debug, PartialEq, Default)]
pub struct AcervoEstado { pub tem: bool, pub versao: Option<String>, pub questoes: i64, pub bytes: u64,
    /// Questoes do arquivo que estava em uso antes deste, guardado e que pode voltar.
    pub anterior: Option<i64>,
    /// Arquivo recusado nesta abertura.
    pub aviso: Option<String> }
#[derive(Serialize, Debug)]
pub struct Comparacao { pub agora: i64, pub arquivo: AcervoEstado, pub menor: bool }

fn nome_de(a: &Path) -> Option<String> { a.file_name().map(|n| n.to_string_lossy().into_owned()) }
fn ler_atual(dir: &Path) -> Option<Atual> {
    let a: Atual = serde_json::from_slice(&fs::read(dir.join("atual.json")).ok()?).ok()?;
    let so_nome = |n: &String| Path::new(n).file_name().is_some_and(|f| f == n.as_str()) && n.ends_with(".db");
    (so_nome(&a.arquivo) && a.anterior.as_ref().is_none_or(so_nome)).then_some(a)
}
fn gravar_atual(dir: &Path, a: &Atual) -> Res<()> { gravar(&dir.join("atual.json"), &serde_json::to_vec(a).map_err(txt)?) }
fn novo_nome() -> String { format!("acervo-{}.db", &uuid::Uuid::new_v4().simple().to_string()[..12]) }
fn bancos(dir: &Path, fim: &str) -> Vec<PathBuf> { fs::read_dir(dir).into_iter().flatten().flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == fim)).collect() }
/// A escolha recusada muda de nome para nao ser tentada de novo. Nada e apagado.
fn separar(dir: &Path, (nome, motivo): (String, String)) -> String {
    let de = dir.join(&nome); let para = dir.join(format!("{nome}.recusado"));
    let onde = if fs::rename(&de, &para).is_ok() { para } else { de };
    format!("O arquivo de questões escolhido não foi usado. {motivo} Ele continua guardado em {}.", onde.display())
}
fn livre(pasta: &Path) -> Option<u64> {
    use std::os::windows::ffi::OsStrExt;
    let p: Vec<u16> = pasta.as_os_str().encode_wide().chain([0]).collect(); let mut n = 0u64;
    // SAFETY: caminho terminado em zero e ponteiro valido durante a chamada.
    let ok = unsafe { windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW(p.as_ptr(), &mut n, std::ptr::null_mut(), std::ptr::null_mut()) };
    (ok != 0).then_some(n)
}
fn resumo(a: &Acervo, arq: &Path) -> Res<AcervoEstado> { let (versao, questoes) = a.resumo()?; Ok(AcervoEstado { tem: true, versao, questoes, bytes: fs::metadata(arq).map_err(txt)?.len(), ..Default::default() }) }
fn quantas(arq: &Path) -> Option<i64> { Acervo::abrir(arq).ok()?.resumo().ok().map(|x| x.1) }

impl Biblioteca {
    /// Grava o que abriu. `anterior` e so o que estava em uso antes dele: sai se nao tinha mais questoes e as usadas conferem.
    /// Qualquer outro arquivo da pasta nao e apagado nem vira anterior.
    fn arrumar(&self, dir: &Path, nome: &str, aberto: &Acervo, antes: Option<&Atual>) {
        let Ok((_, n)) = aberto.resumo() else { return };
        let pred = antes.filter(|v| v.arquivo == nome).and_then(|v| v.anterior.as_deref()).filter(|x| *x != nome && dir.join(x).is_file());
        // o `p` fecha antes de apagar: o Windows nao apaga arquivo aberto
        let sai = pred.is_some_and(|x| aberto.utilizavel().is_ok() && Acervo::abrir(&dir.join(x)).is_ok_and(|p| p.resumo().is_ok_and(|r| r.1 <= n) && self.conferir_acervo(aberto, Some(&p)).is_ok()));
        let fica = Atual { arquivo: nome.into(), anterior: pred.filter(|_| !sai).map(Into::into), novo: false, recusada: antes.map_or(0, |v| v.recusada) };
        if antes != Some(&fica) && gravar_atual(dir, &fica).is_err() { return; }
        if let Some(x) = pred.filter(|_| sai) { let _ = fs::remove_file(dir.join(x)); }
    }
    /// Abertura do programa instalado. `mover`: leva o acervo do recurso para a pasta de dados (desligado nos testes de tela).
    pub fn abrir_instalado(pasta: &Path, recurso: Option<&Path>, material: Option<&Path>, mover: bool) -> Res<Self> {
        let mut b = Self::abrir(pasta)?; // a trava vem antes de mexer em qualquer arquivo
        b.material = material.and_then(Material::abrir);
        let (achado, avisos) = b.localizar(recurso, mover);
        b.por_em_uso(achado, avisos);
        Ok(b)
    }
    fn arquivo_em_uso(&self) -> Option<PathBuf> { self.em_uso.read().unwrap_or_else(|e| e.into_inner()).arquivo.clone() }
    fn por_em_uso(&self, achado: Option<(Acervo, PathBuf)>, avisos: Vec<String>) {
        let (acervo, arquivo) = achado.map_or((None, None), |(a, p)| (Some(Arc::new(a)), Some(p)));
        *self.em_uso.write().unwrap_or_else(|e| e.into_inner()) = EmUso { acervo, arquivo, aviso: (!avisos.is_empty()).then(|| avisos.join(" ")) };
    }
    /// Abre agora a escolha que ficou pendente, sem fechar o programa. "trocado"; "adiado": fica para a proxima abertura;
    /// "mantido": o escolhido nao abriu e o de antes continua (o motivo fica no estado do acervo).
    pub fn ativar_acervo(&self) -> Res<&'static str> {
        let _vez = self.troca.try_lock().map_err(|_| "Já há uma troca de acervo em andamento.")?;
        let Some(escolhido) = ler_atual(&self.pasta.join("acervo")).filter(|a| a.novo) else { return Ok("trocado") };
        let antes = std::mem::take(&mut *self.em_uso.write().unwrap_or_else(|e| e.into_inner()));
        // quem ja estava lendo o arquivo antigo termina primeiro: o Windows nao apaga nem renomeia arquivo aberto
        for _ in 0..100 { if antes.acervo.as_ref().is_none_or(|a| Arc::strong_count(a) == 1) { break; } std::thread::sleep(Duration::from_millis(50)); }
        if antes.acervo.as_ref().is_some_and(|a| Arc::strong_count(a) > 1) { *self.em_uso.write().unwrap_or_else(|e| e.into_inner()) = antes; return Ok("adiado"); }
        let volta = antes.arquivo.clone(); drop(antes);
        let (achado, avisos) = self.localizar(None, false);
        // nada abriu: o que estava em uso (o arquivo que veio com o instalador, por exemplo) continua
        let achado = achado.or_else(|| volta.and_then(|p| Acervo::abrir(&p).ok().map(|a| (a, p))));
        let trocou = achado.as_ref().is_some_and(|(_, p)| nome_de(p).as_ref() == Some(&escolhido.arquivo));
        self.por_em_uso(achado, avisos); Ok(if trocou { "trocado" } else { "mantido" })
    }
    /// O instalador completo trouxe um acervo de ordem maior: passa a ser a escolha pendente, se servir.
    fn adotar_do_instalador(&self, dir: &Path, r: &Path, atual: &mut Option<Atual>, avisos: &mut Vec<String>) {
        let Some(a) = atual.as_ref().filter(|a| !a.novo) else { return }; // escolha ainda nao aberta vale
        let (Ok(em), Ok(novo)) = (Acervo::abrir(&dir.join(&a.arquivo)), Acervo::abrir(r)) else { return };
        if novo.ordem() <= em.ordem().max(a.recusada) { return; }
        // a conferencia das provas e rapida e vem antes da leitura do arquivo inteiro
        if let Err(e) = novo.utilizavel().and_then(|()| self.conferir_acervo(&novo, Some(&em))).and_then(|()| novo.inteiro()) { avisos.push(format!("O acervo mais novo que veio com o instalador não foi usado. {e}")); return; }
        drop((em, novo));
        let n = Atual { arquivo: novo_nome(), anterior: Some(a.arquivo.clone()), novo: true, recusada: a.recusada };
        let destino = dir.join(&n.arquivo);
        if fs::rename(r, &destino).is_ok() { if gravar_atual(dir, &n).is_ok() { *atual = Some(n); return; } let _ = fs::rename(&destino, r); }
        avisos.push("O acervo mais novo que veio com o instalador não pôde ser movido agora. Ele será tentado na próxima abertura.".into());
    }
    fn localizar(&self, recurso: Option<&Path>, mover: bool) -> (Option<(Acervo, PathBuf)>, Vec<String>) {
        let dir = self.pasta.join("acervo"); let mut avisos = vec![];
        for p in bancos(&dir, "parcial") { let _ = fs::remove_file(p); } // copia interrompida
        let mut atual = ler_atual(&dir);
        if mover { if let Some(r) = recurso.filter(|r| r.is_file()) { self.adotar_do_instalador(&dir, r, &mut atual, &mut avisos); } }
        // (nome, precisa conferir antes de aceitar, nunca passou pela leitura inteira)
        let mut nomes: Vec<(String, bool, bool)> = vec![];
        if let Some(a) = &atual { nomes.push((a.arquivo.clone(), a.novo, false)); nomes.extend(a.anterior.clone().map(|n| (n, false, false))); }
        // sem atual.json legivel (ou nada nele abre): o que houver na pasta, o mais novo primeiro
        let mut soltos: Vec<(std::time::SystemTime, String)> = bancos(&dir, "db").iter().filter_map(|p| Some((fs::metadata(p).ok()?.modified().ok()?, nome_de(p)?))).filter(|(_, n)| !nomes.iter().any(|x| x.0 == *n)).collect();
        soltos.sort(); nomes.extend(soltos.into_iter().rev().map(|x| (x.1, true, true)));
        let mut base = atual.as_ref().and_then(|a| a.anterior.as_ref()).and_then(|n| Acervo::abrir(&dir.join(n)).ok()).or_else(|| recurso.and_then(|r| Acervo::abrir(r).ok()));
        let mut recusado: Option<(String, String)> = None; // a escolha que nao serviu, e por que
        for (nome, conferir, solto) in nomes {
            let arq = dir.join(&nome);
            let a = match Acervo::abrir(&arq).and_then(|a| { if conferir { a.utilizavel()?; self.conferir_acervo(&a, base.as_ref())?; if solto { a.inteiro()?; } } Ok(a) }) {
                Ok(a) => a,
                Err(e) => { eprintln!("acervo {nome}: {e}"); if atual.as_ref().is_some_and(|v| v.novo && v.arquivo == nome) && arq.is_file() { recusado = Some((nome, e)); } continue; }
            };
            drop(base.take()); // o Windows nao apaga nem renomeia arquivo aberto
            if let Some(r) = recusado { avisos.push(separar(&dir, r)); }
            self.arrumar(&dir, &nome, &a, atual.as_ref());
            return (Some((a, arq)), avisos);
        }
        drop(base);
        let achado = (|| {
            let r = recurso.filter(|r| r.is_file())?;
            // e o unico arquivo que ha: ler tudo so atrasaria a primeira abertura, sem outro para por no lugar
            let a = match Acervo::abrir(r).and_then(|a| a.utilizavel().map(|()| a)) {
                Ok(a) => a,
                Err(e) => { eprintln!("acervo: {e}"); avisos.push(format!("O acervo que veio com o instalador não foi usado. {e}")); return None; }
            };
            // o novo que nao abriu sai de cena: fica o instalado
            if atual.as_ref().is_some_and(|v| v.novo) { let _ = fs::remove_file(dir.join("atual.json")); }
            if let Some(x) = recusado.take() { avisos.push(separar(&dir, x)); }
            if !mover { return Some((a, r.into())); }
            drop(a); // o Windows nao renomeia arquivo aberto
            let nome = novo_nome(); let destino = dir.join(&nome);
            // so renomeia (mesmo volume, sem copiar). Se nao der, usa onde esta.
            if fs::create_dir_all(&dir).and_then(|()| fs::rename(r, &destino)).is_ok() {
                match Acervo::abrir(&destino) {
                    Ok(a) => { if let Err(e) = gravar_atual(&dir, &Atual { arquivo: nome, anterior: None, novo: false, recusada: 0 }) { eprintln!("acervo: {e}"); } return Some((a, destino)); }
                    Err(_) => { if fs::rename(&destino, r).is_err() { return None; } } // a proxima abertura procura na pasta
                }
            }
            Acervo::abrir(r).ok().map(|a| (a, r.into()))
        })();
        (achado, avisos)
    }
    /// As provas do acervo que a pessoa usou precisam existir em `novo` com os mesmos numeros e gabaritos.
    fn conferir_acervo(&self, novo: &Acervo, base: Option<&Acervo>) -> Res<()> {
        let db = self.db(); let mut faltam: Vec<String> = vec![];
        let mut q = db.prepare("SELECT id,config,(SELECT corpo FROM evento WHERE caderno=c.id AND tipo='chave' ORDER BY seq LIMIT 1) FROM caderno c WHERE sha IN (?1,?2)").map_err(txt)?;
        let mut l = q.query([SHA_ACERVO, SHA_OAB]).map_err(txt)?;
        while let Some(r) = l.next().map_err(txt)? {
            let (id, config, chave): (String, String, Option<String>) = (r.get(0).map_err(txt)?, r.get(1).map_err(txt)?, r.get(2).map_err(txt)?);
            let montagem = Self::montada(&db, &id)?;
            let itens = match &montagem {
                Some(m) => { let mut v = vec![]; for (i, (u, n)) in m.iter().enumerate() { if let Some(k) = novo.item(u, *n)? { v.push((i as i64 + 1, k)); } } if v.len() == m.len() { v } else { vec![] } }
                None => { if base.is_some_and(|a| !a.tem(&id)) { continue; } novo.itens(&id)? }
            };
            // em cada numero usado, a questao e a mesma da base: o gabarito sozinho nao distingue duas trocadas de lugar
            let mesmas = match (base, montagem) {
                (None, _) => true,
                (Some(b), Some(m)) => { let mut ok = true; for (u, n) in &m { if let Some(k) = b.item(u, *n)? { ok &= novo.conteudo(novo.item(u, *n)?.ok_or("Questão ausente.")?)? == b.conteudo(k)?; } } ok }
                (Some(b), None) => {
                    let antigos = b.itens(&id)?;
                    let mut iguais = antigos.len() == itens.len();
                    for ((n, k), (numero, atual)) in antigos.iter().zip(&itens) {
                        if n != numero || b.conteudo(*k)? != novo.conteudo(*atual)? { iguais = false; break; }
                    }
                    iguais
                },
            };
            let chave: Option<Value> = chave.map(|c| serde_json::from_str(&c).map_err(txt)).transpose()?;
            let igual = mesmas && !itens.is_empty() && match chave { Some(c) => novo.chave(&itens)? == c, None => true };
            if !igual { faltam.push(serde_json::from_str::<Config>(&config).map_err(txt)?.nome); }
        }
        match faltam.first() { None => Ok(()), Some(n) => Err(format!("Este arquivo não serve: {} prova(s) que você já usou não estão nele ou mudaram de número, conteúdo ou gabarito (por exemplo, “{n}”). Nada foi trocado.", faltam.len())) }
    }
    pub fn acervo_estado(&self) -> Res<AcervoEstado> {
        let mut e = match self.aberto() { Some(a) => { let (versao, questoes) = a.resumo()?; AcervoEstado { tem: true, versao, questoes, bytes: self.arquivo_em_uso().and_then(|p| fs::metadata(p).ok()).map_or(0, |m| m.len()), ..Default::default() } } None => AcervoEstado::default() };
        let dir = self.pasta.join("acervo");
        e.anterior = ler_atual(&dir).filter(|a| !a.novo).and_then(|a| quantas(&dir.join(a.anterior?)));
        e.aviso = self.em_uso.read().unwrap_or_else(|e| e.into_inner()).aviso.clone();
        Ok(e)
    }
    /// O que a pessoa ve antes de trocar: quantas questoes tem agora e quantas no arquivo.
    pub fn comparar_acervo(&self, origem: &Path) -> Res<Comparacao> {
        let arquivo = resumo(&Acervo::abrir(origem)?, origem)?; let agora = self.acervo_estado()?.questoes;
        Ok(Comparacao { agora, menor: arquivo.questoes < agora, arquivo })
    }
    /// Volta ao arquivo que estava em uso antes deste. Vale na proxima abertura.
    pub fn voltar_acervo(&self) -> Res<()> {
        let _vez = self.troca.try_lock().map_err(|_| "Já há uma troca de acervo em andamento.")?;
        let dir = self.pasta.join("acervo");
        let antes = ler_atual(&dir).filter(|a| !a.novo); let recusada = antes.as_ref().map_or(0, |a| a.recusada);
        let nome = antes.and_then(|a| a.anterior).ok_or("Não há arquivo anterior guardado.")?;
        let v = Acervo::abrir(&dir.join(&nome))?; v.inteiro()?; self.conferir_acervo(&v, self.aberto().as_deref())?;
        let em_uso = self.arquivo_em_uso().as_deref().filter(|p| p.parent() == Some(dir.as_path())).and_then(nome_de);
        let deixada = self.aberto().map_or(0, |a| a.ordem());
        let recusada = if deixada > v.ordem() { recusada.max(deixada) } else { recusada };
        gravar_atual(&dir, &Atual { arquivo: nome, anterior: em_uso, novo: true, recusada })
    }
    /// Copia o arquivo escolhido para a pasta de dados e aponta para ele. Vale na proxima abertura.
    /// Arquivo com menos questoes so entra com `aceitar_menor`, confirmado na tela.
    pub fn trocar_acervo(&self, origem: &Path, aceitar_menor: bool, mut progresso: impl FnMut(u64, u64)) -> Res<AcervoEstado> {
        use std::io::Read;
        let _vez = self.troca.try_lock().map_err(|_| "Já há uma troca de acervo em andamento.")?;
        let c = self.comparar_acervo(origem)?; // recusa cedo o que nao e acervo
        if c.menor && !aceitar_menor { return Err(format!("O arquivo tem menos questões ({}) que o de agora ({}). Confirme a troca.", c.arquivo.questoes, c.agora)); }
        let total = fs::metadata(origem).map_err(|_| "Não foi possível ler o arquivo.")?.len();
        self.preparar_acervo(total, aceitar_menor, |tmp| {
            let mut de = fs::File::open(origem).map_err(|_| "Não foi possível ler o arquivo.")?;
            let mut para = fs::File::create_new(tmp).map_err(txt)?;
            let (mut bloco, mut feito) = (vec![0u8; 4 << 20], 0u64);
            loop { let n = de.read(&mut bloco).map_err(|_| "Não foi possível ler o arquivo.")?; if n == 0 { break; } para.write_all(&bloco[..n]).map_err(|e| format!("Não foi possível gravar o acervo: {e}"))?; feito += n as u64; progresso(feito, total); }
            para.sync_all().map_err(txt)?; drop(para);
            Ok(())
        })
    }

    pub fn aplicar_pacote_acervo(&self, origem: &Path) -> Res<AcervoEstado> {
        let _vez = self.troca.try_lock().map_err(|_| "Já há uma troca de acervo em andamento.")?;
        self.aplicar_pcq(origem, None)
    }

    fn aplicar_pcq(&self, origem: &Path, alvo: Option<&ManifestoAcervo>) -> Res<AcervoEstado> {
        use std::io::{BufReader, BufWriter, Read};
        let base = self.arquivo_em_uso().ok_or("Escolha o acervo base antes de aplicar o pacote.")?;
        let mut arquivo = BufReader::new(fs::File::open(origem).map_err(txt)?);
        let mut cab = [0u8; 76];
        arquivo.read_exact(&mut cab).map_err(txt)?;
        let tamanho = u64::from_le_bytes(cab[68..].try_into().map_err(txt)?);
        if &cab[..4] != b"PCQ1" || !(1..=16u64 << 30).contains(&tamanho) {
            return Err("Pacote desconhecido ou tamanho inválido.".into());
        }
        if let Some(m) = alvo {
            if tamanho != m.banco.bytes || cab[36..68].iter().map(|b| format!("{b:02x}")).collect::<String>() != m.banco.sha256 {
                return Err("O pacote não corresponde ao manifesto.".into());
            }
        }
        self.preparar_acervo(tamanho, false, |tmp| {
            let mut anterior = BufReader::new(fs::File::open(&base).map_err(txt)?);
            let mut destino = BufWriter::new(fs::File::create_new(tmp).map_err(txt)?);
            let mut delta = flate2::bufread::GzDecoder::new(arquivo);
            let (mut antes, mut depois) = (Sha256::new(), Sha256::new());
            let mut bloco = [0u8; 8192];
            let mut restantes = tamanho;
            let mut disponivel = anterior.get_ref().metadata().map_err(txt)?.len();
            while restantes > 0 {
                let n = restantes.min(bloco.len() as u64) as usize;
                let lidos = disponivel.min(n as u64) as usize;
                anterior.read_exact(&mut bloco[..lidos]).map_err(txt)?;
                antes.update(&bloco[..lidos]);
                disponivel -= lidos as u64;
                let mut marca = [0u8];
                delta.read_exact(&mut marca).map_err(txt)?;
                match marca[0] {
                    0 if lidos == n => {}
                    1 => delta.read_exact(&mut bloco[..n]).map_err(txt)?,
                    _ => return Err("Bloco de atualização inválido.".into()),
                }
                depois.update(&bloco[..n]);
                destino.write_all(&bloco[..n]).map_err(txt)?;
                restantes -= n as u64;
            }
            std::io::copy(&mut anterior, &mut antes).map_err(txt)?;
            if delta.read(&mut [0]).map_err(txt)? != 0 || delta.into_inner().read(&mut [0]).map_err(txt)? != 0
                || antes.finalize()[..] != cab[4..36] || depois.finalize()[..] != cab[36..68] {
                return Err("Pacote corrompido ou destinado a outro acervo.".into());
            }
            destino.flush().map_err(txt)?;
            destino.get_ref().sync_all().map_err(txt)?;
            drop(destino);
            if let Some(m) = alvo { conferir_publicacao(tmp, m)?; }
            Ok(())
        })
    }

    fn preparar_acervo(&self, total: u64, aceitar_menor: bool, escrever: impl FnOnce(&Path) -> Res<()>) -> Res<AcervoEstado> {
        let agora = self.acervo_estado()?.questoes;
        let dir = self.pasta.join("acervo"); fs::create_dir_all(&dir).map_err(txt)?;
        if livre(&dir).is_some_and(|l| l < total.saturating_add(200 * 1024 * 1024)) { return Err(format!("Falta espaço no disco: o acervo precisa de {} MB livres.", total / 1_048_576 + 200)); }
        let nome = novo_nome(); let (tmp, destino) = (dir.join(format!("{nome}.parcial")), dir.join(&nome));
        let r = (|| {
            escrever(&tmp)?;
            let novo = Acervo::abrir(&tmp)?; novo.utilizavel()?; novo.inteiro()?; self.conferir_acervo(&novo, self.aberto().as_deref())?;
            let (estado, ordem) = (resumo(&novo, &tmp)?, novo.ordem()); drop(novo);
            if !aceitar_menor && estado.questoes < agora { return Err("O acervo atualizado tem menos questões.".into()); }
            fs::rename(&tmp, &destino).map_err(txt)?;
            let antes = ler_atual(&dir);
            let em_uso = self.arquivo_em_uso().as_deref().filter(|p| p.parent() == Some(dir.as_path())).and_then(nome_de);
            let deixada = self.aberto().map_or(0, |a| a.ordem());
            let recusada = antes.as_ref().map_or(0, |a| a.recusada).max(if ordem < deixada { deixada } else { 0 });
            gravar_atual(&dir, &Atual { arquivo: nome.clone(), anterior: em_uso.clone(), novo: true, recusada })?;
            // uma escolha que ainda nao chegou a ser aberta sai, se nao tinha mais questoes que a de agora
            let teto = agora.min(estado.questoes);
            if let Some(a) = antes.filter(|a| a.novo && Some(&a.arquivo) != em_uso.as_ref()) { if quantas(&dir.join(&a.arquivo)).is_some_and(|n| n <= teto) { let _ = fs::remove_file(dir.join(a.arquivo)); } }
            Ok(estado)
        })();
        if r.is_err() { let _ = fs::remove_file(&tmp); let _ = fs::remove_file(&destino); }
        r
    }
    /// Antes de o instalador fechar o programa: copia do dia, WAL no arquivo principal e banco parado ate o fim.
    /// Sem a copia ou o checkpoint, `f` (o instalador) nao roda.
    pub fn antes_de_sair<T>(&self, f: impl FnOnce() -> T) -> Res<T> {
        let db = self.db();
        copia_automatica(&self.pasta, &self.chave, &db).map_err(|e| format!("A cópia de segurança não pôde ser feita, e a atualização foi cancelada. {e}"))?;
        let ocupado = db.query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |r| r.get::<_, i64>(0)).map_err(|e| format!("As respostas não puderam ser consolidadas no disco, e a atualização foi cancelada. {e}"))?;
        if ocupado != 0 { return Err("O banco das respostas está em uso, e a atualização foi cancelada. Tente de novo.".into()); }
        Ok(f())
    }
}

// Atualizar URL, tamanho e hash juntos ao trocar a versão pública.
const URL_ABERTO: &str = "https://github.com/FelipeMadison/projeto-concurso/releases/download/v1.0.1/acervo-aberto.db";
const BYTES_ABERTO: u64 = 436_174_848;
const SHA_ABERTO: &str = "00257ea3c3bd2527b2270f94dbbffae4de6e0ef8f91064eeac90c1286b85f0df";

const MANIFESTO: &str = "https://github.com/FelipeMadison/projeto-concurso/releases/latest/download/manifest-acervo.json";

#[derive(Deserialize)]
struct Artefato { url: String, bytes: u64, sha256: String }
#[derive(Deserialize)]
struct Delta { de_ordem: i64, #[serde(flatten)] arquivo: Artefato }
#[derive(Deserialize)]
struct ManifestoAcervo {
    versao: String, ordem: i64,
    #[serde(flatten)] banco: Artefato,
    #[serde(default)] deltas: Vec<Delta>,
}

fn conferir_publicacao(tmp: &Path, m: &ManifestoAcervo) -> Res<()> {
    let a = Acervo::abrir(tmp)?;
    if m.ordem > 0 && (a.ordem() != m.ordem || a.resumo()?.0.as_deref() != Some(&m.versao)) {
        return Err("Versão do acervo diferente do manifesto.".into());
    }
    let db = Connection::open_with_flags(tmp, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY).map_err(txt)?;
    db.execute_batch("PRAGMA trusted_schema=OFF").map_err(txt)?;
    let resultado: String = db.query_row("PRAGMA integrity_check(1)", [], |r| r.get(0)).map_err(txt)?;
    if resultado != "ok" { return Err("Acervo corrompido.".into()); }
    Ok(())
}

impl Biblioteca {
    pub fn baixar_acervo_aberto(&self, mut progresso: impl FnMut(u64, u64)) -> Res<AcervoEstado> {
        use std::io::Read;
        let _vez = self.troca.try_lock().map_err(|_| "Já há uma troca de acervo em andamento.")?;
        let cliente = reqwest::blocking::Client::builder()
            .https_only(true).connect_timeout(Duration::from_secs(30)).timeout(Duration::from_secs(300)) // por pedido: o que faltar continua no seguinte
            .build().map_err(|_| "Não foi possível iniciar o download.")?;
        let m = cliente.get(MANIFESTO).timeout(Duration::from_secs(20)).send()
            .and_then(reqwest::blocking::Response::error_for_status).ok()
            .and_then(|r| serde_json::from_reader::<_, ManifestoAcervo>(r.take(256 * 1024)).ok())
            .filter(|m| m.ordem > 0 && !m.versao.is_empty())
            .unwrap_or_else(|| ManifestoAcervo {
                versao: String::new(), ordem: 0, deltas: vec![],
                banco: Artefato { url: URL_ABERTO.into(), bytes: BYTES_ABERTO, sha256: SHA_ABERTO.into() },
            });
        self.atualizar_aberto(&m, |item, tmp| {
            if !item.url.starts_with("https://github.com/FelipeMadison/projeto-concurso/releases/download/")
                || !(1..=16u64 << 30).contains(&item.bytes) {
                return Err("Arquivo inválido no manifesto.".into());
            }
            // o nome vem do conteudo: o pedaco baixado antes serve mesmo depois de fechar o programa
            let parte = self.parte_de(item);
            if let Some(p) = parte.parent() { fs::create_dir_all(p).map_err(txt)?; }
            baixar_retomando(&parte, item, Duration::from_secs(3), |desde| {
                let mut pedido = cliente.get(&item.url);
                if desde > 0 { pedido = pedido.header("Range", format!("bytes={desde}-")); }
                let r = pedido.send().and_then(reqwest::blocking::Response::error_for_status).map_err(|_| SEM_CONEXAO)?;
                Ok((r.status() == reqwest::StatusCode::PARTIAL_CONTENT, r))
            }, &mut progresso)?;
            fs::rename(&parte, tmp).map_err(txt)
        })
    }

    fn parte_de(&self, item: &Artefato) -> PathBuf { self.pasta.join("acervo").join(format!("{}.parte", &sha_de(item.sha256.as_bytes())[..16])) }
    fn atualizar_aberto(&self, m: &ManifestoAcervo, baixar: impl FnMut(&Artefato, &Path) -> Res<()>) -> Res<AcervoEstado> {
        let r = self.atualizar_aberto_com(m, baixar)?;
        for p in bancos(&self.pasta.join("acervo"), "parte") { let _ = fs::remove_file(p); } // pedaco de outra versao nao serve mais
        Ok(r)
    }
    fn atualizar_aberto_com(&self, m: &ManifestoAcervo, mut baixar: impl FnMut(&Artefato, &Path) -> Res<()>) -> Res<AcervoEstado> {
        let ordem = self.aberto().map_or(0, |a| a.ordem());
        if let Some(d) = m.deltas.iter().find(|d| ordem > 0 && d.de_ordem == ordem && ordem < m.ordem) {
            let arquivo = self.pasta.join(format!("{}.pcq", uuid::Uuid::new_v4()));
            let resultado = baixar(&d.arquivo, &arquivo).and_then(|_| self.aplicar_pcq(&arquivo, Some(m)));
            let _ = fs::remove_file(arquivo);
            if let Ok(estado) = resultado { return Ok(estado); }
        }
        let ja = fs::metadata(self.parte_de(&m.banco)).map_or(0, |p| p.len()); // o que ja foi baixado ja ocupa o seu lugar
        self.preparar_acervo(m.banco.bytes.saturating_sub(ja), false, |tmp| {
            baixar(&m.banco, tmp)?;
            conferir_publicacao(tmp, m)
        })
    }
}

const SEM_CONEXAO: &str = "Não foi possível baixar o acervo. Confira sua conexão e tente novamente: o que já foi baixado fica guardado.";
/// Baixa em `parte` e continua de onde parou. `pedir(desde)` diz se o servidor aceitou continuar dali.
/// Desiste depois de cinco tentativas seguidas sem nenhum avanco. So termina com o tamanho e a soma certos.
fn baixar_retomando<R: std::io::Read>(parte: &Path, item: &Artefato, pausa: Duration,
        mut pedir: impl FnMut(u64) -> Res<(bool, R)>, mut progresso: impl FnMut(u64, u64)) -> Res<()> {
    let total = item.bytes; let mut vazias = 0;
    let mut feito = fs::metadata(parte).map_or(0, |m| m.len());
    if feito > total { fs::remove_file(parte).map_err(txt)?; feito = 0; }
    progresso(feito, total);
    let mut maior = feito; // avanco e passar do ponto mais longe, nao repetir o mesmo trecho
    while feito < total {
        let erro = match pedir(feito) {
            Err(e) => e,
            Ok((continua, origem)) => {
                if !continua { feito = 0; }
                let mut arquivo = fs::OpenOptions::new().create(true).write(true).append(continua).truncate(!continua).open(parte).map_err(txt)?;
                receber(origem, &mut arquivo, &mut feito, total, &mut progresso)?;
                arquivo.sync_all().map_err(txt)?; SEM_CONEXAO.into()
            }
        };
        if feito >= total { break; }
        vazias = if feito > maior { 0 } else { vazias + 1 }; maior = maior.max(feito);
        if vazias >= 5 { return Err(erro); }
        std::thread::sleep(pausa);
    }
    let mut hash = Sha256::new(); std::io::copy(&mut fs::File::open(parte).map_err(txt)?, &mut hash).map_err(txt)?;
    if format!("{:x}", hash.finalize()) != item.sha256 {
        let _ = fs::remove_file(parte);
        return Err("O arquivo baixado chegou corrompido e foi descartado. Tente novamente.".into());
    }
    progresso(total, total); Ok(())
}
/// Grava o que chegar. Conexao que cai no meio nao e erro aqui: quem chamou pede o resto.
fn receber(mut origem: impl std::io::Read, mut destino: impl Write, feito: &mut u64, total: u64, mut progresso: impl FnMut(u64, u64)) -> Res<()> {
    let mut bloco = vec![0; 256 * 1024]; let mut informado = *feito;
    loop {
        let n = match origem.read(&mut bloco) { Ok(0) | Err(_) => return Ok(()), Ok(n) => n };
        if *feito + n as u64 > total { return Err("O acervo excede o tamanho esperado.".into()); }
        destino.write_all(&bloco[..n]).map_err(|e| format!("Não foi possível gravar o acervo: {e}"))?;
        *feito += n as u64;
        if *feito < total && *feito - informado >= 1_048_576 { progresso(*feito, total); informado = *feito; }
    }
}

#[test]
fn download_continua_de_onde_parou_e_exige_a_soma() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string()); fs::create_dir(&dir).unwrap();
    let parte = dir.join("x.parte"); let dados: &[u8] = b"abcdefghij";
    let item = Artefato { url: String::new(), bytes: 10, sha256: sha_de(dados) };
    // cai a cada quatro bytes; o servidor continua dali
    let (mut pedidos, mut eventos) = (vec![], vec![]);
    baixar_retomando(&parte, &item, Duration::ZERO, |d| { pedidos.push(d); let d = d as usize; Ok((d > 0, &dados[d..(d + 4).min(10)])) }, |n, t| eventos.push((n, t))).unwrap();
    assert_eq!((fs::read(&parte).unwrap().as_slice(), pedidos), (dados, vec![0, 4, 8])); assert_eq!(eventos, [(0, 10), (10, 10)]);
    // programa fechado no meio: pede so o resto. Servidor que nao continua recomeca do zero
    fs::write(&parte, b"abc").unwrap();
    baixar_retomando(&parte, &item, Duration::ZERO, |d| { assert_eq!(d, 3); Ok((true, &dados[3..])) }, |_, _| {}).unwrap(); assert_eq!(fs::read(&parte).unwrap(), dados);
    fs::write(&parte, b"abc").unwrap();
    baixar_retomando(&parte, &item, Duration::ZERO, |_| Ok((false, dados)), |_, _| {}).unwrap(); assert_eq!(fs::read(&parte).unwrap(), dados);
    // sem internet: desiste, mas guarda o que tem
    fs::write(&parte, b"abc").unwrap(); let mut n = 0;
    assert!(baixar_retomando(&parte, &item, Duration::ZERO, |_| -> Res<(bool, &[u8])> { n += 1; Err("caiu".into()) }, |_, _| {}).is_err());
    assert_eq!((n, fs::read(&parte).unwrap().as_slice()), (5, &b"abc"[..]));
    // servidor que nunca continua e cai em pontos diferentes: desiste em vez de repetir para sempre
    let mut n = 0; fs::remove_file(&parte).unwrap();
    assert!(baixar_retomando(&parte, &item, Duration::ZERO, |_| { n += 1; assert!(n < 50); Ok((false, &dados[..if n % 2 == 1 { 6 } else { 3 }])) }, |_, _| {}).is_err());
    fs::write(&parte, b"abc").unwrap();
    // conteudo trocado ou grande demais nao passa
    assert!(baixar_retomando(&parte, &item, Duration::ZERO, |_| Ok((true, &b"XXXXXXX"[..])), |_, _| {}).is_err()); assert!(!parte.exists());
    assert!(baixar_retomando(&parte, &item, Duration::ZERO, |_| Ok((false, &b"abcdefghijk"[..])), |_, _| {}).is_err());
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn delta_automatico_e_fallback() {
    use flate2::{write::GzEncoder, Compression};
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    fs::create_dir(&dir).unwrap();
    let base = dir.join("base.db");
    let db = Connection::open(&base).unwrap();
    db.execute_batch(r#"CREATE TABLE meta(nome,valor);
        INSERT INTO meta VALUES ('indice','{"provas":[]}'),('acervo_ordem','1'),('acervo_versao','v');
        CREATE TABLE prova(id,uid,config,legado,nome,banca,orgao,ano);
        CREATE TABLE questao(id,gabarito,materia,h,enunciado,apoio,alternativas,ce,figura,comentario);
        CREATE TABLE imagem(b); CREATE TABLE figura(questao,ordem,imagem);
        CREATE TABLE busca(texto); CREATE TABLE apoio(id,texto); CREATE TABLE materia(id,nome);
        CREATE TABLE item(questao,prova,codigo,numero);"#).unwrap();
    drop(db);
    let nova = dir.join("nova.db");
    fs::copy(&base, &nova).unwrap();
    Connection::open(&nova).unwrap().execute_batch("UPDATE meta SET valor='2' WHERE nome='acervo_ordem'").unwrap();
    let cheio = fs::read(nova).unwrap();
    let mut pcq = b"PCQ1".to_vec();
    pcq.extend(Sha256::digest(fs::read(&base).unwrap()));
    pcq.extend(Sha256::digest(&cheio));
    pcq.extend((cheio.len() as u64).to_le_bytes());
    let mut gzip = GzEncoder::new(pcq, Compression::fast());
    for bloco in cheio.chunks(8192) { gzip.write_all(&[1]).unwrap(); gzip.write_all(bloco).unwrap(); }
    let pcq = gzip.finish().unwrap();
    let b = Biblioteca::abrir_instalado(&dir.join("app"), Some(&base), None, false).unwrap();
    for (de, falha, esperado) in [(1,false,"d"), (1,true,"dc"), (3,false,"c")] {
        let mut chamadas = String::new();
        let m: ManifestoAcervo = serde_json::from_value(serde_json::json!({
            "ordem":2, "versao":"v", "url":"c", "bytes":cheio.len(), "sha256":format!("{:x}",Sha256::digest(&cheio)),
            "deltas":[{"de_ordem":de,"url":"d","bytes":pcq.len(),"sha256":format!("{:x}",Sha256::digest(&pcq))}]
        })).unwrap();
        b.atualizar_aberto(&m, |item, path| {
            chamadas.push_str(&item.url);
            let dados = if item.url == "c" || falha { &cheio } else { &pcq };
            if sha_de(dados) != item.sha256 { return Err("corrompido".into()); }
            fs::write(path, dados).map_err(txt)
        }).unwrap();
        assert_eq!(chamadas, esperado);
        let pasta = dir.join("app/acervo");
        assert_eq!(fs::read(pasta.join(ler_atual(&pasta).unwrap().arquivo)).unwrap(), cheio);
    }
    // a escolha pendente abre na hora, e o programa segue com ela
    assert_eq!(b.aberto().unwrap().ordem(), 1); assert_eq!(b.ativar_acervo().unwrap(), "trocado");
    assert_eq!(b.aberto().unwrap().ordem(), 2); assert!(!ler_atual(&dir.join("app/acervo")).unwrap().novo); assert_eq!(b.ativar_acervo().unwrap(), "trocado");
    // a escolha que nao abre e recusada, e o arquivo de antes continua
    let pasta = dir.join("app/acervo"); let certo = ler_atual(&pasta).unwrap(); fs::write(pasta.join("acervo-ruim.db"), b"isto nao e um banco").unwrap();
    gravar_atual(&pasta, &Atual { arquivo: "acervo-ruim.db".into(), anterior: Some(certo.arquivo), novo: true, recusada: certo.recusada }).unwrap();
    assert_eq!(b.ativar_acervo().unwrap(), "mantido"); assert_eq!(b.aberto().unwrap().ordem(), 2);
    drop(b);
    fs::remove_dir_all(dir).unwrap();
}
