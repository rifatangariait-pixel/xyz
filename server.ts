import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// Runtime-only signing secret with random fallback (never written to files)
const SESSION_SECRET =
  (process.env.SESSION_SECRET || '').trim() ||
  crypto.randomBytes(32).toString('hex');

const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(path.join(dataDir, 'udyog.db'));
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS submissions (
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
  );
  CREATE INDEX IF NOT EXISTS idx_submissions_created ON submissions(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_submissions_phone_trx ON submissions(phone, trx);

  CREATE TABLE IF NOT EXISTS admin_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    passcode_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

// Safe migration if submissions table existed before status column was added
const subCols = db.prepare('PRAGMA table_info(submissions)').all() as Array<{
  name: string;
}>;
if (!subCols.some((c) => c.name === 'status')) {
  db.exec("ALTER TABLE submissions ADD COLUMN status TEXT NOT NULL DEFAULT 'pending';");
}

function toEnDigits(raw: unknown): string {
  const bnDigits = '০১২৩৪৫৬৭৮৯';
  return String(raw == null ? '' : raw).replace(/[০-৯]/g, (d) =>
    String(bnDigits.indexOf(d))
  );
}

function normalizeBdPhone(raw: unknown): string {
  let d = toEnDigits(raw).replace(/\D/g, '');
  if (d.startsWith('880')) d = d.slice(2);
  return /^01[3-9]\d{8}$/.test(d) ? d : '';
}

function normalizeTrxId(raw: unknown): string {
  const cleaned = toEnDigits(raw)
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  return /^[A-Z0-9]{6,16}$/.test(cleaned) ? cleaned : '';
}

function isValidToken(token: unknown): token is string {
  return typeof token === 'string' && /^[a-f0-9]{32}$/.test(token);
}

function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPasscodeHash(passcode: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  const expected = Buffer.from(hexHash, 'hex');
  const actual = crypto.scryptSync(passcode, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function getAdminMode(): 'env' | 'claimed' | 'unclaimed' {
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPass) return 'env';
  const row = db
    .prepare('SELECT id FROM admin_settings WHERE id = 1')
    .get() as { id: number } | undefined;
  return row ? 'claimed' : 'unclaimed';
}

function signAdminToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      iat: Date.now(),
      exp: Date.now() + 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  const dot = token.indexOf('.');
  if (dot <= 0) return false;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!payload || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return false;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as { role?: string; exp?: number };
    return (
      parsed.role === 'admin' &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ ok: false, error: 'অ্যাডমিন অনুমোদন প্রয়োজন' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!verifyAdminToken(token)) {
    res.status(401).json({ ok: false, error: 'সেশন মেয়াদোত্তীর্ণ বা অবৈধ' });
    return;
  }
  next();
}

interface SubmissionRow {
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

const app = express();
app.use(express.json({ limit: '256kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/config', (_req, res) => {
  res.json({
    price: '120',
    bkash: '01927743122',
    whatsapp: '01600767393',
    dl_limit: 0,
    deadline: '2026-12-30',
    notice: '',
  });
});

app.post('/api/payments', (req, res) => {
  const body = req.body as {
    phone?: unknown;
    trx?: unknown;
    sender?: unknown;
    formState?: unknown;
    pct?: unknown;
  };

  const phone = normalizeBdPhone(body?.phone);
  if (!phone) {
    res.status(400).json({
      ok: false,
      error: 'সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (০১XXXXXXXXX)',
    });
    return;
  }

  const trx = normalizeTrxId(body?.trx);
  if (!trx) {
    res.status(400).json({
      ok: false,
      error: 'সঠিক ৬–১৬ অক্ষরের বিকাশ TrxID দিন (ইংরেজি অক্ষর ও সংখ্যা)',
    });
    return;
  }

  const senderRaw = String(body?.sender || '').trim();
  const sender = senderRaw ? normalizeBdPhone(senderRaw) : phone;
  if (senderRaw && !sender) {
    res.status(400).json({
      ok: false,
      error: 'যে বিকাশ নম্বর থেকে পাঠিয়েছেন তা ১১ সংখ্যার সঠিক নম্বর হতে হবে',
    });
    return;
  }

  if (
    !body?.formState ||
    typeof body.formState !== 'object' ||
    Array.isArray(body.formState)
  ) {
    res.status(400).json({ ok: false, error: 'ফরমের তথ্য সঠিক নয়' });
    return;
  }

  const formJson = JSON.stringify(body.formState);
  if (formJson.length > 200_000) {
    res.status(413).json({ ok: false, error: 'ফরমের তথ্য অতিরিক্ত বড়' });
    return;
  }

  const stateObj = body.formState as Record<string, unknown>;
  const applicantName = String(
    stateObj.name_bn || stateObj.name_en || 'নাম উল্লেখ নেই'
  )
    .trim()
    .slice(0, 120);
  const projectType = String(stateObj._type || 'other')
    .trim()
    .slice(0, 40);
  const pct = Math.max(0, Math.min(100, Math.round(Number(body.pct || 0))));
  const now = new Date().toISOString();

  const existing = db
    .prepare('SELECT * FROM submissions WHERE phone = ? AND trx = ? LIMIT 1')
    .get(phone, trx) as SubmissionRow | undefined;

  if (existing) {
    const nextStatus =
      existing.status === 'approved' ? 'approved' : 'pending';
    db.prepare(
      `UPDATE submissions
       SET sender = ?, applicant_name = ?, project_type = ?, pct = ?, form_json = ?, status = ?, updated_at = ?
       WHERE token = ?`
    ).run(
      sender,
      applicantName,
      projectType,
      pct,
      formJson,
      nextStatus,
      now,
      existing.token
    );

    res.json({
      ok: true,
      token: existing.token,
      phone,
      trx,
      sender,
      status: nextStatus,
      downloadPath: `/?form=${existing.token}`,
      downloadCount: existing.download_count,
      createdAt: existing.created_at,
    });
    return;
  }

  const token = crypto.randomBytes(16).toString('hex');
  db.prepare(
    `INSERT INTO submissions
     (token, phone, trx, sender, applicant_name, project_type, pct, form_json, status, download_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)`
  ).run(
    token,
    phone,
    trx,
    sender,
    applicantName,
    projectType,
    pct,
    formJson,
    now,
    now
  );

  res.status(201).json({
    ok: true,
    token,
    phone,
    trx,
    sender,
    status: 'pending',
    downloadPath: `/?form=${token}`,
    downloadCount: 0,
    createdAt: now,
  });
});

app.get('/api/forms/:token', (req, res) => {
  const { token } = req.params;
  if (!isValidToken(token)) {
    res.status(400).json({ ok: false, error: 'অবৈধ ডাউনলোড লিংক' });
    return;
  }

  const row = db
    .prepare('SELECT * FROM submissions WHERE token = ?')
    .get(token) as SubmissionRow | undefined;

  if (!row) {
    res.status(404).json({ ok: false, error: 'সংরক্ষিত ফরম পাওয়া যায়নি' });
    return;
  }

  try {
    const formState = JSON.parse(row.form_json) as Record<string, unknown>;
    res.json({
      ok: true,
      token: row.token,
      phone: row.phone,
      trx: row.trx,
      sender: row.sender,
      applicantName: row.applicant_name,
      projectType: row.project_type,
      pct: row.pct,
      status: row.status || 'pending',
      formState,
      downloadPath: `/?form=${row.token}`,
      downloadCount: row.download_count,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  } catch {
    res.status(500).json({ ok: false, error: 'ফরমের ডেটা পড়া যায়নি' });
  }
});

app.post('/api/forms/:token/downloaded', (req, res) => {
  const { token } = req.params;
  if (!isValidToken(token)) {
    res.status(400).json({ ok: false, error: 'অবৈধ ডাউনলোড লিংক' });
    return;
  }

  const existing = db
    .prepare('SELECT status, download_count FROM submissions WHERE token = ?')
    .get(token) as { status: string; download_count: number } | undefined;

  if (!existing) {
    res.status(404).json({ ok: false, error: 'সংরক্ষিত ফরম পাওয়া যায়নি' });
    return;
  }

  if (existing.status !== 'approved') {
    res.status(403).json({
      ok: false,
      error: 'পেমেন্ট এখনও অনুমোদিত হয়নি — যাচাইয়ের পর ডাউনলোড করতে পারবেন',
    });
    return;
  }

  const now = new Date().toISOString();
  const body = req.body as { formState?: unknown; pct?: unknown } | undefined;

  if (
    body?.formState &&
    typeof body.formState === 'object' &&
    !Array.isArray(body.formState)
  ) {
    const formJson = JSON.stringify(body.formState);
    if (formJson.length <= 200_000) {
      const stateObj = body.formState as Record<string, unknown>;
      const applicantName = String(
        stateObj.name_bn || stateObj.name_en || 'নাম উল্লেখ নেই'
      )
        .trim()
        .slice(0, 120);
      const projectType = String(stateObj._type || 'other')
        .trim()
        .slice(0, 40);
      const pct = Math.max(0, Math.min(100, Math.round(Number(body.pct || 0))));

      db.prepare(
        `UPDATE submissions
         SET download_count = download_count + 1,
             applicant_name = ?,
             project_type = ?,
             pct = ?,
             form_json = ?,
             updated_at = ?
         WHERE token = ?`
      ).run(applicantName, projectType, pct, formJson, now, token);
    } else {
      db.prepare(
        'UPDATE submissions SET download_count = download_count + 1, updated_at = ? WHERE token = ?'
      ).run(now, token);
    }
  } else {
    db.prepare(
      'UPDATE submissions SET download_count = download_count + 1, updated_at = ? WHERE token = ?'
    ).run(now, token);
  }

  const updated = db
    .prepare('SELECT download_count FROM submissions WHERE token = ?')
    .get(token) as { download_count: number } | undefined;

  res.json({ ok: true, downloadCount: updated?.download_count || existing.download_count + 1 });
});

app.get('/api/admin/status', (_req, res) => {
  const mode = getAdminMode();
  res.json({
    ok: true,
    mode,
    configured: mode !== 'unclaimed',
  });
});

app.post('/api/admin/setup', (req, res) => {
  const mode = getAdminMode();
  if (mode !== 'unclaimed') {
    res.status(409).json({
      ok: false,
      error: 'অ্যাডমিন পাসওয়ার্ড ইতিমধ্যেই সেট করা আছে',
    });
    return;
  }

  const passcode = String((req.body as { passcode?: unknown })?.passcode || '').trim();
  if (passcode.length < 6 || passcode.length > 128) {
    res.status(400).json({
      ok: false,
      error: 'কমপক্ষে ৬ অক্ষরের অ্যাডমিন পাসওয়ার্ড দিন',
    });
    return;
  }

  const hash = hashPasscode(passcode);
  const now = new Date().toISOString();
  const info = db
    .prepare(
      'INSERT OR IGNORE INTO admin_settings (id, passcode_hash, created_at) VALUES (1, ?, ?)'
    )
    .run(hash, now);

  if (info.changes === 0) {
    res.status(409).json({
      ok: false,
      error: 'অ্যাডমিন পাসওয়ার্ড ইতিমধ্যেই সেট করা আছে',
    });
    return;
  }

  res.status(201).json({ ok: true, token: signAdminToken() });
});

app.post('/api/admin/login', (req, res) => {
  const passcode = String((req.body as { passcode?: unknown })?.passcode || '').trim();
  if (!passcode) {
    res.status(400).json({ ok: false, error: 'পাসওয়ার্ড দিন' });
    return;
  }

  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPass) {
    if (!timingSafeTextEqual(passcode, envPass)) {
      res.status(401).json({ ok: false, error: 'ভুল অ্যাডমিন পাসওয়ার্ড' });
      return;
    }
    res.json({ ok: true, token: signAdminToken() });
    return;
  }

  const row = db
    .prepare('SELECT passcode_hash FROM admin_settings WHERE id = 1')
    .get() as { passcode_hash: string } | undefined;

  if (!row) {
    res.status(400).json({
      ok: false,
      error: 'প্রথমে অ্যাডমিন পাসওয়ার্ড সেট করুন',
    });
    return;
  }

  if (!verifyPasscodeHash(passcode, row.passcode_hash)) {
    res.status(401).json({ ok: false, error: 'ভুল অ্যাডমিন পাসওয়ার্ড' });
    return;
  }

  res.json({ ok: true, token: signAdminToken() });
});

app.get('/api/admin/submissions', requireAdmin, (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const rows = db
    .prepare(
      `SELECT token, phone, trx, sender, applicant_name, project_type, pct, status, download_count, created_at, updated_at
       FROM submissions
       ORDER BY created_at DESC
       LIMIT 500`
    )
    .all() as Omit<SubmissionRow, 'form_json'>[];

  const filtered = q
    ? rows.filter(
        (r) =>
          r.phone.toLowerCase().includes(q) ||
          r.trx.toLowerCase().includes(q) ||
          r.applicant_name.toLowerCase().includes(q) ||
          r.token.toLowerCase().includes(q)
      )
    : rows;

  res.json({
    ok: true,
    submissions: filtered.map((r) => ({
      token: r.token,
      phone: r.phone,
      trx: r.trx,
      sender: r.sender,
      applicantName: r.applicant_name,
      projectType: r.project_type,
      pct: r.pct,
      status: r.status || 'pending',
      downloadCount: r.download_count,
      downloadPath: `/?form=${r.token}`,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
  });
});

app.patch('/api/admin/submissions/:token/status', requireAdmin, (req, res) => {
  const { token } = req.params;
  if (!isValidToken(token)) {
    res.status(400).json({ ok: false, error: 'অবৈধ টোকেন' });
    return;
  }

  const nextStatus = (req.body as { status?: unknown })?.status;
  if (
    nextStatus !== 'pending' &&
    nextStatus !== 'approved' &&
    nextStatus !== 'rejected'
  ) {
    res.status(400).json({ ok: false, error: 'অবৈধ স্ট্যাটাস' });
    return;
  }

  const now = new Date().toISOString();
  const info = db
    .prepare('UPDATE submissions SET status = ?, updated_at = ? WHERE token = ?')
    .run(nextStatus, now, token);

  if (info.changes === 0) {
    res.status(404).json({ ok: false, error: 'রেকর্ড পাওয়া যায়নি' });
    return;
  }

  res.json({ ok: true, token, status: nextStatus, updatedAt: now });
});

app.delete('/api/admin/submissions/:token', requireAdmin, (req, res) => {
  const { token } = req.params;
  if (!isValidToken(token)) {
    res.status(400).json({ ok: false, error: 'অবৈধ টোকেন' });
    return;
  }
  const info = db.prepare('DELETE FROM submissions WHERE token = ?').run(token);
  if (info.changes === 0) {
    res.status(404).json({ ok: false, error: 'রেকর্ড পাওয়া যায়নি' });
    return;
  }
  res.json({ ok: true });
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`UDYOG server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
