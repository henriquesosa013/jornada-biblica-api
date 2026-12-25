import request from "supertest";
import mongoose from "mongoose";
import app from "../../index.js";
import User from "../../models/user.js";
import Facs from "../../models/facs.js";
import Questions from "../../models/questions.js";
import Responses from "../../models/responses.js";
import Social from "../../models/socialNetwork.js";
import Notifications from "../../models/notifications.js";
import Photos from "../../models/photos.js";
import { ordemPara } from "../../src/alternativas.js";

const DOMINIO = "@correcoes.teste.com";
const senha = "senha123";
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(50)]);

const ana = { email: "ana" + DOMINIO };
const beto = { email: "beto" + DOMINIO };
const admin = { email: "admin" + DOMINIO };
let perguntas;

const com = (req, pessoa) => req.set("Authorization", `Bearer ${pessoa.token}`);

async function limpar() {
  const ids = await User.find({ email: new RegExp(DOMINIO + "$", "i") }).distinct("_id");
  await Facs.deleteMany({ userid: { $in: ids } });
  await Responses.deleteMany({ userid: { $in: ids } });
  await Social.deleteMany({ userid: { $in: ids } });
  await Photos.deleteMany({ userid: { $in: ids } });
  await Notifications.deleteMany({ $or: [{ userid: { $in: ids } }, { para: { $in: ids } }] });
  await User.deleteMany({ _id: { $in: ids } });
  await Questions.deleteMany({ book: "Teste correcoes" });
}

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URL);
  await Promise.all([Responses.init(), Social.init()]);
  await limpar();
  for (const pessoa of [ana, beto, admin]) {
    await request(app).post("/register").send({ name: "Teste", email: pessoa.email, password: senha });
    if (pessoa === admin) await User.updateOne({ email: admin.email }, { isadm: true });
    const login = await request(app).post("/login").send({ email: pessoa.email, password: senha });
    pessoa.token = login.body.token;
    pessoa.id = (await User.findOne({ email: pessoa.email })).id;
  }
  perguntas = await Questions.insertMany(
    [0, 1, 2, 3].map((n) => ({
      question: `Pergunta ${n}`,
      answers: ["A", "B", "C", "D"],
      correctAnswer: n,
      level: 1,
      book: "Teste correcoes",
      chapter: 1,
      verseStart: 1,
    })),
  );
});

afterAll(async () => {
  await limpar();
  await mongoose.connection.close();
});

describe("cadastro", () => {
  test("não devolve a senha", async () => {
    const email = "novo" + DOMINIO;
    const r = await request(app).post("/register").send({ name: "Novo", email, password: senha });
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ name: "Novo", email });
  });

  test("o mesmo e-mail em maiúsculas não cria outra conta", async () => {
    const r = await request(app)
      .post("/register")
      .send({ name: "Ana", email: ana.email.toUpperCase(), password: senha });
    expect(r.status).toBe(400);
    expect(r.body.erro).toBe("usuario ja existe");
  });

  test("entra digitando o e-mail em maiúsculas", async () => {
    const r = await request(app).post("/login").send({ email: ana.email.toUpperCase(), password: senha });
    expect(r.status).toBe(200);
  });

  test("conta antiga, guardada com maiúsculas, continua entrando e não é duplicada", async () => {
    const { password } = await User.findById(ana.id);
    await User.create({ name: "Antiga", email: "Antiga" + DOMINIO, password });
    const login = await request(app).post("/login").send({ email: "Antiga" + DOMINIO, password: senha });
    expect(login.status).toBe(200);
    const cadastro = await request(app)
      .post("/register")
      .send({ name: "Antiga", email: "antiga" + DOMINIO, password: senha });
    expect(cadastro.status).toBe(400);
  });
});

describe("dúvidas", () => {
  let duvida;
  beforeAll(async () => {
    duvida = await Facs.create({ userid: ana.id, title: "original", description: "d" });
  });

  test("outra pessoa não edita", async () => {
    const r = await com(request(app).put(`/fac?id=${duvida.id}`), beto).send({ title: "x", description: "x" });
    expect(r.status).toBe(403);
    expect((await Facs.findById(duvida.id)).title).toBe("original");
  });

  test("a dona edita", async () => {
    const r = await com(request(app).put(`/fac?id=${duvida.id}`), ana).send({ title: "novo", description: "d" });
    expect(r.status).toBe(200);
    expect((await Facs.findById(duvida.id)).title).toBe("novo");
  });

  test("só administrador lê as dúvidas de todos", async () => {
    expect((await com(request(app).get("/fac/submites"), ana)).status).toBe(403);
    const r = await com(request(app).get("/fac/submites"), admin);
    expect(r.status).toBe(200);
    expect(r.body.some((f) => f._id === duvida.id)).toBe(true);
  });
});

