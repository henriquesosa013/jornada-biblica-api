import multer from 'multer'
import fs from 'fs/promises'
import path from 'path'
import { randomUUID } from 'crypto'

const TAMANHO_MAXIMO = 5 * 1024 * 1024

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: TAMANHO_MAXIMO, files: 1 }
}).single("file")

// Olha o começo do conteúdo: o nome e o tipo informados por quem envia podem ser falsos
function extensaoDaImagem(buffer) {
    const texto = (inicio, fim) => buffer.toString('latin1', inicio, fim)
    if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) return '.jpg'
    if (texto(0, 8) === '\x89PNG\r\n\x1a\n') return '.png'
    if (texto(0, 4) === 'RIFF' && texto(8, 12) === 'WEBP') return '.webp'
    return null
}

// Recebe a imagem do campo "file" e guarda na pasta indicada
export default function uploadImagem(pasta) {
    return (req, res) => {
        upload(req, res, async (err) => {
            try {
                if (err?.code === 'LIMIT_FILE_SIZE') {
                    return res.status(400).send({ message: "A imagem deve ter no máximo 5 MB" })
                }
                if (err) {
                    return res.status(400).send({ message: "Envio inválido: mande uma imagem no campo file" })
                }
                if (!req.file) {
                    return res.status(400).send({ message: "Nenhum arquivo enviado" })
                }
                const extensao = extensaoDaImagem(req.file.buffer)
                if (!extensao) {
                    return res.status(400).send({ message: "Envie uma imagem JPG, PNG ou WEBP" })
                }

                const filename = Date.now() + "-" + randomUUID() + extensao
                await fs.mkdir(pasta, { recursive: true })
                await fs.writeFile(path.join(pasta, filename), req.file.buffer)
                return res.status(200).send({ menssage: "upload feito", filename })
            } catch (erro) {
                console.log("erro ao guardar imagem", erro)
                return res.status(500).send({ message: "Erro ao guardar a imagem" })
            }
        })
    }
}
