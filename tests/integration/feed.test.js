import fs from "fs";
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
      email: "testefed@gmail.com",
      password: senhaHash,
    });

    const resposta = await request(app).post("/login").send({
      name: "teste",
      email: "testefed@gmail.com",
      password: "senha123",
    });
    token = resposta.body.token;
  });

  test("deve ser criado o feed", async () => {
    const teste = await request(app)
      .post("/feed")
      .send({
        userid: "teste",
        description: "primeiro post teste",
        photo: "idphototest",
      })
      .set("Authorization", `Bearer ${token}`);

    expect(teste.status).toBe(201);
  });
  afterAll(async () => {
    await User.deleteOne({ email: "testefed@gmail.com" });
  });
});
