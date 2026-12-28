import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createTestPool, resetTestDatabase, TEST_DATABASE_URL } from '../test/db.js'
import { runMigrations } from './migrate.js'

// Códigos de erro do PostgreSQL.
const NOT_NULL_VIOLATION = '23502'
const FOREIGN_KEY_VIOLATION = '23503'
const UNIQUE_VIOLATION = '23505'
const CHECK_VIOLATION = '23514'

describe.skipIf(!TEST_DATABASE_URL)('esquema do banco', () => {
  let pool

  beforeAll(() => {
    pool = createTestPool()
  })

  beforeEach(async () => {
    await resetTestDatabase(pool)
    await runMigrations(pool)
  })

  afterAll(async () => {
    await pool.end()
  })

  async function createUser(email = 'ana@exemplo.com') {
    const { rows } = await pool.query(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING *',
      [email, 'hash-de-teste'],
    )
    return rows[0]
  }

  const insertWorkspace = (userId, name, data = { version: 1 }) =>
    pool.query(
      'INSERT INTO workspaces (user_id, name, data) VALUES ($1, $2, $3) RETURNING *',
      [userId, name, data],
    )

  describe('users', () => {
    it('gera id e data de criação sozinho', async () => {
      const user = await createUser()

      expect(user.id).toMatch(/^[0-9a-f-]{36}$/)
      expect(user.created_at).toBeInstanceOf(Date)
    })

    it('não aceita o mesmo e-mail duas vezes', async () => {
      await createUser('ana@exemplo.com')

      await expect(createUser('ana@exemplo.com')).rejects.toMatchObject({
        code: UNIQUE_VIOLATION,
      })
    })

    it('recusa e-mail com letra maiúscula, para não duplicar contas', async () => {
      await expect(createUser('Ana@Exemplo.com')).rejects.toMatchObject({
        code: CHECK_VIOLATION,
      })
    })

    it('exige o hash da senha', async () => {
      await expect(
        pool.query('INSERT INTO users (email) VALUES ($1)', ['x@exemplo.com']),
      ).rejects.toMatchObject({ code: NOT_NULL_VIOLATION })
    })
  })

  describe('workspaces', () => {
    it('guarda o JSON e devolve igual', async () => {
      const user = await createUser()
      const data = { version: 1, activeId: 'base', scenarios: { base: { wacc: 0.13 } } }

      const { rows } = await insertWorkspace(user.id, 'Varejista', data)

      expect(rows[0].data).toEqual(data)
      expect(rows[0].created_at).toBeInstanceOf(Date)
      expect(rows[0].updated_at).toBeInstanceOf(Date)
    })

    it.each([[''], ['   ']])('recusa nome vazio ou só com espaços (%j)', async (name) => {
      const user = await createUser()

      await expect(insertWorkspace(user.id, name)).rejects.toMatchObject({
        code: CHECK_VIOLATION,
      })
    })

    it('aceita nome de 100 caracteres e recusa 101', async () => {
      const user = await createUser()

      await expect(insertWorkspace(user.id, 'a'.repeat(100))).resolves.toBeDefined()
      await expect(insertWorkspace(user.id, 'a'.repeat(101))).rejects.toMatchObject({
        code: CHECK_VIOLATION,
      })
    })

    it('exige um usuário que exista', async () => {
      await expect(
        insertWorkspace('00000000-0000-0000-0000-000000000000', 'Órfã'),
      ).rejects.toMatchObject({ code: FOREIGN_KEY_VIOLATION })
    })

    it('exige o conteúdo', async () => {
      const user = await createUser()

      await expect(
        pool.query('INSERT INTO workspaces (user_id, name) VALUES ($1, $2)', [user.id, 'Sem dados']),
      ).rejects.toMatchObject({ code: NOT_NULL_VIOLATION })
    })

    it('apaga as áreas de trabalho junto com o usuário, sem mexer nas dos outros', async () => {
      const ana = await createUser('ana@exemplo.com')
      const beto = await createUser('beto@exemplo.com')
      await insertWorkspace(ana.id, 'Da Ana')
      await insertWorkspace(beto.id, 'Do Beto')

      await pool.query('DELETE FROM users WHERE id = $1', [ana.id])

      const { rows } = await pool.query('SELECT name FROM workspaces')
      expect(rows).toEqual([{ name: 'Do Beto' }])
    })
  })
})