describe("envio de imagem", () => {
  test("guarda uma imagem e devolve o nome dela", async () => {
    const r = await com(request(app).post("/upload-feed"), ana).attach("file", JPG, "foto.jpg");
    expect(r.status).toBe(200);
    const foto = await request(app).get(`/feed/photo/${r.body.filename}`);
    expect(foto.status).toBe(200);
    expect(foto.type).toBe("image/jpeg");
    expect(foto.body.equals(JPG)).toBe(true);
  });

  test("recusa arquivo que só finge ser imagem", async () => {
    const r = await com(request(app).post("/upload-feed"), ana).attach("file", Buffer.from("<script>"), {
      filename: "foto.jpg",
      contentType: "image/jpeg",
    });
    expect(r.status).toBe(400);
  });

  test("recusa imagem acima de 5 MB", async () => {
    const grande = Buffer.concat([JPG, Buffer.alloc(5 * 1024 * 1024)]);
    const r = await com(request(app).post("/upload-feed"), ana).attach("file", grande, "foto.jpg");
    expect(r.status).toBe(400);
  });

  test("sem arquivo responde 400 e a API continua de pé", async () => {
    const r = await com(request(app).post("/upload-feed"), ana).field("outro", "x");
    expect(r.status).toBe(400);
    expect((await request(app).get("/health")).status).toBe(200);
  });
});

describe("quiz", () => {
  const responder = (pessoa, pergunta, answer) =>
    com(request(app).post("/questions/answer"), pessoa).send({ questionid: pergunta.id, answer });
  // as alternativas aparecem embaralhadas: onde a certa está para esta pessoa
  const certaDe = (pessoa, pergunta) =>
    ordemPara(pessoa.id, pergunta.id, pergunta.answers.length).indexOf(pergunta.correctAnswer);

  test("informa a alternativa certa depois da resposta", async () => {
    const certa = certaDe(ana, perguntas[2]);
    const r = await responder(ana, perguntas[2], (certa + 1) % 4);
    expect(r.body).toEqual({ iscorrect: false, correctAnswer: certa });
  });

  test("respostas simultâneas valem um ponto só", async () => {
    const rs = await Promise.all([1, 2, 3, 4, 5].map(() => responder(beto, perguntas[1], certaDe(beto, perguntas[1]))));
    expect(rs.filter((r) => r.status === 200)).toHaveLength(1);
    expect(rs.filter((r) => r.body.erro === "você já respondeu essa pergunta")).toHaveLength(4);
    expect((await User.findById(beto.id)).score).toBe(1);
  });

  test("não sorteia pergunta já respondida nem revela a resposta", async () => {
    // responde todas menos uma: só essa pode vir
    const outras = await Questions.find({ _id: { $ne: perguntas[0]._id } }).distinct("_id");
    await Responses.deleteMany({ userid: admin.id });
    await Responses.insertMany(outras.map((questionid) => ({ userid: admin.id, questionid, isCorrect: true })));
    const r = await com(request(app).get("/questions"), admin);
    expect(r.body.map((q) => q._id)).toEqual([perguntas[0].id]);
    expect(r.body[0]).not.toHaveProperty("correctAnswer");

    await responder(admin, perguntas[0], 0);
    expect((await com(request(app).get("/questions"), admin)).body).toEqual([]);
  });
});

describe("amigos", () => {
  const adicionar = (pessoa, friendid) => com(request(app).post("/socialnetwork"), pessoa).send({ friendid });

  test("não adiciona a si mesmo nem alguém que não existe", async () => {
    expect((await adicionar(ana, ana.id)).status).toBe(400);
    expect((await adicionar(ana, new mongoose.Types.ObjectId())).status).toBe(404);
  });

  test("não repete o mesmo amigo, nem em pedidos simultâneos", async () => {
    const rs = await Promise.all([1, 2, 3].map(() => adicionar(ana, beto.id)));
    expect(rs.map((r) => r.status).sort()).toEqual([201, 400, 400]);
    expect((await adicionar(ana, beto.id)).status).toBe(400);
  });

  test("remove pelo id, sem precisar de corpo, e só quem faz parte", async () => {
    const { id } = await Social.findOne({ userid: ana.id });
    expect((await com(request(app).delete(`/socialnetwork?id=${id}`), admin)).status).toBe(400);
    expect((await com(request(app).delete(`/socialnetwork?id=${id}`), ana)).status).toBe(200);
    expect(await Social.countDocuments({ userid: ana.id })).toBe(0);
  });
});
