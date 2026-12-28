import { describe, expect, it } from 'vitest'
import { createTestPool } from './db.js'

describe('createTestPool', () => {
  it('recusa um banco cujo nome não termina em _test, para nunca apagar o de desenvolvimento', () => {
    expect(() => createTestPool('postgres://u:p@localhost:5432/dcf_simulator')).toThrow(
      '_test',
    )
  })

  it('aceita um banco de testes', async () => {
    const pool = createTestPool('postgres://u:p@localhost:5432/dcf_simulator_test')

    await pool.end()
  })
})