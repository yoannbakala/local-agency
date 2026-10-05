// Applies SQL migrations in ./drizzle to DATABASE_URL (production / Neon).
import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is required (PGlite migrates itself automatically)')
const sql = postgres(url, { max: 1 })
await migrate(drizzle(sql), { migrationsFolder: './drizzle' })
await sql.end()
console.log('Migrations applied')
