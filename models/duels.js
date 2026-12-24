import mongoose from "mongoose";

const respostaSchema = new mongoose.Schema({
    answer: {type: Number, default: null}, // null = o tempo acabou
    correct: {type: Boolean, required: true},
    ms: {type: Number, required: true}
}, { _id: false });

const jogadorSchema = new mongoose.Schema({
    userid: { type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true},
    answers: {type: [respostaSchema], default: []},
    startedAt: {type: Date, default: null} // quando a pergunta atual apareceu
}, { _id: false });

// Batalha entre dois amigos. As perguntas são copiadas: os dois respondem exatamente as mesmas.
const duelSchema = new mongoose.Schema({
    par: {type: String, required: true},
    players: {type: [jogadorSchema], required: true}, // [quem desafiou, quem foi desafiado]
    questions: [{
        _id: false,
        question: {type: String, required: true},
        answers: {type: [String], required: true},
        correctAnswer: {type: Number, required: true}
    }],
    status: {type: String, enum: ['aberta', 'encerrada'], default: 'aberta'},
    winner: {type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null},
    motivo: {type: String, enum: ['completa', 'prazo', null], default: null},
    expiresAt: {type: Date, required: true},
    endedAt: {type: Date, default: null},
    createdAt: {type: Date, default: Date.now}
}, { optimisticConcurrency: true }); // os dois podem responder ao mesmo tempo

duelSchema.index({ 'players.userid': 1, status: 1 });
// Uma batalha aberta por vez entre as mesmas duas pessoas
duelSchema.index({ par: 1 }, { unique: true, partialFilterExpression: { status: 'aberta' } });

export default mongoose.model('Duel', duelSchema);
