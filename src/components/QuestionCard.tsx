import React, { useEffect, useRef } from 'react';
import {
  ADDR,
  H,
  KINDS,
  MONTHS,
  bn,
  calcAge,
  bnDate,
  money,
  num,
  tipOf,
  type SampleMap,
} from '../data/udyogData';
import type { FormState, QuestionDef } from '../types/form';
import {
  getCostTotal,
  getQuestionKeys,
  getWordCount,
  validateNid,
  validatePhone,
} from '../utils/formLogic';

interface QuestionCardProps {
  q: QuestionDef;
  st: FormState;
  samples: SampleMap;
  deadline: string;
  onChange: (key: string, value: string | boolean, isManual?: boolean) => void;
  onBlurNum: (key: string) => void;
  onFillQuestion: (keys: string[]) => void;
}

const AutoTextarea: React.FC<{
  value: string;
  placeholder?: string;
  rows: number;
  dataK: string;
  className?: string;
  onChange: (val: string) => void;
}> = ({ value, placeholder, rows, dataK, className, onChange }) => {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (value) {
      el.style.height = 'auto';
      el.style.height = el.scrollHeight + 3 + 'px';
    } else {
      el.style.height = '';
    }
  }, [value]);

  return (
    <textarea
      ref={ref}
      data-k={dataK}
      rows={rows}
      maxLength={1500}
      placeholder={placeholder}
      value={value}
      className={`${className || ''} ${value.trim() ? 'filled' : ''}`.trim()}
      onChange={(e) => onChange(e.target.value)}
    />
  );
};

