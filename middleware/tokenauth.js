import jwt from 'jsonwebtoken'
import User from '../models/user.js'

// Além do token, confere a conta: suspensa, apagada ou com a senha trocada depois do login não entra
export async function authtoken(req,res,next){
    const authHeader = req.headers.authorization

    if(!authHeader){
        return res.status(401).json({
            mensagem: 'Token não enviado'
        })
    }
    const token = authHeader.split(' ')[1]
    let decoded
    try{
       decoded = jwt.verify(token, process.env.JWT_SECRET)
    } catch {
        return res.status(400).json({
            mensagem: 'erro no token'
        })
    }

    try{
        const conta = await User.findById(decoded.id).select('suspensa senhaMudouEm')
        const senhaMudou = conta?.senhaMudouEm && decoded.iat * 1000 < conta.senhaMudouEm.getTime()
        if (!conta || conta.suspensa || senhaMudou) {
            return res.status(401).json({ mensagem: 'acesso encerrado' })
        }
    } catch {
        return res.status(500).json({ mensagem: 'erro ao conferir o acesso' })
    }
    req.usuario = decoded.id
    next()
}
