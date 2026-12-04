import React from 'react';
import { FIN_ROWS, H, SRC, TIP, bn, money, type SampleMap } from '../data/udyogData';
import type { FormState, StepCount } from '../types/form';
import { computeFinanceSummary } from '../utils/formLogic';
import { StepHeader } from './StepShared';

interface StepFinanceProps {
  st: FormState;
  samples: SampleMap;
  count: StepCount;
  onChange: (key: string, value: string | boolean, isManual?: boolean) => void;
  onBlurNum: (key: string) => void;
  onFillQuestion: (keys: string[]) => void;
}

export const StepFinance: React.FC<StepFinanceProps> = ({
  st,
  samples,
  count,
  onChange,
  onBlurNum,
  onFillQuestion,
}) => {
  const summary = computeFinanceSummary(st);

  const strVal = (k: string) => (typeof st[k] === 'string' ? (st[k] as string) : '');
  const phOf = (k: string) =>
    typeof samples[k] === 'string' ? (samples[k] as string) : H[k] || '';

  const pkgKeys = ['fin_total', 'fin_own', 'fin_req'];
  const tblKeys = Array.from({ length: 12 }, (_, i) => [
    `fd${i + 1}`,
    `fa${i + 1}`,
    `fs${i + 1}`,
  ]).flat();

  return (
    <section className="step" data-step="3">
      <StepHeader stepIndex={3} count={count} />
      <div className="pnote">
        উদ্যোগ কর্মসূচিতে সর্বোচ্চ ২০ লাখ টাকা (৫০% ঋণ + ৫০% অনুদান)। জমি, যানবাহন বা
        ব্যক্তিগত ভোগে খরচ দেখানো যাবে না।
      </div>
      <section className="part" id="p4">
        <div className="qs">
          {/* ক: অর্থায়ন প্যাকেজ */}
          <div className="q">
            <div className="no">ক</div>
            <div>
              <div className="qh">
                <span className="lb">
                  <span className="qn">ক.</span>
                  অর্থায়ন প্যাকেজ
                  <small>(পরিমাণ টাকায়)</small>
                </span>
                <button
                  type="button"
                  className="smp"
                  onClick={() => onFillQuestion(pkgKeys)}
                >
                  নমুনা বসান
                </button>
              </div>
              <div className="fin3">
                <span>০১. প্রয়োজনীয় মোট মূলধনের পরিমাণ</span>
                <input
                  type="text"
                  inputMode="numeric"
                  className={`num ${strVal('fin_total').trim() ? 'filled' : ''}`}
                  data-k="fin_total"
                  maxLength={22}
                  autoComplete="off"
                  placeholder={phOf('fin_total')}
                  value={strVal('fin_total')}
                  onChange={(e) => onChange('fin_total', e.target.value, true)}
                  onBlur={() => onBlurNum('fin_total')}
                />
              </div>
              <div className="fin3">
                <span>০২. নিজস্ব বিনিয়োগ (যদি থাকে)</span>
                <input
                  type="text"
                  inputMode="numeric"
                  className={`num ${strVal('fin_own').trim() ? 'filled' : ''}`}
                  data-k="fin_own"
                  maxLength={22}
                  autoComplete="off"
                  placeholder={phOf('fin_own')}
                  value={strVal('fin_own')}
                  onChange={(e) => onChange('fin_own', e.target.value, true)}
                  onBlur={() => onBlurNum('fin_own')}
                />
              </div>
              <div className="fin3">
                <span>০৩. আবেদনকৃত অর্থায়নের পরিমাণ</span>
                <input
                  type="text"
                  inputMode="numeric"
                  className={`num ${strVal('fin_req').trim() ? 'filled' : ''}`}
                  data-k="fin_req"
                  maxLength={22}
                  autoComplete="off"
                  placeholder={phOf('fin_req')}
                  value={strVal('fin_req')}
                  onChange={(e) => onChange('fin_req', e.target.value, true)}
                  onBlur={() => onBlurNum('fin_req')}
                />
              </div>
              <div className="tip">💡 {TIP.fin}</div>
            </div>
          </div>

          {/* খ: খাতভিত্তিক ব্যয় বিভাজন */}
          <div className="q">
            <div className="no">খ</div>
            <div>
              <div className="qh">
                <span className="lb">
                  <span className="qn">খ.</span>
                  খাতভিত্তিক ব্যয় বিভাজন
                  <small>(প্রযোজ্য ঘরসমূহ পূরণীয়)</small>
                </span>
                <button
                  type="button"
                  className="smp"
                  onClick={() => onFillQuestion(tblKeys)}
                >
                  নমুনা বসান
                </button>
              </div>
              {FIN_ROWS.map((label, idx) => {
                const n = idx + 1;
                const dVal = strVal('fd' + n);
                const aVal = strVal('fa' + n);
                const sVal = strVal('fs' + n);
                return (
                  <div className="frow" key={n}>
                    <span className="sn">{bn(String(n).padStart(2, '0'))}</span>
                    <span className="k">{label}</span>
                    <div className="d">
                      <input
                        type="text"
                        data-k={`fd${n}`}
                        maxLength={200}
                        autoComplete="off"
                        placeholder={phOf(`fd${n}`)}
                        value={dVal}
                        className={dVal.trim() ? 'filled' : ''}
                        onChange={(e) => onChange(`fd${n}`, e.target.value, true)}
                      />
                    </div>
                    <div className="a">
                      <input
                        type="text"
                        inputMode="numeric"
                        data-k={`fa${n}`}
                        maxLength={22}
                        autoComplete="off"
                        placeholder={phOf(`fa${n}`)}
                        value={aVal}
                        className={`num ${aVal.trim() ? 'filled' : ''}`}
                        onChange={(e) => onChange(`fa${n}`, e.target.value, true)}
                        onBlur={() => onBlurNum(`fa${n}`)}
                      />
                    </div>
                    <div className="s">
                      <select
                        data-k={`fs${n}`}
                        value={sVal}
                        className={sVal ? 'filled' : ''}
                        onChange={(e) => onChange(`fs${n}`, e.target.value, false)}
                      >
                        {SRC.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt || 'উৎস বাছুন'}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}

              <div className="frow tot">
                <span />
                <span className="k">সর্বমোট</span>
                <span id="finSum" style={{ textAlign: 'right' }}>
                  {summary.hasAnyBreakdown
                    ? `${money(summary.breakdownSum)} টাকা`
                    : '—'}
                </span>
              </div>

              <div className="alerts" id="finAlerts">
                {summary.alerts.map((al, i) => (
                  <div key={i} className={al.level}>
                    {al.text}
                  </div>
                ))}
              </div>

              <div className="tip">💡 {TIP.fintab}</div>
            </div>
          </div>
        </div>
      </section>
    </section>
  );
};
