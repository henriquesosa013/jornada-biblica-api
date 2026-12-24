import mongoose from "mongoose";

// para = null: aviso geral, para todos. Com pessoa: só ela vê.
const notificationsSchema = new mongoose.Schema({
    userid: { type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true,},
    para: { type: mongoose.Schema.Types.ObjectId,ref: 'User',default: null, index: true},
    tipo: {type: String, enum: ['geral', 'amizade', 'batalha', 'duvida', 'feed'], default: 'geral'},
    title: {type: String, required: true, trim: true, maxlength: 120},
    description: {type: String, required: true, trim: true, maxlength: 2000},
    createdAt: {type: Date,default: Date.now}
});

const Notifications = mongoose.model('Notifications', notificationsSchema);

// Aviso automático para uma pessoa. Se falhar, a ação que o causou continua valendo.
export async function avisar({ de, para, tipo, title, description }) {
    try {
        await Notifications.create({ userid: de, para, tipo, title: title.slice(0, 120), description })
    } catch (erro) {
        console.log("erro ao criar aviso", erro.message)
    }
}

export default Notifications;
