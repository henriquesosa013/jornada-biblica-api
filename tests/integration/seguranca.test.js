import request from "supertest";
import mongoose from "mongoose";
import app from "../../index.js";
import Blocks from "../../models/blocks.js";
import Duels from "../../models/duels.js";
import Facs from "../../models/facs.js";
import Feed from "../../models/feed.js";
import Notifications from "../../models/notifications.js";
import PasswordResets from "../../models/passwordResets.js";
import Questions from "../../models/questions.js";
import Reports from "../../models/reports.js";
import Social from "../../models/socialNetwork.js";
import User from "../../models/user.js";

const DOMINIO = "@seguranca.teste.com";
const LIVRO = "Teste seguranca";
const senha = "senha123";
const nomes = ["ana", "beto", "caio", "duda", "admin"];
const p = Object.fromEntries(nomes.map((n) => [n, { name: `${n} segura`, email: n + DOMINIO }]));

const chamar = (metodo, rota, pessoa, corpo) => {
  const r = request(app)[metodo](rota).set("Authorization", `Bearer ${pessoa.token}`);
  return corpo === undefined ? r : r.send(corpo);
};
const entrar = (pessoa, password = senha) =>
  request(app).post("/login").send({ email: pessoa.email, password });
const publicar = async (pessoa, description) =>
  (await chamar("post", "/feed", pessoa, { description })).body._id;
const feedDe = async (pessoa) =>
  (await chamar("get", "/feed", pessoa)).body
    .filter((x) => x.autor?.endsWith("segura"))
    .map((x) => x.description);
const ate = async (condicao) => {
  for (let i = 0; i < 100 && !condicao(); i++) await new Promise((r) => setTimeout(r, 20));
};

const emails = [];
const fetchReal = globalThis.fetch;

async function limpar() {
  const ids = await User.find({ email: new RegExp(DOMINIO + "$") }).distinct("_id");
  const deles = { userid: { $in: ids } };
  await Promise.all([Facs, Feed, Blocks, Reports, Social, PasswordResets].map((M) => M.deleteMany(deles)));
  await Notifications.deleteMany({ $or: [deles, { para: { $in: ids } }] });
  await Duels.deleteMany({ "players.userid": { $in: ids } });
  await Questions.deleteMany({ book: LIVRO });
  await User.deleteMany({ _id: { $in: ids } });
}

beforeAll(async () => {
  await mongoose.connect(process.env.MONGO_URL);
  await Promise.all([Blocks.init(), Reports.init(), PasswordResets.init()]);
  await limpar();
  delete process.env.EMAIL_TESTE;
  process.env.BREVO_API_KEY = "chave-de-teste";
  process.env.EMAIL_REMETENTE = "site@exemplo.com";
  globalThis.fetch = async (url, { headers, body }) => {
    emails.push({ url, chave: headers["api-key"], ...JSON.parse(body) });
    return { ok: true };
  };
  for (const pessoa of Object.values(p)) {
    await request(app).post("/register").send({ ...pessoa, password: senha });
    if (pessoa === p.admin) await User.updateOne({ email: pessoa.email }, { isadm: true });
    pessoa.token = (await entrar(pessoa)).body.token;
    pessoa.id = (await User.findOne({ email: pessoa.email })).id;
  }
});

afterAll(async () => {
  globalThis.fetch = fetchReal;
  await limpar();
  await mongoose.connection.close();
});

describe("cadastro e entrada incompletos", () => {
  test("respondem 400 em vez de travar ou dar erro interno", async () => {
    expect((await request(app).post("/register").send({ email: "x" + DOMINIO })).status).toBe(400);
    expect((await request(app).post("/register")).status).toBe(500);
    expect((await request(app).post("/login").send({ email: p.ana.email })).status).toBe(400);
  });
});

