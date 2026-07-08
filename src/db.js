const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
require('dotenv').config();

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is required. Example: postgres://postgres:postgres@localhost:5432/foro_coches');
}

const pool = new Pool({
  connectionString,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

async function query(text, params) {
  return pool.query(text, params);
}

async function migrate() {
  const schemaPath = path.join(__dirname, '..', 'schema.sql');
  await pool.query(fs.readFileSync(schemaPath, 'utf8'));
}

async function resetForTests() {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('resetForTests can only run with NODE_ENV=test');
  }

  await pool.query('DROP TABLE IF EXISTS replies');
  await pool.query('DROP TABLE IF EXISTS topics');
  await migrate();
}

async function close() {
  await pool.end();
}

module.exports = {
  close,
  migrate,
  query,
  resetForTests,
};
