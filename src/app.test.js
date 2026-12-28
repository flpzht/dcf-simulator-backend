import express from 'express'
import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app.js'
import { NotFoundError } from './errors/AppError.js'
import { errorHandler } from './middlewares/errorHandler.js'

const okDb = { query: vi.fn().mockResolvedValue({ rows: [] }) }
const corsOrigins = ['http://localhost:5173']
const jwtSecret = 'segredo-de-teste-com-mais-de-32-caracteres'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('GET /health', () => {
  it('responde ok quando o banco atende a consulta', async () => {
    const res = await request(createApp({ db: okDb, corsOrigins, jwtSecret })).get('/health')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: 'ok', database: 'ok' })
    expect(okDb.query).toHaveBeenCalledWith('select 1')
  })

  it('responde 503 quando o banco falha, sem vazar o motivo', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const db = { query: vi.fn().mockRejectedValue(new Error('senha do banco errada')) }

    const res = await request(createApp({ db, corsOrigins, jwtSecret })).get('/health')

    expect(res.status).toBe(503)
    expect(res.body).toEqual({ status: 'error', database: 'indisponível' })
    expect(JSON.stringify(res.body)).not.toContain('senha')
  })
})

describe('rotas desconhecidas e corpo inválido', () => {
  it('devolve 404 no formato padrão de erro', async () => {
    const res = await request(createApp({ db: okDb, corsOrigins, jwtSecret })).get('/nao-existe')

    expect(res.status).toBe(404)
    expect(res.body).toEqual({ message: 'Rota não encontrada: GET /nao-existe' })
  })

  it('devolve 400 quando o corpo não é um JSON válido', async () => {
    const res = await request(createApp({ db: okDb, corsOrigins, jwtSecret }))
      .post('/health')
      .set('Content-Type', 'application/json')
      .send('{quebrado')

    expect(res.status).toBe(400)
    expect(res.body.message).toMatch(/JSON/)
  })
})

describe('CORS', () => {
  it('autoriza a origem configurada', async () => {
    const res = await request(createApp({ db: okDb, corsOrigins, jwtSecret }))
      .get('/health')
      .set('Origin', 'http://localhost:5173')

    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173')
  })

  it('não autoriza outra origem', async () => {
    const res = await request(createApp({ db: okDb, corsOrigins, jwtSecret }))
      .get('/health')
      .set('Origin', 'https://site-qualquer.com')

    expect(res.headers['access-control-allow-origin']).toBeUndefined()
  })
})

describe('errorHandler', () => {
  function appThatThrows(error) {
    const app = express()
    app.get('/falha', () => {
      throw error
    })
    app.get('/falha-async', async () => {
      throw error
    })
    app.use(errorHandler)
    return app
  }

  it('usa o código e a mensagem de um erro esperado', async () => {
    const res = await request(appThatThrows(new NotFoundError('Cenário não encontrado.'))).get('/falha')

    expect(res.status).toBe(404)
    expect(res.body).toEqual({ message: 'Cenário não encontrado.' })
  })

  it('também captura erros de funções assíncronas', async () => {
    const res = await request(appThatThrows(new NotFoundError('Sumiu.'))).get('/falha-async')

    expect(res.status).toBe(404)
    expect(res.body).toEqual({ message: 'Sumiu.' })
  })

  it('esconde os detalhes de um erro inesperado e o registra no log', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await request(appThatThrows(new Error('segredo interno'))).get('/falha')

    expect(res.status).toBe(500)
    expect(res.body).toEqual({ message: 'Erro interno do servidor.' })
    expect(log).toHaveBeenCalled()
  })
})