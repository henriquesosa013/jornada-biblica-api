# 📖 API Jornada Bíblica 🎮
API REST desenvolvida em Node.js + Express para o jogo "Jornada Bíblica" . A API oferece autenticação com JWT, leitura de textos bíblicos, sistema de quiz/perguntas com pontuação e ranking, batalhas entre jogadores, upload de mídias, notificações, suporte FAC, rede social entre usuários e feed da comunidade.
---
## 🚀 Tecnologias Utilizadas
* **Runtime:** Node.js (ES Modules)
* **Framework Web:** Express.js
* **ODM:** Mongoose
* **Banco de Dados:** MongoDB Atlas
* **Autenticação:** JSON Web Token (JWT)
* **Uploads:** Multer
* **Documentação:** Swagger UI (OpenAPI/Swagger 2.0)
* **Deploy:** Render
---
## 📜 Documentação Interativa (Swagger UI)
A API possui documentação completa e testável via **Swagger UI**. Você pode testar todas as rotas diretamente pelo navegador.
* 🌐 **Documentação em Produção (Render):** https://jornada-biblica-api.onrender.com/api-docs/
* 💻 **Documentação Local:** `http://localhost:<PORTA>/api-docs/` (conforme definido no `.env`)
---
## ✨ Funcionalidades da API
### 🔐 Autenticação & Usuários
* `POST /register` - Cadastro de novos usuários com criptografia de senha.
* `POST /login` - Autenticação de usuário e geração de Token JWT.
* `GET /users/me` - Consulta do perfil do usuário autenticado (requer login).
* `DELETE /users/me` - Apaga a própria conta e tudo o que é dela (pede a senha no corpo: `password`).
* `POST /password/forgot` & `POST /password/reset` - Esqueci minha senha: envia um código por e-mail (vale 15 minutos) e troca a senha.
### 🛡️ Segurança da Comunidade
* Limites (resposta 429): 5 senhas erradas em 15 minutos por aparelho (30 por conta), 10 publicações e 5 fotos por dia por pessoa.
* `POST /blocks`, `GET /blocks`, `DELETE /blocks` - Bloqueia, lista e desbloqueia pessoas. Vale para os dois lados.
* `POST /feed/report` - Denuncia uma publicação. Com 3 denúncias ela some do feed até um administrador conferir.
### 🧭 Painel do Administrador
* `GET /admin/summary` - Números do site e o que espera por resposta.
* `GET /admin/reports` & `PUT /admin/reports/keep` - Publicações denunciadas; manter no feed (para apagar: `DELETE /feed`).
* `GET /admin/users` & `PUT /admin/users/suspend` - Procura de contas; suspender e liberar.
* `GET`, `POST`, `PUT` & `DELETE /admin/questions` - Perguntas do quiz.

Nenhuma rota torna alguém administrador. Isso só se faz no banco de dados: na coleção `users`, coloque `isadm: true` na conta da pessoa.
### 📖 Bíblia Sagrada
* `GET /bible/books` - Listagem de todos os livros da Bíblia.
* `GET /bible/chapters?book=Gênesis` - Listagem dos capítulos de um livro específico.
* `GET /bible/verses?book=Gênesis&chapter=1` - Leitura dos versículos de um capítulo.
* `GET /bible/verseday` - Um versículo sorteado de uma lista escolhida (`src/versiculos.js`).
### 🎯 Perguntas, Respostas & Ranking
* `GET /questions` - Busca de perguntas do jogo (requer login).
* `POST /questions/answer` - Envio de resposta do usuário com validação de acerto.
* `GET /ranking` - Ranking dos jogadores com mais acertos.
### ⚔️ Batalhas & Anúncios
* `POST /battle` - Registro de partidas/batalhas de um jogador.
* `POST /battles` - Desafia um amigo (5 perguntas iguais, até 2 minutos em cada, 3 dias de prazo).
* `GET /battles` - Placar e batalhas da pessoa.
* `POST /battles/:id/next` & `POST /battles/:id/answer` - Abre a próxima pergunta e envia a resposta.
* `DELETE /battles/:id` - Recusa ou cancela um desafio que ainda não começou.
* `POST /adverts` & `GET /adverts` - Criação e listagem de anúncios na plataforma.
* `POST /upload-file` - Upload de fotos e arquivos de mídia.
### 🙋 FAC (Fale Conosco)
* `POST /fac` & `PUT /fac` - Criação e edição da própria dúvida (até ser respondida).
* `PUT /fac/answer` - Resposta a uma dúvida (Administrador).
* `GET /fac` & `GET /fac/submites` - As próprias dúvidas e as de todos (Administrador).
### 👥 Rede Social & Feed
* `GET /users/search?name=ana` - Busca de pessoas pelo nome.
* `GET /friends` - Amigos, pedidos recebidos e pedidos enviados.
* `POST /socialnetwork` - Envia um pedido de amizade; `PUT` aceita; `DELETE` recusa, cancela ou desfaz.
* `GET /socialnetwork`, `GET /socialnetworkALL` - Listagem das conexões.
* `POST /feed`, `GET /feed`, `DELETE /feed` - Criação, listagem e remoção de postagens no feed.
* `POST /upload-feed` & `GET /feed/photo/:filename` - Envio e exibição das fotos do feed.
### 🔔 Notificações & Relatórios
* `POST`, `PUT` & `DELETE /notifications` - Avisos para todos (Administrador).
* `GET /notifications`, `GET /notifications/unread`, `PUT /notifications/seen` - Avisos da pessoa, quantidade de novos e marcar como vistos.
* `GET /report/*` - Relatórios do sistema para administradores.
---
## 🛠️ Como Executar o Projeto Localmente
### Pré-requisitos
* Node.js v18+ instalado
* Conta/instância no MongoDB Atlas
### 1. Clonar o Repositório
```bash
git clone https://github.com/henriquesosa013/api-jornada-biblica.git
cd api-jornada-biblica
```
### 2. Instalar as Dependências
```bash
npm install
```
### 3. Configurar as Variáveis de Ambiente
Crie um arquivo `.env` na raiz do projeto contendo:
```env
MONGO_URL="mongodb+srv://usuario:senha@cluster.mongodb.net/sua_database"
JWT_SECRET="sua_chave_secreta_jwt"
JWT_EXPIRES_IN="7d"
PORT="SUA_PORTA"
# Endereços do site que podem usar a API, separados por vírgula
CORS_ORIGINS="http://localhost:5173"
# E-mail do "Esqueci minha senha", enviado pelo Brevo (https://www.brevo.com)
BREVO_API_KEY="sua_chave_do_brevo"
EMAIL_REMETENTE="endereco_cadastrado_como_remetente_no_brevo"
# Só no seu computador: escreve o e-mail no terminal em vez de enviar
# EMAIL_TESTE="console"
```
### 4. Iniciar o Servidor
```bash
npm run start
```
O servidor estará rodando na porta configurada no seu `.env` e a documentação do Swagger estará acessível em `http://localhost:<PORTA>/api-docs/`.
