import {
  getAdminMode,
  getSessionSecret,
  hashPasscode,
  randomHex,
  signAdminToken,
  timingSafeTextEqual,
  verifyAdminToken,
  verifyPasscodeHash,
} from '../_lib/auth';
import type { CloudflareEnv, D1Database, PagesContext } from '../_lib/cf-types';
import {
  ensureSchema,
  isValidToken,
  normalizeBdPhone,
  normalizeTrxId,
  type SubmissionRow,
} from '../_lib/db';

const MAX_BODY_BYTES = 262_144;

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function readJsonBody(
  request: Request
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; response: Response }> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    return {
      ok: false,
      response: jsonResponse({ ok: false, error: 'রিকোয়েস্টের আকার অতিরিক্ত বড়' }, 413),
    };
  }
  if (!text.trim()) {
    return { ok: true, data: {} };
  }
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        response: jsonResponse({ ok: false, error: 'অবৈধ JSON ডেটা' }, 400),
      };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return {
      ok: false,
      response: jsonResponse({ ok: false, error: 'অবৈধ JSON ডেটা' }, 400),
    };
  }
}

async function requireAdmin(
  request: Request,
  env: CloudflareEnv,
  db: D1Database
): Promise<Response | null> {
  const authHeader = request.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse({ ok: false, error: 'অ্যাডমিন অনুমোদন প্রয়োজন' }, 401);
  }
  const token = authHeader.slice(7).trim();
  const secret = await getSessionSecret(env, db);
  const valid = await verifyAdminToken(token, secret);
  if (!valid) {
    return jsonResponse({ ok: false, error: 'সেশন মেয়াদোত্তীর্ণ বা অবৈধ' }, 401);
  }
  return null;
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  if (method === 'GET' && pathname === '/api/health') {
    return jsonResponse({ ok: true });
  }

  if (method === 'GET' && pathname === '/api/config') {
    return jsonResponse({
      price: (env.UDYOG_PRICE || '').trim() || '120',
      bkash: (env.UDYOG_BKASH || '').trim() || '01927743122',
      whatsapp: (env.UDYOG_WHATSAPP || '').trim() || '01600767393',
      dl_limit: 0,
      deadline: (env.UDYOG_DEADLINE || '').trim() || '2026-12-30',
      notice: (env.UDYOG_NOTICE || '').trim() || '',
    });
  }

  const db = env.DB;
  if (!db) {
    return jsonResponse(
      { ok: false, error: 'ডাটাবেস বাইন্ডিং (DB) কনফিগার করা হয়নি' },
      500
    );
  }

  await ensureSchema(db);

  // POST /api/payments
  if (method === 'POST' && pathname === '/api/payments') {
    const parsed = await readJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const phone = normalizeBdPhone(body.phone);
    if (!phone) {
      return jsonResponse(
        { ok: false, error: 'সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (০১XXXXXXXXX)' },
        400
      );
    }

    const trx = normalizeTrxId(body.trx);
    if (!trx) {
      return jsonResponse(
        { ok: false, error: 'সঠিক ৬–১৬ অক্ষরের বিকাশ TrxID দিন (ইংরেজি অক্ষর ও সংখ্যা)' },
        400
      );
    }

    const senderRaw = String(body.sender || '').trim();
    const sender = senderRaw ? normalizeBdPhone(senderRaw) : phone;
    if (senderRaw && !sender) {
      return jsonResponse(
        { ok: false, error: 'যে বিকাশ নম্বর থেকে পাঠিয়েছেন তা ১১ সংখ্যার সঠিক নম্বর হতে হবে' },
        400
      );
    }

    if (
      !body.formState ||
      typeof body.formState !== 'object' ||
      Array.isArray(body.formState)
    ) {
      return jsonResponse({ ok: false, error: 'ফরমের তথ্য সঠিক নয়' }, 400);
    }

    const formJson = JSON.stringify(body.formState);
    if (formJson.length > 200_000) {
      return jsonResponse({ ok: false, error: 'ফরমের তথ্য অতিরিক্ত বড়' }, 413);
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

    const existing = await db
      .prepare('SELECT * FROM submissions WHERE phone = ? AND trx = ? LIMIT 1')
      .bind(phone, trx)
      .first<SubmissionRow>();

    if (existing) {
      const nextStatus = existing.status === 'approved' ? 'approved' : 'pending';
      await db
        .prepare(
          `UPDATE submissions
           SET sender = ?, applicant_name = ?, project_type = ?, pct = ?, form_json = ?, status = ?, updated_at = ?
           WHERE token = ?`
        )
        .bind(
          sender,
          applicantName,
          projectType,
          pct,
          formJson,
          nextStatus,
          now,
          existing.token
        )
        .run();

      return jsonResponse({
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
    }

    const token = randomHex(16);
    await db
      .prepare(
        `INSERT INTO submissions
         (token, phone, trx, sender, applicant_name, project_type, pct, form_json, status, download_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)`
      )
      .bind(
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
      )
      .run();

    return jsonResponse(
      {
        ok: true,
        token,
        phone,
        trx,
        sender,
        status: 'pending',
        downloadPath: `/?form=${token}`,
        downloadCount: 0,
        createdAt: now,
      },
      201
    );
  }

  // POST /api/forms/:token/downloaded
  const dlMatch = pathname.match(/^\/api\/forms\/([^/]+)\/downloaded$/);
  if (method === 'POST' && dlMatch) {
    const token = decodeURIComponent(dlMatch[1]);
    if (!isValidToken(token)) {
      return jsonResponse({ ok: false, error: 'অবৈধ ডাউনলোড লিংক' }, 400);
    }

    const existing = await db
      .prepare('SELECT status, download_count FROM submissions WHERE token = ?')
      .bind(token)
      .first<{ status: string; download_count: number }>();

    if (!existing) {
      return jsonResponse({ ok: false, error: 'সংরক্ষিত ফরম পাওয়া যায়নি' }, 404);
    }

    if (existing.status !== 'approved') {
      return jsonResponse(
        {
          ok: false,
          error: 'পেমেন্ট এখনও অনুমোদিত হয়নি — যাচাইয়ের পর ডাউনলোড করতে পারবেন',
        },
        403
      );
    }

    const now = new Date().toISOString();
    const parsed = await readJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    if (
      body.formState &&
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

        await db
          .prepare(
            `UPDATE submissions
             SET download_count = download_count + 1,
                 applicant_name = ?,
                 project_type = ?,
                 pct = ?,
                 form_json = ?,
                 updated_at = ?
             WHERE token = ?`
          )
          .bind(applicantName, projectType, pct, formJson, now, token)
          .run();
      } else {
        await db
          .prepare(
            'UPDATE submissions SET download_count = download_count + 1, updated_at = ? WHERE token = ?'
          )
          .bind(now, token)
          .run();
      }
    } else {
      await db
        .prepare(
          'UPDATE submissions SET download_count = download_count + 1, updated_at = ? WHERE token = ?'
        )
        .bind(now, token)
        .run();
    }

    const updated = await db
      .prepare('SELECT download_count FROM submissions WHERE token = ?')
      .bind(token)
      .first<{ download_count: number }>();

    return jsonResponse({
      ok: true,
      downloadCount: updated?.download_count ?? existing.download_count + 1,
    });
  }

  // GET /api/forms/:token
  const formMatch = pathname.match(/^\/api\/forms\/([^/]+)$/);
  if (method === 'GET' && formMatch) {
    const token = decodeURIComponent(formMatch[1]);
    if (!isValidToken(token)) {
      return jsonResponse({ ok: false, error: 'অবৈধ ডাউনলোড লিংক' }, 400);
    }

    const row = await db
      .prepare('SELECT * FROM submissions WHERE token = ?')
      .bind(token)
      .first<SubmissionRow>();

    if (!row) {
      return jsonResponse({ ok: false, error: 'সংরক্ষিত ফরম পাওয়া যায়নি' }, 404);
    }

    try {
      const formState = JSON.parse(row.form_json) as Record<string, unknown>;
      return jsonResponse({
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
      return jsonResponse({ ok: false, error: 'ফরমের ডেটা পড়া যায়নি' }, 500);
    }
  }

  // GET /api/admin/status
  if (method === 'GET' && pathname === '/api/admin/status') {
    const mode = await getAdminMode(env, db);
    return jsonResponse({
      ok: true,
      mode,
      configured: mode !== 'unclaimed',
    });
  }

  // POST /api/admin/setup
  if (method === 'POST' && pathname === '/api/admin/setup') {
    const mode = await getAdminMode(env, db);
    if (mode !== 'unclaimed') {
      return jsonResponse(
        { ok: false, error: 'অ্যাডমিন পাসওয়ার্ড ইতিমধ্যেই সেট করা আছে' },
        409
      );
    }

    const parsed = await readJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const passcode = String(parsed.data.passcode || '').trim();
    if (passcode.length < 6 || passcode.length > 128) {
      return jsonResponse(
        { ok: false, error: 'কমপক্ষে ৬ অক্ষরের অ্যাডমিন পাসওয়ার্ড দিন' },
        400
      );
    }

    const hash = await hashPasscode(passcode);
    const now = new Date().toISOString();
    const res = await db
      .prepare(
        'INSERT OR IGNORE INTO admin_settings (id, passcode_hash, created_at) VALUES (1, ?, ?)'
      )
      .bind(hash, now)
      .run();

    if ((res.meta.changes ?? 0) === 0) {
      return jsonResponse(
        { ok: false, error: 'অ্যাডমিন পাসওয়ার্ড ইতিমধ্যেই সেট করা আছে' },
        409
      );
    }

    const secret = await getSessionSecret(env, db);
    const token = await signAdminToken(secret);
    return jsonResponse({ ok: true, token }, 201);
  }

  // POST /api/admin/login
  if (method === 'POST' && pathname === '/api/admin/login') {
    const parsed = await readJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const passcode = String(parsed.data.passcode || '').trim();
    if (!passcode) {
      return jsonResponse({ ok: false, error: 'পাসওয়ার্ড দিন' }, 400);
    }

    const envPass = (env.ADMIN_PASSCODE || '').trim();
    if (envPass) {
      const ok = await timingSafeTextEqual(passcode, envPass);
      if (!ok) {
        return jsonResponse({ ok: false, error: 'ভুল অ্যাডমিন পাসওয়ার্ড' }, 401);
      }
      const secret = await getSessionSecret(env, db);
      return jsonResponse({ ok: true, token: await signAdminToken(secret) });
    }

    const row = await db
      .prepare('SELECT passcode_hash FROM admin_settings WHERE id = 1')
      .first<{ passcode_hash: string }>();

    if (!row) {
      return jsonResponse({ ok: false, error: 'প্রথমে অ্যাডমিন পাসওয়ার্ড সেট করুন' }, 400);
    }

    const valid = await verifyPasscodeHash(passcode, row.passcode_hash);
    if (!valid) {
      return jsonResponse({ ok: false, error: 'ভুল অ্যাডমিন পাসওয়ার্ড' }, 401);
    }

    const secret = await getSessionSecret(env, db);
    return jsonResponse({ ok: true, token: await signAdminToken(secret) });
  }

  // GET /api/admin/submissions
  if (method === 'GET' && pathname === '/api/admin/submissions') {
    const authErr = await requireAdmin(request, env, db);
    if (authErr) return authErr;

    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const { results: rows } = await db
      .prepare(
        `SELECT token, phone, trx, sender, applicant_name, project_type, pct, status, download_count, created_at, updated_at
         FROM submissions
         ORDER BY created_at DESC
         LIMIT 500`
      )
      .all<Omit<SubmissionRow, 'form_json'>>();

    const filtered = q
      ? rows.filter(
          (r) =>
            r.phone.toLowerCase().includes(q) ||
            r.trx.toLowerCase().includes(q) ||
            r.applicant_name.toLowerCase().includes(q) ||
            r.token.toLowerCase().includes(q)
        )
      : rows;

    return jsonResponse({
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
  }

  // PATCH /api/admin/submissions/:token/status
  const statusMatch = pathname.match(/^\/api\/admin\/submissions\/([^/]+)\/status$/);
  if (method === 'PATCH' && statusMatch) {
    const authErr = await requireAdmin(request, env, db);
    if (authErr) return authErr;

    const token = decodeURIComponent(statusMatch[1]);
    if (!isValidToken(token)) {
      return jsonResponse({ ok: false, error: 'অবৈধ টোকেন' }, 400);
    }

    const parsed = await readJsonBody(request);
    if (!parsed.ok) return parsed.response;
    const nextStatus = parsed.data.status;
    if (
      nextStatus !== 'pending' &&
      nextStatus !== 'approved' &&
      nextStatus !== 'rejected'
    ) {
      return jsonResponse({ ok: false, error: 'অবৈধ স্ট্যাটাস' }, 400);
    }

    const now = new Date().toISOString();
    const info = await db
      .prepare('UPDATE submissions SET status = ?, updated_at = ? WHERE token = ?')
      .bind(nextStatus, now, token)
      .run();

    if ((info.meta.changes ?? 0) === 0) {
      return jsonResponse({ ok: false, error: 'রেকর্ড পাওয়া যায়নি' }, 404);
    }

    return jsonResponse({ ok: true, token, status: nextStatus, updatedAt: now });
  }

  // DELETE /api/admin/submissions/:token
  const delMatch = pathname.match(/^\/api\/admin\/submissions\/([^/]+)$/);
  if (method === 'DELETE' && delMatch) {
    const authErr = await requireAdmin(request, env, db);
    if (authErr) return authErr;

    const token = decodeURIComponent(delMatch[1]);
    if (!isValidToken(token)) {
      return jsonResponse({ ok: false, error: 'অবৈধ টোকেন' }, 400);
    }

    const info = await db
      .prepare('DELETE FROM submissions WHERE token = ?')
      .bind(token)
      .run();

    if ((info.meta.changes ?? 0) === 0) {
      return jsonResponse({ ok: false, error: 'রেকর্ড পাওয়া যায়নি' }, 404);
    }

    return jsonResponse({ ok: true });
  }

  return jsonResponse({ ok: false, error: 'Not found' }, 404);
}
