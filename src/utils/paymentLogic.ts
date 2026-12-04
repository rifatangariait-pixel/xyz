import { toEn } from '../data/udyogData';
import type {
  PaymentRecord,
  PaymentStatusInfo,
  UnlockedFormLink,
} from '../types/form';

export const LS_PHONE_KEY = 'udyog_phone';
export const LS_PAYMENTS_KEY = 'udyog_payments_v1';
export const LS_UNLOCKED_LINK_KEY = 'udyog_unlocked_link_v1';

export function normalizeBdPhone(raw: unknown): string {
  let d = toEn(raw).replace(/\D/g, '');
  if (d.startsWith('880')) d = d.slice(2);
  return /^01[3-9]\d{8}$/.test(d) ? d : '';
}

export function validateTrxId(raw: unknown): {
  ok: boolean;
  normalized: string;
  msg?: string;
} {
  const normalized = toEn(raw)
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (!normalized) {
    return {
      ok: false,
      normalized: '',
      msg: 'বিকাশ TrxID দিন (যেমন: 9AB1CD2EFG)',
    };
  }
  if (!/^[A-Z0-9]{6,16}$/.test(normalized)) {
    return {
      ok: false,
      normalized,
      msg: 'সঠিক ৬–১৬ অক্ষরের বিকাশ TrxID দিন (ইংরেজি অক্ষর ও সংখ্যা)',
    };
  }
  return { ok: true, normalized };
}

export function validatePaymentInput(input: {
  phone: string;
  trx: string;
  sender?: string;
}): {
  ok: boolean;
  error?: string;
  phone?: string;
  trx?: string;
  sender?: string;
} {
  const phone = normalizeBdPhone(input.phone);
  if (!phone) {
    return {
      ok: false,
      error: 'সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (০১XXXXXXXXX)',
    };
  }

  const trxCheck = validateTrxId(input.trx);
  if (!trxCheck.ok) {
    return {
      ok: false,
      error: trxCheck.msg || 'সঠিক বিকাশ TrxID দিন',
    };
  }

  const senderRaw = String(input.sender || '').trim();
  const sender = senderRaw ? normalizeBdPhone(senderRaw) : phone;
  if (senderRaw && !sender) {
    return {
      ok: false,
      error: 'যে বিকাশ নম্বর থেকে পাঠিয়েছেন তা ১১ সংখ্যার সঠিক নম্বর হতে হবে',
    };
  }

  return {
    ok: true,
    phone,
    trx: trxCheck.normalized,
    sender: sender || phone,
  };
}

export function isValidFormToken(token: unknown): token is string {
  return typeof token === 'string' && /^[a-f0-9]{32}$/.test(token);
}

export function extractFormTokenFromSearch(search: string): string {
  try {
    const params = new URLSearchParams(search);
    const token = (params.get('form') || '').trim();
    return isValidFormToken(token) ? token : '';
  } catch {
    return '';
  }
}

