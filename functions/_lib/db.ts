import type { D1Database } from './cf-types';

export interface SubmissionRow {
  token: string;
  phone: string;
  trx: string;
  sender: string;
  applicant_name: string;
  project_type: string;
  pct: number;
  form_json: string;
  status: 'pending' | 'approved' | 'rejected';
  download_count: number;
  created_at: string;
  updated_at: string;
}

const initializedDbs = new WeakSet<object>();

export async function ensureSchema(db: D1Database): Promise<void> {
  if (initializedDbs.has(db)) return;

  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS submissions (
        token TEXT PRIMARY KEY,
        phone TEXT NOT NULL,
        trx TEXT NOT NULL,
        sender TEXT NOT NULL,
        applicant_name TEXT NOT NULL,
        project_type TEXT NOT NULL,
        pct INTEGER NOT NULL DEFAULT 0,
        form_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        download_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    ),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS idx_submissions_created ON submissions(created_at DESC)'
    ),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS idx_submissions_phone_trx ON submissions(phone, trx)'
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS admin_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        passcode_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS server_secrets (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        session_secret TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`
    ),
  ]);

  const cols = await db
    .prepare('PRAGMA table_info(submissions)')
    .all<{ name: string }>();
  if (!cols.results.some((c) => c.name === 'status')) {
    await db
      .prepare("ALTER TABLE submissions ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'")
      .run();
  }

  initializedDbs.add(db);
}

export function toEnDigits(raw: unknown): string {
  const bnDigits = '০১২৩৪৫৬৭৮৯';
  return String(raw == null ? '' : raw).replace(/[০-৯]/g, (d) =>
    String(bnDigits.indexOf(d))
  );
}

export function normalizeBdPhone(raw: unknown): string {
  let d = toEnDigits(raw).replace(/\D/g, '');
  if (d.startsWith('880')) d = d.slice(2);
  return /^01[3-9]\d{8}$/.test(d) ? d : '';
}

export function normalizeTrxId(raw: unknown): string {
  const cleaned = toEnDigits(raw)
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  return /^[A-Z0-9]{6,16}$/.test(cleaned) ? cleaned : '';
}

export function isValidToken(token: unknown): token is string {
  return typeof token === 'string' && /^[a-f0-9]{32}$/.test(token);
}
