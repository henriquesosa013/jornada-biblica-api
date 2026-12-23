import request from "supertest";
import mongoose from "mongoose";
import app from "../../index.js";

const LOCAL = "http://localhost:5173";
const permitida = (res) => res.headers["access-control-allow-origin"];
const antes = process.env.CORS_ORIGINS;

beforeEach(() => {
  delete process.env.CORS_ORIGINS;
});

afterAll(async () => {
  if (antes === undefined) delete process.env.CORS_ORIGINS;
  else process.env.CORS_ORIGINS = antes;
  await mongoose.disconnect();
});

describe("CORS", () => {
  it("libera o site local quando nada foi configurado", async () => {
    const res = await request(app).get("/health").set("Origin", LOCAL);
    expect(permitida(res)).toBe(LOCAL);
    expect(res.headers.vary).toMatch(/Origin/);
  });

  it("não libera outro site", async () => {
    const res = await request(app).get("/health").set("Origin", "https://outro.exemplo.com");
    expect(permitida(res)).toBeUndefined();
  });

  it("usa a lista de CORS_ORIGINS, com espaços e barra no fim", async () => {
    process.env.CORS_ORIGINS = "https://a.exemplo.com/, https://b.exemplo.com";
    for (const site of ["https://a.exemplo.com", "https://b.exemplo.com"]) {
      const res = await request(app).get("/health").set("Origin", site);
      expect(permitida(res)).toBe(site);
    }
    const local = await request(app).get("/health").set("Origin", LOCAL);
    expect(permitida(local)).toBeUndefined();
  });

  it("responde à pergunta do navegador antes do envio com login", async () => {
    const perguntar = (site) =>
      request(app)
        .options("/questions/answer")
        .set("Origin", site)
        .set("Access-Control-Request-Method", "POST")
        .set("Access-Control-Request-Headers", "authorization,content-type");

    const sim = await perguntar(LOCAL);
    expect(sim.status).toBe(204);
    expect(permitida(sim)).toBe(LOCAL);
    expect(sim.headers["access-control-allow-methods"]).toMatch(/POST/);
    expect(sim.headers["access-control-allow-headers"]).toMatch(/Authorization/);

    const nao = await perguntar("https://outro.exemplo.com");
    expect(permitida(nao)).toBeUndefined();
    expect(nao.headers["access-control-allow-methods"]).toBeUndefined();
  });

  it("o erro também chega ao site", async () => {
    const res = await request(app)
      .post("/login")
      .set("Origin", LOCAL)
      .set("Content-Type", "application/json")
      .send("{quebrado");
    expect(res.status).toBe(400);
    expect(permitida(res)).toBe(LOCAL);
  });
});
