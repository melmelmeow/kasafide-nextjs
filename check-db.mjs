import pg from './node_modules/.pnpm/@payloadcms+db-postgres@4.0_87c13849fe0bb0a86e620dc9083d4c95/node_modules/pg/lib/index.js'
import fs from 'fs'

async function check() {
  const envText = fs.readFileSync('.env', 'utf8')
  const uriMatch = envText.match(/^DATABASE_URI=(.*)$/m)
  if (!uriMatch) {
    console.error('No DATABASE_URI found')
    process.exit(1)
  }
  const uri = uriMatch[1].trim().replace(/^['"]|['"]$/g, '')
  const client = new pg.Client({ connectionString: uri })
  await client.connect()

  const schemasRes = await client.query(`
    SELECT schema_name FROM information_schema.schemata 
    WHERE schema_name NOT IN ('information_schema', 'pg_catalog', 'pg_toast');
  `)
  console.info('Available schemas:', schemasRes.rows.map(r => r.schema_name))

  const tablesRes = await client.query(`
    SELECT table_schema, table_name 
    FROM information_schema.tables 
    WHERE table_name IN ('users', 'admins', 'payload_migrations');
  `)
  console.info('Tables found:', tablesRes.rows)

  for (const t of tablesRes.rows) {
    const countRes = await client.query(`SELECT count(*) FROM "${t.table_schema}"."${t.table_name}"`)
    console.info(`Count in ${t.table_schema}.${t.table_name}:`, countRes.rows[0].count)
    if (t.table_name === 'users' || t.table_name === 'admins') {
      const rows = await client.query(`SELECT id, email, role, created_at FROM "${t.table_schema}"."${t.table_name}" LIMIT 5`)
      console.info(`Sample rows from ${t.table_schema}.${t.table_name}:`, rows.rows)
    }
  }

  await client.end()
}

check().catch(console.error)
