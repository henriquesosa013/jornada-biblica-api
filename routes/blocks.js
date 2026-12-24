import { Router } from 'express'
import { authtoken } from '../middleware/tokenauth.js'
import Blocks from '../models/blocks.js'
import Duels from '../models/duels.js'
import Social, { parDe } from '../models/socialNetwork.js'
import User from '../models/user.js'
const router = Router()

// Bloquear também desfaz a amizade e as batalhas abertas. A outra pessoa não é avisada.
router.post('/blocks', authtoken, async (req,res)=>{
    try{
        const alvo = req.body.userid
        if (typeof alvo !== 'string' || alvo === req.usuario) {
            return res.status(400).json({ message: "escolha outra pessoa" })
        }
        if (!(await User.exists({ _id: alvo }))) {
            return res.status(404).json({ message: "usuario nao encontrado" })
        }
        const par = { userid: req.usuario, bloqueado: alvo }
        await Blocks.updateOne(par, { $setOnInsert: par }, { upsert: true })
        await Promise.all([
            Social.deleteMany({ $or: [
                { userid: req.usuario, friendid: alvo }, { userid: alvo, friendid: req.usuario }
            ] }),
            Duels.deleteMany({ par: parDe(req.usuario, alvo), status: 'aberta' })
        ])
        res.status(201).json({ message: "pessoa bloqueada" })
    } catch (erro){
        if (erro.code === 11000) return res.status(201).json({ message: "pessoa bloqueada" })
        res.status(400).json({erro})
    }
})

router.get('/blocks', authtoken, async (req,res)=>{
    try{
        const lista = await Blocks.find({ userid: req.usuario }).sort({ createdAt: -1 })
            .populate('bloqueado', 'name')
        res.status(200).json(lista.filter((b) => b.bloqueado).map(({ bloqueado }) => ({
            _id: bloqueado.id, name: bloqueado.name
        })))
    } catch (erro){
        res.status(400).json({erro})
    }
})

router.delete('/blocks', authtoken, async (req,res)=>{
    try{
        await Blocks.deleteOne({ userid: req.usuario, bloqueado: req.query.userid })
        res.status(200).json({ message: "pessoa desbloqueada" })
    } catch (erro){
        res.status(400).json({erro})
    }
})

export default router
