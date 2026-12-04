import React, { useEffect, useRef, useState } from 'react';
import type { AppConfig, FormState, PdfFormat } from '../types/form';
import {
  CLEAN_W,
  cleanupCleanHost,
  renderCleanPages,
} from '../utils/pdfClean';
import {
  OFFICIAL_H,
  OFFICIAL_W,
  cleanupOfficialHost,
  renderOfficialPages,
} from '../utils/pdfOfficial';

interface PreviewModalProps {
  open: boolean;
  st: FormState;
  cfg: AppConfig;
  fmt: PdfFormat;
  unlocked: boolean;
  onChangeFmt: (fmt: PdfFormat) => void;
  onClose: () => void;
  onGoDownload: () => void;
}

export const PreviewModal: React.FC<PreviewModalProps> = ({
  open,
  st,
  cfg,
  fmt,
  unlocked,
  onChangeFmt,
  onClose,
  onGoDownload,
}) => {
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [overList, setOverList] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const build = async () => {
      setLoading(true);
      setError('');
      setOverList([]);
      const box = bodyRef.current;
      if (!box) return;
      box.innerHTML = '';

      try {
        let pages: HTMLDivElement[];
        let over: string[] = [];

        if (fmt === 'official') {
          const r = await renderOfficialPages(st, cfg, {
            preview: true,
            unlocked,
          });
          pages = r.pages;
          over = r.over;
        } else {
          pages = await renderCleanPages(st, cfg, {
            preview: true,
            unlocked,
          });
        }

        if (cancelled || !bodyRef.current) return;

        const w = Math.min(bodyRef.current.clientWidth || 360, 900) - 4;
        const pageW = fmt === 'official' ? OFFICIAL_W : CLEAN_W;
        const pageH =
          pages[0]?.offsetHeight || (fmt === 'official' ? OFFICIAL_H : 1123);
        const scale = Math.min(1, w / pageW);

        setOverList(over);
        pages.forEach((p) => {
          const wr = document.createElement('div');
          wr.className = 'pvw';
          wr.style.width = pageW * scale + 'px';
          wr.style.height = pageH * scale + 'px';
          p.style.transform = `scale(${scale})`;
          p.style.transformOrigin = '0 0';
          wr.appendChild(p);
          bodyRef.current?.appendChild(wr);
        });
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'প্রিভিউ তৈরি হয়নি');
        }
      } finally {
        cleanupOfficialHost();
        cleanupCleanHost();
        if (!cancelled) setLoading(false);
      }
    };

    build();

    return () => {
      cancelled = true;
      cleanupOfficialHost();
      cleanupCleanHost();
    };
  }, [open, fmt, st, cfg, unlocked]);

  if (!open) return null;

  return (
    <div
      className="modal"
      id="pvModal"
      role="dialog"
      aria-modal="true"
      aria-label="প্রিভিউ"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet wide">
        <div className="shd">
          <h3>প্রিভিউ</h3>
          <select
            id="pvFmt"
            aria-label="প্রিভিউ ফরম্যাট"
            value={fmt}
            onChange={(e) => onChangeFmt(e.target.value as PdfFormat)}
            style={{
              width: 'auto',
              minHeight: 0,
              fontSize: '14px',
              padding: '5px 8px',
            }}
          >
            <option value="official">অফিসিয়াল ফরম (হুবহু)</option>
            <option value="clean">বড় ঘরের লেআউট</option>
          </select>
          <button
            type="button"
            className="pill"
            id="pvDl"
            onClick={() => {
              onClose();
              onGoDownload();
            }}
          >
            ডাউনলোড
          </button>
          <button
            type="button"
            className="x"
            aria-label="বন্ধ করুন"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        {loading && (
          <div className="busy">
            <div className="spin" />
            প্রিভিউ তৈরি হচ্ছে…
          </div>
        )}

        {error && <div className="stbox bad">{error}</div>}

        {!loading && overList.length > 0 && (
          <div className="overw">
            ⚠ এই ঘরগুলোর লেখা অফিসিয়াল ফরমের ঘরে পুরোপুরি আঁটছে না (লাল দাগ দেওয়া)
            — লেখা একটু ছোট করুন অথবা উপরে &quot;বড় ঘরের লেআউট&quot; বেছে নিন:
            <br />
            <b>{overList.join(', ')}</b>
          </div>
        )}

        <div id="pvBody" ref={bodyRef} />
      </div>
    </div>
  );
};
