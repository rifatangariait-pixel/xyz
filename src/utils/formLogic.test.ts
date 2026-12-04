import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CFG,
  bn,
  buildSamples,
  calcAge,
  money,
  num,
  toEn,
} from '../data/udyogData';
import {
  computeFinanceSummary,
  computeProgress,
  createInitialState,
  fillKeysFromSamples,
  getAllVisibleKeys,
  sanitizePdfFileName,
  updateFormField,
  validateNid,
  validatePhone,
} from './formLogic';
import {
  applyPaymentRequest,
  buildDownloadShareUrl,
  consumeDownloadCredit,
  extractFormTokenFromSearch,
  getPaymentStatus,
  isLinkApproved,
  normalizeBdPhone,
  validatePaymentInput,
  validateTrxId,
} from './paymentLogic';

test('Bengali numeral conversion and money formatting', () => {
  assert.equal(bn('2026'), '২০২৬');
  assert.equal(toEn('২,৩০,০০০'), '2,30,000');
  assert.equal(num('২,৩০,০০০'), 230000);
  assert.equal(money(1462000), '১৪,৬২,০০০');
});

test('Age calculation checks 18–28 range at deadline', () => {
  const validAge = calcAge('2002-05-15', '2026-12-30');
  assert.ok(validAge);
  assert.equal(validAge.y, 24);
  assert.equal(validAge.ok, true);

  const tooYoung = calcAge('2010-01-01', '2026-12-30');
  assert.ok(tooYoung);
  assert.equal(tooYoung.ok, false);

  const exact28 = calcAge('1998-12-30', '2026-12-30');
  assert.ok(exact28);
  assert.equal(exact28.y, 28);
  assert.equal(exact28.m, 0);
  assert.equal(exact28.d, 0);
  assert.equal(exact28.ok, true);

  const over28 = calcAge('1998-12-29', '2026-12-30');
  assert.ok(over28);
  assert.equal(over28.ok, false);
});

test('Auto-period multipliers, profit, district division, and address copy', () => {
  let st = createInitialState();
  st = updateFormField(st, 'p2_09_m', '100000', true);
  assert.equal(st.p2_09_q, '৩,০০,০০০');
  assert.equal(st.p2_09_a, '১২,০০,০০০');

  // Auto-division from district
  st = updateFormField(st, 'pre5', 'বগুড়া', true);
  assert.equal(st.pre6, 'রাজশাহী');

  // Same address copy
  st = updateFormField(st, 'pre1', 'বাড়ি ১২', true);
  st = updateFormField(st, 'same_addr', true, false);
  assert.equal(st.per1, 'বাড়ি ১২');
  assert.equal(st.per5, 'বগুড়া');
  assert.equal(st.per6, 'রাজশাহী');

  // Sign name sync
  st = updateFormField(st, 'name_bn', 'রহিম উদ্দিন', true);
  assert.equal(st.sign_name, 'রহিম উদ্দিন');

  // Part 3 auto profit = sales - monthly cost
  st = updateFormField(st, 'has_biz', 'চালু', false);
  st = updateFormField(st, 'p3_06_m', '200000', true);
  st = updateFormField(st, 'c_a1', '120000', true);
  assert.equal(st.p3_07_m, '৮০,০০০');
  assert.equal(st.p3_07_q, '২,৪০,০০০');
  assert.equal(st.p3_07_a, '৯,৬০,০০০');
});

test('Finance breakdown sum, requested amount, and 20L cap alert', () => {
  let st = createInitialState();
  st = updateFormField(st, 'fa1', '1500000', true);
  st = updateFormField(st, 'fa2', '800000', true);
  st = updateFormField(st, 'fin_own', '100000', true);
  assert.equal(st.fin_total, '২৩,০০,০০০');
  assert.equal(st.fin_req, '২২,০০,০০০');

  const summary = computeFinanceSummary(st);
  assert.equal(summary.breakdownSum, 2300000);
  assert.ok(summary.alerts.some((a) => a.level === 'w' && a.text.includes('২০,০০,০০০')));
});

