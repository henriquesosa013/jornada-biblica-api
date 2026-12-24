import { Router } from 'express'
import { register,login } from '../middleware/functionAuth.js'
import  User from '../models/user.js'
import jwt from 'jsonwebtoken'
import { authtoken } from '../middleware/tokenauth.js'
import { normalizarEmail, acharPorEmail, semDiferenciarMaiusculas } from '../src/contas.js'
const router = Router()

const preenchido = (valor) => typeof valor === 'string' && valor.trim() !== ''

router.post('/register',async (req,res)=>{
    try{
        const email = normalizarEmail(req.body.email)
        if (!email || !preenchido(req.body.name) || !preenchido(req.body.password)) {
            return res.status(400).json({erro: "preencha nome, e-mail e senha"})
        }
        const hashpassword = await register(req.body.password)
        const userexist = await User.findOne({ email }).collation(semDiferenciarMaiusculas)
        if (userexist){
            return res.status(400).json({erro: "usuario ja existe"})
        }

        const novousuario = await User.create({
            name: req.body.name,
            email,
            password: hashpassword
        })
        // a senha nunca volta na resposta
        res.status(201).json({ name: novousuario.name, email: novousuario.email })
    } catch(erro){
        // dois cadastros iguais ao mesmo tempo
        if (erro.code === 11000) return res.status(400).json({erro: "usuario ja existe"})
        console.log("erro ao criar usuario", erro)
        res.status(500).json({erro: "erro ao criar usuario"})
    }
})

router.post('/login', async (req,res)=>{
    try{
        const usuario = await acharPorEmail(req.body.email)

        if (!usuario){
            return res.status(404).json({ erro: "usuario nao encontrado" })
        }
        if (typeof req.body.password !== 'string') {
            return res.status(400).json("senha incorreta");
        }

        const senhacorreta = await login ( req.body.password, usuario.password)

        if (!senhacorreta){
            return res.status(400).json("senha incorreta");
        }
        // só depois da senha certa: ninguém descobre por aqui que a conta de outra pessoa foi suspensa
        if (usuario.suspensa) {
            return res.status(403).json({ erro: "conta suspensa" })
        }

        const token = jwt.sign({ id: usuario.id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN })
        return res.json ({ token })
    } catch(erro) {
        console.log("erro ao entrar", erro)
        res.status(500).json({ erro: "erro ao entrar" })
    }
})

router.get('/users/me', authtoken , async (req,res)=>{
    const usuario = await User.findById(req.usuario).select('-password')
    return res.status(200).json(usuario)
})

export default router
