/** Icones desenhados com o mesmo traco. Sempre decorativos: o nome fica no botao. */
const TRACOS = {
  estrela: "M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z",
  bandeira: "M6 21V4M6 4.6h11.4l-2.3 3.9 2.3 3.9H6",
  fechar: "M6.5 6.5l11 11M17.5 6.5l-11 11",
  ajustes: "M12 8.9a3.1 3.1 0 1 0 0 6.2a3.1 3.1 0 1 0 0-6.2M12 3.4v2.4M12 18.2v2.4M3.4 12h2.4M18.2 12h2.4M5.9 5.9l1.7 1.7M16.4 16.4l1.7 1.7M18.1 5.9l-1.7 1.7M7.6 16.4l-1.7 1.7",
  direita: "M9.5 6l6 6-6 6",
  esquerda: "M14.5 6l-6 6 6 6",
  subir: "M12 15.5V4.8M7.8 9L12 4.8 16.2 9M4.8 15.6v3.6h14.4v-3.6",
  mais: "M5.5 12h.01M12 12h.01M18.5 12h.01",
} as const;

export function Icone({ nome, cheio, tamanho = 18 }: { nome: keyof typeof TRACOS; cheio?: boolean; tamanho?: number }) {
  return <svg className="icone" width={tamanho} height={tamanho} viewBox="0 0 24 24" fill={cheio ? "currentColor" : "none"} stroke="currentColor" strokeWidth={nome === "mais" ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={TRACOS[nome]} /></svg>;
}
