import { Router } from 'express'
import { createHmac, randomInt, timingSafeEqual } from 'crypto'
import { register } from '../middleware/functionAuth.js'
import PasswordResets from '../models/passwordResets.js'
import User from '../models/user.js'
import { acharPorEmail } from '../src/contas.js'
import { emailConfigurado, enviarEmail } from '../src/email.js'
const router = Router()

const VALIDADE_MIN = 15
const ESPERA_MS = 60 * 1000
const MAX_TENTATIVAS = 5
const MAX_ENVIOS_NO_DIA = 5

const resumoDo = (userid, codigo) =>
    createHmac('sha256', process.env.JWT_SECRET).update(`senha:${userid}:${codigo}`).digest('hex')

async function mandarCodigo(usuario) {
    const agora = new Date()
    const userid = usuario._id
    await PasswordResets.updateOne({ userid }, { $setOnInsert: { userid } }, { upsert: true })
    const codigo = String(randomInt(1_000_000)).padStart(6, '0')
    // Condição e gravação juntas: vários pedidos ao mesmo tempo mandam um e-mail só
    const { modifiedCount } = await PasswordResets.updateOne(
        {
            userid,
            enviosNoDia: { $lt: MAX_ENVIOS_NO_DIA },
            $or: [{ enviadoEm: null }, { enviadoEm: { $lt: new Date(agora - ESPERA_MS) } }]
        },
        {
            $set: {
                codigo: resumoDo(userid, codigo),
                validoAte: new Date(agora.getTime() + VALIDADE_MIN * 60 * 1000),
                tentativas: 0,
                enviadoEm: agora
            },
            $inc: { enviosNoDia: 1 }
        }
    )
    if (!modifiedCount) return
    await enviarEmail({
        para: usuario.email,
        assunto: `${codigo} é o seu código da Jornada Bíblica`,
        texto: [
            `Olá, ${usuario.name}!`,
            '',
            `Seu código para criar uma senha nova é: ${codigo}`,
            `Ele vale por ${VALIDADE_MIN} minutos.`,
            '',
            'Se você não pediu, ignore este e-mail: sua senha continua a mesma. Não passe o código a ninguém.'
        ].join('\n')
    })
}

// Responde igual exista ou não a conta, e sem esperar o envio: o tempo também não conta nada
router.post('/password/forgot', async (req,res)=>{
    if (!emailConfigurado()) {
        return res.status(503).json({ message: "o envio de e-mail não está configurado" })
    }
    const email = req.body?.email
    if (typeof email !== 'string' || !email.includes('@')) {
        return res.status(400).json({ message: "informe o e-mail" })
    }
    res.status(200).json({ message: "se houver uma conta com esse e-mail, o código foi enviado" })
    try{
        const usuario = await acharPorEmail(email)
        if (usuario) await mandarCodigo(usuario)
    } catch (erro) {
        console.log("erro ao enviar o código de senha:", erro.message)
    }
})

router.post('/password/reset', async (req,res)=>{
    const recusar = () => res.status(400).json({ erro: "código inválido ou vencido" })
    try{
        const email = req.body.email
        const codigo = req.body.codigo
        const password = req.body.password
        if (typeof password !== 'string' || password.trim() === '') {
            return res.status(400).json({ erro: "informe a senha nova" })
        }
        if (typeof codigo !== 'string' || !/^\d{6}$/.test(codigo)) return recusar()
        const usuario = await acharPorEmail(email)
        if (!usuario) return recusar()

        // A tentativa é contada antes de conferir: chutes simultâneos também gastam
        const pedido = await PasswordResets.findOneAndUpdate(
            {
                userid: usuario._id,
                codigo: { $ne: null },
                validoAte: { $gt: new Date() },
                tentativas: { $lt: MAX_TENTATIVAS }
            },
            { $inc: { tentativas: 1 } }
        )
        if (!pedido) return recusar()
        const certo = timingSafeEqual(
            Buffer.from(pedido.codigo), Buffer.from(resumoDo(usuario._id, codigo))
        )
        if (!certo) return recusar()

        const hash = await register(password)
        // O código serve uma vez só
        const { modifiedCount } = await PasswordResets.updateOne(
            { _id: pedido._id, codigo: pedido.codigo }, { $set: { codigo: null } }
        )
        if (!modifiedCount) return recusar()
        // Quem estava com a conta aberta em outro aparelho precisa entrar de novo. O token só guarda
        // segundos inteiros, então a data também.
        const senhaMudouEm = new Date(Math.floor(Date.now() / 1000) * 1000)
        await User.updateOne({ _id: usuario._id }, { $set: { password: hash, senhaMudouEm } })
        res.status(200).json({ message: "senha trocada" })
    } catch (erro) {
        console.log("erro ao trocar a senha", erro)
        res.status(500).json({ erro: "erro ao trocar a senha" })
    }
})

export default router
