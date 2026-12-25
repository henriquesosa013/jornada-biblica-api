import { Router } from 'express'
import { authtoken } from '../middleware/tokenauth.js'
import Duels from '../models/duels.js'
import Questions from '../models/questions.js'
import User from '../models/user.js'
import { avisar } from '../models/notifications.js'
import { parDe, saoAmigos } from '../models/socialNetwork.js'
import { embaralhar } from '../src/alternativas.js'
import {
    PRAZO_MS, TEMPO_MS, TOTAL_PERGUNTAS, acertos, atualizar, comecou, responder, tempoTotal, terminou
} from '../src/batalha.js'
const router = Router()

const TENTATIVAS = 5
const ENCERRADAS_NA_LISTA = 20

const euEOutro = (batalha, meuId) => {
    const eu = batalha.players.find((p) => String(p.userid) === meuId)
    return { eu, outro: batalha.players.find((p) => p !== eu) }
}

const podeRecusar = (batalha, meuId) => {
    if (batalha.status !== 'aberta') return false
    const { eu, outro } = euEOutro(batalha, meuId)
    if (comecou(eu)) return false
    const fuiDesafiado = batalha.players[1] === eu
    return fuiDesafiado || !comecou(outro)
}

const nomeDe = async (id) => (await User.findById(id).select('name'))?.name ?? 'Alguém'

// O que uma pessoa pode ver. Os números do adversário só aparecem no fim.
function resumo(batalha, meuId, nomes) {
    const { eu, outro } = euEOutro(batalha, meuId)
    const encerrada = batalha.status === 'encerrada'
    let resultado = null
    if (encerrada) {
        if (batalha.winner) resultado = String(batalha.winner) === meuId ? 'vitoria' : 'derrota'
        else resultado = batalha.motivo === 'completa' ? 'empate' : 'sem-resultado'
    }
    let situacao = 'jogar'
    if (encerrada) situacao = 'encerrada'
    else if (terminou(batalha, eu)) situacao = 'esperando'
    return {
        _id: batalha._id,
        adversario: nomes.get(String(outro.userid)) ?? null,
        fuiDesafiado: batalha.players[1] === eu,
        situacao,
        resultado,
        motivo: batalha.motivo,
        podeRecusar: podeRecusar(batalha, meuId),
        total: batalha.questions.length,
        respondidas: eu.answers.length,
        acertos: acertos(eu),
        tempoMs: tempoTotal(eu),
        adversarioAcertos: encerrada ? acertos(outro) : null,
        adversarioTempoMs: encerrada ? tempoTotal(outro) : null,
        expiresAt: batalha.expiresAt,
        createdAt: batalha.createdAt
    }
}

async function resumos(batalhas, meuId) {
    const ids = batalhas.flatMap((b) => b.players.map((p) => p.userid))
    const pessoas = await User.find({ _id: { $in: ids } }).select('name')
    const nomes = new Map(pessoas.map((p) => [p.id, p.name]))
    return batalhas.map((b) => resumo(b, meuId, nomes))
}

/**
 * Lê a batalha, aplica `mudar` e guarda. Se o adversário guardou algo no meio, lê de novo e repete.
 * `mudar` devolve o resultado da rota, ou lança {status, message}.
 */
async function alterar(id, meuId, mudar) {
    for (let tentativa = 1; ; tentativa++) {
        const batalha = await Duels.findOne({ _id: id, 'players.userid': meuId })
        if (!batalha) throw { status: 404, message: "batalha não encontrada" }
        const agora = new Date()
        const jaEncerrada = batalha.status === 'encerrada'
        atualizar(batalha, agora)
        const resposta = mudar ? mudar(batalha, euEOutro(batalha, meuId).eu, agora) : null
        atualizar(batalha, agora)
        try {
            if (batalha.isModified()) await batalha.save()
        } catch (erro) {
            if (erro.name === 'VersionError' && tentativa < TENTATIVAS) continue
            throw erro
        }
        if (!jaEncerrada && batalha.status === 'encerrada') {
            await avisar({
                de: meuId,
                para: euEOutro(batalha, meuId).outro.userid,
                tipo: 'batalha',
                title: "Batalha encerrada",
                description: `Sua batalha com ${await nomeDe(meuId)} terminou. Veja o resultado.`
            })
        }
        return { batalha, resposta }
    }
}

const abertasDe = (filtro) => Duels.find({ ...filtro, status: 'aberta' }).distinct('_id')

function falhar(res, erro) {
    if (erro.status) return res.status(erro.status).json({ message: erro.message })
    if (erro.name === 'CastError') return res.status(400).json({ message: "identificador inválido" })
    console.log("erro na batalha", erro)
    return res.status(500).json({ message: "Erro na batalha" })
}

