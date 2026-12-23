import mongoose from "mongoose";

const responseSchema = new mongoose.Schema({
    userid: { type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true},
    questionid: {type: mongoose.Schema.Types.ObjectId,ref: 'Question',required: true},
    isCorrect:{type: Boolean, required: true},
    answeredat: {type: Date, default: Date.now}
});

// Uma resposta por pessoa em cada pergunta: impede ponto duplicado em envios simultâneos
responseSchema.index({ userid: 1, questionid: 1 }, { unique: true });

const Responses = mongoose.model('Responses', responseSchema);
Responses.on('index', (erro) => {
    if (erro) console.log("Erro ao criar índice de respostas (há respostas repetidas no banco?)", erro.message)
});

export default Responses;