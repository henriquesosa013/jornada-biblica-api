import { createHmac } from 'crypto'

// Embaralha as alternativas para a certa não cair sempre no mesmo lugar.

/**
 * Ordem das alternativas de uma pergunta para uma pessoa: [2, 0, 3, 1] quer dizer que a primeira a
 * aparecer é a de número 2 no banco. Não precisa ser guardada: a mesma pessoa vê sempre a mesma.
 */
export function ordemPara(userid, questionid, total) {
    const peso = (i) =>
        createHmac('sha256', process.env.JWT_SECRET).update(`alternativas:${userid}:${questionid}:${i}`).digest('hex')
    return Array.from({ length: total }, (_, i) => ({ i, peso: peso(i) }))
        .sort((a, b) => (a.peso < b.peso ? -1 : 1))
        .map(({ i }) => i)
}

/** Cópia da pergunta com as alternativas em outra ordem e a certa no lugar novo. */
export function embaralhar(pergunta, sorteio = Math.random) {
    const ordem = pergunta.answers.map((_, i) => i)
    for (let i = ordem.length - 1; i > 0; i--) {
        const j = Math.floor(sorteio() * (i + 1))
        ;[ordem[i], ordem[j]] = [ordem[j], ordem[i]]
    }
    return {
        ...pergunta,
        answers: ordem.map((i) => pergunta.answers[i]),
        correctAnswer: ordem.indexOf(pergunta.correctAnswer)
    }
}