router.post('/battles', authtoken, async (req,res)=>{
    try{
        if (!req.body) throw { status: 400, message: "envie quem você quer desafiar" }
        const friendid = req.body.friendid
        if (typeof friendid !== 'string' || !(await saoAmigos(req.usuario, friendid))) {
            return res.status(403).json({ message: "você só pode desafiar amigos" })
        }
        const par = parDe(req.usuario, friendid)
        // uma batalha antiga com o prazo vencido não pode impedir a nova
        for (const id of await abertasDe({ par })) await alterar(id, req.usuario)

        const perguntas = await Questions.aggregate([
            { $sample: { size: TOTAL_PERGUNTAS } },
            { $project: { _id: 0, question: 1, answers: 1, correctAnswer: 1 } }
        ])
        if (perguntas.length < TOTAL_PERGUNTAS) {
            return res.status(503).json({ message: "não há perguntas suficientes" })
        }
        const batalha = await Duels.create({
            par,
            players: [{ userid: req.usuario }, { userid: friendid }],
            questions: perguntas.map((p) => embaralhar(p)), // a mesma ordem para os dois
            expiresAt: new Date(Date.now() + PRAZO_MS)
        })
        await avisar({
            de: req.usuario,
            para: friendid,
            tipo: 'batalha',
            title: "Novo desafio",
            description: `${await nomeDe(req.usuario)} desafiou você para uma batalha. Você tem 3 dias para jogar.`
        })
        const [dados] = await resumos([batalha], req.usuario)
        res.status(201).json(dados)
    } catch (erro) {
        if (erro.code === 11000) {
            return res.status(409).json({ message: "vocês já têm uma batalha aberta" })
        }
        falhar(res, erro)
    }
})

router.get('/battles', authtoken, async (req,res)=>{
    try{
        const meu = { 'players.userid': req.usuario }
        const abertas = []
        const recemEncerradas = []
        for (const id of await abertasDe(meu)) {
            const { batalha } = await alterar(id, req.usuario)
            if (batalha.status === 'aberta') abertas.push(batalha)
            else recemEncerradas.push(batalha.id)
        }
        const fechado = { ...meu, status: 'encerrada' }
        const [encerradas, vitorias, derrotas, empates] = await Promise.all([
            Duels.find(fechado).sort({ endedAt: -1 }).limit(ENCERRADAS_NA_LISTA),
            Duels.countDocuments({ ...fechado, winner: req.usuario }),
            Duels.countDocuments({ ...fechado, winner: { $nin: [null, req.usuario] } }),
            Duels.countDocuments({ ...fechado, winner: null, motivo: 'completa' })
        ])
        abertas.sort((a, b) => a.expiresAt - b.expiresAt)
        res.status(200).json({
            placar: { vitorias, empates, derrotas },
            batalhas: await resumos([...abertas, ...encerradas], req.usuario)
        })
    } catch (erro) {
        falhar(res, erro)
    }
})

// Mostra a próxima pergunta. O relógio é o da API: recarregar a página não ganha tempo.
router.post('/battles/:id/next', authtoken, async (req,res)=>{
    try{
        const { batalha, resposta } = await alterar(req.params.id, req.usuario, (batalha, eu, agora) => {
            if (batalha.status !== 'aberta' || terminou(batalha, eu)) return null
            if (!eu.startedAt) eu.startedAt = agora
            const posicao = eu.answers.length
            const { question, answers } = batalha.questions[posicao]
            return {
                posicao,
                pergunta: { question, answers: [...answers] },
                restaMs: Math.max(0, TEMPO_MS - (agora - eu.startedAt))
            }
        })
        const [dados] = await resumos([batalha], req.usuario)
        res.status(200).json({ batalha: dados, atual: resposta })
    } catch (erro) {
        falhar(res, erro)
    }
})

router.post('/battles/:id/answer', authtoken, async (req,res)=>{
    try{
        if (!req.body) throw { status: 400, message: "envie a resposta" }
        const posicao = req.body.posicao
        const answer = req.body.answer ?? null
        const { batalha, resposta } = await alterar(req.params.id, req.usuario, (batalha, eu, agora) => {
            const ultima = eu.answers.at(-1)
            // O tempo acabou antes de a resposta chegar: a pergunta já foi fechada como erro
            if (posicao === eu.answers.length - 1 && ultima?.answer === null) {
                return {
                    iscorrect: false,
                    correctAnswer: batalha.questions[posicao].correctAnswer,
                    esgotou: true
                }
            }
            if (batalha.status !== 'aberta') throw { status: 409, message: "batalha encerrada" }
            if (posicao !== eu.answers.length || !eu.startedAt) {
                throw { status: 409, message: "essa pergunta não está aberta" }
            }
            const alternativas = batalha.questions[posicao].answers.length
            if (answer !== null && !(Number.isInteger(answer) && answer >= 0 && answer < alternativas)) {
                throw { status: 400, message: "alternativa inválida" }
            }
            return responder(batalha, eu, answer, agora)
        })
        const [dados] = await resumos([batalha], req.usuario)
        res.status(200).json({ ...resposta, batalha: dados })
    } catch (erro) {
        falhar(res, erro)
    }
})

// Recusar um desafio, ou desistir de um que ninguém começou
router.delete('/battles/:id', authtoken, async (req,res)=>{
    try{
        const batalha = await Duels.findOne({ _id: req.params.id, 'players.userid': req.usuario })
        if (!batalha) return res.status(404).json({ message: "batalha não encontrada" })
        if (!podeRecusar(batalha, req.usuario)) {
            return res.status(409).json({ message: "essa batalha já começou" })
        }
        // a versão garante que ninguém começou a jogar enquanto isso
        const { deletedCount } = await Duels.deleteOne({ _id: batalha._id, __v: batalha.__v })
        if (!deletedCount) return res.status(409).json({ message: "essa batalha já começou" })
        await avisar({
            de: req.usuario,
            para: euEOutro(batalha, req.usuario).outro.userid,
            tipo: 'batalha',
            title: "Desafio cancelado",
            description: `${await nomeDe(req.usuario)} não vai jogar essa batalha.`
        })
        res.status(200).json({ message: "desafio cancelado" })
    } catch (erro) {
        falhar(res, erro)
    }
})

export default router