describe("esqueci minha senha", () => {
  const pedir = (email) => request(app).post("/password/forgot").send({ email });
  const trocar = (codigo, password = "nova-senha", email = p.ana.email) =>
    request(app).post("/password/reset").send({ email, codigo, password });
  const liberarEspera = () =>
    PasswordResets.updateOne({ userid: p.ana.id }, { enviadoEm: new Date(Date.now() - 61000) });
  const codigoDe = (email) => email.subject.slice(0, 6);

  test("não revela se a conta existe", async () => {
    const existe = await pedir(p.ana.email.toUpperCase());
    const naoExiste = await pedir("ninguem" + DOMINIO);
    expect(naoExiste.status).toBe(200);
    expect(naoExiste.body).toEqual(existe.body);
    await ate(() => emails.length > 0);
    expect(emails).toHaveLength(1);
    expect(emails[0]).toMatchObject({ chave: "chave-de-teste", to: [{ email: p.ana.email }] });
    expect(JSON.stringify(existe.body)).not.toContain(codigoDe(emails[0]));
  });

  test("não guarda o código, e pedidos seguidos não mandam outro e-mail", async () => {
    const guardado = await PasswordResets.findOne({ userid: p.ana.id });
    expect(guardado.codigo).not.toContain(codigoDe(emails[0]));
    await Promise.all([pedir(p.ana.email), pedir(p.ana.email)]);
    await new Promise((r) => setTimeout(r, 150));
    expect(emails).toHaveLength(1);
  });

  test("depois de 5 erros, nem o código certo serve", async () => {
    const certo = codigoDe(emails[0]);
    const errado = certo === "000000" ? "111111" : "000000";
    const rs = await Promise.all(Array.from({ length: 5 }, () => trocar(errado)));
    expect(rs.every((r) => r.status === 400)).toBe(true);
    expect((await trocar(certo)).status).toBe(400);
  });

  test("código vencido não serve", async () => {
    await liberarEspera();
    await pedir(p.ana.email);
    await ate(() => emails.length === 2);
    await PasswordResets.updateOne({ userid: p.ana.id }, { validoAte: new Date(0) });
    expect((await trocar(codigoDe(emails[1]))).status).toBe(400);
  });

  test("troca a senha uma vez só e encerra os acessos antigos", async () => {
    await liberarEspera();
    await pedir(p.ana.email);
    await ate(() => emails.length === 3);
    const codigo = codigoDe(emails[2]);
    expect((await trocar(codigo, "  ")).status).toBe(400);
    expect((await trocar(codigo, "roubo", p.beto.email)).status).toBe(400);
    expect((await trocar({ $ne: null })).status).toBe(400);
    await new Promise((r) => setTimeout(r, 1100)); // o token só guarda segundos inteiros

    const rs = await Promise.all([trocar(codigo), trocar(codigo)]);
    expect(rs.map((r) => r.status).sort()).toEqual([200, 400]);
    expect((await chamar("get", "/users/me", p.ana)).status).toBe(401);
    expect((await entrar(p.ana)).status).toBe(400);
    const login = await entrar(p.ana, "nova-senha");
    expect(login.status).toBe(200);
    p.ana.token = login.body.token;
    expect((await chamar("get", "/users/me", p.ana)).status).toBe(200);
  });

  test("no máximo 5 e-mails por dia, e aviso se o envio não estiver configurado", async () => {
    for (let i = 0; i < 4; i++) {
      await liberarEspera();
      await pedir(p.ana.email);
      await new Promise((r) => setTimeout(r, 100));
    }
    expect(emails).toHaveLength(5);
    delete process.env.BREVO_API_KEY;
    expect((await pedir(p.ana.email)).status).toBe(503);
  });
});

