import { jest } from "@jest/globals";
import mongoose from "mongoose";
import { mongo } from "../../src/db.js";

afterEach(() => jest.restoreAllMocks());

const silencio = () => jest.spyOn(console, "log").mockImplementation(() => {});

describe("conexão com o banco", () => {
  test("continua tentando até o banco voltar", async () => {
    silencio();
    const conectar = jest
      .spyOn(mongoose, "connect")
      .mockRejectedValueOnce(new Error("fora do ar"))
      .mockRejectedValueOnce(new Error("fora do ar"))
      .mockResolvedValue(mongoose);
    await mongo(1);
    expect(conectar).toHaveBeenCalledTimes(3);
  });

  test("se conectar de primeira, não tenta outra vez", async () => {
    silencio();
    const conectar = jest.spyOn(mongoose, "connect").mockResolvedValue(mongoose);
    await mongo(1);
    expect(conectar).toHaveBeenCalledTimes(1);
  });
});
