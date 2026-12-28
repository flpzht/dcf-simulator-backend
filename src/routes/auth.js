import { Router } from 'express'
import { requireAuth } from '../middlewares/requireAuth.js'

/**
 * Rotas: POST /auth/register, POST /auth/login e GET /auth/me (exige token).
 *
 * @param {ReturnType<import('../controllers/authController.js').createAuthController>} controller
 * @param {string} jwtSecret
 */
export function authRouter(controller, jwtSecret) {
  const router = Router()

  router.post('/auth/register', controller.register)
  router.post('/auth/login', controller.login)
  router.get('/auth/me', requireAuth(jwtSecret), controller.me)

  return router
}