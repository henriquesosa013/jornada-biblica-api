
import { Router } from 'express'
import { authtoken } from '../middleware/tokenauth.js'
import socialNetwork, { parDe } from '../models/socialNetwork.js'
import isAdmin from '../middleware/isadm.js'
import User from '../models/user.js'
import { escondidosDe } from '../models/blocks.js'
import { regexDeBusca } from '../src/contas.js'
import { avisar } from '../models/notifications.js'
const router = Router()

const nomeDe = async (id) => (await User.findById(id).select('name'))?.name ?? 'Alguém'

// Quem recebeu o pedido aceita. Um pedido antigo no sentido contrário deixa de fazer falta.
async function aceitar(pedido) {
    pedido.status = 'aceito'
    pedido.par = parDe(pedido.userid, pedido.friendid)
    await socialNetwork.deleteMany({ userid: pedido.friendid, friendid: pedido.userid })
    await pedido.save()
    await avisar({
        de: pedido.friendid,
        para: pedido.userid,
        tipo: 'amizade',
        title: "Pedido de amizade aceito",
        description: `${await nomeDe(pedido.friendid)} aceitou seu pedido de amizade.`
    })
}

// Envia um pedido de amizade. Se a outra pessoa já tinha pedido, os dois viram amigos.
router.post('/socialnetwork', authtoken ,async(req,res)=>{
    try{
        const friendid = req.body.friendid
        if (String(friendid) === req.usuario) {
            return res.status(400).json({ message: "você não pode adicionar a si mesmo" })
        }
        const friend = await User.exists({ _id: friendid, suspensa: { $ne: true } })
        // quem está bloqueado recebe a mesma resposta de quem procura uma conta que não existe
        const escondidos = await escondidosDe(req.usuario)
        if (!friend || escondidos.some((id) => id.equals(friend._id))) {
            return res.status(404).json({ message: "usuario nao encontrado" })
        }
        const recebido = await socialNetwork.findOne({ userid: friend._id, friendid: req.usuario })
        if (recebido?.status === 'pendente') {
            await aceitar(recebido)
            return res.status(201).json(recebido)
        }
        const enviado = await socialNetwork.findOne({ userid: req.usuario, friendid: friend._id })
        if (recebido || enviado) {
            const pendente = !recebido && enviado.status === 'pendente'
            return res.status(400).json({
                message: pendente ? "o pedido já foi enviado" : "vocês já são amigos"
            })
        }
        const newsocial = await socialNetwork.create({
        userid: req.usuario,
        friendid: friend._id,
        par: parDe(req.usuario, friend._id)
    });
    await avisar({
        de: req.usuario,
        para: friend._id,
        tipo: 'amizade',
        title: "Novo pedido de amizade",
        description: `${await nomeDe(req.usuario)} quer fazer amizade com você.`
    })
    res.status(201).json(newsocial)
    } catch (erro){
        if (erro.code === 11000) {
            return res.status(400).json({ message: "o pedido já foi enviado" })
        }
        res.status(400).json({erro})
    }
})

router.put('/socialnetwork', authtoken, async(req,res)=>{
    try{
        const pedido = await socialNetwork.findOne({ _id: req.query.id, friendid: req.usuario })
        if (!pedido) {
            return res.status(404).json({ message: "pedido não encontrado" })
        }
        if (pedido.status !== 'aceito') await aceitar(pedido)
        res.status(200).json(pedido)
    } catch (erro){
        res.status(400).json({erro})
    }
})

// Recusar, cancelar o pedido ou desfazer a amizade: qualquer um dos dois pode
router.delete('/socialnetwork', authtoken,async(req,res)=>{
    try{
        const id = req.query.id
        const deletesocial = await socialNetwork.findById(id);
        if (!deletesocial) {
            return res.status(400).send({ message: "social não encontrado" })
        }
        if (![String(deletesocial.userid), String(deletesocial.friendid)].includes(req.usuario)) {
            return res.status(400).send({ message: "você não tem permissão pra deletar esse amigo" })
        }
        await deletesocial.deleteOne()
        res.status(200).json({ menssage: "Deletado com sucesso" });
    }
    catch (erro){
        res.status(400).json({erro})
    }
})

router.get('/socialnetwork',authtoken,async (req,res)=>{
    try{
        const userid = req.usuario
        const socialSearch = await socialNetwork.find({userid: userid});
        res.status(200).send(socialSearch)
    } catch (erro){
        res.status(400).json({erro})
    }
})

// Tudo que a tela de amigos precisa, já com os nomes
router.get('/friends', authtoken, async (req,res)=>{
    try{
        const relacoes = await socialNetwork
            .find({ $or: [{ userid: req.usuario }, { friendid: req.usuario }] })
            .populate('userid friendid', 'name score')
        const lista = { amigos: [], recebidos: [], enviados: [] }
        for (const r of relacoes) {
            if (!r.userid || !r.friendid) continue // a conta não existe mais
            const euPedi = r.userid.id === req.usuario
            const { id, name, score } = euPedi ? r.friendid : r.userid
            const item = { _id: r.id, pessoa: { _id: id, name, score } }
            if (r.status === 'aceito') lista.amigos.push(item)
            else (euPedi ? lista.enviados : lista.recebidos).push(item)
        }
        for (const grupo of Object.values(lista)) {
            grupo.sort((a, b) => a.pessoa.name.localeCompare(b.pessoa.name, 'pt-BR'))
        }
        res.status(200).json(lista)
    } catch (erro){
        res.status(400).json({erro})
    }
})

// Nunca devolve o e-mail de ninguém
router.get('/users/search', authtoken, async (req,res)=>{
    try{
        const nome = typeof req.query.name === 'string' ? req.query.name.trim() : ''
        if (nome.length < 2 || nome.length > 60) {
            return res.status(400).json({ message: "digite de 2 a 60 letras" })
        }
        const pessoas = await User
            .find({
                _id: { $nin: [req.usuario, ...await escondidosDe(req.usuario)] },
                suspensa: { $ne: true },
                name: regexDeBusca(nome)
            })
            .select('name score').sort({ name: 1 }).limit(20)
        res.status(200).json(pessoas)
    } catch (erro){
        res.status(400).json({erro})
    }
})

router.get('/socialnetworkALL',authtoken,isAdmin,async (req,res)=>{
    try{
        const socialSearchALL = await socialNetwork.find();
        res.status(200).send(socialSearchALL)
    } catch (erro){
        res.status(400).json({erro})
    }
})

export default router
