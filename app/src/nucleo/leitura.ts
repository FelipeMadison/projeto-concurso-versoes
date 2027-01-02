/** Como o texto de um assunto se divide na tela. So a apresentacao: nenhuma palavra sai nem entra. */

// "et al." e inicial de nome nao terminam frase
const FIM = /(?<=[.!?])(?<!(?:^|[\s(])(?:[A-Z]|al|art|arts|Dr|Dra|Prof)\.) (?=[A-ZÀ-Ú])/;
/** A primeira frase sozinha, que abre a leitura; as outras de duas em duas. */
export function paragrafos(texto: string): string[] {
  const f = texto.split(FIM), r = [f[0]];
  for (let i = 1; i < f.length; i += 2) r.push(f.slice(i, i + 2).join(" "));
  return r;
}
export type Pedaco = { t: string; c?: "termo" | "citado" };
/** Exemplo entre aspas simples se destaca; com `termo`, tambem o que vem antes dos dois-pontos do comeco. */
export function pedacos(texto: string, termo = false): Pedaco[] {
  const r: Pedaco[] = []; let s = texto;
  const m = termo ? s.match(/^[^:.;']{3,70}:(?= )/) : null;
  if (m) { r.push({ t: m[0], c: "termo" }); s = s.slice(m[0].length); }
  let i = 0;
  for (const x of s.matchAll(/(?<=^|[\s(“])'[^']{2,}'(?=$|[\s.,;:!?)”])/g)) { if (x.index > i) r.push({ t: s.slice(i, x.index) }); r.push({ t: x[0], c: "citado" }); i = x.index + x[0].length; }
  if (i < s.length) r.push({ t: s.slice(i) });
  return r;
}
