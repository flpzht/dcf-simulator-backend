import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../app.js'
import { runMigrations } from '../db/migrate.js'
import { signToken } from '../services/tokens.js'
import { createTestPool, resetTestDatabase, TEST_DATABASE_URL } from '../test/db.js'

const jwtSecret = 'segredo-de-teste-com-mais-de-32-caracteres'
const corsOrigins = ['http://localhost:5173']
const SOME_UUID = '00000000-0000-4000-8000-000000000000'
const validData = { version: 1, activeId: 'base', scenarios: { base: { wacc: 0.13 } } }

const buildApp = (db) => createApp({ db, corsOrigins, jwtSecret, bcryptRounds: 4 })
const tokenFor = (userId) => signToken(userId, { secret: jwtSecret, expiresIn: '1h' })

describe('áreas de trabalho: acesso e validação (sem banco)', () => {
  // Estes casos falham antes de consultar o banco; se consultassem, o mock quebraria.
  const db = { query: vi.fn().mockRejectedValue(new Error('o banco não deveria ser consultado')) }
  const app = buildApp(db)
  const auth = { Authorization: `Bearer ${tokenFor(SOME_UUID)}` }

  it.each([
    ['get', '/workspaces'],
    ['post', '/workspaces'],
    ['get', `/workspaces/${SOME_UUID}`],
    ['put', `/workspaces/${SOME_UUID}`],
    ['delete', `/workspaces/${SOME_UUID}`],
  ])('%s %s exige login', async (method, path) => {
    const res = await request(app)[method](path)

    expect(res.status).toBe(401)
    expect(res.body).toEqual({ message: 'É preciso estar logado.' })
  })

  it.each([
    ['get'],
    ['put'],
    ['delete'],
  ])('%s com id que não é UUID responde 404', async (method) => {
    const res = await request(app)[method]('/workspaces/123').set(auth).send({})

    expect(res.status).toBe(404)
    expect(res.body).toEqual({ message: 'Área de trabalho não encontrada.' })
  })

  it.each([[''], ['   '], [undefined], [42], ['a'.repeat(101)]])(
    'criação recusa o nome %j',
    async (name) => {
      const res = await request(app).post('/workspaces').set(auth).send({ name, data: validData })

      expect(res.status).toBe(400)
      expect(res.body.message).toContain('nome')
    },
  )

  it.each([
    [undefined],
    [null],
    ['texto'],
    [[1, 2]],
    [{}],
    [{ version: 'um' }],
    [{ version: 0 }],
    [{ version: 1.5 }],
  ])('criação recusa os dados %j', async (data) => {
    const res = await request(app).post('/workspaces').set(auth).send({ name: 'Teste', data })

    expect(res.status).toBe(400)
    expect(res.body.message).toContain('dados')
  })

  it('criação recusa dados acima de 200 KB', async () => {
    const data = { version: 1, notes: 'x'.repeat(200_001) }

    const res = await request(app).post('/workspaces').set(auth).send({ name: 'Grande', data })

    expect(res.status).toBe(400)
    expect(res.body.message).toContain('grandes demais')
  })

  it('recusa um corpo acima do limite da requisição com 413', async () => {
    const res = await request(app)
      .post('/workspaces')
      .set(auth)
      .send({ name: 'Enorme', data: { version: 1, notes: 'x'.repeat(300_000) } })

    expect(res.status).toBe(413)
    expect(res.body).toEqual({ message: 'O corpo da requisição é grande demais.' })
  })

  it('criação sem corpo responde 400, não 500', async () => {
    const res = await request(app).post('/workspaces').set(auth)

    expect(res.status).toBe(400)
  })

  it('atualização também valida o nome e os dados', async () => {
    const res = await request(app)
      .put(`/workspaces/${SOME_UUID}`)
      .set(auth)
      .send({ name: '', data: validData })

    expect(res.status).toBe(400)
  })
})

