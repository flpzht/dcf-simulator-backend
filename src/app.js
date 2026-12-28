import cors from 'cors'
import express from 'express'
import { createAuthController } from './controllers/authController.js'
import { createWorkspaceController } from './controllers/workspaceController.js'
import { errorHandler } from './middlewares/errorHandler.js'
import { notFound } from './middlewares/notFound.js'
import { authRouter } from './routes/auth.js'
import { healthRouter } from './routes/health.js'
import { workspacesRouter } from './routes/workspaces.js'
import { createAuthService } from './services/authService.js'
import { createWorkspaceService } from './services/workspaceService.js'

// Maior que o limite de dados de uma área de trabalho (veja workspaceService).
const BODY_LIMIT = '256kb'

/**
 * Monta a aplicação Express. Recebe as dependências de fora (banco, origens do
 * CORS e configuração do token), o que permite testá-la sem subir servidor nem
 * banco reais.
 *
 * @param {{
 *   db: { query: Function },
 *   corsOrigins: string[],
 *   jwtSecret: string,
 *   jwtExpiresIn?: string,
 *   bcryptRounds?: number,
 * }} deps
 */
export function createApp({ db, corsOrigins, jwtSecret, jwtExpiresIn = '7d', bcryptRounds }) {
  const app = express()

  const authService = createAuthService({ db, jwtSecret, jwtExpiresIn, bcryptRounds })
  const workspaceService = createWorkspaceService({ db })

  app.use(cors({ origin: corsOrigins }))
  app.use(express.json({ limit: BODY_LIMIT }))

  app.use(healthRouter(db))
  app.use(authRouter(createAuthController(authService), jwtSecret))
  app.use(workspacesRouter(createWorkspaceController(workspaceService), jwtSecret))

  app.use(notFound)
  app.use(errorHandler)

  return app
}