describe("bloquear", () => {
  test("some dos dois lados, desfaz a amizade e a batalha, e dá para desbloquear", async () => {
    const { ana, beto } = p;
    await chamar("post", "/socialnetwork", ana, { friendid: beto.id });
    await chamar("post", "/socialnetwork", beto, { friendid: ana.id });
    await Duels.create({
      par: [ana.id, beto.id].sort().join("-"),
      players: [{ userid: ana.id }, { userid: beto.id }],
      questions: [],
      expiresAt: new Date(Date.now() + 1e6),
    });
    await publicar(ana, "da ana");
    await publicar(beto, "do beto");

    expect((await chamar("post", "/blocks", ana, { userid: ana.id })).status).toBe(400);
    expect((await chamar("post", "/blocks", ana, { userid: beto.id })).status).toBe(201);
    expect((await chamar("post", "/blocks", ana, { userid: beto.id })).status).toBe(201);

    expect(await feedDe(ana)).toEqual(["da ana"]);
    expect(await feedDe(beto)).toEqual(["do beto"]);
    expect(await feedDe(p.caio)).toEqual(["do beto", "da ana"]);
    for (const [quem, outro] of [[ana, beto], [beto, ana]]) {
      const busca = (await chamar("get", "/users/search?name=segura", quem)).body;
      expect(busca.some((x) => x._id === outro.id)).toBe(false);
      expect((await chamar("post", "/socialnetwork", quem, { friendid: outro.id })).status).toBe(404);
      expect((await chamar("get", "/friends", quem)).body.amigos).toEqual([]);
      expect((await chamar("get", "/battles", quem)).body.batalhas).toEqual([]);
    }
    expect((await chamar("get", "/blocks", ana)).body).toEqual([{ _id: beto.id, name: "beto segura" }]);
    expect((await chamar("get", "/blocks", beto)).body).toEqual([]);

    await chamar("delete", `/blocks?userid=${ana.id}`, beto); // quem foi bloqueado não se desbloqueia
    expect(await feedDe(beto)).toEqual(["do beto"]);
    await chamar("delete", `/blocks?userid=${beto.id}`, ana);
    expect(await feedDe(ana)).toEqual(["do beto", "da ana"]);
  });
});

describe("denunciar", () => {
  const denunciar = (pessoa, id, motivo = "ofensa") =>
    chamar("post", `/feed/report?id=${id}`, pessoa, { motivo });
  let id;

  test("some para quem denunciou, e para todos depois de 3 pessoas", async () => {
    await Feed.deleteMany({ userid: { $in: [p.ana.id, p.beto.id] } });
    id = await publicar(p.beto, "texto ruim");
    expect((await denunciar(p.beto, id)).status).toBe(400);
    expect((await denunciar(p.ana, id, "xyz")).status).toBe(400);
    expect((await denunciar(p.ana, id)).status).toBe(201);
    expect((await denunciar(p.ana, id)).status).toBe(201);
    expect(await feedDe(p.ana)).toEqual([]);
    expect(await feedDe(p.duda)).toEqual(["texto ruim"]);

    await denunciar(p.caio, id, "perigo");
    await denunciar(p.admin, id);
    expect(await feedDe(p.duda)).toEqual([]);
    expect((await chamar("get", "/feed", p.beto)).body[0]).toMatchObject({ emAnalise: true });
  });

  test("o administrador vê o grupo e pode manter", async () => {
    const [grupo] = (await chamar("get", "/admin/reports", p.admin)).body;
    expect(grupo).toMatchObject({
      post: id, texto: "texto ruim", total: 3, motivos: { ofensa: 2, perigo: 1 }, existe: true, escondida: true,
      autor: { name: "beto segura" },
    });
    expect((await chamar("get", "/notifications/unread", p.admin)).body).toMatchObject({ admin: true, pendencias: 1 });
    await chamar("put", `/admin/reports/keep?post=${id}`, p.admin);
    expect(await feedDe(p.duda)).toEqual(["texto ruim"]);
    expect((await chamar("get", "/admin/reports", p.admin)).body).toEqual([]);
  });

  test("apagar pelo administrador encerra a denúncia e avisa; apagar por quem publicou não esconde", async () => {
    await denunciar(p.duda, id);
    await chamar("delete", `/feed?id=${id}`, p.admin);
    expect((await chamar("get", "/admin/reports", p.admin)).body).toEqual([]);
    expect((await chamar("get", "/notifications", p.beto)).body[0].title).toBe("Sua publicação foi removida");

    const outra = await publicar(p.beto, "apagada depois");
    await denunciar(p.duda, outra);
    await chamar("delete", `/feed?id=${outra}`, p.beto);
    const [grupo] = (await chamar("get", "/admin/reports", p.admin)).body;
    expect(grupo).toMatchObject({ texto: "apagada depois", existe: false });
  });
});

