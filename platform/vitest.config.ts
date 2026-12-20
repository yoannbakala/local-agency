import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: {
    include: ['tests/**/*.test.ts'],
    env: { PGLITE_DIR: 'memory://', AUTH_SECRET: 'test-secret-not-for-production-use-0000' },
    fileParallelism: false,
  },
})
