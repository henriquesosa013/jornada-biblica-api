import { readFileSync } from "fs";
import { embaralhar, ordemPara } from "../../src/alternativas.js";
import { naOrdemDaBiblia } from "../../src/livros.js";
import { VERSICULOS } from "../../src/versiculos.js";

process.env.JWT_SECRET ??= "segredo-de-teste";
const biblia = JSON.parse(readFileSync("script/nvi.json", "utf8").replace(/^\uFEFF/, ""));

test("os livros saem na ordem da Bíblia, e um nome desconhecido vai para o fim", () => {
  const nomes = biblia.map((livro) => livro.name);
  expect(naOrdemDaBiblia([...nomes].sort())).toEqual(nomes);
  expect(naOrdemDaBiblia(["Outro", "Apocalipse", "Gênesis"])).toEqual(["Gênesis", "Apocalipse", "Outro"]);
});

test("os versículos escolhidos existem, não se repetem e são frases inteiras", () => {
  expect(new Set(VERSICULOS.map((v) => JSON.stringify(v))).size).toBe(VERSICULOS.length);
  const ruins = VERSICULOS.filter(({ book, chapter, versiculo }) => {
    const texto = biblia.find((livro) => livro.name === book)?.chapters[chapter - 1]?.[versiculo - 1];
    return !/^["“]?[A-ZÀ-Ú].*[.!?] ?["”’'‘]*$/.test(texto ?? "");
  });
  expect(ruins).toEqual([]);
});

describe("alternativas", () => {
  test("a mesma pessoa vê sempre a mesma ordem, e a certa cai em todos os lugares", () => {
    expect(ordemPara("ana", "p1", 4)).toEqual(ordemPara("ana", "p1", 4));
    const lugares = [0, 0, 0, 0];
    for (let i = 0; i < 2000; i++) {
      const ordem = ordemPara("ana", `p${i}`, 4);
      expect([...ordem].sort()).toEqual([0, 1, 2, 3]);
      lugares[ordem.indexOf(0)] += 1;
    }
    for (const vezes of lugares) expect(vezes).toBeGreaterThan(400);
  });

  test("ao embaralhar, a certa continua sendo a mesma resposta", () => {
    const pergunta = { question: "?", answers: ["A", "B", "C", "D"], correctAnswer: 1 };
    const lugares = new Set();
    for (let i = 0; i < 200; i++) {
      const nova = embaralhar(pergunta);
      expect(nova.answers[nova.correctAnswer]).toBe("B");
      expect([...nova.answers].sort()).toEqual(["A", "B", "C", "D"]);
      lugares.add(nova.correctAnswer);
    }
    expect(lugares.size).toBe(4);
    expect(pergunta.answers).toEqual(["A", "B", "C", "D"]);
  });
});
