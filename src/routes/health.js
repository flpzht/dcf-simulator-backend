import { Router } from 'express'

/**
 * Rota de saúde: confirma que a API responde e que o banco atende uma consulta.
 *
 * @param {{ query: (sql: string) => Promise<unknown> }} db Conexão com o banco.
 */
export function healthRouter(db) {
  const router = Router()

  router.get('/health', async (_req, res) => {
    try {
      await db.query('select 1')
      res.json({ status: 'ok', database: 'ok' })
    } catch (error) {
      console.error('Falha na checagem do banco:', error.message)
      res.status(503).json({ status: 'error', database: 'indisponível' })
    }
  })

  return router
}