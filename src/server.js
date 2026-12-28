import 'dotenv/config'
import { createApp } from './app.js'
import { loadConfig } from './config.js'
import { createPool } from './db/pool.js'

const config = loadConfig(process.env)
const pool = createPool(config.databaseUrl)
const app = createApp({
  db: pool,
  corsOrigins: config.corsOrigins,
  jwtSecret: config.jwtSecret,
  jwtExpiresIn: config.jwtExpiresIn,
})

const server = app.listen(config.port, () => {
  console.log(`API do simulador escutando na porta ${config.port}`)
})

// Ao receber o sinal de parada, fecha o servidor e o pool antes de sair.
function shutdown() {
  server.close(async () => {
    await pool.end()
    process.exit(0)
  })
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)