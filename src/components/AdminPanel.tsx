import React, { useCallback, useEffect, useState } from 'react';
import { TYPES, bn } from '../data/udyogData';
import type {
  AdminSubmissionSummary,
  SubmissionApprovalStatus,
} from '../types/form';
import { buildDownloadShareUrl } from '../utils/paymentLogic';

interface AdminPanelProps {
  onBack: () => void;
  onOpenSavedToken: (token: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  onBack,
  onOpenSavedToken,
  onToast,
}) => {
  const [mode, setMode] = useState<'loading' | 'unclaimed' | 'env' | 'claimed'>(
    'loading'
  );
  // Keep admin bearer token solely in React memory (never localStorage)
  const [adminToken, setAdminToken] = useState<string>('');
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [submissions, setSubmissions] = useState<AdminSubmissionSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | SubmissionApprovalStatus
  >('all');
  const [confirmDeleteToken, setConfirmDeleteToken] = useState('');
  const [updatingToken, setUpdatingToken] = useState('');

  const typeLabel = (key: string) =>
    TYPES.find((t) => t.key === key)?.n || key || 'অন্যান্য';

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/status');
      const data = (await res.json()) as {
        mode?: 'unclaimed' | 'env' | 'claimed';
      };
      setMode(data.mode || 'claimed');
    } catch {
      setMode('claimed');
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const fetchSubmissions = useCallback(
    async (tok: string, q = '') => {
      if (!tok) return;
      setLoadingList(true);
      setListError('');
      try {
        const url = q.trim()
          ? `/api/admin/submissions?q=${encodeURIComponent(q.trim())}`
          : '/api/admin/submissions';
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${tok}` },
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          submissions?: AdminSubmissionSummary[];
        };
        if (res.status === 401) {
          setAdminToken('');
          setAuthError(data.error || 'সেশন মেয়াদোত্তীর্ণ — পুনরায় লগইন করুন');
          return;
        }
        if (!res.ok || !data.ok) {
          setListError(data.error || 'তালিকা লোড হয়নি');
          return;
        }
        setSubmissions(data.submissions || []);
      } catch {
        setListError('সার্ভারের সাথে সংযোগ হয়নি');
      } finally {
        setLoadingList(false);
      }
    },
    []
  );

  useEffect(() => {
    if (adminToken) {
      fetchSubmissions(adminToken, query);
    }
  }, [adminToken]); // initial fetch upon login

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (passcode.trim().length < 6) {
      setAuthError('কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন');
      return;
    }
    if (passcode !== confirmPasscode) {
      setAuthError('দুটি পাসওয়ার্ড মেলেনি');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.token) {
        setAuthError(data.error || 'পাসওয়ার্ড সেট করা যায়নি');
        await loadStatus();
        return;
      }
      setPasscode('');
      setConfirmPasscode('');
      setMode('claimed');
      setAdminToken(data.token);
      onToast('অ্যাডমিন পাসওয়ার্ড সেট ও লগইন সম্পন্ন');
    } catch {
      setAuthError('সার্ভারের সাথে সংযোগ হয়নি');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!passcode.trim()) {
      setAuthError('অ্যাডমিন পাসওয়ার্ড দিন');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.token) {
        setAuthError(data.error || 'ভুল পাসওয়ার্ড');
        return;
      }
      setPasscode('');
      setAdminToken(data.token);
    } catch {
      setAuthError('সার্ভারের সাথে সংযোগ হয়নি');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUpdateStatus = async (
    token: string,
    nextStatus: SubmissionApprovalStatus
  ) => {
    if (!adminToken) return;
    setUpdatingToken(token);
    try {
      const res = await fetch(
        `/api/admin/submissions/${encodeURIComponent(token)}/status`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        onToast(data.error || 'স্ট্যাটাস আপডেট হয়নি');
        return;
      }
      setSubmissions((prev) =>
        prev.map((item) =>
          item.token === token ? { ...item, status: nextStatus } : item
        )
      );
      onToast(
        nextStatus === 'approved'
          ? 'পেমেন্ট অনুমোদিত হয়েছে — আনলিমিটেড ডাউনলোড চালু'
          : nextStatus === 'rejected'
            ? 'পেমেন্ট বাতিল করা হয়েছে'
            : 'অপেক্ষমাণ অবস্থায় রাখা হয়েছে'
      );
    } catch {
      onToast('সার্ভারের সাথে সংযোগ হয়নি');
    } finally {
      setUpdatingToken('');
    }
  };

  const handleDelete = async (token: string) => {
    if (!adminToken) return;
    try {
      const res = await fetch(
        `/api/admin/submissions/${encodeURIComponent(token)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        }
      );
      if (!res.ok) {
        onToast('মুছে ফেলা যায়নি');
        return;
      }
      setSubmissions((prev) => prev.filter((item) => item.token !== token));
      setConfirmDeleteToken('');
      onToast('রেকর্ড মুছে ফেলা হয়েছে');
    } catch {
      onToast('সার্ভারের সাথে সংযোগ হয়নি');
    }
  };

  const copyLink = (token: string) => {
    const url = buildDownloadShareUrl(window.location.origin, token);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(url)
        .then(() => onToast('ফরম লিংক কপি হয়েছে'))
        .catch(() => onToast(url));
    } else {
      onToast(url);
    }
  };

  const pendingCount = submissions.filter((s) => s.status === 'pending').length;
  const approvedCount = submissions.filter(
    (s) => s.status === 'approved'
  ).length;
  const totalDownloads = submissions.reduce(
    (sum, s) => sum + s.downloadCount,
    0
  );
  const visibleSubmissions =
    statusFilter === 'all'
      ? submissions
      : submissions.filter((s) => s.status === statusFilter);

  const statusBadge = (status: SubmissionApprovalStatus) => {
    if (status === 'approved') {
      return <span className="badge-st approved">✅ অনুমোদিত</span>;
    }
    if (status === 'rejected') {
      return <span className="badge-st rejected">❌ বাতিল</span>;
    }
    return <span className="badge-st pending">⏳ যাচাই বাকি</span>;
  };

  return (
    <section className="step" id="adminView">
      <div className="shead">
        <div className="tag">ব্যাকএন্ড অ্যাডমিন প্যানেল</div>
        <h2>পেমেন্ট যাচাই ও সেভকৃত ফরম</h2>
        <p>
          বিকাশ TrxID যাচাই করে <b>অনুমোদন করুন</b> চাপলেই আবেদনকারীর স্থায়ী
          লিংকে আনলিমিটেড PDF ডাউনলোড চালু হবে।
        </p>
      </div>

      {!adminToken ? (
        <div className="card">
          <div className="admin-top">
            <div className="ct" style={{ margin: 0 }}>
              {mode === 'unclaimed'
                ? 'প্রথমবার অ্যাডমিন পাসওয়ার্ড সেট করুন'
                : 'অ্যাডমিন লগইন'}
            </div>
            <button type="button" className="admin-btn-sm" onClick={onBack}>
              ← ফর্মে ফিরে যান
            </button>
          </div>

          {mode === 'loading' ? (
            <div className="busy">
              <div className="spin" />
              অবস্থা যাচাই হচ্ছে…
            </div>
          ) : mode === 'unclaimed' ? (
            <form onSubmit={handleSetup}>
              <div className="stbox wait">
                এখনও অ্যাডমিন পাসওয়ার্ড সেট করা হয়নি। পরবর্তীতে আপনার ব্যাকএন্ডের
                সেভকৃত ফরম ও পেমেন্ট যাচাই করতে নিচে একটি পাসওয়ার্ড সেট করুন (অথবা
                সার্ভারে <code>ADMIN_PASSCODE</code> সেট করুন)।
              </div>
              {authError && <div className="stbox bad">{authError}</div>}
              <div className="fld">
                <label htmlFor="adminNewPass">নতুন অ্যাডমিন পাসওয়ার্ড *</label>
                <input
                  id="adminNewPass"
                  type="password"
                  placeholder="কমপক্ষে ৬ অক্ষর"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                />
              </div>
              <div className="fld">
                <label htmlFor="adminConfirmPass">পাসওয়ার্ড পুনরায় লিখুন *</label>
                <input
                  id="adminConfirmPass"
                  type="password"
                  placeholder="আবার লিখুন"
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                />
              </div>
              <button type="submit" className="btn" disabled={authBusy}>
                {authBusy ? 'সংরক্ষণ হচ্ছে…' : 'অ্যাডমিন পাসওয়ার্ড সেট ও প্রবেশ করুন'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin}>
              {authError && <div className="stbox bad">{authError}</div>}
              <div className="fld">
                <label htmlFor="adminPass">অ্যাডমিন পাসওয়ার্ড *</label>
                <input
                  id="adminPass"
                  type="password"
                  placeholder="পাসওয়ার্ড দিন"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                />
              </div>
              <button type="submit" className="btn" disabled={authBusy}>
                {authBusy ? 'যাচাই হচ্ছে…' : 'লগইন করুন'}
              </button>
            </form>
          )}
        </div>
      ) : (
        <>
          <div className="card">
            <div className="admin-top">
              <div>
                <div className="ct" style={{ margin: 0 }}>
                  মোট ফরম: {bn(submissions.length)}টি · যাচাই বাকি:{' '}
                  {bn(pendingCount)}টি
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--mut)' }}>
                  অনুমোদিত: {bn(approvedCount)}টি · মোট ডাউনলোড:{' '}
                  {bn(totalDownloads)} বার
                </div>
              </div>
              <div className="admin-actions">
                <button
                  type="button"
                  className="admin-btn-sm"
                  onClick={() => fetchSubmissions(adminToken, query)}
                >
                  রিফ্রেশ
                </button>
                <button
                  type="button"
                  className="admin-btn-sm"
                  onClick={() => {
                    setAdminToken('');
                    setSubmissions([]);
                  }}
                >
                  লগআউট
                </button>
                <button
                  type="button"
                  className="admin-btn-sm pri"
                  onClick={onBack}
                >
                  ← ফর্মে ফিরে যান
                </button>
              </div>
            </div>

            <div className="admin-actions" style={{ marginBottom: 10 }}>
              {(
                [
                  ['all', `সব (${bn(submissions.length)})`],
                  ['pending', `⏳ যাচাই বাকি (${bn(pendingCount)})`],
                  ['approved', `✅ অনুমোদিত (${bn(approvedCount)})`],
                  ['rejected', '❌ বাতিল'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`admin-btn-sm ${statusFilter === key ? 'pri' : ''}`}
                  onClick={() => setStatusFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            <form
              className="admin-search"
              onSubmit={(e) => {
                e.preventDefault();
                fetchSubmissions(adminToken, query);
              }}
            >
              <input
                type="text"
                id="adminSearchInput"
                placeholder="নাম, মোবাইল নম্বর বা TrxID লিখে খুঁজুন…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button
                type="submit"
                className="admin-btn-sm pri"
                style={{ minWidth: 80 }}
              >
                খুঁজুন
              </button>
            </form>

            {listError && <div className="stbox bad">{listError}</div>}

            {loadingList ? (
              <div className="busy">
                <div className="spin" />
                তালিকা লোড হচ্ছে…
              </div>
            ) : visibleSubmissions.length === 0 ? (
              <div className="stbox wait">
                এই তালিকায় কোনো ফরম পাওয়া যায়নি।
              </div>
            ) : (
              <div>
                {visibleSubmissions.map((item) => {
                  const fullUrl = buildDownloadShareUrl(
                    window.location.origin,
                    item.token
                  );
                  const createdStr = item.createdAt
                    ? new Date(item.createdAt).toLocaleString('bn-BD')
                    : '';
                  const isBusy = updatingToken === item.token;
                  return (
                    <div className="admin-item" key={item.token}>
                      <div className="admin-item-hd">
                        <div>
                          <b>{item.applicantName || 'নাম উল্লেখ নেই'}</b>{' '}
                          {statusBadge(item.status)}
                        </div>
                        <span style={{ fontSize: 13, color: 'var(--mut)' }}>
                          {createdStr}
                        </span>
                      </div>
                      <div className="admin-item-meta">
                        <span>📱 {item.phone}</span>
                        <span>💳 TrxID: {item.trx}</span>
                        {item.sender && item.sender !== item.phone && (
                          <span>📤 প্রেরক: {item.sender}</span>
                        )}
                        <span>🏷 {typeLabel(item.projectType)}</span>
                        <span>📊 পূরণ: {bn(item.pct)}%</span>
                        <span>⬇ ডাউনলোড: {bn(item.downloadCount)} বার</span>
                      </div>
                      <div className="linkbox" style={{ margin: '6px 0' }}>
                        <div className="linkbox-row">
                          <div className="linkbox-url" title={fullUrl}>
                            {fullUrl}
                          </div>
                          <button
                            type="button"
                            className="linkbox-copy"
                            onClick={() => copyLink(item.token)}
                          >
                            লিংক কপি
                          </button>
                        </div>
                      </div>
                      <div className="admin-item-btns">
                        {item.status !== 'approved' && (
                          <button
                            type="button"
                            className="admin-btn-sm approve"
                            disabled={isBusy}
                            onClick={() =>
                              handleUpdateStatus(item.token, 'approved')
                            }
                          >
                            ✅ অনুমোদন করুন
                          </button>
                        )}
                        {item.status !== 'rejected' && (
                          <button
                            type="button"
                            className="admin-btn-sm danger"
                            disabled={isBusy}
                            onClick={() =>
                              handleUpdateStatus(item.token, 'rejected')
                            }
                          >
                            ❌ বাতিল করুন
                          </button>
                        )}
                        <button
                          type="button"
                          className="admin-btn-sm pri"
                          onClick={() => onOpenSavedToken(item.token)}
                        >
                          ফরম খুলুন
                        </button>
                        {confirmDeleteToken === item.token ? (
                          <>
                            <button
                              type="button"
                              className="admin-btn-sm danger"
                              onClick={() => handleDelete(item.token)}
                            >
                              নিশ্চিত মুছুন
                            </button>
                            <button
                              type="button"
                              className="admin-btn-sm"
                              onClick={() => setConfirmDeleteToken('')}
                            >
                              বাতিল
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="admin-btn-sm danger"
                            onClick={() => setConfirmDeleteToken(item.token)}
                          >
                            মুছুন
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
};
