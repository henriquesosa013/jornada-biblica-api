import mongoose from "mongoose";

const SocialSchema = new mongoose.Schema({
    userid: { type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true},
    friendid: {type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true},
    createdAt: {type: Date, default: Date.now}
});

// O mesmo amigo só pode ser adicionado uma vez
SocialSchema.index({ userid: 1, friendid: 1 }, { unique: true });

const Social = mongoose.model('Social', SocialSchema);
Social.on('index', (erro) => {
    if (erro) console.log("Erro ao criar índice de amigos (há amigos repetidos no banco?)", erro.message)
});

export default Social;