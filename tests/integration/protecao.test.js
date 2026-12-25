import request from "supertest";
import mongoose from "mongoose";
import app from "../../index.js";
import Bible from "../../models/bible.js";
import Blocks from "../../models/blocks.js";
import Duels from "../../models/duels.js";
import Facs from "../../models/facs.js";
import Feed from "../../models/feed.js";
import Limits from "../../models/limits.js";
import Notifications from "../../models/notifications.js";
import Photos from "../../models/photos.js";
import Questions from "../../models/questions.js";
import Reports from "../../models/reports.js";
import Responses from "../../models/responses.js";
import Social from "../../models/socialNetwork.js";
import User from "../../models/user.js";
import { contar } from "../../src/limites.js";

const DOMINIO = "@protecao.teste.com";
const LIVRO = "Teste protecao";
const senha = "senha123";
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(50)]);

const entrar = (email, password = senha, ip = "10.0.0.1") =>
  request(app).post("/login").set("X-Forwarded-For", ip).send({ email, password });
const chamar = (metodo, rota, pessoa, corpo) => {
  const r = request(app)[metodo](rota).set("Authorization", `Bearer ${pessoa.token}`);
  return corpo === undefined ? r : r.send(corpo);
};
const enviarFoto = (pessoa) => chamar("post", "/upload-feed", pessoa).attach("file", JPG, "foto.jpg");

async function criar(nome) {
  const email = nome + DOMINIO;
  await request(app).post("/register").send({ name: nome, email, password: senha });
  const { body } = await entrar(email);
  return { email, token: body.token, id: (await User.findOne({ email })).id };
}

async function limpar() {
  const ids = await User.find({ email: new RegExp(DOMINIO + "$") }).distinct("_id");
  const deles = { userid: { $in: ids } };
  await Promise.all([Facs, Feed, Photos, Blocks, Reports, Responses, Social].map((M) => M.deleteMany(deles)));
  await Notifications.deleteMany({ $or: [deles, { para: { $in: ids } }] });
  await Duels.deleteMany({ "players.userid": { $in: ids } });
  await Questions.deleteMany({ book: LIVRO });
  await Limits.deleteMany({ chave: new RegExp("^(teste|senha):|" + ids.map((id) => `:${id}$`).join("|")) });
  await User.deleteMany({ _id: { $in: ids } });
}

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URL);
  await Limits.init();
  await limpar();
});
afterAll(async () => {
  await limpar();
  await mongoose.connection.close();
});

describe("tentativas de senha", () => {
  test("depois de 5 erros nem a senha certa entra, mas outro aparelho entra", async () => {
    const { email } = await criar("ana");
    for (let i = 0; i < 5; i++) expect((await entrar(email, "errada")).status).toBe(400);
    const r = await entrar(email);
    expect(r.status).toBe(429);
    expect(r.body.erro).toBe("muitas tentativas");
    expect(r.body.faltamMin).toBeGreaterThan(0);
    expect(r.body.faltamMin).toBeLessThanOrEqual(15);
    // maiúsculas não abrem outra contagem
    expect((await entrar(email.toUpperCase())).status).toBe(429);
    expect((await entrar(email, senha, "10.0.0.2")).status).toBe(200);
  });

  test("tentativas simultâneas também contam, e a conta tem um limite para todos os aparelhos", async () => {
    const { email } = await criar("beto");
    const juntas = await Promise.all(Array.from({ length: 20 }, () => entrar(email, "errada")));
    expect(juntas.filter((r) => r.status === 400)).toHaveLength(5);
    const outros = [];
    for (let i = 0; i < 40; i++) outros.push((await entrar(email, "errada", `10.0.1.${i}`)).status);
    expect(outros.filter((s) => s === 400)).toHaveLength(25);
  });

  test("acertar a senha zera a contagem, e o período vencido recomeça", async () => {
    const { email } = await criar("caio");
    for (let i = 0; i < 4; i++) await entrar(email, "errada");
    expect((await entrar(email)).status).toBe(200);
    for (let i = 0; i < 4; i++) expect((await entrar(email, "errada")).status).toBe(400);

    const regra = { maximo: 1, periodoMs: 60000 };
    expect((await contar("teste:a", regra)).pode).toBe(true);
    expect((await contar("teste:a", regra)).pode).toBe(false);
    await Limits.updateOne({ chave: "teste:a" }, { $set: { expiraEm: new Date(Date.now() - 1) } });
    expect((await contar("teste:a", regra)).pode).toBe(true);
  });
});

test("o nome tem até 60 letras e perde os espaços das pontas", async () => {
  const cadastrar = (name, email) =>
    request(app).post("/register").send({ name, email: email + DOMINIO, password: senha });
  expect((await cadastrar("a".repeat(61), "longo")).status).toBe(400);
  expect((await cadastrar(` ${"a".repeat(60)} `, "justo")).body.name).toBe("a".repeat(60));
});

test("no máximo 10 publicações e 5 fotos por dia, também em pedidos simultâneos", async () => {
  const pessoa = await criar("duda");
  expect((await chamar("post", "/feed", pessoa, { description: "" })).status).toBe(400);
  const posts = await Promise.all(
    Array.from({ length: 14 }, (_, i) => chamar("post", "/feed", pessoa, { description: `Post ${i}` })),
  );
  expect(posts.filter((r) => r.status === 201)).toHaveLength(10);
  expect(posts.filter((r) => r.status === 429)).toHaveLength(4);
  const fotos = [];
  for (let i = 0; i < 6; i++) fotos.push((await enviarFoto(pessoa)).status);
  expect(fotos).toEqual([200, 200, 200, 200, 200, 429]);
});

