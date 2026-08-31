import request from 'supertest'
import mongoose from 'mongoose'
import app from '../../index.js'
import Bible from '../../models/bible.js'

describe('Rota da Bíblia - Testes de Integração', () => {

    beforeAll(async () => {
        await mongoose.connect(process.env.MONGO_URL)
    })

   beforeEach(async () => {
    await Bible.insertMany([
        {
            book: 'Genesis',
            chapter: 1,
            versiculo: 1,
            texto: 'No princípio criou Deus os céus e a terra.'
        },
        {
            book: 'Genesis',
            chapter: 1,
            versiculo: 2,
            texto: 'E a terra era sem forma e vazia.'
        },
        {
            book: 'Genesis',
            chapter: 2,
            versiculo: 1,
            texto: 'Assim foram acabados os céus e a terra.'
        },
        {
            book: 'Exodus',
            chapter: 1,
            versiculo: 1,
            texto: 'Estes são os nomes dos filhos de Israel.'
        }
    ])
})


    describe('GET /bible/books', () => {

        it('deve retornar todos os livros', async () => {

            const response = await request(app)
                .get('/bible/books')

            expect(response.status).toBe(200)
            expect(response.body).toEqual(
                expect.arrayContaining([
                    'Genesis',
                    'Exodus'
                ])
            )
        })
    })


    describe('GET /bible/chapters', () => {

        it('deve retornar os capítulos de um livro', async () => {

            const response = await request(app)
                .get('/bible/chapters')
                .query({
                    book: 'Genesis'
                })

            expect(response.status).toBe(200)
        })
    })


    describe('GET /bible/verses', () => {

        it('deve retornar os versículos de um capítulo', async () => {

            const response = await request(app)
                .get('/bible/verses')
                .query({
                    book: 'Genesis',
                    chapter: 1
                })

            expect(response.status).toBe(200)

            expect(response.body).toHaveLength(2)

            expect(response.body[0]).toHaveProperty('book', 'Genesis')
            expect(response.body[0]).toHaveProperty('chapter', 1)
        })
    })


    describe('GET /bible/verseday', () => {

        it('deve retornar um versículo aleatório', async () => {

            const response = await request(app)
                .get('/bible/verseday')

            expect(response.status).toBe(200)

            expect(response.body).toHaveProperty('book')
            expect(response.body).toHaveProperty('chapter')
            expect(response.body).toHaveProperty('versiculo')
            expect(response.body).toHaveProperty('texto')
        })
    })
    afterEach(async () => {
    await Bible.deleteMany({})
})

})