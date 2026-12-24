import request from "supertest";
import mongoose from "mongoose";
import app from "../../index.js";
import User from "../../models/user.js";
import Facs from "../../models/facs.js";
import Feed from "../../models/feed.js";
import Photos from "../../models/photos.js";
import Duels from "../../models/duels.js";
import Questions from "../../models/questions.js";
import Social from "../../models/socialNetwork.js";
import Notifications from "../../models/notifications.js";

const DOMINIO = "@comunidade.teste.com";
const senha = "senha123";
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(50)]);

const pessoas = {
  ana: { name: "Ána Zezé", email: "ana" + DOMINIO },
  beto: { name: "Beto Zezé", email: "beto" + DOMINIO },
  caio: { name: "Caio (Zezé)", email: "caio" + DOMINIO },
  admin: { name: "Admin", email: "admin" + DOMINIO },
};
const { ana, beto, caio, admin } = pessoas;

const chamar = (metodo, rota, pessoa, corpo) => {
  const r = request(app)[metodo](rota).set("Authorization", `Bearer ${pessoa.token}`);
  return corpo === undefined ? r : r.send(corpo);
};
const avisosDe = async (pessoa) => (await chamar("get", "/notifications", pessoa)).body;
const naoLidos = async (pessoa) => (await chamar("get", "/notifications/unread", pessoa)).body.total;

async function limpar() {
  const ids = await User.find({ email: new RegExp(DOMINIO + "$") }).distinct("_id");
  const deles = { userid: { $in: ids } };
  await Promise.all([Facs, Feed, Photos].map((M) => M.deleteMany(deles)));
  await Social.deleteMany({ $or: [deles, { friendid: { $in: ids } }] });
  await Notifications.deleteMany({ $or: [deles, { para: { $in: ids } }] });
  await Duels.deleteMany({ "players.userid": { $in: ids } });
  await User.deleteMany({ _id: { $in: ids } });
  await Questions.deleteMany({ book: "Teste comunidade" });
}

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URL);
  await Promise.all([Social.init(), Duels.init()]);
  await limpar();
  for (const pessoa of Object.values(pessoas)) {
    await request(app).post("/register").send({ name: pessoa.name, email: pessoa.email, password: senha });
    if (pessoa === admin) await User.updateOne({ email: admin.email }, { isadm: true });
    const login = await request(app).post("/login").send({ email: pessoa.email, password: senha });
    pessoa.token = login.body.token;
    pessoa.id = (await User.findOne({ email: pessoa.email })).id;
  }
  await Questions.insertMany(
    Array.from({ length: 5 }, (_, n) => ({
      question: `Pergunta ${n}`,
      answers: ["A", "B", "C", "D"],
      correctAnswer: n % 4,
      level: 1,
      book: "Teste comunidade",
      chapter: 1,
      verseStart: 1,
    })),
  );
});

afterAll(async () => {
  await limpar();
  await mongoose.connection.close();
});

describe("amigos", () => {
  test("busca pelo nome sem ligar para acento e sem mostrar e-mail", async () => {
    const r = await chamar("get", `/users/search?name=${encodeURIComponent("zeze")}`, ana);
    expect(r.body.map((p) => p.name)).toEqual(["Beto Zezé", "Caio (Zezé)"]);
    expect(JSON.stringify(r.body)).not.toContain("@");
  });

  test("busca trata símbolos como texto e recusa nome curto", async () => {
    const r = await chamar("get", `/users/search?name=${encodeURIComponent("(ze")}`, ana);
    expect(r.body.map((p) => p.name)).toEqual(["Caio (Zezé)"]);
    expect((await chamar("get", "/users/search?name=a", ana)).status).toBe(400);
    expect((await chamar("get", "/users/search?name[$ne]=ab", ana)).status).toBe(400);
  });

  test("só vira amigo quando a outra pessoa aceita", async () => {
    await chamar("post", "/socialnetwork", ana, { friendid: beto.id });
    let lista = (await chamar("get", "/friends", beto)).body;
    expect(lista.amigos).toEqual([]);
    expect(lista.recebidos[0].pessoa.name).toBe("Ána Zezé");
    const { _id } = lista.recebidos[0];

    expect((await chamar("put", `/socialnetwork?id=${_id}`, ana)).status).toBe(404);
    expect((await chamar("put", `/socialnetwork?id=${_id}`, caio)).status).toBe(404);
    expect((await chamar("put", `/socialnetwork?id=${_id}`, beto)).status).toBe(200);

    lista = (await chamar("get", "/friends", ana)).body;
    expect(lista.amigos.map((a) => a.pessoa.name)).toEqual(["Beto Zezé"]);
    expect((await avisosDe(ana))[0]).toMatchObject({ tipo: "amizade", novo: true });
    expect((await chamar("post", "/socialnetwork", beto, { friendid: ana.id })).status).toBe(400);
  });

  test("dois pedidos cruzados viram uma amizade", async () => {
    await chamar("post", "/socialnetwork", ana, { friendid: caio.id });
    expect((await chamar("post", "/socialnetwork", caio, { friendid: ana.id })).body.status).toBe("aceito");
    expect((await chamar("get", "/friends", caio)).body.amigos).toHaveLength(1);
  });

  test("quem recebeu pode recusar", async () => {
    const { body } = await chamar("post", "/socialnetwork", beto, { friendid: caio.id });
    expect((await chamar("delete", `/socialnetwork?id=${body._id}`, caio)).status).toBe(200);
    expect((await chamar("get", "/friends", beto)).body.enviados).toEqual([]);
  });
});

