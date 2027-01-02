/** Marca Orbita C: o "C" aberto com o losango ao centro. Cores fixas, iguais as do icone. */
export function Logo({ tamanho = 32, titulo }: { tamanho?: number; titulo?: string }) {
  return (
    <svg className="logo" width={tamanho} height={tamanho} viewBox="0 0 64 64" focusable="false" {...(titulo ? { role: "img", "aria-label": titulo } : { "aria-hidden": true })}>
      <rect width="64" height="64" rx="15" fill="#101827" />
      <path d="M 46.142136 17.857864 A 20 20 0 1 0 46.142136 46.142136 L 40.485281 40.485281 A 12 12 0 1 1 40.485281 23.514719 Z" fill="#F1F5F9" />
      <path d="M 34 25 L 41 32 L 34 39 L 27 32 Z" fill="#45E5AC" />
    </svg>);
}
/** O "C" da marca em volta da letra da alternativa: fecha ao escolher, e o losango ocupa a abertura. So desenho; quem diz a escolha e o campo. */
export const MarcaC = () => <svg className="marca-c" viewBox="0 0 44 44" aria-hidden="true" focusable="false"><path className="traco" pathLength="1" d="M34.7 9.3A18 18 0 1 0 34.7 34.7" /><g className="giro"><path className="losango" d="M40 17.5L44.5 22L40 26.5L35.5 22Z" /></g></svg>;
