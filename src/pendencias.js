import Facs from '../models/facs.js'
import Reports from '../models/reports.js'

/** O que espera o administrador: publicações denunciadas e dúvidas sem resposta. */
export async function pendencias() {
    const [denunciadas, duvidas] = await Promise.all([
        Reports.find({ status: 'pendente' }).distinct('post'),
        Facs.countDocuments({ answer: null })
    ])
    return { denuncias: denunciadas.length, duvidas }
}
