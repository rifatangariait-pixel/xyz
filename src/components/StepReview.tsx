import React from 'react';
import { STEPS, bn } from '../data/udyogData';
import type { StepCount } from '../types/form';
import { DemoCard, StepHeader } from './StepShared';

interface StepReviewProps {
  per: StepCount[];
  price: string;
  dlLimit: number;
  whatsapp: string;
  onFixStep: (step: number) => void;
  onOpenPreview: () => void;
  onOpenDownload: () => void;
}

export const StepReview: React.FC<StepReviewProps> = ({
  per,
  price,
  dlLimit,
  whatsapp,
  onFixStep,
  onOpenPreview,
  onOpenDownload,
}) => {
  const waHref = `https://wa.me/88${whatsapp}?text=${encodeURIComponent(
    'আসসালামু আলাইকুম, উদ্যোগ (UDYOG) ফরম পূরণ ও প্রকল্প প্রোফাইল প্রস্তুত বিষয়ে জানতে চাই।'
  )}`;

  return (
    <section className="step" data-step="5">
      <StepHeader stepIndex={5} />

      <div className="card" id="review">
        <div className="ct">আপনার ফরমের অবস্থা</div>
        {[1, 2, 3, 4].map((i) => {
          const c = per[i] || { t: 0, f: 0 };
          const ok = c.t > 0 && c.f === c.t;
          return (
            <div className="rv" key={i}>
              <div className={`ic ${ok ? 'ok' : 'no'}`}>
                {ok ? '✓' : bn(c.t - c.f)}
              </div>
              <div className="tx">
                <b>{STEPS[i].t}</b>
                <small>
                  {ok
                    ? 'সব প্রয়োজনীয় ঘর পূরণ হয়েছে'
                    : `${bn(c.t - c.f)}টি ঘর বাকি · ${bn(c.f)}/${bn(c.t)} পূরণ`}
                </small>
              </div>
              <button type="button" onClick={() => onFixStep(i)}>
                {ok ? 'দেখুন' : 'পূরণ করুন'}
              </button>
            </div>
          );
        })}
      </div>

      <div className="card cta">
        <div className="pr">
          <span className="price-t">{bn(price)}</span> টাকা
          <small>এক পেমেন্টে আনলিমিটেড PDF ডাউনলোড</small>
        </div>
        <p>
          প্রিভিউ সম্পূর্ণ ফ্রি — পেমেন্ট করলে একটি স্থায়ী ডাউনলোড লিংক তৈরি হবে
          এবং ব্যাকএন্ডেও সেভ থাকবে, যা দিয়ে যতবার খুশি PDF ডাউনলোড করতে পারবেন।
        </p>
        <button type="button" className="btn ghost" onClick={onOpenPreview}>
          প্রিভিউ দেখুন (ফ্রি)
        </button>
        <button type="button" className="btn gold" onClick={onOpenDownload}>
          PDF ডাউনলোড করুন
        </button>
      </div>

      <div className="card pro">
        <p>
          নিজে পূরণ করতে সমস্যা হচ্ছে?{' '}
          <b>
            প্রফেশনাল মাধ্যমে ফরম পূরণ ও প্রকল্প প্রোফাইল প্রস্তুত করতে{' '}
            <span className="wa-t">{whatsapp}</span> WhatsApp নম্বরে যোগাযোগ করুন।
          </b>
        </p>
        <a className="btn wa" href={waHref} target="_blank" rel="noopener noreferrer">
          WhatsApp-এ যোগাযোগ
        </a>
      </div>

      <DemoCard />
    </section>
  );
};
