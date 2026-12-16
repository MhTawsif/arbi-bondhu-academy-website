'use strict';

const { Pool, types } = require('pg');
const crypto = require('crypto');
const { dhakaToday } = require('./util');

// Keep DATE and TIMESTAMP values as plain strings ('YYYY-MM-DD', ISO text)
// so date handling stays in Asia/Dhaka terms everywhere.
types.setTypeParser(1082, (v) => v);
types.setTypeParser(1114, (v) => v);
types.setTypeParser(1184, (v) => v);

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL environment variable is required.');
  process.exit(1);
}

// SSL is required by hosted Postgres (Neon, Render). For a local database
// (localhost or sslmode=disable in the URL) plain connections are used.
function sslConfig(connectionString) {
  let host = '';
  try {
    host = new URL(connectionString).hostname;
  } catch (e) {
    host = '';
  }
  if (
    connectionString.includes('sslmode=disable') ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1'
  ) {
    return false;
  }
  return { rejectUnauthorized: false };
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: sslConfig(process.env.DATABASE_URL),
});

const DEFAULT_SETTINGS = {
  group_link_1: 'https://chat.whatsapp.com/I7g0NPJp84kDsefQ8R4iD5?s=cl&p=a&iam=2',
  group_link_2: 'https://chat.whatsapp.com/LLPinCXWV7HFTslA9uF0L8?s=cl&p=a&iam=2',
  group_link_3: 'https://chat.whatsapp.com/B4lZIfwsJNqL8JzPv38C2Y?s=cl&p=a&iam=2',
  fee_monthly: '১,০০০',
  fee_note: 'মাসিক ফি ১,০০০ টাকা। ফ্রি কোর্সের শিক্ষার্থীদের জন্য প্রথম ৩ মাস মাসে ৮০০ টাকা। কোনো ভর্তি ফি নেই।',
  support_whatsapp: '01410150384',
};

