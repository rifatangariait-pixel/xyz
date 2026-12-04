import React from 'react';
import { P1, type SampleMap } from '../data/udyogData';
import type { FormState, StepCount } from '../types/form';
import { QuestionCard } from './QuestionCard';
import { StepHeader } from './StepShared';

interface StepPersonalProps {
  st: FormState;
  samples: SampleMap;
  deadline: string;
  count: StepCount;
  onChange: (key: string, value: string | boolean, isManual?: boolean) => void;
  onBlurNum: (key: string) => void;
  onFillQuestion: (keys: string[]) => void;
}

export const StepPersonal: React.FC<StepPersonalProps> = ({
  st,
  samples,
  deadline,
  count,
  onChange,
  onBlurNum,
  onFillQuestion,
}) => {
  return (
    <section className="step" data-step="1">
      <StepHeader stepIndex={1} count={count} />
      <div className="photo-note">
        ছবি এখানে যোগ করতে হবে না — PDF প্রিন্ট করে ছবির ঘরে{' '}
        <b>পাসপোর্ট সাইজ ছবি (২ কপি)</b> আঠা দিয়ে লাগাবেন।
      </div>
      <section className="part" id="p1">
        <div className="qs">
          {P1.map((q) => (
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
    </section>
  );
};
