import { Router } from 'express'
import { randomUUID } from 'crypto'
import { authtoken } from '../middleware/tokenauth.js'
import feed from '../models/feed.js'
import Photos from '../models/photos.js'
import User from '../models/user.js'
import Reports, { DENUNCIAS_PARA_ESCONDER, MOTIVOS } from '../models/reports.js'
import { escondidosDe } from '../models/blocks.js'
import { avisar } from '../models/notifications.js'
import uploadImagem from '../middleware/uploadimagem.js'
import { FOTOS, PUBLICACOES, contar } from '../src/limites.js'
const router = Router()

const POR_PAGINA = 20
const HORA_MS = 60 * 60 * 1000
// O site diminui a foto antes de enviar: as dele ficam bem abaixo disso
const FOTO_MAXIMA = 2 * 1024 * 1024
const MIMES = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }

//upload da foto deve ser realizado no /upload-feed
router.post('/feed', authtoken, async (req,res)=>{
    try{
        const newfeed = new feed({
            userid: req.usuario,
            description: req.body.description,
            photo: req.body.photo || null
        });
        await newfeed.validate() // uma publicação recusada não gasta o limite do dia
        const { pode } = await contar(`publicacoes:${req.usuario}`, PUBLICACOES)
        if (!pode) {
            return res.status(429).json({ message: `até ${PUBLICACOES.maximo} publicações por dia` })
        }
        await newfeed.save()
        res.status(201).json(newfeed)

    } catch (erro){
        res.status(400).json({erro})
    }
})

// Fotos enviadas e nunca publicadas só ocupam espaço. A folga de 1 hora é para quem ainda está escrevendo.
async function apagarFotosSoltas(userid) {
    const antigas = await Photos.find({ userid, createdAt: { $lt: new Date(Date.now() - HORA_MS) } })
        .distinct('filename')
    const usadas = await feed.find({ photo: { $in: antigas } }).distinct('photo')
    await Photos.deleteMany({ userid, filename: { $in: antigas.filter((nome) => !usadas.includes(nome)) } })
}

router.post('/upload-feed', authtoken, uploadImagem(async (buffer, extensao, req) => {
    if (buffer.length > FOTO_MAXIMA) throw { status: 400, message: "A foto deve ter no máximo 2 MB" }
    const { pode } = await contar(`fotos:${req.usuario}`, FOTOS)
    if (!pode) throw { status: 429, message: `até ${FOTOS.maximo} fotos por dia` }
    await apagarFotosSoltas(req.usuario)
    const filename = randomUUID() + extensao
    await Photos.create({ userid: req.usuario, filename, mime: MIMES[extensao], dados: buffer })
    return filename
}));

// Sem login, porque <img> não envia o token: quem protege é o nome sorteado, impossível de adivinhar
router.get('/feed/photo/:filename', async (req,res)=>{
    try{
        const foto = await Photos.findOne({ filename: req.params.filename })
        if (!foto) return res.status(404).end()
        res.set({
            'Content-Type': foto.mime,
            'Cache-Control': 'private, max-age=86400',
            'X-Content-Type-Options': 'nosniff',
            'Cross-Origin-Resource-Policy': 'cross-origin'
        })
        res.status(200).end(foto.dados)
    } catch {
        res.status(500).end()
    }
})

// Mais novas primeiro. ?antes=<_id da última recebida> traz a página seguinte
router.get('/feed', authtoken,async(req,res)=>{
    try{
        const { antes } = req.query
        const [escondidos, suspensas, denunciadas] = await Promise.all([
            escondidosDe(req.usuario),
            User.find({ suspensa: true }).distinct('_id'),
            Reports.find({ userid: req.usuario }).distinct('post')
        ])
        const filtro = {
            _id: { $nin: denunciadas, ...(antes && { $lt: antes }) },
            userid: { $nin: [...escondidos, ...suspensas] },
            // quem publicou continua vendo a sua, com o aviso de que está em análise
            $or: [{ oculta: { $ne: true } }, { userid: req.usuario }]
        }
        const gfeed = await feed.find(filtro).sort({ _id: -1 }).limit(POR_PAGINA)
            .populate('userid', 'name')
        const nomes = gfeed.map((p) => p.photo).filter(Boolean)
        const existentes = new Set(await Photos.find({ filename: { $in: nomes } }).distinct('filename'))
        res.status(200).json(gfeed.map((p) => ({
            _id: p._id,
            description: p.description,
            photo: existentes.has(p.photo) ? p.photo : null,
            createdAt: p.createdAt,
            autor: p.userid?.name ?? null,
            autorId: p.userid?.id ?? null,
            emAnalise: p.oculta === true,
            meu: p.userid?.id === req.usuario
        })))

    }
    catch(erro){
        res.status(400).json({erro})
    }
})

// Quem denuncia deixa de ver a publicação. Quem publicou não fica sabendo.
router.post('/feed/report', authtoken, async(req,res)=>{
    try{
        const post = await feed.findById(req.query.id)
        if (!post) return res.status(404).json({ message: "publicação não encontrada" })
        if (String(post.userid) === req.usuario) {
            return res.status(400).json({ message: "essa publicação é sua" })
        }
        const motivo = req.body.motivo
        if (!MOTIVOS.includes(motivo)) return res.status(400).json({ message: "escolha o motivo" })
        try{
            await Reports.create({
                userid: req.usuario, post: post._id, autor: post.userid, texto: post.description, motivo
            })
        } catch (erro) {
            if (erro.code !== 11000) throw erro // já tinha denunciado: está tudo certo
        }
        const total = await Reports.countDocuments({ post: post._id, status: 'pendente' })
        if (total >= DENUNCIAS_PARA_ESCONDER) {
            await feed.updateOne({ _id: post._id }, { $set: { oculta: true } })
        }
        res.status(201).json({ message: "denúncia enviada" })
    } catch(erro){
        res.status(400).json({erro})
    }
})

// Quem publicou apaga a sua; o administrador apaga qualquer uma
router.delete('/feed', authtoken,async(req,res)=>{
    try{
        const id = req.query.id
        const deletefeed = await feed.findById(id);
        if (!deletefeed) {
            return res.status(400).send({ message: "feed não encontrado" })
        }
        const dono = deletefeed.userid.toString() === req.usuario
        if (!dono && !(await User.exists({ _id: req.usuario, isadm: true }))) {
            return res.status(400).send({ message: "você não tem permissão pra deletar esse feed" })
        }
        await feed.findByIdAndDelete(id)
        // só a foto de quem publicou: o nome no texto poderia ser o da foto de outra pessoa
        await Photos.deleteOne({ filename: deletefeed.photo, userid: deletefeed.userid })
        // Apagada pela própria pessoa, a denúncia continua esperando: o administrador ainda vê o texto
        if (!dono) {
            await Reports.updateMany({ post: id, status: 'pendente' }, { $set: { status: 'removida' } })
            await avisar({
                de: req.usuario,
                para: deletefeed.userid,
                tipo: 'feed',
                title: "Sua publicação foi removida",
                description: `O administrador removeu esta publicação: ${deletefeed.description.slice(0, 200)}`
            })
        }
        return res.status(200).send({ message: "feed deletado com sucesso" })
    }catch(erro){
        res.status(400).json({erro})
    }
})

export default router
