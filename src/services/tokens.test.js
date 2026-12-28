import jwt from 'jsonwebtoken'
import { describe, expect, it } from 'vitest'
import { signToken, verifyToken } from './tokens.js'

const secret = 'segredo-de-teste-com-mais-de-32-caracteres'
const options = { secret, expiresIn: '7d' }

describe('tokens', () => {
  it('devolve o id do usuário que foi assinado', () => {
    const token = signToken('user-1', options)

    expect(verifyToken(token, secret)).toBe('user-1')
  })

  it('recusa um token assinado com outro segredo', () => {
    const token = signToken('user-1', { ...options, secret: 'outro-segredo-com-mais-de-32-caracteres' })

    expect(() => verifyToken(token, secret)).toThrow()
  })

  it('recusa um token expirado', () => {
    const token = signToken('user-1', { secret, expiresIn: '-10s' })

    expect(() => verifyToken(token, secret)).toThrow('expired')
  })

  it('recusa um token sem assinatura (alg none)', () => {
    const forged = jwt.sign({ sub: 'user-1' }, '', { algorithm: 'none' })

    expect(() => verifyToken(forged, secret)).toThrow()
  })

  it('recusa um texto qualquer', () => {
    expect(() => verifyToken('isto-nao-e-um-token', secret)).toThrow()
  })
})