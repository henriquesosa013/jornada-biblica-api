import mongoose from "mongoose";

// Contagem de uma ação dentro de um período (senhas erradas, publicações...). Some sozinha depois.
const limitSchema = new mongoose.Schema({
    chave: {type: String, required: true, unique: true},
    total: {type: Number, required: true},
    expiraEm: {type: Date, required: true, expires: 0}
});

export default mongoose.model('Limit', limitSchema);
