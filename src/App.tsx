import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { DownloadModal } from './components/DownloadModal';
import { Header } from './components/Header';
import { PreviewModal } from './components/PreviewModal';
import { ResetConfirmModal } from './components/ResetConfirmModal';
import { StepBusiness } from './components/StepBusiness';
import { StepDeclaration } from './components/StepDeclaration';
import { StepFinance } from './components/StepFinance';
import { StepPersonal } from './components/StepPersonal';
import { StepReview } from './components/StepReview';
import { StepSetup } from './components/StepSetup';
import {
  DEFAULT_CFG,
  DIST,
  DIVS,
  STEPS,
  TYPES,
  bn,
  buildSamples,
} from './data/udyogData';
import type {
  AppConfig,
  BusinessStatus,
  FormState,
  PdfFormat,
  ProjectTypeKey,
  UnlockedFormLink,
} from './types/form';
import {
  LS_KEY,
  computeProgress,
  createInitialState,
  fillKeysFromSamples,
  formatNumericOnBlur,
  getAllVisibleKeys,
  isFilled,
  updateFormField,
} from './utils/formLogic';
import {
  extractFormTokenFromSearch,
  isLinkApproved,
  loadSavedUnlockedLink,
  saveUnlockedLink,
  validatePaymentInput,
} from './utils/paymentLogic';

