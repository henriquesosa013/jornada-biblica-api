import { Router } from 'express'
import { authtoken } from '../middleware/tokenauth.js'
import feed from '../models/feed.js'
import uploadImagem from '../middleware/uploadimagem.js'
const router = Router()

//upload da foto deve ser realizado no /upload-feed
router.post('/feed', authtoken, async (req,res)=>{
    try{
        const newfeed = await feed.create({
            userid: req.usuario,
            description: req.body.description,
            photo: req.body.photo
        });
        res.status(201).json(newfeed)

    } catch (erro){
        res.status(400).json({erro})
    }
})

router.post('/upload-feed', authtoken, uploadImagem('imagesfeed'));

router.get('/feed', authtoken,async(req,res)=>{
    try{
        const gfeed = await feed.find().select(" -userid -_id -__v");
        res.status(200).json(gfeed)

    }
    catch(erro){
        res.status(400).json({erro})
    }
})

router.delete('/feed', authtoken,async(req,res)=>{
    try{
        const id = req.query.id
        const deletefeed = await feed.findById(id);
        if (!deletefeed) {
            return res.status(400).send({ message: "feed não encontrado" })
        }
        if (deletefeed.userid.toString() !== req.usuario) {
            return res.status(400).send({ message: "você não tem permissão pra deletar esse feed" })
        }
        await feed.findByIdAndDelete(id)
        return res.status(200).send({ message: "feed deletado com sucesso" })
    }catch(erro){
        res.status(400).json({erro})
    }
})

export default router