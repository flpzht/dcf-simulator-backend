import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createTestPool, resetTestDatabase, TEST_DATABASE_URL } from '../test/db.js'
import { runMigrations } from './migrate.js'

describe.skipIf(!TEST_DATABASE_URL)('runMigrations', () => {
  let pool
  let dir

  beforeAll(() => {
    pool = createTestPool()
  })

  beforeEach(async () => {
    await resetTestDatabase(pool)
    dir = await mkdtemp(path.join(tmpdir(), 'migrations-'))
  })

  afterAll(async () => {
    await pool.end()
  })

  const write = (name, sql) => writeFile(path.join(dir, name), sql)
  const tableExists = async (name) => {
    const { rows } = await pool.query('SELECT to_regclass($1) AS found', [name])
    return rows[0].found !== null
  }

  it('aplica as migrations do projeto em ordem e devolve os nomes', async () => {
    const applied = await runMigrations(pool)

    expect(applied).toEqual(['001_create_users.sql', '002_create_workspaces.sql'])
    expect(await tableExists('users')).toBe(true)
    expect(await tableExists('workspaces')).toBe(true)
  })

  it('não repete migrations já aplicadas', async () => {
    await runMigrations(pool)

    expect(await runMigrations(pool)).toEqual([])
  })

  it('registra cada migration aplicada', async () => {
    await runMigrations(pool)

    const { rows } = await pool.query('SELECT name FROM schema_migrations ORDER BY name')
    expect(rows.map((row) => row.name)).toEqual([
      '001_create_users.sql',
      '002_create_workspaces.sql',
    ])
  })

  it('aplica em ordem de nome, não de criação, e ignora arquivos que não são .sql', async () => {
    await write('002_segunda.sql', 'CREATE TABLE segunda (id int);')
    await write('001_primeira.sql', 'CREATE TABLE primeira (id int);')
    await write('LEIAME.txt', 'isto não é uma migration')

    expect(await runMigrations(pool, dir)).toEqual(['001_primeira.sql', '002_segunda.sql'])
  })

  it('aplica só as migrations novas quando uma é acrescentada depois', async () => {
    await write('001_primeira.sql', 'CREATE TABLE primeira (id int);')
    await runMigrations(pool, dir)
    await write('002_segunda.sql', 'CREATE TABLE segunda (id int);')

    expect(await runMigrations(pool, dir)).toEqual(['002_segunda.sql'])
  })

  it('desfaz a migration que falha, sem registrá-la, e mantém as anteriores', async () => {
    await write('001_boa.sql', 'CREATE TABLE boa (id int);')
    await write(
      '002_ruim.sql',
      'CREATE TABLE ruim (id int); SELECT coluna_que_nao_existe FROM ruim;',
    )

    await expect(runMigrations(pool, dir)).rejects.toThrow('002_ruim.sql')

    expect(await tableExists('boa')).toBe(true)
    expect(await tableExists('ruim')).toBe(false)
    const { rows } = await pool.query('SELECT name FROM schema_migrations')
    expect(rows.map((row) => row.name)).toEqual(['001_boa.sql'])
  })

  afterAll(async () => {
    if (dir) await rm(dir, { recursive: true, force: true })
  })
})