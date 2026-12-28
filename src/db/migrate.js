import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const MIGRATIONS_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'migrations',
)

/**
 * Aplica, em ordem, as migrations (arquivos .sql) que ainda não rodaram e
 * registra cada uma na tabela `schema_migrations`. Rodar de novo não repete
 * nada. Cada migration roda dentro de uma transação: se falhar, nada dela fica
 * no banco e o erro sobe para quem chamou.
 *
 * @param {import('pg').Pool} pool Conexão com o banco.
 * @param {string} [dir] Pasta das migrations.
 * @returns {Promise<string[]>} Nomes das migrations aplicadas nesta chamada.
 */
export async function runMigrations(pool, dir = MIGRATIONS_DIR) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       text        PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `)

  const { rows } = await pool.query('SELECT name FROM schema_migrations')
  const alreadyApplied = new Set(rows.map((row) => row.name))

  const files = (await readdir(dir)).filter((file) => file.endsWith('.sql')).sort()
  const applied = []

  for (const file of files) {
    if (alreadyApplied.has(file)) continue

    const sql = await readFile(path.join(dir, file), 'utf8')
    const client = await pool.connect()

    try {
      await client.query('BEGIN')
      await client.query(sql)
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file])
      await client.query('COMMIT')
      applied.push(file)
    } catch (error) {
      await client.query('ROLLBACK')
      error.message = `Falha na migration ${file}: ${error.message}`
      throw error
    } finally {
      client.release()
    }
  }

  return applied
}