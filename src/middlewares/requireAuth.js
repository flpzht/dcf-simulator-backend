import { UnauthorizedError } from '../errors/AppError.js'
import { verifyToken } from '../services/tokens.js'

const BEARER_PREFIX = 'Bearer '

/**
 * Exige o cabeçalho `Authorization: Bearer <token>` válido. Se estiver certo,
 * guarda o id do usuário em `req.userId` para os próximos handlers.
 *
 * @param {string} jwtSecret
 */
export function requireAuth(jwtSecret) {
  return (req, _res, next) => {
    const header = req.get('Authorization') ?? ''
    if (!header.startsWith(BEARER_PREFIX)) {
      return next(new UnauthorizedError('É preciso estar logado.'))
    }

    try {
      req.userId = verifyToken(header.slice(BEARER_PREFIX.length).trim(), jwtSecret)
    } catch {
      return next(new UnauthorizedError('Sessão inválida ou expirada.'))
    }
    next()
  }
}