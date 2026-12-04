import React from 'react';
import { STEPS, bn } from '../data/udyogData';
import type { StepCount } from '../types/form';

export const StepHeader: React.FC<{ stepIndex: number; count?: StepCount }> = ({
  stepIndex,
  count,
}) => {
  const step = STEPS[stepIndex];
  return (
    <div className="shead">
      <div className="k">
        ধাপ {bn(stepIndex + 1)} / {bn(STEPS.length)}
      </div>
      <h2>{step.t}</h2>
      <p>{step.d}</p>
      <div className="scount">
        {count && count.t > 0 && (
          <span className={count.f === count.t ? 'okp' : 'pend'}>
            {bn(count.f)}/{bn(count.t)} প্রয়োজনীয় ঘর পূরণ
          </span>
        )}
      </div>
    </div>
  );
};

export const DemoCard: React.FC = () => (
  <div className="card demo">
    <div className="ct">ডেমো দেখুন</div>
    <div style={{ fontSize: '14.5px', color: 'var(--mut)', margin: '-4px 0 10px' }}>
      আমাদের প্রস্তুত করা প্রকল্প প্রোফাইল/ওয়েবসাইটের নমুনা (নতুন ট্যাবে খুলবে)
    </div>
    <div className="dcs">
      <a
        className="dc"
        href="https://nobodharaagro.netlify.app"
        target="_blank"
        rel="noopener noreferrer"
      >
        <b>নবধারা এগ্রো</b>
        <small>nobodharaagro.netlify.app</small>
      </a>
      <a
        className="dc"
        href="https://beeoraagro.netlify.app"
        target="_blank"
        rel="noopener noreferrer"
      >
        <b>বিওরা এগ্রো</b>
        <small>beeoraagro.netlify.app</small>
      </a>
    </div>
  </div>
);