function loadSavedState(): FormState {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FormState | null;
      if (parsed && typeof parsed === 'object') {
        const base = createInitialState();
        return {
          ...base,
          ...parsed,
          has_biz: parsed.has_biz === 'চালু' ? 'চালু' : 'নতুন',
          sign_date: parsed.sign_date || base.sign_date,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return createInitialState();
}

function isAdminRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  return p === '/admin' || params.get('admin') === '1';
}

export default function App() {
  const [st, setSt] = useState<FormState>(loadSavedState);
  const [curStep, setCurStep] = useState<number>(() => {
    const initial = loadSavedState();
    return Math.max(0, Math.min(STEPS.length - 1, Number(initial._step || 0)));
  });
  const [cfg, setCfg] = useState<AppConfig>(DEFAULT_CFG);
  const [savedLabel, setSavedLabel] = useState<string>('—');
  const [toastMsg, setToastMsg] = useState<string>('');
  const [toastOpen, setToastOpen] = useState<boolean>(false);
  const [pvOpen, setPvOpen] = useState<boolean>(false);
  const [dlOpen, setDlOpen] = useState<boolean>(false);
  const [resetOpen, setResetOpen] = useState<boolean>(false);
  const [adminView, setAdminView] = useState<boolean>(isAdminRoute);
  const [unlockedLink, setUnlockedLink] = useState<UnlockedFormLink | null>(
    loadSavedUnlockedLink
  );

  const toastTimerRef = useRef<number | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const samples = useMemo(() => buildSamples(st._type || 'other'), [st._type]);
  const { per, pct, required } = useMemo(() => computeProgress(st), [st]);
  const fmt: PdfFormat = st._fmt === 'clean' ? 'clean' : 'official';
  const isDownloadUnlocked = isLinkApproved(unlockedLink);

  const isInAppBrowser = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return /FBAN|FBAV|FB_IAB|Instagram|Messenger/i.test(navigator.userAgent);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastOpen(true);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastOpen(false);
    }, 3400);
  }, []);

  const refreshUnlockedStatus = useCallback(
    async (token: string, silent = false) => {
      try {
        const res = await fetch(`/api/forms/${encodeURIComponent(token)}`);
        if (res.status === 404) {
          setUnlockedLink(null);
          saveUnlockedLink(null);
          return;
        }
        const data = (await res.json()) as {
          ok?: boolean;
          token?: string;
          phone?: string;
          trx?: string;
          status?: 'pending' | 'approved' | 'rejected';
          downloadPath?: string;
          downloadCount?: number;
          createdAt?: string;
        };
        if (!res.ok || !data.ok || !data.token) return;
        const nextStatus =
          data.status === 'approved' || data.status === 'rejected'
            ? data.status
            : 'pending';
        const nextLink: UnlockedFormLink = {
          token: data.token,
          phone: data.phone || '',
          trx: data.trx || '',
          status: nextStatus,
          downloadPath: data.downloadPath || `/?form=${data.token}`,
          downloadCount: Number(data.downloadCount || 0),
          createdAt: data.createdAt || '',
        };
        setUnlockedLink((prev) => {
          if (prev && prev.status !== 'approved' && nextStatus === 'approved') {
            showToast('পেমেন্ট অনুমোদিত হয়েছে — আনলিমিটেড ডাউনলোড চালু!');
          } else if (!silent) {
            if (nextStatus === 'pending') {
              showToast('পেমেন্ট এখনও যাচাইয়ের অপেক্ষায় আছে');
            } else if (nextStatus === 'rejected') {
              showToast('পেমেন্ট যাচাই করা যায়নি — সঠিক TrxID দিন');
            }
          }
          return nextLink;
        });
        saveUnlockedLink(nextLink);
      } catch {
        if (!silent) showToast('স্ট্যাটাস চেক করতে সমস্যা হয়েছে');
      }
    },
    [showToast]
  );

  const loadFormByToken = useCallback(
    async (token: string, openModal = false) => {
      try {
        const res = await fetch(`/api/forms/${encodeURIComponent(token)}`);
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          token?: string;
          phone?: string;
          trx?: string;
          status?: 'pending' | 'approved' | 'rejected';
          formState?: FormState;
          downloadPath?: string;
          downloadCount?: number;
          createdAt?: string;
        };
        if (!res.ok || !data.ok || !data.formState || !data.token) {
          showToast(data.error || 'সংরক্ষিত ফরম লিংকটি পাওয়া যায়নি');
          return;
        }
        const base = createInitialState();
        const hydrated: FormState = {
          ...base,
          ...data.formState,
          has_biz: data.formState.has_biz === 'চালু' ? 'চালু' : 'নতুন',
          sign_date: data.formState.sign_date || base.sign_date,
          _step: 5,
        };
        const status =
          data.status === 'approved' || data.status === 'rejected'
            ? data.status
            : 'pending';
        const link: UnlockedFormLink = {
          token: data.token,
          phone: data.phone || '',
          trx: data.trx || '',
          status,
          downloadPath: data.downloadPath || `/?form=${data.token}`,
          downloadCount: Number(data.downloadCount || 0),
          createdAt: data.createdAt || '',
        };
        setSt(hydrated);
        setCurStep(5);
        setAdminView(false);
        setUnlockedLink(link);
        saveUnlockedLink(link);
        window.history.replaceState(null, '', `/?form=${data.token}`);
        if (openModal) setDlOpen(true);
        showToast(
          status === 'approved'
            ? 'সংরক্ষিত ফরম লোড হয়েছে — আনলিমিটেড PDF ডাউনলোড সক্রিয়'
            : status === 'rejected'
              ? 'ফরম লোড হয়েছে — পেমেন্ট যাচাই ব্যর্থ হয়েছে'
              : 'সংরক্ষিত ফরম লোড হয়েছে — পেমেন্ট যাচাইয়ের অপেক্ষায়'
        );
      } catch {
        showToast('ফরম লিংক লোড করতে সমস্যা হয়েছে');
      }
    },
    [showToast]
  );

  // Sync live config from backend and hydrate shared link if ?form=<token> is present
  useEffect(() => {
    fetch('/api/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((remote: Partial<AppConfig> | null) => {
        if (remote && typeof remote === 'object') {
          setCfg((prev) => ({ ...prev, ...remote }));
        }
      })
      .catch(() => {
        // fallback to DEFAULT_CFG
      });

    const token = extractFormTokenFromSearch(window.location.search);
    if (token) {
      loadFormByToken(token, false);
    } else {
      const saved = loadSavedUnlockedLink();
      if (saved?.token) {
        refreshUnlockedStatus(saved.token, true);
      }
      if (!st._type && !isAdminRoute()) {
        const id = window.setTimeout(() => {
          showToast(
            'শুরুতে আপনার প্রকল্পের ধরন বাছাই করুন — নমুনা উত্তর সেই অনুযায়ী আসবে'
          );
        }, 900);
        return () => window.clearTimeout(id);
      }
    }
  }, []); // initial mount

  useEffect(() => {
    const onPopState = () => {
      setAdminView(isAdminRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Debounced LocalStorage auto-save
  useEffect(() => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      try {
        localStorage.setItem(LS_KEY, JSON.stringify({ ...st, _step: curStep }));
        const d = new Date();
        setSavedLabel(
          '✓ সেভ ' +
            bn(
              String(d.getHours()).padStart(2, '0') +
                ':' +
                String(d.getMinutes()).padStart(2, '0')
            )
        );
      } catch {
        setSavedLabel('⚠ সেভ হয়নি');
      }
    }, 300);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [st, curStep]);

  // Body scroll lock when any modal is open
  useEffect(() => {
    document.body.style.overflow = pvOpen || dlOpen || resetOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [pvOpen, dlOpen, resetOpen]);

  // Persist unlocked link in LocalStorage
  useEffect(() => {
    saveUnlockedLink(unlockedLink);
  }, [unlockedLink]);

  const goStep = useCallback((idx: number, quiet = false) => {
    const clamped = Math.max(0, Math.min(STEPS.length - 1, idx | 0));
    setAdminView(false);
    setCurStep(clamped);
    setSt((prev) => ({ ...prev, _step: clamped }));
    if (!quiet) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleFieldChange = useCallback(
    (key: string, value: string | boolean, isManual = false) => {
      setSt((prev) => updateFormField(prev, key, value, isManual));
    },
    []
  );

  const handleBlurNum = useCallback((key: string) => {
    setSt((prev) => formatNumericOnBlur(prev, key));
  }, []);

  const handleSelectType = useCallback(
    (typeKey: ProjectTypeKey) => {
      setSt((prev) => ({ ...prev, _type: typeKey }));
      const found = TYPES.find((x) => x.key === typeKey);
      showToast(`নমুনা উত্তর এখন "${found ? found.n : ''}" অনুযায়ী`);
    },
    [showToast]
  );

  const handleSelectBiz = useCallback((biz: BusinessStatus) => {
    setSt((prev) => ({ ...prev, has_biz: biz }));
  }, []);

  const handleSwitchBiz = useCallback(
    (biz: BusinessStatus) => {
      setSt((prev) => ({ ...prev, has_biz: biz }));
      showToast(
        biz === 'চালু'
          ? 'পার্ট-৩: চলমান ব্যবসার প্রশ্ন দেখানো হচ্ছে'
          : 'পার্ট-২: নতুন ব্যবসার প্রশ্ন দেখানো হচ্ছে'
      );
    },
    [showToast]
  );

  const handleFillAll = useCallback(() => {
    if (!st._type) {
      showToast('আগে ১) প্রকল্পের ধরন বাছাই করুন');
      document
        .getElementById('types')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const visibleKeys = getAllVisibleKeys(st);
    const { next, count } = fillKeysFromSamples(st, samples, visibleKeys);
    if (count > 0) {
      setSt(next);
      showToast(
        `${bn(count)}টি খালি ঘরে নমুনা বসানো হয়েছে — "........" ও নিজের তথ্য অবশ্যই ঠিক করে নিন`
      );
    } else {
      showToast('খালি ঘর নেই');
    }
  }, [st, samples, showToast]);

  const handleFillQuestion = useCallback(
    (keys: string[]) => {
      const { next, count } = fillKeysFromSamples(st, samples, keys);
      if (count > 0) {
        setSt(next);
        showToast('নমুনা বসানো হয়েছে — এখন নিজের সঠিক তথ্য দিয়ে বদলে নিন');
      } else {
        showToast('ঘরগুলো আগে থেকেই পূরণ করা আছে');
      }
    },
    [st, samples, showToast]
  );

  const handleNext = useCallback(() => {
    if (curStep === 0 && !st._type) {
      showToast('আগে আপনার প্রকল্পের ধরন বাছাই করুন');
      document
        .getElementById('types')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const c = per[curStep];
    if (curStep > 0 && c && c.t > c.f) {
      showToast(
        `এই ধাপে ${bn(c.t - c.f)}টি ঘর খালি — পরে রিভিউ থেকে পূরণ করতে পারবেন`
      );
    }
    goStep(curStep + 1);
  }, [curStep, st._type, per, showToast, goStep]);

  const handleFixStep = useCallback(
    (step: number) => {
      const missing = required.find((f) => f.step === step && !isFilled(st, f.k));
      if (!missing) {
        goStep(step);
        return;
      }
      goStep(step, true);
      window.setTimeout(() => {
        const selectorKey = missing.k === 'dob' ? 'dob_d' : missing.k;
        const el = document.querySelector<HTMLElement>(
          `[data-k="${selectorKey}"]`
        );
        if (!el) return;
        const inputEl = el as HTMLInputElement;
        const target =
          inputEl.type === 'radio' || inputEl.type === 'checkbox'
            ? el.closest('.q, .agree, .chips') || el.parentElement || el
            : el;
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        window.setTimeout(() => {
          if (inputEl.type !== 'radio' && inputEl.type !== 'checkbox') {
            el.focus({ preventScroll: true });
          }
          target.classList.remove('flash');
          void (target as HTMLElement).offsetWidth;
          target.classList.add('flash');
        }, 380);
      }, 60);
    },
    [required, st, goStep]
  );

  const handleResetConfirm = useCallback(() => {
    const fresh = createInitialState();
    setSt(fresh);
    setCurStep(0);
    setUnlockedLink(null);
    setResetOpen(false);
    try {
      localStorage.removeItem(LS_KEY);
    } catch {
      // ignore
    }
    saveUnlockedLink(null);
    window.history.replaceState(null, '', '/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('নতুন ফরম শুরু হয়েছে');
  }, [showToast]);

  const handleSubmitPayment = useCallback(
    async (input: {
      phone: string;
      trx: string;
      sender?: string;
    }): Promise<{ ok: boolean; error?: string; link?: UnlockedFormLink }> => {
      const check = validatePaymentInput(input);
      if (!check.ok || !check.phone || !check.trx) {
        return { ok: false, error: check.error };
      }

      try {
        const res = await fetch('/api/payments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: check.phone,
            trx: check.trx,
            sender: check.sender,
            formState: { ...st, _step: curStep },
            pct,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          token?: string;
          phone?: string;
          trx?: string;
          status?: 'pending' | 'approved' | 'rejected';
          downloadPath?: string;
          downloadCount?: number;
          createdAt?: string;
        };
        if (!res.ok || !data.ok || !data.token) {
          return { ok: false, error: data.error || 'পেমেন্ট যাচাই ব্যর্থ হয়েছে' };
        }

        const status =
          data.status === 'approved' || data.status === 'rejected'
            ? data.status
            : 'pending';
        const link: UnlockedFormLink = {
          token: data.token,
          phone: data.phone || check.phone,
          trx: data.trx || check.trx,
          status,
          downloadPath: data.downloadPath || `/?form=${data.token}`,
          downloadCount: Number(data.downloadCount || 0),
          createdAt: data.createdAt || new Date().toISOString(),
        };
        setUnlockedLink(link);
        saveUnlockedLink(link);
        window.history.replaceState(null, '', `/?form=${link.token}`);
        return { ok: true, link };
      } catch {
        return { ok: false, error: 'সার্ভারের সাথে সংযোগ হয়নি' };
      }
    },
    [st, curStep, pct]
  );

  const handleRecordDownload = useCallback(
    async (token: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch(
          `/api/forms/${encodeURIComponent(token)}/downloaded`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ formState: { ...st, _step: curStep }, pct }),
          }
        );
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          downloadCount?: number;
        };
        if (!res.ok || !data.ok) {
          if (res.status === 403) {
            await refreshUnlockedStatus(token, true);
          }
          return {
            ok: false,
            error: data.error || 'পেমেন্ট এখনও অনুমোদিত হয়নি',
          };
        }
        setUnlockedLink((prev) =>
          prev && prev.token === token
            ? {
                ...prev,
                downloadCount: Number(
                  data.downloadCount || prev.downloadCount + 1
                ),
              }
            : prev
        );
        return { ok: true };
      } catch {
        return { ok: false, error: 'সার্ভারের সাথে সংযোগ হয়নি' };
      }
    },
    [st, curStep, pct, refreshUnlockedStatus]
  );

  const handleClearLink = useCallback(() => {
    setUnlockedLink(null);
    saveUnlockedLink(null);
    if (window.location.search.includes('form=')) {
      window.history.replaceState(null, '', '/');
    }
  }, []);

  const openAdminPanel = useCallback(() => {
    setAdminView(true);
    window.history.pushState(null, '', '/admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const closeAdminPanel = useCallback(() => {
    setAdminView(false);
    const nextUrl = unlockedLink?.token ? `/?form=${unlockedLink.token}` : '/';
    window.history.pushState(null, '', nextUrl);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [unlockedLink]);

  const lastStep = curStep === STEPS.length - 1;
  const nextLabel =
    curStep === 0
      ? 'শুরু করুন →'
      : curStep === STEPS.length - 2
        ? 'রিভিউ ও ডাউনলোড →'
        : 'পরবর্তী ধাপ →';

  return (
    <>
      {isInAppBrowser && (
        <div className="fbwarn" id="fbwarn">
          ডাউনলোড ঠিকমতো কাজ করতে উপরের ⋮ মেনু থেকে{' '}
          <b>&quot;Open in Chrome / ব্রাউজারে খুলুন&quot;</b> চাপুন।
        </div>
      )}

      <Header
        curStep={curStep}
        pct={pct}
        per={per}
        projectType={st._type}
        savedLabel={savedLabel}
        onGoStep={(i) => goStep(i)}
      />

      <main>
        {cfg.notice && (
          <div className="notice" id="notice">
            {cfg.notice}
          </div>
        )}

        <div id="app">
          {adminView ? (
            <AdminPanel
              onBack={closeAdminPanel}
              onOpenSavedToken={(token) => loadFormByToken(token, true)}
              onToast={showToast}
            />
          ) : (
            <>
              {curStep === 0 && (
                <StepSetup
                  st={st}
                  deadline={cfg.deadline}
                  onSelectType={handleSelectType}
                  onSelectBiz={handleSelectBiz}
                  onFillAll={handleFillAll}
                />
              )}
              {curStep === 1 && (
                <StepPersonal
                  st={st}
                  samples={samples}
                  deadline={cfg.deadline}
                  count={per[1]}
                  onChange={handleFieldChange}
                  onBlurNum={handleBlurNum}
                  onFillQuestion={handleFillQuestion}
                />
              )}
              {curStep === 2 && (
                <StepBusiness
                  st={st}
                  samples={samples}
                  deadline={cfg.deadline}
                  count={per[2]}
                  onChange={handleFieldChange}
                  onBlurNum={handleBlurNum}
                  onFillQuestion={handleFillQuestion}
                  onSwitchBiz={handleSwitchBiz}
                />
              )}
              {curStep === 3 && (
                <StepFinance
                  st={st}
                  samples={samples}
                  count={per[3]}
                  onChange={handleFieldChange}
                  onBlurNum={handleBlurNum}
                  onFillQuestion={handleFillQuestion}
                />
              )}
              {curStep === 4 && (
                <StepDeclaration
                  st={st}
                  samples={samples}
                  deadline={cfg.deadline}
                  count={per[4]}
                  onChange={handleFieldChange}
                  onBlurNum={handleBlurNum}
                  onFillQuestion={handleFillQuestion}
                />
              )}
              {curStep === 5 && (
                <StepReview
                  per={per}
                  price={cfg.price}
                  dlLimit={cfg.dl_limit}
                  whatsapp={cfg.whatsapp}
                  onFixStep={handleFixStep}
                  onOpenPreview={() => setPvOpen(true)}
                  onOpenDownload={() => setDlOpen(true)}
                />
              )}
            </>
          )}
        </div>

        <div className="foot">
          আপনার লেখা শুধু এই ফোন/ব্রাউজারে নিজে নিজে সেভ থাকে।
          <br />
          এটি বাংলাদেশ ব্যাংকের অফিসিয়াল ওয়েবসাইট নয় — অফিসিয়াল ফরম সহজে পূরণ ও
          প্রিন্ট-উপযোগী PDF তৈরির সহায়ক টুল।
          <br />
          <button
            type="button"
            id="resetBtn"
            onClick={() => setResetOpen(true)}
          >
            সব মুছে নতুন করে শুরু
          </button>
          {' · '}
          <button
            type="button"
            id="adminOpenBtn"
            style={{ color: 'var(--em2)' }}
            onClick={openAdminPanel}
          >
            অ্যাডমিন / সেভকৃত ফরম
          </button>
        </div>
      </main>

      {!adminView && (
        <div className="navb">
          <div className="in">
            <button
              type="button"
              id="prevBtn"
              hidden={curStep === 0}
              onClick={() => goStep(curStep - 1)}
            >
              ← আগের
            </button>
            <button
              type="button"
              id="nextBtn"
              className="pri"
              hidden={lastStep}
              onClick={handleNext}
            >
              {nextLabel}
            </button>
            <button
              type="button"
              id="pvBtn"
              hidden={!lastStep}
              onClick={() => setPvOpen(true)}
            >
              প্রিভিউ
            </button>
            <button
              type="button"
              id="dlBtn"
              className="gold"
              hidden={!lastStep}
              onClick={() => setDlOpen(true)}
            >
              PDF ডাউনলোড
            </button>
          </div>
        </div>
      )}

      <PreviewModal
        open={pvOpen}
        st={st}
        cfg={cfg}
        fmt={fmt}
        unlocked={isDownloadUnlocked}
        onChangeFmt={(nextFmt) => setSt((prev) => ({ ...prev, _fmt: nextFmt }))}
        onClose={() => setPvOpen(false)}
        onGoDownload={() => setDlOpen(true)}
      />

      <DownloadModal
        open={dlOpen}
        st={st}
        cfg={cfg}
        fmt={fmt}
        pct={pct}
        unlockedLink={unlockedLink}
        onChangeFmt={(nextFmt) => setSt((prev) => ({ ...prev, _fmt: nextFmt }))}
        onClose={() => setDlOpen(false)}
        onOpenPreview={() => setPvOpen(true)}
        onSubmitPayment={handleSubmitPayment}
        onRefreshStatus={refreshUnlockedStatus}
        onRecordDownload={handleRecordDownload}
        onClearLink={handleClearLink}
        onToast={showToast}
      />

      <ResetConfirmModal
        open={resetOpen}
        onCancel={() => setResetOpen(false)}
        onConfirm={handleResetConfirm}
      />

      <div className={`toast ${toastOpen ? 'on' : ''}`} id="toast" role="status">
        {toastMsg}
      </div>

      <datalist id="dl-dist">
        {Object.keys(DIST).map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>
      <datalist id="dl-div">
        {Object.keys(DIVS).map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>
    </>
  );
}
