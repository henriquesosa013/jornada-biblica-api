import request from "supertest";
import mongoose from "mongoose";
import app from "../../index.js";
import User from "../../models/user.js";
import socialNetwork from "../../models/socialNetwork.js";
import bcrypt from "bcrypt";

describe("Rotas /socialnetwork", () => {
  let token, userId, friendId, socialId;

  beforeAll(async () => {
    await mongoose.connect(process.env.MONGO_URL);

    const senhaHash = await bcrypt.hash("senha123", 10);

    const usuario = await User.create({
      name: "testesocial",
      email: "testesocial@gmail.com",
      password: senhaHash,
    });
    userId = usuario._id;

    const amigo = await User.create({
      name: "amigosocial",
      email: "amigosocial@gmail.com",
      password: senhaHash,
    });
    friendId = amigo._id;

    const respostaUser = await request(app).post("/login").send({
      name: "testesocial",
      email: "testesocial@gmail.com",
      password: "senha123",
    });
    token = respostaUser.body.token;
  });

  afterAll(async () => {
    await User.deleteMany({
      email: { $in: ["testesocial@gmail.com", "amigosocial@gmail.com"] },
    });
    await socialNetwork.deleteMany({ userid: userId });
    await mongoose.connection.close();
  });

  test("POST /socialnetwork - deve criar relação social", async () => {
    const resposta = await request(app)
      .post("/socialnetwork")
      .send({ friendid: friendId })
      .set("Authorization", `Bearer ${token}`);

    expect(resposta.status).toBe(201);
    expect(resposta.body.friendid).toBe(String(friendId));

    socialId = resposta.body._id;
  });

  test("POST /socialnetwork - sem token deve falhar", async () => {
    const resposta = await request(app)
      .post("/socialnetwork")
      .send({ friendid: friendId });

    expect(resposta.status).not.toBe(201);
  });

  test("GET /socialnetwork - deve listar somente do usuário logado", async () => {
    const resposta = await request(app)
      .get("/socialnetwork")
      .set("Authorization", `Bearer ${token}`);

    expect(resposta.status).toBe(200);
    expect(Array.isArray(resposta.body)).toBe(true);
    expect(resposta.body.every((s) => s.userid === String(userId))).toBe(true);
  });

  test("DELETE /socialnetwork - id inexistente deve retornar 400", async () => {
    const idFalso = new mongoose.Types.ObjectId();
    const resposta = await request(app)
      .delete(`/socialnetwork?id=${idFalso}`)
      .send({ friendid: friendId })
      .set("Authorization", `Bearer ${token}`);

    expect(resposta.status).toBe(400);
  });

  test("DELETE /socialnetwork - deve deletar com sucesso", async () => {
    const resposta = await request(app)
      .delete(`/socialnetwork?id=${socialId}`)
      .send({ friendid: friendId })
      .set("Authorization", `Bearer ${token}`);

    expect(resposta.status).toBe(200);
    expect(resposta.body.menssage).toBe("Deletado com sucesso");
  });
});