export function buildDownloadShareUrl(origin: string, token: string): string {
  if (!isValidFormToken(token)) return '';
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?form=${token}`;
}

export function isLinkApproved(
  link: UnlockedFormLink | null | undefined
): boolean {
  return Boolean(
    link && isValidFormToken(link.token) && link.status === 'approved'
  );
}

export function loadSavedUnlockedLink(): UnlockedFormLink | null {
  try {
    const raw = localStorage.getItem(LS_UNLOCKED_LINK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UnlockedFormLink> | null;
    if (
      parsed &&
      isValidFormToken(parsed.token) &&
      typeof parsed.phone === 'string'
    ) {
      const status =
        parsed.status === 'approved' || parsed.status === 'rejected'
          ? parsed.status
          : 'pending';
      return {
        token: parsed.token,
        phone: parsed.phone,
        trx: String(parsed.trx || ''),
        status,
        downloadPath: parsed.downloadPath || `/?form=${parsed.token}`,
        downloadCount: Number(parsed.downloadCount || 0),
        createdAt: String(parsed.createdAt || ''),
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function saveUnlockedLink(link: UnlockedFormLink | null): void {
  try {
    if (link && isValidFormToken(link.token)) {
      localStorage.setItem(LS_UNLOCKED_LINK_KEY, JSON.stringify(link));
    } else {
      localStorage.removeItem(LS_UNLOCKED_LINK_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getPaymentStatus(
  records: Record<string, PaymentRecord>,
  phone: string
): PaymentStatusInfo {
  const norm = normalizeBdPhone(phone);
  if (!norm) {
    return { status: 'none', phone: '', left: 0 };
  }
  const rec = records[norm];
  if (!rec) {
    return { status: 'none', phone: norm, left: 0 };
  }
  if (rec.left <= 0 || rec.status === 'done') {
    return { status: 'done', phone: norm, left: 0, trx: rec.trx };
  }
  return {
    status: 'approved',
    phone: norm,
    left: rec.left,
    trx: rec.trx,
  };
}

export function applyPaymentRequest(
  records: Record<string, PaymentRecord>,
  input: {
    phone: string;
    trx: string;
    sender?: string;
    limit: number;
  }
): {
  ok: boolean;
  error?: string;
  records: Record<string, PaymentRecord>;
  status?: PaymentStatusInfo;
} {
  const v = validatePaymentInput(input);
  if (!v.ok || !v.phone || !v.trx) {
    return {
      ok: false,
      error: v.error,
      records,
    };
  }

  const nextRec: PaymentRecord = {
    phone: v.phone,
    trx: v.trx,
    sender: v.sender || v.phone,
    left: input.limit,
    status: 'approved',
    updatedAt: new Date().toISOString(),
  };

  const nextRecords: Record<string, PaymentRecord> = {
    ...records,
    [v.phone]: nextRec,
  };

  return {
    ok: true,
    records: nextRecords,
    status: {
      status: 'approved',
      phone: v.phone,
      left: nextRec.left,
      trx: nextRec.trx,
    },
  };
}

export function consumeDownloadCredit(
  records: Record<string, PaymentRecord>,
  phone: string
): {
  ok: boolean;
  records: Record<string, PaymentRecord>;
  status: PaymentStatusInfo;
} {
  const norm = normalizeBdPhone(phone);
  const rec = norm ? records[norm] : undefined;
  if (!norm || !rec || rec.left <= 0 || rec.status === 'done') {
    return {
      ok: false,
      records,
      status: { status: rec ? 'done' : 'none', phone: norm, left: 0 },
    };
  }

  const nextLeft = Math.max(0, rec.left - 1);
  const nextStatus: 'approved' | 'done' = nextLeft > 0 ? 'approved' : 'done';
  const nextRec: PaymentRecord = {
    ...rec,
    left: nextLeft,
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  };

  const nextRecords: Record<string, PaymentRecord> = {
    ...records,
    [norm]: nextRec,
  };

  return {
    ok: true,
    records: nextRecords,
    status: {
      status: nextStatus,
      phone: norm,
      left: nextLeft,
      trx: rec.trx,
    },
  };
}

export function loadSavedPaymentState(): {
  phone: string;
  records: Record<string, PaymentRecord>;
} {
  try {
    const phone = normalizeBdPhone(localStorage.getItem(LS_PHONE_KEY) || '');
    const raw = localStorage.getItem(LS_PAYMENTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, PaymentRecord>) : {};
    return {
      phone,
      records: parsed && typeof parsed === 'object' ? parsed : {},
    };
  } catch {
    return { phone: '', records: {} };
  }
}

export function savePaymentState(
  phone: string,
  records: Record<string, PaymentRecord>
): void {
  try {
    if (phone) localStorage.setItem(LS_PHONE_KEY, phone);
    else localStorage.removeItem(LS_PHONE_KEY);
    localStorage.setItem(LS_PAYMENTS_KEY, JSON.stringify(records));
  } catch {
    // ignore storage errors
  }
}
