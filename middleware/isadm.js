import User from '../models/user.js'

// Usar sempre depois do authtoken, que preenche req.usuario
export default async function isAdmin(req, res, next) {
    try {
        const usuario = await User.findById(req.usuario).select('isadm')

        if (!usuario?.isadm) {
            return res.status(403).send({ message: "Acesso restrito a administradores" });
        }
    } catch {
        return res.status(500).send({ message: "Erro ao verificar permissão" });
    }

    next();
}
