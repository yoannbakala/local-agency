import path from 'node:path'
import { drizzle as drizzlePg, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import * as schema from './schema'

export type DB = PostgresJsDatabase<typeof schema>

const migrationsFolder = path.join(process.cwd(), 'drizzle')
const g = globalThis as unknown as { __db?: Promise<DB> }

async function connect(): Promise<DB> {
  if (process.env.DATABASE_URL) {
    const postgres = (await import('postgres')).default
    return drizzlePg(postgres(process.env.DATABASE_URL, { max: 5, prepare: false }), { schema })
  }
  // Local dev / tests: embedded Postgres (PGlite), auto-migrated.
  const { PGlite } = await import('@electric-sql/pglite')
  const { drizzle } = await import('drizzle-orm/pglite')
  const { migrate } = await import('drizzle-orm/pglite/migrator')
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), '.data', 'pglite')
  if (!dir.startsWith('memory://')) (await import('node:fs')).mkdirSync(dir, { recursive: true })
  const db = drizzle(new PGlite(dir), { schema })
  await migrate(db, { migrationsFolder })
  return db as unknown as DB
}

export function db(): Promise<DB> {
  return (g.__db ??= connect())
}

export { schema }
