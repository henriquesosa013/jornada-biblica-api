import mongoose from "mongoose";

// userid enviou o pedido; friendid recebeu. Só vira amizade quando quem recebeu aceita.
const SocialSchema = new mongoose.Schema({
    userid: { type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true},
    friendid: {type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true},
    status: {type: String, enum: ['pendente', 'aceito'], default: 'pendente'},
    par: {type: String},
    createdAt: {type: Date, default: Date.now}
});

// O mesmo amigo só pode ser adicionado uma vez
SocialSchema.index({ userid: 1, friendid: 1 }, { unique: true });
// E duas pessoas têm uma relação só, não importa quem pediu (registros antigos não têm "par")
SocialSchema.index({ par: 1 }, { unique: true, partialFilterExpression: { par: { $type: 'string' } } });

// O mesmo texto para as duas ordens: Ana e Beto = Beto e Ana
export const parDe = (a, b) => [String(a), String(b)].sort().join('-')

const Social = mongoose.model('Social', SocialSchema);
Social.on('index', (erro) => {
    if (erro) console.log("Erro ao criar índice de amigos (há amigos repetidos no banco?)", erro.message)
});

export async function saoAmigos(a, b) {
    return Boolean(await Social.exists({
        status: 'aceito',
        $or: [{ userid: a, friendid: b }, { userid: b, friendid: a }]
    }))
}

export default Social;
