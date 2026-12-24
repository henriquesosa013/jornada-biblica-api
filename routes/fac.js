import { Router } from 'express'
import { authtoken } from '../middleware/tokenauth.js'
import isAdmin from '../middleware/isadm.js'
import facs from '../models/facs.js'
import { avisar } from '../models/notifications.js'
const router = Router()

router.post('/fac', authtoken, async (req,res)=>{
    try{
        const newfac = await facs.create({
        userid: req.usuario,
        title: req.body.title,
        description: req.body.description
    }); res.status(201).send({menssage: "Criado com sucesso espere a resposta"})
    } catch (erro) {
        res.status(400).send({menssage: "Erro ao criar", erro})
    }
})

router.put('/fac', authtoken, async (req, res) => {
    try {
        const userid = req.usuario
        const idquestion = await facs.findById(req.query.id)
        if (!idquestion) {
            return res.status(404).send({
                message: "não encontrado"
            })
        }

        if (idquestion.userid.toString() !== userid) {
            return res.status(403).send({
                message: "você não tem permissão pra editar essa dúvida"
            })
        }

        // mudar a pergunta depois da resposta deixaria a resposta sem sentido
        if (idquestion.answer) {
            return res.status(400).send({
                message: "essa dúvida já foi respondida"
            })
        }

        idquestion.title = req.body.title
        idquestion.description = req.body.description
        await idquestion.save()

        res.status(200).send({
            message: "FAQ atualizada com sucesso",
            fac: idquestion
        })

    } catch (erro) {
    console.log(erro)
    res.status(400).send({
        message: "Erro ao atualizar"
    })
}
})

router.get('/fac', authtoken,async (req,res)=>{
    try{
        const userid = req.usuario
        const facsearch = await facs.find({userid: userid}).sort({ createdAt: -1 });
        res.status(200).send(facsearch)}
    catch {
        res.status(400).send("Nenhum fac encontrado")
    }
})

router.get('/fac/submites',authtoken,isAdmin,async(req,res)=>{
    try{
        const facadmsearch = await facs.find().sort({ createdAt: -1 }).populate('userid', 'name').lean();
        res.status(200).send(facadmsearch.map((f) => ({
            ...f, userid: f.userid?._id ?? null, autor: f.userid?.name ?? null
        })))
    } catch {
        res.status(400).send("Algo deu errado")
    }
})

// O administrador responde (ou corrige a resposta) e a pessoa recebe um aviso
router.put('/fac/answer', authtoken, isAdmin, async (req, res) => {
    try {
        const answer = typeof req.body.answer === 'string' ? req.body.answer.trim() : ''
        if (!answer) {
            return res.status(400).send({ message: "escreva a resposta" })
        }
        const duvida = await facs.findById(req.query.id)
        if (!duvida) {
            return res.status(404).send({ message: "não encontrado" })
        }
        const primeira = !duvida.answer
        duvida.answer = answer
        duvida.answeredAt = new Date()
        await duvida.save()
        if (primeira) {
            await avisar({
                de: req.usuario,
                para: duvida.userid,
                tipo: 'duvida',
                title: "Sua dúvida foi respondida",
                description: `Já há uma resposta para: ${duvida.title}`
            })
        }
        res.status(200).send({ message: "resposta enviada", fac: duvida })
    } catch (erro) {
        console.log(erro)
        res.status(400).send({ message: "Erro ao responder" })
    }
})

export default router