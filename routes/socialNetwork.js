
import { Router } from 'express'
import { authtoken } from '../middleware/tokenauth.js'
import socialNetwork from '../models/socialNetwork.js'
import isAdmin from '../middleware/isadm.js'
import User from '../models/user.js'
const router = Router()

router.post('/socialnetwork', authtoken ,async(req,res)=>{
    try{
        const friendid = req.body?.friendid
        if (String(friendid) === req.usuario) {
            return res.status(400).json({ message: "você não pode adicionar a si mesmo" })
        }
        const friend = await User.exists({ _id: friendid })
        if (!friend) {
            return res.status(404).json({ message: "usuario nao encontrado" })
        }
        const repeated = await socialNetwork.exists({ userid: req.usuario, friendid: friend._id })
        if (repeated) {
            return res.status(400).json({ message: "vocês já são amigos" })
        }
        const newsocial = await socialNetwork.create({
        userid: req.usuario,
        friendid: friend._id
    });
    res.status(201).json(newsocial)
    } catch (erro){
        if (erro.code === 11000) {
            return res.status(400).json({ message: "vocês já são amigos" })
        }
        res.status(400).json({erro})
    }
})

router.delete('/socialnetwork', authtoken,async(req,res)=>{
    try{
        const id = req.query.id
        const deletesocial = await socialNetwork.findById(id);
        if (!deletesocial) {
            return res.status(400).send({ message: "social não encontrado" })
        }
        if (deletesocial.userid.toString() !== req.usuario) {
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

router.get('/socialnetworkALL',authtoken,isAdmin,async (req,res)=>{
    try{
        const socialSearchALL = await socialNetwork.find();
        res.status(200).send(socialSearchALL)
    } catch (erro){
        res.status(400).json({erro})
    }
})

export default router