import Battles from '../models/battles.js'
import Blocks from '../models/blocks.js'
import Duels from '../models/duels.js'
import Facs from '../models/facs.js'
import Feed from '../models/feed.js'
import Limits from '../models/limits.js'
import Notifications from '../models/notifications.js'
import PasswordResets from '../models/passwordResets.js'
import Photos from '../models/photos.js'
import Reports from '../models/reports.js'
import Responses from '../models/responses.js'
import Social from '../models/socialNetwork.js'
import User from '../models/user.js'

/**
 * Apaga a pessoa e tudo o que é dela. As batalhas encerradas ficam, sem nome, para o placar do
 * adversário não mudar; os avisos gerais que um administrador escreveu também ficam.
 */
export async function apagarConta(userid) {
    const posts = await Feed.find({ userid }).distinct('_id')
    await Promise.all([
        ...[Battles, Facs, Feed, PasswordResets, Photos, Responses].map((M) => M.deleteMany({ userid })),
        Limits.deleteMany({ chave: { $in: [`publicacoes:${userid}`, `fotos:${userid}`] } }),
        Social.deleteMany({ $or: [{ userid }, { friendid: userid }] }),
        Blocks.deleteMany({ $or: [{ userid }, { bloqueado: userid }] }),
        Reports.deleteMany({ $or: [{ userid }, { autor: userid }, { post: { $in: posts } }] }),
        // os avisos que ela causou trazem o nome dela
        Notifications.deleteMany({ $or: [{ para: userid }, { userid, para: { $ne: null } }] }),
        Duels.deleteMany({ 'players.userid': userid, status: 'aberta' })
    ])
    // por último: se algo falhar antes, a pessoa ainda consegue entrar e tentar de novo
    await User.deleteOne({ _id: userid })
}
