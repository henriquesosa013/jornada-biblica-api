import { Router } from 'express'
import { authtoken } from '../middleware/tokenauth.js'
import adverts from '../models/adverts.js'
import isAdmin from '../middleware/isadm.js'
import uploadImagem from '../middleware/uploadimagem.js'
const router = Router()

router.post('/adverts', authtoken,isAdmin, async(req,res)=>{
    const newadverts = await adverts.create({
        title: req.body.title,
        photo: req.body.photo,
        description: req.body.description
    })
    res.status(201).json({menssage: "Criado com sucesso"})
});

router.post('/upload-file', authtoken, isAdmin, uploadImagem('images'));

router.get('/adverts', authtoken, isAdmin, async (req,res)=>{
    try{
        const search = await adverts.find()
        res.status(200).json(search)
    } catch(erro){
        res.status(400).json(erro)
    }
})

export default router