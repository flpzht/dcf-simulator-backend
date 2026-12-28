import { describe, expect, it } from 'vitest'
import { loadConfig } from './config.js'

const JWT_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres'
const baseEnv = { DATABASE_URL: 'postgres://u:p@localhost:5432/db', JWT_SECRET }

describe('loadConfig', () => {
  it('usa os padrões quando só a URL do banco é informada', () => {
    expect(loadConfig(baseEnv)).toEqual({
      port: 3001,
      databaseUrl: 'postgres://u:p@localhost:5432/db',
      corsOrigins: ['http://localhost:5173'],
      jwtSecret: JWT_SECRET,
      jwtExpiresIn: '7d',
    })
  })

  it('lê a validade do token quando informada', () => {
    expect(loadConfig({ ...baseEnv, JWT_EXPIRES_IN: '1h' }).jwtExpiresIn).toBe('1h')
  })

  it('exige o segredo do token', () => {
    expect(() => loadConfig({ DATABASE_URL: baseEnv.DATABASE_URL })).toThrow('JWT_SECRET')
    expect(() => loadConfig({ ...baseEnv, JWT_SECRET: '   ' })).toThrow('JWT_SECRET')
  })

  it('recusa um segredo curto demais', () => {
    expect(() => loadConfig({ ...baseEnv, JWT_SECRET: 'curto' })).toThrow('muito curto')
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
    expect(() => loadConfig({ JWT_SECRET })).toThrow('DATABASE_URL')
    expect(() => loadConfig({ DATABASE_URL: '   ', JWT_SECRET })).toThrow('DATABASE_URL')
  })

  it.each(['abc', '0', '70000', '30.5'])('recusa a porta inválida "%s"', (port) => {
    expect(() => loadConfig({ ...baseEnv, PORT: port })).toThrow('PORT')
  })
})