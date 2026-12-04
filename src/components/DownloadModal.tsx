import React, { useEffect, useState } from 'react';
import { bn } from '../data/udyogData';
import type {
  AppConfig,
  FormState,
  PdfFormat,
  UnlockedFormLink,
} from '../types/form';
import { sanitizePdfFileName } from '../utils/formLogic';
import { buildDownloadShareUrl, isLinkApproved } from '../utils/paymentLogic';
import { generateCleanPdfBlob } from '../utils/pdfClean';
import { generateOfficialPdfBlob } from '../utils/pdfOfficial';

interface DownloadModalProps {
  open: boolean;
  st: FormState;
  cfg: AppConfig;
  fmt: PdfFormat;
  pct: number;
  unlockedLink: UnlockedFormLink | null;
  onChangeFmt: (fmt: PdfFormat) => void;
  onClose: () => void;
  onOpenPreview: () => void;
  onSubmitPayment: (input: {
    phone: string;
    trx: string;
    sender?: string;
  }) => Promise<{ ok: boolean; error?: string; link?: UnlockedFormLink }>;
  onRefreshStatus: (token: string, silent?: boolean) => Promise<void>;
  onRecordDownload: (
    token: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onClearLink: () => void;
  onToast: (msg: string) => void;
}

export const DownloadModal: React.FC<DownloadModalProps> = ({
  open,
  st,
  cfg,
  fmt,
  pct,
  unlockedLink,
  onChangeFmt,
  onClose,
  onOpenPreview,
  onSubmitPayment,
  onRefreshStatus,
  onRecordDownload,
  onClearLink,
  onToast,
}) => {
  const [busyMsg, setBusyMsg] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [payError, setPayError] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [trxInput, setTrxInput] = useState('');
  const [senderInput, setSenderInput] = useState('');
  const [downloadResult, setDownloadResult] = useState<{
    url: string;
    name: string;
    blob: Blob;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setPayError('');
      setErrorMsg('');
      const fallbackPhone =
        unlockedLink?.phone || (typeof st.mobile === 'string' ? st.mobile : '');
      setPhoneInput(fallbackPhone);
    } else {
      setBusyMsg('');
      setErrorMsg('');
      setPayError('');
      setDownloadResult(null);
    }
  }, [open, unlockedLink?.phone, st.mobile]);

  // Auto-check approval status every 8s while waiting in pending state
  useEffect(() => {
    if (!open || !unlockedLink || unlockedLink.status !== 'pending') return;
    const id = window.setInterval(() => {
      onRefreshStatus(unlockedLink.token, true);
    }, 8000);
    return () => window.clearInterval(id);
  }, [open, unlockedLink?.token, unlockedLink?.status, onRefreshStatus]);

  useEffect(() => {
    return () => {
      if (downloadResult?.url) {
        URL.revokeObjectURL(downloadResult.url);
      }
    };
  }, [downloadResult]);

  if (!open) return null;

  const isApproved = isLinkApproved(unlockedLink);
  const shareUrl = unlockedLink
    ? buildDownloadShareUrl(window.location.origin, unlockedLink.token)
    : '';

  const waSupportMsg = unlockedLink
    ? `আসসালামু আলাইকুম, আমার উদ্যোগ (UDYOG) ফরম পেমেন্ট যাচাই করার অনুরোধ করছি। নম্বর: ${unlockedLink.phone}, TrxID: ${unlockedLink.trx}`
    : 'আসসালামু আলাইকুম, উদ্যোগ (UDYOG) ফরম পূরণ ও PDF ডাউনলোড বিষয়ে জানতে চাই।';

  const waHref = `https://wa.me/88${cfg.whatsapp}?text=${encodeURIComponent(
    waSupportMsg
  )}`;

  const copyText = (text: string, okMsg: string) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => onToast(okMsg))
        .catch(() => onToast(text));
      return;
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      onToast(okMsg);
    } catch {
      onToast(text);
    }
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayError('');
    setSubmittingPay(true);
    try {
      const res = await onSubmitPayment({
        phone: phoneInput,
        trx: trxInput,
        sender: senderInput,
      });
      if (!res.ok) {
        setPayError(res.error || 'সঠিক তথ্য দিন');
        return;
      }
      setTrxInput('');
      setSenderInput('');
      onToast(
        'পেমেন্ট অনুরোধ জমা হয়েছে — অ্যাডমিন যাচাই করলে ডাউনলোড আনলক হবে'
      );
    } finally {
      setSubmittingPay(false);
    }
  };

  const handleManualStatusCheck = async () => {
    if (!unlockedLink) return;
    setCheckingStatus(true);
    try {
      await onRefreshStatus(unlockedLink.token, false);
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleGenerate = async () => {
    if (!unlockedLink || !isApproved) {
      setErrorMsg(
        'পেমেন্ট এখনও অনুমোদিত হয়নি — অ্যাডমিন যাচাই করার পর PDF ডাউনলোড করতে পারবেন।'
      );
      return;
    }

    setErrorMsg('');
    if (downloadResult?.url) {
      URL.revokeObjectURL(downloadResult.url);
      setDownloadResult(null);
    }
    setBusyMsg('অনুমোদন যাচাই ও PDF তৈরি হচ্ছে… একটু অপেক্ষা করুন');

    try {
      // Server-side authoritative verification gate before PDF generation
      const gate = await onRecordDownload(unlockedLink.token);
      if (!gate.ok) {
        setBusyMsg('');
        setErrorMsg(
          gate.error ||
            'পেমেন্ট এখনও অনুমোদিত হয়নি — অ্যাডমিন যাচাইয়ের পর ডাউনলোড করুন।'
        );
        return;
      }

      const onProgress = (i: number, n: number) =>
        setBusyMsg(`PDF তৈরি হচ্ছে… পৃষ্ঠা ${bn(i)}/${bn(n)}`);

      const blob =
        fmt === 'official'
          ? await generateOfficialPdfBlob(st, cfg, onProgress)
          : await generateCleanPdfBlob(st, cfg, onProgress);

      const name = sanitizePdfFileName(st.name_en);
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();

      setDownloadResult({ url, name, blob });
      setBusyMsg('');
    } catch (e) {
      setBusyMsg('');
      setErrorMsg(
        'PDF তৈরি হয়নি: ' + (e instanceof Error ? e.message : 'অজানা ত্রুটি')
      );
    }
  };

  const canShare =
    downloadResult &&
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({
      files: [
        new File([downloadResult.blob], downloadResult.name, {
          type: 'application/pdf',
        }),
      ],
    });

  return (
    <div
      className="modal"
      id="dlModal"
      role="dialog"
      aria-modal="true"
      aria-label="PDF ডাউনলোড"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="shd">
          <h3>PDF ডাউনলোড</h3>
          <button
            type="button"
            className="x"
            aria-label="বন্ধ করুন"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div id="dlBody">
          {busyMsg ? (
            <div className="busy">
              <div className="spin" />
              {busyMsg}
            </div>
          ) : downloadResult ? (
            <>
              <div className="stbox ok">
                ✅ <b>PDF ডাউনলোড হয়েছে</b>
                <br />
                ফাইল: {downloadResult.name}
                <br />
                এই লিংকে <b>আনলিমিটেড</b> বার ডাউনলোড সুবিধা সক্রিয় আছে (মোট
                ডাউনলোড: {bn(unlockedLink?.downloadCount || 1)} বার)।
              </div>

              {shareUrl && (
                <div className="linkbox">
                  <div className="linkbox-label">
                    🔗 আপনার স্থায়ী আনলিমিটেড ডাউনলোড লিংক:
                  </div>
                  <div className="linkbox-row">
                    <div className="linkbox-url" title={shareUrl}>
                      {shareUrl}
                    </div>
                    <button
                      type="button"
                      className="linkbox-copy"
                      onClick={() =>
                        copyText(shareUrl, 'স্থায়ী ডাউনলোড লিংক কপি হয়েছে')
                      }
                    >
                      লিংক কপি
                    </button>
                  </div>
                </div>
              )}

              <a
                className="btn"
                href={downloadResult.url}
                download={downloadResult.name}
                target="_blank"
                rel="noopener noreferrer"
              >
                ডাউনলোড না হলে এখানে চাপুন
              </a>
              {canShare && (
                <button
                  type="button"
                  className="btn alt"
                  onClick={() => {
                    navigator
                      .share({
                        files: [
                          new File([downloadResult.blob], downloadResult.name, {
                            type: 'application/pdf',
                          }),
                        ],
                        title: 'উদ্যোগ আবেদন ফরম',
                      })
                      .catch(() => {});
                  }}
                >
                  📤 WhatsApp/অন্য অ্যাপে পাঠান বা সেভ করুন
                </button>
              )}
              <button
                type="button"
                className="btn alt"
                onClick={() => {
                  setDownloadResult(null);
                }}
              >
                অন্য ফরম্যাটে পুনরায় তৈরি করুন (আনলিমিটেড)
              </button>
              <div className="tip">
                🖨️ A4 কাগজে প্রিন্ট করুন → ছবির ঘরে ছবি লাগান → স্বাক্ষর দিন →
                নিজ উপজেলার তফসিলি ব্যাংক শাখায় জমা দিন।
              </div>
            </>
          ) : unlockedLink && unlockedLink.status === 'pending' ? (
            <>
              <div className="stbox wait" id="payPendingBox">
                ⏳ <b>পেমেন্ট যাচাইয়ের অপেক্ষায়</b> — নম্বর{' '}
                <b>{unlockedLink.phone}</b> (TrxID: <b>{unlockedLink.trx}</b>)
                <br />
                আপনার ফরম ও TrxID ব্যাকএন্ডে জমা হয়েছে। অ্যাডমিন {bn(cfg.price)}{' '}
                টাকা বিকাশ পেমেন্ট যাচাই করে অনুমোদন করলে এই লিংক থেকে{' '}
                <b>আনলিমিটেড PDF</b> ডাউনলোড করতে পারবেন।
              </div>

              {shareUrl && (
                <div className="linkbox" id="generatedLinkBox">
                  <div className="linkbox-label">
                    🔗 আপনার ফরমের স্থায়ী লিংক (যাচাইয়ের পর এই লিংকেই ডাউনলোড
                    চালু হবে):
                  </div>
                  <div className="linkbox-row">
                    <div
                      className="linkbox-url"
                      id="generatedLinkUrl"
                      title={shareUrl}
                    >
                      {shareUrl}
                    </div>
                    <button
                      type="button"
                      className="linkbox-copy"
                      id="copyLinkBtn"
                      onClick={() =>
                        copyText(shareUrl, 'ফরমের স্থায়ী লিংক কপি হয়েছে')
                      }
                    >
                      লিংক কপি
                    </button>
                  </div>
                </div>
              )}

              {errorMsg && <div className="stbox bad">{errorMsg}</div>}

              <button
                type="button"
                className="btn"
                id="refreshStatusBtn"
                disabled={checkingStatus}
                onClick={handleManualStatusCheck}
              >
                {checkingStatus
                  ? 'স্ট্যাটাস যাচাই হচ্ছে…'
                  : '🔄 অনুমোদন স্ট্যাটাস চেক করুন'}
              </button>

              <button
                type="button"
                className="btn alt"
                id="goPv"
                onClick={() => {
                  onClose();
                  onOpenPreview();
                }}
              >
                👁 আগে প্রিভিউ দেখুন (ফ্রি)
              </button>

              <button
                type="button"
                className="btn alt"
                id="switchPhoneBtn"
                onClick={() => {
                  onClearLink();
                  setPhoneInput('');
                }}
              >
                নতুন বা অন্য TrxID জমা দিন
              </button>
            </>
          ) : unlockedLink && unlockedLink.status === 'rejected' ? (
            <>
              <div className="stbox bad" id="payRejectedBox">
                ❌ <b>পেমেন্ট যাচাই করা যায়নি</b> — নম্বর{' '}
                <b>{unlockedLink.phone}</b> (TrxID: <b>{unlockedLink.trx}</b>)
                <br />
                প্রদত্ত TrxID-তে {bn(cfg.price)} টাকা পেমেন্ট পাওয়া যায়নি। অনুগ্রহ
                করে সঠিক TrxID দিয়ে আবার জমা দিন অথবা WhatsApp-এ যোগাযোগ করুন।
              </div>

              <button
                type="button"
                className="btn"
                id="switchPhoneBtn"
                onClick={() => {
                  onClearLink();
                }}
              >
                সঠিক TrxID দিয়ে পুনরায় জমা দিন
              </button>

              <button
                type="button"
                className="btn alt"
                id="goPv"
                onClick={() => {
                  onClose();
                  onOpenPreview();
                }}
              >
                👁 ফ্রি প্রিভিউ দেখুন
              </button>
            </>
          ) : unlockedLink && isApproved ? (
            <>
              <div className="stbox ok" id="payApprovedBox">
                ✅ অনুমোদিত — নম্বর <b>{unlockedLink.phone}</b>
                {unlockedLink.trx ? ` (TrxID: ${unlockedLink.trx})` : ''}
                <br />
                সুবিধা: <b>আনলিমিটেড PDF ডাউনলোড</b>{' '}
                <button
                  type="button"
                  id="switchPhoneBtn"
                  onClick={() => {
                    onClearLink();
                    setPhoneInput('');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#0f5132',
                    textDecoration: 'underline',
                    cursor: 'pointer',
                    fontSize: '13.5px',
                    marginLeft: 8,
                    padding: 0,
                  }}
                >
                  অন্য পেমেন্ট দিন
                </button>
              </div>

              {shareUrl && (
                <div className="linkbox" id="generatedLinkBox">
                  <div className="linkbox-label">
                    🔗 স্থায়ী আনলিমিটেড ডাউনলোড লিংক (ব্যাকএন্ডে সেভকৃত):
                  </div>
                  <div className="linkbox-row">
                    <div
                      className="linkbox-url"
                      id="generatedLinkUrl"
                      title={shareUrl}
                    >
                      {shareUrl}
                    </div>
                    <button
                      type="button"
                      className="linkbox-copy"
                      id="copyLinkBtn"
                      onClick={() =>
                        copyText(shareUrl, 'স্থায়ী ডাউনলোড লিংক কপি হয়েছে')
                      }
                    >
                      লিংক কপি
                    </button>
                  </div>
                </div>
              )}

              {errorMsg && <div className="stbox bad">{errorMsg}</div>}

              {pct < 70 ? (
                <div className="stbox wait">
                  ⚠ ফরমের প্রয়োজনীয় ঘরের {bn(100 - pct)}% এখনও খালি। তবুও চাইলে
                  সরাসরি PDF ডাউনলোড করতে পারেন বা আগে বাকি ঘর পূরণ করতে পারেন।
                </div>
              ) : (
                <div className="stbox ok">
                  ✅ <b>ডাউনলোডের জন্য প্রস্তুত</b> — মোট পূরণ: <b>{bn(pct)}%</b>
                </div>
              )}

              <div className="fld">
                <label htmlFor="dlFmt">PDF-এর ধরন</label>
                <select
                  id="dlFmt"
                  value={fmt}
                  onChange={(e) => onChangeFmt(e.target.value as PdfFormat)}
                >
                  <option value="official">
                    অফিসিয়াল ফরম হুবহু (ফাঁকা ঘরে লেখা বসানো)
                  </option>
                  <option value="clean">বড় ঘরের প্রফেশনাল লেআউট</option>
                </select>
              </div>

              <button
                type="button"
                className="btn"
                id="goDl"
                onClick={handleGenerate}
              >
                ⬇ PDF তৈরি করে ডাউনলোড করুন
              </button>
              <button
                type="button"
                className="btn alt"
                id="goPv"
                onClick={() => {
                  onClose();
                  onOpenPreview();
                }}
              >
                👁 আগে প্রিভিউ দেখুন (ফ্রি)
              </button>
              <div className="disc">
                ডাউনলোডের আগে সব তথ্য প্রিভিউতে মিলিয়ে নিন। প্রিন্ট করার পর নিজ হাতে
                স্বাক্ষর ও ২ কপি পাসপোর্ট সাইজ ছবি যুক্ত করবেন।
              </div>
            </>
          ) : (
            <>
              {pct < 70 && (
                <div className="stbox wait">
                  ⚠ ফরমের প্রয়োজনীয় ঘরের {bn(100 - pct)}% এখনও খালি। আগে সব ঘর
                  পূরণ করে তারপর পেমেন্ট করলে ভালো হবে।
                </div>
              )}

              <form className="pay" id="payBox" onSubmit={handlePaySubmit}>
                <div className="price">
                  <span className="price-t">{bn(cfg.price)}</span> টাকা{' '}
                  <small>এক পেমেন্টে আনলিমিটেড PDF ডাউনলোড</small>
                </div>

                <ol className="steps">
                  <li>
                    বিকাশ অ্যাপ খুলে <b>Send Money</b> চাপুন।
                  </li>
                  <li>
                    নম্বর দিন:{' '}
                    <span className="bk">
                      {cfg.bkash}{' '}
                      <button
                        type="button"
                        className="cp"
                        id="copyBkashBtn"
                        onClick={() =>
                          copyText(
                            cfg.bkash,
                            `বিকাশ নম্বর ${cfg.bkash} কপি হয়েছে`
                          )
                        }
                      >
                        কপি
                      </button>
                    </span>{' '}
                    (পার্সোনাল)
                  </li>
                  <li>
                    পরিমাণ লিখুন: <b>{bn(cfg.price)} টাকা</b> এবং রেফারেন্সে আপনার
                    মোবাইল নম্বর দিন।
                  </li>
                  <li>
                    পেমেন্ট শেষে মেসেজে পাওয়া <b>TrxID</b> ও আপনার নম্বর নিচে দিন।
                  </li>
                </ol>

                <div className="promise">
                  ✅ {cfg.bkash} বিকাশ পার্সোনাল নম্বরে {bn(cfg.price)} টাকা সেন্ড
                  মানি করে TrxID জমা দিলে আপনার ফরম ও ডাউনলোড লিংক ব্যাকএন্ডে সেভ
                  হবে। অ্যাডমিন পেমেন্ট যাচাই করে অনুমোদন করলে ওই লিংক দিয়ে{' '}
                  <b>আনলিমিটেড PDF</b> ডাউনলোড করতে পারবেন।
                </div>

                {payError && (
                  <div className="stbox bad" id="payErrBox">
                    {payError}
                  </div>
                )}

                <div className="fld">
                  <label htmlFor="fPhone">আপনার মোবাইল নম্বর *</label>
                  <input
                    id="fPhone"
                    type="tel"
                    inputMode="numeric"
                    placeholder="০১XXXXXXXXX"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                  />
                </div>

                <div className="fld">
                  <label htmlFor="fTrx">বিকাশ TrxID *</label>
                  <input
                    id="fTrx"
                    type="text"
                    placeholder="যেমন: 9AB1CD2EFG"
                    value={trxInput}
                    onChange={(e) => setTrxInput(e.target.value.toUpperCase())}
                  />
                </div>

                <div className="fld">
                  <label htmlFor="fSender">
                    যে বিকাশ নম্বর থেকে পাঠিয়েছেন (ভিন্ন হলে লিখুন)
                  </label>
                  <input
                    id="fSender"
                    type="tel"
                    inputMode="numeric"
                    placeholder="ঐচ্ছিক — উপরের নম্বরের সাথে মিললে খালি রাখুন"
                    value={senderInput}
                    onChange={(e) => setSenderInput(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  className="btn"
                  id="paySubmitBtn"
                  disabled={submittingPay}
                  style={{ background: '#e2136e' }}
                >
                  {submittingPay
                    ? 'অনুরোধ ও লিংক সেভ হচ্ছে…'
                    : `${bn(cfg.price)} টাকা পেমেন্ট তথ্য জমা দিন`}
                </button>
              </form>

              <button
                type="button"
                className="btn alt"
                id="goPv"
                onClick={() => {
                  onClose();
                  onOpenPreview();
                }}
              >
                👁 আগে প্রিভিউ দেখুন (ফ্রি)
              </button>
              <div className="disc">
                পেমেন্ট করার আগে ফ্রি প্রিভিউতে সব তথ্য মিলিয়ে নিন। প্রিন্ট করার পর
                নিজ হাতে স্বাক্ষর ও ২ কপি পাসপোর্ট সাইজ ছবি যুক্ত করবেন।
              </div>
            </>
          )}

          <ul className="trust">
            <li>
              ✅ প্রিভিউ সম্পূর্ণ ফ্রি — {bn(cfg.price)} টাকা পেমেন্ট যাচাইয়ের পর
              স্থায়ী লিংকে আনলিমিটেড PDF ডাউনলোড
            </li>
            <li>🔒 পেমেন্টের পর ফরম ও ডাউনলোড লিংক নিরাপদে সেভ থাকে</li>
          </ul>

          <div
            className="pro"
            style={{
              padding: 12,
              borderRadius: 14,
              border: '1px solid #bbf7d0',
            }}
          >
            দ্রুত পেমেন্ট যাচাই বা ফরম পূরণে সহায়তা পেতে{' '}
            <b>{cfg.whatsapp} WhatsApp নম্বরে যোগাযোগ করুন।</b>
            <a
              className="btn wa"
              target="_blank"
              rel="noopener noreferrer"
              href={waHref}
            >
              💬 WhatsApp-এ যোগাযোগ
            </a>
          </div>

          <div className="disc">
            এটি বাংলাদেশ ব্যাংকের অফিসিয়াল ওয়েবসাইট নয় — অফিসিয়াল ফরম সহজে পূরণ ও
            প্রিন্ট-উপযোগী PDF তৈরির সহায়ক টুল।
          </div>
        </div>
      </div>
    </div>
  );
};
