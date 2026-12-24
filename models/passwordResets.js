import mongoose from "mongoose";

// Um registro por pessoa. O código nunca é guardado, só o resumo dele.
const resetSchema = new mongoose.Schema({
    userid: { type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true, unique: true},
    codigo: {type: String, default: null},
    validoAte: {type: Date, default: null},
    tentativas: {type: Number, default: 0},
    enviadoEm: {type: Date, default: null},
    enviosNoDia: {type: Number, default: 0},
    // O registro some sozinho 1 dia depois do primeiro envio, e a contagem do dia recomeça
    createdAt: {type: Date, default: Date.now, expires: 24 * 60 * 60}
});

export default mongoose.model('PasswordReset', resetSchema);
