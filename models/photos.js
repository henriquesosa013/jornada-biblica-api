import mongoose from "mongoose";

// As fotos do feed ficam no banco: no Render, arquivos guardados em pasta somem a cada publicação.
const photoSchema = new mongoose.Schema({
    userid: { type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true},
    filename: {type: String, required: true, unique: true},
    mime: {type: String, required: true},
    dados: {type: Buffer, required: true},
    createdAt: {type: Date, default: Date.now}
});

export default mongoose.model('Photo', photoSchema);
