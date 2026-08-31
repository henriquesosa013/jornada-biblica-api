import request from 'supertest'
import app from '../../index.js'
import User from '../../models/user.js'
import bcrypt from 'bcrypt'

describe('POST /login', () => {

    beforeAll(async () => {
        const senhaHash = await bcrypt.hash('senha123', 10)

        await User.create({
            name: "teste",
            email: 'teste123@gmail.com',
            password: senhaHash
        })
    })

    test('retorna um token quando login é válido', async () => {

        const resposta = await request(app)
            .post('/login')
            .send({
                name: "teste",
                email: 'teste123@gmail.com',
                password: 'senha123'
            })

        expect(resposta.status).toBe(200)
        expect(resposta.body).toHaveProperty('token')
    })

    test('400 quando a senha esta incorreta', async () => {
        const resposta = await request(app)
            .post('/login')
            .send({
                name: "teste",
                email: 'teste123@gmail.com',
                password: 'senhaerrada'
            })

        expect(resposta.status).toBe(400)
        expect(resposta.body).toBe('senha incorreta')
    })

    afterAll(async () => { await User.deleteOne({ email: 'teste123@gmail.com' }) })
})

describe('GET /users/me', () => {
    let token;

    beforeAll(async () => {
        const senhaHash = await bcrypt.hash('senha123', 10)
        await User.create({
            name: "teste",
            email: 'teste123@gmail.com',
            password: senhaHash
        })

        const resposta = await request(app)
            .post('/login')
            .send({
                name: 'teste',
                email: 'teste123@gmail.com',
                password: 'senha123'
            });
        token = resposta.body.token;
    });

    test('retorna o body com as informações a partir do token', async () => {
        const teste = await request(app)
            .get('/users/me')
            .set('Authorization', `Bearer ${token}`);

        expect(teste.status).toBe(200);
    });

    afterAll(async () => {
        await User.deleteOne({ email: 'teste123@gmail.com' })
    });
});