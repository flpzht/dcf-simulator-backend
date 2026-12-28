import 'dotenv/config'
import { loadConfig } from '../config.js'
import { runMigrations } from './migrate.js'
import { createPool } from './pool.js'

const config = loadConfig(process.env)
const pool = createPool(config.databaseUrl)

try {
  const applied = await runMigrations(pool)

  if (applied.length === 0) {
    console.log('Banco já está atualizado. Nenhuma migration nova.')
  } else {
    console.log(`Migrations aplicadas (${applied.length}):`)
    applied.forEach((name) => console.log(`  ${name}`))
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  await pool.end()
}