import { describe, expect, it } from 'vitest'
import { createPool } from './pool.js'

describe('createPool', () => {
  it('trata erros de conexões ociosas, para a queda do banco não derrubar a API', async () => {
    const pool = createPool('postgres://u:p@localhost:5432/db')

    expect(pool.listenerCount('error')).toBeGreaterThan(0)

    await pool.end()
  })
})