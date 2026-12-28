import { NotFoundError } from '../errors/AppError.js'

/** Rota que nenhuma rota anterior atendeu: vira um 404 no formato padrão de erro. */
export function notFound(req, _res, next) {
  next(new NotFoundError(`Rota não encontrada: ${req.method} ${req.path}`))
}