test("uma foto enviada e nunca publicada é apagada depois de 1 hora; a publicada fica", async () => {
  const pessoa = await criar("eva");
  const solta = (await enviarFoto(pessoa)).body.filename;
  const usada = (await enviarFoto(pessoa)).body.filename;
  await chamar("post", "/feed", pessoa, { description: "Com foto", photo: usada });
  await Photos.updateMany({ userid: pessoa.id }, { $set: { createdAt: new Date(Date.now() - 2 * 3600 * 1000) } });
  const nova = (await enviarFoto(pessoa)).body.filename;
  const ficaram = await Photos.find({ userid: pessoa.id }).distinct("filename");
  expect(ficaram.sort()).toEqual([usada, nova].sort());
  expect(ficaram).not.toContain(solta);
});

test("o quiz mostra e corrige na mesma ordem embaralhada", async () => {
  const pessoa = await criar("fabio");
  const [pergunta] = await Questions.insertMany([
    { question: "?", answers: ["A", "B", "C", "D"], correctAnswer: 2, level: 1, book: LIVRO, chapter: 1, verseStart: 1 },
  ]);
  const outras = await Questions.find({ _id: { $ne: pergunta._id } }).distinct("_id");
  await Responses.insertMany(outras.map((questionid) => ({ userid: pessoa.id, questionid, isCorrect: true })));
  const [mostrada] = (await chamar("get", "/questions", pessoa)).body;
  const answer = mostrada.answers.indexOf("C");
  const r = await chamar("post", "/questions/answer", pessoa, { questionid: mostrada._id, answer });
  expect(r.body).toEqual({ iscorrect: true, correctAnswer: answer });
});

test("o versículo sai da lista escolhida", async () => {
  await Bible.insertMany([
    { book: "Josué", chapter: 1, versiculo: 1, texto: "depois da morte de" },
    { book: "Salmos", chapter: 23, versiculo: 1, texto: "O Senhor é o meu pastor; de nada terei falta." },
  ]);
  try {
    const { status, body } = await request(app).get("/bible/verseday");
    expect(status).toBe(200);
    expect(body.texto).toBeTruthy();
    expect((await request(app).get("/bible/books")).body.slice(0, 2)).toEqual(["Josué", "Salmos"]);
  } finally {
    await Bible.deleteMany({});
  }
});

describe("apagar a conta", () => {
  test("pede a senha e apaga tudo o que é da pessoa, sem tocar no que é dos outros", async () => {
    const gil = await criar("gil");
    const hugo = await criar("hugo");
    await chamar("post", "/socialnetwork", gil, { friendid: hugo.id });
    await chamar("post", "/socialnetwork", hugo, { friendid: gil.id });
    const foto = (await enviarFoto(gil)).body.filename;
    const post = (await chamar("post", "/feed", gil, { description: "Do Gil", photo: foto })).body._id;
    await chamar("post", "/feed", hugo, { description: "Do Hugo" });
    await chamar("post", `/feed/report?id=${post}`, hugo, { motivo: "outro" });
    await chamar("post", "/fac", gil, { title: "Dúvida", description: "Texto" });
    const jogadores = [{ userid: gil.id }, { userid: hugo.id }];
    const batalha = { players: jogadores, questions: [], expiresAt: new Date(Date.now() + 1e6) };
    const aberta = await Duels.create({ ...batalha, par: "teste-aberta" });
    const fechada = await Duels.create({
      ...batalha, par: "teste-fechada", status: "encerrada", motivo: "completa", winner: hugo.id, endedAt: new Date(),
    });

    expect((await request(app).delete("/users/me")).status).toBe(401);
    expect((await chamar("delete", "/users/me", gil)).status).toBe(400);
    expect((await chamar("delete", "/users/me", gil, { password: "errada" })).body.erro).toBe("senha incorreta");
    expect(await User.exists({ _id: gil.id })).toBeTruthy();
    expect((await chamar("delete", "/users/me", gil, { password: senha })).status).toBe(200);

    const doGil = { userid: gil.id };
    for (const M of [Feed, Photos, Facs, Social, Reports]) expect(await M.countDocuments(doGil)).toBe(0);
    expect(await User.exists({ _id: gil.id })).toBeNull();
    expect(await Social.countDocuments({ friendid: gil.id })).toBe(0);
    expect(await Reports.countDocuments({ autor: gil.id })).toBe(0);
    expect(await Notifications.countDocuments({ $or: [doGil, { para: gil.id }] })).toBe(0);
    expect(await Duels.exists({ _id: aberta._id })).toBeNull();
    expect(await Duels.exists({ _id: fechada._id })).toBeTruthy();
    expect((await request(app).get(`/feed/photo/${foto}`)).status).toBe(404);

    expect((await chamar("get", "/users/me", gil)).status).toBe(401);
    expect((await entrar(gil.email)).status).toBe(404);
    expect(await Feed.countDocuments({ userid: hugo.id })).toBe(1);
    const { placar, batalhas } = (await chamar("get", "/battles", hugo)).body;
    expect(placar.vitorias).toBe(1);
    expect(batalhas[0].adversario).toBeNull();
    // o e-mail fica livre para um cadastro novo
    expect((await request(app).post("/register").send({ name: "Gil", email: gil.email, password: senha })).status).toBe(201);
  });

  test("senhas erradas também têm limite aqui", async () => {
    const iris = await criar("iris");
    const respostas = [];
    for (let i = 0; i < 6; i++) respostas.push((await chamar("delete", "/users/me", iris, { password: "x" })).status);
    expect(respostas).toEqual([400, 400, 400, 400, 400, 429]);
  });
});
