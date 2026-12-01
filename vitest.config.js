import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    // Integration tests need a real mongod; run them with `npm run test:integration`.
    exclude: ['**/node_modules/**', 'tests/integration/**']
  }
})
