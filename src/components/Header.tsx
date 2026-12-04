import React, { useEffect, useRef } from 'react';
import { STEPS, bn } from '../data/udyogData';
import type { ProjectTypeKey, StepCount } from '../types/form';

interface HeaderProps {
  curStep: number;
  pct: number;
  per: StepCount[];
  projectType?: ProjectTypeKey;
  savedLabel: string;
  onGoStep: (step: number) => void;
}

export const Header: React.FC<HeaderProps> = ({
  curStep,
  pct,
  per,
  projectType,
  savedLabel,
  onGoStep,
}) => {
  const stepperRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const sp = stepperRef.current;
    if (!sp) return;
    const sb = sp.querySelector<HTMLButtonElement>(`button[data-go="${curStep}"]`);
    if (sb) {
      sp.scrollTo({
        left: sb.offsetLeft - sp.clientWidth / 2 + sb.offsetWidth / 2,
        behavior: 'smooth',
      });
    }
  }, [curStep]);

  return (
    <header className="top">
      <div className="in">
        <div className="brand">
          <div className="mark" aria-hidden="true">
            উ
          </div>
          <h1>
            উদ্যোগ আবেদন ফরম
            <small>ধাপে ধাপে সহজে নিজে পূরণ করুন</small>
          </h1>
          <div className="hstat">
            <div className="saved" id="saved">
              {savedLabel}
            </div>
            <div
              className="ring"
              id="ring"
              title="মোট পূরণ"
              style={{ ['--p' as string]: pct }}
            >
              <span id="pct">{bn(pct)}%</span>
            </div>
          </div>
        </div>
        <nav className="stepper" ref={stepperRef} aria-label="ধাপসমূহ">
          {STEPS.map((x, i) => {
            const isDone =
              i === 0
                ? !!projectType
                : i < STEPS.length - 1
                  ? per[i] && per[i].t > 0 && per[i].f === per[i].t
                  : pct === 100;
            const classes = [
              i === curStep ? 'on' : '',
              isDone ? 'done' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <button
                key={x.k}
                type="button"
                data-go={i}
                className={classes}
                onClick={() => onGoStep(i)}
              >
                <span className="n">{bn(i + 1)}</span>
                {x.k}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
