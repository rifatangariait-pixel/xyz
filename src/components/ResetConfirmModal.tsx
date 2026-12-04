import React from 'react';

interface ResetConfirmModalProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ResetConfirmModal: React.FC<ResetConfirmModalProps> = ({
  open,
  onCancel,
  onConfirm,
}) => {
  if (!open) return null;

  return (
    <div
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-label="রিসেট নিশ্চিতকরণ"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="sheet">
        <div className="shd">
          <h3>নতুন করে শুরু করবেন?</h3>
          <button
            type="button"
            className="x"
            aria-label="বন্ধ করুন"
            onClick={onCancel}
          >
            ✕
          </button>
        </div>
        <p style={{ margin: '4px 0 16px', fontSize: '16px' }}>
          সব তথ্য মুছে নতুন করে শুরু করবেন? ব্রাউজারে সেভ করা আপনার সব উত্তর মুছে যাবে।
        </p>
        <div className="g2">
          <button type="button" className="btn alt" onClick={onCancel}>
            বাতিল
          </button>
          <button
            type="button"
            className="btn"
            style={{ background: 'var(--warn)' }}
            onClick={onConfirm}
          >
            হ্যাঁ, সব মুছুন
          </button>
        </div>
      </div>
    </div>
  );
};
