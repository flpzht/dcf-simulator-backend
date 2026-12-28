const DEFAULT_PORT = 3001
const DEFAULT_CORS_ORIGIN = 'http://localhost:5173'
const DEFAULT_JWT_EXPIRES_IN = '7d'
const MIN_JWT_SECRET_LENGTH = 32

/**
 * Lê e valida as variáveis de ambiente. Recebe o objeto de ambiente como
 * parâmetro (em vez de ler `process.env` aqui dentro) para poder ser testada.
 *
 * @param {Record<string, string | undefined>} env Variáveis de ambiente.
 * @returns {{
 *   port: number,
 *   databaseUrl: string,
 *   corsOrigins: string[],
 *   jwtSecret: string,
 *   jwtExpiresIn: string,
 * }}
 * @throws {Error} Se faltar uma variável obrigatória ou algum valor for inválido.
 */
export function loadConfig(env) {
  const databaseUrl = env.DATABASE_URL?.trim()
  if (!databaseUrl) {
    throw new Error('Defina DATABASE_URL no arquivo .env (veja o .env.example).')
  }

  const jwtSecret = env.JWT_SECRET?.trim()
  if (!jwtSecret) {
    throw new Error('Defina JWT_SECRET no arquivo .env (veja o .env.example).')
  }
  if (jwtSecret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET muito curto. Use pelo menos ${MIN_JWT_SECRET_LENGTH} caracteres.`,
    )
  }

  const port = env.PORT ? Number(env.PORT) : DEFAULT_PORT
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT inválida: "${env.PORT}". Use um número de 1 a 65535.`)
  }

  const corsOrigins = (env.CORS_ORIGIN ?? DEFAULT_CORS_ORIGIN)
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)

  const jwtExpiresIn = env.JWT_EXPIRES_IN?.trim() || DEFAULT_JWT_EXPIRES_IN

  return { port, databaseUrl, corsOrigins, jwtSecret, jwtExpiresIn }
}