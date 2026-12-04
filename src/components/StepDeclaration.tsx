import React from 'react';
import { ATT, DECL, H, P5, type SampleMap } from '../data/udyogData';
import type { FormState, StepCount } from '../types/form';
import { QuestionCard } from './QuestionCard';
import { StepHeader } from './StepShared';

interface StepDeclarationProps {
  st: FormState;
  samples: SampleMap;
  deadline: string;
  count: StepCount;
  onChange: (key: string, value: string | boolean, isManual?: boolean) => void;
  onBlurNum: (key: string) => void;
  onFillQuestion: (keys: string[]) => void;
}

export const StepDeclaration: React.FC<StepDeclarationProps> = ({
  st,
  samples,
  deadline,
  count,
  onChange,
  onBlurNum,
  onFillQuestion,
}) => {
  const signName = typeof st.sign_name === 'string' ? st.sign_name : '';
  const signDate = typeof st.sign_date === 'string' ? st.sign_date : '';

  return (
    <section className="step" data-step="4">
      <StepHeader stepIndex={4} count={count} />
      <section className="part" id="p5">
        <div className="qs">
          {P5.map((q) => (
            <QuestionCard
              key={q.no}
              q={q}
              st={st}
              samples={samples}
              deadline={deadline}
              onChange={onChange}
              onBlurNum={onBlurNum}
              onFillQuestion={onFillQuestion}
            />
          ))}
        </div>
      </section>

      <section className="part" id="decl">
        <div className="card">
          <div className="ct">ঘোষণা</div>
          <div className="decl">{DECL}</div>
          <label className="agree">
            <input
              type="checkbox"
              data-k="agree"
              checked={st.agree === true}
              onChange={(e) => onChange('agree', e.target.checked, false)}
            />
            আমি ঘোষণাটি পড়েছি এবং সম্মত আছি
          </label>
          <div className="g2">
            <div>
              <span className="cap">আবেদনকারীর নাম (স্বাক্ষরের নিচে)</span>
              <input
                type="text"
                data-k="sign_name"
                maxLength={200}
                autoComplete="off"
                placeholder={H.sign_name}
                value={signName}
                className={signName.trim() ? 'filled' : ''}
                onChange={(e) => onChange('sign_name', e.target.value, true)}
              />
            </div>
            <div>
              <span className="cap">তারিখ</span>
              <input
                type="date"
                data-k="sign_date"
                value={signDate}
                className={signDate ? 'filled' : ''}
                onChange={(e) => onChange('sign_date', e.target.value, false)}
              />
            </div>
          </div>
          <div className="tip">
            প্রিন্ট করা কপিতে নিজ হাতে স্বাক্ষর দিয়ে নিজ উপজেলার যেকোনো তফসিলি ব্যাংক
            শাখায় জমা দিন।
          </div>
          <div className="ct" style={{ marginTop: 18 }}>
            সংযুক্তি — যা প্রস্তুত আছে টিক দিন
          </div>
          <div className="att">
            {ATT.map((a, i) => {
              const ak = `att${i + 1}`;
              return (
                <label key={ak}>
                  <input
                    type="checkbox"
                    data-k={ak}
                    checked={st[ak] === true}
                    onChange={(e) => onChange(ak, e.target.checked, false)}
                  />
                  {a}
                </label>
              );
            })}
          </div>
        </div>
      </section>
    </section>
  );
};
