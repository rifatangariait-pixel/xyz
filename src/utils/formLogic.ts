import {
  DIST,
  P1,
  P2,
  P3,
  P5,
  STEPS,
  bn,
  money,
  num,
  toEn,
  type SampleMap,
} from '../data/udyogData';
import type {
  FinanceAlert,
  FinanceSummary,
  FormState,
  QuestionDef,
  StepCount,
} from '../types/form';

export const LS_KEY = 'udyog_form_v2';

export function todayIso(): string {
  const d = new Date();
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
}

export function createInitialState(): FormState {
  return {
    has_biz: 'নতুন',
    sign_date: todayIso(),
  };
}

const AUTO_KEY_RE = /^(p[23]_\d\d_[qa]|p3_07_m|fin_total|fin_req|sign_name|pre6|per6)$/;
const OPT_KEY_RE =
  /^(att\d|same_addr|p[23]_t\d|phone2|email|c_[la][4-7]|fd([3-9]|1[0-2])|fa([3-9]|1[0-2])|fs([3-9]|1[0-2])|[nm]\d_[lx]|n[23]_n|m[23]_n|has_biz|_type|loan_d|p3_04d|p3_16|dis_t|other|fin_own|sign_date)$/;

export function isFilled(st: FormState, key: string): boolean {
  const v = st[key];
  return v === true || (typeof v === 'string' && v.trim() !== '');
}

export function getCostTotal(st: FormState): number {
  let total = 0;
  for (let i = 1; i <= 7; i++) {
    total += num(st['c_a' + i]);
  }
  return total;
}

function setNumVal(next: FormState, key: string, value: number): void {
  next[key] = value ? money(value) : '';
}

function applyAutoPeriod(next: FormState, base: string): void {
  const v = num(next[base + '_m']);
  if (!next[base + '_q_man']) {
    setNumVal(next, base + '_q', v * 3);
  }
  if (!next[base + '_a_man']) {
    setNumVal(next, base + '_a', v * 12);
  }
}

function applyAutoProfit(next: FormState): void {
  if (next.p3_07_m_man) return;
  const s = num(next.p3_06_m);
  const c = getCostTotal(next);
  if (s && c) {
    setNumVal(next, 'p3_07_m', s - c);
    applyAutoPeriod(next, 'p3_07');
  }
}

export function applyAutoFinance(next: FormState): void {
  let sum = 0;
  for (let i = 1; i <= 12; i++) {
    sum += num(next['fa' + i]);
  }
  if (!next.fin_total_man && sum > 0) {
    setNumVal(next, 'fin_total', sum);
  }
  const t = num(next.fin_total);
  const o = num(next.fin_own);
  if (!next.fin_req_man && t) {
    setNumVal(next, 'fin_req', Math.max(t - o, 0));
  }
}

function applyAutoDivision(next: FormState, prefix: 'pre' | 'per'): void {
  const d = String(next[prefix + '5'] || '').trim();
  const dv = DIST[d];
  if (dv && !next[prefix + '6_man']) {
    next[prefix + '6'] = dv;
  }
}

function applyCopyAddress(next: FormState): void {
  if (!next.same_addr) return;
  for (let i = 1; i <= 6; i++) {
    next['per' + i] = String(next['pre' + i] || '');
  }
}

export function updateFormField(
  prev: FormState,
  key: string,
  value: string | boolean,
  isManualInput = false
): FormState {
  const next: FormState = { ...prev, [key]: value };

  if (isManualInput && AUTO_KEY_RE.test(key)) {
    next[key + '_man'] = typeof value === 'string' && value.trim().length > 0;
  }

  const periodMatch = key.match(/^(p[23]_\d\d)_m$/);
  if (periodMatch) {
    applyAutoPeriod(next, periodMatch[1]);
  }

  if (key === 'p3_06_m' || /^c_a\d$/.test(key)) {
    applyAutoProfit(next);
  }

  if (/^fa\d+$/.test(key) || key === 'fin_own' || key === 'fin_total') {
    applyAutoFinance(next);
  }

  if (/^dob_/.test(key)) {
    next.dob =
      next.dob_y && next.dob_m && next.dob_d
        ? `${next.dob_y}-${next.dob_m}-${next.dob_d}`
        : '';
  }

  if (key === 'name_bn' && !next.sign_name_man) {
    next.sign_name = String(next.name_bn || '');
  }

  if (key === 'pre5') applyAutoDivision(next, 'pre');
  if (key === 'per5') applyAutoDivision(next, 'per');

  if (key === 'same_addr' || (/^pre\d$/.test(key) && next.same_addr)) {
    applyCopyAddress(next);
  }

  return next;
}

export function formatNumericOnBlur(st: FormState, key: string): FormState {
  const raw = String(st[key] || '');
  if (toEn(raw).replace(/\D/g, '') && !/[^\d০-৯,.\s]/.test(raw)) {
    const formatted = money(num(raw));
    if (formatted !== raw) {
      return updateFormField(st, key, formatted, false);
    }
  }
  return st;
}

