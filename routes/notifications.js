
import { Router } from 'express'
import notifications from '../models/notifications.js'
import User from '../models/user.js'
import { pendencias } from '../src/pendencias.js'
import { authtoken } from '../middleware/tokenauth.js'
import isAdmin from '../middleware/isadm.js'
const router = Router()

// Os avisos gerais e os que são só desta pessoa
const visiveis = (userid) => ({ $or: [{ para: null }, { para: userid }] })
// O aviso geral que a própria pessoa escreveu não é novidade para ela
const naoEscritoPorMim = (userid) => ({ $or: [{ para: userid }, { para: null, userid: { $ne: userid } }] })

async function vistoAte(userid) {
    const usuario = await User.findById(userid).select('avisosVistosEm createdAt')
    return usuario?.avisosVistosEm ?? usuario?.createdAt ?? new Date(0)
}

// Aviso para todos: só administrador
router.post('/notifications', authtoken, isAdmin, async(req,res)=>{
    try{
        await notifications.create({
        userid: req.usuario,
        title: req.body.title,
        description: req.body.description
    });
    res.status(201).send({ message: "Notificação Criada" })

    } catch(erro){
        res.status(400).json({erro})
    }
})

// "ate" é a data do aviso mais novo que a pessoa viu: um que chegue depois continua novo
router.put('/notifications/seen', authtoken, async(req,res)=>{
    try{
        const ate = new Date(req.body.ate)
        if (Number.isNaN(ate.getTime())) {
            return res.status(400).send({ message: "data inválida" })
        }
        const agora = new Date()
        await User.updateOne({ _id: req.usuario }, { $max: { avisosVistosEm: ate > agora ? agora : ate } })
        res.status(200).send({ message: "ok" })
    } catch(erro){
        res.status(400).json({erro})
    }
})

router.put('/notifications', authtoken,isAdmin, async(req,res)=>{
    try{
        const id = await notifications.findById(req.query.id);
        if (!id) {
            return res.status(404).send({
                message: "não encontrado"
            })
        }
        id.title = req.body.title
        id.description = req.body.description
        await id.save()

        res.status(200).send({
            message: "FAQ atualizada com sucesso",
            fac: id
        })

    } catch (erro) {
    console.log(erro)
    res.status(400).send({
        message: "Erro ao atualizar"
    })
    }
})

router.delete('/notifications', authtoken, isAdmin, async(req,res)=>{
    try{
        // só avisos gerais: os automáticos são de uma pessoa
        const { deletedCount } = await notifications.deleteOne({ _id: req.query.id, para: null })
        if (!deletedCount) return res.status(404).send({ message: "não encontrado" })
        res.status(200).send({ message: "aviso apagado" })
    } catch(erro){
        res.status(400).json({erro})
    }
})

router.get('/notifications', authtoken, async (req,res)=>{
    try{
       const [lista, visto] = await Promise.all([
           notifications.find(visiveis(req.usuario)).sort({ createdAt: -1 }).limit(50).lean(),
           vistoAte(req.usuario)
       ])
       res.status(200).send(lista.map(({ _id, tipo, title, description, createdAt, para, userid }) => ({
           _id, tipo: tipo ?? 'geral', title, description, createdAt,
           novo: createdAt > visto && Boolean(para || String(userid) !== req.usuario)
       })))
    }catch (erro) {
    console.log(erro)
    res.status(400).send({
        message: "Erro ao mostrar notificações"
    })}
})

// O que o menu precisa, em uma chamada só: avisos novos e, para administrador, o que espera por ele
router.get('/notifications/unread', authtoken, async (req,res)=>{
    try{
        const visto = await vistoAte(req.usuario)
        const total = await notifications.countDocuments({
            ...naoEscritoPorMim(req.usuario), createdAt: { $gt: visto }
        })
        if (!(await User.exists({ _id: req.usuario, isadm: true }))) {
            return res.status(200).json({ total, admin: false })
        }
        const { denuncias, duvidas } = await pendencias()
        res.status(200).json({ total, admin: true, pendencias: denuncias + duvidas })
    } catch(erro){
        res.status(400).json({erro})
    }
})

export default router
