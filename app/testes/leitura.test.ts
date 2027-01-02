import assert from "node:assert/strict"; import { test } from "node:test";
import { paragrafos, pedacos } from "../src/nucleo/leitura.ts";

test("a leitura divide o texto sem perder nem trocar palavra", () => {
  const t = "Ler é compreender. Interpretar exige pista! Silva et al. Afirmam isso. J. Souza discorda. Fim.";
  assert.equal(paragrafos(t).join(" "), t); assert.equal(paragrafos(t)[0], "Ler é compreender.");
  assert.ok(paragrafos(t).every((p) => !/(^| )(al|J)\.$/.test(p))); assert.deepEqual(paragrafos("Uma frase só"), ["Uma frase só"]);
});
test("o exemplo entre aspas e o termo do começo ganham destaque, com as aspas", () => {
  const t = "Pressuposto tem gatilho: em 'Ana voltou a ler', a locução ('voltou a') prova; a gota d'água não é citação.";
  const p = pedacos(t, true);
  assert.equal(p.map((x) => x.t).join(""), t); assert.deepEqual(p.filter((x) => x.c).map((x) => x.t), ["Pressuposto tem gatilho:", "'Ana voltou a ler'", "'voltou a'"]);
  assert.deepEqual(pedacos("Sem nada"), [{ t: "Sem nada" }]); assert.equal(pedacos("às 18:30 fecha", true).length, 1);
});