export function getQuestionKeys(q: QuestionDef): string[] {
  switch (q.t) {
    case 'text':
    case 'area':
    case 'emp':
      if (q.t === 'emp' && q.k) return [q.k + 't', q.k + 'f'];
      return q.k ? [q.k] : [];
    case 'name':
      return ['name_bn', 'name_en'];
    case 'dob':
      return ['dob_d', 'dob_m', 'dob_y'];
    case 'radio':
      return [q.k!, ...(q.det ? [q.det] : [])];
    case 'g2':
      return (q.ks || []).map(([k]) => k);
    case 'addr':
      return [
        ...(q.same ? ['same_addr'] : []),
        ...[1, 2, 3, 4, 5, 6].map((i) => `${q.k}${i}`),
      ];
    case 'period':
      return [`${q.k}_m`, `${q.k}_q`, `${q.k}_a`];
    case 'kinds':
      return [
        `${q.kp}1`,
        `${q.kp}2`,
        `${q.kp}3`,
        ...(q.k ? [q.k] : []),
      ];
    case 'costs':
      return Array.from({ length: 7 }, (_, i) => [
        `c_l${i + 1}`,
        `c_a${i + 1}`,
      ]).flat();
    case 'comp':
      return [
        ...[1, 2, 3].flatMap((i) => [
          `${q.kp}${i}_n`,
          `${q.kp}${i}_l`,
          `${q.kp}${i}_x`,
        ]),
        ...(q.k ? [q.k] : []),
      ];
    default:
      return [];
  }
}

export function fillKeysFromSamples(
  prev: FormState,
  samples: SampleMap,
  keys: string[]
): { next: FormState; count: number } {
  const next: FormState = { ...prev };
  let count = 0;

  for (const k of keys) {
    const s = samples[k];
    if (s === undefined) continue;
    const cur = next[k];
    if (typeof s === 'boolean') {
      if (!cur && s === true) {
        next[k] = true;
        count++;
      }
    } else if (!String(cur || '').trim()) {
      next[k] = s;
      count++;
    }
  }

  if (count === 0) {
    return { next: prev, count: 0 };
  }

  (['p2_09', 'p2_10', 'p3_06', 'p3_07'] as const).forEach((b) => {
    if (samples[b + '_m'] && next[b + '_m'] === samples[b + '_m']) {
      applyAutoPeriod(next, b);
    }
  });
  applyAutoFinance(next);

  return { next, count };
}

export function getAllVisibleKeys(st: FormState): string[] {
  const keys: string[] = [];
  const run = st.has_biz === 'চালু';
  const pushQ = (q: QuestionDef) => {
    if (q.when === 'married' && st.marital && st.marital !== 'বিবাহিত') return;
    keys.push(...getQuestionKeys(q));
  };

  P1.forEach(pushQ);
  if (run) P3.forEach(pushQ);
  else P2.forEach(pushQ);

  keys.push('fin_total', 'fin_own', 'fin_req');
  for (let i = 1; i <= 12; i++) {
    keys.push(`fd${i}`, `fa${i}`, `fs${i}`);
  }

  P5.forEach(pushQ);
  keys.push('agree', 'sign_name', 'sign_date');
  for (let i = 1; i <= 5; i++) keys.push(`att${i}`);

  return keys;
}

export interface RequiredFieldRef {
  k: string;
  step: number;
}

export function getRequiredFields(st: FormState): RequiredFieldRef[] {
  const seen = new Set<string>();
  const list: RequiredFieldRef[] = [];
  const run = st.has_biz === 'চালু';

  const addKey = (rawKey: string, step: number, isCheckbox = false) => {
    const k = /^dob_/.test(rawKey) ? 'dob' : rawKey;
    if (OPT_KEY_RE.test(k) || seen.has(k)) return;
    if (isCheckbox && k !== 'agree') return;
    seen.add(k);
    list.push({ k, step });
  };

  const inspectQ = (q: QuestionDef, step: number) => {
    if (q.when === 'married' && st.marital && st.marital !== 'বিবাহিত') return;
    switch (q.t) {
      case 'text':
      case 'area':
        if (q.k) addKey(q.k, step);
        break;
      case 'name':
        addKey('name_bn', step);
        addKey('name_en', step);
        break;
      case 'dob':
        addKey('dob', step);
        break;
      case 'radio':
        if (q.k) addKey(q.k, step);
        if (q.det && st[q.k!] === q.on) addKey(q.det, step);
        break;
      case 'g2':
        q.ks?.forEach(([k]) => addKey(k, step));
        break;
      case 'addr':
        for (let i = 1; i <= 6; i++) addKey(`${q.k}${i}`, step);
        break;
      case 'period':
        ['m', 'q', 'a'].forEach((s) => addKey(`${q.k}_${s}`, step));
        break;
      case 'emp':
        addKey(`${q.k}t`, step);
        addKey(`${q.k}f`, step);
        break;
      case 'kinds':
        if (q.k) addKey(q.k, step);
        break;
      case 'costs':
        for (let i = 1; i <= 7; i++) {
          addKey(`c_l${i}`, step);
          addKey(`c_a${i}`, step);
        }
        break;
      case 'comp':
        for (let i = 1; i <= 3; i++) {
          addKey(`${q.kp}${i}_n`, step);
          addKey(`${q.kp}${i}_l`, step);
          addKey(`${q.kp}${i}_x`, step);
        }
        if (q.k) addKey(q.k, step);
        break;
    }
  };

  P1.forEach((q) => inspectQ(q, 1));
  if (run) P3.forEach((q) => inspectQ(q, 2));
  else P2.forEach((q) => inspectQ(q, 2));

  // Step 3 (Finance)
  addKey('fin_total', 3);
  addKey('fin_own', 3);
  addKey('fin_req', 3);
  for (let i = 1; i <= 12; i++) {
    addKey(`fd${i}`, 3);
    addKey(`fa${i}`, 3);
    addKey(`fs${i}`, 3);
  }

  // Step 4 (Declaration & Part 5)
  P5.forEach((q) => inspectQ(q, 4));
  addKey('agree', 4, true);
  addKey('sign_name', 4);
  addKey('sign_date', 4);

  return list;
}

