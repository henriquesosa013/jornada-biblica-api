
import { Router } from 'express'
import Bible from '../models/bible.js'
import { naOrdemDaBiblia } from '../src/livros.js'
import { VERSICULOS } from '../src/versiculos.js'
const router = Router()

router.get('/bible/books', async (req,res)=>{
    try{
       const allbooks = await Bible.distinct("book")
       res.status(200).json(naOrdemDaBiblia(allbooks))
    }
    catch(erro){
        return res.status(400).json(erro)
    }
})

router.get('/bible/chapters', async (req,res) =>{
    try{
        const book = req.query.book
        const allchapters = await Bible.distinct("chapter", { book })
        res.status(200).json(allchapters)

    } catch (erro) {
        return res.status(400).json(erro)
    }
})

router.get('/bible/verses', async (req,res) =>{
    try{
        const book = req.query.book
        const chapter = req.query.chapter
        const allverses = await Bible.find({ book, chapter: Number(chapter)})
        res.status(200).json(allverses)
    } catch (erro){
        return res.status(400).json(erro)
    }
})

router.get('/bible/verseday', async (req,res) =>{
    try{
        const escolhido = await Bible.findOne(VERSICULOS[Math.floor(Math.random() * VERSICULOS.length)])
        if (escolhido) return res.status(200).json(escolhido)
        // o banco não tem o versículo escolhido (outra tradução, por exemplo): serve qualquer um
        const total = await Bible.countDocuments()
        const aleatoryposition = Math.floor(Math.random() * total)
        const result = await Bible.findOne({}).skip(aleatoryposition)
        res.status(200).json(result)
    } catch (erro) {
        res.status(400).json(erro)
    }
})

export default router