/**
 * Liga as rotas de autenticação ao serviço. Erros vão para o middleware central
 * pelo `next` (o Express 5 já repassa os de funções assíncronas).
 *
 * @param {ReturnType<import('../services/authService.js').createAuthService>} authService
 */
export function createAuthController(authService) {
  return {
    async register(req, res) {
      const result = await authService.register(req.body ?? {})
      res.status(201).json(result)
    },

    async login(req, res) {
      const result = await authService.login(req.body ?? {})
      res.json(result)
    },

    async me(req, res) {
      const user = await authService.getUser(req.userId)
      res.json({ user })
    },
  }
}