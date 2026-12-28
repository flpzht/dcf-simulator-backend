import { describe, expect, it } from 'vitest'
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from './AppError.js'

describe('erros da aplicação', () => {
  it.each([
    [BadRequestError, 400],
    [UnauthorizedError, 401],
    [ForbiddenError, 403],
    [NotFoundError, 404],
    [ConflictError, 409],
  ])('%o tem o código HTTP %i', (ErrorClass, statusCode) => {
    const error = new ErrorClass()

    expect(error).toBeInstanceOf(AppError)
    expect(error).toBeInstanceOf(Error)
    expect(error.statusCode).toBe(statusCode)
    expect(error.message).not.toBe('')
  })

  it('aceita uma mensagem própria e guarda o nome da classe', () => {
    const error = new NotFoundError('Cenário não encontrado.')

    expect(error.message).toBe('Cenário não encontrado.')
    expect(error.name).toBe('NotFoundError')
  })
})