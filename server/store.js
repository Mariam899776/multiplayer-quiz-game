// One small storage API with two back ends: Postgres when DATABASE_URL is set (a
// deployment), files on disk otherwise (local runs and the tests).
//
// The app keeps its state in process memory for speed and reads from that cache; writes go
// through here so a restart does not lose the question bank or the admin password. Call
// loadAll() once at start-up.
'use strict';
const fs = require('fs');
const path = require('path');

const URL = String(process.env.DATABASE_URL || '');
const DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');

let pool = null;
function usePostgres() { return Boolean(URL); }

function pg() {
  if (pool) return pool;
  const { Pool } = require('pg');
  const needsSsl = /sslmode=require/.test(URL) || /neon\.tech|supabase\.co|render\.com|railway\.app/.test(URL);
  pool = new Pool({
    connectionString: URL,
    max: 2,
    idleTimeoutMillis: 10_000,
    ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  pool.on('error', (e) => console.error('database error:', e.message));
  return pool;
}

let ready = null;
function init() {
  if (!usePostgres()) return Promise.resolve();
  if (ready) return ready;
  ready = (async () => {
    const db = pg();
    await db.query('create table if not exists qz_questions (id serial primary key, q text not null, c jsonb not null, a int not null)');
    await db.query('create table if not exists qz_settings (key text primary key, value jsonb not null)');
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

function filePath(name) { return path.join(DIR, name); }

function readJsonFile(name) {
  try { return JSON.parse(fs.readFileSync(filePath(name), 'utf8')); } catch { return null; }
}

function writeJsonFile(name, value) {
  fs.mkdirSync(DIR, { recursive: true });
  const file = filePath(name);
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value, null, 1));
  fs.renameSync(tmp, file);
}

// ---- question bank ----
async function loadQuestions() {
  if (!usePostgres()) return readJsonFile('questions.json');
  await init();
  const { rows } = await pg().query('select q, c, a from qz_questions order by id');
  return rows.length ? rows.map((r) => ({ q: r.q, c: r.c, a: r.a })) : null;
}

async function saveQuestions(rows) {
  if (!usePostgres()) { writeJsonFile('questions.json', rows); return; }
  await init();
  const db = pg();
  const client = await db.connect();
  try {
    await client.query('begin');
    await client.query('delete from qz_questions');
    for (const r of rows) {
      await client.query('insert into qz_questions (q, c, a) values ($1, $2::jsonb, $3)', [r.q, JSON.stringify(r.c), r.a]);
    }
    await client.query('commit');
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

// ---- small key/value settings: the admin password hash lives here ----
async function loadSettings() {
  if (!usePostgres()) return readJsonFile('admin.json') || {};
  await init();
  const { rows } = await pg().query('select key, value from qz_settings');
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

async function saveSettings(value) {
  if (!usePostgres()) { writeJsonFile('admin.json', value); return; }
  await init();
  await pg().query(
    'insert into qz_settings (key, value) values ($1, $2::jsonb) on conflict (key) do update set value = excluded.value',
    ['admin', JSON.stringify(value)],
  );
}

module.exports = { usePostgres, loadQuestions, saveQuestions, loadSettings, saveSettings, readJsonFile, writeJsonFile };
