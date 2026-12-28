import jwt from 'jsonwebtoken'

const ALGORITHM = 'HS256'

/**
 * Cria o token de sessão. Leva só o id do usuário: o resto é buscado no banco.
 *
 * @param {string} userId
 * @param {{ secret: string, expiresIn: string }} options
 * @returns {string}
 */
export function signToken(userId, { secret, expiresIn }) {
  return jwt.sign({}, secret, { subject: userId, expiresIn, algorithm: ALGORITHM })
}

/**
 * Confere assinatura e validade. Aceita só o algoritmo esperado, o que fecha a
 * porta para tokens forjados com `alg: none`.
 *
 * @param {string} token
 * @param {string} secret
 * @returns {string} O id do usuário.
 * @throws {Error} Se o token for inválido ou estiver expirado.
 */
export function verifyToken(token, secret) {
  const payload = jwt.verify(token, secret, { algorithms: [ALGORITHM] })
  return payload.sub
}