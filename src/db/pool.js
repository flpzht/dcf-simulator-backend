import pg from 'pg'

/**
 * Cria o pool de conexões com o PostgreSQL. Um pool reaproveita conexões
 * abertas em vez de abrir uma nova a cada consulta.
 *
 * Conexões ociosas podem ser derrubadas pelo banco (reinício, queda de rede).
 * Sem um tratador para o evento "error", o Node encerra o processo inteiro.
 * Com ele, só registramos o erro e o pool abre outra conexão na próxima consulta.
 *
 * @param {string} databaseUrl postgres://usuario:senha@host:porta/banco
 */
export function createPool(databaseUrl) {
  const pool = new pg.Pool({ connectionString: databaseUrl })

  pool.on('error', (error) => {
    console.error('Conexão ociosa com o banco foi perdida:', error.message)
  })

  return pool
}