import { Router } from 'express'
import { requireAuth } from '../middlewares/requireAuth.js'

/**
 * Rotas de /workspaces. Todas exigem login.
 *
 * @param {ReturnType<import('../controllers/workspaceController.js').createWorkspaceController>} controller
 * @param {string} jwtSecret
 */
export function workspacesRouter(controller, jwtSecret) {
  const router = Router()

  router.use('/workspaces', requireAuth(jwtSecret))

  router.get('/workspaces', controller.list)
  router.post('/workspaces', controller.create)
  router.get('/workspaces/:id', controller.get)
  router.put('/workspaces/:id', controller.update)
  router.delete('/workspaces/:id', controller.remove)

  return router
}