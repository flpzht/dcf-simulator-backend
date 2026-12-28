# API do Simulador de Valuation (DCF)

Back-end do [Simulador de Valuation (DCF)](https://dcf-simulator-frontend.vercel.app/). Cuida do que o navegador não deve fazer sozinho: cadastro e login de usuários e o armazenamento das análises que cada pessoa salva na nuvem.

O cálculo do DCF **não** roda aqui. Ele fica no front, em funções JavaScript puras e testáveis. Por isso a API valida só o formato básico dos dados e nunca o sentido financeiro das premissas.

Front-end: [dcf-simulator-frontend](https://github.com/flpzht/dcf-simulator-frontend).

## Stack

- Node.js 22.12 ou superior, JavaScript com módulos ES
- Express 5
- PostgreSQL, acessado com `pg` e SQL direto (sem ORM)
- Autenticação com `bcryptjs` (hash da senha) e `jsonwebtoken` (JWT)
- Testes com Vitest e Supertest, lint com ESLint

## Como rodar

### 1. Requisitos

- Node.js 22.12 ou superior
- PostgreSQL 16 ou superior, em execução

### 2. Banco de dados

No `psql`, como administrador (`postgres`), crie o usuário da aplicação e os dois bancos. Troque `SUA_SENHA` por uma senha só com letras e números (símbolos como `@`, `#` ou `/` quebram a URL de conexão).

```sql
CREATE ROLE dcf_app WITH LOGIN PASSWORD 'SUA_SENHA';
CREATE DATABASE dcf_simulator OWNER dcf_app;
CREATE DATABASE dcf_simulator_test OWNER dcf_app;
```

### 3. Variáveis de ambiente

```bash
cp .env.example .env
```

Edite o `.env`. O arquivo nunca vai para o Git.

| Variável | Obrigatória | Descrição |
|---|---|---|
| `DATABASE_URL` | sim | Conexão com o banco, no formato `postgres://usuario:senha@host:porta/banco`. |
| `JWT_SECRET` | sim | Segredo que assina os tokens. Mínimo de 32 caracteres, aleatório. |
| `PORT` | não | Porta da API. Padrão: `3001`. |
| `CORS_ORIGIN` | não | Endereços do front autorizados, separados por vírgula. Padrão: `http://localhost:5173`. |
| `JWT_EXPIRES_IN` | não | Validade do token. Padrão: `7d`. |
| `TEST_DATABASE_URL` | só nos testes | Banco usado pelos testes. O nome precisa terminar em `_test`. |

Para gerar um `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 4. Instalar, criar as tabelas e subir

```bash
npm install
npm run migrate
npm run dev
```

A API fica em `http://localhost:3001`. Teste com `curl http://localhost:3001/health`, que deve responder `{"status":"ok","database":"ok"}`.

## Publicação

A API publicada roda em `https://dcf-simulator-api.onrender.com`, com serviços de plano gratuito:

- **Render** (Web Service Node): build `npm install`, start `npm run start`, health check em `/health` e deploy automático a cada push na `main`.
- **Neon** (PostgreSQL): banco gerenciado, sem cartão e sem prazo de expiração.
- **Front-end** na Vercel, que aponta para a API pela variável `VITE_API_URL`.

Variáveis configuradas no Render (nunca no Git):

| Variável | Valor |
|---|---|
| `DATABASE_URL` | Conexão do Neon, terminada em `?sslmode=require`. Use o endereço direto, sem `-pooler` e sem `channel_binding`. |
| `JWT_SECRET` | Segredo aleatório gerado na própria plataforma. |
| `CORS_ORIGIN` | `https://dcf-simulator-frontend.vercel.app` |
| `NODE_VERSION` | `22` |

As migrations não rodam sozinhas no deploy. Para criar ou atualizar as tabelas no Neon, rode `npm run migrate` na sua máquina com `DATABASE_URL` apontando para o banco de produção (por exemplo, em uma variável de ambiente só daquele terminal).

**Plano gratuito:** o Render hiberna a API depois de cerca de 15 minutos sem requisições, e o primeiro acesso seguinte leva até 1 minuto. O front mostra um aviso quando a resposta demora mais de 4 segundos. O Neon também pausa o banco quando ocioso e volta sozinho na próxima conexão.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Sobe a API e reinicia ao salvar arquivos. |
| `npm start` | Sobe a API (uso em produção). |
| `npm run migrate` | Aplica as migrations que ainda não rodaram. |
| `npm test` | Roda os testes (`npm test -- --run` roda uma vez e sai). |
| `npm run lint` | Verifica o código com o ESLint. |

## Banco de dados

Duas tabelas, criadas por migrations numeradas em `src/db/migrations/`:

- **`users`**: `id` (uuid), `email` (único e sempre em minúsculas, garantido por um `CHECK`), `password_hash`, `created_at`.
- **`workspaces`**: `id` (uuid), `user_id` (apaga junto com o usuário), `name` (1 a 100 caracteres), `data` (`jsonb`), `created_at`, `updated_at`.

Cada linha de `workspaces` guarda uma **área de trabalho inteira** (empresa, os três cenários e o cenário ativo) como um único JSON, e não um cenário solto. Assim, abrir uma análise restaura tudo de uma vez e o back-end não precisa conhecer o modelo financeiro.

O comando `npm run migrate` roda cada arquivo `.sql` pendente dentro de uma transação e registra o nome na tabela `schema_migrations`. Se uma migration falhar, nada dela é aplicado nem registrado. Para mudar o esquema, crie um novo arquivo com o próximo número (por exemplo `003_...sql`); nunca edite um que já foi aplicado.

## API

Todas as respostas são JSON. Erros têm sempre o formato `{ "message": "..." }`, com a mensagem pronta para mostrar ao usuário.

### Saúde

| Método e rota | Resposta |
|---|---|
| `GET /health` | `200 {"status":"ok","database":"ok"}`, ou `503` se o banco não responder. |

### Autenticação

| Método e rota | Corpo | Resposta |
|---|---|---|
| `POST /auth/register` | `{ "email", "password" }` | `201 { "token", "user": { "id", "email" } }` |
| `POST /auth/login` | `{ "email", "password" }` | `200 { "token", "user": { "id", "email" } }` |
| `GET /auth/me` | (token) | `200 { "user": { "id", "email" } }` |

Regras: o e-mail é normalizado (espaços e maiúsculas); a senha tem de 8 caracteres a 72 bytes (limite do bcrypt). O login responde a mesma mensagem para senha errada e e-mail inexistente, e gasta o mesmo tempo nos dois casos, para não revelar quais e-mails têm conta.

### Áreas de trabalho

Todas exigem o cabeçalho `Authorization: Bearer <token>`. Cada usuário enxerga e altera só as suas. A de outro usuário responde `404`, nunca `403`, para não revelar que existe.

| Método e rota | Corpo | Resposta |
|---|---|---|
| `GET /workspaces` | | `200 { "workspaces": [{ id, name, createdAt, updatedAt }] }`, da mais recente para a mais antiga, sem os dados. |
| `POST /workspaces` | `{ "name", "data" }` | `201 { "workspace": { id, name, data, createdAt, updatedAt } }` |
| `GET /workspaces/:id` | | `200 { "workspace": { ... } }` |
| `PUT /workspaces/:id` | `{ "name", "data" }` | `200 { "workspace": { ... } }` |
| `DELETE /workspaces/:id` | | `204` |

Validações: `name` de 1 a 100 caracteres (sem os espaços das pontas); `data` precisa ser um objeto com `version` inteiro e até 200 KB; limite de 50 áreas de trabalho por usuário (`409` ao passar); corpo da requisição acima de 256 KB responde `413`.

### Códigos de erro

| Status | Quando |
|---|---|
| `400` | Dados inválidos ou JSON malformado. |
| `401` | Sem token, token inválido ou expirado, ou e-mail e senha incorretos. |
| `404` | Rota ou recurso inexistente (ou de outro usuário). |
| `409` | E-mail já cadastrado, ou limite de áreas de trabalho atingido. |
| `413` | Corpo da requisição grande demais. |
| `500` | Erro interno. O detalhe vai para o log, nunca para o cliente. |

## Estrutura

```
src/
  server.js          sobe o servidor e fecha o banco ao receber SIGINT/SIGTERM
  app.js             monta o Express (recebe as dependências de fora)
  config.js          lê e valida as variáveis de ambiente
  routes/            rotas: health, auth, workspaces
  controllers/       ligam a requisição ao serviço
  services/          regras de negócio: authService, workspaceService, tokens
  middlewares/       requireAuth, errorHandler, notFound
  errors/            AppError e subclasses (400, 401, 403, 404, 409)
  db/                pool, migrations (.sql) e o executor de migrations
  test/              apoio aos testes de banco
```

## Testes

```bash
npm test -- --run
```

Os testes de rotas que não tocam no banco rodam sempre. Os que usam o PostgreSQL (migrations, esquema, autenticação e áreas de trabalho) só rodam se `TEST_DATABASE_URL` estiver definida. A cada execução eles **apagam tudo** do banco de testes, então o código recusa qualquer banco cujo nome não termine em `_test`, para um engano de configuração nunca atingir o banco de desenvolvimento.

## Decisões e segurança

- **Token no cabeçalho `Authorization`** (e não em cookie): funciona com o front e a API em domínios diferentes, sem depender de cookies de terceiros. A evolução natural, com front e API sob o mesmo domínio, é um cookie `httpOnly`, que o JavaScript não consegue ler.
- **Senhas** guardadas só como hash bcrypt. O JWT usa HS256 e a verificação aceita apenas esse algoritmo (tokens sem assinatura são recusados).
- **SQL parametrizado** em toda consulta, e toda consulta de áreas de trabalho filtra pelo usuário do token.
- **Erros esperados** viram mensagens claras; qualquer outro vira `500` genérico, sem vazar detalhes internos.
- **Conexão com o banco**: o pool registra erros de conexão em vez de derrubar o processo se o banco cair.
- **Segredos** ficam só no `.env`, que está no `.gitignore`.

## Próximos passos

- Limite de tentativas de login (rate limiting).
- Rotas para dados de mercado de empresas listadas, usadas pelo front nas próximas fases.