describe("painel", () => {
  test("é só para administrador, e nenhuma rota dá essa permissão", async () => {
    const rotas = [
      ["get", "/admin/summary"], ["get", "/admin/reports"], ["put", "/admin/reports/keep"],
      ["get", "/admin/users"], ["put", "/admin/users/suspend"], ["get", "/admin/questions"],
      ["post", "/admin/questions"], ["put", "/admin/questions"], ["delete", "/admin/questions"],
    ];
    for (const [metodo, rota] of rotas) expect((await chamar(metodo, rota, p.ana, {})).status).toBe(403);

    const novo = { name: "x", email: "novo" + DOMINIO, password: senha, isadm: true };
    await request(app).post("/register").send(novo);
    await chamar("put", `/admin/users/suspend?id=${p.ana.id}`, p.admin, { suspensa: false, isadm: true });
    expect(await User.countDocuments({ email: new RegExp(DOMINIO + "$"), isadm: true })).toBe(1);
  });

  test("resumo", async () => {
    const r = (await chamar("get", "/admin/summary", p.admin)).body;
    expect(r.pessoas).toBeGreaterThanOrEqual(6);
    expect(r).toMatchObject({ denuncias: 1, suspensas: 0 });
  });

  test("página depois da última vale a última", async () => {
    const r = (await chamar("get", "/admin/users?busca=segura&pagina=99", p.admin)).body;
    expect(r.pagina).toBe(r.paginas);
    expect(r.itens.length).toBeGreaterThan(0);
  });

  test("procura pessoas e suspende: o acesso acaba na hora e o conteúdo some", async () => {
    const r = (await chamar("get", "/admin/users?busca=duda%40segur", p.admin)).body;
    expect(r).toMatchObject({ total: 1, pagina: 1, paginas: 1 });
    expect(r.itens[0].email).toBe(p.duda.email);
    expect(r.itens[0]).not.toHaveProperty("password");

    await publicar(p.duda, "da duda");
    const suspender = (id, suspensa) => chamar("put", `/admin/users/suspend?id=${id}`, p.admin, { suspensa });
    expect((await suspender(p.duda.id, "sim")).status).toBe(400);
    expect((await suspender(p.admin.id, true)).status).toBe(404);
    expect((await suspender(p.duda.id, true)).status).toBe(200);
    expect((await chamar("get", "/feed", p.duda)).status).toBe(401);
    expect((await entrar(p.duda)).status).toBe(403);
    expect((await entrar(p.duda, "errada")).status).toBe(400);
    expect(await feedDe(p.ana)).not.toContain("da duda");
    const ranking = (await chamar("get", "/ranking", p.ana)).body;
    expect(ranking.some((x) => x._id === p.duda.id)).toBe(false);
    expect((await chamar("get", "/admin/users?suspensas=sim", p.admin)).body.total).toBe(1);

    await suspender(p.duda.id, false);
    expect((await entrar(p.duda)).status).toBe(200);
  });

  test("cria, corrige, procura e apaga perguntas, recusando as malfeitas", async () => {
    const boa = {
      question: "Quem foi José?", answers: ["Filho de Jacó", "Rei"], correctAnswer: 0,
      level: 1, book: LIVRO, chapter: 37, verseStart: 3,
    };
    const ruins = [
      { question: " " }, { answers: ["só uma"] }, { answers: ["a", " A "] }, { answers: ["a", ""] },
      { correctAnswer: 2 }, { correctAnswer: "0" }, { level: 4 }, { chapter: 0 }, { book: "" },
    ];
    for (const ruim of ruins) {
      expect((await chamar("post", "/admin/questions", p.admin, { ...boa, ...ruim })).status).toBe(400);
    }
    const { _id } = (await chamar("post", "/admin/questions", p.admin, boa)).body;
    const editar = await chamar("put", `/admin/questions?id=${_id}`, p.admin, { ...boa, correctAnswer: 1 });
    expect(editar.body.correctAnswer).toBe(1);
    const busca = await chamar("get", `/admin/questions?busca=${encodeURIComponent("jose?")}`, p.admin);
    expect(busca.body.itens.map((x) => x._id)).toEqual([_id]);
    expect((await chamar("delete", `/admin/questions?id=${_id}`, p.admin)).status).toBe(200);
    expect((await chamar("delete", `/admin/questions?id=${_id}`, p.admin)).status).toBe(404);
  });
});
