import request from "supertest";
import mongoose from "mongoose";
import app from "../../index.js";
import User from "../../models/user.js";
import bcrypt from "bcrypt";

//describe primeiro
describe("POST /feed", () => {
  let token;
  beforeAll(async () => {
    await mongoose.connect(process.env.MONGO_URL);
    //criando login
    const senhaHash = await bcrypt.hash("senha123", 10);
    await User.create({
      name: "teste",
      email: "testereport@gmail.com",
      password: senhaHash,
    });

    const resposta = await request(app).post("/login").send({
      name: "teste",
      email: "testereport@gmail.com",
      password: "senha123",
    });
    token = resposta.body.token;
  });

  test("deve retorna 200 com todos os numeros de usuarios", async () => {
    const teste = await request(app)
      .get("/report/number-user")
      .set("Authorization", `Bearer ${token}`);

    expect(teste.status).toBe(200);
  });
  afterAll(async () => {
    await User.deleteOne({ email: "testereport@gmail.com" });
  });
});