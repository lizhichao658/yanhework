import { defineConfig } from 'vitest/config'

// Integration tests need a real mongod (downloaded by mongodb-memory-server),
// so they run with `npm run test:integration` instead of the default unit pass.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/integration/**/*.test.js'],
    testTimeout: 60000,
    // Generous: the first run may download the mongod archive (~780 MB).
    hookTimeout: 600000,
    // One mongod binary and one replica set: keep files in a single worker.
    fileParallelism: false,
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } }
  }
})
