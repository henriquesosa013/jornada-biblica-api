// Painel do administrador. Tudo aqui exige isadm, que só se muda direto no banco de dados:
// nenhuma rota da API dá ou tira essa permissão.
import { Router } from 'express'
import { authtoken } from '../middleware/tokenauth.js'
import isAdmin from '../middleware/isadm.js'
import Duels from '../models/duels.js'
import Feed from '../models/feed.js'
import Photos from '../models/photos.js'
import Questions from '../models/questions.js'
import Reports from '../models/reports.js'
import Responses from '../models/responses.js'
import User from '../models/user.js'
import { regexDeBusca } from '../src/contas.js'
import { pendencias } from '../src/pendencias.js'
const router = Router()

const POR_PAGINA = 20
const DIA_MS = 24 * 60 * 60 * 1000

const textoDe = (valor) => (typeof valor === 'string' ? valor.trim().slice(0, 100) : '')

// Uma página de resultados e o total. ?pagina= começa em 1; depois da última, vale a última
async function pagina(consulta, filtro, req) {
    const total = await consulta.model.countDocuments(filtro)
    const paginas = Math.max(1, Math.ceil(total / POR_PAGINA))
    const numero = Math.min(Math.max(Number.parseInt(req.query.pagina, 10) || 1, 1), paginas)
    const itens = await consulta.skip((numero - 1) * POR_PAGINA).limit(POR_PAGINA)
    return { itens, total, pagina: numero, paginas }
}

router.get('/admin/summary', authtoken, isAdmin, async (req,res)=>{
    try{
        const [pessoas, novas, suspensas, respostas, perguntas, publicacoes, batalhas, espera] =
            await Promise.all([
                User.countDocuments(),
                User.countDocuments({ createdAt: { $gt: new Date(Date.now() - 7 * DIA_MS) } }),
                User.countDocuments({ suspensa: true }),
                Responses.countDocuments(),
                Questions.countDocuments(),
                Feed.countDocuments(),
                Duels.countDocuments(),
                pendencias()
            ])
        res.status(200).json({
            pessoas, novas, suspensas, respostas, perguntas, publicacoes, batalhas, ...espera
        })
    } catch (erro){
        console.log("erro no resumo", erro)
        res.status(500).json({ message: "Erro ao montar o resumo" })
    }
})

// Publicações com denúncia esperando, as mais denunciadas primeiro
router.get('/admin/reports', authtoken, isAdmin, async (req,res)=>{
    try{
        const denuncias = await Reports.find({ status: 'pendente' }).sort({ createdAt: 1 }).limit(500)
            .populate('autor', 'name suspensa isadm')
        const porPost = new Map()
        for (const d of denuncias) {
            const chave = String(d.post)
            if (!porPost.has(chave)) {
                porPost.set(chave, {
                    post: chave,
                    texto: d.texto,
                    autor: d.autor && {
                        _id: d.autor.id,
                        name: d.autor.name,
                        suspensa: d.autor.suspensa === true,
                        isadm: d.autor.isadm === true
                    },
                    motivos: {},
                    total: 0,
                    desde: d.createdAt
                })
            }
            const grupo = porPost.get(chave)
            grupo.total += 1
            grupo.motivos[d.motivo] = (grupo.motivos[d.motivo] ?? 0) + 1
        }
        const posts = await Feed.find({ _id: { $in: [...porPost.keys()] } })
        const fotos = new Set(
            await Photos.find({ filename: { $in: posts.map((p) => p.photo).filter(Boolean) } }).distinct('filename')
        )
        const existentes = new Map(posts.map((p) => [p.id, p]))
        res.status(200).json([...porPost.values()].map((g) => {
            const post = existentes.get(g.post)
            return {
                ...g,
                existe: Boolean(post),
                escondida: post?.oculta === true,
                photo: fotos.has(post?.photo) ? post.photo : null
            }
        }).sort((a, b) => b.total - a.total))
    } catch (erro){
        console.log("erro nas denúncias", erro)
        res.status(500).json({ message: "Erro ao listar as denúncias" })
    }
})

// A publicação fica: volta ao feed e as denúncias dela são encerradas. Para apagar: DELETE /feed
router.put('/admin/reports/keep', authtoken, isAdmin, async (req,res)=>{
    try{
        await Reports.updateMany({ post: req.query.post, status: 'pendente' }, { $set: { status: 'mantida' } })
        await Feed.updateOne({ _id: req.query.post }, { $set: { oculta: false } })
        res.status(200).json({ message: "denúncias encerradas" })
    } catch (erro){
        res.status(400).json({erro})
    }
})

