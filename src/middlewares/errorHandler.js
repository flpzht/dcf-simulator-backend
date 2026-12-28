import { AppError } from '../errors/AppError.js'

/**
 * Middleware central de erros: toda falha chega aqui e sai como `{ message }`.
 * Erros esperados (AppError) mostram a própria mensagem. Qualquer outro erro é
 * um defeito nosso: vai para o log e o cliente recebe só uma mensagem genérica,
 * para não vazar detalhes internos.
 */
// O Express só reconhece um middleware de erros se ele declarar 4 parâmetros.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ message: err.message })
  }

  // JSON malformado no corpo da requisição: erro do cliente, não nosso.
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'O corpo da requisição não é um JSON válido.' })
  }

  // Corpo maior que o limite do express.json: o cliente enviou dados demais.
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ message: 'O corpo da requisição é grande demais.' })
  }

  console.error(err)
  return res.status(500).json({ message: 'Erro interno do servidor.' })
}