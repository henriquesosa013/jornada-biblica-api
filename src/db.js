import mongoose from "mongoose";
import 'dotenv/config'

const ESPERA_MS = 10000

// Se o banco estiver fora do ar quando a API liga, tenta de novo até conseguir.
// Depois de conectar, o próprio mongoose reconecta sozinho quando a conexão cai.
export async function mongo(esperaMs = ESPERA_MS){
    for (;;) {
        try{
            await mongoose.connect(process.env.MONGO_URL)
            console.log("conectado ao banco de dados")
            return
        } catch(erro){
            console.log(`Erro ao conectar ao banco de dados; nova tentativa em ${esperaMs / 1000} s:`, erro.message)
            await new Promise((resolve) => setTimeout(resolve, esperaMs).unref())
        }
    }
}
