/**
 * Liga as rotas de áreas de trabalho ao serviço. O id do usuário vem do token
 * (`req.userId`), nunca do corpo da requisição.
 *
 * @param {ReturnType<import('../services/workspaceService.js').createWorkspaceService>} service
 */
export function createWorkspaceController(service) {
  return {
    async list(req, res) {
      res.json({ workspaces: await service.list(req.userId) })
    },

    async get(req, res) {
      res.json({ workspace: await service.get(req.userId, req.params.id) })
    },

    async create(req, res) {
      const workspace = await service.create(req.userId, req.body ?? {})
      res.status(201).json({ workspace })
    },

    async update(req, res) {
      const workspace = await service.update(req.userId, req.params.id, req.body ?? {})
      res.json({ workspace })
    },

    async remove(req, res) {
      await service.remove(req.userId, req.params.id)
      res.status(204).end()
    },
  }
}