async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS guardians (
      id SERIAL PRIMARY KEY,
      account_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      email TEXT UNIQUE NOT NULL,
      mobile TEXT,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS students (
      id SERIAL PRIMARY KEY,
      student_code TEXT UNIQUE NOT NULL,
      guardian_id INTEGER NOT NULL REFERENCES guardians(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      age INTEGER,
      school_class TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS id_counters (
      kind TEXT NOT NULL,
      day TEXT NOT NULL,
      last_serial INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (kind, day)
    );
    CREATE TABLE IF NOT EXISTS enrollments (
      id SERIAL PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      course INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      months INTEGER NOT NULL DEFAULT 1,
      starts_on DATE,
      ends_on DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (student_id, course)
    );
    CREATE TABLE IF NOT EXISTS admission_forms (
      id SERIAL PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      course INTEGER NOT NULL,
      guardian_name TEXT DEFAULT '',
      whatsapp TEXT DEFAULT '',
      district_area TEXT DEFAULT '',
      full_address TEXT DEFAULT '',
      school_class TEXT DEFAULT '',
      prior_qaida TEXT DEFAULT '',
      reading_level TEXT DEFAULT '',
      comment TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS payments (
      id SERIAL PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      course INTEGER NOT NULL,
      method TEXT NOT NULL,
      sender_number TEXT NOT NULL,
      trx_id TEXT UNIQUE NOT NULL,
      amount INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      reviewed_at TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS points_ledger (
      id SERIAL PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      entry_date DATE NOT NULL,
      points INTEGER NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      kind TEXT NOT NULL DEFAULT 'daily',
      given_by TEXT NOT NULL DEFAULT 'admin',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS notes (
      id SERIAL PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      kind TEXT NOT NULL DEFAULT 'note',
      body TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS notifications (
      id SERIAL PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      is_read BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS announcements (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      start_date DATE NOT NULL,
      end_date DATE,
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS modules (
      id SERIAL PRIMARY KEY,
      course INTEGER NOT NULL,
      title TEXT NOT NULL,
      sort INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS lessons (
      id SERIAL PRIMARY KEY,
      module_id INTEGER NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      lesson_type TEXT NOT NULL DEFAULT 'video',
      youtube_url TEXT DEFAULT '',
      meet_link TEXT DEFAULT '',
      pdf_url TEXT DEFAULT '',
      class_date DATE,
      sort INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS progress (
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      position_seconds INTEGER NOT NULL DEFAULT 0,
      completed BOOLEAN NOT NULL DEFAULT false,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (student_id, lesson_id)
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      guardian_id INTEGER REFERENCES guardians(id) ON DELETE CASCADE,
      is_admin BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      expires_at TIMESTAMPTZ NOT NULL
    );
  `);
  // Madhu Points Board (2026-12-16): richer point history. Columns are
  // added without touching existing rows; old entries keep NULL course,
  // class number and max, and the board counts them as before.
  await pool.query(`
    ALTER TABLE points_ledger ADD COLUMN IF NOT EXISTS course INTEGER;
    ALTER TABLE points_ledger ADD COLUMN IF NOT EXISTS class_no INTEGER;
    ALTER TABLE points_ledger ADD COLUMN IF NOT EXISTS max_points INTEGER;
    ALTER TABLE points_ledger ADD COLUMN IF NOT EXISTS lost_points INTEGER;
    ALTER TABLE points_ledger ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'admin';
    ALTER TABLE points_ledger ADD COLUMN IF NOT EXISTS external_ref TEXT;
    ALTER TABLE points_ledger ADD COLUMN IF NOT EXISTS corrected_note TEXT;
    CREATE UNIQUE INDEX IF NOT EXISTS points_ledger_external_ref_unique
      ON points_ledger (external_ref) WHERE external_ref IS NOT NULL;
  `);
  // Double-save protection at the database level: one daily or absence
  // entry per student, date and course. Wrapped separately so that if
  // old duplicate rows ever block the index, the site still starts and
  // the server-side check keeps guarding new entries.
  try {
    await pool.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS points_ledger_daily_unique
        ON points_ledger (student_id, entry_date, COALESCE(course, 0))
        WHERE kind IN ('daily', 'absence');
    `);
  } catch (e) {
    console.error('points daily unique index not created:', e.message);
  }
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await pool.query(
      'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING',
      [key, value]
    );
  }
}

// Two-level public IDs: YYYYMMDD + that day's serial for the sequence.
// Serial is zero-padded to 2 digits and grows to 3 digits past 99.
async function nextPublicId(kind) {
  const today = dhakaToday();
  const res = await pool.query(
    `INSERT INTO id_counters (kind, day, last_serial) VALUES ($1, $2, 1)
     ON CONFLICT (kind, day) DO UPDATE SET last_serial = id_counters.last_serial + 1
     RETURNING last_serial`,
    [kind, today.ymd]
  );
  const serial = res.rows[0].last_serial;
  const ymdCompact = today.ymd.replace(/-/g, '');
  return ymdCompact + String(serial).padStart(2, '0');
}

async function getSetting(key) {
  const res = await pool.query('SELECT value FROM settings WHERE key = $1', [key]);
  if (res.rows.length) return res.rows[0].value;
  return DEFAULT_SETTINGS[key] || '';
}

async function setSetting(key, value) {
  await pool.query(
    'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
    [key, value]
  );
}

async function createSession(guardianId, isAdmin) {
  const token = crypto.randomBytes(32).toString('hex');
  await pool.query(
    'INSERT INTO sessions (token, guardian_id, is_admin, expires_at) VALUES ($1, $2, $3, now() + interval \'30 days\')',
    [token, guardianId, !!isAdmin]
  );
  return token;
}

async function getSession(token) {
  if (!token) return null;
  const res = await pool.query(
    'SELECT * FROM sessions WHERE token = $1 AND expires_at > now()',
    [token]
  );
  return res.rows[0] || null;
}

async function destroySession(token) {
  if (!token) return;
  await pool.query('DELETE FROM sessions WHERE token = $1', [token]);
}

async function notify(studentId, body) {
  await pool.query('INSERT INTO notifications (student_id, body) VALUES ($1, $2)', [studentId, body]);
}

module.exports = {
  pool,
  migrate,
  nextPublicId,
  getSetting,
  setSetting,
  createSession,
  getSession,
  destroySession,
  notify,
  DEFAULT_SETTINGS,
};
