import { createPool } from '../db/pool.js'

/** Endereço do banco de testes. Sem ele, os testes que usam banco são pulados. */
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL

/**
 * Pool do banco de testes. Recusa qualquer banco cujo nome não termine em
 * "_test", para um erro de configuração nunca apagar o banco de desenvolvimento.
 */
export function createTestPool(url = TEST_DATABASE_URL) {
  const databaseName = new URL(url).pathname.slice(1)

  if (!databaseName.endsWith('_test')) {
    throw new Error(
      `TEST_DATABASE_URL aponta para "${databaseName}". O banco de testes precisa terminar em "_test".`,
    )
  }
  return createPool(url)
}

/** Apaga tudo do banco de testes, deixando-o vazio como um banco novo. */
export async function resetTestDatabase(pool) {
  await pool.query('DROP SCHEMA public CASCADE')
  await pool.query('CREATE SCHEMA public')
}