import type { CloudflareEnv, D1Database } from './cf-types';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> | null {
  if (hex.length % 2 !== 0 || !/^[a-f0-9]*$/i.test(hex)) return null;
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> | null {
  try {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') +
      '='.repeat((4 - (str.length % 4)) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function timingSafeTextEqual(a: string, b: string): Promise<boolean> {
  const [da, db] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ]);
  return constantTimeEqual(new Uint8Array(da), new Uint8Array(db));
}

export async function hashPasscode(passcode: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passcode),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' },
    key,
    256
  );
  return `pbkdf2$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
}

export async function verifyPasscodeHash(
  passcode: string,
  stored: string
): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'pbkdf2') return false;
  const salt = hexToBytes(parts[1]);
  const expected = hexToBytes(parts[2]);
  if (!salt || !expected) return false;

  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passcode),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' },
    key,
    256
  );
  return constantTimeEqual(new Uint8Array(bits), expected);
}

export async function getSessionSecret(
  env: CloudflareEnv,
  db: D1Database
): Promise<string> {
  const fromEnv = (env.SESSION_SECRET || '').trim();
  if (fromEnv) return fromEnv;

  const existing = await db
    .prepare('SELECT session_secret FROM server_secrets WHERE id = 1')
    .first<{ session_secret: string }>();
  if (existing?.session_secret) return existing.session_secret;

  const generated = randomHex(32);
  const now = new Date().toISOString();
  await db
    .prepare(
      'INSERT OR IGNORE INTO server_secrets (id, session_secret, created_at) VALUES (1, ?, ?)'
    )
    .bind(generated, now)
    .run();

  const row = await db
    .prepare('SELECT session_secret FROM server_secrets WHERE id = 1')
    .first<{ session_secret: string }>();
  return row?.session_secret || generated;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signAdminToken(secret: string): Promise<string> {
  const payload = toBase64Url(
    encoder.encode(
      JSON.stringify({
        role: 'admin',
        iat: Date.now(),
        exp: Date.now() + 24 * 60 * 60 * 1000,
      })
    )
  );
  const key = await importHmacKey(secret);
  const sigBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(sigBuf))}`;
}

export async function verifyAdminToken(
  token: string,
  secret: string
): Promise<boolean> {
  const dot = token.indexOf('.');
  if (dot <= 0) return false;
  const payload = token.slice(0, dot);
  const sigStr = token.slice(dot + 1);
  if (!payload || !sigStr) return false;

  const sigBytes = fromBase64Url(sigStr);
  if (!sigBytes) return false;

  const key = await importHmacKey(secret);
  const validSig = await crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes,
    encoder.encode(payload)
  );
  if (!validSig) return false;

  const payloadBytes = fromBase64Url(payload);
  if (!payloadBytes) return false;

  try {
    const parsed = JSON.parse(decoder.decode(payloadBytes)) as {
      role?: string;
      exp?: number;
    };
    return (
      parsed.role === 'admin' &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

export async function getAdminMode(
  env: CloudflareEnv,
  db: D1Database
): Promise<'env' | 'claimed' | 'unclaimed'> {
  if ((env.ADMIN_PASSCODE || '').trim()) return 'env';
  const row = await db
    .prepare('SELECT id FROM admin_settings WHERE id = 1')
    .first<{ id: number }>();
  return row ? 'claimed' : 'unclaimed';
}