router.get('/admin/users', authtoken, isAdmin, async (req,res)=>{
    try{
        const busca = textoDe(req.query.busca)
        const filtro = {
            ...(busca && { $or: [{ name: regexDeBusca(busca) }, { email: regexDeBusca(busca) }] }),
            ...(req.query.suspensas === 'sim' && { suspensa: true })
        }
        const consulta = User.find(filtro).select('name email score isadm suspensa createdAt')
            .sort({ createdAt: -1, _id: -1 })
        res.status(200).json(await pagina(consulta, filtro, req))
    } catch (erro){
        console.log("erro nas pessoas", erro)
        res.status(500).json({ message: "Erro ao listar as pessoas" })
    }
})

// Suspender tira o acesso na hora. Administradores não podem ser suspensos por aqui.
router.put('/admin/users/suspend', authtoken, isAdmin, async (req,res)=>{
    try{
        const suspensa = req.body.suspensa
        if (typeof suspensa !== 'boolean') {
            return res.status(400).json({ message: "informe suspensa: true ou false" })
        }
        const { matchedCount } = await User.updateOne(
            { _id: req.query.id, isadm: { $ne: true } }, { $set: { suspensa } }
        )
        if (!matchedCount) {
            return res.status(404).json({ message: "conta não encontrada, ou é de administrador" })
        }
        res.status(200).json({ message: suspensa ? "conta suspensa" : "conta liberada" })
    } catch (erro){
        res.status(400).json({erro})
    }
})

const inteiro = (valor, min, max) => Number.isInteger(valor) && valor >= min && valor <= max

// Devolve os campos limpos, ou o texto do que está errado
function lerPergunta(corpo) {
    const question = textoLongo(corpo.question)
    const book = textoLongo(corpo.book)
    const answers = Array.isArray(corpo.answers) ? corpo.answers.map(textoLongo) : []
    if (!question) return "escreva a pergunta"
    if (answers.length < 2 || answers.length > 6 || answers.some((a) => !a)) {
        return "escreva de 2 a 6 alternativas"
    }
    if (new Set(answers.map((a) => a.toLowerCase())).size !== answers.length) {
        return "há alternativas repetidas"
    }
    if (!inteiro(corpo.correctAnswer, 0, answers.length - 1)) return "marque a alternativa certa"
    if (!inteiro(corpo.level, 1, 3)) return "o nível vai de 1 a 3"
    if (!book || !inteiro(corpo.chapter, 1, 150) || !inteiro(corpo.verseStart, 1, 176)) {
        return "informe livro, capítulo e versículo"
    }
    return {
        question, answers, book,
        correctAnswer: corpo.correctAnswer,
        level: corpo.level,
        chapter: corpo.chapter,
        verseStart: corpo.verseStart
    }
}
const textoLongo = (valor) => (typeof valor === 'string' ? valor.trim().slice(0, 500) : '')

router.get('/admin/questions', authtoken, isAdmin, async (req,res)=>{
    try{
        const busca = textoDe(req.query.busca)
        const filtro = busca
            ? { $or: ['question', 'answers', 'book'].map((campo) => ({ [campo]: regexDeBusca(busca) })) }
            : {}
        const consulta = Questions.find(filtro).select('-__v').sort({ createdAt: -1, _id: -1 })
        res.status(200).json(await pagina(consulta, filtro, req))
    } catch (erro){
        console.log("erro nas perguntas", erro)
        res.status(500).json({ message: "Erro ao listar as perguntas" })
    }
})

router.post('/admin/questions', authtoken, isAdmin, async (req,res)=>{
    try{
        const pergunta = lerPergunta(req.body)
        if (typeof pergunta === 'string') return res.status(400).json({ message: pergunta })
        res.status(201).json(await Questions.create(pergunta))
    } catch (erro){
        res.status(400).json({erro})
    }
})

router.put('/admin/questions', authtoken, isAdmin, async (req,res)=>{
    try{
        const pergunta = lerPergunta(req.body)
        if (typeof pergunta === 'string') return res.status(400).json({ message: pergunta })
        const salva = await Questions.findByIdAndUpdate(req.query.id, pergunta, { returnDocument: 'after' })
        if (!salva) return res.status(404).json({ message: "pergunta não encontrada" })
        res.status(200).json(salva)
    } catch (erro){
        res.status(400).json({erro})
    }
})

// Quem já respondeu mantém os pontos
router.delete('/admin/questions', authtoken, isAdmin, async (req,res)=>{
    try{
        const { deletedCount } = await Questions.deleteOne({ _id: req.query.id })
        if (!deletedCount) return res.status(404).json({ message: "pergunta não encontrada" })
        res.status(200).json({ message: "pergunta apagada" })
    } catch (erro){
        res.status(400).json({erro})
    }
})

export default router
