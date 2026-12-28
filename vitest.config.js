import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Carrega o .env (TEST_DATABASE_URL) antes dos testes.
    setupFiles: ['dotenv/config'],
    // Os testes de banco compartilham um único banco de testes: um arquivo por vez.
    fileParallelism: false,
  },
})