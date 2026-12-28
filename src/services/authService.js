import bcrypt from 'bcryptjs'
import { BadRequestError, ConflictError, UnauthorizedError } from '../errors/AppError.js'
import { signToken } from './tokens.js'

const DEFAULT_BCRYPT_ROUNDS = 10
const MIN_PASSWORD_LENGTH = 8
// O bcrypt só considera os primeiros 72 bytes da senha.
const MAX_PASSWORD_BYTES = 72
const MAX_EMAIL_LENGTH = 254
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const UNIQUE_VIOLATION = '23505'

const INVALID_CREDENTIALS = 'E-mail ou senha incorretos.'

/** Remove espaços e usa minúsculas, como exige o banco. */
export function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : ''
}

function assertValidEmail(email) {
  if (!email || email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    throw new BadRequestError('Informe um e-mail válido.')
  }
}

function assertValidPassword(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new BadRequestError(`A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`)
  }
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) {
    throw new BadRequestError(`A senha pode ter no máximo ${MAX_PASSWORD_BYTES} bytes.`)
  }
}

const toPublicUser = (row) => ({ id: row.id, email: row.email })

/**
 * Regras de cadastro, login e consulta do usuário logado.
 *
 * @param {{
 *   db: { query: Function },
 *   jwtSecret: string,
 *   jwtExpiresIn: string,
 *   bcryptRounds?: number,
 * }} deps
 */
export function createAuthService({
  db,
  jwtSecret,
  jwtExpiresIn,
  bcryptRounds = DEFAULT_BCRYPT_ROUNDS,
}) {
  const tokenOptions = { secret: jwtSecret, expiresIn: jwtExpiresIn }

  // Hash de uma senha qualquer, usado quando o e-mail não existe: o login leva o
  // mesmo tempo nos dois casos e não revela quais e-mails estão cadastrados.
  const dummyHash = bcrypt.hashSync('senha-que-nunca-sera-usada', bcryptRounds)

  async function register({ email, password }) {
    const normalized = normalizeEmail(email)
    assertValidEmail(normalized)
    assertValidPassword(password)

    const passwordHash = await bcrypt.hash(password, bcryptRounds)

    let row
    try {
      const result = await db.query(
        'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email',
        [normalized, passwordHash],
      )
      row = result.rows[0]
    } catch (error) {
      if (error.code === UNIQUE_VIOLATION) {
        throw new ConflictError('Este e-mail já está cadastrado.')
      }
      throw error
    }

    return { token: signToken(row.id, tokenOptions), user: toPublicUser(row) }
  }

  async function login({ email, password }) {
    const normalized = normalizeEmail(email)
    if (!normalized || typeof password !== 'string' || password.length === 0) {
      throw new BadRequestError('Informe e-mail e senha.')
    }

    const { rows } = await db.query(
      'SELECT id, email, password_hash FROM users WHERE email = $1',
      [normalized],
    )
    const row = rows[0]

    const passwordMatches = await bcrypt.compare(password, row?.password_hash ?? dummyHash)
    if (!row || !passwordMatches) {
      throw new UnauthorizedError(INVALID_CREDENTIALS)
    }

    return { token: signToken(row.id, tokenOptions), user: toPublicUser(row) }
  }

  async function getUser(userId) {
    const { rows } = await db.query('SELECT id, email FROM users WHERE id = $1', [userId])
    if (!rows[0]) {
      throw new UnauthorizedError('Sessão inválida ou expirada.')
    }
    return toPublicUser(rows[0])
  }

  return { register, login, getUser }
}