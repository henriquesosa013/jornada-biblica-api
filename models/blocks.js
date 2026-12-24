import mongoose from "mongoose";

// userid bloqueou bloqueado. O efeito vale para os dois lados: um não vê nem procura o outro.
const blockSchema = new mongoose.Schema({
    userid: { type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true},
    bloqueado: { type: mongoose.Schema.Types.ObjectId,ref: 'User',required: true, index: true},
    createdAt: {type: Date, default: Date.now}
});
blockSchema.index({ userid: 1, bloqueado: 1 }, { unique: true });

const Blocks = mongoose.model('Block', blockSchema);

/** Todas as pessoas que esta não deve ver: as que ela bloqueou e as que a bloquearam. */
export async function escondidosDe(userid) {
    const [bloqueados, bloqueadores] = await Promise.all([
        Blocks.find({ userid }).distinct('bloqueado'),
        Blocks.find({ bloqueado: userid }).distinct('userid')
    ])
    return [...bloqueados, ...bloqueadores]
}

export default Blocks;
