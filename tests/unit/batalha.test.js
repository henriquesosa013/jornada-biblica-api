import { PRAZO_MS, TEMPO_MS, atualizar, responder, vencedor } from "../../src/batalha.js";

const INICIO = 1_000_000;
const jogador = (userid, respostas = []) => ({
  userid,
  startedAt: null,
  answers: respostas.map(([correct, ms]) => ({ answer: 0, correct, ms })),
});
const nova = (a, b) => ({
  status: "aberta",
  winner: null,
  motivo: null,
  expiresAt: INICIO + PRAZO_MS,
  questions: Array.from({ length: 2 }, () => ({ correctAnswer: 1 })),
  players: [a, b],
});

describe("regras da batalha", () => {
  test("ganha quem acertou mais, mesmo mais devagar", () => {
    const a = jogador("a", [[true, 90000], [true, 90000]]);
    const b = jogador("b", [[true, 1000], [false, 1000]]);
    expect(vencedor([a, b])).toBe(a);
    expect(vencedor([b, a])).toBe(a);
  });

  test("com os mesmos acertos ganha quem somou menos tempo; tudo igual é empate", () => {
    const a = jogador("a", [[true, 5000], [false, 5000]]);
    const b = jogador("b", [[false, 3000], [true, 4000]]);
    expect(vencedor([a, b])).toBe(b);
    expect(vencedor([a, jogador("c", [[true, 9000], [false, 1000]])])).toBeNull();
  });

  test("depois de 2 minutos a resposta certa não vale", () => {
    const a = { ...jogador("a"), startedAt: INICIO };
    const r = responder(nova(a, jogador("b")), a, 1, INICIO + TEMPO_MS + 10000);
    expect(r).toEqual({ iscorrect: false, correctAnswer: 1, esgotou: true });
    expect(a.answers).toEqual([{ answer: null, correct: false, ms: TEMPO_MS }]);
  });

  test("quem abandona a pergunta perde a pergunta, e a batalha segue", () => {
    const a = { ...jogador("a"), startedAt: INICIO };
    const batalha = nova(a, jogador("b"));
    expect(atualizar(batalha, INICIO + TEMPO_MS)).toBe(false);
    expect(atualizar(batalha, INICIO + TEMPO_MS + 10000)).toBe(true);
    expect(a.answers).toHaveLength(1);
    expect(a.startedAt).toBeNull();
    expect(batalha.status).toBe("aberta");
  });

  test("no fim do prazo, quem terminou ganha; se ninguém terminou, não há resultado", () => {
    const um = nova(jogador("a"), jogador("b", [[false, 1], [false, 1]]));
    atualizar(um, INICIO + PRAZO_MS);
    expect(um).toMatchObject({ status: "encerrada", winner: "b", motivo: "prazo" });

    const nenhum = nova(jogador("a"), jogador("b", [[true, 1]]));
    atualizar(nenhum, INICIO + PRAZO_MS);
    expect(nenhum).toMatchObject({ status: "encerrada", winner: null, motivo: "prazo" });
  });
});
