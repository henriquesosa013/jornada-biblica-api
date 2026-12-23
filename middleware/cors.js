// Libera a API para o site aberto no navegador.
// CORS_ORIGINS: endereços permitidos, separados por vírgula (sem nada, só o site local).
const PADRAO = "http://localhost:5173";

const enderecosPermitidos = () =>
  (process.env.CORS_ORIGINS || PADRAO)
    .split(",")
    .map((endereco) => endereco.trim().replace(/\/+$/, ""))
    .filter(Boolean);

export default function cors(req, res, next) {
  res.vary("Origin");
  const origem = req.get("Origin");
  const permitida = Boolean(origem) && enderecosPermitidos().includes(origem);
  if (permitida) res.set("Access-Control-Allow-Origin", origem);

  // Antes de algumas chamadas, o navegador pergunta (OPTIONS) o que pode enviar.
  if (req.method === "OPTIONS" && req.get("Access-Control-Request-Method")) {
    if (permitida) {
      res.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE");
      res.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
      res.set("Access-Control-Max-Age", "600");
    }
    return res.status(204).end();
  }
  next();
}
