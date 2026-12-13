// Creates the database named in DATABASE_URL if it doesn't exist yet,
// by connecting to the server's default `postgres` database.
import 'dotenv/config';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL ?? '');
const dbName = decodeURIComponent(url.pathname.slice(1));
if (!dbName) throw new Error('DATABASE_URL must include a database name');

url.pathname = '/postgres';
const client = new pg.Client({ connectionString: url.toString() });
await client.connect();
try {
  const { rowCount } = await client.query('select 1 from pg_database where datname = $1', [dbName]);
  if (rowCount) {
    console.log(`Database "${dbName}" already exists`);
  } else {
    await client.query(`create database ${pg.escapeIdentifier(dbName)}`);
    console.log(`Created database "${dbName}"`);
  }
} finally {
  await client.end();
}
