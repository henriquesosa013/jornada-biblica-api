import mongoose from "mongoose";

const feedSchema = new mongoose.Schema({
    userid: { type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true,},
    description: {type: String, required: true, trim: true, maxlength: 1000},
    photo: {type: String, default: null},
    oculta: {type: Boolean, default: false}, // muitas denúncias: espera o administrador
    createdAt: {type: Date,default: Date.now}
});

export default mongoose.model('Feed', feedSchema);
