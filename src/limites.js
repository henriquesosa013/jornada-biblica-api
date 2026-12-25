import { createHmac } from 'crypto'
import Limits from '../models/limits.js'

const MIN_MS = 60 * 1000
const DIA_MS = 24 * 60 * MIN_MS

export const SENHAS_ERRADAS = { maximo: 5, periodoMs: 15 * MIN_MS }
// Vindo de vários aparelhos ao mesmo tempo: mais folgado, para ninguém trancar a conta de outra pessoa à toa
export const SENHAS_ERRADAS_NA_CONTA = { maximo: 30, periodoMs: 15 * MIN_MS }
export const PUBLICACOES = { maximo: 10, periodoMs: DIA_MS }
export const FOTOS = { maximo: 5, periodoMs: DIA_MS }

/**
 * Conta mais uma vez e diz se ainda pode. Contar e conferir acontecem juntos no banco: vários
 * pedidos ao mesmo tempo não passam do limite.
 * @returns {Promise<{pode: boolean, faltamMin: number}>} `faltamMin`: minutos até a contagem recomeçar
 */
export async function contar(chave, { maximo, periodoMs }) {
    const agora = new Date()
    const fim = new Date(agora.getTime() + periodoMs)
    const valendo = { $gt: ['$expiraEm', agora] }
    const mudar = () => Limits.findOneAndUpdate(
        { chave },
        // o banco apaga as vencidas de tempos em tempos; até lá, a vencida recomeça do 1
        [{ $set: {
            total: { $cond: [valendo, { $add: ['$total', 1] }, 1] },
            expiraEm: { $cond: [valendo, '$expiraEm', fim] }
        } }],
        { upsert: true, returnDocument: 'after', updatePipeline: true }
    )
    let conta
    try {
        conta = await mudar()
    } catch (erro) {
        if (erro.code !== 11000) throw erro // dois primeiros pedidos juntos: agora o registro já existe
        conta = await mudar()
    }
    return {
        pode: conta.total <= maximo,
        faltamMin: Math.max(1, Math.ceil((conta.expiraEm - agora) / MIN_MS))
    }
}

// O e-mail e o endereço de internet nunca ficam escritos na contagem, só um resumo deles
const resumo = (texto) => createHmac('sha256', process.env.JWT_SECRET).update(texto).digest('hex')

const chavesDeSenha = (email, ip) => ({
    aqui: `senha:${resumo(`${email}|${ip}`)}`,
    conta: `senha:${resumo(email)}`
})

/** Conta a tentativa antes de conferir a senha. Quem acerta chama `esquecerTentativas`. */
export async function contarTentativa(email, ip) {
    const chaves = chavesDeSenha(email, ip)
    const aqui = await contar(chaves.aqui, SENHAS_ERRADAS)
    // quem já parou aqui não gasta as tentativas dos outros aparelhos
    if (!aqui.pode) return aqui
    return contar(chaves.conta, SENHAS_ERRADAS_NA_CONTA)
}

export async function esquecerTentativas(email, ip) {
    await Limits.deleteMany({ chave: { $in: Object.values(chavesDeSenha(email, ip)) } })
}
