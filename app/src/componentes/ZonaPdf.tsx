import { useRef, useState } from "react";
import { Icone } from "./Icone.tsx";
import { noAplicativo } from "../apoio/soltar.ts";
import { pdfsDe } from "../nucleo/marcaTexto.ts";

/** Area para soltar PDFs. No aplicativo quem recebe o arquivo e o Tauri (ver main.tsx); no navegador, o HTML5. */
export function ZonaPdf({ ocupado, adicionar }: { ocupado: boolean; adicionar: () => void }) {
  const [sobre, setSobre] = useState(false), [aviso, setAviso] = useState(""), campo = useRef<HTMLInputElement>(null);
  const receber = (l: FileList | null) => {
    const n = pdfsDe(Array.from(l ?? [], (f) => f.name));
    setAviso(n.length ? `No navegador não dá para ler as provas. Abra o aplicativo e solte ${n.length === 1 ? "o arquivo" : "os arquivos"}: ${n.join(", ")}.` : "Solte arquivos PDF.");
  };
  return (
    <div className="zona-pdf" data-sobre={sobre} onDragOver={(e) => { e.preventDefault(); setSobre(true); }} onDragLeave={() => setSobre(false)} onDrop={(e) => { e.preventDefault(); setSobre(false); receber(e.dataTransfer.files); }}>
      <Icone nome="subir" tamanho={26} />
      <p><strong>Arraste os PDFs das provas para cá</strong></p>
      <input ref={campo} type="file" accept=".pdf" multiple hidden aria-label="Arquivos PDF" onChange={(e) => { receber(e.target.files); e.target.value = ""; }} />
      <button type="button" disabled={ocupado} onClick={() => (noAplicativo() ? adicionar() : campo.current?.click())}>{ocupado ? "Abrindo…" : "Escolher arquivos"}</button>
      <p role="status" className="suave">{aviso}</p>
    </div>
  );
}