test('Sample fill fills expected fields and updates progress', () => {
  let st = createInitialState();
  st._type = 'cattle';
  const samples = buildSamples('cattle');
  const keys = getAllVisibleKeys(st);
  const { next, count } = fillKeysFromSamples(st, samples, keys);
  st = next;
  assert.ok(count > 40);
  const { per, pct } = computeProgress(st);
  assert.equal(per[1].f, 5);
  assert.equal(per[2].f, per[2].t);
  assert.equal(per[3].f, per[3].t);
  assert.equal(pct, 59);
});

test('Conditional married fields affect required count', () => {
  let st = createInitialState();
  const baseCount = computeProgress(st).per[1].t;
  st = updateFormField(st, 'marital', 'অবিবাহিত', false);
  const unmarriedCount = computeProgress(st).per[1].t;
  assert.equal(unmarriedCount, baseCount - 2);
});

test('NID and phone validations & PDF filename sanitizer', () => {
  assert.equal(validateNid('1234567890').ok, true);
  assert.equal(validateNid('12345').ok, false);
  assert.equal(validatePhone('০১৭১২৩৪৫৬৭৮').ok, true);
  assert.equal(validatePhone('01234567890').ok, false);
  assert.equal(sanitizePdfFileName('Md. Rahim Uddin'), 'UDYOG_Abedon_Form_Md_Rahim_Uddin.pdf');
  assert.equal(sanitizePdfFileName(''), 'UDYOG_Abedon_Form_Applicant.pdf');
});

test('bKash 120 taka payment config, validation, and unlimited link helpers', () => {
  assert.equal(DEFAULT_CFG.bkash, '01927743122');
  assert.equal(DEFAULT_CFG.whatsapp, '01600767393');
  assert.equal(DEFAULT_CFG.price, '120');

  assert.equal(normalizeBdPhone('8801712345678'), '01712345678');
  assert.equal(normalizeBdPhone('০১৭১২৩৪৫৬৭৮'), '01712345678');
  assert.equal(validateTrxId('9ab1cd2efg').normalized, '9AB1CD2EFG');
  assert.equal(validateTrxId('12').ok, false);

  const validPay = validatePaymentInput({
    phone: '০১৭১২৩৪৫৬৭৮',
    trx: '9ab1cd2efg',
  });
  assert.equal(validPay.ok, true);
  assert.equal(validPay.phone, '01712345678');
  assert.equal(validPay.trx, '9AB1CD2EFG');

  const validToken = '0123456789abcdef0123456789abcdef';
  assert.equal(
    buildDownloadShareUrl('https://example.com/', validToken),
    `https://example.com/?form=${validToken}`
  );
  assert.equal(extractFormTokenFromSearch(`?form=${validToken}`), validToken);
  assert.equal(extractFormTokenFromSearch('?form=bad-token'), '');

  let records = {};
  const badRes = applyPaymentRequest(records, {
    phone: '01712345678',
    trx: '',
    limit: 2,
  });
  assert.equal(badRes.ok, false);

  const okRes = applyPaymentRequest(records, {
    phone: '০১৭১২৩৪৫৬৭৮',
    trx: '9ab1cd2efg',
    limit: 2,
  });
  assert.equal(okRes.ok, true);
  records = okRes.records;
  assert.equal(getPaymentStatus(records, '01712345678').status, 'approved');
  const dl1 = consumeDownloadCredit(records, '01712345678');
  assert.equal(dl1.ok, true);

  assert.equal(
    isLinkApproved({
      token: validToken,
      phone: '01712345678',
      trx: '9AB1CD2EFG',
      status: 'pending',
      downloadPath: `/?form=${validToken}`,
      downloadCount: 0,
      createdAt: '',
    }),
    false
  );
  assert.equal(
    isLinkApproved({
      token: validToken,
      phone: '01712345678',
      trx: '9AB1CD2EFG',
      status: 'rejected',
      downloadPath: `/?form=${validToken}`,
      downloadCount: 0,
      createdAt: '',
    }),
    false
  );
  assert.equal(
    isLinkApproved({
      token: validToken,
      phone: '01712345678',
      trx: '9AB1CD2EFG',
      status: 'approved',
      downloadPath: `/?form=${validToken}`,
      downloadCount: 0,
      createdAt: '',
    }),
    true
  );
});