export function computeProgress(st: FormState): {
  per: StepCount[];
  pct: number;
  required: RequiredFieldRef[];
} {
  const required = getRequiredFields(st);
  const per: StepCount[] = STEPS.map(() => ({ t: 0, f: 0 }));
  let filledCount = 0;

  for (const r of required) {
    per[r.step].t++;
    if (isFilled(st, r.k)) {
      per[r.step].f++;
      filledCount++;
    }
  }

  const pct = required.length
    ? Math.round((filledCount * 100) / required.length)
    : 0;
  return { per, pct, required };
}

export function validateNid(val: unknown): { ok: boolean; msg: string } {
  const digits = toEn(val).replace(/\D/g, '');
  if (!digits) return { ok: true, msg: '' };
  const valid = [10, 13, 17].includes(digits.length);
  return {
    ok: valid,
    msg: valid
      ? '✓ ঠিক আছে'
      : `⚠ ${bn(digits.length)} সংখ্যা — NID সাধারণত ১০, ১৩ বা ১৭ সংখ্যার`,
  };
}

export function validatePhone(val: unknown): { ok: boolean; msg: string } {
  const digits = toEn(val).replace(/\D/g, '');
  if (!digits) return { ok: true, msg: '' };
  const valid = /^01[3-9]\d{8}$/.test(digits);
  return {
    ok: valid,
    msg: valid ? '✓' : '⚠ ১১ সংখ্যার নম্বর দিন (০১XXXXXXXXX)',
  };
}

export function getWordCount(val: unknown): number {
  const t = String(val || '').trim();
  return t ? t.split(/\s+/).length : 0;
}

export function computeFinanceSummary(st: FormState): FinanceSummary {
  let breakdownSum = 0;
  let hasAnyBreakdown = false;
  for (let i = 1; i <= 12; i++) {
    const val = num(st['fa' + i]);
    if (val) {
      hasAnyBreakdown = true;
      breakdownSum += val;
    }
  }

  const total = num(st.fin_total);
  const own = num(st.fin_own);
  const req = num(st.fin_req);
  const alerts: FinanceAlert[] = [];

  if (hasAnyBreakdown && total) {
    alerts.push(
      Math.abs(breakdownSum - total) < 1
        ? { level: 'o', text: '✓ খাতভিত্তিক যোগফল মোট মূলধনের সমান' }
        : {
            level: 'w',
            text: `খাতভিত্তিক যোগফল (${money(breakdownSum)}) মোট মূলধনের (${money(total)}) সমান নয় — পার্থক্য ${money(Math.abs(breakdownSum - total))} টাকা`,
          }
    );
  }

  if (total && (own || req) && Math.abs(own + req - total) >= 1) {
    alerts.push({
      level: 'w',
      text: `নিজস্ব (${money(own)}) + আবেদনকৃত (${money(req)}) = ${money(own + req)} — মোট মূলধনের সমান নয়`,
    });
  }

  if (req > 2000000) {
    alerts.push({
      level: 'w',
      text: 'আবেদনকৃত অর্থায়ন সর্বোচ্চ ২০,০০,০০০ টাকার বেশি হয়েছে — কমিয়ে দিন বা নিজস্ব বিনিয়োগ বাড়ান',
    });
  }

  if (req && req <= 2000000) {
    alerts.push({
      level: 'i',
      text: `আনুমানিক: ঋণ অংশ ${money(req / 2)} টাকা + অনুদান অংশ ${money(req / 2)} টাকা`,
    });
  }

  return {
    breakdownSum,
    hasAnyBreakdown,
    total,
    own,
    req,
    alerts,
  };
}

export function sanitizePdfFileName(nameEn: unknown): string {
  const clean = String(nameEn || '')
    .trim()
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return `UDYOG_Abedon_Form_${clean || 'Applicant'}.pdf`;
}
