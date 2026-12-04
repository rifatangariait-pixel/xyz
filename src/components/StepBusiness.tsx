import React from 'react';
import { P2, P3, type SampleMap } from '../data/udyogData';
import type { BusinessStatus, FormState, StepCount } from '../types/form';
import { QuestionCard } from './QuestionCard';
import { StepHeader } from './StepShared';

interface StepBusinessProps {
  st: FormState;
  samples: SampleMap;
  deadline: string;
  count: StepCount;
  onChange: (key: string, value: string | boolean, isManual?: boolean) => void;
  onBlurNum: (key: string) => void;
  onFillQuestion: (keys: string[]) => void;
  onSwitchBiz: (biz: BusinessStatus) => void;
}

export const StepBusiness: React.FC<StepBusinessProps> = ({
  st,
  samples,
  deadline,
  count,
  onChange,
  onBlurNum,
  onFillQuestion,
  onSwitchBiz,
}) => {
  const run = st.has_biz === 'চালু';
  const questions = run ? P3 : P2;

  return (
    <section className="step" data-step="2">
      <StepHeader stepIndex={2} count={count} />
      <div className="bizsw" id="bizsw">
        <span>
          আপনি বেছেছেন:{' '}
          <b>{run ? 'ব্যবসা চালু আছে (পার্ট-৩)' : 'নতুন ব্যবসা (পার্ট-২)'}</b>
        </span>
        <button
          type="button"
          onClick={() => onSwitchBiz(run ? 'নতুন' : 'চালু')}
        >
          বদলান
        </button>
      </div>
      <section className="part" id={run ? 'p3' : 'p2'}>
        <div className="qs">
          {questions.map((q) => (
            <QuestionCard
              key={`${run ? 'p3' : 'p2'}_${q.no}`}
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
    </section>
  );
};
