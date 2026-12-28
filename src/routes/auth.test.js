import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../app.js'
import { runMigrations } from '../db/migrate.js'
import { createTestPool, resetTestDatabase, TEST_DATABASE_URL } from '../test/db.js'
import { signToken } from '../services/tokens.js'

const jwtSecret = 'segredo-de-teste-com-mais-de-32-caracteres'
const corsOrigins = ['http://localhost:5173']
const validUser = { email: 'ana@exemplo.com', password: 'senha-segura-123' }

// Rounds baixos só nos testes, para o bcrypt não deixar a suíte lenta.
const buildApp = (db) => createApp({ db, corsOrigins, jwtSecret, bcryptRounds: 4 })

describe('validação (sem banco)', () => {
  // Estes casos falham antes de consultar o banco; se consultassem, o mock quebraria.
  const db = { query: vi.fn().mockRejectedValue(new Error('o banco não deveria ser consultado')) }
  const app = buildApp(db)

  it.each([
    [{ email: 'sem-arroba', password: validUser.password }],
    [{ email: 'a@b', password: validUser.password }],
    [{ email: '', password: validUser.password }],
    [{ email: 123, password: validUser.password }],
    [{ password: validUser.password }],
    [{}],
  ])('cadastro recusa e-mail inválido %j', async (body) => {
    const res = await request(app).post('/auth/register').send(body)

    expect(res.status).toBe(400)
    expect(res.body).toEqual({ message: 'Informe um e-mail válido.' })
  })

  it.each([['curta'], ['1234567'], [12345678], [undefined]])(
    'cadastro recusa senha inválida (%j)',
    async (password) => {
      const res = await request(app)
        .post('/auth/register')
        .send({ email: validUser.email, password })

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('senha')
    },
  )

  it('cadastro recusa senha acima de 72 bytes', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: validUser.email, password: 'a'.repeat(73) })

    expect(res.status).toBe(400)
    expect(res.body.message).toContain('72')
  })

  it('cadastro sem corpo responde 400, não 500', async () => {
    const res = await request(app).post('/auth/register')

    expect(res.status).toBe(400)
  })

  it.each([[{}], [{ email: validUser.email }], [{ password: 'x' }], [{ email: validUser.email, password: '' }]])(
    'login recusa dados incompletos %j',
    async (body) => {
      const res = await request(app).post('/auth/login').send(body)

      expect(res.status).toBe(400)
      expect(res.body).toEqual({ message: 'Informe e-mail e senha.' })
    },
  )

  it('rota protegida recusa chamada sem token', async () => {
    const res = await request(app).get('/auth/me')

    expect(res.status).toBe(401)
    expect(res.body).toEqual({ message: 'É preciso estar logado.' })
  })

  it.each([['Basic abc'], ['Bearer'], ['Bearer lixo.lixo.lixo'], ['abc']])(
    'rota protegida recusa o cabeçalho "%s"',
    async (header) => {
      const res = await request(app).get('/auth/me').set('Authorization', header)

      expect(res.status).toBe(401)
    },
  )

  it('rota protegida recusa token expirado', async () => {
    const token = signToken('user-1', { secret: jwtSecret, expiresIn: '-10s' })

    const res = await request(app).get('/auth/me').set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(401)
    expect(res.body).toEqual({ message: 'Sessão inválida ou expirada.' })
  })
})

describe.skipIf(!TEST_DATABASE_URL)('autenticação (com banco)', () => {
  let pool
  let app

  beforeAll(() => {
    pool = createTestPool()
    app = buildApp(pool)
  })

  beforeEach(async () => {
    await resetTestDatabase(pool)
    await runMigrations(pool)
  })

  afterAll(async () => {
    await pool.end()
  })

  const register = (body = validUser) => request(app).post('/auth/register').send(body)

  describe('POST /auth/register', () => {
    it('cria o usuário e devolve token e dados públicos', async () => {
      const res = await register()

      expect(res.status).toBe(201)
      expect(res.body.user).toEqual({ id: expect.any(String), email: validUser.email })
      expect(typeof res.body.token).toBe('string')
      expect(res.body).not.toHaveProperty('password_hash')
    })

    it('guarda um hash, nunca a senha', async () => {
      await register()

      const { rows } = await pool.query('SELECT password_hash FROM users')
      expect(rows[0].password_hash).not.toContain(validUser.password)
      expect(rows[0].password_hash).toMatch(/^\$2[aby]\$/)
    })

    it('normaliza o e-mail (espaços e maiúsculas)', async () => {
      const res = await register({ email: '  Ana@Exemplo.COM ', password: validUser.password })

      expect(res.status).toBe(201)
      expect(res.body.user.email).toBe('ana@exemplo.com')
    })

    it('recusa e-mail repetido, mesmo escrito com maiúsculas', async () => {
      await register()

      const res = await register({ email: 'ANA@exemplo.com', password: 'outra-senha-123' })

      expect(res.status).toBe(409)
      expect(res.body).toEqual({ message: 'Este e-mail já está cadastrado.' })
    })

    it('o token devolvido já abre a rota protegida', async () => {
      const { body } = await register()

      const res = await request(app).get('/auth/me').set('Authorization', `Bearer ${body.token}`)

      expect(res.status).toBe(200)
      expect(res.body).toEqual({ user: body.user })
    })
  })

  describe('POST /auth/login', () => {
    it('entra com e-mail e senha corretos', async () => {
      const created = await register()

      const res = await request(app).post('/auth/login').send(validUser)

      expect(res.status).toBe(200)
      expect(res.body.user).toEqual(created.body.user)
      expect(typeof res.body.token).toBe('string')
    })

    it('aceita o e-mail com outra capitalização', async () => {
      await register()

      const res = await request(app)
        .post('/auth/login')
        .send({ email: 'ANA@Exemplo.com', password: validUser.password })

      expect(res.status).toBe(200)
    })

    it('responde igual para senha errada e e-mail desconhecido', async () => {
      await register()

      const wrongPassword = await request(app)
        .post('/auth/login')
        .send({ email: validUser.email, password: 'senha-errada-123' })
      const unknownEmail = await request(app)
        .post('/auth/login')
        .send({ email: 'ninguem@exemplo.com', password: validUser.password })

      expect(wrongPassword.status).toBe(401)
      expect(unknownEmail.status).toBe(401)
      expect(wrongPassword.body).toEqual({ message: 'E-mail ou senha incorretos.' })
      expect(unknownEmail.body).toEqual(wrongPassword.body)
    })
  })

  describe('GET /auth/me', () => {
    it('recusa o token de um usuário que foi apagado', async () => {
      const { body } = await register()
      await pool.query('DELETE FROM users WHERE id = $1', [body.user.id])

      const res = await request(app).get('/auth/me').set('Authorization', `Bearer ${body.token}`)

      expect(res.status).toBe(401)
    })
  })
})