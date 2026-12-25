import request from "supertest";
import mongoose from "mongoose";
import app from "../../index.js";
import User from "../../models/user.js";
import questions from "../../models/questions.js";
import responses from "../../models/responses.js";
import bcrypt from "bcrypt";
import { ordemPara } from "../../src/alternativas.js";

describe("POST /questions", () => {
  let token;
  let userId;
  let question;

  beforeAll(async () => {
    await mongoose.connect(process.env.MONGO_URL);

    //criando login
    const senhaHash = await bcrypt.hash("senha123", 10);
    const user = await User.create({
      name: "teste",
      email: "testequestions@gmail.com",
      password: senhaHash,
    });
    userId = user._id;

    const resposta = await request(app).post("/login").send({
      name: "teste",
      email: "testequestions@gmail.com",
      password: "senha123",
    });
    token = resposta.body.token;

    // cria uma pergunta própria pro teste, seguindo o schema real (answers, correctAnswer como índice)
    question = await questions.create({
      question: "Pergunta de teste automatizado",
      answers: ["Resposta A", "Resposta B", "Resposta C", "Resposta D"],
      correctAnswer: 0,
      level: 1,
      book: "Teste",
      chapter: 1,
      verseStart: 1,
    });
  });

  //criando teste
  test("retorna 401 sem token", async () => {
    const teste = await request(app).get("/questions");
    expect(teste.status).toBe(401);
  });

  test("responde uma pergunta corretamente", async () => {
    const teste = await request(app)
      .post("/questions/answer")
      .set("Authorization", `Bearer ${token}`)
      .send({
        questionid: question._id,
        answer: ordemPara(userId, question._id, 4).indexOf(question.correctAnswer),
      });

    expect(teste.status).toBe(200);
    expect(teste.body.iscorrect).toBe(true);

    const userAtualizado = await User.findById(userId);
    expect(userAtualizado.score).toBe(1);
  });

  test("retorna 400 para questionid inexistente", async () => {
    const idFalso = new mongoose.Types.ObjectId();
    const teste = await request(app)
      .post("/questions/answer")
      .set("Authorization", `Bearer ${token}`)
      .send({ questionid: idFalso, answer: "qualquer coisa" });

    expect(teste.status).toBe(400);
    expect(teste.body.erro).toBe("questão nao encontrada");
  });

  test("retorna o ranking ", async () => {
    const teste = await request(app)
      .get("/ranking")
      .set("Authorization", `Bearer ${token}`);

    expect(teste.status).toBe(200);

  });

  afterAll(async () => {
    await responses.deleteMany({ userid: userId });
    await questions.deleteOne({ _id: question._id });
    await User.deleteOne({ email: "testequestions@gmail.com" });
    await mongoose.connection.close();
  });
});