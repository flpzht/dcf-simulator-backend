import { describe, expect, it } from 'vitest'
import { loadConfig } from './config.js'

const baseEnv = { DATABASE_URL: 'postgres://u:p@localhost:5432/db' }

describe('loadConfig', () => {
  it('usa os padrões quando só a URL do banco é informada', () => {
    expect(loadConfig(baseEnv)).toEqual({
      port: 3001,
      databaseUrl: 'postgres://u:p@localhost:5432/db',
      corsOrigins: ['http://localhost:5173'],
    })
  })

  it('lê a porta e separa as origens do CORS por vírgula', () => {
    const config = loadConfig({
      ...baseEnv,
      PORT: '4000',
      CORS_ORIGIN: 'http://localhost:5173, https://meu-site.vercel.app',
    })

    expect(config.port).toBe(4000)
    expect(config.corsOrigins).toEqual([
      'http://localhost:5173',
      'https://meu-site.vercel.app',
    ])
  })

  it('exige a URL do banco', () => {
    expect(() => loadConfig({})).toThrow('DATABASE_URL')
    expect(() => loadConfig({ DATABASE_URL: '   ' })).toThrow('DATABASE_URL')
  })

  it.each(['abc', '0', '70000', '30.5'])('recusa a porta inválida "%s"', (port) => {
    expect(() => loadConfig({ ...baseEnv, PORT: port })).toThrow('PORT')
  })
})