describe("dúvidas", () => {
  test("o administrador responde, a pessoa é avisada e não edita mais", async () => {
    await chamar("post", "/fac", ana, { title: "Como jogo?", description: "Não achei" });
    const [duvida] = (await chamar("get", "/fac/submites", admin)).body.filter((f) => f.userid === ana.id);
    expect(duvida.autor).toBe("Ána Zezé");

    const rota = `/fac/answer?id=${duvida._id}`;
    expect((await chamar("put", rota, ana, { answer: "x" })).status).toBe(403);
    expect((await chamar("put", rota, admin, { answer: "  " })).status).toBe(400);
    expect((await chamar("put", rota, admin, { answer: "Clique em Quiz" })).status).toBe(200);

    expect((await chamar("get", "/fac", ana)).body[0].answer).toBe("Clique em Quiz");
    expect((await avisosDe(ana))[0].tipo).toBe("duvida");
    const editar = await chamar("put", `/fac?id=${duvida._id}`, ana, { title: "x", description: "x" });
    expect(editar.status).toBe(400);
  });
});

describe("avisos", () => {
  test("só administrador avisa todos, e cada um marca como visto", async () => {
    const corpo = { title: "Manutenção", description: "Domingo" };
    expect((await chamar("post", "/notifications", ana, corpo)).status).toBe(403);
    expect((await chamar("post", "/notifications", admin, corpo)).status).toBe(201);
    expect((await chamar("post", "/notifications", admin, {})).status).toBe(400);
    expect(await naoLidos(admin)).toBe(0);

    const [aviso] = await avisosDe(ana);
    expect(aviso).toMatchObject({ title: "Manutenção", tipo: "geral", novo: true });
    expect(await naoLidos(ana)).toBeGreaterThan(0);
    await chamar("put", "/notifications/seen", ana, { ate: aviso.createdAt });
    expect(await naoLidos(ana)).toBe(0);
    expect(await naoLidos(beto)).toBeGreaterThan(0);
    expect((await chamar("put", "/notifications/seen", ana, { ate: "x" })).status).toBe(400);
  });

  test("aviso de uma pessoa não aparece para outra, nem pode ser apagado como geral", async () => {
    const meu = (await avisosDe(ana)).find((a) => a.tipo === "duvida");
    expect((await avisosDe(beto)).some((a) => a._id === meu._id)).toBe(false);
    expect((await chamar("delete", `/notifications?id=${meu._id}`, admin)).status).toBe(404);
    const geral = (await avisosDe(ana)).find((a) => a.tipo === "geral");
    expect((await chamar("delete", `/notifications?id=${geral._id}`, ana)).status).toBe(403);
    expect((await chamar("delete", `/notifications?id=${geral._id}`, admin)).status).toBe(200);
  });
});

describe("feed", () => {
  test("mostra autor e foto a todos, e só o dono ou o administrador apaga", async () => {
    const envio = await chamar("post", "/upload-feed", ana).attach("file", JPG, "foto.jpg");
    const photo = envio.body.filename;
    await chamar("post", "/feed", ana, { description: "Com foto", photo });
    await chamar("post", "/feed", beto, { description: "Sem foto" });
    expect((await chamar("post", "/feed", ana, { description: " " })).status).toBe(400);

    const [segunda, primeira] = (await chamar("get", "/feed", beto)).body;
    expect(segunda).toMatchObject({ description: "Sem foto", photo: null, meu: true });
    expect(primeira).toMatchObject({ description: "Com foto", photo, autor: "Ána Zezé", meu: false });
    const seguinte = (await chamar("get", `/feed?antes=${segunda._id}`, beto)).body;
    expect(seguinte[0]._id).toBe(primeira._id);

    expect((await chamar("delete", `/feed?id=${primeira._id}`, beto)).status).toBe(400);
    expect((await chamar("delete", `/feed?id=${primeira._id}`, admin)).status).toBe(200);
    expect((await request(app).get(`/feed/photo/${photo}`)).status).toBe(404);
  });
});

