import mongoose from "mongoose";

export const MOTIVOS = ['ofensa', 'improprio', 'perigo', 'propaganda', 'outro']
// Com tantas pessoas denunciando, a publicação some do feed até o administrador olhar
export const DENUNCIAS_PARA_ESCONDER = 3

// Guarda uma cópia do texto: se a pessoa apagar a publicação, o administrador ainda vê o que era.
const reportSchema = new mongoose.Schema({
    userid: { type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true},
    post: { type: mongoose.Schema.Types.ObjectId,ref: 'Feed',required: true, index: true},
    autor: { type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true},
    texto: {type: String, required: true},
    motivo: {type: String, enum: MOTIVOS, required: true},
    status: {type: String, enum: ['pendente', 'mantida', 'removida'], default: 'pendente', index: true},
    createdAt: {type: Date, default: Date.now}
});
// Cada pessoa denuncia a mesma publicação uma vez só
reportSchema.index({ userid: 1, post: 1 }, { unique: true });

export default mongoose.model('Report', reportSchema);
