import request from "supertest";
import mongoose from "mongoose";
import app from "../../index.js";
import battles from "../../models/battles.js";
import bcrypt from "bcrypt";
import User from "../../models/user.js";

describe("POST /battle", () => {
  let token;
  beforeAll(async () => {
    await mongoose.connect(process.env.MONGO_URL);
    //criando login
    const senhaHash = await bcrypt.hash("senha123", 10);
    await User.create({
      name: "teste",
      email: "testebattles@gmail.com",
      password: senhaHash,
    });

    const resposta = await request(app).post("/login").send({
      name: "teste",
      email: "testebattles@gmail.com",
      password: "senha123",
    });
    token = resposta.body.token;
  });
  //criando teste
  test("retorna o body com o battle criado", async () => {
    const teste = await request(app)
      .post("/battle")
      .send({
        battleId: "teste",
        score: 10,
        result: "vitoria",
      })
      .set("Authorization", `Bearer ${token}`);

    expect(teste.status).toBe(201);
  });
  afterAll(async () => {
    await User.deleteOne({ email: "testebattles@gmail.com" });
  });
});
