import assert from 'node:assert/strict';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import test from 'node:test';
import type {
  CloudflareEnv,
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '../../functions/_lib/cf-types';
import { onRequest } from '../../functions/api/[[path]]';
import worker from '../../worker';

function createMockD1(): D1Database {
  const sqlite = new DatabaseSync(':memory:');

  function makeStatement(query: string, bound: unknown[] = []): D1PreparedStatement {
    return {
      bind(...values: unknown[]) {
        return makeStatement(query, values);
      },
      async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
        const row = sqlite
          .prepare(query)
          .get(...(bound as SQLInputValue[])) as Record<string, unknown> | undefined;
        if (!row) return null;
        if (colName) return (row[colName] as T) ?? null;
        return row as T;
      },
      async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const results = sqlite
          .prepare(query)
          .all(...(bound as SQLInputValue[])) as T[];
        return { results, success: true, meta: { changes: 0 } };
      },
      async run(): Promise<D1Result> {
        const info = sqlite.prepare(query).run(...(bound as SQLInputValue[]));
        return {
          results: [],
          success: true,
          meta: {
            changes: Number(info.changes ?? 0),
            last_row_id: Number(info.lastInsertRowid ?? 0),
          },
        };
      },
    };
  }

  return {
    prepare(query: string) {
      return makeStatement(query);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const out: D1Result<T>[] = [];
      for (const stmt of statements) {
        out.push((await stmt.run()) as D1Result<T>);
      }
      return out;
    },
  };
}

async function callApi(
  env: CloudflareEnv,
  path: string,
  init: RequestInit = {}
): Promise<{ status: number; data: Record<string, unknown> }> {
  const req = new Request(`https://udyog.pages.dev${path}`, init);
  const res = await onRequest({ request: req, env });
  const data = (await res.json()) as Record<string, unknown>;
  return { status: res.status, data };
}

test('Cloudflare Pages Functions full payment -> pending -> admin approve -> unlimited download flow', async () => {
  const env: CloudflareEnv = {
    DB: createMockD1(),
  };

  // 1. Config & Health
  const health = await callApi(env, '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);

  const cfg = await callApi(env, '/api/config');
  assert.equal(cfg.status, 200);
  assert.equal(cfg.data.price, '120');
  assert.equal(cfg.data.bkash, '01927743122');
  assert.equal(cfg.data.whatsapp, '01600767393');

  // 2. First-run admin setup (no ADMIN_PASSCODE in env)
  const st1 = await callApi(env, '/api/admin/status');
  assert.equal(st1.data.mode, 'unclaimed');

  const setupRes = await callApi(env, '/api/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode: 'secret1234' }),
  });
  assert.equal(setupRes.status, 201);
  assert.equal(setupRes.data.ok, true);
  assert.equal(typeof setupRes.data.token, 'string');

  const st2 = await callApi(env, '/api/admin/status');
  assert.equal(st2.data.mode, 'claimed');

  // 3. Submit payment -> pending status
  const payRes = await callApi(env, '/api/payments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phone: '01711223344',
      trx: 'CFTRX1234',
      sender: '01811223344',
      pct: 80,
      formState: { name_bn: 'টেস্ট উদ্যোক্তা', _type: 'service' },
    }),
  });
  assert.equal(payRes.status, 201);
  assert.equal(payRes.data.status, 'pending');
  const token = String(payRes.data.token);
  assert.match(token, /^[a-f0-9]{32}$/);

  // 4. Download blocked while pending
  const blockedDl = await callApi(env, `/api/forms/${token}/downloaded`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(blockedDl.status, 403);

  // 5. Unauthorized admin access blocked
  const unauthSubs = await callApi(env, '/api/admin/submissions');
  assert.equal(unauthSubs.status, 401);

  // 6. Admin login & reject -> still blocked
  const loginRes = await callApi(env, '/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode: 'secret1234' }),
  });
  assert.equal(loginRes.status, 200);
  const adminToken = String(loginRes.data.token);

  const rejectRes = await callApi(env, `/api/admin/submissions/${token}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ status: 'rejected' }),
  });
  assert.equal(rejectRes.status, 200);
  assert.equal(rejectRes.data.status, 'rejected');

  const blockedAfterReject = await callApi(env, `/api/forms/${token}/downloaded`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(blockedAfterReject.status, 403);

  // 7. Admin approve -> unlimited downloads work
  const approveRes = await callApi(env, `/api/admin/submissions/${token}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ status: 'approved' }),
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.status, 'approved');

  const dl1 = await callApi(env, `/api/forms/${token}/downloaded`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(dl1.status, 200);
  assert.equal(dl1.data.downloadCount, 1);

  const dl2 = await callApi(env, `/api/forms/${token}/downloaded`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(dl2.status, 200);
  assert.equal(dl2.data.downloadCount, 2);

  // 8. Admin delete
  const delRes = await callApi(env, `/api/admin/submissions/${token}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(delRes.status, 200);

  const afterDel = await callApi(env, `/api/forms/${token}`);
  assert.equal(afterDel.status, 404);
});

test('Cloudflare Pages Functions ADMIN_PASSCODE env override works', async () => {
  const env: CloudflareEnv = {
    DB: createMockD1(),
    ADMIN_PASSCODE: 'cf_env_pass_99',
    SESSION_SECRET: 'custom_session_secret_value',
  };

  const st = await callApi(env, '/api/admin/status');
  assert.equal(st.data.mode, 'env');

  const bad = await callApi(env, '/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode: 'wrong' }),
  });
  assert.equal(bad.status, 401);

  const good = await callApi(env, '/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode: 'cf_env_pass_99' }),
  });
  assert.equal(good.status, 200);

  const subs = await callApi(env, '/api/admin/submissions', {
    headers: { Authorization: `Bearer ${String(good.data.token)}` },
  });
  assert.equal(subs.status, 200);
  assert.deepEqual(subs.data.submissions, []);
});

test('Worker entrypoint routes /api/* to API and other paths to ASSETS', async () => {
  let assetCalledFor = '';
  const env: CloudflareEnv = {
    DB: createMockD1(),
    ASSETS: {
      async fetch(input: Request | string) {
        assetCalledFor = typeof input === 'string' ? input : new URL(input.url).pathname;
        return new Response('SPA_HTML', { status: 200 });
      },
    },
  };

  const apiRes = await worker.fetch(new Request('https://udyog.workers.dev/api/config'), env);
  assert.equal(apiRes.status, 200);
  const cfg = (await apiRes.json()) as Record<string, unknown>;
  assert.equal(cfg.bkash, '01927743122');

  const spaRes = await worker.fetch(new Request('https://udyog.workers.dev/admin'), env);
  assert.equal(spaRes.status, 200);
  assert.equal(await spaRes.text(), 'SPA_HTML');
  assert.equal(assetCalledFor, '/admin');
});