describe("batalhas", () => {
  const desafiar = (de, para) => chamar("post", "/battles", de, { friendid: para.id });
  const proxima = (id, pessoa) => chamar("post", `/battles/${id}/next`, pessoa);
  const enviar = (id, pessoa, posicao, answer) =>
    chamar("post", `/battles/${id}/answer`, pessoa, { posicao, answer });

  async function jogar(id, pessoa, certas) {
    const { questions } = await Duels.findById(id);
    let ultima;
    for (let i = 0; i < questions.length; i++) {
      await proxima(id, pessoa);
      const certa = questions[i].correctAnswer;
      ultima = await enviar(id, pessoa, i, i < certas ? certa : (certa + 1) % 4);
      expect(ultima.body).toMatchObject({ iscorrect: i < certas, correctAnswer: certa });
    }
    return ultima.body.batalha;
  }

  test("só entre amigos, e uma aberta por vez mesmo em desafios simultâneos", async () => {
    expect((await desafiar(beto, caio)).status).toBe(403);
    const rs = await Promise.all([desafiar(ana, beto), desafiar(beto, ana), desafiar(ana, beto)]);
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409, 409]);
  });

  test("uma partida inteira: perguntas iguais, resposta escondida e placar", async () => {
    const { batalhas } = (await chamar("get", "/battles", ana)).body;
    const id = batalhas[0]._id;
    expect((await proxima(id, caio)).status).toBe(404);

    const daAna = (await proxima(id, ana)).body;
    const doBeto = (await proxima(id, beto)).body;
    expect(daAna.atual.pergunta).toEqual(doBeto.atual.pergunta);
    expect(JSON.stringify(daAna)).not.toContain("correctAnswer");
    expect((await proxima(id, ana)).body.atual.restaMs).toBeLessThanOrEqual(120000);
    expect((await enviar(id, ana, 0, 9)).status).toBe(400);
    expect((await enviar(id, ana, 1, 0)).status).toBe(409);

    expect(await jogar(id, ana, 4)).toMatchObject({ situacao: "esperando", acertos: 4, adversarioAcertos: null });
    expect(await jogar(id, beto, 2)).toMatchObject({ resultado: "derrota", acertos: 2, adversarioAcertos: 4 });
    expect((await chamar("get", "/battles", ana)).body.placar).toEqual({ vitorias: 1, empates: 0, derrotas: 0 });
    expect((await chamar("get", "/battles", beto)).body.placar).toEqual({ vitorias: 0, empates: 0, derrotas: 1 });
    expect((await avisosDe(ana))[0]).toMatchObject({ tipo: "batalha", title: "Batalha encerrada" });
    expect((await User.findById(ana.id)).score).toBe(0);
  });

  test("os dois respondendo ao mesmo tempo não perdem resposta", async () => {
    const id = (await desafiar(ana, beto)).body._id;
    await Promise.all([proxima(id, ana), proxima(id, beto)]);
    const rs = await Promise.all([enviar(id, ana, 0, 0), enviar(id, beto, 0, 0), enviar(id, ana, 0, 1)]);
    expect(rs.map((r) => r.status).sort()).toEqual([200, 200, 409]);
    const { players } = await Duels.findById(id);
    expect(players.map((p) => p.answers.length)).toEqual([1, 1]);
    expect((await chamar("delete", `/battles/${id}`, beto)).status).toBe(409);
  });

  test("o tempo é contado pela API e o prazo encerra a batalha", async () => {
    const { _id: id } = await Duels.findOne({ "players.userid": ana.id, status: "aberta" });
    await proxima(id, ana);
    await Duels.updateOne({ _id: id }, { $set: { "players.0.startedAt": new Date(Date.now() - 200000) } });
    expect((await enviar(id, ana, 1, 0)).body).toMatchObject({ iscorrect: false, esgotou: true });

    await Duels.updateOne({ _id: id }, { expiresAt: new Date(0) });
    const { batalhas } = (await chamar("get", "/battles", ana)).body;
    expect(batalhas[0]).toMatchObject({ _id: String(id), resultado: "sem-resultado" });
    expect((await desafiar(ana, beto)).status).toBe(201);
  });

  test("quem foi desafiado pode recusar antes de começar", async () => {
    const aberta = (await chamar("get", "/battles", beto)).body.batalhas[0];
    expect(aberta).toMatchObject({ situacao: "jogar", podeRecusar: true, fuiDesafiado: true });
    expect((await chamar("delete", `/battles/${aberta._id}`, beto)).status).toBe(200);
    expect((await chamar("get", "/battles", beto)).body.batalhas.some((b) => b.situacao !== "encerrada")).toBe(false);
  });
});
