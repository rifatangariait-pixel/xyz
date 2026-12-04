import React from 'react';
import { TYPES, bnDate } from '../data/udyogData';
import type { BusinessStatus, FormState, ProjectTypeKey } from '../types/form';
import { DemoCard, StepHeader } from './StepShared';

interface StepSetupProps {
  st: FormState;
  deadline: string;
  onSelectType: (typeKey: ProjectTypeKey) => void;
  onSelectBiz: (biz: BusinessStatus) => void;
  onFillAll: () => void;
}

export const StepSetup: React.FC<StepSetupProps> = ({
  st,
  deadline,
  onSelectType,
  onSelectBiz,
  onFillAll,
}) => {
  return (
    <section className="step" data-step="0">
      <div className="card hero">
        <span className="kick">বাংলাদেশ ব্যাংকের উদ্যোগ (UDYOG) কর্মসূচি</span>
        <h2>
          আবেদন ফরম এখন <em>মোবাইলেই</em> নিজে পূরণ করুন
        </h2>
        <p>
          সর্বোচ্চ ২০ লাখ টাকা অর্থায়ন (৫০% ঋণ + ৫০% অনুদান, শর্তসাপেক্ষে) · ১৮–২৮
          বছরের তরুণ উদ্যোক্তাদের জন্য
        </p>
        <div className="feat">
          <div>
            <i>✓</i>প্রতিটি প্রশ্নে আপনার প্রকল্পের নমুনা উত্তর
          </div>
          <div>
            <i>✓</i>মাসিক থেকে বার্ষিক, বয়স, মোট খরচ — অটো হিসাব
          </div>
          <div>
            <i>✓</i>লেখা নিজে নিজে সেভ — পরে এসে আবার শুরু
          </div>
          <div>
            <i>✓</i>অফিসিয়াল ফরমে Nikosh ফন্টে প্রিন্ট-রেডি PDF
          </div>
        </div>
        <div className="badges">
          <span className="g">পূরণ ও প্রিভিউ ফ্রি</span>
          <span>
            শেষ তারিখ: <b className="dl-t">{bnDate(deadline)}</b>
          </span>
        </div>
      </div>

      <StepHeader stepIndex={0} />

      <div className="card">
        <div className="ct">১) আপনার প্রকল্প কোন ধরনের?</div>
        <div className="types" id="types">
          {TYPES.map((t) => (
            <label key={t.key}>
              <input
                type="radio"
                name="r__type"
                data-k="_type"
                value={t.key}
                checked={st._type === t.key}
                onChange={() => onSelectType(t.key)}
              />
              <span>
                <i>{t.ic}</i>
                {t.n}
              </span>
            </label>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="ct">২) আপনার কি বর্তমানে ব্যবসা চালু আছে?</div>
        <div className="biz">
          <label>
            <input
              type="radio"
              name="r_has_biz"
              data-k="has_biz"
              value="নতুন"
              checked={st.has_biz !== 'চালু'}
              onChange={() => onSelectBiz('নতুন')}
            />
            <span>
              <b>না, নতুন শুরু করব</b>
              <small>ফরমের পার্ট-২ (ব্যবসায়িক পরিকল্পনা) পূরণ করবেন</small>
            </span>
          </label>
          <label>
            <input
              type="radio"
              name="r_has_biz"
              data-k="has_biz"
              value="চালু"
              checked={st.has_biz === 'চালু'}
              onChange={() => onSelectBiz('চালু')}
            />
            <span>
              <b>হ্যাঁ, ব্যবসা চালু আছে</b>
              <small>ফরমের পার্ট-৩ (চলমান ব্যবসার তথ্য) পূরণ করবেন</small>
            </span>
          </label>
        </div>
      </div>

      <div className="card gcard">
        <div className="ct">এক চাপে নমুনা উত্তর</div>
        <p>
          প্রকল্প বাছাইয়ের পর এক চাপে সব খালি ঘরে নমুনা উত্তর বসাতে পারেন। পরে শুধু
          &quot;........&quot; জায়গা আর নিজের তথ্য বদলে নিলেই হবে।
        </p>
        <button type="button" className="btn2" id="fillAll" onClick={onFillAll}>
          সব খালি ঘরে নমুনা বসান
        </button>
      </div>

      <DemoCard />
    </section>
  );
};
