import { BadRequestError, ConflictError, NotFoundError, UnauthorizedError } from '../errors/AppError.js'

const MAX_NAME_LENGTH = 100
const MAX_DATA_BYTES = 200_000
const MAX_WORKSPACES_PER_USER = 50
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const FOREIGN_KEY_VIOLATION = '23503'

const NOT_FOUND_MESSAGE = 'Área de trabalho não encontrada.'

const toSummary = (row) => ({
  id: row.id,
  name: row.name,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const toWorkspace = (row) => ({ ...toSummary(row), data: row.data })

function validateName(name) {
  const trimmed = typeof name === 'string' ? name.trim() : ''
  if (trimmed.length === 0 || trimmed.length > MAX_NAME_LENGTH) {
    throw new BadRequestError(`O nome precisa ter de 1 a ${MAX_NAME_LENGTH} caracteres.`)
  }
  return trimmed
}

// O servidor confere só o formato básico. Se os números fazem sentido
// financeiramente é assunto do front e do motor de cálculo.
function validateData(data) {
  const isObject = data !== null && typeof data === 'object' && !Array.isArray(data)
  if (!isObject) {
    throw new BadRequestError('Os dados da área de trabalho precisam ser um objeto.')
  }
  if (!Number.isInteger(data.version) || data.version < 1) {
    throw new BadRequestError('Os dados precisam ter o campo "version" (número inteiro).')
  }
  if (Buffer.byteLength(JSON.stringify(data)) > MAX_DATA_BYTES) {
    throw new BadRequestError('Os dados da área de trabalho são grandes demais.')
  }
  return data
}

// Um id que não é UUID nunca existe: tratar como "não encontrado" evita um erro
// do banco e não revela nada.
function assertValidId(id) {
  if (!UUID_PATTERN.test(id)) {
    throw new NotFoundError(NOT_FOUND_MESSAGE)
  }
}

/**
 * Regras das áreas de trabalho. Toda consulta filtra pelo `userId`: um usuário
 * nunca enxerga nem altera o que é de outro (a resposta é 404, não 403).
 *
 * @param {{ db: { query: Function } }} deps
 */
export function createWorkspaceService({ db }) {
  async function list(userId) {
    const { rows } = await db.query(
      `SELECT id, name, created_at, updated_at FROM workspaces
       WHERE user_id = $1 ORDER BY updated_at DESC`,
      [userId],
    )
    return rows.map(toSummary)
  }

  async function get(userId, id) {
    assertValidId(id)
    const { rows } = await db.query(
      `SELECT id, name, data, created_at, updated_at FROM workspaces
       WHERE id = $1 AND user_id = $2`,
      [id, userId],
    )
    if (!rows[0]) throw new NotFoundError(NOT_FOUND_MESSAGE)
    return toWorkspace(rows[0])
  }

  async function create(userId, { name, data } = {}) {
    const validName = validateName(name)
    const validData = validateData(data)

    const { rows: countRows } = await db.query(
      'SELECT count(*)::int AS total FROM workspaces WHERE user_id = $1',
      [userId],
    )
    if (countRows[0].total >= MAX_WORKSPACES_PER_USER) {
      throw new ConflictError(
        `Limite de ${MAX_WORKSPACES_PER_USER} áreas de trabalho atingido. Apague alguma para salvar outra.`,
      )
    }

    try {
      const { rows } = await db.query(
        `INSERT INTO workspaces (user_id, name, data) VALUES ($1, $2, $3)
         RETURNING id, name, data, created_at, updated_at`,
        [userId, validName, validData],
      )
      return toWorkspace(rows[0])
    } catch (error) {
      // O token ainda é válido, mas o usuário foi apagado.
      if (error.code === FOREIGN_KEY_VIOLATION) {
        throw new UnauthorizedError('Sessão inválida ou expirada.')
      }
      throw error
    }
  }

  async function update(userId, id, { name, data } = {}) {
    assertValidId(id)
    const validName = validateName(name)
    const validData = validateData(data)

    const { rows } = await db.query(
      `UPDATE workspaces SET name = $3, data = $4, updated_at = now()
       WHERE id = $1 AND user_id = $2
       RETURNING id, name, data, created_at, updated_at`,
      [id, userId, validName, validData],
    )
    if (!rows[0]) throw new NotFoundError(NOT_FOUND_MESSAGE)
    return toWorkspace(rows[0])
  }

  async function remove(userId, id) {
    assertValidId(id)
    const { rowCount } = await db.query(
      'DELETE FROM workspaces WHERE id = $1 AND user_id = $2',
      [id, userId],
    )
    if (rowCount === 0) throw new NotFoundError(NOT_FOUND_MESSAGE)
  }

  return { list, get, create, update, remove }
}