describe.skipIf(!TEST_DATABASE_URL)('áreas de trabalho (com banco)', () => {
  let pool
  let app
  let ana
  let beto

  beforeAll(() => {
    pool = createTestPool()
    app = buildApp(pool)
  })

  beforeEach(async () => {
    await resetTestDatabase(pool)
    await runMigrations(pool)
    ana = await createUser('ana@exemplo.com')
    beto = await createUser('beto@exemplo.com')
  })

  afterAll(async () => {
    await pool.end()
  })

  async function createUser(email) {
    const { rows } = await pool.query(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id',
      [email, 'hash-de-teste'],
    )
    return { id: rows[0].id, headers: { Authorization: `Bearer ${tokenFor(rows[0].id)}` } }
  }

  const create = (user, name = 'Varejista', data = validData) =>
    request(app).post('/workspaces').set(user.headers).send({ name, data })

  describe('POST /workspaces', () => {
    it('cria e devolve a área de trabalho completa', async () => {
      const res = await create(ana, '  Varejista SA  ')

      expect(res.status).toBe(201)
      expect(res.body.workspace).toEqual({
        id: expect.any(String),
        name: 'Varejista SA',
        data: validData,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      })
    })

    it('grava a área de trabalho para o dono do token', async () => {
      const { body } = await create(ana)

      const { rows } = await pool.query('SELECT user_id FROM workspaces WHERE id = $1', [
        body.workspace.id,
      ])
      expect(rows[0].user_id).toBe(ana.id)
    })

    it('recusa a 51ª área de trabalho do mesmo usuário', async () => {
      await pool.query(
        `INSERT INTO workspaces (user_id, name, data)
         SELECT $1, 'Área ' || n, '{"version":1}'::jsonb FROM generate_series(1, 50) AS n`,
        [ana.id],
      )

      const res = await create(ana)

      expect(res.status).toBe(409)
      expect(res.body.message).toContain('Limite de 50')
      expect((await create(beto)).status).toBe(201)
    })

    it('responde 401 se o usuário do token foi apagado', async () => {
      await pool.query('DELETE FROM users WHERE id = $1', [ana.id])

      const res = await create(ana)

      expect(res.status).toBe(401)
    })
  })

  describe('GET /workspaces', () => {
    it('lista só as minhas, da mais recente para a mais antiga, sem os dados', async () => {
      const first = await create(ana, 'Primeira')
      await create(ana, 'Segunda')
      await create(beto, 'Do Beto')
      await request(app)
        .put(`/workspaces/${first.body.workspace.id}`)
        .set(ana.headers)
        .send({ name: 'Primeira', data: validData })

      const res = await request(app).get('/workspaces').set(ana.headers)

      expect(res.status).toBe(200)
      expect(res.body.workspaces.map((w) => w.name)).toEqual(['Primeira', 'Segunda'])
      expect(res.body.workspaces[0]).not.toHaveProperty('data')
    })

    it('devolve lista vazia para quem ainda não salvou nada', async () => {
      const res = await request(app).get('/workspaces').set(ana.headers)

      expect(res.body).toEqual({ workspaces: [] })
    })
  })

  describe('GET /workspaces/:id', () => {
    it('abre uma área de trabalho minha com os dados', async () => {
      const { body } = await create(ana)

      const res = await request(app).get(`/workspaces/${body.workspace.id}`).set(ana.headers)

      expect(res.status).toBe(200)
      expect(res.body.workspace.data).toEqual(validData)
    })

    it('responde 404 para a área de trabalho de outro usuário', async () => {
      const { body } = await create(ana)

      const res = await request(app).get(`/workspaces/${body.workspace.id}`).set(beto.headers)

      expect(res.status).toBe(404)
    })

    it('responde 404 para um id que não existe', async () => {
      const res = await request(app).get(`/workspaces/${SOME_UUID}`).set(ana.headers)

      expect(res.status).toBe(404)
    })
  })

  describe('PUT /workspaces/:id', () => {
    it('atualiza nome e dados e renova a data de atualização', async () => {
      const { body } = await create(ana, 'Antigo')
      const newData = { version: 1, activeId: 'optimistic' }

      const res = await request(app)
        .put(`/workspaces/${body.workspace.id}`)
        .set(ana.headers)
        .send({ name: 'Novo', data: newData })

      expect(res.status).toBe(200)
      expect(res.body.workspace).toMatchObject({ id: body.workspace.id, name: 'Novo', data: newData })
      expect(res.body.workspace.createdAt).toBe(body.workspace.createdAt)
      expect(new Date(res.body.workspace.updatedAt).getTime()).toBeGreaterThan(
        new Date(body.workspace.updatedAt).getTime(),
      )
    })

    it('não deixa alterar a área de trabalho de outro usuário', async () => {
      const { body } = await create(ana, 'Da Ana')

      const res = await request(app)
        .put(`/workspaces/${body.workspace.id}`)
        .set(beto.headers)
        .send({ name: 'Invadida', data: validData })

      expect(res.status).toBe(404)
      const { rows } = await pool.query('SELECT name FROM workspaces WHERE id = $1', [
        body.workspace.id,
      ])
      expect(rows[0].name).toBe('Da Ana')
    })
  })

  describe('DELETE /workspaces/:id', () => {
    it('apaga a minha e responde 204', async () => {
      const { body } = await create(ana)

      const res = await request(app).delete(`/workspaces/${body.workspace.id}`).set(ana.headers)

      expect(res.status).toBe(204)
      const { rows } = await pool.query('SELECT 1 FROM workspaces')
      expect(rows).toHaveLength(0)
    })

    it('não deixa apagar a de outro usuário', async () => {
      const { body } = await create(ana)

      const res = await request(app).delete(`/workspaces/${body.workspace.id}`).set(beto.headers)

      expect(res.status).toBe(404)
      const { rows } = await pool.query('SELECT 1 FROM workspaces')
      expect(rows).toHaveLength(1)
    })
  })
})