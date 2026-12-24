// Regras da batalha, sem banco nem rotas.
export const TOTAL_PERGUNTAS = 5
export const TEMPO_MS = 2 * 60 * 1000
export const PRAZO_MS = 3 * 24 * 60 * 60 * 1000
// A resposta enviada no último segundo ainda precisa viajar pela internet
const FOLGA_MS = 3000

export const acertos = (jogador) => jogador.answers.filter((r) => r.correct).length
export const tempoTotal = (jogador) => jogador.answers.reduce((soma, r) => soma + r.ms, 0)
export const terminou = (batalha, jogador) => jogador.answers.length >= batalha.questions.length
export const comecou = (jogador) => jogador.answers.length > 0 || Boolean(jogador.startedAt)

export const tempoAcabou = (jogador, agora) =>
    Boolean(jogador.startedAt) && agora - jogador.startedAt > TEMPO_MS + FOLGA_MS

/** Guarda a resposta da pergunta atual; `answer` null ou fora do tempo conta como erro. */
export function responder(batalha, jogador, answer, agora) {
    const pergunta = batalha.questions[jogador.answers.length]
    const esgotou = answer === null || tempoAcabou(jogador, agora)
    const correct = !esgotou && answer === pergunta.correctAnswer
    const gasto = Math.max(0, agora - jogador.startedAt)
    jogador.answers.push({
        answer: esgotou ? null : answer,
        correct,
        ms: esgotou ? TEMPO_MS : Math.min(gasto, TEMPO_MS)
    })
    jogador.startedAt = null
    return { iscorrect: correct, correctAnswer: pergunta.correctAnswer, esgotou }
}

/** Mais acertos ganha; empatou, ganha quem somou menos tempo. Devolve o jogador ou null. */
export function vencedor([a, b]) {
    const diferenca = acertos(a) - acertos(b) || tempoTotal(b) - tempoTotal(a)
    if (diferenca === 0) return null
    return diferenca > 0 ? a : b
}

/**
 * Põe a batalha em dia: fecha a pergunta cujo tempo acabou e encerra quando os dois terminaram ou
 * o prazo passou. No prazo, quem terminou ganha de quem não terminou.
 * @returns {boolean} se algo mudou
 */
export function atualizar(batalha, agora) {
    if (batalha.status !== 'aberta') return false
    let mudou = false
    for (const jogador of batalha.players) {
        if (tempoAcabou(jogador, agora)) {
            responder(batalha, jogador, null, agora)
            mudou = true
        }
    }
    const prontos = batalha.players.filter((jogador) => terminou(batalha, jogador))
    const completa = prontos.length === 2
    if (!completa && agora < batalha.expiresAt) return mudou

    const ganhou = completa ? vencedor(batalha.players) : (prontos[0] ?? null)
    batalha.status = 'encerrada'
    batalha.motivo = completa ? 'completa' : 'prazo'
    batalha.winner = ganhou?.userid ?? null
    batalha.endedAt = agora
    return true
}
