import cors from 'cors'
import express from 'express'
import { errorHandler } from './middlewares/errorHandler.js'
import { notFound } from './middlewares/notFound.js'
import { healthRouter } from './routes/health.js'

/**
 * Monta a aplicação Express. Recebe as dependências de fora (`db` e a lista de
 * origens do CORS), o que permite testá-la sem subir servidor nem banco reais.
 *
 * @param {{ db: { query: Function }, corsOrigins: string[] }} deps
 */
export function createApp({ db, corsOrigins }) {
  const app = express()

  app.use(cors({ origin: corsOrigins }))
  app.use(express.json())

  app.use(healthRouter(db))

  app.use(notFound)
  app.use(errorHandler)

  return app
}