export const QuestionCard: React.FC<QuestionCardProps> = ({
  q,
  st,
  samples,
  deadline,
  onChange,
  onBlurNum,
  onFillQuestion,
}) => {
  if (q.when === 'married' && st.marital && st.marital !== 'বিবাহিত') {
    return null;
  }

  const keys = getQuestionKeys(q);
  const hasSample = keys.some((k) => samples[k] !== undefined);
  const tip = tipOf(q);

  const phOf = (k: string) => {
    const sv = samples[k];
    return typeof sv === 'string' ? sv : H[k] || '';
  };

  const strVal = (k: string) => (typeof st[k] === 'string' ? (st[k] as string) : '');
  const boolVal = (k: string) => st[k] === true;

  const renderInput = (
    k: string,
    opts?: {
      type?: string;
      numeric?: boolean;
      className?: string;
      list?: string;
      uppercase?: boolean;
    }
  ) => {
    const val = strVal(k);
    const isNum = opts?.numeric || opts?.className?.includes('num');
    return (
      <input
        type={opts?.type || 'text'}
        data-k={k}
        inputMode={isNum ? 'numeric' : undefined}
        list={opts?.list}
        maxLength={isNum ? 22 : 200}
        autoComplete="off"
        placeholder={phOf(k)}
        value={val}
        className={`${opts?.className || ''} ${val.trim() ? 'filled' : ''}`.trim()}
        onChange={(e) => {
          const nextVal = opts?.uppercase ? e.target.value.toUpperCase() : e.target.value;
          onChange(k, nextVal, true);
        }}
        onBlur={() => {
          if (opts?.className?.includes('num')) {
            onBlurNum(k);
          }
        }}
      />
    );
  };

  const renderArea = (k: string, minRows = 3) => {
    const s = String(samples[k] || H[k] || '');
    const rows = Math.max(
      minRows,
      Math.min(9, Math.ceil(s.length / 46) + (s.match(/\n/g) || []).length)
    );
    return (
      <AutoTextarea
        dataK={k}
        rows={rows}
        placeholder={phOf(k)}
        value={strVal(k)}
        onChange={(val) => onChange(k, val, true)}
      />
    );
  };

  const renderBody = () => {
    switch (q.t) {
      case 'text': {
        const k = q.k!;
        const vInfo = q.num ? validateNid(st[k]) : null;
        return (
          <>
            {renderInput(k, {
              type: q.em ? 'email' : 'text',
              numeric: !!q.num,
            })}
            {q.num && vInfo?.msg && (
              <div className="vmsg">
                <span className={vInfo.ok ? 'okc' : 'warn'}>{vInfo.msg}</span>
              </div>
            )}
          </>
        );
      }
      case 'area': {
        const k = q.k!;
        const wc = q.wc ? getWordCount(st[k]) : 0;
        return (
          <>
            {renderArea(k, q.wc ? 5 : 3)}
            {q.wc && wc > 0 && (
              <div className="wc">
                <span className={wc > 200 ? 'warn' : ''}>{bn(wc)}/২০০ শব্দ</span>
              </div>
            )}
          </>
        );
      }
      case 'name':
        return (
          <>
            <span className="cap">বাংলায়</span>
            {renderInput('name_bn')}
            <span className="cap">In English (Block Letters)</span>
            {renderInput('name_en', { className: 'en', uppercase: true })}
          </>
        );
      case 'dob': {
        const days = Array.from({ length: 31 }, (_, i) => [
          String(i + 1).padStart(2, '0'),
          bn(i + 1),
        ]);
        const years: [string, string][] = [];
        for (let y = 2010; y >= 1985; y--) years.push([String(y), bn(y)]);
        const age = calcAge(typeof st.dob === 'string' ? st.dob : '', deadline);
        return (
          <>
            <div className="g3">
              <select
                data-k="dob_d"
                value={strVal('dob_d')}
                className={strVal('dob_d') ? 'filled' : ''}
                onChange={(e) => onChange('dob_d', e.target.value, false)}
              >
                <option value="">দিন</option>
                {days.map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                data-k="dob_m"
                value={strVal('dob_m')}
                className={strVal('dob_m') ? 'filled' : ''}
                onChange={(e) => onChange('dob_m', e.target.value, false)}
              >
                <option value="">মাস</option>
                {MONTHS.map((m, i) => (
                  <option key={m} value={String(i + 1).padStart(2, '0')}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                data-k="dob_y"
                value={strVal('dob_y')}
                className={strVal('dob_y') ? 'filled' : ''}
                onChange={(e) => onChange('dob_y', e.target.value, false)}
              >
                <option value="">বছর</option>
                {years.map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="calc" id="ageOut">
              {age && (
                <>
                  {bnDate(deadline)} (আবেদনের শেষ তারিখ) — বয়স: {age.txt}{' '}
                  {age.ok ? (
                    <span className="okc">✓ বয়সসীমার মধ্যে</span>
                  ) : (
                    <span className="warn">
                      ⚠{' '}
                      {age.y < 18
                        ? '১৮ বছরের কম'
                        : 'সর্বোচ্চ ২৮ বছর — সার্কুলার মিলিয়ে নিন'}
                    </span>
                  )}
                </>
              )}
            </div>
          </>
        );
      }
      case 'radio': {
        const k = q.k!;
        const opts = q.o || ['হ্যাঁ', 'না'];
        const showDet = q.det && st[k] === q.on;
        const sampleHint = samples[k];
        return (
          <>
            <div className="chips">
              {opts.map((o) => (
                <label key={o} className="chip">
                  <input
                    type="radio"
                    name={`r_${k}`}
                    data-k={k}
                    value={o}
                    checked={st[k] === o}
                    onChange={() => onChange(k, o, false)}
                  />
                  <span>{o}</span>
                </label>
              ))}
            </div>
            {q.det && showDet && (
              <div className="det">
                {q.detText ? renderInput(q.det) : renderArea(q.det, 2)}
              </div>
            )}
            {typeof sampleHint === 'string' && (
              <div className="hint">নমুনা: {sampleHint}</div>
            )}
          </>
        );
      }
      case 'g2':
        return (
          <div className="g2">
            {(q.ks || []).map(([k, label]) => {
              const isNid = /nid/.test(k);
              const isPhone = k === 'phone' || k === 'phone2';
              const vInfo = isPhone
                ? validatePhone(st[k])
                : isNid
                  ? validateNid(st[k])
                  : null;
              return (
                <div key={k}>
                  <span className="cap">{label}</span>
                  {renderInput(k, {
                    type: q.tel ? 'tel' : 'text',
                    numeric: isNid || isPhone,
                  })}
                  {vInfo?.msg && (
                    <div className="vmsg">
                      <span className={vInfo.ok ? 'okc' : 'warn'}>{vInfo.msg}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      case 'addr':
        return (
          <>
            {q.same && (
              <label className="same">
                <input
                  type="checkbox"
                  data-k="same_addr"
                  checked={boolVal('same_addr')}
                  onChange={(e) => onChange('same_addr', e.target.checked, false)}
                />
                বর্তমান ঠিকানার মতোই
              </label>
            )}
            <div className="addr">
              {ADDR.map((label, i) => {
                const k = `${q.k}${i + 1}`;
                const list = i === 4 ? 'dl-dist' : i === 5 ? 'dl-div' : undefined;
                return (
                  <div key={k}>
                    <span className="cap">{label}</span>
                    {renderInput(k, { list })}
                  </div>
                );
              })}
            </div>
          </>
        );
      case 'period': {
        const k = q.k!;
        const costTot = getCostTotal(st);
        const showProfitNote =
          k === 'p3_07' && !st.p3_07_m_man && num(st.p3_06_m) > 0 && costTot > 0;
        return (
          <>
            <div className="g3">
              {(['মাসিক', 'ত্রৈমাসিক', 'বার্ষিক'] as const).map((label, i) => {
                const pk = `${k}_${'mqa'[i]}`;
                return (
                  <div key={pk}>
                    <span className="cap">{label}</span>
                    {renderInput(pk, { className: 'num', numeric: true })}
                  </div>
                );
              })}
            </div>
            <div className="calc">
              {showProfitNote
                ? 'মাসিক লাভ = মাসিক বিক্রি − মাসিক খরচ (০৮ নং থেকে অটো)'
                : ''}
            </div>
          </>
        );
      }
      case 'emp':
        return (
          <div className="g2">
            <div>
              <span className="cap">মোট (জন)</span>
              {renderInput(`${q.k}t`, { className: 'num', numeric: true })}
            </div>
            <div>
              <span className="cap">তন্মধ্যে নারী (জন)</span>
              {renderInput(`${q.k}f`, { className: 'num', numeric: true })}
            </div>
          </div>
        );
      case 'kinds':
        return (
          <>
            <div className="chips" style={{ marginBottom: 8 }}>
              {KINDS.map((label, i) => {
                const ck = `${q.kp}${i + 1}`;
                return (
                  <label key={ck} className="chip">
                    <input
                      type="checkbox"
                      data-k={ck}
                      checked={boolVal(ck)}
                      onChange={(e) => onChange(ck, e.target.checked, false)}
                    />
                    <span>{label}</span>
                  </label>
                );
              })}
            </div>
            {renderArea(q.k!, 3)}
          </>
        );
      case 'costs': {
        const cTot = getCostTotal(st);
        const salesM = num(st.p3_06_m);
        const diff = salesM - cTot;
        return (
          <>
            <div className="cost hd">
              <span>খাত</span>
              <span>টাকা (মাসিক)</span>
            </div>
            {Array.from({ length: 7 }, (_, i) => i + 1).map((i) => (
              <div key={i} className="cost">
                {renderInput(`c_l${i}`)}
                {renderInput(`c_a${i}`, { className: 'num', numeric: true })}
              </div>
            ))}
            <div className="calc" id="costOut">
              {cTot > 0 && (
                <>
                  মোট মাসিক খরচ: {money(cTot)} টাকা
                  {salesM > 0 && (
                    <>
                      {' '}
                      · মাসিক লাভ (বিক্রি − খরচ):{' '}
                      <span className={diff < 0 ? 'warn' : ''}>{money(diff)}</span> টাকা
                    </>
                  )}
                </>
              )}
            </div>
          </>
        );
      }
      case 'comp':
        return (
          <>
            <span className="cap">
              প্রতিযোগী প্রতিষ্ঠান · অবস্থান · তাদের তুলনায় পার্থক্য
            </span>
            {[1, 2, 3].map((i) => (
              <div key={i} className="crow">
                <b>{bn(i)}</b>
                <div>{renderInput(`${q.kp}${i}_n`)}</div>
                <div>{renderInput(`${q.kp}${i}_l`)}</div>
                <div className="cnote">{renderInput(`${q.kp}${i}_x`)}</div>
              </div>
            ))}
            <span className="cap">বাজারে আপনার অবস্থান ও সুবিধা</span>
            {renderArea(q.k!, 3)}
          </>
        );
      default:
        return null;
    }
  };

  return (
    <div className="q">
      <div className="no">{q.no}</div>
      <div>
        <div className="qh">
          <span className="lb">
            <span className="qn">{q.no}.</span>
            {q.l}
            {q.s && <small>{q.s}</small>}
          </span>
          {hasSample && (
            <button
              type="button"
              className="smp"
              onClick={() => onFillQuestion(keys)}
            >
              নমুনা বসান
            </button>
          )}
        </div>
        {renderBody()}
        {tip && <div className="tip">💡 {tip}</div>}
      </div>
    </div>
  );
};
